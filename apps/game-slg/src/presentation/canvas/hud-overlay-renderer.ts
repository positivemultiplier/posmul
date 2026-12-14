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
      ctx.font = tile.resourceLevel >= 8 ? "900 12px sans-serif" : "bold 11px sans-serif";
      ctx.lineWidth = 3.2;
      ctx.strokeStyle = "rgba(10, 14, 18, 0.9)";
      ctx.strokeText(text, x, y + HEX_SIZE * 0.36);
      ctx.fillStyle = getLevelColor(tile.resourceLevel);
      ctx.fillText(text, x, y + HEX_SIZE * 0.36);

      // 전진 요새(FORT) / 둔전(TUNTIAN) 배지
      if (tile.buildingType === "FORT" || tile.buildingType === "TUNTIAN") {
        const bText = tile.buildingType === "FORT" ? "요새" : "둔전";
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

  // 5. 최상단 5대 기부 성채 명패 · 회전 아우라 · 수비군/내구도 바 · 공성 화염 배지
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

  // 6. 최상단 군주 본성 명패 (2×2 주성 중심 하단 바깥 배치 + HUD/화면 가장자리/충돌 클램핑)
  const myAllianceId = myPlayerId ? players.find((pl) => pl.id === myPlayerId)?.allianceId ?? null : null;
  const safeLeft = 14;
  const safeRight = width - 14;
  const safeTop = 108;
  const safeBottom = height - 92;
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
    ctx.lineWidth = style.relation === "SELF" ? 1.8 : 1.3;
    ctx.stroke();

    ctx.fillStyle = style.relation === "SELF" ? "#E0F2FE" : style.relation === "ENEMY_USER" ? "#FECACA" : "#F8FAFC";
    ctx.font = "bold 9.5px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(tag, drawX, drawTopY + h / 2);
  }

  // 6-1. 최상단 중원 맵 보스 4종 마커 (병종 스프라이트 · 명패 충돌 회피)
  drawWorldBossMarkers(ctx, HEX_SIZE, worldBosses, minX, maxX, minY, maxY, nowMs, labelRegistry);

  // 6-2. 최상단 연맹 공성 집결 소집 마커
  drawAllianceRallyMarkers(ctx, HEX_SIZE, activeRallies, minX, maxX, minY, maxY, nowMs);

  // 6-2b. 현지 주둔 부대(GARRISONED) 병종 스프라이트 + 좌상단 초상 칩 + 하단 명패
  drawGarrisonedSquadMarkers(
    ctx,
    HEX_SIZE,
    garrisonedSquads,
    getCachedPortrait,
    minX,
    maxX,
    minY,
    maxY,
    labelRegistry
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

    drawAnimatedMarchArrowPath({
      ctx,
      x1: originPx.x,
      y1: originPx.y,
      x2: targetPx.x,
      y2: targetPx.y,
      strokeColor: isReturn ? "#34D399" : isMine ? "#38BDF8" : "#F87171",
      glowColor: isReturn ? "#A7F3D0" : isMine ? "#FEF08A" : "#FECACA",
      lineWidth: isReturn ? 3.2 : 3.0,
      dashed: isReturn,
      nowMs,
      speedDivisor: isReturn ? 16 : 24,
    });

    const curX = originPx.x + (targetPx.x - originPx.x) * progress;
    const curY = originPx.y + (targetPx.y - originPx.y) * progress;
    const angle = Math.atan2(targetPx.y - originPx.y, targetPx.x - originPx.x);
    const marchUnitImg = getSquadUnitSprite(squadTroopById?.get(march.squadId));
    const avatarR = marchUnitImg ? 11 : 17;
    const unitSz = Math.round(HEX_SIZE * 1.48);

    if (isReturn) {
      for (const offset of [0.06, 0.12]) {
        const tp = Math.max(0, progress - offset);
        const tx = originPx.x + (targetPx.x - originPx.x) * tp;
        const ty = originPx.y + (targetPx.y - originPx.y) * tp;
        ctx.fillStyle = `rgba(52, 211, 153, ${0.32 - offset * 1.8})`;
        ctx.beginPath();
        ctx.arc(tx, ty, 11, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (marchUnitImg) {
      ctx.fillStyle = "rgba(4, 7, 6, 0.45)";
      ctx.beginPath();
      ctx.ellipse(curX + 1, curY + 5, 18, 7.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.save();
      ctx.shadowColor = isReturn
        ? "rgba(110, 231, 183, 0.65)"
        : isMine
          ? "rgba(125, 211, 252, 0.72)"
          : "rgba(252, 165, 165, 0.65)";
      ctx.shadowBlur = 6;
      ctx.drawImage(
        marchUnitImg,
        curX - unitSz / 2,
        curY + 5 - unitSz * MUSE_PROP_ANCHOR_Y,
        unitSz,
        unitSz
      );
      ctx.restore();
    }

    const chipX = marchUnitImg ? curX - unitSz * 0.32 : curX;
    const chipY = marchUnitImg ? curY - unitSz * 0.46 : curY;

    if (!marchUnitImg) {
      ctx.save();
      ctx.translate(curX, curY);
      ctx.rotate(angle);
      ctx.fillStyle = isReturn ? "#34D399" : isMine ? "#FACC15" : "#EF4444";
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
      ctx.fillStyle = isReturn ? "#047857" : isMine ? "#1E3A5F" : "#991B1B";
      ctx.fillRect(chipX - avatarR, chipY - avatarR, avatarR * 2, avatarR * 2);
      ctx.fillStyle = "#FFFBEB";
      ctx.font = "bold 11px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText((march.commanderName ?? "군").slice(0, 1), chipX, chipY);
    }
    ctx.restore();

    ctx.strokeStyle = isReturn ? "#34D399" : isMine ? "#FACC15" : "#F87171";
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(chipX, chipY, avatarR, 0, Math.PI * 2);
    ctx.stroke();

    const tagText = `${march.commanderName ?? "부대"} ${isReturn ? "귀환" : "출진"} ${remainSec}s`;
    const tagW = Math.max(66, tagText.length * 6.2 + 12);
    const placedTag = labelRegistry.place(curX - tagW / 2, curY + 11, tagW, 15);
    ctx.fillStyle = isReturn ? "rgba(6, 52, 42, 0.94)" : "rgba(14, 20, 30, 0.92)";
    ctx.beginPath();
    ctx.roundRect(placedTag.x, placedTag.y, tagW, 15, 3);
    ctx.fill();
    ctx.strokeStyle = isReturn ? "#34D399" : isMine ? "rgba(250, 204, 21, 0.78)" : "rgba(248, 113, 113, 0.78)";
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = isReturn ? "#A7F3D0" : "#FEF08A";
    ctx.font = "bold 9px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(tagText, placedTag.x + tagW / 2, placedTag.y + 7.5);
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
