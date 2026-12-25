import type { MarchEntity } from "@/domain/entities/game-models";
import {
  findContinentPath,
  SEASON1_ACTIVE_BOUNDS,
  type ContinentPathResult,
} from "./continent-pathfinder";
import {
  CONTINENT_GRID_COUNT,
  getTileInfo,
  type AllianceOwner,
  type SeasonBiomeConfig,
} from "./heightmap-generator";

export const LEGACY_GAME_MAP_SIZE = 120;

export interface InterpolatedMarchPosition {
  readonly gx: number;
  readonly gz: number;
  readonly nextGx: number;
  readonly nextGz: number;
  readonly progress: number;
  readonly isBattling: boolean;
  readonly remainingSeconds: number;
  readonly traveledPath: ReadonlyArray<readonly [number, number]>;
  readonly remainingPath: ReadonlyArray<readonly [number, number]>;
}

/**
 * Computes the top-left continent origin so a `mapSize x mapSize` SLG grid maps 1:1
 * (1 tile = 1 coordinate, zero stretching/aliasing) centered on Luoyang (512, 512)
 * inside Season 1's 256x256 active continent bounds (384..639).
 */
export function getContinentGridOrigin(mapSize = LEGACY_GAME_MAP_SIZE): number {
  const center = Math.floor((SEASON1_ACTIVE_BOUNDS.minGx + SEASON1_ACTIVE_BOUNDS.maxGx + 1) / 2);
  return center - Math.floor(mapSize / 2);
}

/**
 * 1:1 exact mapping from SLG (q, r) coordinates into 2.5D continent tile (gx, gz).
 * Every single map tile corresponds to exactly one (q, r) coordinate with zero gaps.
 */
export function gameCoordToContinent(
  q: number,
  r: number,
  mapSize = LEGACY_GAME_MAP_SIZE
): readonly [number, number] {
  const maxIdx = Math.max(1, mapSize - 1);
  const clampedQ = Math.max(0, Math.min(maxIdx, Math.round(q)));
  const clampedR = Math.max(0, Math.min(maxIdx, Math.round(r)));
  const origin = getContinentGridOrigin(mapSize);
  return [origin + clampedQ, origin + clampedR];
}

/**
 * Exact 1:1 inverse mapping from 2.5D continent (gx, gz) back into SLG (q, r).
 */
export function continentToGameCoord(
  gx: number,
  gz: number,
  mapSize = LEGACY_GAME_MAP_SIZE
): { readonly q: number; readonly r: number } {
  const maxIdx = Math.max(1, mapSize - 1);
  const origin = getContinentGridOrigin(mapSize);
  const q = Math.max(0, Math.min(maxIdx, Math.round(gx) - origin));
  const r = Math.max(0, Math.min(maxIdx, Math.round(gz) - origin));
  return { q, r };
}

/**
 * Snaps a continent tile coordinate to the nearest passable tile within a bounded spiral
 * so march origins/targets mapped from legacy 2D coords never get stranded on a mountain ridge.
 */
export function findNearestPassableContinentTile(
  gx: number,
  gz: number,
  biome: SeasonBiomeConfig,
  maxRadius = 12
): readonly [number, number] {
  const empty = new Map<number, AllianceOwner>();
  const clampCoord = (v: number) => Math.max(0, Math.min(CONTINENT_GRID_COUNT - 1, v));
  const baseGx = clampCoord(Math.round(gx));
  const baseGz = clampCoord(Math.round(gz));

  if (getTileInfo(baseGx, baseGz, biome, empty).passable) {
    return [baseGx, baseGz];
  }

  for (let radius = 1; radius <= maxRadius; radius++) {
    for (let dz = -radius; dz <= radius; dz++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (Math.abs(dx) !== radius && Math.abs(dz) !== radius) continue;
        const nx = clampCoord(baseGx + dx);
        const nz = clampCoord(baseGz + dz);
        if (getTileInfo(nx, nz, biome, empty).passable) {
          return [nx, nz];
        }
      }
    }
  }
  return [baseGx, baseGz];
}

