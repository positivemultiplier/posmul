import { clamp, lerp, smoothstep } from "./math3d";

export type SeasonBiomeId = "zhongyuan" | "chibi" | "northern";

export type AllianceOwner = 0 | 1 | 2 | 3; // 0=중립, 1=촉한(금/노랑), 2=조위(보라), 3=손오(파랑)

export type TileStructureKind =
  | "NONE"
  | "RESOURCE_GRAIN"
  | "RESOURCE_TIMBER"
  | "RESOURCE_IRON"
  | "RESOURCE_STONE"
  | "FORTRESS"
  | "CAPITAL";

export interface SeasonBiomeConfig {
  readonly id: SeasonBiomeId;
  readonly name: string;
  readonly subtitle: string;
  readonly seed: number;
  readonly waterLevel: number;
  readonly snowLine: number;
  readonly fogColor: [number, number, number];
  readonly skyTop: [number, number, number];
  readonly grassColorA: [number, number, number];
  readonly grassColorB: [number, number, number];
  readonly dirtColor: [number, number, number];
  readonly rockColorA: [number, number, number];
  readonly rockColorB: [number, number, number];
  readonly snowColor: [number, number, number];
  readonly treeTintA: [number, number, number];
  readonly treeTintB: [number, number, number];
}

export const SEASON_BIOMES: Record<SeasonBiomeId, SeasonBiomeConfig> = {
  zhongyuan: {
    id: "zhongyuan",
    name: "시즌 1 · 중원 산맥",
    subtitle: "험준한 중앙 산맥과 비옥한 평원 영토전 (천하결전 오마주)",
    seed: 202604,
    waterLevel: -0.45,
    snowLine: 18.5,
    fogColor: [0.68, 0.72, 0.67],
    skyTop: [0.46, 0.58, 0.70],
    grassColorA: [0.34, 0.45, 0.19],
    grassColorB: [0.49, 0.53, 0.24],
    dirtColor: [0.56, 0.47, 0.31],
    rockColorA: [0.31, 0.32, 0.29],
    rockColorB: [0.52, 0.51, 0.44],
    snowColor: [0.76, 0.77, 0.72],
    treeTintA: [0.13, 0.27, 0.11],
    treeTintB: [0.22, 0.36, 0.14],
  },
  chibi: {
    id: "chibi",
    name: "시즌 2 · 적벽 대강",
    subtitle: "장강 대하와 양안 절벽 요새를 둘러싼 도하 작전",
    seed: 202609,
    waterLevel: 1.15,
    snowLine: 19.0,
    fogColor: [0.64, 0.71, 0.73],
    skyTop: [0.42, 0.57, 0.72],
    grassColorA: [0.28, 0.42, 0.22],
    grassColorB: [0.43, 0.49, 0.26],
    dirtColor: [0.58, 0.50, 0.35],
    rockColorA: [0.33, 0.31, 0.28],
    rockColorB: [0.56, 0.47, 0.38],
    snowColor: [0.78, 0.77, 0.72],
    treeTintA: [0.11, 0.26, 0.14],
    treeTintB: [0.20, 0.35, 0.17],
  },
  northern: {
    id: "northern",
    name: "시즌 3 · 북벌 설산",
    subtitle: "만년설 빙벽 협곡과 침엽수림 요충지 공방",
    seed: 202701,
    waterLevel: -0.6,
    snowLine: 5.2,
    fogColor: [0.72, 0.77, 0.82],
    skyTop: [0.48, 0.59, 0.74],
    grassColorA: [0.31, 0.37, 0.24],
    grassColorB: [0.44, 0.46, 0.34],
    dirtColor: [0.46, 0.42, 0.36],
    rockColorA: [0.26, 0.29, 0.33],
    rockColorB: [0.49, 0.53, 0.58],
    snowColor: [0.88, 0.91, 0.95],
    treeTintA: [0.09, 0.21, 0.14],
    treeTintB: [0.17, 0.29, 0.21],
  },
};

export interface Slgtile3D {
  readonly gx: number;
  readonly gz: number;
  readonly worldX: number;
  readonly worldZ: number;
  readonly elevation: number;
  readonly slope: number;
  readonly passable: boolean;
  readonly isWater: boolean;
  readonly level: number;
  owner: AllianceOwner;
  readonly structure: TileStructureKind;
  readonly label?: string;
}

export interface PropInstance {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly scale: number;
  readonly rotY: number;
  readonly tintMix: number;
}

