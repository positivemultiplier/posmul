/**
 * 《삼국지: 천하결전》 공식 동맹 성지 건물 12종 · 보급 운송 · 반란군 숙청/동맹 경매 · 원정 규칙 엔진
 * - 출처: 공식 네이버 카페 3012번 & 공식 동맹 가이드
 * - 100% 결정론적 순수 TypeScript (외부 API 비용 0원)
 */

export type AllianceCityBuildingId =
  | "WORKSHOP" // 공방 (Lv.4~6+, 보급 생산)
  | "OFFICE" // 관청 (Lv.8+, 운송 속도)
  | "CAMP_BARRACKS" // 종군 막사 (Lv.8+, 숙청 피해)
  | "WAREHOUSE" // 창고 (Lv.9+, 보급 저장 상한)
  | "IRONWORKS" // 제철소 (Lv.9+, 정철 생산, 3단계 10·최대 40 → 4개 건설 권장)
  | "MASONRY" // 석공소 (Lv.10+, 성지 내구도)
  | "GARRISON_HQ" // 교위부 (Lv.10+, NPC 수비군 강화)
  | "TRAINING_GROUND" // 훈련장 (Lv.13+, 주둔 피감)
  | "AGRICULTURE_MINISTRY" // 사농부 (Lv.14+, 보급 생산 비율)
  | "MINT" // 조폐소 (Lv.15+, 동맹 자금)
  | "ACADEMY" // 서원 (Lv.15+, 무장 경험치)
  | "ALTAR"; // 제단 (Lv.20 낙양 전용, 책서 회복)

export interface AllianceCityBuildingSpec {
  readonly id: AllianceCityBuildingId;
  readonly name: string;
  readonly minCityLevel: number;
  readonly luoyangOnly?: boolean;
  readonly category: "SUPPLY" | "MILITARY" | "ECONOMY" | "SPECIAL";
  readonly effectSummary: string;
  readonly recommendedCount?: number;
}

/** 공식 성지 건물 12종 */
export const OFFICIAL_ALLIANCE_CITY_BUILDINGS: ReadonlyArray<AllianceCityBuildingSpec> = [
  {
    id: "WORKSHOP",
    name: "공방",
    minCityLevel: 4,
    category: "SUPPLY",
    effectSummary: "동맹 보급품 기본 생산 (Lv.4~6+ 성지 건설)",
  },
  {
    id: "OFFICE",
    name: "관청",
    minCityLevel: 8,
    category: "SUPPLY",
    effectSummary: "전선 보급품 운송 속도 +25%",
  },
  {
    id: "CAMP_BARRACKS",
    name: "종군 막사",
    minCityLevel: 8,
    category: "MILITARY",
    effectSummary: "반란군 숙청 · 역도 토벌 피해 +15%",
  },
  {
    id: "WAREHOUSE",
    name: "창고",
    minCityLevel: 9,
    category: "SUPPLY",
    effectSummary: "성지 보급품 저장 상한 +40%",
  },
  {
    id: "IRONWORKS",
    name: "제철소",
    minCityLevel: 9,
    category: "ECONOMY",
    effectSummary: "정철 생산 (3단계 10 · 최대 40 → 4개 건설 권장)",
    recommendedCount: 4,
  },
  {
    id: "MASONRY",
    name: "석공소",
    minCityLevel: 10,
    category: "MILITARY",
    effectSummary: "성지 최대 내구도 +20%",
  },
  {
    id: "GARRISON_HQ",
    name: "교위부",
    minCityLevel: 10,
    category: "MILITARY",
    effectSummary: "성지 NPC 수비군 병력 및 전투력 강화",
  },
  {
    id: "TRAINING_GROUND",
    name: "훈련장",
    minCityLevel: 13,
    category: "MILITARY",
    effectSummary: "성지 주둔 부대 받는 피해 -10%",
  },
  {
    id: "AGRICULTURE_MINISTRY",
    name: "사농부",
    minCityLevel: 14,
    category: "SUPPLY",
    effectSummary: "전 성지 보급품 생산 비율 +20%",
  },
  {
    id: "MINT",
    name: "조폐소",
    minCityLevel: 15,
    category: "ECONOMY",
    effectSummary: "동맹 공용 자금 및 동전 수익 증가",
  },
  {
    id: "ACADEMY",
    name: "서원",
    minCityLevel: 15,
    category: "SPECIAL",
    effectSummary: "동맹원 무장 전투 경험치 +12%",
  },
  {
    id: "ALTAR",
    name: "제단",
    minCityLevel: 20,
    luoyangOnly: true,
    category: "SPECIAL",
    effectSummary: "낙양(Lv.20) 전용 · 동맹원 책서 회복 속도 가속",
  },
];

