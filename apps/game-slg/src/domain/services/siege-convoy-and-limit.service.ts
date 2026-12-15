import type { CityEntity, HexTileEntity } from "../entities/game-models";
import { HexCoord } from "../value-objects/hex-coord";

/**
 * 시즌 1 세계관 정본: 삼국지 정통 로스터 전용 (4대 문명 멀티버스는 차기 시즌 확장으로 유보)
 */
export const SEASON1_WORLDVIEW_SCOPE = "THREE_KINGDOMS_ONLY" as const;
export type CivilizationTheme = "EASTERN" | "WESTERN" | "MYTHIC" | "STEPPE_DESERT";

export interface CivilizationSynergySpec {
  readonly code: CivilizationTheme;
  readonly name: string;
  readonly regions: string;
  readonly activeInSeason1: boolean;
  readonly signatureHeroes: ReadonlyArray<string>;
  readonly synergy3Desc: string;
  readonly synergy6Desc: string;
  readonly accentHex: string;
}

/** 시즌 1은 삼국지 정통(EASTERN)만 활성, 타 문명은 차기 시즌 확장 예약(시즌 1 로스터 노출 금지) */
export const CIVILIZATION_SYNERGIES: Readonly<Record<CivilizationTheme, CivilizationSynergySpec>> = {
  EASTERN: {
    code: "EASTERN",
    name: "삼국지 정통 (시즌 1 정본)",
    regions: "위 · 촉 · 오 · 군웅",
    activeInSeason1: true,
    signatureHeroes: ["관우", "여포", "조조", "유비"],
    synergy3Desc: "결속 연환: 연참 시 병력 손실 -10% · 화공 피해 +12%",
    synergy6Desc: "천하일통: 수군/성채 공성 치명타 +18% · 아군 호위 방어 +15%",
    accentHex: "#F59E0B",
  },
  WESTERN: {
    code: "WESTERN",
    name: "서방 문명 (차기 시즌 확장 예정)",
    regions: "추후 시즌 공개",
    activeInSeason1: false,
    signatureHeroes: [],
    synergy3Desc: "차기 시즌 확장 힌트 — 방진/공성 협동 특화 예정",
    synergy6Desc: "차기 시즌 확장 힌트 — 시즌 1에서는 미출시",
    accentHex: "#EF4444",
  },
  MYTHIC: {
    code: "MYTHIC",
    name: "신화 문명 (차기 시즌 확장 예정)",
    regions: "추후 시즌 공개",
    activeInSeason1: false,
    signatureHeroes: [],
    synergy3Desc: "차기 시즌 확장 힌트 — 연참 증폭 특화 예정",
    synergy6Desc: "차기 시즌 확장 힌트 — 시즌 1에서는 미출시",
    accentHex: "#38BDF8",
  },
  STEPPE_DESERT: {
    code: "STEPPE_DESERT",
    name: "초원·사막 문명 (차기 시즌 확장 예정)",
    regions: "추후 시즌 공개",
    activeInSeason1: false,
    signatureHeroes: [],
    synergy3Desc: "차기 시즌 확장 힌트 — 기동/기습 특화 예정",
    synergy6Desc: "차기 시즌 확장 힌트 — 시즌 1에서는 미출시",
    accentHex: "#10B981",
  },
};

/**
 * B-4: 시즌 공정 전력 상한 (구독 대여 무장 포함 예외 없이 동일 적용 — 전력 우위 상한 +0%)
 */
export interface SeasonFairPowerCap {
  readonly seasonNumber: number;
  readonly maxSquadTroops: number;
  readonly maxGeneralLevel: number;
  readonly maxTacticLevel: number;
  readonly maxEffectiveStars: number;
  readonly maxSquadCost: number;
  readonly maxSubscriptionPowerBonusPct: 0;
  readonly maxRoleRankingMultiplier: 1.5;
}

export const SEASON1_FAIR_POWER_CAP: SeasonFairPowerCap = {
  seasonNumber: 1,
  maxSquadTroops: 1000,
  maxGeneralLevel: 30,
  maxTacticLevel: 5,
  maxEffectiveStars: 2,
  maxSquadCost: 19,
  maxSubscriptionPowerBonusPct: 0,
  maxRoleRankingMultiplier: 1.5,
};

/** 사단장 · 연대장 · 소대장 구독 티어 (구독 등급 유지 + 시즌 공정 상한 적용 · 치장 과금 중심 · 결제 미연동) */
export type CommanderSubscriptionTier = "NONE" | "PLATOON" | "REGIMENT" | "DIVISION";

