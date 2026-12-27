import type { HexTileEntity } from "../entities/game-models";

export type AtlasFinderResourceType = "FOOD" | "WOOD" | "IRON" | "STONE";

export interface AtlasResourceTileMatch {
  readonly tile: HexTileEntity;
  readonly dist: number;
  readonly hourlyYield: number;
  readonly isEnemyOwned: boolean;
}

function matchesResourceType(tile: HexTileEntity, resType: AtlasFinderResourceType): boolean {
  if (tile.resourceType === resType) return true;
  if (tile.resourceType) return false;
  switch (resType) {
    case "FOOD":
      return tile.terrain === "FARM";
    case "WOOD":
      return tile.terrain === "FOREST";
    case "IRON":
      return tile.terrain === "IRON";
    case "STONE":
      return tile.terrain === "QUARRY";
  }
}

export function estimateAtlasTileHourlyYield(
  resType: AtlasFinderResourceType,
  resourceLevel: number
): number {
  const lv = Math.max(1, Math.floor(resourceLevel || 1));
  return resType === "FOOD" || resType === "WOOD" ? lv * 60 : lv * 50;
}

/**
 * 천하지도(월드맵)에서 본성 기준 최단 거리 자원지를 검색한다.
 * - 내 영토·성채·산맥·강 타일은 자동 제외
 * - unclaimedOnly=true 시 미점령 빈 땅만, false 시 적 점령 고레벨 자원지까지 포함
 */
export function findNearestResourceTiles(params: {
  readonly tiles: ReadonlyArray<HexTileEntity>;
  readonly resType: AtlasFinderResourceType;
  readonly minLevel: number;
  readonly originQ: number;
  readonly originR: number;
  readonly myPlayerId?: string | null;
  readonly unclaimedOnly?: boolean;
  readonly limit?: number;
}): ReadonlyArray<AtlasResourceTileMatch> {
  const {
    tiles,
    resType,
    minLevel,
    originQ,
    originR,
    myPlayerId = null,
    unclaimedOnly = true,
    limit = 5,
  } = params;

  return tiles
    .filter((t) => {
      if (t.cityId) return false;
      if (t.terrain === "MOUNTAIN" || t.terrain === "RIVER") return false;
      if (!matchesResourceType(t, resType)) return false;
      if (t.resourceLevel < minLevel) return false;
      if (myPlayerId && t.ownerPlayerId === myPlayerId) return false;
      if (unclaimedOnly && Boolean(t.ownerPlayerId)) return false;
      return true;
    })
    .map((tile) => ({
      tile,
      dist: Math.abs(tile.q - originQ) + Math.abs(tile.r - originR),
      hourlyYield: estimateAtlasTileHourlyYield(resType, tile.resourceLevel),
      isEnemyOwned: Boolean(tile.ownerPlayerId),
    }))
    .sort((a, b) => a.dist - b.dist || b.tile.resourceLevel - a.tile.resourceLevel)
    .slice(0, Math.max(1, limit));
}
