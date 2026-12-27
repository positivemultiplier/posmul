import type { PlayerEntity } from "../entities/game-models";
import type { BuildingKey } from "../value-objects/resource-bundle";

/**
 * B-6 · B-7 · B-8: 내성 핵심 건물 6종 정책 (군왕전 · 병영 · 연구소 · 성벽 · 창고 · 시장)
 * - 업그레이드 대기 시간은 90초 이하 상한 엄수 (15~69초)
 * - 대기 중에도 출진/편성/직업/동맹 등 다른 결정 가능
 * - 즉시완료는 유료 재화 없이 순수 목재·석재 자원 소비로만 가능
 */

export type CastleSixBuildingKey =
  | "hall"
  | "barracks"
  | "academy"
  | "wall"
  | "warehouse"
  | "market";

export interface CastleBuildingSpec {
  readonly key: CastleSixBuildingKey;
  /** 기존 서버 DB BuildingKey 매핑 (무파괴 호환) */
  readonly dbBuildingKey: BuildingKey;
  readonly name: string;
  readonly shortName: string;
  readonly roleSummary: string;
  readonly maxLevel: number;
  /** 내성 조감도 배치 좌표 (600x300 기준) */
  readonly mapX: number;
  readonly mapY: number;
}

export interface CastleUpgradeCost {
  readonly food: number;
  readonly wood: number;
  readonly iron: number;
  readonly stone: number;
  readonly durationSec: number;
  readonly instantFinishWood: number;
  readonly instantFinishStone: number;
}

export interface ActiveCastleUpgrade {
  readonly buildingKey: CastleSixBuildingKey;
  readonly fromLevel: number;
  readonly targetLevel: number;
  readonly startedAtMs: number;
  readonly endsAtMs: number;
}

export interface CastleExtraLevels {
  readonly academy: number;
  readonly market: number;
}

export const MAX_CASTLE_UPGRADE_WAIT_SEC = 90;

export const STORAGE_CAP_BASE = 30_000;
export const STORAGE_CAP_PER_WAREHOUSE_LV = 10_000;

export interface StorageCapBreakdown {
  readonly baseCap: number;
  readonly warehouseLevel: number;
  readonly warehouseBonus: number;
  readonly totalCap: number;
  readonly formulaLabel: string;
}

/**
 * 19차 #12 단일 출처 자원 상한 공식:
 * - 기본 상한 30,000 + 창고 Lv × 10,000 (초기 창고 Lv.2 = 30,000 + 20,000 = 50,000)
 * - 레거시 저장분 120,000과의 불일치를 원천 제거하고 화면에 분해 공식을 그대로 표시한다.
 */
export function resolveStorageCapBreakdown(warehouseLevel: number): StorageCapBreakdown {
  const lv = Math.max(1, Math.min(10, Math.round(warehouseLevel || 1)));
  const warehouseBonus = lv * STORAGE_CAP_PER_WAREHOUSE_LV;
  const totalCap = STORAGE_CAP_BASE + warehouseBonus;
  return {
    baseCap: STORAGE_CAP_BASE,
    warehouseLevel: lv,
    warehouseBonus,
    totalCap,
    formulaLabel: `기본 ${(STORAGE_CAP_BASE / 10_000).toFixed(0)}만 + 창고Lv.${lv} ${(warehouseBonus / 10_000).toFixed(0)}만 = ${totalCap.toLocaleString()}`,
  };
}

export const CASTLE_SIX_BUILDINGS: ReadonlyArray<CastleBuildingSpec> = [
  {
    key: "hall",
    dbBuildingKey: "hall",
    name: "군왕전",
    shortName: "군왕전",
    roleSummary: "영지 상한(+3/Lv) · 번영 수치(+120/Lv) · 금화 생산",
    maxLevel: 10,
    mapX: 300,
    mapY: 72,
  },
  {
    key: "barracks",
    dbBuildingKey: "barracks",
    name: "병영",
    shortName: "병영",
    roleSummary: "무장당 병력 상한(+250/Lv · 최대 +5,000) · 예비병 상한(+1,500/Lv)",
    maxLevel: 20,
    mapX: 148,
    mapY: 132,
  },
  {
    key: "academy",
    dbBuildingKey: "lumber",
    name: "연구소",
    shortName: "연구소",
    roleSummary: "행군 속도(+4%/Lv) · 도로 건설 속도(+6%/Lv)",
    maxLevel: 10,
    mapX: 452,
    mapY: 132,
  },
  {
    key: "warehouse",
    dbBuildingKey: "warehouse",
    name: "창고",
    shortName: "창고",
    roleSummary: "4대 자원 보관 상한(+10,000/Lv · 기본 3만 + 창고 보정)",
    maxLevel: 10,
    mapX: 162,
    mapY: 222,
  },
  {
    key: "market",
    dbBuildingKey: "quarry",
    name: "시장",
    shortName: "시장",
    roleSummary: "자원 교환 비율 개선(82% + 2%/Lv, 최대 96%)",
    maxLevel: 10,
    mapX: 438,
    mapY: 222,
  },
  {
    key: "wall",
    dbBuildingKey: "wall",
    name: "성벽",
    shortName: "성벽",
    roleSummary: "본성 수비 전투력(+120/Lv) · 성문 방어(+4%/Lv)",
    maxLevel: 10,
    mapX: 300,
    mapY: 264,
  },
];

