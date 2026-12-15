import type { CityEntity, HexTileEntity } from "../entities/game-models";
import { HexCoord } from "../value-objects/hex-coord";

/** 4대 문명 멀티버스 테마 (72시간 3일천하 영웅 제전 TFT식 시너지) */
export type CivilizationTheme = "EASTERN" | "WESTERN" | "MYTHIC" | "STEPPE_DESERT";

export interface CivilizationSynergySpec {
  readonly code: CivilizationTheme;
  readonly name: string;
  readonly regions: string;
  readonly signatureHeroes: ReadonlyArray<string>;
  readonly synergy3Desc: string;
  readonly synergy6Desc: string;
  readonly accentHex: string;
}

export const CIVILIZATION_SYNERGIES: Readonly<Record<CivilizationTheme, CivilizationSynergySpec>> = {
  EASTERN: {
    code: "EASTERN",
    name: "동방 제국",
    regions: "삼국지 · 한국",
    signatureHeroes: ["관우", "여포", "조조", "이순신"],
    synergy3Desc: "결속 연환: 연참 시 병력 손실 -10% · 화공 피해 +12%",
    synergy6Desc: "천하일통: 수군/성채 공성 치명타 +18% · 아군 호위 방어 +15%",
    accentHex: "#F59E0B",
  },
  WESTERN: {
    code: "WESTERN",
    name: "서방 군단",
    regions: "로마 · 유럽",
    signatureHeroes: ["카이사르", "레오니다스", "잔 다르크"],
    synergy3Desc: "테스투도 방진: 공성병기 운송 호위 시 받는 피해 -14%",
    synergy6Desc: "로마 군단 진격: 공성병기 성벽 타격 +20% · 집결 사기 +15",
    accentHex: "#EF4444",
  },
  MYTHIC: {
    code: "MYTHIC",
    name: "신화 판테온",
    regions: "그리스 · 북유럽",
    signatureHeroes: ["제우스", "토르", "오딘", "아킬레우스"],
    synergy3Desc: "천둥의 가호: 3연참 이상 발동 시 전법 계수 +15%",
    synergy6Desc: "신벌 강림: 5연참 이상 연쇄 격파 시 피로도 패널티 50% 완화",
    accentHex: "#38BDF8",
  },
  STEPPE_DESERT: {
    code: "STEPPE_DESERT",
    name: "초원 · 사막",
    regions: "몽골 · 이집트",
    signatureHeroes: ["칭기즈 칸", "살라딘", "클레오파트라"],
    synergy3Desc: "질풍 기습: 도로·운송대 기습 시 선제 타격 +18%",
    synergy6Desc: "대제국 약탈: 기병 행군 속도 +20% · 공병/운송대 상대 연참 피해 +22%",
    accentHex: "#10B981",
  },
};

/** 사단장 · 연대장 · 소대장 구독 티어 (렌탈 베이스 + 영구 성장 과금 분리) */
export type CommanderSubscriptionTier = "NONE" | "PLATOON" | "REGIMENT" | "DIVISION";

export interface CommanderSubscriptionSpec {
  readonly tier: CommanderSubscriptionTier;
  readonly title: string;
  readonly requiredStars: number;
  readonly rentalGeneralStars: number;
  readonly rentalSkillTier: number;
  readonly includesEquipment: false;
  readonly rentalSummary: string;
  readonly permanentUpgradeNote: string;
}

export const COMMANDER_SUBSCRIPTION_SPECS: ReadonlyArray<CommanderSubscriptionSpec> = [
  {
    tier: "DIVISION",
    title: "사단장",
    requiredStars: 3_000_000,
    rentalGeneralStars: 4,
    rentalSkillTier: 4,
    includesEquipment: false,
    rentalSummary: "기본 4성 무장 & 스킬 구독 제공",
    permanentUpgradeNote: "본인 실제 무장 5성·스킬 5승품·최상위 장비는 별도 영구 성장",
  },
  {
    tier: "REGIMENT",
    title: "연대장",
    requiredStars: 300_000,
    rentalGeneralStars: 2,
    rentalSkillTier: 2,
    includesEquipment: false,
    rentalSummary: "기본 2성 무장 & 스킬 구독 제공",
    permanentUpgradeNote: "본인 실제 무장 고성급·스킬 승품·장비는 별도 영구 성장",
  },
  {
    tier: "PLATOON",
    title: "소대장",
    requiredStars: 30_000,
    rentalGeneralStars: 1,
    rentalSkillTier: 1,
    includesEquipment: false,
    rentalSummary: "기본 무장 구독 제공",
    permanentUpgradeNote: "무과금/소과금 공병·운송·단일병종 원툴 핵심 전력 연계",
  },
];

