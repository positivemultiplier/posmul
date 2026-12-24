import * as PIXI from "pixi.js";
import {
  getHexClusterCoords,
  getMainCastleFootprintCoords,
} from "@/domain/services/map-footprint-policy";
import { HexCoord, SQUARE_DIRECTIONS } from "@/domain/value-objects/hex-coord";

/**
 * PosMul 삼국지 SLG 2:1 아이소메트릭 사각 다이아몬드 월드맵 단일 투영 상수 (SSOT)
 * - 타일 비율 2:1 (W = MAP_HEX_SIZE * 2 = 88px, H = MAP_HEX_SIZE = 44px)
 * - 2:1 원근이 좌표 투영(toPixel)과 512×256 타일 에셋 자체에 내장되어 MAP_ISO_Y = 1.0 유지
 * - 모든 렌더러와 마우스 클릭 히트테스트가 이 상수를 공유해 0.00px 좌표 일치 보장
 */
export const MAP_HEX_SIZE = 44;
export const MAP_ISO_Y = 1.0;

/** #1 안전 투영: 정수/소수(2×2 주성 중심 등) 어느 좌표가 들어와도 HexCoord 정수 예외 없이 정확한 픽셀 좌표 반환 */
export function resolveFocusWorldPixel(
  focus: { readonly q: number; readonly r: number; readonly centerSpan2x2?: boolean },
  tileSize: number = MAP_HEX_SIZE
): { readonly x: number; readonly y: number } {
  const fq = focus.centerSpan2x2 ? focus.q + 0.5 : focus.q;
  const fr = focus.centerSpan2x2 ? focus.r + 0.5 : focus.r;
  return {
    x: (fq - fr) * tileSize,
    y: (fq + fr) * (tileSize * 0.5),
  };
}

/**
 * 사각 다이아몬드 4방향 인접 → 꼭짓점 변(Edge) 매핑
 * - 꼭짓점 순서: 0=상(N), 1=우(E), 2=하(S), 3=좌(W)
 * - SQUARE_DIRECTIONS: 0=(+1,0)[우하:E-S], 1=(0,+1)[좌하:S-W], 2=(-1,0)[좌상:W-N], 3=(0,-1)[우상:N-E]
 */
export const DIR_TO_SQUARE_EDGE: ReadonlyArray<readonly [number, number]> = [
  [1, 2],
  [2, 3],
  [3, 0],
  [0, 1],
];

/** 사각 다이아몬드(2:1 비율) 4꼭짓점 반환: [상(N), 우(E), 하(S), 좌(W)] */
export function getHexVertices(cx: number, cy: number, tileSize: number): Array<{ x: number; y: number }> {
  const halfW = tileSize;
  const halfH = tileSize * 0.5;
  return [
    { x: cx, y: cy - halfH },
    { x: cx + halfW, y: cy },
    { x: cx, y: cy + halfH },
    { x: cx - halfW, y: cy },
  ];
}

/**
 * 사각 멀티타일(황성 5×5 / 주부·주성 3×3 / 유저 주성 2×2) 실제 타일 경계에 1px 오차 없이
 * 딱 맞춰 세우는 정통 삼국지 SLG 외곽 성벽 · 석판 광장 · 코너 망루 렌더러
 */
