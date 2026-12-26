import type { TroopType } from "../value-objects/troop-type";

export type InnerLandResourceType = "FOOD" | "WOOD" | "STONE" | "IRON";

export type InnerLandPlotId =
  | "food_1"
  | "food_2"
  | "wood_1"
  | "wood_2"
  | "stone_1"
  | "stone_2"
  | "iron_1"
  | "iron_2";

export type CastleInnerLandLevels = Readonly<Record<InnerLandPlotId, number>>;
export type CastleInnerLandTypes = Readonly<Record<InnerLandPlotId, InnerLandResourceType>>;

export interface InnerLandPlotSpec {
  readonly id: InnerLandPlotId;
  readonly slotIndex: "I" | "II";
  readonly name: string;
  readonly shortName: string;
  readonly resourceType: InnerLandResourceType;
  readonly resourceLabel: string;
  readonly icon: string;
  /** 신규 16:9 천하결전식 내성 파노라마(castle-interior.jpg?v=4) 실좌표(%) */
  readonly panoramaX: number;
  readonly panoramaY: number;
  readonly maxLevel: number;
}

export type InnerLandDifficultyTier = "EASY" | "NORMAL" | "HARD";

export interface InnerLandGarrisonSpec {
  readonly targetLevel: number;
  readonly defenderName: string;
  readonly troopType: TroopType;
  readonly counterTroop: TroopType;
  readonly difficulty: InnerLandDifficultyTier;
  readonly difficultyLabel: string;
  readonly powerModifier: number;
  readonly tacticalTip: string;
  readonly troops: number;
  readonly garrisonPower: number;
  readonly staminaCost: number;
  readonly winExp: number;
  readonly loseExp: number;
  readonly instantLoot: number;
  readonly hourlyProduction: number;
}

export const MAX_INNER_LAND_LEVEL = 6;
export const MAX_DAILY_INNER_LAND_TUNTIAN = 5;
export const INNER_LAND_CONVERT_GOLD_COST = 50;

export const DEFAULT_INNER_LAND_LEVELS: CastleInnerLandLevels = {
  food_1: 0,
  food_2: 0,
  wood_1: 0,
  wood_2: 0,
  stone_1: 0,
  stone_2: 0,
  iron_1: 0,
  iron_2: 0,
};

export const DEFAULT_INNER_LAND_TYPES: CastleInnerLandTypes = {
  food_1: "FOOD",
  food_2: "FOOD",
  wood_1: "WOOD",
  wood_2: "WOOD",
  stone_1: "STONE",
  stone_2: "STONE",
  iron_1: "IRON",
  iron_2: "IRON",
};

export const INNER_LAND_RESOURCE_META: Readonly<
  Record<
    InnerLandResourceType,
    {
      readonly label: string;
      readonly icon: string;
      readonly plotName: string;
      readonly shortName: string;
    }
  >
> = {
  FOOD: { label: "식량", icon: "🌾", plotName: "성내 둔전", shortName: "둔전" },
  WOOD: { label: "목재", icon: "🪵", plotName: "성내 벌목장", shortName: "벌목" },
  STONE: { label: "석재", icon: "🪨", plotName: "성내 채석장", shortName: "채석" },
  IRON: { label: "철광", icon: "⛏", plotName: "성내 철광산", shortName: "철광" },
};

/**
 * 삼국지: 천하결전(三國：謀定天下) 내성 개간지 레퍼런스 기반 8필지(4자원 × 2필지)
 * - 신규 16:9 내성 파노라마 이미지(castle-interior.jpg?v=4) 실좌표에 정확히 매핑
 * - 개간 완료(Lv.1+) 후에는 자원 변환(예: 목재 → 식량)으로 레벨 유지한 채 산출 자원 교체 가능
 */