/** 치장(Cosmetic) 과금 스킨 4종 (P2W 0%) */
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
    defaultTaunt: "전부 집으로 돌려보내주마!",
  },
  ROME_EAGLE: {
    id: "ROME_EAGLE",
    label: "로마 황금 독수리 & 월계관",
    civilization: "WESTERN",
    primaryColor: "#FACC15",
    secondaryColor: "#FEF08A",
    glowColor: "rgba(250, 204, 21, 0.90)",
    emblemText: "🦅",
    defaultTaunt: "왔노라, 보았노라, 이겼노라!",
  },
  ZEUS_LIGHTNING: {
    id: "ZEUS_LIGHTNING",
    label: "제우스 청백 낙뢰",
    civilization: "MYTHIC",
    primaryColor: "#60A5FA",
    secondaryColor: "#FFFFFF",
    glowColor: "rgba(147, 197, 253, 0.95)",
    emblemText: "⚡",
    defaultTaunt: "올림포스의 번개를 받아라!",
  },
  YISUNSHIN_DRAGON: {
    id: "YISUNSHIN_DRAGON",
    label: "이순신 청룡 해일",
    civilization: "EASTERN",
    primaryColor: "#2DD4BF",
    secondaryColor: "#CCFBF1",
    glowColor: "rgba(45, 212, 191, 0.90)",
    emblemText: "🐉",
    defaultTaunt: "필사즉생! 한 놈도 못 지나간다!",
  },
  DARK_OVERLORD: {
    id: "DARK_OVERLORD",
    label: "흑염 패왕 붓글씨",
    civilization: "STEPPE_DESERT",
    primaryColor: "#F43F5E",
    secondaryColor: "#FDA4AF",
    glowColor: "rgba(244, 63, 94, 0.92)",
    emblemText: "🔥",
    defaultTaunt: "내 앞을 막는 자, 모두 재가 되리라!",
  },
};

export interface DefeatBrandVisual {
  readonly id: DefeatBrandSkinId;
  readonly label: string;
  readonly icon: string;
  readonly color: string;
  readonly tagText: string;
}

export const DEFEAT_BRAND_SKINS: Readonly<Record<DefeatBrandSkinId, DefeatBrandVisual>> = {
  NONE: { id: "NONE", label: "기본 패퇴", icon: "🏳️", color: "#F87171", tagText: "퇴각" },
  FLAME_BRAND: { id: "FLAME_BRAND", label: "패왕 화염 낙인", icon: "🔥", color: "#FB923C", tagText: "화염 낙인" },
  SHOCK_BRAND: { id: "SHOCK_BRAND", label: "제우스 감전 낙인", icon: "⚡", color: "#60A5FA", tagText: "감전 낙인" },
  BROKEN_BANNER: { id: "BROKEN_BANNER", label: "꺾인 군기 낙인", icon: "🚩", color: "#F43F5E", tagText: "군기 붕괴" },
  TIDAL_SEAL: { id: "TIDAL_SEAL", label: "청룡 해일 낙인", icon: "🌊", color: "#2DD4BF", tagText: "수몰 패퇴" },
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
        feedbackLabel: `🛡️ 성벽 최종 1틱 공방(${limitFloor.toLocaleString()})! 원거리 사격만으로 마무리 불가 — 근접 부대 돌입 필요!`,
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
        ? "🛡️ 1틱 임계선 도달! 원거리만으로는 함락 불가 — 성문 근접 막타 부대를 투입하세요!"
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
