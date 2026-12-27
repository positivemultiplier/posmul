import type { CityEntity, HexTileEntity, PlayerEntity } from "@/domain/entities/game-models";
import { getCheonhaS1Gates } from "@/domain/services/cheonha-s1-world.service";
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
    const verts = getHexVertices(x, y, hexSize);
    ctx.fillStyle = st.hex;
    ctx.globalAlpha = alpha * 0.42;
    ctx.beginPath();
    verts.forEach((v, idx) => {
      if (idx === 0) ctx.moveTo(v.x, v.y);
      else ctx.lineTo(v.x, v.y);
    });
    ctx.closePath();
    ctx.fill();

    // 외곽 변에 세력 점선 경계선 표시
    const myGrp = ownerGroupByCoord.get(`${tile.q},${tile.r}`);
    ctx.globalAlpha = alpha * 0.95;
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

  // 2) 세력색 성 아이콘 + 레벨 숫자만 (거점/도시 이름표 완전 제거)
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
      const { x, y } = new HexCoord(gate.q, gate.r).toPixel(hexSize);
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
