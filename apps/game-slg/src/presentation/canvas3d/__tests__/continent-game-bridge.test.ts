import {
  buildMarchContinentRoute,
  continentToGameCoord,
  findNearestPassableContinentTile,
  gameCoordToContinent,
  interpolateMarchAlongPath,
  smoothContinentPath,
} from "../continent-game-bridge";
import { SEASON1_ACTIVE_BOUNDS } from "../continent-pathfinder";
import { getTileInfo, SEASON_BIOMES } from "../heightmap-generator";

describe("Phase B (P1): 2.5D Continent <-> Main SLG Game Bridge", () => {
  const biome = SEASON_BIOMES.zhongyuan;

  it("maps 120x120 SLG coords 1:1 into Season 1 continent tiles with exact round-trip bijection", () => {
    const [gx0, gz0] = gameCoordToContinent(0, 0);
    const [gx1, gz1] = gameCoordToContinent(1, 1);
    expect(gx1 - gx0).toBe(1);
    expect(gz1 - gz0).toBe(1);
    expect(gx0).toBeGreaterThanOrEqual(SEASON1_ACTIVE_BOUNDS.minGx);
    expect(gz0).toBeGreaterThanOrEqual(SEASON1_ACTIVE_BOUNDS.minGz);

    const [gxMax, gzMax] = gameCoordToContinent(119, 119);
    expect(gxMax).toBeLessThanOrEqual(SEASON1_ACTIVE_BOUNDS.maxGx);
    expect(gzMax).toBeLessThanOrEqual(SEASON1_ACTIVE_BOUNDS.maxGz);

    const [gxMid, gzMid] = gameCoordToContinent(60, 60);
    expect(gxMid).toBe(512);
    expect(gzMid).toBe(512);
    const back = continentToGameCoord(gxMid, gzMid);
    expect(back.q).toBe(60);
    expect(back.r).toBe(60);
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
    expect(mid.remainingPath.length).toBeGreaterThan(1);
    expect(mid.traveledPath.length).toBeGreaterThan(1);
    expect(mid.remainingPath[0][0]).toBeCloseTo(mid.gx, 4);
    expect(mid.remainingPath[0][1]).toBeCloseTo(mid.gz, 4);
  });

  it("smooths jagged A* grid paths while preserving exact start/end endpoints", () => {
    const raw: ReadonlyArray<readonly [number, number]> = [
      [500, 512],
      [501, 512],
      [502, 512],
      [502, 513],
      [502, 514],
      [503, 515],
    ];
    const smoothed = smoothContinentPath(raw);
    expect(smoothed[0]).toEqual(raw[0]);
    expect(smoothed[smoothed.length - 1]).toEqual(raw[raw.length - 1]);
    expect(smoothed.length).toBeGreaterThanOrEqual(3);
  });
});
