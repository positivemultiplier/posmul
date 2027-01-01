"use server";

import { z } from "zod";
import { createGameContainer } from "@/application/composition-root";
import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
import {
  evaluateAllianceCityRelocation,
  evaluateGreenTileDonation,
  evaluateSiegeDelegationPlan,
} from "@/domain/services/cheonha-siege-and-fief-policy";
import { getGameAdminClient } from "@/infrastructure/supabase/admin";
import type { ActionResult } from "./game.actions";

function toErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : "요청 처리 중 오류가 발생했습니다.";
}

async function resolveMod09PlayerContext() {
  const container = createGameContainer();
  const actor = await container.authPort.getCurrentActor();
  if (!actor) throw new Error("로그인이 필요합니다.");
  const snapshot = await container.getWorldSnapshot.execute(actor.userId);
  const player = snapshot.myPlayer;
  if (!player) throw new Error("시즌에 참전한 군주 정보를 찾을 수 없습니다.");

  const db = getGameAdminClient();
  const { data: playerRow } = await db
    .schema("vertical_game")
    .from("players")
    .select("buildings_json, gold, merit_points")
    .eq("id", player.id)
    .maybeSingle();

  const prevBuildings =
    playerRow?.buildings_json && typeof playerRow.buildings_json === "object"
      ? ({ ...(playerRow.buildings_json as Record<string, unknown>) } as Record<string, unknown>)
      : {};

  return {
    container,
    actor,
    db,
    snapshot,
    player,
    prevBuildings,
    goldBalance: Math.floor(Number(playerRow?.gold ?? player.resources.gold)),
    meritPoints: Math.floor(Number(playerRow?.merit_points ?? player.meritPoints ?? 0)),
  };
}

/**
 * MOD-09: 실서버 DB 영속 예약 공성(60분 전 자동 출진) 및 부대/징병 위탁 등록
 */
