import {
  OFFICIAL_FIVE_PULL_GOLD_COST,
  OFFICIAL_FIVE_STAR_PITY,
  OFFICIAL_HALF_PRICE_GOLD_COST,
  OFFICIAL_SINGLE_GOLD_COST,
  rollOfficialHegemonyPack,
  S1_HEGEMONY_CARD_PACKS,
  type PityRollOutcome,
} from "./cheongyeol-gacha-packs";
import { getKstDayKey } from "./cheonha-yanwu-and-merit-shop-policy";

/**
 * MOD-21: 《삼국지: 천하결전》 공식 S1 패업 한정 카드팩 6종 · 20회 5★ 천장 · 일일 무료/반값/단차/5연차 실서버 정책
 * - buildings_json.hegemony_packs 에 영속화
 */

export interface HegemonyPackServerState {
  readonly pityCounter: number;
  readonly rollSeq: number;
  readonly dayKey: string;
  readonly dailyFreeUsed: boolean;
  readonly dailyHalfUsed: boolean;
  readonly totalRolls: number;
  readonly totalFiveStars: number;
  readonly recentFiveStars: ReadonlyArray<string>;
}

export type HegemonyPullTier = "DAILY_FREE" | "DAILY_HALF" | "SINGLE" | "FIVE_PULL";

export interface HegemonyPullCostResolution {
  readonly goldCost: number;
  readonly tier: HegemonyPullTier;
  readonly label: string;
}

export function createInitialHegemonyPackState(nowMs = Date.now()): HegemonyPackServerState {
  return {
    pityCounter: 0,
    rollSeq: 1,
    dayKey: getKstDayKey(nowMs),
    dailyFreeUsed: false,
    dailyHalfUsed: false,
    totalRolls: 0,
    totalFiveStars: 0,
    recentFiveStars: [],
  };
}

export function hydrateHegemonyPackState(raw: unknown, nowMs = Date.now()): HegemonyPackServerState {
  const todayKey = getKstDayKey(nowMs);
  if (!raw || typeof raw !== "object") {
    return createInitialHegemonyPackState(nowMs);
  }
  const obj = raw as Record<string, unknown>;
  const savedDayKey = typeof obj.dayKey === "string" ? obj.dayKey : "";
  const isSameDay = savedDayKey === todayKey;

  const rawPity = Number(obj.pityCounter ?? 0);
  const pityCounter = Number.isFinite(rawPity)
    ? Math.max(0, Math.min(OFFICIAL_FIVE_STAR_PITY - 1, Math.floor(rawPity)))
    : 0;
  const rawSeq = Number(obj.rollSeq ?? 1);
  const rollSeq = Number.isFinite(rawSeq) && rawSeq >= 1 ? Math.floor(rawSeq) : 1;
  const totalRolls = Math.max(0, Math.floor(Number(obj.totalRolls ?? 0) || 0));
  const totalFiveStars = Math.max(0, Math.floor(Number(obj.totalFiveStars ?? 0) || 0));
  const recentFiveStars = Array.isArray(obj.recentFiveStars)
    ? obj.recentFiveStars.filter((v): v is string => typeof v === "string").slice(0, 12)
    : [];

  return {
    pityCounter,
    rollSeq,
    dayKey: todayKey,
    dailyFreeUsed: isSameDay ? Boolean(obj.dailyFreeUsed) : false,
    dailyHalfUsed: isSameDay ? Boolean(obj.dailyHalfUsed) : false,
    totalRolls,
    totalFiveStars,
    recentFiveStars,
  };
}

export function resolveHegemonyPullCost(
  state: HegemonyPackServerState,
  rollCount: 1 | 5
): HegemonyPullCostResolution {
  if (rollCount === 5) {
    return {
      goldCost: OFFICIAL_FIVE_PULL_GOLD_COST,
      tier: "FIVE_PULL",
      label: `5연차 (${OFFICIAL_FIVE_PULL_GOLD_COST.toLocaleString()}금)`,
    };
  }
  if (!state.dailyFreeUsed) {
    return {
      goldCost: 0,
      tier: "DAILY_FREE",
      label: "일일 무료 1회 (0금)",
    };
  }
  if (!state.dailyHalfUsed) {
    return {
      goldCost: OFFICIAL_HALF_PRICE_GOLD_COST,
      tier: "DAILY_HALF",
      label: `일일 반값 1회 (${OFFICIAL_HALF_PRICE_GOLD_COST}금)`,
    };
  }
  return {
    goldCost: OFFICIAL_SINGLE_GOLD_COST,
    tier: "SINGLE",
    label: `단차 1회 (${OFFICIAL_SINGLE_GOLD_COST}금)`,
  };
}

