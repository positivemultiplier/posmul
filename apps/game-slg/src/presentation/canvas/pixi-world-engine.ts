import * as PIXI from "pixi.js";
import type {
  CityEntity,
  HexTileEntity,
  PlayerEntity,
  TerrainType,
} from "@/domain/entities/game-models";
import { buildReservedStructureFootprintKeys, getCityFootprintRadius } from "@/domain/services/map-footprint-policy";
import { HEX_DIRECTIONS, HexCoord } from "@/domain/value-objects/hex-coord";
import {
  drawCityFortressRampart,
  drawImperialRoadNetwork,
  getHexVertices,
  MAP_HEX_SIZE,
  MAP_ISO_Y,
} from "./map-projection";
import {
  getTerritoryStyle,
  resolveTileRelation,
  TERRAIN_GROUND_TINTS,
} from "./territory-palette";

export interface WorldCameraState {
  readonly x: number;
  readonly y: number;
  readonly zoom: number;
}

export type WorldAtmosphereMode = "DAY" | "DUSK" | "NIGHT";

interface ShadowSpriteRecord {
  readonly sprite: PIXI.Sprite;
  readonly baseScaleX: number;
  readonly baseScaleY: number;
  readonly baseX: number;
  readonly baseY: number;
  readonly heightFactor: number;
}

const SUN_SHADOW_PRESETS: Readonly<
  Record<
    WorldAtmosphereMode,
    {
      readonly skewX: number;
      readonly scaleYMult: number;
      readonly tint: number;
      readonly alpha: number;
      readonly shiftX: number;
      readonly shiftY: number;
    }
  >
> = {
  // 정오~오후 햇살: 동남쪽으로 선명하고 입체감 있는 실루엣 투영
  DAY: { skewX: -0.54, scaleYMult: 0.44, tint: 0x09130a, alpha: 0.34, shiftX: 5, shiftY: 4 },
  // 황혼 석양: 낮은 태양광으로 길고 따뜻한 암적색 실루엣 그림자
  DUSK: { skewX: -0.98, scaleYMult: 0.64, tint: 0x1c0a12, alpha: 0.42, shiftX: 11, shiftY: 5 },
  // 청남빛 달빛 야전: 반대 방향 은은한 달그림자
  NIGHT: { skewX: 0.36, scaleYMult: 0.36, tint: 0x030816, alpha: 0.28, shiftX: -4, shiftY: 3 },
};

export interface PixiWorldUpdateParams {
  readonly tiles: ReadonlyArray<HexTileEntity>;
  readonly cities: ReadonlyArray<CityEntity>;
  readonly players: ReadonlyArray<PlayerEntity>;
  readonly myPlayerId: string | null;
  readonly showSupplyRange: boolean;
  readonly atmosphere?: WorldAtmosphereMode;
}

const HEX_SIZE = MAP_HEX_SIZE;
const ISO_Y = MAP_ISO_Y;
/** 2.5D 쿼터뷰에서 눕혀진 지면(ISO_Y=0.70) 위로 건물·산·나무를 수직으로 곧게 세우는 역보정 비율 */
const SPRITE_VERTICAL_STAND = 1 / ISO_Y;

const IMPERIAL_ROADS: ReadonlyArray<readonly [[number, number], [number, number]]> = [
  [[20, 20], [25, 24]],
  [[20, 20], [18, 10]],
  [[18, 10], [27, 10]],
  [[20, 20], [12, 16]],
  [[12, 16], [9, 18]],
  [[25, 24], [31, 30]],
];

const DIR_TO_EDGE: ReadonlyArray<readonly [number, number]> = [
  [5, 0],
  [4, 5],
  [3, 4],
  [2, 3],
  [1, 2],
  [0, 1],
];

/** 사각형 받침대 0% 대지 밀착형(Organic Footprint) 프롭 우선 로드 */
const PROP_URLS: Readonly<Record<Exclude<TerrainType, "PLAIN">, string>> = {
  FARM: "/assets/map/props/FARM_ORGANIC.png?v=4",
  FOREST: "/assets/map/props/FOREST_V2.png?v=3",
  IRON: "/assets/map/props/IRON_T3.png?v=2",
  QUARRY: "/assets/map/props/QUARRY_ORGANIC.png?v=4",
  MOUNTAIN: "/assets/map/props/MOUNTAIN_V2.png?v=3",
  RIVER: "/assets/map/props/RIVER.png?v=1",
  PASS: "/assets/map/props/PASS_V2.png?v=3",
  CITY: "/assets/map/props/CITY_V2.png?v=2",
};

