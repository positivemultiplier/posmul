/**
 * 《삼국지: 천하결전》 공식 장비(대장간)·제련·연마·상마(말 시장)·번식·시즌 이월 창고 규칙 엔진
 * - 출처: 공식 네이버 카페 1189번 [장비 & 명마 완벽 가이드]
 * - 100% 결정론적 순수 TypeScript (외부 API 비용 0원)
 */

export type CheongyeolGearRarity = "RARE" | "EPIC" | "LEGENDARY" | "PEERLESS";
export type CheongyeolGearSlot = "WEAPON" | "ARMOR" | "HORSE" | "TREASURE";

export const EQUIPMENT_UNLOCK_LEVEL = 15;
export const BASE_CARRYOVER_SLOTS = 2;
export const MAX_CARRYOVER_SLOTS = 4;

export interface GearSpecialSkillSpec {
  readonly id: string;
  readonly name: string;
  readonly exclusiveToGear?: string;
  readonly exclusiveToGeneral?: string;
  readonly description: string;
  readonly isExclusive: boolean;
}

export interface GearEffectSpec {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly statBonusSummary: string;
}

/** 전용 특기 3종 (연마로 교체 불가) */
export const EXCLUSIVE_GEAR_SKILLS: ReadonlyArray<GearSpecialSkillSpec> = [
  {
    id: "EX_BANSEOK",
    name: "반석",
    exclusiveToGear: "황금중갑",
    description: "전투 첫 2턴 동안 통솔 +35 증가 (연마 교체 불가)",
    isExclusive: true,
  },
  {
    id: "EX_MUSEONG",
    name: "무성",
    exclusiveToGear: "청룡언월도",
    exclusiveToGeneral: "관우",
    description: "1턴 고유전법 발동률 +8% 및 침묵 면역 (관우 전용 · 연마 불가)",
    isExclusive: true,
  },
  {
    id: "EX_PUNGUN",
    name: "풍운",
    exclusiveToGear: "공작털 부채",
    exclusiveToGeneral: "주유",
    description: "전투 중 묘책(책략 치명) 확률 +10% (주유 전용 · 연마 불가)",
    isExclusive: true,
  },
];

/** 공식 일반 장비 특기 15종 */
export const GENERAL_GEAR_SKILLS: ReadonlyArray<GearSpecialSkillSpec> = [
  { id: "SK_CHAEKJEONG", name: "책정", description: "책략 피해 +5%", isExclusive: false },
  { id: "SK_SINWI", name: "신위", description: "병기 피해 +5%", isExclusive: false },
  { id: "SK_PAEGI", name: "패기", description: "첫 2턴 무력 +18", isExclusive: false },
  { id: "SK_SINGUNG", name: "신궁", description: "궁병 통솔 시 사거리·평타 피해 +6%", isExclusive: false },
  { id: "SK_MUHYEONG", name: "무형", description: "첫 턴 피신 +8%", isExclusive: false },
  { id: "SK_GEUKBOK", name: "극복", description: "제어 해제 시 병력 소량 회복", isExclusive: false },
  { id: "SK_SEONBANG", name: "선방", description: "선공 +15 (행동 순서 선점)", isExclusive: false },
  { id: "SK_HOWI", name: "호위", description: "아군 주장이 받는 피해 6% 대신 흡수", isExclusive: false },
  { id: "SK_UIJI", name: "의지", description: "병력 50% 미만 시 받는 피해 -8%", isExclusive: false },
  { id: "SK_MUOE", name: "무외", description: "공포·침묵 저항 +10%", isExclusive: false },
  { id: "SK_JIHYE", name: "지혜", description: "첫 2턴 지력 +18", isExclusive: false },
  { id: "SK_CHIMCHAK", name: "침착", description: "받는 책략 피해 -6%", isExclusive: false },
  { id: "SK_JIWON", name: "지원", description: "치유 효과 +8%", isExclusive: false },
  { id: "SK_GWESUL", name: "궤술", description: "디버프 부여 확률 +5%", isExclusive: false },
  { id: "SK_BIGONG", name: "비공", description: "공성 파괴력 +12%", isExclusive: false },
];

