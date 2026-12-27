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
import { classifyChokepointTile } from "@/domain/services/strategic-terrain-policy";
import type { AiBattlefieldRole } from "@/domain/services/ai-ambient-battlefield.service";
import type { TroopType } from "@/domain/value-objects/troop-type";
import { getCheonhaS1Gates } from "@/domain/services/cheonha-s1-world.service";
import {
  buildReservedStructureFootprintKeys,
  doesMainCastleOverlapAnyCity,
  findOccupyingCity,
  findOccupyingHomeCastle,
  findOccupyingRelocationPlot,
  getCityFootprintSize,
} from "@/domain/services/map-footprint-policy";
import {
  getCastleBuildingLevel,
  type CastleExtraLevels,
} from "@/domain/services/castle-buildings-policy";
import { HexCoord, SQUARE_DIRECTIONS } from "@/domain/value-objects/hex-coord";
import {
  LOW_PROFILE_ANCHOR_Y,
  LOW_PROFILE_FILL_RATIO,
  MUSE_PROP_ANCHOR_Y,
  MUSE_SQUARE_ASSETS,
} from "../assets/muse-square-assets";
import { drawAllianceRallyMarkers, drawWorldBossMarkers } from "./boss-rally-overlay";
import { drawWorldCityLabels } from "./city-label-overlay";
import {
  drawGarrisonedSquadMarkers,
  drawRematchStandbyMarker,
  getSquadUnitSprite,
  type GarrisonedSquadMarker,
} from "./garrison-rematch-overlay";
import { drawTileBattleClash } from "./tile-battle-clash-overlay";
import {
  drawInWorldKillStreaksV2,
  type InWorldKillStreakEvent,
} from "./inworld-killstreak-vfx";
import {
  LABEL_PRIORITY,
  LabelCollisionRegistry,
  resolveMapLabelLod,
} from "./label-layout";
import { computeZoomLodState } from "./map-zoom-lod";
import {
  drawAnimatedMarchArrowPath,
  drawLiveBattleMarchEvents,
  type LiveClashBurstEvent,
  type LiveMarchArrowEvent,
} from "./live-battle-march-overlay";
import { drawMacroCityRegionColors, drawRoadsAndPreviewPath } from "./macro-region-and-road-overlay";
import {
  drawRelocationPlotOverlay,
  type RelocationPlotCanvasMarker,
} from "./relocation-plot-overlay";
import {
  drawSiegeAndBowlingOverlay,
  type SiegeBowlingOverlayData,
} from "./siege-bowling-vfx-overlay";
import {
  DIR_TO_SQUARE_EDGE,
  getHexVertices,
  MAP_HEX_SIZE,
  MAP_ISO_Y,
  type WorldCameraState,
} from "./map-projection";
import { getTerritoryStyle } from "./territory-palette";
import { drawAtmosphereLighting, drawBattlefieldParticles, drawStrategicMacroOverlay, type AtmosphereMode } from "./world-atmosphere-overlay";
import { VIS_ALL, VIS_ATMOSPHERE, VIS_PARTICLES } from "./visibility-bitmask";

const HEX_SIZE = MAP_HEX_SIZE;
const ISO_Y = MAP_ISO_Y;
const EMPTY_WORLD_BOSSES: ReadonlyArray<WorldBossEntity> = [];
const EMPTY_ACTIVE_RALLIES: ReadonlyArray<AllianceRallyEntity> = [];
const EMPTY_GARRISONED_SQUADS: ReadonlyArray<GarrisonedSquadMarker> = [];
const EMPTY_LIVE_ARROWS: ReadonlyArray<LiveMarchArrowEvent> = [];
const EMPTY_LIVE_CLASHES: ReadonlyArray<LiveClashBurstEvent> = [];
const EMPTY_INWORLD_STREAKS: ReadonlyArray<InWorldKillStreakEvent> = [];


const portraitCache = new Map<string, HTMLImageElement | "LOADING" | "ERROR">();

function getCachedPortrait(url: string | null | undefined): HTMLImageElement | null {
  if (!url || typeof window === "undefined") return null;
  const cached = portraitCache.get(url);
  if (cached instanceof HTMLImageElement) return cached;
  if (cached === "LOADING" || cached === "ERROR") return null;
  portraitCache.set(url, "LOADING");
  const img = new Image();
  img.onload = () => portraitCache.set(url, img);
  img.onerror = () => portraitCache.set(url, "ERROR");
  img.src = url;
  return null;
}

/** #1 내 주성 건물 스프라이트 (2D 캔버스 직접 렌더링 — v1.6.1 저상형 1:1 비율 적용) */
function getCachedHomeCastleSprite(hallLevel?: number): HTMLImageElement | null {
  const primaryUrl =
    (hallLevel ?? 1) >= 6
      ? MUSE_SQUARE_ASSETS.mainCastleElite
      : MUSE_SQUARE_ASSETS.mainCastle;
  return (
    getCachedPortrait(primaryUrl) ??
    getCachedPortrait(MUSE_SQUARE_ASSETS.mainCastle) ??
    getCachedPortrait(MUSE_SQUARE_ASSETS.castle)
  );
}


/** 천하지도(WORLD_ATLAS) 성채 배지 레벨 단일 출처: S1_LV20/15/10 코드 우선, 레거시 tier 폴백 */
export function resolveAtlasCityDisplayLevel(cityCode: string, tier: number): number {
  const s1Match = /^S1_LV(\d+)_/.exec(cityCode);
  if (s1Match) return Number(s1Match[1]);
  return tier === 1 ? 10 : tier === 2 ? 7 : 5;
}

/** 자원지 지형별 레벨 숫자 틴트 (Lv.7+ 고가치 황금 강조, Lv.1~6 자원군 직관 구분) */
/** 적 행군이 내 영토·성채·2×2 본성 중 하나를 겨냥하고 있는지 판별 (전술 위협 강조 단일 출처) */
export function isMarchTargetingMyAssets(params: {
  readonly march: Pick<MarchEntity, "playerId" | "actionType" | "targetQ" | "targetR">;
  readonly myPlayerId: string | null;
  readonly myHomeQ?: number;
  readonly myHomeR?: number;
  readonly targetTileOwnerId?: string | null;
  readonly targetCityOwnerId?: string | null;
}): boolean {
  const { march, myPlayerId, myHomeQ, myHomeR, targetTileOwnerId, targetCityOwnerId } = params;
  if (!myPlayerId) return false;
  if (march.playerId === myPlayerId) return false;
  if (march.actionType === "RETURN") return false;
  if (
    myHomeQ !== undefined &&
    myHomeR !== undefined &&
    march.targetQ >= myHomeQ &&
    march.targetQ <= myHomeQ + 1 &&
    march.targetR >= myHomeR &&
    march.targetR <= myHomeR + 1
  ) {
    return true;
  }
  if (targetTileOwnerId === myPlayerId) return true;
  if (targetCityOwnerId === myPlayerId) return true;
  return false;
}

/** 행군·귀환·교전 중인 부대의 현재 실시간 보간 좌표 (우측 부대 초상 클릭 추적용) */
export function resolveLiveMarchFocusCoord(
  march: Pick<
    MarchEntity,
    "actionType" | "originQ" | "originR" | "targetQ" | "targetR" | "departedAt" | "arrivesAt" | "battleEndsAt"
  >,
  nowMs: number
): { readonly q: number; readonly r: number } {
  const start = Date.parse(march.departedAt);
  const end = Date.parse(march.arrivesAt);
  const battleEnd = march.battleEndsAt ? Date.parse(march.battleEndsAt) : start;
  const isReturn = march.actionType === "RETURN";
  const isRematch = march.actionType === "REMATCH";
  if (isRematch) return { q: march.targetQ, r: march.targetR };
  if (!isReturn && march.battleEndsAt && nowMs >= end && nowMs < battleEnd) {
    return { q: march.targetQ, r: march.targetR };
  }
  if (isReturn && nowMs < battleEnd) {
    return { q: march.originQ, r: march.originR };
  }
  const segStart = isReturn ? battleEnd : start;
  const span = Math.max(1, end - segStart);
  const progress = Math.max(0, Math.min(1, (nowMs - segStart) / span));
  return {
    q: Math.round(march.originQ + (march.targetQ - march.originQ) * progress),
    r: Math.round(march.originR + (march.targetR - march.originR) * progress),
  };
}

export function resolveResourceLevelColor(
  terrain: HexTileEntity["terrain"],
  resourceLevel: number
): string {
  if (resourceLevel >= 7) return "#FEF08A";
  switch (terrain) {
    case "FARM":
      return "#D9F99D";
    case "FOREST":
      return "#86EFAC";
    case "IRON":
      return "#BAE6FD";
    case "QUARRY":
      return "#FDE68A";
    case "PASS":
      return "#FBBF24";
    default:
      return "#E5E7EB";
  }
}

function drawHexOutline(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  strokeStyle: string,
  lineWidth: number
) {
  const verts = getHexVertices(cx, cy, radius);
  ctx.beginPath();
  verts.forEach((v, idx) => {
    if (idx === 0) ctx.moveTo(v.x, v.y);
    else ctx.lineTo(v.x, v.y);
  });
  ctx.closePath();
  ctx.strokeStyle = strokeStyle;
  ctx.lineWidth = lineWidth;
  ctx.stroke();
}

export interface RenderTopOverlayParams {
  readonly ctx: CanvasRenderingContext2D;
  readonly width: number;
  readonly height: number;
  readonly camera: WorldCameraState;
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
  readonly hoveredCoord?: { readonly q: number; readonly r: number } | null;
  readonly mapSize?: number;
  readonly highlightedTileKeys: ReadonlySet<string>;
  readonly showTileLevels: boolean;
  readonly atmosphere?: AtmosphereMode;
  readonly seasonDay?: 1 | 2 | 3;
  /** #4 건물 레벨 표시 단일 출처: 내성 화면과 동일한 extraLevels 사용 */
  readonly castleExtraLevels?: Partial<CastleExtraLevels> | null;
  /** #5 내 주성 이름표 클릭 판정: 실제 렌더된 월드 좌표 사각형을 상위로 전달 */
  readonly onRecordMyHomeLabelRect?: (
    rect: { readonly x: number; readonly y: number; readonly w: number; readonly h: number } | null
  ) => void;
  readonly firstGoalTarget?: {
    readonly q: number;
    readonly r: number;
    readonly label: string;
    readonly subLabel: string;
  } | null;
  readonly activeRelocationPlot?: RelocationPlotCanvasMarker | null;
  readonly visibilityMask?: number;
  readonly skipClear?: boolean;
  readonly nowMs: number;
}

interface ComputedMarchRender {
  readonly march: MarchEntity;
  readonly originPx: { readonly x: number; readonly y: number };
  readonly targetPx: { readonly x: number; readonly y: number };
  readonly isMine: boolean;
  readonly isReturn: boolean;
  readonly isRematch: boolean;
  readonly isDefeatReturn: boolean;
  readonly isClashPhase: boolean;
  readonly clashProgress: number;
  readonly progress: number;
  readonly remainSec: number;
  readonly curX: number;
  readonly curY: number;
  readonly angle: number;
  readonly bounceY: number;
  readonly tiltRad: number;
  readonly styleHex: string;
  readonly portraitImg: HTMLImageElement | null;
  readonly role: AiBattlefieldRole | null;
}

/**
 * Pass 5 최상단 Retina 2D 오버레이 렌더러 (그리기 순서 전면 정돈)
 * - Pass 0: 권역·도로·선택·경로선 (내 부대 또렷 / AI 경로선 옅게 — 이름표·숫자 아래 레이어!)
 * - Pass 1: 이름표 우선순위 등록 (내 부대/본성(4) > 보스(3) > 공성 목표 성채(2) > AI(1), 겹치면 하위 숨김)
 * - Pass 2: 타일 레벨 숫자 & 막사 복귀·재출격 타이머 (건물·경로선 위, 이름표 충돌 회피로 끝까지 읽힘!)
 * - Pass 3: 부대 스프라이트·보스·집결·행군 유닛 + 도착 타이머 (겹치면 내 부대만, 전략 줌 숨김)
 * - Pass 4: 공성·볼링 시연 오버레이 & 전략 줌 대지명
 * - Pass 5 (최상단): 인-월드 연참/천하무쌍 카운터 (교전 타일 위 고정, 이름표보다 무조건 위!)
 */
