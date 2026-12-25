/**
 * 《삼국지: 천하결전》 공식 S1 성지 15종 패업표 · 공성 주둔지(최대 2개) · 주력/철거 2단계 공성 · 패업 vs 축록 결산 SSOT
 * - 공식 카페 998번(동맹 공성 마스터하기) · 965번(시즌별 단계 안내) 수치 그대로 구현
 */

export type S1SiegeStage = "STAGE1_PIONEER" | "STAGE2_GROWTH" | "STAGE3_FINALS";

export interface OfficialS1CityRewardSpec {
  readonly id: string;
  readonly stage: S1SiegeStage;
  readonly stageLabel: string;
  readonly cityType: string;
  readonly level: number;
  readonly hegemonyQuota: number;
  readonly hegemonyScore: number;
  readonly allianceMemberCapBonus: number;
  readonly firstCaptureGold: number;
  readonly firstCaptureCopper: number;
  readonly firstCaptureBooks: number;
  readonly fiefHourlyBasic: number;
  readonly fiefHourlyElite: number;
}

export const OFFICIAL_S1_CITY_REWARDS: ReadonlyArray<OfficialS1CityRewardSpec> = [
  // 1단계 (개척)
  {
    id: "s1-county-4",
    stage: "STAGE1_PIONEER",
    stageLabel: "1단계 개척",
    cityType: "현성",
    level: 4,
    hegemonyQuota: 0,
    hegemonyScore: 10,
    allianceMemberCapBonus: 6,
    firstCaptureGold: 50,
    firstCaptureCopper: 10_000,
    firstCaptureBooks: 2,
    fiefHourlyBasic: 1_000,
    fiefHourlyElite: 1_200,
  },
  {
    id: "s1-county-6",
    stage: "STAGE1_PIONEER",
    stageLabel: "1단계 개척",
    cityType: "현성",
    level: 6,
    hegemonyQuota: 0,
    hegemonyScore: 20,
    allianceMemberCapBonus: 9,
    firstCaptureGold: 50,
    firstCaptureCopper: 15_000,
    firstCaptureBooks: 2,
    fiefHourlyBasic: 1_500,
    fiefHourlyElite: 1_800,
  },
  {
    id: "s1-commandery-8",
    stage: "STAGE1_PIONEER",
    stageLabel: "1단계 개척",
    cityType: "군부",
    level: 8,
    hegemonyQuota: 0,
    hegemonyScore: 30,
    allianceMemberCapBonus: 12,
    firstCaptureGold: 50,
    firstCaptureCopper: 20_000,
    firstCaptureBooks: 2,
    fiefHourlyBasic: 2_000,
    fiefHourlyElite: 2_400,
  },
  {
    id: "s1-capital-10",
    stage: "STAGE1_PIONEER",
    stageLabel: "1단계 개척",
    cityType: "주부",
    level: 10,
    hegemonyQuota: 10,
    hegemonyScore: 90,
    allianceMemberCapBonus: 15,
    firstCaptureGold: 50,
    firstCaptureCopper: 30_000,
    firstCaptureBooks: 3,
    fiefHourlyBasic: 3_000,
    fiefHourlyElite: 3_600,
  },
  // 2단계 (성장 - 자원 지역)
  {
    id: "s1-gate-11",
    stage: "STAGE2_GROWTH",
    stageLabel: "2단계 성장",
    cityType: "자원 관문/나루터",
    level: 11,
    hegemonyQuota: 0,
    hegemonyScore: 0,
    allianceMemberCapBonus: 15,
    firstCaptureGold: 50,
    firstCaptureCopper: 30_000,
    firstCaptureBooks: 3,
    fiefHourlyBasic: 0,
    fiefHourlyElite: 0,
  },
  {
    id: "s1-res-county-9",
    stage: "STAGE2_GROWTH",
    stageLabel: "2단계 성장",
    cityType: "자원 현성",
    level: 9,
    hegemonyQuota: 0,
    hegemonyScore: 30,
    allianceMemberCapBonus: 12,
    firstCaptureGold: 50,
    firstCaptureCopper: 25_000,
    firstCaptureBooks: 3,
    fiefHourlyBasic: 2_500,
    fiefHourlyElite: 3_000,
  },
  {
    id: "s1-res-county-11",
    stage: "STAGE2_GROWTH",
    stageLabel: "2단계 성장",
    cityType: "자원 현성",
    level: 11,
    hegemonyQuota: 0,
    hegemonyScore: 40,
    allianceMemberCapBonus: 15,
    firstCaptureGold: 50,
    firstCaptureCopper: 30_000,
    firstCaptureBooks: 3,
    fiefHourlyBasic: 3_000,
    fiefHourlyElite: 3_600,
  },
  {
    id: "s1-res-commandery-11",
    stage: "STAGE2_GROWTH",
    stageLabel: "2단계 성장",
    cityType: "자원 군부",
    level: 11,
    hegemonyQuota: 0,
    hegemonyScore: 40,
    allianceMemberCapBonus: 15,
    firstCaptureGold: 50,
    firstCaptureCopper: 30_000,
    firstCaptureBooks: 3,
    fiefHourlyBasic: 3_000,
    fiefHourlyElite: 3_600,
  },
  {
    id: "s1-res-commandery-13",
    stage: "STAGE2_GROWTH",
    stageLabel: "2단계 성장",
    cityType: "자원 군부",
    level: 13,
    hegemonyQuota: 0,
    hegemonyScore: 50,
    allianceMemberCapBonus: 15,
    firstCaptureGold: 50,
    firstCaptureCopper: 35_000,
    firstCaptureBooks: 3,
    fiefHourlyBasic: 3_500,
    fiefHourlyElite: 4_200,
  },
  {
    id: "s1-res-capital-15",
    stage: "STAGE2_GROWTH",
    stageLabel: "2단계 성장",
    cityType: "자원 주부",
    level: 15,
    hegemonyQuota: 20,
    hegemonyScore: 150,
    allianceMemberCapBonus: 15,
    firstCaptureGold: 50,
    firstCaptureCopper: 50_000,
    firstCaptureBooks: 4,
    fiefHourlyBasic: 5_000,
    fiefHourlyElite: 6_000,
  },
  // 3단계 (결승 - 사예/낙양)
  {
    id: "s1-sili-gate-16",
    stage: "STAGE3_FINALS",
    stageLabel: "3단계 결승",
    cityType: "사예 관문/나루터",
    level: 16,
    hegemonyQuota: 0,
    hegemonyScore: 0,
    allianceMemberCapBonus: 15,
    firstCaptureGold: 50,
    firstCaptureCopper: 60_000,
    firstCaptureBooks: 4,
    fiefHourlyBasic: 0,
    fiefHourlyElite: 0,
  },
  {
    id: "s1-sili-county-14",
    stage: "STAGE3_FINALS",
    stageLabel: "3단계 결승",
    cityType: "사예 현성",
    level: 14,
    hegemonyQuota: 0,
    hegemonyScore: 60,
    allianceMemberCapBonus: 15,
    firstCaptureGold: 50,
    firstCaptureCopper: 40_000,
    firstCaptureBooks: 4,
    fiefHourlyBasic: 4_000,
    fiefHourlyElite: 4_800,
  },
  {
    id: "s1-sili-county-16",
    stage: "STAGE3_FINALS",
    stageLabel: "3단계 결승",
    cityType: "사예 현성",
    level: 16,
    hegemonyQuota: 0,
    hegemonyScore: 70,
    allianceMemberCapBonus: 15,
    firstCaptureGold: 50,
    firstCaptureCopper: 60_000,
    firstCaptureBooks: 4,
    fiefHourlyBasic: 6_000,
    fiefHourlyElite: 7_200,
  },
  {
    id: "s1-sili-commandery-18",
    stage: "STAGE3_FINALS",
    stageLabel: "3단계 결승",
    cityType: "사예 군부",
    level: 18,
    hegemonyQuota: 0,
    hegemonyScore: 80,
    allianceMemberCapBonus: 18,
    firstCaptureGold: 50,
    firstCaptureCopper: 75_000,
    firstCaptureBooks: 4,
    fiefHourlyBasic: 7_500,
    fiefHourlyElite: 9_000,
  },
  {
    id: "s1-luoyang-20",
    stage: "STAGE3_FINALS",
    stageLabel: "3단계 결승",
    cityType: "낙양",
    level: 20,
    hegemonyQuota: 30,
    hegemonyScore: 240,
    allianceMemberCapBonus: 20,
    firstCaptureGold: 50,
    firstCaptureCopper: 100_000,
    firstCaptureBooks: 4,
    fiefHourlyBasic: 10_000,
    fiefHourlyElite: 12_000,
  },
];

