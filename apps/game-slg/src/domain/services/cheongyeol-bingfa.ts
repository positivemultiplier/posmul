/**
 * 《삼국지: 천하결전》 공식 병법(兵法) 3슬롯 · 책자 재연구 천장 · 초보자 48h 무료 교체 SSOT
 * - 병법1: Lv.25 / 10,000 동전
 * - 병법2: Lv.30 / 30,000 동전
 * - 병법3: Lv.35 / 50,000 동전 (합계 90,000 동전)
 * - 재연구: 3슬롯 해금 후 책자 4개 소모 · 10회 시 전용 병법 확정(이후 3회마다 보장)
 *   · 10회 이후 잔편 제외 / 20회 이후 수기 제외
 */

export type BingfaGrade = "FRAGMENT" | "MANUSCRIPT" | "MASTERPIECE" | "EXCLUSIVE";

export interface BingfaSlotRequirement {
  readonly slotIndex: 0 | 1 | 2;
  readonly label: string;
  readonly unlockLevel: number;
  readonly copperCost: number;
}

export const BINGFA_SLOT_REQUIREMENTS: ReadonlyArray<BingfaSlotRequirement> = [
  { slotIndex: 0, label: "병법 1", unlockLevel: 25, copperCost: 10_000 },
  { slotIndex: 1, label: "병법 2", unlockLevel: 30, copperCost: 30_000 },
  { slotIndex: 2, label: "병법 3", unlockLevel: 35, copperCost: 50_000 },
];

export const BINGFA_REROLL_BOOK_COST = 4;
export const BINGFA_EXCLUSIVE_PITY_FIRST = 10;
export const BINGFA_EXCLUSIVE_PITY_REPEAT = 3;

export interface BingfaEntry {
  readonly id: string;
  readonly name: string;
  readonly grade: BingfaGrade;
  readonly gradeLabel: string;
  readonly effectSummary: string;
  readonly offenseBonusPct: number;
  readonly defenseBonusPct: number;
}

export const BINGFA_POOL: ReadonlyArray<BingfaEntry> = [
  {
    id: "frag-charge",
    name: "돌격 잔편",
    grade: "FRAGMENT",
    gradeLabel: "잔편",
    effectSummary: "일반 공격 피해 +4%",
    offenseBonusPct: 4,
    defenseBonusPct: 0,
  },
  {
    id: "frag-guard",
    name: "수비 잔편",
    grade: "FRAGMENT",
    gradeLabel: "잔편",
    effectSummary: "받는 병기 피해 -4%",
    offenseBonusPct: 0,
    defenseBonusPct: 4,
  },
  {
    id: "manu-swift",
    name: "선제 수기",
    grade: "MANUSCRIPT",
    gradeLabel: "수기",
    effectSummary: "선공 +15 · 액티브 피해 +6%",
    offenseBonusPct: 6,
    defenseBonusPct: 1,
  },
  {
    id: "manu-ironwall",
    name: "철벽 수기",
    grade: "MANUSCRIPT",
    gradeLabel: "수기",
    effectSummary: "받는 모든 피해 -6%",
    offenseBonusPct: 0,
    defenseBonusPct: 6,
  },
  {
    id: "master-stratagem",
    name: "기정 선본",
    grade: "MASTERPIECE",
    gradeLabel: "선본",
    effectSummary: "액티브·추격 발동률 +5% · 피해 +8%",
    offenseBonusPct: 8,
    defenseBonusPct: 2,
  },
  {
    id: "master-calm",
    name: "부동 선본",
    grade: "MASTERPIECE",
    gradeLabel: "선본",
    effectSummary: "받는 피해 -8% · 1~2턴 제어 저항",
    offenseBonusPct: 1,
    defenseBonusPct: 8,
  },
  {
    id: "master-fury",
    name: "파진 선본",
    grade: "MASTERPIECE",
    gradeLabel: "선본",
    effectSummary: "회심·묘격 +6% · 주는 피해 +9%",
    offenseBonusPct: 9,
    defenseBonusPct: 0,
  },
  {
    id: "excl-wushuang",
    name: "무쌍 도략 (전용)",
    grade: "EXCLUSIVE",
    gradeLabel: "전용",
    effectSummary: "고유 전법 위력 +15% · 받는 피해 -6%",
    offenseBonusPct: 15,
    defenseBonusPct: 6,
  },
  {
    id: "excl-dragon",
    name: "와룡 병서 (전용)",
    grade: "EXCLUSIVE",
    gradeLabel: "전용",
    effectSummary: "책략·치유 +14% · 아군 전체 피감 -5%",
    offenseBonusPct: 12,
    defenseBonusPct: 8,
  },
];

