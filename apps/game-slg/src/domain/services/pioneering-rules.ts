/**
 * 《삼국지: 천하결전》 공식 벤치마크 기반 개척 · 체력 차등 소모 · 초보자 보호 · 6대 직업 · 개인 계책 도메인 서비스
 * - 외부 의존성 0 (순수 함수)
 * - 72시간 3일천하 템포 압축 적용 (docs/CHEONHA_BENCHMARK_DEV_SPEC.md SSOT)
 */

export type StaminaTier = "OVERWHELMING" | "ADVANTAGE" | "EVEN" | "UNDERDOG";

export interface TileStaminaEvaluation {
  readonly tier: StaminaTier;
  readonly staminaCost: number;
  readonly xpRate: number;
  readonly badgeLabel: string;
  readonly detailTip: string;
}

/**
 * 부대 실력 vs 토지 수비군 비율에 따른 체력(200 상한) 및 경험치 차등 소모 판정:
 * - 현저히 높음 (>= 2.2x): 체력 0, 경험치 0% (저레벨 길 뚫기·도로 연결 부담 제거)
 * - 조금 높음 (>= 1.25x): 체력 20, 경험치 80%
 * - 비슷함 (>= 0.75x): 체력 20, 경험치 100%
 * - 현저히 낮음 (< 0.75x): 체력 20, 경험치 70%
 */
export function evaluateTileStaminaAndXp(
  squadPower: number,
  defenderPower: number
): TileStaminaEvaluation {
  const safeSquad = Math.max(0, squadPower);
  const safeDef = Math.max(1, defenderPower);
  const ratio = safeSquad / safeDef;

  if (ratio >= 2.2) {
    return {
      tier: "OVERWHELMING",
      staminaCost: 0,
      xpRate: 0,
      badgeLabel: "압도 · 체력 0 (길뚫기 무료!)",
      detailTip: "부대 실력이 수비군을 압도해 체력 소모 0으로 도로 연결·개척이 가능합니다.",
    };
  }
  if (ratio >= 1.25) {
    return {
      tier: "ADVANTAGE",
      staminaCost: 20,
      xpRate: 0.8,
      badgeLabel: "우세 · 체력 20 · 경험치 80%",
      detailTip: "안정적인 파밍 구간입니다. 손실을 줄이며 꾸준히 경험치를 얻습니다.",
    };
  }
  if (ratio >= 0.75) {
    return {
      tier: "EVEN",
      staminaCost: 20,
      xpRate: 1.0,
      badgeLabel: "호각 · 체력 20 · 경험치 100%",
      detailTip: "적정 난이도 개척지입니다. 최대 경험치(100%)를 획득합니다.",
    };
  }
  return {
    tier: "UNDERDOG",
    staminaCost: 20,
    xpRate: 0.7,
    badgeLabel: "열세 · 체력 20 · 경험치 70%",
    detailTip: "수비군보다 전력이 낮습니다. 정찰 후 상성 유리 부대로 재도전하세요.",
  };
}

export interface NewbieProtectionStatus {
  readonly isActive: boolean;
  readonly remainingMinutes: number;
  readonly captureDurationMultiplier: number;
  readonly woundedRecoveryMultiplier: number;
  readonly heavyLossRefundRate: number;
  readonly freeGeneralSwap: boolean;
  readonly badgeLabel: string;
}

export const NEWBIE_PROTECTION_HOURS_72H = 6;

/**
 * 72시간 3일천하 압축 초보자 보호 기간 (오픈 후 6시간):
 * - 점령 시간 65% 단축 (0.35x)
 * - 중상 회복 65% 단축 (0.35x)
 * - 큰 손실 시 예비병 50% 환급
 * - 무장 교체/전법 초기화 무료
 */
export function evaluateNewbieProtection(elapsedHours: number): NewbieProtectionStatus {
  const safeElapsed = Math.max(0, elapsedHours);
  if (safeElapsed < NEWBIE_PROTECTION_HOURS_72H) {
    const remainingMinutes = Math.max(1, Math.ceil((NEWBIE_PROTECTION_HOURS_72H - safeElapsed) * 60));
    const h = Math.floor(remainingMinutes / 60);
    const m = remainingMinutes % 60;
    return {
      isActive: true,
      remainingMinutes,
      captureDurationMultiplier: 0.35,
      woundedRecoveryMultiplier: 0.35,
      heavyLossRefundRate: 0.5,
      freeGeneralSwap: true,
      badgeLabel: `초보자 보호 ${h > 0 ? `${h}시간 ` : ""}${m}분 · 점령 단축 / 손실 50% 환급`,
    };
  }
  return {
    isActive: false,
    remainingMinutes: 0,
    captureDurationMultiplier: 1.0,
    woundedRecoveryMultiplier: 1.0,
    heavyLossRefundRate: 0,
    freeGeneralSwap: false,
    badgeLabel: "일반 시즌 구간",
  };
}

export type SlgProfessionId =
  | "LOGISTICS"
  | "VANGUARD"
  | "STRATEGIST"
  | "ENGINEER"
  | "HEALER"
  | "RANGER";

export interface SlgProfessionSpec {
  readonly id: SlgProfessionId;
  readonly name: string;
  readonly icon: string;
  readonly signatureSkill: string;
  readonly roleTag: string;
  readonly summary: string;
  readonly bonuses: ReadonlyArray<string>;
  readonly marchSpeedMultiplier: number;
  readonly resourceYieldBonusPct: number;
  readonly casualtyReductionPct: number;
}