const PROP_FALLBACK_URLS: Readonly<Partial<Record<Exclude<TerrainType, "PLAIN">, string>>> = {
  FARM: "/assets/map/props/FARM_V2.png?v=3",
  FOREST: "/assets/map/props/FOREST.png?v=1",
  IRON: "/assets/map/props/IRON.png?v=1",
  QUARRY: "/assets/map/props/QUARRY_V2.png?v=3",
  MOUNTAIN: "/assets/map/props/MOUNTAIN.png?v=1",
  PASS: "/assets/map/props/PASS.png?v=1",
};

type FieldStructureKey = "FORT" | "WATCHTOWER" | "BARRICADE" | "HOME_CASTLE";

const FORTIFICATION_URLS: Readonly<Record<FieldStructureKey, string>> = {
  FORT: "/assets/map/props/FORT_V2.png?v=2",
  WATCHTOWER: "/assets/map/props/WATCHTOWER.png?v=1",
  BARRICADE: "/assets/map/props/BARRICADE.png?v=1",
  HOME_CASTLE: "/assets/map/props/HOME_CASTLE_7HEX.png?v=4",
};

const FORTIFICATION_FALLBACKS: Readonly<Partial<Record<FieldStructureKey, string>>> = {
  HOME_CASTLE: "/assets/map/props/HOME_CASTLE_V2.png?v=3",
};

const HIGH_TIER_PROP_URLS: Partial<Record<Exclude<TerrainType, "PLAIN">, string>> = {
  FARM: "/assets/map/props/FARM_ORGANIC.png?v=4",
  IRON: "/assets/map/props/IRON_T3.png?v=2",
};

async function loadTextureWithFallback(primary: string, fallback?: string): Promise<PIXI.Texture | null> {
  try {
    return await PIXI.Assets.load<PIXI.Texture>(primary);
  } catch {
    if (!fallback) return null;
    try {
      return await PIXI.Assets.load<PIXI.Texture>(fallback);
    } catch {
      return null;
    }
  }
}

/**
 * PixiJS v8 WebGL 가속 2.5D AAA 정통 삼국지 SLG 월드맵 엔진 v3 (글로벌 보급형 스마트폰 60fps 최적화)
 * - 도식적 SVG/벡터 알약 강물 전면 철거 → 2K 회화풍 리얼 강물 TilingSprite + 유기적 육각 마스킹 + 실시간 흐름
 * - 받침대 없는 Organic 자원지 프롭(대지 밀착) + 19타일 황성 / 7타일 주부 / 7타일 육각 주성 영지 비움 처리
 */
export class PixiWorldEngine {
  private app: PIXI.Application | null = null;
  private worldContainer: PIXI.Container | null = null;
  private layerGround: PIXI.Container | null = null;
  private gridGraphics: PIXI.Graphics | null = null;
  private layerRoads: PIXI.Graphics | null = null;
  private layerRiverBank: PIXI.Graphics | null = null;
  private riverMask: PIXI.Graphics | null = null;
  private riverWaterTiling: PIXI.TilingSprite | null = null;
  private layerTerritory: PIXI.Graphics | null = null;
  private layerShadows: PIXI.Graphics | null = null;
  private layerShadowSprites: PIXI.Container | null = null;
  private shadowRecords: ShadowSpriteRecord[] = [];
  private currentAtmosphere: WorldAtmosphereMode = "DAY";
  private layerProps: PIXI.Container | null = null;
  private layerFortressBase: PIXI.Graphics | null = null;
  private layerStructures: PIXI.Container | null = null;
  private layerAtmosphere: PIXI.Container | null = null;
  private groundTexture: PIXI.Texture | null = null;
  private waterTexture: PIXI.Texture | null = null;
  private propTextures: Partial<Record<Exclude<TerrainType, "PLAIN">, PIXI.Texture>> = {};
  private highTierPropTextures: Partial<Record<Exclude<TerrainType, "PLAIN">, PIXI.Texture>> = {};
  private structureTextures: Partial<Record<FieldStructureKey, PIXI.Texture>> = {};
  private destroyed = false;
  private initialized = false;