export type EvaluateHegemonyRollResult =
  | { readonly ok: false; readonly reason: string }
  | {
      readonly ok: true;
      readonly packName: string;
      readonly goldCost: number;
      readonly tier: HegemonyPullTier;
      readonly outcomes: ReadonlyArray<PityRollOutcome>;
      readonly tacticPointsReward: number;
      readonly nextState: HegemonyPackServerState;
    };

export function evaluateHegemonyPackRoll(params: {
  readonly state: HegemonyPackServerState;
  readonly playerId: string;
  readonly packId: string;
  readonly rollCount: 1 | 5;
  readonly goldBalance: number;
  readonly excludedGeneral?: string | null;
  readonly excludedTactic?: string | null;
  readonly nowMs?: number;
}): EvaluateHegemonyRollResult {
  const pack = S1_HEGEMONY_CARD_PACKS.find((p) => p.id === params.packId);
  if (!pack) {
    return { ok: false, reason: "존재하지 않는 패업 카드팩입니다." };
  }

  const hydrated = hydrateHegemonyPackState(params.state, params.nowMs ?? Date.now());
  const cost = resolveHegemonyPullCost(hydrated, params.rollCount);
  if (params.goldBalance < cost.goldCost) {
    return {
      ok: false,
      reason: `황금이 부족합니다. (필요 ${cost.goldCost.toLocaleString()}금 / 보유 ${params.goldBalance.toLocaleString()}금)`,
    };
  }

  const validExcludedGeneral =
    params.excludedGeneral && pack.featuredGenerals.includes(params.excludedGeneral)
      ? params.excludedGeneral
      : null;
  const validExcludedTactic =
    params.excludedTactic && pack.featuredTactics.includes(params.excludedTactic)
      ? params.excludedTactic
      : null;

  const outcomes = rollOfficialHegemonyPack({
    packId: pack.id,
    currentPityCounter: hydrated.pityCounter,
    rollCount: params.rollCount,
    seed: `${params.playerId}:${hydrated.dayKey}:${hydrated.rollSeq}`,
    excludedGeneral: validExcludedGeneral,
    excludedTactic: validExcludedTactic,
  });

  const last = outcomes[outcomes.length - 1];
  const nextPityCounter = last ? last.nextPityCounter : hydrated.pityCounter;
  const fiveStarHits = outcomes
    .filter((o) => o.rarity === 5)
    .map((o) => (o.isTactic ? `${o.pulledName}(전법)` : o.pulledName));

  const tacticPointsReward = outcomes.reduce((sum, o) => {
    if (o.rarity === 5) return sum + 120;
    if (o.rarity === 4) return sum + 35;
    return sum + 12;
  }, 0);

  const nextState: HegemonyPackServerState = {
    pityCounter: nextPityCounter,
    rollSeq: hydrated.rollSeq + 1,
    dayKey: hydrated.dayKey,
    dailyFreeUsed: hydrated.dailyFreeUsed || cost.tier === "DAILY_FREE",
    dailyHalfUsed: hydrated.dailyHalfUsed || cost.tier === "DAILY_HALF",
    totalRolls: hydrated.totalRolls + params.rollCount,
    totalFiveStars: hydrated.totalFiveStars + fiveStarHits.length,
    recentFiveStars: [...fiveStarHits, ...hydrated.recentFiveStars].slice(0, 12),
  };

  return {
    ok: true,
    packName: pack.name,
    goldCost: cost.goldCost,
    tier: cost.tier,
    outcomes,
    tacticPointsReward,
    nextState,
  };
}
