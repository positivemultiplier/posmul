export type GraphicsQualityLevel = "LOW" | "MEDIUM" | "HIGH";

export interface GraphicsQualityPreset {
  readonly level: GraphicsQualityLevel;
  readonly label: string;
  readonly shortLabel: string;
  readonly dprCap: number;
  readonly shadowMapSize: number;
  readonly shadowsEnabled: boolean;
  readonly pbrDetailStrength: number;
  readonly treeDensityRatio: number;
}

export const GRAPHICS_QUALITY_STORAGE_KEY = "posmul_slg_gfx_quality_v1";

export const GRAPHICS_QUALITY_PRESETS: Record<GraphicsQualityLevel, GraphicsQualityPreset> = {
  LOW: {
    level: "LOW",
    label: "하 (절전)",
    shortLabel: "하",
    dprCap: 0.75,
    shadowMapSize: 256,
    shadowsEnabled: false,
    pbrDetailStrength: 0.35,
    treeDensityRatio: 0.30,
  },
  MEDIUM: {
    level: "MEDIUM",
    label: "중 (균형)",
    shortLabel: "중",
    dprCap: 1.0,
    shadowMapSize: 512,
    shadowsEnabled: true,
    pbrDetailStrength: 0.65,
    treeDensityRatio: 0.55,
  },
  HIGH: {
    level: "HIGH",
    label: "상 (최상)",
    shortLabel: "상",
    dprCap: 1.5,
    shadowMapSize: 1024,
    shadowsEnabled: true,
    pbrDetailStrength: 0.9,
    treeDensityRatio: 0.85,
  },
};

export function cycleGraphicsQuality(current: GraphicsQualityLevel): GraphicsQualityLevel {
  if (current === "HIGH") return "MEDIUM";
  if (current === "MEDIUM") return "LOW";
  return "HIGH";
}

function periodicHash(ix: number, iy: number, period: number, seed: number): number {
  const px = ((ix % period) + period) % period;
  const py = ((iy % period) + period) % period;
  const n = Math.sin(px * 127.1 + py * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function tileableNoise(u: number, v: number, freq: number, seed: number): number {
  const x = u * freq;
  const y = v * freq;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);

  const a = periodicHash(ix, iy, freq, seed);
  const b = periodicHash(ix + 1, iy, freq, seed);
  const c = periodicHash(ix, iy + 1, freq, seed);
  const d = periodicHash(ix + 1, iy + 1, freq, seed);
  return (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy;
}

function clampByte(v: number): number {
  return v <= 0 ? 0 : v >= 255 ? 255 : Math.round(v);
}

/**
 * Generates a deterministic seamless tileable 512x512 RGBA8 PBR micro-detail atlas:
 * - R: Grass / meadow blade clump albedo grain
 * - G: Eroded cliff limestone striation & pebble height bump
 * - B: Surface roughness variation (matte soil/grass vs crisp mineral rock glint)
 * - A: Micro ambient-occlusion crevice cavity
 */
export function generatePbrTerrainDetailAtlas(size = 512): Uint8Array {
  const dim = Math.max(64, Math.floor(size));
  const data = new Uint8Array(dim * dim * 4);
  const inv = 1 / dim;

  for (let y = 0; y < dim; y++) {
    const v = y * inv;
    for (let x = 0; x < dim; x++) {
      const u = x * inv;

      // R: Multi-octave grass micro-clump & soil speck grain
      const g1 = tileableNoise(u, v, 16, 11);
      const g2 = tileableNoise(u, v, 32, 23);
      const g3 = tileableNoise(u, v, 64, 37);
      const grassGrain = g1 * 0.45 + g2 * 0.35 + g3 * 0.2;

      // G: Stratified limestone ridges + sharp crag micro-bump
      const strata = tileableNoise(u, v * 2.0, 16, 53);
      const crag = Math.abs(tileableNoise(u, v, 32, 71) * 2 - 1);
      const pebble = tileableNoise(u, v, 64, 89);
      const rockBump = strata * 0.42 + (1 - crag) * 0.36 + pebble * 0.22;

      // B: PBR roughness map (higher = rougher/matte, lower = sharper mineral specular)
      const rough = 0.48 + g2 * 0.28 + crag * 0.24;

      // A: Micro crevice Ambient Occlusion
      const ao = 0.62 + (1 - crag) * 0.22 + grassGrain * 0.16;

      const idx = (y * dim + x) * 4;
      data[idx] = clampByte(grassGrain * 255);
      data[idx + 1] = clampByte(rockBump * 255);
      data[idx + 2] = clampByte(rough * 255);
      data[idx + 3] = clampByte(ao * 255);
    }
  }
  return data;
}