  async init(host: HTMLElement): Promise<void> {
    const app = new PIXI.Application();
    await app.init({
      resizeTo: host,
      backgroundColor: 0x26351f,
      antialias: true,
      autoDensity: true,
      resolution: Math.min(1.5, window.devicePixelRatio || 1),
      preference: "webgl",
    });

    if (this.destroyed) {
      app.destroy(true, { children: true });
      return;
    }

    host.innerHTML = "";
    const canvas = app.canvas;
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    canvas.style.display = "block";
    host.appendChild(canvas);

    this.app = app;

    const [groundTex, waterTex, propEntries, highTierEntries, fortEntries] = await Promise.all([
      loadTextureWithFallback("/assets/map/ground-seamless.jpg?v=4", "/assets/map/ground-seamless.jpg?v=1"),
      loadTextureWithFallback("/assets/map/water-seamless.jpg?v=1"),
      Promise.all(
        (Object.entries(PROP_URLS) as Array<[Exclude<TerrainType, "PLAIN">, string]>).map(
          async ([key, url]) => {
            const tex = await loadTextureWithFallback(url, PROP_FALLBACK_URLS[key]);
            return [key, tex] as const;
          }
        )
      ),
      Promise.all(
        (Object.entries(HIGH_TIER_PROP_URLS) as Array<[Exclude<TerrainType, "PLAIN">, string]>).map(
          async ([key, url]) => {
            if (!url) return [key, null] as const;
            const tex = await loadTextureWithFallback(url, PROP_FALLBACK_URLS[key]);
            return [key, tex] as const;
          }
        )
      ),
      Promise.all(
        (Object.entries(FORTIFICATION_URLS) as Array<[FieldStructureKey, string]>).map(
          async ([key, url]) => {
            const tex = await loadTextureWithFallback(url, FORTIFICATION_FALLBACKS[key]);
            return [key, tex] as const;
          }
        )
      ),
    ]);

    if (this.destroyed) {
      app.destroy(true, { children: true });
      return;
    }

    this.groundTexture = groundTex;
    this.waterTexture = waterTex;
    for (const [k, tex] of propEntries) if (tex) this.propTextures[k] = tex;
    for (const [k, tex] of highTierEntries) if (tex) this.highTierPropTextures[k] = tex;
    for (const [k, tex] of fortEntries) if (tex) this.structureTextures[k] = tex;

    const world = new PIXI.Container();
    const layerGround = new PIXI.Container();
    const layerRoads = new PIXI.Graphics();
    const layerRiverBank = new PIXI.Graphics();
    const layerRiverWater = new PIXI.Container();
    const riverMask = new PIXI.Graphics();
    const layerTerritory = new PIXI.Graphics();
    const layerShadows = new PIXI.Graphics();
    const layerShadowSprites = new PIXI.Container();
    const layerProps = new PIXI.Container();
    const layerFortressBase = new PIXI.Graphics();
    const layerStructures = new PIXI.Container();
    const layerAtmosphere = new PIXI.Container();

    // 살아있는 회화풍 강물 TilingSprite + 유기적 육각 강물 마스크 (도식적 벡터 알약 강물 완전 폐기!)
    let riverWaterTiling: PIXI.TilingSprite | null = null;
    if (this.waterTexture) {
      riverWaterTiling = new PIXI.TilingSprite({
        texture: this.waterTexture,
        width: 5600,
        height: 4600,
      });
      riverWaterTiling.x = -800;
      riverWaterTiling.y = -600;
      riverWaterTiling.tileScale.set(0.45, 0.45);
      riverWaterTiling.mask = riverMask;
      layerRiverWater.addChild(riverWaterTiling, riverMask);
    } else {
      layerRiverWater.addChild(riverMask);
    }

    // 경량 60fps 구름 그림자 6개 + 리얼 강물 수면 흐름 애니메이션
    const cloudShadows: PIXI.Graphics[] = [];
    for (let i = 0; i < 6; i++) {
      const g = new PIXI.Graphics();
      const rx = 190 + (i % 3) * 80;
      const ry = 85 + (i % 2) * 40;
      g.ellipse(0, 0, rx, ry).fill({ color: 0x0b140d, alpha: 0.07 });
      g.x = ((i * 590) % 3400) - 300;
      g.y = ((i * 410) % 2400) - 100;
      layerAtmosphere.addChild(g);
      cloudShadows.push(g);
    }
    app.ticker.add((ticker) => {
      const dt = ticker.deltaTime;
      if (riverWaterTiling) {
        riverWaterTiling.tilePosition.x += 0.16 * dt;
        riverWaterTiling.tilePosition.y += 0.05 * dt;
      }
      for (let i = 0; i < cloudShadows.length; i++) {
        const c = cloudShadows[i]!;
        c.x += (0.22 + (i % 3) * 0.07) * dt;
        c.y += 0.06 * dt;
        if (c.x > 3300) c.x = -350;
        if (c.y > 2500) c.y = -150;
      }
    });

    if (this.groundTexture) {
      const tiling = new PIXI.TilingSprite({
        texture: this.groundTexture,
        width: 5600,
        height: 4600,
      });
      tiling.x = -800;
      tiling.y = -600;
      tiling.tileScale.set(0.62, 0.62);
      layerGround.addChild(tiling);
    }

    const macroNoise = new PIXI.Graphics();
    for (let i = 0; i < 28; i++) {
      const nx = ((i * 563 + 170) % 3600) - 200;
      const ny = ((i * 419 + 130) % 2800) - 100;
      const rx = 220 + (i % 4) * 90;
      const ry = 145 + ((i * 3) % 3) * 70;
      const tone = i % 3 === 0 ? 0x20321b : i % 3 === 1 ? 0x8fa154 : 0x566b38;
      macroNoise.ellipse(nx, ny, rx, ry).fill({ color: tone, alpha: 0.1 });
    }
    layerGround.addChild(macroNoise);

    const gridGraphics = new PIXI.Graphics();
    layerGround.addChild(gridGraphics);

    world.addChild(
      layerGround,
      layerRoads,
      layerRiverBank,
      layerRiverWater,
      layerTerritory,
      layerShadows,
      layerShadowSprites,
      layerProps,
      layerFortressBase,
      layerStructures,
      layerAtmosphere
    );
    app.stage.addChild(world);

    this.worldContainer = world;
    this.layerGround = layerGround;
    this.gridGraphics = gridGraphics;
    this.layerRoads = layerRoads;
    this.layerRiverBank = layerRiverBank;
    this.riverMask = riverMask;
    this.riverWaterTiling = riverWaterTiling;
    this.layerTerritory = layerTerritory;
    this.layerShadows = layerShadows;
    this.layerShadowSprites = layerShadowSprites;
    this.layerProps = layerProps;
    this.layerFortressBase = layerFortressBase;
    this.layerStructures = layerStructures;
    this.layerAtmosphere = layerAtmosphere;
    this.initialized = true;
  }

