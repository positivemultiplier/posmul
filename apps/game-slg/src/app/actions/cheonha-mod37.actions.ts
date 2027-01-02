"use server";

import { z } from "zod";
import { createGameContainer } from "@/application/composition-root";
import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
import {
  computeAvailableRomanceTraitPoints,
  evaluateAdjustRomanceTacticLevel,
  evaluateResetRomanceTactics,
  evaluateToggleRomanceTactic,
  hydrateRomanceTacticsState,
  type RomanceTacticId,
  type RomanceTacticsServerState,
} from "@/domain/services/cheonha-romance-tactics-policy";
import { getGameAdminClient } from "@/infrastructure/supabase/admin";
import type { ActionResult } from "./game.actions";

const RomanceTacticIdEnum = z.enum([
  "FIRE_CHAIN_STRATAGEM",
  "IRON_PHALANX_VOW",
  "SWIFT_CAVALRY_CHARGE",
  "SIEGE_BREAKER_ENGINE",
  "BENEVOLENT_RESCUE",
  "AMBUSH_COUNTER_TRAP",
]);

const UpdateRomanceTacticsSchema = z.discriminatedUnion("op", [
  z.object({ op: z.literal("TOGGLE_EQUIP"), tacticId: RomanceTacticIdEnum }),
  z.object({ op: z.literal("UPGRADE"), tacticId: RomanceTacticIdEnum }),
  z.object({ op: z.literal("DOWNGRADE"), tacticId: RomanceTacticIdEnum }),
  z.object({ op: z.literal("RESET") }),
]);

export type UpdateRomanceTacticsInput =
  | { readonly op: "TOGGLE_EQUIP"; readonly tacticId: RomanceTacticId }
  | { readonly op: "UPGRADE"; readonly tacticId: RomanceTacticId }
  | { readonly op: "DOWNGRADE"; readonly tacticId: RomanceTacticId }
  | { readonly op: "RESET" };

/**
 * MOD-37: 《한실의 융성》 연의 전법 6종(최대 4종 장착 · 특성 포인트 분배 · 무료 초기화) 실서버 DB 영속화
 */
export async function updateRomanceTacticsAction(
  input: UpdateRomanceTacticsInput
): Promise<
  ActionResult<{
    readonly snapshot: WorldSnapshotDto;
    readonly state: RomanceTacticsServerState;
    readonly maxTraitPoints: number;
    readonly note: string;
  }>
> {
  try {
    const parsed = UpdateRomanceTacticsSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: "연의 전법 요청 파라미터가 올바르지 않습니다." };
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
      .select("buildings_json, merit_points")
      .eq("id", player.id)
      .maybeSingle();

    const prevBuildings =
      row?.buildings_json && typeof row.buildings_json === "object"
        ? ({ ...(row.buildings_json as Record<string, unknown>) } as Record<string, unknown>)
        : {};

    const drillObj =
      prevBuildings.drill_strategy_romance && typeof prevBuildings.drill_strategy_romance === "object"
        ? (prevBuildings.drill_strategy_romance as Record<string, unknown>)
        : null;
    const clearedRomanceCount = Array.isArray(drillObj?.claimedRomanceIds)
      ? drillObj.claimedRomanceIds.length
      : 0;
    const meritPoints = Number(row?.merit_points ?? player.meritPoints ?? 0);
    const maxTraitPoints = computeAvailableRomanceTraitPoints({
      clearedRomanceEventsCount: clearedRomanceCount,
      meritPoints,
    });

    const currentState = hydrateRomanceTacticsState(prevBuildings.romance_tactics);
    const nowMs = Date.now();

    let evalRes:
      | { readonly ok: true; readonly nextState: RomanceTacticsServerState; readonly note: string }
      | { readonly ok: false; readonly reason: string };

    if (parsed.data.op === "RESET") {
      evalRes = evaluateResetRomanceTactics(nowMs);
    } else if (parsed.data.op === "TOGGLE_EQUIP") {
      evalRes = evaluateToggleRomanceTactic({
        state: currentState,
        tacticId: parsed.data.tacticId,
        maxTraitPoints,
        nowMs,
      });
    } else {
      evalRes = evaluateAdjustRomanceTacticLevel({
        state: currentState,
        tacticId: parsed.data.tacticId,
        delta: parsed.data.op === "UPGRADE" ? 1 : -1,
        maxTraitPoints,
        nowMs,
      });
    }

    if (!evalRes.ok) return { ok: false, error: evalRes.reason };

    const { error } = await db
      .schema("vertical_game")
      .from("players")
      .update({
        buildings_json: {
          ...prevBuildings,
          romance_tactics: evalRes.nextState,
        },
      })
      .eq("id", player.id);

    if (error) return { ok: false, error: `연의 전법 저장 실패: ${error.message}` };

    const freshSnapshot = await container.getWorldSnapshot.execute(actor.userId);
    return {
      ok: true,
      data: {
        snapshot: freshSnapshot,
        state: evalRes.nextState,
        maxTraitPoints,
        note: evalRes.note,
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "연의 전법 업데이트 중 오류가 발생했습니다.",
    };
  }
}
