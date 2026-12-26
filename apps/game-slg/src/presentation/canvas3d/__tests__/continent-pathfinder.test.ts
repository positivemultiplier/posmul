import {
  findContinentPath,
  GATE_BUFFER_RADIUS_TILES,
  isInsideSeason1Zone,
  SEASON1_ACTIVE_BOUNDS,
  validateCastlePlacement,
} from "../continent-pathfinder";
import { getTileInfo, SEASON_BIOMES } from "../heightmap-generator";

describe("Phase A (P0): Continent A* Pathfinder & Anti-Griefing Gate Rules", () => {
  const biome = SEASON_BIOMES.zhongyuan;

  it("enforces Season 1 256x256 active bounding box centered on Luoyang", () => {
    expect(SEASON1_ACTIVE_BOUNDS.size).toBe(256);
    expect(isInsideSeason1Zone(512, 512)).toBe(true);
    expect(isInsideSeason1Zone(384, 384)).toBe(true);
    expect(isInsideSeason1Zone(639, 639)).toBe(true);
    expect(isInsideSeason1Zone(148, 512)).toBe(false);
    expect(isInsideSeason1Zone(876, 468)).toBe(false);
  });

  it("blocks personal castle placement within 3 tiles of choke-point gates and bridges", () => {
    expect(GATE_BUFFER_RADIUS_TILES).toBe(3);

    // Near 동관 (392, 504) inside Season 1 bounds -> must be blocked by GATE_BUFFER_ZONE
    const nearWestGate = validateCastlePlacement(394, 504, biome, { season1Only: true });
    expect(nearWestGate.ok).toBe(false);
    expect(nearWestGate.reason).toBe("GATE_BUFFER_ZONE");

    // Near 호로관 (632, 518) -> must be blocked by GATE_BUFFER_ZONE
    const nearEastGate = validateCastlePlacement(630, 518, biome, { season1Only: true });
    expect(nearEastGate.ok).toBe(false);
    expect(nearEastGate.reason).toBe("GATE_BUFFER_ZONE");

    // Near 양양 대교 (512, 842) -> must be blocked even when full continent is open
    const nearBridge = validateCastlePlacement(514, 842, biome, { season1Only: false });
    expect(nearBridge.ok).toBe(false);
    expect(nearBridge.reason).toBe("GATE_BUFFER_ZONE");

    // Outside Season 1 bounds -> blocked when season1Only=true
    const outsideS1 = validateCastlePlacement(200, 512, biome, { season1Only: true });
    expect(outsideS1.ok).toBe(false);
    expect(outsideS1.reason).toBe("OUTSIDE_SEASON1_ZONE");

    // Safe open plains inside Season 1 bounds (away from gates/mountains) -> allowed!
    const safePlains = validateCastlePlacement(460, 512, biome, { season1Only: true });
    expect(safePlains.ok).toBe(true);
    expect(safePlains.reason).toBe("OK");
  });

  it("finds a valid A* march path around central mountains through Luoyang pass", () => {
    // Route from west of Luoyang (490, 512) to east of Luoyang (534, 512)
    const result = findContinentPath(490, 512, 534, 512, biome);
    expect(result.ok).toBe(true);
    expect(result.path.length).toBeGreaterThan(20);
    expect(result.travelSeconds).toBeGreaterThan(0);

    // Every single tile on the A* path must be strictly passable (no mountain/water clipping!)
    const empty = new Map();
    for (const [gx, gz] of result.path) {
      const tile = getTileInfo(gx, gz, biome, empty);
      expect(tile.passable).toBe(true);
      expect(tile.isMountain).toBe(false);
      expect(tile.isWater && !tile.isBridge).toBe(false);
    }
  });

  it("routes across Yangyang Bridge (양양 대교) when crossing the southern river", () => {
    // North bank plains (500, 816) to South bank plains (500, 860), off the central meridian ridge
    const result = findContinentPath(500, 816, 500, 860, biome);
    expect(result.ok).toBe(true);
    expect(result.path.length).toBeGreaterThan(30);

    const empty = new Map();
    let usedBridge = false;
    for (const [gx, gz] of result.path) {
      const tile = getTileInfo(gx, gz, biome, empty);
      expect(tile.passable).toBe(true);
      if (tile.isBridge) usedBridge = true;
    }
    expect(usedBridge).toBe(true);
  });

  it("rejects pathfinding when destination is an impassable mountain or river", () => {
    // Find an impassable mountain tile along north chain
    const empty = new Map();
    let mountainGz = -1;
    for (let gz = 280; gz <= 360; gz++) {
      if (getTileInfo(420, gz, biome, empty).isMountain) {
        mountainGz = gz;
        break;
      }
    }
    expect(mountainGz).toBeGreaterThan(0);
    const blocked = findContinentPath(420, 420, 420, mountainGz, biome);
    expect(blocked.ok).toBe(false);
  });

  it("detours around tactical field obstacles (거마/적 요충지) passed via blockedTileKeys", () => {
    // Open plains west of Luoyang: (460, 512) -> (468, 512), place a vertical wall of 거마 at gx=464 (gz=510..514)
    const wall = new Set<string>(["464,510", "464,511", "464,512", "464,513", "464,514"]);
    const result = findContinentPath(460, 512, 468, 512, biome, 9000, wall);
    expect(result.ok).toBe(true);
    expect(result.path.length).toBeGreaterThanOrEqual(9);
    expect(result.path.some(([, gz]) => gz !== 512)).toBe(true);

    for (const [gx, gz] of result.path) {
      expect(wall.has(`${gx},${gz}`)).toBe(false);
    }
  });

  it("blocks through-marches with 2x2 enemy main castle barricades (주성 길막) while allowing direct siege", () => {
    // 2x2 enemy main castle barricade at (464..465, 511..512)
    const castleBarricade = new Set<string>(["464,511", "465,511", "464,512", "465,512"]);
    // 1) Passing through behind the castle must detour around all 4 castle tiles
    const detour = findContinentPath(461, 512, 468, 512, biome, 9000, castleBarricade);
    expect(detour.ok).toBe(true);
    for (const [gx, gz] of detour.path) {
      expect(castleBarricade.has(`${gx},${gz}`)).toBe(false);
    }

    // 2) Direct siege targeting the castle itself (464, 512) must still succeed
    const siege = findContinentPath(461, 512, 464, 512, biome, 9000, castleBarricade);
    expect(siege.ok).toBe(true);
    expect(siege.path[siege.path.length - 1]).toEqual([464, 512]);
  });
});
