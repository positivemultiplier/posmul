"use server";

import { z } from "zod";
import { createGameContainer } from "@/application/composition-root";
import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
import {
  evaluateSquadAdvancedTroopPromotion,
  evaluateSquadTroopMasteryEquip,
  hydrateAdvancedTroopsBySquad,
  type SquadAdvancedTroopRecord,
} from "@/domain/services/cheonha-advanced-troops-policy";
import { getGameAdminClient } from "@/infrastructure/supabase/admin";
import type { ActionResult } from "./game.actions";

function toErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : "고급 병종 처리 중 오류가 발생했습니다.";
}

async function loadSquadPromotionContext(squadId: string) {
  const container = createGameContainer();
  const actor = await container.authPort.getCurrentActor();
  if (!actor) return { ok: false as const, error: "로그인이 필요합니다." };

  const snapshot = await container.getWorldSnapshot.execute(actor.userId);
  const player = snapshot.myPlayer;
  if (!player) return { ok: false as const, error: "군주 정보를 찾을 수 없습니다." };

  const squad = snapshot.mySquads.find((s) => s.id === squadId) ?? null;
  if (!squad) return { ok: false as const, error: "보유 중인 부대를 찾을 수 없습니다." };

  const memberPgIds = [squad.commanderPgId, squad.vice1PgId, squad.vice2PgId].filter(
    (id): id is string => Boolean(id)
  );
  const maxGeneralLevel = memberPgIds.reduce((maxLv, pgId) => {
    const pg = snapshot.myGenerals.find((g) => g.id === pgId);
    return Math.max(maxLv, pg?.level ?? 0);
  }, 0);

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
  const map = hydrateAdvancedTroopsBySquad(prevBuildings.advanced_troops_by_squad);
  return {
    ok: true as const,
    container,
    actor,
    player,
    squad,
    maxGeneralLevel,
    db,
    prevBuildings,
    map,
    gold: Number(row?.gold ?? player.resources.gold ?? 0),
  };
}

/**
 * MOD-20: S2 8대 고급 병종 진급(Lv.35+ · 동전 5만) 실서버 DB 영속화
 */
export async function promoteSquadAdvancedTroopAction(input: {
  readonly squadId: string;
  readonly advancedTroopId: string;
}): Promise<
  ActionResult<{
    readonly snapshot: WorldSnapshotDto;
    readonly record: SquadAdvancedTroopRecord;
    readonly note: string;
  }>
> {
  try {
    const parsed = z
      .object({ squadId: z.string().uuid(), advancedTroopId: z.string().min(1).max(40) })
      .safeParse(input);
    if (!parsed.success) return { ok: false, error: "고급 병종 진급 입력값이 올바르지 않습니다." };

    const ctx = await loadSquadPromotionContext(parsed.data.squadId);
    if (!ctx.ok) return ctx;

    const existing = ctx.map[ctx.squad.id] ?? null;
    const evalRes = evaluateSquadAdvancedTroopPromotion({
      baseTroop: ctx.squad.troopType,
      advancedTroopId: parsed.data.advancedTroopId,
      maxGeneralLevel: ctx.maxGeneralLevel,
      goldBalance: ctx.gold,
      existing,
    });
    if (!evalRes.ok) return { ok: false, error: evalRes.reason };

    const nextRecord: SquadAdvancedTroopRecord = {
      advancedTroopId: evalRes.spec.id,
      masteryName: null,
      promotedAtMs: Date.now(),
    };

    const { error } = await ctx.db
      .schema("vertical_game")
      .from("players")
      .update({
        gold: Math.max(0, ctx.gold - evalRes.goldCost),
        buildings_json: {
          ...ctx.prevBuildings,
          advanced_troops_by_squad: {
            ...ctx.map,
            [ctx.squad.id]: nextRecord,
          },
        },
      })
      .eq("id", ctx.player.id);
    if (error) return { ok: false, error: `고급 병종 진급 저장 실패: ${error.message}` };

    const freshSnapshot = await ctx.container.getWorldSnapshot.execute(ctx.actor.userId);
    return {
      ok: true,
      data: {
        snapshot: freshSnapshot,
        record: nextRecord,
        note: `${ctx.squad.name} → [${evalRes.spec.name}] 진급 완료! (특성: ${evalRes.spec.passiveTrait} · 동전 -${evalRes.goldCost.toLocaleString()})`,
      },
    };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

/**
 * MOD-20: 병종 정통 장착(전용 1종 + 일반 5종 · Lv.40+ · 동전 3만) 실서버 DB 영속화
 */
export async function equipSquadTroopMasteryAction(input: {
  readonly squadId: string;
  readonly masteryName: string;
}): Promise<
  ActionResult<{
    readonly snapshot: WorldSnapshotDto;
    readonly record: SquadAdvancedTroopRecord;
    readonly note: string;
  }>
> {
  try {
    const parsed = z
      .object({ squadId: z.string().uuid(), masteryName: z.string().min(1).max(40) })
      .safeParse(input);
    if (!parsed.success) return { ok: false, error: "병종 정통 입력값이 올바르지 않습니다." };

    const ctx = await loadSquadPromotionContext(parsed.data.squadId);
    if (!ctx.ok) return ctx;

    const existing = ctx.map[ctx.squad.id] ?? null;
    const evalRes = evaluateSquadTroopMasteryEquip({
      existing,
      masteryName: parsed.data.masteryName,
      maxGeneralLevel: ctx.maxGeneralLevel,
      goldBalance: ctx.gold,
    });
    if (!evalRes.ok || !existing) {
      return { ok: false, error: evalRes.ok ? "진급 정보가 없습니다." : evalRes.reason };
    }

    const nextRecord: SquadAdvancedTroopRecord = {
      ...existing,
      masteryName: parsed.data.masteryName,
    };

    const { error } = await ctx.db
      .schema("vertical_game")
      .from("players")
      .update({
        gold: Math.max(0, ctx.gold - evalRes.goldCost),
        buildings_json: {
          ...ctx.prevBuildings,
          advanced_troops_by_squad: {
            ...ctx.map,
            [ctx.squad.id]: nextRecord,
          },
        },
      })
      .eq("id", ctx.player.id);
    if (error) return { ok: false, error: `병종 정통 저장 실패: ${error.message}` };

    const freshSnapshot = await ctx.container.getWorldSnapshot.execute(ctx.actor.userId);
    return {
      ok: true,
      data: {
        snapshot: freshSnapshot,
        record: nextRecord,
        note: `${ctx.squad.name} 병종 정통 [${parsed.data.masteryName}] 장착 완료! (동전 -${evalRes.goldCost.toLocaleString()})`,
      },
    };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}
