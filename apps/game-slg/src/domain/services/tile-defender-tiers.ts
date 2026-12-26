import type { TroopType } from "../value-objects/troop-type";

/**
 * 토지 수비군 난이도 티어(쉬움 · 보통 · 어려움) 및 예비병 손실 경고 순수 도메인 서비스
 * - 삼국지 SLG 개척의 핵심 재미인 "토지별 수비군 편성 편차 골라먹기"와
 *   "무리한 개척으로 인한 예비병 고갈 방지"를 72시간 3일천하 템포에 맞게 구현합니다.
 * - 외부 의존성 0 (순수 함수)
 */

export type TileDifficultyTier = "EASY" | "NORMAL" | "HARD";

export interface TileGarrisonPreset {
  readonly id: string;
  readonly minLevel: number;
  readonly maxLevel: number;
  readonly difficulty: TileDifficultyTier;
  readonly difficultyLabel: string;
  readonly defenderLineup: string;
  readonly troopType: TroopType;
  readonly counterTroop: TroopType;
  /** 수비군 편성 난이도 보정 계수 (EASY 0.88~0.90x · NORMAL 1.00x · HARD 1.12~1.15x) */
  readonly powerModifier: number;
  readonly tacticalTip: string;
  /** 공식 카페 #1352/#4556 기반 추천 개척 조합 */
  readonly recommendedDeck: string;
  /** 공식 카페 #4556 기반 권장 개척 레벨 */
  readonly recommendedLevel: string;
}

export const TILE_GARRISON_PRESETS: ReadonlyArray<TileGarrisonPreset> = [
  // Lv.4~6 중급 개척지 (공식 카페 #4556 W1 난이도표 반영 · 쉬움/보통/어려움 3분할 균등)
  {
    id: "MID_EASY_WENPING",
    minLevel: 4,
    maxLevel: 6,
    difficulty: "EASY",
    difficultyLabel: "쉬움 · 첫 개척 추천",
    defenderLineup: "문빙·동습·유엽 (창병 주력)",
    troopType: "SPEAR",
    counterTroop: "ARCHER",
    powerModifier: 0.9,
    tacticalTip: "화력이 낮아 궁병 선제 타격 시 예비병 손실이 가장 적은 첫 개척 표적입니다.",
    recommendedDeck: "원소·채문희·동탁 (또는 손대성)",
    recommendedLevel: "Lv.10~17 (내성 우선 권장)",
  },
  {
    id: "MID_NORMAL_ZANG",
    minLevel: 4,
    maxLevel: 6,
    difficulty: "NORMAL",
    difficultyLabel: "보통",
    defenderLineup: "조진·공융·장만성 (방패병 주력)",
    troopType: "SHIELD",
    counterTroop: "CAVALRY",
    powerModifier: 1.0,
    tacticalTip: "방어력이 준수하므로 기병 돌파로 빠르게 정리하는 것이 유리합니다.",
    recommendedDeck: "원소·채문희·동탁",
    recommendedLevel: "Lv.11~18",
  },
  {
    id: "MID_HARD_CAVALRY",
    minLevel: 4,
    maxLevel: 6,
    difficulty: "HARD",
    difficultyLabel: "어려움 · 우회 권장",
    defenderLineup: "황개·조진·장만성 (기병 돌격)",
    troopType: "CAVALRY",
    counterTroop: "SPEAR",
    powerModifier: 1.12,
    tacticalTip: "초반 폭딜로 예비병이 크게 갈릴 수 있어 창병 상성 확보 후 공략하세요.",
    recommendedDeck: "원소·채문희·동탁 (창병 상성)",
    recommendedLevel: "Lv.12~18 (우회 권장)",
  },
  // Lv.7~8 고급 개척지 (공식 카페 #4556 W1 난이도표 반영)
  {
    id: "HIGH_EASY_LOGISTICS",
    minLevel: 7,
    maxLevel: 8,
    difficulty: "EASY",
    difficultyLabel: "쉬움 · 첫 개척 추천",
    defenderLineup: "등애·곽도·진무 (창병)",
    troopType: "SPEAR",
    counterTroop: "ARCHER",
    powerModifier: 0.9,
    tacticalTip: "고레벨 토지 중 손실이 가장 적은 핵심 첫 개척 표적입니다.",
    recommendedDeck: "좌자·전풍·장녕",
    recommendedLevel: "Lv.21~27",
  },
  {
    id: "HIGH_NORMAL_MIXED",
    minLevel: 7,
    maxLevel: 8,
    difficulty: "NORMAL",
    difficultyLabel: "보통",
    defenderLineup: "장합·정보·우금 (방패병)",
    troopType: "SHIELD",
    counterTroop: "CAVALRY",
    powerModifier: 1.0,
    tacticalTip: "회합이 길어지므로 병법 해금(Lv.20) 및 보물 장착 후 도전을 권장합니다.",
    recommendedDeck: "좌자·전풍·장녕",
    recommendedLevel: "Lv.22~28",
  },
  {
    id: "HIGH_HARD_CONTROL",
    minLevel: 7,
    maxLevel: 8,
    difficulty: "HARD",
    difficultyLabel: "어려움 · 우회 권장",
    defenderLineup: "감녕·장합·황월영 (기병)",
    troopType: "CAVALRY",
    counterTroop: "SPEAR",
    powerModifier: 1.12,
    tacticalTip: "치명타·제어가 까다로워 초반 랭킹전에서는 우회 개척을 추천합니다.",
    recommendedDeck: "좌자·전풍·장녕 (창병 상성)",
    recommendedLevel: "Lv.24~29 (우회 권장)",
  },
  // Lv.9~12 최상급 개척지 (공식 카페 #4578 9~12레벨 난이도표 반영)
  {
    id: "ELITE_EASY_ZHANGFEI",
    minLevel: 9,
    maxLevel: 12,
    difficulty: "EASY",
    difficultyLabel: "쉬움 · 첫 개척 추천",
    defenderLineup: "장비·손상향·채문희 (창병)",
    troopType: "SPEAR",
    counterTroop: "ARCHER",
    powerModifier: 0.9,
    tacticalTip: "9~12레벨 첫 개척 1순위 표적입니다. 감녕·황충 상대 시 [허점 공략] 교체를 권장합니다.",
    recommendedDeck: "강유·SP제갈량·유비 (안형진)",
    recommendedLevel: "Lv.32~39",
  },
  {
    id: "ELITE_NORMAL_LUMENG",
    minLevel: 9,
    maxLevel: 12,
    difficulty: "NORMAL",
    difficultyLabel: "보통",
    defenderLineup: "여몽·정욱·소교 (방패병)",
    troopType: "SHIELD",
    counterTroop: "CAVALRY",
    powerModifier: 1.0,
    tacticalTip: "2부대 연전을 대비해 병력 만충·예비병 여유를 확보한 뒤 진입하세요.",
    recommendedDeck: "강유·SP제갈량·유비 (안형진)",
    recommendedLevel: "Lv.33~40",
  },
  {
    id: "ELITE_HARD_ZHOUYU",
    minLevel: 9,
    maxLevel: 12,
    difficulty: "HARD",
    difficultyLabel: "어려움 · 우회 권장",
    defenderLineup: "주유·여몽·노숙 (궁병)",
    troopType: "ARCHER",
    counterTroop: "SHIELD",
    powerModifier: 1.14,
    tacticalTip: "화공·연쇄 제어로 전복 위험이 매우 높습니다. 손상향·주유 덱은 우회를 권장합니다.",
    recommendedDeck: "강유·SP제갈량·유비 (방패 상성)",
    recommendedLevel: "Lv.37~40 (우회 권장)",
  },
];