export const CASTLE_INNER_LAND_PLOTS: ReadonlyArray<InnerLandPlotSpec> = [
  {
    id: "food_1",
    slotIndex: "I",
    name: "성내 둔전 I",
    shortName: "둔전 I",
    resourceType: "FOOD",
    resourceLabel: "식량",
    icon: "🌾",
    panoramaX: 64,
    panoramaY: 44,
    maxLevel: MAX_INNER_LAND_LEVEL,
  },
  {
    id: "food_2",
    slotIndex: "II",
    name: "성내 둔전 II",
    shortName: "둔전 II",
    resourceType: "FOOD",
    resourceLabel: "식량",
    icon: "🌾",
    panoramaX: 74,
    panoramaY: 55,
    maxLevel: MAX_INNER_LAND_LEVEL,
  },
  {
    id: "wood_1",
    slotIndex: "I",
    name: "성내 벌목장 I",
    shortName: "벌목 I",
    resourceType: "WOOD",
    resourceLabel: "목재",
    icon: "🪵",
    panoramaX: 47,
    panoramaY: 52,
    maxLevel: MAX_INNER_LAND_LEVEL,
  },
  {
    id: "wood_2",
    slotIndex: "II",
    name: "성내 벌목장 II",
    shortName: "벌목 II",
    resourceType: "WOOD",
    resourceLabel: "목재",
    icon: "🪵",
    panoramaX: 54,
    panoramaY: 58,
    maxLevel: MAX_INNER_LAND_LEVEL,
  },
  {
    id: "stone_1",
    slotIndex: "I",
    name: "성내 채석장 I",
    shortName: "채석 I",
    resourceType: "STONE",
    resourceLabel: "석재",
    icon: "🪨",
    panoramaX: 57,
    panoramaY: 70,
    maxLevel: MAX_INNER_LAND_LEVEL,
  },
  {
    id: "stone_2",
    slotIndex: "II",
    name: "성내 채석장 II",
    shortName: "채석 II",
    resourceType: "STONE",
    resourceLabel: "석재",
    icon: "🪨",
    panoramaX: 65,
    panoramaY: 73,
    maxLevel: MAX_INNER_LAND_LEVEL,
  },
  {
    id: "iron_1",
    slotIndex: "I",
    name: "성내 철광산 I",
    shortName: "철광 I",
    resourceType: "IRON",
    resourceLabel: "철광",
    icon: "⛏",
    panoramaX: 88,
    panoramaY: 36,
    maxLevel: MAX_INNER_LAND_LEVEL,
  },
  {
    id: "iron_2",
    slotIndex: "II",
    name: "성내 철광산 II",
    shortName: "철광 II",
    resourceType: "IRON",
    resourceLabel: "철광",
    icon: "⛏",
    panoramaX: 93,
    panoramaY: 45,
    maxLevel: MAX_INNER_LAND_LEVEL,
  },
];

const HOURLY_PRODUCTION_BY_LV: ReadonlyArray<number> = [0, 120, 260, 480, 820, 1300, 2000];
const TROOPS_BY_LV: ReadonlyArray<number> = [0, 300, 550, 900, 1400, 2100, 3000];
const STAMINA_BY_LV: ReadonlyArray<number> = [0, 10, 12, 15, 15, 18, 20];
const WIN_EXP_BY_LV: ReadonlyArray<number> = [0, 220, 360, 540, 780, 1120, 1600];
const INSTANT_LOOT_BY_LV: ReadonlyArray<number> = [0, 400, 750, 1250, 2000, 3100, 4600];

const GARRISON_TITLES_BY_LV: ReadonlyArray<string> = [
  "",
  "황건 잔당",
  "둔전 수비대",
  "정예 개간수비",
  "교위 친위대",
  "도위 정예군",
  "중랑장 근위대",
];

const TROOP_CYCLE: ReadonlyArray<TroopType> = ["CAVALRY", "SPEAR", "ARCHER", "SHIELD"];

export function getInnerLandPlotSpec(
  plotId: InnerLandPlotId,
  types?: Partial<CastleInnerLandTypes> | null
): InnerLandPlotSpec {
  const base = CASTLE_INNER_LAND_PLOTS.find((p) => p.id === plotId) ?? CASTLE_INNER_LAND_PLOTS[0]!;
  if (!types) return base;
  const activeType = normalizeInnerLandTypes(types)[base.id];
  if (activeType === base.resourceType) return base;
  const meta = INNER_LAND_RESOURCE_META[activeType];
  return {
    ...base,
    resourceType: activeType,
    resourceLabel: meta.label,
    icon: meta.icon,
    name: `${meta.plotName} ${base.slotIndex}`,
    shortName: `${meta.shortName} ${base.slotIndex}`,
  };
}

export function getInnerLandHourlyProduction(level: number): number {
  const clamped = Math.max(0, Math.min(MAX_INNER_LAND_LEVEL, Math.floor(level)));
  return HOURLY_PRODUCTION_BY_LV[clamped] ?? 0;
}

const COUNTER_TROOP_MAP: Readonly<Record<TroopType, TroopType>> = {
  SHIELD: "CAVALRY",
  ARCHER: "SHIELD",
  SPEAR: "ARCHER",
  CAVALRY: "SPEAR",
  SIEGE: "CAVALRY",
};

const INNER_DIFFICULTY_PROFILES: ReadonlyArray<{
  readonly difficulty: InnerLandDifficultyTier;
  readonly label: string;
  readonly modifier: number;
  readonly suffix: string;
  readonly tip: string;
}> = [
  {
    difficulty: "EASY",
    label: "쉬움 · 개척 추천",
    modifier: 0.88,
    suffix: "경장 수비대",
    tip: "내성 동급 토지 중 수비 병력이 가장 적어 손실 최소화에 유리합니다.",
  },
  {
    difficulty: "NORMAL",
    label: "보통",
    modifier: 1.0,
    suffix: "정규 수비대",
    tip: "표준 내성 수비 편제입니다. 약점 병종으로 공략하면 무난히 돌파합니다.",
  },
  {
    difficulty: "HARD",
    label: "어려움 · 상성 주의",
    modifier: 1.15,
    suffix: "정예 친위대",
    tip: "수비 화력이 높아 약점 병종 상성 확보 후 도전하거나 쉬운 필지를 먼저 개간하세요.",
  },
];

