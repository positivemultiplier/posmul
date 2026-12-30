"use client";

import { useEffect, useRef } from "react";
import type {
  AllianceRallyEntity,
  WorldBossEntity,
} from "@/domain/entities/game-models";
import { HexCoord } from "@/domain/value-objects/hex-coord";
import { slgClientApm } from "./client-apm-telemetry";
import {
  installClientErrorReporter,
  reportClientTelemetryEvent,
} from "./client-error-reporter";
import {
  beginRenderCrashGuard,
  detectHardwarePerfTier,
  loadPerfPreference,
  markRenderStable,
  PERF_CHANGE_EVENT,
  PERF_TIER_CONFIGS,
  probeClientHardwareHints,
  resolveEffectivePerfConfig,
  RuntimeFpsMonitor,
  type ClientPerfConfig,
  type ClientPerfTier,
} from "./client-perf-profile";
import { renderTopWorldOverlay } from "./hud-overlay-renderer";
import {
  MAP_ISO_Y,
  MAP_TILE_SIZE,
  resolveFocusWorldPixel,
  type WorldCameraState,
} from "./map-projection";
import { computeZoomLodState, type MapZoomTier } from "./map-zoom-lod";
import { SquareWorld2DEngine } from "./square-world-2d-engine";
import {
  clampCameraToWorldBounds,
  computeViewportTileBounds,
  computeZoomAroundScreenPoint,
  resolveWorldClickTarget,
  type AtmosphereMode,
  type GarrisonedSquadMarker,
  type SquareWorldCanvasProps,
  type ViewportTileBounds,
  type WorldRect,
  type ZoomCommand,
} from "./square-world-canvas-types";
import {
  VIS_ATMOSPHERE,
  VIS_PARTICLES,
  VIS_TILE_LEVELS,
  VisibilityBitmaskController,
} from "./visibility-bitmask";

export type {
  AtmosphereMode,
  GarrisonedSquadMarker,
  MapZoomTier,
  SquareWorldCanvasProps,
  ViewportTileBounds,
  ZoomCommand,
};

const TILE_SIZE = MAP_TILE_SIZE;
const ISO_Y = MAP_ISO_Y;
const MIN_ZOOM = 0.30;
const MAX_ZOOM = 2.1;
const INERTIA_DAMPING = 0.9;
const CAMERA_LERP = 0.16;
const VIEWPORT_THROTTLE_MS = 150;
const EMPTY_WORLD_BOSSES: ReadonlyArray<WorldBossEntity> = [];
const EMPTY_ACTIVE_RALLIES: ReadonlyArray<AllianceRallyEntity> = [];
const EMPTY_GARRISONED_SQUADS: ReadonlyArray<GarrisonedSquadMarker> = [];

interface TargetCameraState extends WorldCameraState {
  readonly lockCenterWorld?: { readonly x: number; readonly y: number };
  readonly lockAnchor?: {
    readonly worldX: number;
    readonly worldY: number;
    readonly offsetX: number;
    readonly offsetY: number;
  };
}

interface MutableCameraState {
  x: number;
  y: number;
  zoom: number;
}

function clampZoom(z: number): number {
  return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, z));
}

function clampVelocity(v: number): number {
  return Math.max(-55, Math.min(55, v));
}

function createInitialCamera(): MutableCameraState {
  const center = new HexCoord(60, 60).toPixel(TILE_SIZE);
  const zoom = 0.78;
  return { x: -center.x * zoom, y: -center.y * zoom * ISO_Y, zoom };
}

/**
 * 순수 네이티브 HTML5 2D `<canvas>` 단일 월드맵 컴포넌트 (외부 WebGL/Pixi 의존성 0)
 * - 4방향 사각 다이아몬드(2:1 등각) 천하결전 10주·9대 관문 대륙 + 전장 HUD를 단 1장의 2D 캔버스에서 60fps 렌더링
 */