  isReady(): boolean {
    return this.initialized && !this.destroyed;
  }

  rebuildWorld(params: PixiWorldUpdateParams): void {
    if (
      !this.isReady() ||
      !this.gridGraphics ||
      !this.layerRoads ||
      !this.layerRiverBank ||
      !this.riverMask ||
      !this.layerTerritory ||
      !this.layerShadows ||
      !this.layerShadowSprites ||
      !this.layerProps ||
      !this.layerFortressBase ||
      !this.layerStructures
    ) {
      return;
    }

    const { tiles, cities, players, myPlayerId, showSupplyRange, atmosphere } = params;
    if (atmosphere) this.currentAtmosphere = atmosphere;
    const citiesById = new Map(cities.map((c) => [c.id, c]));
    const playersById = new Map(players.map((p) => [p.id, p]));
    const myPlayer = myPlayerId ? playersById.get(myPlayerId) ?? null : null;

    // 멀티타일 성채(19타일 황성 / 7타일 주부) & 유저 주성(7타일) 내부 영지 예약 키
    const { allReservedKeys } = buildReservedStructureFootprintKeys({ cities, players });

    const ownerGroupByCoord = new Map<string, string>();
    const friendlyKeys = new Set<string>();
    const myAllianceId = myPlayer?.allianceId ?? null;
    for (const t of tiles) {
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
        const groupKey =
          rel === "SELF"
            ? "SELF"
            : rel === "ALLY"
              ? `ALLY:${t.ownerAllianceId ?? myAllianceId ?? ""}`
              : `${rel}:${t.ownerAllianceId ?? t.ownerPlayerId}`;
        ownerGroupByCoord.set(`${t.q},${t.r}`, groupKey);
        if (rel === "SELF" || rel === "ALLY") friendlyKeys.add(`${t.q},${t.r}`);
      }
    }

    // 1. 지형별 은은한 바닥 틴트 + 미세 육각 가이드선
    this.gridGraphics.clear();
    for (const tile of tiles) {
      const { x, y } = new HexCoord(tile.q, tile.r).toPixel(HEX_SIZE);
      const verts = getHexVertices(x, y, HEX_SIZE);
      const flat = verts.flatMap((v) => [v.x, v.y]);
      const terrainTint = TERRAIN_GROUND_TINTS[tile.terrain];
      if (terrainTint && !tile.ownerPlayerId && !allReservedKeys.has(`${tile.q},${tile.r}`)) {
        this.gridGraphics
          .poly(flat, true)
          .fill({ color: terrainTint.color, alpha: terrainTint.alpha * 0.55 });
      }
      this.gridGraphics.poly(flat, true);
    }
    this.gridGraphics.stroke({ width: 0.8, color: 0xf7ebd0, alpha: 0.13 });

    // 2. 황토·석조 중원 대도로망
    this.layerRoads.clear();
    const roadSegments = IMPERIAL_ROADS.map(
      ([[q1, r1], [q2, r2]]) =>
        [new HexCoord(q1, r1).toPixel(HEX_SIZE), new HexCoord(q2, r2).toPixel(HEX_SIZE)] as const
    );
    drawImperialRoadNetwork(this.layerRoads, roadSegments);

