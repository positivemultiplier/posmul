/**
 * 《삼국지: 천하결전》 Sprint C & D 순수 도메인 서비스:
 * - 중립 [요충지] (선전포고 불필요 · 보급/동원 거점)
 * - 야외 전술 구조물 (화살탑 · 거마 · 플레이어 전진 부지)
 * - 성지 연소·폐허 룰 ([부흥의 시작] 버프 vs 폐허 패널티)
 * - 「천하의 명성」 5단계 서버 열기치 & PosMul PMC 기부 마일스톤 연동
 * - 외부 의존성 0 (순수 함수)
 */

export type TacticalStructureKind =
  | "KEYPOINT"
  | "ARROW_TOWER"
  | "CHEVAUX"
  | "PLAYER_FORT";

export type TacticalStructureOwner = "NEUTRAL" | "MINE" | "ENEMY";

export interface TacticalStructureEntity {
  readonly id: string;
  readonly kind: TacticalStructureKind;
  readonly name: string;
  readonly gx: number;
  readonly gz: number;
  readonly q: number;
  readonly r: number;
  readonly hp: number;
  readonly maxHp: number;
  readonly owner: TacticalStructureOwner;
  readonly rangeTiles: number;
  readonly supplyRadius: number;
  readonly rewardAmount: number;
  readonly ruleSummary: string;
}

/**
 * 주성 주변에 중립 [요충지] 2곳, 적군 [화살탑] 2곳, 적군 [거마] 2곳을
 * 1:1 대륙 좌표 기준으로 결정론적으로 배치한다.
 */
export function buildSurroundingTacticalStructures(
  homeGx: number,
  homeGz: number,
  originOffset = 452,
  mapSize = 120
): ReadonlyArray<TacticalStructureEntity> {
  const maxIdx = Math.max(1, mapSize - 1);
  const clampGame = (v: number) => Math.max(0, Math.min(maxIdx, v));

  const presets: ReadonlyArray<{
    readonly id: string;
    readonly kind: TacticalStructureKind;
    readonly name: string;
    readonly dx: number;
    readonly dz: number;
    readonly maxHp: number;
    readonly owner: TacticalStructureOwner;
    readonly rangeTiles: number;
    readonly supplyRadius: number;
    readonly rewardAmount: number;
    readonly ruleSummary: string;
  }> = [
    {
      id: "kp-east",
      kind: "KEYPOINT",
      name: "동로 요충지",
      dx: 6,
      dz: -2,
      maxHp: 1200,
      owner: "NEUTRAL",
      rangeTiles: 0,
      supplyRadius: 6,
      rewardAmount: 1800,
      ruleSummary: "선전포고·정철 불필요 · 점령 시 동원·징병 및 보급권 6칸(+15% 사기) 즉시 확장",
    },
    {
      id: "kp-south",
      kind: "KEYPOINT",
      name: "남관 요충지",
      dx: -3,
      dz: 6,
      maxHp: 1200,
      owner: "NEUTRAL",
      rangeTiles: 0,
      supplyRadius: 6,
      rewardAmount: 1800,
      ruleSummary: "선전포고·정철 불필요 · 점령 시 동원·징병 및 보급권 6칸(+15% 사기) 즉시 확장",
    },
    {
      id: "tower-ne",
      kind: "ARROW_TOWER",
      name: "동탁 화살탑",
      dx: 4,
      dz: 3,
      maxHp: 900,
      owner: "ENEMY",
      rangeTiles: 2,
      supplyRadius: 0,
      rewardAmount: 1200,
      ruleSummary: "사거리 2칸 내 행군 부대에 자동 사격 견제 · 파괴 시 목재·철광 전리품 획득",
    },
    {
      id: "tower-nw",
      kind: "ARROW_TOWER",
      name: "전선 화살탑",
      dx: -5,
      dz: -3,
      maxHp: 900,
      owner: "ENEMY",
      rangeTiles: 2,
      supplyRadius: 0,
      rewardAmount: 1200,
      ruleSummary: "사거리 2칸 내 행군 부대에 자동 사격 견제 · 파괴 시 목재·철광 전리품 획득",
    },
    {
      id: "chevaux-e",
      kind: "CHEVAUX",
      name: "길목 거마",
      dx: 3,
      dz: -4,
      maxHp: 650,
      owner: "ENEMY",
      rangeTiles: 1,
      supplyRadius: 0,
      rewardAmount: 850,
      ruleSummary: "진격로 행군을 저지하는 방어 목책 · 철거 시 진격로 개방 및 석재·목재 획득",
    },
    {
      id: "chevaux-sw",
      kind: "CHEVAUX",
      name: "협곡 거마",
      dx: -4,
      dz: 4,
      maxHp: 650,
      owner: "ENEMY",
      rangeTiles: 1,
      supplyRadius: 0,
      rewardAmount: 850,
      ruleSummary: "진격로 행군을 저지하는 방어 목책 · 철거 시 진격로 개방 및 석재·목재 획득",
    },
  ];

  return presets.map((p) => {
    const gx = homeGx + p.dx;
    const gz = homeGz + p.dz;
    const q = clampGame(gx - originOffset);
    const r = clampGame(gz - originOffset);
    return {
      id: p.id,
      kind: p.kind,
      name: p.name,
      gx,
      gz,
      q,
      r,
      hp: p.maxHp,
      maxHp: p.maxHp,
      owner: p.owner,
      rangeTiles: p.rangeTiles,
      supplyRadius: p.supplyRadius,
      rewardAmount: p.rewardAmount,
      ruleSummary: p.ruleSummary,
    };
  });
}