export function getCastleBuildingLevel(
  player: PlayerEntity,
  key: CastleSixBuildingKey,
  extra?: Partial<CastleExtraLevels> | null
): number {
  if (key === "academy") {
    return Math.max(1, extra?.academy ?? player.academyTech?.command ?? player.buildings.lumber ?? 1);
  }
  if (key === "market") {
    return Math.max(1, extra?.market ?? player.buildings.quarry ?? 1);
  }
  return Math.max(1, player.buildings[key] ?? 1);
}

/** B-7 · B-8: 건물 레벨별 업그레이드 비용 & 대기 시간(≤90초) & 자원 소비 즉시완료 비용 */
export function getCastleBuildingUpgradePlan(
  key: CastleSixBuildingKey,
  currentLevel: number
): CastleUpgradeCost {
  const specMax = CASTLE_SIX_BUILDINGS.find((b) => b.key === key)?.maxLevel ?? 10;
  const lv = Math.max(1, Math.min(specMax, Math.round(currentLevel)));
  const isHall = key === "hall";
  const mult = Math.pow(1.22, lv - 1);
  const food = Math.round((isHall ? 420 : 240) * mult);
  const wood = Math.round((isHall ? 720 : 460) * mult);
  const iron = Math.round((isHall ? 480 : 320) * mult);
  const stone = Math.round((isHall ? 680 : 420) * mult);
  // 90초 초과 무결정 대기 금지 (Lv.1→2: 18초, Lv.5→6: 42초, Lv.9→10: 66초)
  const durationSec = Math.min(MAX_CASTLE_UPGRADE_WAIT_SEC, 12 + lv * 6);
  const instantFinishWood = Math.round(wood * 0.45);
  const instantFinishStone = Math.round(stone * 0.45);
  return {
    food,
    wood,
    iron,
    stone,
    durationSec,
    instantFinishWood,
    instantFinishStone,
  };
}

/**
 * A-2 · 19차 #2 단일 출처: 증축 소요 시간 표기와 실제 완료 카운트다운이 배속 배율(1x/5x/30x)을 포함해 항상 같은 공식에서 나옵니다.
 */
export function getEffectiveCastleUpgradeDurationSeconds(
  baseDurationSec: number,
  speedMultiplier: number
): {
  readonly baseSec: number;
  readonly effectiveSpeed: number;
  readonly effectiveSec: number;
} {
  const safeBase = Math.max(4, Math.min(MAX_CASTLE_UPGRADE_WAIT_SEC, Math.round(baseDurationSec)));
  const effectiveSpeed = Math.max(1, Number(speedMultiplier || 1));
  const effectiveSec = Math.max(
    0.5,
    Math.min(MAX_CASTLE_UPGRADE_WAIT_SEC, Math.round((safeBase / effectiveSpeed) * 10) / 10)
  );
  return { baseSec: safeBase, effectiveSpeed, effectiveSec };
}

/** 연구소 레벨 기반 행군 속도 배율 (Lv.1 = 1.00x, Lv.5 = 1.16x, Lv.10 = 1.36x) */
export function getAcademyMarchSpeedMultiplier(academyLevel: number): number {
  const lv = Math.max(1, academyLevel);
  return 1 + (lv - 1) * 0.04;
}

/** 연구소 레벨 기반 도로 건설 시간 단축 배율 (Lv.1 = 1.00x, Lv.5 = 1.24x) */
export function getAcademyRoadSpeedMultiplier(academyLevel: number): number {
  const lv = Math.max(1, academyLevel);
  return 1 + (lv - 1) * 0.06;
}

/** 시장 레벨 기반 자원 교환 비율 (Lv.1 = 82%, Lv.5 = 90%, Lv.8+ = 96%) */
export function getMarketExchangeRatio(marketLevel: number): number {
  const lv = Math.max(1, marketLevel);
  return Math.min(0.96, 0.82 + (lv - 1) * 0.02);
}

/** 성벽 레벨 기반 본성 수비 전투력 */
export function getWallHomeDefensePower(wallLevel: number): number {
  return Math.max(1, wallLevel) * 120;
}

