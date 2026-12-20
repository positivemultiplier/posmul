import type { TerrainType } from "../entities/game-models";
import type { FactionSide, LaneId } from "./arena-tournament.service";

export type Mountain3LanePresetId = "MVP_120" | "MEDIUM_300" | "FULL_1000";

export interface Mountain3LaneMapConfig {
  readonly presetId: Mountain3LanePresetId;
  readonly label: string;
  readonly mapSize: number;
  readonly chunkSize: number;
  readonly corridorHalfWidth: number;
  readonly passHalfWidth: number;
  readonly seed: number;
}

export interface AoiChunkCoord {
  readonly chunkX: number;
  readonly chunkY: number;
  readonly key: string;
}

export interface SparseMountainTile {
  readonly q: number;
  readonly r: number;
  readonly terrain: TerrainType;
  readonly lane: LaneId | "CORE" | "ROAM_PASS" | null;
  readonly passable: boolean;
  readonly resourceLevel: number;
  readonly chunk: AoiChunkCoord;
}

export type Mountain3LaneCityKind = "CORE" | "LANE_CITY" | "BUFF_CITY";

export interface Mountain3LaneCityNode {
  readonly id: string;
  readonly name: string;
  readonly lane: LaneId | "CORE";
  readonly orderInLane: number; // 1~5 (본진 핵심성은 0)
  readonly kind: Mountain3LaneCityKind;
  readonly isBuffCity: boolean;
  readonly initialOwnerSide: FactionSide | null;
  readonly q: number;
  readonly r: number;
  readonly aoiChunk: AoiChunkCoord;
  /** 현재 32×32 메인 월드맵 카메라 연동용 비례 투영 좌표 */
  readonly world32Coord: { readonly q: number; readonly r: number };
}

export const AOI_CHUNK_SIZE = 32;

/** 명세서 3.2 활성 구역 스케일링 프리셋 (동일 Sparse Grid 로직 공유) */
export const MOUNTAIN_3LANE_PRESETS: Readonly<
  Record<Mountain3LanePresetId, Mountain3LaneMapConfig>
> = {
  MVP_120: {
    presetId: "MVP_120",
    label: "MVP 소규모 3라인 (120×120)",
    mapSize: 120,
    chunkSize: AOI_CHUNK_SIZE,
    corridorHalfWidth: 4.5,
    passHalfWidth: 1.8,
    seed: 202603,
  },
  MEDIUM_300: {
    presetId: "MEDIUM_300",
    label: "중규모 3라인 (300×300)",
    mapSize: 300,
    chunkSize: AOI_CHUNK_SIZE,
    corridorHalfWidth: 9.0,
    passHalfWidth: 3.0,
    seed: 202603,
  },
  FULL_1000: {
    presetId: "FULL_1000",
    label: "풀 스케일 3라인 (1000×1000)",
    mapSize: 1000,
    chunkSize: AOI_CHUNK_SIZE,
    corridorHalfWidth: 24.0,
    passHalfWidth: 6.0,
    seed: 202603,
  },
};

export const DEFAULT_3LANE_CONFIG = MOUNTAIN_3LANE_PRESETS.MVP_120;

/** 32×32 AOI 청크 좌표 계산 (명세서 3.3 Supabase Realtime 보호 규칙) */
export function getAoiChunkCoord(
  q: number,
  r: number,
  chunkSize = AOI_CHUNK_SIZE
): AoiChunkCoord {
  const chunkX = Math.floor(q / chunkSize);
  const chunkY = Math.floor(r / chunkSize);
  return { chunkX, chunkY, key: `${chunkX}:${chunkY}` };
}

/** 카메라 중심 기준 3×3 (최대 9개) AOI 구독 청크 목록 반환 */
export function getVisibleAoiChunks(
  centerQ: number,
  centerR: number,
  mapSize = DEFAULT_3LANE_CONFIG.mapSize,
  chunkSize = AOI_CHUNK_SIZE
): ReadonlyArray<AoiChunkCoord> {
  const center = getAoiChunkCoord(centerQ, centerR, chunkSize);
  const maxChunk = Math.floor((mapSize - 1) / chunkSize);
  const out: AoiChunkCoord[] = [];
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const cx = center.chunkX + dx;
      const cy = center.chunkY + dy;
      if (cx < 0 || cy < 0 || cx > maxChunk || cy > maxChunk) continue;
      out.push({ chunkX: cx, chunkY: cy, key: `${cx}:${cy}` });
    }
  }
  return out;
}