export type CityBurnPhase = "IDLE" | "BURNING" | "REVIVED" | "RUINED";

export interface CityBurnStatus {
  readonly phase: CityBurnPhase;
  readonly remainingSeconds: number;
  readonly badgeLabel: string;
  readonly recruitSpeedBonusPct: number;
  readonly mobilizeSpeedBonusPct: number;
}

export const CITY_BURN_DURATION_MS = 30 * 60 * 1000; // 30분 연소 타임어택

/**
 * 「한실의 융성」 불타는 경기 & 폐허 룰 판정:
 * - 선전포고 후 연소 시간 내 점령 성공 → [부흥의 시작] 버프 (징병 +20%, 동원 +40%)
 * - 연소 시간 초과 미점령 → [폐허] (보너스 영구 상실)
 */
export function evaluateCityBurnState(params: {
  readonly declaredAtMs: number | null;
  readonly nowMs: number;
  readonly captured: boolean;
  readonly durationMs?: number;
}): CityBurnStatus {
  const { declaredAtMs, nowMs, captured, durationMs = CITY_BURN_DURATION_MS } = params;
  if (captured) {
    return {
      phase: "REVIVED",
      remainingSeconds: 0,
      badgeLabel: "부흥의 시작 (징병 +20% · 동원 +40%)",
      recruitSpeedBonusPct: 20,
      mobilizeSpeedBonusPct: 40,
    };
  }
  if (!declaredAtMs) {
    return {
      phase: "IDLE",
      remainingSeconds: 0,
      badgeLabel: "선전포고 대기",
      recruitSpeedBonusPct: 0,
      mobilizeSpeedBonusPct: 0,
    };
  }
  const elapsed = Math.max(0, nowMs - declaredAtMs);
  if (elapsed >= durationMs) {
    return {
      phase: "RUINED",
      remainingSeconds: 0,
      badgeLabel: "폐허 (보너스 상실)",
      recruitSpeedBonusPct: 0,
      mobilizeSpeedBonusPct: 0,
    };
  }
  const remainingSeconds = Math.max(1, Math.ceil((durationMs - elapsed) / 1000));
  const mins = Math.floor(remainingSeconds / 60);
  const secs = remainingSeconds % 60;
  return {
    phase: "BURNING",
    remainingSeconds,
    badgeLabel: `🔥 성지 연소 중 ${mins}:${String(secs).padStart(2, "0")}`,
    recruitSpeedBonusPct: 0,
    mobilizeSpeedBonusPct: 0,
  };
}

export interface ServerHeatTier {
  readonly tier: number;
  readonly threshold: number;
  readonly label: string;
  readonly allianceHonorBonusPct: number;
  readonly pmcDonationPool: number;
}

