"use server";

import { z } from "zod";
import { createGameContainer } from "@/application/composition-root";
import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
import {
  evaluateAllianceFederationAction,
  evaluateChangeProfessionAction,
  evaluateDongZhuoEngagement,
  evaluateFastConscriptAction,
  hydrateS1CoreSystemsState,
  type DongZhuoTargetKind,
  type FastConscriptMethod,
  type S1CoreSystemsServerState,
  type S1ProfessionId,
} from "@/domain/services/cheonha-s1-core-systems-policy";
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
    .select("buildings_json, food, wood, iron, stone, reserve_troops, merit_points, created_at")
    .eq("id", player.id)
    .maybeSingle();

  const prevBuildings =
    row?.buildings_json && typeof row.buildings_json === "object"
      ? ({ ...(row.buildings_json as Record<string, unknown>) } as Record<string, unknown>)
      : {};

  return { ok: true as const, container, actor, snapshot, player, db, row, prevBuildings };
}

/** MOD-45A: 동맹 연합 체결 & 멤버 전출 예약 (맹주 전용 · 48h 쿨 · 8h 후 적용) */
export async function executeAllianceFederationAction(input: {
  readonly partnerAllianceName: string;
  readonly transferMemberName?: string;
}): Promise<ActionResult<{ readonly snapshot: WorldSnapshotDto; readonly state: S1CoreSystemsServerState; readonly note: string }>> {
  try {
    const parsed = z
      .object({
        partnerAllianceName: z.string().min(1).max(20),
        transferMemberName: z.string().max(20).optional(),
      })
      .safeParse(input);
    if (!parsed.success) return { ok: false, error: "동맹 연합 파라미터가 올바르지 않습니다." };

    const ctx = await loadPlayerRow();
    if (!ctx.ok) return ctx;
    const myAlliance = ctx.snapshot.alliances.find((a) => a.id === ctx.player.allianceId);
    if (!myAlliance) return { ok: false, error: "동맹에 소속되어 있어야 연합을 진행할 수 있습니다." };

    const nowMs = Date.now();
    const state = hydrateS1CoreSystemsState(ctx.prevBuildings.s1_core_systems, nowMs);
    const evalRes = evaluateAllianceFederationAction({
      state,
      isAllianceLeader: myAlliance.leaderPlayerId === ctx.player.id,
      partnerAllianceName: parsed.data.partnerAllianceName,
      transferMemberName: parsed.data.transferMemberName,
      nowMs,
    });
    if (!evalRes.ok) return { ok: false, error: evalRes.reason };

    const { error } = await ctx.db
      .schema("vertical_game")
      .from("players")
      .update({
        buildings_json: { ...ctx.prevBuildings, s1_core_systems: evalRes.nextState },
      })
      .eq("id", ctx.player.id);
    if (error) return { ok: false, error: `동맹 연합 저장 실패: ${error.message}` };

    const fresh = await ctx.container.getWorldSnapshot.execute(ctx.actor.userId);
    return { ok: true, data: { snapshot: fresh, state: evalRes.nextState, note: evalRes.note } };
  } catch (err) {
    return { ok: false, error: toErr(err) };
  }
}

/** MOD-45B: 직업 변경 (S1 최대 2회 · 직업 스킬 쿨타임 중 불가 · 4자원 소모) */
export async function changeS1ProfessionAction(input: {
  readonly targetProfessionId: S1ProfessionId;
}): Promise<ActionResult<{ readonly snapshot: WorldSnapshotDto; readonly state: S1CoreSystemsServerState; readonly note: string }>> {
  try {
    const parsed = z
      .object({
        targetProfessionId: z.enum(["SIKONG", "QINGNANG", "ZHENJUN", "TIANGONG", "SHENXING", "QIZUO"]),
      })
      .safeParse(input);
    if (!parsed.success) return { ok: false, error: "직업 ID가 올바르지 않습니다." };

    const ctx = await loadPlayerRow();
    if (!ctx.ok) return ctx;

    const nowMs = Date.now();
    const state = hydrateS1CoreSystemsState(ctx.prevBuildings.s1_core_systems, nowMs);
    const createdMs = typeof ctx.row?.created_at === "string" ? Date.parse(ctx.row.created_at) : 0;
    const serverOpenDays = createdMs > 0 ? Math.max(1, Math.floor((nowMs - createdMs) / 86_400_000) + 1) : 3;

    const curFood = Math.floor(Number(ctx.row?.food ?? ctx.player.resources.food ?? 0));
    const curWood = Math.floor(Number(ctx.row?.wood ?? ctx.player.resources.wood ?? 0));
    const curIron = Math.floor(Number(ctx.row?.iron ?? ctx.player.resources.iron ?? 0));
    const curStone = Math.floor(Number(ctx.row?.stone ?? ctx.player.resources.stone ?? 0));

    const evalRes = evaluateChangeProfessionAction({
      state,
      currentProfessionId: ctx.player.professionId ?? null,
      targetProfessionId: parsed.data.targetProfessionId,
      hasActiveSkillCooldown: false,
      serverOpenDays,
      resources: { food: curFood, wood: curWood, iron: curIron, stone: curStone },
    });
    if (!evalRes.ok) return { ok: false, error: evalRes.reason };

    const { error } = await ctx.db
      .schema("vertical_game")
      .from("players")
      .update({
        food: Math.max(0, curFood - evalRes.costEach),
        wood: Math.max(0, curWood - evalRes.costEach),
        iron: Math.max(0, curIron - evalRes.costEach),
        stone: Math.max(0, curStone - evalRes.costEach),
        buildings_json: {
          ...ctx.prevBuildings,
          profession_id: parsed.data.targetProfessionId,
          s1_core_systems: evalRes.nextState,
        },
      })
      .eq("id", ctx.player.id);
    if (error) return { ok: false, error: `직업 변경 저장 실패: ${error.message}` };

    const fresh = await ctx.container.getWorldSnapshot.execute(ctx.actor.userId);
    return { ok: true, data: { snapshot: fresh, state: evalRes.nextState, note: evalRes.note } };
  } catch (err) {
    return { ok: false, error: toErr(err) };
  }
}

