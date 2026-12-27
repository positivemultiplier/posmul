import * as PIXI from "pixi.js";
import type {
  CityEntity,
  HexTileEntity,
  PlayerEntity,
  TerrainType,
} from "@/domain/entities/game-models";
import {
  buildReservedStructureFootprintKeys,
  getCityFootprintRadius,
  MAIN_CASTLE_FOOTPRINT_RADIUS,
} from "@/domain/services/map-footprint-policy";
import { getCheonhaS1Gates } from "@/domain/services/cheonha-s1-world.service";
import { HexCoord, SQUARE_DIRECTIONS } from "@/domain/value-objects/hex-coord";
import { computeZoomLodState } from "./map-zoom-lod";
import {
  LOW_PROFILE_ANCHOR_Y,
  LOW_PROFILE_FILL_RATIO,
  MUSE_PROP_ANCHOR_X,
  MUSE_PROP_ANCHOR_Y,
  MUSE_SQUARE_ASSETS,
  type MuseSquareAssetKey,
} from "../assets/muse-square-assets";
import {
  DIR_TO_SQUARE_EDGE,
  drawHexClusterFortressWall,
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
import {
  PERF_TIER_CONFIGS,
  type ClientPerfConfig,
  type LoadingPerfPhase,
} from "./client-perf-profile";
import { FrameBudgetSpawnQueue, PixiSpritePool } from "./sprite-pool-and-spawner";
import { TerritoryLutLayer } from "./territory-lut-layer";
import { slgClientApm } from "./client-apm-telemetry";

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
  readonly activeRelocationPlot?: { readonly q: number; readonly r: number } | null;
}

export interface PixiWorldInitOptions {
  readonly perfConfig?: ClientPerfConfig;
  readonly onContextLost?: () => void;
}

interface PendingPropSpawn {
  readonly tex: PIXI.Texture;
  readonly x: number;
  readonly groundY: number;
  readonly anchorY?: number;
  readonly scaleX: number;
  readonly scaleY: number;
  readonly tint?: number;
}

/** 커스텀 3티어 자원지(Lv.1~10) 1:1 비율 단계별 스케일 */
const RESOURCE_SCALE_BY_LEVEL: Readonly<Record<number, number>> = {
  1: 0.58,
  2: 0.63,
  3: 0.68,
  4: 0.74,
  5: 0.80,
  6: 0.86,
  7: 0.92,
  8: 0.96,
  9: 1.00,
  10: 1.04,
};

const TILE_SIZE = MAP_HEX_SIZE;
const TILE_W = TILE_SIZE * 2;
const TILE_H = TILE_SIZE;
const ISO_Y = MAP_ISO_Y;

/** 실제 성채 목록(천하결전 10주·9관문 또는 3라인 17성·일반 성채)을 잇는 황토 가도 세그먼트 동적 생성 */
function buildDynamicImperialRoadSegments(
  cities: ReadonlyArray<CityEntity>
): ReadonlyArray<readonly [{ readonly x: number; readonly y: number }, { readonly x: number; readonly y: number }]> {
  if (cities.length < 2) return [];
  const byId = new Map(cities.map((c) => [c.id, c]));
  const isCheonhaS1 = cities.some((c) => c.code.startsWith("S1_LV"));

  if (isCheonhaS1) {
    const cityPosByRegion = new Map<string, { readonly q: number; readonly r: number }>();
    for (const c of cities) {
      const m = /^S1_LV\d+_([A-Z]+)$/.exec(c.code);
      if (m?.[1]) {
        cityPosByRegion.set(m[1].toLowerCase(), { q: c.centerQ, r: c.centerR });
      }
    }
    const gatePosById = new Map(
      getCheonhaS1Gates().map((g) => [g.id, { q: g.q, r: g.r }] as const)
    );
    const resolveNode = (key: string) => cityPosByRegion.get(key) ?? gatePosById.get(key) ?? null;

    // 천하결전 6갈래 역사 대가도 (출생주부 → Lv.11 관문 → 자원주부 → Lv.16 사예 관문 → 낙양)
    const trunkRoutes: ReadonlyArray<ReadonlyArray<string>> = [
      ["youzhou", "gate-baima", "jizhou", "gate-mengjin", "sili"],
      ["qingzhou", "gate-guandu", "jizhou"],
      ["xuzhou", "gate-rusu", "yuzhou", "gate-hulao", "sili"],
      ["yangzhou", "gate-hefei", "yuzhou"],
      ["yizhou", "gate-yangping", "yongzhou", "gate-tongguan", "sili"],
      ["liangzhou", "gate-xiaoguan", "yongzhou"],
    ];

    const segments: Array<
      readonly [{ readonly x: number; readonly y: number }, { readonly x: number; readonly y: number }]
    > = [];
    for (const route of trunkRoutes) {
      for (let i = 0; i < route.length - 1; i++) {
        const a = resolveNode(route[i]!);
        const b = resolveNode(route[i + 1]!);
        if (!a || !b) continue;
        segments.push([
          new HexCoord(a.q, a.r).toPixel(TILE_SIZE),
          new HexCoord(b.q, b.r).toPixel(TILE_SIZE),
        ] as const);
      }
    }
    return segments;
  }

  const blueCore = byId.get("core-blue");
  const redCore = byId.get("core-red");

  const pairs: Array<readonly [CityEntity, CityEntity]> = [];
  if (blueCore && redCore) {
    for (const lane of ["top", "mid", "bot"] as const) {
      const chain: CityEntity[] = [blueCore];
      for (let i = 1; i <= 5; i++) {
        const node = byId.get(`${lane}-c${i}`);
        if (node) chain.push(node);
      }
      chain.push(redCore);
      for (let i = 0; i < chain.length - 1; i++) {
        pairs.push([chain[i]!, chain[i + 1]!]);
      }
    }
  } else {
    const sorted = [...cities].sort((a, b) => a.tier - b.tier || a.centerQ - b.centerQ);
    const hub = sorted[0];
    if (hub) {
      for (let i = 1; i < sorted.length; i++) {
        pairs.push([hub, sorted[i]!]);
      }
    }
  }

  return pairs.map(
    ([a, b]) =>
      [
        new HexCoord(a.centerQ, a.centerR).toPixel(TILE_SIZE),
        new HexCoord(b.centerQ, b.centerR).toPixel(TILE_SIZE),
      ] as const
  );
}

