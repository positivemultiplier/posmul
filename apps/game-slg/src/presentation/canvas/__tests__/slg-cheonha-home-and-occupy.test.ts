import type { HexTileEntity, SquadEntity } from "@/domain/entities/game-models";
import { guestDispatchMarch } from "@/application/guest-local-engine";
import {
  CHEONHA_MY_HOME_COORD,
  resolveSingleCheonhaS1HexTile,
} from "@/presentation/canvas/cheonha-s1-world-adapter";

const BASE_NOW = new Date("2026-12-27T06:00:00Z").getTime();

describe("천하결전 2D 사각 다이아몬드 주성·부지 하부 소거 및 4방향 연지 출진 회귀 테스트", () => {
  it("내 주성(24,84)과 이전 부지(30,80) 2×2 하부 자원지가 PLAIN/Lv.1로 완전 소거된다", () => {
    const tileUnderHome = resolveSingleCheonhaS1HexTile({
      q: CHEONHA_MY_HOME_COORD.q,
      r: CHEONHA_MY_HOME_COORD.r,
      seasonId: "s1",
      cities: [],
      myPlayerId: "me",
      myAllianceId: "ally",
      myHomeCoord: CHEONHA_MY_HOME_COORD,
      activePlotCoord: { q: 30, r: 80 },
    });
    expect(tileUnderHome.terrain).toBe("PLAIN");
    expect(tileUnderHome.resourceLevel).toBe(1);
    expect(tileUnderHome.ownerPlayerId).toBe("me");

    const tileUnderPlot = resolveSingleCheonhaS1HexTile({
      q: 31,
      r: 81,
      seasonId: "s1",
      cities: [],
      myPlayerId: "me",
      myAllianceId: "ally",
      myHomeCoord: CHEONHA_MY_HOME_COORD,
      activePlotCoord: { q: 30, r: 80 },
    });
    expect(tileUnderPlot.terrain).toBe("PLAIN");
    expect(tileUnderPlot.resourceLevel).toBe(1);
  });

  it("내 주성(24,84) 4방향 인접 타일(23,84)에 연지 규칙으로 점령 출진 시 정상 발사된다", () => {
    const nowIso = new Date(BASE_NOW).toISOString();
    const myPlayer = {
      id: "guest-me",
      seasonId: "s1",
      userId: null,
      nickname: "천하군주",
      factionType: "USER" as const,
      allianceId: null,
      colorHex: "#38BDF8",
      homeQ: CHEONHA_MY_HOME_COORD.q,
      homeR: CHEONHA_MY_HOME_COORD.r,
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
      currentQ: CHEONHA_MY_HOME_COORD.q,
      currentR: CHEONHA_MY_HOME_COORD.r,
      autoReturn: false,
    };
    const snap = {
      season: {
        id: "s1",
        name: "시즌1",
        code: "S1",
        status: "ACTIVE" as const,
        mapSize: 120,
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
      q: CHEONHA_MY_HOME_COORD.q - 1,
      r: CHEONHA_MY_HOME_COORD.r,
      terrain: "FARM",
      resourceType: "FOOD",
      resourceLevel: 2,
      ownerPlayerId: null,
      ownerAllianceId: null,
      cityId: null,
      garrisonPower: 450,
    };

    const res = guestDispatchMarch(snap, {
      squadId: "sq-1",
      targetQ: adjTile.q,
      targetR: adjTile.r,
      autoReturn: false,
      overrideHomeCoord: CHEONHA_MY_HOME_COORD,
      fallbackTile: adjTile,
      extraAllTiles: [adjTile],
      nowMs: BASE_NOW,
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.snapshot.activeMarches).toHaveLength(1);
      expect(res.snapshot.activeMarches[0]?.targetQ).toBe(adjTile.q);
      expect(res.snapshot.activeMarches[0]?.targetR).toBe(adjTile.r);
    }
  });
});