export function getUnlockedCityBuildings(cityLevel: number, isLuoyang = false): ReadonlyArray<AllianceCityBuildingSpec> {
  return OFFICIAL_ALLIANCE_CITY_BUILDINGS.filter(
    (b) => cityLevel >= b.minCityLevel && (!b.luoyangOnly || isLuoyang)
  );
}

/** 보급품 운송 계산 (관청 레벨/건설 여부 반영) */
export function calculateSupplyTransportPlan(params: {
  readonly distanceTiles: number;
  readonly hasOfficeBuilding: boolean;
  readonly hasWarehouseBuilding: boolean;
}): {
  readonly etaMinutes: number;
  readonly maxSupplyCap: number;
  readonly speedBonusPct: number;
} {
  const speedBonusPct = params.hasOfficeBuilding ? 25 : 0;
  const baseMinutes = Math.max(2, Math.round(params.distanceTiles * 1.5));
  const etaMinutes = Math.max(1, Math.round(baseMinutes / (1 + speedBonusPct / 100)));
  const maxSupplyCap = params.hasWarehouseBuilding ? 14000 : 10000;
  return { etaMinutes, maxSupplyCap, speedBonusPct };
}

/** 동맹 옥석 경매 → 참여자 황금 배당 계산 (반란군 숙청 보상) */
export interface AllianceAuctionDividendResult {
  readonly totalJadeBid: number;
  readonly participantCount: number;
  readonly goldDividendPerMember: number;
  readonly lootPool: ReadonlyArray<string>;
}

export function calculateRebelPurgeAuctionDividend(params: {
  readonly totalJadeBid: number;
  readonly participantCount: number;
}): AllianceAuctionDividendResult {
  const safeCount = Math.max(1, Math.round(params.participantCount));
  const safeJade = Math.max(0, Math.round(params.totalJadeBid));
  // 공식 구조: 옥석 낙찰 총액의 80%를 참여 연맹원에게 황금 배당으로 균등 분배
  const distributableGold = Math.floor(safeJade * 0.8);
  const goldDividendPerMember = Math.floor(distributableGold / safeCount);
  return {
    totalJadeBid: safeJade,
    participantCount: safeCount,
    goldDividendPerMember,
    lootPool: ["전설 장비 도면", "명마(상마) 상자", "병법 잔편 · 비본"],
  };
}

/** 원정 48시간 회복 규칙 */
export const EXPEDITION_RECHARGE_HOURS = 48;

export function evaluateExpeditionStatus(hoursSinceLastExpedition: number): {
  readonly chargesReady: number;
  readonly nextChargeInHours: number;
  readonly rewardSummary: string;
} {
  const safeHours = Math.max(0, hoursSinceLastExpedition);
  const chargesReady = Math.min(2, Math.floor(safeHours / EXPEDITION_RECHARGE_HOURS));
  const remainder = safeHours % EXPEDITION_RECHARGE_HOURS;
  const nextChargeInHours = chargesReady >= 2 ? 0 : Math.max(1, Math.ceil(EXPEDITION_RECHARGE_HOURS - remainder));
  return {
    chargesReady,
    nextChargeInHours,
    rewardSummary: "상마령 · 병법 책자 · 단조 재료",
  };
}

export interface AllianceCityBuildingBuffs {
  readonly builtCount: number;
  readonly siegeIronDiscountPct: number;
  readonly siegeDamageBonusPct: number;
  readonly supplySpeedBonusPct: number;
  readonly storageCapBonus: number;
  readonly hourlyYieldBonusPct: number;
  readonly xpBonusPct: number;
  readonly luoyangAltarActive: boolean;
}

/**
 * 성지 공건 12건물 건설 현황을 실제 본게임 엔진 버프로 집계 (Sprint 31)
 */
export function computeAllianceCityBuildingBuffs(
  builtIds: ReadonlyArray<AllianceCityBuildingId>
): AllianceCityBuildingBuffs {
  const set = new Set<AllianceCityBuildingId>(builtIds);
  return {
    builtCount: set.size,
    siegeIronDiscountPct: set.has("IRONWORKS") ? 15 : 0,
    siegeDamageBonusPct: (set.has("CAMP_BARRACKS") ? 15 : 0) + (set.has("TRAINING_GROUND") ? 10 : 0),
    supplySpeedBonusPct: set.has("OFFICE") ? 25 : 0,
    storageCapBonus: set.has("WAREHOUSE") ? 20_000 : 0,
    hourlyYieldBonusPct: (set.has("WORKSHOP") ? 10 : 0) + (set.has("AGRICULTURE_MINISTRY") ? 20 : 0),
    xpBonusPct: set.has("ACADEMY") ? 12 : 0,
    luoyangAltarActive: set.has("ALTAR"),
  };
}

