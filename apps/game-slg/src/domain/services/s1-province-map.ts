/**
 * 《삼국지: 천하결전》 S1 3계층 동심원 영토 구조 및 전략 관문 봉인 SSOT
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
    const deg = ((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360;
    if (distRatio <= S1_TIER_RADIUS_RATIOS.RESOURCE) {
      if (deg >= 0 && deg < 120) {
        regionId = "jizhou";
      } else if (deg >= 120 && deg < 240) {
        regionId = "yuzhou";
      } else {
        regionId = "yongzhou";
      }
    } else if (deg >= 330 || deg < 30) {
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
