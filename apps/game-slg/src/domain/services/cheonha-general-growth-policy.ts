/**
 * MOD-16: 《삼국지: 천하결전》 무장 1~5홍성 돌파 · 역사 인연 12종 판정 · 공식 선공(70차 확정선행) SSOT
 * - 100% 결정론적 순수 TypeScript
 */

import {
  evaluateGeneralBreakthroughAndAwakening,
  evaluateInitiativeOrderChance,
  MAX_BREAKTHROUGH_RED_STARS,
  OFFICIAL_HISTORICAL_BONDS,
  type HistoricalBondSpec,
} from "./cheongyeol-bonds-and-breakthrough";

export interface BreakthroughCostSpec {
  readonly targetStars: number;
  readonly goldCost: number;
  readonly tacticPointsCost: number;
}

const BREAKTHROUGH_COSTS: ReadonlyArray<BreakthroughCostSpec> = [
  { targetStars: 1, goldCost: 1500, tacticPointsCost: 200 },
  { targetStars: 2, goldCost: 2500, tacticPointsCost: 350 },
  { targetStars: 3, goldCost: 4000, tacticPointsCost: 500 },
  { targetStars: 4, goldCost: 6000, tacticPointsCost: 700 },
  { targetStars: 5, goldCost: 8500, tacticPointsCost: 1000 },
];

export function getBreakthroughCost(currentStars: number): BreakthroughCostSpec | null {
  const clamped = Math.max(0, Math.round(currentStars));
  if (clamped >= MAX_BREAKTHROUGH_RED_STARS) return null;
  return BREAKTHROUGH_COSTS[clamped] ?? null;
}

export interface EvaluateBreakthroughResult {
  readonly ok: boolean;
  readonly reason?: string;
  readonly nextStars: number;
  readonly goldCost: number;
  readonly tacticPointsCost: number;
  readonly extraFreeStatPoints: number;
  readonly damageDealtBonusPct: number;
  readonly damageTakenReductionPct: number;
}

export function evaluateGeneralBreakthrough(params: {
  readonly currentStars: number;
  readonly level: number;
  readonly isAwakened: boolean;
  readonly goldBalance: number;
  readonly tacticPointsBalance: number;
}): EvaluateBreakthroughResult {
  const clamped = Math.max(0, Math.round(params.currentStars));
  const cost = getBreakthroughCost(clamped);
  if (!cost) {
    const maxed = evaluateGeneralBreakthroughAndAwakening({
      level: params.level,
      redStars: MAX_BREAKTHROUGH_RED_STARS,
      isAwakened: params.isAwakened,
    });
    return {
      ok: false,
      reason: `이미 최대 돌파(${MAX_BREAKTHROUGH_RED_STARS}홍성)에 도달했습니다.`,
      nextStars: MAX_BREAKTHROUGH_RED_STARS,
      goldCost: 0,
      tacticPointsCost: 0,
      extraFreeStatPoints: maxed.extraFreeStatPoints,
      damageDealtBonusPct: maxed.damageDealtBonusPct,
      damageTakenReductionPct: maxed.damageTakenReductionPct,
    };
  }

  if (params.goldBalance < cost.goldCost) {
    return {
      ok: false,
      reason: `금화가 부족합니다. (${cost.targetStars}홍성 돌파 필요: 금화 ${cost.goldCost.toLocaleString()})`,
      nextStars: clamped,
      goldCost: cost.goldCost,
      tacticPointsCost: cost.tacticPointsCost,
      extraFreeStatPoints: clamped * 10,
      damageDealtBonusPct: clamped * 2,
      damageTakenReductionPct: clamped * 2,
    };
  }

  if (params.tacticPointsBalance < cost.tacticPointsCost) {
    return {
      ok: false,
      reason: `전법점이 부족합니다. (${cost.targetStars}홍성 돌파 필요: 전법점 ${cost.tacticPointsCost.toLocaleString()})`,
      nextStars: clamped,
      goldCost: cost.goldCost,
      tacticPointsCost: cost.tacticPointsCost,
      extraFreeStatPoints: clamped * 10,
      damageDealtBonusPct: clamped * 2,
      damageTakenReductionPct: clamped * 2,
    };
  }

  const nextSummary = evaluateGeneralBreakthroughAndAwakening({
    level: params.level,
    redStars: cost.targetStars,
    isAwakened: params.isAwakened,
  });

  return {
    ok: true,
    nextStars: nextSummary.clampedRedStars,
    goldCost: cost.goldCost,
    tacticPointsCost: cost.tacticPointsCost,
    extraFreeStatPoints: nextSummary.extraFreeStatPoints,
    damageDealtBonusPct: nextSummary.damageDealtBonusPct,
    damageTakenReductionPct: nextSummary.damageTakenReductionPct,
  };
}

export interface GeneralBondMatch {
  readonly bond: HistoricalBondSpec;
  readonly ownedMembers: ReadonlyArray<string>;
  readonly missingMembers: ReadonlyArray<string>;
  readonly isUnlocked: boolean;
}

/** 특정 무장이 포함된 공식 역사 인연(연분) 12종 중 보유 현황 판정 */
export function findHistoricalBondsForGeneral(
  generalName: string,
  ownedGeneralNames: ReadonlyArray<string>
): ReadonlyArray<GeneralBondMatch> {
  const ownedSet = new Set(ownedGeneralNames);
  return OFFICIAL_HISTORICAL_BONDS.filter((bond) => bond.members.includes(generalName)).map(
    (bond) => {
      const ownedMembers = bond.members.filter((m) => ownedSet.has(m));
      const missingMembers = bond.members.filter((m) => !ownedSet.has(m));
      return {
        bond,
        ownedMembers,
        missingMembers,
        isUnlocked: ownedMembers.length >= bond.minRequired,
      };
    }
  );
}

export {
  evaluateGeneralBreakthroughAndAwakening,
  evaluateInitiativeOrderChance,
  MAX_BREAKTHROUGH_RED_STARS,
  OFFICIAL_HISTORICAL_BONDS,
};
