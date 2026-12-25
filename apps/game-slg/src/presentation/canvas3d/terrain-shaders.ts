export const SHADOW_TERRAIN_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
uniform mat4 uLightViewProj;
void main() {
  gl_Position = uLightViewProj * vec4(aPos, 1.0);
}
`;

export const SHADOW_INSTANCED_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 3) in vec4 aInstPosScale;
layout(location = 4) in vec2 aInstRotTint;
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

export const SHADOW_FS = `#version 300 es
precision highp float;
void main() {}
`;

export const TERRAIN_VS = `#version 300 es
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

export const TERRAIN_FS = `#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vNormal;
in vec2 vUv;
in vec4 vLightSpacePos;

uniform sampler2D uShadowMap;
uniform sampler2D uTerritoryTex;
uniform sampler2D uDetailTex;
uniform float uPbrDetailStrength;
uniform float uShadowsEnabled;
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
uniform float uPatchTiles;
uniform vec2 uPatchOriginTile;
uniform float uGridOpacity;
uniform float uGridFade;
uniform float uStrategicBlend;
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
  float a = 0.58;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 2; i++) {
    v += a * vnoise(p);
    p = rot * p * 2.05;
    a *= 0.48;
  }
  return v;
}

float sampleShadow(vec4 lightSpacePos, float ndotl) {
  if (uShadowsEnabled < 0.5) return 1.0;
  vec3 proj = lightSpacePos.xyz / lightSpacePos.w;
  proj = proj * 0.5 + 0.5;
  if (proj.x < 0.0 || proj.x > 1.0 || proj.y < 0.0 || proj.y > 1.0 || proj.z > 1.0) {
    return 1.0;
  }
  float bias = max(0.0024 * (1.0 - ndotl), 0.0009);
  if (uPbrDetailStrength < 0.8) {
    float depth = texture(uShadowMap, proj.xy).r;
    return (proj.z - bias <= depth) ? 1.0 : 0.0;
  }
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
  if (owner == 1) return vec3(0.95, 0.77, 0.24);
  if (owner == 2) return vec3(0.58, 0.44, 0.90);
  if (owner == 3) return vec3(0.28, 0.64, 0.96);
  return vec3(0.82, 0.82, 0.75);
}

int getLocalOwner(vec2 localIdx) {
  if (localIdx.x < 0.0 || localIdx.y < 0.0 || localIdx.x >= uPatchTiles || localIdx.y >= uPatchTiles) {
    return 0;
  }
  vec2 uv = (localIdx + 0.5) / uPatchTiles;
  return int(floor(texture(uTerritoryTex, uv).r * 255.0 + 0.5));
}

void main() {
  vec3 baseN = normalize(vNormal);
  float h = vWorldPos.y;
  float slope = 1.0 - clamp(baseN.y, 0.0, 1.0);

  float macroNoise = fbm(vWorldPos.xz * 0.055);
  float medNoise = vnoise(vWorldPos.xz * 0.28);
  float microNoise = vnoise(vWorldPos.xz * 2.1);
  // P3: 512px Mipmapped Procedural PBR Detail Atlas (skipped on LOW preset for max FPS)
  vec4 pbrDet = vec4(0.5, 0.5, 0.75, 1.0);
  if (uPbrDetailStrength > 0.05) {
    vec4 detMacro = texture(uDetailTex, vWorldPos.xz * 0.22);
    vec4 detMicro = texture(uDetailTex, vWorldPos.xz * 0.88);
    pbrDet = mix(pbrDet, detMacro * 0.58 + detMicro * 0.42, uPbrDetailStrength);
  }

  // Vertical erosion gullies carved down steep cliff flanks (Cheonha-style crag creases)
  float strata = vnoise(vec2(vWorldPos.x * 0.5 + vWorldPos.z * 0.35, h * 2.6));
  float gully = vnoise(vec2(vWorldPos.x * 1.35 + vWorldPos.z * 1.15, h * 0.42));
  float gullySharp = abs(gully * 2.0 - 1.0);

  float bumpStrength = mix(0.06, 0.42, smoothstep(0.10, 0.34, slope));
  vec3 microN = normalize(baseN + vec3(
    (gully - 0.5) * bumpStrength + (pbrDet.g - 0.5) * bumpStrength * 0.72,
    0.0,
    (strata - 0.5) * bumpStrength + (pbrDet.r - 0.5) * bumpStrength * 0.55
  ));

  // Layer 1: Natural Cheonha-style lush meadow with broad sunlit/olive mottling & PBR grass grain
  float meadowPatch = fbm(vWorldPos.xz * 0.032 + vec2(11.4, -7.2));
  vec3 grass = mix(uGrassA, uGrassB, smoothstep(0.24, 0.78, macroNoise * 0.55 + meadowPatch * 0.45));
  grass = mix(grass, grass * vec3(1.09, 1.07, 0.88), smoothstep(0.58, 0.82, meadowPatch) * 0.42);
  grass *= (0.84 + 0.22 * medNoise + 0.14 * pbrDet.r);

  // Layer 2: Ochre soil & lane roads
  float dirtMask = smoothstep(0.55, 0.78, fbm(vWorldPos.xz * 0.08 + vec2(4.2, 1.7)))
    * (1.0 - smoothstep(0.15, 0.32, slope));
  vec3 ground = mix(grass, uDirtColor * (0.86 + 0.26 * pbrDet.g), dirtMask * 0.58);

  // Riverbank wet sand/mud near water level
  float shoreMask = 1.0 - smoothstep(uWaterLevel - 0.15, uWaterLevel + 0.52, h);
  ground = mix(ground, uDirtColor * 0.72, shoreMask * 0.78);

  // Layer 3: Sharp eroded limestone cliff rock on ultra-slim mountain spines
  vec3 rock = mix(uRockA, uRockB, smoothstep(0.20, 0.76, gullySharp * 0.50 + strata * 0.30 + pbrDet.g * 0.20));
  rock *= (0.76 + 0.36 * pbrDet.g) * mix(1.0, pbrDet.a, 0.45);
  float rockWeight = clamp(
    smoothstep(0.10, 0.28, slope) + smoothstep(2.4, 5.2, h) * 0.66,
    0.0,
    1.0
  );
  vec3 albedo = mix(ground, rock, rockWeight);

  // Layer 4: Alpine highlight / snow on razor peaks
  float snowWeight = smoothstep(uSnowLine - 1.2, uSnowLine + 1.8, h + (macroNoise - 0.5) * 1.2)
    * (1.0 - smoothstep(0.24, 0.56, slope));
  albedo = mix(albedo, uSnowColor, clamp(snowWeight, 0.0, 0.90));

  // Crisp Cheonha-style sunlit limestone vs cool slate-blue shadow contrast + PBR AO
  vec3 sunDir = normalize(uSunDir);
  float ndotl = max(dot(microN, sunDir), 0.0);
  float shadow = sampleShadow(vLightSpacePos, ndotl);
  float cloud = fbm(vWorldPos.xz * 0.020 + vec2(uTime * 0.014, uTime * 0.008));
  float cloudShadow = mix(0.82, 1.03, smoothstep(0.42, 0.70, 1.0 - cloud));

  vec3 skyAmbient = mix(vec3(0.18, 0.23, 0.31), vec3(0.42, 0.48, 0.54), baseN.y * 0.5 + 0.5) * mix(0.84, 1.08, pbrDet.a);
  vec3 sunColor = vec3(1.14, 1.05, 0.90);
  float lightLum = 0.58 + ndotl * shadow * 1.12;
  vec3 litColor = albedo * (skyAmbient * 0.56 + sunColor * ndotl * shadow * cloudShadow * 1.14);

  vec3 viewDir = normalize(uCameraPos - vWorldPos);
  vec3 halfVec = normalize(sunDir + viewDir);
  float specPower = mix(10.0, 44.0, 1.0 - pbrDet.b);
  float specMask = clamp(rockWeight * 0.65 + shoreMask * 0.55, 0.0, 1.0) * uPbrDetailStrength;
  float spec = pow(max(dot(microN, halfVec), 0.0), specPower) * specMask * shadow;
  litColor += vec3(0.24, 0.22, 0.18) * spec;

  float rim = pow(1.0 - max(dot(microN, viewDir), 0.0), 3.0) * smoothstep(1.8, 5.5, h);
  litColor += vec3(0.14, 0.13, 0.10) * rim * shadow;

  // Per-Pixel Draped Square SLG Territory Grid (Local Streaming Patch)
  if (uGridOpacity > 0.01) {
    vec2 gridPos = vUv * uPatchTiles;
    vec2 localIdx = floor(gridPos);
    vec2 globalIdx = uPatchOriginTile + localIdx;
    vec2 cellUv = fract(gridPos);

    vec4 tileData = texture(uTerritoryTex, (localIdx + 0.5) / uPatchTiles);
    int owner = int(floor(tileData.r * 255.0 + 0.5));
    int flags = int(floor(tileData.g * 255.0 + 0.5));
    bool passable = (flags & 1) != 0;
    bool isRoad = (flags & 2) != 0;
    bool isBridge = (flags & 4) != 0;

    // Curved ochre road network — warms to crisp golden route lines in Strategic Zoom!
    if (isRoad && !isBridge) {
      vec3 roadCol = mix(uDirtColor * 1.18, vec3(0.95, 0.80, 0.42), uStrategicBlend);
      litColor = mix(litColor, roadCol * clamp(lightLum, 0.65, 1.2), mix(0.55, 0.82, uStrategicBlend));
    }

    // Seamless Strategic Map Overlay (Zoom Stage 4-5: alliance tint multiplied over 3D mountain relief!)
    if (uStrategicBlend > 0.01) {
      float gu = (globalIdx.x + 0.5) / 1024.0;
      float gv = (globalIdx.y + 0.5) / 1024.0;
      vec3 zoneTint = vec3(0.58, 0.30, 0.46);
      if (gu < 0.44) zoneTint = vec3(0.46, 0.52, 0.26);
      else if (gu > 0.56 && gv < 0.66) zoneTint = vec3(0.44, 0.32, 0.62);
      else if (gu > 0.56) zoneTint = vec3(0.24, 0.44, 0.64);
      vec3 reliefTint = zoneTint * clamp(lightLum * 1.08, 0.38, 1.38);
      // Preserve crisp dark mountain spines bleeding through the strategic tint
      float ridgeEmph = smoothstep(2.4, 7.5, h);
      reliefTint = mix(reliefTint, litColor * 0.72 + reliefTint * 0.28, ridgeEmph * 0.55);
      litColor = mix(litColor, reliefTint, uStrategicBlend * (isRoad ? 0.25 : 0.76));
    }

    float gridFade = (passable ? 1.0 : 0.0) * (1.0 - smoothstep(0.20, 0.32, slope)) * uGridOpacity * uGridFade;
    float edgeDist = min(min(cellUv.x, 1.0 - cellUv.x), min(cellUv.y, 1.0 - cellUv.y));
    float gridLine = 1.0 - smoothstep(0.0, 0.032, edgeDist);
    litColor = mix(litColor, litColor + vec3(0.11, 0.12, 0.09), gridLine * 0.16 * gridFade);

    if (owner > 0 && gridFade > 0.01) {
      vec3 allyCol = ownerColor(owner);
      litColor = mix(litColor, allyCol, 0.24 * gridFade);

      int nL = getLocalOwner(localIdx + vec2(-1.0, 0.0));
      int nR = getLocalOwner(localIdx + vec2(1.0, 0.0));
      int nD = getLocalOwner(localIdx + vec2(0.0, -1.0));
      int nU = getLocalOwner(localIdx + vec2(0.0, 1.0));

      float bWidth = 0.095;
      float outerBorder = 0.0;
      if (nL != owner) outerBorder = max(outerBorder, 1.0 - smoothstep(0.0, bWidth, cellUv.x));
      if (nR != owner) outerBorder = max(outerBorder, 1.0 - smoothstep(0.0, bWidth, 1.0 - cellUv.x));
      if (nD != owner) outerBorder = max(outerBorder, 1.0 - smoothstep(0.0, bWidth, cellUv.y));
      if (nU != owner) outerBorder = max(outerBorder, 1.0 - smoothstep(0.0, bWidth, 1.0 - cellUv.y));

      float innerFrame = (1.0 - smoothstep(0.0, 0.042, edgeDist)) * 0.42;
      litColor = mix(litColor, allyCol * 1.25, max(outerBorder * 0.88, innerFrame) * gridFade);
    }

    if (abs(globalIdx.x - uHoverTile.x) < 0.2 && abs(globalIdx.y - uHoverTile.y) < 0.2) {
      float frame = 1.0 - smoothstep(0.0, 0.09, edgeDist);
      vec3 hovCol = passable ? vec3(1.0, 0.94, 0.60) : vec3(0.96, 0.35, 0.30);
      litColor = mix(litColor, hovCol, max(frame * 0.85, 0.20));
    }

    if (abs(globalIdx.x - uSelectedTile.x) < 0.2 && abs(globalIdx.y - uSelectedTile.y) < 0.2) {
      float pulse = 0.78 + 0.22 * sin(uTime * 4.5);
      float frame = 1.0 - smoothstep(0.0, 0.11, edgeDist);
      vec3 selCol = passable ? vec3(1.0, 0.82, 0.25) : vec3(0.98, 0.36, 0.28);
      litColor = mix(litColor, selCol, max(frame * 0.95 * pulse, 0.28));
    }
  }

  // Capture shockwave ring FX
  if (uRippleAge >= 0.0 && uRippleAge < 1.35) {
    float dist = length(vWorldPos.xz - uRipplePos);
    float radius = uRippleAge * 8.5;
    float ring = exp(-pow((dist - radius) * 1.5, 2.0)) * (1.0 - uRippleAge / 1.35);
    litColor += vec3(1.0, 0.84, 0.30) * ring * 1.1;
  }

  // Atmospheric aerial perspective fog (hides streaming patch edges seamlessly!)
  float distToCam = length(uCameraPos - vWorldPos);
  float fogFactor = smoothstep(52.0, 150.0, distToCam) * 0.88;
  vec3 finalColor = mix(litColor, uFogColor, fogFactor);
  finalColor = finalColor / (finalColor + vec3(0.28));
  finalColor = pow(clamp(finalColor, 0.0, 1.0), vec3(1.0 / 1.12));

  outColor = vec4(finalColor, 1.0);
}
`;

