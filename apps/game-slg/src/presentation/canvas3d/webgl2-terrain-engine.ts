import {
  generateTerrainWorld,
  sampleHeightBilinear,
  type AllianceOwner,
  type SeasonBiomeId,
  type Slgtile3D,
  type TerrainWorldData,
} from "./heightmap-generator";
import {
  clamp,
  invertMat4,
  lerp,
  lookAtMat4,
  multiplyMat4,
  normalizeVec3,
  orthoMat4,
  perspectiveMat4,
  projectPoint,
  unprojectRay,
  type Mat4,
  type Vec3,
} from "./math3d";

export type CameraPresetId = "close" | "strategic" | "ridge";

export interface ScreenLabelProjection {
  readonly id: string;
  readonly gx: number;
  readonly gz: number;
  readonly text: string;
  readonly subtext?: string;
  readonly kind: "CAPITAL" | "FORTRESS" | "RESOURCE";
  readonly level: number;
  readonly owner: AllianceOwner;
  readonly x: number;
  readonly y: number;
  readonly scale: number;
}

export interface EngineTelemetry {
  readonly fps: number;
  readonly triangles: number;
  readonly drawCalls: number;
  readonly treeCount: number;
  readonly zoomDistance: number;
}

export interface EngineCallbacks {
  onSelectTile?: (tile: Slgtile3D | null) => void;
  onHoverTile?: (tile: Slgtile3D | null) => void;
  onTelemetry?: (telemetry: EngineTelemetry) => void;
  onLabelsUpdate?: (labels: ScreenLabelProjection[]) => void;
  onWorldReady?: (world: TerrainWorldData) => void;
}

interface MeshBuffers {
  vao: WebGLVertexArrayObject;
  vbo: WebGLBuffer;
  ibo: WebGLBuffer;
  indexCount: number;
  instanceVbo?: WebGLBuffer;
  instanceCount: number;
}

// ============================================================================
// GLSL Shaders (WebGL2 GLSL ES 3.00)
// ============================================================================

const SHADOW_TERRAIN_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
uniform mat4 uLightViewProj;
void main() {
  gl_Position = uLightViewProj * vec4(aPos, 1.0);
}
`;

const SHADOW_INSTANCED_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 3) in vec4 aInstPosScale; // xyz = pos, w = scale
layout(location = 4) in vec2 aInstRotTint;  // x = rotY, y = tintMix
uniform mat4 uLightViewProj;
void main() {
  float c = cos(aInstRotTint.x);
  float s = sin(aInstRotTint.x);
  vec3 p = aPos * aInstPosScale.w;
  vec3 rot = vec3(p.x * c - p.z * s, p.y, p.x * s + p.z * c);
  vec3 worldPos = rot + aInstPosScale.xyz;
  gl_Position = uLightViewProj * vec4(worldPos, 1.0);
}
`;

const SHADOW_FS = `#version 300 es
precision highp float;
void main() {}
`;

const TERRAIN_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aUv;

uniform mat4 uViewProj;
uniform mat4 uLightViewProj;

out vec3 vWorldPos;
out vec3 vNormal;
out vec2 vUv;
out vec4 vLightSpacePos;

void main() {
  vWorldPos = aPos;
  vNormal = aNormal;
  vUv = aUv;
  vLightSpacePos = uLightViewProj * vec4(aPos, 1.0);
  gl_Position = uViewProj * vec4(aPos, 1.0);
}
`;

const TERRAIN_FS = `#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vNormal;
in vec2 vUv;
in vec4 vLightSpacePos;

uniform sampler2D uShadowMap;
uniform sampler2D uTerritoryTex;
uniform vec3 uSunDir;
uniform vec3 uCameraPos;
uniform vec3 uFogColor;
uniform vec3 uGrassA;
uniform vec3 uGrassB;
uniform vec3 uDirtColor;
uniform vec3 uRockA;
uniform vec3 uRockB;
uniform vec3 uSnowColor;
uniform float uWaterLevel;
uniform float uSnowLine;
uniform float uWorldSize;
uniform float uGridCount;
uniform float uGridOpacity;
uniform float uTime;
uniform vec2 uHoverTile;
uniform vec2 uSelectedTile;
uniform vec2 uRipplePos;
uniform float uRippleAge;

out vec4 outColor;

float hash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    v += a * vnoise(p);
    p = rot * p * 2.05;
    a *= 0.5;
  }
  return v;
}

float sampleShadow(vec4 lightSpacePos, float ndotl) {
  vec3 proj = lightSpacePos.xyz / lightSpacePos.w;
  proj = proj * 0.5 + 0.5;
  if (proj.x < 0.0 || proj.x > 1.0 || proj.y < 0.0 || proj.y > 1.0 || proj.z > 1.0) {
    return 1.0;
  }
  float bias = max(0.0024 * (1.0 - ndotl), 0.0009);
  vec2 texel = 1.0 / vec2(textureSize(uShadowMap, 0));
  float lit = 0.0;
  for (int x = -1; x <= 1; x++) {
    for (int y = -1; y <= 1; y++) {
      float depth = texture(uShadowMap, proj.xy + vec2(x, y) * texel).r;
      lit += (proj.z - bias <= depth) ? 1.0 : 0.0;
    }
  }
  return lit / 9.0;
}

vec3 ownerColor(int owner) {
  if (owner == 1) return vec3(0.95, 0.77, 0.24); // 촉한 금/황
  if (owner == 2) return vec3(0.56, 0.44, 0.88); // 조위 보라
  if (owner == 3) return vec3(0.28, 0.62, 0.96); // 손오 청색
  return vec3(0.82, 0.82, 0.75);
}

int getOwnerAt(vec2 tileCoord) {
  if (tileCoord.x < 0.0 || tileCoord.y < 0.0 || tileCoord.x >= uGridCount || tileCoord.y >= uGridCount) {
    return 0;
  }
  vec2 uv = (tileCoord + 0.5) / uGridCount;
  return int(floor(texture(uTerritoryTex, uv).r * 255.0 + 0.5));
}

