import type { CityEntity, HexTileEntity, MarchEntity, PlayerEntity } from "../entities/game-models";
import { getCityGarrisonStatus } from "../services/city-siege-policy";
import {
  buildReservedStructureFootprintKeys,
  evaluateMainCastleEligibility,
  findOccupyingCity,
  findOccupyingHomeCastle,
  getCityFootprintRadius,
  getHexClusterCoords,
  getMainCastleFootprintCoords,
  getProvinceForCoord,
  isFriendlyAdjacentToCityFootprint,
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

describe("Sprint 11: 정통 삼국지 9주(州) · 사각 주성 2×2(4타일) · 성채 5×5/3×3 멀티타일 맵 아키텍처", () => {
  test("사각 풋프린트 크기: 유저 주성 2×2(4타일), 주부·주성 3×3(9타일), 황성 5×5(25타일)", () => {
    expect(getMainCastleFootprintCoords(20, 20)).toHaveLength(MAIN_CASTLE_REQUIRED_TILES);
    expect(getHexClusterCoords(20, 20, 1)).toHaveLength(9);
    expect(getHexClusterCoords(20, 20, 2)).toHaveLength(25);
    expect(getCityFootprintRadius(1)).toBe(2);
    expect(getCityFootprintRadius(2)).toBe(1);
  });

  test("주성(본성) 천도/건설은 2×2(4타일)을 모두 점령해야만 허용된다", () => {
    const cluster = getMainCastleFootprintCoords(10, 10);
    const tilesByKey = new Map<string, HexTileEntity>();

    // 3칸만 점령 시 불가
    cluster.forEach((pt, idx) => {
      tilesByKey.set(`${pt.q},${pt.r}`, makeTile(pt.q, pt.r, { ownerPlayerId: idx < 3 ? "me" : null }));
    });
    const threeOwned = evaluateMainCastleEligibility({
      centerQ: 10,
      centerR: 10,
      playerId: "me",
      tilesByKey,
      cities: [],
    });
    expect(threeOwned.canEstablish).toBe(false);
    expect(threeOwned.ownedCount).toBe(3);

    // 4칸 모두 본인 점령 시 허용!
    cluster.forEach((pt) => {
      tilesByKey.set(`${pt.q},${pt.r}`, makeTile(pt.q, pt.r, { ownerPlayerId: "me" }));
    });
    const fourOwned = evaluateMainCastleEligibility({
      centerQ: 10,
      centerR: 10,
      playerId: "me",
      tilesByKey,
      cities: [],
    });
    expect(fourOwned.canEstablish).toBe(true);
    expect(fourOwned.ownedCount).toBe(4);

    // 4타일 중 1칸이라도 산맥/강이면 불가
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

  test("성채 25타일(5×5)/9타일(3×3) 및 유저 주성 4타일(2×2) 예약 영지 집합이 정확히 산출된다", () => {
    const cities: Array<Pick<CityEntity, "centerQ" | "centerR" | "tier">> = [
      { centerQ: 20, centerR: 20, tier: 1 },
      { centerQ: 10, centerR: 10, tier: 2 },
    ];
    const players: Array<Pick<PlayerEntity, "homeQ" | "homeR">> = [{ homeQ: 30, homeR: 30 }];

    const reserved = buildReservedStructureFootprintKeys({ cities, players });
    expect(reserved.cityFootprintKeys.size).toBe(25 + 9);
    expect(reserved.castleFootprintKeys.size).toBe(4);
    expect(reserved.allReservedKeys.size).toBe(25 + 9 + 4);
  });

  test("정통 삼국지 9개 주(州) 대륙 구획이 40x40 및 64x64 맵 비율 모두에서 정상 작동한다", () => {
    expect(NINE_PROVINCES).toHaveLength(9);
    expect(getProvinceForCoord(20, 20, 40).code).toBe("SILI");
    expect(getProvinceForCoord(32, 32, 64).code).toBe("SILI");
    expect(getProvinceForCoord(52, 50, 64).code).toBe("JIANGDONG");
    expect(getProvinceForCoord(11, 51, 64).code).toBe("YIZHOU");
  });

  test("19타일 황성·7타일 주부·7타일 주성 외곽 타일을 클릭해도 해당 성채/주성으로 정확히 매핑된다", () => {
    const cities = [
      { id: "c-luoyang", centerQ: 20, centerR: 20, tier: 1 },
      { id: "c-changan", centerQ: 9, centerR: 18, tier: 2 },
    ];
    const players = [{ id: "p-me", homeQ: 10, homeR: 12 }];

    // 낙양성 2링 외곽 타일 (22, 20) 클릭 → 낙양성 매핑!
    expect(findOccupyingCity(22, 20, cities)?.id).toBe("c-luoyang");
    // 낙양성 3링 밖 (23, 20) 클릭 → null
    expect(findOccupyingCity(23, 20, cities)).toBeNull();
    // 장안성 1링 외곽 (10, 18) 클릭 → 장안성 매핑!
    expect(findOccupyingCity(10, 18, cities)?.id).toBe("c-changan");
    // 유저 주성 7타일 외곽 (11, 12) 클릭 → 유저 주성 매핑!
    expect(findOccupyingHomeCastle(11, 12, players)?.id).toBe("p-me");
    expect(findOccupyingHomeCastle(12, 12, players)).toBeNull();
    // 성채 외곽 2링 바로 바깥 (23, 20)에 아군 영토가 있으면 인접 공성 인정!
    expect(isFriendlyAdjacentToCityFootprint(cities[0]!, new Set(["23,20"]))).toBe(true);
    expect(isFriendlyAdjacentToCityFootprint(cities[0]!, new Set(["25,20"]))).toBe(false);
  });

  test("성채 다부대 수비군(황성 6부대·주부 4부대) 및 공성 행군/내구 손상 시 화염 공성 상태가 활성화된다", () => {
    const luoyang: CityEntity = {
      id: "city-luoyang",
      seasonId: "s1",
      code: "LUOYANG",
      name: "낙양성",
      regionName: "사예",
      tier: 1,
      centerQ: 20,
      centerR: 20,
      maxDurability: 1200,
      currentDurability: 1200,
      garrisonPower: 9000,
      maxGarrisonPower: 9000,
      ownerAllianceId: null,
      ownerPlayerId: null,
      status: "OPEN",
      siegeOpensAt: "2026-12-10T00:00:00Z",
      occupiedAt: null,
      holdConfirmedAt: null,
      bounty: null,
    };

    const peace = getCityGarrisonStatus({ city: luoyang });
    expect(peace.totalSquads).toBe(6);
    expect(peace.aliveSquads).toBe(6);
    expect(peace.isUnderSiege).toBe(false);

    // 공성 행군이 낙양성 외곽(21, 20)을 향해 진격 중이면 화염 공성 활성화!
    const siegeMarch: MarchEntity = {
      id: "m-1",
      seasonId: "s1",
      squadId: "sq-1",
      playerId: "p-1",
      originQ: 17,
      originR: 20,
      targetQ: 21,
      targetR: 20,
      actionType: "SIEGE",
      departedAt: "2026-12-10T05:00:00Z",
      arrivesAt: "2026-12-10T05:05:00Z",
      status: "MARCHING",
    };
    const underAttack = getCityGarrisonStatus({ city: luoyang, activeMarches: [siegeMarch] });
    expect(underAttack.isUnderSiege).toBe(true);
    expect(underAttack.activeSiegeMarchCount).toBe(1);

    // 성벽 내구 손상 시에도 화염 공성 유지 + 수비군 감소
    const breached = getCityGarrisonStatus({
      city: { ...luoyang, currentDurability: 600 },
    });
    expect(breached.isUnderSiege).toBe(true);
    expect(breached.durabilityPct).toBe(50);
    expect(breached.aliveSquads).toBeLessThan(6);
  });
});
