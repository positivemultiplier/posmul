import * as PIXI from "pixi.js";
import type { HexTileEntity, PlayerEntity } from "@/domain/entities/game-models";
import { HexCoord, SQUARE_DIRECTIONS } from "@/domain/value-objects/hex-coord";
import { DIR_TO_SQUARE_EDGE, getHexVertices, MAP_HEX_SIZE } from "./map-projection";
import { getTerritoryStyle } from "./territory-palette";

const TILE_SIZE = MAP_HEX_SIZE;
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

/**
 * 영토 소유권·도로·보급 범위 표시 상태를 결정론적 문자열 시그니처로 압축합니다.
 * AOI 이동/리렌더 시 영토 상태 변화가 없으면 오프스크린 LUT 재합성을 0ms로 스킵합니다.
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

function colorNumToCss(colorNum: number, alpha: number): string {
  const r = (colorNum >> 16) & 255;
  const g = (colorNum >> 8) & 255;
  const b = colorNum & 255;
  return `rgba(${r},${g},${b},${alpha.toFixed(3)})`;
}

/**
 * 상용 AAA SLG 클라이언트 아키텍처 P0 (§3.2 GPU Lookup Texture 1패스 영토 채색):
 * 수백~수천 개의 점령 영토 폴리곤 + 2중 글로우 국경선을 오프스크린 캔버스 1장에 합성해
 * 단일 WebGL PIXI.Sprite(1 Draw Call)로 렌더링합니다.
 */
export class TerritoryLutLayer {
  private canvas: HTMLCanvasElement | null = null;
  private texture: PIXI.Texture | null = null;
  private sprite: PIXI.Sprite | null = null;
  private lastSignature = "";
  private lastScale = -1;

  update(params: TerritoryLutUpdateParams): PIXI.Sprite | null {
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
    if (this.sprite && sig === this.lastSignature && Math.abs(lutScale - this.lastScale) < 0.01) {
      return this.sprite;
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
      if (this.sprite) this.sprite.visible = false;
      return this.sprite;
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
      const verts = getHexVertices(x, y, TILE_SIZE - 0.5);

      ctx.beginPath();
      verts.forEach((v, idx) => {
        if (idx === 0) ctx.moveTo(v.x, v.y);
        else ctx.lineTo(v.x, v.y);
      });
      ctx.closePath();

      if (tile.isRoad) {
        ctx.fillStyle = colorNumToCss(style.roadFillNum, 0.2);
        ctx.fill();
        ctx.strokeStyle = colorNumToCss(0xfde68a, 0.68);
        ctx.lineWidth = 1.3;
        ctx.stroke();
      } else {
        ctx.fillStyle = colorNumToCss(style.fillNum, style.fillAlpha);
        ctx.fill();
        ctx.strokeStyle = colorNumToCss(style.borderNum, 0.22);
        ctx.lineWidth = 0.75;
        ctx.stroke();
      }

      const myGroup = ownerGroupByCoord.get(`${tile.q},${tile.r}`);
      ctx.lineCap = "round";
      for (let i = 0; i < SQUARE_DIRECTIONS.length; i += 1) {
        const d = SQUARE_DIRECTIONS[i];
        if (!d) continue;
        const nGroup = ownerGroupByCoord.get(`${tile.q + d.dq},${tile.r + d.dr}`);
        if (nGroup === myGroup) continue;
        const edge = DIR_TO_SQUARE_EDGE[i];
        if (!edge) continue;
        const p1 = verts[edge[0]];
        const p2 = verts[edge[1]];
        if (!p1 || !p2) continue;

        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.strokeStyle = colorNumToCss(style.borderNum, 0.34);
        ctx.lineWidth = 4.8;
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.strokeStyle = colorNumToCss(style.borderNum, 0.94);
        ctx.lineWidth = 1.9;
        ctx.stroke();
      }
    }

    // 2. 인접 개척 가능(연지 보급) 테두리
    if (supplyTiles.length > 0) {
      ctx.strokeStyle = colorNumToCss(0x7dd3fc, 0.22);
      ctx.lineWidth = 1.0;
      for (const tile of supplyTiles) {
        const { x, y } = new HexCoord(tile.q, tile.r).toPixel(TILE_SIZE);
        const verts = getHexVertices(x, y, TILE_SIZE - 2.2);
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

    if (this.texture) {
      this.texture.destroy(true);
      this.texture = null;
    }
    this.texture = PIXI.Texture.from(this.canvas);
    if (!this.sprite) {
      this.sprite = new PIXI.Sprite(this.texture);
    } else {
      this.sprite.texture = this.texture;
    }
    this.sprite.visible = true;
    this.sprite.x = minX;
    this.sprite.y = minY;
    this.sprite.scale.set(1 / effScale, 1 / effScale);
    return this.sprite;
  }

  destroy(): void {
    this.sprite?.destroy();
    this.texture?.destroy(true);
    this.sprite = null;
    this.texture = null;
    this.canvas = null;
    this.lastSignature = "";
    this.lastScale = -1;
  }
}