/** 점 (px, py)에서 선분 (ax, ay)-(bx, by)까지의 최단 유클리드 거리 */
function distanceToSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 0.0001) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function getNormalizedAnchors(mapSize: number) {
  const s = (ratio: number) => Math.round((mapSize - 1) * ratio);
  return {
    blueCore: { q: s(0.085), r: s(0.915) },
    redCore: { q: s(0.915), r: s(0.085) },
    topCorner: { q: s(0.10), r: s(0.10) },
    botCorner: { q: s(0.90), r: s(0.90) },
    midCenter: { q: s(0.50), r: s(0.50) },
    // 2~3번째 성채 구간의 산맥 샛길(로밍 관문) 양끝점
    topToMidA: { q: s(0.10), r: s(0.38) },
    topToMidB: { q: s(0.38), r: s(0.62) },
    midToBotA: { q: s(0.62), r: s(0.38) },
    midToBotB: { q: s(0.90), r: s(0.62) },
  };
}

/** 120×120 (또는 300/1000) 3라인 좌표를 현재 32×32 메인 맵 카메라 좌표로 비례 투영 */
export function project3LaneToWorld32(
  q: number,
  r: number,
  mapSize = DEFAULT_3LANE_CONFIG.mapSize
): { readonly q: number; readonly r: number } {
  const normQ = Math.max(0, Math.min(1, q / Math.max(1, mapSize - 1)));
  const normR = Math.max(0, Math.min(1, r / Math.max(1, mapSize - 1)));
  return {
    q: Math.round(2 + normQ * 27),
    r: Math.round(2 + normR * 27),
  };
}

/**
 * 명세서 3.3 Sparse Grid 순수 결정론적 지형 계산기
 * - 빈 타일을 DB에 저장하지 않고 (seed, q, r)로 즉시 지형·라인·통행 가능 여부 산출
 * - 약 70~80%를 이동 불가 거대 산맥(MOUNTAIN)으로 구획해 탑/미드/바텀 3라인 전선 고착화
 */
export function resolveMountain3LaneTile(
  q: number,
  r: number,
  config: Mountain3LaneMapConfig = DEFAULT_3LANE_CONFIG
): SparseMountainTile {
  const chunk = getAoiChunkCoord(q, r, config.chunkSize);
  if (q < 0 || r < 0 || q >= config.mapSize || r >= config.mapSize) {
    return { q, r, terrain: "MOUNTAIN", lane: null, passable: false, resourceLevel: 0, chunk };
  }

  const a = getNormalizedAnchors(config.mapSize);
  const w = config.corridorHalfWidth;
  const coreRadius = Math.max(w * 1.45, 6.5);

  const inBlueCore = Math.hypot(q - a.blueCore.q, r - a.blueCore.r) <= coreRadius;
  const inRedCore = Math.hypot(q - a.redCore.q, r - a.redCore.r) <= coreRadius;

  const dTop = Math.min(
    distanceToSegment(q, r, a.blueCore.q, a.blueCore.r, a.topCorner.q, a.topCorner.r),
    distanceToSegment(q, r, a.topCorner.q, a.topCorner.r, a.redCore.q, a.redCore.r)
  );
  const dMid = distanceToSegment(q, r, a.blueCore.q, a.blueCore.r, a.redCore.q, a.redCore.r);
  const dBot = Math.min(
    distanceToSegment(q, r, a.blueCore.q, a.blueCore.r, a.botCorner.q, a.botCorner.r),
    distanceToSegment(q, r, a.botCorner.q, a.botCorner.r, a.redCore.q, a.redCore.r)
  );
  const dPass = Math.min(
    distanceToSegment(q, r, a.topToMidA.q, a.topToMidA.r, a.topToMidB.q, a.topToMidB.r),
    distanceToSegment(q, r, a.midToBotA.q, a.midToBotA.r, a.midToBotB.q, a.midToBotB.r)
  );

  let lane: SparseMountainTile["lane"] = null;
  if (inBlueCore || inRedCore) {
    lane = "CORE";
  } else if (dTop <= w) {
    lane = "TOP";
  } else if (dMid <= w) {
    lane = "MID";
  } else if (dBot <= w) {
    lane = "BOT";
  } else if (dPass <= config.passHalfWidth) {
    lane = "ROAM_PASS";
  }

  if (!lane) {
    return { q, r, terrain: "MOUNTAIN", lane: null, passable: false, resourceLevel: 0, chunk };
  }

  if (lane === "ROAM_PASS") {
    return { q, r, terrain: "PASS", lane, passable: true, resourceLevel: 6, chunk };
  }

  // 결정론적 자원 종류·레벨 분포 (중앙에 가까울수록 고레벨 자원지)
  const hash = Math.abs((q * 73856093) ^ (r * 19349663) ^ config.seed) % 100;
  const distToCenter = Math.hypot(q - a.midCenter.q, r - a.midCenter.r) / (config.mapSize * 0.7);
  const resourceLevel = Math.max(1, Math.min(9, Math.round(9 - distToCenter * 7)));

  let terrain: TerrainType = "PLAIN";
  if (hash < 16) terrain = "FARM";
  else if (hash < 30) terrain = "FOREST";
  else if (hash < 42) terrain = "IRON";
  else if (hash < 52) terrain = "QUARRY";

  return { q, r, terrain, lane, passable: true, resourceLevel, chunk };
}

