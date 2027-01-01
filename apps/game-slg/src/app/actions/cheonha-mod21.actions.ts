"use server";

import { z } from "zod";
import { createGameContainer } from "@/application/composition-root";
import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
import type { PityRollOutcome } from "@/domain/services/cheongyeol-gacha-packs";
import {
  evaluateHegemonyPackRoll,
  hydrateHegemonyPackState,
  type HegemonyPackServerState,
} from "@/domain/services/cheonha-hegemony-packs-policy";
import { getGameAdminClient } from "@/infrastructure/supabase/admin";
import type { ActionResult } from "./game.actions";

function toErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : "패업 카드팩 모집 중 오류가 발생했습니다.";
}

/**
 * MOD-21: 《삼국지: 천하결전》 공식 S1 패업 한정 카드팩 6종 · 20회 5★ 천장 · 일일 무료/반값/단차/5연차 실서버 DB 영속화
 */
export async function rollHegemonyPackAction(input: {
  readonly packId: string;
  readonly rollCount: 1 | 5;
  readonly excludedGeneral?: string | null;
  readonly excludedTactic?: string | null;
}): Promise<
  ActionResult<{
    readonly snapshot: WorldSnapshotDto;
    readonly state: HegemonyPackServerState;
    readonly outcomes: ReadonlyArray<PityRollOutcome>;
    readonly goldCost: number;
    readonly tacticPointsReward: number;
    readonly note: string;
  }>
> {
  try {
    const parsed = z
      .object({
        packId: z.string().min(1).max(60),
        rollCount: z.union([z.literal(1), z.literal(5)]),
        excludedGeneral: z.string().max(40).nullable().optional(),
        excludedTactic: z.string().max(40).nullable().optional(),
      })
      .safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: "패업 카드팩 모집 입력값이 올바르지 않습니다." };
    }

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
      .select("buildings_json, gold, tactic_points")
      .eq("id", player.id)
      .maybeSingle();

    const prevBuildings =
      row?.buildings_json && typeof row.buildings_json === "object"
        ? ({ ...(row.buildings_json as Record<string, unknown>) } as Record<string, unknown>)
        : {};
    const currentGold = Number(row?.gold ?? player.resources.gold ?? 0);
    const currentTacticPoints = Number(row?.tactic_points ?? 0);
    const nowMs = Date.now();
    const currentState = hydrateHegemonyPackState(prevBuildings.hegemony_packs, nowMs);

    const evalRes = evaluateHegemonyPackRoll({
      state: currentState,
      playerId: player.id,
      packId: parsed.data.packId,
      rollCount: parsed.data.rollCount,
      goldBalance: currentGold,
      excludedGeneral: parsed.data.excludedGeneral ?? null,
      excludedTactic: parsed.data.excludedTactic ?? null,
      nowMs,
    });
    if (!evalRes.ok) {
      return { ok: false, error: evalRes.reason };
    }

    const { error } = await db
      .schema("vertical_game")
      .from("players")
      .update({
        gold: Math.max(0, currentGold - evalRes.goldCost),
        tactic_points: currentTacticPoints + evalRes.tacticPointsReward,
        buildings_json: {
          ...prevBuildings,
          hegemony_packs: evalRes.nextState,
        },
      })
      .eq("id", player.id);

    if (error) {
      return { ok: false, error: `패업 카드팩 저장 실패: ${error.message}` };
    }

    const freshSnapshot = await container.getWorldSnapshot.execute(actor.userId);
    const fiveStarCount = evalRes.outcomes.filter((o) => o.rarity === 5).length;
    const costLabel =
      evalRes.goldCost === 0 ? "일일 무료 0금" : `황금 -${evalRes.goldCost.toLocaleString()}`;
    const note =
      fiveStarCount > 0
        ? `[${evalRes.packName}] 5★ ${fiveStarCount}건 획득! (${costLabel} · 전법점 +${evalRes.tacticPointsReward})`
        : `[${evalRes.packName}] ${parsed.data.rollCount}회 모집 완료 (${costLabel} · 전법점 +${evalRes.tacticPointsReward})`;

    return {
      ok: true,
      data: {
        snapshot: freshSnapshot,
        state: evalRes.nextState,
        outcomes: evalRes.outcomes,
        goldCost: evalRes.goldCost,
        tacticPointsReward: evalRes.tacticPointsReward,
        note,
      },
    };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}
