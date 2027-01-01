"use server";

import { z } from "zod";
import { createGameContainer } from "@/application/composition-root";
import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
import {
  cancelRelocationPlot,
  completePlotImmediately,
  createInitialCastleRelocationState,
  executeCastleRelocation,
  executeResurgence,
  startRelocationPlot,
  validatePlotSite,
  type CastleRelocationState,
  type ResurgenceMode,
  type StartRegionId,
} from "@/domain/services/castle-relocation-policy";
import {
  computePersonalStratagemCharges,
  evaluatePersonalStratagemUse,
  type PersonalStratagemServerState,
} from "@/domain/services/cheonha-personal-stratagem-policy";
import {
  getProfessionById,
  type PersonalStratagemId,
  type SlgProfessionId,
} from "@/domain/services/pioneering-rules";
import { getGameAdminClient } from "@/infrastructure/supabase/admin";
import type { ActionResult } from "./game.actions";

function toErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : "요청 처리 중 오류가 발생했습니다.";
}

function hydrateRelocationState(
  raw: unknown,
  homeQ: number,
  homeR: number
): CastleRelocationState {
  const base = createInitialCastleRelocationState({ q: homeQ, r: homeR });
  if (!raw || typeof raw !== "object") return base;
  const r = raw as Partial<CastleRelocationState>;
  return {
    ...base,
    ...r,
    homeCoord: { q: homeQ, r: homeR },
  };
}

const PROFESSION_IDS = ["LOGISTICS", "VANGUARD", "STRATEGIST", "ENGINEER", "HEALER", "RANGER"] as const;
const STRATAGEM_IDS = ["SPY", "CHARGE", "RAPID_RECRUIT", "HARVEST", "REINFORCE"] as const;
const START_REGION_IDS = ["BLUE_MID_HOME", "BLUE_TOP_HOME", "BLUE_BOT_HOME"] as const;

/**
 * MOD-12: 주성 이전 부지 건설 시작 (DB 영속화)
 */