/**
 * Removes collinear grid jitter and applies 1 pass of Chaikin corner-cutting
 * (preserving exact start/end anchors) so march paths curve smoothly around mountains.
 */
export function smoothContinentPath(
  rawPath: ReadonlyArray<readonly [number, number]>
): ReadonlyArray<readonly [number, number]> {
  if (rawPath.length <= 2) return rawPath;

  // 1) Remove collinear intermediate grid points while keeping turns
  const simplified: Array<readonly [number, number]> = [rawPath[0]];
  for (let i = 1; i < rawPath.length - 1; i++) {
    const prev = simplified[simplified.length - 1];
    const curr = rawPath[i];
    const next = rawPath[i + 1];
    const dx1 = curr[0] - prev[0];
    const dz1 = curr[1] - prev[1];
    const dx2 = next[0] - curr[0];
    const dz2 = next[1] - curr[1];
    // Keep corner points and every 4th point so terrain elevation hugs closely
    if (dx1 * dz2 !== dz1 * dx2 || Math.hypot(dx1, dz1) >= 3.5) {
      simplified.push(curr);
    }
  }
  simplified.push(rawPath[rawPath.length - 1]);
  if (simplified.length <= 2) return simplified;

  // 2) Single Chaikin pass to round sharp 45/90-deg turns cleanly
  const smoothed: Array<readonly [number, number]> = [simplified[0]];
  for (let i = 0; i < simplified.length - 1; i++) {
    const [x0, z0] = simplified[i];
    const [x1, z1] = simplified[i + 1];
    if (i > 0) {
      smoothed.push([x0 * 0.78 + x1 * 0.22, z0 * 0.78 + z1 * 0.22]);
    }
    if (i < simplified.length - 2) {
      smoothed.push([x0 * 0.22 + x1 * 0.78, z0 * 0.22 + z1 * 0.78]);
    }
  }
  smoothed.push(simplified[simplified.length - 1]);
  return smoothed;
}

/**
 * Computes an A* mountain/river-avoiding continent path for a main-game MarchEntity.
 * Falls back to a 2-point straight polyline only if the A* node budget is exceeded.
 */
export function buildMarchContinentRoute(
  originQ: number,
  originR: number,
  targetQ: number,
  targetR: number,
  biome: SeasonBiomeConfig,
  mapSize = LEGACY_GAME_MAP_SIZE,
  blockedTileKeys?: ReadonlySet<string>
): ContinentPathResult {
  const [rawStartGx, rawStartGz] = gameCoordToContinent(originQ, originR, mapSize);
  const [rawGoalGx, rawGoalGz] = gameCoordToContinent(targetQ, targetR, mapSize);
  const [startGx, startGz] = findNearestPassableContinentTile(rawStartGx, rawStartGz, biome);
  const [goalGx, goalGz] = findNearestPassableContinentTile(rawGoalGx, rawGoalGz, biome);

  const route = findContinentPath(startGx, startGz, goalGx, goalGz, biome, 6000, blockedTileKeys);
  if (route.ok && route.path.length >= 2) {
    return route;
  }

  return {
    ok: true,
    path: [
      [startGx, startGz],
      [goalGx, goalGz],
    ],
    totalCost: Math.hypot(goalGx - startGx, goalGz - startGz),
    travelSeconds: Math.max(3, Math.round(Math.hypot(goalGx - startGx, goalGz - startGz) * 1.4)),
    passesThrough: [],
    exploredNodes: route.exploredNodes,
  };
}

/**
 * Arc-length parameterized constant-speed interpolation along an A* / smoothed polyline.
 * Returns exact current position, immediate forward direction waypoint, traveled tail,
 * and remaining trail starting right at the unit's feet so trail & unit stay 100% locked.
 */
