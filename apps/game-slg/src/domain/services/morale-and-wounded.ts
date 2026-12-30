/**
 * 원정 사기(Morale) 감쇄 · 전진 요새(FORT) 보급 · 부상병(Wounded) 회수·치료 도메인 정책
 * 순수 도메인 서비스 (외부 의존성 0)
 */

export const MIN_MARCH_MORALE = 60;
export const MAX_MARCH_MORALE = 100;
export const MORALE_DECAY_PER_HEX = 4;
export const WOUNDED_RECOVERY_RATE = 0.5;
export const WOUNDED_HEAL_FOOD_PER_TROOP = 1;

/**
 * 출진 거리(헥스 칸 수) 기반 부대 사기 계산
 * - 목표 반경 내 아군 전진 요새(FORT)가 있으면 보급선 확보로 사기 100 유지
 * - 그 외에는 1칸 초과 거리당 4씩 감쇄, 하한 60 보장
 */
export function calculateMarchMorale(distance: number, hasNearbyFort: boolean): number {
  if (hasNearbyFort) return MAX_MARCH_MORALE;
  const effectiveExtraDistance = Math.max(0, distance - 1);
  return Math.max(MIN_MARCH_MORALE, MAX_MARCH_MORALE - effectiveExtraDistance * MORALE_DECAY_PER_HEX);
}

/**
 * 사기(60~100)에 따른 실전 전투력 배율
 * - 사기 100 -> 1.00배 (정상 전투력)
 * - 사기  60 -> 0.88배 (장거리 원정 피로 패널티 -12%)
 */
export function getMoraleCombatMultiplier(morale: number): number {
  const clamped = Math.max(MIN_MARCH_MORALE, Math.min(MAX_MARCH_MORALE, morale));
  return 0.7 + (clamped / 100) * 0.3;
}

/**
 * 전투 손실 병력 중 야전 의무대로 회수되는 부상병 수 (손실의 50%, 단일 출처)
 */
export function calculateWoundedRecovery(losses: number): number {
  return Math.floor(Math.max(0, losses) * WOUNDED_RECOVERY_RATE);
}

export interface BattleCasualtySummary {
  readonly totalLosses: number;
  readonly woundedRecovered: number;
  readonly deadTroops: number;
  readonly healFoodCost: number;
}

/**
 * A-2 단일 출처 공식: 토스트 · 전보 · 의관/막사 패널이 모두 동일한 손실·부상·전사·치료비 수치를 사용합니다.
 */
export function resolveBattleCasualtySummary(totalLosses: number): BattleCasualtySummary {
  const safeLosses = Math.max(0, Math.round(totalLosses));
  const woundedRecovered = calculateWoundedRecovery(safeLosses);
  const deadTroops = Math.max(0, safeLosses - woundedRecovered);
  const healFoodCost = getHealWoundedFoodCost(woundedRecovered);
  return {
    totalLosses: safeLosses,
    woundedRecovered,
    deadTroops,
    healFoodCost,
  };
}

export const FIELD_BATTLE_DEATH_RATE = 0.25;
export const INNER_LAND_DEATH_RATE = 0.1;

export type BattleCasualtyContext = "FIELD" | "INNER_LAND";

/**
 * 천하방주 실측 전투 종료 후 부상병 사망률 차등 공식
 * - 외성 야전/공성(FIELD): 부상병 25% 사망 · 75% 회수
 * - 내성 개간(INNER_LAND): 부상병 10% 사망 · 90% 회수 (초반 개척 Zero-Burnout 보호)
 */
export function resolveOfficialCasualtyByBattleContext(
  totalLosses: number,
  context: BattleCasualtyContext = "FIELD"
): BattleCasualtySummary & { readonly deathRate: number } {
  const safeLosses = Math.max(0, Math.round(totalLosses));
  const deathRate = context === "INNER_LAND" ? INNER_LAND_DEATH_RATE : FIELD_BATTLE_DEATH_RATE;
  const deadTroops = Math.floor(safeLosses * deathRate);
  const woundedRecovered = Math.max(0, safeLosses - deadTroops);
  const healFoodCost = getHealWoundedFoodCost(woundedRecovered);
  return {
    totalLosses: safeLosses,
    woundedRecovered,
    deadTroops,
    healFoodCost,
    deathRate,
  };
}

/**
 * 부상병 치료에 필요한 식량 비용 (부상병 1명당 식량 1)
 */
export function getHealWoundedFoodCost(amount: number): number {
  return Math.max(0, Math.floor(amount)) * WOUNDED_HEAL_FOOD_PER_TROOP;
}
