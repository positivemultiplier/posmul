"use client";

import { useEffect, useRef, useState } from "react";
import type {
  AllianceRallyEntity,
  CityEntity,
  HexTileEntity,
  MarchEntity,
  PlayerEntity,
  SharedRoadProjectEntity,
  TileCaptureProgressEntity,
  WorldBossEntity,
  WorldFloatingTextEvent,
  WorldKillStreakEntity,
} from "@/domain/entities/game-models";
import type { AiBattlefieldRole } from "@/domain/services/ai-ambient-battlefield.service";
import type { CastleExtraLevels } from "@/domain/services/castle-buildings-policy";
import {
  findOccupyingCity,
  findOccupyingHomeCastle,
  findOccupyingRelocationPlot,
} from "@/domain/services/map-footprint-policy";
import { HexCoord } from "@/domain/value-objects/hex-coord";
import type { TroopType } from "@/domain/value-objects/troop-type";
import type { GarrisonedSquadMarker } from "./garrison-rematch-overlay";
import { renderTopWorldOverlay } from "./hud-overlay-renderer";
import { computeZoomLodState, type MapZoomTier } from "./map-zoom-lod";
import type { InWorldKillStreakEvent } from "./inworld-killstreak-vfx";
import type { LiveClashBurstEvent, LiveMarchArrowEvent } from "./live-battle-march-overlay";
import type { RelocationPlotCanvasMarker } from "./relocation-plot-overlay";
import type { SiegeBowlingOverlayData } from "./siege-bowling-vfx-overlay";
import { MAP_HEX_SIZE, MAP_ISO_Y, resolveFocusWorldPixel } from "./map-projection";
import { PixiWorldEngine, type WorldCameraState } from "./pixi-world-engine";
import type { AtmosphereMode } from "./world-atmosphere-overlay";
import {
  beginRenderCrashGuard,
  detectHardwarePerfTier,
  loadPerfPreference,
  markRenderStable,
  PERF_CHANGE_EVENT,
  PERF_TIER_CONFIGS,
  probeClientHardwareHints,
  recordWebGlContextLost,
  resolveEffectivePerfConfig,
  RuntimeFpsMonitor,
  type ClientPerfConfig,
  type ClientPerfTier,
} from "./client-perf-profile";
import {
  VIS_ATMOSPHERE,
  VIS_PARTICLES,
  VIS_TILE_LEVELS,
  VisibilityBitmaskController,
} from "./visibility-bitmask";
import { slgClientApm } from "./client-apm-telemetry";

export type { AtmosphereMode, GarrisonedSquadMarker, MapZoomTier };

const HEX_SIZE = MAP_HEX_SIZE;
const ISO_Y = MAP_ISO_Y;
const MIN_ZOOM = 0.30;
const MAX_ZOOM = 2.1;
const INERTIA_DAMPING = 0.9;
const CAMERA_LERP = 0.16;
const VIEWPORT_THROTTLE_MS = 150;
const EMPTY_WORLD_BOSSES: ReadonlyArray<WorldBossEntity> = [];
const EMPTY_ACTIVE_RALLIES: ReadonlyArray<AllianceRallyEntity> = [];
const EMPTY_GARRISONED_SQUADS: ReadonlyArray<GarrisonedSquadMarker> = [];

export interface ViewportTileBounds {
  readonly minQ: number;
  readonly maxQ: number;
  readonly minR: number;
  readonly maxR: number;
}

export interface ZoomCommand {
  readonly targetZoom?: number;
  readonly delta?: number;
  readonly toggleStrategic?: boolean;
  readonly nonce: number;
}

interface TargetCameraState extends WorldCameraState {
  readonly lockCenterWorld?: { readonly x: number; readonly y: number };
}

interface MutableCameraState {
  x: number;
  y: number;
  zoom: number;
}

