/**
 * 《삼국지: 천하결전》 공식 역사 인연(연분) 12종 · 무장 돌파(1~5홍성) · Lv.20 각성 · 선공 70초과 확정선행 · 1~5군 중복잠금 엔진
 * - 출처: 삼천 데이터 편성 가이드 & 공식 카페 인연/돌파 가이드
 * - 100% 결정론적 순수 TypeScript (외부 API 비용 0원)
 */

export const AWAKENING_UNLOCK_LEVEL = 20;
export const AWAKENING_REQUIRED_FIVE_STARS = 2;
export const MAX_BREAKTHROUGH_RED_STARS = 5;
export const GUARANTEED_INITIATIVE_DIFF = 70; // 선공 차이 70 초과 시 반드시 선행 행동

export interface HistoricalBondSpec {
  readonly id: string;
  readonly name: string;
  readonly members: ReadonlyArray<string>;
  readonly minRequired: 2 | 3;
  readonly bonusSummary: string;
  readonly statBonus: { readonly might?: number; readonly intellect?: number; readonly command?: number; readonly speed?: number };
}

/** 공식 역사 인연(연분) 12종 */
export const OFFICIAL_HISTORICAL_BONDS: ReadonlyArray<HistoricalBondSpec> = [
  { id: "BOND_TAOYUAN", name: "도원결의", members: ["유비", "관우", "장비"], minRequired: 3, bonusSummary: "전투 6턴 방어(피해 경감) 2회 부여 · 통솔 +15", statBonus: { command: 15 } },
  { id: "BOND_FIVE_TIGERS", name: "오호대장군", members: ["관우", "장비", "조운", "마초", "황충"], minRequired: 3, bonusSummary: "무력 +15 · 통솔 +10 · 주장 회심 +8%", statBonus: { might: 15, command: 10 } },
  { id: "BOND_FIVE_WEI", name: "위나라 오자양장", members: ["장료", "장합", "서황", "우금", "악진"], minRequired: 3, bonusSummary: "선공 +14 · 병기 피해 +6%", statBonus: { speed: 14, might: 8 } },
  { id: "BOND_WU_ADMIRALS", name: "강동 대도독", members: ["주유", "노숙", "여몽", "육손"], minRequired: 3, bonusSummary: "지력 +16 · 액티브 전법 피해 +6%", statBonus: { intellect: 16 } },
  { id: "BOND_WU_ROYAL", name: "동오 패업", members: ["손견", "손책", "손권", "손상향"], minRequired: 3, bonusSummary: "통솔 +14 · 첫 2턴 받는 피해 -6%", statBonus: { command: 14 } },
  { id: "BOND_BEAUTIES", name: "난세의 미인", members: ["초선", "견희", "소교", "대교", "황월영"], minRequired: 3, bonusSummary: "지력 +12 · 치유 및 지원 효과 +8%", statBonus: { intellect: 12 } },
  { id: "BOND_WEI_STRATEGISTS", name: "위나라 모사단", members: ["조조", "곽가", "순욱", "사마의", "가후"], minRequired: 3, bonusSummary: "지력 +15 · 묘책 확률 +6%", statBonus: { intellect: 15 } },
  { id: "BOND_LUBU_ARMY", name: "비장 군웅", members: ["여포", "초선", "진궁", "고순", "화웅"], minRequired: 3, bonusSummary: "무력 +16 · 연타 발동 시 피해 +8%", statBonus: { might: 16 } },
  { id: "BOND_SHU_BRAINS", name: "촉한 지략", members: ["제갈량", "방통", "법정", "황월영", "서서"], minRequired: 3, bonusSummary: "지력 +16 · 제어 발동 확률 +5%", statBonus: { intellect: 16 } },
  { id: "BOND_XILIANG", name: "서량 철기", members: ["마초", "마등", "방덕", "동탁"], minRequired: 3, bonusSummary: "선공 +15 · 첫 3턴 회심 +6%", statBonus: { speed: 15, might: 10 } },
  { id: "BOND_CHIBI_ALLIES", name: "적벽 동맹", members: ["유비", "주유", "제갈량", "손권"], minRequired: 3, bonusSummary: "통솔 +12 · 지력 +12 · 화공 피해 +10%", statBonus: { command: 12, intellect: 12 } },
  { id: "BOND_HAN_LOYAL", name: "한실 충신", members: ["황보숭", "노식", "조운", "유비"], minRequired: 3, bonusSummary: "통솔 +15 · 병력 50% 미만 피감 -8%", statBonus: { command: 15 } },
];

