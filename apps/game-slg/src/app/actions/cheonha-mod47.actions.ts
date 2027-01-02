"use server";

import { z } from "zod";
import { createGameContainer } from "@/application/composition-root";
import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
import {
  evaluateAllianceAuctionBid,
  evaluateAllianceAuctionDividend,
  evaluateMilitaryDrillStage,
  evaluateNaturalStaminaRegen,
  evaluatePioneerQuotaAction,
  evaluateSiegeReservation,
  hydrateBasicGuide100State,
  triggerDueSiegeReservations,
  type BasicGuide100ServerState,
  type PioneerQuotaKind,
  type SiegeReservationRole,
} from "@/domain/services/cheonha-basic-guide-100-policy";
import { getGameAdminClient } from "@/infrastructure/supabase/admin";
import type { ActionResult } from "./game.actions";

function toErr(err: unknown): string {
  return err instanceof Error ? err.message : "요청 처리 중 오류가 발생했습니다.";
}

async function loadMod47Context() {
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
    .select("buildings_json, food, wood, stone, iron, gold")
    .eq("id", player.id)
    .maybeSingle();

  const prevBuildings =
    row?.buildings_json && typeof row.buildings_json === "object"
      ? ({ ...(row.buildings_json as Record<string, unknown>) } as Record<string, unknown>)
      : {};

  return { ok: true as const, container, actor, snapshot, player, db, row, prevBuildings };
}

/** MOD-47A: 체력 3분당 1pt 자연 회복 정산 및 마이너스(-) 체력 복구 */
export async function syncNaturalStaminaRegenAction(): Promise<
  ActionResult<{ readonly snapshot: WorldSnapshotDto; readonly state: BasicGuide100ServerState; readonly note: string }>
> {
  try {
    const ctx = await loadMod47Context();
    if (!ctx.ok) return ctx;

    const nowMs = Date.now();
    const state = hydrateBasicGuide100State(ctx.prevBuildings.basic_guide_100, nowMs);
    const firstGen = ctx.snapshot.myGenerals[0];
    const currentStamina = firstGen?.stamina ?? 120;
    const regen = evaluateNaturalStaminaRegen({
      state,
      currentStamina,
      professionId: ctx.player.professionId,
      nowMs,
    });

    if (firstGen && regen.gainedPoints > 0) {
      await ctx.db
        .schema("vertical_game")
        .from("player_generals")
        .update({ stamina: regen.nextStamina })
        .eq("id", firstGen.id)
        .eq("player_id", ctx.player.id);
    }

    const { error } = await ctx.db
      .schema("vertical_game")
      .from("players")
      .update({ buildings_json: { ...ctx.prevBuildings, basic_guide_100: regen.nextState } })
      .eq("id", ctx.player.id);
    if (error) return { ok: false, error: `자연 회복 저장 실패: ${error.message}` };

    const fresh = await ctx.container.getWorldSnapshot.execute(ctx.actor.userId);
    return {
      ok: true,
      data: {
        snapshot: fresh,
        state: regen.nextState,
        note:
          regen.gainedPoints > 0
            ? `⚡ 3분 자연 회복 정산: 체력 +${regen.gainedPoints} (현재 ${regen.nextStamina}/${regen.maxStamina})`
            : `체력 자연 회복 대기 중 (3분당 +1pt · 상한 ${regen.maxStamina})`,
      },
    };
  } catch (err) {
    return { ok: false, error: toErr(err) };
  }
}

/** MOD-47B: 공성 예약 (집결 60분 초과 시 등록 · 60분 전 자동 출발 · 주력/철거 역할) */
export async function reserveSiegeDeploymentAction(input: {
  readonly cityName: string;
  readonly role: SiegeReservationRole;
  readonly leadMinutes: number;
}): Promise<
  ActionResult<{ readonly snapshot: WorldSnapshotDto; readonly state: BasicGuide100ServerState; readonly note: string }>
> {
  try {
    const parsed = z
      .object({
        cityName: z.string().min(1).max(30),
        role: z.enum(["MAIN_FORCE", "DEMOLITION"]),
        leadMinutes: z.number().int().min(10).max(720),
      })
      .safeParse(input);
    if (!parsed.success) return { ok: false, error: "공성 예약 입력값이 올바르지 않습니다." };

    const ctx = await loadMod47Context();
    if (!ctx.ok) return ctx;

    const nowMs = Date.now();
    const state = hydrateBasicGuide100State(ctx.prevBuildings.basic_guide_100, nowMs);
    const evalRes = evaluateSiegeReservation({
      state,
      cityName: parsed.data.cityName,
      role: parsed.data.role,
      siegeStartsAtMs: nowMs + parsed.data.leadMinutes * 60 * 1000,
      nowMs,
      reservationId: `sr_${nowMs % 100000}`,
    });
    if (!evalRes.ok) return { ok: false, error: evalRes.reason };

    const { error } = await ctx.db
      .schema("vertical_game")
      .from("players")
      .update({ buildings_json: { ...ctx.prevBuildings, basic_guide_100: evalRes.nextState } })
      .eq("id", ctx.player.id);
    if (error) return { ok: false, error: `공성 예약 저장 실패: ${error.message}` };

    const fresh = await ctx.container.getWorldSnapshot.execute(ctx.actor.userId);
    return { ok: true, data: { snapshot: fresh, state: evalRes.nextState, note: evalRes.note } };
  } catch (err) {
    return { ok: false, error: toErr(err) };
  }
}