export const INSTANCED_VS = `#version 300 es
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

  if (uWindStrength > 0.001 && aPos.y > 0.32) {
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

export const INSTANCED_FS = `#version 300 es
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
  float fogFactor = smoothstep(52.0, 150.0, dist) * 0.88;
  vec3 finalColor = mix(lit, uFogColor, fogFactor);
  finalColor = finalColor / (finalColor + vec3(0.28));
  finalColor = pow(clamp(finalColor, 0.0, 1.0), vec3(1.0 / 1.12));

  outColor = vec4(finalColor, 1.0);
}
`;

export const WATER_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
uniform mat4 uViewProj;
uniform vec2 uPatchCenter;
uniform float uWaterLevel;
out vec3 vWorldPos;
void main() {
  vec3 p = vec3(aPos.x + uPatchCenter.x, uWaterLevel, aPos.z + uPatchCenter.y);
  vWorldPos = p;
  gl_Position = uViewProj * vec4(p, 1.0);
}
`;

export const WATER_FS = `#version 300 es
precision highp float;
in vec3 vWorldPos;
uniform vec3 uCameraPos;
uniform vec3 uSunDir;
uniform vec3 uFogColor;
uniform float uTime;
out vec4 outColor;

void main() {
  vec2 uv = vWorldPos.xz * 0.24;
  float w1 = sin(uv.x * 2.8 + uTime * 1.4) * cos(uv.y * 2.4 - uTime * 1.1);
  float w2 = sin(uv.x * 5.2 - uTime * 1.9 + uv.y * 3.1);
  vec3 n = normalize(vec3((w1 + w2 * 0.5) * 0.06, 1.0, (w1 - w2 * 0.5) * 0.06));

  vec3 viewDir = normalize(uCameraPos - vWorldPos);
  float fresnel = pow(1.0 - max(dot(n, viewDir), 0.0), 3.0);
  vec3 deepWater = vec3(0.10, 0.28, 0.38);
  vec3 shallowReflect = vec3(0.38, 0.58, 0.68);
  vec3 col = mix(deepWater, shallowReflect, clamp(fresnel * 0.85 + 0.18, 0.0, 1.0));

  vec3 halfVec = normalize(normalize(uSunDir) + viewDir);
  float spec = pow(max(dot(n, halfVec), 0.0), 64.0);
  col += vec3(1.0, 0.94, 0.80) * spec * 0.68;

  float dist = length(uCameraPos - vWorldPos);
  float fogFactor = smoothstep(52.0, 150.0, dist) * 0.88;
  col = mix(col, uFogColor, fogFactor);
  outColor = vec4(col, 0.85);
}
`;
