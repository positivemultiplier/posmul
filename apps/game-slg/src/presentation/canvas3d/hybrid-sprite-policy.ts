import {
  CONTINENT_GRID_COUNT,
  tileKey,
  type SeasonBiomeConfig,
  type Slgtile3D,
} from "./heightmap-generator";

export type HybridStructureFootprintKind =
  | "CAPITAL"
  | "FORTRESS"
  | "PLAYER_CASTLE"
  | "GATE"
  | "BRIDGE"
  | "RESOURCE";

export type HybridResourceKind = "GRAIN" | "TIMBER" | "STONE" | "IRON";

export interface HybridFootprintAnchor {
  readonly gx: number;
  readonly gz: number;
  readonly kind: HybridStructureFootprintKind;
}

export interface HybridResourcePlacement {
  readonly kind: HybridResourceKind;
  readonly level: number;
}

/**
 * Tile footprint side length (SSOT synced with domain/services/map-footprint-policy.ts):
 * - CAPITAL (Tier 1 imperial/base): 5x5 (radius 2)
 * - FORTRESS (Tier 2~3 city/buff): 3x3 (radius 1)
 * - PLAYER_CASTLE / GATE / BRIDGE: 2x2
 * - RESOURCE: 1x1
 */
export function getHybridFootprintSize(kind: HybridStructureFootprintKind): number {
  switch (kind) {
    case "CAPITAL":
      return 5;
    case "FORTRESS":
      return 3;
    case "PLAYER_CASTLE":
    case "GATE":
    case "BRIDGE":
      return 2;
    case "RESOURCE":
    default:
      return 1;
  }
}

/** Returns every continent tile (gx, gz) occupied by a structure footprint. */
export function getHybridFootprintCoords(
  anchor: HybridFootprintAnchor
): ReadonlyArray<readonly [number, number]> {
  const size = getHybridFootprintSize(anchor.kind);
  const coords: Array<readonly [number, number]> = [];
  if (size === 5 || size === 3) {
    const r = Math.floor(size / 2);
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        const nx = anchor.gx + dx;
        const nz = anchor.gz + dz;
        if (nx >= 0 && nx < CONTINENT_GRID_COUNT && nz >= 0 && nz < CONTINENT_GRID_COUNT) {
          coords.push([nx, nz]);
        }
      }
    }
    return coords;
  }
  if (size === 2) {
    for (let dz = 0; dz < 2; dz++) {
      for (let dx = 0; dx < 2; dx++) {
        const nx = anchor.gx + dx;
        const nz = anchor.gz + dz;
        if (nx >= 0 && nx < CONTINENT_GRID_COUNT && nz >= 0 && nz < CONTINENT_GRID_COUNT) {
          coords.push([nx, nz]);
        }
      }
    }
    return coords;
  }
  return [[anchor.gx, anchor.gz]];
}

/**
 * Builds the reserved tile key set for all multi-tile structures (5x5 / 3x3 / 2x2).
 * Resource sprites and level badges are strictly masked (hidden) on any tile in this set.
 */
export function buildHybridReservedTileSet(
  anchors: ReadonlyArray<HybridFootprintAnchor>
): ReadonlySet<number> {
  const reserved = new Set<number>();
  for (const anchor of anchors) {
    for (const [gx, gz] of getHybridFootprintCoords(anchor)) {
      reserved.add(tileKey(gx, gz));
    }
  }
  return reserved;
}

