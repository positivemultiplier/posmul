import {
  DEFAULT_3LANE_CONFIG,
  resolveMountain3LaneTile,
} from "@/domain/services/mountain-3lane-map.service";
import { resolveProvinceZoneAtCoord } from "@/domain/services/s1-province-map";
import {
  CHEONHA_MAP_SIZE,
  getCheonhaS1Gates,
} from "@/domain/services/cheonha-s1-world.service";

export interface IsoProjectionViewport {
  readonly width: number;
  readonly height: number;
  readonly mapSize: number;
  /** 부분 확대(예: 36×36) 시 중심 좌표. 생략 시 맵 정중앙 ((mapSize-1)/2, (mapSize-1)/2) */
  readonly centerQ?: number;
  readonly centerR?: number;
  /** 표시할 격자 반경 스팬(전체 맵이면 mapSize - 1, 36×36 확대면 36) */
  readonly spanTiles?: number;
  /** 캔버스 가장자리 여백 비율 (기본 0.92 → 좌우상하 4% 여백) */
  readonly paddingScale?: number;
}

export interface IsoPixelPoint {
  readonly x: number;
  readonly y: number;
}

export interface ThreeLaneZoneSummary {
  readonly zoneLabel: string;
  readonly terrainLabel: string;
  readonly nearestCityName: string;
  readonly nearestCityDist: number;
}

export interface CheonhaZoneSummary {
  readonly regionId: string;
  readonly regionName: string;
  readonly tierLabel: string;
  readonly capitalName: string;
  readonly capitalLevel: number;
  readonly maxResourceLevel: number;
  readonly nearestGateName: string;
  readonly nearestGateLevel: 11 | 16;
  readonly nearestGateDist: number;
}

function clampCoord(value: number, maxIdx: number): number {
  return Math.max(0, Math.min(maxIdx, value));
}

function resolveViewportParams(vp: IsoProjectionViewport) {
  const maxIdx = Math.max(1, vp.mapSize - 1);
  const mid = maxIdx * 0.5;
  const cq = vp.centerQ ?? mid;
  const cr = vp.centerR ?? mid;
  const span = Math.max(1, vp.spanTiles ?? maxIdx);
  const pad = vp.paddingScale ?? 0.92;
  const halfW = Math.max(1, vp.width * 0.5 * pad);
  const halfH = Math.max(1, vp.height * 0.5 * pad);
  return { maxIdx, cq, cr, span, halfW, halfH };
}

/**
 * 메인 2D 맵(HexCoord.toPixel: x = (q - r) * S, y = (q + r) * S/2)과
 * 동서남북 방위가 100% 일치하는 45° 아이소메트릭 다이아몬드 투영 (SSOT)
 * - 북쪽(12시): (0, 0) / 탑 코너 (12, 12)
 * - 동쪽(3시): (mapSize-1, 0) / 홍진영 본진 (108, 10)
 * - 남쪽(6시): (mapSize-1, mapSize-1) / 바텀 코너 (107, 107)
 * - 서쪽(9시): (0, mapSize-1) / 청진영 본진 (10, 108) & 내 주성 (16, 102)
 */
export function projectIsoMapCoord(
  q: number,
  r: number,
  vp: IsoProjectionViewport
): IsoPixelPoint {
  const { cq, cr, span, halfW, halfH } = resolveViewportParams(vp);
  const dq = q - cq;
  const dr = r - cr;
  const nx = (dq - dr) / span;
  const ny = (dq + dr) / span;
  return {
    x: vp.width * 0.5 + nx * halfW,
    y: vp.height * 0.5 + ny * halfH,
  };
}

/**
 * 45° 아이소메트릭 미니맵·천하지도 클릭 픽셀을 격자 좌표 (q, r)로 오차 0칸 역변환
 */
export function unprojectIsoMapCoord(
  px: number,
  py: number,
  vp: IsoProjectionViewport
): { readonly q: number; readonly r: number } {
  const { maxIdx, cq, cr, span, halfW, halfH } = resolveViewportParams(vp);
  const nx = (px - vp.width * 0.5) / halfW;
  const ny = (py - vp.height * 0.5) / halfH;
  const dq = ((ny + nx) * 0.5) * span;
  const dr = ((ny - nx) * 0.5) * span;
  return {
    q: clampCoord(Math.round(cq + dq), maxIdx),
    r: clampCoord(Math.round(cr + dr), maxIdx),
  };
}

/**
 * 전체 맵 외곽 4꼭짓점의 다이아몬드 픽셀 좌표 반환: [상(북), 우(동), 하(남), 좌(서)]
 */
