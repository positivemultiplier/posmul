import type { HexTileEntity, ResourceKind, TerrainType } from "@/domain/entities/game-models";
import { DEFAULT_TILE_DEFENDER_POWER_BY_LEVEL } from "./player-loop-config";
import {
  resolveProvinceZoneAtCoord,
  S1_PROVINCE_REGIONS,
  S1_STRATEGIC_GATES,
  S1_TIER_RADIUS_RATIOS,
  type S1ProvinceRegion,
  type S1StrategicGate,
} from "./s1-province-map";

/**
 * 《삼국지: 천하결전》 S1 10주(출생 6주 · 자원 3주 · 중앙 사예·낙양) + 9대 전략 관문
 * 120×120 결정론적 사각 다이아몬드 월드맵 단일 진실(SSOT)
 * - 외부 의존성 0 (순수 TS)
 * - 3계층 동심원 산맥·황하/장강 자연 방어선 + 9대 관문 단일 병목(4방향 계단 터널) 보장
 */

export const CHEONHA_MAP_SIZE = 120;

export const CHEONHA_FACTION_SPAWN_COORDS = {
  SHU: { q: 24, r: 84 }, // 익주 성도 평원 (서남 출생주)
  WEI: { q: 60, r: 21 }, // 유주 북방 평원 (북부 출생주)
  WU: { q: 95, r: 84 },  // 서주·양주 평원 (동남 출생주)
} as const;

export const CHEONHA_DEFAULT_HOME_COORD = CHEONHA_FACTION_SPAWN_COORDS.SHU;

export interface CheonhaCapitalNode {
  readonly id: string;
  readonly code: string;
  readonly regionId: string;
  readonly regionName: string;
  readonly capitalName: string;
  readonly level: number;
  readonly tier: 1 | 2 | 3;
  readonly q: number;
  readonly r: number;
  readonly hegemonyPoints: number;
  readonly hegemonyQuotaBonus: number;
  readonly provinceTier: S1ProvinceRegion["tier"];
}

export interface CheonhaGateNode {
  readonly id: string;
  readonly name: string;
  readonly level: 11 | 16;
  readonly connects: S1StrategicGate["connects"];
  readonly openHourIn72h: number;
  readonly q: number;
  readonly r: number;
}

export interface CheonhaS1TileSpec {
  readonly q: number;
  readonly r: number;
  readonly terrain: TerrainType;
  readonly passable: boolean;
  readonly resourceLevel: number;
  readonly isRoad: boolean;
  readonly region: S1ProvinceRegion;
  readonly capital: CheonhaCapitalNode | null;
  readonly gate: CheonhaGateNode | null;
}

function clampIdx(v: number, mapSize: number): number {
  return Math.max(0, Math.min(mapSize - 1, Math.round(v)));
}

function hashCoord(q: number, r: number, salt = 0): number {
  let h = ((q * 73856093) ^ (r * 19349663) ^ (salt * 83492791)) >>> 0;
  h = ((h ^ (h >>> 16)) * 0x45d9f3b) >>> 0;
  h = (h ^ (h >>> 16)) >>> 0;
  return h;
}

/** 두 정수 격자점을 상·하·좌·우 4방향 1칸 단위로만 잇는 결정론적 계단 경로 */
function walk4Dir(
  from: { readonly q: number; readonly r: number },
  to: { readonly q: number; readonly r: number }
): Array<{ readonly q: number; readonly r: number }> {
  const path: Array<{ readonly q: number; readonly r: number }> = [{ q: from.q, r: from.r }];
  let cq = from.q;
  let cr = from.r;
  const totalQ = Math.abs(to.q - from.q);
  const totalR = Math.abs(to.r - from.r);
  const stepQ = to.q >= from.q ? 1 : -1;
  const stepR = to.r >= from.r ? 1 : -1;
  let doneQ = 0;
  let doneR = 0;

  while (cq !== to.q || cr !== to.r) {
    if (cq === to.q) {
      cr += stepR;
      doneR += 1;
    } else if (cr === to.r) {
      cq += stepQ;
      doneQ += 1;
    } else {
      const ratioQ = (doneQ + 0.5) / Math.max(1, totalQ);
      const ratioR = (doneR + 0.5) / Math.max(1, totalR);
      if (ratioQ <= ratioR) {
        cq += stepQ;
        doneQ += 1;
      } else {
        cr += stepR;
        doneR += 1;
      }
    }
    path.push({ q: cq, r: cr });
  }
  return path;
}