const LOW_LEVEL_GARRISON_PRESETS: ReadonlyArray<TileGarrisonPreset> = [
  {
    id: "LOW_EASY_MILITIA",
    minLevel: 1,
    maxLevel: 3,
    difficulty: "EASY",
    difficultyLabel: "쉬움 · 개척 추천",
    defenderLineup: "황건 의용병 (창병 주력)",
    troopType: "SPEAR",
    counterTroop: "ARCHER",
    powerModifier: 0.88,
    tacticalTip: "편성이 느슨해 초반 저레벨 부대로도 피해가 가장 적습니다.",
    recommendedDeck: "손책·대교·서성 (손대성 기형진)",
    recommendedLevel: "Lv.3~8",
  },
  {
    id: "LOW_NORMAL_GARRISON",
    minLevel: 1,
    maxLevel: 3,
    difficulty: "NORMAL",
    difficultyLabel: "보통",
    defenderLineup: "군현 둔전병 (방패병 주력)",
    troopType: "SHIELD",
    counterTroop: "CAVALRY",
    powerModifier: 1.0,
    tacticalTip: "표준 수비 편제입니다. 기병 상성을 맞추면 안정적으로 제압합니다.",
    recommendedDeck: "손책·대교·서성 (손대성 기형진)",
    recommendedLevel: "Lv.5~9",
  },
  {
    id: "LOW_HARD_SCOUT",
    minLevel: 1,
    maxLevel: 3,
    difficulty: "HARD",
    difficultyLabel: "어려움 · 우회 권장",
    defenderLineup: "서량 척후 기병 (기병 주력)",
    troopType: "CAVALRY",
    counterTroop: "SPEAR",
    powerModifier: 1.15,
    tacticalTip: "동급 토지 중 화력이 강합니다. 창병 상성이 없으면 쉬운 토지 우회를 권장합니다.",
    recommendedDeck: "손책·대교·서성 (창병 상성)",
    recommendedLevel: "Lv.6~10 (우회 권장)",
  },
];