/** 이동 불가 산맥(MOUNTAIN) 차단 검증 */
export function canMoveOnMountain3Lane(
  from: { readonly q: number; readonly r: number },
  to: { readonly q: number; readonly r: number },
  config: Mountain3LaneMapConfig = DEFAULT_3LANE_CONFIG
): { readonly ok: boolean; readonly reason?: string } {
  const fromTile = resolveMountain3LaneTile(from.q, from.r, config);
  const toTile = resolveMountain3LaneTile(to.q, to.r, config);

  if (!fromTile.passable) {
    return { ok: false, reason: "출발 좌표가 이동 불가 산맥(MOUNTAIN)입니다." };
  }
  if (!toTile.passable) {
    return {
      ok: false,
      reason: `(${to.q}, ${to.r})는 이동 불가 거대 산맥으로 차단되어 라인 우회가 불가능합니다.`,
    };
  }
  // 직선 경로 상에 산맥이 가로막고 있는지도 샘플링 검증
  const steps = Math.max(Math.abs(to.q - from.q), Math.abs(to.r - from.r));
  for (let s = 1; s < steps; s++) {
    const mq = Math.round(from.q + ((to.q - from.q) * s) / steps);
    const mr = Math.round(from.r + ((to.r - from.r) * s) / steps);
    if (!resolveMountain3LaneTile(mq, mr, config).passable) {
      return {
        ok: false,
        reason: `이동 경로 (${mq}, ${mr})가 거대 산맥에 가로막혀 있습니다. 샛길 관문을 경유하세요.`,
      };
    }
  }
  return { ok: true };
}

/**
 * 명세서 4.2: 각 라인당 5성(총 15성, 3번째 성 = 버프성) + 청/홍 양 진영 핵심성 2개 = 총 17성 생성
 */
