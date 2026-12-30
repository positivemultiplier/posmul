import type { CityEntity, HexTileEntity, PlayerEntity } from "../entities/game-models";
import { HexCoord } from "../value-objects/hex-coord";
import { CHEONHA_FACTION_SPAWN_COORDS, CHEONHA_MAP_SIZE } from "./cheonha-s1-world.service";
import { getMainCastleFootprintCoords } from "./map-footprint-policy";
import { resolveProvinceZoneAtCoord } from "./s1-province-map";
import { isPassableTerrain } from "./territory-policy";

export type SpawnFactionKey = "WEI" | "SHU" | "WU";

export interface NewPlayerSpawnSelection {
  readonly q: number;
  readonly r: number;
  readonly matchedBirthZone: boolean;
  readonly nearbyBeginnerTileCount: number;
}

function getScaledFactionAnchor(
  faction: SpawnFactionKey | null | undefined,
  mapSize: number,
  seedHash: number
): { readonly q: number; readonly r: number } {
  const keys: ReadonlyArray<SpawnFactionKey> = ["SHU", "WEI", "WU"];
  const picked: SpawnFactionKey =
    faction && faction in CHEONHA_FACTION_SPAWN_COORDS
      ? faction
      : keys[Math.abs(seedHash) % keys.length] ?? "SHU";
  const base = CHEONHA_FACTION_SPAWN_COORDS[picked];
  const scale = mapSize / CHEONHA_MAP_SIZE;
  return {
    q: Math.max(4, Math.min(mapSize - 5, Math.round(base.q * scale))),
    r: Math.max(4, Math.min(mapSize - 5, Math.round(base.r * scale))),
  };
}

function isFootprintClearForMainCastle(params: {
  readonly q: number;
  readonly r: number;
  readonly mapSize: number;
  readonly tileMap: ReadonlyMap<string, Pick<HexTileEntity, "q" | "r" | "terrain" | "ownerPlayerId" | "cityId">>;
}): boolean {
  const { q, r, mapSize, tileMap } = params;
  if (q < 3 || r < 3 || q > mapSize - 5 || r > mapSize - 5) return false;
  const footprint = getMainCastleFootprintCoords(q, r);
  for (const pt of footprint) {
    const t = tileMap.get(`${pt.q},${pt.r}`);
    if (!t) return false;
    if (t.ownerPlayerId !== null || t.cityId !== null) return false;
    if (!isPassableTerrain(t.terrain)) return false;
    if (t.terrain === "CITY" || t.terrain === "PASS") return false;
  }
  return true;
}

/** 2×2 주성 간 최소 체비쇼프 거리(4칸 = 2×2 본체 사이 최소 2칸 개활지 여백 보장, 성벽·지붕 겹침 0%) */
export const MIN_CASTLE_CENTER_CHEBYSHEV_DIST = 4;
/** 2×2 주성과 3×3/5×5 NPC 성채·관문 간 최소 안전 거리 */
export const MIN_CASTLE_TO_CITY_DIST = 5;

/** 특정 주성 좌표 (q,r)가 기존 주성 또는 NPC 성채와 겹치거나 과밀 인접하는지 SSOT 검증 */
export function doesCastleCoordOverlap(params: {
  readonly q: number;
  readonly r: number;
  readonly existingHomes: ReadonlyArray<{ readonly q: number; readonly r: number }>;
  readonly cities?: ReadonlyArray<Pick<CityEntity, "centerQ" | "centerR">>;
  readonly minCastleDist?: number;
  readonly minCityDist?: number;
}): boolean {
  const {
    q,
    r,
    existingHomes,
    cities = [],
    minCastleDist = MIN_CASTLE_CENTER_CHEBYSHEV_DIST,
    minCityDist = MIN_CASTLE_TO_CITY_DIST,
  } = params;
  for (const h of existingHomes) {
    if (Math.max(Math.abs(q - h.q), Math.abs(r - h.r)) < minCastleDist) {
      return true;
    }
  }
  for (const c of cities) {
    if (Math.hypot(q - c.centerQ, r - c.centerR) < minCityDist) {
      return true;
    }
  }
  return false;
}

