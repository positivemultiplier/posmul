/**
 * 4대 자원(식량·목재·철·석재) + 금화 불변 값 객체 및 내정/징병 비용 공식
 */
export type BuildingKey =
  | "hall"
  | "farm"
  | "lumber"
  | "iron_mine"
  | "quarry"
  | "warehouse"
  | "barracks"
  | "wall";

export interface ResourceValues {
  readonly food: number;
  readonly wood: number;
  readonly iron: number;
  readonly stone: number;
  readonly gold: number;
}

export const BUILDING_METADATA: Record<
  BuildingKey,
  { readonly label: string; readonly description: string; readonly maxLevel: number }
> = {
  hall: { label: "군왕전 (관청)", description: "영토 상한 +5 및 시간당 금화 +120", maxLevel: 10 },
  farm: { label: "농장", description: "시간당 식량 생산량 +180", maxLevel: 10 },
  lumber: { label: "벌목장", description: "시간당 목재 생산량 +180", maxLevel: 10 },
  iron_mine: { label: "철광산", description: "시간당 철광 생산량 +180", maxLevel: 10 },
  quarry: { label: "채석장", description: "시간당 석재 생산량 +180", maxLevel: 10 },
  warehouse: { label: "창고", description: "4대 자원 보관 상한 +15,000", maxLevel: 10 },
  barracks: {
    label: "병영",
    description: "무장당 병력 상한 +250 (Lv.20 최대 +5,000) · 예비병 최대 보유량 +1,500",
    maxLevel: 20,
  },
  wall: { label: "성벽", description: "주성 방어력 및 수비 효율 강화", maxLevel: 10 },
};

export class ResourceBundle implements ResourceValues {
  constructor(
    public readonly food: number,
    public readonly wood: number,
    public readonly iron: number,
    public readonly stone: number,
    public readonly gold: number
  ) {}

  static zero(): ResourceBundle {
    return new ResourceBundle(0, 0, 0, 0, 0);
  }

  static from(v: ResourceValues): ResourceBundle {
    return new ResourceBundle(v.food, v.wood, v.iron, v.stone, v.gold);
  }

  canAfford(cost: ResourceValues): boolean {
    return (
      this.food >= cost.food &&
      this.wood >= cost.wood &&
      this.iron >= cost.iron &&
      this.stone >= cost.stone &&
      this.gold >= cost.gold
    );
  }

  add(delta: ResourceValues, storageCap?: number): ResourceBundle {
    // C-10: 기존 보유량이 이미 상한을 초과(예: 목재 56,330 / 상한 50,000)한 상태에서는
    // 기존 초과분을 깎지 않고 그대로 보존하되, 추가 획득·생산분만 0으로 차단한다!
    const capAdd = (current: number, inc: number) => {
      if (storageCap === undefined) return current + inc;
      if (inc <= 0) return Math.max(0, current + inc);
      if (current >= storageCap) return current;
      return Math.min(storageCap, current + inc);
    };
    return new ResourceBundle(
      capAdd(this.food, delta.food),
      capAdd(this.wood, delta.wood),
      capAdd(this.iron, delta.iron),
      capAdd(this.stone, delta.stone),
      this.gold + delta.gold
    );
  }

  subtract(cost: ResourceValues): ResourceBundle {
    if (!this.canAfford(cost)) {
      throw new Error("INSUFFICIENT_RESOURCES");
    }
    return new ResourceBundle(
      this.food - cost.food,
      this.wood - cost.wood,
      this.iron - cost.iron,
      this.stone - cost.stone,
      this.gold - cost.gold
    );
  }
}

/** 건물 레벨업 비용 산출 공식 (Lv.1 → Lv.10 점진 상승) */
export function getBuildingUpgradeCost(buildingKey: BuildingKey, currentLevel: number): ResourceBundle {
  const nextLv = Math.max(1, currentLevel + 1);
  const scale = Math.pow(1.45, nextLv - 2);
  const isHall = buildingKey === "hall";
  const baseWood = isHall ? 900 : 450;
  const baseIron = isHall ? 700 : 350;
  const baseStone = isHall ? 1000 : 450;
  const baseFood = isHall ? 500 : 250;
  const baseGold = isHall ? 250 : 80;

  return new ResourceBundle(
    Math.round(baseFood * scale),
    Math.round(baseWood * scale),
    Math.round(baseIron * scale),
    Math.round(baseStone * scale),
    Math.round(baseGold * scale)
  );
}

/** 징병 비용 산출 공식 (병사 1명당 식량 2, 목재 1, 철 1) */
export function getRecruitTroopsCost(troopsCount: number): ResourceBundle {
  const count = Math.max(0, Math.floor(troopsCount));
  return new ResourceBundle(count * 2, count * 1, count * 1, 0, 0);
}