/** MOD-47B-2: 공성 60분 전 도래한 예약 부대 자동 출발 처리 */
export async function triggerDueSiegeAutoDepartsAction(): Promise<
  ActionResult<{ readonly snapshot: WorldSnapshotDto; readonly state: BasicGuide100ServerState; readonly note: string }>
> {
  try {
    const ctx = await loadMod47Context();
    if (!ctx.ok) return ctx;

    const nowMs = Date.now();
    const state = hydrateBasicGuide100State(ctx.prevBuildings.basic_guide_100, nowMs);
    const { departedCount, nextState } = triggerDueSiegeReservations(state, nowMs);
    if (departedCount === 0) {
      return { ok: false, error: "아직 공성 60분 전 자동 출발 시각이 도래한 예약이 없습니다." };
    }

    const { error } = await ctx.db
      .schema("vertical_game")
      .from("players")
      .update({ buildings_json: { ...ctx.prevBuildings, basic_guide_100: nextState } })
      .eq("id", ctx.player.id);
    if (error) return { ok: false, error: `자동 출발 반영 실패: ${error.message}` };

    const fresh = await ctx.container.getWorldSnapshot.execute(ctx.actor.userId);
    return {
      ok: true,
      data: {
        snapshot: fresh,
        state: nextState,
        note: `🚀 공성 60분 전 자동 출발 ${departedCount}건 실행 완료!`,
      },
    };
  } catch (err) {
    return { ok: false, error: toErr(err) };
  }
}

/** MOD-47C: 군사훈련 4·9관문 수동 군량 보상(자동 불가) & 일일 실패 5회 제한 */
export async function attemptMilitaryDrillStageAction(input: {
  readonly chapter: number;
  readonly stage: number;
  readonly isAutoDrill: boolean;
  readonly won: boolean;
}): Promise<
  ActionResult<{ readonly snapshot: WorldSnapshotDto; readonly state: BasicGuide100ServerState; readonly note: string }>
> {
  try {
    const parsed = z
      .object({
        chapter: z.number().int().min(1).max(10),
        stage: z.number().int().min(1).max(10),
        isAutoDrill: z.boolean(),
        won: z.boolean(),
      })
      .safeParse(input);
    if (!parsed.success) return { ok: false, error: "군사훈련 관문 입력이 올바르지 않습니다." };

    const ctx = await loadMod47Context();
    if (!ctx.ok) return ctx;

    const state = hydrateBasicGuide100State(ctx.prevBuildings.basic_guide_100, Date.now());
    const evalRes = evaluateMilitaryDrillStage({ state, ...parsed.data });
    if (!evalRes.ok) return { ok: false, error: evalRes.reason };

    const curFood = Math.floor(Number(ctx.row?.food ?? ctx.player.resources.food ?? 0));
    const { error } = await ctx.db
      .schema("vertical_game")
      .from("players")
      .update({
        food: curFood + evalRes.foodReward,
        buildings_json: { ...ctx.prevBuildings, basic_guide_100: evalRes.nextState },
      })
      .eq("id", ctx.player.id);
    if (error) return { ok: false, error: `군사훈련 결과 저장 실패: ${error.message}` };

    const fresh = await ctx.container.getWorldSnapshot.execute(ctx.actor.userId);
    return { ok: true, data: { snapshot: fresh, state: evalRes.nextState, note: evalRes.note } };
  } catch (err) {
    return { ok: false, error: toErr(err) };
  }
}

/** MOD-47D: 개척 누적/일일 한도 실행 (역도 6회 · 내성 둔전 20회 · 군둔 채굴 타직업 1회/병참 2회) */
export async function claimPioneerQuotaAction(input: {
  readonly kind: PioneerQuotaKind;
}): Promise<
  ActionResult<{ readonly snapshot: WorldSnapshotDto; readonly state: BasicGuide100ServerState; readonly note: string }>