export const OFFICIAL_SIEGE_RULES = {
  maxActiveSiegeCampsPerAlliance: 2,
  minScheduledSiegeCountdownMinutes: 60,
  autoRallyBeforeMinutes: 60,
  failedSiegeDurabilityRecoveryMinutes: 60,
  firstCityNoLinkMaxLevel: 9,
  engineerSiegeDurabilityBonusPct: 25,
} as const;

export type SiegeSquadRole = "MAIN_FORCE" | "DEMOLITION";

export interface SiegeWaveDispatchDecision {
  readonly phase: "CLEAR_GARRISON" | "DESTROY_DURABILITY" | "CAPTURED";
  readonly activeRole: SiegeSquadRole | null;
  readonly effectiveDurabilityDamage: number;
  readonly summary: string;
}

/**
 * 2단계 공성 출격 판정 (998번 공식 규칙):
 * - 성지 수비군 잔존 > 0: 주력 부대(MAIN_FORCE) 선두 출격 (철거 부대 대기)
 * - 성지 수비군 0 & 내구도 > 0: 철거 부대(DEMOLITION) 출격 · 천공(+25%) / 충차·투석차 보너스 적용
 */
export function evaluateTwoPhaseSiegeWave(params: {
  readonly remainingGarrison: number;
  readonly remainingDurability: number;
  readonly squadRole: SiegeSquadRole;
  readonly baseSiegeDamage: number;
  readonly isEngineerProfession?: boolean;
  readonly hasBatteringRamOrCatapult?: boolean;
}): SiegeWaveDispatchDecision {
  const {
    remainingGarrison,
    remainingDurability,
    squadRole,
    baseSiegeDamage,
    isEngineerProfession = false,
    hasBatteringRamOrCatapult = false,
  } = params;

  if (remainingGarrison <= 0 && remainingDurability <= 0) {
    return {
      phase: "CAPTURED",
      activeRole: null,
      effectiveDurabilityDamage: 0,
      summary: "성지 점령 완료",
    };
  }

  if (remainingGarrison > 0) {
    return {
      phase: "CLEAR_GARRISON",
      activeRole: "MAIN_FORCE",
      effectiveDurabilityDamage: 0,
      summary:
        squadRole === "MAIN_FORCE"
          ? "주력 부대 선두 출격 — 성지 수비군 격파 진행"
          : "철거 부대 대기 중 — 주력 부대가 수비군을 소멸시킨 뒤 출격합니다",
    };
  }

  const engineerMult = isEngineerProfession
    ? 1 + OFFICIAL_SIEGE_RULES.engineerSiegeDurabilityBonusPct / 100
    : 1.0;
  const engineMult = hasBatteringRamOrCatapult ? 1.45 : 1.0;
  const effectiveDurabilityDamage = Math.round(
    Math.max(1, baseSiegeDamage) * engineerMult * engineMult
  );

  return {
    phase: "DESTROY_DURABILITY",
    activeRole: "DEMOLITION",
    effectiveDurabilityDamage,
    summary: `수비군 소멸 → 철거 부대 일제 타격 (내구 피해 ${effectiveDurabilityDamage.toLocaleString()})`,
  };
}

