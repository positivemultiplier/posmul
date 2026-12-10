import * as PIXI from "pixi.js";
import { getHexClusterCoords } from "@/domain/services/map-footprint-policy";
import { HEX_DIRECTIONS, HexCoord } from "@/domain/value-objects/hex-coord";

/**
 * PosMul 삼국지 SLG 2.5D 정통 쿼터뷰 월드맵 단일 투영 상수 (SSOT)
 * - 지면/육각/강물/도로는 MAP_ISO_Y (0.70) 쿼터뷰로 기울여 원근감 형성
 * - 건물/산/나무 스프라이트는 scaleY = scale / MAP_ISO_Y 로 수직 보정해 2.5D 입체 오버행 구현
 * - 모든 렌더러와 마우스 클릭 히트테스트가 이 상수를 공유해 0.00px 좌표 일치 보장
 */
export const MAP_HEX_SIZE = 34;
export const MAP_ISO_Y = 0.7;

const DIR_TO_HEX_EDGE: ReadonlyArray<readonly [number, number]> = [
  [5, 0],
  [4, 5],
  [3, 4],
  [2, 3],
  [1, 2],
  [0, 1],
];

export function getHexVertices(cx: number, cy: number, radius: number): Array<{ x: number; y: number }> {
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 180) * (60 * i - 30);
    pts.push({ x: cx + radius * Math.cos(angle), y: cy + radius * Math.sin(angle) });
  }
  return pts;
}

