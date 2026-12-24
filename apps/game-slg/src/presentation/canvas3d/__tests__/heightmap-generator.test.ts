import {
  generateTerrainWorld,
  sampleHeightBilinear,
  type SeasonBiomeId,
} from "../heightmap-generator";
import { invertMat4, lookAtMat4, multiplyMat4, perspectiveMat4, projectPoint } from "../math3d";

describe("3D Heightmap Terrain Generator", () => {
  const biomes: SeasonBiomeId[] = ["zhongyuan", "chibi", "northern"];

  it.each(biomes)("generates deterministic 3D terrain world for biome %s", (biomeId) => {
    const worldA = generateTerrainWorld(biomeId);
    const worldB = generateTerrainWorld(biomeId);

    expect(worldA.heights.length).toBe(worldA.heightRes * worldA.heightRes);
    expect(worldA.tiles.length).toBe(worldA.gridCount * worldA.gridCount);
    expect(worldA.maxHeight).toBeGreaterThan(6);
    expect(worldA.trees.length).toBeGreaterThan(200);
    expect(worldA.buildings.length).toBeGreaterThan(3);

    // Deterministic check
    expect(worldA.heights[1024]).toBeCloseTo(worldB.heights[1024], 6);
    expect(worldA.tiles[500].elevation).toBeCloseTo(worldB.tiles[500].elevation, 6);
  });

  it("samples smooth bilinear terrain height within bounds", () => {
    const world = generateTerrainWorld("zhongyuan");
    const centerH = sampleHeightBilinear(
      world.heights,
      world.heightRes,
      world.worldSize,
      0,
      0
    );
    expect(Number.isFinite(centerH)).toBe(true);
    expect(centerH).toBeGreaterThan(0);
  });

  it("projects and inverts camera view-projection matrices accurately", () => {
    const proj = perspectiveMat4((42 * Math.PI) / 180, 16 / 9, 0.5, 320);
    const view = lookAtMat4([0, 30, 30], [0, 0, 0], [0, 1, 0]);
    const vp = multiplyMat4(proj, view);
    const inv = invertMat4(vp);
    expect(inv).not.toBeNull();

    const p = projectPoint([0, 0, 0], vp, 1280, 720);
    expect(p.visible).toBe(true);
    expect(p.x).toBeCloseTo(640, 0);
    expect(p.y).toBeCloseTo(360, 0);
  });
});
