import type { CityEntity, HexTileEntity, PlayerEntity } from "@/domain/entities/game-models";
import { getCheonhaS1Gates } from "@/domain/services/cheonha-s1-world.service";
import { S1_PROVINCE_REGIONS, S1_TIER_RADIUS_RATIOS } from "@/domain/services/s1-province-map";
import { HexCoord, SQUARE_DIRECTIONS } from "@/domain/value-objects/hex-coord";
import { resolveAtlasCityDisplayLevel } from "./hud-overlay-helpers";
import { DIR_TO_SQUARE_EDGE, getHexVertices } from "./map-projection";
import { getTerritoryStyle } from "./territory-palette";

export interface DrawWorldAtlasOverlayParams {
  readonly ctx: CanvasRenderingContext2D;
  readonly hexSize: number;
  readonly alpha: number;
  readonly tiles: ReadonlyArray<HexTileEntity>;
  readonly cities: ReadonlyArray<CityEntity>;
  readonly playersById: ReadonlyMap<string, PlayerEntity>;
  readonly myPlayerId: string | null;
  readonly myAllianceId: string | null;
  readonly mapSize: number;
  readonly nowMs: number;
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
}

/**
 * 천하지도(최대 축소 WORLD_ATLAS) 전용 오버레이 패스:
 * 1) 세력 색면 + 외곽 점선 경계선
 * 2) 세력색 성채 아이콘 + S1/레거시 레벨 배지
 * 3) 천하결전 S1 9대 관문 다이아몬드 마커
 * 4) 내 본성 위치 맥동 비컨
 */
