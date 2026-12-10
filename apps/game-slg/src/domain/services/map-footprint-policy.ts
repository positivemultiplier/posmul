import type { CityEntity, HexTileEntity, PlayerEntity } from "../entities/game-models";
import { HexCoord } from "../value-objects/hex-coord";

/**
 * 정통 삼국지 SLG 멀티타일 영지 점유 & 9개 주(州) 대륙 구획 정책 (순수 도메인)
 * - 유저 주성(본성): 중심 1칸 + 인접 6칸 = 정확히 7타일(Radius 1 육각 클러스터)
 * - NPC 황성(Tier 1): 반경 2링 = 19타일 / 주부(Tier 2~3): 반경 1링 = 7타일
 * - 9개 주(출생주 6 + 자원주 2 + 천하 사예 1) 대륙 구획 (40x40 및 64x64 맵 크기 비율 자동 대응)
 */

export const MAIN_CASTLE_FOOTPRINT_RADIUS = 1;
export const MAIN_CASTLE_REQUIRED_TILES = 7;

export interface AxialPoint {
  readonly q: number;
  readonly r: number;
}

export type ProvinceTier = "SPAWN" | "RESOURCE" | "IMPERIAL";

export interface ProvinceSpec {
  readonly code: string;
  readonly name: string;
  readonly capitalName: string;
  readonly tier: ProvinceTier;
  /** 정규화 중심 좌표 (0~1 범위, mapSize와 무관하게 40x40·64x64 모두 호환) */
  readonly normQ: number;
  readonly normR: number;
}

/** 정통 삼국지 9개 주(州) 대륙 마스터 정의 */
export const NINE_PROVINCES: ReadonlyArray<ProvinceSpec> = [
  { code: "SILI", name: "사예 · 낙양", capitalName: "낙양성", tier: "IMPERIAL", normQ: 0.5, normR: 0.5 },
  { code: "YUZHOU", name: "예주 · 허창", capitalName: "허창성", tier: "RESOURCE", normQ: 0.62, normR: 0.6 },
  { code: "YANZHOU", name: "연주 · 복양", capitalName: "복양성", tier: "RESOURCE", normQ: 0.64, normR: 0.38 },
  { code: "HEBEI", name: "하북 · 업성", capitalName: "업성", tier: "SPAWN", normQ: 0.68, normR: 0.2 },
  { code: "GUANZHONG", name: "관중 · 장안", capitalName: "장안성", tier: "SPAWN", normQ: 0.22, normR: 0.42 },
  { code: "XUZHOU", name: "서주 · 하비", capitalName: "하비성", tier: "SPAWN", normQ: 0.84, normR: 0.48 },
  { code: "YIZHOU", name: "파촉 · 성도", capitalName: "성도성", tier: "SPAWN", normQ: 0.18, normR: 0.8 },
  { code: "JINGZHOU", name: "형주 · 양양", capitalName: "양양성", tier: "SPAWN", normQ: 0.48, normR: 0.82 },
  { code: "JIANGDONG", name: "강동 · 건업", capitalName: "건업성", tier: "SPAWN", normQ: 0.82, normR: 0.78 },
];

/** 성채 등급별 점유 반경 (Tier 1 황성 = 반경 2 [19타일], Tier 2~3 = 반경 1 [7타일]) */
export function getCityFootprintRadius(tier: number): number {
  return tier <= 1 ? 2 : 1;
}

/** 중심 좌표로부터 육각 반경 R 이내의 모든 타일 좌표 반환 (R=1 → 7칸, R=2 → 19칸) */
export function getHexClusterCoords(centerQ: number, centerR: number, radius: number): AxialPoint[] {
  const result: AxialPoint[] = [];
  for (let dq = -radius; dq <= radius; dq++) {
    const rMin = Math.max(-radius, -dq - radius);
    const rMax = Math.min(radius, -dq + radius);
    for (let dr = rMin; dr <= rMax; dr++) {
      result.push({ q: centerQ + dq, r: centerR + dr });
    }
  }
  return result;
}