export interface BuildingInstance {
  readonly gx: number;
  readonly gz: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly scale: number;
  readonly rotY: number;
  readonly kind: TileStructureKind;
  readonly level: number;
  readonly label?: string;
}

export interface TerrainWorldData {
  readonly biome: SeasonBiomeConfig;
  readonly worldSize: number;
  readonly gridCount: number;
  readonly heightRes: number;
  readonly maxHeight: number;
  readonly heights: Float32Array;
  readonly slopes: Float32Array;
  readonly tiles: Slgtile3D[];
  readonly trees: PropInstance[];
  readonly rocks: PropInstance[];
  readonly buildings: BuildingInstance[];
}

function hash2D(ix: number, iz: number, seed: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function valueNoise2D(x: number, z: number, seed: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);

  const a = hash2D(ix, iz, seed);
  const b = hash2D(ix + 1, iz, seed);
  const c = hash2D(ix, iz + 1, seed);
  const d = hash2D(ix + 1, iz + 1, seed);
  return lerp(lerp(a, b, ux), lerp(c, d, ux), uz);
}

function fbm2D(x: number, z: number, seed: number, octaves = 5): number {
  let value = 0;
  let amp = 0.5;
  let freq = 1.0;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    value += amp * valueNoise2D(x * freq, z * freq, seed + i * 97);
    norm += amp;
    freq *= 2.04;
    amp *= 0.5;
  }
  return value / norm;
}

function ridgedFbm2D(x: number, z: number, seed: number, octaves = 6): number {
  let value = 0;
  let amp = 0.55;
  let freq = 1.0;
  let weight = 1.0;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    const n = valueNoise2D(x * freq, z * freq, seed + i * 131);
    let signal = 1.0 - Math.abs(n * 2.0 - 1.0);
    signal = signal * signal * weight;
    weight = clamp(signal * 1.9, 0.25, 1.0);
    value += signal * amp;
    norm += amp;
    freq *= 2.12;
    amp *= 0.49;
  }
  return value / norm;
}

function computeHeightAtNorm(
  u: number,
  v: number,
  biome: SeasonBiomeConfig
): number {
  const nx = (u - 0.5) * 2; // -1..1
  const nz = (v - 0.5) * 2; // -1..1
  const seed = biome.seed;

  if (biome.id === "zhongyuan") {
    // Diagonal dramatic central serrated mountain spine like 천하결전 screenshots
    const warp = (fbm2D(u * 4.5, v * 4.5, seed + 11, 3) - 0.5) * 0.24;
    // Spine runs from top-center-left to bottom-center-right with an S-curve
    const spineDist = Math.abs(nx * 0.88 - nz * 0.44 + Math.sin(nz * 2.4) * 0.08 + warp);
    // Spine length envelope (taper off slightly at far north/south ends)
    const lengthMask = smoothstep(0.92, 0.58, Math.abs(nz));
    const ridgeMask = Math.exp(-Math.pow(spineDist / 0.175, 2)) * (0.28 + 0.72 * lengthMask);

    // Secondary spur ridge branching southeast
    const spurDist = Math.abs((nx - 0.16) * 0.55 + (nz - 0.32) * 0.82 + warp * 0.6);
    const spurMask =
      Math.exp(-Math.pow(spurDist / 0.12, 2)) *
      smoothstep(-0.05, 0.25, nz) *
      smoothstep(0.85, 0.45, nz) *
      0.72;

    const mountainEnvelope = clamp(Math.max(ridgeMask, spurMask), 0, 1);
    const crags = ridgedFbm2D(u * 9.5, v * 9.5, seed + 37, 6);
    const fineRidges = ridgedFbm2D(u * 21.0, v * 21.0, seed + 71, 4);
    const plains = fbm2D(u * 5.0, v * 5.0, seed + 5, 4) * 1.15;

    // Sharp jagged alpine peaks rising abruptly out of gentle valley plains
    const peakHeight =
      Math.pow(mountainEnvelope, 1.35) * (7.2 + crags * 10.5 + fineRidges * 2.6);

    // Slight valley depression near foothills
    const foothill = smoothstep(0.05, 0.32, mountainEnvelope) * 0.75;
    return plains + foothill + peakHeight;
  }

  if (biome.id === "chibi") {
    // Great Yangtze river curving diagonally across the map + steep twin-bank cliffs
    const riverWarp = (fbm2D(u * 3.2, v * 3.2, seed + 19, 3) - 0.5) * 0.28;
    const riverDist = Math.abs(nx * 0.65 + nz * 0.75 + Math.sin(nx * 2.8) * 0.14 + riverWarp);
    const riverCarve = Math.exp(-Math.pow(riverDist / 0.13, 2)) * 2.4;

    const northCliffDist = Math.abs(riverDist - 0.26);
    const cliffMask =
      Math.exp(-Math.pow(northCliffDist / 0.14, 2)) *
      (0.5 + 0.5 * fbm2D(u * 4.2, v * 4.2, seed + 41, 3));
    const crags = ridgedFbm2D(u * 8.5, v * 8.5, seed + 53, 5);
    const plains = fbm2D(u * 5.0, v * 5.0, seed + 7, 4) * 1.35 + 1.45;

    return plains + cliffMask * (4.5 + crags * 8.5) - riverCarve;
  }

  // Northern snowy mountain passes (북벌 설산): two towering ridges flanking a central pass
  const warp = (fbm2D(u * 4.0, v * 4.0, seed + 23, 3) - 0.5) * 0.22;
  const passDist = Math.abs(nx * 0.75 - nz * 0.55 + warp);
  const valleyCut = Math.exp(-Math.pow(passDist / 0.22, 2));
  const ridgeWall = (1.0 - valleyCut) * smoothstep(1.15, 0.35, Math.hypot(nx, nz));
  const crags = ridgedFbm2D(u * 9.0, v * 9.0, seed + 61, 6);
  const plains = fbm2D(u * 5.5, v * 5.5, seed + 13, 4) * 1.0;

  return plains + Math.pow(ridgeWall, 1.15) * (4.0 + crags * 12.0);
}

