import {
  getHexClusterCoords,
  getMainCastleFootprintCoords,
} from "@/domain/services/map-footprint-policy";
import { HexCoord, SQUARE_DIRECTIONS } from "@/domain/value-objects/hex-coord";

/**
 * PosMul 삼국지 SLG 2:1 아이소메트릭 사각 다이아몬드(4방향) 월드맵 단일 투영 상수 (SSOT)
 * - 순수 HTML5 2D Canvas 전용 (외부 WebGL/Pixi 의존성 0)
 * - 타일 비율 2:1 (W = MAP_TILE_SIZE * 2 = 88px, H = MAP_TILE_SIZE = 44px)
 * - 모든 2D 렌더 패스와 마우스 클릭 히트테스트가 이 상수를 공유해 0.00px 좌표 일치 보장
 */
export const MAP_TILE_SIZE = 44;
/** 기존 코드 호환용 별칭 (실제 규격은 4방향 사각 다이아몬드 세로 높이 44px) */
export const MAP_HEX_SIZE = MAP_TILE_SIZE;
export const MAP_ISO_Y = 1.0;

export interface WorldCameraState {
  readonly x: number;
  readonly y: number;
  readonly zoom: number;
}

export function colorNumToRgba(colorNum: number, alpha: number): string {
  const r = (colorNum >> 16) & 255;
  const g = (colorNum >> 8) & 255;
  const b = colorNum & 255;
  return `rgba(${r},${g},${b},${alpha.toFixed(3)})`;
}

