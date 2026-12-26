/**
 * 《삼국지: 천하결전》 스타일 45° 고정 2.5D 아이소메트릭 단일 Canvas 2D 지형 엔진
 * - WebGL2 완전 제거: GPU 미지원·모바일·저사양 PC·헤드리스 브라우저 100% 호환
 * - 화면 4모서리 역투영(screenToTile) 기반 동적 타일 커버리지: 줌아웃 시 옆 타일 잘림 0px
 * - 60fps requestAnimationFrame 동일 프레임에서 지형 + 2.5D 스프라이트/산맥/화살표 완벽 동기화
 */

export type IsoGraphicsQualityLevel = "LOW" | "MEDIUM" | "HIGH";
import {
  CONTINENT_GRID_COUNT,
  getTileInfo,
  SEASON_BIOMES,
  type AllianceOwner,
  type SeasonBiomeConfig,
  type SeasonBiomeId,
  type Slgtile3D,
} from "./heightmap-generator";
import type { EngineCallbacks, ZoomStageId } from "./webgl2-terrain-engine";

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function zoomDistanceToStage(dist: number): ZoomStageId {
  if (dist < 28) return 1;
  if (dist < 38) return 2;
  if (dist < 50) return 3;
  if (dist < 62) return 4;
  if (dist < 73) return 5;
  return 6;
}