export function SquareWorldCanvas(props: SquareWorldCanvasProps) {
  const {
    players,
    myPlayerId,
    focusCoord,
    zoomCommand = null,
    onSelectTile,
  } = props;

  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const worldEngineRef = useRef<SquareWorld2DEngine | null>(null);

  const cameraRef = useRef<MutableCameraState>(createInitialCamera());
  const hasAutoFocusedHomeRef = useRef<boolean>(false);
  const velocityRef = useRef<{ vx: number; vy: number }>({ vx: 0, vy: 0 });
  const targetCamRef = useRef<TargetCameraState | null>(null);
  const preStrategicZoomRef = useRef<number>(1.0);
  const lastZoomTierRef = useRef<MapZoomTier>("DEFAULT");
  const lastEmittedZoomPctRef = useRef<number>(100);
  const lastHomeProximityRef = useRef<boolean>(false);
  const myHomeLabelRectRef = useRef<WorldRect | null>(null);
  const lastBoundsEmitMsRef = useRef<number>(0);
  const lastBoundsKeyRef = useRef<string>("");
  const lastCameraCoordKeyRef = useRef<string>("");
  const dirtyRef = useRef<boolean>(true);
  const lastRenderMsRef = useRef<number>(0);

  const perfConfigRef = useRef<ClientPerfConfig>(PERF_TIER_CONFIGS.HIGH);
  const hardwareTierRef = useRef<ClientPerfTier>("HIGH");
  const recoveredFromCrashRef = useRef<boolean>(false);
  const stableFrameCountRef = useRef<number>(0);
  const fpsMonitorRef = useRef<RuntimeFpsMonitor>(new RuntimeFpsMonitor());
  const visibilityCtrlRef = useRef<VisibilityBitmaskController>(new VisibilityBitmaskController());

  const dragRef = useRef({
    active: false,
    moved: false,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    lastMoveMs: 0,
    camX: 0,
    camY: 0,
  });
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<{ active: boolean; prevDist: number }>({ active: false, prevDist: 0 });
  const hoveredCoordRef = useRef<{ readonly q: number; readonly r: number } | null>(null);

  const renderPropsRef = useRef<SquareWorldCanvasProps>(props);
  renderPropsRef.current = props;
  dirtyRef.current = true;

  // 접속 직후 내 주성(2×2 중심) 즉시 포커스
  useEffect(() => {
    if (hasAutoFocusedHomeRef.current || !myPlayerId || players.length === 0) return;
    const me = players.find((p) => p.id === myPlayerId);
    if (!me) return;
    hasAutoFocusedHomeRef.current = true;
    const p0 = new HexCoord(me.homeQ, me.homeR).toPixel(TILE_SIZE);
    const p1 = new HexCoord(me.homeQ + 1, me.homeR + 1).toPixel(TILE_SIZE);
    const cx = (p0.x + p1.x) * 0.5;
    const cy = (p0.y + p1.y) * 0.5;
    const zoom = 1.08;
    cameraRef.current = { x: -cx * zoom, y: -cy * zoom * ISO_Y, zoom };
    targetCamRef.current = null;
    dirtyRef.current = true;
  }, [myPlayerId, players]);

  // 0. 전역 클라이언트 에러·Promise 거부 자동 수집기 등록
  useEffect(() => installClientErrorReporter(), []);

  // 1. 순수 HTML5 2D 엔진 부팅 & 성능 프로파일·리사이즈 리스너
  useEffect(() => {
    const { recoveredFromCrash } = beginRenderCrashGuard();
    recoveredFromCrashRef.current = recoveredFromCrash;
    const hwTier = detectHardwarePerfTier(probeClientHardwareHints(recoveredFromCrash));
    hardwareTierRef.current = hwTier;
    perfConfigRef.current = resolveEffectivePerfConfig({
      preference: loadPerfPreference(),
      hardwareTier: hwTier,
      recoveredFromCrash,
    });
    stableFrameCountRef.current = 0;
    fpsMonitorRef.current.reset();

    const engine = new SquareWorld2DEngine();
    worldEngineRef.current = engine;
    engine.init(() => {
      dirtyRef.current = true;
    });

    const onPerfChange = () => {
      perfConfigRef.current = resolveEffectivePerfConfig({
        preference: loadPerfPreference(),
        hardwareTier: hardwareTierRef.current,
        recoveredFromCrash: recoveredFromCrashRef.current,
      });
      fpsMonitorRef.current.reset();
      dirtyRef.current = true;
    };
    window.addEventListener(PERF_CHANGE_EVENT, onPerfChange);

    const ro =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => {
            dirtyRef.current = true;
          })
        : null;
    if (ro && wrapperRef.current) ro.observe(wrapperRef.current);

    return () => {
      window.removeEventListener(PERF_CHANGE_EVENT, onPerfChange);
      ro?.disconnect();
      engine.destroy();
      worldEngineRef.current = null;
    };
  }, []);

  // 2. focusCoord 변경 시 목표 타일로 스무스 활공
  useEffect(() => {
    if (!focusCoord) return;
    const px = resolveFocusWorldPixel(focusCoord);
    const curZoom = targetCamRef.current?.zoom ?? cameraRef.current.zoom;
    const nextZoom =
      focusCoord.targetZoom !== undefined
        ? clampZoom(focusCoord.targetZoom)
        : curZoom < 0.72
          ? 1.05
          : curZoom;
    velocityRef.current = { vx: 0, vy: 0 };
    dragRef.current.active = false;
    targetCamRef.current = { x: -px.x * nextZoom, y: -px.y * nextZoom * ISO_Y, zoom: nextZoom };
    dirtyRef.current = true;
    const nextTier = computeZoomLodState(nextZoom).tier;
    const nextPct = Math.round(nextZoom * 100);
    if (lastZoomTierRef.current !== nextTier || lastEmittedZoomPctRef.current !== nextPct) {
      lastZoomTierRef.current = nextTier;
      lastEmittedZoomPctRef.current = nextPct;
      renderPropsRef.current.onZoomTierChange?.(nextTier, nextZoom);
      renderPropsRef.current.onStrategicZoomChange?.(nextZoom < 0.72);
    }
  }, [focusCoord]);

  // 3. zoomCommand 변경 시 화면 중심 고정 줌 전환
  useEffect(() => {
    if (!zoomCommand) return;
    const base = targetCamRef.current ?? cameraRef.current;
    const safeBaseZoom = Math.max(0.01, base.zoom);
    const centerWorldX = -base.x / safeBaseZoom;
    const centerWorldY = -base.y / (safeBaseZoom * ISO_Y);

    let rawZoom = base.zoom;
    if (zoomCommand.toggleStrategic) {
      if (base.zoom < 0.72) {
        rawZoom = Math.max(0.85, preStrategicZoomRef.current || 1.0);
      } else {
        preStrategicZoomRef.current = base.zoom;
        rawZoom = 0.54;
      }
    } else if (zoomCommand.targetZoom !== undefined) {
      if (zoomCommand.targetZoom < 0.72 && base.zoom >= 0.72) preStrategicZoomRef.current = base.zoom;
      rawZoom = zoomCommand.targetZoom;
    } else if (zoomCommand.delta !== undefined) {
      rawZoom = base.zoom * zoomCommand.delta;
    }

    const nextZoom = clampZoom(rawZoom);
    if (nextZoom >= 0.72) preStrategicZoomRef.current = nextZoom;
    velocityRef.current = { vx: 0, vy: 0 };
    targetCamRef.current = {
      x: -centerWorldX * nextZoom,
      y: -centerWorldY * nextZoom * ISO_Y,
      zoom: nextZoom,
      lockCenterWorld: { x: centerWorldX, y: centerWorldY },
    };
    dirtyRef.current = true;
    const nextTier = computeZoomLodState(nextZoom).tier;
    if (lastZoomTierRef.current !== nextTier) {
      lastZoomTierRef.current = nextTier;
      renderPropsRef.current.onZoomTierChange?.(nextTier, nextZoom);
    }
    renderPropsRef.current.onStrategicZoomChange?.(nextZoom < 0.72);
  }, [zoomCommand]);

  // 4. Non-passive 마우스 커서 기준 휠 줌
  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const factor = e.deltaY < 0 ? 1.13 : 0.885;
      const base = targetCamRef.current ?? cameraRef.current;
      const nextZoom = clampZoom(base.zoom * factor);
      if (nextZoom >= 0.72) preStrategicZoomRef.current = nextZoom;
      velocityRef.current = { vx: 0, vy: 0 };
      const zoomed = computeZoomAroundScreenPoint({
        baseCam: base,
        nextZoom,
        sx: e.clientX - rect.left,
        sy: e.clientY - rect.top,
        width: rect.width,
        height: rect.height,
      });
      const clamped = clampCameraToWorldBounds(zoomed, renderPropsRef.current.mapSize ?? 120);
      const wasClamped = Math.abs(clamped.x - zoomed.x) > 0.5 || Math.abs(clamped.y - zoomed.y) > 0.5;
      targetCamRef.current = {
        x: clamped.x,
        y: clamped.y,
        zoom: nextZoom,
        ...(wasClamped
          ? {}
          : {
              lockAnchor: {
                worldX: zoomed.anchorWorldX,
                worldY: zoomed.anchorWorldY,
                offsetX: zoomed.anchorOffsetX,
                offsetY: zoomed.anchorOffsetY,
              },
            }),
      };
      dirtyRef.current = true;
      const nextTier = computeZoomLodState(nextZoom).tier;
      if (lastZoomTierRef.current !== nextTier) {
        lastZoomTierRef.current = nextTier;
        renderPropsRef.current.onZoomTierChange?.(nextTier, nextZoom);
      }
      renderPropsRef.current.onStrategicZoomChange?.(nextZoom < 0.72);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  // 4-B. 데스크톱 방향키 팬 및 +/-/0 줌 키보드 내비게이션 (입력창 포커스 시 무시)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toUpperCase() ?? "";
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target?.isContentEditable) return;

      const panStep = 26;
      if (e.key === "ArrowUp" || e.key === "ArrowDown" || e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        targetCamRef.current = null;
        if (e.key === "ArrowUp") velocityRef.current.vy = clampVelocity(velocityRef.current.vy + panStep);
        if (e.key === "ArrowDown") velocityRef.current.vy = clampVelocity(velocityRef.current.vy - panStep);
        if (e.key === "ArrowLeft") velocityRef.current.vx = clampVelocity(velocityRef.current.vx + panStep);
        if (e.key === "ArrowRight") velocityRef.current.vx = clampVelocity(velocityRef.current.vx - panStep);
        dirtyRef.current = true;
        return;
      }
      if (e.key === "+" || e.key === "=" || e.key === "-" || e.key === "_" || e.key === "0") {
        const base = targetCamRef.current ?? cameraRef.current;
        const safeBaseZoom = Math.max(0.01, base.zoom);
        const centerWorldX = -base.x / safeBaseZoom;
        const centerWorldY = -base.y / (safeBaseZoom * ISO_Y);
        const nextZoom = clampZoom(
          e.key === "0" ? 1.0 : base.zoom * (e.key === "+" || e.key === "=" ? 1.2 : 0.82)
        );
        if (nextZoom >= 0.72) preStrategicZoomRef.current = nextZoom;
        velocityRef.current = { vx: 0, vy: 0 };
        targetCamRef.current = {
          x: -centerWorldX * nextZoom,
          y: -centerWorldY * nextZoom * ISO_Y,
          zoom: nextZoom,
          lockCenterWorld: { x: centerWorldX, y: centerWorldY },
        };
        dirtyRef.current = true;
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // 5. 단일 HTML5 2D Canvas 60fps 물리·렌더 루프
  useEffect(() => {
    const canvas = canvasRef.current;
    const wrapper = wrapperRef.current;
    if (!canvas || !wrapper) return;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return;

    let animId = 0;

    const tick = () => {
      const nowMs = Date.now();
      const cam = cameraRef.current;
      const drag = dragRef.current;
      let cameraMoved = false;

      const target = targetCamRef.current;
      if (target && !drag.active && !pinchRef.current.active) {
        cameraMoved = true;
        const dz = target.zoom - cam.zoom;
        cam.zoom += dz * CAMERA_LERP;
        if (target.lockAnchor) {
          cam.x = target.lockAnchor.offsetX - target.lockAnchor.worldX * cam.zoom;
          cam.y = target.lockAnchor.offsetY - target.lockAnchor.worldY * cam.zoom * ISO_Y;
          if (Math.abs(dz) < 0.002) {
            cam.zoom = target.zoom;
            cam.x = target.lockAnchor.offsetX - target.lockAnchor.worldX * cam.zoom;
            cam.y = target.lockAnchor.offsetY - target.lockAnchor.worldY * cam.zoom * ISO_Y;
            targetCamRef.current = null;
          }
        } else if (target.lockCenterWorld) {
          cam.x = -target.lockCenterWorld.x * cam.zoom;
          cam.y = -target.lockCenterWorld.y * cam.zoom * ISO_Y;
          if (Math.abs(dz) < 0.002) {
            cam.zoom = target.zoom;
            cam.x = -target.lockCenterWorld.x * cam.zoom;
            cam.y = -target.lockCenterWorld.y * cam.zoom * ISO_Y;
            targetCamRef.current = null;
          }
        } else {
          const dx = target.x - cam.x;
          const dy = target.y - cam.y;
          cam.x += dx * CAMERA_LERP;
          cam.y += dy * CAMERA_LERP;
          if (Math.abs(dx) < 0.35 && Math.abs(dy) < 0.35 && Math.abs(dz) < 0.002) {
            cam.x = target.x;
            cam.y = target.y;
            cam.zoom = target.zoom;
            targetCamRef.current = null;
          }
        }
      } else if (!drag.active && !pinchRef.current.active) {
        const vel = velocityRef.current;
        if (Math.abs(vel.vx) > 0.05 || Math.abs(vel.vy) > 0.05) {
          cameraMoved = true;
          cam.x += vel.vx;
          cam.y += vel.vy;
          vel.vx *= INERTIA_DAMPING;
          vel.vy *= INERTIA_DAMPING;
          const clamped = clampCameraToWorldBounds(cam, renderPropsRef.current.mapSize ?? 120);
          if (Math.abs(clamped.x - cam.x) > 0.5) vel.vx *= 0.2;
          if (Math.abs(clamped.y - cam.y) > 0.5) vel.vy *= 0.2;
          cam.x = clamped.x;
          cam.y = clamped.y;
          if (Math.hypot(vel.vx, vel.vy) < 0.15) {
            vel.vx = 0;
            vel.vy = 0;
          }
        }
      }
      if (cameraMoved) dirtyRef.current = true;

      const liveTier = computeZoomLodState(cam.zoom).tier;
      const liveZoomPct = Math.round(cam.zoom * 100);
      if (
        lastZoomTierRef.current !== liveTier ||
        Math.abs(lastEmittedZoomPctRef.current - liveZoomPct) >= 1
      ) {
        lastZoomTierRef.current = liveTier;
        lastEmittedZoomPctRef.current = liveZoomPct;
        renderPropsRef.current.onZoomTierChange?.(liveTier, cam.zoom);
        renderPropsRef.current.onStrategicZoomChange?.(cam.zoom < 0.72);
      }

      const latest = renderPropsRef.current;
      if (latest.onHomeProximityChange && latest.myPlayerId) {
        const meProx = latest.players.find((pl) => pl.id === latest.myPlayerId);
        if (meProx) {
          const evalCam = targetCamRef.current && !drag.active ? targetCamRef.current : cam;
          const safeZ = Math.max(0.01, evalCam.zoom);
          const homePx = resolveFocusWorldPixel({ q: meProx.homeQ, r: meProx.homeR, centerSpan2x2: true });
          const distPx = Math.hypot(-evalCam.x / safeZ - homePx.x, (-evalCam.y / (safeZ * ISO_Y) - homePx.y) * 1.5);
          const nearHomeClose = evalCam.zoom >= 1.25 && distPx <= TILE_SIZE * 3.5;
          if (lastHomeProximityRef.current !== nearHomeClose) {
            lastHomeProximityRef.current = nearHomeClose;
            latest.onHomeProximityChange(nearHomeClose);
          }
        }
      }

      const rect = wrapper.getBoundingClientRect();
      const perf = perfConfigRef.current;
      const dpr = Math.min(perf.overlayDprCap, window.devicePixelRatio || 1);
      const targetW = Math.max(1, Math.floor(rect.width * dpr));
      const targetH = Math.max(1, Math.floor(rect.height * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
        dirtyRef.current = true;
      }

      const shakeOverlay = latest.siegeBowlingOverlay;
      const isShaking = Boolean(
        shakeOverlay && shakeOverlay.shakeUntilMs > nowMs && shakeOverlay.shakeIntensity > 0
      );
      const hasFastAnim =
        isShaking ||
        drag.active ||
        latest.activeMarches.some((m) => m.status === "MARCHING") ||
        (latest.liveMarchArrows?.length ?? 0) > 0 ||
        (latest.liveClashBursts?.length ?? 0) > 0 ||
        (latest.activeTerrainTactics?.length ?? 0) > 0 ||
        (latest.extraInWorldStreaks?.length ?? 0) > 0 ||
        (latest.worldKillStreaks?.length ?? 0) > 0 ||
        Object.keys(latest.capturingTiles ?? {}).length > 0 ||
        (latest.floatingTexts?.length ?? 0) > 0;
      const hasMediumAnim = Boolean(
        latest.selectedCoord || latest.siegeBowlingOverlay || latest.firstGoalTarget || (latest.roadProjects?.length ?? 0) > 0
      );
      const elapsed = lastRenderMsRef.current > 0 ? nowMs - lastRenderMsRef.current : 1000;
      const shouldRender =
        dirtyRef.current || hasFastAnim || (hasMediumAnim && elapsed >= 350) || elapsed >= 1000;

      if (
        !shouldRender ||
        (!dirtyRef.current && perf.minFrameIntervalMs > 0 && elapsed < perf.minFrameIntervalMs)
      ) {
        animId = window.requestAnimationFrame(tick);
        return;
      }

      let renderCam: WorldCameraState = cam;
      if (isShaking && shakeOverlay) {
        const amp = shakeOverlay.shakeIntensity * Math.min(1, (shakeOverlay.shakeUntilMs - nowMs) / 360);
        renderCam = {
          x: cam.x + Math.sin(nowMs * 0.085) * amp,
          y: cam.y + Math.cos(nowMs * 0.115) * amp * 0.72,
          zoom: cam.zoom,
        };
      }

      dirtyRef.current = false;
      lastRenderMsRef.current = nowMs;

      if (stableFrameCountRef.current < 12) {
        stableFrameCountRef.current += 1;
        if (stableFrameCountRef.current === 12) {
          markRenderStable();
          slgClientApm.markPhase("interactive");
        }
      }

      const fpsTick = fpsMonitorRef.current.recordRenderedFrame(nowMs, perf.tier);
      if (fpsTick.downgradeTo && loadPerfPreference() === "AUTO") {
        perfConfigRef.current = PERF_TIER_CONFIGS[fpsTick.downgradeTo];
      }
      if (fpsTick.fps !== null) {
        slgClientApm.recordRuntimeSample({
          fps: fpsTick.fps,
          tier: perfConfigRef.current.tier,
          recoveredFromCrash: recoveredFromCrashRef.current,
          pendingSpawns: 0,
          activeSprites: latest.tiles.length,
          pooledSprites: 0,
        });
      }

      const visCtrl = visibilityCtrlRef.current;
      let lowPerfHide = 0;
      if (!perfConfigRef.current.enableParticles) lowPerfHide |= VIS_PARTICLES;
      if (!perfConfigRef.current.enableAtmosphere) lowPerfHide |= VIS_ATMOSPHERE;
      visCtrl.setReason("LOW_PERF_TIER", lowPerfHide);
      visCtrl.setReason("USER_HIDE_LEVELS", latest.showTileLevels ? 0 : VIS_TILE_LEVELS);
      visCtrl.setReason("LOD_STRATEGIC", liveTier === "STRATEGIC" ? VIS_PARTICLES : 0);
      visCtrl.setReason("LOD_WORLD_ATLAS", liveTier === "WORLD_ATLAS" ? VIS_PARTICLES | VIS_TILE_LEVELS : 0);
      const visibilityMask = visCtrl.getEffectiveMask();

      if (latest.onCameraCoordChange && rect.width > 0 && rect.height > 0) {
        const safeZoom = Math.max(0.01, cam.zoom);
        const centerHex = HexCoord.fromPixel(-cam.x / safeZoom, -cam.y / (safeZoom * ISO_Y), TILE_SIZE);
        const maxIdx = Math.max(39, (latest.mapSize ?? 120) - 1);
        const cq = Math.max(0, Math.min(maxIdx, centerHex.q));
        const cr = Math.max(0, Math.min(maxIdx, centerHex.r));
        const cKey = `${cq},${cr}`;
        if (cKey !== lastCameraCoordKeyRef.current) {
          lastCameraCoordKeyRef.current = cKey;
          latest.onCameraCoordChange(cq, cr);
        }
      }

      if (
        latest.onViewportBoundsChange &&
        rect.width > 0 &&
        rect.height > 0 &&
        nowMs - lastBoundsEmitMsRef.current >= VIEWPORT_THROTTLE_MS
      ) {
        lastBoundsEmitMsRef.current = nowMs;
        const bounds = computeViewportTileBounds(cam, rect.width, rect.height, latest.mapSize ?? 120);
        const key = `${bounds.minQ},${bounds.maxQ},${bounds.minR},${bounds.maxR}`;
        if (key !== lastBoundsKeyRef.current) {
          lastBoundsKeyRef.current = key;
          latest.onViewportBoundsChange(bounds);
        }
      }

      // 단일 2D Canvas: Pass 1(지형·강·영토·프롭·성채) → Pass 2(부대·행군·교전·명패·조명)
      // ★ 타일 색 변경 시점 동기화: 쌍검 교전(battleEndsAt 이전) 진행 중인 타일은 교전이 끝난 순간에 아군 색으로 전환
      let tilesForTerrain = latest.tiles;
      if (latest.activeMarches.length > 0) {
        const clashingOwnersByCoord = new Map<string, string>();
        for (const m of latest.activeMarches) {
          if (
            m.status === "MARCHING" &&
            (m.actionType === "RETURN" || m.actionType === "REMATCH") &&
            m.battleEndsAt
          ) {
            const bEnd = Date.parse(m.battleEndsAt);
            if (!Number.isNaN(bEnd) && nowMs < bEnd) {
              clashingOwnersByCoord.set(`${m.originQ},${m.originR}`, m.playerId);
            }
          }
        }
        if (clashingOwnersByCoord.size > 0) {
          tilesForTerrain = latest.tiles.map((t) => {
            const clashingPid = clashingOwnersByCoord.get(`${t.q},${t.r}`);
            if (clashingPid && t.ownerPlayerId === clashingPid && !t.cityId) {
              return { ...t, ownerPlayerId: null, ownerAllianceId: null };
            }
            return t;
          });
        }
      }

      const frameStartMs = typeof performance !== "undefined" ? performance.now() : nowMs;
      try {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        worldEngineRef.current?.render({
        ctx,
        width: rect.width,
        height: rect.height,
        camera: renderCam,
        world: {
          tiles: tilesForTerrain,
          cities: latest.cities,
          players: latest.players,
          myPlayerId: latest.myPlayerId,
          showSupplyRange: latest.showSupplyRange,
          activeRelocationPlot: latest.activeRelocationPlot
            ? { q: latest.activeRelocationPlot.q, r: latest.activeRelocationPlot.r }
            : null,
        },
        perfConfig: perfConfigRef.current,
        deltaMs: elapsed,
      });

      renderTopWorldOverlay({
        ctx,
        width: rect.width,
        height: rect.height,
        camera: renderCam,
        tiles: latest.tiles,
        cities: latest.cities,
        players: latest.players,
        myPlayerId: latest.myPlayerId,
        activeMarches: latest.activeMarches,
        worldBosses: latest.worldBosses ?? EMPTY_WORLD_BOSSES,
        activeRallies: latest.activeRallies ?? EMPTY_ACTIVE_RALLIES,
        garrisonedSquads: latest.garrisonedSquads ?? EMPTY_GARRISONED_SQUADS,
        squadTroopById: latest.squadTroopById,
        squadSlotById: latest.squadSlotById,
        cosmeticsLoadout: latest.cosmeticsLoadout ?? null,
        marchRoleById: latest.marchRoleById,
        liveMarchArrows: latest.liveMarchArrows,
        liveClashBursts: latest.liveClashBursts,
        extraInWorldStreaks: latest.extraInWorldStreaks,
        worldKillStreaks: latest.worldKillStreaks,
        roadProjects: latest.roadProjects,
        capturingTiles: latest.capturingTiles,
        floatingTexts: latest.floatingTexts,
        siegeBowlingOverlay: latest.siegeBowlingOverlay,
        previewRoadSteps: latest.previewRoadSteps,
        selectedCoord: latest.selectedCoord,
        hoveredCoord: hoveredCoordRef.current,
        mapSize: latest.mapSize ?? 120,
        highlightedTileKeys: latest.highlightedTileKeys,
        showTileLevels: latest.showTileLevels,
        atmosphere: latest.atmosphere ?? "DAY",
        seasonDay: latest.seasonDay ?? 1,
        castleExtraLevels: latest.castleExtraLevels ?? null,
        activeRelocationPlot: latest.activeRelocationPlot ?? null,
        worldSiegeCamps: latest.worldSiegeCamps,
        activeTerrainTactics: latest.activeTerrainTactics,
        onRecordMyHomeLabelRect: (r) => {
          myHomeLabelRectRef.current = r;
        },
        firstGoalTarget: latest.firstGoalTarget ?? null,
        visibilityMask,
        skipClear: true,
        nowMs,
      });
      } catch (err) {
        reportClientTelemetryEvent({
          kind: "CANVAS_RENDER_ERROR",
          message: err instanceof Error ? err.message : String(err),
          stack: err instanceof Error ? err.stack : undefined,
          zoom: renderCam.zoom,
          tier: liveTier,
          visibleTiles: latest.tiles.length,
        });
      }

      const frameMs = (typeof performance !== "undefined" ? performance.now() : Date.now()) - frameStartMs;
      if (frameMs >= 250) {
        reportClientTelemetryEvent({
          kind: "FRAME_FREEZE",
          message: `World map frame stall (${Math.round(frameMs)}ms at ${liveTier})`,
          frameMs,
          zoom: renderCam.zoom,
          tier: liveTier,
          visibleTiles: latest.tiles.length,
        });
      }

      animId = window.requestAnimationFrame(tick);
    };

    animId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(animId);
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    targetCamRef.current = null;
    velocityRef.current = { vx: 0, vy: 0 };
    if (hoveredCoordRef.current !== null) {
      hoveredCoordRef.current = null;
      dirtyRef.current = true;
    }
    if (activePointersRef.current.size >= 2) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[1]!.x - pts[0]!.x, pts[1]!.y - pts[0]!.y);
      pinchRef.current = { active: true, prevDist: Math.max(10, dist) };
      dragRef.current.active = false;
      dragRef.current.moved = true;
      return;
    }
    const cam = cameraRef.current;
    dragRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      lastMoveMs: performance.now(),
      camX: cam.x,
      camY: cam.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }
    // 2핑거 핀치 줌 처리 (터치 디바이스)
    if (pinchRef.current.active && activePointersRef.current.size >= 2 && wrapperRef.current) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.max(10, Math.hypot(pts[1]!.x - pts[0]!.x, pts[1]!.y - pts[0]!.y));
      const factor = dist / Math.max(10, pinchRef.current.prevDist);
      pinchRef.current.prevDist = dist;
      if (Math.abs(factor - 1) > 0.002) {
        const rect = wrapperRef.current.getBoundingClientRect();
        const midSx = (pts[0]!.x + pts[1]!.x) * 0.5 - rect.left;
        const midSy = (pts[0]!.y + pts[1]!.y) * 0.5 - rect.top;
        const nextZoom = clampZoom(cameraRef.current.zoom * factor);
        if (nextZoom >= 0.72) preStrategicZoomRef.current = nextZoom;
        const zoomed = computeZoomAroundScreenPoint({
          baseCam: cameraRef.current,
          nextZoom,
          sx: midSx,
          sy: midSy,
          width: rect.width,
          height: rect.height,
        });
        const clamped = clampCameraToWorldBounds(zoomed, renderPropsRef.current.mapSize ?? 120);
        cameraRef.current.x = clamped.x;
        cameraRef.current.y = clamped.y;
        cameraRef.current.zoom = nextZoom;
        dirtyRef.current = true;
      }
      return;
    }
    const drag = dragRef.current;
    if (!drag.active) {
      // 데스크톱 마우스 호버 타일 미리보기
      if (e.pointerType === "mouse" && wrapperRef.current) {
        const rect = wrapperRef.current.getBoundingClientRect();
        const latest = renderPropsRef.current;
        const nextHover = resolveWorldClickTarget({
          sx: e.clientX - rect.left,
          sy: e.clientY - rect.top,
          width: rect.width,
          height: rect.height,
          cam: cameraRef.current,
          myPlayerId: latest.myPlayerId,
          players: latest.players,
          cities: latest.cities,
          activeRelocationPlot: latest.activeRelocationPlot,
          myHomeLabelRect: myHomeLabelRectRef.current,
          mapSize: latest.mapSize ?? 120,
        });
        const prev = hoveredCoordRef.current;
        if (prev?.q !== nextHover?.q || prev?.r !== nextHover?.r) {
          hoveredCoordRef.current = nextHover;
          dirtyRef.current = true;
        }
      }
      return;
    }
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    const dragDist = Math.hypot(dx, dy);
    if (dragDist > 5) {
      if (!drag.moved && dragDist > 16) {
        renderPropsRef.current.onMapDragStart?.();
      }
      drag.moved = true;
    }
    const stepX = e.clientX - drag.lastX;
    const stepY = e.clientY - drag.lastY;
    drag.lastX = e.clientX;
    drag.lastY = e.clientY;
    drag.lastMoveMs = performance.now();
    const clamped = clampCameraToWorldBounds(
      { x: drag.camX + dx, y: drag.camY + dy, zoom: cameraRef.current.zoom },
      renderPropsRef.current.mapSize ?? 120
    );
    cameraRef.current.x = clamped.x;
    cameraRef.current.y = clamped.y;
    dirtyRef.current = true;
    velocityRef.current.vx = clampVelocity(velocityRef.current.vx * 0.35 + stepX * 0.65);
    velocityRef.current.vy = clampVelocity(velocityRef.current.vy * 0.35 + stepY * 0.65);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    activePointersRef.current.delete(e.pointerId);
    if (pinchRef.current.active) {
      if (activePointersRef.current.size < 2) {
        pinchRef.current.active = false;
        pinchRef.current.prevDist = 0;
      }
      dragRef.current.active = false;
      velocityRef.current = { vx: 0, vy: 0 };
      return;
    }
    const drag = dragRef.current;
    const wasMoved = drag.moved;
    const idleMs = performance.now() - drag.lastMoveMs;
    drag.active = false;
    if (!wasMoved || idleMs > 90) velocityRef.current = { vx: 0, vy: 0 };
    if (!wasMoved && wrapperRef.current) {
      const rect = wrapperRef.current.getBoundingClientRect();
      const latest = renderPropsRef.current;
      const target = resolveWorldClickTarget({
        sx: e.clientX - rect.left,
        sy: e.clientY - rect.top,
        width: rect.width,
        height: rect.height,
        cam: cameraRef.current,
        myPlayerId: latest.myPlayerId,
        players: latest.players,
        cities: latest.cities,
        activeRelocationPlot: latest.activeRelocationPlot,
        myHomeLabelRect: myHomeLabelRectRef.current,
        mapSize: latest.mapSize ?? 120,
      });
      if (target) onSelectTile(target.q, target.r);
    }
  };

  const handlePointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size < 2) {
      pinchRef.current.active = false;
      pinchRef.current.prevDist = 0;
    }
    dragRef.current.active = false;
    velocityRef.current = { vx: 0, vy: 0 };
  };

  const handlePointerLeave = () => {
    if (hoveredCoordRef.current !== null) {
      hoveredCoordRef.current = null;
      dirtyRef.current = true;
    }
  };

  return (
    <div
      ref={wrapperRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onPointerLeave={handlePointerLeave}
      className="relative h-full w-full touch-none cursor-grab active:cursor-grabbing select-none overflow-hidden bg-[#162019]"
    >
      <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 h-full w-full" />
    </div>
  );
}
