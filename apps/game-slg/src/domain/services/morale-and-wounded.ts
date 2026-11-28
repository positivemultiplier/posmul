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
 * 전투 손실 병력 중 야전 의무대로 회수되는 부상병 수 (손실의 50%)
 */
export function calculateWoundedRecovery(losses: number): number {
  return Math.floor(Math.max(0, losses) * WOUNDED_RECOVERY_RATE);
}

/**
 * 부상병 치료에 필요한 식량 비용 (부상병 1명당 식량 1)
 */
export function getHealWoundedFoodCost(amount: number): number {
  return Math.max(0, Math.floor(amount)) * WOUNDED_HEAL_FOOD_PER_TROOP;
}