/** 공식 장비 이펙트 19종 */
export const GEAR_EFFECTS: ReadonlyArray<GearEffectSpec> = [
  { id: "EF_YEONMA", name: "연마", description: "병기 피해 +3%", statBonusSummary: "병기 +3%" },
  { id: "EF_DANHONG", name: "단홍", description: "관통·간파 +2%", statBonusSummary: "관통/간파 +2%" },
  { id: "EF_SINBONG", name: "신봉", description: "평타 피해 +5%", statBonusSummary: "평타 +5%" },
  { id: "EF_GYEOLDAN", name: "결단", description: "액티브 전법 피해 +3%", statBonusSummary: "액티브 +3%" },
  { id: "EF_GUNGJI", name: "궁지", description: "추격 전법 피해 +3%", statBonusSummary: "추격 +3%" },
  { id: "EF_YUHAP", name: "유합", description: "치유 효과 +4%", statBonusSummary: "치유 +4%" },
  { id: "EF_GYEONGAP", name: "견갑", description: "받는 병기 피해 -3%", statBonusSummary: "병기피감 -3%" },
  { id: "EF_CHEOLBYEOK", name: "철벽", description: "받는 모든 피해 -2%", statBonusSummary: "피감 -2%" },
  { id: "EF_HAMRAK", name: "함락", description: "성지 수비군 상대 피해 +7%", statBonusSummary: "성지수비 +7%" },
  { id: "EF_PARO", name: "파로", description: "토지 수비군 상대 피해 +7%", statBonusSummary: "토지수비 +7%" },
  { id: "EF_SINSOK", name: "신속", description: "선공 +6", statBonusSummary: "선공 +6" },
  { id: "EF_GYEONIN", name: "견인", description: "통솔 +8", statBonusSummary: "통솔 +8" },
  { id: "EF_GIJI", name: "기지", description: "지력 +8", statBonusSummary: "지력 +8" },
  { id: "EF_GANGRYEOK", name: "강력", description: "무력 +8", statBonusSummary: "무력 +8" },
  { id: "EF_CHIMCHAK_EF", name: "수심", description: "받는 책략 피해 -3%", statBonusSummary: "책략피감 -3%" },
  { id: "EF_EUNGWON", name: "응원", description: "받는 치유량 +4%", statBonusSummary: "피치유 +4%" },
  { id: "EF_GYEOKNO", name: "격노", description: "회심(병기 치명) +2%", statBonusSummary: "회심 +2%" },
  { id: "EF_TONGCHAL", name: "통찰", description: "묘책(책략 치명) +2%", statBonusSummary: "묘책 +2%" },
  { id: "EF_BUNJEON", name: "분전", description: "반격 피해 +5%", statBonusSummary: "반격 +5%" },
];

export interface ForgedGearItem {
  readonly id: string;
  readonly name: string;
  readonly slot: CheongyeolGearSlot;
  readonly rarity: CheongyeolGearRarity;
  readonly baseStatLabel: string;
  readonly baseStatValue: number;
  readonly specialSkill: GearSpecialSkillSpec | null;
  readonly effect: GearEffectSpec | null;
  readonly isCarryover: boolean;
}

export interface HorseAppraisalOdds {
  readonly masterLevel: number;
  readonly rarePct: number;
  readonly epicPct: number;
  readonly legendaryPct: number;
}

/** 공식 상마사 1~10급 확률표 (상마령 1개 소모) */
export const HORSE_MASTER_ODDS_TABLE: ReadonlyArray<HorseAppraisalOdds> = [
  { masterLevel: 1, rarePct: 80, epicPct: 20, legendaryPct: 0 },
  { masterLevel: 2, rarePct: 70, epicPct: 26, legendaryPct: 4 },
  { masterLevel: 3, rarePct: 60, epicPct: 32, legendaryPct: 8 },
  { masterLevel: 4, rarePct: 50, epicPct: 38, legendaryPct: 12 },
  { masterLevel: 5, rarePct: 40, epicPct: 45, legendaryPct: 15 },
  { masterLevel: 6, rarePct: 30, epicPct: 52, legendaryPct: 18 },
  { masterLevel: 7, rarePct: 20, epicPct: 60, legendaryPct: 20 },
  { masterLevel: 8, rarePct: 10, epicPct: 68, legendaryPct: 22 },
  { masterLevel: 9, rarePct: 5, epicPct: 71, legendaryPct: 24 },
  { masterLevel: 10, rarePct: 0, epicPct: 74, legendaryPct: 26 },
];

