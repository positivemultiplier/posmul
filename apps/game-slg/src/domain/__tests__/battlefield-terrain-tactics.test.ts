import type { HexTileEntity } from "../entities/game-models";
import {
  evaluateTerrainTacticCast,
  resolveFireSpreadTiles,
} from "../services/battlefield-terrain-tactics";

type TestTile = Pick<HexTileEntity, "q" | "r" | "terrain" | "buildingType">;

describe("battlefield-terrain-tactics (sanguo-slg tactics.go port)", () => {
  const forestA: TestTile = { q: 5, r: 5, terrain: "FOREST", buildingType: "NONE" };
  const forestB: TestTile = { q: 6, r: 5, terrain: "FOREST", buildingType: "NONE" };
  const forestC: TestTile = { q: 7, r: 5, terrain: "FOREST", buildingType: "NONE" };
  const plain: TestTile = { q: 5, r: 6, terrain: "PLAIN", buildingType: "NONE" };
  const river: TestTile = { q: 4, r: 6, terrain: "RIVER", buildingType: "NONE" };

  const tilesByKey = new Map<string, TestTile>([
    ["5,5", forestA],
    ["6,5", forestB],
    ["7,5", forestC],
    ["5,6", plain],
    ["4,6", river],
  ]);

  it("chains FIRE downwind up to 3 connected flammable tiles during SOUTHEAST_WIND", () => {
    const spread = resolveFireSpreadTiles({
      originTile: forestA,
      tilesByKey,
      weather: "SOUTHEAST_WIND",
    });
    expect(spread).toEqual(["5,5", "6,5", "7,5"]);
  });

  it("limits FIRE to 1 tile in CLEAR weather and blocks FIRE on flooded tiles", () => {
    const clearRes = evaluateTerrainTacticCast({
      tactic: "FIRE",
      targetTile: forestA,
      tilesByKey,
      weather: "CLEAR",
    });
    expect(clearRes.ok).toBe(true);
    expect(clearRes.affectedKeys).toEqual(["5,5"]);

    const floodedRes = evaluateTerrainTacticCast({
      tactic: "FIRE",
      targetTile: forestA,
      tilesByKey,
      weather: "SOUTHEAST_WIND",
      floodedKeys: new Set(["5,5"]),
    });
    expect(floodedRes.ok).toBe(false);
  });

  it("allows FLOOD only adjacent to RIVER and AMBUSH only on FOREST", () => {
    const floodOk = evaluateTerrainTacticCast({
      tactic: "FLOOD",
      targetTile: plain,
      tilesByKey,
      weather: "CLEAR",
    });
    expect(floodOk.ok).toBe(true);
    expect(floodOk.combatEffect.defenderSpeedPenaltyPct).toBe(35);

    const ambushOk = evaluateTerrainTacticCast({
      tactic: "AMBUSH",
      targetTile: forestA,
      tilesByKey,
      weather: "FOG",
    });
    expect(ambushOk.ok).toBe(true);
    expect(ambushOk.combatEffect.damageBonusPct).toBe(25);

    const ambushPlain = evaluateTerrainTacticCast({
      tactic: "AMBUSH",
      targetTile: plain,
      tilesByKey,
      weather: "FOG",
    });
    expect(ambushPlain.ok).toBe(false);
  });
});