void main() {
  vec3 baseN = normalize(vNormal);
  float h = vWorldPos.y;
  float slope = 1.0 - clamp(baseN.y, 0.0, 1.0);

  // Multi-scale procedural micro detail for crisp close-up texture splatting
  float macroNoise = fbm(vWorldPos.xz * 0.065);
  float medNoise = fbm(vWorldPos.xz * 0.32);
  float microNoise = vnoise(vWorldPos.xz * 2.2);
  float strata = vnoise(vec2(vWorldPos.x * 0.55 + vWorldPos.z * 0.35, h * 2.4));

  // Perturb normal slightly for rocky crag micro-facets
  float bumpStrength = mix(0.06, 0.28, smoothstep(0.14, 0.42, slope));
  vec3 microN = normalize(baseN + vec3(
    (medNoise - 0.5) * bumpStrength + (microNoise - 0.5) * bumpStrength * 0.45,
    0.0,
    (strata - 0.5) * bumpStrength + (microNoise - 0.5) * bumpStrength * 0.45
  ));

  // Layer 1: Lush grass with organic meadow variation
  vec3 grass = mix(uGrassA, uGrassB, smoothstep(0.28, 0.76, macroNoise));
  grass *= 0.88 + 0.24 * medNoise;

  // Layer 2: Warm ochre soil patches on drier plains & valley roads
  float dirtMask = smoothstep(0.54, 0.78, fbm(vWorldPos.xz * 0.09 + vec2(4.2, 1.7))) * (1.0 - smoothstep(0.18, 0.36, slope));
  vec3 ground = mix(grass, uDirtColor * (0.9 + 0.2 * microNoise), dirtMask * 0.62);

  // Riverbank wet sand/mud near water level
  float shoreMask = 1.0 - smoothstep(uWaterLevel - 0.2, uWaterLevel + 0.65, h);
  ground = mix(ground, uDirtColor * 0.72, shoreMask * 0.75);

  // Layer 3: Stratified mountain cliff rock (dominant on steep slopes & high peaks)
  vec3 rock = mix(uRockA, uRockB, smoothstep(0.25, 0.78, strata * 0.65 + medNoise * 0.35));
  rock *= 0.80 + 0.35 * microNoise;
  float rockWeight = clamp(
    smoothstep(0.13, 0.34, slope) + smoothstep(4.2, 9.2, h) * 0.55,
    0.0,
    1.0
  );
  vec3 albedo = mix(ground, rock, rockWeight);

  // Layer 4: High-altitude alpine highlight / snow
  float snowWeight = smoothstep(uSnowLine - 1.2, uSnowLine + 2.4, h + (macroNoise - 0.5) * 1.8)
    * (1.0 - smoothstep(0.22, 0.55, slope));
  albedo = mix(albedo, uSnowColor, clamp(snowWeight, 0.0, 0.92));

  // Directional Sun + PCF Soft Shadow + Sky Hemisphere Ambient
  vec3 sunDir = normalize(uSunDir);
  float ndotl = max(dot(microN, sunDir), 0.0);
  float shadow = sampleShadow(vLightSpacePos, ndotl);

  // Subtle drifting cloud shadow across valley
  float cloud = fbm(vWorldPos.xz * 0.028 + vec2(uTime * 0.018, uTime * 0.011));
  float cloudShadow = mix(0.84, 1.0, smoothstep(0.45, 0.68, 1.0 - cloud));

  vec3 skyAmbient = mix(vec3(0.22, 0.26, 0.29), vec3(0.42, 0.49, 0.56), baseN.y * 0.5 + 0.5);
  vec3 sunColor = vec3(1.08, 1.01, 0.89);
  vec3 litColor = albedo * (skyAmbient * 0.62 + sunColor * ndotl * shadow * cloudShadow * 1.05);

  // Subtle warm rim lighting on sunlit mountain ridges
  vec3 viewDir = normalize(uCameraPos - vWorldPos);
  float rim = pow(1.0 - max(dot(microN, viewDir), 0.0), 3.0) * smoothstep(2.0, 8.0, h);
  litColor += vec3(0.14, 0.13, 0.10) * rim * shadow;

  // =========================================================================
  // Draped Square SLG Territory Grid Overlay (Per-Pixel, Zero Z-Fighting!)
  // =========================================================================
  if (uGridOpacity > 0.01) {
    vec2 gridPos = vUv * uGridCount;
    vec2 tileIdx = floor(gridPos);
    vec2 cellUv = fract(gridPos);

    vec4 tileData = texture(uTerritoryTex, (tileIdx + 0.5) / uGridCount);
    int owner = int(floor(tileData.r * 255.0 + 0.5));
    float passable = step(0.5, tileData.g);

    // Fade grid cleanly on steep cliffs & underwater
    float gridFade = passable * (1.0 - smoothstep(0.22, 0.36, slope)) * uGridOpacity;

    // Subtle universal square grid lines
    float lineW = 0.036;
    float edgeDist = min(min(cellUv.x, 1.0 - cellUv.x), min(cellUv.y, 1.0 - cellUv.y));
    float gridLine = 1.0 - smoothstep(0.0, lineW, edgeDist);
    litColor = mix(litColor, litColor + vec3(0.14, 0.15, 0.11), gridLine * 0.22 * gridFade);

    if (owner > 0 && gridFade > 0.01) {
      vec3 allyCol = ownerColor(owner);
      // Translucent alliance tint like 천하결전 strategic map
      litColor = mix(litColor, allyCol, 0.24 * gridFade);

      // Continuous crisp outer territory border where neighbor differs
      int nL = getOwnerAt(tileIdx + vec2(-1.0, 0.0));
      int nR = getOwnerAt(tileIdx + vec2(1.0, 0.0));
      int nD = getOwnerAt(tileIdx + vec2(0.0, -1.0));
      int nU = getOwnerAt(tileIdx + vec2(0.0, 1.0));

      float bWidth = 0.095;
      float outerBorder = 0.0;
      if (nL != owner) outerBorder = max(outerBorder, 1.0 - smoothstep(0.0, bWidth, cellUv.x));
      if (nR != owner) outerBorder = max(outerBorder, 1.0 - smoothstep(0.0, bWidth, 1.0 - cellUv.x));
      if (nD != owner) outerBorder = max(outerBorder, 1.0 - smoothstep(0.0, bWidth, cellUv.y));
      if (nU != owner) outerBorder = max(outerBorder, 1.0 - smoothstep(0.0, bWidth, 1.0 - cellUv.y));

      // Subtle inner square frame
      float innerFrame = (1.0 - smoothstep(0.0, 0.042, edgeDist)) * 0.45;
      litColor = mix(litColor, allyCol * 1.25, max(outerBorder * 0.85, innerFrame) * gridFade);
    }

    // Hover tile highlight
    if (abs(tileIdx.x - uHoverTile.x) < 0.2 && abs(tileIdx.y - uHoverTile.y) < 0.2) {
      float frame = 1.0 - smoothstep(0.0, 0.09, edgeDist);
      litColor = mix(litColor, vec3(1.0, 0.93, 0.58), max(frame * 0.85, 0.18));
    }

    // Selected tile pulsing golden highlight (like Lv.9 / Lv.10 selected tile in screenshot 2!)
    if (abs(tileIdx.x - uSelectedTile.x) < 0.2 && abs(tileIdx.y - uSelectedTile.y) < 0.2) {
      float pulse = 0.78 + 0.22 * sin(uTime * 4.5);
      float frame = 1.0 - smoothstep(0.0, 0.11, edgeDist);
      litColor = mix(litColor, vec3(1.0, 0.82, 0.25), max(frame * 0.95 * pulse, 0.28));
    }
  }

  // Capture shockwave ring FX
  if (uRippleAge >= 0.0 && uRippleAge < 1.35) {
    float dist = length(vWorldPos.xz - uRipplePos);
    float radius = uRippleAge * 8.5;
    float ring = exp(-pow((dist - radius) * 1.5, 2.0)) * (1.0 - uRippleAge / 1.35);
    litColor += vec3(1.0, 0.84, 0.30) * ring * 1.1;
  }

  // Atmospheric aerial perspective fog (increases smoothly as camera zooms out)
  float distToCam = length(uCameraPos - vWorldPos);
  float fogStart = 46.0;
  float fogEnd = 175.0;
  float fogFactor = smoothstep(fogStart, fogEnd, distToCam) * 0.68;
  // Slightly warmer horizon haze
  vec3 finalColor = mix(litColor, uFogColor, fogFactor);

  // Filmic tone curve + gamma
  finalColor = finalColor / (finalColor + vec3(0.28));
  finalColor = pow(clamp(finalColor, 0.0, 1.0), vec3(1.0 / 1.12));

  outColor = vec4(finalColor, 1.0);
}
`;

const INSTANCED_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec3 aColor;
layout(location = 3) in vec4 aInstPosScale;
layout(location = 4) in vec2 aInstRotTint;

uniform mat4 uViewProj;
uniform mat4 uLightViewProj;
uniform float uTime;
uniform float uWindStrength;

out vec3 vWorldPos;
out vec3 vNormal;
out vec3 vColor;
out float vTintMix;
out vec4 vLightSpacePos;

void main() {
  float c = cos(aInstRotTint.x);
  float s = sin(aInstRotTint.x);
  vec3 p = aPos * aInstPosScale.w;

  // Gentle wind sway on upper tree foliage
  if (uWindStrength > 0.001 && aPos.y > 0.35) {
    float phase = aInstPosScale.x * 0.45 + aInstPosScale.z * 0.37 + uTime * 1.8;
    p.x += sin(phase) * uWindStrength * aPos.y * aInstPosScale.w;
    p.z += cos(phase * 0.85) * uWindStrength * 0.6 * aPos.y * aInstPosScale.w;
  }

  vec3 rotPos = vec3(p.x * c - p.z * s, p.y, p.x * s + p.z * c);
  vec3 rotN = vec3(aNormal.x * c - aNormal.z * s, aNormal.y, aNormal.x * s + aNormal.z * c);
  vec3 worldPos = rotPos + aInstPosScale.xyz;

  vWorldPos = worldPos;
  vNormal = normalize(rotN);
  vColor = aColor;
  vTintMix = aInstRotTint.y;
  vLightSpacePos = uLightViewProj * vec4(worldPos, 1.0);
  gl_Position = uViewProj * vec4(worldPos, 1.0);
}
`;