export const SERVER_HEAT_TIERS: ReadonlyArray<ServerHeatTier> = [
  { tier: 1, threshold: 20_000_000, label: "2,000만", allianceHonorBonusPct: 4, pmcDonationPool: 50_000 },
  { tier: 2, threshold: 40_000_000, label: "4,000만", allianceHonorBonusPct: 8, pmcDonationPool: 120_000 },
  { tier: 3, threshold: 60_000_000, label: "6,000만", allianceHonorBonusPct: 12, pmcDonationPool: 250_000 },
  { tier: 4, threshold: 80_000_000, label: "8,000만", allianceHonorBonusPct: 16, pmcDonationPool: 450_000 },
  { tier: 5, threshold: 100_000_000, label: "1억", allianceHonorBonusPct: 20, pmcDonationPool: 1_000_000 },
];

export interface ServerHeatEvaluation {
  readonly heatScore: number;
  readonly currentTier: number;
  readonly allianceHonorBonusPct: number;
  readonly pmcDonationPool: number;
  readonly nextTier: ServerHeatTier | null;
  readonly progressPct: number;
}

/**
 * 「천하의 명성」 서버 열기치 5단계 + PosMul PMC 기부 마일스톤 평가
 */
export function evaluateServerHeatMilestone(heatScore: number): ServerHeatEvaluation {
  const safeHeat = Math.max(0, Math.round(heatScore));
  let achieved: ServerHeatTier | null = null;
  let nextTier: ServerHeatTier | null = null;

  for (const tier of SERVER_HEAT_TIERS) {
    if (safeHeat >= tier.threshold) {
      achieved = tier;
    } else if (!nextTier) {
      nextTier = tier;
    }
  }

  const prevThreshold = achieved?.threshold ?? 0;
  const targetThreshold = nextTier?.threshold ?? SERVER_HEAT_TIERS[SERVER_HEAT_TIERS.length - 1].threshold;
  const progressPct = nextTier
    ? Math.min(99, Math.max(0, Math.round(((safeHeat - prevThreshold) / Math.max(1, targetThreshold - prevThreshold)) * 100)))
    : 100;

  return {
    heatScore: safeHeat,
    currentTier: achieved?.tier ?? 0,
    allianceHonorBonusPct: achieved?.allianceHonorBonusPct ?? 0,
    pmcDonationPool: achieved?.pmcDonationPool ?? 0,
    nextTier,
    progressPct,
  };
}

/**
 * 《삼국지: 천하결전》 S1 3계층 동심원 영토 구조 SSOT
 * - 외곽 시작 지역 6주(유주·청주·서주·양주·익주·량주): 자원지 Lv.1~9, 주부 Lv.10, 패업 +90
 * - 중간 자원 지역 3주(기주·예주·옹주): 자원지 Lv.1~11, 주부 Lv.15, 패업 +150
 * - 중앙 핵심 사예(낙양): 자원지 Lv.1~12, 주부 낙양 Lv.20, 패업 +240
 */
export type S1ProvinceZoneTier = "STARTING" | "RESOURCE" | "SILI_CORE";

export interface S1ProvinceRegion {
  readonly id: string;
  readonly name: string;
  readonly tier: S1ProvinceZoneTier;
  readonly tierLabel: string;
  readonly maxResourceLevel: number;
  readonly capitalName: string;
  readonly capitalLevel: number;
  readonly hegemonyPoints: number;
  readonly hegemonyQuotaBonus: number;
  readonly centerRatioQ: number;
  readonly centerRatioR: number;
  readonly accentColor: string;
}

export interface S1StrategicGate {
  readonly id: string;
  readonly name: string;
  readonly level: 11 | 16;
  readonly connects: "START_TO_RESOURCE" | "RESOURCE_TO_SILI" | "SILI_TO_LUOYANG";
  readonly openHourIn72h: number;
  readonly maxSealStacks: number;
  readonly sealBonusPctPerStack: number;
  readonly hegemonyPoints: number;
  readonly ratioQ: number;
  readonly ratioR: number;
}