export interface CommanderSubscriptionSpec {
  readonly tier: CommanderSubscriptionTier;
  readonly title: string;
  readonly monthlyPriceKrw: number;
  readonly monthlyPriceLabel: string;
  readonly requiredStars: number;
  readonly rentalGeneralStars: number;
  readonly season1AppliedStars: number;
  readonly rentalSkillTier: number;
  readonly includesEquipment: false;
  readonly powerBonusPct: 0;
  readonly extraRankingMultiplier: 0;
  readonly rentalSummary: string;
  readonly cosmeticPerks: string;
  readonly fairCapNotice: string;
  readonly permanentUpgradeNote: string;
}

export const COMMANDER_SUBSCRIPTION_SPECS: ReadonlyArray<CommanderSubscriptionSpec> = [
  {
    tier: "DIVISION",
    title: "사단장",
    monthlyPriceKrw: 29_900,
    monthlyPriceLabel: "월 29,900원 (결제 미연동 · 미리보기)",
    requiredStars: 3_000_000,
    rentalGeneralStars: 4,
    season1AppliedStars: SEASON1_FAIR_POWER_CAP.maxEffectiveStars,
    rentalSkillTier: 4,
    includesEquipment: false,
    powerBonusPct: 0,
    extraRankingMultiplier: 0,
    rentalSummary: "삼국지 4성 대여 무장·전법 풀 제공 (시즌 1 실전은 2★ 공정 상한 자동 보정)",
    cosmeticPerks: "연참·천하무쌍 테마 스킨 + 전방 막사 스킨 + 패배 낙인 스킨 미리보기·체험",
    fairCapNotice: "병력 1,000 · Lv.30 · 전법 Lv.5 · 2★ 상한 동일 적용 (전력 우위 +0%)",
    permanentUpgradeNote: "장비 미제공 · 실제 보유 무장 5성·전법 영구 성장은 별도 영역",
  },
  {
    tier: "REGIMENT",
    title: "연대장",
    monthlyPriceKrw: 14_900,
    monthlyPriceLabel: "월 14,900원 (결제 미연동 · 미리보기)",
    requiredStars: 300_000,
    rentalGeneralStars: 2,
    season1AppliedStars: SEASON1_FAIR_POWER_CAP.maxEffectiveStars,
    rentalSkillTier: 2,
    includesEquipment: false,
    powerBonusPct: 0,
    extraRankingMultiplier: 0,
    rentalSummary: "삼국지 2성 대여 무장·기본 전법 제공 + 부대 편성 프리셋 편의",
    cosmeticPerks: "전방 막사 스킨 + 패배 낙인 스킨 미리보기·체험",
    fairCapNotice: "병력 1,000 · Lv.30 · 전법 Lv.5 · 2★ 상한 동일 적용 (전력 우위 +0%)",
    permanentUpgradeNote: "장비 미제공 · 본인 보유 무장 돌파·장비는 별도 영구 성장",
  },
  {
    tier: "PLATOON",
    title: "소대장",
    monthlyPriceKrw: 5_900,
    monthlyPriceLabel: "월 5,900원 (결제 미연동 · 미리보기)",
    requiredStars: 30_000,
    rentalGeneralStars: 1,
    season1AppliedStars: 1,
    rentalSkillTier: 1,
    includesEquipment: false,
    powerBonusPct: 0,
    extraRankingMultiplier: 0,
    rentalSummary: "삼국지 기본 무장 1세트 대여 + 공병/운송/단일병종 원툴 편의",
    cosmeticPerks: "기본 군주 깃발·칭호 + 패배 낙인 1종 미리보기",
    fairCapNotice: "병력 1,000 · Lv.30 · 전법 Lv.5 · 2★ 상한 동일 적용 (전력 우위 +0%)",
    permanentUpgradeNote: "장비 미제공 · 무과금 공병·운송 역할과 동일 랭킹 규칙 적용",
  },
];

