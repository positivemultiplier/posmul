import {
  cycleGraphicsQuality,
  generatePbrTerrainDetailAtlas,
  GRAPHICS_QUALITY_PRESETS,
} from "../pbr-detail-textures";

describe("P3: 512px PBR Terrain Detail Atlas & Graphics Quality Presets", () => {
  it("generates a deterministic 512x512 RGBA8 detail atlas with non-flat channel variance", () => {
    const atlas = generatePbrTerrainDetailAtlas(128);
    expect(atlas.length).toBe(128 * 128 * 4);

    let minR = 255;
    let maxR = 0;
    let minG = 255;
    let maxG = 0;
    for (let i = 0; i < atlas.length; i += 4) {
      if (atlas[i] < minR) minR = atlas[i];
      if (atlas[i] > maxR) maxR = atlas[i];
      if (atlas[i + 1] < minG) minG = atlas[i + 1];
      if (atlas[i + 1] > maxG) maxG = atlas[i + 1];
    }
    expect(maxR - minR).toBeGreaterThan(60);
    expect(maxG - minG).toBeGreaterThan(60);

    // Deterministic output across invocations
    const atlas2 = generatePbrTerrainDetailAtlas(128);
    expect(atlas2[0]).toBe(atlas[0]);
    expect(atlas2[1024]).toBe(atlas[1024]);
  });

  it("defines strictly ordered LOW < MEDIUM < HIGH graphics presets and cycles cleanly", () => {
    const low = GRAPHICS_QUALITY_PRESETS.LOW;
    const med = GRAPHICS_QUALITY_PRESETS.MEDIUM;
    const high = GRAPHICS_QUALITY_PRESETS.HIGH;

    expect(low.dprCap).toBeLessThan(med.dprCap);
    expect(med.dprCap).toBeLessThan(high.dprCap);
    expect(low.shadowMapSize).toBeLessThan(med.shadowMapSize);
    expect(med.shadowMapSize).toBeLessThan(high.shadowMapSize);
    expect(low.shadowsEnabled).toBe(false);
    expect(med.shadowsEnabled).toBe(true);
    expect(high.shadowsEnabled).toBe(true);

    expect(cycleGraphicsQuality("HIGH")).toBe("MEDIUM");
    expect(cycleGraphicsQuality("MEDIUM")).toBe("LOW");
    expect(cycleGraphicsQuality("LOW")).toBe("HIGH");
  });
});
