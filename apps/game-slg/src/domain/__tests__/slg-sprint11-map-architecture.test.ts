import type { CityEntity, HexTileEntity, PlayerEntity } from "../entities/game-models";
import {
  buildReservedStructureFootprintKeys,
  evaluateMainCastleEligibility,
  getCityFootprintRadius,
  getHexClusterCoords,
  getProvinceForCoord,
  MAIN_CASTLE_REQUIRED_TILES,
  NINE_PROVINCES,
} from "../services/map-footprint-policy";

function makeTile(q: number, r: number, overrides: Partial<HexTileEntity> = {}): HexTileEntity {
  return {
    seasonId: "s1",
    q,
    r,
    terrain: "PLAIN",
    resourceType: null,
    resourceLevel: 1,
    ownerPlayerId: null,
    ownerAllianceId: null,
    cityId: null,
    garrisonPower: 100,
    ...overrides,
  };
}

describe("Sprint 11: 정통 삼국지 9주(州) · 주성 7타일 · 성채 19/7타일 멀티타일 맵 아키텍처", () => {
  test("육각 클러스터 크기: 반경 1(주성/주부) = 정확히 7타일, 반경 2(황성) = 정확히 19타일", () => {
    expect(getHexClusterCoords(20, 20, 1)).toHaveLength(MAIN_CASTLE_REQUIRED_TILES);
    expect(getHexClusterCoords(20, 20, 2)).toHaveLength(19);
    expect(getCityFootprintRadius(1)).toBe(2);
    expect(getCityFootprintRadius(2)).toBe(1);
  });

  test("주성(본성) 천도/건설은 중심 포함 인접 7타일을 모두 점령해야만 허용된다", () => {
    const cluster = getHexClusterCoords(10, 10, 1);
    const tilesByKey = new Map<string, HexTileEntity>();

    // 6칸만 점령 시 불가
    cluster.forEach((pt, idx) => {
      tilesByKey.set(`${pt.q},${pt.r}`, makeTile(pt.q, pt.r, { ownerPlayerId: idx < 6 ? "me" : null }));
    });
    const sixOwned = evaluateMainCastleEligibility({
      centerQ: 10,
      centerR: 10,
      playerId: "me",
      tilesByKey,
      cities: [],
    });
    expect(sixOwned.canEstablish).toBe(false);
    expect(sixOwned.ownedCount).toBe(6);

    // 7칸 모두 본인 점령 시 허용!
    cluster.forEach((pt) => {
      tilesByKey.set(`${pt.q},${pt.r}`, makeTile(pt.q, pt.r, { ownerPlayerId: "me" }));
    });
    const sevenOwned = evaluateMainCastleEligibility({
      centerQ: 10,
      centerR: 10,
      playerId: "me",
      tilesByKey,
      cities: [],
    });
    expect(sevenOwned.canEstablish).toBe(true);
    expect(sevenOwned.ownedCount).toBe(7);

    // 7타일 중 1칸이라도 산맥/강이면 불가
    const blockedTiles = new Map(tilesByKey);
    blockedTiles.set("11,10", makeTile(11, 10, { terrain: "RIVER", ownerPlayerId: "me" }));
    const blocked = evaluateMainCastleEligibility({
      centerQ: 10,
      centerR: 10,
      playerId: "me",
      tilesByKey: blockedTiles,
      cities: [],
    });
    expect(blocked.canEstablish).toBe(false);
    expect(blocked.blockedByTerrainOrCity).toBe(true);
  });

  test("성채 19타일(Tier 1)/7타일(Tier 2) 및 유저 주성 7타일 예약 영지 집합이 정확히 산출된다", () => {
    const cities: Array<Pick<CityEntity, "centerQ" | "centerR" | "tier">> = [
      { centerQ: 20, centerR: 20, tier: 1 },
      { centerQ: 10, centerR: 10, tier: 2 },
    ];
    const players: Array<Pick<PlayerEntity, "homeQ" | "homeR">> = [{ homeQ: 30, homeR: 30 }];

    const reserved = buildReservedStructureFootprintKeys({ cities, players });
    expect(reserved.cityFootprintKeys.size).toBe(19 + 7);
    expect(reserved.castleFootprintKeys.size).toBe(7);
    expect(reserved.allReservedKeys.size).toBe(19 + 7 + 7);
  });

  test("정통 삼국지 9개 주(州) 대륙 구획이 40x40 및 64x64 맵 비율 모두에서 정상 작동한다", () => {
    expect(NINE_PROVINCES).toHaveLength(9);
    expect(getProvinceForCoord(20, 20, 40).code).toBe("SILI");
    expect(getProvinceForCoord(32, 32, 64).code).toBe("SILI");
    expect(getProvinceForCoord(52, 50, 64).code).toBe("JIANGDONG");
    expect(getProvinceForCoord(11, 51, 64).code).toBe("YIZHOU");
  });
});