export function getHorseMasterOdds(masterLevel: number): HorseAppraisalOdds {
  const clamped = Math.max(1, Math.min(10, Math.round(masterLevel)));
  return HORSE_MASTER_ODDS_TABLE[clamped - 1] ?? HORSE_MASTER_ODDS_TABLE[0]!;
}

function deterministicHash(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/** 장비 장착 가능 여부 (무장 Lv.15 이상) */
export function canEquipGearAtLevel(generalLevel: number): boolean {
  return generalLevel >= EQUIPMENT_UNLOCK_LEVEL;
}

/**
 * 제련 (철영사 소모): 전설/절세 장비의 기본 속성 수치 재굴림
 * - 시즌 이월 장비는 제련 불가
 */
export function refineGearBaseStat(params: {
  readonly item: ForgedGearItem;
  readonly ironSandCount: number;
  readonly seed: string;
}):
  | { readonly ok: true; readonly updated: ForgedGearItem; readonly ironSandLeft: number }
  | { readonly ok: false; readonly reason: string } {
  if (params.item.isCarryover) {
    return { ok: false, reason: "시즌 이월 장비는 제련할 수 없습니다." };
  }
  if (params.item.rarity !== "LEGENDARY" && params.item.rarity !== "PEERLESS") {
    return { ok: false, reason: "전설 또는 절세 등급 장비만 제련할 수 있습니다." };
  }
  if (params.ironSandCount < 1) {
    return { ok: false, reason: "철영사가 부족합니다." };
  }
  const h = deterministicHash(`refine:${params.item.id}:${params.seed}`);
  const minVal = params.item.rarity === "PEERLESS" ? 18 : 12;
  const span = params.item.rarity === "PEERLESS" ? 15 : 13;
  const nextVal = minVal + (h % span);
  return {
    ok: true,
    updated: { ...params.item, baseStatValue: nextVal },
    ironSandLeft: params.ironSandCount - 1,
  };
}

/**
 * 공식 카페 #1189 연속 제련 (자동 유지 / 포기):
 * - 최대 maxRolls회까지 철영사를 소모하며 기본 속성이 현재보다 높을 때만 자동 유지, 낮으면 자동 포기
 * - 목표 수치(targetMinValue) 도달 시 조기 종료
 */
export function continuousRefineGear(params: {
  readonly item: ForgedGearItem;
  readonly ironSandCount: number;
  readonly maxRolls?: number;
  readonly targetMinValue?: number;
  readonly seed: string;
}):
  | {
      readonly ok: true;
      readonly updated: ForgedGearItem;
      readonly ironSandLeft: number;
      readonly rollsUsed: number;
      readonly keptCount: number;
      readonly discardedCount: number;
      readonly reachedTarget: boolean;
    }
  | { readonly ok: false; readonly reason: string } {
  if (params.item.isCarryover) {
    return { ok: false, reason: "시즌 이월 장비는 연속 제련할 수 없습니다." };
  }
  const limit = Math.max(1, Math.min(params.maxRolls ?? 5, params.ironSandCount));
  if (params.ironSandCount < 1) {
    return { ok: false, reason: "철영사가 부족합니다." };
  }

  let bestItem = params.item;
  let sandLeft = params.ironSandCount;
  let rollsUsed = 0;
  let keptCount = 0;
  let discardedCount = 0;
  const targetVal = params.targetMinValue ?? Number.POSITIVE_INFINITY;

  for (let i = 0; i < limit; i += 1) {
    const step = refineGearBaseStat({
      item: bestItem,
      ironSandCount: sandLeft,
      seed: `${params.seed}:cont:${i}`,
    });
    if (!step.ok) break;
    rollsUsed += 1;
    sandLeft = step.ironSandLeft;
    if (step.updated.baseStatValue > bestItem.baseStatValue) {
      bestItem = step.updated;
      keptCount += 1;
    } else {
      discardedCount += 1;
    }
    if (bestItem.baseStatValue >= targetVal) {
      break;
    }
  }

  return {
    ok: true,
    updated: bestItem,
    ironSandLeft: sandLeft,
    rollsUsed,
    keptCount,
    discardedCount,
    reachedTarget: bestItem.baseStatValue >= targetVal,
  };
}

/**
 * 연마 (연마석 소모): 전설/절세 장비의 일반 특기·이펙트 교체
 * - 전용 특기(반석/무성/풍운)는 교체 불가, 시즌 이월 장비는 연마 불가
 */
export function polishGearTraits(params: {
  readonly item: ForgedGearItem;
  readonly polishStoneCount: number;
  readonly seed: string;
}):
  | { readonly ok: true; readonly updated: ForgedGearItem; readonly polishStoneLeft: number }
  | { readonly ok: false; readonly reason: string } {
  if (params.item.isCarryover) {
    return { ok: false, reason: "시즌 이월 장비는 연마할 수 없습니다." };
  }
  if (params.item.rarity !== "LEGENDARY" && params.item.rarity !== "PEERLESS") {
    return { ok: false, reason: "전설 또는 절세 등급 장비만 연마할 수 있습니다." };
  }
  if (params.polishStoneCount < 1) {
    return { ok: false, reason: "연마석이 부족합니다." };
  }
  const h = deterministicHash(`polish:${params.item.id}:${params.seed}`);
  const nextSkill =
    params.item.specialSkill?.isExclusive
      ? params.item.specialSkill
      : GENERAL_GEAR_SKILLS[h % GENERAL_GEAR_SKILLS.length]!;
  const nextEffect = GEAR_EFFECTS[(h >> 4) % GEAR_EFFECTS.length]!;

  return {
    ok: true,
    updated: {
      ...params.item,
      specialSkill: nextSkill,
      effect: nextEffect,
    },
    polishStoneLeft: params.polishStoneCount - 1,
  };
}

const HORSE_NAMES_BY_RARITY: Record<"RARE" | "EPIC" | "LEGENDARY", ReadonlyArray<string>> = {
  RARE: ["하남 준마", "서량 조랑말", "형주 군마"],
  EPIC: ["오추마", "백학마", "조황비전"],
  LEGENDARY: ["적토마", "적로", "절영"],
};

/** 상마 (상마령 1개 소모, 상마사 1~10급 확률표 적용) */
export function appraiseHorse(params: {
  readonly masterLevel: number;
  readonly horseTokenCount: number;
  readonly seed: string;
}):
  | { readonly ok: true; readonly horse: ForgedGearItem; readonly horseTokenLeft: number }
  | { readonly ok: false; readonly reason: string } {
  if (params.horseTokenCount < 1) {
    return { ok: false, reason: "상마령이 부족합니다." };
  }
  const odds = getHorseMasterOdds(params.masterLevel);
  const h = deterministicHash(`horse:${params.masterLevel}:${params.seed}`);
  const roll = h % 100;
  let rarity: "RARE" | "EPIC" | "LEGENDARY" = "RARE";
  if (roll < odds.legendaryPct) {
    rarity = "LEGENDARY";
  } else if (roll < odds.legendaryPct + odds.epicPct) {
    rarity = "EPIC";
  }
  const names = HORSE_NAMES_BY_RARITY[rarity];
  const name = names[(h >> 3) % names.length]!;
  const skill =
    rarity === "LEGENDARY" ? GENERAL_GEAR_SKILLS[(h >> 5) % GENERAL_GEAR_SKILLS.length]! : null;
  const effect =
    rarity !== "RARE" ? GEAR_EFFECTS[(h >> 7) % GEAR_EFFECTS.length]! : null;
  const baseStatValue = rarity === "LEGENDARY" ? 16 + (h % 9) : rarity === "EPIC" ? 10 + (h % 6) : 5 + (h % 5);

  return {
    ok: true,
    horse: {
      id: `horse-${h.toString(36)}`,
      name,
      slot: "HORSE",
      rarity,
      baseStatLabel: "선공",
      baseStatValue,
      specialSkill: skill,
      effect,
      isCarryover: false,
    },
    horseTokenLeft: params.horseTokenCount - 1,
  };
}

/** 말 번식 (영웅 또는 전설 탈것 2마리 소모 → 새 탈것 1마리 생성) */
export function breedHorses(params: {
  readonly parentA: ForgedGearItem;
  readonly parentB: ForgedGearItem;
  readonly seed: string;
}):
  | { readonly ok: true; readonly offspring: ForgedGearItem }
  | { readonly ok: false; readonly reason: string } {
  const validRarities: ReadonlyArray<CheongyeolGearRarity> = ["EPIC", "LEGENDARY", "PEERLESS"];
  if (params.parentA.slot !== "HORSE" || params.parentB.slot !== "HORSE") {
    return { ok: false, reason: "탈것(말)만 번식할 수 있습니다." };
  }
  if (!validRarities.includes(params.parentA.rarity) || !validRarities.includes(params.parentB.rarity)) {
    return { ok: false, reason: "영웅 또는 전설 등급 탈것 2마리가 필요합니다." };
  }
  const h = deterministicHash(`breed:${params.parentA.id}:${params.parentB.id}:${params.seed}`);
  const bothLegendary =
    (params.parentA.rarity === "LEGENDARY" || params.parentA.rarity === "PEERLESS") &&
    (params.parentB.rarity === "LEGENDARY" || params.parentB.rarity === "PEERLESS");
  const legendaryChance = bothLegendary ? 45 : 25;
  const rarity: "EPIC" | "LEGENDARY" = h % 100 < legendaryChance ? "LEGENDARY" : "EPIC";
  const names = HORSE_NAMES_BY_RARITY[rarity];
  return {
    ok: true,
    offspring: {
      id: `horse-bred-${h.toString(36)}`,
      name: `${names[(h >> 2) % names.length]!} (번식)`,
      slot: "HORSE",
      rarity,
      baseStatLabel: "선공",
      baseStatValue: rarity === "LEGENDARY" ? 18 + (h % 8) : 12 + (h % 6),
      specialSkill: rarity === "LEGENDARY" ? GENERAL_GEAR_SKILLS[(h >> 4) % GENERAL_GEAR_SKILLS.length]! : null,
      effect: GEAR_EFFECTS[(h >> 6) % GEAR_EFFECTS.length]!,
      isCarryover: false,
    },
  };
}

export function getCarryoverWarehouseCapacity(hasWorldTourBonus: boolean): number {
  return hasWorldTourBonus ? MAX_CARRYOVER_SLOTS : BASE_CARRYOVER_SLOTS;
}

export interface RoleGearMountPreset {
  readonly id: string;
  readonly roleLabel: string;
  readonly exampleGenerals: string;
  readonly recommendedStats: string;
  readonly gearTraits: string;
  readonly mountTraits: string;
  readonly shareNote: string;
}

/**
 * #5281 공식 카페 W2 역할군별 장비·탈것(군마) 추천 세팅 & 과도기 장비 공유 가이드
 */
export const ROLE_GEAR_MOUNT_PRESETS: ReadonlyArray<RoleGearMountPreset> = [
  {
    id: "speed-chase-dps",
    roleLabel: "병기 속공 메인 딜러",
    exampleGenerals: "여포 · 마운록 (추격 조합)",
    recommendedStats: "무력 + 선공 (속도 최우선)",
    gearTraits: "신위/선방 + 궁지/연마/단홍",
    mountTraits: "천운/질주 + 투영/신속",
    shareNote: "추격 덱 선공 1순위 세팅",
  },
  {
    id: "strategy-dps",
    roleLabel: "책략형 메인 딜러",
    exampleGenerals: "왕이 · 사마의 · 육손",
    recommendedStats: "지력 + 선공/통솔",
    gearTraits: "선방 + 영광/결단/궁지",
    mountTraits: "천운 + 투영/분쇄",
    shareNote: "지력 극대화 + 생존 보강",
  },
  {
    id: "physical-dps",
    roleLabel: "물리 주력 딜러",
    exampleGenerals: "위연 · 축융부인",
    recommendedStats: "무력 + 통솔/선공",
    gearTraits: "신위/선방 + 연마/단홍",
    mountTraits: "천운 + 투영/분쇄",
    shareNote: "고순·조인 [무력+통솔] 장비 공유 가능",
  },
  {
    id: "front-support",
    roleLabel: "전열 서포터",
    exampleGenerals: "맹획 · 황보숭",
    recommendedStats: "통솔 + 선공",
    gearTraits: "선방 + 철벽",
    mountTraits: "질주/군림/만상 + 신속/민첩/총명",
    shareNote: "맹획 ↔ 황보숭 장비 무손실 돌려쓰기",
  },
  {
    id: "intel-support",
    roleLabel: "지력 보조 서포터",
    exampleGenerals: "SP제갈량 · 원술",
    recommendedStats: "지력 + 통솔",
    gearTraits: "선방 + 철벽",
    mountTraits: "군림/만상 + 민첩/총명",
    shareNote: "SP제갈량 ↔ 원술 장비 무손실 돌려쓰기",
  },
] as const;
