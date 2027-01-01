/**
 * MOD-18: 《삼국지: 천하결전》 공식 연무대회(3전 2선승 · 금낭 · 예측 주화) & 공적(전공) 상점 8종 실서버 DB 영속화 SSOT
 * - 100% 결정론적 순수 TypeScript
 */

import { YANWU_INITIAL_PREDICTION_COINS } from "./cheongyeol-arena-merit-weather";

export const YANWU_DAILY_MATCH_LIMIT = 5;
export const YANWU_INITIAL_RANK_POINTS = 1200;

export interface PlayerYanwuAndMeritShopState {
  readonly rankPoints: number;
  readonly predictionCoins: number;
  readonly dailyMatchesUsed: number;
  readonly dayKey: string;
  readonly weekKey: string;
  readonly weeklyBought: Readonly<Record<string, number>>;
  readonly totalWins: number;
  readonly totalMatches: number;
}

export function getKstDayKey(nowMs: number = Date.now()): string {
  const kst = new Date(nowMs + 9 * 60 * 60 * 1000);
  return kst.toISOString().slice(0, 10);
}

export function getKstWeekKey(nowMs: number = Date.now()): string {
  const kst = new Date(nowMs + 9 * 60 * 60 * 1000);
  const year = kst.getUTCFullYear();
  const startOfYear = Date.UTC(year, 0, 1);
  const dayOfYear = Math.floor((kst.getTime() - startOfYear) / (24 * 60 * 60 * 1000));
  const weekNum = Math.floor(dayOfYear / 7) + 1;
  return `${year}-W${String(weekNum).padStart(2, "0")}`;
}

export function hydrateYanwuAndMeritShopState(
  raw: unknown,
  nowMs: number = Date.now()
): PlayerYanwuAndMeritShopState {
  const today = getKstDayKey(nowMs);
  const thisWeek = getKstWeekKey(nowMs);
  if (!raw || typeof raw !== "object") {
    return {
      rankPoints: YANWU_INITIAL_RANK_POINTS,
      predictionCoins: YANWU_INITIAL_PREDICTION_COINS,
      dailyMatchesUsed: 0,
      dayKey: today,
      weekKey: thisWeek,
      weeklyBought: {},
      totalWins: 0,
      totalMatches: 0,
    };
  }
  const r = raw as Record<string, unknown>;
  const sameDay = r.dayKey === today;
  const sameWeek = r.weekKey === thisWeek;
  const rawBought =
    sameWeek && r.weeklyBought && typeof r.weeklyBought === "object"
      ? (r.weeklyBought as Record<string, unknown>)
      : {};
  const weeklyBought: Record<string, number> = {};
  for (const [k, v] of Object.entries(rawBought)) {
    const n = Number(v);
    if (Number.isFinite(n) && n > 0) weeklyBought[k] = Math.round(n);
  }
  return {
    rankPoints: Number.isFinite(Number(r.rankPoints))
      ? Math.max(0, Math.round(Number(r.rankPoints)))
      : YANWU_INITIAL_RANK_POINTS,
    predictionCoins: Number.isFinite(Number(r.predictionCoins))
      ? Math.max(0, Math.round(Number(r.predictionCoins)))
      : YANWU_INITIAL_PREDICTION_COINS,
    dailyMatchesUsed: sameDay && Number.isFinite(Number(r.dailyMatchesUsed))
      ? Math.max(0, Math.round(Number(r.dailyMatchesUsed)))
      : 0,
    dayKey: today,
    weekKey: thisWeek,
    weeklyBought,
    totalWins: Number.isFinite(Number(r.totalWins)) ? Math.max(0, Math.round(Number(r.totalWins))) : 0,
    totalMatches: Number.isFinite(Number(r.totalMatches))
      ? Math.max(0, Math.round(Number(r.totalMatches)))
      : 0,
  };
}

export interface MeritShopRewardGrant {
  readonly gold?: number;
  readonly stone?: number;
  readonly food?: number;
  readonly tacticPoints?: number;
  readonly forgeIronSand?: number;
  readonly forgePolishStone?: number;
  readonly forgeHorseTokens?: number;
  readonly summaryLabel: string;
}

/** 공적 상점 8종 품목의 실제 DB 지급 매핑 */
export function resolveMeritShopRewardGrant(itemId: string): MeritShopRewardGrant {
  switch (itemId) {
    case "MERIT_BINGFA_FRAG":
      return { tacticPoints: 300, summaryLabel: "전법점 +300 (병법 잔편 환산)" };
    case "MERIT_BINGFA_BOOK":
      return { tacticPoints: 1000, summaryLabel: "전법점 +1,000 (병법 비본 환산)" };
    case "MERIT_IRON_SAND":
      return { forgeIronSand: 3, summaryLabel: "대장간 철영사 +3" };
    case "MERIT_POLISH_STONE":
      return { forgePolishStone: 2, summaryLabel: "대장간 연마석 +2" };
    case "MERIT_HORSE_TOKEN":
      return { forgeHorseTokens: 1, summaryLabel: "말 시장 상마령 +1" };
    case "MERIT_COPPER_20K":
      return { gold: 20_000, summaryLabel: "동전(금화) +20,000" };
    case "MERIT_STONE_50K":
      return { stone: 50_000, summaryLabel: "석재 +50,000" };
    case "MERIT_FOOD_50K":
      return { food: 50_000, summaryLabel: "식량 +50,000" };
    default:
      return { gold: 5_000, summaryLabel: "동전 +5,000" };
  }
}
