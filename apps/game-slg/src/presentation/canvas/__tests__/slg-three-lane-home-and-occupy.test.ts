import type { HexTileEntity, SquadEntity } from "@/domain/entities/game-models";
import { resolveSingleThreeLaneHexTile } from "@/presentation/canvas/mountain-3lane-world-adapter";
import { guestDispatchMarch } from "@/application/guest-local-engine";

const BASE_NOW = new Date("2026-12-24T06:00:00Z").getTime();

describe("3라인 주성·부지 하부 소거 및 인접 타일 개척·점령 회귀 테스트", () => {
  it("3라인 주성(16,102)과 부지(22,98) 2×2 하부 자원지가 PLAIN/Lv.1로 완전 소거된다", () => {
    const tileUnderHome = resolveSingleThreeLaneHexTile({
      q: 16,
      r: 102,
      seasonId: "s1",
      cities: [],
      cityOwners: {},
      myPlayerId: "me",
      myAllianceId: "ally",
      myHomeCoord: { q: 16, r: 102 },
      activePlotCoord: { q: 22, r: 98 },
    });
    expect(tileUnderHome.terrain).toBe("PLAIN");
    expect(tileUnderHome.resourceLevel).toBe(1);
    expect(tileUnderHome.ownerPlayerId).toBe("me");

    const tileUnderPlot = resolveSingleThreeLaneHexTile({
      q: 23,
      r: 99,
      seasonId: "s1",
      cities: [],
      cityOwners: {},
      myPlayerId: "me",
      myAllianceId: "ally",
      myHomeCoord: { q: 16, r: 102 },
      activePlotCoord: { q: 22, r: 98 },
    });
    expect(tileUnderPlot.terrain).toBe("PLAIN");
    expect(tileUnderPlot.resourceLevel).toBe(1);
  });

  it("3라인 주성(16,102) 인접 타일(15,102)에 연지 규칙을 적용해 점령 출진 시 정상 발사·타일 등록된다", () => {
    const nowIso = new Date(BASE_NOW).toISOString();
    const myPlayer = {
      id: "guest-me",
      seasonId: "s1",
      userId: null,
      nickname: "테스트군주",
      factionType: "USER" as const,
      allianceId: null,
      colorHex: "#38BDF8",
      homeQ: 20,
      homeR: 20,
      resources: { food: 5000, wood: 5000, iron: 5000, stone: 5000, gold: 5000 },
      hourlyRates: { food: 500, wood: 500, iron: 500, stone: 500, gold: 500 },
      storageCap: 50000,
      reserveTroops: 3000,
      maxReserveTroops: 5000,
      woundedTroops: 0,
      fameMaxTiles: 30,
      buildings: { hall: 3, barracks: 3, wall: 3, farm: 3, lumber: 3, iron_mine: 3, quarry: 3, warehouse: 3 },
      gachaPityCount: 0,
      claimedQuests: [],
      lastFreeSummonAt: null,
      policyCode: "STRONG_ARMY" as const,
      lastExpeditionAt: null,
      tacticPoints: 0,
      lastSyncedAt: nowIso,
      newbieShieldUntil: nowIso,
    };
    const mySquad: SquadEntity = {
      id: "sq-1",
      playerId: "guest-me",
      slotIndex: 1,
      name: "제1군",
      troopType: "CAVALRY",
      formation: "FENGSHI" as SquadEntity["formation"],
      commanderPgId: "pg-1",
      vice1PgId: null,
      vice2PgId: null,
      troopsCount: 1500,
      maxTroops: 2000,
      status: "IDLE",
      currentQ: 20,
      currentR: 20,
      autoReturn: false,
    };
    const snap = {
      season: {
        id: "s1",
        name: "시즌1",
        code: "S1",
        status: "ACTIVE" as const,
        mapSize: 40,
        startedAt: nowIso,
        endsAt: new Date(BASE_NOW + 3 * 86400 * 1000).toISOString(),
        speedMultiplier: 1,
        accumulatedGameSeconds: 0,
        speedChangedAt: nowIso,
        holdDurationSeconds: 1800,
        nightShieldStartHour: 1,
        nightShieldEndHour: 7,
        newbieShieldHours: 24,
      },
      tiles: [],
      cities: [],
      players: [myPlayer],
      alliances: [],
      activeMarches: [],
      worldBosses: [],
      activeRallies: [],
      chatMessages: [],
      myPlayer,
      myGenerals: [],
      mySquads: [mySquad],
      myItems: [],
      myBattleReports: [],
      allGenerals: [],
      myEquipments: [],
      serverNowIso: nowIso,
    };
    const adjTile: HexTileEntity = {
      seasonId: "s1",
      q: 15,
      r: 102,
      terrain: "FARM",
      resourceType: "FOOD",
      resourceLevel: 3,
      ownerPlayerId: null,
      ownerAllianceId: null,
      cityId: null,
      garrisonPower: 800,
      isRoad: false,
    };
    const res = guestDispatchMarch(snap, {
      squadId: "sq-1",
      targetQ: 15,
      targetR: 102,
      autoReturn: false,
      enforceAdjacencyRule: true,
      overrideHomeCoord: { q: 16, r: 102 },
      fallbackTile: adjTile,
      extraAllTiles: [adjTile],
      nowMs: BASE_NOW,
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.march.originQ).toBe(16);
    expect(res.march.originR).toBe(102);
    expect(res.march.targetQ).toBe(15);
    expect(res.march.targetR).toBe(102);
    expect(res.snapshot.tiles.some((t) => t.q === 15 && t.r === 102)).toBe(true);
  });
});
