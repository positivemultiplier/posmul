import type { AllianceRallyEntity, CityEntity, HexTileEntity, MarchEntity, PlayerEntity, WorldBossEntity } from "@/domain/entities/game-models";
import { getRemainingHoldSeconds } from "@/domain/services/city-siege-policy";
import { HexCoord } from "@/domain/value-objects/hex-coord";
import { drawAllianceRallyMarkers, drawWorldBossMarkers } from "./boss-rally-overlay";
import { drawGarrisonedSquadMarkers, drawRematchStandbyMarker, type GarrisonedSquadMarker } from "./garrison-rematch-overlay";
import { drawTileBattleClash } from "./hex-city-models";
import { drawMacroCityRegionColors, drawRoadsAndPreviewPath } from "./macro-region-and-road-overlay";
import type { WorldCameraState } from "./pixi-world-engine";
import { drawAtmosphereLighting, drawBattlefieldParticles, drawStrategicMacroOverlay, type AtmosphereMode } from "./world-atmosphere-overlay";

const HEX_SIZE = 34;
const ISO_Y = 0.86;
const EMPTY_WORLD_BOSSES: ReadonlyArray<WorldBossEntity> = [];
const EMPTY_ACTIVE_RALLIES: ReadonlyArray<AllianceRallyEntity> = [];
const EMPTY_GARRISONED_SQUADS: ReadonlyArray<GarrisonedSquadMarker> = [];