/** MOD-45C: 빠른 징병 3대 방식 (내성 징병소 / 동맹 성지 / 동맹 주둔지 막사) */
export async function executeFastConscriptAction(input: {
  readonly method: FastConscriptMethod;
}): Promise<ActionResult<{ readonly snapshot: WorldSnapshotDto; readonly state: S1CoreSystemsServerState; readonly note: string }>> {
  try {
    const parsed = z.object({ method: z.enum(["INNER_BARRACKS", "ALLIANCE_CITY", "ALLIANCE_CAMP_TENT"]) }).safeParse(input);
    if (!parsed.success) return { ok: false, error: "빠른 징병 방식이 올바르지 않습니다." };

    const ctx = await loadPlayerRow();
    if (!ctx.ok) return ctx;

    const nowMs = Date.now();
    const state = hydrateS1CoreSystemsState(ctx.prevBuildings.s1_core_systems, nowMs);
    const curFood = Math.floor(Number(ctx.row?.food ?? ctx.player.resources.food ?? 0));
    const curReserve = Math.floor(Number(ctx.row?.reserve_troops ?? ctx.player.reserveTroops ?? 0));
    const hasAllianceCity = Boolean(
      ctx.player.allianceId && ctx.snapshot.cities.some((c) => c.ownerAllianceId === ctx.player.allianceId)
    );

    const evalRes = evaluateFastConscriptAction({
      state,
      method: parsed.data.method,
      hasAlliance: Boolean(ctx.player.allianceId),
      hasAllianceCity,
      currentFood: curFood,
      currentReserveTroops: curReserve,
    });
    if (!evalRes.ok) return { ok: false, error: evalRes.reason };

    const { error } = await ctx.db
      .schema("vertical_game")
      .from("players")
      .update({
        food: Math.max(0, curFood - evalRes.foodCost),
        reserve_troops: Math.max(0, curReserve - evalRes.reserveCost + evalRes.troopsGained),
        buildings_json: { ...ctx.prevBuildings, s1_core_systems: evalRes.nextState },
      })
      .eq("id", ctx.player.id);
    if (error) return { ok: false, error: `빠른 징병 저장 실패: ${error.message}` };

    const fresh = await ctx.container.getWorldSnapshot.execute(ctx.actor.userId);
    return { ok: true, data: { snapshot: fresh, state: evalRes.nextState, note: evalRes.note } };
  } catch (err) {
    return { ok: false, error: toErr(err) };
  }
}

/** MOD-45D: 신규 S1 동탁 부대 토벌 (체력 소모 0 · 주간 무훈 40,000 상한) */
export async function engageDongZhuoForceAction(input: {
  readonly targetKind: DongZhuoTargetKind;
}): Promise<ActionResult<{ readonly snapshot: WorldSnapshotDto; readonly state: S1CoreSystemsServerState; readonly note: string }>> {
  try {
    const parsed = z.object({ targetKind: z.enum(["VANGUARD", "GARRISON", "CAMP", "FORTRESS"]) }).safeParse(input);
    if (!parsed.success) return { ok: false, error: "동탁 부대 대상이 올바르지 않습니다." };

    const ctx = await loadPlayerRow();
    if (!ctx.ok) return ctx;

    const nowMs = Date.now();
    const state = hydrateS1CoreSystemsState(ctx.prevBuildings.s1_core_systems, nowMs);
    const evalRes = evaluateDongZhuoEngagement({ state, targetKind: parsed.data.targetKind });
    const curMerit = Math.floor(Number(ctx.row?.merit_points ?? ctx.player.meritPoints ?? 0));

    const { error } = await ctx.db
      .schema("vertical_game")
      .from("players")
      .update({
        merit_points: curMerit + evalRes.meritGained,
        buildings_json: { ...ctx.prevBuildings, s1_core_systems: evalRes.nextState },
      })
      .eq("id", ctx.player.id);
    if (error) return { ok: false, error: `동탁 부대 교전 저장 실패: ${error.message}` };

    const fresh = await ctx.container.getWorldSnapshot.execute(ctx.actor.userId);
    return { ok: true, data: { snapshot: fresh, state: evalRes.nextState, note: evalRes.note } };
  } catch (err) {
    return { ok: false, error: toErr(err) };
  }
}
