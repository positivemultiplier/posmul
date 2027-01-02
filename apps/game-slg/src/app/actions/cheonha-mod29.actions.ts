"use server";

import { z } from "zod";
import { createGameContainer } from "@/application/composition-root";
import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
import {
  applyThreeLaneOpsMutation,
  hydrateThreeLaneOpsState,
  type ThreeLaneOpsMutationInput,
  type ThreeLaneOpsServerState,
} from "@/domain/services/cheonha-three-lane-ops-policy";
import { getGameAdminClient } from "@/infrastructure/supabase/admin";
import type { ActionResult } from "./game.actions";

const ThreeLaneMutationSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("CAPTURE_BUFF_CITY"),
    cityId: z.string().min(1).max(60),
    newOwnerSide: z.enum(["BLUE", "RED"]).nullable(),
  }),
  z.object({
    kind: z.literal("SELECT_BUFF_OPTION"),
    cityId: z.string().min(1).max(60),
    option: z.enum(["ATTACK", "DEFENSE", "RESOURCE", "MARCH_SPEED"]),
  }),
  z.object({
    kind: z.literal("ASSIGN_FLEX_LANE"),
    allianceId: z.string().min(1).max(60),
    lane: z.enum(["TOP", "MID", "BOT"]),
  }),
  z.object({
    kind: z.literal("SCOUT_ENEMY_LANE"),
    lane: z.enum(["TOP", "MID", "BOT"]),
  }),
]);

function toErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : "3라인 전장 작전 저장 중 오류가 발생했습니다.";
}

/**
 * MOD-29: 3라인 산맥 전장 버프성 · 5연맹 전략 배치 · 적 라인 정찰 실서버 DB 영속화
 * - vertical_game.players.buildings_json.three_lane_ops 에 저장
 */
export async function executeThreeLaneOpsAction(
  input: ThreeLaneOpsMutationInput
): Promise<
  ActionResult<{
    readonly snapshot: WorldSnapshotDto;
    readonly state: ThreeLaneOpsServerState;
    readonly note: string;
  }>
> {
  try {
    const parsed = ThreeLaneMutationSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "3라인 전장 요청 형식이 올바르지 않습니다." };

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

    const currentState = hydrateThreeLaneOpsState(prevBuildings.three_lane_ops);
    const applied = applyThreeLaneOpsMutation({
      state: currentState,
      mutation: parsed.data,
      actorSide: "BLUE",
    });
    if (!applied.ok) return { ok: false, error: applied.reason };

    const { error } = await db
      .schema("vertical_game")
      .from("players")
      .update({
        buildings_json: {
          ...prevBuildings,
          three_lane_ops: applied.nextState,
        },
      })
      .eq("id", player.id);

    if (error) return { ok: false, error: `3라인 전장 상태 DB 저장 실패: ${error.message}` };

    const freshSnapshot = await container.getWorldSnapshot.execute(actor.userId);
    return {
      ok: true,
      data: {
        snapshot: freshSnapshot,
        state: applied.nextState,
        note: applied.note,
      },
    };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}
