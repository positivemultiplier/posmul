"use server";

import { z } from "zod";
import { createGameContainer } from "@/application/composition-root";
import type { ActiveCastleUpgrade } from "@/domain/services/castle-buildings-policy";
import {
  hydrateLiveCastleUpgrade,
  hydrateWorldSiegeCamps,
  upsertWorldSiegeCampMap,
} from "@/domain/services/cheonha-queue-and-siege-camp-policy";
import type { WorldSiegeCampState } from "@/domain/services/npc-city-siege-camp.service";
import { getGameAdminClient } from "@/infrastructure/supabase/admin";
import type { ActionResult } from "./game.actions";

function toErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : "요청 처리 중 오류가 발생했습니다.";
}

/**
 * MOD-17: 내성 6대 건물 실시간 건설 큐(live_castle_upgrade) 실서버 DB 영속화
 */
export async function saveLiveCastleUpgradeAction(input: {
  readonly upgrade: ActiveCastleUpgrade | null;
}): Promise<ActionResult<{ readonly upgrade: ActiveCastleUpgrade | null }>> {
  try {
    const normalized = input.upgrade ? hydrateLiveCastleUpgrade(input.upgrade) : null;
    if (input.upgrade && !normalized) {
      return { ok: false, error: "건설 큐 데이터 형식이 올바르지 않습니다." };
    }

    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };

    const snapshot = await container.getWorldSnapshot.execute(actor.userId);
    const player = snapshot.myPlayer;
    if (!player) return { ok: false, error: "군주 정보를 찾을 수 없습니다." };

    const db = getGameAdminClient();
    const { data: playerRow } = await db
      .schema("vertical_game")
      .from("players")
      .select("buildings_json")
      .eq("id", player.id)
      .maybeSingle();

    const prevBuildings =
      playerRow?.buildings_json && typeof playerRow.buildings_json === "object"
        ? ({ ...(playerRow.buildings_json as Record<string, unknown>) } as Record<string, unknown>)
        : {};

    const nextBuildings: Record<string, unknown> = {
      ...prevBuildings,
      live_castle_upgrade: normalized,
    };

    const { error } = await db
      .schema("vertical_game")
      .from("players")
      .update({ buildings_json: nextBuildings })
      .eq("id", player.id);
    if (error) return { ok: false, error: `건설 큐 저장 실패: ${error.message}` };

    return { ok: true, data: { upgrade: normalized } };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

/**
 * MOD-17: 월드맵 NPC 성채 4성문 공성 대영 · 선전포고(siege_camps) 실서버 DB 영속화
 */
export async function saveWorldSiegeCampAction(input: {
  readonly camp: WorldSiegeCampState;
}): Promise<ActionResult<{ readonly camps: Record<string, WorldSiegeCampState> }>> {
  try {
    const parsed = z
      .object({
        id: z.string().min(1).max(120),
        cityId: z.string().min(1).max(120),
        q: z.number().int(),
        r: z.number().int(),
        phase: z.string().min(1).max(40),
      })
      .safeParse(input.camp);
    if (!parsed.success) {
      return { ok: false, error: "공성 대영 데이터 형식이 올바르지 않습니다." };
    }

    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };

    const snapshot = await container.getWorldSnapshot.execute(actor.userId);
    const player = snapshot.myPlayer;
    if (!player) return { ok: false, error: "군주 정보를 찾을 수 없습니다." };

    const db = getGameAdminClient();
    const { data: playerRow } = await db
      .schema("vertical_game")
      .from("players")
      .select("buildings_json")
      .eq("id", player.id)
      .maybeSingle();

    const prevBuildings =
      playerRow?.buildings_json && typeof playerRow.buildings_json === "object"
        ? ({ ...(playerRow.buildings_json as Record<string, unknown>) } as Record<string, unknown>)
        : {};

    const nowMs = Date.now();
    const currentCamps = hydrateWorldSiegeCamps(prevBuildings.siege_camps, nowMs);
    const nextCamps = upsertWorldSiegeCampMap(currentCamps, input.camp, nowMs);

    const { error } = await db
      .schema("vertical_game")
      .from("players")
      .update({
        buildings_json: {
          ...prevBuildings,
          siege_camps: nextCamps,
        },
      })
      .eq("id", player.id);
    if (error) return { ok: false, error: `공성 대영 저장 실패: ${error.message}` };

    return { ok: true, data: { camps: nextCamps } };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}