/** 겹치는 주성 좌표를 나선 탐색으로 가장 가까운 비겹침 안전 좌표로 재배치 (SSOT) */
export function relocateOverlappingCastleCoord(params: {
  readonly q: number;
  readonly r: number;
  readonly existingHomes: ReadonlyArray<{ readonly q: number; readonly r: number }>;
  readonly cities?: ReadonlyArray<Pick<CityEntity, "centerQ" | "centerR">>;
  readonly mapSize?: number;
  readonly minCastleDist?: number;
  readonly minCityDist?: number;
  readonly maxRadius?: number;
}): { readonly q: number; readonly r: number } | null {
  const {
    q,
    r,
    existingHomes,
    cities = [],
    mapSize = CHEONHA_MAP_SIZE,
    minCastleDist = MIN_CASTLE_CENTER_CHEBYSHEV_DIST,
    minCityDist = MIN_CASTLE_TO_CITY_DIST,
    maxRadius = 36,
  } = params;
  const minBound = 4;
  const maxBound = Math.max(minBound, mapSize - 6);
  const baseQ = Math.max(minBound, Math.min(maxBound, Math.round(q)));
  const baseR = Math.max(minBound, Math.min(maxBound, Math.round(r)));

  if (!doesCastleCoordOverlap({ q: baseQ, r: baseR, existingHomes, cities, minCastleDist, minCityDist })) {
    return { q: baseQ, r: baseR };
  }

  for (let radius = 1; radius <= maxRadius; radius += 1) {
    for (let dq = -radius; dq <= radius; dq += 1) {
      for (let dr = -radius; dr <= radius; dr += 1) {
        if (Math.max(Math.abs(dq), Math.abs(dr)) !== radius) continue;
        const cq = baseQ + dq;
        const cr = baseR + dr;
        if (cq < minBound || cr < minBound || cq > maxBound || cr > maxBound) continue;
        if (!doesCastleCoordOverlap({ q: cq, r: cr, existingHomes, cities, minCastleDist, minCityDist })) {
          return { q: cq, r: cr };
        }
      }
    }
  }
  return null;
}

/**
 * 신규 군주 진입 시 정통 SLG 주성(2×2) 자동 배정 SSOT
 * 1. 2×2 주성 풋프린트 4칸 전체가 통행 가능 평야/자원지·무주지·비성채인지 엄격 검증
 * 2. 위·촉·오 진영별 1존(출생주) 우선 배정 (2존·3존 난입 방지)
 * 3. 기존 주성 최소 안전거리(체비쇼프 6칸 → 완화 4칸, 겹침 절대 금지) 및 NPC 성채 거리(>= 5칸) 확보
 * 4. 주변 반경 2칸 내 초보자용 Lv.1~3 자원지가 풍부한 좌표 우선 선정
 */