    // 3. 리얼 회화풍 강물 마스킹 (도식적 벡터 알약 강물 100% 철거 + 유기적 라운드 수로로 육각 톱니 제거!)
    this.layerRiverBank.clear();
    this.riverMask.clear();
    const riverTiles = tiles.filter((t) => t.terrain === "RIVER" || t.terrain === "PASS");
    const riverSet = new Set(riverTiles.map((t) => `${t.q},${t.r}`));
    const waterMaskColor = this.waterTexture ? 0xffffff : 0x1d4d5e;
    const bankR = HEX_SIZE * 0.99;
    const waterR = HEX_SIZE * 0.85;

    // 100% Fill-only 캡슐(양 끝 원 + 연결 직사각형)로 모든 모바일 GPU 스텐실 마스크 안전 보장 + 육각 톱니 제거
    const addSmoothBridge = (
      g: PIXI.Graphics,
      x1: number,
      y1: number,
      x2: number,
      y2: number,
      halfWidth: number,
      color: number,
      alpha: number
    ) => {
      const dx = x2 - x1;
      const dy = y2 - y1;
      const len = Math.hypot(dx, dy);
      if (len < 0.01) return;
      const nx = (-dy / len) * halfWidth;
      const ny = (dx / len) * halfWidth;
      g.poly(
        [x1 + nx, y1 + ny, x2 + nx, y2 + ny, x2 - nx, y2 - ny, x1 - nx, y1 - ny],
        true
      ).fill({ color, alpha });
    };

    for (const t of riverTiles) {
      const p1 = new HexCoord(t.q, t.r).toPixel(HEX_SIZE);
      // 부드러운 모래·흙 기슭 + 리얼 수면 원형 노드
      this.layerRiverBank.circle(p1.x, p1.y, bankR).fill({ color: 0x7c7252, alpha: 0.48 });
      this.riverMask.circle(p1.x, p1.y, waterR).fill({ color: waterMaskColor, alpha: 1 });

      // 인접 강/관문 타일과 부드럽게 연결 (중복 방지를 위해 3방향만 연결)
      for (let i = 0; i < 3; i++) {
        const d = HEX_DIRECTIONS[i];
        if (!d) continue;
        const nq = t.q + d.dq;
        const nr = t.r + d.dr;
        if (!riverSet.has(`${nq},${nr}`)) continue;
        const p2 = new HexCoord(nq, nr).toPixel(HEX_SIZE);
        addSmoothBridge(this.layerRiverBank, p1.x, p1.y, p2.x, p2.y, bankR * 0.96, 0x7c7252, 0.48);
        addSmoothBridge(this.riverMask, p1.x, p1.y, p2.x, p2.y, waterR * 0.96, waterMaskColor, 1);
      }
    }

    // 4. 점령 영토 바닥색 + 병합 외곽 국경선
    const tg = this.layerTerritory;
    tg.clear();

    for (const tile of tiles) {
      const { x, y } = new HexCoord(tile.q, tile.r).toPixel(HEX_SIZE);
      const owner = tile.ownerPlayerId ? playersById.get(tile.ownerPlayerId) : null;

      if (owner) {
        const style = getTerritoryStyle({
          ownerPlayerId: tile.ownerPlayerId,
          ownerAllianceId: tile.ownerAllianceId ?? owner.allianceId,
          ownerFactionType: owner.factionType,
          ownerAiTier: owner.aiTier,
          myPlayerId,
          myAllianceId,
        });
        const verts = getHexVertices(x, y, HEX_SIZE - 0.5);
        const flat = verts.flatMap((v) => [v.x, v.y]);

        if (tile.isRoad) {
          tg.poly(flat, true).fill({ color: style.roadFillNum, alpha: 0.28 });
          tg.poly(flat, true).stroke({ width: 1.8, color: 0xfde68a, alpha: 0.82 });
        } else {
          tg.poly(flat, true).fill({ color: style.fillNum, alpha: style.fillAlpha });
          tg.poly(flat, true).stroke({ width: 0.9, color: style.borderNum, alpha: 0.3 });

          if (style.hatch) {
            const r = HEX_SIZE * 0.44;
            tg.moveTo(x - r, y - r * 0.35)
              .lineTo(x + r * 0.35, y + r)
              .moveTo(x - r * 0.35, y - r)
              .lineTo(x + r, y + r * 0.35)
              .stroke({ width: 1.35, color: style.borderNum, alpha: 0.28 });
          }
        }

        const myGroup = ownerGroupByCoord.get(`${tile.q},${tile.r}`);
        for (let i = 0; i < 6; i++) {
          const d = HEX_DIRECTIONS[i];
          if (!d) continue;
          const nGroup = ownerGroupByCoord.get(`${tile.q + d.dq},${tile.r + d.dr}`);
          if (nGroup !== myGroup) {
            const edge = DIR_TO_EDGE[i];
            if (!edge) continue;
            const p1 = verts[edge[0]];
            const p2 = verts[edge[1]];
            if (p1 && p2) {
              tg.moveTo(p1.x, p1.y)
                .lineTo(p2.x, p2.y)
                .stroke({ width: 5.4, color: style.outerBorderNum, alpha: 0.78, cap: "round" });
              tg.moveTo(p1.x, p1.y)
                .lineTo(p2.x, p2.y)
                .stroke({ width: 3.0, color: style.borderNum, alpha: 0.98, cap: "round" });
            }
          }
        }
      } else if (
        showSupplyRange &&
        myPlayerId &&
        tile.terrain !== "MOUNTAIN" &&
        tile.terrain !== "RIVER" &&
        new HexCoord(tile.q, tile.r).neighbors().some((n) => friendlyKeys.has(n.key()))
      ) {
        const verts = getHexVertices(x, y, HEX_SIZE - 2.2);
        tg.poly(verts.flatMap((v) => [v.x, v.y]), true).stroke({
          width: 1.4,
          color: 0x7dd3fc,
          alpha: 0.5,
        });
      }
    }