/** B-4: 구독 대여 무장을 포함한 모든 부대에 시즌 1 공정 전력 상한 강제 적용 */
export function clampSquadPowerToSeasonCap(params: {
  readonly rawTroops: number;
  readonly rawGeneralLevel: number;
  readonly rawTacticLevel: number;
  readonly rawStars: number;
  readonly subscriptionTier: CommanderSubscriptionTier;
  readonly cap?: SeasonFairPowerCap;
}): {
  readonly effectiveTroops: number;
  readonly effectiveGeneralLevel: number;
  readonly effectiveTacticLevel: number;
  readonly effectiveStars: number;
  readonly wasCapped: boolean;
  readonly appliedCap: SeasonFairPowerCap;
} {
  const cap = params.cap ?? SEASON1_FAIR_POWER_CAP;
  const effectiveTroops = Math.min(cap.maxSquadTroops, Math.max(0, Math.round(params.rawTroops)));
  const effectiveGeneralLevel = Math.min(cap.maxGeneralLevel, Math.max(1, Math.round(params.rawGeneralLevel)));
  const effectiveTacticLevel = Math.min(cap.maxTacticLevel, Math.max(1, Math.round(params.rawTacticLevel)));
  const effectiveStars = Math.min(cap.maxEffectiveStars, Math.max(0, Math.round(params.rawStars)));
  const wasCapped =
    effectiveTroops < params.rawTroops ||
    effectiveGeneralLevel < params.rawGeneralLevel ||
    effectiveTacticLevel < params.rawTacticLevel ||
    effectiveStars < params.rawStars;
  return {
    effectiveTroops,
    effectiveGeneralLevel,
    effectiveTacticLevel,
    effectiveStars,
    wasCapped,
    appliedCap: cap,
  };
}

/** B-5: 무과금 역할 우대(공병·운송 ×1.5)와 구독 혜택이 겹칠 때의 공식 비중첩 규칙 */
export const SUBSCRIPTION_ROLE_OVERLAP_RULES: ReadonlyArray<string> = [
  "랭킹 기여 배율 비중첩: 공병·운송 역할 우대(×1.5)는 무과금·소대장·연대장·사단장 모두 동일하게 최대 ×1.5로 고정되며, 구독 등급 추가 배율은 +0%(중복 곱연산 금지)입니다.",
  "전력(병력) 상한 동일 적용: 사단장 4성 대여 무장을 공병·운송 부대에 편성해도 시즌 1 공정 상한(병력 1,000 · Lv.30 · 전법 Lv.5 · 실전 2★)을 넘지 못합니다.",
  "동점 시 실제 역할 기여 우선: 시즌 랭킹 동점 구간에서는 구독 등급이 아니라 실제 도로 개척·충차 운송을 수행한 공병·운송 기여도가 우선합니다.",
];

export function resolveRoleAndSubscriptionRankingMultiplier(params: {
  readonly roleId: "VANGUARD" | "ENGINEER" | "LOGISTICS" | "DEFENDER";
  readonly subscriptionTier: CommanderSubscriptionTier;
}): {
  readonly roleMultiplier: number;
  readonly subscriptionBonusMultiplier: 0;
  readonly finalMultiplier: number;
  readonly ruleNote: string;
} {
  const roleMultiplier =
    params.roleId === "ENGINEER" || params.roleId === "LOGISTICS"
      ? 1.5
      : params.roleId === "DEFENDER"
        ? 1.2
        : 1.0;
  return {
    roleMultiplier,
    subscriptionBonusMultiplier: 0,
    finalMultiplier: Math.min(SEASON1_FAIR_POWER_CAP.maxRoleRankingMultiplier, roleMultiplier),
    ruleNote:
      params.roleId === "ENGINEER" || params.roleId === "LOGISTICS"
        ? "공병·운송 무과금 우대 ×1.5 단일 적용 (구독 등급 중복 가산 +0%)"
        : "역할 기본 배율 적용 (구독 등급 추가 배율 +0%)",
  };
}

/** 치장(Cosmetic) 과금 스킨 4종 (시즌 1 삼국지 정통 테마 · P2W 0% · 결제 미연동 미리보기) */
export type KillStreakSkinId =
  | "DEFAULT_FLAME"
  | "ROME_EAGLE"
  | "ZEUS_LIGHTNING"
  | "YISUNSHIN_DRAGON"
  | "DARK_OVERLORD";

export type DefeatBrandSkinId =
  | "NONE"
  | "FLAME_BRAND"
  | "SHOCK_BRAND"
  | "BROKEN_BANNER"
  | "TIDAL_SEAL";

export type ForwardCampSkinId =
  | "DEFAULT_CAMP"
  | "ROME_CASTRA"
  | "DRAGON_PAVILION"
  | "OLYMPUS_TENT";

export interface KillStreakSkinVisual {
  readonly id: KillStreakSkinId;
  readonly label: string;
  readonly civilization: CivilizationTheme;
  readonly primaryColor: string;
  readonly secondaryColor: string;
  readonly glowColor: string;
  readonly emblemText: string;
  readonly defaultTaunt: string;
  readonly tierLabel: string;
}