export function drawWorldAtlasOverlay(params: DrawWorldAtlasOverlayParams): void {
  const {
    ctx,
    hexSize,
    alpha,
    tiles,
    cities,
    playersById,
    myPlayerId,
    myAllianceId,
    mapSize,
    nowMs,
    minX,
    maxX,
    minY,
    maxY,
  } = params;

  if (alpha <= 0.02) return;

  ctx.save();
  ctx.globalAlpha = alpha;

  // 1) 세력 색면 + 외곽 점선 경계선 (setLineDash)
  const ownerGroupByCoord = new Map<string, string>();
  for (const tile of tiles) {
    if (!tile.ownerPlayerId) continue;
    const owner = playersById.get(tile.ownerPlayerId);
    const grp = tile.ownerAllianceId ?? owner?.allianceId ?? tile.ownerPlayerId;
    ownerGroupByCoord.set(`${tile.q},${tile.r}`, grp);
  }

  // 세력 색상별 단일 배치 Path로 합쳐 WORLD_ATLAS 최대 축소 시 수천 회 drawCall 프리즈 제거
  const fillByColor = new Map<string, Array<{ readonly x: number; readonly y: number }>>();
  const borderByColor = new Map<
    string,
    Array<readonly [number, number, number, number]>
  >();

  for (const tile of tiles) {
    if (!tile.ownerPlayerId) continue;
    const { x, y } = new HexCoord(tile.q, tile.r).toPixel(hexSize);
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

    let fillBucket = fillByColor.get(st.hex);
    if (!fillBucket) {
      fillBucket = [];
      fillByColor.set(st.hex, fillBucket);
    }
    fillBucket.push({ x, y });

    const myGrp = ownerGroupByCoord.get(`${tile.q},${tile.r}`);
    const verts = getHexVertices(x, y, hexSize);
    for (let i = 0; i < SQUARE_DIRECTIONS.length; i++) {
      const d = SQUARE_DIRECTIONS[i]!;
      const nGrp = ownerGroupByCoord.get(`${tile.q + d.dq},${tile.r + d.dr}`);
      if (nGrp === myGrp) continue;
      const edge = DIR_TO_SQUARE_EDGE[i];
      if (!edge) continue;
      const p1 = verts[edge[0]];
      const p2 = verts[edge[1]];
      if (!p1 || !p2) continue;
      let edgeBucket = borderByColor.get(st.hex);
      if (!edgeBucket) {
        edgeBucket = [];
        borderByColor.set(st.hex, edgeBucket);
      }
      edgeBucket.push([p1.x, p1.y, p2.x, p2.y]);
    }
  }

  ctx.globalAlpha = alpha * 0.42;
  for (const [hexColor, points] of fillByColor) {
    ctx.fillStyle = hexColor;
    ctx.beginPath();
    for (const pt of points) {
      const verts = getHexVertices(pt.x, pt.y, hexSize);
      ctx.moveTo(verts[0]!.x, verts[0]!.y);
      ctx.lineTo(verts[1]!.x, verts[1]!.y);
      ctx.lineTo(verts[2]!.x, verts[2]!.y);
      ctx.lineTo(verts[3]!.x, verts[3]!.y);
      ctx.closePath();
    }
    ctx.fill();
  }

  ctx.globalAlpha = alpha * 0.95;
  ctx.lineWidth = 3.2;
  ctx.setLineDash([7, 5]);
  for (const [hexColor, segments] of borderByColor) {
    ctx.strokeStyle = hexColor;
    ctx.beginPath();
    for (const [x1, y1, x2, y2] of segments) {
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
    }
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // 1.5) 천하결전 S1 1존·2존·3존 동심원 권역 경계선 & 10주 권역명 · 자원 레벨대 워터마크
  const isCheonhaS1 = cities.some((c) => c.code.startsWith("S1_"));
  if (isCheonhaS1) {
    const half = mapSize / 2;
    const drawTierRing = (radiusRatio: number, stroke: string, dash: number[]) => {
      const rTiles = radiusRatio * half;
      ctx.save();
      ctx.beginPath();
      const steps = 64;
      for (let i = 0; i <= steps; i++) {
        const angle = (i / steps) * Math.PI * 2;
        const rq = half + Math.cos(angle) * rTiles;
        const rr = half + Math.sin(angle) * rTiles;
        const pt = new HexCoord(rq, rr).toPixel(hexSize);
        if (i === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      }
      ctx.closePath();
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 3.2;
      ctx.setLineDash(dash);
      ctx.stroke();
      ctx.restore();
    };

    // 3존(사예) · 2존(자원주) 경계 동심원
    ctx.globalAlpha = alpha * 0.72;
    drawTierRing(S1_TIER_RADIUS_RATIOS.SILI_CORE, "rgba(251, 191, 36, 0.85)", [14, 10]);
    drawTierRing(S1_TIER_RADIUS_RATIOS.RESOURCE, "rgba(52, 211, 153, 0.72)", [12, 10]);

    // 10주 권역명 + 존/자원 레벨대 배지
    ctx.globalAlpha = alpha * 0.94;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const region of S1_PROVINCE_REGIONS) {
      const rq = Math.round(region.centerRatioQ * (mapSize - 1));
      const rr = Math.round(region.centerRatioR * (mapSize - 1));
      const { x, y } = new HexCoord(rq, rr).toPixel(hexSize);
      if (x < minX || x > maxX || y < minY || y > maxY) continue;

      const zoneMeta =
        region.tier === "SILI_CORE"
          ? "3존 · Lv.6~10"
          : region.tier === "RESOURCE"
            ? "2존 · Lv.4~9"
            : "1존 · Lv.1~7";
      const labelY = y - 34;

      ctx.font = region.tier === "SILI_CORE" ? "900 22px serif" : "900 18px serif";
      ctx.lineWidth = 5;
      ctx.strokeStyle = "rgba(8, 12, 20, 0.92)";
      ctx.strokeText(region.name, x, labelY);
      ctx.fillStyle = region.accentColor;
      ctx.fillText(region.name, x, labelY);

      ctx.font = "800 11px sans-serif";
      const metaW = Math.ceil(ctx.measureText(zoneMeta).width) + 14;
      ctx.fillStyle = "rgba(10, 14, 22, 0.82)";
      ctx.beginPath();
      ctx.roundRect(x - metaW / 2, labelY + 13, metaW, 16, 4);
      ctx.fill();
      ctx.strokeStyle = region.accentColor;
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.fillStyle = "#F8FAFC";
      ctx.fillText(zoneMeta, x, labelY + 21);
    }
  }

  // 2) 세력색 벡터 성곽 심볼 + 레벨 숫자 (OS 이모지 제거 → 전 플랫폼 일관 렌더링)
  ctx.globalAlpha = alpha;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const c of cities) {
    const { x, y } = new HexCoord(c.centerQ, c.centerR).toPixel(hexSize);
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

    // 깔끔한 벡터 성곽 지붕 + 성문 실루엣
    ctx.fillStyle = "#0B1120";
    ctx.beginPath();
    ctx.moveTo(x, y - 12);
    ctx.lineTo(x + 9, y - 6);
    ctx.lineTo(x + 6, y - 6);
    ctx.lineTo(x + 7, y + 1);
    ctx.lineTo(x - 7, y + 1);
    ctx.lineTo(x - 6, y - 6);
    ctx.lineTo(x - 9, y - 6);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#FFFFFF";
    ctx.font = "900 12px monospace";
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = "#0B1120";
    ctx.strokeText(`${lv}`, x, y + 10);
    ctx.fillText(`${lv}`, x, y + 10);
  }

  // 3) 천하결전 S1 9대 관문(전략 요충지) 다이아몬드 마커 + 관문 이름표
  if (isCheonhaS1) {
    const gates = getCheonhaS1Gates(mapSize);
    for (const gate of gates) {
      const { x, y } = new HexCoord(gate.q, gate.r).toPixel(hexSize);
      if (x < minX || x > maxX || y < minY || y > maxY) continue;
      const gr = 10;
      ctx.beginPath();
      ctx.moveTo(x, y - gr);
      ctx.lineTo(x + gr, y);
      ctx.lineTo(x, y + gr);
      ctx.lineTo(x - gr, y);
      ctx.closePath();
      ctx.fillStyle = "rgba(245, 158, 11, 0.94)";
      ctx.fill();
      ctx.strokeStyle = "#0F172A";
      ctx.lineWidth = 2.4;
      ctx.stroke();

      // 관문 이름표 (호로관·동관·양평관 등)
      ctx.font = "800 10.5px sans-serif";
      const gLabel = `${gate.name}`;
      const gw = Math.ceil(ctx.measureText(gLabel).width) + 10;
      ctx.fillStyle = "rgba(15, 12, 8, 0.86)";
      ctx.beginPath();
      ctx.roundRect(x - gw / 2, y + 12, gw, 15, 3.5);
      ctx.fill();
      ctx.strokeStyle = "rgba(245, 158, 11, 0.78)";
      ctx.lineWidth = 1.0;
      ctx.stroke();
      ctx.fillStyle = "#FDE68A";
      ctx.fillText(gLabel, x, y + 19.5);
    }
  }

  // 4) 내 본성 위치 맥동 비컨 (천하지도 최대 축소에서도 내 본성 즉시 식별)
  const myPlayerAtlas = myPlayerId ? playersById.get(myPlayerId) : null;
  if (myPlayerAtlas) {
    const p0 = new HexCoord(myPlayerAtlas.homeQ, myPlayerAtlas.homeR).toPixel(hexSize);
    const p1 = new HexCoord(myPlayerAtlas.homeQ + 1, myPlayerAtlas.homeR + 1).toPixel(hexSize);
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
