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
import type { ActiveTerrainTacticState } from "@/domain/services/battlefield-terrain-tactics";
import type { CastleExtraLevels } from "@/domain/services/castle-buildings-policy";
import type { PlayerCosmeticsLoadout } from "@/domain/services/cosmetics-catalog";
import type { WorldSiegeCampState } from "@/domain/services/npc-city-siege-camp.service";
import {
  findOccupyingCity,
  findOccupyingHomeCastle,
  findOccupyingRelocationPlot,
} from "@/domain/services/map-footprint-policy";
import { HexCoord } from "@/domain/value-objects/hex-coord";
import type { TroopType } from "@/domain/value-objects/troop-type";
import type { GarrisonedSquadMarker } from "./garrison-rematch-overlay";
import type { InWorldKillStreakEvent } from "./inworld-killstreak-vfx";
import type { LiveClashBurstEvent, LiveMarchArrowEvent } from "./live-battle-march-overlay";
import { MAP_ISO_Y, MAP_TILE_SIZE, type WorldCameraState } from "./map-projection";
import type { MapZoomTier } from "./map-zoom-lod";
import type { RelocationPlotCanvasMarker } from "./relocation-plot-overlay";
import type { SiegeBowlingOverlayData } from "./siege-bowling-vfx-overlay";
import type { AtmosphereMode } from "./world-atmosphere-overlay";

export type { AtmosphereMode, GarrisonedSquadMarker, MapZoomTier };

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

export interface SquareWorldCanvasProps {
  readonly tiles: ReadonlyArray<HexTileEntity>;
  readonly cities: ReadonlyArray<CityEntity>;
  readonly players: ReadonlyArray<PlayerEntity>;
  readonly myPlayerId: string | null;
  readonly activeMarches: ReadonlyArray<MarchEntity>;
  readonly worldBosses?: ReadonlyArray<WorldBossEntity>;
  readonly activeRallies?: ReadonlyArray<AllianceRallyEntity>;
  readonly garrisonedSquads?: ReadonlyArray<GarrisonedSquadMarker>;
  readonly squadTroopById?: ReadonlyMap<string, TroopType>;
  readonly squadSlotById?: ReadonlyMap<string, number>;
  readonly cosmeticsLoadout?: PlayerCosmeticsLoadout | null;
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
  readonly worldSiegeCamps?: ReadonlyArray<WorldSiegeCampState>;
  readonly activeTerrainTactics?: ReadonlyArray<ActiveTerrainTacticState>;
  readonly zoomCommand?: ZoomCommand | null;
  readonly mapSize?: number;
  readonly onSelectTile: (q: number, r: number) => void;
  readonly onMapDragStart?: () => void;
  readonly onCameraCoordChange?: (q: number, r: number) => void;
  readonly onViewportBoundsChange?: (bounds: ViewportTileBounds) => void;
  readonly onStrategicZoomChange?: (isStrategic: boolean) => void;
  readonly onZoomTierChange?: (tier: MapZoomTier, zoom: number) => void;
  readonly onHomeProximityChange?: (atHomeCloseView: boolean) => void;
}

export interface WorldRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** 현재 화면 4코너 역투영으로 뷰포트 타일 범위 계산 */
export function computeViewportTileBounds(
  cam: WorldCameraState,
  width: number,
  height: number,
  mapSize: number
): ViewportTileBounds {
  const wx1 = (-width / 2 - cam.x) / cam.zoom;
  const wx2 = (width / 2 - cam.x) / cam.zoom;
  const wy1 = (-height / 2 - cam.y) / (cam.zoom * MAP_ISO_Y);
  const wy2 = (height / 2 - cam.y) / (cam.zoom * MAP_ISO_Y);
  const corners = [
    HexCoord.fromPixel(wx1, wy1, MAP_TILE_SIZE),
    HexCoord.fromPixel(wx2, wy1, MAP_TILE_SIZE),
    HexCoord.fromPixel(wx1, wy2, MAP_TILE_SIZE),
    HexCoord.fromPixel(wx2, wy2, MAP_TILE_SIZE),
  ];
  const maxIdx = Math.max(39, mapSize - 1);
  const qs = corners.map((c) => c.q);
  const rs = corners.map((c) => c.r);
  return {
    minQ: Math.max(0, Math.min(...qs)),
    maxQ: Math.min(maxIdx, Math.max(...qs)),
    minR: Math.max(0, Math.min(...rs)),
    maxR: Math.min(maxIdx, Math.max(...rs)),
  };
}

