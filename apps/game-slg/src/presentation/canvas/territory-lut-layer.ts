import type { HexTileEntity, PlayerEntity } from "@/domain/entities/game-models";
import { HexCoord, SQUARE_DIRECTIONS } from "@/domain/value-objects/hex-coord";
import {
  colorNumToRgba,
  DIR_TO_SQUARE_EDGE,
  getSquareDiamondVertices,
  MAP_TILE_SIZE,
} from "./map-projection";
import { getTerritoryStyle } from "./territory-palette";

const TILE_SIZE = MAP_TILE_SIZE;
const MAX_LUT_DIMENSION = 2048;

export interface TerritoryLutUpdateParams {
  readonly tiles: ReadonlyArray<HexTileEntity>;
  readonly playersById: ReadonlyMap<string, PlayerEntity>;
  readonly myPlayerId: string | null;
  readonly myAllianceId: string | null;
  readonly showSupplyRange: boolean;
  readonly lutScale: number;
  readonly ownerGroupByCoord: ReadonlyMap<string, string>;
  readonly friendlyKeys: ReadonlySet<string>;
}

export interface TerritoryLutSnapshot {
  readonly canvas: HTMLCanvasElement;
  readonly minX: number;
  readonly minY: number;
  readonly worldW: number;
  readonly worldH: number;
}

/**
 * 영토 소유권·도로·보급 범위 표시 상태를 결정론적 문자열 시그니처로 압축합니다.
 * AOI 이동/리렌더 시 영토 상태 변화가 없으면 오프스크린 2D LUT 재합성을 0ms로 스킵합니다.
 */
export function computeTerritorySignature(params: {
  readonly tiles: ReadonlyArray<HexTileEntity>;
  readonly myPlayerId: string | null;
  readonly myAllianceId: string | null;
  readonly showSupplyRange: boolean;
}): string {
  const { tiles, myPlayerId, myAllianceId, showSupplyRange } = params;
  const parts: string[] = [
    myPlayerId ?? "-",
    myAllianceId ?? "-",
    showSupplyRange ? "1" : "0",
  ];
  for (const t of tiles) {
    if (t.ownerPlayerId) {
      parts.push(
        `${t.q},${t.r}:${t.ownerPlayerId}:${t.ownerAllianceId ?? ""}:${t.isRoad ? 1 : 0}`
      );
    }
  }
  return parts.join("|");
}

/**
 * 순수 HTML5 2D Canvas 오프스크린 영토 LUT 캐시 (외부 WebGL/Pixi 의존성 0):
 * 수백~수천 개의 점령 영토 폴리곤 + 4방향 병합 2중 글로우 국경선을 오프스크린 2D 캔버스 1장에 합성해
 * 메인 2D `<canvas>`에 단 1회 `ctx.drawImage()`로 렌더링합니다.
 */
export class TerritoryLutLayer {
  private canvas: HTMLCanvasElement | null = null;
  private snapshot: TerritoryLutSnapshot | null = null;
  private lastSignature = "";
  private lastScale = -1;