export function interpolateMarchAlongPath(
  path: ReadonlyArray<readonly [number, number]>,
  march: Pick<MarchEntity, "departedAt" | "arrivesAt" | "battleEndsAt">,
  nowMs: number
): InterpolatedMarchPosition {
  const departedMs = Date.parse(march.departedAt);
  const arrivesMs = Date.parse(march.arrivesAt);
  const battleEndsMs = march.battleEndsAt ? Date.parse(march.battleEndsAt) : arrivesMs;

  const isBattling =
    Number.isFinite(arrivesMs) &&
    Number.isFinite(battleEndsMs) &&
    nowMs >= arrivesMs &&
    nowMs < battleEndsMs;

  const totalMs = Math.max(1000, arrivesMs - departedMs);
  const rawProgress = Number.isFinite(departedMs) && Number.isFinite(arrivesMs)
    ? (nowMs - departedMs) / totalMs
    : 0;
  const progress = Math.max(0, Math.min(1, rawProgress));
  const remainingSeconds = Math.max(
    0,
    Math.ceil(((isBattling ? battleEndsMs : arrivesMs) - nowMs) / 1000)
  );

  if (path.length === 0) {
    return {
      gx: 512,
      gz: 512,
      nextGx: 512,
      nextGz: 512,
      progress,
      isBattling,
      remainingSeconds,
      traveledPath: [],
      remainingPath: [],
    };
  }
  if (path.length === 1 || progress <= 0) {
    const [gx, gz] = path[0];
    const [nextGx, nextGz] = path[Math.min(1, path.length - 1)];
    return {
      gx,
      gz,
      nextGx,
      nextGz,
      progress,
      isBattling,
      remainingSeconds,
      traveledPath: [path[0]],
      remainingPath: path,
    };
  }
  if (progress >= 1) {
    const last = path[path.length - 1];
    const prev = path[Math.max(0, path.length - 2)];
    return {
      gx: last[0],
      gz: last[1],
      nextGx: last[0] + (last[0] - prev[0]),
      nextGz: last[1] + (last[1] - prev[1]),
      progress: 1,
      isBattling,
      remainingSeconds,
      traveledPath: path,
      remainingPath: [last],
    };
  }

  // Arc-length table for strictly uniform ground speed across cardinal & diagonal segments
  const cumLen: number[] = [0];
  let totalLen = 0;
  for (let i = 1; i < path.length; i++) {
    const segLen = Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
    totalLen += segLen;
    cumLen.push(totalLen);
  }
  if (totalLen <= 1e-6) {
    const p0 = path[0];
    return {
      gx: p0[0],
      gz: p0[1],
      nextGx: p0[0],
      nextGz: p0[1],
      progress,
      isBattling,
      remainingSeconds,
      traveledPath: [p0],
      remainingPath: [p0],
    };
  }

  const targetDist = progress * totalLen;
  let idx = 0;
  while (idx < cumLen.length - 2 && cumLen[idx + 1] < targetDist) {
    idx++;
  }
  const segStart = cumLen[idx];
  const segLen = Math.max(1e-6, cumLen[idx + 1] - segStart);
  const localT = Math.max(0, Math.min(1, (targetDist - segStart) / segLen));
  const [x0, z0] = path[idx];
  const [x1, z1] = path[idx + 1];
  const gx = x0 + (x1 - x0) * localT;
  const gz = z0 + (z1 - z0) * localT;
  const curPt: readonly [number, number] = [gx, gz];

  const traveledPath: Array<readonly [number, number]> = [...path.slice(0, idx + 1), curPt];
  const remainingPath: Array<readonly [number, number]> = [curPt, ...path.slice(idx + 1)];

  return {
    gx,
    gz,
    nextGx: x1,
    nextGz: z1,
    progress,
    isBattling,
    remainingSeconds,
    traveledPath,
    remainingPath,
  };
}