/** #1073 공식 5인 결의(소규모 협동) · 오프라인 2부대 위탁 동원 규칙 */
export const SWORN_BROTHERHOOD_MAX_MEMBERS = 5;
export const SWORN_OFFLINE_ACTIVATION_MINUTES = 15;
export const SWORN_WEEKLY_FRIENDSHIP_CAPS = {
  allianceContribution: 2500,
  pvpKills: 2500,
  timeElapsed: 5000,
} as const;

export interface SwornLevelBenefit {
  readonly level: 1 | 2 | 3;
  readonly weeklyQuota: number;
  readonly unlockedFeatures: ReadonlyArray<string>;
}

export function getSwornLevelBenefits(level: 1 | 2 | 3): SwornLevelBenefit {
  if (level === 1) {
    return {
      level: 1,
      weeklyQuota: 3,
      unlockedFeatures: ["결의 토벌 공조 (주간 3회)", "공성 주둔지 결의 집결 공조 (주간 3회)"],
    };
  }
  if (level === 2) {
    return {
      level: 2,
      weeklyQuota: 3,
      unlockedFeatures: [
        "결의 토벌 · 공성 집결 공조 (주간 3회)",
        "반란군 영지 결의 숙청 공조 (주간 3회)",
        "동맹 주둔지 결의 집결 공조 (주간 3회)",
      ],
    };
  }
  return {
    level: 3,
    weeklyQuota: 4,
    unlockedFeatures: [
      "결의 토벌 · 공성 집결 공조 (주간 4회 · +1)",
      "반란군 숙청 · 동맹 주둔지 집결 공조 (주간 4회 · +1)",
    ],
  };
}

export type SwornSquadAvailability = "IDLE" | "MARCHING" | "WOUNDED" | "FIGHTING";

export interface SwornDispatchResult {
  readonly ok: boolean;
  readonly dispatchedSlot: 1 | 2 | null;
  readonly reason: string;
}

/**
 * #1073 오프라인 결의 부대 동원 판정:
 * - 로그아웃 15분 경과 후 위탁 활성화
 * - 1번 공조 부대가 전투·중상·행군 중이면 자동으로 2번 공조 부대 대체 출격
 */
export function dispatchSwornAllySquad(params: {
  readonly offlineMinutes: number;
  readonly primarySquadStatus: SwornSquadAvailability;
  readonly secondarySquadStatus: SwornSquadAvailability;
}): SwornDispatchResult {
  if (params.offlineMinutes < SWORN_OFFLINE_ACTIVATION_MINUTES) {
    return {
      ok: false,
      dispatchedSlot: null,
      reason: `오프라인 ${SWORN_OFFLINE_ACTIVATION_MINUTES}분 경과 후 동원 가능 (현재 ${Math.max(0, Math.floor(params.offlineMinutes))}분)`,
    };
  }
  if (params.primarySquadStatus === "IDLE") {
    return {
      ok: true,
      dispatchedSlot: 1,
      reason: "1번 공조 부대 즉시 출격 완료",
    };
  }
  if (params.secondarySquadStatus === "IDLE") {
    return {
      ok: true,
      dispatchedSlot: 2,
      reason: `1번 부대(${params.primarySquadStatus}) 대기 불가 → 2번 공조 부대 자동 대체 출격`,
    };
  }
  return {
    ok: false,
    dispatchedSlot: null,
    reason: "1·2번 공조 부대 모두 전투·중상·행군 중이라 동원할 수 없습니다.",
  };
}

/** #1513 패업 [연합군 집결] 토지 개발 규칙: Lv.2~3 → Lv.7 / Lv.4~5 → Lv.8 (건설 5분) */
export function evaluateLandDevelopmentEligibility(tileLevel: number): {
  readonly eligible: boolean;
  readonly targetLevel: number | null;
  readonly buildMinutes: number;
  readonly label: string;
} {
  if (tileLevel === 2 || tileLevel === 3) {
    return {
      eligible: true,
      targetLevel: 7,
      buildMinutes: 5,
      label: `Lv.${tileLevel} → Lv.7 개발 가능 (수비군 승리 · 건설 5분)`,
    };
  }
  if (tileLevel === 4 || tileLevel === 5) {
    return {
      eligible: true,
      targetLevel: 8,
      buildMinutes: 5,
      label: `Lv.${tileLevel} → Lv.8 개발 가능 (수비군 승리 · 건설 5분)`,
    };
  }
  return {
    eligible: false,
    targetLevel: null,
    buildMinutes: 0,
    label: "토지 개발은 점령한 Lv.2~5 토지에서만 가능합니다.",
  };
}

