import { clamp, lerp, smoothstep } from "./math3d";

export type SeasonBiomeId = "zhongyuan" | "chibi" | "northern";

export type AllianceOwner = 0 | 1 | 2 | 3; // 0=중립, 1=촉한(금), 2=조위(보라), 3=손오(파랑)

export type TileStructureKind =
  | "NONE"
  | "RESOURCE_GRAIN"
  | "RESOURCE_TIMBER"
  | "RESOURCE_IRON"
  | "RESOURCE_STONE"
  | "FORTRESS"
  | "CAPITAL"
  | "BRIDGE";

export const CONTINENT_GRID_COUNT = 1024; // 1,024 x 1,024 = 1,048,576 tiles (104만 칸)
export const TILE_WORLD_SIZE = 2.0;
export const CONTINENT_WORLD_SIZE = CONTINENT_GRID_COUNT * TILE_WORLD_SIZE; // 2048.0
export const STREAM_PATCH_TILES = 112; // Active GPU streaming window = 112x112 tiles (prevents side-tile clipping on zoom-out)

export interface SeasonBiomeConfig {
  readonly id: SeasonBiomeId;
  readonly name: string;
  readonly subtitle: string;
  readonly seed: number;
  readonly waterLevel: number;
  readonly snowLine: number;
  readonly fogColor: [number, number, number];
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
    name: "시즌 1 · 천하결전 10주 중원",
    subtitle: "출생주 6주 · 자원주 3주 · 사예(낙양) 3중 동심원 산맥과 9대 관문",
    seed: 202604,
    waterLevel: 0.85,
    snowLine: 13.2,
    fogColor: [0.68, 0.72, 0.67],
    grassColorA: [0.34, 0.46, 0.20],
    grassColorB: [0.50, 0.54, 0.25],
    dirtColor: [0.56, 0.47, 0.31],
    rockColorA: [0.31, 0.32, 0.29],
    rockColorB: [0.53, 0.52, 0.45],
    snowColor: [0.78, 0.79, 0.75],
    treeTintA: [0.13, 0.27, 0.11],
    treeTintB: [0.22, 0.36, 0.14],
  },
  chibi: {
    id: "chibi",
    name: "시즌 2 · 적벽 대강",
    subtitle: "장강 본류와 3대 나루터 교량을 둘러싼 대규모 도하 공방전",
    seed: 202609,
    waterLevel: 1.05,
    snowLine: 12.0,
    fogColor: [0.64, 0.71, 0.74],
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
    subtitle: "설산 산맥 협곡과 빙하 계곡을 관통하는 3라인 북벌전",
    seed: 202701,
    waterLevel: 0.72,
    snowLine: 3.3,
    fogColor: [0.72, 0.77, 0.82],
    grassColorA: [0.31, 0.38, 0.25],
    grassColorB: [0.44, 0.46, 0.34],
    dirtColor: [0.46, 0.42, 0.36],
    rockColorA: [0.26, 0.29, 0.33],
    rockColorB: [0.49, 0.53, 0.58],
    snowColor: [0.88, 0.91, 0.95],
    treeTintA: [0.09, 0.21, 0.14],
    treeTintB: [0.17, 0.29, 0.21],
  },
};

export interface ContinentLandmark {
  readonly id: string;
  readonly name: string;
  readonly lane: "TOP" | "MID" | "BOT" | "BASE";
  readonly gx: number;
  readonly gz: number;
  readonly kind: "CAPITAL" | "FORTRESS" | "BRIDGE";
  readonly level: number;
  readonly defaultOwner: AllianceOwner;
}

