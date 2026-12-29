import {
  buildProceduralHexTileSeed,
  CHEONHA_MAP_SIZE,
} from "@/domain/services/cheonha-s1-world.service";
import { getMainCastleFootprintCoords } from "@/domain/services/map-footprint-policy";
import { findAutoRoadPath } from "@/domain/services/road-and-region-policy";
import { resolveProvinceZoneAtCoord } from "@/domain/services/s1-province-map";

describe("MOD-03: 120x120 월드맵 Sparse Delta 지연 실체화 및 주성 연지 정책", () => {
  const SEASON_ID = "season-s1-test";

  it("(44, 94) 주성은 양주(시작 주)에 속하며, 인접 좌표가 유효한 절차적 타일 시드로 산출된다", () => {
    const zone = resolveProvinceZoneAtCoord(44, 94, CHEONHA_MAP_SIZE);
    expect(zone.region.id).toBe("yangzhou");
    expect(zone.region.name).toBe("양주");
    expect(zone.region.tier).toBe("STARTING");

    // 40×40 바깥 좌표 (43, 94)도 지연 실체화 시드로 정상 생성되어야 한다
    const leftTile = buildProceduralHexTileSeed(SEASON_ID, 43, 94, CHEONHA_MAP_SIZE);
    expect(leftTile).not.toBeNull();
    expect(leftTile?.q).toBe(43);
    expect(leftTile?.r).toBe(94);
    expect(leftTile?.seasonId).toBe(SEASON_ID);
    expect(leftTile?.resourceLevel).toBeGreaterThanOrEqual(1);
    expect(leftTile?.resourceLevel).toBeLessThanOrEqual(10);
  });

  it("맵 범위 밖 좌표나 소수 좌표는 null을 반환해 잘못된 DB 적재를 차단한다", () => {
    expect(buildProceduralHexTileSeed(SEASON_ID, -1, 50)).toBeNull();
    expect(buildProceduralHexTileSeed(SEASON_ID, 50, 120)).toBeNull();
    expect(buildProceduralHexTileSeed(SEASON_ID, 44.5, 94)).toBeNull();
  });

  it("Sparse Delta(allTiles가 비어 있음) 상태에서도 (44, 94) 주성 2×2 인접 타일은 즉시 연지 판정된다", () => {
    const friendlyKeys = new Set(
      getMainCastleFootprintCoords(44, 94).map((pt) => `${pt.q},${pt.r}`)
    );
    const res = findAutoRoadPath({
      allTiles: [],
      friendlyTileKeys: friendlyKeys,
      targetQ: 43,
      targetR: 94,
      resolveTileFallback: (q, r) => buildProceduralHexTileSeed(SEASON_ID, q, r, CHEONHA_MAP_SIZE),
    });

    expect(res.isAdjacent).toBe(true);
    expect(res.reachable).toBe(true);
    expect(res.roadSteps).toHaveLength(0);
  });

  it("Sparse Delta(allTiles가 비어 있음) 상태에서도 2~3칸 떨어진 통행 가능 타일까지 자동 길작 경로를 탐색한다", () => {
    const friendlyKeys = new Set(
      getMainCastleFootprintCoords(44, 94).map((pt) => `${pt.q},${pt.r}`)
    );

    // (44, 94) 주변 2~3칸 거리 중 통행 가능한 중립 타일을 찾아 자동 길작 검증
    let foundPassableTarget: { q: number; r: number } | null = null;
    for (const cand of [
      { q: 42, r: 94 },
      { q: 41, r: 94 },
      { q: 44, r: 92 },
      { q: 47, r: 94 },
    ]) {
      const seed = buildProceduralHexTileSeed(SEASON_ID, cand.q, cand.r, CHEONHA_MAP_SIZE);
      if (seed && seed.terrain !== "MOUNTAIN" && seed.terrain !== "RIVER") {
        foundPassableTarget = cand;
        break;
      }
    }

    expect(foundPassableTarget).not.toBeNull();
    const res = findAutoRoadPath({
      allTiles: [],
      friendlyTileKeys: friendlyKeys,
      targetQ: foundPassableTarget!.q,
      targetR: foundPassableTarget!.r,
      resolveTileFallback: (q, r) => buildProceduralHexTileSeed(SEASON_ID, q, r, CHEONHA_MAP_SIZE),
    });

    expect(res.isAdjacent).toBe(false);
    expect(res.reachable).toBe(true);
    expect(res.roadSteps.length).toBeGreaterThanOrEqual(1);
  });
});
