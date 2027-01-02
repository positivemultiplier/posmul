"use server";

import { z } from "zod";
import { createGameContainer } from "@/application/composition-root";
import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
import { hydrateCityBurnAndStructuresState } from "@/domain/services/cheonha-city-burn-and-structures-policy";
import {
  computeAuthoritativeServerHeatScore,
  evaluateServerHeatTierClaim,
  hydrateClaimedServerHeatTiers,
} from "@/domain/services/cheonha-server-heat-reward-policy";
import { getGameAdminClient } from "@/infrastructure/supabase/admin";
import type { ActionResult } from "./game.actions";

const ClaimServerHeatSchema = z.object({
  tier: z.number().int().min(1).max(5),
  heatScore: z.number().min(0).max(1_000_000_000).optional(),
});

function toErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : "서버 열기치 보상 수령 중 오류가 발생했습니다.";
}

/**
 * MOD-32: 「천하의 명성」 서버 열기치 5단계 마일스톤 보상 실서버 DB 수령
 * - vertical_game.players.buildings_json.server_heat_claimed_tiers + gold / tactic_points / merit_points 실지급
 */
export async function claimServerHeatTierRewardAction(
  input: z.infer<typeof ClaimServerHeatSchema>
): Promise<
  ActionResult<{
    readonly snapshot: WorldSnapshotDto;
    readonly claimedTiers: ReadonlyArray<number>;
    readonly note: string;
  }>
> {
  try {
    const parsed = ClaimServerHeatSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "서버 열기치 보상 요청이 올바르지 않습니다." };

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

    const claimedTiers = hydrateClaimedServerHeatTiers(prevBuildings.server_heat_claimed_tiers);
    const burnState = hydrateCityBurnAndStructuresState(prevBuildings.city_burn_and_structures);
    const revivedCityCount = Object.values(burnState.cityBurnByCityId).filter(
      (entry) => entry.capturedAtMs !== null
    ).length;
    const totalMerit = snapshot.players.reduce((sum, p) => sum + Number(p.meritPoints ?? 0), 0);
    const authoritativeHeatScore = computeAuthoritativeServerHeatScore({
      occupiedTileCount: snapshot.tiles.filter((t) => Boolean(t.ownerPlayerId)).length,
      capturedCityCount: snapshot.cities.filter((c) => Boolean(c.ownerAllianceId || c.ownerPlayerId)).length,
      battleReportCount: snapshot.myBattleReports.length,
      totalMerit,
      capturedKeypointCount: burnState.capturedKeypointIds.length,
      destroyedStructureCount: burnState.destroyedStructureIds.length,
      revivedCityCount,
    });
    const evalRes = evaluateServerHeatTierClaim({
      claimedTiers,
      tier: parsed.data.tier,
      heatScore: authoritativeHeatScore,
    });
    if (!evalRes.ok) return { ok: false, error: evalRes.reason };

    const currentGold = Number(row?.gold ?? player.resources.gold ?? 0);
    const currentTacticPoints = Number(row?.tactic_points ?? 0);
    const currentMerit = Number(row?.merit_points ?? player.meritPoints ?? 0);

    const { error } = await db
      .schema("vertical_game")
      .from("players")
      .update({
        gold: currentGold + evalRes.goldReward,
        tactic_points: currentTacticPoints + evalRes.tacticPointsReward,
        merit_points: currentMerit + evalRes.meritReward,
        buildings_json: {
          ...prevBuildings,
          server_heat_claimed_tiers: evalRes.nextClaimedTiers,
        },
      })
      .eq("id", player.id);

    if (error) return { ok: false, error: `열기치 보상 DB 저장 실패: ${error.message}` };

    const freshSnapshot = await container.getWorldSnapshot.execute(actor.userId);
    return {
      ok: true,
      data: {
        snapshot: freshSnapshot,
        claimedTiers: evalRes.nextClaimedTiers,
        note: evalRes.note,
      },
    };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}