const PIXI_MUSE_KEYS: ReadonlyArray<MuseSquareAssetKey> = [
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

async function loadTextureSafe(url: string): Promise<PIXI.Texture | null> {
  try {
    const tex = await PIXI.Assets.load<PIXI.Texture>(url);
    if (tex && tex.width > 0 && tex.height > 0) return tex;
  } catch {
    // fallback below
  }
  if (typeof window === "undefined") return null;
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        resolve(PIXI.Texture.from(img));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

/**
 * PixiJS v8 WebGL 가속 2:1 아이소메트릭 사각 다이아몬드 월드맵 엔진 (Muse 29종 투명 PNG 통합)
 * - 지형 타일 단품: 512×256 (정확히 2:1 다이아몬드)
 * - 성채·주성·자원지·구조물 프롭: 512×512 투명 PNG (접지점 앵커 0.5, 0.825)
 * - 멀티타일 풋프린트: 황성 5×5 / 주부·주성 3×3 / 유저 주성 2×2
 */
export class PixiWorldEngine {
  private app: PIXI.Application | null = null;
  private worldContainer: PIXI.Container | null = null;
  private layerGround: PIXI.Container | null = null;
  private layerTerrainTiles: PIXI.Container | null = null;
  private gridGraphics: PIXI.Graphics | null = null;
  private layerRoads: PIXI.Graphics | null = null;
  private layerRiverBank: PIXI.Graphics | null = null;
  private riverMask: PIXI.Graphics | null = null;
  private riverWaterTiling: PIXI.TilingSprite | null = null;
  private layerTerritory: PIXI.Container | null = null;
  private territoryFallbackGraphics: PIXI.Graphics | null = null;
  private territoryLut = new TerritoryLutLayer();
  private layerShadows: PIXI.Graphics | null = null;
  private layerProps: PIXI.Container | null = null;
  private layerFortressBase: PIXI.Graphics | null = null;
  private layerStructures: PIXI.Container | null = null;
  private layerStructureFallbacks: PIXI.Container | null = null;
  private layerAtmosphere: PIXI.Container | null = null;
  private groundTexture: PIXI.Texture | null = null;
  private waterTexture: PIXI.Texture | null = null;
  private museTextures: Partial<Record<MuseSquareAssetKey, PIXI.Texture>> = {};
  private readonly terrainTilePool = new PixiSpritePool();
  private readonly propPool = new PixiSpritePool();
  private readonly structurePool = new PixiSpritePool();
  private readonly propSpawnQueue = new FrameBudgetSpawnQueue<PendingPropSpawn>();
  private lastPropSignature = "";
  private perfConfig: ClientPerfConfig = PERF_TIER_CONFIGS.HIGH;
  private loadingPhase: LoadingPerfPhase = "LOADING";
  private lastWorldParams: PixiWorldUpdateParams | null = null;
  private contextLostHandler: ((e: Event) => void) | null = null;
  private lastCamera: WorldCameraState | null = null;
  private lastViewportW = 0;
  private lastViewportH = 0;
  private destroyed = false;
  private initialized = false;

  async init(host: HTMLElement, options?: PixiWorldInitOptions): Promise<void> {
    if (options?.perfConfig) {
      this.perfConfig = options.perfConfig;
    }
    slgClientApm.markPhase("boot_start");

    const app = new PIXI.Application();
    const resCap = this.perfConfig.pixiResolution;
    await app.init({
      resizeTo: host,
      backgroundColor: 0x24331e,
      antialias: this.perfConfig.antialias,
      autoDensity: true,
      resolution: Math.min(resCap, window.devicePixelRatio || 1),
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

    this.contextLostHandler = (e: Event) => {
      e.preventDefault();
      options?.onContextLost?.();
    };
    canvas.addEventListener("webglcontextlost", this.contextLostHandler, false);

    this.app = app;
    slgClientApm.markPhase("webgl_init");

    const [groundTex, waterTex, museEntries] = await Promise.all([
      loadTextureSafe("/assets/map/ground-seamless.jpg?v=5"),
      loadTextureSafe("/assets/map/water-seamless.jpg?v=1"),
      Promise.all(
        PIXI_MUSE_KEYS.map(async (key) => {
          const tex = await loadTextureSafe(MUSE_SQUARE_ASSETS[key]);
          return [key, tex] as const;
        })
      ),
    ]);

    if (this.destroyed) {
      app.destroy(true, { children: true });
      return;
    }

    this.groundTexture = groundTex;
    this.waterTexture = waterTex;
    for (const [k, tex] of museEntries) {
      if (tex) this.museTextures[k] = tex;
    }
    slgClientApm.markPhase("textures_ready");

    const world = new PIXI.Container();
    const layerGround = new PIXI.Container();
    const layerTerrainTiles = new PIXI.Container();
    const layerRoads = new PIXI.Graphics();
    const layerRiverBank = new PIXI.Graphics();
    const layerRiverWater = new PIXI.Container();
    const riverMask = new PIXI.Graphics();
    const layerTerritory = new PIXI.Container();
    const territoryFallbackGraphics = new PIXI.Graphics();
    layerTerritory.addChild(territoryFallbackGraphics);
    const layerShadows = new PIXI.Graphics();
    const layerProps = new PIXI.Container();
    const layerFortressBase = new PIXI.Graphics();
    const layerStructures = new PIXI.Container();
    const layerStructureFallbacks = new PIXI.Container();
    const layerAtmosphere = new PIXI.Container();

    // 120×120 3라인 다이아몬드 좌표계 전체(x ∈ [-5800, 5800], y ∈ [0, 5800])를 커버하는 강물·지면 TilingSprite
    let riverWaterTiling: PIXI.TilingSprite | null = null;
    if (this.waterTexture) {
      riverWaterTiling = new PIXI.TilingSprite({
        texture: this.waterTexture,
        width: 16000,
        height: 9000,
      });
      riverWaterTiling.x = -8000;
      riverWaterTiling.y = -1000;
      riverWaterTiling.tileScale.set(0.45, 0.45);
      riverWaterTiling.mask = riverMask;
      riverWaterTiling.visible = false;
      layerRiverWater.addChild(riverWaterTiling, riverMask);
    } else {
      layerRiverWater.addChild(riverMask);
    }

    // 27차 #4 + 성능 최적화:
    // - 런타임 구름 타원 그림자(cloudShadows) 제거
    // - PixiJS 독립 60fps ticker를 중단하고, HexMapCanvas 단일 dirty-flag 루프가 stepAndRender()로 수동 렌더링
    app.ticker.autoStart = false;
    app.ticker.stop();

    if (this.groundTexture) {
      const tiling = new PIXI.TilingSprite({
        texture: this.groundTexture,
        width: 16000,
        height: 9000,
      });
      tiling.x = -8000;
      tiling.y = -1000;
      tiling.tileScale.set(0.62, 0.62);
      layerGround.addChild(tiling);
    }

    layerGround.addChild(layerTerrainTiles);

    const gridGraphics = new PIXI.Graphics();
    layerGround.addChild(gridGraphics);

    world.addChild(
      layerGround,
      layerRoads,
      layerRiverBank,
      layerRiverWater,
      layerTerritory,
      layerShadows,
      layerProps,
      layerFortressBase,
      layerStructures,
      layerStructureFallbacks,
      layerAtmosphere
    );
    app.stage.addChild(world);

    this.worldContainer = world;
    this.layerGround = layerGround;
    this.layerTerrainTiles = layerTerrainTiles;
    this.gridGraphics = gridGraphics;
    this.layerRoads = layerRoads;
    this.layerRiverBank = layerRiverBank;
    this.riverMask = riverMask;
    this.riverWaterTiling = riverWaterTiling;
    this.layerTerritory = layerTerritory;
    this.territoryFallbackGraphics = territoryFallbackGraphics;
    this.layerShadows = layerShadows;
    this.layerProps = layerProps;
    this.layerFortressBase = layerFortressBase;
    this.layerStructures = layerStructures;
    this.layerStructureFallbacks = layerStructureFallbacks;
    this.layerAtmosphere = layerAtmosphere;
    this.initialized = true;
  }

  setLoadingPhase(phase: LoadingPerfPhase): void {
    this.loadingPhase = phase;
  }

  applyPerfConfig(config: ClientPerfConfig): void {
    const prevLutScale = this.perfConfig.territoryLutScale;
    this.perfConfig = config;
    if (this.app && !this.destroyed && this.initialized) {
      const nextRes = Math.min(config.pixiResolution, window.devicePixelRatio || 1);
      if (Math.abs(this.app.renderer.resolution - nextRes) > 0.02) {
        this.app.renderer.resolution = nextRes;
        if (this.lastViewportW > 0 && this.lastViewportH > 0) {
          this.app.renderer.resize(this.lastViewportW, this.lastViewportH);
        }
      }
      if (Math.abs(prevLutScale - config.territoryLutScale) > 0.02 && this.lastWorldParams) {
        this.rebuildWorld(this.lastWorldParams);
      }
    }
  }

  hasPendingSpawns(): boolean {
    return this.propSpawnQueue.pendingCount() > 0;
  }

  getPoolStats(): { readonly active: number; readonly pooled: number } {
    const t = this.terrainTilePool.getStats();
    const p = this.propPool.getStats();
    const s = this.structurePool.getStats();
    return {
      active: t.active + p.active + s.active,
      pooled: t.pooled + p.pooled + s.pooled,
    };
  }

  private spawnOneProp(item: PendingPropSpawn): void {
    if (!this.layerProps) return;
    const sprite = this.propPool.acquire(item.tex);
    sprite.anchor.set(MUSE_PROP_ANCHOR_X, item.anchorY ?? MUSE_PROP_ANCHOR_Y);
    sprite.x = item.x;
    sprite.y = item.groundY;
    sprite.scale.set(item.scaleX, item.scaleY);
    if (item.tint !== undefined) sprite.tint = item.tint;
    this.layerProps.addChild(sprite);
  }

  private flushPropSpawnBudget(): void {
    if (this.propSpawnQueue.pendingCount() === 0) return;
    const isLoading = this.loadingPhase === "LOADING";
    this.propSpawnQueue.processBudget({
      budgetMs: isLoading
        ? this.perfConfig.spawnBudgetMsLoading
        : this.perfConfig.spawnBudgetMsInGame,
      maxItems: isLoading
        ? this.perfConfig.maxSpawnsPerFrameLoading
        : this.perfConfig.maxSpawnsPerFrameInGame,
      spawnOne: (item) => this.spawnOneProp(item),
    });
  }

  isReady(): boolean {
    return this.initialized && !this.destroyed;
  }

  private resolveTerrainTileTexture(tile: HexTileEntity): PIXI.Texture | null {
    if (tile.isRoad) {
      return this.museTextures.terrainRoadStraight ?? this.museTextures.terrainGrassRoad ?? null;
    }
    switch (tile.terrain) {
      case "FOREST":
        return this.museTextures.terrainForest ?? null;
      case "MOUNTAIN":
        return null;
      case "RIVER":
        return this.museTextures.terrainRiver ?? null;
      case "PLAIN":
        return null;
      default:
        return null;
    }
  }

  private resolveTerrainPropTexture(
    tile: HexTileEntity,
    riverKeySet: ReadonlySet<string>
  ): {
    readonly tex: PIXI.Texture;
    readonly widthMult: number;
    readonly anchorY: number;
    readonly groundOffsetRatio: number;
    readonly tint?: number;
  } | null {
    const terrain: TerrainType = tile.terrain;
    const lv = Math.max(1, Math.min(10, tile.resourceLevel || 1));
    const resWidthMult = RESOURCE_SCALE_BY_LEVEL[lv] ?? 0.74;
    const resGroundOffset = lv <= 3 ? 0.22 : lv <= 6 ? 0.30 : 0.38;

    if (terrain === "FARM") {
      const tex =
        lv <= 3
          ? this.museTextures.grainT1 ?? this.museTextures.farm
          : lv <= 6
            ? this.museTextures.grainT2 ?? this.museTextures.farm
            : this.museTextures.grainT3 ?? this.museTextures.farm;
      return tex
        ? { tex, widthMult: resWidthMult, anchorY: LOW_PROFILE_ANCHOR_Y.resource, groundOffsetRatio: resGroundOffset }
        : null;
    }
    if (terrain === "FOREST") {
      const tex =
        lv <= 3
          ? this.museTextures.timberT1 ?? this.museTextures.resourceWood
          : lv <= 6
            ? this.museTextures.timberT2 ?? this.museTextures.resourceWood
            : this.museTextures.timberT3 ?? this.museTextures.resourceWood;
      return tex
        ? { tex, widthMult: resWidthMult, anchorY: LOW_PROFILE_ANCHOR_Y.resource, groundOffsetRatio: resGroundOffset }
        : null;
    }
    if (terrain === "IRON") {
      const tex =
        lv <= 3
          ? this.museTextures.ironT1 ?? this.museTextures.resourceIron
          : lv <= 6
            ? this.museTextures.ironT2 ?? this.museTextures.resourceIron
            : this.museTextures.ironT3 ?? this.museTextures.resourceIron;
      return tex
        ? { tex, widthMult: resWidthMult, anchorY: LOW_PROFILE_ANCHOR_Y.resource, groundOffsetRatio: resGroundOffset }
        : null;
    }
    if (terrain === "QUARRY") {
      const tex =
        lv <= 3
          ? this.museTextures.stoneT1 ?? this.museTextures.resourceStone
          : lv <= 6
            ? this.museTextures.stoneT2 ?? this.museTextures.resourceStone
            : this.museTextures.stoneT3 ?? this.museTextures.resourceStone;
      return tex
        ? { tex, widthMult: resWidthMult, anchorY: LOW_PROFILE_ANCHOR_Y.resource, groundOffsetRatio: resGroundOffset }
        : null;
    }
    if (terrain === "PASS") {
      const nearRiver = new HexCoord(tile.q, tile.r)
        .neighbors()
        .some((n) => riverKeySet.has(n.key()));
      const tex = nearRiver
        ? this.museTextures.bridge ?? this.museTextures.port ?? this.museTextures.gate ?? this.museTextures.chokepointFortress2x2
        : this.museTextures.gate ?? this.museTextures.chokepointFortress2x2;
      return tex
        ? {
            tex,
            widthMult: nearRiver ? 0.92 : 1.0 * LOW_PROFILE_FILL_RATIO,
            anchorY: nearRiver ? MUSE_PROP_ANCHOR_Y : LOW_PROFILE_ANCHOR_Y.gate,
            groundOffsetRatio: nearRiver ? 0.34 : 0.5,
          }
        : null;
    }
    if (terrain === "MOUNTAIN") {
      const tex = this.museTextures.terrainMountain;
      if (tex) {
        const sizeJitter = 0.94 + (((tile.q * 11 + tile.r * 17) & 3) * 0.05);
        return { tex, widthMult: sizeJitter, anchorY: MUSE_PROP_ANCHOR_Y, groundOffsetRatio: 0.32 };
      }
    }
    return null;
  }

  rebuildWorld(params: PixiWorldUpdateParams): void {
    if (
      !this.isReady() ||
      !this.layerTerrainTiles ||
      !this.gridGraphics ||
      !this.layerRoads ||
      !this.layerRiverBank ||
      !this.riverMask ||
      !this.layerTerritory ||
      !this.territoryFallbackGraphics ||
      !this.layerShadows ||
      !this.layerProps ||
      !this.layerFortressBase ||
      !this.layerStructures ||
      !this.layerStructureFallbacks
    ) {
      return;
    }
    this.lastWorldParams = params;

    const { tiles, cities, players, myPlayerId, showSupplyRange, activeRelocationPlot } = params;
    const citiesById = new Map(cities.map((c) => [c.id, c]));
    const playersById = new Map(players.map((p) => [p.id, p]));
    const myPlayer = myPlayerId ? playersById.get(myPlayerId) ?? null : null;

    // 황성 5×5 / 주부·주성 3×3 / 유저 주성 2×2 / 이전 부지 2×2 내부 영지 예약 키
    const { allReservedKeys } = buildReservedStructureFootprintKeys({
      cities,
      players,
      activePlot: activeRelocationPlot,
    });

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

    // 아이소메트릭 깊이 정렬: 북쪽(q+r 작음) → 남쪽(q+r 큼)
    const sortedTiles = [...tiles].sort((a, b) => a.q + a.r - (b.q + b.r) || a.q - b.q);
    const riverKeySet = new Set(tiles.filter((t) => t.terrain === "RIVER").map((t) => `${t.q},${t.r}`));

    // 1. 2:1 사각 다이아몬드 지형 타일 단품(512×256) — Zero-Allocation 객체 풀 재사용
    this.terrainTilePool.releaseAll(this.layerTerrainTiles);
    this.gridGraphics.clear();
    for (const tile of sortedTiles) {
      const { x, y } = new HexCoord(tile.q, tile.r).toPixel(TILE_SIZE);
      const tileTex = this.resolveTerrainTileTexture(tile);
      const verts = getHexVertices(x, y, TILE_SIZE);
      const flatVerts = verts.flatMap((v) => [v.x, v.y]);
      if (tile.terrain === "MOUNTAIN" && !allReservedKeys.has(`${tile.q},${tile.r}`)) {
        // 입체 산맥 스프라이트(terrain-mountain.png) 하단 이끼·암석 음영 지반
        this.gridGraphics.poly(flatVerts, true).fill({ color: 0x26332c, alpha: 0.42 });
      } else if (tile.terrain === "PASS" && !allReservedKeys.has(`${tile.q},${tile.r}`)) {
        // 산맥 샛길(로밍 관문): 황토 협곡 바닥 + 은은한 관문 경계
        this.gridGraphics.poly(flatVerts, true).fill({ color: 0x92400e, alpha: 0.34 });
        this.gridGraphics.poly(flatVerts, true).stroke({ width: 1.0, color: 0xf59e0b, alpha: 0.56 });
      } else if (tileTex && !allReservedKeys.has(`${tile.q},${tile.r}`)) {
        const sp = this.terrainTilePool.acquire(tileTex);
        sp.anchor.set(0.5, 0.5);
        sp.x = x;
        sp.y = y;
        sp.width = TILE_W + 1.5;
        sp.height = TILE_H + 1.0;
        this.layerTerrainTiles.addChild(sp);
      } else if (!allReservedKeys.has(`${tile.q},${tile.r}`)) {
        const terrainTint = TERRAIN_GROUND_TINTS[tile.terrain];
        if (terrainTint) {
          this.gridGraphics
            .poly(flatVerts, true)
            .fill({ color: terrainTint.color, alpha: Math.max(0.14, terrainTint.alpha * 0.32) });
        } else {
          // 단색 체커보드 제거 → 심리스 초원(ground-seamless.jpg?v=5) 질감을 자연스럽게 투과
          const subtleTint = (tile.q + tile.r) % 2 === 0 ? 0x4b6a37 : 0x3f5b2e;
          this.gridGraphics.poly(flatVerts, true).fill({ color: subtleTint, alpha: 0.11 });
        }
      } else {
        // 성채·주성 예약 풋프린트 타일: 따뜻한 석재 토대 지반
        const foundation = (tile.q + tile.r) % 2 === 0 ? 0x5c5342 : 0x51493a;
        this.gridGraphics.poly(flatVerts, true).fill({ color: foundation, alpha: 0.38 });
      }
      if (tile.terrain !== "MOUNTAIN") {
        this.gridGraphics.poly(flatVerts, true);
      }
    }
    // 삼국지: 천하결전 스타일 초미세 반투명 격자선 — 심리스 초원 질감 최대 보존
    this.gridGraphics.stroke({ width: 0.6, color: 0xf7ebd0, alpha: 0.055 });

    // 2. 황토·석조 중원 대도로망 (실제 120×120 성채 좌표 기반 동적 연결)
    this.layerRoads.clear();
    const roadSegments = buildDynamicImperialRoadSegments(cities);
    if (roadSegments.length > 0) {
      drawImperialRoadNetwork(this.layerRoads, roadSegments);
    }

    // 3. 강물 마스킹 (4방향 사각 다이아몬드 수로 연결 · 강 타일 0개일 때 수면 TilingSprite 비노출로 전체 수면 덮임 방지)
    this.layerRiverBank.clear();
    this.riverMask.clear();
    const riverTiles = tiles.filter((t) => t.terrain === "RIVER");
    if (this.riverWaterTiling) {
      this.riverWaterTiling.visible = riverTiles.length > 0;
    }
    const waterMaskColor = this.waterTexture ? 0xffffff : 0x1d4d5e;
    for (const t of riverTiles) {
      const p1 = new HexCoord(t.q, t.r).toPixel(TILE_SIZE);
      const bankVerts = getHexVertices(p1.x, p1.y, TILE_SIZE * 1.03);
      const waterVerts = getHexVertices(p1.x, p1.y, TILE_SIZE * 0.92);
      this.layerRiverBank
        .poly(bankVerts.flatMap((v) => [v.x, v.y]), true)
        .fill({ color: 0x7c7252, alpha: 0.45 });
      this.riverMask
        .poly(waterVerts.flatMap((v) => [v.x, v.y]), true)
        .fill({ color: waterMaskColor, alpha: 0.75 });
    }

    // 4. 점령 영토 바닥색 + 4방향 병합 외곽 국경선 (오프스크린 LUT 1패스 단일 DrawCall 우선, 실패 시 Graphics 폴백)
    const tg = this.territoryFallbackGraphics;
    tg.clear();
    const lutSprite = this.territoryLut.update({
      tiles,
      playersById,
      myPlayerId,
      myAllianceId,
      showSupplyRange,
      lutScale: this.perfConfig.territoryLutScale,
      ownerGroupByCoord,
      friendlyKeys,
    });
    if (lutSprite) {
      if (lutSprite.parent !== this.layerTerritory) {
        this.layerTerritory.addChild(lutSprite);
      }
    } else {
      for (const tile of tiles) {
        const { x, y } = new HexCoord(tile.q, tile.r).toPixel(TILE_SIZE);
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
          const verts = getHexVertices(x, y, TILE_SIZE - 0.5);
          const flat = verts.flatMap((v) => [v.x, v.y]);

          if (tile.isRoad) {
            tg.poly(flat, true).fill({ color: style.roadFillNum, alpha: 0.20 });
            tg.poly(flat, true).stroke({ width: 1.3, color: 0xfde68a, alpha: 0.68 });
          } else {
            tg.poly(flat, true).fill({ color: style.fillNum, alpha: style.fillAlpha });
            tg.poly(flat, true).stroke({ width: 0.75, color: style.borderNum, alpha: 0.22 });
          }

          const myGroup = ownerGroupByCoord.get(`${tile.q},${tile.r}`);
          for (let i = 0; i < SQUARE_DIRECTIONS.length; i++) {
            const d = SQUARE_DIRECTIONS[i];
            if (!d) continue;
            const nGroup = ownerGroupByCoord.get(`${tile.q + d.dq},${tile.r + d.dr}`);
            if (nGroup !== myGroup) {
              const edge = DIR_TO_SQUARE_EDGE[i];
              if (!edge) continue;
              const p1 = verts[edge[0]];
              const p2 = verts[edge[1]];
              if (p1 && p2) {
                tg.moveTo(p1.x, p1.y)
                  .lineTo(p2.x, p2.y)
                  .stroke({ width: 4.8, color: style.borderNum, alpha: 0.34, cap: "round" });
                tg.moveTo(p1.x, p1.y)
                  .lineTo(p2.x, p2.y)
                  .stroke({ width: 1.9, color: style.borderNum, alpha: 0.94, cap: "round" });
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
          const verts = getHexVertices(x, y, TILE_SIZE - 2.2);
          tg.poly(verts.flatMap((v) => [v.x, v.y]), true).stroke({
            width: 1.0,
            color: 0x7dd3fc,
            alpha: 0.22,
          });
        }
      }
    }

    // 5. 자원지·관문 프롭 (시그니처 변경 시에만 갱신해 2~3초 폴링 시 깜빡임 원천 제거)
    const pendingProps: PendingPropSpawn[] = [];
    const propSigParts: string[] = [String(Object.keys(this.museTextures).length)];

    for (const tile of sortedTiles) {
      if (tile.terrain === "PLAIN" || tile.terrain === "CITY" || tile.terrain === "RIVER" || tile.terrain === "MOUNTAIN") {
        continue;
      }
      if (allReservedKeys.has(`${tile.q},${tile.r}`)) continue;

      const resolved = this.resolveTerrainPropTexture(tile, riverKeySet);
      if (!resolved) continue;

      const { x, y } = new HexCoord(tile.q, tile.r).toPixel(TILE_SIZE);
      const hash = Math.abs(tile.q * 31 + tile.r * 17);
      const lv = Math.max(1, Math.min(10, tile.resourceLevel || 1));
      // 1:1 스프라이트 비율 엄격 유지 (가로=세로 동일 스케일, 타일 풋프린트 정밀 밀착)
      const drawW = TILE_W * resolved.widthMult;
      const scale = drawW / resolved.tex.width;
      const groundY = y + TILE_H * resolved.groundOffsetRatio;

      propSigParts.push(`${tile.q},${tile.r},${tile.terrain},${lv}`);
      pendingProps.push({
        tex: resolved.tex,
        x,
        groundY,
        anchorY: resolved.anchorY,
        scaleX: scale * (tile.terrain === "PASS" ? 1 : hash % 2 === 0 ? 1 : -1),
        scaleY: scale,
        tint: resolved.tint,
      });
    }
    const nextPropSignature = propSigParts.join("|");
    if (nextPropSignature !== this.lastPropSignature) {
      this.lastPropSignature = nextPropSignature;
      this.layerShadows.clear();
      this.propPool.releaseAll(this.layerProps);
      if (this.loadingPhase === "IN_GAME") {
        this.propSpawnQueue.clear();
        for (const item of pendingProps) {
          this.spawnOneProp(item);
        }
      } else {
        this.propSpawnQueue.replaceQueue(pendingProps);
        this.flushPropSpawnBudget();
      }
    }

    // 6. 멀티타일 성채(황성 5×5 / 주부·주성 3×3) + 유저 주성(2×2) + 야전 축성물 (Zero-Allocation Sprite Pool)
    const fg = this.layerFortressBase;
    fg.clear();
    this.structurePool.releaseAll(this.layerStructures);
    this.layerStructureFallbacks.removeChildren().forEach((c) => c.destroy());

    // 6-0. 일반 영토 타일은 테두리·색상으로 소유를 표시하며 별도 깃발은 배치하지 않음

    const sortedCities = [...cities].sort(
      (a, b) => a.centerQ + a.centerR - (b.centerQ + b.centerR) || a.centerQ - b.centerQ
    );
    for (const city of sortedCities) {
      const { x, y } = new HexCoord(city.centerQ, city.centerR).toPixel(TILE_SIZE);
      const owner = city.ownerPlayerId ? playersById.get(city.ownerPlayerId) : null;
      const style = getTerritoryStyle({
        ownerPlayerId: city.ownerPlayerId,
        ownerAllianceId: city.ownerAllianceId ?? owner?.allianceId,
        ownerFactionType: owner?.factionType,
        ownerAiTier: owner?.aiTier,
        myPlayerId,
        myAllianceId,
      });
      const radius = getCityFootprintRadius(city.tier);
      const bannerColor = city.ownerPlayerId ? style.borderNum : 0xf59e0b;
      const isUnderSiege =
        city.status === "HOLDING" || city.currentDurability < city.maxDurability;

      const isBuffCity = city.id.endsWith("-c3") || city.name.startsWith("★");
      const isCoreCity = city.id === "core-blue" || city.id === "core-red";

      drawHexClusterFortressWall({
        g: fg,
        centerQ: city.centerQ,
        centerR: city.centerR,
        radius,
        bannerColorNum: isBuffCity ? 0xfacc15 : bannerColor,
        kind: radius >= 2 ? "IMPERIAL_CITY" : "PROVINCIAL_CITY",
        isUnderSiege,
      });

      // 3번째 버프성(3×3 외곽 황금 오라) 및 청/홍 핵심성(5×5 외곽 본진 오라) — 실제 점유 경계에 정확히 일치
      if (isBuffCity) {
        const auraVerts = getHexVertices(x, y, TILE_SIZE * (radius >= 2 ? 4.96 : 2.96)).flatMap((v) => [v.x, v.y]);
        fg.poly(auraVerts, true).stroke({ width: 5.5, color: 0xfacc15, alpha: 0.34 });
        fg.poly(auraVerts, true).stroke({ width: 2.2, color: 0xfef08a, alpha: 0.94 });
      } else if (isCoreCity) {
        const coreColor = city.id === "core-blue" ? 0x38bdf8 : 0xf87171;
        const auraVerts = getHexVertices(x, y, TILE_SIZE * (radius >= 2 ? 4.96 : 2.96)).flatMap((v) => [v.x, v.y]);
        fg.poly(auraVerts, true).stroke({ width: 6.5, color: coreColor, alpha: 0.34 });
        fg.poly(auraVerts, true).stroke({ width: 2.4, color: coreColor, alpha: 0.94 });
      }

      const isImperial = city.tier === 1 || isCoreCity || radius >= 2;
      const tex = isImperial
        ? this.museTextures.cityLuoyang ?? this.museTextures.mainCastle
        : isBuffCity
          ? this.museTextures.cityBuff ?? this.museTextures.castle ?? this.museTextures.mainCastle
          : this.museTextures.cityStandard ?? this.museTextures.castle ?? this.museTextures.mainCastle;
      if (tex) {
        // 저상형 v1.6.1: 5×5(남쪽 꼭짓점 +2.5H) / 3×3(남쪽 꼭짓점 +1.5H) 1:1 비율 486px→100% 정밀 밀착
        const footprintTiles = radius >= 2 ? 5.0 : 3.0;
        const spanTiles = footprintTiles * LOW_PROFILE_FILL_RATIO;
        const groundY = y + TILE_H * (footprintTiles * 0.5);
        const spriteAnchorY = isImperial
          ? LOW_PROFILE_ANCHOR_Y.imperialCapital
          : LOW_PROFILE_ANCHOR_Y.city;

        const sprite = this.structurePool.acquire(tex);
        sprite.anchor.set(MUSE_PROP_ANCHOR_X, spriteAnchorY);
        sprite.x = x;
        sprite.y = groundY;
        const scale = (TILE_W * spanTiles) / tex.width;
        sprite.scale.set(scale, scale);
        this.layerStructures.addChild(sprite);
      }
    }

    // 6-1. 천하결전 S1 9대 관문(호로관·동관·맹진·관도 등) 저상형 season-gate.png 1:1 비율 배치
    const isCheonhaS1 = cities.some((c) => c.code.startsWith("S1_LV"));
    const gateTex = this.museTextures.gate ?? this.museTextures.chokepointFortress2x2 ?? null;
    if (isCheonhaS1 && gateTex && gateTex.width > 0) {
      const gates = [...getCheonhaS1Gates()].sort((a, b) => a.q + a.r - (b.q + b.r) || a.q - b.q);
      for (const gate of gates) {
        const { x, y } = new HexCoord(gate.q, gate.r).toPixel(TILE_SIZE);
        const spanTiles = 2.0 * LOW_PROFILE_FILL_RATIO;
        const groundY = y + TILE_H * 1.0;
        const sprite = this.structurePool.acquire(gateTex);
        sprite.anchor.set(MUSE_PROP_ANCHOR_X, LOW_PROFILE_ANCHOR_Y.gate);
        sprite.x = x;
        sprite.y = groundY;
        const scale = (TILE_W * spanTiles) / gateTex.width;
        sprite.scale.set(scale, scale);
        this.layerStructures.addChild(sprite);
      }
    }

    // #2 유저/AI 주성(2×2 = 4타일) — 중심 (homeQ + 0.5, homeR + 0.5)에 저상형 main-castle.png 1:1 비율 정밀 착지
    const defaultHomeTex = this.museTextures.mainCastle ?? this.museTextures.castle ?? null;
    const eliteHomeTex = this.museTextures.mainCastleElite ?? defaultHomeTex;
    const sortedPlayers = [...players].sort(
      (a, b) => a.homeQ + a.homeR - (b.homeQ + b.homeR) || a.homeQ - b.homeQ
    );
    for (const p of sortedPlayers) {
      if (
        p.id !== myPlayerId &&
        citiesById.size > 0 &&
        cities.some((c) => c.centerQ === p.homeQ && c.centerR === p.homeR)
      ) {
        continue;
      }
      const p0 = new HexCoord(p.homeQ, p.homeR).toPixel(TILE_SIZE);
      const p1 = new HexCoord(p.homeQ + 1, p.homeR + 1).toPixel(TILE_SIZE);
      const cx = (p0.x + p1.x) * 0.5;
      const cy = (p0.y + p1.y) * 0.5;

      const pStyle = getTerritoryStyle({
        ownerPlayerId: p.id,
        ownerAllianceId: p.allianceId,
        ownerFactionType: p.factionType,
        ownerAiTier: p.aiTier,
        myPlayerId,
        myAllianceId,
      });

      drawHexClusterFortressWall({
        g: fg,
        centerQ: p.homeQ,
        centerR: p.homeR,
        radius: MAIN_CASTLE_FOOTPRINT_RADIUS,
        bannerColorNum: pStyle.borderNum,
        kind: "HOME_CASTLE",
      });

      // 저상형 v1.6.1 2×2 다이아몬드(폭 2.0·남쪽 꼭짓점 cy + 1.0H)에 486px→100% 정확히 착지 — 인접 타일 침범 0px
      const homeGroundY = cy + TILE_H * 1.0;

      // #1 내 주성 건물 스프라이트는 2D 최상단 오버레이(Pass 2.5)에서 2×2 다이아몬드 중앙에 정확히 착지!
      if (p.id === myPlayerId) {
        const haloVerts = getHexVertices(cx, cy, TILE_SIZE * 1.96);
        const haloFlat = haloVerts.flatMap((v) => [v.x, v.y]);
        fg.poly(haloFlat, true).stroke({ width: 4.0, color: 0x38bdf8, alpha: 0.72 });
        fg.poly(haloFlat, true).stroke({ width: 1.8, color: 0xfacc15, alpha: 0.96 });
        continue;
      }

      const homeTex = (p.buildings?.hall ?? 1) >= 6 ? eliteHomeTex : defaultHomeTex;
      if (homeTex && homeTex.width > 0) {
        const sprite = this.structurePool.acquire(homeTex);
        sprite.anchor.set(MUSE_PROP_ANCHOR_X, LOW_PROFILE_ANCHOR_Y.mainCastle);
        sprite.x = cx;
        sprite.y = homeGroundY;
        const scale = (TILE_W * 2.0 * LOW_PROFILE_FILL_RATIO) / homeTex.width;
        sprite.scale.set(scale, scale);
        if (p.factionType === "AI") {
          sprite.tint = p.aiTier === "L2_WARLORD" ? 0xfde68a : 0xe9d5ff;
        }
        this.layerStructures.addChild(sprite);
      } else {
        // 텍스처 로드 지연/실패 시에도 빈 타일 없이 2단 기와 주성 본체 그래픽 즉시 표시
        const fallback = new PIXI.Graphics();
        fallback
          .roundRect(cx - 28, cy - 12, 56, 26, 4)
          .fill({ color: 0x4b3d2a, alpha: 0.96 })
          .stroke({ width: 2, color: p.id === myPlayerId ? 0xfacc15 : pStyle.borderNum });
        fallback
          .poly([cx - 32, cy - 10, cx, cy - 30, cx + 32, cy - 10], true)
          .fill({ color: p.id === myPlayerId ? 0x1d4ed8 : 0x7c2d12, alpha: 0.96 })
          .stroke({ width: 1.5, color: 0xfef08a });
        fallback
          .poly([cx - 20, cy - 22, cx, cy - 38, cx + 20, cy - 22], true)
          .fill({ color: 0xd97706, alpha: 0.98 })
          .stroke({ width: 1.2, color: 0xfef9c3 });
        this.layerStructureFallbacks.addChild(fallback);
      }
    }

    // 야전 축성물 (FORT→저상형 player-fort, WATCHTOWER→저상형 arrow-tower, BARRICADE→wall, TUNTIAN→village)
    for (const tile of sortedTiles) {
      if (tile.cityId || allReservedKeys.has(`${tile.q},${tile.r}`)) continue;
      const bt = tile.buildingType;
      const tex =
        bt === "FORT"
          ? this.museTextures.campTile
          : bt === "WATCHTOWER"
            ? this.museTextures.beacon
            : bt === "BARRICADE"
              ? this.museTextures.wall
              : bt === "TUNTIAN"
                ? this.museTextures.village
                : null;
      if (!tex) continue;

      const { x, y } = new HexCoord(tile.q, tile.r).toPixel(TILE_SIZE);
      const isLowProfileFort = bt === "FORT" || bt === "WATCHTOWER";
      const span =
        bt === "FORT"
          ? 1.0 * LOW_PROFILE_FILL_RATIO
          : bt === "WATCHTOWER"
            ? 0.94 * LOW_PROFILE_FILL_RATIO
            : 0.62;
      const groundY = y + TILE_H * (isLowProfileFort ? 0.5 : 0.28);
      const spriteAnchorY =
        bt === "FORT"
          ? LOW_PROFILE_ANCHOR_Y.fort
          : bt === "WATCHTOWER"
            ? LOW_PROFILE_ANCHOR_Y.arrowTower
            : MUSE_PROP_ANCHOR_Y;

      const sprite = this.structurePool.acquire(tex);
      sprite.anchor.set(MUSE_PROP_ANCHOR_X, spriteAnchorY);
      sprite.x = x;
      sprite.y = groundY;
      const scale = (TILE_W * span) / tex.width;
      sprite.scale.set(scale, scale);
      this.layerStructures.addChild(sprite);
    }

    // #3 진입 직후 지형 타일 미렌더링 수정: 리빌드 직후 현재 카메라와 뷰포트로 즉시 1프레임 강제 렌더!
    if (this.lastCamera && this.lastViewportW > 0 && this.lastViewportH > 0) {
      this.syncCamera(this.lastCamera, this.lastViewportW, this.lastViewportH);
    }
    this.app?.render();
    slgClientApm.markPhase("world_first_render");
  }

  syncCamera(camera: WorldCameraState, width: number, height: number): void {
    if (!this.worldContainer || !this.app) return;
    this.lastCamera = camera;
    const safeW = Math.max(1, Math.round(width));
    const safeH = Math.max(1, Math.round(height));
    // #3 진입 직후 host 레이아웃이 뒤늦게 확정되어도 WebGL 캔버스 크기를 즉시 동기화!
    if (
      safeW > 1 &&
      safeH > 1 &&
      (Math.abs(this.app.screen.width - safeW) > 1 || Math.abs(this.app.screen.height - safeH) > 1)
    ) {
      this.app.renderer.resize(safeW, safeH);
    }
    this.lastViewportW = safeW;
    this.lastViewportH = safeH;

    this.worldContainer.x = safeW / 2 + camera.x;
    this.worldContainer.y = safeH / 2 + camera.y;
    this.worldContainer.scale.set(camera.zoom, camera.zoom * ISO_Y);

    // G-15~19: 4단계 줌(확대/기본/축소/천하지도) 부드러운 연속 페이드 보간
    const lod = computeZoomLodState(camera.zoom);
    if (this.gridGraphics) {
      this.gridGraphics.alpha = lod.gridAlpha;
    }
    if (this.layerProps) {
      this.layerProps.alpha = lod.propDetailAlpha;
    }
    if (this.layerShadows) {
      this.layerShadows.alpha = lod.propDetailAlpha;
    }
    if (this.layerStructures) {
      this.layerStructures.alpha = Math.max(lod.propDetailAlpha, lod.strategicBlockAlpha * 0.28);
    }
    if (this.layerStructureFallbacks) {
      this.layerStructureFallbacks.alpha = Math.max(lod.propDetailAlpha, lod.strategicBlockAlpha * 0.28);
    }
    if (this.layerFortressBase) {
      this.layerFortressBase.alpha = lod.propDetailAlpha;
    }
    if (this.layerRoads) {
      this.layerRoads.alpha = lod.routeAlpha;
    }
    if (this.layerTerritory) {
      // A-1~2 기본/확대: 색 경계선 + 옅은 내부 채우기(1.0)
      // B-3 축소(원거리): 다이아몬드 마커 점으로 교체되므로 폴리곤 약화(0.18)
      // C-6 천하지도: 2D 오버레이의 세력 색면 + 점선 경계로 전용 렌더링(0.0)
      this.layerTerritory.alpha =
        lod.tier === "WORLD_ATLAS" ? 0.0 : lod.tier === "STRATEGIC" ? 0.18 : 1.0;
    }
  }

  /**
   * 단일 dirty-flag 루프에서 호출하는 수동 WebGL 1프레임 스텝 & 렌더.
   * PixiJS 독립 60fps ticker 없이 필요한 프레임에만 강물 오프셋을 전진시키고 app.render()를 1회 실행한다.
   */
  stepAndRender(deltaMs: number): void {
    if (!this.app || this.destroyed || !this.initialized) return;
    if (this.propSpawnQueue.pendingCount() > 0) {
      this.flushPropSpawnBudget();
    }
    if (this.riverWaterTiling && deltaMs > 0) {
      const dtUnits = Math.min(60, deltaMs / 16.6667);
      this.riverWaterTiling.tilePosition.x += 0.16 * dtUnits;
      this.riverWaterTiling.tilePosition.y += 0.05 * dtUnits;
    }
    this.app.render();
  }

  destroy(): void {
    this.destroyed = true;
    this.initialized = false;
    this.lastPropSignature = "";
    this.propSpawnQueue.clear();
    if (this.app && this.contextLostHandler) {
      this.app.canvas.removeEventListener("webglcontextlost", this.contextLostHandler);
      this.contextLostHandler = null;
    }
    this.terrainTilePool.destroyAll();
    this.propPool.destroyAll();
    this.structurePool.destroyAll();
    this.territoryLut.destroy();
    if (this.app) {
      this.app.destroy(true, { children: true });
      this.app = null;
    }
    this.worldContainer = null;
    this.layerGround = null;
    this.layerTerrainTiles = null;
    this.gridGraphics = null;
    this.layerRoads = null;
    this.layerRiverBank = null;
    this.riverMask = null;
    this.riverWaterTiling = null;
    this.layerTerritory = null;
    this.territoryFallbackGraphics = null;
    this.layerShadows = null;
    this.layerProps = null;
    this.layerFortressBase = null;
    this.layerStructures = null;
    this.layerStructureFallbacks = null;
    this.layerAtmosphere = null;
    this.lastWorldParams = null;
  }
}