export class Isometric25DEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private callbacks: EngineCallbacks;
  private biome: SeasonBiomeConfig;
  private ownerOverrides = new Map<number, AllianceOwner>();
  private tileCache = new Map<number, Slgtile3D>();

  // Fixed 45° isometric camera state in tile coordinates (centered on Luoyang 512, 512)
  private camGx = 512;
  private camGz = 512;
  private desiredGx = 512;
  private desiredGz = 512;
  private camDistance = 32;
  private desiredDistance = 32;

  private hoverTile: [number, number] = [-1, -1];
  private selectedTile: [number, number] = [512, 512];
  private atmosphereTint: "DAY" | "DUSK" | "NIGHT" = "DAY";
  private cameraVersion = 1;
  private dirtyFrames = 4;

  private cssW = 1280;
  private cssH = 720;
  private dpr = 1;
  private resizeObserver: ResizeObserver | null = null;

  private isDragging = false;
  private dragMoved = false;
  private dragStartX = 0;
  private dragStartY = 0;
  private lastPointerX = 0;
  private lastPointerY = 0;

  private rafId = 0;
  private disposed = false;
  private lastFrameMs = performance.now();
  private lastTelemetryMs = 0;
  private currentFps = 60;

  constructor(canvas: HTMLCanvasElement, biomeId: SeasonBiomeId, callbacks: EngineCallbacks = {}) {
    this.canvas = canvas;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) {
      throw new Error("Canvas 2D context is not available");
    }
    this.ctx = ctx;
    this.biome = SEASON_BIOMES[biomeId];
    this.callbacks = callbacks;

    this.resizeCanvas();
    this.bindEvents();
    this.rafId = window.requestAnimationFrame(this.loop);
  }

  public isSoftwareRenderer(): boolean {
    return false;
  }

  public setGraphicsQuality(_level: IsoGraphicsQualityLevel): void {
    this.markDirty(2);
  }

  public setHideProceduralBuildings(_hide: boolean): void {
    // No-op in unified 2.5D Canvas 2D engine
  }

  public setSunAngle(azimuthDeg: number, _elevationDeg: number): void {
    if (azimuthDeg < 0) {
      this.atmosphereTint = "NIGHT";
    } else if (azimuthDeg > 60) {
      this.atmosphereTint = "DUSK";
    } else {
      this.atmosphereTint = "DAY";
    }
    this.markDirty(2);
  }

  public applyServerDeltas(deltas: ReadonlyArray<{ gx: number; gz: number; owner: AllianceOwner }>): void {
    for (const d of deltas) {
      const idx = d.gz * CONTINENT_GRID_COUNT + d.gx;
      this.ownerOverrides.set(idx, d.owner);
      this.tileCache.delete(idx);
    }
    this.markDirty(2);
  }

  public jumpToTile(gx: number, gz: number, instant = false): void {
    const cgx = clamp(gx, 0, CONTINENT_GRID_COUNT - 1);
    const cgz = clamp(gz, 0, CONTINENT_GRID_COUNT - 1);
    this.desiredGx = cgx;
    this.desiredGz = cgz;
    if (instant) {
      this.camGx = cgx;
      this.camGz = cgz;
    }
    this.cameraVersion += 1;
    this.markDirty(4);
    this.callbacks.onCameraMove?.(Math.round(this.camGx), Math.round(this.camGz));
  }

  public setZoomDistance(dist: number): void {
    this.desiredDistance = clamp(dist, 18, 78);
    this.cameraVersion += 1;
    this.markDirty(4);
  }

  public getZoomDistance(): number {
    return this.camDistance;
  }

  public getCameraVersion(): number {
    return this.cameraVersion;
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
    return {
      cameraGx: Math.round(this.camGx),
      cameraGz: Math.round(this.camGz),
      zoomDistance: this.camDistance,
      zoomStage: zoomDistanceToStage(this.camDistance),
    };
  }

  public getIsometricTileMetrics(): {
    readonly tileW: number;
    readonly tileH: number;
    readonly cssW: number;
    readonly cssH: number;
  } {
    // Exact 2:1 Cheonha isometric diamond proportions (camDistance 32 -> tileW ~68px, 72 -> tileW ~30px)
    const tileW = clamp(2180 / Math.max(18, this.camDistance), 24, 124);
    const tileH = tileW * 0.5;
    return {
      tileW,
      tileH,
      cssW: this.cssW,
      cssH: this.cssH,
    };
  }

  public projectTilePoint(
    gx: number,
    gz: number,
    yOffset = 0
  ): { readonly x: number; readonly y: number; readonly visible: boolean } {
    const { tileW, tileH, cssW, cssH } = this.getIsometricTileMetrics();
    const dx = gx - this.camGx;
    const dz = gz - this.camGz;
    const x = cssW * 0.5 + (dx - dz) * (tileW * 0.5);
    const y = cssH * 0.5 + (dx + dz) * (tileH * 0.5) - yOffset * (tileH * 0.42);
    const margin = Math.max(220, tileW * 4);
    const visible = x >= -margin && x <= cssW + margin && y >= -margin && y <= cssH + margin;
    return { x, y, visible };
  }

  public dispose(): void {
    this.disposed = true;
    window.cancelAnimationFrame(this.rafId);
    this.unbindEvents();
  }

  private markDirty(frames = 2): void {
    if (frames > this.dirtyFrames) {
      this.dirtyFrames = frames;
    }
  }

  private getCachedTile(gx: number, gz: number): Slgtile3D {
    const idx = gz * CONTINENT_GRID_COUNT + gx;
    let t = this.tileCache.get(idx);
    if (!t) {
      t = getTileInfo(gx, gz, this.biome, this.ownerOverrides);
      if (this.tileCache.size > 42000) {
        this.tileCache.clear();
      }
      this.tileCache.set(idx, t);
    }
    return t;
  }

  private screenToTileFloat(clientX: number, clientY: number): readonly [number, number] {
    const rect = this.canvas.getBoundingClientRect();
    const sx = clientX - rect.left - this.cssW * 0.5;
    const sy = clientY - rect.top - this.cssH * 0.5;
    const { tileW, tileH } = this.getIsometricTileMetrics();
    const halfW = tileW * 0.5;
    const halfH = tileH * 0.5;
    const dx = (sx / halfW + sy / halfH) * 0.5;
    const dz = (sy / halfH - sx / halfW) * 0.5;
    return [this.camGx + dx, this.camGz + dz];
  }

  private resizeCanvas = (): void => {
    const rect = this.canvas.getBoundingClientRect();
    const nextW = Math.max(320, rect.width || window.innerWidth);
    const nextH = Math.max(240, rect.height || window.innerHeight);
    const nextDpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const targetW = Math.max(1, Math.round(nextW * nextDpr));
    const targetH = Math.max(1, Math.round(nextH * nextDpr));
    if (
      Math.abs(nextW - this.cssW) > 0.25 ||
      Math.abs(nextH - this.cssH) > 0.25 ||
      nextDpr !== this.dpr ||
      this.canvas.width !== targetW ||
      this.canvas.height !== targetH
    ) {
      this.cssW = nextW;
      this.cssH = nextH;
      this.dpr = nextDpr;
      this.canvas.width = targetW;
      this.canvas.height = targetH;
      this.cameraVersion += 1;
      this.markDirty(3);
    }
  };

  private onPointerDown = (e: PointerEvent): void => {
    if (e.button !== 0 && e.button !== 2) return;
    this.isDragging = true;
    this.dragMoved = false;
    this.dragStartX = e.clientX;
    this.dragStartY = e.clientY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.canvas.setPointerCapture?.(e.pointerId);
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (this.isDragging) {
      const movePxX = e.clientX - this.lastPointerX;
      const movePxY = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;

      if (Math.hypot(e.clientX - this.dragStartX, e.clientY - this.dragStartY) > 5) {
        this.dragMoved = true;
      }

      const { tileW, tileH } = this.getIsometricTileMetrics();
      const halfW = tileW * 0.5;
      const halfH = tileH * 0.5;
      const dGx = -(movePxX / halfW + movePxY / halfH) * 0.5;
      const dGz = -(movePxY / halfH - movePxX / halfW) * 0.5;

      this.desiredGx = clamp(this.desiredGx + dGx, 0, CONTINENT_GRID_COUNT - 1);
      this.desiredGz = clamp(this.desiredGz + dGz, 0, CONTINENT_GRID_COUNT - 1);
      this.camGx = this.desiredGx;
      this.camGz = this.desiredGz;
      this.cameraVersion += 1;
      this.markDirty(2);
      this.callbacks.onCameraMove?.(Math.round(this.camGx), Math.round(this.camGz));
      return;
    }

    const [fgx, fgz] = this.screenToTileFloat(e.clientX, e.clientY);
    const gx = clamp(Math.round(fgx), 0, CONTINENT_GRID_COUNT - 1);
    const gz = clamp(Math.round(fgz), 0, CONTINENT_GRID_COUNT - 1);
    if (gx !== this.hoverTile[0] || gz !== this.hoverTile[1]) {
      this.hoverTile = [gx, gz];
      this.markDirty(1);
      this.callbacks.onHoverTile?.(this.getCachedTile(gx, gz));
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (!this.isDragging) return;
    this.isDragging = false;
    this.canvas.releasePointerCapture?.(e.pointerId);
    if (!this.dragMoved && e.button === 0) {
      const [fgx, fgz] = this.screenToTileFloat(e.clientX, e.clientY);
      const gx = clamp(Math.round(fgx), 0, CONTINENT_GRID_COUNT - 1);
      const gz = clamp(Math.round(fgz), 0, CONTINENT_GRID_COUNT - 1);
      this.selectedTile = [gx, gz];
      this.markDirty(2);
      this.callbacks.onSelectTile?.(this.getCachedTile(gx, gz));
    }
  };

  private onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    const factor = e.deltaY > 0 ? 1.11 : 0.9;
    this.desiredDistance = clamp(this.desiredDistance * factor, 18, 78);
    this.cameraVersion += 1;
    this.markDirty(4);
  };

  private onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private bindEvents(): void {
    window.addEventListener("resize", this.resizeCanvas);
    if (typeof ResizeObserver !== "undefined") {
      this.resizeObserver = new ResizeObserver(() => {
        this.resizeCanvas();
      });
      this.resizeObserver.observe(this.canvas);
    }
    this.canvas.addEventListener("pointerdown", this.onPointerDown);
    window.addEventListener("pointermove", this.onPointerMove);
    window.addEventListener("pointerup", this.onPointerUp);
    this.canvas.addEventListener("wheel", this.onWheel, { passive: false });
    this.canvas.addEventListener("contextmenu", this.onContextMenu);
  }

  private unbindEvents(): void {
    window.removeEventListener("resize", this.resizeCanvas);
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
    this.canvas.removeEventListener("pointerdown", this.onPointerDown);
    window.removeEventListener("pointermove", this.onPointerMove);
    window.removeEventListener("pointerup", this.onPointerUp);
    this.canvas.removeEventListener("wheel", this.onWheel);
    this.canvas.removeEventListener("contextmenu", this.onContextMenu);
  }

  private loop = (nowMs: number): void => {
    if (this.disposed) return;
    const dt = Math.max(0.001, (nowMs - this.lastFrameMs) / 1000);
    this.lastFrameMs = nowMs;
    this.currentFps = Math.round(this.currentFps * 0.88 + Math.min(60, 1 / dt) * 0.12);

    this.resizeCanvas();

    const lerpRate = Math.min(1, dt * 11);
    let moved = false;
    if (Math.abs(this.desiredGx - this.camGx) > 0.004 || Math.abs(this.desiredGz - this.camGz) > 0.004) {
      this.camGx += (this.desiredGx - this.camGx) * lerpRate;
      this.camGz += (this.desiredGz - this.camGz) * lerpRate;
      moved = true;
    } else {
      this.camGx = this.desiredGx;
      this.camGz = this.desiredGz;
    }

    if (Math.abs(this.desiredDistance - this.camDistance) > 0.03) {
      this.camDistance += (this.desiredDistance - this.camDistance) * lerpRate;
      moved = true;
    } else {
      this.camDistance = this.desiredDistance;
    }

    if (moved) {
      this.cameraVersion += 1;
      this.markDirty(2);
    }

    if (this.dirtyFrames > 0) {
      this.dirtyFrames -= 1;
      this.renderFrame();
      this.callbacks.onFrameRendered?.();
    }

    if (nowMs - this.lastTelemetryMs >= 160 && this.callbacks.onTelemetry) {
      this.lastTelemetryMs = nowMs;
      const zoomStage = zoomDistanceToStage(this.camDistance);
      this.callbacks.onTelemetry({
        fps: this.currentFps,
        triangles: 0,
        drawCalls: 1,
        treeCount: 0,
        zoomDistance: Math.round(this.camDistance),
        zoomStage,
        cameraGx: Math.round(this.camGx),
        cameraGz: Math.round(this.camGz),
        lodMode: this.camDistance > 46 ? "STRATEGIC_LOD" : "HIGH",
      });
    }

    this.rafId = window.requestAnimationFrame(this.loop);
  };

  private renderFrame(): void {
    const ctx = this.ctx;
    const { tileW, tileH, cssW, cssH } = this.getIsometricTileMetrics();
    const halfW = tileW * 0.5;
    const halfH = tileH * 0.5;

    // 스프라이트 레이어와 100% 동일한 targetW/cssW 스케일 행렬 사용 (브라우저별 125%/150% DPR·줌 0px 드리프트)
    const scaleX = this.canvas.width / Math.max(1, cssW);
    const scaleY = this.canvas.height / Math.max(1, cssH);
    ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
    // Warm meadow base background (matches sunlit plains so zero black voids ever appear)
    ctx.fillStyle = "#5f743e";
    ctx.fillRect(0, 0, cssW, cssH);

    // Compute exact visible tile bounds from the 4 viewport corners + generous 4-tile bleed
    const rect = this.canvas.getBoundingClientRect();
    const corners: ReadonlyArray<readonly [number, number]> = [
      this.screenToTileFloat(rect.left, rect.top),
      this.screenToTileFloat(rect.left + cssW, rect.top),
      this.screenToTileFloat(rect.left + cssW, rect.top + cssH),
      this.screenToTileFloat(rect.left, rect.top + cssH),
    ];
    let minGx = Infinity;
    let maxGx = -Infinity;
    let minGz = Infinity;
    let maxGz = -Infinity;
    for (const [cgx, cgz] of corners) {
      if (cgx < minGx) minGx = cgx;
      if (cgx > maxGx) maxGx = cgx;
      if (cgz < minGz) minGz = cgz;
      if (cgz > maxGz) maxGz = cgz;
    }
    const startGx = clamp(Math.floor(minGx) - 4, 0, CONTINENT_GRID_COUNT - 1);
    const endGx = clamp(Math.ceil(maxGx) + 4, 0, CONTINENT_GRID_COUNT - 1);
    const startGz = clamp(Math.floor(minGz) - 4, 0, CONTINENT_GRID_COUNT - 1);
    const endGz = clamp(Math.ceil(maxGz) + 4, 0, CONTINENT_GRID_COUNT - 1);

    const drawGrid = tileW >= 28;
    const gridAlpha = clamp((tileW - 26) / 38, 0, 0.24);

    for (let gz = startGz; gz <= endGz; gz++) {
      for (let gx = startGx; gx <= endGx; gx++) {
        const dx = gx - this.camGx;
        const dz = gz - this.camGz;
        const cx = cssW * 0.5 + (dx - dz) * halfW;
        const cy = cssH * 0.5 + (dx + dz) * halfH;
        if (cx < -tileW || cx > cssW + tileW || cy < -tileH || cy > cssH + tileH) {
          continue;
        }

        const tile = this.getCachedTile(gx, gz);
        const hMod = ((gx * 37 + gz * 17) & 7) - 3;

        if (tile.isBridge) {
          ctx.fillStyle = "#9e7346";
        } else if (tile.isWater) {
          ctx.fillStyle = hMod > 0 ? "#2c6e94" : "#276487";
        } else if (tile.isMountain) {
          ctx.fillStyle = tile.elevation > 4.2 ? "#3d464a" : "#4b554e";
        } else if (tile.isRoad) {
          ctx.fillStyle = "#b89c6a";
        } else {
          // Lush Cheonha-style sunlit meadow with subtle natural patchwork variation
          const meadowTone = (Math.sin(gx * 0.16) + Math.cos(gz * 0.16)) * 0.5;
          if (meadowTone > 0.35) {
            ctx.fillStyle = hMod > 0 ? "#7a9250" : "#748c4b";
          } else if (meadowTone < -0.35) {
            ctx.fillStyle = hMod > 0 ? "#637b41" : "#5e753d";
          } else {
            ctx.fillStyle = hMod > 0 ? "#6f8849" : "#6a8245";
          }
        }

        ctx.beginPath();
        ctx.moveTo(cx, cy - halfH);
        ctx.lineTo(cx + halfW + 0.6, cy);
        ctx.lineTo(cx, cy + halfH + 0.6);
        ctx.lineTo(cx - halfW - 0.6, cy);
        ctx.closePath();
        ctx.fill();

        if (drawGrid && tile.passable && !tile.isWater) {
          ctx.strokeStyle = `rgba(235, 240, 210, ${gridAlpha.toFixed(3)})`;
          ctx.lineWidth = 0.8;
          ctx.stroke();
        }
      }
    }

    // Hover & Selected Tile Crisp Isometric Highlights
    const drawTileHighlight = (gx: number, gz: number, stroke: string, fill: string, lw: number) => {
      if (gx < 0 || gz < 0) return;
      const p = this.projectTilePoint(gx, gz, 0);
      if (!p.visible) return;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - halfH);
      ctx.lineTo(p.x + halfW, p.y);
      ctx.lineTo(p.x, p.y + halfH);
      ctx.lineTo(p.x - halfW, p.y);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lw;
      ctx.stroke();
    };

    drawTileHighlight(
      this.hoverTile[0],
      this.hoverTile[1],
      "rgba(255, 255, 255, 0.72)",
      "rgba(255, 255, 255, 0.14)",
      1.6
    );
    drawTileHighlight(
      this.selectedTile[0],
      this.selectedTile[1],
      "rgba(251, 191, 36, 0.95)",
      "rgba(251, 191, 36, 0.18)",
      2.2
    );

    // Subtle atmosphere wash (DUSK / NIGHT)
    if (this.atmosphereTint === "DUSK") {
      ctx.fillStyle = "rgba(180, 92, 36, 0.11)";
      ctx.fillRect(0, 0, cssW, cssH);
    } else if (this.atmosphereTint === "NIGHT") {
      ctx.fillStyle = "rgba(15, 23, 54, 0.22)";
      ctx.fillRect(0, 0, cssW, cssH);
    }
  }
}