export async function startRelocationPlotAction(input: {
  readonly q: number;
  readonly r: number;
}): Promise<ActionResult<{ readonly snapshot: WorldSnapshotDto; readonly note: string }>> {
  try {
    const parsed = z
      .object({ q: z.number().int().min(0).max(200), r: z.number().int().min(0).max(200) })
      .safeParse(input);
    if (!parsed.success) return { ok: false, error: "부지 좌표가 올바르지 않습니다." };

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
      .select("buildings_json, home_q, home_r")
      .eq("id", player.id)
      .maybeSingle();

    const prevBuildings =
      playerRow?.buildings_json && typeof playerRow.buildings_json === "object"
        ? ({ ...(playerRow.buildings_json as Record<string, unknown>) } as Record<string, unknown>)
        : {};
    const curState = hydrateRelocationState(
      prevBuildings.relocation_state,
      Number(playerRow?.home_q ?? player.homeQ),
      Number(playerRow?.home_r ?? player.homeR)
    );

    const { q, r } = parsed.data;
    const foundTile = snapshot.tiles.find((t) => t.q === q && t.r === r) ?? {
      q,
      r,
      terrain: "PLAIN" as const,
      ownerPlayerId: null,
    };
    const neighborTiles = snapshot.tiles.filter((t) => {
      const dq = t.q - q;
      const dr = t.r - r;
      return Math.max(Math.abs(dq), Math.abs(dr), Math.abs(dq + dr)) === 1;
    });

    const nowMs = Date.now();
    const check = validatePlotSite({
      tile: foundTile,
      myPlayerId: player.id,
      state: curState,
      nowMs,
      neighborTiles,
    });
    if (!check.ok) return { ok: false, error: check.reason };

    const nextState = startRelocationPlot({
      state: curState,
      q,
      r,
      nowMs,
      speedMultiplier: snapshot.season.speedMultiplier,
    });

    await db
      .schema("vertical_game")
      .from("players")
      .update({
        buildings_json: {
          ...prevBuildings,
          relocation_state: nextState,
        },
      })
      .eq("id", player.id);

    const fresh = await container.getWorldSnapshot.execute(actor.userId);
    return {
      ok: true,
      data: {
        snapshot: fresh,
        note: `(${q}, ${r})에 주성 이전 부지 건설을 시작했습니다. (30분 소요)`,
      },
    };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

/**
 * MOD-12: 건설 중인 이전 부지 즉시 완공 (DB 영속화)
 */
export async function instantFinishRelocationPlotAction(): Promise<
  ActionResult<{ readonly snapshot: WorldSnapshotDto; readonly note: string }>
> {
  try {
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
      .select("buildings_json, home_q, home_r")
      .eq("id", player.id)
      .maybeSingle();

    const prevBuildings =
      playerRow?.buildings_json && typeof playerRow.buildings_json === "object"
        ? ({ ...(playerRow.buildings_json as Record<string, unknown>) } as Record<string, unknown>)
        : {};
    const curState = hydrateRelocationState(
      prevBuildings.relocation_state,
      Number(playerRow?.home_q ?? player.homeQ),
      Number(playerRow?.home_r ?? player.homeR)
    );
    if (!curState.activePlot) return { ok: false, error: "건설 중인 이전 부지가 없습니다." };

    const nextState = completePlotImmediately(curState, Date.now());
    await db
      .schema("vertical_game")
      .from("players")
      .update({
        buildings_json: {
          ...prevBuildings,
          relocation_state: nextState,
        },
      })
      .eq("id", player.id);

    const fresh = await container.getWorldSnapshot.execute(actor.userId);
    return {
      ok: true,
      data: {
        snapshot: fresh,
        note: "부지 건설이 완료되었습니다! 지금 바로 [이전]을 실행할 수 있습니다.",
      },
    };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

/**
 * MOD-12: 건설 중인 이전 부지 철거 (DB 영속화)
 */
export async function cancelRelocationPlotAction(): Promise<
  ActionResult<{ readonly snapshot: WorldSnapshotDto; readonly note: string }>
> {
  try {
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
      .select("buildings_json, home_q, home_r")
      .eq("id", player.id)
      .maybeSingle();

    const prevBuildings =
      playerRow?.buildings_json && typeof playerRow.buildings_json === "object"
        ? ({ ...(playerRow.buildings_json as Record<string, unknown>) } as Record<string, unknown>)
        : {};
    const curState = hydrateRelocationState(
      prevBuildings.relocation_state,
      Number(playerRow?.home_q ?? player.homeQ),
      Number(playerRow?.home_r ?? player.homeR)
    );
    const nextState = cancelRelocationPlot(curState);

    await db
      .schema("vertical_game")
      .from("players")
      .update({
        buildings_json: {
          ...prevBuildings,
          relocation_state: nextState,
        },
      })
      .eq("id", player.id);

    const fresh = await container.getWorldSnapshot.execute(actor.userId);
    return { ok: true, data: { snapshot: fresh, note: "건설 중인 이전 부지를 철거했습니다." } };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

/**
 * MOD-12: 완공된 부지로 주성 천도 실행 (home_q/home_r + relocation_state DB 원자 갱신)
 */
export async function executeCastleRelocationAction(): Promise<
  ActionResult<{
    readonly snapshot: WorldSnapshotDto;
    readonly destination: { readonly q: number; readonly r: number };
    readonly note: string;
  }>
> {
  try {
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
      .select("buildings_json, home_q, home_r")
      .eq("id", player.id)
      .maybeSingle();

    const prevBuildings =
      playerRow?.buildings_json && typeof playerRow.buildings_json === "object"
        ? ({ ...(playerRow.buildings_json as Record<string, unknown>) } as Record<string, unknown>)
        : {};
    const curState = hydrateRelocationState(
      prevBuildings.relocation_state,
      Number(playerRow?.home_q ?? player.homeQ),
      Number(playerRow?.home_r ?? player.homeR)
    );

    const res = executeCastleRelocation({ state: curState, nowMs: Date.now() });
    if (!res.ok) return { ok: false, error: res.reason };

    await db
      .schema("vertical_game")
      .from("players")
      .update({
        home_q: res.destination.q,
        home_r: res.destination.r,
        buildings_json: {
          ...prevBuildings,
          relocation_state: res.nextState,
        },
      })
      .eq("id", player.id);

    const fresh = await container.getWorldSnapshot.execute(actor.userId);
    return {
      ok: true,
      data: {
        snapshot: fresh,
        destination: res.destination,
        note: `주성이 (${res.destination.q}, ${res.destination.r})로 이전되었습니다! (이전 쿨타임 24시간)`,
      },
    };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

/**
 * MOD-12: 주성 재기(본 지역 / 지역 선택 + 36시간 정돈 상태) DB 영속 실행
 */
export async function executeCastleResurgenceAction(input: {
  readonly mode: ResurgenceMode;
  readonly targetRegionId?: StartRegionId;
}): Promise<
  ActionResult<{
    readonly snapshot: WorldSnapshotDto;
    readonly destination: { readonly q: number; readonly r: number };
    readonly note: string;
  }>
> {
  try {
    const parsed = z
      .object({
        mode: z.enum(["CURRENT_REGION", "SELECT_REGION"]),
        targetRegionId: z.enum(START_REGION_IDS).optional(),
      })
      .safeParse(input);
    if (!parsed.success) return { ok: false, error: "재기 옵션이 올바르지 않습니다." };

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
      .select("buildings_json, home_q, home_r")
      .eq("id", player.id)
      .maybeSingle();

    const prevBuildings =
      playerRow?.buildings_json && typeof playerRow.buildings_json === "object"
        ? ({ ...(playerRow.buildings_json as Record<string, unknown>) } as Record<string, unknown>)
        : {};
    const curState = hydrateRelocationState(
      prevBuildings.relocation_state,
      Number(playerRow?.home_q ?? player.homeQ),
      Number(playerRow?.home_r ?? player.homeR)
    );

    const res = executeResurgence({
      state: curState,
      mode: parsed.data.mode,
      hasAlliance: Boolean(player.allianceId),
      targetRegionId: parsed.data.targetRegionId,
      nowMs: Date.now(),
    });
    if (!res.ok) return { ok: false, error: res.reason };

    await db
      .schema("vertical_game")
      .from("players")
      .update({
        home_q: res.destination.q,
        home_r: res.destination.r,
        buildings_json: {
          ...prevBuildings,
          relocation_state: res.nextState,
        },
      })
      .eq("id", player.id);

    const fresh = await container.getWorldSnapshot.execute(actor.userId);
    return {
      ok: true,
      data: {
        snapshot: fresh,
        destination: res.destination,
        note: res.enteredReorg
          ? `${res.regionName} (${res.destination.q}, ${res.destination.r})로 재기 완료! 36시간 정돈 상태(-50% PvP 피해)에 진입했습니다.`
          : `${res.regionName} (${res.destination.q}, ${res.destination.r})로 본 지역 재기를 완료했습니다!`,
      },
    };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

/**
 * MOD-12: 6대 직업 선택 DB 영속화
 */
export async function selectProfessionAction(input: {
  readonly professionId: SlgProfessionId;
}): Promise<ActionResult<{ readonly snapshot: WorldSnapshotDto; readonly note: string }>> {
  try {
    const parsed = z.object({ professionId: z.enum(PROFESSION_IDS) }).safeParse(input);
    if (!parsed.success) return { ok: false, error: "선택한 직업이 올바르지 않습니다." };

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

    await db
      .schema("vertical_game")
      .from("players")
      .update({
        buildings_json: {
          ...prevBuildings,
          profession_id: parsed.data.professionId,
        },
      })
      .eq("id", player.id);

    const prof = getProfessionById(parsed.data.professionId);
    const fresh = await container.getWorldSnapshot.execute(actor.userId);
    return {
      ok: true,
      data: {
        snapshot: fresh,
        note: prof
          ? `${prof.icon} 직업 [${prof.name}] 선택 완료! (${prof.roleTag})`
          : "직업 선택이 저장되었습니다.",
      },
    };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

/**
 * MOD-12: 개인 계책 5종 실서버 DB 실행 (풍작/긴급징병/모병/돌진/첩자)
 */
export async function usePersonalStratagemAction(input: {
  readonly stratagemId: PersonalStratagemId;
}): Promise<
  ActionResult<{
    readonly snapshot: WorldSnapshotDto;
    readonly note: string;
    readonly activateChargeBoost: boolean;
  }>
> {
  try {
    const parsed = z.object({ stratagemId: z.enum(STRATAGEM_IDS) }).safeParse(input);
    if (!parsed.success) return { ok: false, error: "개인 계책 종류가 올바르지 않습니다." };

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
      .select("buildings_json, food, wood, iron, stone, reserve_troops, storage_cap")
      .eq("id", player.id)
      .maybeSingle();

    const prevBuildings =
      playerRow?.buildings_json && typeof playerRow.buildings_json === "object"
        ? ({ ...(playerRow.buildings_json as Record<string, unknown>) } as Record<string, unknown>)
        : {};
    const storedStrat =
      prevBuildings.personal_stratagems && typeof prevBuildings.personal_stratagems === "object"
        ? (prevBuildings.personal_stratagems as Partial<PersonalStratagemServerState>)
        : null;
    const todayKey = new Date().toISOString().slice(0, 10);
    const currentCharges = computePersonalStratagemCharges({ stored: storedStrat, todayKey });
    const profId =
      typeof prevBuildings.profession_id === "string"
        ? (prevBuildings.profession_id as SlgProfessionId)
        : null;

    const evalRes = evaluatePersonalStratagemUse({
      stratagemId: parsed.data.stratagemId,
      professionId: profId,
      currentCharges,
    });
    if (!evalRes.ok) return { ok: false, error: evalRes.reason };

    const cap = Math.max(50000, Number(playerRow?.storage_cap ?? player.storageCap ?? 50000));
    const clampRes = (cur: unknown, delta: number) =>
      Math.min(cap, Math.max(0, Math.floor(Number(cur ?? 0) + delta)));
    const primarySquad = snapshot.mySquads[0] ?? null;

    await Promise.all([
      db
        .schema("vertical_game")
        .from("players")
        .update({
          food: clampRes(playerRow?.food ?? player.resources.food, evalRes.resourceEachGain),
          wood: clampRes(playerRow?.wood ?? player.resources.wood, evalRes.resourceEachGain),
          iron: clampRes(playerRow?.iron ?? player.resources.iron, evalRes.resourceEachGain),
          stone: clampRes(playerRow?.stone ?? player.resources.stone, evalRes.resourceEachGain),
          reserve_troops: Math.max(
            0,
            Math.floor(Number(playerRow?.reserve_troops ?? player.reserveTroops ?? 0) + evalRes.reserveTroopsGain)
          ),
          buildings_json: {
            ...prevBuildings,
            personal_stratagems: {
              dayKey: todayKey,
              charges: evalRes.nextCharges,
              chargeBoostActive:
                evalRes.activateChargeBoost || Boolean(storedStrat?.chargeBoostActive),
            },
          },
        })
        .eq("id", player.id),
      evalRes.primarySquadTroopsGain > 0 && primarySquad
        ? db
            .schema("vertical_game")
            .from("squads")
            .update({
              troops_count: Math.min(
                Math.max(primarySquad.maxTroops, primarySquad.troopsCount),
                primarySquad.troopsCount + evalRes.primarySquadTroopsGain
              ),
            })
            .eq("id", primarySquad.id)
        : Promise.resolve(),
    ]);

    const fresh = await container.getWorldSnapshot.execute(actor.userId);
    return {
      ok: true,
      data: {
        snapshot: fresh,
        note: evalRes.note,
        activateChargeBoost: evalRes.activateChargeBoost,
      },
    };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}
