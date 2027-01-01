"use server";

import { z } from "zod";
import { createGameContainer } from "@/application/composition-root";
import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
import {
  evaluateBattleDrillAttempt,
  OFFICIAL_BATTLE_DRILL_STAGES,
} from "@/domain/services/cheongyeol-battle-drill-and-strategy";
import {
  evaluateActivateStrategyCard,
  evaluateClaimRomanceEvent,
  hydrateDrillStrategyRomanceState,
  type PlayerDrillStrategyRomanceState,
} from "@/domain/services/cheonha-drill-strategy-romance-policy";
import { hydrateForgeAndStableState } from "@/domain/services/cheonha-forge-and-stable-policy";
import type { TroopType } from "@/domain/value-objects/troop-type";
import { getGameAdminClient } from "@/infrastructure/supabase/admin";
import type { ActionResult } from "./game.actions";

function toErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : "요청 처리 중 오류가 발생했습니다.";
}

async function loadDrillPlayerRow() {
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
    .select("buildings_json, gold, tactic_points")
    .eq("id", player.id)
    .maybeSingle();

  const prevBuildings =
    row?.buildings_json && typeof row.buildings_json === "object"
      ? ({ ...(row.buildings_json as Record<string, unknown>) } as Record<string, unknown>)
      : {};
  const state = hydrateDrillStrategyRomanceState(prevBuildings.drill_strategy_romance);
  return {
    ok: true as const,
    container,
    actor,
    player,
    db,
    prevBuildings,
    state,
    gold: Number(row?.gold ?? player.resources.gold ?? 0),
    tacticPoints: Number(row?.tactic_points ?? player.tacticPoints ?? 0),
  };
}

/**
 * MOD-19: 사창점병(1~10장) 전술 돌파 도전 · 최초 클리어 보상(황금·동전·전법점·대장간/말시장 재료) 실서버 DB 영속화
 */
export async function attemptBattleDrillStageAction(input: {
  readonly chapter: number;
  readonly playerTroop: TroopType;
  readonly playerFormation: string;
}): Promise<
  ActionResult<{
    readonly snapshot: WorldSnapshotDto;
    readonly state: PlayerDrillStrategyRomanceState;
    readonly cleared: boolean;
    readonly firstClearGranted: boolean;
    readonly note: string;
  }>
