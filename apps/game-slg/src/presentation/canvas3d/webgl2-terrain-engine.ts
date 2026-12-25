import {
  buildStreamingPatch,
  CONTINENT_GRID_COUNT,
  CONTINENT_WORLD_SIZE,
  getTileInfo,
  sampleContinentHeight,
  SEASON_BIOMES,
  STREAM_PATCH_TILES,
  TILE_WORLD_SIZE,
  tileKey,
  tileToWorld,
  worldToTile,
  type AllianceOwner,
  type PropInstance,
  type SeasonBiomeConfig,
  type SeasonBiomeId,
  type Slgtile3D,
  type StreamingPatchData,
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
import {
  generatePbrTerrainDetailAtlas,
  GRAPHICS_QUALITY_PRESETS,
  type GraphicsQualityLevel,
  type GraphicsQualityPreset,
} from "./pbr-detail-textures";
import {
  buildBoulderMesh,
  buildBridgeMesh,
  buildFortressMesh,
  buildFortressMeshLow,
  buildPineTreeMesh,
  type RawMeshData,
} from "./prop-meshes";
import {
  INSTANCED_FS,
  INSTANCED_VS,
  SHADOW_FS,
  SHADOW_INSTANCED_VS,
  SHADOW_TERRAIN_VS,
  TERRAIN_FS,
  TERRAIN_VS,
  WATER_FS,
  WATER_VS,
} from "./terrain-shaders";

export type CameraPresetId = "close" | "strategic" | "ridge";
export type ProjectionMode = "isometric" | "perspective";

export interface ScreenLabelProjection {
  readonly id: string;
  readonly gx: number;
  readonly gz: number;
  readonly text: string;
  readonly kind: "CAPITAL" | "FORTRESS" | "RESOURCE" | "BRIDGE";
  readonly level: number;
  readonly owner: AllianceOwner;
  readonly x: number;
  readonly y: number;
  readonly scale: number;
}

export type ZoomStageId = 1 | 2 | 3 | 4 | 5 | 6;

export interface EngineTelemetry {
  readonly fps: number;
  readonly triangles: number;
  readonly drawCalls: number;
  readonly treeCount: number;
  readonly zoomDistance: number;
  readonly zoomStage: ZoomStageId;
  readonly cameraGx: number;
  readonly cameraGz: number;
  readonly lodMode: "HIGH" | "STRATEGIC_LOD";
}

export interface EngineCallbacks {
  onSelectTile?: (tile: Slgtile3D | null) => void;
  onHoverTile?: (tile: Slgtile3D | null) => void;
  onTelemetry?: (telemetry: EngineTelemetry) => void;
  onLabelsUpdate?: (labels: ScreenLabelProjection[]) => void;
  onPathProjected?: (points: ReadonlyArray<{ readonly x: number; readonly y: number }>) => void;
  onCameraMove?: (gx: number, gz: number) => void;
  onFrameRendered?: () => void;
}

interface MeshBuffers {
  vao: WebGLVertexArrayObject;
  vbo: WebGLBuffer;
  ibo: WebGLBuffer;
  indexCount: number;
  instanceVbo?: WebGLBuffer;
  instanceCount: number;
}

export class WebGL2TerrainEngine {
  private canvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext;
  private callbacks: EngineCallbacks;

  private biome: SeasonBiomeConfig;
  private ownerOverrides = new Map<number, AllianceOwner>();
  private patch!: StreamingPatchData;

  private territoryTex!: WebGLTexture;
  private detailTex!: WebGLTexture;
  private shadowFbo!: WebGLFramebuffer;
  private shadowDepthTex!: WebGLTexture;
  private qualityPreset: GraphicsQualityPreset = GRAPHICS_QUALITY_PRESETS.MEDIUM;
  private shadowSize = GRAPHICS_QUALITY_PRESETS.MEDIUM.shadowMapSize;

  private shadowTerrainProg!: WebGLProgram;
  private shadowInstancedProg!: WebGLProgram;
  private terrainProg!: WebGLProgram;
  private instancedProg!: WebGLProgram;
  private waterProg!: WebGLProgram;

  private terrainMesh!: MeshBuffers;
  private treeMesh!: MeshBuffers;
  private rockMesh!: MeshBuffers;
  private buildingMesh!: MeshBuffers;
  private bridgeMesh!: MeshBuffers;
  private waterMesh!: MeshBuffers;

  // Streaming patch center tracking (snaps in 8-tile increments)
  private streamCenterGx = 512;
  private streamCenterGz = 512;

  // Camera state (world space across full 2048x2048 continent)
  private projectionMode: ProjectionMode = "isometric";
  private camTarget: Vec3 = [0, 1.4, 0];
  private desiredTarget: Vec3 = [0, 1.4, 0];
  private camDistance = 32;
  private desiredDistance = 32;
  private camYaw = Math.PI / 4;
  private desiredYaw = Math.PI / 4;
  // Exact 30° isometric pitch (sin(30°) = 0.50) so 3D diamond grid matches 2:1 PNG sprite bases 1:1
  private camPitch = Math.PI / 6;
  private desiredPitch = Math.PI / 6;

  private sunAzimuthDeg = 42;
  private sunElevationDeg = 34;
  private gridOpacity = 0.22;
  private showAllianceOverlay = true;

  private hoverTile: [number, number] = [-1, -1];
  private selectedTile: [number, number] = [512, 512];
  private marchPath: ReadonlyArray<readonly [number, number]> = [];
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
  private dirtyFrames = 3;
  private lastDrawMs = 0;
  private lastLabelsEmitMs = 0;
  private lastEmittedCameraTile: [number, number] = [-1, -1];
  private isSoftwareGpu = false;
  private hideProceduralBuildings = false;
  private cameraVersion = 1;
  private cachedCssWidth = 0;
  private cachedCssHeight = 0;

  private isDragging = false;
  private dragMode: "pan" | "orbit" = "pan";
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
    this.biome = SEASON_BIOMES[initialBiome];

    const gl =
      canvas.getContext("webgl2", {
        antialias: true,
        alpha: false,
        powerPreference: "high-performance",
        failIfMajorPerformanceCaveat: false,
      }) ??
      canvas.getContext("webgl2", {
        antialias: false,
        alpha: false,
        failIfMajorPerformanceCaveat: false,
      });

    if (!gl) {
      throw new Error("WebGL2를 지원하지 않는 브라우저입니다.");
    }
    this.gl = gl;
    this.isSoftwareGpu = this.detectSoftwareOrLowEndGpu();
    if (this.isSoftwareGpu) {
      this.qualityPreset = GRAPHICS_QUALITY_PRESETS.LOW;
      this.shadowSize = this.qualityPreset.shadowMapSize;
    }

    this.initPrograms();
    this.initDetailTexture();
    this.initShadowFramebuffer();
    this.initWaterMesh();
    this.loadBiome(initialBiome);
    this.bindEvents();
    this.resize();
    this.loop();
  }

  private detectSoftwareOrLowEndGpu(): boolean {
    const gl = this.gl;
    let renderer = "";
    try {
      const dbg = gl.getExtension("WEBGL_debug_renderer_info");
      if (dbg) {
        renderer = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) ?? "");
      }
      if (!renderer) {
        renderer = String(gl.getParameter(gl.RENDERER) ?? "");
      }
    } catch {
      return false;
    }
    return /swiftshader|llvmpipe|software|basic render|mesa/i.test(renderer);
  }

  public isSoftwareRenderer(): boolean {
    return this.isSoftwareGpu;
  }

  public getCameraVersion(): number {
    return this.cameraVersion;
  }

  public markDirty(frames = 2): void {
    this.dirtyFrames = Math.max(this.dirtyFrames, frames);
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

  private initDetailTexture(): void {
    const gl = this.gl;
    const size = 512;
    const atlas = generatePbrTerrainDetailAtlas(size);
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, atlas);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    this.detailTex = tex;
  }

  private initShadowFramebuffer(): void {
    const gl = this.gl;
    if (this.shadowDepthTex) gl.deleteTexture(this.shadowDepthTex);
    if (this.shadowFbo) gl.deleteFramebuffer(this.shadowFbo);
    const tex = gl.createTexture()!;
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

    const fbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    this.shadowDepthTex = tex;
    this.shadowFbo = fbo;
  }

  private initWaterMesh(): void {
    const gl = this.gl;
    const half = STREAM_PATCH_TILES * TILE_WORLD_SIZE * 0.52;
    const verts = new Float32Array([-half, 0, -half, half, 0, -half, half, 0, half, -half, 0, half]);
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
    this.biome = SEASON_BIOMES[biomeId];
    this.ownerOverrides.clear();
    this.jumpToTile(512, 512, true);
    this.setCameraPreset("close");
    this.selectedTile = [512, 512];
    this.callbacks.onSelectTile?.(getTileInfo(512, 512, this.biome, this.ownerOverrides));
  }

  public jumpToTile(gx: number, gz: number, instant = false): void {
    const clampedGx = clamp(Math.round(gx), 8, CONTINENT_GRID_COUNT - 9);
    const clampedGz = clamp(Math.round(gz), 8, CONTINENT_GRID_COUNT - 9);
    const [wx, wz] = tileToWorld(clampedGx, clampedGz);
    const h = sampleContinentHeight(wx, wz, this.biome);
    this.desiredTarget = [wx, Math.max(h, this.biome.waterLevel), wz];
    if (instant) {
      this.camTarget = [...this.desiredTarget];
      this.rebuildStreamingPatch(clampedGx, clampedGz);
    }
    this.selectedTile = [clampedGx, clampedGz];
    this.markDirty(6);
    this.lastEmittedCameraTile = [clampedGx, clampedGz];
    this.callbacks.onCameraMove?.(clampedGx, clampedGz);
  }

  private rebuildStreamingPatch(centerGx: number, centerGz: number): void {
    this.streamCenterGx = centerGx;
    this.streamCenterGz = centerGz;
    this.patch = buildStreamingPatch(centerGx, centerGz, this.biome, this.ownerOverrides);
    this.buildPatchTerrainMesh();
    this.buildPatchInstancedProps();
    this.uploadPatchTerritoryTexture();
  }

  private buildPatchTerrainMesh(): void {
    this.deleteMesh(this.terrainMesh);
    const gl = this.gl;
    const segs = this.isSoftwareGpu || this.qualityPreset.level === "LOW" ? 56 : 104;
    const vertsPerSide = segs + 1;
    const patchWorldSize = STREAM_PATCH_TILES * TILE_WORLD_SIZE;
    const startWx = this.patch.originGx * TILE_WORLD_SIZE - CONTINENT_WORLD_SIZE * 0.5;
    const startWz = this.patch.originGz * TILE_WORLD_SIZE - CONTINENT_WORLD_SIZE * 0.5;
    const step = patchWorldSize / segs;

    const verts = new Float32Array(vertsPerSide * vertsPerSide * 8);
    let ptr = 0;
    for (let iz = 0; iz < vertsPerSide; iz++) {
      const v = iz / segs;
      const wz = startWz + v * patchWorldSize;
      for (let ix = 0; ix < vertsPerSide; ix++) {
        const u = ix / segs;
        const wx = startWx + u * patchWorldSize;
        const h = sampleContinentHeight(wx, wz, this.biome);
        const hL = sampleContinentHeight(wx - step, wz, this.biome);
        const hR = sampleContinentHeight(wx + step, wz, this.biome);
        const hD = sampleContinentHeight(wx, wz - step, this.biome);
        const hU = sampleContinentHeight(wx, wz + step, this.biome);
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

    this.terrainMesh = { vao, vbo, ibo, indexCount: indices.length, instanceCount: 1 };
  }

  private packInstances(items: readonly PropInstance[]): Float32Array {
    const arr = new Float32Array(Math.max(1, items.length) * 6);
    items.forEach((it, i) => {
      const o = i * 6;
      arr[o] = it.x;
      arr[o + 1] = it.y;
      arr[o + 2] = it.z;
      arr[o + 3] = it.scale;
      arr[o + 4] = it.rotY;
      arr[o + 5] = it.tintMix;
    });
    return arr;
  }

  private createInstancedMesh(raw: RawMeshData, instData: Float32Array, count: number): MeshBuffers {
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
    gl.bufferData(gl.ARRAY_BUFFER, instData, gl.STATIC_DRAW);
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

    return { vao, vbo, ibo, indexCount: raw.indices.length, instanceVbo, instanceCount: count };
  }

  private buildPatchInstancedProps(): void {
    this.deleteMesh(this.treeMesh);
    this.deleteMesh(this.rockMesh);
    this.deleteMesh(this.buildingMesh);
    this.deleteMesh(this.bridgeMesh);

    this.treeMesh = this.createInstancedMesh(
      buildPineTreeMesh(),
      this.packInstances(this.patch.trees),
      this.patch.trees.length
    );
    this.rockMesh = this.createInstancedMesh(
      buildBoulderMesh(),
      this.packInstances(this.patch.rocks),
      this.patch.rocks.length
    );

    const bldInst: PropInstance[] = this.patch.buildings.map((b) => ({
      x: b.x,
      y: b.y,
      z: b.z,
      scale: b.scale,
      rotY: b.rotY,
      tintMix: b.kind === "CAPITAL" ? 1 : 0.4,
    }));
    const useLowFortress = this.isSoftwareGpu || this.qualityPreset.level === "LOW";
    this.buildingMesh = this.createInstancedMesh(
      useLowFortress ? buildFortressMeshLow() : buildFortressMesh(),
      this.packInstances(bldInst),
      bldInst.length
    );
    this.bridgeMesh = this.createInstancedMesh(
      buildBridgeMesh(),
      this.packInstances(this.patch.bridges),
      this.patch.bridges.length
    );
  }

  private uploadPatchTerritoryTexture(): void {
    const gl = this.gl;
    if (!this.territoryTex) this.territoryTex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.territoryTex);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      STREAM_PATCH_TILES,
      STREAM_PATCH_TILES,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      this.patch.territoryBytes
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  public captureTile(gx: number, gz: number, newOwner: AllianceOwner): Slgtile3D | null {
    const tile = getTileInfo(gx, gz, this.biome, this.ownerOverrides);
    if (!tile.passable) return null;
    this.ownerOverrides.set(tileKey(gx, gz), newOwner);

    // Update active patch texture immediately if inside current window
    const lx = gx - this.patch.originGx;
    const lz = gz - this.patch.originGz;
    if (lx >= 0 && lx < STREAM_PATCH_TILES && lz >= 0 && lz < STREAM_PATCH_TILES) {
      this.patch.territoryBytes[(lz * STREAM_PATCH_TILES + lx) * 4] = newOwner;
      this.uploadPatchTerritoryTexture();
    }

    this.ripplePos = [tile.worldX, tile.worldZ];
    this.rippleStartTime = (performance.now() - this.startTime) / 1000;
    this.markDirty(4);
    const updated = getTileInfo(gx, gz, this.biome, this.ownerOverrides);
    this.callbacks.onSelectTile?.(updated);
    return updated;
  }

  public applyServerDeltas(
    deltas: ReadonlyArray<{ readonly gx: number; readonly gz: number; readonly owner: AllianceOwner }>
  ): void {
    let patchDirty = false;
    for (const d of deltas) {
      this.ownerOverrides.set(tileKey(d.gx, d.gz), d.owner);
      const lx = d.gx - this.patch.originGx;
      const lz = d.gz - this.patch.originGz;
      if (lx >= 0 && lx < STREAM_PATCH_TILES && lz >= 0 && lz < STREAM_PATCH_TILES) {
        const byteIdx = (lz * STREAM_PATCH_TILES + lx) * 4;
        if (this.patch.territoryBytes[byteIdx] !== d.owner) {
          this.patch.territoryBytes[byteIdx] = d.owner;
          patchDirty = true;
        }
      }
    }
    if (patchDirty) {
      this.uploadPatchTerritoryTexture();
      this.markDirty(2);
    }
  }

  public setMarchPath(path: ReadonlyArray<readonly [number, number]>): void {
    this.marchPath = path;
    this.markDirty(2);
  }

  public setSunAngle(azimuthDeg: number, elevationDeg = 34): void {
    this.sunAzimuthDeg = azimuthDeg;
    this.sunElevationDeg = elevationDeg;
    this.markDirty(2);
  }

  public setGridOpacity(opacity: number): void {
    this.gridOpacity = clamp(opacity, 0, 1);
    this.markDirty(2);
  }

  public setShowAllianceOverlay(show: boolean): void {
    this.showAllianceOverlay = show;
    this.markDirty(2);
  }

  public setZoomDistance(dist: number): void {
    this.desiredDistance = clamp(dist, 16, 146);
    this.markDirty(3);
  }

  public getZoomDistance(): number {
    return this.desiredDistance;
  }

  public setHideProceduralBuildings(hide: boolean): void {
    if (this.hideProceduralBuildings !== hide) {
      this.hideProceduralBuildings = hide;
      this.markDirty(2);
    }
  }

  public requestRedraw(): void {
    this.markDirty(2);
  }

  public getCameraState(): {
    readonly cameraGx: number;
    readonly cameraGz: number;
    readonly zoomDistance: number;
    readonly zoomStage: ZoomStageId;
  } {
    const [cameraGx, cameraGz] = worldToTile(this.camTarget[0], this.camTarget[2]);
    const zoomStage: ZoomStageId =
      this.camDistance < 36
        ? 1
        : this.camDistance < 56
          ? 2
          : this.camDistance < 82
            ? 3
            : this.camDistance < 108
              ? 4
              : this.camDistance < 130
                ? 5
                : 6;
    return { cameraGx, cameraGz, zoomDistance: this.camDistance, zoomStage };
  }

  public projectTilePoint(
    gx: number,
    gz: number,
    yOffset = 0.65
  ): { readonly x: number; readonly y: number; readonly visible: boolean } {
    const cssW = this.cachedCssWidth;
    const cssH = this.cachedCssHeight;
    if (cssW <= 0 || cssH <= 0) {
      return { x: 0, y: 0, visible: false };
    }
    const [wx, wz] = tileToWorld(gx, gz);
    const wy = Math.max(this.biome.waterLevel, sampleContinentHeight(wx, wz, this.biome)) + yOffset;
    const p = projectPoint([wx, wy, wz], this.viewProj, cssW, cssH);
    return { x: p.x, y: p.y, visible: p.visible };
  }

  public getIsometricTileMetrics(): {
    readonly tileW: number;
    readonly tileH: number;
    readonly cssW: number;
    readonly cssH: number;
  } {
    const cssW = this.cachedCssWidth;
    const cssH = this.cachedCssHeight;
    if (cssW <= 0 || cssH <= 0) {
      return { tileW: 32, tileH: 16, cssW: 0, cssH: 0 };
    }
    const cx = this.camTarget[0];
    const cy = this.camTarget[1];
    const cz = this.camTarget[2];
    const half = TILE_WORLD_SIZE * 0.5;
    const pEast = projectPoint([cx + half, cy, cz - half], this.viewProj, cssW, cssH);
    const pWest = projectPoint([cx - half, cy, cz + half], this.viewProj, cssW, cssH);
    const pNorth = projectPoint([cx - half, cy, cz - half], this.viewProj, cssW, cssH);
    const pSouth = projectPoint([cx + half, cy, cz + half], this.viewProj, cssW, cssH);
    const tileW = Math.max(8, Math.hypot(pEast.x - pWest.x, pEast.y - pWest.y));
    const tileH = Math.max(4, Math.hypot(pSouth.x - pNorth.x, pSouth.y - pNorth.y));
    return { tileW, tileH, cssW, cssH };
  }

  public setProjectionMode(mode: ProjectionMode): void {
    this.projectionMode = mode;
    if (mode === "isometric") {
      this.desiredYaw = Math.PI / 4;
      this.desiredPitch = Math.PI / 6;
    }
    this.markDirty(3);
  }

  public setCameraPreset(preset: CameraPresetId): void {
    const isoYaw = this.projectionMode === "isometric" ? Math.PI / 4 : 0.50;
    if (preset === "close") {
      this.desiredDistance = 30;
      this.desiredYaw = isoYaw;
      this.desiredPitch = this.projectionMode === "isometric" ? Math.PI / 6 : 0.66;
    } else if (preset === "strategic") {
      this.desiredDistance = 74;
      this.desiredYaw = this.projectionMode === "isometric" ? Math.PI / 4 : 0.42;
      this.desiredPitch = this.projectionMode === "isometric" ? 0.78 : 0.92;
    } else {
      this.desiredDistance = 26;
      this.desiredYaw = this.projectionMode === "isometric" ? -Math.PI / 4 : -0.32;
      this.desiredPitch = 0.48;
    }
    this.markDirty(3);
  }

  public setGraphicsQuality(level: GraphicsQualityLevel): void {
    const prevLowFortress = this.isSoftwareGpu || this.qualityPreset.level === "LOW";
    const next = GRAPHICS_QUALITY_PRESETS[level];
    const shadowSizeChanged = next.shadowMapSize !== this.shadowSize;
    this.qualityPreset = next;
    this.shadowSize = next.shadowMapSize;
    const nextLowFortress = this.isSoftwareGpu || this.qualityPreset.level === "LOW";
    if (shadowSizeChanged) {
      this.initShadowFramebuffer();
    }
    if (prevLowFortress !== nextLowFortress && this.patch) {
      this.buildPatchInstancedProps();
    }
    this.resize();
    this.markDirty(3);
  }

  public getGraphicsQuality(): GraphicsQualityLevel {
    return this.qualityPreset.level;
  }

  public resize(): void {
    const effectiveCap = this.isSoftwareGpu ? Math.min(this.qualityPreset.dprCap, 0.5) : this.qualityPreset.dprCap;
    const dpr = Math.min(window.devicePixelRatio || 1, effectiveCap);
    const rect = this.canvas.getBoundingClientRect();
    this.cachedCssWidth = rect.width;
    this.cachedCssHeight = rect.height;
    const w = Math.max(1, Math.floor(rect.width * dpr));
    const h = Math.max(1, Math.floor(rect.height * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
      this.markDirty(2);
    }
  }

  private getSunDir(): Vec3 {
    const az = (this.sunAzimuthDeg * Math.PI) / 180;
    const el = (this.sunElevationDeg * Math.PI) / 180;
    return normalizeVec3([Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)]);
  }

  private pickTileAtClientPos(clientX: number, clientY: number): Slgtile3D | null {
    if (!this.invViewProj) return null;
    const rect = this.canvas.getBoundingClientRect();
    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = 1 - ((clientY - rect.top) / rect.height) * 2;
    const { origin, dir } = unprojectRay(ndcX, ndcY, this.invViewProj);

    let prevT = 0;
    let hitT = -1;
    for (let t = 2; t <= 340; t += 1.4) {
      const px = origin[0] + dir[0] * t;
      const py = origin[1] + dir[1] * t;
      const pz = origin[2] + dir[2] * t;
      const terrainH = Math.max(
        sampleContinentHeight(px, pz, this.biome),
        this.biome.waterLevel
      );
      if (py <= terrainH) {
        hitT = t;
        break;
      }
      prevT = t;
    }
    if (hitT < 0) return null;

    let lo = prevT;
    let hi = hitT;
    for (let i = 0; i < 6; i++) {
      const mid = (lo + hi) * 0.5;
      const px = origin[0] + dir[0] * mid;
      const py = origin[1] + dir[1] * mid;
      const pz = origin[2] + dir[2] * mid;
      const terrainH = Math.max(
        sampleContinentHeight(px, pz, this.biome),
        this.biome.waterLevel
      );
      if (py <= terrainH) hi = mid;
      else lo = mid;
    }

    const [gx, gz] = worldToTile(origin[0] + dir[0] * hi, origin[2] + dir[2] * hi);
    return getTileInfo(gx, gz, this.biome, this.ownerOverrides);
  }

  private bindEvents(): void {
    const onResize = () => this.resize();
    const onContextMenu = (e: MouseEvent) => e.preventDefault();
    const limit = CONTINENT_WORLD_SIZE * 0.46;

    const onMouseDown = (e: MouseEvent) => {
      this.isDragging = true;
      this.dragMode = e.button === 2 || e.shiftKey ? "orbit" : "pan";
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
          const panSpeed = this.camDistance * 0.0022;
          const sinY = Math.sin(this.camYaw);
          const cosY = Math.cos(this.camYaw);
          this.desiredTarget[0] = clamp(
            this.desiredTarget[0] - (dx * cosY + dy * sinY) * panSpeed,
            -limit,
            limit
          );
          this.desiredTarget[2] = clamp(
            this.desiredTarget[2] - (-dx * sinY + dy * cosY) * panSpeed,
            -limit,
            limit
          );
        }
      } else {
        const tile = this.pickTileAtClientPos(e.clientX, e.clientY);
        if (tile) {
          if (this.hoverTile[0] !== tile.gx || this.hoverTile[1] !== tile.gz) {
            this.hoverTile = [tile.gx, tile.gz];
            this.markDirty(1);
            this.callbacks.onHoverTile?.(tile);
          }
        } else if (this.hoverTile[0] !== -1) {
          this.hoverTile = [-1, -1];
          this.markDirty(1);
          this.callbacks.onHoverTile?.(null);
        }
      }
    };

    const onMouseUp = (e: MouseEvent) => {
      if (this.isDragging && this.pointerMovedDist < 6) {
        const tile = this.pickTileAtClientPos(e.clientX, e.clientY);
        if (tile) {
          this.selectedTile = [tile.gx, tile.gz];
          this.markDirty(2);
          this.callbacks.onSelectTile?.(tile);
        }
      }
      this.isDragging = false;
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      this.desiredDistance = clamp(
        this.desiredDistance * (1 + Math.sign(e.deltaY) * 0.12),
        16,
        146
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
          -limit,
          limit
        );
        this.desiredTarget[2] = clamp(
          this.desiredTarget[2] - (-dx * sinY + dy * cosY) * panSpeed,
          -limit,
          limit
        );
      } else if (e.touches.length === 2) {
        const d = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
        if (this.pinchDist > 0) {
          this.desiredDistance = clamp(this.desiredDistance * (this.pinchDist / d), 16, 146);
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
          this.markDirty(2);
          this.callbacks.onSelectTile?.(tile);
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
    const rawDt = Math.max(0.001, (nowMs - this.lastFrameTime) / 1000);
    const dt = Math.min(rawDt, 0.05);
    this.lastFrameTime = nowMs;
    const elapsed = (nowMs - this.startTime) / 1000;

    this.fpsAccum += rawDt;
    this.fpsFrames++;
    if (this.fpsAccum >= 0.4) {
      this.currentFps = Math.max(1, Math.round(this.fpsFrames / this.fpsAccum));
      this.fpsAccum = 0;
      this.fpsFrames = 0;
    }

    const isCameraMoving =
      this.isDragging ||
      Math.abs(this.camTarget[0] - this.desiredTarget[0]) > 0.015 ||
      Math.abs(this.camTarget[1] - this.desiredTarget[1]) > 0.015 ||
      Math.abs(this.camTarget[2] - this.desiredTarget[2]) > 0.015 ||
      Math.abs(this.camDistance - this.desiredDistance) > 0.02 ||
      Math.abs(this.camYaw - this.desiredYaw) > 0.0008 ||
      Math.abs(this.camPitch - this.desiredPitch) > 0.0008;
    const isRippleActive = elapsed - this.rippleStartTime < 2.2;

    if (!isCameraMoving && !isRippleActive && this.dirtyFrames <= 0) {
      const isLowPowerMode = this.isSoftwareGpu || this.qualityPreset.level === "LOW";
      if (isLowPowerMode || nowMs - this.lastDrawMs < 100) {
        if (nowMs - this.lastHudEmit > 250 && this.callbacks.onTelemetry) {
          this.lastHudEmit = nowMs;
          const [idleGx, idleGz] = worldToTile(this.camTarget[0], this.camTarget[2]);
          const idleZoomStage: ZoomStageId =
            this.camDistance < 36
              ? 1
              : this.camDistance < 56
                ? 2
                : this.camDistance < 82
                  ? 3
                  : this.camDistance < 108
                    ? 4
                    : this.camDistance < 130
                      ? 5
                      : 6;
          const idleStrategic = this.camDistance > 44;
          this.callbacks.onTelemetry({
            fps: this.currentFps,
            triangles: Math.floor(this.terrainMesh.indexCount / 3),
            drawCalls: 0,
            treeCount: 0,
            zoomDistance: Math.round(this.camDistance),
            zoomStage: idleZoomStage,
            cameraGx: idleGx,
            cameraGz: idleGz,
            lodMode: idleStrategic ? "STRATEGIC_LOD" : "HIGH",
          });
        }
        return;
      }
    }

    this.lastDrawMs = nowMs;
    if (this.dirtyFrames > 0) {
      this.dirtyFrames--;
    }

    const damp = 1 - Math.exp(-dt * 9.5);
    this.camTarget[0] = lerp(this.camTarget[0], this.desiredTarget[0], damp);
    this.camTarget[1] = lerp(this.camTarget[1], this.desiredTarget[1], damp);
    this.camTarget[2] = lerp(this.camTarget[2], this.desiredTarget[2], damp);
    if (
      !this.isDragging &&
      Math.abs(this.camTarget[0] - this.desiredTarget[0]) <= 0.02 &&
      Math.abs(this.camTarget[1] - this.desiredTarget[1]) <= 0.02 &&
      Math.abs(this.camTarget[2] - this.desiredTarget[2]) <= 0.02
    ) {
      this.camTarget[0] = this.desiredTarget[0];
      this.camTarget[1] = this.desiredTarget[1];
      this.camTarget[2] = this.desiredTarget[2];
    }
    this.camDistance = lerp(this.camDistance, this.desiredDistance, damp);
    this.camYaw = lerp(this.camYaw, this.desiredYaw, damp);
    this.camPitch = lerp(this.camPitch, this.desiredPitch, damp);

    // Automatic seamless chunk streaming across all 1,024x1,024 tiles!
    const [curGx, curGz] = worldToTile(this.camTarget[0], this.camTarget[2]);
    if (Math.abs(curGx - this.streamCenterGx) >= 8 || Math.abs(curGz - this.streamCenterGz) >= 8) {
      this.rebuildStreamingPatch(curGx, curGz);
    }
    if (curGx !== this.lastEmittedCameraTile[0] || curGz !== this.lastEmittedCameraTile[1]) {
      this.lastEmittedCameraTile = [curGx, curGz];
      this.callbacks.onCameraMove?.(curGx, curGz);
    }

    const eyeDist = this.projectionMode === "isometric" ? 140 : this.camDistance;
    const horiz = eyeDist * Math.cos(this.camPitch);
    this.camEye = [
      this.camTarget[0] + Math.sin(this.camYaw) * horiz,
      this.camTarget[1] + Math.sin(this.camPitch) * eyeDist,
      this.camTarget[2] + Math.cos(this.camYaw) * horiz,
    ];
    // Keep fog & lighting camera position crisp across all 6 zoom stages in 2.5D isometric mode
    const effectiveFogDist = this.projectionMode === "isometric" ? Math.min(this.camDistance, 44) : this.camDistance;
    const shaderHoriz = effectiveFogDist * Math.cos(this.camPitch);
    const shaderCamPos: Vec3 = [
      this.camTarget[0] + Math.sin(this.camYaw) * shaderHoriz,
      this.camTarget[1] + Math.sin(this.camPitch) * effectiveFogDist,
      this.camTarget[2] + Math.cos(this.camYaw) * shaderHoriz,
    ];

    const aspect = this.canvas.width / Math.max(1, this.canvas.height);
    let proj: Mat4;
    if (this.projectionMode === "isometric") {
      const halfH = this.camDistance * 0.46;
      const halfW = halfH * aspect;
      proj = orthoMat4(-halfW, halfW, -halfH, halfH, 5, 360);
    } else {
      proj = perspectiveMat4((42 * Math.PI) / 180, aspect, 0.5, 340);
    }
    const view = lookAtMat4(this.camEye, this.camTarget, [0, 1, 0]);
    this.viewProj = multiplyMat4(proj, view);
    this.invViewProj = invertMat4(this.viewProj);
    this.cameraVersion++;

    const sunDir = this.getSunDir();
    const lightCenter: Vec3 = [this.patch.centerWorldX, 1.5, this.patch.centerWorldZ];
    const lightEye: Vec3 = [
      lightCenter[0] + sunDir[0] * 92,
      lightCenter[1] + sunDir[1] * 92,
      lightCenter[2] + sunDir[2] * 92,
    ];
    const lightView = lookAtMat4(lightEye, lightCenter, [0, 1, 0]);
    const lightProj = orthoMat4(-88, 88, -88, 88, 8, 220);
    const lightViewProj = multiplyMat4(lightProj, lightView);

    // Cheonha 6-Stage Seamless Zoom LOD thresholds
    const zoomStage: ZoomStageId =
      this.camDistance < 36
        ? 1
        : this.camDistance < 56
          ? 2
          : this.camDistance < 82
            ? 3
            : this.camDistance < 108
              ? 4
              : this.camDistance < 130
                ? 5
                : 6;
    const strategicLod = this.camDistance > 44;
    const gridFade = 1.0 - clamp((this.camDistance - 50) / 26, 0, 1);
    const strategicBlend = this.showAllianceOverlay
      ? clamp((this.camDistance - 78) / 28, 0, 1)
      : 0.0;
    let drawCalls = 0;

    const activeTreeCount = strategicLod
      ? 0
      : Math.max(0, Math.round(this.treeMesh.instanceCount * this.qualityPreset.treeDensityRatio));

    // PASS 1: Shadow Map (skipped cleanly on LOW preset for mobile/low-end FPS boost)
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LESS);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    if (this.qualityPreset.shadowsEnabled) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFbo);
      gl.viewport(0, 0, this.shadowSize, this.shadowSize);
      gl.clear(gl.DEPTH_BUFFER_BIT);

      gl.useProgram(this.shadowTerrainProg);
      gl.uniformMatrix4fv(
        gl.getUniformLocation(this.shadowTerrainProg, "uLightViewProj"),
        false,
        lightViewProj
      );
      gl.bindVertexArray(this.terrainMesh.vao);
      gl.drawElements(gl.TRIANGLES, this.terrainMesh.indexCount, gl.UNSIGNED_INT, 0);
      drawCalls++;

      gl.useProgram(this.shadowInstancedProg);
      gl.uniformMatrix4fv(
        gl.getUniformLocation(this.shadowInstancedProg, "uLightViewProj"),
        false,
        lightViewProj
      );
      if (activeTreeCount > 0) {
        gl.bindVertexArray(this.treeMesh.vao);
        gl.drawElementsInstanced(
          gl.TRIANGLES,
          this.treeMesh.indexCount,
          gl.UNSIGNED_SHORT,
          0,
          activeTreeCount
        );
        drawCalls++;
      }
      if (!this.hideProceduralBuildings && this.buildingMesh.instanceCount > 0) {
        gl.bindVertexArray(this.buildingMesh.vao);
        gl.drawElementsInstanced(
          gl.TRIANGLES,
          this.buildingMesh.indexCount,
          gl.UNSIGNED_SHORT,
          0,
          this.buildingMesh.instanceCount
        );
        drawCalls++;
      }
    }

    // PASS 2: Main 3D Scene
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(this.biome.fogColor[0], this.biome.fogColor[1], this.biome.fogColor[2], 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    gl.useProgram(this.terrainProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.shadowDepthTex);
    gl.uniform1i(gl.getUniformLocation(this.terrainProg, "uShadowMap"), 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.territoryTex);
    gl.uniform1i(gl.getUniformLocation(this.terrainProg, "uTerritoryTex"), 1);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.detailTex);
    gl.uniform1i(gl.getUniformLocation(this.terrainProg, "uDetailTex"), 2);
    gl.uniform1f(
      gl.getUniformLocation(this.terrainProg, "uPbrDetailStrength"),
      this.qualityPreset.pbrDetailStrength
    );
    gl.uniform1f(
      gl.getUniformLocation(this.terrainProg, "uShadowsEnabled"),
      this.qualityPreset.shadowsEnabled ? 1.0 : 0.0
    );

    gl.uniformMatrix4fv(gl.getUniformLocation(this.terrainProg, "uViewProj"), false, this.viewProj);
    gl.uniformMatrix4fv(gl.getUniformLocation(this.terrainProg, "uLightViewProj"), false, lightViewProj);
    gl.uniform3fv(gl.getUniformLocation(this.terrainProg, "uSunDir"), sunDir);
    gl.uniform3fv(gl.getUniformLocation(this.terrainProg, "uCameraPos"), shaderCamPos);
    gl.uniform3fv(gl.getUniformLocation(this.terrainProg, "uFogColor"), this.biome.fogColor);
    gl.uniform3fv(gl.getUniformLocation(this.terrainProg, "uGrassA"), this.biome.grassColorA);
    gl.uniform3fv(gl.getUniformLocation(this.terrainProg, "uGrassB"), this.biome.grassColorB);
    gl.uniform3fv(gl.getUniformLocation(this.terrainProg, "uDirtColor"), this.biome.dirtColor);
    gl.uniform3fv(gl.getUniformLocation(this.terrainProg, "uRockA"), this.biome.rockColorA);
    gl.uniform3fv(gl.getUniformLocation(this.terrainProg, "uRockB"), this.biome.rockColorB);
    gl.uniform3fv(gl.getUniformLocation(this.terrainProg, "uSnowColor"), this.biome.snowColor);
    gl.uniform1f(gl.getUniformLocation(this.terrainProg, "uWaterLevel"), this.biome.waterLevel);
    gl.uniform1f(gl.getUniformLocation(this.terrainProg, "uSnowLine"), this.biome.snowLine);
    gl.uniform1f(gl.getUniformLocation(this.terrainProg, "uPatchTiles"), STREAM_PATCH_TILES);
    gl.uniform2f(
      gl.getUniformLocation(this.terrainProg, "uPatchOriginTile"),
      this.patch.originGx,
      this.patch.originGz
    );
    gl.uniform1f(gl.getUniformLocation(this.terrainProg, "uGridOpacity"), this.gridOpacity);
    gl.uniform1f(gl.getUniformLocation(this.terrainProg, "uGridFade"), gridFade);
    gl.uniform1f(gl.getUniformLocation(this.terrainProg, "uStrategicBlend"), strategicBlend);
    gl.uniform1f(gl.getUniformLocation(this.terrainProg, "uTime"), elapsed);
    gl.uniform2fv(gl.getUniformLocation(this.terrainProg, "uHoverTile"), this.hoverTile);
    gl.uniform2fv(gl.getUniformLocation(this.terrainProg, "uSelectedTile"), this.selectedTile);
    gl.uniform2fv(gl.getUniformLocation(this.terrainProg, "uRipplePos"), this.ripplePos);
    gl.uniform1f(gl.getUniformLocation(this.terrainProg, "uRippleAge"), elapsed - this.rippleStartTime);

    gl.bindVertexArray(this.terrainMesh.vao);
    gl.drawElements(gl.TRIANGLES, this.terrainMesh.indexCount, gl.UNSIGNED_INT, 0);
    drawCalls++;

    // Instanced Props (auto-culled in Strategic LOD for ultra-light zoom-out!)
    gl.useProgram(this.instancedProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.shadowDepthTex);
    gl.uniform1i(gl.getUniformLocation(this.instancedProg, "uShadowMap"), 0);
    gl.uniformMatrix4fv(gl.getUniformLocation(this.instancedProg, "uViewProj"), false, this.viewProj);
    gl.uniformMatrix4fv(gl.getUniformLocation(this.instancedProg, "uLightViewProj"), false, lightViewProj);
    gl.uniform3fv(gl.getUniformLocation(this.instancedProg, "uSunDir"), sunDir);
    gl.uniform3fv(gl.getUniformLocation(this.instancedProg, "uCameraPos"), shaderCamPos);
    gl.uniform3fv(gl.getUniformLocation(this.instancedProg, "uFogColor"), this.biome.fogColor);
    gl.uniform1f(gl.getUniformLocation(this.instancedProg, "uTime"), elapsed);

    if (activeTreeCount > 0) {
      gl.uniform1f(gl.getUniformLocation(this.instancedProg, "uWindStrength"), 0.03);
      gl.uniform3fv(gl.getUniformLocation(this.instancedProg, "uTintA"), this.biome.treeTintA);
      gl.uniform3fv(gl.getUniformLocation(this.instancedProg, "uTintB"), this.biome.treeTintB);
      gl.uniform1f(gl.getUniformLocation(this.instancedProg, "uUseTint"), 1.0);
      gl.bindVertexArray(this.treeMesh.vao);
      gl.drawElementsInstanced(
        gl.TRIANGLES,
        this.treeMesh.indexCount,
        gl.UNSIGNED_SHORT,
        0,
        activeTreeCount
      );
      drawCalls++;
    }

    gl.uniform1f(gl.getUniformLocation(this.instancedProg, "uWindStrength"), 0.0);
    gl.uniform1f(gl.getUniformLocation(this.instancedProg, "uUseTint"), 0.0);

    if (!strategicLod && this.rockMesh.instanceCount > 0) {
      gl.bindVertexArray(this.rockMesh.vao);
      gl.drawElementsInstanced(
        gl.TRIANGLES,
        this.rockMesh.indexCount,
        gl.UNSIGNED_SHORT,
        0,
        this.rockMesh.instanceCount
      );
      drawCalls++;
    }

    if (!this.hideProceduralBuildings && this.buildingMesh.instanceCount > 0) {
      gl.bindVertexArray(this.buildingMesh.vao);
      gl.drawElementsInstanced(
        gl.TRIANGLES,
        this.buildingMesh.indexCount,
        gl.UNSIGNED_SHORT,
        0,
        this.buildingMesh.instanceCount
      );
      drawCalls++;
    }

    if (this.bridgeMesh.instanceCount > 0) {
      gl.bindVertexArray(this.bridgeMesh.vao);
      gl.drawElementsInstanced(
        gl.TRIANGLES,
        this.bridgeMesh.indexCount,
        gl.UNSIGNED_SHORT,
        0,
        this.bridgeMesh.instanceCount
      );
      drawCalls++;
    }

    // Animated River Water Plane
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(this.waterProg);
    gl.uniformMatrix4fv(gl.getUniformLocation(this.waterProg, "uViewProj"), false, this.viewProj);
    gl.uniform2f(
      gl.getUniformLocation(this.waterProg, "uPatchCenter"),
      this.patch.centerWorldX,
      this.patch.centerWorldZ
    );
    gl.uniform1f(gl.getUniformLocation(this.waterProg, "uWaterLevel"), this.biome.waterLevel);
    gl.uniform3fv(gl.getUniformLocation(this.waterProg, "uCameraPos"), shaderCamPos);
    gl.uniform3fv(gl.getUniformLocation(this.waterProg, "uSunDir"), sunDir);
    gl.uniform3fv(gl.getUniformLocation(this.waterProg, "uFogColor"), this.biome.fogColor);
    gl.uniform1f(gl.getUniformLocation(this.waterProg, "uTime"), elapsed);
    gl.bindVertexArray(this.waterMesh.vao);
    gl.drawElements(gl.TRIANGLES, this.waterMesh.indexCount, gl.UNSIGNED_SHORT, 0);
    gl.disable(gl.BLEND);
    drawCalls++;
    gl.bindVertexArray(null);
    this.callbacks.onFrameRendered?.();

    // Project floating 3D labels (throttled to ~15Hz so React UI stays responsive)
    const shouldEmitOverlays = nowMs - this.lastLabelsEmitMs >= 66 || this.dirtyFrames > 0;
    if (shouldEmitOverlays) {
      this.lastLabelsEmitMs = nowMs;
      const rect = this.canvas.getBoundingClientRect();
      if (this.callbacks.onLabelsUpdate && rect.width > 0) {
        const projected: ScreenLabelProjection[] = [];
        for (const b of this.patch.buildings) {
          if (!b.label) continue;
          if (b.kind !== "CAPITAL" && b.kind !== "FORTRESS" && strategicLod) continue;
          const p = projectPoint(
            [b.x, b.y + (b.kind === "CAPITAL" ? 2.1 : b.kind === "FORTRESS" ? 1.7 : 0.4), b.z],
            this.viewProj,
            rect.width,
            rect.height
          );
          if (!p.visible) continue;
          const tile = getTileInfo(b.gx, b.gz, this.biome, this.ownerOverrides);
          projected.push({
            id: `${b.gx}-${b.gz}`,
            gx: b.gx,
            gz: b.gz,
            text: b.label,
            kind:
              b.kind === "CAPITAL"
                ? "CAPITAL"
                : b.kind === "FORTRESS"
                  ? "FORTRESS"
                  : "RESOURCE",
            level: b.level,
            owner: tile.owner,
            x: p.x,
            y: p.y,
            scale: clamp(38 / Math.max(16, this.camDistance), 0.72, 1.15),
          });
        }
        this.callbacks.onLabelsUpdate(projected);
      }

      if (this.callbacks.onPathProjected && rect.width > 0) {
        if (this.marchPath.length < 2) {
          this.callbacks.onPathProjected([]);
        } else {
          const pts: Array<{ readonly x: number; readonly y: number }> = [];
          for (const [gx, gz] of this.marchPath) {
            const [wx, wz] = tileToWorld(gx, gz);
            const wy = Math.max(this.biome.waterLevel + 0.35, sampleContinentHeight(wx, wz, this.biome) + 0.45);
            const p = projectPoint([wx, wy, wz], this.viewProj, rect.width, rect.height);
            if (p.visible) {
              pts.push({ x: p.x, y: p.y });
            }
          }
          this.callbacks.onPathProjected(pts);
        }
      }
    }

    if (nowMs - this.lastHudEmit > 250 && this.callbacks.onTelemetry) {
      this.lastHudEmit = nowMs;
      const activeTrees = activeTreeCount;
      const totalTris =
        Math.floor(this.terrainMesh.indexCount / 3) +
        Math.floor(this.treeMesh.indexCount / 3) * activeTrees +
        Math.floor(this.buildingMesh.indexCount / 3) * this.buildingMesh.instanceCount;
      this.callbacks.onTelemetry({
        fps: this.currentFps,
        triangles: totalTris,
        drawCalls,
        treeCount: activeTrees,
        zoomDistance: Math.round(this.camDistance),
        zoomStage,
        cameraGx: curGx,
        cameraGz: curGz,
        lodMode: strategicLod ? "STRATEGIC_LOD" : "HIGH",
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
    this.deleteMesh(this.bridgeMesh);
    this.deleteMesh(this.waterMesh);
    if (this.territoryTex) gl.deleteTexture(this.territoryTex);
    if (this.detailTex) gl.deleteTexture(this.detailTex);
    if (this.shadowDepthTex) gl.deleteTexture(this.shadowDepthTex);
    if (this.shadowFbo) gl.deleteFramebuffer(this.shadowFbo);
    gl.deleteProgram(this.shadowTerrainProg);
    gl.deleteProgram(this.shadowInstancedProg);
    gl.deleteProgram(this.terrainProg);
    gl.deleteProgram(this.instancedProg);
    gl.deleteProgram(this.waterProg);
  }
}