/** 건물 현재/다음 레벨 효과 문구 */
export function formatCastleBuildingEffect(key: CastleSixBuildingKey, level: number): string {
  const lv = Math.max(1, level);
  switch (key) {
    case "hall":
      return `영지 상한 +${lv * 3}칸 · 번영 +${(lv * 120).toLocaleString()}`;
    case "barracks":
      return `무장당 병력 +${(lv * 250).toLocaleString()}명 (3무장 +${(lv * 750).toLocaleString()}) · 예비병 상한 +${(lv * 1500).toLocaleString()}명`;
    case "academy":
      return `행군 속도 +${(lv - 1) * 4}% · 도로 건설 속도 +${(lv - 1) * 6}%`;
    case "wall":
      return `본성 수비력 +${getWallHomeDefensePower(lv).toLocaleString()} · 성문 방어 +${(lv - 1) * 4}%`;
    case "warehouse": {
      const cap = resolveStorageCapBreakdown(lv);
      return `자원 보관 상한 +${cap.warehouseBonus.toLocaleString()} (총 ${cap.totalCap.toLocaleString()})`;
    }
    case "market":
      return `시장 교환율 ${Math.round(getMarketExchangeRatio(lv) * 100)}%`;
  }
}

export type CastleResourceFieldKey = "wood" | "iron" | "stone" | "food";
export type MarketResourceCode = "WOOD" | "IRON" | "STONE" | "FOOD";

export interface CastleUpgradeResourceNeed {
  readonly key: CastleResourceFieldKey;
  readonly marketCode: MarketResourceCode;
  readonly icon: string;
  readonly label: string;
  readonly required: number;
  readonly owned: number;
  readonly deficit: number;
  readonly surplus: number;
  readonly isSufficient: boolean;
}

export interface CastleUpgradeResourceAssessment {
  readonly entries: ReadonlyArray<CastleUpgradeResourceNeed>;
  readonly canAfford: boolean;
  readonly primaryDeficit: CastleUpgradeResourceNeed | null;
  readonly bestSurplus: CastleUpgradeResourceNeed | null;
  readonly suggestedMarketSellAmount: number;
}

const CASTLE_RESOURCE_META: ReadonlyArray<{
  readonly key: CastleResourceFieldKey;
  readonly marketCode: MarketResourceCode;
  readonly icon: string;
  readonly label: string;
}> = [
  { key: "wood", marketCode: "WOOD", icon: "🪵", label: "목재" },
  { key: "iron", marketCode: "IRON", icon: "⛏", label: "철광" },
  { key: "stone", marketCode: "STONE", icon: "🪨", label: "석재" },
  { key: "food", marketCode: "FOOD", icon: "🌾", label: "식량" },
];

/**
 * 내성 건물 증축 시 4대 자원별 충족/부족 현황과 시장 즉시 보충 추천량을 계산한다.
 * - 가장 부족량이 큰 자원을 우선 매입 대상으로, 비용 대비 잉여가 가장 큰 자원을 매도 대상으로 선정.
 */
export function evaluateCastleUpgradeResourceNeeds(
  owned: Readonly<Record<CastleResourceFieldKey, number>>,
  required: Readonly<Record<CastleResourceFieldKey, number>>,
  marketRatio: number
): CastleUpgradeResourceAssessment {
  const entries: CastleUpgradeResourceNeed[] = CASTLE_RESOURCE_META.map((m) => {
    const req = Math.max(0, Math.round(required[m.key] ?? 0));
    const cur = Math.max(0, Math.floor(owned[m.key] ?? 0));
    const deficit = Math.max(0, req - cur);
    const surplus = Math.max(0, cur - req);
    return {
      ...m,
      required: req,
      owned: cur,
      deficit,
      surplus,
      isSufficient: deficit === 0,
    };
  });

  const deficits = entries.filter((e) => e.deficit > 0).sort((a, b) => b.deficit - a.deficit);
  const primaryDeficit = deficits[0] ?? null;

  const surpluses = entries
    .filter((e) => e.key !== primaryDeficit?.key && e.surplus >= 500)
    .sort((a, b) => b.surplus - a.surplus);
  const bestSurplus = surpluses[0] ?? null;

  let suggestedMarketSellAmount = 0;
  if (primaryDeficit && bestSurplus) {
    const safeRatio = Math.max(0.5, Math.min(1, marketRatio || 0.82));
    const rawNeededSell = Math.ceil(primaryDeficit.deficit / safeRatio);
    const roundedSell = Math.max(500, Math.ceil(rawNeededSell / 500) * 500);
    const maxAffordableSell = Math.floor(bestSurplus.surplus / 500) * 500;
    suggestedMarketSellAmount = Math.max(500, Math.min(roundedSell, maxAffordableSell));
  }

  return {
    entries,
    canAfford: deficits.length === 0,
    primaryDeficit,
    bestSurplus,
    suggestedMarketSellAmount,
  };
}