export function canUnlockBingfaSlot(params: {
  readonly slotIndex: 0 | 1 | 2;
  readonly generalLevel: number;
  readonly unlockedSlotCount: number;
  readonly copperBalance: number;
}): { readonly canUnlock: boolean; readonly reason: string | null; readonly requirement: BingfaSlotRequirement } {
  const { slotIndex, generalLevel, unlockedSlotCount, copperBalance } = params;
  const req = BINGFA_SLOT_REQUIREMENTS[slotIndex];
  if (slotIndex > unlockedSlotCount) {
    return {
      canUnlock: false,
      reason: `병법 ${slotIndex} 슬롯을 먼저 연구해야 합니다.`,
      requirement: req,
    };
  }
  if (generalLevel < req.unlockLevel) {
    return {
      canUnlock: false,
      reason: `무장 Lv.${req.unlockLevel} 달성 시 해금됩니다.`,
      requirement: req,
    };
  }
  if (copperBalance < req.copperCost) {
    return {
      canUnlock: false,
      reason: `동전 ${req.copperCost.toLocaleString()}이 필요합니다.`,
      requirement: req,
    };
  }
  return { canUnlock: true, reason: null, requirement: req };
}

/**
 * 결정론적 병법 3지선다 추첨 (공식 천장 규칙 반영)
 * - researchCount === 10: 전용 병법 1개 확정
 * - researchCount > 10 && (researchCount - 10) % 3 === 0: 전용 병법 1개 확정
 * - researchCount > 10: 잔편(FRAGMENT) 제외
 * - researchCount > 20: 수기(MANUSCRIPT) 제외
 */
export function rollBingfaChoices(params: {
  readonly seed: number;
  readonly researchCount: number;
  readonly equippedIds: ReadonlyArray<string>;
  readonly hasExclusiveEquipped?: boolean;
}): ReadonlyArray<BingfaEntry> {
  const { seed, researchCount, equippedIds, hasExclusiveEquipped = false } = params;
  const equippedSet = new Set(equippedIds);

  const isExclusiveGuaranteed =
    !hasExclusiveEquipped &&
    (researchCount === BINGFA_EXCLUSIVE_PITY_FIRST ||
      (researchCount > BINGFA_EXCLUSIVE_PITY_FIRST &&
        (researchCount - BINGFA_EXCLUSIVE_PITY_FIRST) % BINGFA_EXCLUSIVE_PITY_REPEAT === 0));

  const eligible = BINGFA_POOL.filter((item) => {
    if (equippedSet.has(item.id)) return false;
    if (hasExclusiveEquipped && item.grade === "EXCLUSIVE") return false;
    if (researchCount > 10 && item.grade === "FRAGMENT") return false;
    if (researchCount > 20 && item.grade === "MANUSCRIPT") return false;
    return true;
  });

  const choices: BingfaEntry[] = [];
  if (isExclusiveGuaranteed) {
    const exclusives = eligible.filter((e) => e.grade === "EXCLUSIVE");
    if (exclusives.length > 0) {
      choices.push(exclusives[Math.abs(seed) % exclusives.length]);
    }
  }

  const remaining = eligible.filter((e) => !choices.some((c) => c.id === e.id));
  let cursor = Math.abs(seed * 31 + researchCount * 17);
  while (choices.length < 3 && remaining.length > 0) {
    const idx = cursor % remaining.length;
    choices.push(remaining.splice(idx, 1)[0]);
    cursor = cursor * 7 + 13;
  }
  return choices;
}

export interface NewbieResetPolicy {
  readonly isNewbiePeriod: boolean;
  readonly skillResetFree: boolean;
  readonly levelSwapFree: boolean;
  readonly weeklyFreeQuota: number;
  readonly staminaInheritRule: string;
  readonly retireRefundRule: string;
}

/**
 * 초보자 보호 48시간 전법 초기화 · 무장 레벨 교체 · 퇴진 반환 공식 규칙
 */
export function evaluateNewbieSwapAndReset(elapsedSeasonHours: number): NewbieResetPolicy {
  const isNewbiePeriod = elapsedSeasonHours < 48;
  if (isNewbiePeriod) {
    return {
      isNewbiePeriod: true,
      skillResetFree: true,
      levelSwapFree: true,
      weeklyFreeQuota: 999,
      staminaInheritRule: "높은 쪽 체력 함께 교체",
      retireRefundRule: "예비병 100% 즉시 반환",
    };
  }
  return {
    isNewbiePeriod: false,
    skillResetFree: true,
    levelSwapFree: true,
    weeklyFreeQuota: 10,
    staminaInheritRule: "낮은 쪽 체력 일괄 계승",
    retireRefundRule: "징병 군량 80% 반환",
  };
}

/**
 * 공식 개척 DAY1~3 내성 개간지 · 토지 권장 무장 레벨 상수
 */
export const OFFICIAL_INNER_LAND_RULES = {
  totalPlots: 24,
  maxSameResourceType: 20,
  convertWaitSeconds: 0,
  dailyTuntianRecovery: 5,
  maxTuntianAccumulated: 20,
  recommendedGeneralLevelByTile: {
    4: 10,
    5: 15,
    6: 20,
    7: 25,
    8: 30,
    9: 35,
    10: 40,
  },
} as const;