export function createMountain3LaneCities(
  config: Mountain3LaneMapConfig = DEFAULT_3LANE_CONFIG
): ReadonlyArray<Mountain3LaneCityNode> {
  const a = getNormalizedAnchors(config.mapSize);
  const lerp = (
    p1: { q: number; r: number },
    p2: { q: number; r: number },
    t: number
  ) => ({
    q: Math.round(p1.q + (p2.q - p1.q) * t),
    r: Math.round(p1.r + (p2.r - p1.r) * t),
  });

  const makeCity = (params: {
    id: string;
    name: string;
    lane: LaneId | "CORE";
    orderInLane: number;
    kind: Mountain3LaneCityKind;
    initialOwnerSide: FactionSide | null;
    coord: { q: number; r: number };
  }): Mountain3LaneCityNode => ({
    id: params.id,
    name: params.name,
    lane: params.lane,
    orderInLane: params.orderInLane,
    kind: params.kind,
    isBuffCity: params.kind === "BUFF_CITY",
    initialOwnerSide: params.initialOwnerSide,
    q: params.coord.q,
    r: params.coord.r,
    aoiChunk: getAoiChunkCoord(params.coord.q, params.coord.r, config.chunkSize),
    world32Coord: project3LaneToWorld32(params.coord.q, params.coord.r, config.mapSize),
  });

  const topPoints = [
    lerp(a.blueCore, a.topCorner, 0.34),
    lerp(a.blueCore, a.topCorner, 0.72),
    a.topCorner, // 3번째 버프성
    lerp(a.topCorner, a.redCore, 0.28),
    lerp(a.topCorner, a.redCore, 0.66),
  ] as const;

  const midPoints = [
    lerp(a.blueCore, a.redCore, 0.20),
    lerp(a.blueCore, a.redCore, 0.35),
    a.midCenter, // 3번째 버프성 (중앙 핵심 요충)
    lerp(a.blueCore, a.redCore, 0.65),
    lerp(a.blueCore, a.redCore, 0.80),
  ] as const;

  const botPoints = [
    lerp(a.blueCore, a.botCorner, 0.34),
    lerp(a.blueCore, a.botCorner, 0.72),
    a.botCorner, // 3번째 버프성
    lerp(a.botCorner, a.redCore, 0.28),
    lerp(a.botCorner, a.redCore, 0.66),
  ] as const;

  const laneSpecs: ReadonlyArray<{
    readonly lane: LaneId;
    readonly names: readonly [string, string, string, string, string];
    readonly pts: readonly [{ q: number; r: number }, { q: number; r: number }, { q: number; r: number }, { q: number; r: number }, { q: number; r: number }];
  }> = [
    {
      lane: "TOP",
      names: ["탑 1성 · 업성", "탑 2성 · 관도", "탑 3성 · 호로 버프성", "탑 4성 · 진류", "탑 5성 · 복양"],
      pts: topPoints,
    },
    {
      lane: "MID",
      names: ["미드 1성 · 신야", "미드 2성 · 완양", "미드 3성 · 낙양 버프성", "미드 4성 · 허창", "미드 5성 · 홍농"],
      pts: midPoints,
    },
    {
      lane: "BOT",
      names: ["바텀 1성 · 강릉", "바텀 2성 · 오림", "바텀 3성 · 적벽 버프성", "바텀 4성 · 시상에", "바텀 5성 · 건업"],
      pts: botPoints,
    },
  ];

  const cities: Mountain3LaneCityNode[] = [
    makeCity({
      id: "core-blue",
      name: "청진영 핵심성 (성도 본진)",
      lane: "CORE",
      orderInLane: 0,
      kind: "CORE",
      initialOwnerSide: "BLUE",
      coord: a.blueCore,
    }),
    makeCity({
      id: "core-red",
      name: "홍진영 핵심성 (업도 본진)",
      lane: "CORE",
      orderInLane: 0,
      kind: "CORE",
      initialOwnerSide: "RED",
      coord: a.redCore,
    }),
  ];

  for (const spec of laneSpecs) {
    spec.pts.forEach((pt, idx) => {
      const order = idx + 1;
      const isBuff = order === 3;
      const owner: FactionSide | null = order <= 2 ? "BLUE" : order >= 4 ? "RED" : null;
      cities.push(
        makeCity({
          id: `${spec.lane.toLowerCase()}-c${order}`,
          name: spec.names[idx]!,
          lane: spec.lane,
          orderInLane: order,
          kind: isBuff ? "BUFF_CITY" : "LANE_CITY",
          initialOwnerSide: owner,
          coord: pt,
        })
      );
    });
  }

  return cities;
}

/** 120×120 맵의 산맥 차단율(%) 및 회랑 타일 통계 계산 */
export function computeMountain3LaneStats(
  config: Mountain3LaneMapConfig = DEFAULT_3LANE_CONFIG
): {
  readonly totalTiles: number;
  readonly mountainTiles: number;
  readonly passableTiles: number;
  readonly mountainRatioPct: number;
  readonly roamPassTiles: number;
} {
  let mountainTiles = 0;
  let passableTiles = 0;
  let roamPassTiles = 0;
  const n = config.mapSize;
  for (let r = 0; r < n; r++) {
    for (let q = 0; q < n; q++) {
      const t = resolveMountain3LaneTile(q, r, config);
      if (!t.passable) mountainTiles += 1;
      else {
        passableTiles += 1;
        if (t.lane === "ROAM_PASS") roamPassTiles += 1;
      }
    }
  }
  const totalTiles = n * n;
  return {
    totalTiles,
    mountainTiles,
    passableTiles,
    mountainRatioPct: Number(((mountainTiles / Math.max(1, totalTiles)) * 100).toFixed(1)),
    roamPassTiles,
  };
}