> {
  try {
    const parsed = z
      .object({
        chapter: z.number().int().min(1).max(10),
        playerTroop: z.enum(["CAVALRY", "SPEAR", "SHIELD", "ARCHER", "SIEGE"]),
        playerFormation: z.string().min(1).max(30),
      })
      .safeParse(input);
    if (!parsed.success) return { ok: false, error: "사창점병 도전 입력이 올바르지 않습니다." };

    const loaded = await loadDrillPlayerRow();
    if (!loaded.ok) return loaded;

    const stage = OFFICIAL_BATTLE_DRILL_STAGES.find((s) => s.chapter === parsed.data.chapter);
    if (!stage) return { ok: false, error: "존재하지 않는 사창점병 장입니다." };

    const evalRes = evaluateBattleDrillAttempt({
      chapter: stage.chapter,
      playerTroop: parsed.data.playerTroop,
      playerFormation: parsed.data.playerFormation,
    });

    if (!evalRes.cleared) {
      const freshSnapshot = await loaded.container.getWorldSnapshot.execute(loaded.actor.userId);
      return {
        ok: true,
        data: {
          snapshot: freshSnapshot,
          state: loaded.state,
          cleared: false,
          firstClearGranted: false,
          note: evalRes.feedback,
        },
      };
    }

    const alreadyCleared = loaded.state.clearedChapters.includes(stage.chapter);
    if (alreadyCleared) {
      const freshSnapshot = await loaded.container.getWorldSnapshot.execute(loaded.actor.userId);
      return {
        ok: true,
        data: {
          snapshot: freshSnapshot,
          state: loaded.state,
          cleared: true,
          firstClearGranted: false,
          note: `${evalRes.feedback} (이미 최초 보상을 수령한 장입니다)`,
        },
      };
    }

    const nextState: PlayerDrillStrategyRomanceState = {
      ...loaded.state,
      clearedChapters: [...loaded.state.clearedChapters, stage.chapter].sort((a, b) => a - b),
    };

    const nextBuildings: Record<string, unknown> = {
      ...loaded.prevBuildings,
      drill_strategy_romance: nextState,
    };

    if (stage.chapter === 7 || stage.chapter === 8 || stage.chapter === 9) {
      const forge = hydrateForgeAndStableState(loaded.prevBuildings.forge_and_stable);
      nextBuildings.forge_and_stable = {
        ...forge,
        horseTokens: forge.horseTokens + (stage.chapter === 7 ? 1 : 0),
        ironSand: forge.ironSand + (stage.chapter === 8 ? 2 : 0),
        polishStone: forge.polishStone + (stage.chapter === 9 ? 2 : 0),
      };
    }

    const goldBonus = stage.rewardGold + stage.rewardCopper;
    const tacticBonus = stage.chapter >= 5 ? 250 : 150;

    const { error } = await loaded.db
      .schema("vertical_game")
      .from("players")
      .update({
        gold: loaded.gold + goldBonus,
        tactic_points: loaded.tacticPoints + tacticBonus,
        buildings_json: nextBuildings,
      })
      .eq("id", loaded.player.id);
    if (error) return { ok: false, error: `사창점병 클리어 저장 실패: ${error.message}` };

    const freshSnapshot = await loaded.container.getWorldSnapshot.execute(loaded.actor.userId);
    return {
      ok: true,
      data: {
        snapshot: freshSnapshot,
        state: nextState,
        cleared: true,
        firstClearGranted: true,
        note: `${evalRes.feedback} · 최초 보상 지급: 동전/황금 +${goldBonus.toLocaleString()} · 전법점 +${tacticBonus} (${stage.rewardBookLabel})`,
      },
    };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

/**
 * MOD-19: 군략대(軍略臺) 시즌 전략 카드 6종 발동 · 24h/48h 쿨타임 실서버 DB 영속화
 */
export async function activateStrategyBoardCardAction(input: {
  readonly cardId: string;
}): Promise<
  ActionResult<{
    readonly snapshot: WorldSnapshotDto;
    readonly state: PlayerDrillStrategyRomanceState;
    readonly note: string;
  }>
> {
  try {
    const parsed = z.object({ cardId: z.string().min(1).max(60) }).safeParse(input);
    if (!parsed.success) return { ok: false, error: "전략 카드 ID가 올바르지 않습니다." };

    const loaded = await loadDrillPlayerRow();
    if (!loaded.ok) return loaded;

    const evalRes = evaluateActivateStrategyCard({
      state: loaded.state,
      cardId: parsed.data.cardId,
      nowMs: Date.now(),
    });
    if (!evalRes.ok) return { ok: false, error: evalRes.reason };

    const { error } = await loaded.db
      .schema("vertical_game")
      .from("players")
      .update({
        buildings_json: {
          ...loaded.prevBuildings,
          drill_strategy_romance: evalRes.nextState,
        },
      })
      .eq("id", loaded.player.id);
    if (error) return { ok: false, error: `군략대 발동 저장 실패: ${error.message}` };

    const freshSnapshot = await loaded.container.getWorldSnapshot.execute(loaded.actor.userId);
    return {
      ok: true,
      data: {
        snapshot: freshSnapshot,
        state: evalRes.nextState,
        note: `군략대 [${evalRes.card.name}] 발동 완료! (${evalRes.card.effectText})`,
      },
    };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

/**
 * MOD-19: 연의(演義) 시즌 역사 사건 4종 보상 수령 실서버 DB 영속화
 */
export async function claimRomanceEventAction(input: {
  readonly eventId: string;
}): Promise<
  ActionResult<{
    readonly snapshot: WorldSnapshotDto;
    readonly state: PlayerDrillStrategyRomanceState;
    readonly note: string;
  }>
> {
  try {
    const parsed = z.object({ eventId: z.string().min(1).max(40) }).safeParse(input);
    if (!parsed.success) return { ok: false, error: "연의 사건 ID가 올바르지 않습니다." };

    const loaded = await loadDrillPlayerRow();
    if (!loaded.ok) return loaded;

    const evalRes = evaluateClaimRomanceEvent({
      state: loaded.state,
      eventId: parsed.data.eventId,
    });
    if (!evalRes.ok) return { ok: false, error: evalRes.reason };

    const { error } = await loaded.db
      .schema("vertical_game")
      .from("players")
      .update({
        gold: loaded.gold + evalRes.event.rewardGold,
        buildings_json: {
          ...loaded.prevBuildings,
          drill_strategy_romance: evalRes.nextState,
        },
      })
      .eq("id", loaded.player.id);
    if (error) return { ok: false, error: `연의 사건 보상 저장 실패: ${error.message}` };

    const freshSnapshot = await loaded.container.getWorldSnapshot.execute(loaded.actor.userId);
    return {
      ok: true,
      data: {
        snapshot: freshSnapshot,
        state: evalRes.nextState,
        note: `연의 [${evalRes.event.title}] 보상 수령 완료! 황금 +${evalRes.event.rewardGold}`,
      },
    };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}