export const KILL_STREAK_SKINS: Readonly<Record<KillStreakSkinId, KillStreakSkinVisual>> = {
  DEFAULT_FLAME: {
    id: "DEFAULT_FLAME",
    label: "천하결전 황금 화염",
    civilization: "EASTERN",
    primaryColor: "#F97316",
    secondaryColor: "#FEF08A",
    glowColor: "rgba(249, 115, 22, 0.90)",
    emblemText: "⚔",
    defaultTaunt: "전부 막사로 돌려보내주마!",
    tierLabel: "기본 치장",
  },
  ROME_EAGLE: {
    id: "ROME_EAGLE",
    label: "황실 금룡 봉황",
    civilization: "EASTERN",
    primaryColor: "#FACC15",
    secondaryColor: "#FEF08A",
    glowColor: "rgba(250, 204, 21, 0.90)",
    emblemText: "👑",
    defaultTaunt: "중원의 패업은 나의 것이다!",
    tierLabel: "치장 S (미리보기)",
  },
  ZEUS_LIGHTNING: {
    id: "ZEUS_LIGHTNING",
    label: "태평 천둥 낙뢰",
    civilization: "EASTERN",
    primaryColor: "#60A5FA",
    secondaryColor: "#FFFFFF",
    glowColor: "rgba(147, 197, 253, 0.95)",
    emblemText: "⚡",
    defaultTaunt: "황천의 벼락을 받아라!",
    tierLabel: "치장 S (미리보기)",
  },
  YISUNSHIN_DRAGON: {
    id: "YISUNSHIN_DRAGON",
    label: "적벽 청룡 해일",
    civilization: "EASTERN",
    primaryColor: "#2DD4BF",
    secondaryColor: "#CCFBF1",
    glowColor: "rgba(45, 212, 191, 0.90)",
    emblemText: "🐉",
    defaultTaunt: "적벽의 물결로 쓸어버리겠다!",
    tierLabel: "치장 A (미리보기)",
  },
  DARK_OVERLORD: {
    id: "DARK_OVERLORD",
    label: "호로관 흑염 패왕",
    civilization: "EASTERN",
    primaryColor: "#F43F5E",
    secondaryColor: "#FDA4AF",
    glowColor: "rgba(244, 63, 94, 0.92)",
    emblemText: "🔥",
    defaultTaunt: "천하무쌍! 내 앞을 막는 자 모두 재가 되리라!",
    tierLabel: "치장 S (미리보기)",
  },
};

export interface DefeatBrandVisual {
  readonly id: DefeatBrandSkinId;
  readonly label: string;
  readonly icon: string;
  readonly color: string;
  readonly tagText: string;
  readonly description: string;
}

export const DEFEAT_BRAND_SKINS: Readonly<Record<DefeatBrandSkinId, DefeatBrandVisual>> = {
  NONE: { id: "NONE", label: "기본 패퇴", icon: "🏳️", color: "#F87171", tagText: "퇴각", description: "기본 산개 퇴각 표식 (능력치 변화 0%)" },
  FLAME_BRAND: { id: "FLAME_BRAND", label: "적벽 화염 낙인", icon: "🔥", color: "#FB923C", tagText: "화염 낙인", description: "격파되어 막사로 귀환하는 적 부대 위 화염 낙인 연출" },
  SHOCK_BRAND: { id: "SHOCK_BRAND", label: "황천 감전 낙인", icon: "⚡", color: "#60A5FA", tagText: "감전 낙인", description: "퇴각하는 적 부대 위 청백 벼락 낙인 연출" },
  BROKEN_BANNER: { id: "BROKEN_BANNER", label: "꺾인 군기 낙인", icon: "🚩", color: "#F43F5E", tagText: "군기 붕괴", description: "부러진 적 군기와 먼지 트레일 강조 연출" },
  TIDAL_SEAL: { id: "TIDAL_SEAL", label: "장강 수몰 낙인", icon: "🌊", color: "#2DD4BF", tagText: "수몰 패퇴", description: "적벽 수군 청룡 파도 문양 낙인 연출" },
};

export interface ForwardCampSkinVisual {
  readonly id: ForwardCampSkinId;
  readonly label: string;
  readonly icon: string;
  readonly accentHex: string;
  readonly previewGradient: string;
  readonly description: string;
  readonly tierLabel: string;
}

