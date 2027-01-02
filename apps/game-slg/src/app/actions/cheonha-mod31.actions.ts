"use server";

import { z } from "zod";
import { createGameContainer } from "@/application/composition-root";
import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
import {
  evaluateDailyArenaSettlement,
  hydrateDailyArenaState,
  type DailyArenaServerState,
} from "@/domain/services/cheonha-daily-arena-policy";
import { getGameAdminClient } from "@/infrastructure/supabase/admin";
import type { ActionResult } from "./game.actions";

const RecordDailyArenaSchema = z.object({
  matchId: z.string().min(1).max(80),
  opponentName: z.string().min(1).max(80),
  winnerSide: z.enum(["BLUE", "RED"]),
  blueWins: z.number().int().min(0).max(3),
  redWins: z.number().int().min(0).max(3),
  predictedSide: z.enum(["BLUE", "RED"]).nullable(),
});

function toErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : "1일 연무전 전적 저장 중 오류가 발생했습니다.";
}

/**
 * MOD-31: 1일 연무전 Bo3 경기 결과 · 예측 적중 · 일일 보상 실서버 DB 영속화
 * - vertical_game.players.buildings_json.daily_arena_state + gold / merit_points 실지급
 */
export async function recordDailyArenaMatchAction(
  input: z.infer<typeof RecordDailyArenaSchema>
): Promise<
  ActionResult<{
    readonly snapshot: WorldSnapshotDto;
    readonly state: DailyArenaServerState;
    readonly note: string;
  }>
> {
  try {
    const parsed = RecordDailyArenaSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "연무전 기록 형식이 올바르지 않습니다." };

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
      .select("buildings_json, gold, merit_points")
      .eq("id", player.id)
      .maybeSingle();

    const prevBuildings =
      row?.buildings_json && typeof row.buildings_json === "object"
        ? ({ ...(row.buildings_json as Record<string, unknown>) } as Record<string, unknown>)
        : {};

    const prevState = hydrateDailyArenaState(prevBuildings.daily_arena_state);
    const settled = evaluateDailyArenaSettlement({
      prevState,
      matchId: parsed.data.matchId,
      opponentName: parsed.data.opponentName,
      winnerSide: parsed.data.winnerSide,
      blueWins: parsed.data.blueWins,
      redWins: parsed.data.redWins,
      predictedSide: parsed.data.predictedSide,
    });
    if (!settled.ok) return { ok: false, error: settled.reason };

    const currentGold = Number(row?.gold ?? player.resources.gold ?? 0);
    const currentMerit = Number(row?.merit_points ?? player.meritPoints ?? 0);

    const { error } = await db
      .schema("vertical_game")
      .from("players")
      .update({
        gold: currentGold + settled.goldReward,
        merit_points: currentMerit + settled.meritReward,
        buildings_json: {
          ...prevBuildings,
          daily_arena_state: settled.nextState,
        },
      })
      .eq("id", player.id);

    if (error) return { ok: false, error: `연무전 전적 DB 저장 실패: ${error.message}` };

    const freshSnapshot = await container.getWorldSnapshot.execute(actor.userId);
    return {
      ok: true,
      data: {
        snapshot: freshSnapshot,
        state: settled.nextState,
        note: settled.note,
      },
    };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}
