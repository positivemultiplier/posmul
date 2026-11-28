"use client";

import { useEffect, useRef, useState } from "react";
import type {
  AllianceRallyEntity,
  CityEntity,
  HexTileEntity,
  MarchEntity,
  PlayerEntity,
  WorldBossEntity,
} from "@/domain/entities/game-models";
import { HexCoord } from "@/domain/value-objects/hex-coord";
import { renderTopWorldOverlay } from "./hud-overlay-renderer";
import { PixiWorldEngine, type WorldCameraState } from "./pixi-world-engine";

const HEX_SIZE = 34;
const ISO_Y = 0.86;
const EMPTY_WORLD_BOSSES: ReadonlyArray<WorldBossEntity> = [];
const EMPTY_ACTIVE_RALLIES: ReadonlyArray<AllianceRallyEntity> = [];

export interface ViewportTileBounds {
  readonly minQ: number;
  readonly maxQ: number;
  readonly minR: number;
  readonly maxR: number;
}

interface HexMapCanvasProps {
  readonly tiles: ReadonlyArray<HexTileEntity>;
  readonly cities: ReadonlyArray<CityEntity>;
  readonly players: ReadonlyArray<PlayerEntity>;
  readonly myPlayerId: string | null;
  readonly activeMarches: ReadonlyArray<MarchEntity>;
  readonly worldBosses?: ReadonlyArray<WorldBossEntity>;
  readonly activeRallies?: ReadonlyArray<AllianceRallyEntity>;
  readonly selectedCoord: { readonly q: number; readonly r: number } | null;
  readonly focusCoord: { readonly q: number; readonly r: number; readonly nonce: number } | null;
  readonly highlightedTileKeys: ReadonlySet<string>;
  readonly showTileLevels: boolean;
  readonly showSupplyRange: boolean;
  readonly onSelectTile: (q: number, r: number) => void;
  readonly onViewportBoundsChange?: (bounds: ViewportTileBounds) => void;
}

/**
 * PixiJS v8 WebGL (Layer 1~4: 연속 대지·페더링 오브젝트·병합 국경선·멀티타일 성채)
 * + Pass 5 Retina 2D 오버레이 (최상단 명패·레벨·검색 핑·맵 보스·연맹 집결·3단계 왕복 행군·교전)
 */
