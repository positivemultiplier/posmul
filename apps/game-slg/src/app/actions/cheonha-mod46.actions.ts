"use server";

import { z } from "zod";
import { createGameContainer } from "@/application/composition-root";
import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
import {
  evaluateBrewOmizaPill,
  evaluateCreateSeasonWarband,
  evaluateLockWarbandStartRegion,
  evaluateOuterFoodTileRaid,
  hydrateS1FinishingState,
  splitReadyLandDevelopments,
  type S1FinishingServerState,
} from "@/domain/services/cheonha-s1-finishing-policy";
import { getGameAdminClient } from "@/infrastructure/supabase/admin";
import type { ActionResult } from "./game.actions";

function toErr(err: unknown): string {
  return err instanceof Error ? err.message : "요청 처리 중 오류가 발생했습니다.";
}

async function loadPlayerRow() {
  const container = createGameContainer();
  const actor = await container.authPort.getCurrentActor();
  if (!actor) return { ok: false as const, error: "로그인이 필요합니다." };
  const snapshot = await container.getWorldSnapshot.execute(actor.userId);
  const player = snapshot.myPlayer;
  if (!player) return { ok: false as const, error: "군주 정보를 찾을 수 없습니다." };

  const db = getGameAdminClient();
  const { data: row } = await db
    .schema("vertical_game")
    .from("players")
    .select("buildings_json, gold")
    .eq("id", player.id)
    .maybeSingle();

  const prevBuildings =
    row?.buildings_json && typeof row.buildings_json === "object"
      ? ({ ...(row.buildings_json as Record<string, unknown>) } as Record<string, unknown>)
      : {};

  return { ok: true as const, container, actor, snapshot, player, db, row, prevBuildings };
}

/** MOD-46A: 5분 타이머가 완료된 토지 개발건 일괄 DB 승급 확정 */
export async function finalizePendingLandDevelopmentsAction(): Promise<
  ActionResult<{ readonly snapshot: WorldSnapshotDto; readonly state: S1FinishingServerState; readonly note: string }>
> {
  try {
    const ctx = await loadPlayerRow();
    if (!ctx.ok) return ctx;

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const state = hydrateS1FinishingState(ctx.prevBuildings.s1_finishing, nowMs);
    const { ready, remaining } = splitReadyLandDevelopments(state, nowMs);

    if (ready.length === 0) {
      return { ok: false, error: "아직 5분 대기 시간이 완료된 토지 개발건이 없습니다." };
    }

    for (const item of ready) {
      await ctx.db
        .schema("vertical_game")
        .from("hex_tiles")
        .update({ resource_level: item.targetLevel, updated_at: nowIso })
        .eq("season_id", ctx.snapshot.season.id)
        .eq("q", item.q)
        .eq("r", item.r)
        .eq("owner_player_id", ctx.player.id)
        .is("city_id", null);
    }

    const nextState: S1FinishingServerState = { ...state, pendingLandDevs: remaining };
    await ctx.db
      .schema("vertical_game")
      .from("players")
      .update({ buildings_json: { ...ctx.prevBuildings, s1_finishing: nextState } })
      .eq("id", ctx.player.id);

    const fresh = await ctx.container.getWorldSnapshot.execute(ctx.actor.userId);
    return {
      ok: true,
      data: {
        snapshot: fresh,
        state: nextState,
        note: `🌱 5분 대기 완료 토지 개발 ${ready.length}건(Lv.${ready.map((r) => r.targetLevel).join(", ")}) 승급 확정!`,
      },
    };
  } catch (err) {
    return { ok: false, error: toErr(err) };
  }
}

/** MOD-46B: 청낭 칭호별 일반 오미자(+30) / 정품 오미자(+60) 등급 차등 조제 */
export async function brewOmizaPillAction(): Promise<
  ActionResult<{ readonly snapshot: WorldSnapshotDto; readonly state: S1FinishingServerState; readonly note: string }>
> {
  try {
    const ctx = await loadPlayerRow();
    if (!ctx.ok) return ctx;

    const nowMs = Date.now();
    const state = hydrateS1FinishingState(ctx.prevBuildings.s1_finishing, nowMs);
    const prof = String(ctx.player.professionId ?? "").toUpperCase();
    const isQingNang = prof === "QINGNANG" || prof === "MEDIC" || prof === "HEALER";
    const professionTier = isQingNang ? 2 : 1;

    const evalRes = evaluateBrewOmizaPill({
      state,
      isQingNangProfession: isQingNang,
      professionTier,
    });
    if (!evalRes.ok) return { ok: false, error: evalRes.reason };

    const { error } = await ctx.db
      .schema("vertical_game")
      .from("players")
      .update({ buildings_json: { ...ctx.prevBuildings, s1_finishing: evalRes.nextState } })
      .eq("id", ctx.player.id);
    if (error) return { ok: false, error: `오미자 조제 저장 실패: ${error.message}` };

    const fresh = await ctx.container.getWorldSnapshot.execute(ctx.actor.userId);
    return { ok: true, data: { snapshot: fresh, state: evalRes.nextState, note: evalRes.note } };
  } catch (err) {
    return { ok: false, error: toErr(err) };
  }
}

