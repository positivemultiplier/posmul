import { HexCoord } from "@/domain/value-objects/hex-coord";
import {
  isMarchTargetingMyAssets,
  resolveAtlasCityDisplayLevel,
  resolveLiveMarchFocusCoord,
  resolveResourceLevelColor,
} from "../hud-overlay-renderer";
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

  it("resolveAtlasCityDisplayLevel는 천하결전 S1 성채 레벨(20/15/10)과 레거시 티어(10/7/5)를 정확히 반환한다", () => {
    expect(resolveAtlasCityDisplayLevel("S1_LV20_SILI", 1)).toBe(20);
    expect(resolveAtlasCityDisplayLevel("S1_LV15_JIZHOU", 2)).toBe(15);
    expect(resolveAtlasCityDisplayLevel("S1_LV10_YIZHOU", 3)).toBe(10);
    expect(resolveAtlasCityDisplayLevel("LUOYANG", 1)).toBe(10);
    expect(resolveAtlasCityDisplayLevel("CHANGAN", 2)).toBe(7);
    expect(resolveAtlasCityDisplayLevel("CHENGDU", 3)).toBe(5);
  });

  it("resolveResourceLevelColor는 Lv.7 이상은 황금색으로 강조하고 Lv.1~6은 지형별 자원 틴트를 구분한다", () => {
    expect(resolveResourceLevelColor("FARM", 8)).toBe("#FEF08A");
    expect(resolveResourceLevelColor("IRON", 7)).toBe("#FEF08A");
    expect(resolveResourceLevelColor("FARM", 4)).toBe("#D9F99D");
    expect(resolveResourceLevelColor("FOREST", 3)).toBe("#86EFAC");
    expect(resolveResourceLevelColor("IRON", 5)).toBe("#BAE6FD");
    expect(resolveResourceLevelColor("QUARRY", 6)).toBe("#FDE68A");
    expect(resolveResourceLevelColor("PASS", 4)).toBe("#FBBF24");
  });

  it("isMarchTargetingMyAssets는 내 본성(2×2)·내 영지·내 성채를 향한 적 공격만 위협으로 판별한다", () => {
    expect(
      isMarchTargetingMyAssets({
        march: { playerId: "enemy-1", actionType: "SIEGE", targetQ: 21, targetR: 31 },
        myPlayerId: "me",
        myHomeQ: 20,
        myHomeR: 30,
      })
    ).toBe(true);
    expect(
      isMarchTargetingMyAssets({
        march: { playerId: "enemy-1", actionType: "OCCUPY", targetQ: 12, targetR: 12 },
        myPlayerId: "me",
        targetTileOwnerId: "me",
      })
    ).toBe(true);
    expect(
      isMarchTargetingMyAssets({
        march: { playerId: "enemy-1", actionType: "SIEGE", targetQ: 60, targetR: 60 },
        myPlayerId: "me",
        targetCityOwnerId: "me",
      })
    ).toBe(true);
    // 귀환·아군 행군·무관한 AI 간 전투는 위협 아님
    expect(
      isMarchTargetingMyAssets({
        march: { playerId: "enemy-1", actionType: "RETURN", targetQ: 20, targetR: 30 },
        myPlayerId: "me",
        myHomeQ: 20,
        myHomeR: 30,
      })
    ).toBe(false);
    expect(
      isMarchTargetingMyAssets({
        march: { playerId: "me", actionType: "OCCUPY", targetQ: 20, targetR: 30 },
        myPlayerId: "me",
        myHomeQ: 20,
        myHomeR: 30,
      })
    ).toBe(false);
    expect(
      isMarchTargetingMyAssets({
        march: { playerId: "enemy-1", actionType: "OCCUPY", targetQ: 80, targetR: 80 },
        myPlayerId: "me",
        myHomeQ: 20,
        myHomeR: 30,
        targetTileOwnerId: "enemy-2",
      })
    ).toBe(false);
  });

  it("resolveLiveMarchFocusCoord는 행군 중 실시간 보간 좌표와 교전 고정 좌표를 정확히 반환한다", () => {
    const startMs = Date.parse("2026-12-28T00:00:00.000Z");
    const endMs = Date.parse("2026-12-28T00:01:00.000Z");
    const battleEndMs = Date.parse("2026-12-28T00:01:10.000Z");
    const march = {
      actionType: "OCCUPY" as const,
      originQ: 10,
      originR: 20,
      targetQ: 30,
      targetR: 40,
      departedAt: new Date(startMs).toISOString(),
      arrivesAt: new Date(endMs).toISOString(),
      battleEndsAt: new Date(battleEndMs).toISOString(),
    };
    expect(resolveLiveMarchFocusCoord(march, startMs + 30_000)).toEqual({ q: 20, r: 30 });
    expect(resolveLiveMarchFocusCoord(march, endMs + 5_000)).toEqual({ q: 30, r: 40 });
  });
});