export function HexMapCanvas({
  tiles,
  cities,
  players,
  myPlayerId,
  activeMarches,
  worldBosses = EMPTY_WORLD_BOSSES,
  activeRallies = EMPTY_ACTIVE_RALLIES,
  selectedCoord,
  focusCoord,
  highlightedTileKeys,
  showTileLevels,
  showSupplyRange,
  onSelectTile,
  onViewportBoundsChange,
}: HexMapCanvasProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const pixiHostRef = useRef<HTMLDivElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<PixiWorldEngine | null>(null);
  const [engineReady, setEngineReady] = useState(false);

  const [camera, setCamera] = useState<WorldCameraState>(() => {
    const center = new HexCoord(20, 20).toPixel(HEX_SIZE);
    return { x: -center.x, y: -center.y * ISO_Y, zoom: 1.0 };
  });

  const dragRef = useRef<{
    active: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    camX: number;
    camY: number;
  }>({ active: false, moved: false, startX: 0, startY: 0, camX: 0, camY: 0 });

  // 1. PixiJS v8 WebGL 엔진 마운트
  useEffect(() => {
    const host = pixiHostRef.current;
    if (!host) return;
    const engine = new PixiWorldEngine();
    engineRef.current = engine;
    let mounted = true;

    void engine.init(host).then(() => {
      if (mounted && engine.isReady()) {
        setEngineReady(true);
      }
    });

    return () => {
      mounted = false;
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
    });
  }, [engineReady, tiles, cities, players, myPlayerId, showSupplyRange]);

  // 3. 카메라 포커스 점프
  useEffect(() => {
    if (!focusCoord) return;
    const px = new HexCoord(focusCoord.q, focusCoord.r).toPixel(HEX_SIZE);
    setCamera((prev) => ({
      ...prev,
      x: -px.x * prev.zoom,
      y: -px.y * prev.zoom * ISO_Y,
    }));
  }, [focusCoord]);

  // 4. Non-passive 휠 이벤트 리스너 (콘솔 passive preventDefault 에러 0건!)
  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      setCamera((prev) => {
        const nextZoom = Math.max(0.45, Math.min(2.1, prev.zoom * factor));
        const ratio = nextZoom / prev.zoom;
        return {
          x: prev.x * ratio,
          y: prev.y * ratio,
          zoom: nextZoom,
        };
      });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  // 5. 미니맵용 현재 화면 뷰포트 좌표 계산 통지
  useEffect(() => {
    if (!onViewportBoundsChange || !wrapperRef.current) return;
    const rect = wrapperRef.current.getBoundingClientRect();
    const wx1 = (-rect.width / 2 - camera.x) / camera.zoom;
    const wx2 = (rect.width / 2 - camera.x) / camera.zoom;
    const wy1 = (-rect.height / 2 - camera.y) / (camera.zoom * ISO_Y);
    const wy2 = (rect.height / 2 - camera.y) / (camera.zoom * ISO_Y);
    const c1 = HexCoord.fromPixel(wx1, wy1, HEX_SIZE);
    const c2 = HexCoord.fromPixel(wx2, wy2, HEX_SIZE);
    onViewportBoundsChange({
      minQ: Math.max(0, Math.min(c1.q, c2.q)),
      maxQ: Math.min(40, Math.max(c1.q, c2.q)),
      minR: Math.max(0, Math.min(c1.r, c2.r)),
      maxR: Math.min(40, Math.max(c1.r, c2.r)),
    });
  }, [camera, onViewportBoundsChange]);

  // 6. 60fps GPU 카메라 동기화 + Pass 5 최상단 오버레이 렌더 루프
  useEffect(() => {
    const canvas = overlayCanvasRef.current;
    const wrapper = wrapperRef.current;
    if (!canvas || !wrapper) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animId = 0;

    const tick = () => {
      const rect = wrapper.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const targetW = Math.max(1, Math.floor(rect.width * dpr));
      const targetH = Math.max(1, Math.floor(rect.height * dpr));

      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      engineRef.current?.syncCamera(camera, rect.width, rect.height);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderTopWorldOverlay({
        ctx,
        width: rect.width,
        height: rect.height,
        camera,
        tiles,
        cities,
        players,
        myPlayerId,
        activeMarches,
        worldBosses,
        activeRallies,
        selectedCoord,
        highlightedTileKeys,
        showTileLevels,
        nowMs: Date.now(),
      });

      animId = window.requestAnimationFrame(tick);
    };

    animId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(animId);
  }, [
    engineReady,
    camera,
    tiles,
    cities,
    players,
    myPlayerId,
    activeMarches,
    worldBosses,
    activeRallies,
    selectedCoord,
    highlightedTileKeys,
    showTileLevels,
  ]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      camX: camera.x,
      camY: camera.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.hypot(dx, dy) > 5) dragRef.current.moved = true;
    setCamera((prev) => ({
      ...prev,
      x: dragRef.current.camX + dx,
      y: dragRef.current.camY + dy,
    }));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const wasMoved = dragRef.current.moved;
    dragRef.current.active = false;
    if (!wasMoved && wrapperRef.current) {
      const rect = wrapperRef.current.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const worldX = (sx - rect.width / 2 - camera.x) / camera.zoom;
      const worldY = (sy - rect.height / 2 - camera.y) / (camera.zoom * ISO_Y);
      const coord = HexCoord.fromPixel(worldX, worldY, HEX_SIZE);
      if (coord.isInsideMap(40)) {
        onSelectTile(coord.q, coord.r);
      }
    }
  };

  return (
    <div
      ref={wrapperRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      className="relative h-full w-full touch-none cursor-grab active:cursor-grabbing select-none overflow-hidden bg-[#162019]"
    >
      {/* Layer 1~4: PixiJS v8 WebGL 가속 캔버스 */}
      <div ref={pixiHostRef} className="pointer-events-none absolute inset-0 h-full w-full" />
      {/* Layer 5: 최상단 Retina 2D 오버레이 (명패·레벨·검색핑·왕복행군·교전) */}
      <canvas
        ref={overlayCanvasRef}
        className="pointer-events-none absolute inset-0 h-full w-full"
      />
    </div>
  );
}