export const SLG_PROFESSIONS: ReadonlyArray<SlgProfessionSpec> = [
  {
    id: "LOGISTICS",
    name: "병참",
    icon: "🌾",
    signatureSkill: "【오곡풍양】",
    roleTag: "보급 · 개간 · 토지개발 특화",
    summary: "동맹 보급품과 내성·자원지 산출을 극대화하는 후방 핵심 직업",
    bonuses: ["토지 개발 한도 +8개 (최대 23개)", "자원지 시간당 산출 +15%", "내성 개간 사망률 -10% · 풍작 +25%"],
    marchSpeedMultiplier: 1.0,
    resourceYieldBonusPct: 15,
    casualtyReductionPct: 10,
  },
  {
    id: "VANGUARD",
    name: "진군",
    icon: "⚔️",
    signatureSkill: "【긴급 동원】",
    roleTag: "교전 · 예비병 특화",
    summary: "적 병력을 흡수하고 예비병 수급·전투력을 끌어올리는 최전선 돌격 직업",
    bonuses: ["전투 공격력 +8%", "긴급 징병 병력 +25%", "승리 시 예비병 추가 획득 · 체력 상한 증가"],
    marchSpeedMultiplier: 1.05,
    resourceYieldBonusPct: 0,
    casualtyReductionPct: 5,
  },
  {
    id: "STRATEGIST",
    name: "기좌",
    icon: "📜",
    signatureSkill: "【전략 계획】",
    roleTag: "계책 · 교란 특화",
    summary: "지형 계책·의병 배치와 정찰 정보전으로 전황을 흔드는 책사 직업",
    bonuses: ["첩자 무료 정찰 범위 확대", "경험치 획득 +15%", "동전·자원 전리품 +12%"],
    marchSpeedMultiplier: 1.0,
    resourceYieldBonusPct: 8,
    casualtyReductionPct: 5,
  },
  {
    id: "ENGINEER",
    name: "천공",
    icon: "🏰",
    signatureSkill: "【전쟁기계 · 신기보감】",
    roleTag: "공성 · 건축 특화",
    summary: "투석기·요새·화살탑 건설과 성지 공성 효율을 높이는 공병 직업",
    bonuses: ["공성 내구도 피해 +25%", "부지·요새 건설 시간 -25%", "장비 획득·분해 추가 재료 획득"],
    marchSpeedMultiplier: 1.0,
    resourceYieldBonusPct: 5,
    casualtyReductionPct: 5,
  },
  {
    id: "HEALER",
    name: "청낭",
    icon: "💚",
    signatureSkill: "【기사회생 · 금창약】",
    roleTag: "치료 · 회복 특화",
    summary: "응급처치약·금창약으로 아군 중상 해제와 장기전 유지력을 책임지는 의술 직업",
    bonuses: ["전투 사망률 -20%", "중상 회복 시간 -30%", "모병 계책 회복량 +30%"],
    marchSpeedMultiplier: 1.0,
    resourceYieldBonusPct: 0,
    casualtyReductionPct: 20,
  },
  {
    id: "RANGER",
    name: "신행",
    icon: "🐎",
    signatureSkill: "【은밀한 행군 · 전쟁 조달】",
    roleTag: "기습 · 기동 특화",
    summary: "빠른 행군 속도와 은밀 기습·길작으로 영토를 휩쓰는 기동 직업",
    bonuses: ["행군 속도 +20%", "성 밖 토지 점령 사망률 -12%", "돌진 계책 가속 +15% · 승리 추가 자원"],
    marchSpeedMultiplier: 1.2,
    resourceYieldBonusPct: 5,
    casualtyReductionPct: 12,
  },
];

export function getProfessionById(id: SlgProfessionId | null | undefined): SlgProfessionSpec | null {
  if (!id) return null;
  return SLG_PROFESSIONS.find((p) => p.id === id) ?? null;
}

export type PersonalStratagemId =
  | "SPY"
  | "CHARGE"
  | "RAPID_RECRUIT"
  | "HARVEST"
  | "REINFORCE";

export interface PersonalStratagemSpec {
  readonly id: PersonalStratagemId;
  readonly name: string;
  readonly icon: string;
  readonly maxDailyCharges: number;
  readonly shortDesc: string;
}

export const PERSONAL_STRATAGEMS: ReadonlyArray<PersonalStratagemSpec> = [
  {
    id: "SPY",
    name: "첩자",
    icon: "🕵️",
    maxDailyCharges: 3,
    shortDesc: "선택 타일 또는 주성 인근 자원지 3곳 무료 즉시 정찰",
  },
  {
    id: "CHARGE",
    name: "돌진",
    icon: "⚡",
    maxDailyCharges: 2,
    shortDesc: "다음 출진/점령 행군 속도 +40% 가속 버프",
  },
  {
    id: "RAPID_RECRUIT",
    name: "긴급 징병",
    icon: "🪖",
    maxDailyCharges: 2,
    shortDesc: "예비병 +1,500 즉시 충원 (진군 직업 +25%)",
  },
  {
    id: "HARVEST",
    name: "풍작",
    icon: "🌾",
    maxDailyCharges: 2,
    shortDesc: "식량·목재·철광·석재 각 +1,200 즉시 획득 (병참 +25%)",
  },
  {
    id: "REINFORCE",
    name: "모병",
    icon: "🛡️",
    maxDailyCharges: 2,
    shortDesc: "제1부대 병력 +500 즉시 보충 (청낭 +30%)",
  },
];

export function getStratagemById(id: PersonalStratagemId): PersonalStratagemSpec {
  return PERSONAL_STRATAGEMS.find((s) => s.id === id) ?? PERSONAL_STRATAGEMS[0];
}