interface HexMapCanvasProps {
  readonly tiles: ReadonlyArray<HexTileEntity>;
  readonly cities: ReadonlyArray<CityEntity>;
  readonly players: ReadonlyArray<PlayerEntity>;
  readonly myPlayerId: string | null;
  readonly activeMarches: ReadonlyArray<MarchEntity>;
  readonly worldBosses?: ReadonlyArray<WorldBossEntity>;
  readonly activeRallies?: ReadonlyArray<AllianceRallyEntity>;
  readonly garrisonedSquads?: ReadonlyArray<GarrisonedSquadMarker>;
  readonly squadTroopById?: ReadonlyMap<string, TroopType>;
  readonly marchRoleById?: ReadonlyMap<string, AiBattlefieldRole>;
  readonly liveMarchArrows?: ReadonlyArray<LiveMarchArrowEvent>;
  readonly liveClashBursts?: ReadonlyArray<LiveClashBurstEvent>;
  readonly extraInWorldStreaks?: ReadonlyArray<InWorldKillStreakEvent>;
  readonly worldKillStreaks?: ReadonlyArray<WorldKillStreakEntity>;
  readonly roadProjects?: ReadonlyArray<SharedRoadProjectEntity>;
  readonly capturingTiles?: Readonly<Record<string, TileCaptureProgressEntity>>;
  readonly floatingTexts?: ReadonlyArray<WorldFloatingTextEvent>;
  readonly siegeBowlingOverlay?: SiegeBowlingOverlayData | null;
  readonly previewRoadSteps?: ReadonlyArray<{ readonly q: number; readonly r: number }>;
  readonly selectedCoord: { readonly q: number; readonly r: number } | null;
  readonly focusCoord: {
    readonly q: number;
    readonly r: number;
    /** #1: 2×2 주성 정중앙 이동 시 정수 (homeQ, homeR)에서 안전하게 중앙 픽셀 계산 */
    readonly centerSpan2x2?: boolean;
    readonly targetZoom?: number;
    readonly nonce: number;
  } | null;
  readonly highlightedTileKeys: ReadonlySet<string>;
  readonly showTileLevels: boolean;
  readonly showSupplyRange: boolean;
  readonly atmosphere?: AtmosphereMode;
  readonly seasonDay?: 1 | 2 | 3;
  readonly castleExtraLevels?: Partial<CastleExtraLevels> | null;
  readonly firstGoalTarget?: {
    readonly q: number;
    readonly r: number;
    readonly label: string;
    readonly subLabel: string;
  } | null;
  readonly activeRelocationPlot?: RelocationPlotCanvasMarker | null;
  readonly zoomCommand?: ZoomCommand | null;
  readonly mapSize?: number;
  readonly onSelectTile: (q: number, r: number) => void;
  readonly onCameraCoordChange?: (q: number, r: number) => void;
  readonly onViewportBoundsChange?: (bounds: ViewportTileBounds) => void;
  readonly onStrategicZoomChange?: (isStrategic: boolean) => void;
  readonly onZoomTierChange?: (tier: MapZoomTier, zoom: number) => void;
  /** #2 귀환 버튼 흐름 단일 고정: 카메라가 내 주성 근접 줌 범위(≤3.5타일 & ≥125%)에 있는지 실시간 통지 */
  readonly onHomeProximityChange?: (atHomeCloseView: boolean) => void;
}

function clampZoom(z: number): number {
  return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, z));
}

function clampVelocity(v: number): number {
  return Math.max(-55, Math.min(55, v));
}

function createInitialCamera(): MutableCameraState {
  // 120×120 3라인 산맥 맵: 미드 라인 중앙(낙양 버프성 60,60) + 0.78x 조망으로 산맥 벽·회랑·샛길 즉시 노출
  const center = new HexCoord(60, 60).toPixel(HEX_SIZE);
  const zoom = 0.78;
  return { x: -center.x * zoom, y: -center.y * zoom * ISO_Y, zoom };
}

/**
 * 월드맵 2.0 시네마틱 엔진
 * - PixiJS v8 WebGL (Layer 1~4: 연속 대지·페더링 오브젝트·병합 국경선·멀티타일 성채)
 * - Pass 5 Retina 2D 오버레이 (명패·보스·집결·화염/먼지 파티클·전략 줌아웃 고지도·주간/황혼/야전 라이팅)
 * - Ref 기반 60fps 물리 카메라 (관성 감쇠 0.90 · 스무스 활공 lerp 0.16 · 150ms 뷰포트 스로틀)
 */
