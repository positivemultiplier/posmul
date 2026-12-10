import * as PIXI from "pixi.js";
import type {
  CityEntity,
  HexTileEntity,
  PlayerEntity,
  TerrainType,
} from "@/domain/entities/game-models";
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

export interface PixiWorldUpdateParams {
  readonly tiles: ReadonlyArray<HexTileEntity>;
  readonly cities: ReadonlyArray<CityEntity>;
  readonly players: ReadonlyArray<PlayerEntity>;
  readonly myPlayerId: string | null;
  readonly showSupplyRange: boolean;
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

const PROP_URLS: Readonly<Record<Exclude<TerrainType, "PLAIN">, string>> = {
  FARM: "/assets/map/props/FARM_V2.png?v=3",
  FOREST: "/assets/map/props/FOREST_V2.png?v=3",
  IRON: "/assets/map/props/IRON_T3.png?v=2",
  QUARRY: "/assets/map/props/QUARRY_V2.png?v=3",
  MOUNTAIN: "/assets/map/props/MOUNTAIN_V2.png?v=3",
  RIVER: "/assets/map/props/RIVER.png?v=1",
  PASS: "/assets/map/props/PASS_V2.png?v=3",
  CITY: "/assets/map/props/CITY_V2.png?v=2",
};

const PROP_FALLBACK_URLS: Readonly<Partial<Record<Exclude<TerrainType, "PLAIN">, string>>> = {
  FARM: "/assets/map/props/FARM.png?v=1",
  FOREST: "/assets/map/props/FOREST.png?v=1",
  IRON: "/assets/map/props/IRON.png?v=1",
  QUARRY: "/assets/map/props/QUARRY.png?v=1",
  MOUNTAIN: "/assets/map/props/MOUNTAIN.png?v=1",
  PASS: "/assets/map/props/PASS.png?v=1",
};

type FieldStructureKey = "FORT" | "WATCHTOWER" | "BARRICADE" | "HOME_CASTLE";

const FORTIFICATION_URLS: Readonly<Record<FieldStructureKey, string>> = {
  FORT: "/assets/map/props/FORT_V2.png?v=2",
  WATCHTOWER: "/assets/map/props/WATCHTOWER.png?v=1",
  BARRICADE: "/assets/map/props/BARRICADE.png?v=1",
  HOME_CASTLE: "/assets/map/props/HOME_CASTLE_V2.png?v=3",
};

/** 고레벨 자원지(Lv.7~10) 전용 3D 대형 스프라이트 오버라이드 */
const HIGH_TIER_PROP_URLS: Partial<Record<Exclude<TerrainType, "PLAIN">, string>> = {
  FARM: "/assets/map/props/FARM_T3.png?v=2",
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
 * PixiJS v8 WebGL 가속 2.5D AAA 정통 삼국지 SLG 월드맵 엔진 (보급형 스마트폰 60fps 최적화)
 * - Layer 1 (Ground): 2K 햇살 초원 심리스 TilingSprite + 따뜻한 대지 구릉 명암 + 미세 육각 가이드선
 * - Layer 2 (Rivers & Roads): 모래톱·청록 연속 강물 리본 + 3단 황토/석조 중원 대도로망
 * - Layer 3 (Territory): 고대비 관계별 영토 채움·빗금 + 병합 외곽 세력 국경선
 * - Layer 4 (Shadows & Props): 단일 Graphics 접촉 그림자 배치 + 2.5D 수직 역보정 Y-Sorting 지형 프롭
 * - Layer 5 (Fortress & Structures): 3×3 입체 석조 외성벽·사방 성문·6각루 + 전용 유저 본성 & 축성물
 * - Layer 6 (Atmosphere): 저부하 60fps 구름 그림자
 */
export class PixiWorldEngine {
  private app: PIXI.Application | null = null;
  private worldContainer: PIXI.Container | null = null;
  private layerGround: PIXI.Container | null = null;
  private gridGraphics: PIXI.Graphics | null = null;
  private layerRivers: PIXI.Graphics | null = null;
  private layerTerritory: PIXI.Graphics | null = null;
  private layerShadows: PIXI.Graphics | null = null;
  private layerProps: PIXI.Container | null = null;
  private layerFortressWalls: PIXI.Graphics | null = null;
  private layerStructures: PIXI.Container | null = null;
  private layerAtmosphere: PIXI.Container | null = null;
  private groundTexture: PIXI.Texture | null = null;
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
      // 글로벌 저사양 모바일 GPU 60fps 방어를 위해 DPR 최대 1.5로 최적화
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

    const [groundTex, propEntries, highTierEntries, fortEntries] = await Promise.all([
      loadTextureWithFallback("/assets/map/ground-seamless.jpg?v=4", "/assets/map/ground-seamless.jpg?v=1"),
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
            const tex = await loadTextureWithFallback(url);
            return [key, tex] as const;
          }
        )
      ),
      Promise.all(
        (Object.entries(FORTIFICATION_URLS) as Array<[FieldStructureKey, string]>).map(
          async ([key, url]) => {
            const tex = await loadTextureWithFallback(url);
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
    for (const [k, tex] of propEntries) {
      if (tex) this.propTextures[k] = tex;
    }
    for (const [k, tex] of highTierEntries) {
      if (tex) this.highTierPropTextures[k] = tex;
    }
    for (const [k, tex] of fortEntries) {
      if (tex) this.structureTextures[k] = tex;
    }

    const world = new PIXI.Container();
    const layerGround = new PIXI.Container();
    const layerRivers = new PIXI.Graphics();
    const layerTerritory = new PIXI.Graphics();
    const layerShadows = new PIXI.Graphics();
    const layerProps = new PIXI.Container();
    const layerFortressWalls = new PIXI.Graphics();
    const layerStructures = new PIXI.Container();
    const layerAtmosphere = new PIXI.Container();

    // 경량 60fps 구름 그림자 8개 (저사양 스마트폰 GPU 부담 최소화)
    const cloudShadows: PIXI.Graphics[] = [];
    for (let i = 0; i < 8; i++) {
      const g = new PIXI.Graphics();
      const rx = 180 + (i % 3) * 75;
      const ry = 85 + (i % 2) * 38;
      g.ellipse(0, 0, rx, ry).fill({ color: 0x0b140d, alpha: 0.08 });
      g.ellipse(rx * 0.32, -ry * 0.22, rx * 0.62, ry * 0.62).fill({ color: 0x0b140d, alpha: 0.06 });
      g.x = ((i * 510) % 3400) - 300;
      g.y = ((i * 370) % 2400) - 100;
      layerAtmosphere.addChild(g);
      cloudShadows.push(g);
    }
    app.ticker.add((ticker) => {
      const dt = ticker.deltaTime;
      for (let i = 0; i < cloudShadows.length; i++) {
        const c = cloudShadows[i]!;
        c.x += (0.24 + (i % 3) * 0.08) * dt;
        c.y += 0.07 * dt;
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
      // 1024px 고해상도 2K 심리스 텍스처를 0.62 배율로 밀도감 있게 배치해 풀결·흙결 선명 유지
      tiling.tileScale.set(0.62, 0.62);
      layerGround.addChild(tiling);
    }

    // 따뜻한 오후 햇살 구릉 명암 패치 (타일링 반복감 제거 + 자연스러운 대지 기복)
    const macroNoise = new PIXI.Graphics();
    for (let i = 0; i < 32; i++) {
      const nx = ((i * 563 + 170) % 3600) - 200;
      const ny = ((i * 419 + 130) % 2800) - 100;
      const rx = 210 + (i % 4) * 90;
      const ry = 140 + ((i * 3) % 3) * 70;
      const tone = i % 3 === 0 ? 0x20321b : i % 3 === 1 ? 0x8fa154 : 0x566b38;
      macroNoise.ellipse(nx, ny, rx, ry).fill({ color: tone, alpha: 0.11 });
    }
    layerGround.addChild(macroNoise);

    const gridGraphics = new PIXI.Graphics();
    layerGround.addChild(gridGraphics);

    world.addChild(
      layerGround,
      layerRivers,
      layerTerritory,
      layerShadows,
      layerProps,
      layerFortressWalls,
      layerStructures,
      layerAtmosphere
    );
    app.stage.addChild(world);

    this.worldContainer = world;
    this.layerGround = layerGround;
    this.gridGraphics = gridGraphics;
    this.layerRivers = layerRivers;
    this.layerTerritory = layerTerritory;
    this.layerShadows = layerShadows;
    this.layerProps = layerProps;
    this.layerFortressWalls = layerFortressWalls;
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
      !this.layerTerritory ||
      !this.layerShadows ||
      !this.layerProps ||
      !this.layerFortressWalls ||
      !this.layerStructures
    ) {
      return;
    }

    const { tiles, cities, players, myPlayerId, showSupplyRange } = params;
    const citiesById = new Map(cities.map((c) => [c.id, c]));
    const playersById = new Map(players.map((p) => [p.id, p]));
    const myPlayer = myPlayerId ? playersById.get(myPlayerId) ?? null : null;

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

    // 1. 지형별 은은한 바닥 틴트 + 세련된 저대비 육각 가이드선
    this.gridGraphics.clear();
    for (const tile of tiles) {
      const { x, y } = new HexCoord(tile.q, tile.r).toPixel(HEX_SIZE);
      const verts = getHexVertices(x, y, HEX_SIZE);
      const flat = verts.flatMap((v) => [v.x, v.y]);
      const terrainTint = TERRAIN_GROUND_TINTS[tile.terrain];
      if (terrainTint && !tile.ownerPlayerId) {
        this.gridGraphics
          .poly(flat, true)
          .fill({ color: terrainTint.color, alpha: terrainTint.alpha * 0.72 });
      }
      this.gridGraphics.poly(flat, true);
    }
    this.gridGraphics.stroke({ width: 0.85, color: 0xf7ebd0, alpha: 0.14 });

    // 2. 연속 강물 리본 (에메랄드-블루 강물 + 모래 강둑 + 은빛 물결) + 황토·석조 중원 대도로망
    if (this.layerRivers) {
      const rg = this.layerRivers;
      rg.clear();

      // 2-1. 황토·석조 중원 성채 연결 대도로망 (강물 밑에 자연스럽게 깔림)
      const roadSegments = IMPERIAL_ROADS.map(
        ([[q1, r1], [q2, r2]]) =>
          [new HexCoord(q1, r1).toPixel(HEX_SIZE), new HexCoord(q2, r2).toPixel(HEX_SIZE)] as const
      );
      drawImperialRoadNetwork(rg, roadSegments);

      // 2-2. 자연스러운 저채도 회화풍 연속 강줄기 (모래톱 + 깊은 강청 + 물결 반사)
      const waterCoords = new Set<string>();
      for (const t of tiles) {
        if (t.terrain === "RIVER" || t.terrain === "PASS") {
          waterCoords.add(`${t.q},${t.r}`);
        }
      }
      const drawRiverLayer = (width: number, color: number, alpha: number, wobble = 0) => {
        for (const t of tiles) {
          if (t.terrain !== "RIVER" && t.terrain !== "PASS") continue;
          const p1 = new HexCoord(t.q, t.r).toPixel(HEX_SIZE);
          const ox1 = wobble ? Math.sin(t.q * 1.7 + t.r) * wobble : 0;
          const oy1 = wobble ? Math.cos(t.q + t.r * 1.3) * wobble : 0;
          rg.circle(p1.x + ox1, p1.y + oy1, width * 0.48).fill({ color, alpha });
          for (const d of HEX_DIRECTIONS) {
            const nq = t.q + d.dq;
            const nr = t.r + d.dr;
            if (waterCoords.has(`${nq},${nr}`) && (nq > t.q || (nq === t.q && nr > t.r))) {
              const p2 = new HexCoord(nq, nr).toPixel(HEX_SIZE);
              const mx = (p1.x + p2.x) * 0.5 + Math.sin((t.q + nq) * 2.1) * (wobble + 3.5);
              const my = (p1.y + p2.y) * 0.5 + Math.cos((t.r + nr) * 1.9) * (wobble + 2.5);
              rg.moveTo(p1.x + ox1, p1.y + oy1)
                .quadraticCurveTo(mx, my, p2.x, p2.y)
                .stroke({ width, color, alpha, cap: "round" });
            }
          }
        }
      };
      drawRiverLayer(58, 0x8f825e, 0.45, 2.5); // 자연 모래톱·수초 기슭
      drawRiverLayer(42, 0x1d4d5e, 0.88, 1.5); // 저채도 깊은 강청색
      drawRiverLayer(24, 0x2b6e82, 0.72, 1.0); // 중앙 수류
      drawRiverLayer(6, 0x9cd6e8, 0.28, 2.2); // 은은한 수면 반사선
    }

    // 3. 점령 영토 바닥색 + 병합된 외곽 국경선 (지형 프롭 아래에 깔아 건물/산이 가려지지 않게!)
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

    // 4. 단일 공유 그림자 배치 + 2.5D 수직 역보정 Y-Sorting 지형/자원 프롭
    const sg = this.layerShadows;
    sg.clear();
    this.layerProps.removeChildren().forEach((c) => c.destroy());
    const sortedTiles = [...tiles].sort((a, b) => a.r - b.r || a.q - b.q);

    for (const tile of sortedTiles) {
      if (tile.terrain === "PLAIN" || tile.terrain === "CITY" || tile.terrain === "RIVER") continue;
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
      const levelScaleMult = 0.78 + (lv - 1) * 0.062;

      let baseWidth = HEX_SIZE * 1.92 * levelScaleMult;
      let offsetY = 2;
      if (tile.terrain === "MOUNTAIN") {
        // 산맥 군집 반복감 제거: 봉우리별 크기·위치·명도 자연 변주
        const peakVar = 0.84 + (hash % 7) * 0.055;
        baseWidth = HEX_SIZE * 2.55 * peakVar;
        offsetY = -6 + (hash % 5) * 2;
      } else if (tile.terrain === "PASS") {
        baseWidth = HEX_SIZE * 2.35;
        offsetY = -2;
      } else if (tile.terrain === "FOREST") {
        baseWidth = HEX_SIZE * 2.1 * levelScaleMult;
      }

      // 좌상단 오후 햇살 → 우하단 부드러운 접촉 그림자 (단일 Graphics 배치!)
      sg.ellipse(x + 5, y + 6, baseWidth * 0.34, baseWidth * 0.21).fill({
        color: 0x0a1109,
        alpha: tile.terrain === "MOUNTAIN" ? 0.34 : 0.24,
      });

      const sprite = new PIXI.Sprite(tex);
      sprite.anchor.set(0.5, 0.62);
      sprite.x = x + (tile.terrain === "MOUNTAIN" ? ((hash % 5) - 2) * 2.2 : 0);
      sprite.y = y + offsetY;
      const scale = (baseWidth / tex.width) * jitter;
      // 핵심: scaleY에 SPRITE_VERTICAL_STAND(1 / 0.70) 적용 → 2.5D 입체 솟아오름!
      sprite.scale.set(scale * flipX, scale * SPRITE_VERTICAL_STAND);
      if (tile.terrain === "MOUNTAIN") {
        const mTints = [0xffffff, 0xf2ede0, 0xe4eadc, 0xf7f0db];
        sprite.tint = mTints[hash % mTints.length] ?? 0xffffff;
      }
      this.layerProps.addChild(sprite);
    }

    // 5. 3×3 멀티타일 석조 성곽 외벽 + Tier별 성채 + 전용 유저 본성 + 야전 축성물
    const fg = this.layerFortressWalls;
    fg.clear();
    this.layerStructures.removeChildren().forEach((c) => c.destroy());
    const cityTex = this.propTextures.CITY;
    const homeTex = this.structureTextures.HOME_CASTLE ?? cityTex;

    // 5-1. 5대 NPC 성채 (입체 석조 성곽 + 사방 성문 + 6각루 + 중심 대형 성채)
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
        sprite.anchor.set(0.5, 0.62);
        sprite.x = x;
        sprite.y = y + 4;
        const mult = city.tier === 1 ? 2.85 : city.tier === 2 ? 2.25 : 1.72;
        const scale = (HEX_SIZE * 2 * mult) / cityTex.width;
        sprite.scale.set(scale, scale * SPRITE_VERTICAL_STAND);
        if (city.tier === 1) sprite.tint = 0xfff8dc;
        this.layerStructures.addChild(sprite);
      }
    }

    // 5-2. 유저 & AI 본성 (전용 HOME_CASTLE_V2 스프라이트 + 접촉 그림자)
    if (homeTex) {
      const sortedPlayers = [...players].sort((a, b) => a.homeR - b.homeR || a.homeQ - b.homeQ);
      for (const p of sortedPlayers) {
        if (citiesById.size > 0 && cities.some((c) => c.centerQ === p.homeQ && c.centerR === p.homeR)) {
          continue;
        }
        const { x, y } = new HexCoord(p.homeQ, p.homeR).toPixel(HEX_SIZE);
        const hallLv = p.buildings.hall ?? 1;
        const mult = p.factionType === "AI" ? 1.38 : hallLv >= 6 ? 1.56 : hallLv >= 3 ? 1.34 : 1.18;

        sg.ellipse(x + 5, y + 7, HEX_SIZE * mult * 0.72, HEX_SIZE * mult * 0.44).fill({
          color: 0x090e09,
          alpha: 0.34,
        });

        const sprite = new PIXI.Sprite(homeTex);
        sprite.anchor.set(0.5, 0.64);
        sprite.x = x;
        sprite.y = y + 2;
        const scale = (HEX_SIZE * 2 * mult) / homeTex.width;
        sprite.scale.set(scale, scale * SPRITE_VERTICAL_STAND);
        if (p.factionType === "AI") {
          sprite.tint = p.aiTier === "L2_WARLORD" ? 0xfde68a : 0xe9d5ff;
        }
        this.layerStructures.addChild(sprite);
      }
    }

    // 5-3. 야전 축성물 3종 (전진 막사 FORT / 화살탑 WATCHTOWER / 거마책 BARRICADE)
    for (const tile of sortedTiles) {
      if (tile.cityId) continue;
      const bt = tile.buildingType;
      if (bt !== "FORT" && bt !== "WATCHTOWER" && bt !== "BARRICADE") continue;
      const tex = this.structureTextures[bt] ?? this.propTextures.PASS ?? cityTex;
      if (!tex) continue;
      const { x, y } = new HexCoord(tile.q, tile.r).toPixel(HEX_SIZE);
      sg.ellipse(x + 4, y + 6, HEX_SIZE * 0.68, HEX_SIZE * 0.42).fill({ color: 0x090e09, alpha: 0.28 });

      const sprite = new PIXI.Sprite(tex);
      sprite.anchor.set(0.5, 0.64);
      sprite.x = x;
      sprite.y = y;
      const diameter = bt === "FORT" ? HEX_SIZE * 2.08 : bt === "WATCHTOWER" ? HEX_SIZE * 1.98 : HEX_SIZE * 1.82;
      const scale = diameter / tex.width;
      sprite.scale.set(scale, scale * SPRITE_VERTICAL_STAND);
      this.layerStructures.addChild(sprite);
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
    this.layerRivers = null;
    this.layerTerritory = null;
    this.layerShadows = null;
    this.layerProps = null;
    this.layerFortressWalls = null;
    this.layerStructures = null;
    this.layerAtmosphere = null;
  }
}