export function getIsoDiamondCorners(
  vp: IsoProjectionViewport
): readonly [IsoPixelPoint, IsoPixelPoint, IsoPixelPoint, IsoPixelPoint] {
  const maxIdx = Math.max(1, vp.mapSize - 1);
  return [
    projectIsoMapCoord(0, 0, vp),
    projectIsoMapCoord(maxIdx, 0, vp),
    projectIsoMapCoord(maxIdx, maxIdx, vp),
    projectIsoMapCoord(0, maxIdx, vp),
  ];
}

/**
 * 현재 카메라 좌표 (q, r)의 실제 3라인 지형 및 최근접 성채 요약 산출
 * (미니맵·우측 하단 배지 단일 출처 — 유령 10주 동심원 텍스트 불일치 해소)
 */
export function describeThreeLaneZoneAtCoord(
  q: number,
  r: number,
  cities: ReadonlyArray<{ readonly name: string; readonly centerQ: number; readonly centerR: number }>,
  mapSize = DEFAULT_3LANE_CONFIG.mapSize
): ThreeLaneZoneSummary {
  const maxIdx = Math.max(1, mapSize - 1);
  const safeQ = clampCoord(Math.round(q), maxIdx);
  const safeR = clampCoord(Math.round(r), maxIdx);
  const cfg = mapSize === DEFAULT_3LANE_CONFIG.mapSize
    ? DEFAULT_3LANE_CONFIG
    : { ...DEFAULT_3LANE_CONFIG, mapSize };
  const sparse = resolveMountain3LaneTile(safeQ, safeR, cfg);

  let zoneLabel = "산맥 지대";
  if (sparse.lane === "CORE") {
    zoneLabel = safeQ < mapSize / 2 ? "청진영 본진 권역" : "홍진영 본진 권역";
  } else if (sparse.lane === "TOP") {
    zoneLabel = "탑 라인 (북부)";
  } else if (sparse.lane === "MID") {
    zoneLabel = "미드 라인 (중앙)";
  } else if (sparse.lane === "BOT") {
    zoneLabel = "바텀 라인 (남부)";
  } else if (sparse.lane === "ROAM_PASS") {
    zoneLabel = "산맥 샛길 (로밍 관문)";
  }

  const terrainLabel =
    sparse.terrain === "MOUNTAIN"
      ? "산맥"
      : sparse.terrain === "RIVER"
        ? "강"
        : sparse.terrain === "PASS"
          ? "관문"
          : sparse.terrain === "FARM"
            ? "농지"
            : sparse.terrain === "FOREST"
              ? "삼림"
              : sparse.terrain === "IRON"
                ? "철광"
                : sparse.terrain === "QUARRY"
                  ? "석산"
                  : "평야";

  let nearestCityName = "낙양";
  let nearestCityDist = Number.POSITIVE_INFINITY;
  for (const c of cities) {
    const dist = Math.abs(c.centerQ - safeQ) + Math.abs(c.centerR - safeR);
    if (dist < nearestCityDist) {
      nearestCityDist = dist;
      nearestCityName = c.name.replace(/^★\s*/, "");
    }
  }
  if (!Number.isFinite(nearestCityDist)) {
    nearestCityDist = Math.abs(Math.floor(mapSize / 2) - safeQ) + Math.abs(Math.floor(mapSize / 2) - safeR);
  }

  return {
    zoneLabel,
    terrainLabel,
    nearestCityName,
    nearestCityDist,
  };
}

/**
 * 현재 카메라 좌표 (q, r)의 《삼국지: 천하결전》 S1 10주 행정 구역 및 최인접 전략 관문 요약 산출
 * (미니맵 · 천하지도 · 우측 하단 배지 · 빈 땅/이주 인스펙터 단일 진실)
 */
export function describeCheonhaZoneAtCoord(
  q: number,
  r: number,
  mapSize = CHEONHA_MAP_SIZE
): CheonhaZoneSummary {
  const maxIdx = Math.max(1, mapSize - 1);
  const safeQ = clampCoord(Math.round(q), maxIdx);
  const safeR = clampCoord(Math.round(r), maxIdx);
  const { region } = resolveProvinceZoneAtCoord(safeQ, safeR, mapSize);
  const gates = getCheonhaS1Gates(mapSize);

  let nearestGateName = "호로관";
  let nearestGateLevel: 11 | 16 = 16;
  let nearestGateDist = Number.POSITIVE_INFINITY;
  for (const g of gates) {
    const dist = Math.abs(g.q - safeQ) + Math.abs(g.r - safeR);
    if (dist < nearestGateDist) {
      nearestGateDist = dist;
      nearestGateName = g.name;
      nearestGateLevel = g.level;
    }
  }

  return {
    regionId: region.id,
    regionName: region.name,
    tierLabel: region.tierLabel,
    capitalName: region.capitalName,
    capitalLevel: region.capitalLevel,
    maxResourceLevel: region.maxResourceLevel,
    nearestGateName,
    nearestGateLevel,
    nearestGateDist: Number.isFinite(nearestGateDist) ? nearestGateDist : 0,
  };
}