/** 클릭한 타일 (q, r)을 점유하고 있는 멀티타일 NPC 성채(19타일/7타일) 조회 */
export function findOccupyingCity<T extends Pick<CityEntity, "centerQ" | "centerR" | "tier">>(
  q: number,
  r: number,
  cities: ReadonlyArray<T>
): T | null {
  const target = new HexCoord(q, r);
  for (const city of cities) {
    const radius = getCityFootprintRadius(city.tier);
    if (target.distanceTo(new HexCoord(city.centerQ, city.centerR)) <= radius) {
      return city;
    }
  }
  return null;
}

/** 클릭한 타일 (q, r)을 점유하고 있는 7타일(반경 1) 유저/AI 주성(본성) 조회 */
export function findOccupyingHomeCastle<T extends Pick<PlayerEntity, "homeQ" | "homeR">>(
  q: number,
  r: number,
  players: ReadonlyArray<T>
): T | null {
  const target = new HexCoord(q, r);
  for (const p of players) {
    if (target.distanceTo(new HexCoord(p.homeQ, p.homeR)) <= MAIN_CASTLE_FOOTPRINT_RADIUS) {
      return p;
    }
  }
  return null;
}

/** 멀티타일 성채(19/7타일) 외곽 경계 중 어느 한 칸이라도 아군/동맹 영토와 맞닿아 있는지 판별 */
export function isFriendlyAdjacentToCityFootprint(
  city: Pick<CityEntity, "centerQ" | "centerR" | "tier">,
  friendlyKeys: ReadonlySet<string>
): boolean {
  const radius = getCityFootprintRadius(city.tier);
  const cluster = getHexClusterCoords(city.centerQ, city.centerR, radius);
  for (const pt of cluster) {
    if (friendlyKeys.has(`${pt.q},${pt.r}`)) return true;
    const coord = new HexCoord(pt.q, pt.r);
    for (const n of coord.neighbors()) {
      if (friendlyKeys.has(n.key())) return true;
    }
  }
  return false;
}

/** 주어진 좌표가 속한 9개 주(州) 판별 (최근접 주 중심 보로노이 구획) */
export function getProvinceForCoord(q: number, r: number, mapSize = 40): ProvinceSpec {
  const safeSize = Math.max(10, mapSize);
  const nq = q / safeSize;
  const nr = r / safeSize;
  let best = NINE_PROVINCES[0]!;
  let bestDist = Number.POSITIVE_INFINITY;
  for (const prov of NINE_PROVINCES) {
    const d = (nq - prov.normQ) ** 2 + (nr - prov.normR) ** 2;
    if (d < bestDist) {
      bestDist = d;
      best = prov;
    }
  }
  return best;
}

/**
 * 멀티타일 성채(19타일/7타일) 및 유저 주성(7타일) 내부 영지 키 집합 산출
 * - 렌더러가 성채·주성 발밑의 잡다한 소형 자원지 프롭을 자동으로 비워 웅장한 대도시 실루엣을 확보할 때 사용
 */
export function buildReservedStructureFootprintKeys(params: {
  readonly cities: ReadonlyArray<Pick<CityEntity, "centerQ" | "centerR" | "tier">>;
  readonly players: ReadonlyArray<Pick<PlayerEntity, "homeQ" | "homeR">>;
}): {
  readonly cityFootprintKeys: Set<string>;
  readonly castleFootprintKeys: Set<string>;
  readonly allReservedKeys: Set<string>;
} {
  const cityFootprintKeys = new Set<string>();
  const castleFootprintKeys = new Set<string>();
  const allReservedKeys = new Set<string>();

  for (const c of params.cities) {
    const radius = getCityFootprintRadius(c.tier);
    for (const pt of getHexClusterCoords(c.centerQ, c.centerR, radius)) {
      const k = `${pt.q},${pt.r}`;
      cityFootprintKeys.add(k);
      allReservedKeys.add(k);
    }
  }

  for (const p of params.players) {
    for (const pt of getHexClusterCoords(p.homeQ, p.homeR, MAIN_CASTLE_FOOTPRINT_RADIUS)) {
      const k = `${pt.q},${pt.r}`;
      castleFootprintKeys.add(k);
      allReservedKeys.add(k);
    }
  }

  return { cityFootprintKeys, castleFootprintKeys, allReservedKeys };
}

