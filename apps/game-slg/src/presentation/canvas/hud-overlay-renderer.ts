import type {
  AllianceRallyEntity,
  CityEntity,
  HexTileEntity,
  MarchEntity,
  PlayerEntity,
  WorldBossEntity,
} from "@/domain/entities/game-models";
import type { TroopType } from "@/domain/value-objects/troop-type";
import { buildReservedStructureFootprintKeys } from "@/domain/services/map-footprint-policy";
import { HexCoord } from "@/domain/value-objects/hex-coord";
import { MUSE_PROP_ANCHOR_Y } from "../assets/muse-square-assets";
import { drawAllianceRallyMarkers, drawWorldBossMarkers } from "./boss-rally-overlay";
import { drawWorldCityLabels } from "./city-label-overlay";
import {
  drawGarrisonedSquadMarkers,
  drawRematchStandbyMarker,
  getSquadUnitSprite,
  type GarrisonedSquadMarker,
} from "./garrison-rematch-overlay";
import { drawTileBattleClash } from "./hex-city-models";
import { LabelCollisionRegistry } from "./label-layout";
import {
  drawAnimatedMarchArrowPath,
  drawLiveBattleMarchEvents,
  type LiveClashBurstEvent,
  type LiveMarchArrowEvent,
} from "./live-battle-march-overlay";
import { drawMacroCityRegionColors, drawRoadsAndPreviewPath } from "./macro-region-and-road-overlay";
import {
  drawSiegeAndBowlingOverlay,
  type SiegeBowlingOverlayData,
} from "./siege-bowling-vfx-overlay";
import { getHexVertices, MAP_HEX_SIZE, MAP_ISO_Y } from "./map-projection";
import type { WorldCameraState } from "./pixi-world-engine";
import { getTerritoryStyle } from "./territory-palette";
import { drawAtmosphereLighting, drawBattlefieldParticles, drawStrategicMacroOverlay, type AtmosphereMode } from "./world-atmosphere-overlay";

const HEX_SIZE = MAP_HEX_SIZE;
const ISO_Y = MAP_ISO_Y;
const EMPTY_WORLD_BOSSES: ReadonlyArray<WorldBossEntity> = [];
const EMPTY_ACTIVE_RALLIES: ReadonlyArray<AllianceRallyEntity> = [];
const EMPTY_GARRISONED_SQUADS: ReadonlyArray<GarrisonedSquadMarker> = [];
const EMPTY_LIVE_ARROWS: ReadonlyArray<LiveMarchArrowEvent> = [];
const EMPTY_LIVE_CLASHES: ReadonlyArray<LiveClashBurstEvent> = [];

const PROVINCE_LABELS: ReadonlyArray<{
  readonly q: number;
  readonly r: number;
  readonly title: string;
  readonly sub: string;
}> = [
  { q: 20, r: 17, title: "사예 · 낙양", sub: "천하 황성 (5×5)" },
  { q: 27, r: 7, title: "하북 · 업성", sub: "북방 출생주" },
  { q: 9, r: 15, title: "관중 · 장안", sub: "서부 출생주" },
  { q: 25, r: 27, title: "예주 · 허창", sub: "중원 자원주" },
  { q: 26, r: 14, title: "연주 · 복양", sub: "동북 자원주" },
  { q: 33, r: 19, title: "서주 · 하비", sub: "동부 출생주" },
  { q: 7, r: 32, title: "파촉 · 성도", sub: "서남 출생주" },
  { q: 19, r: 33, title: "형주 · 양양", sub: "중남 출생주" },
  { q: 31, r: 33, title: "강동 · 건업", sub: "동남 출생주" },
];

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

function getLevelColor(lv: number): string {
  if (lv >= 9) return "#FDE047";
  if (lv >= 7) return "#FDBA74";
  if (lv >= 5) return "#7DD3FC";
  return "#F1F5F9";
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
  readonly liveMarchArrows?: ReadonlyArray<LiveMarchArrowEvent>;
  readonly liveClashBursts?: ReadonlyArray<LiveClashBurstEvent>;
  readonly siegeBowlingOverlay?: SiegeBowlingOverlayData | null;
  readonly previewRoadSteps?: ReadonlyArray<{ readonly q: number; readonly r: number }>;
  readonly selectedCoord: { readonly q: number; readonly r: number } | null;
  readonly highlightedTileKeys: ReadonlySet<string>;
  readonly showTileLevels: boolean;
  readonly atmosphere?: AtmosphereMode;
  readonly nowMs: number;
}

