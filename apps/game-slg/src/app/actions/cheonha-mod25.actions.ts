"use server";

import { z } from "zod";
import { createGameContainer } from "@/application/composition-root";
import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
import {
  evaluateLuoyangSiegeOpsSave,
  type LuoyangSiegeOpsState,
} from "@/domain/services/cheonha-luoyang-siege-ops-policy";
import { getGameAdminClient } from "@/infrastructure/supabase/admin";
import type { ActionResult } from "./game.actions";

function toErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : "낙양 공성 대영 저장 중 오류가 발생했습니다.";
}

/**
 * MOD-25: 《삼국지: 천하결전》 낙양 4성문 공성 대영 · 전진 동맹 주둔지 · 성지 건물 실서버 DB 영속화
 */
export async function saveLuoyangSiegeOpsAction(input: {
  readonly state: LuoyangSiegeOpsState;
  readonly ironCost?: number;
}): Promise<
  ActionResult<{
    readonly snapshot: WorldSnapshotDto;
    readonly state: LuoyangSiegeOpsState;
  }>
> {
  try {
    const parsed = z
      .object({
        state: z.record(z.string(), z.unknown()),
        ironCost: z.number().int().min(0).max(500_000).optional(),
      })
      .safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: "낙양 공성 대영 입력값이 올바르지 않습니다." };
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
      .select("buildings_json, iron")
      .eq("id", player.id)
      .maybeSingle();

    const prevBuildings =
      row?.buildings_json && typeof row.buildings_json === "object"
        ? ({ ...(row.buildings_json as Record<string, unknown>) } as Record<string, unknown>)
        : {};
    const currentIron = Number(row?.iron ?? player.resources.iron ?? 0);

    const evalRes = evaluateLuoyangSiegeOpsSave({
      nextState: parsed.data.state,
      currentIron,
      ironCost: parsed.data.ironCost ?? 0,
    });
    if (!evalRes.ok) return { ok: false, error: evalRes.reason };

    const { error } = await db
      .schema("vertical_game")
      .from("players")
      .update({
        iron: evalRes.nextIron,
        buildings_json: {
          ...prevBuildings,
          luoyang_siege_ops: evalRes.sanitizedState,
        },
      })
      .eq("id", player.id);
    if (error) return { ok: false, error: `낙양 공성 대영 저장 실패: ${error.message}` };

    const freshSnapshot = await container.getWorldSnapshot.execute(actor.userId);
    return {
      ok: true,
      data: {
        snapshot: freshSnapshot,
        state: evalRes.sanitizedState,
      },
    };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}