/** 편성된 무장 이름 배열에서 발동되는 역사 인연 조회 */
export function evaluateActiveHistoricalBonds(generalNames: ReadonlyArray<string>): ReadonlyArray<HistoricalBondSpec> {
  const nameSet = new Set(generalNames);
  return OFFICIAL_HISTORICAL_BONDS.filter((bond) => {
    const matched = bond.members.filter((m) => nameSet.has(m)).length;
    return matched >= bond.minRequired;
  });
}

/** 무장 돌파(1~5홍성) & Lv.20 각성 보너스 계산 */
export function evaluateGeneralBreakthroughAndAwakening(params: {
  readonly level: number;
  readonly redStars: number; // 0~5
  readonly isAwakened: boolean;
}): {
  readonly clampedRedStars: number;
  readonly extraFreeStatPoints: number;
  readonly damageDealtBonusPct: number;
  readonly damageTakenReductionPct: number;
  readonly canAwaken: boolean;
  readonly tacticSlotsUnlocked: 2 | 3;
} {
  const clampedRedStars = Math.max(0, Math.min(MAX_BREAKTHROUGH_RED_STARS, Math.round(params.redStars)));
  const canAwaken = params.level >= AWAKENING_UNLOCK_LEVEL;
  const tacticSlotsUnlocked: 2 | 3 = params.isAwakened && canAwaken ? 3 : 2;
  return {
    clampedRedStars,
    extraFreeStatPoints: clampedRedStars * 10,
    damageDealtBonusPct: clampedRedStars * 2,
    damageTakenReductionPct: clampedRedStars * 2,
    canAwaken,
    tacticSlotsUnlocked,
  };
}

/** 공식 선공(행동 순서) 판정: 선공 차이 70 초과 시 100% 선행, 이하 시 확률 경쟁 */
export function evaluateInitiativeOrderChance(myInitiative: number, enemyInitiative: number): {
  readonly diff: number;
  readonly guaranteedFirst: boolean;
  readonly firstMoveChancePct: number;
  readonly ruleLabel: string;
} {
  const diff = Math.round(myInitiative - enemyInitiative);
  if (diff > GUARANTEED_INITIATIVE_DIFF) {
    return {
      diff,
      guaranteedFirst: true,
      firstMoveChancePct: 100,
      ruleLabel: `선공 +${diff} (>70) · 100% 확정 선행`,
    };
  }
  if (diff < -GUARANTEED_INITIATIVE_DIFF) {
    return {
      diff,
      guaranteedFirst: false,
      firstMoveChancePct: 0,
      ruleLabel: `선공 ${diff} (<-70) · 적 100% 선행`,
    };
  }
  const pct = Math.max(5, Math.min(95, Math.round(50 + (diff / GUARANTEED_INITIATIVE_DIFF) * 45)));
  return {
    diff,
    guaranteedFirst: false,
    firstMoveChancePct: pct,
    ruleLabel: `선공 차 ${diff >= 0 ? `+${diff}` : diff} · 선행 확률 ${pct}% (확률 경쟁)`,
  };
}

/** 1군~5군 시즌 중복 자원(장수·학습 전법) 충돌 검사 */
export function validateMultiSquadResourceLock(
  squads: ReadonlyArray<{
    readonly squadName: string;
    readonly generals: ReadonlyArray<string>;
    readonly tactics: ReadonlyArray<string>;
  }>
): {
  readonly isValid: boolean;
  readonly duplicateGenerals: ReadonlyArray<string>;
  readonly duplicateTactics: ReadonlyArray<string>;
} {
  const seenGen = new Set<string>();
  const dupGen = new Set<string>();
  const seenTac = new Set<string>();
  const dupTac = new Set<string>();

  for (const sq of squads) {
    for (const g of sq.generals) {
      if (seenGen.has(g)) dupGen.add(g);
      else seenGen.add(g);
    }
    for (const t of sq.tactics) {
      if (seenTac.has(t)) dupTac.add(t);
      else seenTac.add(t);
    }
  }
  return {
    isValid: dupGen.size === 0 && dupTac.size === 0,
    duplicateGenerals: Array.from(dupGen),
    duplicateTactics: Array.from(dupTac),
  };
}