/** C-7: 전방 막사 스킨 목록 4종 (순수 치장 · 회복/방어 능력치 변화 0% · 결제 미연동 미리보기) */
export const FORWARD_CAMP_SKINS: Readonly<Record<ForwardCampSkinId, ForwardCampSkinVisual>> = {
  DEFAULT_CAMP: {
    id: "DEFAULT_CAMP",
    label: "정통 목책 막사",
    icon: "⛺",
    accentHex: "#D97706",
    previewGradient: "from-stone-700 to-stone-900",
    description: "중원 표준 목책과 횃불이 설치된 기본 전방 막사",
    tierLabel: "기본 치장",
  },
  DRAGON_PAVILION: {
    id: "DRAGON_PAVILION",
    label: "금장 중군 막사",
    icon: "🏯",
    accentHex: "#FACC15",
    previewGradient: "from-amber-700 to-amber-950",
    description: "황금 용문 비단과 붉은 군기가 휘날리는 중군 지휘 막사",
    tierLabel: "치장 A (미리보기)",
  },
  ROME_CASTRA: {
    id: "ROME_CASTRA",
    label: "철벽 석축 막사",
    icon: "🛡️",
    accentHex: "#94A3B8",
    previewGradient: "from-slate-600 to-slate-950",
    description: "흑철 방패벽과 망루를 두른 중원 최전선 석축 막사",
    tierLabel: "치장 A (미리보기)",
  },
  OLYMPUS_TENT: {
    id: "OLYMPUS_TENT",
    label: "적벽 청룡 군막",
    icon: "🐉",
    accentHex: "#2DD4BF",
    previewGradient: "from-teal-700 to-emerald-950",
    description: "강동 비취빛 천막과 청룡 등불로 장식된 수군 막사",
    tierLabel: "치장 S (미리보기)",
  },
};

/** 공성병기 3종 규격 (대규모 운송 인력 필수 = 연참 먹이 유발) */
export type SiegeEngineType = "SIEGE_RAM" | "SIEGE_RAM_HEAVY" | "SIEGE_TREBUCHET";

export interface SiegeEngineSpec {
  readonly type: SiegeEngineType;
  readonly name: string;
  readonly siegeTickDamage: number;
  readonly minConvoySquads: number;
  readonly optimalConvoySquads: number;
  readonly attackRange: number;
  readonly requiresSiegeRoad: true;
  readonly propAssetUrl: string;
}

export const SIEGE_ENGINE_SPECS: Readonly<Record<SiegeEngineType, SiegeEngineSpec>> = {
  SIEGE_RAM: {
    type: "SIEGE_RAM",
    name: "충차",
    siegeTickDamage: 500,
    minConvoySquads: 6,
    optimalConvoySquads: 12,
    attackRange: 1,
    requiresSiegeRoad: true,
    propAssetUrl: "/assets/map/props/SIEGE_RAM.png",
  },
  SIEGE_RAM_HEAVY: {
    type: "SIEGE_RAM_HEAVY",
    name: "보강 충차",
    siegeTickDamage: 690,
    minConvoySquads: 10,
    optimalConvoySquads: 18,
    attackRange: 1,
    requiresSiegeRoad: true,
    propAssetUrl: "/assets/map/props/SIEGE_RAM.png",
  },
  SIEGE_TREBUCHET: {
    type: "SIEGE_TREBUCHET",
    name: "벽력차",
    siegeTickDamage: 600,
    minConvoySquads: 8,
    optimalConvoySquads: 15,
    attackRange: 2,
    requiresSiegeRoad: true,
    propAssetUrl: "/assets/map/props/SIEGE_TREBUCHET.png",
  },
};

/**
 * 공성 도로 건설 진행 속도 산출 (무과금 공병 머리수가 많을수록 기하급수 가속 + 볼링 핀 밀집 유도)
 */
export function calculateRoadConstructionRate(params: {
  readonly assignedEngineerSquads: number;
  readonly requiredWorkPoints?: number;
}): {
  readonly canProgress: boolean;
  readonly pointsPerTick: number;
  readonly estimatedTicks: number;
  readonly crowdDangerLabel: string;
} {
  const count = Math.max(0, Math.floor(params.assignedEngineerSquads));
  const required = params.requiredWorkPoints ?? 1200;
  if (count === 0) {
    return {
      canProgress: false,
      pointsPerTick: 0,
      estimatedTicks: Number.POSITIVE_INFINITY,
      crowdDangerLabel: "공병 대기 중",
    };
  }
  // 1부대당 기본 45pt + 6부대 이상부터 협동 보너스 +25%
  const coopBonus = count >= 12 ? 1.45 : count >= 6 ? 1.25 : 1.0;
  const pointsPerTick = Math.round(count * 45 * coopBonus);
  const estimatedTicks = Math.max(1, Math.ceil(required / pointsPerTick));
  const crowdDangerLabel =
    count >= 12
      ? `공병 대밀집 ×${count} (호위 필수 · 연참 표적!)`
      : count >= 6
        ? `공병 작업 중 ×${count}`
        : `소규모 공병 ×${count}`;

  return { canProgress: true, pointsPerTick, estimatedTicks, crowdDangerLabel };
}

