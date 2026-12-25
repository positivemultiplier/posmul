import {
  CONTINENT_GRID_COUNT,
  CONTINENT_LANDMARKS,
  getTileInfo,
  isBridgeAtTile,
  type AllianceOwner,
  type SeasonBiomeConfig,
} from "./heightmap-generator";

/**
 * Season 1 active playable bounding box (256x256 centered on Luoyang 512,512)
 * Prevents ghost-continent dilution at launch while engine stays 1,024x1,024 ready.
 */
export const SEASON1_ACTIVE_BOUNDS = {
  minGx: 384,
  maxGx: 639,
  minGz: 384,
  maxGz: 639,
  size: 256,
} as const;

export const GATE_BUFFER_RADIUS_TILES = 3;

export interface CastlePlacementVerdict {
  readonly ok: boolean;
  readonly reason:
    | "OK"
    | "OUT_OF_BOUNDS"
    | "OUTSIDE_SEASON1_ZONE"
    | "IMPASSABLE_TERRAIN"
    | "GATE_BUFFER_ZONE";
  readonly message: string;
  readonly blockedByLandmark?: string;
}

export interface ContinentPathResult {
  readonly ok: boolean;
  readonly path: ReadonlyArray<readonly [number, number]>;
  readonly totalCost: number;
  readonly travelSeconds: number;
  readonly passesThrough: readonly string[];
  readonly exploredNodes: number;
  readonly reason?: string;
}

export function isInsideSeason1Zone(gx: number, gz: number): boolean {
  return (
    gx >= SEASON1_ACTIVE_BOUNDS.minGx &&
    gx <= SEASON1_ACTIVE_BOUNDS.maxGx &&
    gz >= SEASON1_ACTIVE_BOUNDS.minGz &&
    gz <= SEASON1_ACTIVE_BOUNDS.maxGz
  );
}

/**
 * Server-authoritative castle placement / relocation validation:
 * 1) Must be inside continent bounds
 * 2) Optional Season 1 256x256 active zone enforcement
 * 3) Must be passable plains (no mountains, water, or bridges)
 * 4) Anti-griefing: strictly forbids personal castles within 3 tiles of any gate or bridge
 */
export function validateCastlePlacement(
  gx: number,
  gz: number,
  biome: SeasonBiomeConfig,
  options: { season1Only?: boolean } = {}
): CastlePlacementVerdict {
  if (
    !Number.isInteger(gx) ||
    !Number.isInteger(gz) ||
    gx < 0 ||
    gx >= CONTINENT_GRID_COUNT ||
    gz < 0 ||
    gz >= CONTINENT_GRID_COUNT
  ) {
    return {
      ok: false,
      reason: "OUT_OF_BOUNDS",
      message: "대륙 좌표 범위를 벗어났습니다.",
    };
  }

  if (options.season1Only && !isInsideSeason1Zone(gx, gz)) {
    return {
      ok: false,
      reason: "OUTSIDE_SEASON1_ZONE",
      message: `시즌 1 활성 전장(256×256, ${SEASON1_ACTIVE_BOUNDS.minGx}~${SEASON1_ACTIVE_BOUNDS.maxGx}) 바깥 구역입니다. 관문 해금 후 진입 가능합니다.`,
    };
  }

  // Anti-griefing: forbid personal castles within GATE_BUFFER_RADIUS_TILES of gates/bridges
  for (const lm of CONTINENT_LANDMARKS) {
    if (lm.kind !== "FORTRESS" && lm.kind !== "BRIDGE") continue;
    const chebyshev = Math.max(Math.abs(gx - lm.gx), Math.abs(gz - lm.gz));
    if (chebyshev <= GATE_BUFFER_RADIUS_TILES) {
      return {
        ok: false,
        reason: "GATE_BUFFER_ZONE",
        blockedByLandmark: lm.name,
        message: `${lm.name} 반경 ${GATE_BUFFER_RADIUS_TILES}칸 이내는 연맹 공용 교전 구역으로 개인 주성 이전·알박기가 금지됩니다.`,
      };
    }
  }

  const emptyOverrides = new Map<number, AllianceOwner>();
  const tile = getTileInfo(gx, gz, biome, emptyOverrides);
  if (!tile.passable || tile.isBridge) {
    return {
      ok: false,
      reason: "IMPASSABLE_TERRAIN",
      message: tile.isBridge
        ? "교량 위에는 주성을 건설할 수 없습니다."
        : tile.isWater
          ? "강물 위에는 주성을 건설할 수 없습니다."
          : "통행 불가 산맥 지형에는 주성을 건설할 수 없습니다.",
    };
  }

  // Also check proximity to any river bridge tile
  for (let dz = -GATE_BUFFER_RADIUS_TILES; dz <= GATE_BUFFER_RADIUS_TILES; dz++) {
    for (let dx = -GATE_BUFFER_RADIUS_TILES; dx <= GATE_BUFFER_RADIUS_TILES; dx++) {
      const nx = gx + dx;
      const nz = gz + dz;
      if (nx < 0 || nx >= CONTINENT_GRID_COUNT || nz < 0 || nz >= CONTINENT_GRID_COUNT) {
        continue;
      }
      if (isBridgeAtTile(nx, nz, biome)) {
        return {
          ok: false,
          reason: "GATE_BUFFER_ZONE",
          blockedByLandmark: "전략 도하 교량",
          message: `전략 교량 반경 ${GATE_BUFFER_RADIUS_TILES}칸 이내는 연맹 공용 도하 구역으로 개인 주성 알박기가 금지됩니다.`,
        };
      }
    }
  }

  return {
    ok: true,
    reason: "OK",
    message: "주성 이전 및 건설이 가능한 안전 평야입니다.",
  };
}

