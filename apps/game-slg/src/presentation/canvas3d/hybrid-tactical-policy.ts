import type { HexTileEntity, SquadEntity } from "@/domain/entities/game-models";
import type { TroopType } from "@/domain/value-objects/troop-type";
import type { HybridResourceKind } from "./hybrid-sprite-policy";

type TileResourceType = NonNullable<HexTileEntity["resourceType"]>;
type TileTerrainType = HexTileEntity["terrain"];

/** 2.5D 주성 주변 보급권 점선 반경 (hybrid-sprite-renderer.ts와 동일) */
export const HYBRID_SUPPLY_RADIUS = 6;
/** 초장거리 원정 피로가 시작되는 거리 (타일 수) */
export const HYBRID_OVEREXTENDED_RADIUS = 12;

export interface HybridTileSelectionMeta {
  readonly gx: number;
  readonly gz: number;
  readonly resourceKind: HybridResourceKind | null;
  readonly resourceLevel: number;
  readonly inSupplyRange: boolean;
  readonly supplyDistance: number;
}

export type SupplyLineStatus = "IN_SUPPLY" | "STANDARD" | "OVEREXTENDED";

export interface SupplyLineEffect {
  readonly status: SupplyLineStatus;
  readonly powerMultiplier: number;
  readonly moraleBonusPct: number;
  readonly badgeLabel: string;
  readonly tip: string;
}

export type TroopCounterStatus = "ADVANTAGE" | "NEUTRAL" | "DISADVANTAGE";

export interface TroopCounterEvaluation {
  readonly status: TroopCounterStatus;
  readonly multiplier: number;
  readonly bonusPct: number;
  readonly label: string;
}

const HYBRID_TO_RESOURCE_TYPE: Record<HybridResourceKind, TileResourceType> = {
  GRAIN: "FOOD",
  TIMBER: "WOOD",
  STONE: "STONE",
  IRON: "IRON",
};

const HYBRID_TO_TERRAIN_TYPE: Record<HybridResourceKind, TileTerrainType> = {
  GRAIN: "FARM",
  TIMBER: "FOREST",
  STONE: "QUARRY",
  IRON: "IRON",
};

const GARRISON_POWER_BY_LEVEL: Readonly<Record<number, number>> = {
  1: 180,
  2: 450,
  3: 900,
  4: 1800,
  5: 3400,
  6: 5800,
  7: 9500,
  8: 15000,
  9: 23000,
  10: 34000,
};

/**
 * 2.5D 맵에서 시각적으로 표시된 자원지(종류·레벨)를 게임플레이 HexTileEntity에 100% 동기화한다.
 * - 성채·관문·이미 소유된 핵심 거점이 아닌 일반 토지에만 적용한다.
 */
export function applyHybridMetaToHexTile(
  baseTile: HexTileEntity,
  meta: HybridTileSelectionMeta | null | undefined
): HexTileEntity {
  if (!meta) return baseTile;
  if (baseTile.cityId || baseTile.terrain === "CITY" || baseTile.terrain === "PASS") {
    return baseTile;
  }
  if (!meta.resourceKind) {
    return {
      ...baseTile,
      terrain: "PLAIN",
      resourceType: null,
      resourceLevel: 1,
      garrisonPower: GARRISON_POWER_BY_LEVEL[1] ?? 180,
    };
  }
  const lv = Math.max(1, Math.min(10, Math.round(meta.resourceLevel)));
  return {
    ...baseTile,
    terrain: HYBRID_TO_TERRAIN_TYPE[meta.resourceKind],
    resourceType: HYBRID_TO_RESOURCE_TYPE[meta.resourceKind],
    resourceLevel: lv,
    garrisonPower: GARRISON_POWER_BY_LEVEL[lv] ?? Math.round(lv * lv * 340),
  };
}

/**
 * 2.5D 주성 보급권 거리에 따른 사기·전투력 보정 평가
 * - <= 6타일: 보급권 내 사기 +15%
 * - 7~12타일: 일반 원정 0%
 * - > 12타일: 보급선 이탈 -12% (전진 부지 건설 유도)
 */
export function evaluateSupplyLineEffect(supplyDistance: number | null | undefined): SupplyLineEffect {
  if (supplyDistance == null || !Number.isFinite(supplyDistance)) {
    return {
      status: "STANDARD",
      powerMultiplier: 1.0,
      moraleBonusPct: 0,
      badgeLabel: "일반 원정",
      tip: "주성 보급권 밖의 일반 교전 거리입니다.",
    };
  }
  if (supplyDistance <= HYBRID_SUPPLY_RADIUS) {
    return {
      status: "IN_SUPPLY",
      powerMultiplier: 1.15,
      moraleBonusPct: 15,
      badgeLabel: "보급권 사기 +15%",
      tip: "주성 보급선 내부라 사기가 충만하고 병력 손실이 줄어듭니다.",
    };
  }
  if (supplyDistance > HYBRID_OVEREXTENDED_RADIUS) {
    return {
      status: "OVEREXTENDED",
      powerMultiplier: 0.88,
      moraleBonusPct: -12,
      badgeLabel: "보급선 이탈 -12%",
      tip: "장거리 원정으로 사기가 떨어집니다. 근처에 부지(전진 거점)를 세우면 유리합니다.",
    };
  }
  return {
    status: "STANDARD",
    powerMultiplier: 1.0,
    moraleBonusPct: 0,
    badgeLabel: `원정 거리 ${Math.round(supplyDistance)}칸`,
    tip: "표준 원정 범위입니다. 보급권(6칸) 안쪽이면 +15% 사기 보너스를 받습니다.",
  };
}