/** 클릭 픽셀 → 주성(2×2) / 이전부지(2×2) / 성채(5×5·3×3) / 일반 타일 정밀 히트테스트 */
export function resolveWorldClickTarget(params: {
  readonly sx: number;
  readonly sy: number;
  readonly width: number;
  readonly height: number;
  readonly cam: WorldCameraState;
  readonly myPlayerId: string | null;
  readonly players: ReadonlyArray<PlayerEntity>;
  readonly cities: ReadonlyArray<CityEntity>;
  readonly activeRelocationPlot?: RelocationPlotCanvasMarker | null;
  readonly myHomeLabelRect: WorldRect | null;
  readonly mapSize: number;
}): { readonly q: number; readonly r: number } | null {
  const {
    sx,
    sy,
    width,
    height,
    cam,
    myPlayerId,
    players,
    cities,
    activeRelocationPlot,
    myHomeLabelRect,
    mapSize,
  } = params;
  const worldX = (sx - width / 2 - cam.x) / cam.zoom;
  const worldY = (sy - height / 2 - cam.y) / (cam.zoom * MAP_ISO_Y);
  const coord = HexCoord.fromPixel(worldX, worldY, MAP_TILE_SIZE);

  if (myPlayerId && myHomeLabelRect) {
    const me = players.find((p) => p.id === myPlayerId);
    if (
      me &&
      worldX >= myHomeLabelRect.x &&
      worldX <= myHomeLabelRect.x + myHomeLabelRect.w &&
      worldY >= myHomeLabelRect.y &&
      worldY <= myHomeLabelRect.y + myHomeLabelRect.h
    ) {
      return { q: me.homeQ, r: me.homeR };
    }
  }
  const hitHome = findOccupyingHomeCastle(coord.q, coord.r, players);
  if (hitHome) return { q: hitHome.homeQ, r: hitHome.homeR };

  const hitPlot = findOccupyingRelocationPlot(coord.q, coord.r, activeRelocationPlot);
  if (hitPlot) return { q: hitPlot.q, r: hitPlot.r };

  const hitCity = findOccupyingCity(coord.q, coord.r, cities);
  if (hitCity) return { q: hitCity.centerQ, r: hitCity.centerR };

  return coord.isInsideMap(mapSize) ? { q: coord.q, r: coord.r } : null;
}

/**
 * 2:1 등각 사각 다이아몬드 대륙 경계 내로 카메라 좌표를 부드럽게 제한
 * - 대륙 바깥 무한 공백으로 화면이 이탈해 길을 잃는 현상 방지
 */
export function clampCameraToWorldBounds(
  cam: WorldCameraState,
  mapSize = 120
): WorldCameraState {
  const safeZoom = Math.max(0.05, cam.zoom);
  const maxIdx = Math.max(1, mapSize - 1);
  const halfSpanX = maxIdx * MAP_TILE_SIZE;
  const centerY = maxIdx * MAP_TILE_SIZE * 0.5;
  const margin = MAP_TILE_SIZE * 2.5;

  let worldX = -cam.x / safeZoom;
  let worldY = -cam.y / (safeZoom * MAP_ISO_Y);

  // 사각 대륙의 다이아몬드 영역(|wx| / halfSpanX + |wy - centerY| / centerY <= 1)에 여유 margin 부여
  const dx = worldX;
  const dy = worldY - centerY;
  const normX = Math.abs(dx) / (halfSpanX + margin);
  const normY = Math.abs(dy) / (centerY + margin * 0.5);
  const diamondDist = normX + normY;
  if (diamondDist > 1) {
    const scale = 1 / diamondDist;
    worldX = dx * scale;
    worldY = centerY + dy * scale;
  }

  return {
    x: -worldX * safeZoom,
    y: -worldY * safeZoom * MAP_ISO_Y,
    zoom: cam.zoom,
  };
}

/**
 * 화면 상 특정 포인터(마우스 커서 또는 2핑거 핀치 중심) 아래의 월드 좌표를 고정한 채 줌 배율 변경
 */
export function computeZoomAroundScreenPoint(params: {
  readonly baseCam: WorldCameraState;
  readonly nextZoom: number;
  readonly sx: number;
  readonly sy: number;
  readonly width: number;
  readonly height: number;
}): {
  readonly x: number;
  readonly y: number;
  readonly zoom: number;
  readonly anchorWorldX: number;
  readonly anchorWorldY: number;
  readonly anchorOffsetX: number;
  readonly anchorOffsetY: number;
} {
  const { baseCam, nextZoom, sx, sy, width, height } = params;
  const safeBaseZoom = Math.max(0.01, baseCam.zoom);
  const offsetX = sx - width / 2;
  const offsetY = sy - height / 2;
  const anchorWorldX = (offsetX - baseCam.x) / safeBaseZoom;
  const anchorWorldY = (offsetY - baseCam.y) / (safeBaseZoom * MAP_ISO_Y);
  return {
    x: offsetX - anchorWorldX * nextZoom,
    y: offsetY - anchorWorldY * nextZoom * MAP_ISO_Y,
    zoom: nextZoom,
    anchorWorldX,
    anchorWorldY,
    anchorOffsetX: offsetX,
    anchorOffsetY: offsetY,
  };
}