export function renderTopWorldOverlay(params: RenderTopOverlayParams): void {
  const {
    ctx,
    width,
    height,
    camera,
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
    liveMarchArrows = EMPTY_LIVE_ARROWS,
    liveClashBursts = EMPTY_LIVE_CLASHES,
    extraInWorldStreaks = EMPTY_INWORLD_STREAKS,
    worldKillStreaks = [],
    roadProjects = [],
    capturingTiles,
    floatingTexts = [],
    siegeBowlingOverlay = null,
    previewRoadSteps,
    selectedCoord,
    hoveredCoord = null,
    mapSize = 120,
    highlightedTileKeys,
    showTileLevels,
    atmosphere = "DAY",
    seasonDay = 1,
    castleExtraLevels = null,
    activeRelocationPlot = null,
    onRecordMyHomeLabelRect,
    firstGoalTarget = null,
    visibilityMask = VIS_ALL,
    skipClear = false,
    nowMs,
  } = params;
  onRecordMyHomeLabelRect?.(null);

  if (!skipClear) {
    ctx.clearRect(0, 0, width, height);
  }
  ctx.save();
  ctx.translate(width / 2 + camera.x, height / 2 + camera.y);
  ctx.scale(camera.zoom, camera.zoom * ISO_Y);

  const margin = HEX_SIZE * 5;
  const minX = (-width / 2 - camera.x) / camera.zoom - margin;
  const maxX = (width / 2 - camera.x) / camera.zoom + margin;
  const minY = (-height / 2 - camera.y) / (camera.zoom * ISO_Y) - margin;
  const maxY = (height / 2 - camera.y) / (camera.zoom * ISO_Y) + margin;

  const lod = resolveMapLabelLod(camera.zoom);
  const zoomLod = computeZoomLodState(camera.zoom);
  const isStrategic = zoomLod.tier === "STRATEGIC" || zoomLod.tier === "WORLD_ATLAS";
  const isWorldAtlas = zoomLod.tier === "WORLD_ATLAS";
  void lod;

  const myAllianceId = myPlayerId ? players.find((pl) => pl.id === myPlayerId)?.allianceId ?? null : null;
  const playersById = new Map(players.map((pl) => [pl.id, pl]));

  // #19: 대량 행군 프레임 예산 캡 (내 부대 + 타 인간 부대 최우선, 총 40개까지 상세 렌더)
  const prioritizedMarches = [...activeMarches]
    .sort((a, b) => {
      const aMine = a.playerId === myPlayerId ? 2 : playersById.get(a.playerId)?.factionType === "USER" ? 1 : 0;
      const bMine = b.playerId === myPlayerId ? 2 : playersById.get(b.playerId)?.factionType === "USER" ? 1 : 0;
      return bMine - aMine;
    })
    .slice(0, 40);

  // 행군 데이터 사전 계산 (내 부대 우선 정렬)
  const computedMarches: ComputedMarchRender[] = prioritizedMarches
    .map((march) => {
      const originPx = new HexCoord(march.originQ, march.originR).toPixel(HEX_SIZE);
      const targetPx = new HexCoord(march.targetQ, march.targetR).toPixel(HEX_SIZE);
      const startMs = new Date(march.departedAt).getTime();
      const battleEndsMs = march.battleEndsAt ? new Date(march.battleEndsAt).getTime() : startMs;
      const endMs = new Date(march.arrivesAt).getTime();
      const isMine = march.playerId === myPlayerId;
      const isReturn = march.actionType === "RETURN";
      const isRematch = march.actionType === "REMATCH";
      const isDefeatReturn = isReturn && march.battleOutcome === "DEFEAT";
      // ★ 전장 손맛 핵심 1: 일반 출진(OCCUPY/SIEGE)도 도착 직후 battleEndsAt까지 목표 타일에서 쌍검 교전 모션 실행!
      const isEngageClash =
        !isReturn && Boolean(march.battleEndsAt) && nowMs >= endMs && nowMs < battleEndsMs;
      const isClashPhase = isEngageClash || ((isReturn || isRematch) && nowMs < battleEndsMs);
      const clashStartMs = isEngageClash ? endMs : startMs;
      const clashProgress = isClashPhase
        ? Math.max(0, Math.min(1, (nowMs - clashStartMs) / Math.max(1, battleEndsMs - clashStartMs)))
        : 0;
      const moveStartMs = isReturn ? battleEndsMs : startMs;
      const progress = Math.max(0, Math.min(1, (nowMs - moveStartMs) / Math.max(1, endMs - moveStartMs)));
      const remainSec = Math.max(0, Math.ceil((endMs - nowMs) / 1000));

      const dxLine = targetPx.x - originPx.x;
      const dyLine = targetPx.y - originPx.y;
      const lenLine = Math.max(1, Math.hypot(dxLine, dyLine));
      const scatterArc = isDefeatReturn ? Math.sin(progress * Math.PI) * 20 : 0;
      const curX = originPx.x + dxLine * progress + (-dyLine / lenLine) * scatterArc;
      const curY = originPx.y + dyLine * progress + (dxLine / lenLine) * scatterArc;
      const angle = Math.atan2(dyLine, dxLine);

      const walkPhase = nowMs / 125 + (march.id.charCodeAt(march.id.length - 1) || 0);
      const bounceY = -Math.abs(Math.sin(walkPhase)) * 4.5;
      const tiltRad = Math.sin(walkPhase) * 0.055;

      const marchOwner = playersById.get(march.playerId);
      const marchStyle = getTerritoryStyle({
        ownerPlayerId: march.playerId,
        ownerAllianceId: marchOwner?.allianceId,
        ownerFactionType: marchOwner?.factionType ?? (isMine ? "USER" : "AI"),
        ownerAiTier: marchOwner?.aiTier,
        myPlayerId,
        myAllianceId,
      });

      return {
        march,
        originPx,
        targetPx,
        isMine,
        isReturn,
        isRematch,
        isDefeatReturn,
        isClashPhase,
        clashProgress,
        progress,
        remainSec,
        curX,
        curY,
        angle,
        bounceY,
        tiltRad,
        styleHex: marchStyle.hex,
        portraitImg: getCachedPortrait(march.commanderPortraitUrl),
        role: marchRoleById?.get(march.squadId) ?? null,
      };
    })
    .sort((a, b) => Number(b.isMine) - Number(a.isMine));

  // === PASS 0: 권역·도로·호버·선택·행군 경로선 (주 워터마크·과다 점선 제거 → 레퍼런스처럼 지형이 시원하게 숨 쉬도록!) ===
  drawMacroCityRegionColors({ ctx, hexSize: HEX_SIZE, camera, tiles, cities, players, myPlayerId, mapSize, minX, maxX, minY, maxY });
  drawRoadsAndPreviewPath({ ctx, hexSize: HEX_SIZE, camera, tiles, previewRoadSteps, selectedCoord, minX, maxX, minY, maxY, nowMs });

  if (
    !isWorldAtlas &&
    hoveredCoord &&
    (!selectedCoord || hoveredCoord.q !== selectedCoord.q || hoveredCoord.r !== selectedCoord.r)
  ) {
    const hovCity = findOccupyingCity(hoveredCoord.q, hoveredCoord.r, cities);
    const hovCastle = !hovCity ? findOccupyingHomeCastle(hoveredCoord.q, hoveredCoord.r, players) : null;
    const hovPlot = !hovCity && !hovCastle ? findOccupyingRelocationPlot(hoveredCoord.q, hoveredCoord.r, activeRelocationPlot) : null;
    const hovGate =
      !hovCity && !hovCastle && !hovPlot && cities.some((c) => c.code.startsWith("S1_LV"))
        ? getCheonhaS1Gates(mapSize).find((g) => g.q === hoveredCoord.q && g.r === hoveredCoord.r) ?? null
        : null;
    let hx = 0;
    let hy = 0;
    let hRadius = HEX_SIZE - 1.5;
    if (hovCity) {
      const pt = new HexCoord(hovCity.centerQ, hovCity.centerR).toPixel(HEX_SIZE);
      hx = pt.x;
      hy = pt.y;
      hRadius = HEX_SIZE * getCityFootprintSize(hovCity.tier);
    } else if (hovCastle) {
      const p0 = new HexCoord(hovCastle.homeQ, hovCastle.homeR).toPixel(HEX_SIZE);
      const p1 = new HexCoord(hovCastle.homeQ + 1, hovCastle.homeR + 1).toPixel(HEX_SIZE);
      hx = (p0.x + p1.x) * 0.5;
      hy = (p0.y + p1.y) * 0.5;
      hRadius = HEX_SIZE * 2.0;
    } else if (hovPlot) {
      const p0 = new HexCoord(hovPlot.q, hovPlot.r).toPixel(HEX_SIZE);
      const p1 = new HexCoord(hovPlot.q + 1, hovPlot.r + 1).toPixel(HEX_SIZE);
      hx = (p0.x + p1.x) * 0.5;
      hy = (p0.y + p1.y) * 0.5;
      hRadius = HEX_SIZE * 2.0;
    } else if (hovGate) {
      const pt = new HexCoord(hovGate.q, hovGate.r).toPixel(HEX_SIZE);
      hx = pt.x;
      hy = pt.y;
      hRadius = HEX_SIZE * 2.0;
    } else {
      const pt = new HexCoord(hoveredCoord.q, hoveredCoord.r).toPixel(HEX_SIZE);
      hx = pt.x;
      hy = pt.y;
    }
    const hVerts = getHexVertices(hx, hy, hRadius);
    ctx.save();
    ctx.beginPath();
    hVerts.forEach((v, idx) => {
      if (idx === 0) ctx.moveTo(v.x, v.y);
      else ctx.lineTo(v.x, v.y);
    });
    ctx.closePath();
    ctx.fillStyle = "rgba(254, 243, 199, 0.09)";
    ctx.fill();
    ctx.strokeStyle = "rgba(254, 240, 138, 0.68)";
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.restore();
  }

  if (selectedCoord) {
    const selCity = findOccupyingCity(selectedCoord.q, selectedCoord.r, cities);
    const selCastle = !selCity ? findOccupyingHomeCastle(selectedCoord.q, selectedCoord.r, players) : null;
    const selPlot = !selCity && !selCastle ? findOccupyingRelocationPlot(selectedCoord.q, selectedCoord.r, activeRelocationPlot) : null;
    const selGate =
      !selCity && !selCastle && !selPlot && cities.some((c) => c.code.startsWith("S1_LV"))
        ? getCheonhaS1Gates(mapSize).find((g) => g.q === selectedCoord.q && g.r === selectedCoord.r) ?? null
        : null;

    let sx = 0;
    let sy = 0;
    let sRadius = HEX_SIZE - 1;
    let sLineW = 2.6;
    if (selCity) {
      const pt = new HexCoord(selCity.centerQ, selCity.centerR).toPixel(HEX_SIZE);
      const span = getCityFootprintSize(selCity.tier);
      sx = pt.x;
      sy = pt.y;
      sRadius = HEX_SIZE * span;
      sLineW = span >= 5 ? 3.2 : 2.8;
    } else if (selCastle) {
      const p0 = new HexCoord(selCastle.homeQ, selCastle.homeR).toPixel(HEX_SIZE);
      const p1 = new HexCoord(selCastle.homeQ + 1, selCastle.homeR + 1).toPixel(HEX_SIZE);
      sx = (p0.x + p1.x) * 0.5;
      sy = (p0.y + p1.y) * 0.5;
      sRadius = HEX_SIZE * 2.0;
      sLineW = 2.8;
    } else if (selPlot) {
      const p0 = new HexCoord(selPlot.q, selPlot.r).toPixel(HEX_SIZE);
      const p1 = new HexCoord(selPlot.q + 1, selPlot.r + 1).toPixel(HEX_SIZE);
      sx = (p0.x + p1.x) * 0.5;
      sy = (p0.y + p1.y) * 0.5;
      sRadius = HEX_SIZE * 2.0;
      sLineW = 2.8;
    } else if (selGate) {
      const pt = new HexCoord(selGate.q, selGate.r).toPixel(HEX_SIZE);
      sx = pt.x;
      sy = pt.y;
      sRadius = HEX_SIZE * 2.0;
      sLineW = 2.6;
    } else {
      const pt = new HexCoord(selectedCoord.q, selectedCoord.r).toPixel(HEX_SIZE);
      sx = pt.x;
      sy = pt.y;
    }

    const pulse = 0.72 + 0.28 * Math.sin(nowMs / 260);
    const sVerts = getHexVertices(sx, sy, sRadius);
    ctx.save();
    ctx.beginPath();
    sVerts.forEach((v, idx) => {
      if (idx === 0) ctx.moveTo(v.x, v.y);
      else ctx.lineTo(v.x, v.y);
    });
    ctx.closePath();
    ctx.fillStyle = `rgba(250, 204, 21, ${(0.08 + 0.04 * pulse).toFixed(3)})`;
    ctx.fill();
    ctx.strokeStyle = `rgba(250, 204, 21, ${(0.34 * pulse).toFixed(3)})`;
    ctx.lineWidth = sLineW + 3.2;
    ctx.stroke();
    ctx.strokeStyle = "#FEF08A";
    ctx.lineWidth = sLineW;
    ctx.stroke();

    // 4방 꼭짓점 전술 포커스 마커
    ctx.fillStyle = "#FEF9C3";
    for (const v of sVerts) {
      ctx.beginPath();
      ctx.arc(v.x, v.y, Math.min(3.6, sLineW * 1.15), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  if (highlightedTileKeys.size > 0) {
    const pingP = (nowMs / 950) % 1;
    ctx.save();
    for (const key of highlightedTileKeys) {
      const [qs, rs] = key.split(",");
      const q = Number(qs);
      const r = Number(rs);
      if (Number.isNaN(q) || Number.isNaN(r)) continue;
      const { x, y } = new HexCoord(q, r).toPixel(HEX_SIZE);
      if (x < minX || x > maxX || y < minY || y > maxY) continue;

      const pingR = HEX_SIZE * (0.55 + pingP * 0.65);
      ctx.strokeStyle = `rgba(250, 204, 21, ${0.95 - pingP * 0.7})`;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(x, y, pingR, pingR * 0.5, 0, 0, Math.PI * 2);
      ctx.stroke();

      const bob = Math.sin(nowMs / 240) * 3;
      ctx.fillStyle = "#FACC15";
      ctx.beginPath();
      ctx.moveTo(x, y - HEX_SIZE * 0.45 + bob);
      ctx.lineTo(x - 6, y - HEX_SIZE * 0.76 + bob);
      ctx.lineTo(x + 6, y - HEX_SIZE * 0.76 + bob);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // 행군 경로선 전용 패스: 천하지도에서는 부드럽게 페이드아웃(0), 축소(전략)에서는 굵은 선만, 기본/확대는 일반 선
  // 내 영토·성채·본성을 겨냥하는 적 행군은 배경 AI 교전과 구분해 붉은 점선 경고 경로 + 목표 펄스 링으로 강조
  if (zoomLod.routeAlpha > 0.02) {
    const meForThreat = myPlayerId ? playersById.get(myPlayerId) : null;
    const tileOwnerByKey = new Map<string, string | null>();
    if (meForThreat) {
      for (const t of tiles) {
        if (t.ownerPlayerId === myPlayerId) tileOwnerByKey.set(`${t.q},${t.r}`, t.ownerPlayerId);
      }
    }
    const cityOwnerByKey = new Map<string, string | null>();
    if (meForThreat) {
      for (const c of cities) {
        if (c.ownerPlayerId === myPlayerId) cityOwnerByKey.set(`${c.centerQ},${c.centerR}`, c.ownerPlayerId);
      }
    }

    ctx.save();
    ctx.globalAlpha = zoomLod.routeAlpha;
    for (let passIdx = 0; passIdx < 3; passIdx++) {
      for (const cm of computedMarches) {
        if (cm.isClashPhase || cm.isRematch) continue;
        const isIncomingThreat =
          !cm.isMine &&
          !cm.isReturn &&
          isMarchTargetingMyAssets({
            march: cm.march,
            myPlayerId,
            myHomeQ: meForThreat?.homeQ,
            myHomeR: meForThreat?.homeR,
            targetTileOwnerId: tileOwnerByKey.get(`${cm.march.targetQ},${cm.march.targetR}`) ?? null,
            targetCityOwnerId: cityOwnerByKey.get(`${cm.march.targetQ},${cm.march.targetR}`) ?? null,
          });
        // passIdx: 0 = 일반 AI 행군(배경), 1 = 내 부대, 2 = 내 영토 위협 적 행군(최상단 경고)
        const bucket = isIncomingThreat ? 2 : cm.isMine ? 1 : 0;
        if (bucket !== passIdx) continue;

        drawAnimatedMarchArrowPath({
          ctx,
          x1: cm.originPx.x,
          y1: cm.originPx.y,
          x2: cm.targetPx.x,
          y2: cm.targetPx.y,
          strokeColor: isIncomingThreat
            ? "#EF4444"
            : cm.isDefeatReturn
              ? "#FB923C"
              : cm.isReturn && cm.isMine
                ? "#34D399"
                : cm.isMine
                  ? "#3B82F6"
                  : cm.styleHex,
          glowColor: isIncomingThreat
            ? "#FECACA"
            : cm.isDefeatReturn
              ? "#FDE68A"
              : cm.isReturn && cm.isMine
                ? "#A7F3D0"
                : cm.isMine
                  ? "#DBEAFE"
                  : "#E2E8F0",
          lineWidth: isIncomingThreat
            ? zoomLod.useThickRouteOnly
              ? 3.6
              : 2.6
            : zoomLod.useThickRouteOnly
              ? cm.isMine
                ? 3.2
                : 1.8
              : cm.isMine
                ? 2.0
                : 1.2,
          dashed: (isIncomingThreat || cm.isDefeatReturn) && !zoomLod.useThickRouteOnly,
          nowMs,
          speedDivisor: isIncomingThreat ? 14 : cm.isReturn ? 16 : 24,
          opacity: isIncomingThreat
            ? 0.92
            : cm.isMine
              ? 0.92
              : zoomLod.useThickRouteOnly
                ? 0.38
                : 0.26,
        });

        if (isIncomingThreat && !isStrategic) {
          const threatPulse = 0.5 + 0.5 * Math.sin(nowMs / 170);
          ctx.save();
          ctx.strokeStyle = `rgba(239, 68, 68, ${(0.4 + threatPulse * 0.5).toFixed(2)})`;
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.ellipse(
            cm.targetPx.x,
            cm.targetPx.y,
            HEX_SIZE * (0.58 + threatPulse * 0.16),
            HEX_SIZE * (0.29 + threatPulse * 0.08),
            0,
            0,
            Math.PI * 2
          );
          ctx.stroke();
          ctx.restore();
        }
      }
    }
    ctx.restore();
  }

  // === B-3 · B-4 · B-5: 원거리(축소) 줌 표현 교체 — 영지 다이아몬드(◆) 마커 점 + 거점 작은 아이콘/이름 + 상태 색 글자 ===
  if (zoomLod.tier !== "WORLD_ATLAS" && zoomLod.strategicBlockAlpha > 0.02) {
    ctx.save();
    ctx.globalAlpha = zoomLod.strategicBlockAlpha;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const tile of tiles) {
      const { x, y } = new HexCoord(tile.q, tile.r).toPixel(HEX_SIZE);
      if (x < minX || x > maxX || y < minY || y > maxY) continue;

      // B-3: 소유된 일반 영지 타일을 세력 색 다이아몬드(◆) 마커 점으로 교체!
      if (tile.ownerPlayerId && tile.terrain !== "CITY" && tile.buildingType === "NONE" && tile.terrain !== "PASS") {
        const owner = playersById.get(tile.ownerPlayerId);
        const st = getTerritoryStyle({
          ownerPlayerId: tile.ownerPlayerId,
          ownerAllianceId: tile.ownerAllianceId ?? owner?.allianceId,
          ownerFactionType: owner?.factionType,
          ownerAiTier: owner?.aiTier,
          myPlayerId,
          myAllianceId,
        });
        const dr = 5.6;
        ctx.fillStyle = st.hex;
        ctx.beginPath();
        ctx.moveTo(x, y - dr);
        ctx.lineTo(x + dr * 1.25, y);
        ctx.lineTo(x, y + dr);
        ctx.lineTo(x - dr * 1.25, y);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "rgba(10, 15, 24, 0.85)";
        ctx.lineWidth = 1.1;
        ctx.stroke();
        continue;
      }

      // B-4: 거점(막사·관문·둔전)은 작은 아이콘 + 이름 표시!
      if (tile.buildingType === "FORT" || tile.buildingType === "TUNTIAN" || tile.terrain === "PASS") {
        const isFort = tile.buildingType === "FORT";
        const isPass = tile.terrain === "PASS";
        const hubName = isFort ? "막사" : isPass ? "관문" : "둔전";
        const hubIcon = isFort ? "⛺" : isPass ? "⛩" : "🌾";
        ctx.fillStyle = isFort ? "rgba(37, 99, 235, 0.90)" : isPass ? "rgba(217, 119, 6, 0.92)" : "rgba(6, 95, 70, 0.90)";
        ctx.beginPath();
        ctx.arc(x, y - 2, 9.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#FEF08A";
        ctx.lineWidth = 1.3;
        ctx.stroke();
        ctx.fillStyle = "#FFFFFF";
        ctx.font = "900 9.5px sans-serif";
        ctx.fillText(hubIcon, x, y - 1.5);

        ctx.font = "bold 9px sans-serif";
        ctx.lineWidth = 2.6;
        ctx.strokeStyle = "rgba(8, 12, 20, 0.94)";
        ctx.strokeText(hubName, x, y + 14);
        ctx.fillStyle = "#FEF08A";
        ctx.fillText(hubName, x, y + 14);

        // B-5: 거점 상태 문구(부지 / 주둔)를 색 글자로 잔존!
        const statusText = isFort ? "주둔" : isPass ? "부지" : null;
        if (statusText) {
          ctx.font = "900 8.5px sans-serif";
          ctx.strokeText(statusText, x, y - 16);
          ctx.fillStyle = isFort ? "#6EE7B7" : "#FDE047";
          ctx.fillText(statusText, x, y - 16);
        }
      }
    }

    // B-5: 활성 연맹 집결(집결 중) 및 내 본성 부지 상태 문구 색 글자 잔존!
    for (const rally of activeRallies) {
      const { x, y } = new HexCoord(rally.targetQ, rally.targetR).toPixel(HEX_SIZE);
      if (x < minX || x > maxX || y < minY || y > maxY) continue;
      ctx.font = "900 9.5px sans-serif";
      ctx.lineWidth = 2.8;
      ctx.strokeStyle = "rgba(10, 12, 18, 0.95)";
      ctx.strokeText("집결 중", x, y - 16);
      ctx.fillStyle = "#FB923C";
      ctx.fillText("집결 중", x, y - 16);
    }
    if (myPlayerId) {
      const me = playersById.get(myPlayerId);
      if (me) {
        const p0 = new HexCoord(me.homeQ, me.homeR).toPixel(HEX_SIZE);
        const p1 = new HexCoord(me.homeQ + 1, me.homeR + 1).toPixel(HEX_SIZE);
        const mx = (p0.x + p1.x) * 0.5;
        const my = (p0.y + p1.y) * 0.5;
        if (mx >= minX && mx <= maxX && my >= minY && my <= maxY) {
          // #2 내 주성 식별: 축소(전략) 줌에서도 내 주성 깃발·레벨 상시 표시!
          ctx.fillStyle = "rgba(12, 34, 62, 0.94)";
          ctx.strokeStyle = "#FACC15";
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.roundRect(mx - 44, my - 26, 88, 17, 6);
          ctx.fill();
          ctx.stroke();
          ctx.font = "900 9.5px sans-serif";
          ctx.fillStyle = "#FEF08A";
          ctx.fillText(`👑 내 주성 Lv.${me.buildings.hall ?? 1}`, mx, my - 17.5);
          onRecordMyHomeLabelRect?.({ x: mx - 46, y: my - 28, w: 92, h: 22 });
        }
      }
    }
    ctx.restore();
  }

  // === PASS 1: 이름표 우선순위 등록 (좌측 원형 아이콘·우측 무장 열·상/하단 메뉴 여백 확보! — H-22) ===
  const labelRegistry = new LabelCollisionRegistry();
  const safeLeft = 74;
  const safeRight = width - 84;
  const safeTop = 94;
  const safeBottom = height - 104;

  const drawPlayerHomePlate = (p: PlayerEntity, isPrioritySelf: boolean) => {
    const p0 = new HexCoord(p.homeQ, p.homeR).toPixel(HEX_SIZE);
    const p1 = new HexCoord(p.homeQ + 1, p.homeR + 1).toPixel(HEX_SIZE);
    const x = (p0.x + p1.x) * 0.5;
    const y = (p0.y + p1.y) * 0.5;
    if (x < minX || x > maxX || y < minY || y > maxY) return;

    const centerSx = width / 2 + camera.x + x * camera.zoom;
    const centerSy = height / 2 + camera.y + y * camera.zoom;
    if (centerSx < -40 || centerSx > width + 40 || centerSy < 44 || centerSy > height - 30) return;

    const style = getTerritoryStyle({
      ownerPlayerId: p.id,
      ownerAllianceId: p.allianceId,
      ownerFactionType: p.factionType,
      ownerAiTier: p.aiTier,
      myPlayerId,
      myAllianceId,
    });
    const compactNick = p.nickname
      .replace(/^\[DEMO\]\s*/i, "")
      .replace(/\s*\([^)]*\)$/, "")
      .trim();
    // 레퍼런스 스타일 초슬림 본성 이름표: 괄호 잘림 없이 최대 7자까지 깔끔하게 표시
    const tag = isPrioritySelf
      ? `내 주성`
      : compactNick.length > 7
        ? `${compactNick.slice(0, 6)}…`
        : compactNick;

    if (isPrioritySelf) {
      ctx.save();
      drawHexOutline(ctx, x, y, HEX_SIZE * 1.88, "rgba(56, 189, 248, 0.72)", 1.8);
      ctx.restore();
    }

    ctx.font = isPrioritySelf ? "900 11.5px sans-serif" : "bold 10px sans-serif";
    const w = Math.max(46, Math.ceil(ctx.measureText(tag).width) + 10);
    const h = 16;

    const halfWpx = (w * camera.zoom) / 2;
    const clampedSx = Math.max(safeLeft + halfWpx, Math.min(safeRight - halfWpx, centerSx));
    const rawDrawX = (clampedSx - width / 2 - camera.x) / camera.zoom - w / 2;
    const rawTopY = y + (isPrioritySelf ? HEX_SIZE * 0.44 : HEX_SIZE * 0.65);
    const rawTopSy = height / 2 + camera.y + rawTopY * camera.zoom;
    const clampedTopSy = Math.max(safeTop, Math.min(safeBottom - h * camera.zoom, rawTopSy));
    const clampedTopY = (clampedTopSy - height / 2 - camera.y) / camera.zoom;

    const placed = isPrioritySelf
      ? labelRegistry.place(rawDrawX, clampedTopY, w, h, {
          priority: LABEL_PRIORITY.MY_UNIT,
        })
      : labelRegistry.tryPlace(rawDrawX, clampedTopY, w, h, {
          priority: LABEL_PRIORITY.AI_UNIT,
          maxShiftSteps: 1,
          hideOnOverlap: true,
        });
    if (!placed) return;

    if (isPrioritySelf) {
      onRecordMyHomeLabelRect?.({
        x: placed.x - 10,
        y: placed.y - 8,
        w: w + 20,
        h: h + 16,
      });
    }

    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    ctx.lineWidth = 3.4;
    ctx.strokeStyle = "rgba(6, 10, 16, 0.94)";
    ctx.strokeText(tag, placed.x + w / 2, placed.y + h / 2);
    ctx.fillStyle = style.relation === "SELF" ? "#FEF08A" : "#E9D5FF";
    ctx.fillText(tag, placed.x + w / 2, placed.y + h / 2);
    ctx.restore();
  };

  const deferredSelfLabelDraws: Array<() => void> = [];

  if (!isStrategic) {
    // 1순위: 내 본성만 최우선 예약 (행군 하단 박스는 제거하고 부대 머리 위 이름+타이머로 단일화!)
    for (const p of players) {
      if (p.id === myPlayerId) {
        deferredSelfLabelDraws.push(() => drawPlayerHomePlate(p, true));
        const p0 = new HexCoord(p.homeQ, p.homeR).toPixel(HEX_SIZE);
        const p1 = new HexCoord(p.homeQ + 1, p.homeR + 1).toPixel(HEX_SIZE);
        const hx = (p0.x + p1.x) * 0.5;
        const hy = (p0.y + p1.y) * 0.5 + HEX_SIZE * 0.44;
        labelRegistry.reserve(hx - 32, hy, 64, 18, LABEL_PRIORITY.MY_UNIT);
      }
    }

    // 2순위: 월드 보스 이름표
    drawWorldBossMarkers(ctx, HEX_SIZE, worldBosses, minX, maxX, minY, maxY, nowMs, labelRegistry, "LABELS_ONLY");
  }

  // 3순위: 5대 공성 목표 성채 명패 (축소 단계에서는 성채·주요 거점만, 천하지도에서는 이름표·작은 라벨 전부 완전 차단!)
  if (zoomLod.tier !== "WORLD_ATLAS" && zoomLod.majorHubLabelAlpha > 0.02) {
    ctx.save();
    ctx.globalAlpha = zoomLod.majorHubLabelAlpha;
    drawWorldCityLabels({
      ctx,
      hexSize: HEX_SIZE,
      zoom: camera.zoom,
      cameraX: camera.x,
      cameraY: camera.y,
      viewportWidth: width,
      viewportHeight: height,
      cities,
      tiles,
      activeMarches,
      mapSize,
      minX,
      maxX,
      minY,
      maxY,
      nowMs,
      labelRegistry,
    });
    ctx.restore();
  }

  // === PASS 2.5 (#1 내 주성 건물 스프라이트 — 2×2 다이아몬드 중앙 꽉 채움 · 런타임 타원 그림자 제거!) ===
  if (zoomLod.propDetailAlpha > 0.02 && myPlayerId) {
    const me = playersById.get(myPlayerId);
    if (me) {
      const p0 = new HexCoord(me.homeQ, me.homeR).toPixel(HEX_SIZE);
      const p1 = new HexCoord(me.homeQ + 1, me.homeR + 1).toPixel(HEX_SIZE);
      const hx = (p0.x + p1.x) * 0.5;
      const hy = (p0.y + p1.y) * 0.5;
      if (hx >= minX && hx <= maxX && hy >= minY && hy <= maxY) {
        // 저상형 v1.6.1 2×2 다이아몬드(폭 176px, 중심 hy, 남쪽 꼭짓점 hy+44px) 정중앙에 1:1 비율 정밀 착지 (486px→100%, 침범 0px)
        const drawSize = HEX_SIZE * 2 * 2.0 * LOW_PROFILE_FILL_RATIO;
        const homeAnchorY = hy + HEX_SIZE * 1.0;
        const homeImg = getCachedHomeCastleSprite(me.buildings?.hall);
        ctx.save();
        ctx.globalAlpha = zoomLod.propDetailAlpha;
        if (homeImg) {
          // AI 주성(square-world-structures-2d.ts)과 동일한 2:1 접지 그림자 적용
          ctx.save();
          ctx.globalAlpha = zoomLod.propDetailAlpha * 0.24;
          ctx.fillStyle = "#0F172A";
          ctx.beginPath();
          ctx.ellipse(hx + 3, hy + HEX_SIZE * 0.34, HEX_SIZE * 0.72, HEX_SIZE * 0.36, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          ctx.drawImage(
            homeImg,
            hx - drawSize / 2,
            homeAnchorY - drawSize * LOW_PROFILE_ANCHOR_Y.mainCastle,
            drawSize,
            drawSize
          );
        } else {
          // 이미지 로딩 직전 프레임용 2단 기와 주성 즉시 폴백
          ctx.fillStyle = "#4B3D2A";
          ctx.strokeStyle = "#FACC15";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.roundRect(hx - 36, hy - 12, 72, 32, 4);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = "#1D4ED8";
          ctx.strokeStyle = "#FEF08A";
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(hx - 44, hy - 8);
          ctx.lineTo(hx, hy - 34);
          ctx.lineTo(hx + 44, hy - 8);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = "#D97706";
          ctx.beginPath();
          ctx.moveTo(hx - 26, hy - 22);
          ctx.lineTo(hx, hy - 44);
          ctx.lineTo(hx + 26, hy - 22);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
        // 주성 스프라이트 실루엣 전체를 labelRegistry.reserve로 무조건 예약 → 지붕·성벽 위 타일 레벨 숫자 겹침 원천 차단
        labelRegistry.reserve(
          hx - drawSize * 0.48,
          homeAnchorY - drawSize * 0.86,
          drawSize * 0.96,
          drawSize * 0.88,
          LABEL_PRIORITY.MY_UNIT
        );
      }
    }
  }

  // 2×2 이전 부지 영역도 labelRegistry.reserve로 무조건 예약해 하부/인접 타일 레벨 숫자 겹침 원천 차단
  if (activeRelocationPlot && !isStrategic) {
    const p0 = new HexCoord(activeRelocationPlot.q, activeRelocationPlot.r).toPixel(HEX_SIZE);
    const p1 = new HexCoord(activeRelocationPlot.q + 1, activeRelocationPlot.r + 1).toPixel(HEX_SIZE);
    const px = (p0.x + p1.x) * 0.5;
    const py = (p0.y + p1.y) * 0.5;
    if (px >= minX && px <= maxX && py >= minY && py <= maxY) {
      const plotBoxW = HEX_SIZE * 3.6;
      const plotBoxH = HEX_SIZE * 2.4;
      labelRegistry.reserve(px - plotBoxW / 2, py - plotBoxH * 0.65, plotBoxW, plotBoxH, LABEL_PRIORITY.MY_UNIT);
    }
  }

  // === G-15: 확대(근접) 전용 — 본성 내부 건물명(군왕전 · 연구소 · 병영 · 창고) 부드럽게 표시 ===
  if (zoomLod.buildingNameAlpha > 0.02 && myPlayerId) {
    const me = playersById.get(myPlayerId);
    if (me) {
      const p0 = new HexCoord(me.homeQ, me.homeR).toPixel(HEX_SIZE);
      const p1 = new HexCoord(me.homeQ + 1, me.homeR + 1).toPixel(HEX_SIZE);
      const hx = (p0.x + p1.x) * 0.5;
      const hy = (p0.y + p1.y) * 0.5;
      if (hx >= minX && hx <= maxX && hy >= minY && hy <= maxY) {
        // #4 건물 레벨 표시 단일 출처: 지도 라벨도 내성 장면과 100% 동일한 getCastleBuildingLevel 사용!
        const subBuildings = [
          { label: `군왕전 Lv.${getCastleBuildingLevel(me, "hall", castleExtraLevels)}`, dx: 0, dy: -26 },
          { label: `병영 Lv.${getCastleBuildingLevel(me, "barracks", castleExtraLevels)}`, dx: -34, dy: -4 },
          { label: `연구소 Lv.${getCastleBuildingLevel(me, "academy", castleExtraLevels)}`, dx: 34, dy: -4 },
          { label: `성벽 Lv.${getCastleBuildingLevel(me, "wall", castleExtraLevels)}`, dx: 0, dy: 16 },
        ];
        ctx.save();
        ctx.globalAlpha = zoomLod.buildingNameAlpha;
        ctx.font = "bold 8px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        for (const sb of subBuildings) {
          const bw = Math.ceil(ctx.measureText(sb.label).width) + 10;
          const bx = hx + sb.dx - bw / 2;
          const by = hy + sb.dy - 6.5;
          ctx.fillStyle = "rgba(12, 18, 28, 0.90)";
          ctx.beginPath();
          ctx.roundRect(bx, by, bw, 13, 3);
          ctx.fill();
          ctx.strokeStyle = "rgba(250, 204, 21, 0.72)";
          ctx.lineWidth = 0.9;
          ctx.stroke();
          ctx.fillStyle = "#FEF08A";
          ctx.fillText(sb.label, hx + sb.dx, hy + sb.dy + 0.3);
        }
        ctx.restore();
      }
    }
  }

  // === G-17: 축소(전략) 전용 — 부대는 원형 점과 ×N만 부드럽게 표시 (천하지도에서는 전부 숨김!) ===
  if (zoomLod.tier !== "WORLD_ATLAS" && zoomLod.strategicUnitDotAlpha > 0.02) {
    ctx.save();
    ctx.globalAlpha = zoomLod.strategicUnitDotAlpha;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const sq of garrisonedSquads) {
      const { x, y } = new HexCoord(sq.q, sq.r).toPixel(HEX_SIZE);
      if (x < minX || x > maxX || y < minY || y > maxY) continue;
      const isFriend = sq.side !== "ENEMY";
      ctx.fillStyle = isFriend ? "#3B82F6" : sq.accentHex ?? "#E879F9";
      ctx.beginPath();
      ctx.arc(x, y, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#FFFFFF";
      ctx.lineWidth = 1.6;
      ctx.stroke();
      const cnt = sq.stackCount ?? 1;
      if (cnt >= 1) {
        ctx.fillStyle = "#FEF08A";
        ctx.font = "900 9px monospace";
        ctx.fillText(`×${cnt}`, x, y - 12);
      }
    }
    for (const cm of computedMarches) {
      ctx.fillStyle = cm.isMine ? "#60A5FA" : cm.styleHex;
      ctx.beginPath();
      ctx.arc(cm.curX, cm.curY, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#FFFFFF";
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    ctx.restore();
  }

  // === C-6 & C-7: 천하지도(최대 축소) 전용 — 세력 색면 + 점선 경계 + 세력색 성 아이콘·레벨 숫자만 (거점 이름표·부대 잔존 0건!) ===
  if (zoomLod.atlasCityBadgeAlpha > 0.02) {
    ctx.save();
    ctx.globalAlpha = zoomLod.atlasCityBadgeAlpha;

    // 1) 세력 색면 + 외곽 점선 경계선 (setLineDash)
    const ownerGroupByCoord = new Map<string, string>();
    for (const tile of tiles) {
      if (!tile.ownerPlayerId) continue;
      const owner = playersById.get(tile.ownerPlayerId);
      const grp = tile.ownerAllianceId ?? owner?.allianceId ?? tile.ownerPlayerId;
      ownerGroupByCoord.set(`${tile.q},${tile.r}`, grp);
    }

    for (const tile of tiles) {
      if (!tile.ownerPlayerId) continue;
      const { x, y } = new HexCoord(tile.q, tile.r).toPixel(HEX_SIZE);
      if (x < minX || x > maxX || y < minY || y > maxY) continue;
      const owner = playersById.get(tile.ownerPlayerId);
      const st = getTerritoryStyle({
        ownerPlayerId: tile.ownerPlayerId,
        ownerAllianceId: tile.ownerAllianceId ?? owner?.allianceId,
        ownerFactionType: owner?.factionType,
        ownerAiTier: owner?.aiTier,
        myPlayerId,
        myAllianceId,
      });
      const verts = getHexVertices(x, y, HEX_SIZE);
      ctx.fillStyle = st.hex;
      ctx.globalAlpha = zoomLod.atlasCityBadgeAlpha * 0.42;
      ctx.beginPath();
      verts.forEach((v, idx) => {
        if (idx === 0) ctx.moveTo(v.x, v.y);
        else ctx.lineTo(v.x, v.y);
      });
      ctx.closePath();
      ctx.fill();

      // 외곽 변에 세력 점선 경계선 표시
      const myGrp = ownerGroupByCoord.get(`${tile.q},${tile.r}`);
      ctx.globalAlpha = zoomLod.atlasCityBadgeAlpha * 0.95;
      ctx.strokeStyle = st.hex;
      ctx.lineWidth = 3.2;
      ctx.setLineDash([7, 5]);
      for (let i = 0; i < SQUARE_DIRECTIONS.length; i++) {
        const d = SQUARE_DIRECTIONS[i]!;
        const nGrp = ownerGroupByCoord.get(`${tile.q + d.dq},${tile.r + d.dr}`);
        if (nGrp === myGrp) continue;
        const edge = DIR_TO_SQUARE_EDGE[i];
        if (!edge) continue;
        const p1 = verts[edge[0]];
        const p2 = verts[edge[1]];
        if (!p1 || !p2) continue;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      }
      ctx.setLineDash([]);
    }

    // 2) 세력색 성 아이콘 + 레벨 숫자만 (거점/도시 이름표 완전 제거!)
    ctx.globalAlpha = zoomLod.atlasCityBadgeAlpha;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const c of cities) {
      const { x, y } = new HexCoord(c.centerQ, c.centerR).toPixel(HEX_SIZE);
      if (x < minX || x > maxX || y < minY || y > maxY) continue;
      const lv = resolveAtlasCityDisplayLevel(c.code, c.tier);
      const r = c.tier === 1 ? 24 : c.tier === 2 ? 19 : 15;
      const cityOwner = c.ownerPlayerId ? playersById.get(c.ownerPlayerId) : null;
      const cityStyle = c.ownerPlayerId
        ? getTerritoryStyle({
            ownerPlayerId: c.ownerPlayerId,
            ownerAllianceId: c.ownerAllianceId ?? cityOwner?.allianceId,
            ownerFactionType: cityOwner?.factionType,
            ownerAiTier: cityOwner?.aiTier,
            myPlayerId,
            myAllianceId,
          })
        : null;
      const factionColor = cityStyle?.hex ?? (c.tier === 1 ? "#F59E0B" : "#94A3B8");

      ctx.fillStyle = factionColor;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#0F172A";
      ctx.lineWidth = 3.0;
      ctx.stroke();
      ctx.strokeStyle = "#FEF08A";
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.fillStyle = "#0B1120";
      ctx.font = "900 13px sans-serif";
      ctx.fillText("🏯", x, y - 5);
      ctx.fillStyle = "#FFFFFF";
      ctx.font = "900 12px monospace";
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = "#0B1120";
      ctx.strokeText(`${lv}`, x, y + 10);
      ctx.fillText(`${lv}`, x, y + 10);
    }

    // 3) 천하결전 S1 9대 관문(전략 요충지) 다이아몬드 마커
    if (cities.some((c) => c.code.startsWith("S1_"))) {
      const gates = getCheonhaS1Gates(mapSize);
      for (const gate of gates) {
        const { x, y } = new HexCoord(gate.q, gate.r).toPixel(HEX_SIZE);
        if (x < minX || x > maxX || y < minY || y > maxY) continue;
        const gr = 10;
        ctx.beginPath();
        ctx.moveTo(x, y - gr);
        ctx.lineTo(x + gr, y);
        ctx.lineTo(x, y + gr);
        ctx.lineTo(x - gr, y);
        ctx.closePath();
        ctx.fillStyle = "rgba(245, 158, 11, 0.92)";
        ctx.fill();
        ctx.strokeStyle = "#0F172A";
        ctx.lineWidth = 2.4;
        ctx.stroke();
      }
    }

    // 4) 내 본성 위치 맥동 비컨 (천하지도 최대 축소에서도 내 본성 즉시 식별)
    const myPlayerAtlas = myPlayerId ? playersById.get(myPlayerId) : null;
    if (myPlayerAtlas) {
      const p0 = new HexCoord(myPlayerAtlas.homeQ, myPlayerAtlas.homeR).toPixel(HEX_SIZE);
      const p1 = new HexCoord(myPlayerAtlas.homeQ + 1, myPlayerAtlas.homeR + 1).toPixel(HEX_SIZE);
      const hx = (p0.x + p1.x) * 0.5;
      const hy = (p0.y + p1.y) * 0.5;
      if (hx >= minX && hx <= maxX && hy >= minY && hy <= maxY) {
        const beaconPulse = 0.5 + 0.5 * Math.sin(nowMs / 340);
        ctx.beginPath();
        ctx.arc(hx, hy, 24 + beaconPulse * 12, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(56, 189, 248, ${(0.85 - beaconPulse * 0.45).toFixed(2)})`;
        ctx.lineWidth = 3.2;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(hx, hy, 14, 0, Math.PI * 2);
        ctx.fillStyle = "#0284C7";
        ctx.fill();
        ctx.strokeStyle = "#E0F2FE";
        ctx.lineWidth = 2.6;
        ctx.stroke();

        ctx.fillStyle = "#FFFFFF";
        ctx.font = "900 12px sans-serif";
        ctx.fillText("★", hx, hy + 0.5);
      }
    }
    ctx.restore();
  }

  if (!isStrategic) {
    // 4순위: AI 본성 · AI 주둔 군단 이름표 (핵심성/성채 좌표와 겹치는 진영 대표 군주 더미 명패는 생략)
    for (const p of players) {
      if (p.id === myPlayerId) continue;
      if (p.id === "three-lane-blue-lord" || p.id === "three-lane-red-lord") continue;
      if (doesMainCastleOverlapAnyCity(p.homeQ, p.homeR, cities, 1)) continue;
      drawPlayerHomePlate(p, false);
    }
    drawGarrisonedSquadMarkers(
      ctx,
      HEX_SIZE,
      garrisonedSquads,
      getCachedPortrait,
      minX,
      maxX,
      minY,
      maxY,
      labelRegistry,
      "LABELS_ONLY",
      { zoom: camera.zoom, sideFilter: "ENEMY_ONLY" }
    );
  }

  // === PASS 2: 타일 레벨 숫자 & 막사 복귀·재출격 타이머 (경로선·건물 프롭 위 + 이름표 회피!) ===
  const returningToFortSec = new Map<string, number>();
  for (const cm of computedMarches) {
    if (cm.isReturn && !cm.isClashPhase) {
      const k = `${cm.march.targetQ},${cm.march.targetR}`;
      const prev = returningToFortSec.get(k);
      if (prev === undefined || cm.remainSec < prev) {
        returningToFortSec.set(k, cm.remainSec);
      }
    }
  }

  if (!isStrategic) {
    const { allReservedKeys } = buildReservedStructureFootprintKeys({
      cities,
      players,
      activePlot: activeRelocationPlot,
    });
    const occupiedUnitKeys = new Set<string>();
    for (const g of garrisonedSquads) occupiedUnitKeys.add(`${g.q},${g.r}`);
    for (const b of worldBosses) {
      if (b.status === "ALIVE") occupiedUnitKeys.add(`${b.q},${b.r}`);
    }

    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const tile of tiles) {
      const tc = new HexCoord(tile.q, tile.r);
      const { x, y } = tc.toPixel(HEX_SIZE);
      if (x < minX || x > maxX || y < minY || y > maxY) continue;
      const tileKey = `${tile.q},${tile.r}`;

      // 막사(FORT) / 둔전(TUNTIAN): 박스 삭제 → 레퍼런스처럼 깔끔한 외곽선 2글자("막사" / "둔전") + 복귀 중일 때만 밑에 00:14!
      if (tile.buildingType === "FORT" || tile.buildingType === "TUNTIAN") {
        const returnSec = returningToFortSec.get(tileKey);
        const bText = tile.buildingType === "FORT" ? "막사" : "둔전";
        ctx.font = "900 9.5px sans-serif";
        ctx.lineJoin = "round";
        ctx.lineWidth = 3.0;
        ctx.strokeStyle = "rgba(6, 10, 16, 0.92)";
        ctx.strokeText(bText, x, y - HEX_SIZE * 0.54);
        ctx.fillStyle = "#F8FAFC";
        ctx.fillText(bText, x, y - HEX_SIZE * 0.54);
        if (returnSec !== undefined) {
          const rm = Math.floor(returnSec / 60);
          const rs = returnSec % 60;
          const tStr = `${String(rm).padStart(2, "0")}:${String(rs).padStart(2, "0")}`;
          ctx.font = "bold 9px monospace";
          ctx.lineWidth = 2.6;
          ctx.strokeText(tStr, x, y - HEX_SIZE * 0.54 + 11);
          ctx.fillStyle = "#FEF08A";
          ctx.fillText(tStr, x, y - HEX_SIZE * 0.54 + 11);
        }
      }

      // 레퍼런스 스타일 토지 레벨 숫자: 근접(CLOSE) 줌에서는 초반 Lv.1~2 자원지도 표시, 기본 줌은 Lv.3+ 표시 + 자원군별 색상 구분
      if (!showTileLevels) continue;
      const minVisibleResourceLevel = zoomLod.tier === "CLOSE" ? 1 : 3;
      if (
        tile.terrain === "PLAIN" ||
        tile.terrain === "MOUNTAIN" ||
        tile.terrain === "RIVER" ||
        tile.terrain === "CITY" ||
        tile.resourceLevel < minVisibleResourceLevel
      ) {
        continue;
      }
      if (allReservedKeys.has(tileKey)) continue;
      if (occupiedUnitKeys.has(tileKey)) continue;

      const text = `${tile.resourceLevel}`;
      const chosenX = x;
      const chosenY = y + HEX_SIZE * 0.34;
      const boxW = tile.resourceLevel >= 7 ? 24 : 20;
      const boxH = 15;
      const placedLvl = labelRegistry.tryPlace(chosenX - boxW / 2, chosenY - boxH / 2, boxW, boxH, {
        priority: tile.resourceLevel >= 7 ? 1 : 0,
        maxShiftSteps: 0,
        hideOnOverlap: true,
      });
      if (!placedLvl) continue;

      if (tile.resourceLevel >= 7) {
        ctx.fillStyle = "rgba(10, 14, 22, 0.72)";
        ctx.beginPath();
        ctx.roundRect(chosenX - 10, chosenY - 6.5, 20, 13, 4);
        ctx.fill();
      }
      ctx.font = tile.resourceLevel >= 8 ? "900 11px sans-serif" : "bold 10.5px sans-serif";
      ctx.lineJoin = "round";
      ctx.lineWidth = 2.8;
      ctx.strokeStyle = "rgba(6, 10, 16, 0.92)";
      ctx.strokeText(text, chosenX, chosenY);
      ctx.fillStyle = resolveResourceLevelColor(tile.terrain, tile.resourceLevel);
      ctx.fillText(text, chosenX, chosenY);
    }
    ctx.restore();
  }

  // === PASS 3: 부대 스프라이트 · 보스 · 집결 · 행군 유닛 + 도착 타이머 (원거리/천하지도에서 부드럽게 페이드아웃!) ===
  if (zoomLod.unitSpriteAlpha > 0.02) {
    ctx.save();
    ctx.globalAlpha = zoomLod.unitSpriteAlpha;
    drawWorldBossMarkers(ctx, HEX_SIZE, worldBosses, minX, maxX, minY, maxY, nowMs, labelRegistry, "SPRITES_ONLY");
    if (!isStrategic) {
      drawAllianceRallyMarkers(ctx, HEX_SIZE, activeRallies, minX, maxX, minY, maxY, nowMs);
    }
    drawGarrisonedSquadMarkers(
      ctx,
      HEX_SIZE,
      garrisonedSquads,
      getCachedPortrait,
      minX,
      maxX,
      minY,
      maxY,
      labelRegistry,
      "SPRITES_ONLY",
      { zoom: camera.zoom, sideFilter: "ALL" }
    );
    ctx.restore();
  }

  if (!isStrategic && (visibilityMask & VIS_PARTICLES) !== 0) {
    drawBattlefieldParticles({
      ctx,
      hexSize: HEX_SIZE,
      cities,
      activeMarches,
      minX,
      maxX,
      minY,
      maxY,
      nowMs,
    });
  }

  // 도착 타이머 전용 충돌 레지스트리 (내 부대 최우선 등록 → 겹치면 AI/타인 타이머 숨김, 전략/천하지도 전체 숨김!)
  const timerRegistry = new LabelCollisionRegistry();

  for (const cm of computedMarches) {
    if (zoomLod.unitSpriteAlpha <= 0.02) break;
    const { march, originPx, targetPx, isMine, isReturn, isRematch, isDefeatReturn, isClashPhase } = cm;

    if (isClashPhase) {
      // 일반 출진·연전은 목표 타일(targetPx)에서, 귀환 전 교전은 출발 타일(originPx)에서 쌍검 교전!
      const clashPx = isReturn ? originPx : targetPx;
      drawTileBattleClash({
        ctx,
        x: clashPx.x,
        y: clashPx.y,
        march,
        portraitImg: cm.portraitImg,
        progress: cm.clashProgress,
        nowMs,
      });
      continue;
    }

    if (isRematch) {
      drawRematchStandbyMarker(ctx, targetPx.x, targetPx.y, march, cm.portraitImg, cm.remainSec, nowMs);
      continue;
    }

    const dxLine = targetPx.x - originPx.x;
    const dyLine = targetPx.y - originPx.y;
    const lenLine = Math.max(1, Math.hypot(dxLine, dyLine));
    const troopType = squadTroopById?.get(march.squadId);
    const marchUnitImg = getSquadUnitSprite(troopType);
    // #1 에셋 접지: 행군 부대도 1타일 풋프린트 안(50px)으로 축소 + 발밑 y+11 밀착
    const unitSz = Math.round(HEX_SIZE * 1.14);
    const unitGroundY = cm.curY + Math.round(HEX_SIZE * 0.25);

    // 23차 #5: 병종별 행군 움직임(기병 질주 / 보병 행진 / 궁병 경보 / 공병·운송 느린 이동) + 진행 방향 좌우 플립!
    const motion =
      troopType === "CAVALRY"
        ? {
            bounceY: -Math.abs(Math.sin(nowMs / 58)) * 4.4,
            tilt: (dxLine < 0 ? -1 : 1) * 0.14 + Math.sin(nowMs / 65) * 0.06,
            speedLines: true,
          }
        : troopType === "SIEGE"
          ? {
              bounceY: Math.sin(nowMs / 230) * 1.1,
              tilt: Math.sin(nowMs / 250) * 0.03,
              speedLines: false,
            }
          : troopType === "ARCHER"
            ? {
                bounceY: -Math.abs(Math.sin(nowMs / 95)) * 2.5,
                tilt: Math.sin(nowMs / 110) * 0.05,
                speedLines: false,
              }
            : {
                bounceY: -Math.abs(Math.sin(nowMs / 130)) * 2.1,
                tilt: Math.sin(nowMs / 145) * 0.08,
                speedLines: false,
              };
    const facingLeft = dxLine < 0;

    // 23차 #6 · 24차 #8: 행군 먼지 & 발자국/말굽 이동 흔적 — 기본 줌에서 행군 방향이 바로 읽히도록 대비 보강 (줌아웃 시 자연 소멸!)
    if (!isStrategic && zoomLod.unitSpriteAlpha > 0.15) {
      ctx.save();
      ctx.globalAlpha = zoomLod.unitSpriteAlpha;
      const ux = dxLine / lenLine;
      const uy = dyLine / lenLine;
      // 방향성 먼지 꼬리 (부대 뒤쪽에서 퍼지는 황토빛 기류)
      const tailLen = troopType === "CAVALRY" ? 28 : 20;
      const dustGrad = ctx.createLinearGradient(
        cm.curX - ux * 4,
        unitGroundY - uy * 4,
        cm.curX - ux * tailLen,
        unitGroundY - uy * tailLen
      );
      dustGrad.addColorStop(0, "rgba(226, 206, 168, 0.54)");
      dustGrad.addColorStop(1, "rgba(226, 206, 168, 0)");
      ctx.strokeStyle = dustGrad;
      ctx.lineWidth = troopType === "CAVALRY" ? 8.5 : 6.2;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(cm.curX - ux * 4, unitGroundY - 2);
      ctx.lineTo(cm.curX - ux * tailLen, unitGroundY - uy * tailLen);
      ctx.stroke();

      for (let i = 1; i <= 5; i++) {
        const tp = Math.max(0, cm.progress - i * 0.032);
        const fx = originPx.x + dxLine * tp;
        const fy = originPx.y + dyLine * tp;
        const perpX = -uy * (i % 2 === 0 ? 3.2 : -3.2);
        const perpY = ux * (i % 2 === 0 ? 3.2 : -3.2);
        // 발자국 / 말굽 점 (방향성 명확하게)
        ctx.fillStyle = `rgba(92, 68, 42, ${Math.max(0.18, 0.72 - i * 0.11).toFixed(2)})`;
        ctx.beginPath();
        ctx.ellipse(fx + perpX, fy + 10 + perpY, troopType === "CAVALRY" ? 3.0 : 2.2, 1.5, cm.angle, 0, Math.PI * 2);
        ctx.fill();
        // 흩날리는 모래먼지 퍼프
        const puffP = (nowMs / 560 + i * 0.20) % 1;
        const puffR = (troopType === "CAVALRY" ? 4.8 : 3.6) + puffP * 6.8;
        ctx.fillStyle = `rgba(228, 212, 178, ${((1 - puffP) * 0.56).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(fx - ux * (puffP * 11), fy + 8 - puffP * 5.5, puffR, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 23차 #8: 패배 부대 부채꼴 산개 → 각자 경로선으로 막사 귀환 강화 연출!
    if (isDefeatReturn) {
      const fanAngles = [-0.68, 0, 0.68];
      const scatterPhase = cm.progress < 0.28 ? cm.progress / 0.28 : 1 - (cm.progress - 0.28) / 0.72;
      const spreadPx = Math.max(0, Math.sin(Math.min(1, cm.progress * 1.45) * Math.PI)) * 28;
      ctx.save();
      for (let f = 0; f < fanAngles.length; f++) {
        const ang = cm.angle + fanAngles[f]!;
        const sx = cm.curX + Math.cos(ang + Math.PI / 2) * spreadPx * (f - 1) * 0.7;
        const sy = cm.curY + Math.sin(ang + Math.PI / 2) * spreadPx * (f - 1) * 0.7;
        // 각 산개 잔병이 막사 목표까지 돌아가는 주황 점선 경로선
        ctx.strokeStyle = `rgba(251, 146, 60, ${(0.42 * Math.max(0.25, scatterPhase)).toFixed(2)})`;
        ctx.lineWidth = 1.2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(targetPx.x, targetPx.y);
        ctx.stroke();
        ctx.setLineDash([]);
        // 산개 잔병 마커
        ctx.fillStyle = "rgba(234, 88, 12, 0.85)";
        ctx.beginPath();
        ctx.arc(sx, sy + 2, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#FED7AA";
        ctx.lineWidth = 1.0;
        ctx.stroke();
      }
      ctx.restore();
    } else if (isReturn) {
      for (const offset of [0.06, 0.12]) {
        const tp = Math.max(0, cm.progress - offset);
        const tx = originPx.x + dxLine * tp;
        const ty = originPx.y + dyLine * tp;
        ctx.fillStyle = `rgba(59, 130, 246, ${0.30 - offset * 1.6})`;
        ctx.beginPath();
        ctx.arc(tx, ty, 10, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (marchUnitImg) {
      // 기병 질주 속력 잔상선 (런타임 타원 그림자·shadowBlur 전부 제거 · 82.5% 접지 앵커 밀착)
      if (motion.speedLines && !isStrategic) {
        ctx.save();
        ctx.strokeStyle = "rgba(191, 219, 254, 0.58)";
        ctx.lineWidth = 1.4;
        for (const oy of [-8, 0]) {
          ctx.beginPath();
          ctx.moveTo(cm.curX - (dxLine / lenLine) * 14, unitGroundY - 6 + oy);
          ctx.lineTo(cm.curX - (dxLine / lenLine) * 28, unitGroundY - 6 + oy);
          ctx.stroke();
        }
        ctx.restore();
      }

      ctx.save();
      ctx.translate(cm.curX, unitGroundY + motion.bounceY);
      if (facingLeft) ctx.scale(-1, 1);
      ctx.rotate(facingLeft ? -motion.tilt : motion.tilt);
      if (isDefeatReturn) ctx.globalAlpha = 0.85;
      ctx.drawImage(
        marchUnitImg,
        -unitSz / 2,
        -unitSz * MUSE_PROP_ANCHOR_Y,
        unitSz,
        unitSz
      );
      ctx.restore();
    }

    // 전략 줌(0.50x)에서는 이름·타이머를 숨기고 스프라이트 + 경로선만 깔끔히 표시!
    if (isStrategic) continue;

    // 레퍼런스 스타일(꿈토 / 02:44): 병종 원형 배지 · 초상 칩 · 검은 알약 타이머 박스 전부 제거!
    // 부대 스프라이트 머리 바로 위에 깔끔한 외곽선 이름 1단어 + (내 부대만) 바로 아래 MM:SS 타이머!
    const shortName = (march.commanderName ?? "부대").slice(0, 4);
    const rm = Math.floor(cm.remainSec / 60);
    const rs = cm.remainSec % 60;
    const clockStr = `${String(rm).padStart(2, "0")}:${String(rs).padStart(2, "0")}`;
    const labelW = Math.max(40, shortName.length * 11 + 8);
    const labelH = isMine ? 24 : 13;
    const placedTimer = timerRegistry.tryPlace(
      cm.curX - labelW / 2,
      cm.curY - unitSz * 0.76 + motion.bounceY,
      labelW,
      labelH,
      {
        priority: isMine ? LABEL_PRIORITY.MY_UNIT : LABEL_PRIORITY.AI_UNIT,
        maxShiftSteps: isMine ? 2 : 0,
        hideOnOverlap: !isMine,
        gap: 3,
      }
    );
    if (!placedTimer) continue;

    const tx = placedTimer.x + labelW / 2;
    const ty = placedTimer.y + 6;
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    ctx.font = "900 10.5px sans-serif";
    ctx.lineWidth = 3.2;
    ctx.strokeStyle = "rgba(6, 10, 16, 0.94)";
    ctx.strokeText(shortName, tx, ty);
    ctx.fillStyle = isDefeatReturn ? "#FDBA74" : isMine ? "#93C5FD" : "#E9D5FF";
    ctx.fillText(shortName, tx, ty);

    if (isMine) {
      ctx.font = "bold 9.5px monospace";
      ctx.lineWidth = 2.8;
      ctx.strokeText(clockStr, tx, ty + 11.5);
      ctx.fillStyle = isDefeatReturn ? "#FED7AA" : isReturn ? "#A7F3D0" : "#F8FAFC";
      ctx.fillText(clockStr, tx, ty + 11.5);
    }
    ctx.restore();
  }

  // === PASS 3.5: 내 부대 이름표·병력수 & 내 본성 (스프라이트 위에 그려 중앙 밀집 구역 가림 0건 보장!) ===
  if (!isStrategic) {
    const selfOverlayReg = new LabelCollisionRegistry();
    drawGarrisonedSquadMarkers(
      ctx,
      HEX_SIZE,
      garrisonedSquads,
      getCachedPortrait,
      minX,
      maxX,
      minY,
      maxY,
      selfOverlayReg,
      "LABELS_ONLY",
      { zoom: camera.zoom, sideFilter: "FRIENDLY_ONLY" }
    );
    for (const drawSelf of deferredSelfLabelDraws) {
      drawSelf();
    }
  }

  // === PASS 4: 실시간 전투/공성 오버레이 (전략 줌에서는 소형 라벨 숨김!) ===
  if (!isStrategic && (liveMarchArrows.length > 0 || liveClashBursts.length > 0)) {
    drawLiveBattleMarchEvents({
      ctx,
      hexSize: HEX_SIZE,
      liveArrows: liveMarchArrows,
      liveClashes: liveClashBursts,
      getCachedPortrait,
      nowMs,
    });
  }

  if (!isStrategic && siegeBowlingOverlay) {
    drawSiegeAndBowlingOverlay({
      ctx,
      hexSize: HEX_SIZE,
      data: siegeBowlingOverlay,
      getCachedPortrait,
      minX,
      maxX,
      minY,
      maxY,
      nowMs,
      skipStreaks: true,
    });
  }

  // 전략 줌아웃 모드 (축소 단계에서만 고지도 주 대지명, 천하지도에서는 성채 아이콘+레벨만!)
  if (!isWorldAtlas) {
    drawStrategicMacroOverlay({
      ctx,
      hexSize: HEX_SIZE,
      camera,
      cities,
      players,
      minX,
      maxX,
      minY,
      maxY,
      nowMs,
    });
  }

  // === PASS 4.8: 첫 목표 화살표 & 목표 타일 강조 (모든 이름표·스프라이트보다 위에 그려 가림 0건 보장! — B-10) ===
  if (!isStrategic && firstGoalTarget) {
    const { x, y } = new HexCoord(firstGoalTarget.q, firstGoalTarget.r).toPixel(HEX_SIZE);
    if (x >= minX && x <= maxX && y >= minY && y <= maxY) {
      const bob = Math.sin(nowMs / 210) * 5;
      const pulse = 0.62 + 0.38 * Math.sin(nowMs / 260);
      ctx.save();
      drawHexOutline(ctx, x, y, HEX_SIZE - 0.5, `rgba(250, 204, 21, ${pulse.toFixed(2)})`, 3.6);
      const arrowTipY = y - 16 + bob;
      ctx.fillStyle = "#FACC15";
      ctx.strokeStyle = "#120F0A";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(x, arrowTipY);
      ctx.lineTo(x - 12, arrowTipY - 15);
      ctx.lineTo(x - 5, arrowTipY - 15);
      ctx.lineTo(x - 5, arrowTipY - 30);
      ctx.lineTo(x + 5, arrowTipY - 30);
      ctx.lineTo(x + 5, arrowTipY - 15);
      ctx.lineTo(x + 12, arrowTipY - 15);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.font = "900 10px sans-serif";
      const tw = Math.max(124, Math.ceil(ctx.measureText(firstGoalTarget.label).width) + 20);
      const bx = x - tw / 2;
      const by = arrowTipY - 64;
      ctx.fillStyle = "rgba(14, 12, 8, 0.97)";
      ctx.beginPath();
      ctx.roundRect(bx, by, tw, 31, 5);
      ctx.fill();
      ctx.strokeStyle = "#FACC15";
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#FEF08A";
      ctx.fillText(firstGoalTarget.label, x, by + 10.5);
      ctx.font = "bold 8.5px sans-serif";
      ctx.fillStyle = "#A7F3D0";
      ctx.fillText(firstGoalTarget.subLabel, x, by + 22.5);
      ctx.restore();
    }
  }

  // === #11 성벽 4단계 피해 & 1틱 긴장감 + #12 충차 행렬·호위 부대 + #13 도로 건설 3단계 + #14 관문·나루·잔도 지형 장식 ===
  if (!isStrategic) {
    const tileByKey = new Map(tiles.map((t) => [`${t.q},${t.r}`, t]));
    const roadProjByKey = new Map(roadProjects.map((rp) => [`${rp.q},${rp.r}`, rp]));

    ctx.save();
    for (const c of cities) {
      const { x, y } = new HexCoord(c.centerQ, c.centerR).toPixel(HEX_SIZE);
      if (x < minX - 140 || x > maxX + 140 || y < minY - 140 || y > maxY + 140) continue;

      // 3라인 산맥 맵: 3번째 버프성(★ 황금 오라 + 활성 버프) 및 청/홍 핵심성 직접 시각 배지
      const isBuffCity = c.id.endsWith("-c3") || c.name.startsWith("★");
      const isCoreCity = c.id === "core-blue" || c.id === "core-red";
      if (isBuffCity && !isWorldAtlas) {
        // 성채 정식 명패는 drawWorldCityLabels가 하단에 단일 렌더링하므로, 상단 지붕 위로 짧은 버프 배지 1줄만 심플하게 표시
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.font = "800 10.5px sans-serif";
        ctx.lineWidth = 3.2;
        ctx.strokeStyle = "rgba(10, 14, 22, 0.94)";
        ctx.strokeText(c.regionName, x, y - HEX_SIZE * 1.18);
        ctx.fillStyle = c.regionName.includes("+") ? "#4ADE80" : "#FDE68A";
        ctx.fillText(c.regionName, x, y - HEX_SIZE * 1.18);
      } else if (isCoreCity && !isWorldAtlas) {
        const coreHex = c.id === "core-blue" ? "#38BDF8" : "#FB7185";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.font = "900 13px sans-serif";
        ctx.lineWidth = 4;
        ctx.strokeStyle = "rgba(10, 14, 22, 0.95)";
        const label = c.id === "core-blue" ? "🔵 청진영 핵심성 (본진)" : "🔴 홍진영 핵심성 (클릭→공성)";
        const halfLabelW = ctx.measureText(label).width / 2;
        const viewMinX = (-width / 2 - camera.x) / camera.zoom;
        const viewMaxX = (width / 2 - camera.x) / camera.zoom;
        const safePad = 14 / Math.max(0.35, camera.zoom);
        const clampedX = Math.max(viewMinX + halfLabelW + safePad, Math.min(viewMaxX - halfLabelW - safePad, x));
        ctx.strokeText(label, clampedX, y - HEX_SIZE * 1.4);
        ctx.fillStyle = coreHex;
        ctx.fillText(label, clampedX, y - HEX_SIZE * 1.4);
      }

      // #11: 성벽 피해 4단계 시각화 (정상 >70% / 균열 35~70% / 화재 6~35% / 함락 임박·1틱 공방 ≤5%)
      const durRatio = c.currentDurability / Math.max(1, c.maxDurability);
      const isFinalTick = durRatio <= 0.05 || Boolean(c.oneTickReady);
      if (durRatio <= 0.7) {
        // 균열 지그재그 선
        ctx.strokeStyle = "rgba(15, 12, 10, 0.88)";
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(x - 16, y - 4);
        ctx.lineTo(x - 9, y + 3);
        ctx.lineTo(x - 2, y - 2);
        ctx.lineTo(x + 7, y + 5);
        ctx.stroke();
      }
      if (durRatio <= 0.35) {
        // 화재 일렁이는 불꽃 + 연기
        const fPulse = 0.75 + 0.35 * Math.sin(nowMs / 100 + c.centerQ);
        for (const [ox, oy] of [[-14, -6], [12, -4], [0, -14]] as const) {
          ctx.fillStyle = "rgba(251, 146, 60, 0.82)";
          ctx.beginPath();
          ctx.ellipse(x + ox, y + oy, 5 * fPulse, 9 * fPulse, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "rgba(254, 240, 138, 0.9)";
          ctx.beginPath();
          ctx.arc(x + ox, y + oy + 2, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      if (isFinalTick) {
        // 1틱 공방 임박 긴장감 (2:1 등각 지면 붉은 맥동 링 + 진동 배지)
        const warnPulse = 0.55 + 0.45 * Math.sin(nowMs / 140);
        const warnR = HEX_SIZE * (1.42 + warnPulse * 0.14);
        ctx.strokeStyle = `rgba(239, 68, 68, ${warnPulse.toFixed(2)})`;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.ellipse(x, y, warnR, warnR * 0.5, 0, 0, Math.PI * 2);
        ctx.stroke();

        const jitter = Math.sin(nowMs / 45) * 1.4;
        const wText = "⚡ 함락 임박 · 1틱 공방! (근접 투입)";
        ctx.font = "900 9px sans-serif";
        const ww = Math.max(134, Math.ceil(ctx.measureText(wText).width) + 14);
        ctx.fillStyle = "rgba(127, 29, 29, 0.96)";
        ctx.beginPath();
        ctx.roundRect(x - ww / 2 + jitter, y - HEX_SIZE * 1.12, ww, 16, 4);
        ctx.fill();
        ctx.strokeStyle = "#FDE047";
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.fillStyle = "#FEF08A";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(wText, x + jitter, y - HEX_SIZE * 1.12 + 8);
      }

      // #12: 충차 운송 행렬 실제 도로 이동 + 좌우 호위 부대 동행 + 2:1 등각 호위 반경 링!
      const prog = Number(c.convoyProgress ?? 0);
      if (prog <= 0) continue;
      ctx.beginPath();
      ctx.ellipse(x, y, HEX_SIZE * 2.5, HEX_SIZE * 1.25, 0, 0, Math.PI * 2);
      ctx.strokeStyle = c.oneTickReady ? "rgba(52, 211, 153, 0.78)" : "rgba(250, 204, 21, 0.65)";
      ctx.lineWidth = 2.0;
      ctx.setLineDash([8, 6]);
      ctx.stroke();
      ctx.setLineDash([]);

      // 성채 접근 도로 위에서 실제 전진하는 충차 + 호위 부대 3기!
      const ratio = Math.min(1, prog / Math.max(1, c.convoyTarget ?? 100));
      const startConvoyX = x - HEX_SIZE * 2.2;
      const startConvoyY = y + HEX_SIZE * 0.9;
      const ramX = startConvoyX + (x - HEX_SIZE * 0.65 - startConvoyX) * ratio;
      const ramY = startConvoyY + (y + HEX_SIZE * 0.15 - startConvoyY) * ratio;
      const wheelVib = Math.sin(nowMs / 110) * 1.1;

      // 충차 경로선
      ctx.strokeStyle = "rgba(250, 204, 21, 0.65)";
      ctx.lineWidth = 2.4;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(startConvoyX, startConvoyY);
      ctx.lineTo(x, y);
      ctx.stroke();
      ctx.setLineDash([]);

      // 충차 차체 (목재 지붕 + 바퀴)
      ctx.fillStyle = "#78350F";
      ctx.strokeStyle = "#FDE68A";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(ramX - 11, ramY - 6 + wheelVib, 22, 11, 2.5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#FEF08A";
      ctx.font = "900 8px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("충차", ramX, ramY + wheelVib);

      // 주변에 바짝 붙어 동행하는 호위 부대 3기!
      for (const [ex, ey] of [[-16, 4], [16, -2], [0, 12]] as const) {
        const bob = Math.sin(nowMs / 130 + ex) * 1.4;
        ctx.fillStyle = "#1D4ED8";
        ctx.beginPath();
        ctx.arc(ramX + ex, ramY + ey + bob, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 도로 건설 진행 막대 (긴 텍스트 박스 제거) & 병목 지형 벡터 장식만 표시 (하단 텍스트 박스 제거!)
    let strategicBadgeDrawn = 0;
    for (const tile of tiles) {
      if (strategicBadgeDrawn >= 18) break;
      const { x, y } = new HexCoord(tile.q, tile.r).toPixel(HEX_SIZE);
      if (x < minX || x > maxX || y < minY || y > maxY) continue;
      const key = `${tile.q},${tile.r}`;
      const rp = roadProjByKey.get(key);
      if (rp && rp.status === "BUILDING" && rp.currentPoints > 0) {
        const pct = Math.min(99, Math.round((rp.currentPoints / Math.max(1, rp.requiredPoints)) * 100));
        ctx.fillStyle = "rgba(15, 23, 42, 0.7)";
        ctx.fillRect(x - 14, y - 3, 28, 5);
        ctx.fillStyle = "#38BDF8";
        ctx.fillRect(x - 14, y - 3, Math.round(28 * (pct / 100)), 5);
        strategicBadgeDrawn += 1;
        continue;
      }

      const choke = classifyChokepointTile(tile, tileByKey);
      if (choke && choke.kind === "FORD") {
        ctx.strokeStyle = "#92400E";
        ctx.lineWidth = 3.0;
        ctx.beginPath();
        ctx.moveTo(x - 12, y);
        ctx.lineTo(x + 12, y);
        ctx.stroke();
        strategicBadgeDrawn += 1;
      }
    }
    ctx.restore();
  }

  // === PASS 4-B2: 건설 중 / 완공된 주성 이전 '부지' (천하결전 아이소메트릭 공사장 + [🔨 부지] 이름표) ===
  if (activeRelocationPlot && !isWorldAtlas) {
    drawRelocationPlotOverlay({
      ctx,
      plot: activeRelocationPlot,
      minX,
      maxX,
      minY,
      maxY,
      nowMs,
    });
  }

  // === PASS 4-C: 진행 중인 3분 토지 점령 (레퍼런스 스타일: 은은한 원형 링 + 박스 없는 깔끔한 "02:44" 타이머만!) ===
  if (capturingTiles && !isWorldAtlas) {
    const capList = Object.values(capturingTiles);
    for (const cap of capList) {
      const { x, y } = new HexCoord(cap.q, cap.r).toPixel(HEX_SIZE);
      if (x < minX || x > maxX || y < minY || y > maxY) continue;

      const capPct = Math.max(
        0,
        Math.min(1, (nowMs - cap.startedAtMs) / Math.max(1, cap.totalDurationMs))
      );
      const remSec = Math.max(0, Math.ceil((cap.completesAtMs - nowMs) / 1000));
      const remMin = Math.floor(remSec / 60);
      const remRem = remSec % 60;
      const timeLabel = `${String(remMin).padStart(2, "0")}:${String(remRem).padStart(2, "0")}`;

      // 1) 타일 점령 진행 원형 링
      ctx.save();
      ctx.strokeStyle = "rgba(15, 23, 42, 0.55)";
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(x, y, HEX_SIZE * 0.54, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = cap.interceptor && !cap.interceptor.resolved ? "#FACC15" : "#34D399";
      ctx.lineWidth = 2.6;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(x, y, HEX_SIZE * 0.54, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * capPct);
      ctx.stroke();

      // 2) 레퍼런스 스타일: 박스 없이 외곽선 숫자 "02:44"만 깔끔하게!
      ctx.font = "bold 9.5px monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineJoin = "round";
      ctx.lineWidth = 2.8;
      ctx.strokeStyle = "rgba(6, 10, 16, 0.94)";
      ctx.strokeText(timeLabel, x, y - HEX_SIZE * 0.62);
      ctx.fillStyle = "#F8FAFC";
      ctx.fillText(timeLabel, x, y - HEX_SIZE * 0.62);
      ctx.restore();

      // 3) 적 AI 방해 부대 난입 연출 (빨간 점선 접근 → 도착 시 쌍검 방어 교전!)
      const ic = cap.interceptor;
      if (ic && !ic.resolved) {
        const icInBattle = Boolean(ic.battleEndsAtMs && ic.battleEndsAtMs > nowMs);
        if (icInBattle && ic.battleEndsAtMs) {
          const icDur = Math.max(1, ic.battleEndsAtMs - ic.arrivesAtMs);
          const icProg = Math.max(0, Math.min(1, (nowMs - ic.arrivesAtMs) / icDur));
          const bp = ic.battlePreview;
          const syntheticMarch: MarchEntity = {
            id: ic.id,
            seasonId: "",
            playerId: myPlayerId ?? "",
            squadId: cap.squadId,
            actionType: "OCCUPY",
            originQ: ic.originQ,
            originR: ic.originR,
            targetQ: cap.q,
            targetR: cap.r,
            departedAt: new Date(ic.departedAtMs).toISOString(),
            arrivesAt: new Date(ic.arrivesAtMs).toISOString(),
            battleEndsAt: new Date(ic.battleEndsAtMs).toISOString(),
            status: "MARCHING",
            battleOutcome: bp?.playerWins ? "VICTORY" : "DEFEAT",
            commanderName: cap.commanderName,
            commanderPortraitUrl: cap.commanderPortraitUrl,
            battlePreview: bp
              ? {
                  defenderName: ic.attackerName,
                  attackerStartTroops: bp.attackerStartTroops,
                  attackerEndTroops: bp.attackerEndTroops,
                  defenderStartTroops: bp.defenderStartTroops,
                  defenderEndTroops: bp.defenderEndTroops,
                  skillCallout: bp.skillCallout,
                  outcome: bp.playerWins ? "VICTORY" : "DEFEAT",
                  seed: 0,
                }
              : null,
          };
          drawTileBattleClash({
            ctx,
            x,
            y,
            march: syntheticMarch,
            portraitImg: getCachedPortrait(cap.commanderPortraitUrl),
            progress: icProg,
            nowMs,
          });
        } else {
          // 적 방해 부대 접근 경로 + 경고 펄스!
          const origPx = new HexCoord(ic.originQ, ic.originR).toPixel(HEX_SIZE);
          const prog = Math.max(
            0,
            Math.min(1, (nowMs - ic.departedAtMs) / Math.max(1, ic.arrivesAtMs - ic.departedAtMs))
          );
          const icX = origPx.x + (x - origPx.x) * prog;
          const icY = origPx.y + (y - origPx.y) * prog;
          const icRemSec = Math.max(0, Math.ceil((ic.arrivesAtMs - nowMs) / 1000));

          drawAnimatedMarchArrowPath({
            ctx,
            x1: origPx.x,
            y1: origPx.y,
            x2: x,
            y2: y,
            strokeColor: "#EF4444",
            glowColor: "#FECACA",
            lineWidth: 3.4,
            dashed: true,
            nowMs,
            speedDivisor: 15,
            opacity: 0.95,
          });

          // 점령 타일 붉은 경고 맥동 링
          const warnPulse = 0.5 + 0.5 * Math.sin(nowMs / 150);
          ctx.save();
          ctx.strokeStyle = `rgba(239, 68, 68, ${(0.45 + warnPulse * 0.5).toFixed(2)})`;
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.arc(x, y, HEX_SIZE * (0.76 + warnPulse * 0.12), 0, Math.PI * 2);
          ctx.stroke();

          // 접근 중인 적 방해 부대 마커 + 박스 없는 짧은 외곽선 경고("조조 00:18")
          const bob = -Math.abs(Math.sin(nowMs / 85)) * 3.0;
          ctx.fillStyle = "#991B1B";
          ctx.beginPath();
          ctx.arc(icX, icY + bob, 9, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "#FCA5A5";
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.fillStyle = "#FFFFFF";
          ctx.font = "900 8.5px sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText("적", icX, icY + bob + 0.4);

          const warnTxt = `${ic.attackerName.slice(0, 3)} ${icRemSec}s`;
          ctx.font = "900 9.5px sans-serif";
          ctx.lineJoin = "round";
          ctx.lineWidth = 3.0;
          ctx.strokeStyle = "rgba(6, 10, 16, 0.94)";
          ctx.strokeText(warnTxt, icX, icY - 17 + bob);
          ctx.fillStyle = "#FCA5A5";
          ctx.fillText(warnTxt, icX, icY - 17 + bob);
          ctx.restore();
        }
      }
    }
  }

  // === PASS 5 (월드 최상단): 인-월드 연참/천하무쌍 카운터 + #14 타 플레이어 공유 연참 배너 ===
  const sharedStreakEvents: InWorldKillStreakEvent[] = worldKillStreaks
    .filter((ws) => Date.parse(ws.expiresAt) > nowMs)
    .map((ws) => ({
      id: `world-streak-${ws.id}`,
      q: ws.q,
      r: ws.r,
      startMs: Date.parse(ws.createdAt) || nowMs - 500,
      endMs: Date.parse(ws.expiresAt),
      streakCount: ws.streakCount,
      meritEarned: ws.streakCount * 40,
      playerNickname: ws.playerNickname,
      portraitUrl: null,
      skinId: "ZEUS_LIGHTNING",
      isMusou: ws.isMusou,
      tauntMessage: ws.isMusou
        ? `👑 [${ws.playerNickname}] 천하무쌍(天下無雙) ${ws.streakCount}연참!`
        : `🔥 [${ws.playerNickname}] ${ws.streakCount}연참 돌파!`,
    }));
  const allStreaks: InWorldKillStreakEvent[] = [
    ...(siegeBowlingOverlay?.inWorldStreaks ?? EMPTY_INWORLD_STREAKS),
    ...extraInWorldStreaks,
    ...sharedStreakEvents,
  ];
  if (allStreaks.length > 0) {
    drawInWorldKillStreaksV2({
      ctx,
      hexSize: HEX_SIZE,
      streaks: allStreaks,
      getCachedPortrait,
      nowMs,
    });
  }

  // === PASS 5-B: 지도 위 플로팅 텍스트 (점령 완료 · 자원 획득 · 난입 격퇴 · 귀환 완료 도파민 피드백!) ===
  if (floatingTexts.length > 0) {
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const ft of floatingTexts) {
      if (nowMs < ft.startMs || nowMs > ft.endMs) continue;
      const p = Math.max(0, Math.min(1, (nowMs - ft.startMs) / Math.max(1, ft.endMs - ft.startMs)));
      const { x, y } = new HexCoord(ft.q, ft.r).toPixel(HEX_SIZE);
      if (x < minX || x > maxX || y < minY || y > maxY) continue;
      const fy = y - HEX_SIZE * 0.72 - p * 34;
      const alpha = p < 0.75 ? 1 : Math.max(0, 1 - (p - 0.75) / 0.25);
      ctx.globalAlpha = alpha;
      ctx.font = "900 10.5px sans-serif";
      ctx.lineWidth = 3.2;
      ctx.strokeStyle = "rgba(8, 12, 20, 0.94)";
      ctx.strokeText(ft.text, x, fy);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, x, fy);
    }
    ctx.restore();
  }

  ctx.restore();

  // 스크린 공간 주간/황혼/야전 + Day 1·2·3 시네마틱 라이팅 (#16, SAFE_LOW 안전 모드 시 비트마스크 차단)
  if ((visibilityMask & VIS_ATMOSPHERE) !== 0) {
    drawAtmosphereLighting({
      ctx,
      width,
      height,
      hexSize: HEX_SIZE,
      isoY: ISO_Y,
      camera,
      atmosphere,
      seasonDay,
      tiles,
      cities,
      players,
      nowMs,
    });
  }

  if (
    siegeBowlingOverlay &&
    (siegeBowlingOverlay.siegeSites.length > 0 || allStreaks.length > 0)
  ) {
    const cx = width / 2;
    const cy = height / 2;
    const innerR = Math.min(width, height) * 0.28;
    const outerR = Math.max(width, height) * 0.68;
    const spot = ctx.createRadialGradient(cx, cy, innerR, cx, cy, outerR);
    spot.addColorStop(0, "rgba(0, 0, 0, 0)");
    spot.addColorStop(0.62, "rgba(4, 8, 16, 0.22)");
    spot.addColorStop(1, "rgba(2, 6, 14, 0.52)");
    ctx.fillStyle = spot;
    ctx.fillRect(0, 0, width, height);
  }
}
