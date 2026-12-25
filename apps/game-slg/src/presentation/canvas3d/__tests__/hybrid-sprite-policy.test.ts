import { SEASON_BIOMES, getTileInfo, tileKey } from "../heightmap-generator";
import {
  buildHybridReservedTileSet,
  findNearestHybridResourceTile,
  getHybridFootprintCoords,
  getHybridFootprintSize,
  sampleHybridResourceAtTile,
} from "../hybrid-sprite-policy";

describe("Hybrid 2.5D Sprite Footprint & Resource Masking Policy", () => {
  const biome = SEASON_BIOMES.zhongyuan;

  it("enforces exact multi-tile footprints (5x5 capital, 3x3 fortress, 2x2 castle/gate, 1x1 resource)", () => {
    expect(getHybridFootprintSize("CAPITAL")).toBe(5);
    expect(getHybridFootprintSize("FORTRESS")).toBe(3);
    expect(getHybridFootprintSize("PLAYER_CASTLE")).toBe(2);
    expect(getHybridFootprintSize("GATE")).toBe(2);
    expect(getHybridFootprintSize("RESOURCE")).toBe(1);

    expect(getHybridFootprintCoords({ gx: 512, gz: 512, kind: "CAPITAL" })).toHaveLength(25);
    expect(getHybridFootprintCoords({ gx: 392, gz: 504, kind: "FORTRESS" })).toHaveLength(9);
    expect(getHybridFootprintCoords({ gx: 450, gz: 500, kind: "PLAYER_CASTLE" })).toHaveLength(4);
  });

  it("completely masks resource sprites underneath player 2x2 castles and restores them after relocation", () => {
    const emptyOwners = new Map();
    // Find a passable flat non-road tile that deterministically spawns a resource
    let sampleGx = -1;
    let sampleGz = -1;
    const emptyReserved = new Set<number>();
    for (let gz = 460; gz < 500 && sampleGx < 0; gz++) {
      for (let gx = 420; gx < 470 && sampleGx < 0; gx++) {
        const tile = getTileInfo(gx, gz, biome, emptyOwners);
        if (sampleHybridResourceAtTile(tile, biome, emptyReserved, false)) {
          sampleGx = gx;
          sampleGz = gz;
        }
      }
    }
    expect(sampleGx).toBeGreaterThan(0);

    const tile = getTileInfo(sampleGx, sampleGz, biome, emptyOwners);
    const before = sampleHybridResourceAtTile(tile, biome, emptyReserved, false);
    expect(before).not.toBeNull();

    // Place a 2x2 player castle covering (sampleGx, sampleGz)
    const reservedWithCastle = buildHybridReservedTileSet([
      { gx: sampleGx, gz: sampleGz, kind: "PLAYER_CASTLE" },
    ]);
    expect(reservedWithCastle.has(tileKey(sampleGx, sampleGz))).toBe(true);
    expect(sampleHybridResourceAtTile(tile, biome, reservedWithCastle, true)).toBeNull();

    // Relocate player castle away -> original deterministic resource restores cleanly
    const reservedAfterMove = buildHybridReservedTileSet([
      { gx: sampleGx + 20, gz: sampleGz + 20, kind: "PLAYER_CASTLE" },
    ]);
    const restored = sampleHybridResourceAtTile(tile, biome, reservedAfterMove, false);
    expect(restored).toEqual(before);
  });

  it("keeps deterministic resource density around 50~70% on open plains (leaving breathing room)", () => {
    const emptyOwners = new Map();
    const emptyReserved = new Set<number>();
    let eligible = 0;
    let placed = 0;
    for (let gz = 450; gz < 490; gz++) {
      for (let gx = 420; gx < 460; gx++) {
        const tile = getTileInfo(gx, gz, biome, emptyOwners);
        if (!tile.passable || tile.isRoad || tile.isBridge || tile.slope >= 0.14) continue;
        eligible++;
        if (sampleHybridResourceAtTile(tile, biome, emptyReserved, false)) {
          placed++;
        }
      }
    }
    expect(eligible).toBeGreaterThan(100);
    const ratio = placed / eligible;
    expect(ratio).toBeGreaterThan(0.48);
    expect(ratio).toBeLessThan(0.72);
  });

  it("finds nearest matching resource tile by kind and level and supports cycling matches", () => {
    const emptyOwners = new Map();
    const emptyReserved = new Set<number>();
    const sampleTile = (gx: number, gz: number) =>
      sampleHybridResourceAtTile(getTileInfo(gx, gz, biome, emptyOwners), biome, emptyReserved, false);

    const first = findNearestHybridResourceTile({
      originGx: 512,
      originGz: 512,
      kind: "IRON",
      level: 8,
      maxRadius: 45,
      matchIndex: 0,
      sampleTile,
    });
    const second = findNearestHybridResourceTile({
      originGx: 512,
      originGz: 512,
      kind: "IRON",
      level: 8,
      maxRadius: 45,
      matchIndex: 1,
      sampleTile,
    });
    expect(first).not.toBeNull();
    expect(first?.kind).toBe("IRON");
    expect(first?.level).toBe(8);
    expect(second).not.toBeNull();
    expect(second!.distance).toBeGreaterThanOrEqual(first!.distance);
    expect(second!.gx !== first!.gx || second!.gz !== first!.gz).toBe(true);
  });
});