export interface MainCastleEligibility {
  readonly canEstablish: boolean;
  readonly ownedCount: number;
  readonly requiredCount: number;
  readonly blockedByTerrainOrCity: boolean;
  readonly missingCoords: ReadonlyArray<AxialPoint>;
  readonly reason: string;
}

/**
 * 정통 삼국지 SLG 주성(본성) 7타일 건설/천도 자격 검증
 * - 중심 1칸 + 인접 6칸 = 총 7타일 모두 본인이 점령해야 주성 건설/이전 가능
 * - 산맥/강/NPC성채/타 유저 주성 반경(거리 2 이내)과 겹치면 불가
 */
export function evaluateMainCastleEligibility(params: {
  readonly centerQ: number;
  readonly centerR: number;
  readonly playerId: string;
  readonly tilesByKey: ReadonlyMap<string, HexTileEntity>;
  readonly cities: ReadonlyArray<Pick<CityEntity, "centerQ" | "centerR" | "tier">>;
  readonly otherPlayers?: ReadonlyArray<Pick<PlayerEntity, "id" | "homeQ" | "homeR">>;
}): MainCastleEligibility {
  const { centerQ, centerR, playerId, tilesByKey, cities, otherPlayers = [] } = params;
  const cluster = getHexClusterCoords(centerQ, centerR, MAIN_CASTLE_FOOTPRINT_RADIUS);
  const missingCoords: AxialPoint[] = [];
  let ownedCount = 0;
  let blockedByTerrainOrCity = false;

  const reservedCities = new Set<string>();
  for (const c of cities) {
    for (const pt of getHexClusterCoords(c.centerQ, c.centerR, getCityFootprintRadius(c.tier))) {
      reservedCities.add(`${pt.q},${pt.r}`);
    }
  }

  const centerCoord = new HexCoord(centerQ, centerR);
  for (const other of otherPlayers) {
    if (other.id === playerId) continue;
    if (centerCoord.distanceTo(new HexCoord(other.homeQ, other.homeR)) <= 2) {
      blockedByTerrainOrCity = true;
    }
  }

  for (const pt of cluster) {
    const k = `${pt.q},${pt.r}`;
    const tile = tilesByKey.get(k);
    if (
      !tile ||
      tile.terrain === "MOUNTAIN" ||
      tile.terrain === "RIVER" ||
      tile.terrain === "CITY" ||
      reservedCities.has(k)
    ) {
      blockedByTerrainOrCity = true;
      missingCoords.push(pt);
      continue;
    }
    if (tile.ownerPlayerId === playerId) {
      ownedCount += 1;
    } else {
      missingCoords.push(pt);
    }
  }

  if (blockedByTerrainOrCity) {
    return {
      canEstablish: false,
      ownedCount,
      requiredCount: MAIN_CASTLE_REQUIRED_TILES,
      blockedByTerrainOrCity: true,
      missingCoords,
      reason: "산맥·강·성채 또는 타 군주 본성 인접 구역에는 7타일 주성을 세울 수 없습니다.",
    };
  }

  if (ownedCount < MAIN_CASTLE_REQUIRED_TILES) {
    return {
      canEstablish: false,
      ownedCount,
      requiredCount: MAIN_CASTLE_REQUIRED_TILES,
      blockedByTerrainOrCity: false,
      missingCoords,
      reason: `주성 건설/천도는 중심 포함 인접 7타일을 모두 점령해야 합니다. (현재 ${ownedCount}/7칸)`,
    };
  }

  return {
    canEstablish: true,
    ownedCount,
    requiredCount: MAIN_CASTLE_REQUIRED_TILES,
    blockedByTerrainOrCity: false,
    missingCoords: [],
    reason: "7타일 주성 조건 충족! 이 위치에 주성을 건설·천도할 수 있습니다.",
  };
}