export async function saveSiegeDelegationAction(input: {
  readonly cityId: string;
  readonly delayMinutes: number;
  readonly squadIds: ReadonlyArray<string>;
  readonly garrisonDelegated: boolean;
  readonly recruitDelegated: boolean;
}): Promise<ActionResult<{ readonly snapshot: WorldSnapshotDto; readonly note: string }>> {
  try {
    const parsed = z
      .object({
        cityId: z.string().min(1).max(80),
        delayMinutes: z.number().int().min(5).max(1440),
        squadIds: z.array(z.string().uuid()).min(1).max(5),
        garrisonDelegated: z.boolean(),
        recruitDelegated: z.boolean(),
      })
      .safeParse(input);
    if (!parsed.success) return { ok: false, error: "예약 공성 입력값이 올바르지 않습니다." };

    const ctx = await resolveMod09PlayerContext();
    const city = ctx.snapshot.cities.find((c) => c.id === parsed.data.cityId);
    if (!city) return { ok: false, error: "대상 성지를 찾을 수 없습니다." };

    const nowMs = Date.now();
    const rallyAtMs = nowMs + parsed.data.delayMinutes * 60 * 1000;
    const plan = evaluateSiegeDelegationPlan({
      rallyAtMs,
      nowMs,
      squadCount: parsed.data.squadIds.length,
      garrisonDelegated: parsed.data.garrisonDelegated,
      recruitDelegated: parsed.data.recruitDelegated,
    });
    if (!plan.ok || !plan.autoMarchAtIso) return { ok: false, error: plan.reason };

    const nextDelegation = {
      cityId: city.id,
      cityName: city.name,
      cityQ: city.centerQ,
      cityR: city.centerR,
      rallyAtIso: new Date(rallyAtMs).toISOString(),
      autoMarchAtIso: plan.autoMarchAtIso,
      squadIds: parsed.data.squadIds,
      garrisonDelegated: parsed.data.garrisonDelegated,
      recruitDelegated: parsed.data.recruitDelegated,
      updatedAtIso: new Date(nowMs).toISOString(),
    };

    const { error } = await ctx.db
      .schema("vertical_game")
      .from("players")
      .update({
        buildings_json: {
          ...ctx.prevBuildings,
          siege_delegation: nextDelegation,
        },
      })
      .eq("id", ctx.player.id);
    if (error) return { ok: false, error: `예약 공성 DB 저장 실패: ${error.message}` };

    const fresh = await ctx.container.getWorldSnapshot.execute(ctx.actor.userId);
    return {
      ok: true,
      data: {
        snapshot: fresh,
        note: `${city.name} ${plan.activeDelegationSummary} 완료 (${plan.reason})`,
      },
    };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

/**
 * MOD-09: 실서버 DB 영속 예약 공성 / 위탁 해제
 */
export async function cancelSiegeDelegationAction(): Promise<
  ActionResult<{ readonly snapshot: WorldSnapshotDto; readonly note: string }>
> {
  try {
    const ctx = await resolveMod09PlayerContext();
    const nextBuildings = { ...ctx.prevBuildings };
    delete nextBuildings.siege_delegation;

    const { error } = await ctx.db
      .schema("vertical_game")
      .from("players")
      .update({ buildings_json: nextBuildings })
      .eq("id", ctx.player.id);
    if (error) return { ok: false, error: `예약 공성 해제 실패: ${error.message}` };

    const fresh = await ctx.container.getWorldSnapshot.execute(ctx.actor.userId);
    return { ok: true, data: { snapshot: fresh, note: "예약 공성 및 위탁 설정을 해제했습니다." } };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

/**
 * MOD-09: 실서버 DB 영속 동맹 성지 6칸 내 천도 & 봉읍(封邑) 해금
 */
export async function relocateToAllianceCityFiefAction(input: {
  readonly cityId: string;
}): Promise<ActionResult<{ readonly snapshot: WorldSnapshotDto; readonly note: string }>> {
  try {
    const parsed = z.object({ cityId: z.string().min(1).max(80) }).safeParse(input);
    if (!parsed.success) return { ok: false, error: "천도할 성지 ID가 올바르지 않습니다." };

    const ctx = await resolveMod09PlayerContext();
    const city = ctx.snapshot.cities.find((c) => c.id === parsed.data.cityId);
    if (!city) return { ok: false, error: "대상 동맹 성지를 찾을 수 없습니다." };

    const mapSize = Math.max(40, ctx.snapshot.season.mapSize ?? 120);
    const targetQ = Math.max(4, Math.min(mapSize - 5, city.centerQ + 3));
    const targetR = Math.max(4, Math.min(mapSize - 5, city.centerR + 2));

    const check = evaluateAllianceCityRelocation({
      cityQ: city.centerQ,
      cityR: city.centerR,
      targetQ,
      targetR,
      cityOwnerAllianceId: city.ownerAllianceId,
      playerAllianceId: ctx.player.allianceId,
      nowMs: Date.now(),
      speedMultiplier: ctx.snapshot.season.speedMultiplier,
    });
    if (!check.ok) return { ok: false, error: check.reason };

    const prevFief =
      ctx.prevBuildings.fief_relocation && typeof ctx.prevBuildings.fief_relocation === "object"
        ? (ctx.prevBuildings.fief_relocation as Record<string, unknown>)
        : {};

    const nextFief = {
      ...prevFief,
      fiefUnlocked: true,
      cityId: city.id,
      cityName: city.name,
      targetQ,
      targetR,
      completesAtIso: check.completesAtIso,
    };

    const { error } = await ctx.db
      .schema("vertical_game")
      .from("players")
      .update({
        home_q: targetQ,
        home_r: targetR,
        buildings_json: {
          ...ctx.prevBuildings,
          fief_relocation: nextFief,
        },
      })
      .eq("id", ctx.player.id);
    if (error) return { ok: false, error: `봉읍 천도 DB 저장 실패: ${error.message}` };

    const fresh = await ctx.container.getWorldSnapshot.execute(ctx.actor.userId);
    return {
      ok: true,
      data: {
        snapshot: fresh,
        note: `${city.name} 인근 (${targetQ}, ${targetR}) 봉읍 천도 완료! 녹와 기부가 해금되었습니다.`,
      },
    };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

/**
 * MOD-09: 실서버 DB 영속 봉읍 녹와(綠瓦) 동맹 기부 (동전 500 -> 전공 +120 · 동맹 기여 +200 · 일 5회)
 */
export async function donateFiefGreenTileAction(): Promise<
  ActionResult<{ readonly snapshot: WorldSnapshotDto; readonly note: string }>
> {
  try {
    const ctx = await resolveMod09PlayerContext();
    const todayKey = new Date().toISOString().slice(0, 10);
    const prevFief =
      ctx.prevBuildings.fief_relocation && typeof ctx.prevBuildings.fief_relocation === "object"
        ? (ctx.prevBuildings.fief_relocation as {
            fiefUnlocked?: boolean;
            cityId?: string | null;
            cityName?: string | null;
            targetQ?: number;
            targetR?: number;
            completesAtIso?: string | null;
            greenTileDaily?: { dayKey?: string; used?: number } | null;
          })
        : null;

    const dailyUsed =
      prevFief?.greenTileDaily?.dayKey === todayKey
        ? Number(prevFief.greenTileDaily.used ?? 0)
        : 0;

    const check = evaluateGreenTileDonation({
      fiefUnlocked: Boolean(prevFief?.fiefUnlocked),
      dailyUsed,
      goldBalance: ctx.goldBalance,
    });
    if (!check.ok) return { ok: false, error: check.reason };

    const { error } = await ctx.db
      .schema("vertical_game")
      .from("players")
      .update({
        gold: Math.max(0, ctx.goldBalance - check.goldCost),
        merit_points: ctx.meritPoints + check.meritReward,
        buildings_json: {
          ...ctx.prevBuildings,
          fief_relocation: {
            ...prevFief,
            fiefUnlocked: true,
            greenTileDaily: { dayKey: todayKey, used: dailyUsed + 1 },
          },
        },
      })
      .eq("id", ctx.player.id);
    if (error) return { ok: false, error: `녹와 기부 DB 저장 실패: ${error.message}` };

    const fresh = await ctx.container.getWorldSnapshot.execute(ctx.actor.userId);
    return { ok: true, data: { snapshot: fresh, note: check.reason } };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}