/**
 * 공성병기 운송 가능 여부 & 이동 속도 배율 평가
 * - 반드시 완성된 도로(isRoad) 또는 아군 거점 위에서만 전진 가능
 * - 최소 운송 인원(minConvoySquads) 미달 시 이동 불가!
 */
export function evaluateSiegeConvoyMovement(params: {
  readonly engineType: SiegeEngineType;
  readonly convoySquadCount: number;
  readonly escortSquadCount: number;
  readonly targetTile: Pick<HexTileEntity, "terrain" | "isRoad" | "ownerPlayerId">;
}): {
  readonly canMove: boolean;
  readonly speedMultiplier: number;
  readonly vulnerabilityLevel: "SAFE" | "EXPOSED" | "CRITICAL_BAIT";
  readonly reason: string;
} {
  const spec = SIEGE_ENGINE_SPECS[params.engineType];
  if (params.targetTile.terrain === "MOUNTAIN" || params.targetTile.terrain === "RIVER") {
    return {
      canMove: false,
      speedMultiplier: 0,
      vulnerabilityLevel: "EXPOSED",
      reason: "산맥·강 타일에는 공성병기를 이동할 수 없습니다. 부두 또는 공성 도로를 건설하세요.",
    };
  }
  if (!params.targetTile.isRoad) {
    return {
      canMove: false,
      speedMultiplier: 0,
      vulnerabilityLevel: "EXPOSED",
      reason: "공성병기는 완공된 공성 도로 위에서만 이동할 수 있습니다. 공병을 투입해 도로를 까세요!",
    };
  }
  if (params.convoySquadCount < spec.minConvoySquads) {
    return {
      canMove: false,
      speedMultiplier: 0,
      vulnerabilityLevel: "CRITICAL_BAIT",
      reason: `${spec.name} 이동에는 최소 ${spec.minConvoySquads}부대 운송 인력이 필요합니다 (현재 ${params.convoySquadCount}부대).`,
    };
  }

  const ratio = Math.min(1.6, params.convoySquadCount / spec.optimalConvoySquads);
  const baseSpeedMultiplier = 0.6 + ratio * 0.65;
  const vulnerabilityLevel: "SAFE" | "EXPOSED" | "CRITICAL_BAIT" =
    params.escortSquadCount <= 0
      ? "CRITICAL_BAIT"
      : params.escortSquadCount < Math.ceil(params.convoySquadCount / 3)
        ? "EXPOSED"
        : "SAFE";
  // 호위 부대가 없으면 이동 속도 저하 패널티(×0.55), 부족하면 ×0.80 적용!
  const escortSpeedPenalty =
    vulnerabilityLevel === "CRITICAL_BAIT"
      ? 0.55
      : vulnerabilityLevel === "EXPOSED"
        ? 0.8
        : 1.0;
  const speedMultiplier = Number((baseSpeedMultiplier * escortSpeedPenalty).toFixed(2));

  return {
    canMove: true,
    speedMultiplier,
    vulnerabilityLevel,
    reason:
      vulnerabilityLevel === "CRITICAL_BAIT"
        ? `호위 없음(속도 -45%)! 운송대 ×${params.convoySquadCount}이 적 연참의 먹이로 노출됨!`
        : `${spec.name} 도로 운송 중 (운송 ×${params.convoySquadCount} · 호위 ×${params.escortSquadCount})`,
  };
}

/**
 * 2.1.3 [상대방과 1틱 공방 Limit] 성벽 타격 판정 엔진
 * - 공성병기(SIEGE_ENGINE)로 성벽 내구도를 대폭 깎을 수 있으나,
 *   최후 1틱 임계선(lastTickLimitFloor) 아래로는 공성병기로 파괴 불가!
 * - 최후의 1틱은 반드시 성문 앞 직접 전투/막타 부대(FINAL_TICK_ASSAULT)가 수비군과 1틱 공방을 이겨야 함락!
 */
export interface SiegeWallHitResult {
  readonly appliedDamage: number;
  readonly durabilityAfter: number;
  readonly lastTickLimitFloor: number;
  readonly hitLimitWall: boolean;
  readonly capturedByFinalTick: boolean;
  readonly lastHitAttackerName: string | null;
  readonly feedbackLabel: string;
}

