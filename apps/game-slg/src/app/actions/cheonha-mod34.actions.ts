"use server";

import { z } from "zod";
import { createGameContainer } from "@/application/composition-root";
import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
import {
  evaluateScenarioAllianceStratagemUse,
  evaluateScenarioPersonalAbilityUse,
  hydrateScenarioStratagemsState,
  type ScenarioAllianceStratagemId,
  type ScenarioPersonalAbilityId,
  type ScenarioStratagemsServerState,
} from "@/domain/services/cheonha-scenario-stratagems-policy";
import { getGameAdminClient } from "@/infrastructure/supabase/admin";
import type { ActionResult } from "./game.actions";

const AllianceStratagemSchema = z.object({
  stratagemId: z.enum([
    "FORCE_MARCH",
    "INVASION_FLAME",
    "FAST_BUILD",
    "ABSOLUTE_COUNTER",
    "FIELD_RECRUIT",
  ]),
});

const PersonalAbilitySchema = z.object({
  abilityId: z.enum(["SPRINT", "UNITE", "ENLIGHTEN", "REGROUP"]),
});

function toErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : "시나리오 계책 실행 중 오류가 발생했습니다.";
}

/**
 * MOD-34A: 경기 전용 동맹 계책 5종 실서버 발동 (buildings_json.scenario_stratagems)
 */
export async function activateScenarioAllianceStratagemAction(input: {
  readonly stratagemId: ScenarioAllianceStratagemId;
}): Promise<
  ActionResult<{
    readonly snapshot: WorldSnapshotDto;
    readonly state: ScenarioStratagemsServerState;
    readonly note: string;
  }>
> {
  try {
    const parsed = AllianceStratagemSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "경기 동맹 계책 ID가 올바르지 않습니다." };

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
      .select("buildings_json, merit_points, reserve_troops")
      .eq("id", player.id)
      .maybeSingle();

    const prevBuildings =
      row?.buildings_json && typeof row.buildings_json === "object"
        ? ({ ...(row.buildings_json as Record<string, unknown>) } as Record<string, unknown>)
        : {};

    const currentState = hydrateScenarioStratagemsState(prevBuildings.scenario_stratagems);
    const currentMerit = Number(row?.merit_points ?? player.meritPoints ?? 0);
    const currentReserve = Number(row?.reserve_troops ?? player.reserveTroops ?? 0);

    const evalRes = evaluateScenarioAllianceStratagemUse({
      state: currentState,
      stratagemId: parsed.data.stratagemId,
      hasAlliance: Boolean(player.allianceId),
      currentMerit,
      nowMs: Date.now(),
    });
    if (!evalRes.ok) return { ok: false, error: evalRes.reason };

    const { error } = await db
      .schema("vertical_game")
      .from("players")
      .update({
        merit_points: Math.max(0, currentMerit - evalRes.meritCost),
        reserve_troops: currentReserve + evalRes.reserveTroopsGain,
        buildings_json: {
          ...prevBuildings,
          scenario_stratagems: evalRes.nextState,
        },
      })
      .eq("id", player.id);

    if (error) return { ok: false, error: `경기 동맹 계책 저장 실패: ${error.message}` };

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
    return { ok: false, error: toErrorMessage(err) };
  }
}

/**
 * MOD-34B: 난세의 봉화 개인 능력 4종 확장 실서버 발동 (buildings_json.scenario_stratagems)
 */
export async function useScenarioPersonalAbilityAction(input: {
  readonly abilityId: ScenarioPersonalAbilityId;
}): Promise<
  ActionResult<{
    readonly snapshot: WorldSnapshotDto;
    readonly state: ScenarioStratagemsServerState;
    readonly note: string;
  }>
> {
  try {
    const parsed = PersonalAbilitySchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "개인 능력 ID가 올바르지 않습니다." };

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
      .select("buildings_json, merit_points, tactic_points, reserve_troops")
      .eq("id", player.id)
      .maybeSingle();

    const prevBuildings =
      row?.buildings_json && typeof row.buildings_json === "object"
        ? ({ ...(row.buildings_json as Record<string, unknown>) } as Record<string, unknown>)
        : {};

    const currentState = hydrateScenarioStratagemsState(prevBuildings.scenario_stratagems);
    const evalRes = evaluateScenarioPersonalAbilityUse({
      state: currentState,
      abilityId: parsed.data.abilityId,
    });
    if (!evalRes.ok) return { ok: false, error: evalRes.reason };

    const currentMerit = Number(row?.merit_points ?? player.meritPoints ?? 0);
    const currentTacticPoints = Number(row?.tactic_points ?? 0);
    const currentReserve = Number(row?.reserve_troops ?? player.reserveTroops ?? 0);

    const { error } = await db
      .schema("vertical_game")
      .from("players")
      .update({
        merit_points: currentMerit + evalRes.meritGain,
        tactic_points: currentTacticPoints + evalRes.tacticPointsGain,
        reserve_troops: currentReserve + evalRes.reserveTroopsGain,
        buildings_json: {
          ...prevBuildings,
          scenario_stratagems: evalRes.nextState,
        },
      })
      .eq("id", player.id);

    if (error) return { ok: false, error: `개인 능력 저장 실패: ${error.message}` };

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
    return { ok: false, error: toErrorMessage(err) };
  }
}
