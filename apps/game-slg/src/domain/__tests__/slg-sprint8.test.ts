import type { HexTileEntity, PlayerEntity, SeasonConfig } from "../entities/game-models";
import {
  countOwnedTilesAndRoads,
  findAutoRoadPath,
  findLowestAbandonableTile,
  getRegionCodeForCoord,
} from "../services/road-and-region-policy";
import { validateMarchTarget } from "../services/territory-policy";

const SEASON: SeasonConfig = {
  id: "s-1",
  code: "S1",
  name: "테스트",
  status: "ACTIVE",
  mapSize: 40,
  speedMultiplier: 10,
  holdDurationSeconds: 180,
  nightShieldStartHour: 0,
  nightShieldEndHour: 8,
  newbieShieldHours: 48,
};

function makeTile(q: number, r: number, overrides: Partial<HexTileEntity> = {}): HexTileEntity {
  return {
    seasonId: "s-1",
    q,
    r,
    terrain: "PLAIN",
    resourceType: "FOOD",
    resourceLevel: 3,
    ownerPlayerId: null,
    ownerAllianceId: null,
    cityId: null,
    garrisonPower: 300,
    buildingType: "NONE",
    isRoad: false,
    ...overrides,
  };
}

const PLAYER: PlayerEntity = {
  id: "p-1",
  seasonId: "s-1",
  userId: "u-1",
  nickname: "유비",
  factionType: "USER",
  allianceId: null,
  colorHex: "#10B981",
  homeQ: 10,
  homeR: 10,
  resources: { food: 3000, wood: 3000, iron: 3000, stone: 3000, gold: 1000 },
  hourlyRates: { food: 300, wood: 300, iron: 300, stone: 300, gold: 100 },
  storageCap: 50000,
  reserveTroops: 1000,
  maxReserveTroops: 5000,
  woundedTroops: 0,
  fameMaxTiles: 3,
  buildings: { hall: 3, farm: 2, lumber: 2, iron_mine: 2, quarry: 2, warehouse: 2, barracks: 2, wall: 1 },
  gachaPityCount: 0,
  claimedQuests: [],
  lastFreeSummonAt: null,
  policyCode: "FARM_ARMY",
  lastExpeditionAt: null,
  tacticPoints: 500,
  autoAbandonLowest: true,
  maxRoads: 16,
  lastSyncedAt: "2026-11-28T00:00:00Z",
  newbieShieldUntil: "2026-11-01T00:00:00Z",
};

describe("Sprint 8 권역 지형 구획 · 도로 자동 개척 · 영지 만석 저레벨 자동 교체", () => {
  test("지형지물(진령산맥 q=14 · 황하 r=14 · 장강 q+r=56) 기준 5대 권역 분류 검증", () => {
    expect(getRegionCodeForCoord(9, 18)).toBe("CHANGAN");
    expect(getRegionCodeForCoord(27, 10)).toBe("YE");
    expect(getRegionCodeForCoord(31, 30)).toBe("JIANYE");
    expect(getRegionCodeForCoord(25, 24)).toBe("XUCHANG");
    expect(getRegionCodeForCoord(20, 20)).toBe("LUOYANG");
  });

  test("자동 도로 경로(BFS)가 산맥/강 장애물을 우회하고 원거리 타일까지 최단 도로 스텝을 반환한다", () => {
    const tiles: HexTileEntity[] = [
      makeTile(10, 10, { ownerPlayerId: "p-1" }),
      makeTile(11, 10, { terrain: "MOUNTAIN" }), // 직선 경로 막힘
      makeTile(10, 11),
      makeTile(11, 11),
      makeTile(12, 11), // 4방향 사각 격자 우회 코너
      makeTile(12, 10, { resourceLevel: 6 }), // 목표 타일
    ];
    const path = findAutoRoadPath({
      allTiles: tiles,
      friendlyTileKeys: new Set(["10,10"]),
      targetQ: 12,
      targetR: 10,
    });
    expect(path.reachable).toBe(true);
    expect(path.isAdjacent).toBe(false);
    expect(path.roadSteps.length).toBeGreaterThanOrEqual(2);
    expect(path.roadSteps.some((s) => s.q === 11 && s.r === 10)).toBe(false);
  });

  test("영지 만석 시 도로·본성·요새를 제외하고 가장 낮은 레벨 토지가 자동 교체 대상으로 선정되며 출진이 허용된다", () => {
    const tiles: HexTileEntity[] = [
      makeTile(10, 10, { ownerPlayerId: "p-1", resourceLevel: 1 }), // 본성 (제외)
      makeTile(11, 10, { ownerPlayerId: "p-1", resourceLevel: 5 }),
      makeTile(10, 11, { ownerPlayerId: "p-1", resourceLevel: 2 }), // 최저 레벨 후보!
      makeTile(9, 10, { ownerPlayerId: "p-1", resourceLevel: 1, isRoad: true }), // 도로 (제외)
      makeTile(12, 10, { resourceLevel: 7 }), // 신규 목표
    ];
    const counts = countOwnedTilesAndRoads(tiles, "p-1");
    expect(counts).toEqual({ territoryCount: 3, roadCount: 1 });

    const victim = findLowestAbandonableTile({ allTiles: tiles, player: PLAYER });
    expect(victim?.q).toBe(10);
    expect(victim?.r).toBe(11);
    expect(victim?.resourceLevel).toBe(2);

    const check = validateMarchTarget({
      player: PLAYER,
      targetTile: tiles[4]!,
      friendlyTileKeys: new Set(["10,10", "11,10", "10,11", "9,10"]),
      ownedTileCount: counts.territoryCount,
      canAutoReplaceLowest: Boolean(victim),
      season: SEASON,
      now: new Date("2026-11-28T09:00:00Z"),
    });
    expect(check.ok).toBe(true);
  });
});