export function getSiegeLastTickLimitFloor(maxDurability: number): number {
  return Math.max(1000, Math.round(maxDurability * 0.05));
}

export function evaluateSiegeWallHit(params: {
  readonly currentDurability: number;
  readonly maxDurability: number;
  readonly sourceKind: "NORMAL_SQUAD" | "RANGED_SQUAD" | "SIEGE_ENGINE" | "FINAL_TICK_ASSAULT";
  readonly engineType?: SiegeEngineType;
  readonly rawDamage: number;
  readonly attackerName: string;
  readonly aliveGarrisonSquads: number;
}): SiegeWallHitResult {
  const { currentDurability, maxDurability, sourceKind, attackerName, aliveGarrisonSquads } = params;
  const limitFloor = getSiegeLastTickLimitFloor(maxDurability);

  if (currentDurability <= 0) {
    return {
      appliedDamage: 0,
      durabilityAfter: 0,
      lastTickLimitFloor: limitFloor,
      hitLimitWall: false,
      capturedByFinalTick: false,
      lastHitAttackerName: null,
      feedbackLabel: "이미 함락된 성벽입니다.",
    };
  }

  // 1) 일반 부대 단독 공성: 공성병기 필수 규칙 (효율 15%)
  if (sourceKind === "NORMAL_SQUAD") {
    const effective = Math.max(15, Math.round(params.rawDamage * 0.15));
    const after = Math.max(limitFloor, currentDurability - effective);
    const applied = Math.max(0, currentDurability - after);
    const hitLimit = after <= limitFloor;
    return {
      appliedDamage: applied,
      durabilityAfter: after,
      lastTickLimitFloor: limitFloor,
      hitLimitWall: hitLimit,
      capturedByFinalTick: false,
      lastHitAttackerName: null,
      feedbackLabel: hitLimit
        ? "⚡ 1틱 결전 임계선 도달! 수비군 격파 후 최후의 일격(막타)을 꽂으세요!"
        : `일반 공성 -${applied} (공성병기 투입 시 6배 효율)`,
    };
  }

  // 1-b) 원거리 부대(궁병/투석 원거리 사격): 최종 임계 1틱(limitFloor) 마무리 불가!
  if (sourceKind === "RANGED_SQUAD") {
    const effective = Math.max(12, Math.round(params.rawDamage * 0.25));
    if (currentDurability <= limitFloor) {
      return {
        appliedDamage: 0,
        durabilityAfter: currentDurability,
        lastTickLimitFloor: limitFloor,
        hitLimitWall: true,
        capturedByFinalTick: false,
        lastHitAttackerName: null,
        feedbackLabel: "성벽 5% 이하에서는 원거리로 마무리할 수 없습니다. 근접 부대를 투입하세요!",
      };
    }
    const after = Math.max(limitFloor, currentDurability - effective);
    const applied = Math.max(0, currentDurability - after);
    const hitLimit = after <= limitFloor;
    return {
      appliedDamage: applied,
      durabilityAfter: after,
      lastTickLimitFloor: limitFloor,
      hitLimitWall: hitLimit,
      capturedByFinalTick: false,
      lastHitAttackerName: null,
      feedbackLabel: hitLimit
        ? "성벽 5% 이하에서는 원거리로 마무리할 수 없습니다. 근접 부대를 투입하세요!"
        : `원거리 지원 사격 -${applied}`,
    };
  }

  // 2) 공성병기 타격: 500/600/690 대형 피해, 단 1틱 Limit 이하로는 깨지 못함!
  if (sourceKind === "SIEGE_ENGINE") {
    const spec = params.engineType ? SIEGE_ENGINE_SPECS[params.engineType] : SIEGE_ENGINE_SPECS.SIEGE_RAM;
    const dmg = Math.max(spec.siegeTickDamage, Math.round(params.rawDamage));
    if (currentDurability <= limitFloor) {
      return {
        appliedDamage: 0,
        durabilityAfter: currentDurability,
        lastTickLimitFloor: limitFloor,
        hitLimitWall: true,
        capturedByFinalTick: false,
        lastHitAttackerName: null,
        feedbackLabel: `🛡️ 1틱 공방 Limit(${limitFloor.toLocaleString()})! 공성병기로 파괴 불가 — 직접 부대 1틱 교전 필요!`,
      };
    }
    const after = Math.max(limitFloor, currentDurability - dmg);
    const applied = currentDurability - after;
    const hitLimit = after === limitFloor;
    return {
      appliedDamage: applied,
      durabilityAfter: after,
      lastTickLimitFloor: limitFloor,
      hitLimitWall: hitLimit,
      capturedByFinalTick: false,
      lastHitAttackerName: null,
      feedbackLabel: hitLimit
        ? `🔥 ${spec.name} -${applied}! 1틱 공방 임계선 도달 — 막타 쟁탈전 개시!`
        : `💥 ${spec.name} 성벽 강타 -${applied}`,
    };
  }

  // 3) 최후 1틱 직접 결전 타격 (수비군 잔존 시 저지 가능 -> 상대와 1틱 공방!)
  if (aliveGarrisonSquads > 0) {
    return {
      appliedDamage: 0,
      durabilityAfter: currentDurability,
      lastTickLimitFloor: limitFloor,
      hitLimitWall: true,
      capturedByFinalTick: false,
      lastHitAttackerName: null,
      feedbackLabel: `⚔️ 성문 수비군 ${aliveGarrisonSquads}부대가 최후 1틱을 방어 중! 수비군을 집으로 보내야 함락 가능!`,
    };
  }

  const finalDmg = Math.max(params.rawDamage, currentDurability);
  const after = Math.max(0, currentDurability - finalDmg);
  const captured = after === 0;
  return {
    appliedDamage: currentDurability - after,
    durabilityAfter: after,
    lastTickLimitFloor: limitFloor,
    hitLimitWall: false,
    capturedByFinalTick: captured,
    lastHitAttackerName: captured ? attackerName : null,
    feedbackLabel: captured
      ? `👑 마지막 일격: ${attackerName}! 성벽 함락 성공!`
      : `최후 공성 -${currentDurability - after}`,
  };
}