/** 10대 주부(낙양 Lv.20 · 자원주부 Lv.15 · 출생주부 Lv.10) 정수 좌표 목록 */
export function getCheonhaS1Capitals(mapSize = CHEONHA_MAP_SIZE): ReadonlyArray<CheonhaCapitalNode> {
  return S1_PROVINCE_REGIONS.map((region) => {
    const q = clampIdx(region.centerRatioQ * mapSize, mapSize);
    const r = clampIdx(region.centerRatioR * mapSize, mapSize);
    const tier: 1 | 2 | 3 =
      region.tier === "SILI_CORE" ? 1 : region.tier === "RESOURCE" ? 2 : 3;
    return {
      id: `s1-city-${region.id}`,
      code: `S1_LV${region.capitalLevel}_${region.id.toUpperCase()}`,
      regionId: region.id,
      regionName: region.name,
      capitalName: region.capitalName,
      level: region.capitalLevel,
      tier,
      q,
      r,
      hegemonyPoints: region.hegemonyPoints,
      hegemonyQuotaBonus: region.hegemonyQuotaBonus,
      provinceTier: region.tier,
    };
  });
}

/** 9대 전략 관문·나루터 (Lv.11 6관문 · Lv.16 3사예관문) 정수 좌표 목록 */
export function getCheonhaS1Gates(mapSize = CHEONHA_MAP_SIZE): ReadonlyArray<CheonhaGateNode> {
  return S1_STRATEGIC_GATES.map((gate) => ({
    id: gate.id,
    name: gate.name,
    level: gate.level,
    connects: gate.connects,
    openHourIn72h: gate.openHourIn72h,
    q: clampIdx(gate.ratioQ * mapSize, mapSize),
    r: clampIdx(gate.ratioR * mapSize, mapSize),
  }));
}

interface CheonhaLayoutCache {
  readonly mapSize: number;
  readonly capitals: ReadonlyArray<CheonhaCapitalNode>;
  readonly gates: ReadonlyArray<CheonhaGateNode>;
  readonly capitalByKey: ReadonlyMap<string, CheonhaCapitalNode>;
  readonly capitalProtectedKeys: ReadonlySet<string>;
  readonly siegeFoundationKeys: ReadonlySet<string>;
  readonly gateByKey: ReadonlyMap<string, CheonhaGateNode>;
  readonly gateRoadKeys: ReadonlySet<string>;
  readonly canyonWallKeys: ReadonlySet<string>;
  readonly spawnSafeKeys: ReadonlySet<string>;
}

const layoutCacheBySize = new Map<number, CheonhaLayoutCache>();