class MinHeap<T> {
  private items: Array<{ priority: number; value: T }> = [];

  get size(): number {
    return this.items.length;
  }

  push(priority: number, value: T): void {
    this.items.push({ priority, value });
    this.bubbleUp(this.items.length - 1);
  }

  pop(): T | undefined {
    if (this.items.length === 0) return undefined;
    const top = this.items[0].value;
    const last = this.items.pop()!;
    if (this.items.length > 0) {
      this.items[0] = last;
      this.bubbleDown(0);
    }
    return top;
  }

  private bubbleUp(idx: number): void {
    let i = idx;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.items[parent].priority <= this.items[i].priority) break;
      const tmp = this.items[parent];
      this.items[parent] = this.items[i];
      this.items[i] = tmp;
      i = parent;
    }
  }

  private bubbleDown(idx: number): void {
    let i = idx;
    const n = this.items.length;
    while (i * 2 + 1 < n) {
      let smallest = i;
      const left = i * 2 + 1;
      const right = i * 2 + 2;
      if (this.items[left].priority < this.items[smallest].priority) {
        smallest = left;
      }
      if (right < n && this.items[right].priority < this.items[smallest].priority) {
        smallest = right;
      }
      if (smallest === i) break;
      const tmp = this.items[smallest];
      this.items[smallest] = this.items[i];
      this.items[i] = tmp;
      i = smallest;
    }
  }
}

const DIRS_8: ReadonlyArray<readonly [number, number, number]> = [
  [1, 0, 1.0],
  [-1, 0, 1.0],
  [0, 1, 1.0],
  [0, -1, 1.0],
  [1, 1, 1.4142],
  [1, -1, 1.4142],
  [-1, 1, 1.4142],
  [-1, -1, 1.4142],
];

/**
 * Deterministic Server/Client Shared A* Pathfinder:
 * - Strictly avoids impassable mountain ridges and rivers
 * - Threads through mountain passes and river bridges
 * - Prefers curved ochre strategic roads (0.72x movement cost)
 * - No diagonal corner-cutting across mountain/water edges
 */