    // 5. 대지 밀착형(Organic Footprint) 지형/자원 프롭 + 실루엣 접촉 그림자 레이어 (태양광 실시간 연동!)
    const sg = this.layerShadows;
    sg.clear();
    this.layerShadowSprites.removeChildren().forEach((c) => c.destroy());
    this.shadowRecords = [];
    this.layerProps.removeChildren().forEach((c) => c.destroy());
    const sortedTiles = [...tiles].sort((a, b) => a.r - b.r || a.q - b.q);

    const addSilhouetteShadow = (
      tex: PIXI.Texture,
      baseX: number,
      baseY: number,
      scaleX: number,
      scaleY: number,
      heightFactor: number
    ) => {
      if (!this.layerShadowSprites) return;
      const sh = new PIXI.Sprite(tex);
      sh.anchor.set(0.5, 0.84);
      this.layerShadowSprites.addChild(sh);
      this.shadowRecords.push({
        sprite: sh,
        baseScaleX: scaleX,
        baseScaleY: scaleY,
        baseX,
        baseY,
        heightFactor,
      });
    };

    for (const tile of sortedTiles) {
      if (tile.terrain === "PLAIN" || tile.terrain === "CITY" || tile.terrain === "RIVER") continue;
      // 성채(19/7타일) 및 유저 주성(7타일) 영역 내부는 잡다한 자원지 프롭을 비워 웅장한 도시 공간 확보!
      if (tile.terrain !== "PASS" && allReservedKeys.has(`${tile.q},${tile.r}`)) continue;

      const isHighTier = tile.resourceLevel >= 7;
      const tex =
        (isHighTier ? this.highTierPropTextures[tile.terrain] : undefined) ??
        this.propTextures[tile.terrain];
      if (!tex) continue;

      const { x, y } = new HexCoord(tile.q, tile.r).toPixel(HEX_SIZE);
      const hash = Math.abs(tile.q * 31 + tile.r * 17);
      const flipX = tile.terrain === "PASS" ? 1 : hash % 2 === 0 ? 1 : -1;
      const jitter = 0.96 + (hash % 9) * 0.01;
      const lv = Math.max(1, Math.min(10, tile.resourceLevel || 1));
      const levelScaleMult = 0.8 + (lv - 1) * 0.055;

      let baseWidth = HEX_SIZE * 1.92 * levelScaleMult;
      let offsetY = 1;
      if (tile.terrain === "MOUNTAIN") {
        const peakVar = 0.84 + (hash % 7) * 0.055;
        baseWidth = HEX_SIZE * 2.55 * peakVar;
        offsetY = -6 + (hash % 5) * 2;
      } else if (tile.terrain === "PASS") {
        baseWidth = HEX_SIZE * 2.38;
        offsetY = -2;
      } else if (tile.terrain === "FOREST") {
        baseWidth = HEX_SIZE * 2.08 * levelScaleMult;
      }

      const propX = x + (tile.terrain === "MOUNTAIN" ? ((hash % 5) - 2) * 2.2 : 0);
      const propY = y + offsetY;
      const scale = (baseWidth / tex.width) * jitter;
      // 평탄한 농지/채석장은 지면 각도에 더 밀착(1.15x), 산/숲/관문은 2.5D로 꼿꼿하게(1/ISO_Y)!
      const standMult = tile.terrain === "FARM" || tile.terrain === "QUARRY" ? 1.15 : SPRITE_VERTICAL_STAND;

      // 입체 지형(산·숲·관문·철광)에 진짜 실루엣 투영 그림자 + 얇은 접지 AO 적용!
      if (tile.terrain === "MOUNTAIN" || tile.terrain === "FOREST" || tile.terrain === "PASS" || tile.terrain === "IRON") {
        sg.ellipse(propX, y + 6, baseWidth * 0.28, baseWidth * 0.14).fill({
          color: 0x070d07,
          alpha: tile.terrain === "MOUNTAIN" ? 0.24 : 0.14,
        });
        addSilhouetteShadow(
          tex,
          propX,
          propY + baseWidth * 0.16,
          scale * flipX,
          scale * standMult,
          tile.terrain === "MOUNTAIN" ? 1.15 : tile.terrain === "PASS" ? 1.05 : 0.85
        );
      }

      const sprite = new PIXI.Sprite(tex);
      sprite.anchor.set(0.5, 0.58);
      sprite.x = propX;
      sprite.y = propY;
      sprite.scale.set(scale * flipX, scale * standMult);
      if (tile.terrain === "MOUNTAIN") {
        const mTints = [0xffffff, 0xf2ede0, 0xe4eadc, 0xf7f0db];
        sprite.tint = mTints[hash % mTints.length] ?? 0xffffff;
      }
      this.layerProps.addChild(sprite);
    }