function getOrBuildLayout(mapSize: number): CheonhaLayoutCache {
  const cached = layoutCacheBySize.get(mapSize);
  if (cached) return cached;

  const half = mapSize / 2;
  const capitals = getCheonhaS1Capitals(mapSize);
  const gates = getCheonhaS1Gates(mapSize);

  const capitalByKey = new Map<string, CheonhaCapitalNode>();
  const capitalProtectedKeys = new Set<string>();
  const siegeFoundationKeys = new Set<string>();
  for (const c of capitals) {
    capitalByKey.set(`${c.q},${c.r}`, c);
    const pad = c.tier === 1 ? 3 : 2;
    for (let dr = -pad; dr <= pad; dr++) {
      for (let dq = -pad; dq <= pad; dq++) {
        capitalProtectedKeys.add(`${c.q + dq},${c.r + dr}`);
      }
    }
    // MOD-07: 4방위 공성 부지 중심(±4, 낙양 ±5)은 Lv.1 실타일로 고정하고 인접 1칸을 평지 안전 구역으로 보호
    const fDist = c.tier === 1 ? 5 : 4;
    for (const [fdq, fdr] of [
      [0, -fDist],
      [0, fDist],
      [-fDist, 0],
      [fDist, 0],
    ] as const) {
      const fq = clampIdx(c.q + fdq, mapSize);
      const fr = clampIdx(c.r + fdr, mapSize);
      siegeFoundationKeys.add(`${fq},${fr}`);
      for (let dr = -1; dr <= 1; dr++) {
        for (let dq = -1; dq <= 1; dq++) {
          capitalProtectedKeys.add(`${fq + dq},${fr + dr}`);
        }
      }
    }
  }

  const gateByKey = new Map<string, CheonhaGateNode>();
  const gateRoadKeys = new Set<string>();
  const canyonWallKeys = new Set<string>();

  // 1) 9대 전략 관문 각각에 대해 방어선 링을 수직 관통하는 4방향 계단 터널 구축
  for (const gate of gates) {
    const gKey = `${gate.q},${gate.r}`;
    gateByKey.set(gKey, gate);

    const vx = gate.q - half;
    const vy = gate.r - half;
    const dist = Math.max(1, Math.hypot(vx, vy));
    const ux = vx / dist;
    const uy = vy / dist;
    const ringR = (gate.level >= 16 ? S1_TIER_RADIUS_RATIOS.SILI_CORE : S1_TIER_RADIUS_RATIOS.RESOURCE) * half;

    const outerDist = Math.max(dist, ringR) + 5;
    const innerDist = Math.max(4, Math.min(dist, ringR) - 5);
    const outerPt = { q: clampIdx(half + ux * outerDist, mapSize), r: clampIdx(half + uy * outerDist, mapSize) };
    const innerPt = { q: clampIdx(half + ux * innerDist, mapSize), r: clampIdx(half + uy * innerDist, mapSize) };

    const outerPath = walk4Dir(outerPt, gate);
    const innerPath = walk4Dir(gate, innerPt);

    for (const pt of outerPath) gateRoadKeys.add(`${pt.q},${pt.r}`);
    for (const pt of innerPath) gateRoadKeys.add(`${pt.q},${pt.r}`);

    // 관문 주변 8방향(직접 진입/진출 칸 제외) + 터널 링 교차부 옆 칸을 협곡 암벽으로 막아 우회 차단
    for (let dr = -1; dr <= 1; dr++) {
      for (let dq = -1; dq <= 1; dq++) {
        if (dq === 0 && dr === 0) continue;
        const wk = `${gate.q + dq},${gate.r + dr}`;
        if (!gateRoadKeys.has(wk)) {
          canyonWallKeys.add(wk);
        }
      }
    }
    const ringRatio = gate.level >= 16 ? S1_TIER_RADIUS_RATIOS.SILI_CORE : S1_TIER_RADIUS_RATIOS.RESOURCE;
    for (const pt of [...outerPath, ...innerPath]) {
      const ptDistRatio = Math.hypot((pt.q - half) / half, (pt.r - half) / half);
      const nearGate = Math.abs(pt.q - gate.q) + Math.abs(pt.r - gate.r) <= 3;
      const nearRing = Math.abs(ptDistRatio - ringRatio) <= 0.045;
      if (!nearGate && !nearRing) continue;
      for (const [dq, dr] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const nk = `${pt.q + dq},${pt.r + dr}`;
        if (!gateRoadKeys.has(nk) && !gateByKey.has(nk) && !capitalProtectedKeys.has(nk)) {
          canyonWallKeys.add(nk);
        }
      }
    }
  }

  // 2) 세력 스폰 명당 + 재기 안전 좌표 + 레거시(16,102) 주변 반경 3칸 초보 개척지 보호
  const safeAnchors: ReadonlyArray<{ readonly q: number; readonly r: number }> = [
    CHEONHA_FACTION_SPAWN_COORDS.SHU,
    CHEONHA_FACTION_SPAWN_COORDS.WEI,
    CHEONHA_FACTION_SPAWN_COORDS.WU,
    { q: 27, r: 82 },
    { q: 22, r: 78 },
    { q: 28, r: 86 },
    { q: 64, r: 22 },
    { q: 94, r: 36 },
    { q: 56, r: 22 },
    { q: 92, r: 82 },
    { q: 60, r: 98 },
    { q: 90, r: 86 },
    { q: 16, r: 102 },
  ];
  const spawnSafeKeys = new Set<string>();
  for (const anchor of safeAnchors) {
    const aq = clampIdx((anchor.q / CHEONHA_MAP_SIZE) * mapSize, mapSize);
    const ar = clampIdx((anchor.r / CHEONHA_MAP_SIZE) * mapSize, mapSize);
    for (let dr = -3; dr <= 3; dr++) {
      for (let dq = -3; dq <= 3; dq++) {
        spawnSafeKeys.add(`${aq + dq},${ar + dr}`);
      }
    }
  }

  const built: CheonhaLayoutCache = {
    mapSize,
    capitals,
    gates,
    capitalByKey,
    capitalProtectedKeys,
    siegeFoundationKeys,
    gateByKey,
    gateRoadKeys,
    canyonWallKeys,
    spawnSafeKeys,
  };
  layoutCacheBySize.set(mapSize, built);
  return built;
}

