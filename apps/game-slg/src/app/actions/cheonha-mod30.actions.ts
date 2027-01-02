"use server";

import { z } from "zod";
import { createGameContainer } from "@/application/composition-root";
import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
import {
  applySeason3DayOpsMutation,
  hydrateSeason3DayOpsState,
  type Season3DayOpsMutationInput,
  type Season3DayOpsServerState,
} from "@/domain/services/cheonha-season-3day-ops-policy";
import { getGameAdminClient } from "@/infrastructure/supabase/admin";
import type { ActionResult } from "./game.actions";

const Season3DayOpsSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("TOGGLE_SUPPLY") }),
  z.object({ kind: z.literal("TOGGLE_ENGINEERS") }),
  z.object({
    kind: z.literal("EXECUTE_CORE_SIEGE"),
    elapsedHours: z.number().min(0).max(200),
    factionAttackBuffPct: z.number().min(0).max(100),
    seasonNumber: z.number().int().min(1).max(999),
    seasonCode: z.string().min(1).max(40),
    mvpVanguardName: z.string().min(1).max(60),
    mvpOfficerName: z.string().min(1).max(60),
  }),
  z.object({ kind: z.literal("RESET_CORE_SIEGE") }),
]);

function toErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : "3일천하 작전 저장 중 오류가 발생했습니다.";
}

/**
 * MOD-30: 72시간 3일천하 관료 보급·공병 · 핵심성 공성 · 공익 기부 약정 원장 실서버 DB 영속화
 * - vertical_game.players.buildings_json.season_3day_ops 에 저장
 */
export async function executeSeason3DayOpsAction(
  input: Season3DayOpsMutationInput
): Promise<
  ActionResult<{
    readonly snapshot: WorldSnapshotDto;
    readonly state: Season3DayOpsServerState;
    readonly note: string;
    readonly toastKind: "ok" | "err";
    readonly capturedNow?: boolean;
  }>
> {
  try {
    const parsed = Season3DayOpsSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "3일천하 작전 요청 형식이 올바르지 않습니다." };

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

    const currentState = hydrateSeason3DayOpsState(prevBuildings.season_3day_ops);
    const applied = applySeason3DayOpsMutation({
      state: currentState,
      mutation: parsed.data,
    });
    if (!applied.ok) return { ok: false, error: applied.reason };

    const { error } = await db
      .schema("vertical_game")
      .from("players")
      .update({
        buildings_json: {
          ...prevBuildings,
          season_3day_ops: applied.nextState,
        },
      })
      .eq("id", player.id);

    if (error) return { ok: false, error: `3일천하 상태 DB 저장 실패: ${error.message}` };

    const freshSnapshot = await container.getWorldSnapshot.execute(actor.userId);
    return {
      ok: true,
      data: {
        snapshot: freshSnapshot,
        state: applied.nextState,
        note: applied.note,
        toastKind: applied.toastKind,
        capturedNow: applied.capturedNow,
      },
    };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}