/**
 * 4병종 순환 상성 판정:
 * 기병(CAVALRY) > 방패(SHIELD) > 궁병(ARCHER) > 창병(SPEAR) > 기병(CAVALRY)
 */
export function evaluateTroopCounterRelation(
  attacker: TroopType,
  defender: TroopType | null | undefined
): TroopCounterEvaluation {
  if (!defender || attacker === defender) {
    return { status: "NEUTRAL", multiplier: 1.0, bonusPct: 0, label: "상성 대등" };
  }
  const beats: Partial<Record<TroopType, TroopType>> = {
    CAVALRY: "SHIELD",
    SHIELD: "ARCHER",
    ARCHER: "SPEAR",
    SPEAR: "CAVALRY",
  };
  if (beats[attacker] === defender) {
    return { status: "ADVANTAGE", multiplier: 1.2, bonusPct: 20, label: "상성 유리 +20%" };
  }
  if (beats[defender] === attacker) {
    return { status: "DISADVANTAGE", multiplier: 0.85, bonusPct: -15, label: "상성 불리 -15%" };
  }
  return { status: "NEUTRAL", multiplier: 1.0, bonusPct: 0, label: "상성 대등" };
}

export interface SquadRecommendation {
  readonly squad: SquadEntity;
  readonly counter: TroopCounterEvaluation;
  readonly score: number;
  readonly isRecommended: boolean;
}

/**
 * 수비군 병종을 기준으로 출진 가능한 부대들을 상성×병력 효율 순으로 정렬하고
 * 가장 유리한 최적 부대를 자동 추천한다.
 */
export function rankSquadsForTarget(
  dispatchableSquads: ReadonlyArray<SquadEntity>,
  defenderTroop: TroopType | null | undefined
): ReadonlyArray<SquadRecommendation> {
  if (dispatchableSquads.length === 0) return [];
  const scored = dispatchableSquads.map((squad) => {
    const counter = evaluateTroopCounterRelation(squad.troopType, defenderTroop);
    const score = Math.round(squad.troopsCount * counter.multiplier);
    return { squad, counter, score };
  });
  scored.sort((a, b) => b.score - a.score);
  const bestId = scored[0]?.squad.id;
  return scored.map((entry) => ({
    ...entry,
    isRecommended: entry.squad.id === bestId,
  }));
}

export interface TileDefenderBrief {
  readonly unitName: string;
  readonly troopType: TroopType;
  readonly weakAgainst: TroopType;
  readonly difficultyLabel: string;
  readonly tacticalTip: string;
}

const LOW_LV_DEFENDER_POOL: ReadonlyArray<{
  readonly unitName: string;
  readonly troopType: TroopType;
  readonly weakAgainst: TroopType;
}> = [
  { unitName: "향용 창병대", troopType: "SPEAR", weakAgainst: "ARCHER" },
  { unitName: "지방 궁수대", troopType: "ARCHER", weakAgainst: "SHIELD" },
  { unitName: "군현 방패대", troopType: "SHIELD", weakAgainst: "CAVALRY" },
  { unitName: "척후 경기병", troopType: "CAVALRY", weakAgainst: "SPEAR" },
];

/**
 * Lv.1~3 저레벨 토지에서도 수비군 편제·병종·약점 정보를 항상 확인할 수 있도록
 * 좌표 기반 결정론적 수비군 브리핑을 생성한다.
 */
export function resolveLowLevelDefenderBrief(
  q: number,
  r: number,
  resourceLevel: number
): TileDefenderBrief {
  const lv = Math.max(1, Math.min(10, Math.round(resourceLevel || 1)));
  const idx = Math.abs(q * 31 + r * 17 + lv * 7) % LOW_LV_DEFENDER_POOL.length;
  const pick = LOW_LV_DEFENDER_POOL[idx] ?? LOW_LV_DEFENDER_POOL[0];
  const difficultyLabel =
    lv <= 1 ? "초급 수비군" : lv === 2 ? "일반 수비군" : "정예 수비군";
  return {
    unitName: `Lv.${lv} ${pick.unitName}`,
    troopType: pick.troopType,
    weakAgainst: pick.weakAgainst,
    difficultyLabel,
    tacticalTip: `${pick.unitName} 수비 중 — 상성 유리 병종으로 출진하면 손실을 크게 줄일 수 있습니다.`,
  };
}