const INSTANCED_FS = `#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vNormal;
in vec3 vColor;
in float vTintMix;
in vec4 vLightSpacePos;

uniform sampler2D uShadowMap;
uniform vec3 uSunDir;
uniform vec3 uCameraPos;
uniform vec3 uFogColor;
uniform vec3 uTintA;
uniform vec3 uTintB;
uniform float uUseTint;

out vec4 outColor;

float sampleShadowSimple(vec4 lightSpacePos, float ndotl) {
  vec3 proj = lightSpacePos.xyz / lightSpacePos.w;
  proj = proj * 0.5 + 0.5;
  if (proj.x < 0.0 || proj.x > 1.0 || proj.y < 0.0 || proj.y > 1.0 || proj.z > 1.0) {
    return 1.0;
  }
  float bias = max(0.0032 * (1.0 - ndotl), 0.0014);
  float depth = texture(uShadowMap, proj.xy).r;
  return (proj.z - bias <= depth) ? 1.0 : 0.38;
}

void main() {
  vec3 n = normalize(vNormal);
  vec3 sunDir = normalize(uSunDir);
  float ndotl = max(dot(n, sunDir), 0.0);
  float shadow = sampleShadowSimple(vLightSpacePos, ndotl);

  vec3 tint = mix(uTintA, uTintB, vTintMix);
  vec3 baseCol = mix(vColor, vColor * tint * 2.2, uUseTint);

  vec3 ambient = mix(vec3(0.20, 0.24, 0.25), vec3(0.42, 0.48, 0.52), n.y * 0.5 + 0.5);
  vec3 lit = baseCol * (ambient * 0.65 + vec3(1.06, 0.99, 0.88) * ndotl * shadow * 1.05);

  float dist = length(uCameraPos - vWorldPos);
  float fogFactor = smoothstep(46.0, 175.0, dist) * 0.68;
  vec3 finalColor = mix(lit, uFogColor, fogFactor);
  finalColor = finalColor / (finalColor + vec3(0.28));
  finalColor = pow(clamp(finalColor, 0.0, 1.0), vec3(1.0 / 1.12));

  outColor = vec4(finalColor, 1.0);
}
`;

const WATER_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
uniform mat4 uViewProj;
uniform float uWaterLevel;
out vec3 vWorldPos;
void main() {
  vec3 p = vec3(aPos.x, uWaterLevel, aPos.z);
  vWorldPos = p;
  gl_Position = uViewProj * vec4(p, 1.0);
}
`;

const WATER_FS = `#version 300 es
precision highp float;
in vec3 vWorldPos;
uniform vec3 uCameraPos;
uniform vec3 uSunDir;
uniform vec3 uFogColor;
uniform float uTime;
out vec4 outColor;