/**
 * 멀티타일(19타일 황성 / 7타일 주부 / 7타일 유저 주성) 실제 타일 경계에 1px 오차 없이
 * 딱 맞춰 세우는 정통 삼국지 SLG 외곽 성벽 · 석판 광장 · 모서리 망루 렌더러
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
  const cluster = getHexClusterCoords(centerQ, centerR, radius);
  const clusterSet = new Set(cluster.map((pt) => `${pt.q},${pt.r}`));

  const plazaColor =
    kind === "IMPERIAL_CITY" ? 0x8f7e5f : kind === "PROVINCIAL_CITY" ? 0x7e7159 : 0x6b6754;
  const plazaAlpha = kind === "HOME_CASTLE" ? 0.34 : 0.48;

  // 1. 점유 타일 전체(19칸 또는 7칸) 석조 성내 광장 바닥 채움
  for (const pt of cluster) {
    const { x, y } = new HexCoord(pt.q, pt.r).toPixel(MAP_HEX_SIZE);
    const verts = getHexVertices(x, y, MAP_HEX_SIZE - 0.3);
    const flat = verts.flatMap((v) => [v.x, v.y]);
    g.poly(flat, true).fill({ color: plazaColor, alpha: plazaAlpha });
    // 내부 구획 석판 격자선
    g.poly(flat, true).stroke({ width: 0.7, color: 0xe6d4a8, alpha: 0.16 });
  }

  // 2. 클러스터 최외곽 육각 변(Perimeter Edges) 추출 → 실제 타일 테두리에 묵직한 석조 성벽 구축!
  const outerEdges: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
  const towerPoints = new Map<string, { x: number; y: number }>();

  for (const pt of cluster) {
    const { x, y } = new HexCoord(pt.q, pt.r).toPixel(MAP_HEX_SIZE);
    const verts = getHexVertices(x, y, MAP_HEX_SIZE - 0.8);
    for (let i = 0; i < 6; i++) {
      const d = HEX_DIRECTIONS[i];
      if (!d) continue;
      if (clusterSet.has(`${pt.q + d.dq},${pt.r + d.dr}`)) continue;
      const edge = DIR_TO_HEX_EDGE[i];
      if (!edge) continue;
      const p1 = verts[edge[0]];
      const p2 = verts[edge[1]];
      if (!p1 || !p2) continue;
      outerEdges.push({ x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y });
      towerPoints.set(`${Math.round(p1.x / 4)},${Math.round(p1.y / 4)}`, p1);
    }
  }

  const wallWidth = kind === "IMPERIAL_CITY" ? 9.5 : kind === "PROVINCIAL_CITY" ? 7.6 : 5.4;
  const crenelWidth = kind === "IMPERIAL_CITY" ? 4.6 : kind === "PROVINCIAL_CITY" ? 3.8 : 2.6;
  const trimColor = isUnderSiege ? 0xf97316 : bannerColorNum;

  // 성벽 그림자 + 짙은 화강암 외벽 기단
  for (const e of outerEdges) {
    g.moveTo(e.x1 + 2.5, e.y1 + 3.2).lineTo(e.x2 + 2.5, e.y2 + 3.2);
  }
  g.stroke({ width: wallWidth + 3.2, color: 0x0b0f0a, alpha: 0.45, cap: "round" });

  for (const e of outerEdges) {
    g.moveTo(e.x1, e.y1).lineTo(e.x2, e.y2);
  }
  g.stroke({ width: wallWidth, color: 0x3b352c, alpha: 0.96, cap: "round" });

  // 밝은 성벽 상단 성가퀴(여장)
  for (const e of outerEdges) {
    g.moveTo(e.x1, e.y1 - 1.2).lineTo(e.x2, e.y2 - 1.2);
  }
  g.stroke({ width: crenelWidth, color: 0xc5b28e, alpha: 0.92, cap: "round" });

  // 세력 깃발색 또는 공성 화염 경계 트리밍
  for (const e of outerEdges) {
    g.moveTo(e.x1, e.y1 - 2.0).lineTo(e.x2, e.y2 - 2.0);
  }
  g.stroke({ width: 1.8, color: trimColor, alpha: isUnderSiege ? 0.95 : 0.85, cap: "round" });

  // 3. 외곽 성벽 꼭짓점 원형 석조 망루 탑(Bastion Towers)
  const towerR = kind === "IMPERIAL_CITY" ? 6.2 : kind === "PROVINCIAL_CITY" ? 5.0 : 3.6;
  let idx = 0;
  for (const p of towerPoints.values()) {
    idx += 1;
    // 19타일 황성은 꼭짓점이 많아 격칸마다 웅장한 대형 망루 배치, 7타일은 주요 코너 배치
    if (kind === "IMPERIAL_CITY" && idx % 2 !== 0) continue;
    if (kind === "HOME_CASTLE" && idx % 2 !== 0) continue;
    g.circle(p.x + 1.5, p.y + 2.2, towerR + 1.2).fill({ color: 0x0a0d09, alpha: 0.42 });
    g.circle(p.x, p.y - 1.2, towerR).fill({ color: 0x5c5140, alpha: 0.98 });
    g.circle(p.x, p.y - 1.8, towerR * 0.62).fill({ color: 0xd8c39b, alpha: 0.95 });
    g.circle(p.x, p.y - 1.8, towerR * 0.28).fill({ color: trimColor, alpha: 0.95 });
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
  const radius = tier === 1 ? MAP_HEX_SIZE * 2.25 : tier === 2 ? MAP_HEX_SIZE * 1.78 : MAP_HEX_SIZE * 1.42;
  const verts = getHexVertices(cx, cy, radius);
  const flatOuter = verts.flatMap((v) => [v.x, v.y]);
  g.ellipse(cx + 8, cy + 12, radius * 1.05, radius * 0.92).fill({ color: 0x0a1008, alpha: 0.28 });
  g.poly(flatOuter, true).stroke({ width: 1.5, color: bannerColorNum, alpha: 0.5 });
}

/** 중원 성채 간 황토·석조 대도로망 (3단 자연 블렌딩) */
export function drawImperialRoadNetwork(
  g: PIXI.Graphics,
  segments: ReadonlyArray<readonly [{ readonly x: number; readonly y: number }, { readonly x: number; readonly y: number }]>
): void {
  // 1. 도로 가장자리 흙길 음영
  for (const [p1, p2] of segments) {
    g.moveTo(p1.x, p1.y).lineTo(p2.x, p2.y);
  }
  g.stroke({ width: 10.5, color: 0x5d4c32, alpha: 0.42, cap: "round" });

  // 2. 따뜻한 황토 노면
  for (const [p1, p2] of segments) {
    g.moveTo(p1.x, p1.y).lineTo(p2.x, p2.y);
  }
  g.stroke({ width: 6.2, color: 0xc2ab7e, alpha: 0.54, cap: "round" });

  // 3. 중앙 밝은 석판 마차길
  for (const [p1, p2] of segments) {
    g.moveTo(p1.x, p1.y).lineTo(p2.x, p2.y);
  }
  g.stroke({ width: 2.2, color: 0xe6d4a8, alpha: 0.48, cap: "round" });
}