export function HexMapCanvas({
  tiles,
  cities,
  players,
  myPlayerId,
  activeMarches,
  worldBosses = EMPTY_WORLD_BOSSES,
  activeRallies = EMPTY_ACTIVE_RALLIES,
  garrisonedSquads = EMPTY_GARRISONED_SQUADS,
  squadTroopById,
  marchRoleById,
  liveMarchArrows,
  liveClashBursts,
  extraInWorldStreaks,
  worldKillStreaks,
  roadProjects,
  capturingTiles,
  floatingTexts,
  siegeBowlingOverlay,
  previewRoadSteps,
  selectedCoord,
  focusCoord,
  highlightedTileKeys,
  showTileLevels,
  showSupplyRange,
  atmosphere = "DAY",
  seasonDay = 1,
  castleExtraLevels = null,
  firstGoalTarget = null,
  activeRelocationPlot = null,
  zoomCommand = null,
  mapSize = 120,
  onSelectTile,
  onCameraCoordChange,
  onViewportBoundsChange,
  onStrategicZoomChange,
  onZoomTierChange,
  onHomeProximityChange,
}: HexMapCanvasProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const pixiHostRef = useRef<HTMLDivElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<PixiWorldEngine | null>(null);
  const [engineReady, setEngineReady] = useState(false);

  // Ref 기반 60fps 물리 카메라 상태 (React state 과다 리렌더 원천 제거)
  const cameraRef = useRef<MutableCameraState>(createInitialCamera());
  const hasAutoFocusedHomeRef = useRef<boolean>(false);
  const velocityRef = useRef<{ vx: number; vy: number }>({ vx: 0, vy: 0 });
  const targetCamRef = useRef<TargetCameraState | null>(null);
  const preStrategicZoomRef = useRef<number>(1.0);
  const lastZoomTierRef = useRef<MapZoomTier>("DEFAULT");
  const lastEmittedZoomPctRef = useRef<number>(100);
  const lastHomeProximityRef = useRef<boolean>(false);

  // 접속 직후 내 주성(2×2 중심) 즉시 포커스 — "내 주성이 어디 있지?" 해소
  useEffect(() => {
    if (hasAutoFocusedHomeRef.current || !myPlayerId || players.length === 0) return;
    const me = players.find((p) => p.id === myPlayerId);
    if (!me) return;
    hasAutoFocusedHomeRef.current = true;
    const p0 = new HexCoord(me.homeQ, me.homeR).toPixel(HEX_SIZE);
    const p1 = new HexCoord(me.homeQ + 1, me.homeR + 1).toPixel(HEX_SIZE);
    const cx = (p0.x + p1.x) * 0.5;
    const cy = (p0.y + p1.y) * 0.5;
    const zoom = 1.08;
    cameraRef.current = { x: -cx * zoom, y: -cy * zoom * ISO_Y, zoom };
    targetCamRef.current = null;
    dirtyRef.current = true;
  }, [myPlayerId, players]);
  const myHomeLabelRectRef = useRef<{
    readonly x: number;
    readonly y: number;
    readonly w: number;
    readonly h: number;
  } | null>(null);
  const lastBoundsEmitMsRef = useRef<number>(0);
  const lastBoundsKeyRef = useRef<string>("");
  const lastCameraCoordKeyRef = useRef<string>("");
  // 성능 최적화: PixiJS + 2D 오버레이 이중 60fps 루프를 dirty-flag 단일 루프로 통합
  const dirtyRef = useRef<boolean>(true);
  const lastRenderMsRef = useRef<number>(0);
  // AAA 클라이언트 P0: 크래시가드 · 동적 30fps 안전 폴백 · 비트마스크 가시성 · FPS APM 워치독
  const perfConfigRef = useRef<ClientPerfConfig>(PERF_TIER_CONFIGS.HIGH);
  const hardwareTierRef = useRef<ClientPerfTier>("HIGH");
  const recoveredFromCrashRef = useRef<boolean>(false);
  const stableFrameCountRef = useRef<number>(0);
  const fpsMonitorRef = useRef<RuntimeFpsMonitor>(new RuntimeFpsMonitor());
  const visibilityCtrlRef = useRef<VisibilityBitmaskController>(new VisibilityBitmaskController());

  const dragRef = useRef<{
    active: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    lastMoveMs: number;
    camX: number;
    camY: number;
  }>({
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

  // 최신 렌더 프롭을 ref로 동기화해 60fps RAF 루프 끊김 방지
  const renderPropsRef = useRef({
    tiles,
    cities,
    players,
    myPlayerId,
    activeMarches,
    worldBosses,
    activeRallies,
    garrisonedSquads,
    squadTroopById,
    marchRoleById,
    liveMarchArrows,
    liveClashBursts,
    extraInWorldStreaks,
    worldKillStreaks,
    roadProjects,
    capturingTiles,
    floatingTexts,
    siegeBowlingOverlay,
    previewRoadSteps,
    selectedCoord,
    highlightedTileKeys,
    showTileLevels,
    atmosphere,
    seasonDay,
    castleExtraLevels,
    firstGoalTarget,
    activeRelocationPlot,
    mapSize,
    onCameraCoordChange,
    onViewportBoundsChange,
    onStrategicZoomChange,
    onZoomTierChange,
    onHomeProximityChange,
  });
  renderPropsRef.current = {
    tiles,
    cities,
    players,
    myPlayerId,
    activeMarches,
    worldBosses,
    activeRallies,
    garrisonedSquads,
    squadTroopById,
    marchRoleById,
    liveMarchArrows,
    liveClashBursts,
    extraInWorldStreaks,
    worldKillStreaks,
    roadProjects,
    capturingTiles,
    floatingTexts,
    siegeBowlingOverlay,
    previewRoadSteps,
    selectedCoord,
    highlightedTileKeys,
    showTileLevels,
    atmosphere,
    seasonDay,
    castleExtraLevels,
    firstGoalTarget,
    activeRelocationPlot,
    mapSize,
    onCameraCoordChange,
    onViewportBoundsChange,
    onStrategicZoomChange,
    onZoomTierChange,
    onHomeProximityChange,
  };
  dirtyRef.current = true;

  // 1. PixiJS v8 WebGL 엔진 마운트 (render_crash_guard + GPU 자동 프로파일링 + 핫스왑 리스너)
  useEffect(() => {
    const host = pixiHostRef.current;
    if (!host) return;
    const { recoveredFromCrash } = beginRenderCrashGuard();
    recoveredFromCrashRef.current = recoveredFromCrash;
    const hwHints = probeClientHardwareHints(recoveredFromCrash);
    const hwTier = detectHardwarePerfTier(hwHints);
    hardwareTierRef.current = hwTier;
    const pref = loadPerfPreference();
    const initialPerf = resolveEffectivePerfConfig({
      preference: pref,
      hardwareTier: hwTier,
      recoveredFromCrash,
    });
    perfConfigRef.current = initialPerf;
    stableFrameCountRef.current = 0;
    fpsMonitorRef.current.reset();

    const engine = new PixiWorldEngine();
    engineRef.current = engine;
    let mounted = true;

    void engine
      .init(host, {
        perfConfig: initialPerf,
        onContextLost: () => {
          recordWebGlContextLost();
          perfConfigRef.current = PERF_TIER_CONFIGS.SAFE_LOW;
          engine.applyPerfConfig(PERF_TIER_CONFIGS.SAFE_LOW);
          dirtyRef.current = true;
        },
      })
      .then(() => {
        if (mounted && engine.isReady()) {
          const rect = wrapperRef.current?.getBoundingClientRect();
          if (rect && rect.width > 0 && rect.height > 0) {
            engine.syncCamera(cameraRef.current, rect.width, rect.height);
          }
          dirtyRef.current = true;
          setEngineReady(true);
        }
      });

    const onPerfChange = () => {
      const nextPref = loadPerfPreference();
      const nextPerf = resolveEffectivePerfConfig({
        preference: nextPref,
        hardwareTier: hardwareTierRef.current,
        recoveredFromCrash: recoveredFromCrashRef.current,
      });
      perfConfigRef.current = nextPerf;
      fpsMonitorRef.current.reset();
      engine.applyPerfConfig(nextPerf);
      dirtyRef.current = true;
    };
    window.addEventListener(PERF_CHANGE_EVENT, onPerfChange);

    // #3 호스트 컨테이너 크기 변경(초기 레이아웃 확정 등) 시 WebGL 뷰포트 즉시 재동기화
    const ro =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver((entries) => {
            const r = entries[0]?.contentRect;
            if (r && r.width > 0 && r.height > 0 && engine.isReady()) {
              engine.syncCamera(cameraRef.current, r.width, r.height);
              dirtyRef.current = true;
            }
          })
        : null;
    if (ro && wrapperRef.current) ro.observe(wrapperRef.current);

    return () => {
      mounted = false;
      window.removeEventListener(PERF_CHANGE_EVENT, onPerfChange);
      ro?.disconnect();
      setEngineReady(false);
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  // 2. 월드 데이터 변경 시 WebGL 정적/준정적 4개 레이어 리빌드
  useEffect(() => {
    if (!engineReady || !engineRef.current) return;
    engineRef.current.rebuildWorld({
      tiles,
      cities,
      players,
      myPlayerId,
      showSupplyRange,
      activeRelocationPlot: activeRelocationPlot ? { q: activeRelocationPlot.q, r: activeRelocationPlot.r } : null,
    });
    dirtyRef.current = true;
  }, [engineReady, tiles, cities, players, myPlayerId, showSupplyRange, activeRelocationPlot]);

  // 3. focusCoord 변경 시 목표 타일을 화면 정중앙으로 확실히 이동 (#1 소수점 예외 원천 차단 + 근접 줌 적용!)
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
    targetCamRef.current = {
      x: -px.x * nextZoom,
      y: -px.y * nextZoom * ISO_Y,
      zoom: nextZoom,
    };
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

  // 4. zoomCommand 변경 시 전략 줌 토글(직전 배율 기억·복귀) + 화면 중심 월드 좌표 100% 고정 유지!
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
      if (zoomCommand.targetZoom < 0.72 && base.zoom >= 0.72) {
        preStrategicZoomRef.current = base.zoom;
      }
      rawZoom = zoomCommand.targetZoom;
    } else if (zoomCommand.delta !== undefined) {
      rawZoom = base.zoom * zoomCommand.delta;
    }

    const nextZoom = clampZoom(rawZoom);
    if (nextZoom >= 0.72) {
      preStrategicZoomRef.current = nextZoom;
    }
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

  // 5. Non-passive 휠 이벤트 리스너 (줌을 바꿔도 보던 화면 중심 100% 유지 + 4단계 티어 동기화)
  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      const base = targetCamRef.current ?? cameraRef.current;
      const safeBaseZoom = Math.max(0.01, base.zoom);
      const centerWorldX = -base.x / safeBaseZoom;
      const centerWorldY = -base.y / (safeBaseZoom * ISO_Y);
      const nextZoom = clampZoom(base.zoom * factor);
      if (nextZoom >= 0.72) {
        preStrategicZoomRef.current = nextZoom;
      }
      velocityRef.current = { vx: 0, vy: 0 };
      targetCamRef.current = {
        x: -centerWorldX * nextZoom,
        y: -centerWorldY * nextZoom * ISO_Y,
        zoom: nextZoom,
        lockCenterWorld: { x: centerWorldX, y: centerWorldY },
      };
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

  // 6. 60fps Ref 기반 카메라 물리(관성·활공) + GPU 동기화 + Pass 5 오버레이 + 150ms 뷰포트 스로틀
  useEffect(() => {
    const canvas = overlayCanvasRef.current;
    const wrapper = wrapperRef.current;
    if (!canvas || !wrapper) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animId = 0;

    const tick = () => {
      const nowMs = Date.now();
      const cam = cameraRef.current;
      const drag = dragRef.current;

      // (A) 목표 카메라 스무스 활공/줌 보간 (줌 전환 시 lockCenterWorld로 매 프레임 화면 중심 드리프트 0px 보장!)
      let cameraMoved = false;
      const target = targetCamRef.current;
      if (target && !drag.active) {
        cameraMoved = true;
        const dz = target.zoom - cam.zoom;
        cam.zoom += dz * CAMERA_LERP;
        if (target.lockCenterWorld) {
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
      } else if (!drag.active) {
        // (B) 포인터 업 이후 드래그 관성 감쇠 (0.90)
        const vel = velocityRef.current;
        if (Math.abs(vel.vx) > 0.05 || Math.abs(vel.vy) > 0.05) {
          cameraMoved = true;
          cam.x += vel.vx;
          cam.y += vel.vy;
          vel.vx *= INERTIA_DAMPING;
          vel.vy *= INERTIA_DAMPING;
          if (Math.hypot(vel.vx, vel.vy) < 0.15) {
            vel.vx = 0;
            vel.vy = 0;
          }
        }
      }

      if (cameraMoved) {
        dirtyRef.current = true;
      }

      // C-8 · #3: 좌표 이동·휠 줌·버튼 줌 어느 경로로 변해도 현재 실제 cam.zoom(%)과 줌 단계 표시 UI를 실시간 일치!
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

      // #2 귀환 버튼 흐름 단일 고정: 실제 카메라(이동 중에는 목표 카메라)가 주성 근접 줌(≤3.5타일 & ≥125%)인지 판정!
      const latestForProx = renderPropsRef.current;
      if (latestForProx.onHomeProximityChange && latestForProx.myPlayerId) {
        const meProx = latestForProx.players.find((pl) => pl.id === latestForProx.myPlayerId);
        if (meProx) {
          const evalCam = targetCamRef.current && !drag.active ? targetCamRef.current : cam;
          const safeZ = Math.max(0.01, evalCam.zoom);
          const camWorldX = -evalCam.x / safeZ;
          const camWorldY = -evalCam.y / (safeZ * ISO_Y);
          const homePx = resolveFocusWorldPixel({
            q: meProx.homeQ,
            r: meProx.homeR,
            centerSpan2x2: true,
          });
          const distPx = Math.hypot(camWorldX - homePx.x, (camWorldY - homePx.y) * 1.5);
          const nearHomeClose = evalCam.zoom >= 1.25 && distPx <= HEX_SIZE * 3.5;
          if (lastHomeProximityRef.current !== nearHomeClose) {
            lastHomeProximityRef.current = nearHomeClose;
            latestForProx.onHomeProximityChange(nearHomeClose);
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

      const latest = renderPropsRef.current;

      // 타격 임팩트 마이크로 카메라 쉐이크 (Pixi WebGL + 2D 오버레이 동기화!)
      const shakeOverlay = latest.siegeBowlingOverlay;
      const isShaking = Boolean(
        shakeOverlay && shakeOverlay.shakeUntilMs > nowMs && shakeOverlay.shakeIntensity > 0
      );
      const hasPendingSpawns = engineRef.current?.hasPendingSpawns() ?? false;
      const hasFastAnim =
        hasPendingSpawns ||
        isShaking ||
        drag.active ||
        latest.activeMarches.some((m) => m.status === "MARCHING") ||
        (latest.liveMarchArrows?.length ?? 0) > 0 ||
        (latest.liveClashBursts?.length ?? 0) > 0 ||
        (latest.extraInWorldStreaks?.length ?? 0) > 0 ||
        (latest.worldKillStreaks?.length ?? 0) > 0 ||
        Object.keys(latest.capturingTiles ?? {}).length > 0 ||
        (latest.floatingTexts?.length ?? 0) > 0;
      const hasMediumAnim = Boolean(
        latest.siegeBowlingOverlay || latest.firstGoalTarget || (latest.roadProjects?.length ?? 0) > 0
      );
      const elapsedSinceLastRender =
        lastRenderMsRef.current > 0 ? nowMs - lastRenderMsRef.current : 1000;
      const shouldRender =
        dirtyRef.current ||
        hasFastAnim ||
        (hasMediumAnim && elapsedSinceLastRender >= 200) ||
        elapsedSinceLastRender >= 1000;

      // SAFE_LOW 30fps 프레임 캡 (저사양 기기 발열·배터리 절감)
      if (
        !shouldRender ||
        (!dirtyRef.current &&
          perf.minFrameIntervalMs > 0 &&
          elapsedSinceLastRender < perf.minFrameIntervalMs)
      ) {
        animId = window.requestAnimationFrame(tick);
        return;
      }

      let renderCam: WorldCameraState = cam;
      if (isShaking && shakeOverlay) {
        const remainRatio = Math.min(1, (shakeOverlay.shakeUntilMs - nowMs) / 360);
        const amp = shakeOverlay.shakeIntensity * remainRatio;
        renderCam = {
          x: cam.x + Math.sin(nowMs * 0.085) * amp,
          y: cam.y + Math.cos(nowMs * 0.115) * amp * 0.72,
          zoom: cam.zoom,
        };
      }

      engineRef.current?.syncCamera(renderCam, rect.width, rect.height);
      engineRef.current?.stepAndRender(elapsedSinceLastRender);
      dirtyRef.current = false;
      lastRenderMsRef.current = nowMs;

      // 안정 12프레임 도달 시 크래시 가드 해제 + LOADING→IN_GAME 동적 버짓 전환(4ms) + 부팅 완료 APM 마킹
      if (stableFrameCountRef.current < 12) {
        stableFrameCountRef.current += 1;
        if (stableFrameCountRef.current === 12) {
          markRenderStable();
          engineRef.current?.setLoadingPhase("IN_GAME");
          slgClientApm.markPhase("interactive");
        }
      }

      // 런타임 FPS APM 워치독 (AUTO 모드에서 3초 연속 <22fps 시 자동 1단계 하향)
      const fpsTick = fpsMonitorRef.current.recordRenderedFrame(nowMs, perf.tier);
      if (fpsTick.downgradeTo && loadPerfPreference() === "AUTO") {
        const nextPerf = PERF_TIER_CONFIGS[fpsTick.downgradeTo];
        perfConfigRef.current = nextPerf;
        engineRef.current?.applyPerfConfig(nextPerf);
      }
      if (fpsTick.fps !== null) {
        const poolStats = engineRef.current?.getPoolStats() ?? { active: 0, pooled: 0 };
        slgClientApm.recordRuntimeSample({
          fps: fpsTick.fps,
          tier: perfConfigRef.current.tier,
          recoveredFromCrash: recoveredFromCrashRef.current,
          pendingSpawns: engineRef.current?.hasPendingSpawns() ? 1 : 0,
          activeSprites: poolStats.active,
          pooledSprites: poolStats.pooled,
        });
      }

      // 비트마스크 기반 레이어 가시성 계산 (저사양 안전 모드 · 전략 줌 · 유저 토글 충돌 제로)
      const visCtrl = visibilityCtrlRef.current;
      let lowPerfHide = 0;
      if (!perfConfigRef.current.enableParticles) lowPerfHide |= VIS_PARTICLES;
      if (!perfConfigRef.current.enableAtmosphere) lowPerfHide |= VIS_ATMOSPHERE;
      visCtrl.setReason("LOW_PERF_TIER", lowPerfHide);
      visCtrl.setReason("USER_HIDE_LEVELS", latest.showTileLevels ? 0 : VIS_TILE_LEVELS);
      visCtrl.setReason("LOD_STRATEGIC", liveTier === "STRATEGIC" ? VIS_PARTICLES : 0);
      visCtrl.setReason(
        "LOD_WORLD_ATLAS",
        liveTier === "WORLD_ATLAS" ? VIS_PARTICLES | VIS_TILE_LEVELS : 0
      );
      const visibilityMask = visCtrl.getEffectiveMask();

      // (C-0) 실시간 카메라 정중앙 타일 좌표(q, r) 동기화 — 미니맵 시야 박스·귀환 나침반·지역 배지 단일 출처
      if (latest.onCameraCoordChange && rect.width > 0 && rect.height > 0) {
        const safeZoom = Math.max(0.01, cam.zoom);
        const centerWx = -cam.x / safeZoom;
        const centerWy = -cam.y / (safeZoom * ISO_Y);
        const centerHex = HexCoord.fromPixel(centerWx, centerWy, HEX_SIZE);
        const maxIdx = Math.max(39, (latest.mapSize ?? 120) - 1);
        const cq = Math.max(0, Math.min(maxIdx, centerHex.q));
        const cr = Math.max(0, Math.min(maxIdx, centerHex.r));
        const cKey = `${cq},${cr}`;
        if (cKey !== lastCameraCoordKeyRef.current) {
          lastCameraCoordKeyRef.current = cKey;
          latest.onCameraCoordChange(cq, cr);
        }
      }

      // (C) 32×32 AOI 청크 스트리밍 & 미니맵용 현재 화면 뷰포트 4코너 정확한 타일 좌표 계산 통지 (150ms 스로틀)
      if (
        latest.onViewportBoundsChange &&
        rect.width > 0 &&
        rect.height > 0 &&
        nowMs - lastBoundsEmitMsRef.current >= VIEWPORT_THROTTLE_MS
      ) {
        lastBoundsEmitMsRef.current = nowMs;
        const wx1 = (-rect.width / 2 - cam.x) / cam.zoom;
        const wx2 = (rect.width / 2 - cam.x) / cam.zoom;
        const wy1 = (-rect.height / 2 - cam.y) / (cam.zoom * ISO_Y);
        const wy2 = (rect.height / 2 - cam.y) / (cam.zoom * ISO_Y);
        const corners = [
          HexCoord.fromPixel(wx1, wy1, HEX_SIZE),
          HexCoord.fromPixel(wx2, wy1, HEX_SIZE),
          HexCoord.fromPixel(wx1, wy2, HEX_SIZE),
          HexCoord.fromPixel(wx2, wy2, HEX_SIZE),
        ];
        const maxIdx = Math.max(39, (latest.mapSize ?? 120) - 1);
        const qs = corners.map((c) => c.q);
        const rs = corners.map((c) => c.r);
        const bounds: ViewportTileBounds = {
          minQ: Math.max(0, Math.min(...qs)),
          maxQ: Math.min(maxIdx, Math.max(...qs)),
          minR: Math.max(0, Math.min(...rs)),
          maxR: Math.min(maxIdx, Math.max(...rs)),
        };
        const key = `${bounds.minQ},${bounds.maxQ},${bounds.minR},${bounds.maxR}`;
        if (key !== lastBoundsKeyRef.current) {
          lastBoundsKeyRef.current = key;
          latest.onViewportBoundsChange(bounds);
        }
      }

      // (D) Pass 5 Retina 2D 최상단 오버레이 렌더
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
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
        worldBosses: latest.worldBosses,
        activeRallies: latest.activeRallies,
        garrisonedSquads: latest.garrisonedSquads,
        squadTroopById: latest.squadTroopById,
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
        highlightedTileKeys: latest.highlightedTileKeys,
        showTileLevels: latest.showTileLevels,
        atmosphere: latest.atmosphere,
        seasonDay: latest.seasonDay,
        castleExtraLevels: latest.castleExtraLevels,
        activeRelocationPlot: latest.activeRelocationPlot,
        onRecordMyHomeLabelRect: (r) => {
          myHomeLabelRectRef.current = r;
        },
        firstGoalTarget: latest.firstGoalTarget,
        visibilityMask,
        nowMs,
      });

      animId = window.requestAnimationFrame(tick);
    };

    animId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(animId);
  }, [engineReady]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    targetCamRef.current = null;
    velocityRef.current = { vx: 0, vy: 0 };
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
    const drag = dragRef.current;
    if (!drag.active) return;

    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (Math.hypot(dx, dy) > 5) drag.moved = true;

    const stepX = e.clientX - drag.lastX;
    const stepY = e.clientY - drag.lastY;
    drag.lastX = e.clientX;
    drag.lastY = e.clientY;
    drag.lastMoveMs = performance.now();

    const cam = cameraRef.current;
    cam.x = drag.camX + dx;
    cam.y = drag.camY + dy;
    dirtyRef.current = true;

    // EMA 속도 스무딩으로 포인터 업 시 자연스러운 관성 미끄러짐 구현
    const vel = velocityRef.current;
    vel.vx = clampVelocity(vel.vx * 0.35 + stepX * 0.65);
    vel.vy = clampVelocity(vel.vy * 0.35 + stepY * 0.65);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    const wasMoved = drag.moved;
    const idleMs = performance.now() - drag.lastMoveMs;
    drag.active = false;

    // 손을 떼기 직전 90ms 이상 정지해 있었다면 불필요한 미끄러짐 방지
    if (!wasMoved || idleMs > 90) {
      velocityRef.current = { vx: 0, vy: 0 };
    }

    if (!wasMoved && wrapperRef.current) {
      const cam = cameraRef.current;
      const rect = wrapperRef.current.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const worldX = (sx - rect.width / 2 - cam.x) / cam.zoom;
      const worldY = (sy - rect.height / 2 - cam.y) / (cam.zoom * ISO_Y);

      // #5 내 주성 이름표·본체 클릭 판정 최우선: 이름표를 눌러도 아래 철광맥이 아니라 내 주성 패널이 열리게 스냅!
      // 0.00px 정밀 그리드 히트테스트: 클릭 좌표를 먼저 사각 다이아몬드 타일 (q, r)로 역투영한 뒤 점유 규격(5×5 / 3×3 / 2×2) 기준으로 판정
      const coord = HexCoord.fromPixel(worldX, worldY, HEX_SIZE);
      const latestMyId = renderPropsRef.current.myPlayerId;
      const latestPlayers = renderPropsRef.current.players;
      const latestPlot = renderPropsRef.current.activeRelocationPlot;
      const latestCities = renderPropsRef.current.cities;

      // 1) 내 주성 이름표 직접 클릭 또는 2×2 주성 영지 내부 클릭
      if (latestMyId) {
        const me = latestPlayers.find((p) => p.id === latestMyId);
        if (me) {
          const hitRect = myHomeLabelRectRef.current;
          const inHomeLabel =
            hitRect !== null &&
            worldX >= hitRect.x &&
            worldX <= hitRect.x + hitRect.w &&
            worldY >= hitRect.y &&
            worldY <= hitRect.y + hitRect.h;
          if (inHomeLabel) {
            onSelectTile(me.homeQ, me.homeR);
            return;
          }
        }
      }
      const hitHome = findOccupyingHomeCastle(coord.q, coord.r, latestPlayers);
      if (hitHome) {
        onSelectTile(hitHome.homeQ, hitHome.homeR);
        return;
      }

      // 2) 2×2 주성 이전 부지 4칸 중 어느 칸을 눌러도 부지 원점으로 스냅
      const hitPlot = findOccupyingRelocationPlot(coord.q, coord.r, latestPlot);
      if (hitPlot) {
        onSelectTile(hitPlot.q, hitPlot.r);
        return;
      }

      // 3) 5×5 / 3×3 NPC 성채 점유 타일 내부 클릭 시 성채 중심으로 정확히 스냅
      const hitCity = findOccupyingCity(coord.q, coord.r, latestCities);
      if (hitCity) {
        onSelectTile(hitCity.centerQ, hitCity.centerR);
        return;
      }

      const effectiveMapSize = renderPropsRef.current.mapSize ?? 120;
      if (coord.isInsideMap(effectiveMapSize)) {
        onSelectTile(coord.q, coord.r);
      }
    }
  };

  const handlePointerCancel = () => {
    dragRef.current.active = false;
    velocityRef.current = { vx: 0, vy: 0 };
  };

  return (
    <div
      ref={wrapperRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      className="relative h-full w-full touch-none cursor-grab active:cursor-grabbing select-none overflow-hidden bg-[#162019]"
    >
      {/* Layer 1~4: PixiJS v8 WebGL 가속 캔버스 */}
      <div ref={pixiHostRef} className="pointer-events-none absolute inset-0 h-full w-full" />
      {/* Layer 5: 최상단 Retina 2D 오버레이 (명패·보스·집결·전장 파티클·전략 고지도·시네마틱 라이팅) */}
      <canvas
        ref={overlayCanvasRef}
        className="pointer-events-none absolute inset-0 h-full w-full"
      />
    </div>
  );
}