/**
 * 공성 시 수비병 NPC 성문 출격 → 격파 시 성내 본진(집) 강제 귀환 연출 데이터 생성기
 */
export interface NpcCityRetreatEventSpec {
  readonly id: string;
  readonly garrisonLabel: string;
  readonly commanderName: string;
  readonly battleQ: number;
  readonly battleR: number;
  readonly homeCityQ: number;
  readonly homeCityR: number;
  readonly sortieStartOffsetMs: number;
  readonly retreatStartOffsetMs: number;
  readonly retreatDurationMs: number;
  readonly brandSkin: DefeatBrandSkinId;
}

export function buildCityGarrisonRetreatSequence(params: {
  readonly city: Pick<CityEntity, "id" | "name" | "centerQ" | "centerR" | "tier">;
  readonly siegeOriginQ: number;
  readonly siegeOriginR: number;
  readonly defeatedGarrisonCount: number;
  readonly brandSkin?: DefeatBrandSkinId;
}): ReadonlyArray<NpcCityRetreatEventSpec> {
  const count = Math.max(1, Math.min(8, params.defeatedGarrisonCount));
  const brandSkin = params.brandSkin ?? "FLAME_BRAND";
  const center = new HexCoord(params.city.centerQ, params.city.centerR);
  const siegeCoord = new HexCoord(params.siegeOriginQ, params.siegeOriginR);

  // 성채 주변 외곽 링 타일(공성 접점 근처)에서 수비병이 교전하다 성채 중심으로 도망쳐 들어가는 좌표 분산
  const ringNeighbors = center.neighbors();
  const sortedGates = [...ringNeighbors].sort(
    (a, b) => a.distanceTo(siegeCoord) - b.distanceTo(siegeCoord)
  );

  const titles = [
    "금군 선봉 수비대",
    "성문 철갑 창병대",
    "성벽 궁노 수비대",
    "근위 방패 수성대",
    "외성 기동 순찰대",
    "내성 수문장 부대",
    "황성 호위 중갑대",
    "최후 결사 수비대",
  ];

  const events: NpcCityRetreatEventSpec[] = [];
  for (let i = 0; i < count; i++) {
    const gate = sortedGates[i % Math.min(3, sortedGates.length)] ?? siegeCoord;
    events.push({
      id: `city-npc-retreat-${params.city.id}-${i + 1}`,
      garrisonLabel: titles[i % titles.length] ?? "성채 수비군",
      commanderName: `${params.city.name} 수비병 #${i + 1}`,
      battleQ: gate.q,
      battleR: gate.r,
      homeCityQ: params.city.centerQ,
      homeCityR: params.city.centerR,
      sortieStartOffsetMs: i * 320,
      retreatStartOffsetMs: 750 + i * 520,
      retreatDurationMs: 1650 + (i % 3) * 260,
      brandSkin,
    });
  }
  return events;
}