void main() {
  vec2 uv = vWorldPos.xz * 0.22;
  float w1 = sin(uv.x * 2.8 + uTime * 1.4) * cos(uv.y * 2.4 - uTime * 1.1);
  float w2 = sin(uv.x * 5.2 - uTime * 1.9 + uv.y * 3.1);
  vec3 n = normalize(vec3((w1 + w2 * 0.5) * 0.06, 1.0, (w1 - w2 * 0.5) * 0.06));

  vec3 viewDir = normalize(uCameraPos - vWorldPos);
  float fresnel = pow(1.0 - max(dot(n, viewDir), 0.0), 3.0);
  vec3 deepWater = vec3(0.11, 0.26, 0.34);
  vec3 shallowReflect = vec3(0.36, 0.54, 0.62);
  vec3 col = mix(deepWater, shallowReflect, clamp(fresnel * 0.85 + 0.18, 0.0, 1.0));

  vec3 halfVec = normalize(normalize(uSunDir) + viewDir);
  float spec = pow(max(dot(n, halfVec), 0.0), 64.0);
  col += vec3(1.0, 0.94, 0.80) * spec * 0.65;

  float dist = length(uCameraPos - vWorldPos);
  float fogFactor = smoothstep(46.0, 175.0, dist) * 0.68;
  col = mix(col, uFogColor, fogFactor);
  outColor = vec4(col, 0.84);
}
`;

// ============================================================================
// Procedural 3D Geometry Builders (Pine Tree, Craggy Boulder, Fortress Keep)
// ============================================================================

interface RawMeshData {
  vertices: Float32Array; // interleaved: pos(3) + normal(3) + color(3) = 9 floats
  indices: Uint16Array;
}

function pushConeTier(
  verts: number[],
  inds: number[],
  yBottom: number,
  yTop: number,
  rBottom: number,
  rTop: number,
  segments: number,
  colorBottom: [number, number, number],
  colorTop: [number, number, number]
) {
  const baseIdx = verts.length / 9;
  for (let i = 0; i <= segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const nx = ca * 0.85;
    const ny = 0.52;
    const nz = sa * 0.85;

    // Bottom ring
    verts.push(ca * rBottom, yBottom, sa * rBottom, nx, ny, nz, colorBottom[0], colorBottom[1], colorBottom[2]);
    // Top ring
    verts.push(ca * rTop, yTop, sa * rTop, nx, ny, nz, colorTop[0], colorTop[1], colorTop[2]);
  }
  for (let i = 0; i < segments; i++) {
    const b0 = baseIdx + i * 2;
    const t0 = b0 + 1;
    const b1 = b0 + 2;
    const t1 = b0 + 3;
    inds.push(b0, b1, t0, t0, b1, t1);
  }
}

function pushBox(
  verts: number[],
  inds: number[],
  cx: number,
  cy: number,
  cz: number,
  sx: number,
  sy: number,
  sz: number,
  color: [number, number, number]
) {
  const hx = sx * 0.5;
  const hy = sy * 0.5;
  const hz = sz * 0.5;
  const faces: Array<{ n: Vec3; pts: Vec3[] }> = [
    { n: [0, 1, 0], pts: [[-hx, hy, -hz], [-hx, hy, hz], [hx, hy, hz], [hx, hy, -hz]] },
    { n: [0, 0, 1], pts: [[-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz]] },
    { n: [0, 0, -1], pts: [[hx, -hy, -hz], [-hx, -hy, -hz], [-hx, hy, -hz], [hx, hy, -hz]] },
    { n: [1, 0, 0], pts: [[hx, -hy, hz], [hx, -hy, -hz], [hx, hy, -hz], [hx, hy, hz]] },
    { n: [-1, 0, 0], pts: [[-hx, -hy, -hz], [-hx, -hy, hz], [-hx, hy, hz], [-hx, hy, -hz]] },
  ];
  for (const face of faces) {
    const base = verts.length / 9;
    for (const p of face.pts) {
      verts.push(
        cx + p[0], cy + p[1], cz + p[2],
        face.n[0], face.n[1], face.n[2],
        color[0], color[1], color[2]
      );
    }
    inds.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
}

function buildPineTreeMesh(): RawMeshData {
  const verts: number[] = [];
  const inds: number[] = [];
  // Trunk
  pushConeTier(verts, inds, 0.0, 0.55, 0.11, 0.07, 5, [0.24, 0.16, 0.10], [0.30, 0.20, 0.13]);
  // 3 layered pine foliage tiers
  pushConeTier(verts, inds, 0.36, 1.15, 0.56, 0.10, 6, [0.32, 0.38, 0.28], [0.46, 0.52, 0.38]);
  pushConeTier(verts, inds, 0.78, 1.55, 0.44, 0.07, 6, [0.36, 0.42, 0.30], [0.52, 0.58, 0.42]);
  pushConeTier(verts, inds, 1.18, 1.92, 0.30, 0.02, 6, [0.40, 0.46, 0.34], [0.58, 0.64, 0.48]);
  return { vertices: new Float32Array(verts), indices: new Uint16Array(inds) };
}

function buildBoulderMesh(): RawMeshData {
  const verts: number[] = [];
  const inds: number[] = [];
  pushConeTier(verts, inds, -0.05, 0.48, 0.62, 0.46, 6, [0.34, 0.33, 0.30], [0.48, 0.47, 0.42]);
  pushConeTier(verts, inds, 0.46, 0.72, 0.46, 0.08, 6, [0.46, 0.45, 0.40], [0.58, 0.56, 0.50]);
  return { vertices: new Float32Array(verts), indices: new Uint16Array(inds) };
}

function buildFortressMesh(): RawMeshData {
  const verts: number[] = [];
  const inds: number[] = [];
  // Stone base plinth
  pushBox(verts, inds, 0, 0.18, 0, 1.45, 0.36, 1.45, [0.52, 0.49, 0.43]);
  // Main citadel wall
  pushBox(verts, inds, 0, 0.55, 0, 1.05, 0.52, 1.05, [0.64, 0.60, 0.52]);
  // Pagoda/pitched dark slate roof
  pushConeTier(verts, inds, 0.78, 1.32, 0.88, 0.12, 4, [0.24, 0.25, 0.29], [0.36, 0.34, 0.36]);
  // Corner watchtower
  pushBox(verts, inds, 0.56, 0.64, 0.56, 0.32, 0.68, 0.32, [0.58, 0.54, 0.46]);
  pushConeTier(verts, inds, 0.96, 1.24, 0.28, 0.04, 4, [0.30, 0.22, 0.18], [0.44, 0.30, 0.22]);
  // Banner pole + gold pennant
  pushBox(verts, inds, -0.52, 0.95, -0.52, 0.06, 1.2, 0.06, [0.32, 0.24, 0.16]);
  pushBox(verts, inds, -0.35, 1.38, -0.52, 0.36, 0.22, 0.05, [0.92, 0.72, 0.22]);
  return { vertices: new Float32Array(verts), indices: new Uint16Array(inds) };
}

// ============================================================================
// Main WebGL2 3D Terrain Engine
// ============================================================================

export class WebGL2TerrainEngine {
  private canvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext;
  private callbacks: EngineCallbacks;

  private world!: TerrainWorldData;
  private territoryTex!: WebGLTexture;
  private shadowFbo!: WebGLFramebuffer;
  private shadowDepthTex!: WebGLTexture;
  private readonly shadowSize = 2048;

  private shadowTerrainProg!: WebGLProgram;
  private shadowInstancedProg!: WebGLProgram;
  private terrainProg!: WebGLProgram;
  private instancedProg!: WebGLProgram;
  private waterProg!: WebGLProgram;

  private terrainMesh!: MeshBuffers;
  private treeMesh!: MeshBuffers;
  private rockMesh!: MeshBuffers;
  private buildingMesh!: MeshBuffers;
  private waterMesh!: MeshBuffers;

  // Camera state (smooth damped orbit/pan/zoom)
  private camTarget: Vec3 = [0, 1.2, 0];
  private desiredTarget: Vec3 = [0, 1.2, 0];
  private camDistance = 42;
  private desiredDistance = 42;
  private camYaw = 0.62;
  private desiredYaw = 0.62;
  private camPitch = 0.78; // ~45 degrees tilt
  private desiredPitch = 0.78;

  private sunAzimuthDeg = 42;
  private sunElevationDeg = 34;
  private gridOpacity = 0.92;

  private hoverTile: [number, number] = [-1, -1];
  private selectedTile: [number, number] = [-1, -1];
  private ripplePos: [number, number] = [0, 0];
  private rippleStartTime = -10;

  private viewProj: Mat4 = new Float32Array(16);
  private invViewProj: Mat4 | null = null;
  private camEye: Vec3 = [0, 30, 30];

  private rafId = 0;
  private startTime = performance.now();
  private lastFrameTime = performance.now();
  private fpsAccum = 0;
  private fpsFrames = 0;
  private currentFps = 60;
  private lastHudEmit = 0;

  // Pointer interaction state
  private isDragging = false;
  private dragMode: "pan" | "orbit" = "pan";
  private pointerDownPos: [number, number] = [0, 0];
  private lastPointerPos: [number, number] = [0, 0];
  private pointerMovedDist = 0;
  private pinchDist = 0;

  private disposed = false;

  constructor(
    canvas: HTMLCanvasElement,
    initialBiome: SeasonBiomeId,
    callbacks: EngineCallbacks = {}
  ) {
    this.canvas = canvas;
    this.callbacks = callbacks;

    const gl = canvas.getContext("webgl2", {
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
    });
    if (!gl) {
      throw new Error("WebGL2를 지원하지 않는 브라우저입니다.");
    }
    this.gl = gl;

    this.initPrograms();
    this.initShadowFramebuffer();
    this.initWaterMesh();
    this.loadBiome(initialBiome);
    this.bindEvents();
    this.resize();
    this.loop();
  }

  private compileShader(type: number, source: string): WebGLShader {
    const gl = this.gl;
    const shader = gl.createShader(type);
    if (!shader) throw new Error("Failed to create shader");
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(shader) ?? "Unknown shader error";
      gl.deleteShader(shader);
      throw new Error(`Shader compile error: ${log}`);
    }
    return shader;
  }

  private linkProgram(vsSrc: string, fsSrc: string): WebGLProgram {
    const gl = this.gl;
    const vs = this.compileShader(gl.VERTEX_SHADER, vsSrc);
    const fs = this.compileShader(gl.FRAGMENT_SHADER, fsSrc);
    const prog = gl.createProgram();
    if (!prog) throw new Error("Failed to create program");
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(prog) ?? "Unknown link error";
      gl.deleteProgram(prog);
      throw new Error(`Program link error: ${log}`);
    }
    return prog;
  }

  private initPrograms(): void {
    this.shadowTerrainProg = this.linkProgram(SHADOW_TERRAIN_VS, SHADOW_FS);
    this.shadowInstancedProg = this.linkProgram(SHADOW_INSTANCED_VS, SHADOW_FS);
    this.terrainProg = this.linkProgram(TERRAIN_VS, TERRAIN_FS);
    this.instancedProg = this.linkProgram(INSTANCED_VS, INSTANCED_FS);
    this.waterProg = this.linkProgram(WATER_VS, WATER_FS);
  }

  private initShadowFramebuffer(): void {
    const gl = this.gl;
    const tex = gl.createTexture();
    if (!tex) throw new Error("Failed to create shadow texture");
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.DEPTH_COMPONENT24,
      this.shadowSize,
      this.shadowSize,
      0,
      gl.DEPTH_COMPONENT,
      gl.UNSIGNED_INT,
      null
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    const fbo = gl.createFramebuffer();
    if (!fbo) throw new Error("Failed to create shadow framebuffer");
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.DEPTH_ATTACHMENT,
      gl.TEXTURE_2D,
      tex,
      0
    );
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    this.shadowDepthTex = tex;
    this.shadowFbo = fbo;
  }

  private initWaterMesh(): void {
    const gl = this.gl;
    const s = 62;
    const verts = new Float32Array([
      -s, 0, -s,
       s, 0, -s,
       s, 0,  s,
      -s, 0,  s,
    ]);
    const inds = new Uint16Array([0, 2, 1, 0, 3, 2]);
    const vao = gl.createVertexArray()!;
    const vbo = gl.createBuffer()!;
    const ibo = gl.createBuffer()!;
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 12, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, inds, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    this.waterMesh = { vao, vbo, ibo, indexCount: 6, instanceCount: 1 };
  }

  private deleteMesh(mesh?: MeshBuffers): void {
    if (!mesh) return;
    const gl = this.gl;
    gl.deleteVertexArray(mesh.vao);
    gl.deleteBuffer(mesh.vbo);
    gl.deleteBuffer(mesh.ibo);
    if (mesh.instanceVbo) gl.deleteBuffer(mesh.instanceVbo);
  }

  public loadBiome(biomeId: SeasonBiomeId): void {
    this.world = generateTerrainWorld(biomeId);
    this.buildTerrainMesh();
    this.buildInstancedProps();
    this.uploadTerritoryTexture();

    // Auto-select a nice Lv.9/10 tile if available so user immediately sees highlight
    const featured = this.world.buildings.find((b) => b.level >= 9);
    if (featured) {
      this.selectedTile = [featured.gx, featured.gz];
      this.callbacks.onSelectTile?.(
        this.world.tiles[featured.gz * this.world.gridCount + featured.gx]
      );
    } else {
      this.selectedTile = [-1, -1];
      this.callbacks.onSelectTile?.(null);
    }

    this.setCameraPreset("close");
    this.callbacks.onWorldReady?.(this.world);
  }

  private buildTerrainMesh(): void {
    this.deleteMesh(this.terrainMesh);
    const gl = this.gl;
    const segs = 192;
    const vertsPerSide = segs + 1;
    const worldSize = this.world.worldSize;
    const half = worldSize * 0.5;
    const step = worldSize / segs;

    const verts = new Float32Array(vertsPerSide * vertsPerSide * 8);
    let ptr = 0;
    for (let iz = 0; iz < vertsPerSide; iz++) {
      const v = iz / segs;
      const wz = v * worldSize - half;
      for (let ix = 0; ix < vertsPerSide; ix++) {
        const u = ix / segs;
        const wx = u * worldSize - half;
        const h = sampleHeightBilinear(
          this.world.heights,
          this.world.heightRes,
          worldSize,
          wx,
          wz
        );
        const hL = sampleHeightBilinear(this.world.heights, this.world.heightRes, worldSize, wx - step, wz);
        const hR = sampleHeightBilinear(this.world.heights, this.world.heightRes, worldSize, wx + step, wz);
        const hD = sampleHeightBilinear(this.world.heights, this.world.heightRes, worldSize, wx, wz - step);
        const hU = sampleHeightBilinear(this.world.heights, this.world.heightRes, worldSize, wx, wz + step);
        const n = normalizeVec3([hL - hR, 2 * step, hD - hU]);

        verts[ptr++] = wx;
        verts[ptr++] = h;
        verts[ptr++] = wz;
        verts[ptr++] = n[0];
        verts[ptr++] = n[1];
        verts[ptr++] = n[2];
        verts[ptr++] = u;
        verts[ptr++] = v;
      }
    }

    const indices = new Uint32Array(segs * segs * 6);
    let iPtr = 0;
    for (let iz = 0; iz < segs; iz++) {
      for (let ix = 0; ix < segs; ix++) {
        const a = iz * vertsPerSide + ix;
        const b = a + 1;
        const c = a + vertsPerSide;
        const d = c + 1;
        indices[iPtr++] = a;
        indices[iPtr++] = c;
        indices[iPtr++] = b;
        indices[iPtr++] = b;
        indices[iPtr++] = c;
        indices[iPtr++] = d;
      }
    }

    const vao = gl.createVertexArray()!;
    const vbo = gl.createBuffer()!;
    const ibo = gl.createBuffer()!;
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);

    const stride = 8 * 4;
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 2, gl.FLOAT, false, stride, 24);

    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    gl.bindVertexArray(null);

    this.terrainMesh = {
      vao,
      vbo,
      ibo,
      indexCount: indices.length,
      instanceCount: 1,
    };
  }

  private createInstancedMesh(
    raw: RawMeshData,
    instanceData: Float32Array,
    instanceCount: number
  ): MeshBuffers {
    const gl = this.gl;
    const vao = gl.createVertexArray()!;
    const vbo = gl.createBuffer()!;
    const ibo = gl.createBuffer()!;
    const instanceVbo = gl.createBuffer()!;

    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, raw.vertices, gl.STATIC_DRAW);

    const stride = 9 * 4;
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 3, gl.FLOAT, false, stride, 24);

    gl.bindBuffer(gl.ARRAY_BUFFER, instanceVbo);
    gl.bufferData(gl.ARRAY_BUFFER, instanceData, gl.STATIC_DRAW);
    const instStride = 6 * 4;
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 4, gl.FLOAT, false, instStride, 0);
    gl.vertexAttribDivisor(3, 1);
    gl.enableVertexAttribArray(4);
    gl.vertexAttribPointer(4, 2, gl.FLOAT, false, instStride, 16);
    gl.vertexAttribDivisor(4, 1);

    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, raw.indices, gl.STATIC_DRAW);
    gl.bindVertexArray(null);

    return {
      vao,
      vbo,
      ibo,
      indexCount: raw.indices.length,
      instanceVbo,
      instanceCount,
    };
  }

  private buildInstancedProps(): void {
    this.deleteMesh(this.treeMesh);
    this.deleteMesh(this.rockMesh);
    this.deleteMesh(this.buildingMesh);

    const treeRaw = buildPineTreeMesh();
    const treeInst = new Float32Array(this.world.trees.length * 6);
    this.world.trees.forEach((t, i) => {
      const o = i * 6;
      treeInst[o] = t.x;
      treeInst[o + 1] = t.y;
      treeInst[o + 2] = t.z;
      treeInst[o + 3] = t.scale;
      treeInst[o + 4] = t.rotY;
      treeInst[o + 5] = t.tintMix;
    });
    this.treeMesh = this.createInstancedMesh(treeRaw, treeInst, this.world.trees.length);

    const rockRaw = buildBoulderMesh();
    const rockInst = new Float32Array(this.world.rocks.length * 6);
    this.world.rocks.forEach((r, i) => {
      const o = i * 6;
      rockInst[o] = r.x;
      rockInst[o + 1] = r.y;
      rockInst[o + 2] = r.z;
      rockInst[o + 3] = r.scale;
      rockInst[o + 4] = r.rotY;
      rockInst[o + 5] = r.tintMix;
    });
    this.rockMesh = this.createInstancedMesh(rockRaw, rockInst, this.world.rocks.length);

    const bldRaw = buildFortressMesh();
    const bldInst = new Float32Array(this.world.buildings.length * 6);
    this.world.buildings.forEach((b, i) => {
      const o = i * 6;
      bldInst[o] = b.x;
      bldInst[o + 1] = b.y;
      bldInst[o + 2] = b.z;
      bldInst[o + 3] = b.scale;
      bldInst[o + 4] = b.rotY;
      bldInst[o + 5] = b.kind === "CAPITAL" ? 1 : 0.4;
    });
    this.buildingMesh = this.createInstancedMesh(
      bldRaw,
      bldInst,
      this.world.buildings.length
    );
  }

  public uploadTerritoryTexture(): void {
    const gl = this.gl;
    const count = this.world.gridCount;
    const data = new Uint8Array(count * count * 4);
    for (let i = 0; i < this.world.tiles.length; i++) {
      const t = this.world.tiles[i];
      const o = i * 4;
      data[o] = t.owner;
      data[o + 1] = t.passable ? 255 : 0;
      data[o + 2] = t.level;
      data[o + 3] = 255;
    }

    if (!this.territoryTex) {
      this.territoryTex = gl.createTexture()!;
    }
    gl.bindTexture(gl.TEXTURE_2D, this.territoryTex);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      count,
      count,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      data
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  public captureTile(gx: number, gz: number, newOwner: AllianceOwner): Slgtile3D | null {
    const idx = gz * this.world.gridCount + gx;
    const tile = this.world.tiles[idx];
    if (!tile || !tile.passable) return null;
    tile.owner = newOwner;
    this.uploadTerritoryTexture();
    this.ripplePos = [tile.worldX, tile.worldZ];
    this.rippleStartTime = (performance.now() - this.startTime) / 1000;
    this.callbacks.onSelectTile?.({ ...tile });
    return tile;
  }

  public setSunAngle(azimuthDeg: number, elevationDeg = 34): void {
    this.sunAzimuthDeg = azimuthDeg;
    this.sunElevationDeg = elevationDeg;
  }

  public setGridOpacity(opacity: number): void {
    this.gridOpacity = clamp(opacity, 0, 1);
  }

  public setCameraPreset(preset: CameraPresetId): void {
    if (preset === "close") {
      this.desiredTarget = [-4, 1.8, 2];
      this.desiredDistance = 30;
      this.desiredYaw = 0.56;
      this.desiredPitch = 0.66;
    } else if (preset === "strategic") {
      this.desiredTarget = [0, 1.0, 0];
      this.desiredDistance = 76;
      this.desiredYaw = 0.48;
      this.desiredPitch = 0.88;
    } else {
      this.desiredTarget = [2, 3.2, -6];
      this.desiredDistance = 24;
      this.desiredYaw = -0.35;
      this.desiredPitch = 0.48;
    }
  }

  public resize(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width * dpr));
    const h = Math.max(1, Math.floor(rect.height * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
  }

  private getSunDir(): Vec3 {
    const az = (this.sunAzimuthDeg * Math.PI) / 180;
    const el = (this.sunElevationDeg * Math.PI) / 180;
    return normalizeVec3([
      Math.cos(el) * Math.cos(az),
      Math.sin(el),
      Math.cos(el) * Math.sin(az),
    ]);
  }

  private pickTileAtClientPos(clientX: number, clientY: number): Slgtile3D | null {
    if (!this.invViewProj) return null;
    const rect = this.canvas.getBoundingClientRect();
    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = 1 - ((clientY - rect.top) / rect.height) * 2;
    const { origin, dir } = unprojectRay(ndcX, ndcY, this.invViewProj);

    const half = this.world.worldSize * 0.5;
    let prevT = 0;
    let hitT = -1;

    for (let t = 4; t <= 220; t += 1.2) {
      const px = origin[0] + dir[0] * t;
      const py = origin[1] + dir[1] * t;
      const pz = origin[2] + dir[2] * t;
      if (Math.abs(px) <= half && Math.abs(pz) <= half) {
        const terrainH = sampleHeightBilinear(
          this.world.heights,
          this.world.heightRes,
          this.world.worldSize,
          px,
          pz
        );
        if (py <= terrainH) {
          hitT = t;
          break;
        }
      }
      prevT = t;
    }

    if (hitT < 0) return null;

    // Binary refine hit point for razor-sharp tile picking
    let lo = prevT;
    let hi = hitT;
    for (let i = 0; i < 6; i++) {
      const mid = (lo + hi) * 0.5;
      const px = origin[0] + dir[0] * mid;
      const py = origin[1] + dir[1] * mid;
      const pz = origin[2] + dir[2] * mid;
      const terrainH = sampleHeightBilinear(
        this.world.heights,
        this.world.heightRes,
        this.world.worldSize,
        px,
        pz
      );
      if (py <= terrainH) hi = mid;
      else lo = mid;
    }

    const fx = origin[0] + dir[0] * hi;
    const fz = origin[2] + dir[2] * hi;
    const gx = clamp(
      Math.floor((fx / this.world.worldSize + 0.5) * this.world.gridCount),
      0,
      this.world.gridCount - 1
    );
    const gz = clamp(
      Math.floor((fz / this.world.worldSize + 0.5) * this.world.gridCount),
      0,
      this.world.gridCount - 1
    );
    return this.world.tiles[gz * this.world.gridCount + gx] ?? null;
  }

  private bindEvents(): void {
    const onResize = () => this.resize();
    const onContextMenu = (e: MouseEvent) => e.preventDefault();

    const onMouseDown = (e: MouseEvent) => {
      this.isDragging = true;
      this.dragMode = e.button === 2 || e.shiftKey ? "orbit" : "pan";
      this.pointerDownPos = [e.clientX, e.clientY];
      this.lastPointerPos = [e.clientX, e.clientY];
      this.pointerMovedDist = 0;
    };

    const onMouseMove = (e: MouseEvent) => {
      if (this.isDragging) {
        const dx = e.clientX - this.lastPointerPos[0];
        const dy = e.clientY - this.lastPointerPos[1];
        this.lastPointerPos = [e.clientX, e.clientY];
        this.pointerMovedDist += Math.hypot(dx, dy);

        if (this.dragMode === "orbit") {
          this.desiredYaw -= dx * 0.0065;
          this.desiredPitch = clamp(this.desiredPitch + dy * 0.0055, 0.34, 1.24);
        } else {
          const panSpeed = this.camDistance * 0.0021;
          const sinY = Math.sin(this.camYaw);
          const cosY = Math.cos(this.camYaw);
          const rightX = cosY;
          const rightZ = -sinY;
          const fwdX = -sinY;
          const fwdZ = -cosY;
          this.desiredTarget[0] = clamp(
            this.desiredTarget[0] - (dx * rightX - dy * fwdX) * panSpeed,
            -44,
            44
          );
          this.desiredTarget[2] = clamp(
            this.desiredTarget[2] - (dx * rightZ - dy * fwdZ) * panSpeed,
            -44,
            44
          );
        }
      } else {
        const tile = this.pickTileAtClientPos(e.clientX, e.clientY);
        if (tile) {
          if (this.hoverTile[0] !== tile.gx || this.hoverTile[1] !== tile.gz) {
            this.hoverTile = [tile.gx, tile.gz];
            this.callbacks.onHoverTile?.(tile);
          }
        } else if (this.hoverTile[0] !== -1) {
          this.hoverTile = [-1, -1];
          this.callbacks.onHoverTile?.(null);
        }
      }
    };

    const onMouseUp = (e: MouseEvent) => {
      if (this.isDragging && this.pointerMovedDist < 6) {
        const tile = this.pickTileAtClientPos(e.clientX, e.clientY);
        if (tile) {
          this.selectedTile = [tile.gx, tile.gz];
          this.callbacks.onSelectTile?.({ ...tile });
        }
      }
      this.isDragging = false;
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      this.desiredDistance = clamp(
        this.desiredDistance * (1 + Math.sign(e.deltaY) * 0.11),
        16,
        92
      );
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 1) {
        this.isDragging = true;
        this.dragMode = "pan";
        this.lastPointerPos = [e.touches[0].clientX, e.touches[0].clientY];
        this.pointerMovedDist = 0;
      } else if (e.touches.length === 2) {
        this.pinchDist = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      e.preventDefault();
      if (e.touches.length === 1 && this.isDragging) {
        const dx = e.touches[0].clientX - this.lastPointerPos[0];
        const dy = e.touches[0].clientY - this.lastPointerPos[1];
        this.lastPointerPos = [e.touches[0].clientX, e.touches[0].clientY];
        this.pointerMovedDist += Math.hypot(dx, dy);
        const panSpeed = this.camDistance * 0.0023;
        const sinY = Math.sin(this.camYaw);
        const cosY = Math.cos(this.camYaw);
        this.desiredTarget[0] = clamp(
          this.desiredTarget[0] - (dx * cosY + dy * sinY) * panSpeed,
          -44,
          44
        );
        this.desiredTarget[2] = clamp(
          this.desiredTarget[2] - (-dx * sinY + dy * cosY) * panSpeed,
          -44,
          44
        );
      } else if (e.touches.length === 2) {
        const d = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
        if (this.pinchDist > 0) {
          const ratio = this.pinchDist / d;
          this.desiredDistance = clamp(this.desiredDistance * ratio, 16, 92);
        }
        this.pinchDist = d;
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length === 0 && this.pointerMovedDist < 8 && e.changedTouches[0]) {
        const tile = this.pickTileAtClientPos(
          e.changedTouches[0].clientX,
          e.changedTouches[0].clientY
        );
        if (tile) {
          this.selectedTile = [tile.gx, tile.gz];
          this.callbacks.onSelectTile?.({ ...tile });
        }
      }
      if (e.touches.length === 0) {
        this.isDragging = false;
        this.pinchDist = 0;
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "q" || e.key === "Q") this.desiredYaw -= 0.16;
      if (e.key === "e" || e.key === "E") this.desiredYaw += 0.16;
    };

    window.addEventListener("resize", onResize);
    window.addEventListener("keydown", onKeyDown);
    this.canvas.addEventListener("contextmenu", onContextMenu);
    this.canvas.addEventListener("mousedown", onMouseDown);
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
    this.canvas.addEventListener("wheel", onWheel, { passive: false });
    this.canvas.addEventListener("touchstart", onTouchStart, { passive: true });
    this.canvas.addEventListener("touchmove", onTouchMove, { passive: false });
    this.canvas.addEventListener("touchend", onTouchEnd);

    this.unbindEvents = () => {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("keydown", onKeyDown);
      this.canvas.removeEventListener("contextmenu", onContextMenu);
      this.canvas.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
      this.canvas.removeEventListener("wheel", onWheel);
      this.canvas.removeEventListener("touchstart", onTouchStart);
      this.canvas.removeEventListener("touchmove", onTouchMove);
      this.canvas.removeEventListener("touchend", onTouchEnd);
    };
  }

  private unbindEvents: () => void = () => {};

  private renderFrame(nowMs: number): void {
    const gl = this.gl;
    const dt = Math.min((nowMs - this.lastFrameTime) / 1000, 0.05);
    this.lastFrameTime = nowMs;
    const elapsed = (nowMs - this.startTime) / 1000;

    // FPS tracking
    this.fpsAccum += dt;
    this.fpsFrames++;
    if (this.fpsAccum >= 0.4) {
      this.currentFps = Math.round(this.fpsFrames / this.fpsAccum);
      this.fpsAccum = 0;
      this.fpsFrames = 0;
    }

    // Smooth camera damping
    const damp = 1 - Math.exp(-dt * 9.5);
    this.camTarget[0] = lerp(this.camTarget[0], this.desiredTarget[0], damp);
    this.camTarget[1] = lerp(this.camTarget[1], this.desiredTarget[1], damp);
    this.camTarget[2] = lerp(this.camTarget[2], this.desiredTarget[2], damp);
    this.camDistance = lerp(this.camDistance, this.desiredDistance, damp);
    this.camYaw = lerp(this.camYaw, this.desiredYaw, damp);
    this.camPitch = lerp(this.camPitch, this.desiredPitch, damp);

    const horiz = this.camDistance * Math.cos(this.camPitch);
    this.camEye = [
      this.camTarget[0] + Math.sin(this.camYaw) * horiz,
      this.camTarget[1] + Math.sin(this.camPitch) * this.camDistance,
      this.camTarget[2] + Math.cos(this.camYaw) * horiz,
    ];

    const aspect = this.canvas.width / Math.max(1, this.canvas.height);
    const proj = perspectiveMat4((42 * Math.PI) / 180, aspect, 0.5, 320);
    const view = lookAtMat4(this.camEye, this.camTarget, [0, 1, 0]);
    this.viewProj = multiplyMat4(proj, view);
    this.invViewProj = invertMat4(this.viewProj);

    const sunDir = this.getSunDir();
    const lightEye: Vec3 = [sunDir[0] * 92, sunDir[1] * 92, sunDir[2] * 92];
    const lightView = lookAtMat4(lightEye, [0, 2, 0], [0, 1, 0]);
    const lightProj = orthoMat4(-68, 68, -68, 68, 8, 210);
    const lightViewProj = multiplyMat4(lightProj, lightView);

    const biome = this.world.biome;
    let drawCalls = 0;

    // =======================================================================
    // PASS 1: Directional Sun Shadow Map (2048x2048)
    // =======================================================================
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFbo);
    gl.viewport(0, 0, this.shadowSize, this.shadowSize);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LESS);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    gl.clear(gl.DEPTH_BUFFER_BIT);

    // Terrain into shadow map
    gl.useProgram(this.shadowTerrainProg);
    gl.uniformMatrix4fv(
      gl.getUniformLocation(this.shadowTerrainProg, "uLightViewProj"),
      false,
      lightViewProj
    );
    gl.bindVertexArray(this.terrainMesh.vao);
    gl.drawElements(gl.TRIANGLES, this.terrainMesh.indexCount, gl.UNSIGNED_INT, 0);
    drawCalls++;

    // Trees & Buildings into shadow map
    gl.useProgram(this.shadowInstancedProg);
    gl.uniformMatrix4fv(
      gl.getUniformLocation(this.shadowInstancedProg, "uLightViewProj"),
      false,
      lightViewProj
    );
    gl.bindVertexArray(this.treeMesh.vao);
    gl.drawElementsInstanced(
      gl.TRIANGLES,
      this.treeMesh.indexCount,
      gl.UNSIGNED_SHORT,
      0,
      this.treeMesh.instanceCount
    );
    drawCalls++;

    gl.bindVertexArray(this.buildingMesh.vao);
    gl.drawElementsInstanced(
      gl.TRIANGLES,
      this.buildingMesh.indexCount,
      gl.UNSIGNED_SHORT,
      0,
      this.buildingMesh.instanceCount
    );
    drawCalls++;

    // =======================================================================
    // PASS 2: Main 3D Scene
    // =======================================================================
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(biome.fogColor[0], biome.fogColor[1], biome.fogColor[2], 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // 2A. Terrain with Texture Splatting + Soft Shadows + Draped Square Grid
    gl.useProgram(this.terrainProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.shadowDepthTex);
    gl.uniform1i(gl.getUniformLocation(this.terrainProg, "uShadowMap"), 0);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.territoryTex);
    gl.uniform1i(gl.getUniformLocation(this.terrainProg, "uTerritoryTex"), 1);

    gl.uniformMatrix4fv(gl.getUniformLocation(this.terrainProg, "uViewProj"), false, this.viewProj);
    gl.uniformMatrix4fv(gl.getUniformLocation(this.terrainProg, "uLightViewProj"), false, lightViewProj);
    gl.uniform3fv(gl.getUniformLocation(this.terrainProg, "uSunDir"), sunDir);
    gl.uniform3fv(gl.getUniformLocation(this.terrainProg, "uCameraPos"), this.camEye);
    gl.uniform3fv(gl.getUniformLocation(this.terrainProg, "uFogColor"), biome.fogColor);
    gl.uniform3fv(gl.getUniformLocation(this.terrainProg, "uGrassA"), biome.grassColorA);
    gl.uniform3fv(gl.getUniformLocation(this.terrainProg, "uGrassB"), biome.grassColorB);
    gl.uniform3fv(gl.getUniformLocation(this.terrainProg, "uDirtColor"), biome.dirtColor);
    gl.uniform3fv(gl.getUniformLocation(this.terrainProg, "uRockA"), biome.rockColorA);
    gl.uniform3fv(gl.getUniformLocation(this.terrainProg, "uRockB"), biome.rockColorB);
    gl.uniform3fv(gl.getUniformLocation(this.terrainProg, "uSnowColor"), biome.snowColor);
    gl.uniform1f(gl.getUniformLocation(this.terrainProg, "uWaterLevel"), biome.waterLevel);
    gl.uniform1f(gl.getUniformLocation(this.terrainProg, "uSnowLine"), biome.snowLine);
    gl.uniform1f(gl.getUniformLocation(this.terrainProg, "uWorldSize"), this.world.worldSize);
    gl.uniform1f(gl.getUniformLocation(this.terrainProg, "uGridCount"), this.world.gridCount);
    gl.uniform1f(gl.getUniformLocation(this.terrainProg, "uGridOpacity"), this.gridOpacity);
    gl.uniform1f(gl.getUniformLocation(this.terrainProg, "uTime"), elapsed);
    gl.uniform2fv(gl.getUniformLocation(this.terrainProg, "uHoverTile"), this.hoverTile);
    gl.uniform2fv(gl.getUniformLocation(this.terrainProg, "uSelectedTile"), this.selectedTile);
    gl.uniform2fv(gl.getUniformLocation(this.terrainProg, "uRipplePos"), this.ripplePos);
    gl.uniform1f(gl.getUniformLocation(this.terrainProg, "uRippleAge"), elapsed - this.rippleStartTime);

    gl.bindVertexArray(this.terrainMesh.vao);
    gl.drawElements(gl.TRIANGLES, this.terrainMesh.indexCount, gl.UNSIGNED_INT, 0);
    drawCalls++;

    // 2B. Instanced 3D Pine Trees, Boulders & Miniature Castles
    gl.useProgram(this.instancedProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.shadowDepthTex);
    gl.uniform1i(gl.getUniformLocation(this.instancedProg, "uShadowMap"), 0);
    gl.uniformMatrix4fv(gl.getUniformLocation(this.instancedProg, "uViewProj"), false, this.viewProj);
    gl.uniformMatrix4fv(gl.getUniformLocation(this.instancedProg, "uLightViewProj"), false, lightViewProj);
    gl.uniform3fv(gl.getUniformLocation(this.instancedProg, "uSunDir"), sunDir);
    gl.uniform3fv(gl.getUniformLocation(this.instancedProg, "uCameraPos"), this.camEye);
    gl.uniform3fv(gl.getUniformLocation(this.instancedProg, "uFogColor"), biome.fogColor);
    gl.uniform1f(gl.getUniformLocation(this.instancedProg, "uTime"), elapsed);

    // Pine Trees (with wind sway + biome foliage tint)
    gl.uniform1f(gl.getUniformLocation(this.instancedProg, "uWindStrength"), 0.032);
    gl.uniform3fv(gl.getUniformLocation(this.instancedProg, "uTintA"), biome.treeTintA);
    gl.uniform3fv(gl.getUniformLocation(this.instancedProg, "uTintB"), biome.treeTintB);
    gl.uniform1f(gl.getUniformLocation(this.instancedProg, "uUseTint"), 1.0);
    gl.bindVertexArray(this.treeMesh.vao);
    gl.drawElementsInstanced(
      gl.TRIANGLES,
      this.treeMesh.indexCount,
      gl.UNSIGNED_SHORT,
      0,
      this.treeMesh.instanceCount
    );
    drawCalls++;

    // Boulders
    gl.uniform1f(gl.getUniformLocation(this.instancedProg, "uWindStrength"), 0.0);
    gl.uniform1f(gl.getUniformLocation(this.instancedProg, "uUseTint"), 0.0);
    gl.bindVertexArray(this.rockMesh.vao);
    gl.drawElementsInstanced(
      gl.TRIANGLES,
      this.rockMesh.indexCount,
      gl.UNSIGNED_SHORT,
      0,
      this.rockMesh.instanceCount
    );
    drawCalls++;

    // Miniature Castles & Lv.8~10 Resource Structures
    gl.bindVertexArray(this.buildingMesh.vao);
    gl.drawElementsInstanced(
      gl.TRIANGLES,
      this.buildingMesh.indexCount,
      gl.UNSIGNED_SHORT,
      0,
      this.buildingMesh.instanceCount
    );
    drawCalls++;

    // 2C. Animated Shimmering Water Plane (for rivers / Chibi biome)
    if (biome.waterLevel > 0.0) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(this.waterProg);
      gl.uniformMatrix4fv(gl.getUniformLocation(this.waterProg, "uViewProj"), false, this.viewProj);
      gl.uniform1f(gl.getUniformLocation(this.waterProg, "uWaterLevel"), biome.waterLevel);
      gl.uniform3fv(gl.getUniformLocation(this.waterProg, "uCameraPos"), this.camEye);
      gl.uniform3fv(gl.getUniformLocation(this.waterProg, "uSunDir"), sunDir);
      gl.uniform3fv(gl.getUniformLocation(this.waterProg, "uFogColor"), biome.fogColor);
      gl.uniform1f(gl.getUniformLocation(this.waterProg, "uTime"), elapsed);
      gl.bindVertexArray(this.waterMesh.vao);
      gl.drawElements(gl.TRIANGLES, this.waterMesh.indexCount, gl.UNSIGNED_SHORT, 0);
      gl.disable(gl.BLEND);
      drawCalls++;
    }

    gl.bindVertexArray(null);

    // Project 3D world labels (Lv.9, Lv.10, 성채 이름) to 2D screen overlay
    const rect = this.canvas.getBoundingClientRect();
    if (this.callbacks.onLabelsUpdate && rect.width > 0) {
      const projected: ScreenLabelProjection[] = [];
      for (const b of this.world.buildings) {
        if (!b.label) continue;
        // Hide Lv.8 labels when zoomed far out for clean strategic view
        if (b.kind !== "CAPITAL" && b.kind !== "FORTRESS" && this.camDistance > 62) continue;
        const p = projectPoint(
          [b.x, b.y + (b.kind === "CAPITAL" ? 2.2 : b.kind === "FORTRESS" ? 1.8 : 0.45), b.z],
          this.viewProj,
          rect.width,
          rect.height
        );
        if (!p.visible) continue;
        const tile = this.world.tiles[b.gz * this.world.gridCount + b.gx];
        projected.push({
          id: `${b.gx}-${b.gz}`,
          gx: b.gx,
          gz: b.gz,
          text: b.label,
          subtext:
            b.kind === "CAPITAL"
              ? "주성 Lv.10"
              : b.kind === "FORTRESS"
                ? "관문 Lv.9"
                : undefined,
          kind:
            b.kind === "CAPITAL"
              ? "CAPITAL"
              : b.kind === "FORTRESS"
                ? "FORTRESS"
                : "RESOURCE",
          level: b.level,
          owner: tile?.owner ?? 0,
          x: p.x,
          y: p.y,
          scale: clamp(38 / Math.max(16, this.camDistance), 0.72, 1.15),
        });
      }
      this.callbacks.onLabelsUpdate(projected);
    }

    if (nowMs - this.lastHudEmit > 250 && this.callbacks.onTelemetry) {
      this.lastHudEmit = nowMs;
      const totalTris =
        Math.floor(this.terrainMesh.indexCount / 3) +
        Math.floor(this.treeMesh.indexCount / 3) * this.treeMesh.instanceCount +
        Math.floor(this.rockMesh.indexCount / 3) * this.rockMesh.instanceCount +
        Math.floor(this.buildingMesh.indexCount / 3) * this.buildingMesh.instanceCount;
      this.callbacks.onTelemetry({
        fps: this.currentFps,
        triangles: totalTris,
        drawCalls,
        treeCount: this.treeMesh.instanceCount,
        zoomDistance: Math.round(this.camDistance),
      });
    }
  }

  private loop = (): void => {
    if (this.disposed) return;
    this.renderFrame(performance.now());
    this.rafId = requestAnimationFrame(this.loop);
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    this.unbindEvents();
    const gl = this.gl;
    this.deleteMesh(this.terrainMesh);
    this.deleteMesh(this.treeMesh);
    this.deleteMesh(this.rockMesh);
    this.deleteMesh(this.buildingMesh);
    this.deleteMesh(this.waterMesh);
    if (this.territoryTex) gl.deleteTexture(this.territoryTex);
    if (this.shadowDepthTex) gl.deleteTexture(this.shadowDepthTex);
    if (this.shadowFbo) gl.deleteFramebuffer(this.shadowFbo);
    gl.deleteProgram(this.shadowTerrainProg);
    gl.deleteProgram(this.shadowInstancedProg);
    gl.deleteProgram(this.terrainProg);
    gl.deleteProgram(this.instancedProg);
    gl.deleteProgram(this.waterProg);
  }
}