    // 6. 멀티타일 NPC 성채(19타일 황성 / 7타일 주부) + 7타일 육각 유저 주성 + 야전 축성물
    const fg = this.layerFortressBase;
    fg.clear();
    this.layerStructures.removeChildren().forEach((c) => c.destroy());
    const cityTex = this.propTextures.CITY;
    const homeTex = this.structureTextures.HOME_CASTLE ?? cityTex;

    const sortedCities = [...cities].sort((a, b) => a.centerR - b.centerR || a.centerQ - b.centerQ);
    for (const city of sortedCities) {
      const { x, y } = new HexCoord(city.centerQ, city.centerR).toPixel(HEX_SIZE);
      const owner = city.ownerPlayerId ? playersById.get(city.ownerPlayerId) : null;
      const style = getTerritoryStyle({
        ownerPlayerId: city.ownerPlayerId,
        ownerAllianceId: city.ownerAllianceId ?? owner?.allianceId,
        ownerFactionType: owner?.factionType,
        ownerAiTier: owner?.aiTier,
        myPlayerId,
        myAllianceId,
      });
      const bannerColor = city.ownerPlayerId ? style.borderNum : 0xf59e0b;
      drawCityFortressRampart(fg, x, y, city.tier, bannerColor);

      if (cityTex) {
        const sprite = new PIXI.Sprite(cityTex);
        sprite.anchor.set(0.5, 0.56);
        sprite.x = x;
        sprite.y = y + 2;
        const radius = getCityFootprintRadius(city.tier);
        // 19타일 황성(R=2)은 초거대 3.65x, 7타일 주부(R=1)는 2.55x로 넓은 영지에 꽉 차게!
        const mult = radius >= 2 ? 3.65 : 2.55;
        const scale = (HEX_SIZE * 2 * mult) / cityTex.width;
        sprite.scale.set(scale, scale * SPRITE_VERTICAL_STAND);
        if (city.tier === 1) sprite.tint = 0xfff8dc;
        // 19/7타일 대성채 실루엣 투영 그림자 + 접지 AO
        sg.ellipse(x, y + 10, HEX_SIZE * mult * 0.66, HEX_SIZE * mult * 0.38).fill({
          color: 0x060b07,
          alpha: 0.22,
        });
        addSilhouetteShadow(
          cityTex,
          x,
          y + HEX_SIZE * mult * 0.28,
          scale,
          scale * SPRITE_VERTICAL_STAND,
          radius >= 2 ? 1.35 : 1.12
        );
        this.layerStructures.addChild(sprite);
      }
    }