const PROVINCE_LABELS: ReadonlyArray<{
  readonly q: number;
  readonly r: number;
  readonly title: string;
  readonly sub: string;
}> = [
  { q: 20, r: 17, title: "중원 · 낙양", sub: "천하의 심장" },
  { q: 27, r: 7, title: "하북 · 업성", sub: "북방 요새" },
  { q: 9, r: 15, title: "관중 · 장안", sub: "서부 고도" },
  { q: 25, r: 27, title: "예주 · 허창", sub: "중원 거점" },
  { q: 31, r: 33, title: "강동 · 건업", sub: "남부 수상 요충" },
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

function formatShortTimer(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function drawHexOutline(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  strokeStyle: string,
  lineWidth: number
) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const ang = (Math.PI / 180) * (60 * i - 30);
    const px = cx + radius * Math.cos(ang);
    const py = cy + radius * Math.sin(ang);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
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
  drawMacroCityRegionColors({ ctx, hexSize: HEX_SIZE, camera, tiles, cities, players, minX, maxX, minY, maxY });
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

  // 2. 스마트 LOD 토지 레벨 숫자 (자원지·관문에만 깔끔한 숫자 표시, 대도시 지붕 위 숫자 자동 회피!)
  if (showTileLevels && camera.zoom >= 0.65) {
    const bigCityCoords = cities
      .filter((c) => c.tier <= 2)
      .map((c) => new HexCoord(c.centerQ, c.centerR));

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
      // Tier 1 황성(낙양) 지붕 바로 옆에 겹치는 인접 타일 숫자는 숨겨 성채 시인성 극대화
      const tc = new HexCoord(tile.q, tile.r);
      if (bigCityCoords.some((cc) => cc.distanceTo(tc) === 1 && tile.r <= cc.r)) {
        continue;
      }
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

  // 5. 최상단 5대 기부 성채 명패 & 회전 아우라 (절대 아래 타일에 안 잘림!)
  for (const city of cities) {
    const { x, y } = new HexCoord(city.centerQ, city.centerR).toPixel(HEX_SIZE);
    if (x < minX || x > maxX || y < minY || y > maxY) continue;
    const isKing = city.tier === 1;
    const cityLv = isKing ? 10 : city.tier === 2 ? 8 : 6;
    const offsetY = isKing ? HEX_SIZE * 0.85 : city.tier === 2 ? HEX_SIZE * 0.68 : HEX_SIZE * 0.56;

    if (isKing || city.status === "HOLDING") {
      ctx.save();
      ctx.translate(x, y - 4);
      ctx.rotate((nowMs / 7500) % (Math.PI * 2));
      ctx.strokeStyle = city.status === "HOLDING" ? "rgba(248,113,113,0.75)" : "rgba(250,204,21,0.68)";
      ctx.lineWidth = 1.6;
      ctx.setLineDash([7, 4]);
      ctx.beginPath();
      ctx.arc(0, 0, isKing ? 44 : 32, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    const labelW = isKing ? 96 : 84;
    ctx.fillStyle = "rgba(18, 24, 32, 0.94)";
    ctx.beginPath();
    ctx.roundRect(x - labelW / 2, y + offsetY, labelW, 27, 3);
    ctx.fill();
    ctx.strokeStyle = city.status === "HOLDING" ? "#F87171" : "#DFC186";
    ctx.lineWidth = 1.3;
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#FFF7E2";
    ctx.font = isKing ? "bold 11px sans-serif" : "bold 10px sans-serif";
    ctx.fillText(`Lv.${cityLv} ${city.name}`, x, y + offsetY + 9);

    if (city.status === "HOLDING") {
      const remain = getRemainingHoldSeconds(city, nowMs);
      ctx.fillStyle = "#FCA5A5";
      ctx.font = "bold 8.5px monospace";
      ctx.fillText(`수성 ${formatShortTimer(remain)}`, x, y + offsetY + 20.5);
    } else if (city.status === "DONATED") {
      ctx.fillStyle = "#6EE7B7";
      ctx.font = "bold 8.5px sans-serif";
      ctx.fillText("기부확정", x, y + offsetY + 20.5);
    } else {
      ctx.fillStyle = "#F0D395";
      ctx.font = "bold 8.5px sans-serif";
      ctx.fillText(isKing ? "천하 황성" : city.tier === 2 ? "도읍 대성" : "주성 거점", x, y + offsetY + 20.5);
    }
  }

  // 6. 최상단 군주 본성 명패
  for (const p of players) {
    const { x, y } = new HexCoord(p.homeQ, p.homeR).toPixel(HEX_SIZE);
    if (x < minX || x > maxX || y < minY || y > maxY) continue;
    const hallLv = p.buildings.hall ?? 1;
    const tag = p.factionType === "AI" ? p.nickname : `Lv.${hallLv} ${p.nickname}`;
    const w = Math.max(66, tag.length * 7.6 + 14);
    ctx.fillStyle = "rgba(16, 22, 30, 0.94)";
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y + HEX_SIZE * 0.54, w, 18, 3);
    ctx.fill();
    ctx.strokeStyle = p.colorHex;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = "#F8FAFC";
    ctx.font = "bold 9.5px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(tag, x, y + HEX_SIZE * 0.54 + 9);
  }

  // 6-1. 최상단 중원 맵 보스 4종 마커 (오라 · 진홍 배지 · HP바 · 부활 타이머)
  drawWorldBossMarkers(ctx, HEX_SIZE, worldBosses, minX, maxX, minY, maxY, nowMs);

  // 6-2. 최상단 연맹 공성 집결 소집 마커 (황금+크림슨 펄스 링 · 상단 집결 배지)
  drawAllianceRallyMarkers(ctx, HEX_SIZE, activeRallies, minX, maxX, minY, maxY, nowMs);

  // 6-2b. 현지 주둔 부대(GARRISONED) 주장 얼굴 + 이중 방패 링 마커
  drawGarrisonedSquadMarkers(ctx, HEX_SIZE, garrisonedSquads, getCachedPortrait, minX, maxX, minY, maxY);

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

    ctx.save();
    ctx.setLineDash(isReturn ? [10, 4] : [7, 5]);
    ctx.lineDashOffset = -(nowMs / (isReturn ? 18 : 35)) % 14;
    ctx.strokeStyle = isReturn ? "#34D399" : isMine ? "#38BDF8" : "#F87171";
    ctx.lineWidth = isReturn ? 3.0 : 2.6;
    ctx.beginPath();
    ctx.moveTo(originPx.x, originPx.y);
    ctx.lineTo(targetPx.x, targetPx.y);
    ctx.stroke();
    ctx.restore();

    const curX = originPx.x + (targetPx.x - originPx.x) * progress;
    const curY = originPx.y + (targetPx.y - originPx.y) * progress;
    const angle = Math.atan2(targetPx.y - originPx.y, targetPx.x - originPx.x);
    const avatarR = 17;

    if (isReturn) {
      for (const offset of [0.06, 0.12]) {
        const tp = Math.max(0, progress - offset);
        const tx = originPx.x + (targetPx.x - originPx.x) * tp;
        const ty = originPx.y + (targetPx.y - originPx.y) * tp;
        ctx.fillStyle = `rgba(52, 211, 153, ${0.32 - offset * 1.8})`;
        ctx.beginPath();
        ctx.arc(tx, ty, avatarR * 0.72, 0, Math.PI * 2);
        ctx.fill();
      }
    }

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

    ctx.save();
    ctx.beginPath();
    ctx.arc(curX, curY, avatarR - 1, 0, Math.PI * 2);
    ctx.clip();
    if (portraitImg) {
      ctx.drawImage(portraitImg, curX - avatarR, curY - avatarR, avatarR * 2, avatarR * 2);
    } else {
      ctx.fillStyle = isReturn ? "#047857" : isMine ? "#1E3A5F" : "#991B1B";
      ctx.fillRect(curX - avatarR, curY - avatarR, avatarR * 2, avatarR * 2);
      ctx.fillStyle = "#FFFBEB";
      ctx.font = "bold 12px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText((march.commanderName ?? "군").slice(0, 1), curX, curY);
    }
    ctx.restore();

    ctx.strokeStyle = isReturn ? "#34D399" : isMine ? "#FACC15" : "#F87171";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(curX, curY, avatarR, 0, Math.PI * 2);
    ctx.stroke();

    const tagText = `${march.commanderName ?? "부대"} ${isReturn ? "귀환" : "출진"} ${remainSec}s`;
    const tagW = Math.max(66, tagText.length * 6.2 + 12);
    ctx.fillStyle = isReturn ? "rgba(6, 52, 42, 0.94)" : "rgba(14, 20, 30, 0.92)";
    ctx.beginPath();
    ctx.roundRect(curX - tagW / 2, curY + avatarR + 3, tagW, 15, 3);
    ctx.fill();
    ctx.strokeStyle = isReturn ? "#34D399" : isMine ? "rgba(250, 204, 21, 0.78)" : "rgba(248, 113, 113, 0.78)";
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = isReturn ? "#A7F3D0" : "#FEF08A";
    ctx.font = "bold 9px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(tagText, curX, curY + avatarR + 10.5);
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
}