export const S1_TIER_RADIUS_RATIOS = {
  SILI_CORE: 0.24,
  RESOURCE: 0.54,
} as const;

export const S1_PROVINCE_REGIONS: ReadonlyArray<S1ProvinceRegion> = [
  // 중앙 핵심: 사예 (낙양 Lv.20)
  {
    id: "sili",
    name: "사예",
    tier: "SILI_CORE",
    tierLabel: "핵심 주",
    maxResourceLevel: 12,
    capitalName: "낙양",
    capitalLevel: 20,
    hegemonyPoints: 240,
    hegemonyQuotaBonus: 30,
    centerRatioQ: 0.5,
    centerRatioR: 0.5,
    accentColor: "#fbbf24",
  },
  // 중간 자원 지역 3주 (기주 · 예주 · 옹주)
  {
    id: "jizhou",
    name: "기주",
    tier: "RESOURCE",
    tierLabel: "자원 주",
    maxResourceLevel: 11,
    capitalName: "업",
    capitalLevel: 15,
    hegemonyPoints: 150,
    hegemonyQuotaBonus: 20,
    centerRatioQ: 0.64,
    centerRatioR: 0.31,
    accentColor: "#34d399",
  },
  {
    id: "yuzhou",
    name: "예주",
    tier: "RESOURCE",
    tierLabel: "자원 주",
    maxResourceLevel: 11,
    capitalName: "허창",
    capitalLevel: 15,
    hegemonyPoints: 150,
    hegemonyQuotaBonus: 20,
    centerRatioQ: 0.64,
    centerRatioR: 0.69,
    accentColor: "#34d399",
  },
  {
    id: "yongzhou",
    name: "옹주",
    tier: "RESOURCE",
    tierLabel: "자원 주",
    maxResourceLevel: 11,
    capitalName: "장안",
    capitalLevel: 15,
    hegemonyPoints: 150,
    hegemonyQuotaBonus: 20,
    centerRatioQ: 0.29,
    centerRatioR: 0.5,
    accentColor: "#34d399",
  },
  // 외곽 시작 지역 6주 (유주 · 청주 · 서주 · 양주 · 익주 · 량주)
  {
    id: "youzhou",
    name: "유주",
    tier: "STARTING",
    tierLabel: "시작 주",
    maxResourceLevel: 9,
    capitalName: "계",
    capitalLevel: 10,
    hegemonyPoints: 90,
    hegemonyQuotaBonus: 10,
    centerRatioQ: 0.5,
    centerRatioR: 0.12,
    accentColor: "#93c5fd",
  },
  {
    id: "qingzhou",
    name: "청주",
    tier: "STARTING",
    tierLabel: "시작 주",
    maxResourceLevel: 9,
    capitalName: "임치",
    capitalLevel: 10,
    hegemonyPoints: 90,
    hegemonyQuotaBonus: 10,
    centerRatioQ: 0.85,
    centerRatioR: 0.27,
    accentColor: "#93c5fd",
  },
  {
    id: "xuzhou",
    name: "서주",
    tier: "STARTING",
    tierLabel: "시작 주",
    maxResourceLevel: 9,
    capitalName: "하비",
    capitalLevel: 10,
    hegemonyPoints: 90,
    hegemonyQuotaBonus: 10,
    centerRatioQ: 0.85,
    centerRatioR: 0.73,
    accentColor: "#93c5fd",
  },
  {
    id: "yangzhou",
    name: "양주",
    tier: "STARTING",
    tierLabel: "시작 주",
    maxResourceLevel: 9,
    capitalName: "건업",
    capitalLevel: 10,
    hegemonyPoints: 90,
    hegemonyQuotaBonus: 10,
    centerRatioQ: 0.5,
    centerRatioR: 0.88,
    accentColor: "#93c5fd",
  },
  {
    id: "yizhou",
    name: "익주",
    tier: "STARTING",
    tierLabel: "시작 주",
    maxResourceLevel: 9,
    capitalName: "성도",
    capitalLevel: 10,
    hegemonyPoints: 90,
    hegemonyQuotaBonus: 10,
    centerRatioQ: 0.15,
    centerRatioR: 0.73,
    accentColor: "#93c5fd",
  },
  {
    id: "liangzhou",
    name: "량주",
    tier: "STARTING",
    tierLabel: "시작 주",
    maxResourceLevel: 9,
    capitalName: "무위",
    capitalLevel: 10,
    hegemonyPoints: 90,
    hegemonyQuotaBonus: 10,
    centerRatioQ: 0.15,
    centerRatioR: 0.27,
    accentColor: "#93c5fd",
  },
];