export function selectNewPlayerSpawnCoord(params: {
  readonly tiles: ReadonlyArray<
    Pick<HexTileEntity, "q" | "r" | "terrain" | "ownerPlayerId" | "cityId" | "resourceLevel">
  >;
  readonly players: ReadonlyArray<Pick<PlayerEntity, "homeQ" | "homeR">>;
  readonly cities?: ReadonlyArray<Pick<CityEntity, "centerQ" | "centerR">>;
  readonly mapSize: number;
  readonly loungeFaction?: SpawnFactionKey | null;
  readonly seedKey: string;
}): NewPlayerSpawnSelection | null {
  const { tiles, players, cities = [], mapSize, loungeFaction, seedKey } = params;
  if (tiles.length === 0) return null;

  const tileMap = new Map(tiles.map((t) => [`${t.q},${t.r}`, t]));
  const occupiedHomes = players.map((p) => ({ q: p.homeQ, r: p.homeR }));
  let seedHash = 0;
  for (let i = 0; i < seedKey.length; i += 1) {
    seedHash = (seedHash * 31 + seedKey.charCodeAt(i)) | 0;
  }
  const anchor = getScaledFactionAnchor(loungeFaction, mapSize, seedHash);
  const effectiveCityDist = mapSize <= 40 ? 3 : MIN_CASTLE_TO_CITY_DIST;

  const searchPass = (requireBirthZone: boolean, minHomeDist: number): NewPlayerSpawnSelection | null => {
    let best: NewPlayerSpawnSelection | null = null;
    let bestScore = -Infinity;

    for (const tile of tiles) {
      if (
        !isFootprintClearForMainCastle({
          q: tile.q,
          r: tile.r,
          mapSize,
          tileMap,
        })
      ) {
        continue;
      }

      const zone = resolveProvinceZoneAtCoord(tile.q, tile.r, mapSize);
      const isBirth = zone.region.tier === "STARTING";
      if (requireBirthZone && !isBirth) continue;

      if (
        doesCastleCoordOverlap({
          q: tile.q,
          r: tile.r,
          existingHomes: occupiedHomes,
          cities,
          minCastleDist: minHomeDist,
          minCityDist: effectiveCityDist,
        })
      ) {
        continue;
      }

      // 주변 반경 2칸 내 초보자용 Lv.1~3 개척 가능 토지 수 집계
      let nearbyBeginnerTileCount = 0;
      for (let dq = -2; dq <= 3; dq += 1) {
        for (let dr = -2; dr <= 3; dr += 1) {
          if (dq >= 0 && dq <= 1 && dr >= 0 && dr <= 1) continue;
          const nt = tileMap.get(`${tile.q + dq},${tile.r + dr}`);
          if (
            nt &&
            nt.ownerPlayerId === null &&
            nt.cityId === null &&
            isPassableTerrain(nt.terrain) &&
            nt.resourceLevel >= 1 &&
            nt.resourceLevel <= 3
          ) {
            nearbyBeginnerTileCount += 1;
          }
        }
      }

      const distToAnchor = Math.hypot(tile.q - anchor.q, tile.r - anchor.r);
      const jitter = (((tile.q * 73 + tile.r * 137 + seedHash) >>> 0) % 100) * 0.01;
      const score =
        (isBirth ? 120 : 0) -
        distToAnchor * 2.2 +
        Math.min(nearbyBeginnerTileCount, 12) * 3.5 +
        jitter;

      if (score > bestScore) {
        bestScore = score;
        best = {
          q: tile.q,
          r: tile.r,
          matchedBirthZone: isBirth,
          nearbyBeginnerTileCount,
        };
      }
    }

    return best;
  };

  return (
    searchPass(true, 6) ??
    searchPass(true, MIN_CASTLE_CENTER_CHEBYSHEV_DIST) ??
    searchPass(false, 6) ??
    searchPass(false, MIN_CASTLE_CENTER_CHEBYSHEV_DIST)
  );
}

/**
 * 신규 군주 초기 귀속 영토 좌표 산출 (2×2 주성 풋프린트 4칸 + 외곽 인접 개척 발판 4칸)
 * - 기존 하드코딩 `isInsideMap(40)` 버그를 제거하고 실제 `mapSize` 기준으로 안전하게 필터링
 */
export function buildStarterTerritoryCoords(
  homeQ: number,
  homeR: number,
  mapSize = CHEONHA_MAP_SIZE
): ReadonlyArray<HexCoord> {
  const unique = new Map<string, HexCoord>();
  const addIfInside = (q: number, r: number) => {
    const c = new HexCoord(q, r);
    if (c.isInsideMap(mapSize)) {
      unique.set(c.key(), c);
    }
  };

  // 1) 2×2 주성 본체 4칸 필수 포함
  for (const pt of getMainCastleFootprintCoords(homeQ, homeR)) {
    addIfInside(pt.q, pt.r);
  }
  // 2) 주성 외곽 4방향 인접 개척 발판
  addIfInside(homeQ - 1, homeR);
  addIfInside(homeQ + 2, homeR + 1);
  addIfInside(homeQ, homeR - 1);
  addIfInside(homeQ + 1, homeR + 2);

  return Array.from(unique.values());
}

/** 주성이 현재 신규/유배 보호막 상태인지 판정 */
export function isPlayerUnderNewbieShield(
  player: Pick<PlayerEntity, "newbieShieldUntil"> | null | undefined,
  nowMs = Date.now()
): boolean {
  if (!player?.newbieShieldUntil) return false;
  const untilMs = new Date(player.newbieShieldUntil).getTime();
  return Number.isFinite(untilMs) && untilMs > nowMs;
}

/** 보호막 잔여 시간 라벨 포맷 (예: "58분", "11시간") */
export function formatNewbieShieldRemaining(
  player: Pick<PlayerEntity, "newbieShieldUntil"> | null | undefined,
  nowMs = Date.now()
): string | null {
  if (!player?.newbieShieldUntil) return null;
  const remainMs = new Date(player.newbieShieldUntil).getTime() - nowMs;
  if (!Number.isFinite(remainMs) || remainMs <= 0) return null;
  const totalMin = Math.ceil(remainMs / 60_000);
  if (totalMin >= 120) {
    return `${Math.floor(totalMin / 60)}시간`;
  }
  return `${totalMin}분`;
}