export function getInnerLandGarrisonSpec(
  plot: InnerLandPlotSpec,
  targetLevel: number
): InnerLandGarrisonSpec {
  const lv = Math.max(1, Math.min(MAX_INNER_LAND_LEVEL, Math.floor(targetLevel)));
  const plotIndex = Math.max(0, CASTLE_INNER_LAND_PLOTS.findIndex((p) => p.id === plot.id));
  const troopType = TROOP_CYCLE[(plotIndex + lv) % TROOP_CYCLE.length]!;
  const counterTroop = COUNTER_TROOP_MAP[troopType] ?? "SPEAR";
  const diffProfile =
    INNER_DIFFICULTY_PROFILES[(plotIndex * 2 + lv) % INNER_DIFFICULTY_PROFILES.length] ??
    INNER_DIFFICULTY_PROFILES[1]!;
  const baseTroops = TROOPS_BY_LV[lv] ?? 900;
  const troops = Math.round(baseTroops * diffProfile.modifier);
  const winExp = WIN_EXP_BY_LV[lv] ?? 360;
  return {
    targetLevel: lv,
    defenderName: `내성 Lv.${lv} ${GARRISON_TITLES_BY_LV[lv] ?? "수비대"} · ${diffProfile.suffix}`,
    troopType,
    counterTroop,
    difficulty: diffProfile.difficulty,
    difficultyLabel: diffProfile.label,
    powerModifier: diffProfile.modifier,
    tacticalTip: diffProfile.tip,
    troops,
    garrisonPower: troops,
    staminaCost: STAMINA_BY_LV[lv] ?? 15,
    winExp,
    loseExp: Math.round(winExp * 0.45),
    instantLoot: INSTANT_LOOT_BY_LV[lv] ?? 750,
    hourlyProduction: getInnerLandHourlyProduction(lv),
  };
}

export function getInnerLandTuntianReward(plotLevel: number): {
  readonly resourceAmount: number;
  readonly generalExp: number;
} {
  const lv = Math.max(1, Math.min(MAX_INNER_LAND_LEVEL, Math.floor(plotLevel)));
  return {
    resourceAmount: lv * 650,
    generalExp: lv * 160,
  };
}

export function normalizeInnerLandLevels(
  raw?: Partial<Record<string, number>> | null
): CastleInnerLandLevels {
  const clamp = (v: unknown) => {
    const n = typeof v === "number" && Number.isFinite(v) ? Math.floor(v) : 0;
    return Math.max(0, Math.min(MAX_INNER_LAND_LEVEL, n));
  };
  return {
    food_1: clamp(raw?.food_1),
    food_2: clamp(raw?.food_2),
    wood_1: clamp(raw?.wood_1),
    wood_2: clamp(raw?.wood_2),
    stone_1: clamp(raw?.stone_1),
    stone_2: clamp(raw?.stone_2),
    iron_1: clamp(raw?.iron_1),
    iron_2: clamp(raw?.iron_2),
  };
}

function isInnerLandResourceType(v: unknown): v is InnerLandResourceType {
  return v === "FOOD" || v === "WOOD" || v === "STONE" || v === "IRON";
}

export function normalizeInnerLandTypes(
  raw?: Partial<Record<string, unknown>> | null
): CastleInnerLandTypes {
  const pick = (id: InnerLandPlotId): InnerLandResourceType => {
    const v = raw?.[id];
    return isInnerLandResourceType(v) ? v : DEFAULT_INNER_LAND_TYPES[id];
  };
  return {
    food_1: pick("food_1"),
    food_2: pick("food_2"),
    wood_1: pick("wood_1"),
    wood_2: pick("wood_2"),
    stone_1: pick("stone_1"),
    stone_2: pick("stone_2"),
    iron_1: pick("iron_1"),
    iron_2: pick("iron_2"),
  };
}

export function computeInnerLandTotalHourlyRates(
  levels?: Partial<CastleInnerLandLevels> | null,
  types?: Partial<CastleInnerLandTypes> | null
): { readonly food: number; readonly wood: number; readonly stone: number; readonly iron: number } {
  const norm = normalizeInnerLandLevels(levels);
  const normTypes = normalizeInnerLandTypes(types);
  let food = 0;
  let wood = 0;
  let stone = 0;
  let iron = 0;
  for (const plot of CASTLE_INNER_LAND_PLOTS) {
    const prod = getInnerLandHourlyProduction(norm[plot.id]);
    const resType = normTypes[plot.id];
    if (resType === "FOOD") food += prod;
    else if (resType === "WOOD") wood += prod;
    else if (resType === "STONE") stone += prod;
    else iron += prod;
  }
  return { food, wood, stone, iron };
}
