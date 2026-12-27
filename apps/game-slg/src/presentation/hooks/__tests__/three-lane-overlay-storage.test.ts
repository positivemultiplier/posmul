import {
  buildThreeLaneOverlayStorageKey,
  loadThreeLaneOverlayState,
  mergePersistedOverlayIntoSnapshot,
  saveThreeLaneOverlayState,
} from "../three-lane-overlay-storage";
import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
import type { HexTileEntity } from "@/domain/entities/game-models";

function makeTile(q: number, r: number, ownerPlayerId: string | null, isRoad = false): HexTileEntity {
  return {
    seasonId: "s1",
    q,
    r,
    terrain: "PLAIN",
    resourceType: "FOOD",
    resourceLevel: 1,
    ownerPlayerId,
    ownerAllianceId: null,
    isRoad,
    garrisonPower: 280,
    cityId: null,
  } as HexTileEntity;
}

describe("three-lane-overlay-storage", () => {
  it("persists and reloads occupied tiles, roads, and squad troops", () => {
    const mem = new Map<string, string>();
    const storage = {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => {
        mem.set(k, v);
      },
    };

    const occupied = makeTile(18, 102, "player-1", true);
    saveThreeLaneOverlayState(
      "s1",
      "player-1",
      {
        tilesByKey: { "18,102": occupied },
        squadTroopsById: { "sq-1": 850 },
        loopBuiltRoadCount: 1,
        updatedAt: 1700000000000,
      },
      storage
    );

    expect(mem.has(buildThreeLaneOverlayStorageKey("s1", "player-1"))).toBe(true);
    const loaded = loadThreeLaneOverlayState("s1", "player-1", storage);
    expect(loaded).not.toBeNull();
    expect(loaded?.tilesByKey["18,102"]?.ownerPlayerId).toBe("player-1");
    expect(loaded?.tilesByKey["18,102"]?.isRoad).toBe(true);
    expect(loaded?.squadTroopsById["sq-1"]).toBe(850);
    expect(loaded?.loopBuiltRoadCount).toBe(1);
  });

  it("merges persisted occupied tiles and roads into fresh server snapshot", () => {
    const baseSnapshot = {
      tiles: [makeTile(16, 102, "player-1", false)],
      mySquads: [{ id: "sq-1", troopsCount: 1000, maxTroops: 1200 }],
    } as unknown as WorldSnapshotDto;

    const merged = mergePersistedOverlayIntoSnapshot(baseSnapshot, {
      tilesByKey: { "18,102": makeTile(18, 102, "player-1", true) },
      squadTroopsById: { "sq-1": 820 },
      loopBuiltRoadCount: 1,
      updatedAt: 1700000000000,
    });

    expect(merged.tiles).toHaveLength(2);
    const roadTile = merged.tiles.find((t) => t.q === 18 && t.r === 102);
    expect(roadTile?.ownerPlayerId).toBe("player-1");
    expect(roadTile?.isRoad).toBe(true);
    expect(merged.mySquads[0]?.troopsCount).toBe(820);
  });

  it("persists, reloads, and deduplicates battleReports across reload", () => {
    const mem = new Map<string, string>();
    const storage = {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => {
        mem.set(k, v);
      },
    };

    const report1 = {
      id: "br-local-1",
      targetQ: 18,
      targetR: 102,
      result: "ATTACKER_WIN",
      defenderTroopsBefore: 1056,
    } as unknown as WorldSnapshotDto["myBattleReports"][number];

    saveThreeLaneOverlayState(
      "s1",
      "player-1",
      {
        tilesByKey: {},
        squadTroopsById: {},
        battleReports: [report1],
        loopBuiltRoadCount: 0,
        updatedAt: 1700000000001,
      },
      storage
    );

    const loaded = loadThreeLaneOverlayState("s1", "player-1", storage);
    expect(loaded?.battleReports).toHaveLength(1);
    expect(loaded?.battleReports?.[0]?.id).toBe("br-local-1");

    const baseSnapshot = {
      tiles: [],
      mySquads: [],
      myBattleReports: [
        report1,
        { id: "br-server-2", targetQ: 19, targetR: 102 } as unknown as WorldSnapshotDto["myBattleReports"][number],
      ],
    } as unknown as WorldSnapshotDto;

    expect(loaded).not.toBeNull();
    const merged = mergePersistedOverlayIntoSnapshot(baseSnapshot, loaded!);
    expect(merged.myBattleReports.map((r) => r.id)).toEqual(["br-local-1", "br-server-2"]);
  });

  it("recalculates maxTroops from leveled-up generals before clamping troops and persists city siege progress", () => {
    const baseSnapshot = {
      tiles: [],
      cities: [
        {
          id: "city-chengdu",
          maxDurability: 5000,
          currentDurability: 5000,
          garrisonPower: 2400,
          ownerPlayerId: null,
          status: "OPEN",
        },
      ],
      myPlayer: { id: "player-1", buildings: { barracks: 2 } },
      myGenerals: [{ id: "pg-1", level: 1, exp: 0 }],
      mySquads: [
        {
          id: "sq-1",
          commanderPgId: "pg-1",
          vice1PgId: null,
          vice2PgId: null,
          troopsCount: 600,
          maxTroops: 600,
        },
      ],
      myBattleReports: [],
    } as unknown as WorldSnapshotDto;

    // 무장이 Lv.10으로 레벨업(10*100 + 2*250 = 1500)하고 병력을 1500으로 보충한 뒤 F5 복원
    const merged = mergePersistedOverlayIntoSnapshot(baseSnapshot, {
      tilesByKey: {},
      squadTroopsById: { "sq-1": 1500 },
      generalProgressById: { "pg-1": { level: 10, exp: 120 } },
      citiesById: {
        "city-chengdu": { currentDurability: 3800, garrisonPower: 0 },
      },
      loopBuiltRoadCount: 0,
      updatedAt: 1700000000002,
    });

    expect(merged.mySquads[0]?.maxTroops).toBe(1500);
    expect(merged.mySquads[0]?.troopsCount).toBe(1500);
    expect(merged.cities[0]?.garrisonPower).toBe(0);
    expect(merged.cities[0]?.currentDurability).toBe(3800);
  });
});
