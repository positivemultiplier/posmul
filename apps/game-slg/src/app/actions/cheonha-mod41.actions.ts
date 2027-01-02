"use server";

import { z } from "zod";
import { createGameContainer } from "@/application/composition-root";
import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
import {
  computePersonalSeasonScore,
  evaluateClaimSeasonSettlementMilestone,
  evaluateToggleSeasonHeirloom,
  hydrateSeasonSettlementState,
  type SeasonSettlementServerState,
} from "@/domain/services/cheonha-season-settlement-policy";
import { getGameAdminClient } from "@/infrastructure/supabase/admin";
import type { ActionResult } from "./game.actions";

const ToggleHeirloomSchema = z.object({
  itemId: z.string().min(1).max(80),
  label: z.string().min(1).max(80),
});

const ClaimMilestoneSchema = z.object({
  tier: z.union([z.literal(1), z.literal(2), z.literal(3)]),
});

/**
 * MOD-41A: 다음 시즌 계승 장비 저장/해제 (최대 2점 · buildings_json.season_settlement 영속화)
 */
export async function toggleSeasonHeirloomAction(input: {
  readonly itemId: string;
  readonly label: string;
}): Promise<
  ActionResult<{
    readonly snapshot: WorldSnapshotDto;
    readonly state: SeasonSettlementServerState;
    readonly note: string;
  }>
> {
  try {
    const parsed = ToggleHeirloomSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "계승 장비 파라미터가 올바르지 않습니다." };

    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };

    const snapshot = await container.getWorldSnapshot.execute(actor.userId);
    const player = snapshot.myPlayer;
    if (!player) return { ok: false, error: "군주 정보를 찾을 수 없습니다." };

    const db = getGameAdminClient();
    const { data: row } = await db
      .schema("vertical_game")
      .from("players")
      .select("buildings_json")
      .eq("id", player.id)
      .maybeSingle();

    const prevBuildings =
      row?.buildings_json && typeof row.buildings_json === "object"
        ? ({ ...(row.buildings_json as Record<string, unknown>) } as Record<string, unknown>)
        : {};

    const currentState = hydrateSeasonSettlementState(prevBuildings.season_settlement);
    const evalRes = evaluateToggleSeasonHeirloom({
      state: currentState,
      itemId: parsed.data.itemId,
      label: parsed.data.label,
      nowMs: Date.now(),
    });
    if (!evalRes.ok) return { ok: false, error: evalRes.reason };

    const { error } = await db
      .schema("vertical_game")
      .from("players")
      .update({
        buildings_json: {
          ...prevBuildings,
          season_settlement: evalRes.nextState,
        },
      })
      .eq("id", player.id);

    if (error) return { ok: false, error: `계승 장비 저장 실패: ${error.message}` };

    const freshSnapshot = await container.getWorldSnapshot.execute(actor.userId);
    return {
      ok: true,
      data: {
        snapshot: freshSnapshot,
        state: evalRes.nextState,
        note: evalRes.note,
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "계승 장비 저장 중 오류가 발생했습니다.",
    };
  }
}

/**
 * MOD-41B: 개인 시즌 점수 서버 권위 산출 & 시즌 결산 마일스톤 보상 멱등 수령
 */
export async function claimSeasonSettlementMilestoneAction(input: {
  readonly tier: 1 | 2 | 3;
}): Promise<
  ActionResult<{
    readonly snapshot: WorldSnapshotDto;
    readonly state: SeasonSettlementServerState;
    readonly totalScore: number;
    readonly note: string;
  }>
> {
  try {
    const parsed = ClaimMilestoneSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "결산 마일스톤 티어가 올바르지 않습니다." };

    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };

    const snapshot = await container.getWorldSnapshot.execute(actor.userId);
    const player = snapshot.myPlayer;
    if (!player) return { ok: false, error: "군주 정보를 찾을 수 없습니다." };

    const db = getGameAdminClient();
    const { data: row } = await db
      .schema("vertical_game")
      .from("players")
      .select("buildings_json, gold, tactic_points, merit_points")
      .eq("id", player.id)
      .maybeSingle();

    const prevBuildings =
      row?.buildings_json && typeof row.buildings_json === "object"
        ? ({ ...(row.buildings_json as Record<string, unknown>) } as Record<string, unknown>)
        : {};

    const ownedTilesCount = snapshot.tiles.filter((t) => t.ownerPlayerId === player.id).length;
    const allianceOwnedCities = player.allianceId
      ? snapshot.cities.filter((c) => c.ownerAllianceId === player.allianceId)
      : [];
    const allianceHegemonyScore = allianceOwnedCities.reduce(
      (sum, c) => sum + (c.tier === 1 ? 200 : c.tier === 2 ? 100 : 50),
      0
    );

    const scoreBreakdown = computePersonalSeasonScore({
      meritPoints: Number(row?.merit_points ?? player.meritPoints ?? 0),
      ownedTilesCount,
      allianceOwnedCitiesCount: allianceOwnedCities.length,
      allianceHegemonyScore,
    });

    const currentState = hydrateSeasonSettlementState(prevBuildings.season_settlement);
    const evalRes = evaluateClaimSeasonSettlementMilestone({
      state: currentState,
      tier: parsed.data.tier,
      currentTotalScore: scoreBreakdown.totalScore,
      nowMs: Date.now(),
    });
    if (!evalRes.ok) return { ok: false, error: evalRes.reason };

    const curGold = Number(row?.gold ?? 0);
    const curTp = Number(row?.tactic_points ?? player.tacticPoints ?? 0);

    const { error } = await db
      .schema("vertical_game")
      .from("players")
      .update({
        gold: curGold + evalRes.goldReward,
        tactic_points: curTp + evalRes.tacticPointsReward,
        buildings_json: {
          ...prevBuildings,
          season_settlement: evalRes.nextState,
        },
      })
      .eq("id", player.id);

    if (error) return { ok: false, error: `시즌 결산 보상 저장 실패: ${error.message}` };

    const freshSnapshot = await container.getWorldSnapshot.execute(actor.userId);
    return {
      ok: true,
      data: {
        snapshot: freshSnapshot,
        state: evalRes.nextState,
        totalScore: scoreBreakdown.totalScore,
        note: evalRes.note,
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "시즌 결산 보상 수령 중 오류가 발생했습니다.",
    };
  }
}