export function findContinentPath(
  startGx: number,
  startGz: number,
  goalGx: number,
  goalGz: number,
  biome: SeasonBiomeConfig,
  maxNodes = 9000,
  blockedTileKeys?: ReadonlySet<string>
): ContinentPathResult {
  const emptyOverrides = new Map<number, AllianceOwner>();
  const startTile = getTileInfo(startGx, startGz, biome, emptyOverrides);
  const goalTile = getTileInfo(goalGx, goalGz, biome, emptyOverrides);

  if (!startTile.passable) {
    return {
      ok: false,
      path: [],
      totalCost: 0,
      travelSeconds: 0,
      passesThrough: [],
      exploredNodes: 0,
      reason: "출발지가 통행 불가 지형입니다.",
    };
  }
  if (!goalTile.passable) {
    return {
      ok: false,
      path: [],
      totalCost: 0,
      travelSeconds: 0,
      passesThrough: [],
      exploredNodes: 0,
      reason: "목적지가 산맥 또는 강물(통행 불가)입니다.",
    };
  }
  if (startGx === goalGx && startGz === goalGz) {
    return {
      ok: true,
      path: [[startGx, startGz]],
      totalCost: 0,
      travelSeconds: 0,
      passesThrough: [],
      exploredNodes: 1,
    };
  }

  const encode = (x: number, z: number): number => z * CONTINENT_GRID_COUNT + x;
  const passableCache = new Map<number, { passable: boolean; costMult: number }>();

  const getMoveInfo = (x: number, z: number): { passable: boolean; costMult: number } => {
    const k = encode(x, z);
    const cached = passableCache.get(k);
    if (cached) return cached;
    const isGoal = x === goalGx && z === goalGz;
    const isStart = x === startGx && z === startGz;
    // Avoid blocking field obstacles (거마/적 요충지) unless targeting them directly
    if (!isGoal && !isStart && blockedTileKeys && blockedTileKeys.has(`${x},${z}`)) {
      const blockedInfo = { passable: false, costMult: 99 };
      passableCache.set(k, blockedInfo);
      return blockedInfo;
    }
    const t = getTileInfo(x, z, biome, emptyOverrides);
    const info = {
      passable: t.passable,
      costMult: t.isRoad || t.isBridge ? 0.72 : 1.0,
    };
    passableCache.set(k, info);
    return info;
  };

  const startKey = encode(startGx, startGz);
  const goalKey = encode(goalGx, goalGz);

  const open = new MinHeap<number>();
  const gScore = new Map<number, number>();
  const cameFrom = new Map<number, number>();
  const closed = new Set<number>();

  const heuristic = (x: number, z: number): number => {
    const dx = Math.abs(x - goalGx);
    const dz = Math.abs(z - goalGz);
    // Octile distance scaled by minimum road cost multiplier (admissible!)
    return (Math.max(dx, dz) + 0.4142 * Math.min(dx, dz)) * 0.72;
  };

  gScore.set(startKey, 0);
  open.push(heuristic(startGx, startGz), startKey);

  let explored = 0;
  let found = false;

  while (open.size > 0 && explored < maxNodes) {
    const curKey = open.pop()!;
    if (closed.has(curKey)) continue;
    closed.add(curKey);
    explored++;

    if (curKey === goalKey) {
      found = true;
      break;
    }

    const cx = curKey % CONTINENT_GRID_COUNT;
    const cz = (curKey - cx) / CONTINENT_GRID_COUNT;
    const curG = gScore.get(curKey) ?? Infinity;

    for (const [dx, dz, stepDist] of DIRS_8) {
      const nx = cx + dx;
      const nz = cz + dz;
      if (nx < 0 || nx >= CONTINENT_GRID_COUNT || nz < 0 || nz >= CONTINENT_GRID_COUNT) {
        continue;
      }
      const nKey = encode(nx, nz);
      if (closed.has(nKey)) continue;

      const nInfo = getMoveInfo(nx, nz);
      if (!nInfo.passable) continue;

      // Prevent diagonal corner-cutting across mountain cliffs or rivers
      if (dx !== 0 && dz !== 0) {
        if (!getMoveInfo(cx + dx, cz).passable || !getMoveInfo(cx, cz + dz).passable) {
          continue;
        }
      }

      const tentativeG = curG + stepDist * nInfo.costMult;
      if (tentativeG < (gScore.get(nKey) ?? Infinity)) {
        cameFrom.set(nKey, curKey);
        gScore.set(nKey, tentativeG);
        open.push(tentativeG + heuristic(nx, nz), nKey);
      }
    }
  }

  if (!found) {
    return {
      ok: false,
      path: [],
      totalCost: 0,
      travelSeconds: 0,
      passesThrough: [],
      exploredNodes: explored,
      reason: "산맥·강으로 막혀 있거나 탐색 최대 거리(9,000노드)를 초과했습니다.",
    };
  }

  const rev: Array<readonly [number, number]> = [];
  let trace: number | undefined = goalKey;
  while (trace !== undefined) {
    const tx = trace % CONTINENT_GRID_COUNT;
    const tz = (trace - tx) / CONTINENT_GRID_COUNT;
    rev.push([tx, tz]);
    trace = cameFrom.get(trace);
  }
  rev.reverse();

  // Detect any strategic choke-point landmarks traversed along the route
  const passedSet = new Set<string>();
  for (const [px, pz] of rev) {
    for (const lm of CONTINENT_LANDMARKS) {
      if (Math.max(Math.abs(px - lm.gx), Math.abs(pz - lm.gz)) <= 4) {
        passedSet.add(lm.name);
      }
    }
  }

  const totalCost = Number((gScore.get(goalKey) ?? 0).toFixed(2));
  const travelSeconds = Math.max(3, Math.round(totalCost * 2.2));

  return {
    ok: true,
    path: rev,
    totalCost,
    travelSeconds,
    passesThrough: Array.from(passedSet),
    exploredNodes: explored,
  };
}