/** 좌표(q, r)와 토지 레벨(4~10) 기준으로 결정론적 수비군 프리셋 반환 (Lv.3 이하 null) */
export function resolveTileGarrisonPreset(params: {
  readonly q: number;
  readonly r: number;
  readonly resourceLevel: number;
}): TileGarrisonPreset | null {
  const lv = Math.round(params.resourceLevel || 1);
  if (lv < 4) return null;

  const candidates = TILE_GARRISON_PRESETS.filter(
    (p) => lv >= p.minLevel && lv <= p.maxLevel
  );
  if (candidates.length === 0) return null;

  const hash = Math.abs(params.q * 73856093 ^ params.r * 19349663 ^ lv * 83492791);
  return candidates[hash % candidates.length] ?? candidates[0] ?? null;
}

/**
 * Sprint 40/41: Lv.1~10 전 구간 토지별 상이 난이도(쉬움 0.88~0.90x · 보통 1.00x · 어려움 1.12~1.15x) 반환
 */
export function resolveAnyTileGarrisonProfile(params: {
  readonly q: number;
  readonly r: number;
  readonly resourceLevel: number;
}): TileGarrisonPreset {
  const high = resolveTileGarrisonPreset(params);
  if (high) return high;
  const lv = Math.max(1, Math.min(3, Math.round(params.resourceLevel || 1)));
  const hash = Math.abs(params.q * 73856093 ^ params.r * 19349663 ^ lv * 2654435761);
  return LOW_LEVEL_GARRISON_PRESETS[hash % LOW_LEVEL_GARRISON_PRESETS.length] ?? LOW_LEVEL_GARRISON_PRESETS[0]!;
}

/** 공식 카페 #1352 토지 레벨별 번영도 보너스 (공터 50, Lv.1~12 레벨×100) */
export function getTileProsperityBonus(resourceLevel: number): number {
  const lv = Math.max(0, Math.min(12, Math.round(resourceLevel || 0)));
  return lv === 0 ? 50 : lv * 100;
}

export type ReserveRiskLevel = "SAFE" | "CAUTION" | "CRITICAL";

export interface ReserveTroopRiskAssessment {
  readonly level: ReserveRiskLevel;
  readonly expectedLoss: number;
  readonly postBattleReserve: number;
  readonly lossToReservePct: number;
  readonly warningLabel: string;
}

/**
 * 개척 출진 전 예비병 고갈 위험도 평가
 * - 예상 손실이 가용 예비병의 50% 초과 또는 전투 후 예비병 300 미만 -> CRITICAL
 * - 예상 손실이 가용 예비병의 30% 초과 또는 전투 후 예비병 600 미만 -> CAUTION
 * - 그 외 -> SAFE
 */
export function evaluateReserveTroopRisk(params: {
  readonly expectedLoss: number;
  readonly currentReserveTroops: number;
  readonly squadTroops: number;
}): ReserveTroopRiskAssessment {
  const loss = Math.max(0, Math.round(params.expectedLoss));
  const reserve = Math.max(0, Math.round(params.currentReserveTroops));
  const postBattleReserve = Math.max(0, reserve - loss);
  const lossToReservePct =
    reserve <= 0 ? (loss > 0 ? 100 : 0) : Math.min(100, Math.round((loss / reserve) * 100));

  if (loss > 0 && (lossToReservePct >= 50 || postBattleReserve < 300)) {
    return {
      level: "CRITICAL",
      expectedLoss: loss,
      postBattleReserve,
      lossToReservePct,
      warningLabel: `예비병 고갈 위험! 예상 손실 ${loss.toLocaleString()}명 (보유 예비병의 ${lossToReservePct}%) — 둔전·쉬운 토지 우회 권장`,
    };
  }

  if (loss > 0 && (lossToReservePct >= 30 || postBattleReserve < 600)) {
    return {
      level: "CAUTION",
      expectedLoss: loss,
      postBattleReserve,
      lossToReservePct,
      warningLabel: `예비병 주의: 예상 손실 ${loss.toLocaleString()}명 · 전투 후 잔여 ${postBattleReserve.toLocaleString()}명`,
    };
  }

  return {
    level: "SAFE",
    expectedLoss: loss,
    postBattleReserve,
    lossToReservePct,
    warningLabel: `예비병 안정 (전투 후 잔여 약 ${postBattleReserve.toLocaleString()}명)`,
  };
}
