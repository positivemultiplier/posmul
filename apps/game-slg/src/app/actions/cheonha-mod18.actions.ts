"use server";

import { z } from "zod";
import { createGameContainer } from "@/application/composition-root";
import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
import {
  purchaseMeritShopItem,
  resolveYanwuPrediction,
  simulateYanwuBo3Match,
  type YanwuBo3Result,
  type YanwuBrocadeId,
} from "@/domain/services/cheongyeol-arena-merit-weather";
import { hydrateForgeAndStableState } from "@/domain/services/cheonha-forge-and-stable-policy";
import {
  hydrateYanwuAndMeritShopState,
  resolveMeritShopRewardGrant,
  YANWU_DAILY_MATCH_LIMIT,
  type PlayerYanwuAndMeritShopState,
} from "@/domain/services/cheonha-yanwu-and-merit-shop-policy";
import { getGameAdminClient } from "@/infrastructure/supabase/admin";
import type { ActionResult } from "./game.actions";

function toErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : "연무대회/공적 상점 처리 중 오류가 발생했습니다.";
}

async function loadYanwuPlayerRow() {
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
    .select("buildings_json, merit_points, gold, stone, food, tactic_points")
    .eq("id", player.id)
    .maybeSingle();

  const prevBuildings =
    row?.buildings_json && typeof row.buildings_json === "object"
      ? ({ ...(row.buildings_json as Record<string, unknown>) } as Record<string, unknown>)
      : {};
  const state = hydrateYanwuAndMeritShopState(prevBuildings.yanwu_and_merit_shop);
  return {
    ok: true as const,
    container,
    actor,
    player,
    db,
    prevBuildings,
    state,
    meritPoints: Number(row?.merit_points ?? player.meritPoints ?? 0),
    gold: Number(row?.gold ?? player.resources.gold ?? 0),
    stone: Number(row?.stone ?? player.resources.stone ?? 0),
    food: Number(row?.food ?? player.resources.food ?? 0),
    tacticPoints: Number(row?.tactic_points ?? player.tacticPoints ?? 0),
  };
}

/**
 * MOD-18: 연무대회 3전 2선승(Bo3) 출전 · 금낭 적용 · 전공/황금/승점 실서버 DB 영속화
 */
export async function runYanwuBo3MatchAction(input: {
  readonly brocadeId: YanwuBrocadeId;
}): Promise<
  ActionResult<{
    readonly snapshot: WorldSnapshotDto;
    readonly state: PlayerYanwuAndMeritShopState;
    readonly matchResult: YanwuBo3Result;
    readonly meritBalance: number;
  }>
