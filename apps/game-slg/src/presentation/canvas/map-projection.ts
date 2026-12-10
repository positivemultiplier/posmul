import * as PIXI from "pixi.js";

/**
 * PosMul 삼국지 SLG 2.5D 정통 쿼터뷰 월드맵 단일 투영 상수 (SSOT)
 * - 지면/육각/강물/도로는 MAP_ISO_Y (0.70) 쿼터뷰로 기울여 원근감 형성
 * - 건물/산/나무 스프라이트는 scaleY = scale / MAP_ISO_Y 로 수직 보정해 2.5D 입체 오버행 구현
 * - 모든 렌더러와 마우스 클릭 히트테스트가 이 상수를 공유해 0.00px 좌표 일치 보장
 */
export const MAP_HEX_SIZE = 34;
export const MAP_ISO_Y = 0.7;

export function getHexVertices(cx: number, cy: number, radius: number): Array<{ x: number; y: number }> {
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 180) * (60 * i - 30);
    pts.push({ x: cx + radius * Math.cos(angle), y: cy + radius * Math.sin(angle) });
  }
  return pts;
}

/**
 * 정통 삼국지 SLG 성채 석조 광장·접촉 그림자·세력 권위 링
 * - 고밀도 회화풍 CITY_V2 성곽이 주인공으로 빛나도록 도식적 외벽을 걷어내고
 *   따뜻한 석판 광장 + 자연 접촉 그림자 + 은은한 세력 권위 테두리만 정교하게 받쳐줌
 */
export function drawCityFortressRampart(
  g: PIXI.Graphics,
  cx: number,
  cy: number,
  tier: number,
  bannerColorNum: number
): void {
  const radius = tier === 1 ? MAP_HEX_SIZE * 2.25 : tier === 2 ? MAP_HEX_SIZE * 1.78 : MAP_HEX_SIZE * 1.42;
  const verts = getHexVertices(cx, cy, radius);
  const innerVerts = getHexVertices(cx, cy, radius * 0.88);
  const flatOuter = verts.flatMap((v) => [v.x, v.y]);
  const flatInner = innerVerts.flatMap((v) => [v.x, v.y]);

  // 1. 부드러운 성곽 접촉 그림자
  g.ellipse(cx + 8, cy + 12, radius * 1.05, radius * 0.92).fill({ color: 0x0a1008, alpha: 0.32 });

  // 2. 성채 외곽 따뜻한 황토·석판 광장 바닥 (초원과 자연 블렌딩)
  g.poly(flatOuter, true).fill({ color: 0x7c6f55, alpha: 0.48 });
  g.poly(flatInner, true).fill({ color: 0x9b8b6c, alpha: 0.42 });

  // 3. 세력 권위 테두리 (얇고 품격 있는 2중 선)
  g.poly(flatOuter, true).stroke({ width: 2.2, color: 0x2f281c, alpha: 0.52 });
  g.poly(flatInner, true).stroke({ width: 1.4, color: bannerColorNum, alpha: 0.62 });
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