> {
  try {
    const parsed = z
      .object({ kind: z.enum(["BANDIT_HUNT", "INNER_TUNTIAN", "ALLIANCE_MINE"]) })
      .safeParse(input);
    if (!parsed.success) return { ok: false, error: "개척 활동 유형이 올바르지 않습니다." };

    const ctx = await loadMod47Context();
    if (!ctx.ok) return ctx;

    const state = hydrateBasicGuide100State(ctx.prevBuildings.basic_guide_100, Date.now());
    const prof = String(ctx.player.professionId ?? "").toUpperCase();
    const isLogistics = prof === "SIKONG" || prof === "LOGISTICS" || prof === "QUARTERMASTER";
    const evalRes = evaluatePioneerQuotaAction({
      state,
      kind: parsed.data.kind,
      isLogisticsProfession: isLogistics,
    });
    if (!evalRes.ok) return { ok: false, error: evalRes.reason };

    const curFood = Math.floor(Number(ctx.row?.food ?? ctx.player.resources.food ?? 0));
    const curWood = Math.floor(Number(ctx.row?.wood ?? ctx.player.resources.wood ?? 0));
    const { error } = await ctx.db
      .schema("vertical_game")
      .from("players")
      .update({
        food: curFood + evalRes.resourceGain,
        wood: curWood + Math.floor(evalRes.resourceGain / 2),
        buildings_json: { ...ctx.prevBuildings, basic_guide_100: evalRes.nextState },
      })
      .eq("id", ctx.player.id);
    if (error) return { ok: false, error: `개척 활동 저장 실패: ${error.message}` };

    const fresh = await ctx.container.getWorldSnapshot.execute(ctx.actor.userId);
    return { ok: true, data: { snapshot: fresh, state: evalRes.nextState, note: evalRes.note } };
  } catch (err) {
    return { ok: false, error: toErr(err) };
  }
}

/** MOD-47E: 반란군 숙청 & 동맹 경매 옥석 입찰 → 책자 획득 & 경매 풀 적립 */
export async function bidAllianceAuctionAction(input: {
  readonly jadeBid: number;
}): Promise<
  ActionResult<{ readonly snapshot: WorldSnapshotDto; readonly state: BasicGuide100ServerState; readonly note: string }>
> {
  try {
    const parsed = z.object({ jadeBid: z.number().int().min(100).max(50000) }).safeParse(input);
    if (!parsed.success) return { ok: false, error: "입찰 옥석은 100 이상 입력해 주세요." };

    const ctx = await loadMod47Context();
    if (!ctx.ok) return ctx;

    const state = hydrateBasicGuide100State(ctx.prevBuildings.basic_guide_100, Date.now());
    const evalRes = evaluateAllianceAuctionBid({ state, jadeBid: parsed.data.jadeBid });
    if (!evalRes.ok) return { ok: false, error: evalRes.reason };

    const { error } = await ctx.db
      .schema("vertical_game")
      .from("players")
      .update({ buildings_json: { ...ctx.prevBuildings, basic_guide_100: evalRes.nextState } })
      .eq("id", ctx.player.id);
    if (error) return { ok: false, error: `동맹 경매 입찰 저장 실패: ${error.message}` };

    const fresh = await ctx.container.getWorldSnapshot.execute(ctx.actor.userId);
    return { ok: true, data: { snapshot: fresh, state: evalRes.nextState, note: evalRes.note } };
  } catch (err) {
    return { ok: false, error: toErr(err) };
  }
}

/** MOD-47E-2: 동맹 경매 주간 공헌도·무훈 비례 황금 배당 수령 */
export async function claimAllianceAuctionDividendAction(): Promise<
  ActionResult<{ readonly snapshot: WorldSnapshotDto; readonly state: BasicGuide100ServerState; readonly note: string }>
> {
  try {
    const ctx = await loadMod47Context();
    if (!ctx.ok) return ctx;

    const state = hydrateBasicGuide100State(ctx.prevBuildings.basic_guide_100, Date.now());
    const evalRes = evaluateAllianceAuctionDividend({
      state,
      weeklyContribution: Math.max(5_000, (ctx.player.fameMaxTiles ?? 10) * 500),
      weeklyMerit: Math.max(2_000, ctx.player.meritPoints ?? 0),
    });
    if (!evalRes.ok) return { ok: false, error: evalRes.reason };

    const curGold = Math.floor(Number(ctx.row?.gold ?? ctx.player.resources.gold ?? 0));
    const { error } = await ctx.db
      .schema("vertical_game")
      .from("players")
      .update({
        gold: curGold + evalRes.goldDividend,
        buildings_json: { ...ctx.prevBuildings, basic_guide_100: evalRes.nextState },
      })
      .eq("id", ctx.player.id);
    if (error) return { ok: false, error: `황금 배당 저장 실패: ${error.message}` };

    const fresh = await ctx.container.getWorldSnapshot.execute(ctx.actor.userId);
    return { ok: true, data: { snapshot: fresh, state: evalRes.nextState, note: evalRes.note } };
  } catch (err) {
    return { ok: false, error: toErr(err) };
  }
}