export function sampleHeightBilinear(
  heights: Float32Array,
  heightRes: number,
  worldSize: number,
  worldX: number,
  worldZ: number
): number {
  const u = clamp((worldX / worldSize + 0.5) * (heightRes - 1), 0, heightRes - 1.001);
  const v = clamp((worldZ / worldSize + 0.5) * (heightRes - 1), 0, heightRes - 1.001);
  const x0 = Math.floor(u);
  const z0 = Math.floor(v);
  const x1 = Math.min(x0 + 1, heightRes - 1);
  const z1 = Math.min(z0 + 1, heightRes - 1);
  const tx = u - x0;
  const tz = v - z0;

  const h00 = heights[z0 * heightRes + x0];
  const h10 = heights[z0 * heightRes + x1];
  const h01 = heights[z1 * heightRes + x0];
  const h11 = heights[z1 * heightRes + x1];
  return lerp(lerp(h00, h10, tx), lerp(h01, h11, tx), tz);
}

export function generateTerrainWorld(biomeId: SeasonBiomeId): TerrainWorldData {
  const biome = SEASON_BIOMES[biomeId];
  const worldSize = 120;
  const gridCount = 48;
  const heightRes = 256;

  const heights = new Float32Array(heightRes * heightRes);
  const slopes = new Float32Array(heightRes * heightRes);

  let maxHeight = 1;
  for (let iz = 0; iz < heightRes; iz++) {
    const v = iz / (heightRes - 1);
    for (let ix = 0; ix < heightRes; ix++) {
      const u = ix / (heightRes - 1);
      const h = computeHeightAtNorm(u, v, biome);
      heights[iz * heightRes + ix] = h;
      if (h > maxHeight) maxHeight = h;
    }
  }

  const cellStep = worldSize / (heightRes - 1);
  for (let iz = 0; iz < heightRes; iz++) {
    for (let ix = 0; ix < heightRes; ix++) {
      const xm = Math.max(ix - 1, 0);
      const xp = Math.min(ix + 1, heightRes - 1);
      const zm = Math.max(iz - 1, 0);
      const zp = Math.min(iz + 1, heightRes - 1);
      const dhdx = (heights[iz * heightRes + xp] - heights[iz * heightRes + xm]) / (2 * cellStep);
      const dhdz = (heights[zp * heightRes + ix] - heights[zm * heightRes + ix]) / (2 * cellStep);
      const ny = 1 / Math.sqrt(dhdx * dhdx + 1 + dhdz * dhdz);
      slopes[iz * heightRes + ix] = clamp(1 - ny, 0, 1);
    }
  }

  // Generate 48x48 square SLG tiles with territories & structures
  const tiles: Slgtile3D[] = [];
  const buildings: BuildingInstance[] = [];
  const tileSize = worldSize / gridCount;
  const cityNames = ["허창", "낙양", "호로관", "완성", "양양", "한중"];
  let cityIdx = 0;

  for (let gz = 0; gz < gridCount; gz++) {
    for (let gx = 0; gx < gridCount; gx++) {
      const worldX = (gx + 0.5) * tileSize - worldSize * 0.5;
      const worldZ = (gz + 0.5) * tileSize - worldSize * 0.5;
      const elevation = sampleHeightBilinear(heights, heightRes, worldSize, worldX, worldZ);

      const u = clamp(Math.floor(((worldX / worldSize) + 0.5) * (heightRes - 1)), 0, heightRes - 1);
      const v = clamp(Math.floor(((worldZ / worldSize) + 0.5) * (heightRes - 1)), 0, heightRes - 1);
      const slope = slopes[v * heightRes + u];
      const isWater = elevation < biome.waterLevel;
      const isMountain = elevation > 3.9 || slope > 0.28;
      const passable = !isWater && !isMountain;

      const r1 = hash2D(gx * 3 + 7, gz * 5 + 11, biome.seed + 501);
      const r2 = hash2D(gx * 7 + 13, gz * 3 + 17, biome.seed + 709);

      // Assign realistic alliance territory clusters on either side of the mountain spine
      let owner: AllianceOwner = 0;
      if (passable) {
        const territoryNoise = fbm2D(gx * 0.12, gz * 0.12, biome.seed + 901, 3);
        const side = (gx - gridCount * 0.5) * 0.85 - (gz - gridCount * 0.5) * 0.42;
        if (side < -4.5) {
          // West flank: Gold/Yellow alliance (촉한) with scattered outpost tiles
          if (territoryNoise > 0.45 || (gz < 18 && territoryNoise > 0.36)) {
            owner = 1;
          } else if (r1 > 0.86) {
            owner = 1;
          }
        } else if (side > 3.5) {
          // East flank: Purple (조위) & Blue (손오) competing
          if (gx > gridCount * 0.78 && gz > gridCount * 0.36 && territoryNoise > 0.42) {
            owner = 3;
          } else if (territoryNoise > 0.38) {
            owner = 2;
          }
        }
      }

      // Level & structures
      let level = Math.min(8, Math.max(1, Math.floor(r1 * 7) + 1));
      let structure: TileStructureKind = "NONE";
      let label: string | undefined;

      if (passable && slope < 0.08 && elevation > biome.waterLevel + 0.25) {
        // Place iconic Lv.9 / Lv.10 resource tiles & fortresses near valley foothills
        const nearFoothill = elevation > 1.35 && elevation < 2.8;
        if (gx % 11 === 4 && gz % 11 === 4 && cityIdx < cityNames.length) {
          structure = cityIdx === 0 ? "CAPITAL" : "FORTRESS";
          level = cityIdx === 0 ? 10 : 9;
          label = cityNames[cityIdx++];
        } else if (nearFoothill && r2 > 0.915) {
          level = r1 > 0.52 ? 10 : 9;
          const kinds: TileStructureKind[] = [
            "RESOURCE_GRAIN",
            "RESOURCE_TIMBER",
            "RESOURCE_IRON",
            "RESOURCE_STONE",
          ];
          structure = kinds[Math.floor(r1 * 100) % kinds.length];
          label = String(level);
        } else if (r2 > 0.962) {
          level = 8;
          const kinds: TileStructureKind[] = [
            "RESOURCE_GRAIN",
            "RESOURCE_TIMBER",
            "RESOURCE_IRON",
            "RESOURCE_STONE",
          ];
          structure = kinds[Math.floor(r1 * 100) % kinds.length];
          label = "8";
        }
      }

      if (structure !== "NONE") {
        buildings.push({
          gx,
          gz,
          x: worldX,
          y: elevation,
          z: worldZ,
          scale: structure === "CAPITAL" ? 1.45 : structure === "FORTRESS" ? 1.15 : 0.78,
          rotY: Math.floor(r1 * 4) * (Math.PI / 2),
          kind: structure,
          level,
          label,
        });
      }

      tiles.push({
        gx,
        gz,
        worldX,
        worldZ,
        elevation,
        slope,
        passable,
        isWater,
        level,
        owner,
        structure,
        label,
      });
    }
  }

  // Generate 1,500+ GPU-instanced 3D pine trees hugging mountain foothills & forest groves
  const trees: PropInstance[] = [];
  const rocks: PropInstance[] = [];

  const treeAttempts = 5400;
  for (let i = 0; i < treeAttempts; i++) {
    const rx = hash2D(i, 19, biome.seed + 111);
    const rz = hash2D(i, 43, biome.seed + 223);
    const worldX = (rx - 0.5) * (worldSize * 0.96);
    const worldZ = (rz - 0.5) * (worldSize * 0.96);

    const elevation = sampleHeightBilinear(heights, heightRes, worldSize, worldX, worldZ);
    const u = clamp(Math.floor(((worldX / worldSize) + 0.5) * (heightRes - 1)), 0, heightRes - 1);
    const v = clamp(Math.floor(((worldZ / worldSize) + 0.5) * (heightRes - 1)), 0, heightRes - 1);
    const slope = slopes[v * heightRes + u];

    if (elevation < biome.waterLevel + 0.25) continue;

    // Dense pine forest belts along foothills (elevation 1.35..5.6, moderate slope)
    const forestNoise = fbm2D(rx * 11, rz * 11, biome.seed + 307, 3);
    const inFoothillBand = elevation > 1.25 && elevation < 5.8 && slope < 0.24;
    const inValleyGrove = elevation <= 1.25 && forestNoise > 0.64 && slope < 0.14;

    if ((inFoothillBand && forestNoise > 0.41) || inValleyGrove) {
      // Avoid placing trees directly on top of a building
      const gx = clamp(Math.floor((worldX / worldSize + 0.5) * gridCount), 0, gridCount - 1);
      const gz = clamp(Math.floor((worldZ / worldSize + 0.5) * gridCount), 0, gridCount - 1);
      if (tiles[gz * gridCount + gx].structure !== "NONE") continue;

      const rScale = hash2D(i, 71, biome.seed + 313);
      trees.push({
        x: worldX,
        y: elevation - 0.08,
        z: worldZ,
        scale: 0.68 + rScale * 0.72,
        rotY: hash2D(i, 97, biome.seed + 419) * Math.PI * 2,
        tintMix: hash2D(i, 127, biome.seed + 521),
      });
      if (trees.length >= 1650) break;
    }
  }

  // Generate 420+ craggy boulders around cliffs & plains
  for (let i = 0; i < 2400; i++) {
    const rx = hash2D(i, 151, biome.seed + 613);
    const rz = hash2D(i, 181, biome.seed + 719);
    const worldX = (rx - 0.5) * (worldSize * 0.94);
    const worldZ = (rz - 0.5) * (worldSize * 0.94);
    const elevation = sampleHeightBilinear(heights, heightRes, worldSize, worldX, worldZ);
    const u = clamp(Math.floor(((worldX / worldSize) + 0.5) * (heightRes - 1)), 0, heightRes - 1);
    const v = clamp(Math.floor(((worldZ / worldSize) + 0.5) * (heightRes - 1)), 0, heightRes - 1);
    const slope = slopes[v * heightRes + u];

    if (elevation < biome.waterLevel + 0.15) continue;
    if ((slope > 0.09 && slope < 0.34) || (elevation > 1.0 && rx * 17 % 1 > 0.78)) {
      rocks.push({
        x: worldX,
        y: elevation - 0.12,
        z: worldZ,
        scale: 0.32 + hash2D(i, 211, biome.seed + 821) * 0.75,
        rotY: hash2D(i, 233, biome.seed + 911) * Math.PI * 2,
        tintMix: hash2D(i, 251, biome.seed + 971),
      });
      if (rocks.length >= 420) break;
    }
  }

  return {
    biome,
    worldSize,
    gridCount,
    heightRes,
    maxHeight,
    heights,
    slopes,
    tiles,
    trees,
    rocks,
    buildings,
  };
}

export function renderHeightmapPreview(
  canvas: HTMLCanvasElement,
  world: TerrainWorldData
): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const size = world.heightRes;
  canvas.width = size;
  canvas.height = size;
  const img = ctx.createImageData(size, size);
  const data = img.data;
  const invMax = 1 / Math.max(world.maxHeight, 1);

  for (let i = 0; i < size * size; i++) {
    const h = world.heights[i];
    const idx = i * 4;
    if (h < world.biome.waterLevel) {
      data[idx] = 36;
      data[idx + 1] = 88;
      data[idx + 2] = 132;
      data[idx + 3] = 255;
    } else {
      const g = Math.floor(clamp(h * invMax, 0, 1) * 255);
      data[idx] = g;
      data[idx + 1] = g;
      data[idx + 2] = g;
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}
