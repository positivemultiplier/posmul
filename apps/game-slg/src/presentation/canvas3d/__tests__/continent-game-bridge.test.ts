import {
  buildMarchContinentRoute,
  continentToGameCoord,
  findNearestPassableContinentTile,
  gameCoordToContinent,
  interpolateMarchAlongPath,
} from "../continent-game-bridge";
import { SEASON1_ACTIVE_BOUNDS } from "../continent-pathfinder";
import { getTileInfo, SEASON_BIOMES } from "../heightmap-generator";

describe("Phase B (P1): 2.5D Continent <-> Main SLG Game Bridge", () => {
  const biome = SEASON_BIOMES.zhongyuan;

  it("maps 120x120 legacy game coords into Season 1 256x256 continent bounds and round-trips cleanly", () => {
    const [gx0, gz0] = gameCoordToContinent(0, 0);
    expect(gx0).toBe(SEASON1_ACTIVE_BOUNDS.minGx);
    expect(gz0).toBe(SEASON1_ACTIVE_BOUNDS.minGz);

    const [gxMax, gzMax] = gameCoordToContinent(119, 119);
    expect(gxMax).toBe(SEASON1_ACTIVE_BOUNDS.maxGx);
    expect(gzMax).toBe(SEASON1_ACTIVE_BOUNDS.maxGz);

    const [gxMid, gzMid] = gameCoordToContinent(60, 60);
    const back = continentToGameCoord(gxMid, gzMid);
    expect(Math.abs(back.q - 60)).toBeLessThanOrEqual(1);
    expect(Math.abs(back.r - 60)).toBeLessThanOrEqual(1);
  });

  it("snaps impassable mountain coordinates to a nearby passable plains tile", () => {
    const empty = new Map();
    let mountainGz = -1;
    for (let gz = 300; gz <= 360; gz++) {
      if (getTileInfo(450, gz, biome, empty).isMountain) {
        mountainGz = gz;
        break;
      }
    }
    expect(mountainGz).toBeGreaterThan(0);

    const [snappedGx, snappedGz] = findNearestPassableContinentTile(450, mountainGz, biome);
    expect(getTileInfo(snappedGx, snappedGz, biome, empty).passable).toBe(true);
  });

  it("builds a passable A* route for main-game marches and interpolates marching vs battling states", () => {
    const route = buildMarchContinentRoute(52, 60, 66, 60, biome);
    expect(route.ok).toBe(true);
    expect(route.path.length).toBeGreaterThan(10);

    const departedAt = "2026-12-25T00:00:00.000Z";
    const arrivesAt = "2026-12-25T00:00:20.000Z";
    const battleEndsAt = "2026-12-25T00:00:26.000Z";

    // Halfway marching (t = 10s)
    const mid = interpolateMarchAlongPath(
      route.path,
      { departedAt, arrivesAt, battleEndsAt },
      Date.parse("2026-12-25T00:00:10.000Z")
    );
    expect(mid.progress).toBeCloseTo(0.5, 2);
    expect(mid.isBattling).toBe(false);
    expect(mid.remainingSeconds).toBe(10);

    // Active combat-v3 clash window (t = 22s)
    const clash = interpolateMarchAlongPath(
      route.path,
      { departedAt, arrivesAt, battleEndsAt },
      Date.parse("2026-12-25T00:00:22.000Z")
    );
    expect(clash.progress).toBe(1);
    expect(clash.isBattling).toBe(true);
    expect(clash.remainingSeconds).toBe(4);
  });
});
