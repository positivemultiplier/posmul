/**
 * 정통 삼국지 SLG 5대 병종 및 상성/적성 규칙
 * - 상성: 기병 > 방패병 > 궁병 > 창병 > 기병
 * - 공성 병기(SIEGE): 성벽 내구도 파괴 2.2배 특화, 일반 야전 교전 취약
 */
export type TroopType = "CAVALRY" | "SHIELD" | "ARCHER" | "SPEAR" | "SIEGE";
export type AptitudeRank = "S" | "A" | "B" | "C";

export const TROOP_LABELS: Record<TroopType, string> = {
  CAVALRY: "기병",
  SHIELD: "방패병",
  ARCHER: "궁병",
  SPEAR: "창병",
  SIEGE: "공성 병기",
};

/** 병종별 기본 행군 속도 (타일/분 기준 보정 계수) */
export const TROOP_SPEED_FACTOR: Record<TroopType, number> = {
  CAVALRY: 1.35,
  SPEAR: 1.0,
  ARCHER: 1.0,
  SHIELD: 0.9,
  SIEGE: 0.65,
};

/** 병종별 성벽 공성 피해 배율 */
export const TROOP_SIEGE_MULTIPLIER: Record<TroopType, number> = {
  CAVALRY: 0.9,
  SHIELD: 1.0,
  ARCHER: 0.95,
  SPEAR: 1.0,
  SIEGE: 2.2,
};

const COUNTER_MAP: Record<TroopType, TroopType | null> = {
  CAVALRY: "SHIELD",
  SHIELD: "ARCHER",
  ARCHER: "SPEAR",
  SPEAR: "CAVALRY",
  SIEGE: null,
};

/** 공격 측 병종이 수비 측 병종을 상대로 얻는 상성 배율 */
export function getTroopCounterMultiplier(attacker: TroopType, defender: TroopType): number {
  if (attacker === "SIEGE" && defender !== "SIEGE") return 0.75;
  if (defender === "SIEGE" && attacker !== "SIEGE") return 1.25;
  if (COUNTER_MAP[attacker] === defender) return 1.18;
  if (COUNTER_MAP[defender] === attacker) return 0.85;
  return 1.0;
}

/** 장수 병종 적성(S/A/B/C)에 따른 스탯 반영 배율 */
export function getAptitudeMultiplier(rank: string): number {
  switch (rank) {
    case "S":
      return 1.2;
    case "A":
      return 1.0;
    case "B":
      return 0.85;
    default:
      return 0.7;
  }
}
