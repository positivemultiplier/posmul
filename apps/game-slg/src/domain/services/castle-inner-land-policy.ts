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

export interface InnerLandPlotSpec {
  readonly id: InnerLandPlotId;
  readonly name: string;
  readonly shortName: string;
  readonly resourceType: InnerLandResourceType;
  readonly resourceLabel: string;
  readonly icon: string;
  readonly panoramaX: number;
  readonly panoramaY: number;
  readonly maxLevel: number;
}

export interface InnerLandGarrisonSpec {
  readonly targetLevel: number;
  readonly defenderName: string;
  readonly troopType: TroopType;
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

/**
 * 삼국지: 천하결전(三國：謀定天下) 내성 개간지 레퍼런스 기반 8필지(4자원 × 2필지)
 * - 성 안 공터라 행군 시간 0초 · 길작 불필요 · 외부 약탈 불가
 * - 부대 출정 → v3 전투로 수비군 격파 시 레벨업 + 시간당 생산량 영구 증가 + 출전 무장 EXP 성장
 */
export const CASTLE_INNER_LAND_PLOTS: ReadonlyArray<InnerLandPlotSpec> = [
  {
    id: "food_1",
    name: "성내 둔전 I",
    shortName: "둔전 I",
    resourceType: "FOOD",
    resourceLabel: "식량",
    icon: "🌾",
    panoramaX: 62,
    panoramaY: 16,
    maxLevel: MAX_INNER_LAND_LEVEL,
  },
  {
    id: "food_2",
    name: "성내 둔전 II",
    shortName: "둔전 II",
    resourceType: "FOOD",
    resourceLabel: "식량",
    icon: "🌾",
    panoramaX: 70,
    panoramaY: 20,
    maxLevel: MAX_INNER_LAND_LEVEL,
  },
  {
    id: "wood_1",
    name: "성내 벌목장 I",
    shortName: "벌목 I",
    resourceType: "WOOD",
    resourceLabel: "목재",
    icon: "🪵",
    panoramaX: 68,
    panoramaY: 30,
    maxLevel: MAX_INNER_LAND_LEVEL,
  },
  {
    id: "wood_2",
    name: "성내 벌목장 II",
    shortName: "벌목 II",
    resourceType: "WOOD",
    resourceLabel: "목재",
    icon: "🪵",
    panoramaX: 76,
    panoramaY: 33,
    maxLevel: MAX_INNER_LAND_LEVEL,
  },
  {
    id: "stone_1",
    name: "성내 채석장 I",
    shortName: "채석 I",
    resourceType: "STONE",
    resourceLabel: "석재",
    icon: "🪨",
    panoramaX: 52,
    panoramaY: 56,
    maxLevel: MAX_INNER_LAND_LEVEL,
  },
  {
    id: "stone_2",
    name: "성내 채석장 II",
    shortName: "채석 II",
    resourceType: "STONE",
    resourceLabel: "석재",
    icon: "🪨",
    panoramaX: 60,
    panoramaY: 59,
    maxLevel: MAX_INNER_LAND_LEVEL,
  },
  {
    id: "iron_1",
    name: "성내 철광산 I",
    shortName: "철광 I",
    resourceType: "IRON",
    resourceLabel: "철광",
    icon: "⛏",
    panoramaX: 58,
    panoramaY: 70,
    maxLevel: MAX_INNER_LAND_LEVEL,
  },
  {
    id: "iron_2",
    name: "성내 철광산 II",
    shortName: "철광 II",
    resourceType: "IRON",
    resourceLabel: "철광",
    icon: "⛏",
    panoramaX: 66,
    panoramaY: 72,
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

export function getInnerLandPlotSpec(plotId: InnerLandPlotId): InnerLandPlotSpec {
  return CASTLE_INNER_LAND_PLOTS.find((p) => p.id === plotId) ?? CASTLE_INNER_LAND_PLOTS[0]!;
}

export function getInnerLandHourlyProduction(level: number): number {
  const clamped = Math.max(0, Math.min(MAX_INNER_LAND_LEVEL, Math.floor(level)));
  return HOURLY_PRODUCTION_BY_LV[clamped] ?? 0;
}

export function getInnerLandGarrisonSpec(
  plot: InnerLandPlotSpec,
  targetLevel: number
): InnerLandGarrisonSpec {
  const lv = Math.max(1, Math.min(MAX_INNER_LAND_LEVEL, Math.floor(targetLevel)));
  const plotIndex = CASTLE_INNER_LAND_PLOTS.findIndex((p) => p.id === plot.id);
  const troopType = TROOP_CYCLE[(Math.max(0, plotIndex) + lv) % TROOP_CYCLE.length]!;
  const troops = TROOPS_BY_LV[lv] ?? 900;
  const winExp = WIN_EXP_BY_LV[lv] ?? 360;
  return {
    targetLevel: lv,
    defenderName: `내성 Lv.${lv} ${GARRISON_TITLES_BY_LV[lv] ?? "수비대"}`,
    troopType,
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

export function computeInnerLandTotalHourlyRates(
  levels?: Partial<CastleInnerLandLevels> | null
): { readonly food: number; readonly wood: number; readonly stone: number; readonly iron: number } {
  const norm = normalizeInnerLandLevels(levels);
  let food = 0;
  let wood = 0;
  let stone = 0;
  let iron = 0;
  for (const plot of CASTLE_INNER_LAND_PLOTS) {
    const prod = getInnerLandHourlyProduction(norm[plot.id]);
    if (plot.resourceType === "FOOD") food += prod;
    else if (plot.resourceType === "WOOD") wood += prod;
    else if (plot.resourceType === "STONE") stone += prod;
    else iron += prod;
  }
  return { food, wood, stone, iron };
}