export const S1_STRATEGIC_GATES: ReadonlyArray<S1StrategicGate> = [
  // 시작 주 ↔ 자원 주 관문 Lv.11 (72h 3일천하 기준 12시간 차 오픈, 봉인층 10스택)
  {
    id: "gate-baima",
    name: "백마진",
    level: 11,
    connects: "START_TO_RESOURCE",
    openHourIn72h: 12,
    maxSealStacks: 10,
    sealBonusPctPerStack: 10,
    hegemonyPoints: 20,
    ratioQ: 0.55,
    ratioR: 0.23,
  },
  {
    id: "gate-guandu",
    name: "관도",
    level: 11,
    connects: "START_TO_RESOURCE",
    openHourIn72h: 12,
    maxSealStacks: 10,
    sealBonusPctPerStack: 10,
    hegemonyPoints: 20,
    ratioQ: 0.76,
    ratioR: 0.42,
  },
  {
    id: "gate-rusu",
    name: "유수구",
    level: 11,
    connects: "START_TO_RESOURCE",
    openHourIn72h: 12,
    maxSealStacks: 10,
    sealBonusPctPerStack: 10,
    hegemonyPoints: 20,
    ratioQ: 0.73,
    ratioR: 0.67,
  },
  {
    id: "gate-hefei",
    name: "합비진",
    level: 11,
    connects: "START_TO_RESOURCE",
    openHourIn72h: 12,
    maxSealStacks: 10,
    sealBonusPctPerStack: 10,
    hegemonyPoints: 20,
    ratioQ: 0.54,
    ratioR: 0.77,
  },
  {
    id: "gate-yangping",
    name: "양평관",
    level: 11,
    connects: "START_TO_RESOURCE",
    openHourIn72h: 12,
    maxSealStacks: 10,
    sealBonusPctPerStack: 10,
    hegemonyPoints: 20,
    ratioQ: 0.26,
    ratioR: 0.66,
  },
  {
    id: "gate-xiaoguan",
    name: "소관",
    level: 11,
    connects: "START_TO_RESOURCE",
    openHourIn72h: 12,
    maxSealStacks: 10,
    sealBonusPctPerStack: 10,
    hegemonyPoints: 20,
    ratioQ: 0.26,
    ratioR: 0.34,
  },
  // 자원 주 ↔ 사예·낙양 관문 Lv.16 (72h 기준 36시간 차 오픈, 봉인층 10스택)
  {
    id: "gate-mengjin",
    name: "맹진",
    level: 16,
    connects: "RESOURCE_TO_SILI",
    openHourIn72h: 36,
    maxSealStacks: 10,
    sealBonusPctPerStack: 10,
    hegemonyPoints: 40,
    ratioQ: 0.57,
    ratioR: 0.4,
  },
  {
    id: "gate-hulao",
    name: "호로관",
    level: 16,
    connects: "RESOURCE_TO_SILI",
    openHourIn72h: 36,
    maxSealStacks: 10,
    sealBonusPctPerStack: 10,
    hegemonyPoints: 40,
    ratioQ: 0.6,
    ratioR: 0.58,
  },
  {
    id: "gate-tongguan",
    name: "동관",
    level: 16,
    connects: "RESOURCE_TO_SILI",
    openHourIn72h: 36,
    maxSealStacks: 10,
    sealBonusPctPerStack: 10,
    hegemonyPoints: 40,
    ratioQ: 0.38,
    ratioR: 0.5,
  },
];

export interface S1ProvinceZoneLookup {
  readonly region: S1ProvinceRegion;
  readonly distanceFromCenterRatio: number;
  readonly nearestGate: S1StrategicGate;
}

