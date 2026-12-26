import { describe, expect, it } from "@jest/globals";
import { HexCoord } from "@/domain/value-objects/hex-coord";
import { MAP_HEX_SIZE } from "../map-projection";
import {
  describeCheonhaZoneAtCoord,
  describeThreeLaneZoneAtCoord,
  getIsoDiamondCorners,
  projectIsoMapCoord,
  unprojectIsoMapCoord,
  type IsoProjectionViewport,
} from "../iso-minimap-projection";

const KEY_COORDS: ReadonlyArray<{ readonly label: string; readonly q: number; readonly r: number }> = [
  { label: "북단 꼭짓점", q: 0, r: 0 },
  { label: "동단 꼭짓점", q: 119, r: 0 },
  { label: "남단 꼭짓점", q: 119, r: 119 },
  { label: "서단 꼭짓점", q: 0, r: 119 },
  { label: "청진영 본진", q: 10, r: 108 },
  { label: "내 주성", q: 16, r: 102 },
  { label: "홍진영 본진", q: 108, r: 10 },
  { label: "탑 코너", q: 12, r: 12 },
  { label: "미드 낙양", q: 60, r: 60 },
  { label: "바텀 코너", q: 107, r: 107 },
];

describe("2D 메인 맵 ↔ 45° 아이소메트릭 미니맵·천하지도 좌표 정합성", () => {
  it("메인 2D 맵 HexCoord.toPixel ↔ fromPixel 왕복 오차가 전 거점에서 0칸이다", () => {
    for (const pt of KEY_COORDS) {
      const px = new HexCoord(pt.q, pt.r).toPixel(MAP_HEX_SIZE);
      const back = HexCoord.fromPixel(px.x, px.y, MAP_HEX_SIZE);
      expect(back.q).toBe(pt.q);
      expect(back.r).toBe(pt.r);
    }
  });

  it("전체 보기(120×120) 미니맵·천하지도 투영 ↔ 역투영 왕복 오차가 0칸이다", () => {
    const minimapVp: IsoProjectionViewport = { width: 176, height: 176, mapSize: 120, paddingScale: 0.92 };
    const atlasVp: IsoProjectionViewport = { width: 720, height: 360, mapSize: 120, paddingScale: 0.92 };

    for (const vp of [minimapVp, atlasVp]) {
      for (const pt of KEY_COORDS) {
        const px = projectIsoMapCoord(pt.q, pt.r, vp);
        const back = unprojectIsoMapCoord(px.x, px.y, vp);
        expect(back).toEqual({ q: pt.q, r: pt.r });
      }
    }
  });

  it("주변 확대(36×36) 미니맵에서도 투영 ↔ 역투영 왕복 오차가 0칸이다", () => {
    const localVp: IsoProjectionViewport = {
      width: 176,
      height: 176,
      mapSize: 120,
      centerQ: 16,
      centerR: 102,
      spanTiles: 36,
      paddingScale: 0.92,
    };
    const samples = [
      { q: 16, r: 102 },
      { q: 10, r: 108 },
      { q: 22, r: 96 },
      { q: 18, r: 100 },
      { q: 14, r: 105 },
    ];
    for (const pt of samples) {
      const px = projectIsoMapCoord(pt.q, pt.r, localVp);
      const back = unprojectIsoMapCoord(px.x, px.y, localVp);
      expect(back).toEqual(pt);
    }
  });

  it("메인 2D 맵과 미니맵·천하지도의 동서남북 방위가 100% 일치한다", () => {
    const vp: IsoProjectionViewport = { width: 720, height: 360, mapSize: 120, paddingScale: 0.92 };
    const cx = vp.width * 0.5;
    const cy = vp.height * 0.5;

    const north = projectIsoMapCoord(0, 0, vp);
    const south = projectIsoMapCoord(119, 119, vp);
    const topCorner = projectIsoMapCoord(12, 12, vp);
    const botCorner = projectIsoMapCoord(107, 107, vp);
    const blueCore = projectIsoMapCoord(10, 108, vp);
    const myHome = projectIsoMapCoord(16, 102, vp);
    const redCore = projectIsoMapCoord(108, 10, vp);
    const luoyang = projectIsoMapCoord(60, 60, vp);

    // 북(상단 12시) · 남(하단 6시)
    expect(Math.abs(north.x - cx)).toBeLessThan(0.01);
    expect(north.y).toBeLessThan(cy);
    expect(Math.abs(south.x - cx)).toBeLessThan(0.01);
    expect(south.y).toBeGreaterThan(cy);
    expect(topCorner.y).toBeLessThan(cy);
    expect(botCorner.y).toBeGreaterThan(cy);

    // 서(좌측 9시 청진영·내 주성) · 동(우측 3시 홍진영)
    expect(blueCore.x).toBeLessThan(cx);
    expect(myHome.x).toBeLessThan(cx);
    expect(redCore.x).toBeGreaterThan(cx);

    // 메인 2D 맵 HexCoord.toPixel과 가로/세로 방향 부호 100% 일치
    const mainMid = new HexCoord(60, 60).toPixel(MAP_HEX_SIZE);
    const mainBlue = new HexCoord(10, 108).toPixel(MAP_HEX_SIZE);
    const mainRed = new HexCoord(108, 10).toPixel(MAP_HEX_SIZE);
    const mainTop = new HexCoord(12, 12).toPixel(MAP_HEX_SIZE);
    expect(Math.sign(mainBlue.x - mainMid.x)).toBe(Math.sign(blueCore.x - luoyang.x));
    expect(Math.sign(mainRed.x - mainMid.x)).toBe(Math.sign(redCore.x - luoyang.x));
    expect(Math.sign(mainTop.y - mainMid.y)).toBe(Math.sign(topCorner.y - luoyang.y));

    // 중앙 낙양 정중앙 근접 & 외곽 4꼭짓점 순서 [상, 우, 하, 좌]
    expect(Math.abs(luoyang.x - cx)).toBeLessThan(4);
    expect(Math.abs(luoyang.y - cy)).toBeLessThan(4);
    const [n, e, s, w] = getIsoDiamondCorners(vp);
    expect(n.y).toBeLessThan(e.y);
    expect(e.x).toBeGreaterThan(s.x);
    expect(s.y).toBeGreaterThan(w.y);
    expect(w.x).toBeLessThan(n.x);
  });

  it("describeThreeLaneZoneAtCoord가 실제 3라인 구역과 최근접 성채를 정확히 반환한다", () => {
    const cities = [
      { name: "청진영 본진", centerQ: 10, centerR: 108 },
      { name: "★ 낙양", centerQ: 60, centerR: 60 },
      { name: "홍진영 본진", centerQ: 108, centerR: 10 },
    ];
    const nearHome = describeThreeLaneZoneAtCoord(16, 102, cities, 120);
    expect(nearHome.nearestCityName).toBe("청진영 본진");
    expect(nearHome.nearestCityDist).toBe(12);

    const mid = describeThreeLaneZoneAtCoord(60, 60, cities, 120);
    expect(mid.zoneLabel).toContain("미드");
    expect(mid.nearestCityName).toBe("낙양");
    expect(mid.nearestCityDist).toBe(0);
  });

  it("describeCheonhaZoneAtCoord가 천하결전 10주 행정 구역과 최인접 전략 관문을 정확히 반환한다", () => {
    const sili = describeCheonhaZoneAtCoord(60, 60, 120);
    expect(sili.regionName).toBe("사예");
    expect(sili.capitalName).toBe("낙양");
    expect(sili.capitalLevel).toBe(20);

    const yizhou = describeCheonhaZoneAtCoord(24, 84, 120);
    expect(yizhou.regionName).toBe("익주");
    expect(yizhou.nearestGateName).toBe("양평관");
  });
});