  update(params: TerritoryLutUpdateParams): TerritoryLutSnapshot | null {
    if (typeof document === "undefined") return null;

    const {
      tiles,
      playersById,
      myPlayerId,
      myAllianceId,
      showSupplyRange,
      lutScale,
      ownerGroupByCoord,
      friendlyKeys,
    } = params;

    const sig = computeTerritorySignature({
      tiles,
      myPlayerId,
      myAllianceId,
      showSupplyRange,
    });
    if (sig === this.lastSignature && Math.abs(lutScale - this.lastScale) < 0.01) {
      return this.snapshot;
    }

    const ownedTiles: HexTileEntity[] = [];
    const supplyTiles: HexTileEntity[] = [];

    for (const tile of tiles) {
      if (tile.ownerPlayerId && playersById.has(tile.ownerPlayerId)) {
        ownedTiles.push(tile);
      } else if (
        showSupplyRange &&
        myPlayerId &&
        tile.terrain !== "MOUNTAIN" &&
        tile.terrain !== "RIVER" &&
        new HexCoord(tile.q, tile.r).neighbors().some((n) => friendlyKeys.has(n.key()))
      ) {
        supplyTiles.push(tile);
      }
    }

    this.lastSignature = sig;
    this.lastScale = lutScale;

    if (ownedTiles.length === 0 && supplyTiles.length === 0) {
      this.snapshot = null;
      return null;
    }

    let minX = Number.POSITIVE_INFINITY;
    let maxX = Number.NEGATIVE_INFINITY;
    let minY = Number.POSITIVE_INFINITY;
    let maxY = Number.NEGATIVE_INFINITY;

    const expandBounds = (tile: HexTileEntity) => {
      const p = new HexCoord(tile.q, tile.r).toPixel(TILE_SIZE);
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    };
    for (const t of ownedTiles) expandBounds(t);
    for (const t of supplyTiles) expandBounds(t);

    const pad = TILE_SIZE * 2;
    minX -= pad;
    minY -= pad;
    maxX += pad;
    maxY += pad;

    const worldW = Math.max(TILE_SIZE * 2, maxX - minX);
    const worldH = Math.max(TILE_SIZE * 2, maxY - minY);
    const safeReqScale = Math.max(0.35, Math.min(1.25, lutScale));
    const effScale = Math.min(
      safeReqScale,
      MAX_LUT_DIMENSION / worldW,
      MAX_LUT_DIMENSION / worldH
    );
    const pixelW = Math.max(2, Math.ceil(worldW * effScale));
    const pixelH = Math.max(2, Math.ceil(worldH * effScale));

    if (!this.canvas) {
      this.canvas = document.createElement("canvas");
    }
    this.canvas.width = pixelW;
    this.canvas.height = pixelH;

    const ctx = this.canvas.getContext("2d");
    if (!ctx) return null;

    ctx.clearRect(0, 0, pixelW, pixelH);
    ctx.save();
    ctx.scale(effScale, effScale);
    ctx.translate(-minX, -minY);

    // 1. 점령 영토 바닥색 + 4방향 병합 외곽 글로우 국경선
    for (const tile of ownedTiles) {
      const owner = tile.ownerPlayerId ? playersById.get(tile.ownerPlayerId) : null;
      if (!owner) continue;
      const { x, y } = new HexCoord(tile.q, tile.r).toPixel(TILE_SIZE);
      const style = getTerritoryStyle({
        ownerPlayerId: tile.ownerPlayerId,
        ownerAllianceId: tile.ownerAllianceId ?? owner.allianceId,
        ownerFactionType: owner.factionType,
        ownerAiTier: owner.aiTier,
        myPlayerId,
        myAllianceId,
      });
      const verts = getSquareDiamondVertices(x, y, TILE_SIZE - 0.5);

      ctx.beginPath();
      verts.forEach((v, idx) => {
        if (idx === 0) ctx.moveTo(v.x, v.y);
        else ctx.lineTo(v.x, v.y);
      });
      ctx.closePath();

      if (tile.isRoad) {
        ctx.fillStyle = colorNumToRgba(style.roadFillNum, 0.24);
        ctx.fill();
        ctx.strokeStyle = colorNumToRgba(0xfde68a, 0.72);
        ctx.lineWidth = 1.3;
        ctx.stroke();
      } else {
        ctx.fillStyle = colorNumToRgba(style.fillNum, style.fillAlpha);
        ctx.fill();
        // 적군/AI 영지 대각선 경고 빗금 (고대비 피아 식별)
        if (style.hatch) {
          ctx.save();
          ctx.clip();
          ctx.strokeStyle = colorNumToRgba(style.borderNum, 0.2);
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          const span = TILE_SIZE * 1.1;
          for (let offset = -span; offset <= span; offset += 12) {
            ctx.moveTo(x - span + offset, y + span * 0.55);
            ctx.lineTo(x + span + offset, y - span * 0.55);
          }
          ctx.stroke();
          ctx.restore();
        }
        ctx.strokeStyle = colorNumToRgba(style.borderNum, 0.26);
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }

      const myKey = `${tile.q},${tile.r}`;
      const myGroup = ownerGroupByCoord.get(myKey);
      const isMyFriendly = friendlyKeys.has(myKey);
      ctx.lineCap = "round";
      for (let i = 0; i < SQUARE_DIRECTIONS.length; i += 1) {
        const d = SQUARE_DIRECTIONS[i];
        if (!d) continue;
        const nKey = `${tile.q + d.dq},${tile.r + d.dr}`;
        const nGroup = ownerGroupByCoord.get(nKey);
        if (nGroup === myGroup) continue;
        const edge = DIR_TO_SQUARE_EDGE[i];
        if (!edge) continue;
        const p1 = verts[edge[0]];
        const p2 = verts[edge[1]];
        if (!p1 || !p2) continue;

        const isContestedFrontline =
          Boolean(nGroup) && (isMyFriendly !== friendlyKeys.has(nKey));

        // 1) 외곽 다크 림 (배경 지형과 완벽 분리)
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.strokeStyle = colorNumToRgba(style.outerBorderNum, 0.62);
        ctx.lineWidth = isContestedFrontline ? 6.2 : 5.2;
        ctx.stroke();

        // 2) 미드 글로우
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.strokeStyle = colorNumToRgba(
          isContestedFrontline ? 0xf59e0b : style.borderNum,
          isContestedFrontline ? 0.52 : 0.36
        );
        ctx.lineWidth = isContestedFrontline ? 4.4 : 3.6;
        ctx.stroke();

        // 3) 코어 국경선 (아군-적군 교전 전선은 황금빛 대치선으로 강조)
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.strokeStyle = colorNumToRgba(
          isContestedFrontline ? 0xfef08a : style.borderNum,
          0.96
        );
        ctx.lineWidth = isContestedFrontline ? 2.2 : 2.0;
        ctx.stroke();
      }
    }

    // 2. 인접 개척 가능(연지 보급) 테두리
    if (supplyTiles.length > 0) {
      ctx.strokeStyle = colorNumToRgba(0x7dd3fc, 0.22);
      ctx.lineWidth = 1.0;
      for (const tile of supplyTiles) {
        const { x, y } = new HexCoord(tile.q, tile.r).toPixel(TILE_SIZE);
        const verts = getSquareDiamondVertices(x, y, TILE_SIZE - 2.2);
        ctx.beginPath();
        verts.forEach((v, idx) => {
          if (idx === 0) ctx.moveTo(v.x, v.y);
          else ctx.lineTo(v.x, v.y);
        });
        ctx.closePath();
        ctx.stroke();
      }
    }

    ctx.restore();

    this.snapshot = {
      canvas: this.canvas,
      minX,
      minY,
      worldW,
      worldH,
    };
    return this.snapshot;
  }

  destroy(): void {
    this.snapshot = null;
    this.canvas = null;
    this.lastSignature = "";
    this.lastScale = -1;
  }
}