/**
 * Pass 5 최상단 Retina 2D 오버레이 렌더러 (PixiJS WebGL 지형/성채 위에 별도 레이어로 그림)
 * - 성채 명패·본성 명패·맵 보스·연맹 집결이 아래 타일에 덮여 잘리는 Z-Order 버그 100% 원천 차단!
 * - 스마트 LOD 토지 레벨 숫자(자원지에만 표시, 평야 숫자 도배 제거)
 * - 전장 화염/먼지 파티클 · 전략 줌아웃 고지도 모드 · 주간/황혼/야전 시네마틱 라이팅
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
    liveMarchArrows = EMPTY_LIVE_ARROWS,
    liveClashBursts = EMPTY_LIVE_CLASHES,
    siegeBowlingOverlay = null,
    previewRoadSteps,
    selectedCoord,
    highlightedTileKeys,
    showTileLevels,
    atmosphere = "DAY",
    nowMs,
  } = params;

  ctx.clearRect(0, 0, width, height);
  ctx.save();
  ctx.translate(width / 2 + camera.x, height / 2 + camera.y);
  ctx.scale(camera.zoom, camera.zoom * ISO_Y);

  const margin = HEX_SIZE * 5;
  const minX = (-width / 2 - camera.x) / camera.zoom - margin;
  const maxX = (width / 2 - camera.x) / camera.zoom + margin;
  const minY = (-height / 2 - camera.y) / (camera.zoom * ISO_Y) - margin;
  const maxY = (height / 2 - camera.y) / (camera.zoom * ISO_Y) + margin;

  // 0. 줌아웃 성채 권역 세력색 오버레이 + 줌인 도로 마커 & 자동 도로 개척 경로 미리보기
  drawMacroCityRegionColors({ ctx, hexSize: HEX_SIZE, camera, tiles, cities, players, myPlayerId, minX, maxX, minY, maxY });
  drawRoadsAndPreviewPath({ ctx, hexSize: HEX_SIZE, camera, tiles, previewRoadSteps, selectedCoord, minX, maxX, minY, maxY, nowMs });

  // 1. 주(州) 지역명 워터마크 (전략 줌아웃 모드에서는 금빛 고지도 대지명으로 교대)
  if (camera.zoom >= 0.62) {
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const prov of PROVINCE_LABELS) {
      const { x, y } = new HexCoord(prov.q, prov.r).toPixel(HEX_SIZE);
      if (x < minX || x > maxX || y < minY || y > maxY) continue;
      ctx.fillStyle = "rgba(255, 250, 235, 0.22)";
      ctx.font = "900 18px sans-serif";
      ctx.fillText(prov.title, x, y);
      ctx.fillStyle = "rgba(223, 193, 134, 0.40)";
      ctx.font = "600 9.5px sans-serif";
      ctx.fillText(prov.sub, x, y + 16);
    }
    ctx.restore();
  }

  // 2. 스마트 LOD 토지 레벨 숫자 (자원지·관문에만 깔끔한 숫자 표시, 19/7타일 성채 및 7타일 주성 내부 숫자 자동 숨김!)
  if (showTileLevels && camera.zoom >= 0.65) {
    const { allReservedKeys } = buildReservedStructureFootprintKeys({ cities, players });

    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const tile of tiles) {
      if (
        tile.terrain === "PLAIN" ||
        tile.terrain === "MOUNTAIN" ||
        tile.terrain === "RIVER" ||
        tile.terrain === "CITY" ||
        tile.resourceLevel <= 0
      ) {
        continue;
      }
      // 19타일 황성·7타일 주부·7타일 주성 영지 내부 타일은 숫자를 숨겨 대도시 광장 시인성 극대화
      if (tile.terrain !== "PASS" && allReservedKeys.has(`${tile.q},${tile.r}`)) {
        continue;
      }
      const tc = new HexCoord(tile.q, tile.r);
      const { x, y } = tc.toPixel(HEX_SIZE);
      if (x < minX || x > maxX || y < minY || y > maxY) continue;

      const text = `${tile.resourceLevel}`;
      const lvX = x;
      const lvY = y + HEX_SIZE * 0.37;
      ctx.fillStyle = "rgba(8, 12, 18, 0.84)";
      ctx.beginPath();
      ctx.roundRect(lvX - 9, lvY - 7, 18, 14, 4);
      ctx.fill();
      ctx.font = tile.resourceLevel >= 8 ? "900 11px sans-serif" : "bold 10px sans-serif";
      ctx.fillStyle = getLevelColor(tile.resourceLevel);
      ctx.fillText(text, lvX, lvY + 0.5);

      // 전진 요새(FORT) / 둔전(TUNTIAN) 배지
      if (tile.buildingType === "FORT" || tile.buildingType === "TUNTIAN") {
        const bText = tile.buildingType === "FORT" ? "막사" : "둔전";
        ctx.fillStyle = tile.buildingType === "FORT" ? "rgba(120, 53, 15, 0.92)" : "rgba(6, 78, 59, 0.92)";
        ctx.beginPath();
        ctx.roundRect(x - 14, y - HEX_SIZE * 0.62, 28, 13, 3);
        ctx.fill();
        ctx.fillStyle = "#FEF08A";
        ctx.font = "bold 8.5px sans-serif";
        ctx.fillText(bText, x, y - HEX_SIZE * 0.62 + 6.5);
      }
    }
    ctx.restore();
  }

  // 3. 선택 타일 황금 하이라이트
  if (selectedCoord) {
    const { x, y } = new HexCoord(selectedCoord.q, selectedCoord.r).toPixel(HEX_SIZE);
    drawHexOutline(ctx, x, y, HEX_SIZE - 1, "#FACC15", 2.8);
  }

  // 4. 토지 검색 황금 레이더 핑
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

      ctx.strokeStyle = `rgba(250, 204, 21, ${0.95 - pingP * 0.7})`;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(x, y, HEX_SIZE * (0.45 + pingP * 0.55), 0, Math.PI * 2);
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

  const labelRegistry = new LabelCollisionRegistry();
  const isZoomedOut = camera.zoom < 0.72;

  // === PASS 1 (이름표·명패 레이어 — 스프라이트보다 아래에 그려 가림 방지!) ===
  // 5. 최상단 5대 기부 성채 명패 (줌아웃 시 1줄 도시명만 표시)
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
    minX,
    maxX,
    minY,
    maxY,
    nowMs,
    labelRegistry,
  });

  // 6. 군주 본성 명패 (줌아웃 시 숨겨 지역명·도시명만 깔끔히 유지, AI 세력 이름표와 영토 경계선 색 100% 일치!)
  const myAllianceId = myPlayerId ? players.find((pl) => pl.id === myPlayerId)?.allianceId ?? null : null;
  const playersById = new Map(players.map((pl) => [pl.id, pl]));
  const safeLeft = 14;
  const safeRight = width - 14;
  const safeTop = 108;
  const safeBottom = height - 92;

  if (!isZoomedOut) {
    for (const p of players) {
      const p0 = new HexCoord(p.homeQ, p.homeR).toPixel(HEX_SIZE);
      const p1 = new HexCoord(p.homeQ + 1, p.homeR + 1).toPixel(HEX_SIZE);
      const x = (p0.x + p1.x) * 0.5;
      const y = (p0.y + p1.y) * 0.5;
      if (x < minX || x > maxX || y < minY || y > maxY) continue;

      const centerSx = width / 2 + camera.x + x * camera.zoom;
      const centerSy = height / 2 + camera.y + y * camera.zoom;
      if (centerSx < -40 || centerSx > width + 40 || centerSy < 44 || centerSy > height - 30) continue;

      const style = getTerritoryStyle({
        ownerPlayerId: p.id,
        ownerAllianceId: p.allianceId,
        ownerFactionType: p.factionType,
        ownerAiTier: p.aiTier,
        myPlayerId,
        myAllianceId,
      });
      const hallLv = p.buildings.hall ?? 1;
      const prefix = style.relation === "SELF" ? "[나] " : style.relation === "ALLY" ? "[맹] " : "";
      const tag = p.factionType === "AI" ? `[AI] ${p.nickname}` : `${prefix}Lv.${hallLv} ${p.nickname}`;
      const w = Math.max(70, tag.length * 7.4 + 14);
      const h = 19;

      const halfWpx = (w * camera.zoom) / 2;
      const clampedSx = Math.max(safeLeft + halfWpx, Math.min(safeRight - halfWpx, centerSx));
      const rawDrawX = (clampedSx - width / 2 - camera.x) / camera.zoom - w / 2;
      const rawTopY = y + HEX_SIZE * 0.88;
      const rawTopSy = height / 2 + camera.y + rawTopY * camera.zoom;
      const clampedTopSy = Math.max(safeTop, Math.min(safeBottom - h * camera.zoom, rawTopSy));
      const clampedTopY = (clampedTopSy - height / 2 - camera.y) / camera.zoom;
      const placed = labelRegistry.place(rawDrawX, clampedTopY, w, h);
      const drawX = placed.x + w / 2;
      const drawTopY = placed.y;

      ctx.fillStyle = "rgba(14, 20, 28, 0.94)";
      ctx.beginPath();
      ctx.roundRect(placed.x, drawTopY, w, h, 3);
      ctx.fill();
      ctx.strokeStyle = style.hex;
      ctx.lineWidth = style.relation === "SELF" ? 1.8 : 1.5;
      ctx.stroke();

      ctx.fillStyle = style.relation === "SELF" ? "#E0F2FE" : style.hex;
      ctx.font = "bold 9.5px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(tag, drawX, drawTopY + h / 2);
    }

    // 보스·주둔 부대 이름표 레이어 (Pass 1)
    drawWorldBossMarkers(ctx, HEX_SIZE, worldBosses, minX, maxX, minY, maxY, nowMs, labelRegistry, "LABELS_ONLY");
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
      "LABELS_ONLY"
    );
  }

  // === PASS 2 (부대 스프라이트·집결·행군·전투 VFX — 항상 이름표보다 위에 그려짐!) ===
  drawWorldBossMarkers(ctx, HEX_SIZE, worldBosses, minX, maxX, minY, maxY, nowMs, labelRegistry, "SPRITES_ONLY");
  drawAllianceRallyMarkers(ctx, HEX_SIZE, activeRallies, minX, maxX, minY, maxY, nowMs);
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
    "SPRITES_ONLY"
  );

  // 6-3. 전장 시네마틱 파티클 (공성 성채 화염 불티/연기 · 행군 말발굽 먼지 구름)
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

  // 7. 3단계 왕복 행군 (출진 → 실시간 쌍검 교전 → 2배속 고속 귀환)
  for (const march of activeMarches) {
    const originPx = new HexCoord(march.originQ, march.originR).toPixel(HEX_SIZE);
    const targetPx = new HexCoord(march.targetQ, march.targetR).toPixel(HEX_SIZE);
    const startMs = new Date(march.departedAt).getTime();
    const battleEndsMs = march.battleEndsAt ? new Date(march.battleEndsAt).getTime() : startMs;
    const endMs = new Date(march.arrivesAt).getTime();
    const isMine = march.playerId === myPlayerId;
    const isReturn = march.actionType === "RETURN";
    const isRematch = march.actionType === "REMATCH";
    const portraitImg = getCachedPortrait(march.commanderPortraitUrl);

    if ((isReturn || isRematch) && nowMs < battleEndsMs) {
      const clashProgress = Math.max(0, Math.min(1, (nowMs - startMs) / Math.max(1, battleEndsMs - startMs)));
      const clashPx = isRematch ? targetPx : originPx;
      drawTileBattleClash({ ctx, x: clashPx.x, y: clashPx.y, march, portraitImg, progress: clashProgress, nowMs });
      continue;
    }

    if (isRematch) {
      const remainSec = Math.max(0, Math.ceil((endMs - nowMs) / 1000));
      drawRematchStandbyMarker(ctx, targetPx.x, targetPx.y, march, portraitImg, remainSec, nowMs);
      continue;
    }

    const moveStartMs = isReturn ? battleEndsMs : startMs;
    const progress = Math.max(0, Math.min(1, (nowMs - moveStartMs) / Math.max(1, endMs - moveStartMs)));
    const remainSec = Math.max(0, Math.ceil((endMs - nowMs) / 1000));

    const marchOwner = playersById.get(march.playerId);
    const marchStyle = getTerritoryStyle({
      ownerPlayerId: march.playerId,
      ownerAllianceId: marchOwner?.allianceId,
      ownerFactionType: marchOwner?.factionType ?? (isMine ? "USER" : "AI"),
      ownerAiTier: marchOwner?.aiTier,
      myPlayerId,
      myAllianceId,
    });
    const isDefeatReturn = isReturn && march.battleOutcome === "DEFEAT";

    // 7. 행군 경로선: 아군 파란 실선(#3B82F6) + 방향 화살표 / 패배 귀환은 동일 경로선 유지
    drawAnimatedMarchArrowPath({
      ctx,
      x1: originPx.x,
      y1: originPx.y,
      x2: targetPx.x,
      y2: targetPx.y,
      strokeColor: isDefeatReturn ? "#FB923C" : isMine ? "#3B82F6" : marchStyle.hex,
      glowColor: isDefeatReturn ? "#FDE68A" : isMine ? "#93C5FD" : "#FFFFFF",
      lineWidth: isMine ? 3.4 : 2.8,
      dashed: isDefeatReturn,
      nowMs,
      speedDivisor: isReturn ? 16 : 24,
    });

    // 패배 귀환 시 산개 곡선 오프셋 + 먼지/꺾인 깃발 산개 연출
    const dxLine = targetPx.x - originPx.x;
    const dyLine = targetPx.y - originPx.y;
    const lenLine = Math.max(1, Math.hypot(dxLine, dyLine));
    const scatterArc = isDefeatReturn ? Math.sin(progress * Math.PI) * 20 : 0;
    const curX = originPx.x + dxLine * progress + (-dyLine / lenLine) * scatterArc;
    const curY = originPx.y + dyLine * progress + (dxLine / lenLine) * scatterArc;
    const angle = Math.atan2(dyLine, dxLine);
    const marchUnitImg = getSquadUnitSprite(squadTroopById?.get(march.squadId));
    const avatarR = marchUnitImg ? 10.5 : 17;
    const unitSz = Math.round(HEX_SIZE * 1.52);

    // 10. 행군 중 부대 스프라이트 이동 애니메이션 (위아래 발걸음 바운스 + 미세 기울기)
    const walkPhase = nowMs / 125 + (march.id.charCodeAt(march.id.length - 1) || 0);
    const bounceY = -Math.abs(Math.sin(walkPhase)) * 4.5;
    const tiltRad = Math.sin(walkPhase) * 0.055;

    if (isDefeatReturn) {
      // 패배 산개 먼지·잔상 트레일 3갈래
      for (const offset of [0.05, 0.11, 0.17]) {
        const tp = Math.max(0, progress - offset);
        const arc = Math.sin(tp * Math.PI) * 20;
        const tx = originPx.x + dxLine * tp + (-dyLine / lenLine) * arc;
        const ty = originPx.y + dyLine * tp + (dxLine / lenLine) * arc;
        ctx.fillStyle = `rgba(251, 146, 60, ${Math.max(0.08, 0.36 - offset * 1.6).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(tx, ty + 4, 7 + offset * 18, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (isReturn) {
      for (const offset of [0.06, 0.12]) {
        const tp = Math.max(0, progress - offset);
        const tx = originPx.x + dxLine * tp;
        const ty = originPx.y + dyLine * tp;
        ctx.fillStyle = `rgba(59, 130, 246, ${0.30 - offset * 1.6})`;
        ctx.beginPath();
        ctx.arc(tx, ty, 10, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 7-a. 이름표는 스프라이트 아래에 먼저 그림 (Pass 순서 준수)
    if (!isZoomedOut) {
      const tagText = `${march.commanderName ?? "부대"} ${isDefeatReturn ? "패퇴" : isReturn ? "귀환" : "행군"}`;
      const tagW = Math.max(64, tagText.length * 6.4 + 12);
      const placedTag = labelRegistry.place(curX - tagW / 2, curY + 12, tagW, 15);
      ctx.fillStyle = isDefeatReturn ? "rgba(69, 18, 10, 0.94)" : "rgba(14, 20, 30, 0.92)";
      ctx.beginPath();
      ctx.roundRect(placedTag.x, placedTag.y, tagW, 15, 3);
      ctx.fill();
      ctx.strokeStyle = isDefeatReturn ? "#FB923C" : isMine ? "#60A5FA" : marchStyle.hex;
      ctx.lineWidth = 1.1;
      ctx.stroke();

      ctx.fillStyle = isDefeatReturn ? "#FED7AA" : isMine ? "#DBEAFE" : marchStyle.hex;
      ctx.font = "bold 8.5px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(tagText, placedTag.x + tagW / 2, placedTag.y + 7.5);
    }

    // 7-b. 이동 중인 부대 스프라이트 (바운스 + 기울기 애니메이션)
    if (marchUnitImg) {
      ctx.fillStyle = "rgba(4, 7, 6, 0.45)";
      ctx.beginPath();
      ctx.ellipse(curX + 1, curY + 6, 18, 7.5, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.translate(curX, curY + 5 + bounceY);
      ctx.rotate(tiltRad);
      if (isDefeatReturn) ctx.globalAlpha = 0.85;
      ctx.shadowColor = isDefeatReturn
        ? "rgba(251, 146, 60, 0.72)"
        : isMine
          ? "rgba(96, 165, 250, 0.78)"
          : "rgba(232, 121, 249, 0.65)";
      ctx.shadowBlur = 6;
      ctx.drawImage(
        marchUnitImg,
        -unitSz / 2,
        -unitSz * MUSE_PROP_ANCHOR_Y,
        unitSz,
        unitSz
      );
      ctx.restore();
    }

    const chipX = marchUnitImg ? curX - unitSz * 0.32 : curX;
    const chipY = marchUnitImg ? curY - unitSz * 0.46 + bounceY : curY + bounceY;

    if (!marchUnitImg) {
      ctx.save();
      ctx.translate(curX, curY + bounceY);
      ctx.rotate(angle);
      ctx.fillStyle = isMine ? "#3B82F6" : marchStyle.hex;
      ctx.beginPath();
      ctx.moveTo(avatarR + 8, 0);
      ctx.lineTo(avatarR + 1, -5);
      ctx.lineTo(avatarR + 1, 5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    ctx.save();
    ctx.beginPath();
    ctx.arc(chipX, chipY, avatarR - 1, 0, Math.PI * 2);
    ctx.clip();
    if (portraitImg) {
      ctx.drawImage(portraitImg, chipX - avatarR, chipY - avatarR, avatarR * 2, avatarR * 2);
    } else {
      ctx.fillStyle = isDefeatReturn ? "#9A3412" : isMine ? "#1D4ED8" : "#581C87";
      ctx.fillRect(chipX - avatarR, chipY - avatarR, avatarR * 2, avatarR * 2);
      ctx.fillStyle = "#FFFBEB";
      ctx.font = "bold 10.5px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText((march.commanderName ?? "군").slice(0, 1), chipX, chipY);
    }
    ctx.restore();

    ctx.strokeStyle = isDefeatReturn ? "#FB923C" : isMine ? "#60A5FA" : marchStyle.hex;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(chipX, chipY, avatarR, 0, Math.PI * 2);
    ctx.stroke();

    // 11. 도착 타이머를 부대 바로 위에 고대비 캡슐로 표시
    const timerText = `⏱ ${remainSec}s`;
    ctx.font = "900 8.5px monospace";
    const timerW = Math.max(38, Math.ceil(ctx.measureText(timerText).width) + 10);
    const timerY = curY - unitSz * 0.78 + bounceY;
    ctx.fillStyle = "rgba(8, 12, 20, 0.92)";
    ctx.beginPath();
    ctx.roundRect(curX - timerW / 2, timerY, timerW, 14, 7);
    ctx.fill();
    ctx.strokeStyle = isDefeatReturn ? "#FB923C" : isMine ? "#60A5FA" : marchStyle.hex;
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.fillStyle = "#FEF08A";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(timerText, curX, timerY + 7.2);
  }

  // 7-0. 실시간 연참 돌격 화살표 · 패배 적군 본성 강제 귀환("집으로 보내기!") 이동 · 쌍검 충돌 불꽃
  if (liveMarchArrows.length > 0 || liveClashBursts.length > 0) {
    drawLiveBattleMarchEvents({
      ctx,
      hexSize: HEX_SIZE,
      liveArrows: liveMarchArrows,
      liveClashes: liveClashBursts,
      getCachedPortrait,
      nowMs,
    });
  }

  // 7-0b. 공성병기 · 도로 건설 · 전방 막사 · 수비병 NPC 성내 귀환 · 볼링 스트라이크 산개 · 인월드 연참 VFX
  if (siegeBowlingOverlay) {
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
    });
  }

  // 7-1. 전략 줌아웃 모드 (zoom < 0.62): 웅장한 금빛 고지도 대지명 + 세력별 대형 깃발 배지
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

  ctx.restore();

  // 8. 스크린 공간 주간/황혼/야전 시네마틱 라이팅 · 야전 성화 글로우 · 비네팅
  drawAtmosphereLighting({
    ctx,
    width,
    height,
    hexSize: HEX_SIZE,
    isoY: ISO_Y,
    camera,
    atmosphere,
    tiles,
    cities,
    players,
    nowMs,
  });

  // 9. 공성·연참 시네마틱 스포트라이트 비네트 (외곽 지형 노이즈 억제 -> 중앙 화염·행군선·연참 발광 대비 극대화!)
  if (
    siegeBowlingOverlay &&
    (siegeBowlingOverlay.siegeSites.length > 0 || siegeBowlingOverlay.inWorldStreaks.length > 0)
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
