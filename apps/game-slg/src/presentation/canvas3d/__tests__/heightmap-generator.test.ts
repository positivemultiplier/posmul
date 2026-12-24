import {
  buildStreamingPatch,
  CONTINENT_GRID_COUNT,
  getTileInfo,
  isBridgeAtTile,
  sampleContinentHeight,
  SEASON_BIOMES,
  STREAM_PATCH_TILES,
  type AllianceOwner,
  type SeasonBiomeId,
} from "../heightmap-generator";
import { invertMat4, lookAtMat4, multiplyMat4, perspectiveMat4, projectPoint } from "../math3d";

describe("1,024x1,024 3-Lane Streaming 3D Continent Generator", () => {
  const biomes: SeasonBiomeId[] = ["zhongyuan", "chibi", "northern"];

  it.each(biomes)("builds deterministic streaming patch for biome %s", (biomeId) => {
    const biome = SEASON_BIOMES[biomeId];
    const empty = new Map<number, AllianceOwner>();
    const patchA = buildStreamingPatch(512, 512, biome, empty);
    const patchB = buildStreamingPatch(512, 512, biome, empty);

    expect(CONTINENT_GRID_COUNT).toBe(1024);
    expect(patchA.patchTiles).toBe(STREAM_PATCH_TILES);
    expect(patchA.territoryBytes.length).toBe(STREAM_PATCH_TILES * STREAM_PATCH_TILES * 4);
    expect(patchA.trees.length).toBeGreaterThan(20);
    expect(patchA.trees.length).toBe(patchB.trees.length);
  });

  it("enforces lower sleek mountain heights and impassable barrier rules", () => {
    const biome = SEASON_BIOMES.zhongyuan;
    const empty = new Map<number, AllianceOwner>();

    // Mid-lane central pass (512, 512) must be passable
    const midPass = getTileInfo(512, 512, biome, empty);
    expect(midPass.passable).toBe(true);
    expect(midPass.lane).toBe("MID");

    // North mountain chain separating TOP and MID (~gz=322) must contain impassable mountain tiles
    let foundMountainBarrier = false;
    let peakHeight = 0;
    for (let gz = 280; gz <= 360; gz++) {
      const t = getTileInfo(420, gz, biome, empty);
      if (t.elevation > peakHeight) peakHeight = t.elevation;
      if (t.isMountain && !t.passable) foundMountainBarrier = true;
    }
    expect(foundMountainBarrier).toBe(true);
    expect(peakHeight).toBeGreaterThan(5.0);
    expect(peakHeight).toBeLessThan(15.0); // Sleek sharp ridge (taller than hills, lower than v1 ~18)
  });

  it("carves southern river with passable wooden bridge crossings", () => {
    const biome = SEASON_BIOMES.zhongyuan;
    const empty = new Map<number, AllianceOwner>();

    let foundWater = false;
    let foundBridge = false;
    for (let gz = 815; gz <= 875; gz++) {
      const riverTile = getTileInfo(460, gz, biome, empty);
      if (riverTile.isWater && !riverTile.passable) foundWater = true;

      if (isBridgeAtTile(512, gz, biome)) {
        const bridgeTile = getTileInfo(512, gz, biome, empty);
        if (bridgeTile.isBridge && bridgeTile.passable) foundBridge = true;
      }
    }
    expect(foundWater).toBe(true);
    expect(foundBridge).toBe(true);
  });

  it("samples finite heights and projects 3D camera matrices cleanly", () => {
    const h = sampleContinentHeight(0, 0, SEASON_BIOMES.zhongyuan);
    expect(Number.isFinite(h)).toBe(true);

    const proj = perspectiveMat4((42 * Math.PI) / 180, 16 / 9, 0.5, 340);
    const view = lookAtMat4([0, 30, 30], [0, 0, 0], [0, 1, 0]);
    const vp = multiplyMat4(proj, view);
    expect(invertMat4(vp)).not.toBeNull();

    const p = projectPoint([0, 0, 0], vp, 1280, 720);
    expect(p.visible).toBe(true);
    expect(p.x).toBeCloseTo(640, 0);
    expect(p.y).toBeCloseTo(360, 0);
  });
});