export const CONTINENT_LANDMARKS: readonly ContinentLandmark[] = [
  // === 《삼국지: 천하결전》 S1 10주 주부 (실제 120×120 활성 전장 gx,gz ∈ [452..571]) ===
  { id: "mid-luoyang", name: "낙양 (사예 황성)", lane: "MID", gx: 512, gz: 512, kind: "CAPITAL", level: 20, defaultOwner: 0 },
  { id: "s1-jizhou-ye", name: "업 (기주 자원주)", lane: "MID", gx: 528, gz: 489, kind: "CAPITAL", level: 15, defaultOwner: 2 },
  { id: "s1-yuzhou-xuchang", name: "허창 (예주 자원주)", lane: "MID", gx: 528, gz: 534, kind: "CAPITAL", level: 15, defaultOwner: 3 },
  { id: "s1-yongzhou-changan", name: "장안 (옹주 자원주)", lane: "MID", gx: 487, gz: 512, kind: "CAPITAL", level: 15, defaultOwner: 1 },
  { id: "s1-youzhou-ji", name: "계 (유주 출생주)", lane: "TOP", gx: 512, gz: 466, kind: "FORTRESS", level: 10, defaultOwner: 2 },
  { id: "s1-qingzhou-linzi", name: "임치 (청주 출생주)", lane: "TOP", gx: 553, gz: 484, kind: "FORTRESS", level: 10, defaultOwner: 2 },
  { id: "s1-xuzhou-xiapi", name: "하비 (서주 출생주)", lane: "BOT", gx: 553, gz: 539, kind: "FORTRESS", level: 10, defaultOwner: 3 },
  { id: "s1-yangzhou-jianye", name: "건업 (양주 출생주)", lane: "BOT", gx: 512, gz: 557, kind: "FORTRESS", level: 10, defaultOwner: 3 },
  { id: "s1-yizhou-chengdu", name: "성도 (익주 출생주)", lane: "BOT", gx: 470, gz: 539, kind: "FORTRESS", level: 10, defaultOwner: 1 },
  { id: "s1-liangzhou-wuwei", name: "무위 (량주 출생주)", lane: "TOP", gx: 470, gz: 484, kind: "FORTRESS", level: 10, defaultOwner: 1 },
  // === 대륙 외곽 요충지 & 대하 교량 (1,024×1,024 전체 대륙 호환) ===
  { id: "top-gate", name: "기산관 (북부 외곽)", lane: "TOP", gx: 512, gz: 174, kind: "FORTRESS", level: 9, defaultOwner: 0 },
  { id: "mid-west", name: "동관 외성 (서부)", lane: "MID", gx: 392, gz: 504, kind: "FORTRESS", level: 9, defaultOwner: 1 },
  { id: "mid-east", name: "호로관 외성 (동부)", lane: "MID", gx: 632, gz: 518, kind: "FORTRESS", level: 9, defaultOwner: 2 },
  { id: "bot-bridge", name: "양양 대교 (남부)", lane: "BOT", gx: 512, gz: 842, kind: "BRIDGE", level: 9, defaultOwner: 0 },
  { id: "bot-ferry-w", name: "강릉 나루", lane: "BOT", gx: 318, gz: 834, kind: "BRIDGE", level: 8, defaultOwner: 1 },
  { id: "bot-ferry-e", name: "적벽 나루", lane: "BOT", gx: 716, gz: 838, kind: "BRIDGE", level: 8, defaultOwner: 3 },
];

