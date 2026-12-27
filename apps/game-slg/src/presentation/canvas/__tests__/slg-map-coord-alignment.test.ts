import { describe, expect, it } from "@jest/globals";
import { HexCoord } from "@/domain/value-objects/hex-coord";
import { MAP_TILE_SIZE } from "../map-projection";
import {
  describeCheonhaZoneAtCoord,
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
  { label: "익주 촉 스폰", q: 24, r: 84 },
  { label: "유주 위 스폰", q: 60, r: 21 },
  { label: "서주·양주 오 스폰", q: 95, r: 84 },
  { label: "사예 낙양", q: 60, r: 60 },
  { label: "호로관", q: 72, r: 70 },
  { label: "동관", q: 46, r: 60 },
];

describe("순수 2D 사각 다이아몬드 메인 맵 ↔ 45° 미니맵·천하지도 좌표 정합성", () => {
  it("메인 2D 맵 toPixel ↔ fromPixel 왕복 오차가 전 거점에서 0칸이다", () => {
    for (const pt of KEY_COORDS) {
      const px = new HexCoord(pt.q, pt.r).toPixel(MAP_TILE_SIZE);
      const back = HexCoord.fromPixel(px.x, px.y, MAP_TILE_SIZE);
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
      centerQ: 24,
      centerR: 84,
      spanTiles: 36,
      paddingScale: 0.92,
    };
    const samples = [
      { q: 24, r: 84 },
      { q: 18, r: 88 },
      { q: 31, r: 79 },
      { q: 26, r: 82 },
      { q: 22, r: 86 },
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
    const shu = projectIsoMapCoord(24, 84, vp);
    const wei = projectIsoMapCoord(60, 21, vp);
    const luoyang = projectIsoMapCoord(60, 60, vp);

    expect(Math.abs(north.x - cx)).toBeLessThan(0.01);
    expect(north.y).toBeLessThan(cy);
    expect(Math.abs(south.x - cx)).toBeLessThan(0.01);
    expect(south.y).toBeGreaterThan(cy);

    const mainMid = new HexCoord(60, 60).toPixel(MAP_TILE_SIZE);
    const mainShu = new HexCoord(24, 84).toPixel(MAP_TILE_SIZE);
    const mainWei = new HexCoord(60, 21).toPixel(MAP_TILE_SIZE);
    expect(Math.sign(mainShu.x - mainMid.x)).toBe(Math.sign(shu.x - luoyang.x));
    expect(Math.sign(mainWei.x - mainMid.x)).toBe(Math.sign(wei.x - luoyang.x));
    expect(Math.sign(mainWei.y - mainMid.y)).toBe(Math.sign(wei.y - luoyang.y));

    expect(Math.abs(luoyang.x - cx)).toBeLessThan(4);
    expect(Math.abs(luoyang.y - cy)).toBeLessThan(4);
    const [n, e, s, w] = getIsoDiamondCorners(vp);
    expect(n.y).toBeLessThan(e.y);
    expect(e.x).toBeGreaterThan(s.x);
    expect(s.y).toBeGreaterThan(w.y);
    expect(w.x).toBeLessThan(n.x);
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