export interface SeasonHegemonySettlement {
  readonly tier: "HEGEMONY" | "CHULOK";
  readonly tierLabel: string;
  readonly allianceHegemonyQuota: number;
  readonly freePackPulls: number;
  readonly fameReward: number;
  readonly goldReward: number;
  readonly unlocksHegemonySpecialShop: boolean;
  readonly reason: string;
}

/**
 * 965번 공식 패업 vs 축록 결산 판정:
 * - 상위 4동맹 패업 랭킹 정원 + 점령 주부 정원(+10/+20/+30) 이내 개인 동맹 랭킹 진입 시 [패업]
 * - 그 외 [축록]
 */
export function evaluateSeasonHegemonyOutcome(params: {
  readonly allianceServerRank: number;
  readonly capturedCapitalQuota: number;
  readonly playerRankInAlliance: number;
}): SeasonHegemonySettlement {
  const { allianceServerRank, capturedCapitalQuota, playerRankInAlliance } = params;
  const rankBaseQuota =
    allianceServerRank === 1
      ? 40
      : allianceServerRank === 2
        ? 30
        : allianceServerRank === 3
          ? 20
          : allianceServerRank === 4
            ? 15
            : 0;
  const allianceHegemonyQuota = rankBaseQuota + Math.max(0, capturedCapitalQuota);
  const qualified = allianceHegemonyQuota > 0 && playerRankInAlliance <= allianceHegemonyQuota;

  if (qualified) {
    return {
      tier: "HEGEMONY",
      tierLabel: "패업(覇業)",
      allianceHegemonyQuota,
      freePackPulls: 10,
      fameReward: 1_000,
      goldReward: 1_000,
      unlocksHegemonySpecialShop: true,
      reason: `동맹 패업 정원 ${allianceHegemonyQuota}명 중 ${playerRankInAlliance}위 — 패업 보상 확정`,
    };
  }
  return {
    tier: "CHULOK",
    tierLabel: "축록(逐鹿)",
    allianceHegemonyQuota,
    freePackPulls: 5,
    fameReward: 500,
    goldReward: 500,
    unlocksHegemonySpecialShop: false,
    reason: `동맹 패업 정원(${allianceHegemonyQuota}명) 초과 또는 상위 4동맹 외 — 축록 보상 적용`,
  };
}