function isOnRadialBorder(
  distTiles: number,
  deg: number,
  borderAngles: ReadonlyArray<number>,
  halfThicknessTiles: number
): boolean {
  for (const bDeg of borderAngles) {
    let diff = Math.abs(deg - bDeg);
    if (diff > 180) diff = 360 - diff;
    if (diff > 45) continue;
    const perp = distTiles * Math.sin((diff * Math.PI) / 180);
    if (perp <= halfThicknessTiles) return true;
  }
  return false;
}

/**
 * 천하결전 S1 120×120 대륙의 단일 타일 (q, r) 지형·권역·관문·자원 레벨 결정론적 계산 (O(1))
 */
export function resolveCheonhaS1Tile(
  q: number,
  r: number,
  mapSize = CHEONHA_MAP_SIZE
): CheonhaS1TileSpec {
  const safeQ = clampIdx(q, mapSize);
  const safeR = clampIdx(r, mapSize);
  const key = `${safeQ},${safeR}`;
  const layout = getOrBuildLayout(mapSize);
  const zone = resolveProvinceZoneAtCoord(safeQ, safeR, mapSize);

  // 1) 10대 주부 중심 타일
  const capital = layout.capitalByKey.get(key) ?? null;
  if (capital) {
    return {
      q: safeQ,
      r: safeR,
      terrain: "CITY",
      passable: true,
      resourceLevel: Math.min(10, Math.max(5, Math.round(capital.level / 2))),
      isRoad: false,
      region: zone.region,
      capital,
      gate: null,
    };
  }

  // 2) 9대 전략 관문 정중앙 (PASS 병목 요새)
  const gate = layout.gateByKey.get(key) ?? null;
  if (gate) {
    return {
      q: safeQ,
      r: safeR,
      terrain: "PASS",
      passable: true,
      resourceLevel: gate.level >= 16 ? 9 : 6,
      isRoad: true,
      region: zone.region,
      capital: null,
      gate,
    };
  }

  // 3) 관문 진입·진출 4방향 가도 (반드시 통행 가능)
  if (layout.gateRoadKeys.has(key)) {
    return {
      q: safeQ,
      r: safeR,
      terrain: "PLAIN",
      passable: true,
      resourceLevel: zone.region.tier === "SILI_CORE" ? 6 : zone.region.tier === "RESOURCE" ? 4 : 2,
      isRoad: true,
      region: zone.region,
      capital: null,
      gate: null,
    };
  }

  // 3-B) MOD-07 NPC 성채 4방위 공성 부지 중심: 실타일 점령 대상(Lv.1 평야, 수비군 최소화)
  if (layout.siegeFoundationKeys.has(key)) {
    return {
      q: safeQ,
      r: safeR,
      terrain: "PLAIN",
      passable: true,
      resourceLevel: 1,
      isRoad: false,
      region: zone.region,
      capital: null,
      gate: null,
    };
  }

  // 4) 주부 외곽 풋프린트 보호 평야 / 스폰 안전 초보 개척지
  const isProtectedCapitalPad = layout.capitalProtectedKeys.has(key);
  const isSpawnSafe = layout.spawnSafeKeys.has(key);
  const h = hashCoord(safeQ, safeR, 11);
  const hLv = hashCoord(safeQ, safeR, 29);

  if (!isProtectedCapitalPad && !isSpawnSafe) {
    // 5) 관문 양옆 협곡 암벽 (우회 원천 차단)
    if (layout.canyonWallKeys.has(key)) {
      return {
        q: safeQ,
        r: safeR,
        terrain: "MOUNTAIN",
        passable: false,
        resourceLevel: 1,
        isRoad: false,
        region: zone.region,
        capital: null,
        gate: null,
      };
    }

    const half = mapSize / 2;
    const dx = safeQ - half;
    const dy = safeR - half;
    const distTiles = Math.hypot(dx, dy);
    const distRatio = distTiles / half;
    const deg = ((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360;

    // 6) 사예 2차 천험 방어선 (distRatio ≈ 0.24, 두께 3.1칸 4방향 완전 밀폐)
    if (Math.abs(distRatio - S1_TIER_RADIUS_RATIOS.SILI_CORE) <= 0.026) {
      const isYellowRiver = deg < 105 || deg > 315;
      return {
        q: safeQ,
        r: safeR,
        terrain: isYellowRiver ? "RIVER" : "MOUNTAIN",
        passable: false,
        resourceLevel: 1,
        isRoad: false,
        region: zone.region,
        capital: null,
        gate: null,
      };
    }

    // 7) 자원주 1차 천험 방어선 (distRatio ≈ 0.54, 두께 3.1칸 4방향 완전 밀폐)
    if (Math.abs(distRatio - S1_TIER_RADIUS_RATIOS.RESOURCE) <= 0.026) {
      const isRiverBelt = deg >= 325 || deg <= 75 || (deg >= 115 && deg <= 195);
      return {
        q: safeQ,
        r: safeR,
        terrain: isRiverBelt ? "RIVER" : "MOUNTAIN",
        passable: false,
        resourceLevel: 1,
        isRoad: false,
        region: zone.region,
        capital: null,
        gate: null,
      };
    }

    // 8) 출생 6주 간 방사형 국경 산맥·지류 (초반 6시작주 독립 성장 보장)
    if (
      distRatio > S1_TIER_RADIUS_RATIOS.RESOURCE + 0.02 &&
      isOnRadialBorder(distTiles, deg, [30, 90, 150, 210, 270, 330], 1.3)
    ) {
      const isSouthRiver = Math.abs(deg - 150) < 12;
      return {
        q: safeQ,
        r: safeR,
        terrain: isSouthRiver ? "RIVER" : "MOUNTAIN",
        passable: false,
        resourceLevel: 1,
        isRoad: false,
        region: zone.region,
        capital: null,
        gate: null,
      };
    }

    // 9) 자원 3주 간 방사형 산맥·황하 (중간 0.39R 부근 내륙 회랑 개방)
    if (
      distRatio > S1_TIER_RADIUS_RATIOS.SILI_CORE + 0.025 &&
      distRatio < S1_TIER_RADIUS_RATIOS.RESOURCE - 0.025 &&
      Math.abs(distRatio - 0.39) > 0.032 &&
      isOnRadialBorder(distTiles, deg, [0, 120, 240], 1.25)
    ) {
      const isNorthRiver = deg < 20 || deg > 340;
      return {
        q: safeQ,
        r: safeR,
        terrain: isNorthRiver ? "RIVER" : "MOUNTAIN",
        passable: false,
        resourceLevel: 1,
        isRoad: false,
        region: zone.region,
        capital: null,
        gate: null,
      };
    }

    // 10) 주 내부 개활지 확보: 랜덤 산봉우리 제거(0%) — 천험 방어선·관문 협곡만 유지해 개척 편의성 확보
  }

  // 11) 주 내부 개활지 (평야 36% + 4대 자원지 64% 균등 분포)
  const roll = h % 100;
  let terrain: TerrainType = "PLAIN";
  if (!isProtectedCapitalPad) {
    if (roll < 36) terrain = "PLAIN";
    else if (roll < 52) terrain = "FARM";
    else if (roll < 68) terrain = "FOREST";
    else if (roll < 84) terrain = "IRON";
    else terrain = "QUARRY";
  }

  // 12) 3존(출생주·자원주·사예) 정통 SLG 가중 자원 레벨 분포
  const lvRoll = hLv % 100;
  let resourceLevel = 1;
  if (isSpawnSafe) {
    resourceLevel = 1 + (hLv % 3); // 스폰 인접: Lv.1~3 초보자 개척 보장
  } else if (zone.region.tier === "SILI_CORE") {
    // 3존(사예·낙양): Lv.6(8%) · Lv.7(20%) · Lv.8(30%) · Lv.9(26%) · Lv.10(16%) — 고레벨(Lv.8~10) 72% 집중
    if (lvRoll < 8) resourceLevel = 6;
    else if (lvRoll < 28) resourceLevel = 7;
    else if (lvRoll < 58) resourceLevel = 8;
    else if (lvRoll < 84) resourceLevel = 9;
    else resourceLevel = 10;
  } else if (zone.region.tier === "RESOURCE") {
    // 2존(자원 3주): Lv.4(10%) · Lv.5(24%) · Lv.6(28%) · Lv.7(22%) · Lv.8(12%) · Lv.9(4%) — Lv.1~3·Lv.10 없음
    if (lvRoll < 10) resourceLevel = 4;
    else if (lvRoll < 34) resourceLevel = 5;
    else if (lvRoll < 62) resourceLevel = 6;
    else if (lvRoll < 84) resourceLevel = 7;
    else if (lvRoll < 96) resourceLevel = 8;
    else resourceLevel = 9;
  } else {
    // 1존(출생 6주): Lv.1(14%) · Lv.2(18%) · Lv.3(22%) · Lv.4(22%) · Lv.5(15%) · Lv.6(7%) · 희귀 Lv.7(2%) — Lv.8~10 없음
    if (lvRoll < 14) resourceLevel = 1;
    else if (lvRoll < 32) resourceLevel = 2;
    else if (lvRoll < 54) resourceLevel = 3;
    else if (lvRoll < 76) resourceLevel = 4;
    else if (lvRoll < 91) resourceLevel = 5;
    else if (lvRoll < 98) resourceLevel = 6;
    else resourceLevel = 7;
  }

  return {
    q: safeQ,
    r: safeR,
    terrain,
    passable: true,
    resourceLevel: terrain === "PLAIN" ? Math.min(3, resourceLevel) : resourceLevel,
    isRoad: false,
    region: zone.region,
    capital: null,
    gate: null,
  };
}

/**
 * MOD-03 Sparse Delta 지연 실체화용 결정론적 단일 타일 시드 산출 (서버·클라이언트 SSOT)
 * - 유효 좌표(0 <= q,r < mapSize 정수) 밖이면 null 반환
 * - 클라이언트 resolveSingleCheonhaS1HexTile과 100% 동일한 지형·자원·수비력 산출
 */
export function buildProceduralHexTileSeed(
  seasonId: string,
  q: number,
  r: number,
  mapSize = CHEONHA_MAP_SIZE
): HexTileEntity | null {
  if (!Number.isInteger(q) || !Number.isInteger(r)) return null;
  if (q < 0 || r < 0 || q >= mapSize || r >= mapSize) return null;

  const spec = resolveCheonhaS1Tile(q, r, mapSize);
  const resourceType: ResourceKind | null =
    spec.terrain === "FARM"
      ? "FOOD"
      : spec.terrain === "FOREST"
        ? "WOOD"
        : spec.terrain === "IRON"
          ? "IRON"
          : spec.terrain === "QUARRY"
            ? "STONE"
            : null;
  const lv = Math.max(1, Math.min(10, spec.resourceLevel));
  const garrisonPower = !spec.passable
    ? 0
    : spec.gate
      ? spec.gate.level >= 16
        ? 18000
        : 10000
      : (DEFAULT_TILE_DEFENDER_POWER_BY_LEVEL[lv] ?? 1200);

  return {
    seasonId,
    q: spec.q,
    r: spec.r,
    terrain: spec.terrain,
    resourceType,
    resourceLevel: lv,
    ownerPlayerId: null,
    ownerAllianceId: null,
    cityId: null,
    garrisonPower,
    isRoad: spec.isRoad,
  };
}