export interface Slgtile3D {
  readonly gx: number;
  readonly gz: number;
  readonly worldX: number;
  readonly worldZ: number;
  readonly elevation: number;
  readonly slope: number;
  readonly passable: boolean;
  readonly isWater: boolean;
  readonly isMountain: boolean;
  readonly isBridge: boolean;
  readonly isRoad: boolean;
  readonly lane: "TOP" | "MID" | "BOT" | "WILD";
  readonly level: number;
  readonly owner: AllianceOwner;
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

export interface StreamingPatchData {
  readonly originGx: number;
  readonly originGz: number;
  readonly patchTiles: number;
  readonly centerWorldX: number;
  readonly centerWorldZ: number;
  readonly territoryBytes: Uint8Array;
  readonly trees: PropInstance[];
  readonly rocks: PropInstance[];
  readonly buildings: BuildingInstance[];
  readonly bridges: PropInstance[];
}

export function tileKey(gx: number, gz: number): number {
  return gz * CONTINENT_GRID_COUNT + gx;
}

export function tileToWorld(gx: number, gz: number): [number, number] {
  return [
    (gx + 0.5) * TILE_WORLD_SIZE - CONTINENT_WORLD_SIZE * 0.5,
    (gz + 0.5) * TILE_WORLD_SIZE - CONTINENT_WORLD_SIZE * 0.5,
  ];
}

export function worldToTile(worldX: number, worldZ: number): [number, number] {
  const gx = clamp(
    Math.floor((worldX + CONTINENT_WORLD_SIZE * 0.5) / TILE_WORLD_SIZE),
    0,
    CONTINENT_GRID_COUNT - 1
  );
  const gz = clamp(
    Math.floor((worldZ + CONTINENT_WORLD_SIZE * 0.5) / TILE_WORLD_SIZE),
    0,
    CONTINENT_GRID_COUNT - 1
  );
  return [gx, gz];
}

function hash2D(ix: number, iz: number, seed: number): number {
  let n =
    Math.imul(ix, 374761393) +
    Math.imul(iz, 668265263) +
    Math.imul(seed, 1442695041);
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

function fbm2D(x: number, z: number, seed: number, octaves = 4): number {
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

function ridgedFbm2D(x: number, z: number, seed: number, octaves = 5): number {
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

function getRiverCenterV(u: number, biomeId: SeasonBiomeId): number {
  if (biomeId === "chibi") {
    return 0.72 + Math.sin(u * 5.8 + 0.4) * 0.055;
  }
  return 0.822 + Math.sin(u * 7.2) * 0.022;
}

export function isBridgeAtTile(
  gx: number,
  gz: number,
  biome: SeasonBiomeConfig
): boolean {
  const u = (gx + 0.5) / CONTINENT_GRID_COUNT;
  const v = (gz + 0.5) / CONTINENT_GRID_COUNT;
  const riverV = getRiverCenterV(u, biome.id);
  const inRiverBand = Math.abs(v - riverV) < 0.017;
  if (!inRiverBand) return false;

  // 3 strategic wooden bridges spanning the southern river
  const bridgeXs = [318, 512, 716];
  return bridgeXs.some((bx) => Math.abs(gx - bx) <= 2);
}

function razorRidge(dist: number, halfWidth: number): number {
  const norm = Math.abs(dist) / halfWidth;
  if (norm >= 1.0) return 0;
  // Ultra-slim knife-edge ridge (Cheonha Gyeoljeon 2.5~4 tile spine width!)
  return Math.pow(1.0 - norm, 1.62);
}

// 《삼국지: 천하결전》 S1 9대 관문 월드 좌표 (120×120 활성 전장 [-120..+120] 기준)
// gx = 452 + Math.round(ratioQ * 119), worldX = (gx + 0.5 - 512) * 2
const S1_GATE_WORLD_PASSES: ReadonlyArray<readonly [number, number, number]> = [
  // Lv.11 출생주 -> 자원주 6대 관문 (중환 산맥 협곡 개방)
  [12, -65, 11.5], // 백마진 (0.55, 0.23)
  [61, -20, 11.5], // 관도 (0.76, 0.42)
  [54, 40, 11.5], // 유수구 (0.73, 0.67)
  [10, 63, 11.5], // 합비진 (0.54, 0.77)
  [-58, 37, 11.5], // 양평관 (0.26, 0.66)
  [-58, -39, 11.5], // 소관 (0.26, 0.34)
  // Lv.16 자원주 -> 사예 3대 관문 (내환 산맥 협곡 개방)
  [16, -24, 11.5], // 맹진 (0.57, 0.40)
  [23, 18, 11.5], // 호로관 (0.60, 0.58)
  [-29, 0, 12.5], // 동관 (0.38, 0.50)
  // 동쪽 사예 직통 황실가도 (낙양 동문 -> 허창/업 연결)
  [29, 0, 11.0],
];

// 10주 주부 평탄화 좌표 (성채 주변 산맥 침범 방지)
const S1_CAPITAL_FLAT_ZONES: ReadonlyArray<readonly [number, number, number]> = [
  [0, 0, 15.0], // 낙양
  [33, -45, 11.0], // 업
  [33, 45, 11.0], // 허창
  [-49, 0, 11.0], // 장안
  [0, -91, 10.0], // 계
  [83, -55, 10.0], // 임치
  [83, 55, 10.0], // 하비
  [0, 91, 10.0], // 건업
  [-83, 55, 10.0], // 성도
  [-83, -55, 10.0], // 무위
];

/**
 * Deterministic 1,024x1,024 Continent Height Field:
 * - Inside the playable 120x120 S1 battleground (worldX, worldZ in [-120..+120]):
 *   《삼국지: 천하결전》 3-tier concentric mountain barriers (사예 내환 + 자원주 중환 + 방사형 주 경계 산맥)
 *   with narrow canyon passes carved cleanly at the 9 strategic gates & 10 province capitals!
 * - Outside [-120..+120]: Full 1,024x1,024 continent mountain chains & southern river bridges.
 */
export function sampleContinentHeight(
  worldX: number,
  worldZ: number,
  biome: SeasonBiomeConfig
): number {
  const u = clamp(worldX / CONTINENT_WORLD_SIZE + 0.5, 0, 1);
  const seed = biome.seed;

  // World-space warp so mountain ridges snake organically while staying ultra-slim
  const warpW = (fbm2D(worldX * 0.017, worldZ * 0.017, seed + 17, 3) - 0.5) * 11.0;
  const fineWarp = (fbm2D(worldX * 0.045, worldZ * 0.045, seed + 29, 3) - 0.5) * 4.5;

  // 1) Outer continent East-West mountain chains (outside 120x120 S1 playable core)
  const eastWestEnv = smoothstep(0.10, 0.16, u) * smoothstep(0.90, 0.84, u);
  const northChainZ = -380 + Math.sin(u * 6.2 + 0.3) * 44 + warpW;
  const northChain = razorRidge(worldZ - northChainZ, 9.6) * eastWestEnv;

  const southChainZ = 360 - Math.sin(u * 5.6 + 0.9) * 42 + warpW;
  const southChain = razorRidge(worldZ - southChainZ, 9.6) * eastWestEnv;

  const rimNorthZ = -850 + Math.cos(u * 5.4) * 30 + warpW * 0.6;
  const rimNorth = razorRidge(worldZ - rimNorthZ, 10.6) * eastWestEnv * 0.94;

  // 2) Central Meridian Mountain Spine — faded out inside S1 120x120 core so concentric rings shine
  const radialDist = Math.hypot(worldX, worldZ);
  const outsideS1Core = smoothstep(116, 134, radialDist);

  const midSpineX = Math.sin(worldZ * 0.014) * 9.5 + warpW * 0.30;
  const midSpineDist = Math.abs(worldX - midSpineX);
  const passTop = Math.exp(-Math.pow((worldZ + 676) / 9.8, 2));
  const passMid = Math.exp(-Math.pow((worldZ - 0) / 10.2, 2));
  const passBot = Math.exp(-Math.pow((worldZ - 660) / 21.0, 2));
  const gateCarveOuter = clamp(passTop + passMid + passBot, 0, 1);

  const meridianChain =
    razorRidge(midSpineDist, 8.8) *
    smoothstep(-940, -820, worldZ) *
    smoothstep(940, 820, worldZ) *
    (1.0 - gateCarveOuter) *
    outsideS1Core;

  // 3) Flanking tactical mountain walls outside S1 120x120 core
  const flankMask =
    razorRidge(Math.abs(worldX) - 240, 8.6) *
    (1.0 - Math.exp(-Math.pow(worldZ / 12.5, 2))) *
    (1.0 - Math.exp(-Math.pow((worldZ + 676) / 12.5, 2))) *
    (1.0 - Math.exp(-Math.pow((worldZ - 660) / 28.0, 2))) *
    0.92;

  // 4) 《삼국지: 천하결전》 S1 10-Province Concentric Mountain Rings + Radial Province Borders (inside [-124..+124])
  let s1MountainMask = 0;
  if (radialDist < 128) {
    const angle = Math.atan2(worldZ, worldX);
    const ringWobble = Math.sin(angle * 5 + 0.4) * 2.2 + fineWarp * 0.7;

    // Inner ring separating 사예(낙양) from 자원주 3주 (r ≈ 29 world = 14.5 tiles)
    const innerRing = razorRidge(radialDist - (29.0 + ringWobble * 0.65), 4.6) * 0.92;

    // Middle ring separating 자원주 3주 from 출생주 6주 (r ≈ 64.5 world = 32.2 tiles)
    const midRing = razorRidge(radialDist - (64.5 + ringWobble), 5.2) * 0.95;

    // Radial province divider ridges between 3 resource provinces (r in 31..62)
    // Offset eastern spoke slightly north/south of z=0 so the Imperial East Highway stays clear
    const resEnv = smoothstep(30, 35, radialDist) * smoothstep(64, 59, radialDist);
    let resSpoke = 0;
    if (resEnv > 0.01) {
      const spokeAngles = [0.26, (2 * Math.PI) / 3, (-2 * Math.PI) / 3];
      for (const sa of spokeAngles) {
        const dAng = Math.abs(Math.atan2(Math.sin(angle - sa), Math.cos(angle - sa)));
        const perpDist = dAng * radialDist;
        resSpoke = Math.max(resSpoke, razorRidge(perpDist + fineWarp * 0.35, 3.8));
      }
      resSpoke *= resEnv * 0.78;
    }

    // Radial province divider ridges between 6 starting provinces (r in 66..118)
    const startEnv = smoothstep(66, 72, radialDist) * smoothstep(120, 112, radialDist);
    let startSpoke = 0;
    if (startEnv > 0.01) {
      const outerSpokes = [-Math.PI / 3, 0.16, Math.PI / 3, (2 * Math.PI) / 3, (-2 * Math.PI) / 3];
      for (const sa of outerSpokes) {
        const dAng = Math.abs(Math.atan2(Math.sin(angle - sa), Math.cos(angle - sa)));
        const perpDist = dAng * radialDist;
        startSpoke = Math.max(startSpoke, razorRidge(perpDist + fineWarp * 0.4, 4.0));
      }
      startSpoke *= startEnv * 0.72;
    }

    const rawS1 = Math.max(innerRing, midRing, resSpoke, startSpoke);

    // Carve clean strategic canyon passes at all 9 S1 gates & 10 province capitals
    let passCarve = 0;
    for (const [gxW, gzW, rad] of S1_GATE_WORLD_PASSES) {
      const d = Math.hypot(worldX - gxW, worldZ - gzW);
      if (d < rad * 1.8) {
        passCarve = Math.max(passCarve, Math.exp(-Math.pow(d / rad, 2)));
      }
    }
    for (const [cxW, czW, rad] of S1_CAPITAL_FLAT_ZONES) {
      const d = Math.hypot(worldX - cxW, worldZ - czW);
      if (d < rad * 1.8) {
        passCarve = Math.max(passCarve, Math.exp(-Math.pow(d / rad, 2)));
      }
    }
    s1MountainMask = rawS1 * (1.0 - clamp(passCarve, 0, 1));
  }

  const ridgeMask = clamp(
    Math.max(northChain, southChain, rimNorth, meridianChain, flankMask, s1MountainMask),
    0,
    1
  );

  // Tall, jagged alpine spires (~12.5..17.2 tall on ultra-slim spines -> crisp cliffs & shadows!)
  const crags = ridgedFbm2D(worldX * 0.056, worldZ * 0.056, seed + 37, 5);
  const fine = ridgedFbm2D(worldX * 0.135, worldZ * 0.135, seed + 71, 3);
  const plains = 1.25 + fbm2D(worldX * 0.015, worldZ * 0.015, seed + 5, 3) * 0.40;
  const peakScale = biome.id === "northern" ? 1.12 : 1.0;
  const mountainH =
    Math.pow(ridgeMask, 1.02) * (6.0 + crags * 8.4 + fine * 2.6) * peakScale;

  // Winding Southern River (and wide Yangtze in Season 2)
  const riverV = getRiverCenterV(u, biome.id);
  const riverZ = (riverV - 0.5) * CONTINENT_WORLD_SIZE;
  const riverHalfWidth = biome.id === "chibi" ? 24.0 : 13.0;
  const riverDist = Math.abs(worldZ - riverZ);
  const riverCarve = Math.exp(-Math.pow(riverDist / riverHalfWidth, 2)) * 1.65;

  return plains + mountainH - riverCarve;
}

export function sampleContinentSlope(
  worldX: number,
  worldZ: number,
  biome: SeasonBiomeConfig
): number {
  const step = 1.5;
  const hL = sampleContinentHeight(worldX - step, worldZ, biome);
  const hR = sampleContinentHeight(worldX + step, worldZ, biome);
  const hD = sampleContinentHeight(worldX, worldZ - step, biome);
  const hU = sampleContinentHeight(worldX, worldZ + step, biome);
  const dhdx = (hR - hL) / (2 * step);
  const dhdz = (hU - hD) / (2 * step);
  const ny = 1 / Math.sqrt(dhdx * dhdx + 1 + dhdz * dhdz);
  return clamp(1 - ny, 0, 1);
}

function getLaneAtTile(gx: number, gz: number): "TOP" | "MID" | "BOT" | "WILD" {
  const v = (gz + 0.5) / CONTINENT_GRID_COUNT;
  if (v >= 0.11 && v <= 0.27) return "TOP";
  if (v >= 0.36 && v <= 0.63) return "MID";
  if (v >= 0.72 && v <= 0.90) return "BOT";
  return "WILD";
}

function isStrategicRoad(gx: number, gz: number): boolean {
  const u = (gx + 0.5) / CONTINENT_GRID_COUNT;
  const v = (gz + 0.5) / CONTINENT_GRID_COUNT;
  if (u < 0.13 || u > 0.88) return false;
  // Organic curved ochre road network threading cleanly through all 3 lane passes
  const topCurveV = 0.170 + Math.sin((u - 0.5) * 9.5) * 0.014;
  const midCurveV = 0.500 + Math.sin((u - 0.5) * 11.0) * 0.011;
  const botCurveV = 0.790 + Math.sin((u - 0.5) * 8.5) * 0.016;
  const onTopRoad = Math.abs(v - topCurveV) < 0.0042;
  const onMidRoad = Math.abs(v - midCurveV) < 0.0052;
  const onBotRoad = Math.abs(v - botCurveV) < 0.0042;
  // Vertical approach spurs connecting Western/Eastern bases to the 3 lanes
  const onWestSpur = Math.abs(u - 0.145) < 0.0045 && v >= 0.17 && v <= 0.82;
  const onEastSpur = Math.abs(u - 0.855) < 0.0045 && v >= 0.17 && v <= 0.82;
  return onTopRoad || onMidRoad || onBotRoad || onWestSpur || onEastSpur;
}

export function getTileInfo(
  gx: number,
  gz: number,
  biome: SeasonBiomeConfig,
  ownerOverrides: ReadonlyMap<number, AllianceOwner>
): Slgtile3D {
  const [worldX, worldZ] = tileToWorld(gx, gz);
  const elevation = sampleContinentHeight(worldX, worldZ, biome);
  const slope = sampleContinentSlope(worldX, worldZ, biome);

  const isBridge = isBridgeAtTile(gx, gz, biome);
  const isWater = elevation < biome.waterLevel && !isBridge;
  const isMountain = elevation > 2.68 || slope > 0.23;
  const passable = isBridge || (!isWater && !isMountain);
  const isRoad = passable && (isBridge || isStrategicRoad(gx, gz));
  const lane = getLaneAtTile(gx, gz);

  // Check if landmark occupies this exact tile
  const landmark = CONTINENT_LANDMARKS.find((l) => l.gx === gx && l.gz === gz);

  const r1 = hash2D(gx * 3 + 7, gz * 5 + 11, biome.seed + 501);
  const r2 = hash2D(gx * 7 + 13, gz * 3 + 17, biome.seed + 709);

  // Default alliance territory distribution (West = 촉한, Northeast = 조위, Southeast = 손오)
  let owner: AllianceOwner = 0;
  const override = ownerOverrides.get(tileKey(gx, gz));
  if (override !== undefined) {
    owner = override;
  } else if (landmark) {
    owner = landmark.defaultOwner;
  } else if (passable) {
    const u = gx / CONTINENT_GRID_COUNT;
    const v = gz / CONTINENT_GRID_COUNT;
    const n = fbm2D(u * 26, v * 26, biome.seed + 901, 3);
    if (u < 0.44 && n > 0.48) owner = 1;
    else if (u > 0.56 && v < 0.66 && n > 0.48) owner = 2;
    else if (u > 0.56 && v >= 0.66 && n > 0.47) owner = 3;
  }

  let level = Math.min(8, Math.max(1, Math.floor(r1 * 7) + 1));
  let structure: TileStructureKind = "NONE";
  let label: string | undefined;

  if (landmark) {
    structure = landmark.kind;
    level = landmark.level;
    label = landmark.name;
  } else if (isBridge) {
    structure = "BRIDGE";
    level = 8;
  } else if (passable && slope < 0.08 && !isRoad) {
    if (r2 > 0.986) {
      level = r1 > 0.5 ? 10 : 9;
      const kinds: TileStructureKind[] = [
        "RESOURCE_GRAIN",
        "RESOURCE_TIMBER",
        "RESOURCE_IRON",
        "RESOURCE_STONE",
      ];
      structure = kinds[Math.floor(r1 * 100) % kinds.length];
      label = String(level);
    } else if (r2 > 0.972) {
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

  return {
    gx,
    gz,
    worldX,
    worldZ,
    elevation,
    slope,
    passable,
    isWater,
    isMountain,
    isBridge,
    isRoad,
    lane,
    level,
    owner,
    structure,
    label,
  };
}

export function buildStreamingPatch(
  centerGx: number,
  centerGz: number,
  biome: SeasonBiomeConfig,
  ownerOverrides: ReadonlyMap<number, AllianceOwner>
): StreamingPatchData {
  const half = Math.floor(STREAM_PATCH_TILES / 2);
  const originGx = clamp(centerGx - half, 0, CONTINENT_GRID_COUNT - STREAM_PATCH_TILES);
  const originGz = clamp(centerGz - half, 0, CONTINENT_GRID_COUNT - STREAM_PATCH_TILES);

  const territoryBytes = new Uint8Array(STREAM_PATCH_TILES * STREAM_PATCH_TILES * 4);
  const trees: PropInstance[] = [];
  const rocks: PropInstance[] = [];
  const buildings: BuildingInstance[] = [];
  const bridges: PropInstance[] = [];

  for (let lz = 0; lz < STREAM_PATCH_TILES; lz++) {
    const gz = originGz + lz;
    for (let lx = 0; lx < STREAM_PATCH_TILES; lx++) {
      const gx = originGx + lx;
      const tile = getTileInfo(gx, gz, biome, ownerOverrides);

      const idx = (lz * STREAM_PATCH_TILES + lx) * 4;
      const flags =
        (tile.passable ? 1 : 0) |
        (tile.isRoad ? 2 : 0) |
        (tile.isBridge ? 4 : 0);
      territoryBytes[idx] = tile.owner;
      territoryBytes[idx + 1] = flags;
      territoryBytes[idx + 2] = tile.level;
      territoryBytes[idx + 3] = 255;

      if (tile.isBridge) {
        bridges.push({
          x: tile.worldX,
          y: biome.waterLevel + 0.08,
          z: tile.worldZ,
          scale: 1.0,
          rotY: Math.PI * 0.5,
          tintMix: 0.5,
        });
      }

      if (tile.structure !== "NONE" && tile.structure !== "BRIDGE") {
        buildings.push({
          gx,
          gz,
          x: tile.worldX,
          y: tile.elevation,
          z: tile.worldZ,
          scale:
            tile.structure === "CAPITAL"
              ? 1.45
              : tile.structure === "FORTRESS"
                ? 1.15
                : 0.72,
          rotY: Math.floor(hash2D(gx, gz, biome.seed + 31) * 4) * (Math.PI / 2),
          kind: tile.structure,
          level: tile.level,
          label: tile.label,
        });
      }

      // Cheonha-style foothill forest belt hugging mountain bases (masks ridge seam cleanly!)
      if (!tile.isWater && !tile.isRoad && tile.structure === "NONE") {
        const forestN = fbm2D(gx * 0.09, gz * 0.09, biome.seed + 307, 3);
        const inFoothill = tile.elevation > 1.62 && tile.elevation < 3.55 && tile.slope < 0.28;
        const inGrove = tile.elevation <= 1.62 && forestN > 0.72 && tile.slope < 0.12;

        if ((inFoothill && forestN > 0.34) || inGrove) {
          const count = inFoothill ? 3 : 1;
          for (let k = 0; k < count; k++) {
            const ox = (hash2D(gx * 3 + k, gz * 5, biome.seed + 111) - 0.5) * 1.75;
            const oz = (hash2D(gx * 5, gz * 3 + k, biome.seed + 223) - 0.5) * 1.75;
            const tx = tile.worldX + ox;
            const tz = tile.worldZ + oz;
            const ty = sampleContinentHeight(tx, tz, biome);
            if (ty < biome.waterLevel + 0.22) continue;
            trees.push({
              x: tx,
              y: ty - 0.06,
              z: tz,
              scale: 0.68 + hash2D(gx + k, gz * 7, biome.seed + 313) * 0.72,
              rotY: hash2D(gx * 7, gz + k, biome.seed + 419) * Math.PI * 2,
              tintMix: hash2D(gx + 13, gz + k, biome.seed + 521),
            });
          }
        } else if (tile.slope > 0.10 && tile.slope < 0.30 && hash2D(gx, gz, biome.seed + 613) > 0.84) {
          rocks.push({
            x: tile.worldX,
            y: tile.elevation - 0.10,
            z: tile.worldZ,
            scale: 0.32 + hash2D(gx, gz, biome.seed + 821) * 0.65,
            rotY: hash2D(gx, gz, biome.seed + 911) * Math.PI * 2,
            tintMix: 0.5,
          });
        }
      }
    }
  }

  const [wx0, wz0] = tileToWorld(originGx, originGz);
  const [wx1, wz1] = tileToWorld(
    originGx + STREAM_PATCH_TILES - 1,
    originGz + STREAM_PATCH_TILES - 1
  );

  return {
    originGx,
    originGz,
    patchTiles: STREAM_PATCH_TILES,
    centerWorldX: (wx0 + wx1) * 0.5,
    centerWorldZ: (wz0 + wz1) * 0.5,
    territoryBytes,
    trees,
    rocks,
    buildings,
    bridges,
  };
}

export function renderContinentMinimap(
  canvas: HTMLCanvasElement,
  biome: SeasonBiomeConfig,
  mode: "strategic" | "heightmap",
  cameraGx: number,
  cameraGz: number
): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const size = 192;
  if (canvas.width !== size || canvas.height !== size) {
    canvas.width = size;
    canvas.height = size;
  }

  const img = ctx.createImageData(size, size);
  const data = img.data;

  for (let py = 0; py < size; py++) {
    const gz = Math.floor((py / size) * CONTINENT_GRID_COUNT);
    const wz = ((py + 0.5) / size - 0.5) * CONTINENT_WORLD_SIZE;
    for (let px = 0; px < size; px++) {
      const gx = Math.floor((px / size) * CONTINENT_GRID_COUNT);
      const wx = ((px + 0.5) / size - 0.5) * CONTINENT_WORLD_SIZE;
      const h = sampleContinentHeight(wx, wz, biome);
      const idx = (py * size + px) * 4;

      if (mode === "heightmap") {
        if (h < biome.waterLevel) {
          data[idx] = 32;
          data[idx + 1] = 88;
          data[idx + 2] = 138;
        } else {
          const g = Math.floor(clamp((h - 0.6) / 7.2, 0, 1) * 255);
          data[idx] = g;
          data[idx + 1] = g;
          data[idx + 2] = g;
        }
        data[idx + 3] = 255;
      } else {
        if (isBridgeAtTile(gx, gz, biome)) {
          data[idx] = 232;
          data[idx + 1] = 186;
          data[idx + 2] = 92;
        } else if (h < biome.waterLevel) {
          data[idx] = 40;
          data[idx + 1] = 114;
          data[idx + 2] = 166;
        } else if (h > 2.68) {
          // Impassable 3-lane mountain barrier
          const m = Math.floor(clamp((h - 2.4) / 5.5, 0, 1) * 75);
          data[idx] = 92 + m;
          data[idx + 1] = 90 + m;
          data[idx + 2] = 84 + m;
        } else {
          // Playable plains tinted lightly by faction zone
          const u = px / size;
          const v = py / size;
          if (u < 0.44) {
            data[idx] = 116;
            data[idx + 1] = 132;
            data[idx + 2] = 64;
          } else if (u > 0.56 && v < 0.66) {
            data[idx] = 104;
            data[idx + 1] = 94;
            data[idx + 2] = 138;
          } else if (u > 0.56) {
            data[idx] = 68;
            data[idx + 1] = 112;
            data[idx + 2] = 148;
          } else {
            data[idx] = 88;
            data[idx + 1] = 122;
            data[idx + 2] = 66;
          }
        }
        data[idx + 3] = 255;
      }
    }
  }
  ctx.putImageData(img, 0, 0);

  // Draw landmark pins
  for (const lm of CONTINENT_LANDMARKS) {
    const lx = (lm.gx / CONTINENT_GRID_COUNT) * size;
    const ly = (lm.gz / CONTINENT_GRID_COUNT) * size;
    ctx.fillStyle =
      lm.kind === "CAPITAL" ? "#fbbf24" : lm.kind === "BRIDGE" ? "#38bdf8" : "#f8fafc";
    ctx.beginPath();
    ctx.arc(lx, ly, lm.kind === "CAPITAL" ? 3.2 : 2.1, 0, Math.PI * 2);
    ctx.fill();
  }

  // Draw live camera viewport rectangle
  const cx = (cameraGx / CONTINENT_GRID_COUNT) * size;
  const cy = (cameraGz / CONTINENT_GRID_COUNT) * size;
  const box = (STREAM_PATCH_TILES / CONTINENT_GRID_COUNT) * size;
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(cx - box * 0.5, cy - box * 0.5, box, box);
}
