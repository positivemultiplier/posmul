import { HexCoord } from "@/domain/value-objects/hex-coord";
import {
  resolveMacroCityRegionKey,
  resolveMacroTileRegionKey,
} from "../macro-region-and-road-overlay";
import { MAP_ISO_Y, MAP_TILE_SIZE } from "../map-projection";
import {
  clampCameraToWorldBounds,
  computeZoomAroundScreenPoint,
} from "../square-world-canvas-types";

describe("SLG 월드맵 카메라 조작 및 천하결전 10주 전략 권역 매핑", () => {
  it("clampCameraToWorldBounds는 대륙 중앙(60,60) 좌표는 그대로 보존하고 대륙 바깥 이탈 좌표는 경계 내로 보정한다", () => {
    const centerPx = new HexCoord(60, 60).toPixel(MAP_TILE_SIZE);
    const centerCam = { x: -centerPx.x * 1.0, y: -centerPx.y * 1.0 * MAP_ISO_Y, zoom: 1.0 };
    const unchanged = clampCameraToWorldBounds(centerCam, 120);
    expect(unchanged.x).toBeCloseTo(centerCam.x, 4);
    expect(unchanged.y).toBeCloseTo(centerCam.y, 4);

    // 대륙을 훨씬 벗어난 극단적 좌표 (-50000, +50000)는 다이아몬드 경계 안으로 안전하게 복귀
    const farOut = clampCameraToWorldBounds({ x: -50000, y: 50000, zoom: 1.0 }, 120);
    expect(Math.abs(farOut.x)).toBeLessThan(6000);
    expect(Math.abs(farOut.y)).toBeLessThan(6000);
  });

  it("computeZoomAroundScreenPoint는 줌 인/아웃 후에도 포인터 아래 월드 좌표를 0.01px 오차 이내로 고정한다", () => {
    const width = 1280;
    const height = 720;
    const baseCam = { x: -420, y: -1850, zoom: 0.9 };
    const sx = 920;
    const sy = 210;

    const beforeWorldX = (sx - width / 2 - baseCam.x) / baseCam.zoom;
    const beforeWorldY = (sy - height / 2 - baseCam.y) / (baseCam.zoom * MAP_ISO_Y);

    const zoomed = computeZoomAroundScreenPoint({
      baseCam,
      nextZoom: 1.45,
      sx,
      sy,
      width,
      height,
    });

    const afterWorldX = (sx - width / 2 - zoomed.x) / zoomed.zoom;
    const afterWorldY = (sy - height / 2 - zoomed.y) / (zoomed.zoom * MAP_ISO_Y);

    expect(afterWorldX).toBeCloseTo(beforeWorldX, 3);
    expect(afterWorldY).toBeCloseTo(beforeWorldY, 3);
  });

  it("천하결전 S1 성채 코드(S1_LV20_SILI 등)와 타일 좌표가 동일한 10주 권역 키로 매칭된다", () => {
    expect(resolveMacroCityRegionKey("S1_LV20_SILI")).toBe("sili");
    expect(resolveMacroCityRegionKey("S1_LV15_JIZHOU")).toBe("jizhou");
    expect(resolveMacroCityRegionKey("S1_LV10_YIZHOU")).toBe("yizhou");
    expect(resolveMacroCityRegionKey("LUOYANG")).toBe("LUOYANG");

    // 낙양 중앙 (60, 60) -> sili
    expect(resolveMacroTileRegionKey(60, 60, true, 120)).toBe("sili");
    // 익주 성도 부근 (24, 84) -> yizhou
    expect(resolveMacroTileRegionKey(24, 84, true, 120)).toBe("yizhou");
    // 레거시 5대 주 호환 유지
    expect(resolveMacroTileRegionKey(5, 15, false, 40)).toBe("CHANGAN");
  });
});