    // 7타일 육각 클러스터 유저/AI 주성(본성)
    if (homeTex) {
      const sortedPlayers = [...players].sort((a, b) => a.homeR - b.homeR || a.homeQ - b.homeQ);
      for (const p of sortedPlayers) {
        if (citiesById.size > 0 && cities.some((c) => c.centerQ === p.homeQ && c.centerR === p.homeR)) {
          continue;
        }
        const { x, y } = new HexCoord(p.homeQ, p.homeR).toPixel(HEX_SIZE);
        const hallLv = p.buildings.hall ?? 1;
        // 7타일(반경 1 육각 클러스터)을 당당하게 채우는 웅장한 주성 스케일!
        const mult = p.factionType === "AI" ? 2.05 : hallLv >= 6 ? 2.32 : hallLv >= 3 ? 2.15 : 1.98;

        sg.ellipse(x, y + 9, HEX_SIZE * mult * 0.58, HEX_SIZE * mult * 0.34).fill({
          color: 0x070c07,
          alpha: 0.2,
        });

        const sprite = new PIXI.Sprite(homeTex);
        sprite.anchor.set(0.5, 0.56);
        sprite.x = x;
        sprite.y = y + 2;
        const scale = (HEX_SIZE * 2 * mult) / homeTex.width;
        sprite.scale.set(scale, scale * SPRITE_VERTICAL_STAND);
        addSilhouetteShadow(
          homeTex,
          x,
          y + HEX_SIZE * mult * 0.26,
          scale,
          scale * SPRITE_VERTICAL_STAND,
          1.05
        );
        if (p.factionType === "AI") {
          sprite.tint = p.aiTier === "L2_WARLORD" ? 0xfde68a : 0xe9d5ff;
        }
        this.layerStructures.addChild(sprite);
      }
    }

    for (const tile of sortedTiles) {
      if (tile.cityId || allReservedKeys.has(`${tile.q},${tile.r}`)) continue;
      const bt = tile.buildingType;
      if (bt !== "FORT" && bt !== "WATCHTOWER" && bt !== "BARRICADE") continue;
      const tex = this.structureTextures[bt] ?? this.propTextures.PASS ?? cityTex;
      if (!tex) continue;
      const { x, y } = new HexCoord(tile.q, tile.r).toPixel(HEX_SIZE);
      sg.ellipse(x + 4, y + 6, HEX_SIZE * 0.65, HEX_SIZE * 0.4).fill({ color: 0x090e09, alpha: 0.25 });

      const sprite = new PIXI.Sprite(tex);
      sprite.anchor.set(0.5, 0.62);
      sprite.x = x;
      sprite.y = y;
      const diameter = bt === "FORT" ? HEX_SIZE * 2.08 : bt === "WATCHTOWER" ? HEX_SIZE * 1.98 : HEX_SIZE * 1.82;
      const scale = diameter / tex.width;
      sprite.scale.set(scale, scale * SPRITE_VERTICAL_STAND);
      addSilhouetteShadow(tex, x, y + diameter * 0.16, scale, scale * SPRITE_VERTICAL_STAND, 0.9);
      this.layerStructures.addChild(sprite);
    }

    // 현재 시간대(낮/황혼/야전)에 맞는 태양광 실루엣 그림자 즉시 적용
    this.setAtmosphere(this.currentAtmosphere);
  }

  /** 낮(DAY)·황혼(DUSK)·야전(NIGHT) 태양/달 각도에 맞춰 모든 성채·주성·산맥 실루엣 그림자를 0.1ms 내 실시간 변형 */
  setAtmosphere(mode: WorldAtmosphereMode): void {
    this.currentAtmosphere = mode;
    const preset = SUN_SHADOW_PRESETS[mode];
    for (const rec of this.shadowRecords) {
      rec.sprite.x = rec.baseX + preset.shiftX * rec.heightFactor;
      rec.sprite.y = rec.baseY + preset.shiftY * rec.heightFactor;
      rec.sprite.scale.set(rec.baseScaleX, rec.baseScaleY * preset.scaleYMult);
      rec.sprite.skew.set(preset.skewX, 0);
      rec.sprite.tint = preset.tint;
      rec.sprite.alpha = preset.alpha;
    }
  }

  syncCamera(camera: WorldCameraState, width: number, height: number): void {
    if (!this.worldContainer) return;
    this.worldContainer.x = width / 2 + camera.x;
    this.worldContainer.y = height / 2 + camera.y;
    this.worldContainer.scale.set(camera.zoom, camera.zoom * ISO_Y);

    if (this.gridGraphics) {
      this.gridGraphics.alpha = camera.zoom < 0.62 ? 0.0 : Math.min(1, (camera.zoom - 0.62) * 2.2);
    }
    if (this.layerTerritory) {
      this.layerTerritory.alpha = camera.zoom < 0.72 ? 0.88 : 1.0;
    }
  }

  destroy(): void {
    this.destroyed = true;
    this.initialized = false;
    if (this.app) {
      this.app.destroy(true, { children: true });
      this.app = null;
    }
    this.worldContainer = null;
    this.layerGround = null;
    this.gridGraphics = null;
    this.layerRoads = null;
    this.layerRiverBank = null;
    this.riverMask = null;
    this.riverWaterTiling = null;
    this.layerTerritory = null;
    this.layerShadows = null;
    this.layerShadowSprites = null;
    this.shadowRecords = [];
    this.layerProps = null;
    this.layerFortressBase = null;
    this.layerStructures = null;
    this.layerAtmosphere = null;
  }
}
