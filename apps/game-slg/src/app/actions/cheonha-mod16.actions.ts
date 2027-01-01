"use server";

import { z } from "zod";
import { createGameContainer } from "@/application/composition-root";
import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
import { evaluateGeneralBreakthrough } from "@/domain/services/cheonha-general-growth-policy";
import { getGameAdminClient } from "@/infrastructure/supabase/admin";
import type { ActionResult } from "./game.actions";

function toErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : "무장 돌파 처리 중 오류가 발생했습니다.";
}

/**
 * MOD-16: 무장 1~5홍성 돌파 실서버 DB 영속화
 * - vertical_game.player_generals.stars +1 갱신
 * - vertical_game.players.gold / tactic_points 차감
 * - 돌파 완료 즉시 자유스탯 +10/성 · 피해 +2%/성 · 피감 -2%/성 반영
 */
export async function breakthroughGeneralAction(input: {
  readonly pgId: string;
}): Promise<
  ActionResult<{
    readonly snapshot: WorldSnapshotDto;
    readonly nextStars: number;
    readonly note: string;
  }>
> {
  try {
    const parsed = z.object({ pgId: z.string().uuid() }).safeParse(input);
    if (!parsed.success) return { ok: false, error: "돌파 대상 무장 ID가 올바르지 않습니다." };

    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };

    const snapshot = await container.getWorldSnapshot.execute(actor.userId);
    const player = snapshot.myPlayer;
    if (!player) return { ok: false, error: "군주 정보를 찾을 수 없습니다." };

    const pg = snapshot.myGenerals.find((g) => g.id === parsed.data.pgId) ?? null;
    if (!pg) return { ok: false, error: "보유 중인 무장이 아닙니다." };

    const db = getGameAdminClient();
    const { data: playerRow } = await db
      .schema("vertical_game")
      .from("players")
      .select("gold, tactic_points")
      .eq("id", player.id)
      .maybeSingle();

    const curGold = Number(playerRow?.gold ?? player.resources.gold ?? 0);
    const curTacticPts = Number(playerRow?.tactic_points ?? player.tacticPoints ?? 0);

    const check = evaluateGeneralBreakthrough({
      currentStars: pg.stars,
      level: pg.level,
      isAwakened: Boolean(pg.isAwakened),
      goldBalance: curGold,
      tacticPointsBalance: curTacticPts,
    });
    if (!check.ok) {
      return { ok: false, error: check.reason ?? "돌파 조건을 충족하지 못했습니다." };
    }

    const { error: pgErr } = await db
      .schema("vertical_game")
      .from("player_generals")
      .update({ stars: check.nextStars })
      .eq("id", pg.id)
      .eq("player_id", player.id);
    if (pgErr) {
      return { ok: false, error: `무장 홍성 돌파 저장 실패: ${pgErr.message}` };
    }

    const { error: playerErr } = await db
      .schema("vertical_game")
      .from("players")
      .update({
        gold: Math.max(0, curGold - check.goldCost),
        tactic_points: Math.max(0, curTacticPts - check.tacticPointsCost),
      })
      .eq("id", player.id);
    if (playerErr) {
      return { ok: false, error: `돌파 비용 차감 실패: ${playerErr.message}` };
    }

    const freshSnapshot = await container.getWorldSnapshot.execute(actor.userId);
    return {
      ok: true,
      data: {
        snapshot: freshSnapshot,
        nextStars: check.nextStars,
        note: `${pg.general.name} ${check.nextStars}홍성 돌파 완료! (자유스탯 +${check.extraFreeStatPoints} · 피해 +${check.damageDealtBonusPct}% · 피감 -${check.damageTakenReductionPct}%)`,
      },
    };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}