export function drawHexClusterFortressWall(params: {
  readonly g: PIXI.Graphics;
  readonly centerQ: number;
  readonly centerR: number;
  readonly radius: number;
  readonly bannerColorNum: number;
  readonly kind: "IMPERIAL_CITY" | "PROVINCIAL_CITY" | "HOME_CASTLE";
  readonly isUnderSiege?: boolean;
}): void {
  const { g, centerQ, centerR, radius, bannerColorNum, kind, isUnderSiege = false } = params;
  const cluster =
    kind === "HOME_CASTLE"
      ? getMainCastleFootprintCoords(centerQ, centerR)
      : getHexClusterCoords(centerQ, centerR, radius);
  const clusterSet = new Set(cluster.map((pt) => `${pt.q},${pt.r}`));

  const plazaColor =
    kind === "IMPERIAL_CITY" ? 0x8f7e5f : kind === "PROVINCIAL_CITY" ? 0x7e7159 : 0x6b6754;
  const plazaAlpha = kind === "HOME_CASTLE" ? 0.34 : 0.48;

  // 1. 점유 타일(5×5 / 3×3 / 2×2) 내측 석조 성내 광장 채움 (이웃 타일·숫자 침범 차단)
  for (const pt of cluster) {
    const { x, y } = new HexCoord(pt.q, pt.r).toPixel(MAP_HEX_SIZE);
    const verts = getHexVertices(x, y, MAP_HEX_SIZE - 1.4);
    const flat = verts.flatMap((v) => [v.x, v.y]);
    g.poly(flat, true).fill({ color: plazaColor, alpha: plazaAlpha * 0.85 });
    g.poly(flat, true).stroke({ width: 0.65, color: 0xe6d4a8, alpha: 0.16 });
  }

  // 2. 클러스터 최외곽 사각 변을 타일 내측으로 인셋(MAP_HEX_SIZE - 4.6)하여 성벽·망루가 이웃 타일 경계 밖으로 나가지 않게 구축
  const outerEdges: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
  const towerPoints = new Map<string, { x: number; y: number }>();

  for (const pt of cluster) {
    const { x, y } = new HexCoord(pt.q, pt.r).toPixel(MAP_HEX_SIZE);
    const verts = getHexVertices(x, y, MAP_HEX_SIZE - 4.6);
    for (let i = 0; i < SQUARE_DIRECTIONS.length; i++) {
      const d = SQUARE_DIRECTIONS[i];
      if (!d) continue;
      if (clusterSet.has(`${pt.q + d.dq},${pt.r + d.dr}`)) continue;
      const edge = DIR_TO_SQUARE_EDGE[i];
      if (!edge) continue;
      const p1 = verts[edge[0]];
      const p2 = verts[edge[1]];
      if (!p1 || !p2) continue;
      outerEdges.push({ x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y });
      towerPoints.set(`${Math.round(p1.x / 4)},${Math.round(p1.y / 4)}`, p1);
    }
  }

  const wallWidth = kind === "IMPERIAL_CITY" ? 5.8 : kind === "PROVINCIAL_CITY" ? 4.6 : 3.2;
  const crenelWidth = kind === "IMPERIAL_CITY" ? 2.6 : kind === "PROVINCIAL_CITY" ? 2.2 : 1.5;
  const trimColor = isUnderSiege ? 0xf97316 : bannerColorNum;

  for (const e of outerEdges) {
    g.moveTo(e.x1 + 1.5, e.y1 + 2.0).lineTo(e.x2 + 1.5, e.y2 + 2.0);
  }
  g.stroke({ width: wallWidth + 1.6, color: 0x0b0f0a, alpha: 0.42, cap: "round" });

  for (const e of outerEdges) {
    g.moveTo(e.x1, e.y1).lineTo(e.x2, e.y2);
  }
  g.stroke({ width: wallWidth, color: 0x3b352c, alpha: 0.96, cap: "round" });

  for (const e of outerEdges) {
    g.moveTo(e.x1, e.y1 - 1.0).lineTo(e.x2, e.y2 - 1.0);
  }
  g.stroke({ width: crenelWidth, color: 0xc5b28e, alpha: 0.92, cap: "round" });

  for (const e of outerEdges) {
    g.moveTo(e.x1, e.y1 - 1.6).lineTo(e.x2, e.y2 - 1.6);
  }
  g.stroke({ width: 1.4, color: trimColor, alpha: isUnderSiege ? 0.95 : 0.85, cap: "round" });

  // 3. 외곽 성벽 꼭짓점 석조 망루 탑(컴팩트 규격으로 이웃 타일 침범 차단)
  const towerR = kind === "IMPERIAL_CITY" ? 3.8 : kind === "PROVINCIAL_CITY" ? 3.0 : 2.1;
  let idx = 0;
  for (const p of towerPoints.values()) {
    idx += 1;
    if (kind === "IMPERIAL_CITY" && idx % 2 !== 0) continue;
    g.circle(p.x + 1.0, p.y + 1.4, towerR + 0.8).fill({ color: 0x0a0d09, alpha: 0.38 });
    g.circle(p.x, p.y - 1.0, towerR).fill({ color: 0x5c5140, alpha: 0.98 });
    g.circle(p.x, p.y - 1.4, towerR * 0.6).fill({ color: 0xd8c39b, alpha: 0.95 });
    g.circle(p.x, p.y - 1.4, towerR * 0.28).fill({ color: trimColor, alpha: 0.95 });
  }
}

/** 하위 호환용 단일 호출 래퍼 */
export function drawCityFortressRampart(
  g: PIXI.Graphics,
  cx: number,
  cy: number,
  tier: number,
  bannerColorNum: number
): void {
  const radius = tier === 1 ? MAP_HEX_SIZE * 2.5 : tier === 2 ? MAP_HEX_SIZE * 1.65 : MAP_HEX_SIZE * 1.35;
  const verts = getHexVertices(cx, cy, radius);
  const flatOuter = verts.flatMap((v) => [v.x, v.y]);
  g.poly(flatOuter, true).stroke({ width: 1.5, color: bannerColorNum, alpha: 0.5 });
}

/** 중원 성채 간 자연스러운 곡선 황토 오솔길 (초원 지형과 부드럽게 블렌딩) */
export function drawImperialRoadNetwork(
  g: PIXI.Graphics,
  segments: ReadonlyArray<readonly [{ readonly x: number; readonly y: number }, { readonly x: number; readonly y: number }]>
): void {
  const drawCurvedPath = (p1: { readonly x: number; readonly y: number }, p2: { readonly x: number; readonly y: number }, idx: number) => {
    const mx = (p1.x + p2.x) * 0.5;
    const my = (p1.y + p2.y) * 0.5;
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const bend = (idx % 2 === 0 ? 1 : -1) * 0.08;
    const cx = mx - dy * bend;
    const cy = my + dx * bend;
    g.moveTo(p1.x, p1.y).quadraticCurveTo(cx, cy, p2.x, p2.y);
  };

  // 외곽 부드러운 흙길 가장자리 (자연 블렌딩)
  segments.forEach(([p1, p2], idx) => drawCurvedPath(p1, p2, idx));
  g.stroke({ width: 9.0, color: 0x6b5b3e, alpha: 0.16, cap: "round" });

  // 중앙 은은한 황토길
  segments.forEach(([p1, p2], idx) => drawCurvedPath(p1, p2, idx));
  g.stroke({ width: 4.2, color: 0xbba57a, alpha: 0.22, cap: "round" });
}