/**
 * 120×120 전장 좌표 (q, r)가 속한 S1 3계층 동심원 주(州)와 최근접 관문을 결정론적으로 산출
 */
export function resolveProvinceZoneAtCoord(
  q: number,
  r: number,
  mapSize = 120
): S1ProvinceZoneLookup {
  const half = Math.max(1, mapSize / 2);
  const dx = (q - half) / half;
  const dy = (r - half) / half;
  const distRatio = Math.hypot(dx, dy);

  let regionId: string;
  if (distRatio <= S1_TIER_RADIUS_RATIOS.SILI_CORE) {
    regionId = "sili";
  } else {
    // 각도: 북쪽(-Y)이 0°, 시계방향 0..360°
    const deg = ((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360;
    if (distRatio <= S1_TIER_RADIUS_RATIOS.RESOURCE) {
      if (deg >= 0 && deg < 120) {
        regionId = "jizhou";
      } else if (deg >= 120 && deg < 240) {
        regionId = "yuzhou";
      } else {
        regionId = "yongzhou";
      }
    } else {
      if (deg >= 330 || deg < 30) {
        regionId = "youzhou";
      } else if (deg >= 30 && deg < 90) {
        regionId = "qingzhou";
      } else if (deg >= 90 && deg < 150) {
        regionId = "xuzhou";
      } else if (deg >= 150 && deg < 210) {
        regionId = "yangzhou";
      } else if (deg >= 210 && deg < 270) {
        regionId = "yizhou";
      } else {
        regionId = "liangzhou";
      }
    }
  }

  const region =
    S1_PROVINCE_REGIONS.find((item) => item.id === regionId) ?? S1_PROVINCE_REGIONS[0];

  const normQ = q / Math.max(1, mapSize);
  const normR = r / Math.max(1, mapSize);
  let nearestGate = S1_STRATEGIC_GATES[0];
  let bestDist = Number.POSITIVE_INFINITY;
  for (const gate of S1_STRATEGIC_GATES) {
    const d = Math.hypot(normQ - gate.ratioQ, normR - gate.ratioR);
    if (d < bestDist) {
      bestDist = d;
      nearestGate = gate;
    }
  }

  return {
    region,
    distanceFromCenterRatio: Number(distRatio.toFixed(3)),
    nearestGate,
  };
}

export interface GateSealEvaluation {
  readonly gateId: string;
  readonly remainingStacks: number;
  readonly durabilityBonusPct: number;
  readonly isOpen: boolean;
  readonly badgeLabel: string;
}

/**
 * 관문 봉인층 10스택 내구도 보너스 계산 (스택당 +10%, 오픈 후 주기적으로 1스택씩 해제)
 */
export function evaluateGateSealDurabilityBonusPct(params: {
  readonly gate: S1StrategicGate;
  readonly elapsedHours: number;
  readonly stackDecayHours?: number;
}): GateSealEvaluation {
  const { gate, elapsedHours, stackDecayHours = 2 } = params;
  const safeHours = Math.max(0, elapsedHours);
  if (safeHours < gate.openHourIn72h) {
    const bonus = gate.maxSealStacks * gate.sealBonusPctPerStack;
    return {
      gateId: gate.id,
      remainingStacks: gate.maxSealStacks,
      durabilityBonusPct: bonus,
      isOpen: false,
      badgeLabel: `🔒 봉인 ${gate.maxSealStacks}스택 (내구 +${bonus}%)`,
    };
  }
  const hoursAfterOpen = safeHours - gate.openHourIn72h;
  const decayedStacks = Math.floor(hoursAfterOpen / Math.max(0.25, stackDecayHours));
  const remainingStacks = Math.max(0, gate.maxSealStacks - decayedStacks);
  const durabilityBonusPct = remainingStacks * gate.sealBonusPctPerStack;
  return {
    gateId: gate.id,
    remainingStacks,
    durabilityBonusPct,
    isOpen: true,
    badgeLabel:
      remainingStacks > 0
        ? `⚔️ 개방 · 봉인 ${remainingStacks}스택 (+${durabilityBonusPct}%)`
        : "✅ 완전 개방 (봉인 해제)",
  };
}