/** #1513 건국 규칙: 시작 지역 주부 점령 + 동맹 Lv.3 → 계책이 국책으로 승격 */
export function evaluateNationFoundingEligibility(params: {
  readonly ownsCapitalCity: boolean;
  readonly allianceLevel: number;
}): {
  readonly eligible: boolean;
  readonly policyTier: "국책" | "계책";
  readonly summary: string;
} {
  const eligible = params.ownsCapitalCity && params.allianceLevel >= 3;
  return {
    eligible,
    policyTier: eligible ? "국책" : "계책",
    summary: eligible
      ? "건국 조건 달성! 계책 → 국책 승격 · 건국 축제(삼군 포상 1,888옥석 / 전국의 축제 888옥석) 개방"
      : `건국 필요: 주부 점령(${params.ownsCapitalCity ? "완료" : "미달"}) + 동맹 Lv.3(${params.allianceLevel}/3)`,
  };
}

/**
 * #983 S1 관문/나루터 봉인층 규칙:
 * - 해제 후 10스택 적용 (1스택당 내구도 +10%)
 * - 매일 13:00에 1스택씩 감소
 */
export const GATE_SEAL_MAX_STACKS = 10;

export function evaluateGateSealLayer(daysSinceUnlock: number): {
  readonly stacksRemaining: number;
  readonly durabilityBonusPct: number;
  readonly label: string;
} {
  const safeDays = Math.max(0, Math.floor(daysSinceUnlock));
  const stacksRemaining = Math.max(0, GATE_SEAL_MAX_STACKS - safeDays);
  const durabilityBonusPct = stacksRemaining * 10;
  return {
    stacksRemaining,
    durabilityBonusPct,
    label:
      stacksRemaining > 0
        ? `봉인층 ${stacksRemaining}스택 (내구도 +${durabilityBonusPct}% · 매일 13:00 -1스택)`
        : "봉인층 해제 완료 (기본 내구도 100%)",
  };
}

/** #983 S1 구역별 성지·낙양 패업 점수 / 패업 정원 / 입주 상한 */
export function getCityHegemonyRewardSpec(cityLevel: number, isLuoyang = false): {
  readonly tierLabel: string;
  readonly hegemonyPoints: number;
  readonly hegemonySlots: number;
  readonly maxResidents: number;
} {
  if (isLuoyang || cityLevel >= 20) {
    return { tierLabel: "사예 주부 · 낙양", hegemonyPoints: 240, hegemonySlots: 30, maxResidents: 60 };
  }
  if (cityLevel >= 18) return { tierLabel: "사예 군부", hegemonyPoints: 80, hegemonySlots: 0, maxResidents: 30 };
  if (cityLevel >= 16) return { tierLabel: "사예 현성", hegemonyPoints: 70, hegemonySlots: 0, maxResidents: 25 };
  if (cityLevel >= 15) return { tierLabel: "자원 지역 주부", hegemonyPoints: 150, hegemonySlots: 20, maxResidents: 40 };
  if (cityLevel >= 14) return { tierLabel: "사예 현성", hegemonyPoints: 60, hegemonySlots: 0, maxResidents: 25 };
  if (cityLevel >= 13) return { tierLabel: "자원 지역 군부", hegemonyPoints: 50, hegemonySlots: 0, maxResidents: 25 };
  if (cityLevel >= 11) return { tierLabel: "자원 지역 현성/군부", hegemonyPoints: 40, hegemonySlots: 0, maxResidents: 20 };
  if (cityLevel >= 10) return { tierLabel: "시작 지역 주부", hegemonyPoints: 90, hegemonySlots: 10, maxResidents: 30 };
  if (cityLevel >= 8) return { tierLabel: "시작 지역 군부", hegemonyPoints: 30, hegemonySlots: 0, maxResidents: 20 };
  if (cityLevel >= 6) return { tierLabel: "시작 지역 현성", hegemonyPoints: 20, hegemonySlots: 0, maxResidents: 15 };
  return { tierLabel: "시작 지역 현성", hegemonyPoints: 10, hegemonySlots: 0, maxResidents: 15 };
}