function deterministicHash(gx: number, gz: number, seed: number): number {
  let n =
    Math.imul(gx, 374761393) +
    Math.imul(gz, 668265263) +
    Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/**
 * Deterministic resource placement for Hybrid 2.5D:
 * - Masked completely when tile is inside any structure footprint (5x5 / 3x3 / 2x2)
 * - ~60% resource density on passable flat non-road tiles (~40% clean open plains)
 * - Zone-based level banding: outer spawn Lv.1-3, mid lanes Lv.4-6, central imperial Lv.7-10
 * - 4-resource balance: Grain 28% / Timber 26% / Stone 24% / Iron 22%
 */
export function sampleHybridResourceAtTile(
  tile: Pick<Slgtile3D, "gx" | "gz" | "passable" | "isRoad" | "isBridge" | "slope">,
  biome: Pick<SeasonBiomeConfig, "seed">,
  reservedTileSet: ReadonlySet<number>,
  nearPlayerHome = false
): HybridResourcePlacement | null {
  if (!tile.passable || tile.isRoad || tile.isBridge || tile.slope >= 0.14) {
    return null;
  }
  if (reservedTileSet.has(tileKey(tile.gx, tile.gz))) {
    return null;
  }

  const hDensity = deterministicHash(tile.gx * 5 + 13, tile.gz * 7 + 29, biome.seed + 1013);
  if (hDensity > 0.6) {
    return null;
  }

  const hKind = deterministicHash(tile.gx * 11 + 3, tile.gz * 3 + 17, biome.seed + 2027);
  let kind: HybridResourceKind;
  if (hKind < 0.28) kind = "GRAIN";
  else if (hKind < 0.54) kind = "TIMBER";
  else if (hKind < 0.78) kind = "STONE";
  else kind = "IRON";

  const hLevel = deterministicHash(tile.gx * 17 + 7, tile.gz * 13 + 5, biome.seed + 3041);
  const hMix = deterministicHash(tile.gx * 23 + 11, tile.gz * 19 + 3, biome.seed + 4099);
  const distFromCenter = Math.hypot(tile.gx - 512, tile.gz - 512);

  // Authentic SLG natural mix (like Cheonha-gyeoljeon):
  // - Central imperial zone (<= 40): pure Lv.7~10 high-value warzone
  // - Mid-lane zone (<= 85): mostly Lv.4~6 with Lv.7~9 strongholds & a few Lv.2~3
  // - Outer spawn zone (> 85): rich mix of Lv.1~3 (52%), Lv.4~6 (34%), Lv.7~9 (14%) so T1/T2/T3 all appear naturally!
  // - Near player home (<= 4 tiles): safe Lv.1~3 (65%) + Lv.4~5 (35%) beginner farming
  let level: number;
  if (nearPlayerHome) {
    level = hMix < 0.65 ? 1 + Math.floor(hLevel * 3) : 4 + Math.floor(hLevel * 2);
  } else if (distFromCenter <= 40) {
    level = 7 + Math.floor(hLevel * 4); // Lv.7~10 central imperial zone
  } else if (distFromCenter <= 85) {
    if (hMix < 0.20) level = 2 + Math.floor(hLevel * 2); // Lv.2~3
    else if (hMix < 0.72) level = 4 + Math.floor(hLevel * 3); // Lv.4~6
    else level = 7 + Math.floor(hLevel * 3); // Lv.7~9
  } else {
    if (hMix < 0.52) level = 1 + Math.floor(hLevel * 3); // Lv.1~3 (T1 tiny)
    else if (hMix < 0.86) level = 4 + Math.floor(hLevel * 3); // Lv.4~6 (T2 mid)
    else level = 7 + Math.floor(hLevel * 3); // Lv.7~9 (T3 grand)
  }

  return { kind, level: Math.min(10, Math.max(1, level)) };
}

export interface HybridResourceSearchResult {
  readonly gx: number;
  readonly gz: number;
  readonly kind: HybridResourceKind;
  readonly level: number;
  readonly distance: number;
}

/**
 * Spirals outward from (originGx, originGz) to find the N-th nearest resource tile
 * matching the active multi-select kind/level filters. Supports repeated clicks cycling to next match.
 */
export function findNearestHybridResourceTile(params: {
  readonly originGx: number;
  readonly originGz: number;
  readonly kinds?: ReadonlyArray<HybridResourceKind>;
  readonly levels?: ReadonlyArray<number>;
  readonly kind?: HybridResourceKind;
  readonly level?: number;
  readonly maxRadius?: number;
  readonly matchIndex?: number;
  readonly sampleTile: (gx: number, gz: number) => HybridResourcePlacement | null;
}): HybridResourceSearchResult | null {
  const {
    originGx,
    originGz,
    kinds,
    levels,
    kind,
    level,
    maxRadius = 96,
    matchIndex = 0,
    sampleTile,
  } = params;
  const kindFilter = kinds && kinds.length > 0 ? new Set(kinds) : kind ? new Set([kind]) : null;
  const levelFilter = levels && levels.length > 0 ? new Set(levels) : level !== undefined ? new Set([level]) : null;
  const matches: HybridResourceSearchResult[] = [];
  const targetCount = Math.max(1, matchIndex + 1);

  for (let r = 1; r <= maxRadius; r++) {
    const ringMatches: HybridResourceSearchResult[] = [];
    for (let dx = -r; dx <= r; dx++) {
      const candidates: Array<readonly [number, number]> =
        Math.abs(dx) === r
          ? Array.from({ length: r * 2 + 1 }, (_, i) => [originGx + dx, originGz - r + i] as const)
          : [
              [originGx + dx, originGz - r] as const,
              [originGx + dx, originGz + r] as const,
            ];
      for (const [gx, gz] of candidates) {
        if (gx < 0 || gx >= CONTINENT_GRID_COUNT || gz < 0 || gz >= CONTINENT_GRID_COUNT) continue;
        const res = sampleTile(gx, gz);
        if (!res) continue;
        if (kindFilter && !kindFilter.has(res.kind)) continue;
        if (levelFilter && !levelFilter.has(res.level)) continue;
        ringMatches.push({
          gx,
          gz,
          kind: res.kind,
          level: res.level,
          distance: Math.hypot(gx - originGx, gz - originGz),
        });
      }
    }
    if (ringMatches.length > 0) {
      ringMatches.sort((a, b) => a.distance - b.distance);
      matches.push(...ringMatches);
      if (matches.length >= targetCount) {
        return matches[matchIndex] ?? matches[0] ?? null;
      }
    }
  }

  if (matches.length === 0) return null;
  return matches[matchIndex % matches.length] ?? matches[0] ?? null;
}
