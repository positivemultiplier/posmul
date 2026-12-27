import type { HexTileEntity } from "../entities/game-models";
import { findNearestResourceTiles } from "../services/atlas-resource-finder";

function makeTile(partial: Partial<HexTileEntity> & { q: number; r: number }): HexTileEntity {
  return {
    seasonId: "s1",
    terrain: "FARM",
    resourceType: "FOOD",
    resourceLevel: 3,
    ownerPlayerId: null,
    ownerAllianceId: null,
    cityId: null,
    garrisonPower: 900,
    isRoad: false,
    ...partial,
  };
}

describe("천하지도 자원지 빠른 찾기(findNearestResourceTiles)", () => {
  const tiles: ReadonlyArray<HexTileEntity> = [
    makeTile({ q: 11, r: 10, resourceType: "FOOD", resourceLevel: 5, ownerPlayerId: "me" }), // 내 영토 제외
    makeTile({ q: 12, r: 10, resourceType: "FOOD", resourceLevel: 7, ownerPlayerId: "enemy-1" }), // 거리 2 적 영토
    makeTile({ q: 13, r: 10, resourceType: "FOOD", resourceLevel: 3, ownerPlayerId: null }), // 거리 3 빈 땅
    makeTile({ q: 10, r: 13, resourceType: "FOOD", resourceLevel: 7, ownerPlayerId: null }), // 거리 3 고레벨 빈 땅
    makeTile({ q: 10, r: 14, terrain: "QUARRY", resourceType: null, resourceLevel: 6, ownerPlayerId: null }), // 지형 폴백 석재
    makeTile({ q: 10, r: 11, terrain: "MOUNTAIN", resourceType: "FOOD", resourceLevel: 8, ownerPlayerId: null }), // 산맥 제외
    makeTile({ q: 10, r: 12, resourceType: "FOOD", resourceLevel: 8, cityId: "city-1", ownerPlayerId: null }), // 성채 제외
  ];

  it("unclaimedOnly=true 시 내 영토·적 영토·산맥·성채를 제외하고 거리순·레벨 내림차순으로 정렬한다", () => {
    const res = findNearestResourceTiles({
      tiles,
      resType: "FOOD",
      minLevel: 3,
      originQ: 10,
      originR: 10,
      myPlayerId: "me",
      unclaimedOnly: true,
    });
    expect(res).toHaveLength(2);
    expect(res[0]?.tile.resourceLevel).toBe(7);
    expect(res[0]?.hourlyYield).toBe(420);
    expect(res[0]?.isEnemyOwned).toBe(false);
    expect(res[1]?.tile.resourceLevel).toBe(3);
  });

  it("unclaimedOnly=false 시 적 점령 고레벨 자원지도 포함하고 isEnemyOwned=true로 표기한다", () => {
    const res = findNearestResourceTiles({
      tiles,
      resType: "FOOD",
      minLevel: 7,
      originQ: 10,
      originR: 10,
      myPlayerId: "me",
      unclaimedOnly: false,
    });
    expect(res).toHaveLength(2);
    expect(res[0]?.tile.ownerPlayerId).toBe("enemy-1");
    expect(res[0]?.isEnemyOwned).toBe(true);
    expect(res[0]?.dist).toBe(2);
    expect(res[1]?.isEnemyOwned).toBe(false);
  });

  it("resourceType이 비어있어도 terrain(QUARRY 등) 폴백으로 석재 타일을 찾아 산출량을 계산한다", () => {
    const res = findNearestResourceTiles({
      tiles,
      resType: "STONE",
      minLevel: 5,
      originQ: 10,
      originR: 10,
      myPlayerId: "me",
      unclaimedOnly: true,
    });
    expect(res).toHaveLength(1);
    expect(res[0]?.dist).toBe(4);
    expect(res[0]?.hourlyYield).toBe(300);
  });
});
