import type {
  CityEntity,
  HexTileEntity,
  PlayerEntity,
  TerrainType,
} from "@/domain/entities/game-models";
import { getCheonhaS1Gates } from "@/domain/services/cheonha-s1-world.service";
import { buildReservedStructureFootprintKeys } from "@/domain/services/map-footprint-policy";
import { resolveProvinceZoneAtCoord } from "@/domain/services/s1-province-map";
import { HexCoord } from "@/domain/value-objects/hex-coord";
import {
  collectRiverShorelineEdgeIndices,
  resolveMountainPropVariant,
  resolveProvinceBiomeTint,
} from "./biome-and-shoreline-policy";
import {
  LOW_PROFILE_ANCHOR_Y,
  LOW_PROFILE_FILL_RATIO,
  MUSE_PROP_ANCHOR_Y,
  MUSE_SQUARE_ASSETS,
  type MuseSquareAssetKey,
} from "../assets/muse-square-assets";
import { slgClientApm } from "./client-apm-telemetry";
import type { ClientPerfConfig } from "./client-perf-profile";
import {
  colorNumToRgba,
  DIR_TO_SQUARE_EDGE,
  drawImperialRoadNetwork2D,
  getSquareDiamondVertices,
  MAP_ISO_Y,
  MAP_TILE_SIZE,
  type WorldCameraState,
} from "./map-projection";
import { computeZoomLodState } from "./map-zoom-lod";
import {
  buildDynamicImperialRoadSegments,
  drawAnchoredSprite2D,
  renderWorldStructures2D,
  traceDiamond2D,
  type LoadedWorldAssets,
} from "./square-world-structures-2d";
import { TerritoryLutLayer } from "./territory-lut-layer";
import {
  resolveTileRelation,
  TERRAIN_GROUND_TINTS,
} from "./territory-palette";

export interface SquareWorldUpdateParams {
  readonly tiles: ReadonlyArray<HexTileEntity>;
  readonly cities: ReadonlyArray<CityEntity>;
  readonly players: ReadonlyArray<PlayerEntity>;
  readonly myPlayerId: string | null;
  readonly showSupplyRange: boolean;
  readonly activeRelocationPlot?: { readonly q: number; readonly r: number } | null;
}

export interface SquareWorldRenderParams {
  readonly ctx: CanvasRenderingContext2D;
  readonly width: number;
  readonly height: number;
  readonly camera: WorldCameraState;
  readonly world: SquareWorldUpdateParams;
  readonly perfConfig: ClientPerfConfig;
  readonly deltaMs: number;
}

const TILE_SIZE = MAP_TILE_SIZE;
const TILE_W = TILE_SIZE * 2;
const TILE_H = TILE_SIZE;
const ISO_Y = MAP_ISO_Y;

const RESOURCE_SCALE_BY_LEVEL: Readonly<Record<number, number>> = {
  1: 0.46,
  2: 0.49,
  3: 0.52,
  4: 0.56,
  5: 0.60,
  6: 0.64,
  7: 0.68,
  8: 0.72,
  9: 0.75,
  10: 0.78,
};

const WORLD_ASSET_KEYS: ReadonlyArray<MuseSquareAssetKey> = [
  "terrainGrassRoad",
  "terrainRoadStraight",
  "terrainForest",
  "terrainMountain",
  "terrainRiver",
  "terrainDesert",
  "terrainSnow",
  "mainCastle",
  "mainCastleElite",
  "relocationPlot2x2",
  "chokepointFortress2x2",
  "cityLuoyang",
  "cityBuff",
  "cityStandard",
  "castle",
  "gate",
  "wall",
  "beacon",
  "campTile",
  "campConstruction",
  "campDestroyed",
  "grainT1",
  "grainT2",
  "grainT3",
  "timberT1",
  "timberT2",
  "timberT3",
  "ironT1",
  "ironT2",
  "ironT3",
  "stoneT1",
  "stoneT2",
  "stoneT3",
  "village",
  "farm",
  "resourceWood",
  "resourceIron",
  "resourceStone",
  "bridge",
  "port",
];

/**
 * 순수 네이티브 HTML5 2D Canvas 월드 렌더러 (외부 WebGL/Pixi 의존성 0)
 * - 4방향 사각 다이아몬드(2:1 등각) 지형 · 흐르는 황하/장강 수로 · 오프스크린 영토 LUT
 * - v1.6.1 저상형 9종 성채/관문/주성 + 커스텀 3티어 자원지 12종 1:1 비율 배치
 */
