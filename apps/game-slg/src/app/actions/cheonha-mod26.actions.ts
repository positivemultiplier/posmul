"use server";

import { z } from "zod";
import { createGameContainer } from "@/application/composition-root";
import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
import {
  evaluateS1CityFirstCaptureClaim,
  hydrateS1CityFirstCaptureClaimed,
} from "@/domain/services/cheonha-s1-hegemony-rewards-policy";
import { summarizeEndgameHegemonyProgress } from "@/domain/services/hegemony-milestone-policy";
import { getGameAdminClient } from "@/infrastructure/supabase/admin";
import type { ActionResult } from "./game.actions";

function toErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : "S1 패업 성지 보상 수령 중 오류가 발생했습니다.";
}

/**
 * MOD-26: 《삼국지: 천하결전》 S1 성지 15종 패업표 첫 점령 보상 실서버 DB 수령
 */
export async function claimS1CityFirstCaptureRewardAction(input: {
  readonly citySpecId: string;
}): Promise<
  ActionResult<{
    readonly snapshot: WorldSnapshotDto;
    readonly claimedIds: ReadonlyArray<string>;
    readonly note: string;
  }>
> {
  try {
    const parsed = z.object({ citySpecId: z.string().min(1).max(60) }).safeParse(input);
    if (!parsed.success) return { ok: false, error: "성지 보상 ID가 올바르지 않습니다." };

    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };

    const snapshot = await container.getWorldSnapshot.execute(actor.userId);
    const player = snapshot.myPlayer;
    if (!player) return { ok: false, error: "군주 정보를 찾을 수 없습니다." };

    const ownedTileCount = snapshot.tiles.filter((t) => t.ownerPlayerId === player.id).length;
    const summary = summarizeEndgameHegemonyProgress({
      playerId: player.id,
      playerAllianceId: player.allianceId,
      cities: snapshot.cities,
      ownedTileCount,
    });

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
    const claimedIds = hydrateS1CityFirstCaptureClaimed(prevBuildings.s1_city_first_capture_claimed);

    const evalRes = evaluateS1CityFirstCaptureClaim({
      claimedIds,
      citySpecId: parsed.data.citySpecId,
      alliedCityCount: summary.alliedCityCount,
      ownedTileCount: summary.ownedTileCount,
      capitalOwned: summary.capitalOwned,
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
          s1_city_first_capture_claimed: evalRes.nextClaimedIds,
        },
      })
      .eq("id", player.id);
    if (error) return { ok: false, error: `패업 성지 보상 저장 실패: ${error.message}` };

    const freshSnapshot = await container.getWorldSnapshot.execute(actor.userId);
    return {
      ok: true,
      data: {
        snapshot: freshSnapshot,
        claimedIds: evalRes.nextClaimedIds,
        note: `[${evalRes.spec.cityType} Lv.${evalRes.spec.level}] 첫 점령 보상 수령! (황금 +${evalRes.goldReward.toLocaleString()} · 전법점 +${evalRes.tacticPointsReward} · 전공 +${evalRes.meritReward})`,
      },
    };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}