> {
  try {
    const parsed = z
      .object({
        brocadeId: z.enum(["REROLL_GENERAL", "REROLL_TACTICS", "HERO_TACTIC_SLOT"]),
      })
      .safeParse(input);
    if (!parsed.success) return { ok: false, error: "금낭 선택 값이 올바르지 않습니다." };

    const loaded = await loadYanwuPlayerRow();
    if (!loaded.ok) return loaded;

    if (loaded.state.dailyMatchesUsed >= YANWU_DAILY_MATCH_LIMIT) {
      return {
        ok: false,
        error: `오늘 연무대회 출전 한도(${YANWU_DAILY_MATCH_LIMIT}회)를 모두 사용했습니다.`,
      };
    }

    const matchResult = simulateYanwuBo3Match({
      playerDecks: [
        { name: "1군 도원결의 (창병)", power: 18500, troop: "SPEAR" },
        { name: "2군 조곽순 (방패)", power: 17900, troop: "SHIELD" },
        { name: "3군 오나라 화공 (궁병)", power: 17200, troop: "ARCHER" },
      ],
      enemyDecks: [
        { name: "적 1군 여포·초선 (기병)", power: 18400, troop: "CAVALRY" },
        { name: "적 2군 주유 화공 (궁병)", power: 17600, troop: "ARCHER" },
        { name: "적 3군 촉한 지략 (창병)", power: 17500, troop: "SPEAR" },
      ],
      currentRankPoints: loaded.state.rankPoints,
      brocadeId: parsed.data.brocadeId,
    });

    const nextState: PlayerYanwuAndMeritShopState = {
      ...loaded.state,
      rankPoints: loaded.state.rankPoints + (matchResult.wonMatch ? 40 : 10),
      dailyMatchesUsed: loaded.state.dailyMatchesUsed + 1,
      totalMatches: loaded.state.totalMatches + 1,
      totalWins: loaded.state.totalWins + (matchResult.wonMatch ? 1 : 0),
    };
    const nextMerit = loaded.meritPoints + matchResult.rewardMerit;
    const nextGold = loaded.gold + matchResult.rewardGold;

    const { error } = await loaded.db
      .schema("vertical_game")
      .from("players")
      .update({
        merit_points: nextMerit,
        gold: nextGold,
        buildings_json: {
          ...loaded.prevBuildings,
          yanwu_and_merit_shop: nextState,
        },
      })
      .eq("id", loaded.player.id);
    if (error) return { ok: false, error: `연무대회 결과 저장 실패: ${error.message}` };

    const freshSnapshot = await loaded.container.getWorldSnapshot.execute(loaded.actor.userId);
    return {
      ok: true,
      data: {
        snapshot: freshSnapshot,
        state: nextState,
        matchResult,
        meritBalance: nextMerit,
      },
    };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

/**
 * MOD-18: 연무대회 전지역 토너먼트 예측 주화 정산 (적중 ×1.5 / 실패 ×0.7) 실서버 DB 영속화
 */
export async function placeYanwuPredictionAction(input: {
  readonly pickLabel: string;
  readonly winOddsPct: number;
  readonly stake: number;
}): Promise<
  ActionResult<{
    readonly state: PlayerYanwuAndMeritShopState;
    readonly note: string;
  }>
> {
  try {
    const parsed = z
      .object({
        pickLabel: z.string().min(1).max(60),
        winOddsPct: z.number().int().min(10).max(90),
        stake: z.number().int().min(100).max(10000),
      })
      .safeParse(input);
    if (!parsed.success) return { ok: false, error: "예측 입력값이 올바르지 않습니다." };

    const loaded = await loadYanwuPlayerRow();
    if (!loaded.ok) return loaded;

    if (loaded.state.predictionCoins < 100) {
      return { ok: false, error: "보유 예측 주화가 부족합니다 (최소 100)." };
    }

    const stake = Math.min(loaded.state.predictionCoins, parsed.data.stake);
    const seed =
      (loaded.state.predictionCoins +
        loaded.state.rankPoints +
        loaded.state.totalMatches * 13 +
        parsed.data.pickLabel.length * 17) %
      100;
    const didWin = seed < parsed.data.winOddsPct;
    const settled = resolveYanwuPrediction({
      currentCoins: loaded.state.predictionCoins,
      stake,
      didWin,
    });

    const nextState: PlayerYanwuAndMeritShopState = {
      ...loaded.state,
      predictionCoins: settled.nextCoins,
    };

    const { error } = await loaded.db
      .schema("vertical_game")
      .from("players")
      .update({
        buildings_json: {
          ...loaded.prevBuildings,
          yanwu_and_merit_shop: nextState,
        },
      })
      .eq("id", loaded.player.id);
    if (error) return { ok: false, error: `예측 정산 저장 실패: ${error.message}` };

    const note = didWin
      ? `🎯 [${parsed.data.pickLabel}] 예측 적중! ×1.5 정산 → +${settled.delta.toLocaleString()} 주화 (보유 ${settled.nextCoins.toLocaleString()})`
      : `💨 [${parsed.data.pickLabel}] 예측 실패 (×0.7 환급) → ${settled.delta.toLocaleString()} 주화 (보유 ${settled.nextCoins.toLocaleString()})`;

    return { ok: true, data: { state: nextState, note } };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

/**
 * MOD-18: 공적(전공) 상점 8종 구매 · 주간 한도 검증 · 실제 자원/대장간 재료 DB 지급
 */
export async function buyMeritShopItemAction(input: {
  readonly itemId: string;
}): Promise<
  ActionResult<{
    readonly snapshot: WorldSnapshotDto;
    readonly state: PlayerYanwuAndMeritShopState;
    readonly meritBalance: number;
    readonly note: string;
  }>
> {
  try {
    const parsed = z.object({ itemId: z.string().min(1).max(60) }).safeParse(input);
    if (!parsed.success) return { ok: false, error: "구매 품목 ID가 올바르지 않습니다." };

    const loaded = await loadYanwuPlayerRow();
    if (!loaded.ok) return loaded;

    const purchasedSoFar = loaded.state.weeklyBought[parsed.data.itemId] ?? 0;
    const res = purchaseMeritShopItem({
      itemId: parsed.data.itemId,
      currentMerit: loaded.meritPoints,
      purchasedSoFar,
    });
    if (!res.ok) return { ok: false, error: res.reason };

    const grant = resolveMeritShopRewardGrant(parsed.data.itemId);
    const nextState: PlayerYanwuAndMeritShopState = {
      ...loaded.state,
      weeklyBought: {
        ...loaded.state.weeklyBought,
        [parsed.data.itemId]: res.nextPurchased,
      },
    };

    const nextBuildings: Record<string, unknown> = {
      ...loaded.prevBuildings,
      yanwu_and_merit_shop: nextState,
    };

    if (grant.forgeIronSand || grant.forgePolishStone || grant.forgeHorseTokens) {
      const forge = hydrateForgeAndStableState(loaded.prevBuildings.forge_and_stable);
      nextBuildings.forge_and_stable = {
        ...forge,
        ironSand: forge.ironSand + (grant.forgeIronSand ?? 0),
        polishStone: forge.polishStone + (grant.forgePolishStone ?? 0),
        horseTokens: forge.horseTokens + (grant.forgeHorseTokens ?? 0),
      };
    }

    const { error } = await loaded.db
      .schema("vertical_game")
      .from("players")
      .update({
        merit_points: res.meritLeft,
        gold: loaded.gold + (grant.gold ?? 0),
        stone: loaded.stone + (grant.stone ?? 0),
        food: loaded.food + (grant.food ?? 0),
        tactic_points: loaded.tacticPoints + (grant.tacticPoints ?? 0),
        buildings_json: nextBuildings,
      })
      .eq("id", loaded.player.id);
    if (error) return { ok: false, error: `공적 상점 교환 저장 실패: ${error.message}` };

    const freshSnapshot = await loaded.container.getWorldSnapshot.execute(loaded.actor.userId);
    return {
      ok: true,
      data: {
        snapshot: freshSnapshot,
        state: nextState,
        meritBalance: res.meritLeft,
        note: `교환 완료: ${res.item.name} → ${grant.summaryLabel} (잔여 전공 ${res.meritLeft.toLocaleString()})`,
      },
    };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}