/** MOD-46C: 성 밖 군량지 약탈 디버프 기록(-50% · 60분) */
export async function recordOuterFoodTileRaidAction(input: {
  readonly tileKey: string;
}): Promise<ActionResult<{ readonly snapshot: WorldSnapshotDto; readonly state: S1FinishingServerState; readonly note: string }>> {
  try {
    const parsed = z.object({ tileKey: z.string().min(1).max(30) }).safeParse(input);
    if (!parsed.success) return { ok: false, error: "성 밖 군량지 좌표가 올바르지 않습니다." };

    const ctx = await loadPlayerRow();
    if (!ctx.ok) return ctx;

    const nowMs = Date.now();
    const state = hydrateS1FinishingState(ctx.prevBuildings.s1_finishing, nowMs);
    const evalRes = evaluateOuterFoodTileRaid({
      state,
      tileKey: parsed.data.tileKey,
      isInnerCastleLand: false,
      nowMs,
    });
    if (!evalRes.ok) return { ok: false, error: evalRes.reason };

    const { error } = await ctx.db
      .schema("vertical_game")
      .from("players")
      .update({ buildings_json: { ...ctx.prevBuildings, s1_finishing: evalRes.nextState } })
      .eq("id", ctx.player.id);
    if (error) return { ok: false, error: `약탈 기록 저장 실패: ${error.message}` };

    const fresh = await ctx.container.getWorldSnapshot.execute(ctx.actor.userId);
    return { ok: true, data: { snapshot: fresh, state: evalRes.nextState, note: evalRes.note } };
  } catch (err) {
    return { ok: false, error: toErr(err) };
  }
}

/** MOD-46D: S1→S2 경기 구역 전투부대 창설 (100 황금 · 200명 정원 · 기타 구역 20명) */
export async function createSeasonWarbandAction(input: {
  readonly warbandName: string;
}): Promise<ActionResult<{ readonly snapshot: WorldSnapshotDto; readonly state: S1FinishingServerState; readonly note: string }>> {
  try {
    const parsed = z.object({ warbandName: z.string().min(1).max(20) }).safeParse(input);
    if (!parsed.success) return { ok: false, error: "전투부대 이름은 1~20자로 입력해 주세요." };

    const ctx = await loadPlayerRow();
    if (!ctx.ok) return ctx;

    const nowMs = Date.now();
    const state = hydrateS1FinishingState(ctx.prevBuildings.s1_finishing, nowMs);
    const curGold = Math.floor(Number(ctx.row?.gold ?? ctx.player.resources.gold ?? 0));
    const evalRes = evaluateCreateSeasonWarband({
      state,
      warbandName: parsed.data.warbandName,
      currentGold: curGold,
      warbandId: `wb_${ctx.player.id.slice(0, 8)}_${nowMs % 10000}`,
    });
    if (!evalRes.ok) return { ok: false, error: evalRes.reason };

    const { error } = await ctx.db
      .schema("vertical_game")
      .from("players")
      .update({
        gold: Math.max(0, curGold - evalRes.goldCost),
        buildings_json: { ...ctx.prevBuildings, s1_finishing: evalRes.nextState },
      })
      .eq("id", ctx.player.id);
    if (error) return { ok: false, error: `전투부대 창설 저장 실패: ${error.message}` };

    const fresh = await ctx.container.getWorldSnapshot.execute(ctx.actor.userId);
    return { ok: true, data: { snapshot: fresh, state: evalRes.nextState, note: evalRes.note } };
  } catch (err) {
    return { ok: false, error: toErr(err) };
  }
}

/** MOD-46E: S1→S2 전투부대 대장 시작 지역 선점 */
export async function lockWarbandStartRegionAction(input: {
  readonly regionName: string;
}): Promise<ActionResult<{ readonly snapshot: WorldSnapshotDto; readonly state: S1FinishingServerState; readonly note: string }>> {
  try {
    const parsed = z.object({ regionName: z.string().min(1).max(20) }).safeParse(input);
    if (!parsed.success) return { ok: false, error: "시작 지역을 선택해 주세요." };

    const ctx = await loadPlayerRow();
    if (!ctx.ok) return ctx;

    const state = hydrateS1FinishingState(ctx.prevBuildings.s1_finishing, Date.now());
    const evalRes = evaluateLockWarbandStartRegion({
      state,
      regionName: parsed.data.regionName,
    });
    if (!evalRes.ok) return { ok: false, error: evalRes.reason };

    const { error } = await ctx.db
      .schema("vertical_game")
      .from("players")
      .update({ buildings_json: { ...ctx.prevBuildings, s1_finishing: evalRes.nextState } })
      .eq("id", ctx.player.id);
    if (error) return { ok: false, error: `시작 지역 선점 저장 실패: ${error.message}` };

    const fresh = await ctx.container.getWorldSnapshot.execute(ctx.actor.userId);
    return { ok: true, data: { snapshot: fresh, state: evalRes.nextState, note: evalRes.note } };
  } catch (err) {
    return { ok: false, error: toErr(err) };
  }
}