/** 정수/소수(2×2 주성 중심 등) 어느 좌표가 들어와도 예외 없이 정확한 픽셀 좌표 반환 */
export function resolveFocusWorldPixel(
  focus: { readonly q: number; readonly r: number; readonly centerSpan2x2?: boolean },
  tileSize: number = MAP_TILE_SIZE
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
export function getSquareDiamondVertices(
  cx: number,
  cy: number,
  tileSize: number
): Array<{ x: number; y: number }> {
  const halfW = tileSize;
  const halfH = tileSize * 0.5;
  return [
    { x: cx, y: cy - halfH },
    { x: cx + halfW, y: cy },
    { x: cx, y: cy + halfH },
    { x: cx - halfW, y: cy },
  ];
}

/** 기존 호출부 호환용 별칭 (실제 반환값은 4꼭짓점 사각 다이아몬드) */
export const getHexVertices = getSquareDiamondVertices;

function tracePolygon2D(
  ctx: CanvasRenderingContext2D,
  verts: ReadonlyArray<{ readonly x: number; readonly y: number }>
): void {
  if (verts.length === 0) return;
  ctx.beginPath();
  ctx.moveTo(verts[0]!.x, verts[0]!.y);
  for (let i = 1; i < verts.length; i++) {
    ctx.lineTo(verts[i]!.x, verts[i]!.y);
  }
  ctx.closePath();
}

/**
 * 사각 멀티타일(황성 5×5 / 주부·주성 3×3 / 유저 주성 2×2) 실제 타일 경계에 1px 오차 없이
 * 딱 맞춰 세우는 순수 HTML5 2D Canvas 외곽 성벽 · 석판 광장 · 코너 망루 렌더러
 */
export function drawSquareClusterFortressWall2D(params: {
  readonly ctx: CanvasRenderingContext2D;
  readonly centerQ: number;
  readonly centerR: number;
  readonly radius: number;
  readonly bannerColorNum: number;
  readonly kind: "IMPERIAL_CITY" | "PROVINCIAL_CITY" | "HOME_CASTLE";
  readonly isUnderSiege?: boolean;
}): void {
  const { ctx, centerQ, centerR, radius, bannerColorNum, kind, isUnderSiege = false } = params;
  const cluster =
    kind === "HOME_CASTLE"
      ? getMainCastleFootprintCoords(centerQ, centerR)
      : getHexClusterCoords(centerQ, centerR, radius);
  const clusterSet = new Set(cluster.map((pt) => `${pt.q},${pt.r}`));

  const plazaColor =
    kind === "IMPERIAL_CITY" ? 0x8f7e5f : kind === "PROVINCIAL_CITY" ? 0x7e7159 : 0x6b6754;
  const plazaAlpha = kind === "HOME_CASTLE" ? 0.34 : 0.48;

  ctx.save();

  // 1. 점유 타일(5×5 / 3×3 / 2×2) 내측 석조 성내 광장 채움
  ctx.fillStyle = colorNumToRgba(plazaColor, plazaAlpha * 0.85);
  ctx.strokeStyle = colorNumToRgba(0xe6d4a8, 0.16);
  ctx.lineWidth = 0.65;
  for (const pt of cluster) {
    const { x, y } = new HexCoord(pt.q, pt.r).toPixel(MAP_TILE_SIZE);
    const verts = getSquareDiamondVertices(x, y, MAP_TILE_SIZE - 1.4);
    tracePolygon2D(ctx, verts);
    ctx.fill();
    ctx.stroke();
  }

  // 2. 클러스터 최외곽 사각 변 수집 (이웃 타일 침범 차단 인셋 MAP_TILE_SIZE - 4.6)
  const outerEdges: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
  const towerPoints = new Map<string, { x: number; y: number }>();

  for (const pt of cluster) {
    const { x, y } = new HexCoord(pt.q, pt.r).toPixel(MAP_TILE_SIZE);
    const verts = getSquareDiamondVertices(x, y, MAP_TILE_SIZE - 4.6);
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

  const strokeEdges = (
    dx: number,
    dy: number,
    lineWidth: number,
    color: number,
    alpha: number
  ) => {
    ctx.beginPath();
    for (const e of outerEdges) {
      ctx.moveTo(e.x1 + dx, e.y1 + dy);
      ctx.lineTo(e.x2 + dx, e.y2 + dy);
    }
    ctx.lineCap = "round";
    ctx.lineWidth = lineWidth;
    ctx.strokeStyle = colorNumToRgba(color, alpha);
    ctx.stroke();
  };

  strokeEdges(1.5, 2.0, wallWidth + 1.6, 0x0b0f0a, 0.42);
  strokeEdges(0, 0, wallWidth, 0x3b352c, 0.96);
  strokeEdges(0, -1.0, crenelWidth, 0xc5b28e, 0.92);
  strokeEdges(0, -1.6, 1.4, trimColor, isUnderSiege ? 0.95 : 0.85);

  // 3. 외곽 성벽 꼭짓점 석조 망루 탑
  const towerR = kind === "IMPERIAL_CITY" ? 3.8 : kind === "PROVINCIAL_CITY" ? 3.0 : 2.1;
  let idx = 0;
  for (const p of towerPoints.values()) {
    idx += 1;
    if (kind === "IMPERIAL_CITY" && idx % 2 !== 0) continue;

    ctx.fillStyle = colorNumToRgba(0x0a0d09, 0.38);
    ctx.beginPath();
    ctx.arc(p.x + 1.0, p.y + 1.4, towerR + 0.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = colorNumToRgba(0x5c5140, 0.98);
    ctx.beginPath();
    ctx.arc(p.x, p.y - 1.0, towerR, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = colorNumToRgba(0xd8c39b, 0.95);
    ctx.beginPath();
    ctx.arc(p.x, p.y - 1.4, towerR * 0.6, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = colorNumToRgba(trimColor, 0.95);
    ctx.beginPath();
    ctx.arc(p.x, p.y - 1.4, towerR * 0.28, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

/** 중원 성채 간 자연스러운 곡선 황토 오솔길 (순수 HTML5 2D Canvas 렌더) */
export function drawImperialRoadNetwork2D(
  ctx: CanvasRenderingContext2D,
  segments: ReadonlyArray<
    readonly [{ readonly x: number; readonly y: number }, { readonly x: number; readonly y: number }]
  >
): void {
  if (segments.length === 0) return;

  const traceCurves = () => {
    ctx.beginPath();
    segments.forEach(([p1, p2], idx) => {
      const mx = (p1.x + p2.x) * 0.5;
      const my = (p1.y + p2.y) * 0.5;
      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      const bend = (idx % 2 === 0 ? 1 : -1) * 0.08;
      const cx = mx - dy * bend;
      const cy = my + dx * bend;
      ctx.moveTo(p1.x, p1.y);
      ctx.quadraticCurveTo(cx, cy, p2.x, p2.y);
    });
  };

  ctx.save();
  ctx.lineCap = "round";

  traceCurves();
  ctx.lineWidth = 9.0;
  ctx.strokeStyle = colorNumToRgba(0x6b5b3e, 0.16);
  ctx.stroke();

  traceCurves();
  ctx.lineWidth = 4.2;
  ctx.strokeStyle = colorNumToRgba(0xbba57a, 0.22);
  ctx.stroke();

  ctx.restore();
}