export class SquareWorld2DEngine {
  private groundImg: HTMLImageElement | null = null;
  private waterImg: HTMLImageElement | null = null;
  private groundPattern: CanvasPattern | null = null;
  private waterPattern: CanvasPattern | null = null;
  private assets: LoadedWorldAssets = {};
  private territoryLut = new TerritoryLutLayer();
  private waterOffsetX = 0;
  private waterOffsetY = 0;
  private destroyed = false;
  private firstRenderMarked = false;

  init(onAssetReady: () => void): void {
    if (typeof window === "undefined") return;
    slgClientApm.markPhase("boot_start");

    const loadImg = (url: string, onLoad: (img: HTMLImageElement) => void) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        if (this.destroyed) return;
        onLoad(img);
        onAssetReady();
      };
      img.src = url;
    };

    loadImg("/assets/map/ground-seamless.jpg?v=6", (img) => {
      this.groundImg = img;
      this.groundPattern = null;
    });
    loadImg("/assets/map/water-seamless.jpg?v=3", (img) => {
      this.waterImg = img;
      this.waterPattern = null;
    });
    for (const key of WORLD_ASSET_KEYS) {
      loadImg(MUSE_SQUARE_ASSETS[key], (img) => {
        this.assets[key] = img;
      });
    }
    slgClientApm.markPhase("textures_ready");
  }

  private resolveTileImg(_tile: HexTileEntity): HTMLImageElement | null {
    // 강물(RIVER)은 패스 4에서 다이아몬드 클리핑 + 흐르는 수면 + 외곽 호안 제방으로 단일 렌더링한다.
    return null;
  }

  private resolveProp(
    tile: HexTileEntity,
    riverKeySet: ReadonlySet<string>
  ): {
    readonly img: HTMLImageElement;
    readonly widthMult: number;
    readonly anchorY: number;
    readonly groundOffsetRatio: number;
  } | null {
    const terrain: TerrainType = tile.terrain;
    const lv = Math.max(1, Math.min(10, tile.resourceLevel || 1));
    const widthMult = RESOURCE_SCALE_BY_LEVEL[lv] ?? 0.56;
    // 경량 오픈에어 자원 프롭: 영지 색상(파랑/초록/빨강) 투과 + 이웃 타일 침범 없는 바닥 정착
    const groundOffsetRatio = 0.34;

    const pickTier = (
      t1?: HTMLImageElement,
      t2?: HTMLImageElement,
      t3?: HTMLImageElement,
      fb?: HTMLImageElement
    ) => (lv <= 3 ? t1 : lv <= 6 ? t2 : t3) ?? fb ?? null;

    if (terrain === "FARM") {
      const img = pickTier(this.assets.grainT1, this.assets.grainT2, this.assets.grainT3, this.assets.farm);
      return img ? { img, widthMult, anchorY: LOW_PROFILE_ANCHOR_Y.resource, groundOffsetRatio } : null;
    }
    if (terrain === "FOREST") {
      const img = pickTier(this.assets.timberT1, this.assets.timberT2, this.assets.timberT3, this.assets.resourceWood);
      return img ? { img, widthMult, anchorY: LOW_PROFILE_ANCHOR_Y.resource, groundOffsetRatio } : null;
    }
    if (terrain === "IRON") {
      const img = pickTier(this.assets.ironT1, this.assets.ironT2, this.assets.ironT3, this.assets.resourceIron);
      return img ? { img, widthMult, anchorY: LOW_PROFILE_ANCHOR_Y.resource, groundOffsetRatio } : null;
    }
    if (terrain === "QUARRY") {
      const img = pickTier(this.assets.stoneT1, this.assets.stoneT2, this.assets.stoneT3, this.assets.resourceStone);
      return img ? { img, widthMult, anchorY: LOW_PROFILE_ANCHOR_Y.resource, groundOffsetRatio } : null;
    }
    if (terrain === "PASS") {
      const nearRiver = new HexCoord(tile.q, tile.r).neighbors().some((n) => riverKeySet.has(n.key()));
      const img = nearRiver
        ? this.assets.bridge ?? this.assets.port ?? this.assets.gate ?? this.assets.chokepointFortress2x2 ?? null
        : this.assets.gate ?? this.assets.chokepointFortress2x2 ?? null;
      return img
        ? {
            img,
            widthMult: nearRiver ? 0.92 : 1.0 * LOW_PROFILE_FILL_RATIO,
            anchorY: nearRiver ? MUSE_PROP_ANCHOR_Y : LOW_PROFILE_ANCHOR_Y.gate,
            groundOffsetRatio: nearRiver ? 0.34 : 0.5,
          }
        : null;
    }
    if (terrain === "MOUNTAIN" && this.assets.terrainMountain) {
      const variant = resolveMountainPropVariant(tile.q, tile.r);
      return {
        img: this.assets.terrainMountain,
        widthMult: variant.widthMult,
        anchorY: MUSE_PROP_ANCHOR_Y,
        groundOffsetRatio: variant.groundOffsetRatio,
      };
    }
    return null;
  }

  render(params: SquareWorldRenderParams): void {
    if (this.destroyed) return;
    const { ctx, width, height, camera, world, perfConfig, deltaMs } = params;
    const { tiles, cities, players, myPlayerId, showSupplyRange, activeRelocationPlot } = world;

    if (deltaMs > 0) {
      const dtUnits = Math.min(60, deltaMs / 16.6667);
      this.waterOffsetX = (this.waterOffsetX + 0.16 * dtUnits) % 1024;
      this.waterOffsetY = (this.waterOffsetY + 0.05 * dtUnits) % 1024;
    }

    ctx.fillStyle = "#24331e";
    ctx.fillRect(0, 0, width, height);

    ctx.save();
    ctx.translate(width / 2 + camera.x, height / 2 + camera.y);
    ctx.scale(camera.zoom, camera.zoom * ISO_Y);

    const margin = TILE_SIZE * 5;
    const minX = (-width / 2 - camera.x) / camera.zoom - margin;
    const maxX = (width / 2 - camera.x) / camera.zoom + margin;
    const minY = (-height / 2 - camera.y) / (camera.zoom * ISO_Y) - margin;
    const maxY = (height / 2 - camera.y) / (camera.zoom * ISO_Y) + margin;
    const inView = (x: number, y: number, pad = TILE_SIZE * 2) =>
      x >= minX - pad && x <= maxX + pad && y >= minY - pad && y <= maxY + pad;

    const lod = computeZoomLodState(camera.zoom);
    const playersById = new Map(players.map((p) => [p.id, p]));
    const myAllianceId = myPlayerId ? playersById.get(myPlayerId)?.allianceId ?? null : null;
    const { allReservedKeys } = buildReservedStructureFootprintKeys({
      cities,
      players,
      activePlot: activeRelocationPlot,
    });
    const isCheonhaS1 = cities.some((c) => c.code.startsWith("S1_LV"));
    const s1GateKeySet = isCheonhaS1
      ? new Set(getCheonhaS1Gates().map((g) => `${g.q},${g.r}`))
      : null;

    // 1. 심리스 초원 대지 패턴
    if (this.groundImg && !this.groundPattern) {
      this.groundPattern = ctx.createPattern(this.groundImg, "repeat");
    }
    if (this.groundPattern) {
      if (typeof DOMMatrix !== "undefined" && this.groundPattern.setTransform) {
        this.groundPattern.setTransform(new DOMMatrix().scale(0.62, 0.62));
      }
      ctx.fillStyle = this.groundPattern;
      ctx.fillRect(minX, minY, maxX - minX, maxY - minY);
    }

    const ownerGroupByCoord = new Map<string, string>();
    const friendlyKeys = new Set<string>();
    const riverKeySet = new Set<string>();
    const visibleTiles: Array<{ readonly tile: HexTileEntity; readonly x: number; readonly y: number }> = [];

    for (const t of tiles) {
      if (t.terrain === "RIVER") riverKeySet.add(`${t.q},${t.r}`);
      if (t.ownerPlayerId) {
        const owner = playersById.get(t.ownerPlayerId);
        const rel = resolveTileRelation({
          ownerPlayerId: t.ownerPlayerId,
          ownerAllianceId: t.ownerAllianceId ?? owner?.allianceId,
          ownerFactionType: owner?.factionType,
          ownerAiTier: owner?.aiTier,
          myPlayerId,
          myAllianceId,
        });
        const gKey =
          rel === "SELF"
            ? "SELF"
            : rel === "ALLY"
              ? `ALLY:${t.ownerAllianceId ?? myAllianceId ?? ""}`
              : `${rel}:${t.ownerAllianceId ?? t.ownerPlayerId}`;
        ownerGroupByCoord.set(`${t.q},${t.r}`, gKey);
        if (rel === "SELF" || rel === "ALLY") friendlyKeys.add(`${t.q},${t.r}`);
      }
      const { x, y } = new HexCoord(t.q, t.r).toPixel(TILE_SIZE);
      if (inView(x, y)) visibleTiles.push({ tile: t, x, y });
    }
    const isMacroAtlas = lod.tier === "WORLD_ATLAS";
    if (lod.propDetailAlpha > 0.02) {
      visibleTiles.sort((a, b) => a.tile.q + a.tile.r - (b.tile.q + b.tile.r) || a.tile.q - b.tile.q);
    }

    // 2. 사각 다이아몬드 지형 바닥 (최대 축소 WORLD_ATLAS에서는 산맥 단일 배치만 그려 2만회 fill 프리즈 차단)
    if (isMacroAtlas) {
      ctx.fillStyle = colorNumToRgba(0x26332c, 0.48);
      ctx.beginPath();
      for (const { tile, x, y } of visibleTiles) {
        if (tile.terrain !== "MOUNTAIN" || allReservedKeys.has(`${tile.q},${tile.r}`)) continue;
        const v = getSquareDiamondVertices(x, y, TILE_SIZE);
        ctx.moveTo(v[0]!.x, v[0]!.y);
        ctx.lineTo(v[1]!.x, v[1]!.y);
        ctx.lineTo(v[2]!.x, v[2]!.y);
        ctx.lineTo(v[3]!.x, v[3]!.y);
        ctx.closePath();
      }
      ctx.fill();
    } else {
      const applyBiome = isCheonhaS1 && lod.propDetailAlpha > 0.02;
      for (const { tile, x, y } of visibleTiles) {
        const reserved = allReservedKeys.has(`${tile.q},${tile.r}`);
        if (reserved || tile.terrain === "RIVER") continue;
        const verts = getSquareDiamondVertices(x, y, TILE_SIZE);
        if (tile.terrain === "MOUNTAIN") {
          traceDiamond2D(ctx, verts);
          ctx.fillStyle = colorNumToRgba(0x26332c, 0.42);
          ctx.fill();
        } else if (tile.terrain === "PASS" && !s1GateKeySet?.has(`${tile.q},${tile.r}`)) {
          traceDiamond2D(ctx, verts);
          ctx.fillStyle = colorNumToRgba(0x92400e, 0.34);
          ctx.fill();
          ctx.strokeStyle = colorNumToRgba(0xf59e0b, 0.56);
          ctx.lineWidth = 1.0;
          ctx.stroke();
        } else {
          const tint = TERRAIN_GROUND_TINTS[tile.terrain];
          traceDiamond2D(ctx, verts);
          ctx.fillStyle = tint
            ? colorNumToRgba(tint.color, Math.max(0.14, tint.alpha * 0.32))
            : colorNumToRgba((tile.q + tile.r) % 2 === 0 ? 0x4b6a37 : 0x3f5b2e, 0.11);
          ctx.fill();
          if (applyBiome) {
            const biome = resolveProvinceBiomeTint(resolveProvinceZoneAtCoord(tile.q, tile.r, 120).region.id);
            if (biome) {
              ctx.fillStyle = colorNumToRgba(biome.color, biome.alpha);
              ctx.fill();
            }
          }
        }
      }
    }

    if (lod.gridAlpha > 0.02) {
      ctx.save();
      ctx.beginPath();
      for (const { tile, x, y } of visibleTiles) {
        if (tile.terrain === "MOUNTAIN" || allReservedKeys.has(`${tile.q},${tile.r}`)) continue;
        const v = getSquareDiamondVertices(x, y, TILE_SIZE);
        ctx.moveTo(v[0]!.x, v[0]!.y);
        ctx.lineTo(v[1]!.x, v[1]!.y);
        ctx.lineTo(v[2]!.x, v[2]!.y);
        ctx.lineTo(v[3]!.x, v[3]!.y);
        ctx.closePath();
      }
      ctx.lineWidth = 0.6;
      ctx.strokeStyle = colorNumToRgba(0xf7ebd0, 0.055 * lod.gridAlpha);
      ctx.stroke();
      ctx.restore();
    }

    // 3. 천하결전 6갈래 역사 대가도
    if (lod.routeAlpha > 0.02) {
      const roadSegments = buildDynamicImperialRoadSegments(cities);
      if (roadSegments.length > 0) {
        ctx.save();
        ctx.globalAlpha = lod.routeAlpha;
        drawImperialRoadNetwork2D(ctx, roadSegments);
        ctx.restore();
      }
    }

    // 4. 황하·장강 연속 수면 마스킹 & 육지 경계(Shoreline) 전용 제방·음영
    const visibleRivers = visibleTiles.filter((item) => item.tile.terrain === "RIVER");
    if (visibleRivers.length > 0 && isMacroAtlas) {
      ctx.fillStyle = colorNumToRgba(0x1f5a6e, 0.84);
      ctx.beginPath();
      for (const { x, y } of visibleRivers) {
        const v = getSquareDiamondVertices(x, y, TILE_SIZE * 1.02);
        ctx.moveTo(v[0]!.x, v[0]!.y);
        ctx.lineTo(v[1]!.x, v[1]!.y);
        ctx.lineTo(v[2]!.x, v[2]!.y);
        ctx.lineTo(v[3]!.x, v[3]!.y);
        ctx.closePath();
      }
      ctx.fill();
    } else if (visibleRivers.length > 0) {
      ctx.save();
      ctx.strokeStyle = colorNumToRgba(0x8c7f5b, 0.62);
      ctx.lineWidth = 4.2;
      ctx.lineCap = "round";
      ctx.beginPath();
      for (const { tile, x, y } of visibleRivers) {
        const shoreEdges = collectRiverShorelineEdgeIndices(tile.q, tile.r, riverKeySet);
        if (shoreEdges.length === 0) continue;
        const v = getSquareDiamondVertices(x, y, TILE_SIZE * 1.01);
        for (const dirIdx of shoreEdges) {
          const [aIdx, bIdx] = DIR_TO_SQUARE_EDGE[dirIdx]!;
          ctx.moveTo(v[aIdx]!.x, v[aIdx]!.y);
          ctx.lineTo(v[bIdx]!.x, v[bIdx]!.y);
        }
      }
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.beginPath();
      for (const { x, y } of visibleRivers) {
        const v = getSquareDiamondVertices(x, y, TILE_SIZE * 1.01);
        ctx.moveTo(v[0]!.x, v[0]!.y);
        ctx.lineTo(v[1]!.x, v[1]!.y);
        ctx.lineTo(v[2]!.x, v[2]!.y);
        ctx.lineTo(v[3]!.x, v[3]!.y);
        ctx.closePath();
      }
      ctx.clip();
      if (this.waterImg && !this.waterPattern) {
        this.waterPattern = ctx.createPattern(this.waterImg, "repeat");
      }
      if (this.waterPattern) {
        if (typeof DOMMatrix !== "undefined" && this.waterPattern.setTransform) {
          this.waterPattern.setTransform(
            new DOMMatrix().translate(this.waterOffsetX, this.waterOffsetY).scale(0.45, 0.45)
          );
        }
        ctx.globalAlpha = 0.84;
        ctx.fillStyle = this.waterPattern;
      } else {
        ctx.fillStyle = colorNumToRgba(0x1d4d5e, 0.8);
      }
      ctx.fillRect(minX, minY, maxX - minX, maxY - minY);

      // 수면 잔물결 반짝임 하이라이트 (흐름 방향 동기화)
      if (lod.propDetailAlpha > 0.15) {
        ctx.globalAlpha = 0.24 * lod.propDetailAlpha;
        ctx.strokeStyle = "#e0f2fe";
        ctx.lineWidth = 1.1;
        ctx.lineCap = "round";
        const drift = (this.waterOffsetX * 0.45) % 24;
        ctx.beginPath();
        for (const { tile, x, y } of visibleRivers) {
          const phase = ((tile.q * 7 + tile.r * 13) % 12) - 6;
          const rx = x + phase + (drift - 12) * 0.55;
          const ry = y + ((tile.q + tile.r) % 3 - 1) * 5;
          ctx.moveTo(rx - 7, ry);
          ctx.lineTo(rx + 7, ry);
        }
        ctx.stroke();
      }
      ctx.restore();

      // 외곽 호안 내측 얕은 음영 림 (강-육지 경계에만 적용)
      ctx.save();
      ctx.strokeStyle = colorNumToRgba(0x0f172a, 0.3);
      ctx.lineWidth = 1.35;
      ctx.lineCap = "round";
      ctx.beginPath();
      for (const { tile, x, y } of visibleRivers) {
        const shoreEdges = collectRiverShorelineEdgeIndices(tile.q, tile.r, riverKeySet);
        if (shoreEdges.length === 0) continue;
        const v = getSquareDiamondVertices(x, y, TILE_SIZE * 0.97);
        for (const dirIdx of shoreEdges) {
          const [aIdx, bIdx] = DIR_TO_SQUARE_EDGE[dirIdx]!;
          ctx.moveTo(v[aIdx]!.x, v[aIdx]!.y);
          ctx.lineTo(v[bIdx]!.x, v[bIdx]!.y);
        }
      }
      ctx.stroke();
      ctx.restore();
    }

    // 5. 점령 영토 오프스크린 2D LUT (단 1회 drawImage — 전략 줌에서도 영지 판도 선명 유지)
    const territoryAlpha = lod.tier === "WORLD_ATLAS" ? 0 : lod.tier === "STRATEGIC" ? 0.78 : 1;
    if (territoryAlpha > 0) {
      const lut = this.territoryLut.update({
        tiles,
        playersById,
        myPlayerId,
        myAllianceId,
        showSupplyRange,
        lutScale: perfConfig.territoryLutScale,
        ownerGroupByCoord,
        friendlyKeys,
      });
      if (lut) {
        ctx.save();
        ctx.globalAlpha = territoryAlpha;
        ctx.drawImage(lut.canvas, lut.minX, lut.minY, lut.worldW, lut.worldH);
        ctx.restore();
      }
    }

    // 6. 자원지 12종(Lv.1~10) · 산맥 · 일반 관문 프롭
    if (lod.propDetailAlpha > 0.02) {
      ctx.save();
      ctx.globalAlpha = lod.propDetailAlpha;
      for (const { tile, x, y } of visibleTiles) {
        if (tile.terrain === "PLAIN" || tile.terrain === "CITY" || tile.terrain === "RIVER") continue;
        const tileKey = `${tile.q},${tile.r}`;
        if (allReservedKeys.has(tileKey)) continue;
        if (tile.terrain === "PASS" && s1GateKeySet?.has(tileKey)) continue;
        const prop = this.resolveProp(tile, riverKeySet);
        if (!prop) continue;
        const hash = Math.abs(tile.q * 31 + tile.r * 17);
        // 자원지·산맥 하단 붕 뜨는 타원 그림자 제거 → 2:1 타일 바닥에 직접 안착
        const flipX =
          tile.terrain === "MOUNTAIN"
            ? resolveMountainPropVariant(tile.q, tile.r).flipX
            : tile.terrain !== "PASS" && hash % 2 === 1;
        drawAnchoredSprite2D({
          ctx,
          img: prop.img,
          x,
          groundY: y + TILE_H * prop.groundOffsetRatio,
          drawW: TILE_W * prop.widthMult,
          anchorY: prop.anchorY,
          flipX,
        });
      }
      ctx.restore();
    }

    // 7. 10대 주부 · 9대 전략 관문 · 유저/AI 2×2 주성 · 야전 축성물
    renderWorldStructures2D({
      ctx,
      assets: this.assets,
      cities,
      players,
      playersById,
      myPlayerId,
      myAllianceId,
      visibleTiles,
      allReservedKeys,
      lod,
      inView,
    });

    ctx.restore();

    if (!this.firstRenderMarked) {
      this.firstRenderMarked = true;
      slgClientApm.markPhase("world_first_render");
    }
  }

  destroy(): void {
    this.destroyed = true;
    this.groundImg = null;
    this.waterImg = null;
    this.groundPattern = null;
    this.waterPattern = null;
    this.assets = {};
    this.territoryLut.destroy();
  }
}
