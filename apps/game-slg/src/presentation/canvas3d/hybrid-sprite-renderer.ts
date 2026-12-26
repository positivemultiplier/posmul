import {
  MUSE_PROP_ANCHOR_X,
  MUSE_PROP_ANCHOR_Y,
} from "../assets/muse-square-assets";
import {
  CONTINENT_GRID_COUNT,
  CONTINENT_LANDMARKS,
  getTileInfo,
  type AllianceOwner,
  type SeasonBiomeConfig,
} from "./heightmap-generator";
import {
  buildHybridReservedTileSet,
  sampleHybridResourceAtTile,
  type HybridFootprintAnchor,
  type HybridResourceKind,
} from "./hybrid-sprite-policy";
import {
  computeMarchFormationSlots,
  formatTroopFormationIcons,
} from "./march-formation-layout";
import type { TacticalStructureEntity } from "@/domain/services/battlefield-structures";
import type { ZoomStageId } from "./webgl2-terrain-engine";

export interface HybridRenderEngineLike {
  getIsometricTileMetrics(): {
    readonly tileW: number;
    readonly tileH: number;
    readonly cssW: number;
    readonly cssH: number;
  };
  getCameraState(): {
    readonly cameraGx: number;
    readonly cameraGz: number;
    readonly zoomDistance: number;
    readonly zoomStage: ZoomStageId;
  };
  projectTilePoint(
    gx: number,
    gz: number,
    yOffset?: number
  ): { readonly x: number; readonly y: number; readonly visible: boolean };
}

export interface HybridPlayerCastleInput {
  readonly id: string;
  readonly nickname: string;
  readonly isMine: boolean;
  readonly gx: number;
  readonly gz: number;
  readonly hallLevel?: number;
  readonly peaceShieldActive?: boolean;
}

export interface HybridGateInput {
  readonly id: string;
  readonly name: string;
  readonly gx: number;
  readonly gz: number;
  readonly unlocked: boolean;
}

export interface HybridOwnedTileInput {
  readonly gx: number;
  readonly gz: number;
  readonly relation: "MINE" | "ALLY" | "ENEMY";
}

export interface HybridBanditCampInput {
  readonly id: string;
  readonly name: string;
  readonly level: number;
  readonly troopsCount: number;
  readonly troopType: "CAVALRY" | "SPEAR" | "SHIELD" | "ARCHER" | "SIEGE";
  readonly gx: number;
  readonly gz: number;
  readonly flipX?: boolean;
}

export interface HybridMarchRenderInput {
  readonly id: string;
  readonly isMine: boolean;
  readonly commanderName: string;
  readonly troopType: "CAVALRY" | "SPEAR" | "SHIELD" | "ARCHER" | "SIEGE";
  /** 《삼국지: 천하결전》식 무장별 개별 병종 배열 (최대 3인: 주장·부장1·부장2) */
  readonly unitTroopTypes?: ReadonlyArray<"CAVALRY" | "SPEAR" | "SHIELD" | "ARCHER" | "SIEGE">;
  readonly gx: number;
  readonly gz: number;
  readonly nextGx: number;
  readonly nextGz: number;
  readonly traveledPath: ReadonlyArray<readonly [number, number]>;
  readonly remainingPath: ReadonlyArray<readonly [number, number]>;
  readonly progress: number;
  readonly isBattling: boolean;
  /** 본성/막사로 귀환 중 여부 */
  readonly isReturn?: boolean;
  /** 전투 패배로 인한 중상 퇴각 귀환 여부 */
  readonly isRetreating?: boolean;
  readonly skillCallout: string | null;
  readonly remainingSeconds: number;
}

export interface HybridSpriteRenderOptions {
  readonly biome: SeasonBiomeConfig;
  readonly playerCastles: ReadonlyArray<HybridPlayerCastleInput>;
  readonly gates: ReadonlyArray<HybridGateInput>;
  readonly ownedTiles?: ReadonlyArray<HybridOwnedTileInput>;
  readonly banditCamps?: ReadonlyArray<HybridBanditCampInput>;
  readonly tacticalStructures?: ReadonlyArray<TacticalStructureEntity>;
  readonly marches?: ReadonlyArray<HybridMarchRenderInput>;
  readonly previewPath?: ReadonlyArray<readonly [number, number]>;
  readonly nowMs?: number;
  readonly showResourceLevels?: boolean;
  readonly showSupplyRange?: boolean;
  readonly filterKinds?: ReadonlyArray<HybridResourceKind>;
  readonly filterLevels?: ReadonlyArray<number>;
  readonly highlightedTile?: { readonly gx: number; readonly gz: number } | null;
  readonly builtSiegeGateDirs?: ReadonlyArray<string>;
  readonly declaredSiegeGateDirs?: ReadonlyArray<string>;
  readonly activeSiegeVolleys?: ReadonlyArray<HybridSiegeVolleyEffect>;
}

export interface HybridSiegeVolleyEffect {
  readonly gateDir: string;
  readonly gateLabel: string;
  readonly defendersKilled: number;
  readonly wallDamageDealt: number;
  readonly gateBreached: boolean;
  readonly triggeredAtMs: number;
}

type SpriteAssetId =
  | "CAPITAL"
  | "FORTRESS"
  | "BUFF_FORTRESS"
  | "PLAYER_CASTLE"
  | "PLAYER_CASTLE_ELITE"
  | "GATE"
  | "BRIDGE"
  | "GRAIN"
  | "TIMBER"
  | "STONE"
  | "IRON"
  | "GRAIN_T2"
  | "TIMBER_T2"
  | "STONE_T2"
  | "IRON_T2"
  | "GRAIN_T1"
  | "TIMBER_T1"
  | "STONE_T1"
  | "IRON_T1"
  | "BANDIT_CAVALRY"
  | "BANDIT_INFANTRY"
  | "BANDIT_ARCHER"
  | "SQUAD_SPEAR"
  | "SQUAD_SHIELD"
  | "SQUAD_SIEGE"
  | "ARROW_TOWER"
  | "CHEVAUX"
  | "KEYPOINT_FORT"
  | "PLAYER_FORT"
  | "CATAPULT"
  | "FIRE_ZONE"
  | "AMBUSH_TRAP"
  | "HEAL_TENT"
  | "SUPPLY_DEPOT"
  | "VANGUARD_BANNER";

const SPRITE_URLS: Record<SpriteAssetId, string> = {
  CAPITAL: "/assets/hybrid-25d/imperial-capital.png",
  FORTRESS: "/assets/hybrid-25d/regional-fortress.png",
  BUFF_FORTRESS: "/assets/hybrid-25d/buff-fortress.png",
  PLAYER_CASTLE: "/assets/hybrid-25d/main-castle.png",
  PLAYER_CASTLE_ELITE: "/assets/hybrid-25d/main-castle-lv3.png",
  GATE: "/assets/hybrid-25d/season-gate.png",
  BRIDGE: "/assets/hybrid-25d/stone-bridge.png",
  GRAIN: "/assets/hybrid-25d/grain-t3.png",
  TIMBER: "/assets/hybrid-25d/timber-t3.png",
  STONE: "/assets/hybrid-25d/stone-t3.png",
  IRON: "/assets/hybrid-25d/iron-t3.png",
  GRAIN_T2: "/assets/hybrid-25d/grain-t2.png",
  TIMBER_T2: "/assets/hybrid-25d/timber-t2.png",
  STONE_T2: "/assets/hybrid-25d/stone-t2.png",
  IRON_T2: "/assets/hybrid-25d/iron-t2.png",
  GRAIN_T1: "/assets/hybrid-25d/grain-t1.png",
  TIMBER_T1: "/assets/hybrid-25d/timber-t1.png",
  STONE_T1: "/assets/hybrid-25d/stone-t1.png",
  IRON_T1: "/assets/hybrid-25d/iron-t1.png",
  BANDIT_CAVALRY: "/assets/hybrid-25d/squad-cavalry.png",
  BANDIT_INFANTRY: "/assets/hybrid-25d/squad-infantry.png",
  BANDIT_ARCHER: "/assets/hybrid-25d/squad-archer.png",
  SQUAD_SPEAR: "/assets/hybrid-25d/squad-spear.png",
  SQUAD_SHIELD: "/assets/hybrid-25d/squad-shield.png",
  SQUAD_SIEGE: "/assets/hybrid-25d/squad-siege.png",
  ARROW_TOWER: "/assets/hybrid-25d/arrow-tower.png",
  CHEVAUX: "/assets/hybrid-25d/chevaux.png",
  KEYPOINT_FORT: "/assets/hybrid-25d/keypoint-fort.png",
  PLAYER_FORT: "/assets/hybrid-25d/player-fort.png",
  CATAPULT: "/assets/hybrid-25d/catapult.png",
  FIRE_ZONE: "/assets/hybrid-25d/fire-zone.png",
  AMBUSH_TRAP: "/assets/hybrid-25d/ambush-trap.png",
  HEAL_TENT: "/assets/hybrid-25d/heal-tent.png",
  SUPPLY_DEPOT: "/assets/hybrid-25d/supply-depot.png",
  VANGUARD_BANNER: "/assets/hybrid-25d/vanguard-banner.png",
};

const RESOURCE_SCALE_BY_LEVEL: Readonly<Record<number, number>> = {
  1: 0.36,
  2: 0.44,
  3: 0.52,
  4: 0.62,
  5: 0.70,
  6: 0.78,
  7: 0.86,
  8: 0.92,
  9: 0.98,
  10: 1.04,
};

interface CachedSprite {
  readonly img: HTMLImageElement;
  loaded: boolean;
}

const spriteCache = new Map<SpriteAssetId, CachedSprite>();
let onAnySpriteLoaded: (() => void) | null = null;

export function preloadHybridSprites(onLoaded: () => void): void {
  onAnySpriteLoaded = onLoaded;
  if (typeof window === "undefined") return;
  (Object.keys(SPRITE_URLS) as SpriteAssetId[]).forEach((key) => {
    if (spriteCache.has(key)) return;
    const img = new Image();
    img.decoding = "async";
    const entry: CachedSprite = { img, loaded: false };
    spriteCache.set(key, entry);
    img.onload = () => {
      entry.loaded = true;
      onAnySpriteLoaded?.();
    };
    img.src = SPRITE_URLS[key];
  });
}

interface ScreenPt {
  readonly x: number;
  readonly y: number;
}

interface FootprintQuad {
  readonly north: ScreenPt;
  readonly east: ScreenPt;
  readonly south: ScreenPt;
  readonly west: ScreenPt;
  readonly borderStroke: string;
  readonly fillStyle: string;
}

interface DrawItem {
  readonly sortY: number;
  readonly x: number;
  readonly groundY: number;
  readonly tileCenterY: number;
  readonly widthPx: number;
  readonly heightPx: number;
  readonly anchorY: number;
  readonly assetId: SpriteAssetId;
  readonly flipX?: boolean;
  readonly levelBadge?: number;
  readonly showLevelForTile?: boolean;
  readonly titleBadge?: string;
  readonly highlightMine?: boolean;
  readonly peaceShieldActive?: boolean;
  readonly footprintQuad?: FootprintQuad;
  readonly mountainPeakHeight?: number;
  readonly mountainSeed?: number;
}

const EMPTY_OWNERS = new Map<number, AllianceOwner>();

/**
 * Projects the exact 4 outer isometric corners of a multi-tile footprint directly
 * onto the WebGL2 terrain grid so structures kiss the tile borders with 0px drift.
 */
function projectFootprintQuad(
  engine: HybridRenderEngineLike,
  minGx: number,
  maxGx: number,
  minGz: number,
  maxGz: number,
  borderStroke: string,
  fillStyle: string
): { readonly quad: FootprintQuad; readonly centerX: number; readonly footprintW: number; readonly visible: boolean } {
  const n = engine.projectTilePoint(minGx - 0.5, minGz - 0.5, 0.0);
  const e = engine.projectTilePoint(maxGx + 0.5, minGz - 0.5, 0.0);
  const s = engine.projectTilePoint(maxGx + 0.5, maxGz + 0.5, 0.0);
  const w = engine.projectTilePoint(minGx - 0.5, maxGz + 0.5, 0.0);
  const visible = n.visible && e.visible && s.visible && w.visible;
  const centerX = (e.x + w.x) * 0.5;
  const footprintW = Math.max(12, Math.hypot(e.x - w.x, e.y - w.y));
  return {
    quad: { north: n, east: e, south: s, west: w, borderStroke, fillStyle },
    centerX,
    footprintW,
    visible,
  };
}

export function renderHybridSpriteLayer(
  canvas: HTMLCanvasElement,
  engine: HybridRenderEngineLike,
  options: HybridSpriteRenderOptions
): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const metrics = engine.getIsometricTileMetrics();
  const rect = canvas.getBoundingClientRect();
  const cssW = metrics.cssW > 0 ? metrics.cssW : rect.width;
  const cssH = metrics.cssH > 0 ? metrics.cssH : rect.height;
  if (cssW <= 0 || cssH <= 0) return;

  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  const targetW = Math.max(1, Math.round(cssW * dpr));
  const targetH = Math.max(1, Math.round(cssH * dpr));
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }

  ctx.setTransform(targetW / cssW, 0, 0, targetH / cssH, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);

  const cam = engine.getCameraState();
  if (cam.zoomStage >= 6) return;

  // 모든 3D 줌 단계(Stage 1~5, zoomDistance < 73)에서 타일·산맥·자원지가 절대 사라지지 않도록 유지
  const showResources = cam.zoomDistance < 73;
  const showResourceLevels = options.showResourceLevels ?? false;
  const showSupplyRange = options.showSupplyRange ?? false;
  const { biome, playerCastles, gates, ownedTiles = [], highlightedTile } = options;
  const filterKindSet = options.filterKinds && options.filterKinds.length > 0 ? new Set(options.filterKinds) : null;
  const filterLevelSet = options.filterLevels && options.filterLevels.length > 0 ? new Set(options.filterLevels) : null;
  const hasActiveFilter = filterKindSet !== null || filterLevelSet !== null;
  const { tileW, tileH } = metrics;

  // Build reserved footprint set (5x5 capitals, 3x3 fortresses, 2x2 player castles & gates)
  const anchors: HybridFootprintAnchor[] = [];
  for (const lm of CONTINENT_LANDMARKS) {
    anchors.push({
      gx: lm.gx,
      gz: lm.gz,
      kind: lm.kind === "CAPITAL" ? "CAPITAL" : lm.kind === "BRIDGE" ? "BRIDGE" : "FORTRESS",
    });
  }
  for (const pc of playerCastles) {
    anchors.push({ gx: pc.gx, gz: pc.gz, kind: "PLAYER_CASTLE" });
  }
  for (const g of gates) {
    anchors.push({ gx: g.gx, gz: g.gz, kind: "GATE" });
  }
  const reservedTileSet = buildHybridReservedTileSet(anchors);

  // Pass 0: Optional supply range dashed boundary around player's own main castle
  if (showSupplyRange) {
    const myCastle = playerCastles.find((pc) => pc.isMine);
    if (myCastle) {
      const supplyR = 6;
      const supplyProj = projectFootprintQuad(
        engine,
        Math.max(0, myCastle.gx - supplyR),
        Math.min(CONTINENT_GRID_COUNT - 1, myCastle.gx + 1 + supplyR),
        Math.max(0, myCastle.gz - supplyR),
        Math.min(CONTINENT_GRID_COUNT - 1, myCastle.gz + 1 + supplyR),
        "rgba(241, 245, 249, 0.72)",
        "rgba(255, 255, 255, 0.03)"
      );
      if (supplyProj.visible) {
        const q = supplyProj.quad;
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(q.north.x, q.north.y);
        ctx.lineTo(q.east.x, q.east.y);
        ctx.lineTo(q.south.x, q.south.y);
        ctx.lineTo(q.west.x, q.west.y);
        ctx.closePath();
        ctx.fillStyle = q.fillStyle;
        ctx.fill();
        ctx.setLineDash([8, 6]);
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = q.borderStroke;
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  const drawItems: DrawItem[] = [];
  const margin = Math.max(140, tileW * 3.5);

  // 1) Landmarks (5x5 Capitals, 3x3 Fortresses, 2x2 Bridges) — exact 4-corner footprint projection
  for (const lm of CONTINENT_LANDMARKS) {
    if (Math.abs(lm.gx - cam.cameraGx) > 66 || Math.abs(lm.gz - cam.cameraGz) > 66) continue;
    const isCapital = lm.kind === "CAPITAL";
    const isBridge = lm.kind === "BRIDGE";
    const isBuff = !isCapital && !isBridge && lm.id.includes("mid");
    const minGx = isCapital ? lm.gx - 2 : isBridge ? lm.gx : lm.gx - 1;
    const maxGx = isCapital ? lm.gx + 2 : isBridge ? lm.gx + 1 : lm.gx + 1;
    const minGz = isCapital ? lm.gz - 2 : isBridge ? lm.gz : lm.gz - 1;
    const maxGz = isCapital ? lm.gz + 2 : isBridge ? lm.gz + 1 : lm.gz + 1;

    const proj = projectFootprintQuad(
      engine,
      minGx,
      maxGx,
      minGz,
      maxGz,
      isCapital
        ? "rgba(251, 191, 36, 0.85)"
        : isBuff
          ? "rgba(56, 189, 248, 0.78)"
          : "rgba(203, 213, 225, 0.65)",
      isCapital ? "rgba(120, 88, 42, 0.28)" : "rgba(71, 85, 105, 0.22)"
    );
    const { quad, centerX, footprintW, visible } = proj;
    if (
      !visible ||
      centerX < -margin ||
      centerX > cssW + margin ||
      quad.south.y < -margin ||
      quad.north.y > cssH + margin
    ) {
      continue;
    }

    // 512x512 정규화 스프라이트(아트워크 폭 486px)의 2:1 마름모 기울기를 1:1 비율로 보존해 그리드 4모서리에 밀착
    const widthPx = footprintW * (512 / 486);
    drawItems.push({
      sortY: quad.south.y,
      x: centerX,
      groundY: quad.south.y,
      tileCenterY: (quad.north.y + quad.south.y) * 0.5,
      widthPx,
      heightPx: widthPx,
      anchorY: isCapital ? 0.855 : 0.87,
      assetId: isCapital ? "CAPITAL" : isBridge ? "BRIDGE" : isBuff ? "BUFF_FORTRESS" : "FORTRESS",
      footprintQuad: quad,
    });
  }

  // 2) Season Gates (2x2 Chokepoint Fortresses occupying [gx..gx+1]x[gz..gz+1])
  for (const gate of gates) {
    if (Math.abs(gate.gx - cam.cameraGx) > 64 || Math.abs(gate.gz - cam.cameraGz) > 64) continue;
    const proj = projectFootprintQuad(
      engine,
      gate.gx,
      gate.gx + 1,
      gate.gz,
      gate.gz + 1,
      gate.unlocked ? "rgba(74, 222, 128, 0.78)" : "rgba(248, 113, 113, 0.78)",
      "rgba(68, 64, 60, 0.26)"
    );
    const { quad, centerX, footprintW, visible } = proj;
    if (
      !visible ||
      centerX < -margin ||
      centerX > cssW + margin ||
      quad.south.y < -margin ||
      quad.north.y > cssH + margin
    ) {
      continue;
    }
    const widthPx = footprintW * (512 / 486);
    drawItems.push({
      sortY: quad.south.y,
      x: centerX,
      groundY: quad.south.y,
      tileCenterY: (quad.north.y + quad.south.y) * 0.5,
      widthPx,
      heightPx: widthPx,
      anchorY: 0.855,
      assetId: "GATE",
      footprintQuad: quad,
    });
  }

  // 3) Player & AI Main Castles (2x2 footprint [gx..gx+1]x[gz..gz+1], flush to all 4 tile corners)
  for (const pc of playerCastles) {
    if (Math.abs(pc.gx - cam.cameraGx) > 64 || Math.abs(pc.gz - cam.cameraGz) > 64) continue;
    const proj = projectFootprintQuad(
      engine,
      pc.gx,
      pc.gx + 1,
      pc.gz,
      pc.gz + 1,
      pc.isMine ? "rgba(56, 189, 248, 0.92)" : "rgba(226, 232, 240, 0.68)",
      pc.isMine ? "rgba(14, 116, 144, 0.22)" : "rgba(71, 85, 105, 0.18)"
    );
    const { quad, centerX, footprintW, visible } = proj;
    if (
      !visible ||
      centerX < -margin ||
      centerX > cssW + margin ||
      quad.south.y < -margin ||
      quad.north.y > cssH + margin
    ) {
      continue;
    }
    const hallLv = pc.hallLevel ?? 1;
    const isEliteCastle = hallLv >= 6;
    const widthPx = footprintW * (512 / 486);
    const lvTag = hallLv > 1 ? ` Lv.${hallLv}` : "";
    drawItems.push({
      sortY: quad.south.y,
      x: centerX,
      groundY: quad.south.y,
      tileCenterY: (quad.north.y + quad.south.y) * 0.5,
      widthPx,
      heightPx: widthPx,
      anchorY: 0.87,
      assetId: isEliteCastle ? "PLAYER_CASTLE_ELITE" : "PLAYER_CASTLE",
      titleBadge: `${pc.isMine ? "내 주성" : pc.nickname}${lvTag}`,
      highlightMine: pc.isMine,
      peaceShieldActive: pc.peaceShieldActive,
      footprintQuad: quad,
    });
  }

  // 4) Deterministic 1x1 Resource Tiles + 2.5D Mountain Crag Peaks (never vanish across Stages 1~5!)
  if (showResources) {
    const scanRadius = Math.min(54, Math.max(22, Math.ceil(cam.zoomDistance * 0.96)));
    const minGx = Math.max(0, cam.cameraGx - scanRadius);
    const maxGx = Math.min(CONTINENT_GRID_COUNT - 1, cam.cameraGx + scanRadius);
    const minGz = Math.max(0, cam.cameraGz - scanRadius);
    const maxGz = Math.min(CONTINENT_GRID_COUNT - 1, cam.cameraGz + scanRadius);

    for (let gz = minGz; gz <= maxGz; gz++) {
      for (let gx = minGx; gx <= maxGx; gx++) {
        const tile = getTileInfo(gx, gz, biome, EMPTY_OWNERS);

        // 산맥 능선 타일에 천하결전 스타일 입체 암봉(2.5D Crag Peak) 직접 렌더링
        if (tile.isMountain && !tile.isRoad && !tile.isBridge) {
          const mp = engine.projectTilePoint(gx, gz, 0.0);
          if (mp.visible && mp.x >= -90 && mp.x <= cssW + 90 && mp.y >= -90 && mp.y <= cssH + 90) {
            const mHash = Math.abs(gx * 73 + gz * 37);
            const groundY = mp.y + tileH * 0.36;
            drawItems.push({
              sortY: groundY,
              x: mp.x,
              groundY,
              tileCenterY: mp.y,
              widthPx: tileW * (1.28 + (mHash % 5) * 0.09),
              heightPx: tileW * (0.95 + Math.min(0.85, tile.elevation * 0.09)),
              anchorY: 0.9,
              assetId: "STONE",
              mountainPeakHeight: tile.elevation,
              mountainSeed: mHash,
            });
          }
          continue;
        }

        const nearHome = playerCastles.some(
          (pc) => Math.abs(pc.gx - gx) <= 4 && Math.abs(pc.gz - gz) <= 4
        );
        const res = sampleHybridResourceAtTile(tile, biome, reservedTileSet, nearHome);
        if (!res) continue;

        const p = engine.projectTilePoint(gx, gz, 0.0);
        if (!p.visible || p.x < -64 || p.x > cssW + 64 || p.y < -64 || p.y > cssH + 64) {
          continue;
        }
        const matchesFilter =
          hasActiveFilter &&
          (!filterKindSet || filterKindSet.has(res.kind)) &&
          (!filterLevelSet || filterLevelSet.has(res.level));
        const showLevelForTile = showResourceLevels || matchesFilter;

        const assetId: SpriteAssetId =
          res.level <= 3
            ? (`${res.kind}_T1` as SpriteAssetId)
            : res.level <= 6
              ? (`${res.kind}_T2` as SpriteAssetId)
              : res.kind;
        const scaleMult = RESOURCE_SCALE_BY_LEVEL[res.level] ?? 0.62;
        const widthPx = tileW * scaleMult;
        const groundY = p.y + tileH * (res.level <= 3 ? 0.14 : res.level <= 6 ? 0.24 : 0.34);
        const hash = Math.abs(gx * 31 + gz * 17);
        drawItems.push({
          sortY: groundY,
          x: p.x,
          groundY,
          tileCenterY: p.y,
          widthPx,
          heightPx: widthPx,
          anchorY: MUSE_PROP_ANCHOR_Y,
          assetId,
          flipX: hash % 2 === 1,
          levelBadge: res.level,
          showLevelForTile,
        });
      }
    }

    // 5) Stationary 1x1 Yellow Turban Bandit Camps (locked to exact tile ground in 60fps Canvas)
    const banditCamps = options.banditCamps ?? [];
    for (const b of banditCamps) {
      if (Math.abs(b.gx - cam.cameraGx) > 40 || Math.abs(b.gz - cam.cameraGz) > 40) continue;
      const bProj = projectFootprintQuad(
        engine,
        b.gx,
        b.gx,
        b.gz,
        b.gz,
        "rgba(244, 63, 94, 0.88)",
        "rgba(225, 29, 72, 0.24)"
      );
      if (
        !bProj.visible ||
        bProj.centerX < -margin ||
        bProj.centerX > cssW + margin ||
        bProj.quad.south.y < -margin ||
        bProj.quad.north.y > cssH + margin
      ) {
        continue;
      }
      const assetId: SpriteAssetId =
        b.troopType === "CAVALRY"
          ? "BANDIT_CAVALRY"
          : b.troopType === "ARCHER"
            ? "BANDIT_ARCHER"
            : b.troopType === "SPEAR"
              ? "SQUAD_SPEAR"
              : b.troopType === "SHIELD"
                ? "SQUAD_SHIELD"
                : b.troopType === "SIEGE"
                  ? "SQUAD_SIEGE"
                  : "BANDIT_INFANTRY";
      const widthPx = tileW * 0.92;
      drawItems.push({
        sortY: bProj.quad.south.y,
        x: bProj.centerX,
        groundY: bProj.quad.south.y,
        tileCenterY: (bProj.quad.north.y + bProj.quad.south.y) * 0.5,
        widthPx,
        heightPx: widthPx,
        anchorY: 0.82,
        assetId,
        flipX: b.flipX,
        titleBadge: `Lv.${b.level} ${b.name} ${b.troopsCount.toLocaleString()}`,
        footprintQuad: bProj.quad,
      });
    }
  }

  // Pass A: Ground-level exact multi-tile footprint courtyard quads (underneath all sprites)
  for (const item of drawItems) {
    const q = item.footprintQuad;
    if (!q) continue;
    ctx.beginPath();
    ctx.moveTo(q.north.x, q.north.y);
    ctx.lineTo(q.east.x, q.east.y);
    ctx.lineTo(q.south.x, q.south.y);
    ctx.lineTo(q.west.x, q.west.y);
    ctx.closePath();
    ctx.fillStyle = q.fillStyle;
    ctx.fill();
    ctx.lineWidth = item.highlightMine ? 2.2 : 1.5;
    ctx.strokeStyle = q.borderStroke;
    ctx.stroke();
  }

  // Pass A1.5: Merged Territory Ownership Tint & Outer Border Outlines (Mine = blue, Ally = emerald, Enemy = crimson)
  if (ownedTiles.length > 0 && cam.zoomDistance <= 110) {
    const relationByCoord = new Map<string, HybridOwnedTileInput["relation"]>();
    for (const ot of ownedTiles) {
      relationByCoord.set(`${ot.gx},${ot.gz}`, ot.relation);
    }
    ctx.save();
    for (const ot of ownedTiles) {
      if (Math.abs(ot.gx - cam.cameraGx) > 40 || Math.abs(ot.gz - cam.cameraGz) > 40) continue;
      const stroke =
        ot.relation === "MINE"
          ? "rgba(56, 189, 248, 0.98)"
          : ot.relation === "ALLY"
            ? "rgba(52, 211, 153, 0.96)"
            : "rgba(248, 113, 113, 0.96)";
      const fill =
        ot.relation === "MINE"
          ? "rgba(37, 99, 235, 0.30)"
          : ot.relation === "ALLY"
            ? "rgba(16, 185, 129, 0.28)"
            : "rgba(220, 38, 38, 0.30)";
      const oProj = projectFootprintQuad(engine, ot.gx, ot.gx, ot.gz, ot.gz, stroke, fill);
      if (!oProj.visible) continue;
      const q = oProj.quad;
      ctx.beginPath();
      ctx.moveTo(q.north.x, q.north.y);
      ctx.lineTo(q.east.x, q.east.y);
      ctx.lineTo(q.south.x, q.south.y);
      ctx.lineTo(q.west.x, q.west.y);
      ctx.closePath();
      ctx.fillStyle = q.fillStyle;
      ctx.fill();

      // 같은 소유주 타일 사이의 내부 선은 숨기고 바깥쪽 국경선만 또렷하게 그림
      ctx.lineWidth = ot.relation === "MINE" ? 2.6 : 2.2;
      ctx.strokeStyle = q.borderStroke;
      ctx.lineCap = "round";
      if (relationByCoord.get(`${ot.gx},${ot.gz - 1}`) !== ot.relation) {
        ctx.beginPath();
        ctx.moveTo(q.north.x, q.north.y);
        ctx.lineTo(q.east.x, q.east.y);
        ctx.stroke();
      }
      if (relationByCoord.get(`${ot.gx + 1},${ot.gz}`) !== ot.relation) {
        ctx.beginPath();
        ctx.moveTo(q.east.x, q.east.y);
        ctx.lineTo(q.south.x, q.south.y);
        ctx.stroke();
      }
      if (relationByCoord.get(`${ot.gx},${ot.gz + 1}`) !== ot.relation) {
        ctx.beginPath();
        ctx.moveTo(q.south.x, q.south.y);
        ctx.lineTo(q.west.x, q.west.y);
        ctx.stroke();
      }
      if (relationByCoord.get(`${ot.gx - 1},${ot.gz}`) !== ot.relation) {
        ctx.beginPath();
        ctx.moveTo(q.west.x, q.west.y);
        ctx.lineTo(q.north.x, q.north.y);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // Pass A2: Jump-targeted single tile (stronger gold highlight diamond)
  if (highlightedTile) {
    const hlProj = projectFootprintQuad(
      engine,
      highlightedTile.gx,
      highlightedTile.gx,
      highlightedTile.gz,
      highlightedTile.gz,
      "rgba(251, 191, 36, 0.96)",
      "rgba(245, 158, 11, 0.34)"
    );
    if (hlProj.visible) {
      const q = hlProj.quad;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(q.north.x, q.north.y);
      ctx.lineTo(q.east.x, q.east.y);
      ctx.lineTo(q.south.x, q.south.y);
      ctx.lineTo(q.west.x, q.west.y);
      ctx.closePath();
      ctx.fillStyle = q.fillStyle;
      ctx.fill();
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = q.borderStroke;
      ctx.stroke();
      ctx.restore();
    }
  }

  // Pass B: Depth-sorted sprites & 2.5D mountain peaks back-to-front by ground contact Y
  drawItems.sort((a, b) => a.sortY - b.sortY);

  for (const item of drawItems) {
    // 2.5D 입체 산맥 암봉 렌더링 (회색-암청색 절벽 명암 + 능선 설선 + 외곽선)
    if (item.mountainPeakHeight !== undefined) {
      const seed = item.mountainSeed ?? 1;
      const w = item.widthPx;
      const h = item.heightPx;
      const bx = item.x;
      const by = item.groundY;
      const skew = ((seed % 7) - 3) * w * 0.045;
      const peakX = bx + skew;
      const peakY = by - h;

      ctx.save();
      ctx.fillStyle = "rgba(18, 28, 24, 0.42)";
      ctx.beginPath();
      ctx.ellipse(bx + w * 0.06, by - h * 0.05, w * 0.56, h * 0.22, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#6b7268";
      ctx.beginPath();
      ctx.moveTo(bx - w * 0.54, by - h * 0.06);
      ctx.lineTo(peakX - w * 0.14, peakY + h * 0.24);
      ctx.lineTo(peakX, peakY);
      ctx.lineTo(bx + skew * 0.25, by + h * 0.06);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = "#2b3540";
      ctx.beginPath();
      ctx.moveTo(peakX, peakY);
      ctx.lineTo(peakX + w * 0.22, peakY + h * 0.30);
      ctx.lineTo(bx + w * 0.54, by - h * 0.04);
      ctx.lineTo(bx + skew * 0.25, by + h * 0.06);
      ctx.closePath();
      ctx.fill();

      if (item.mountainPeakHeight >= 3.6) {
        ctx.fillStyle = "rgba(226, 232, 240, 0.62)";
        ctx.beginPath();
        ctx.moveTo(peakX, peakY);
        ctx.lineTo(peakX - w * 0.13, peakY + h * 0.26);
        ctx.lineTo(peakX + w * 0.02, peakY + h * 0.19);
        ctx.lineTo(peakX + w * 0.11, peakY + h * 0.24);
        ctx.closePath();
        ctx.fill();
      }

      ctx.strokeStyle = "rgba(15, 23, 30, 0.55)";
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(bx - w * 0.54, by - h * 0.06);
      ctx.lineTo(peakX, peakY);
      ctx.lineTo(bx + w * 0.54, by - h * 0.04);
      ctx.stroke();
      ctx.restore();
      continue;
    }

    const cached = spriteCache.get(item.assetId);
    if (!cached || !cached.loaded) continue;

    // Single crisp 12-asset resource sprite per tile (T1 tiny Lv.1-3, T2 mid Lv.4-6, T3 rich Lv.7-10)
    if (item.levelBadge !== undefined) {
      const lv = item.levelBadge;
      const w = item.widthPx;
      const h = item.heightPx;

      if (lv >= 7) {
        const glowR = tileW * 0.34;
        const grad = ctx.createRadialGradient(
          item.x,
          item.tileCenterY,
          glowR * 0.1,
          item.x,
          item.tileCenterY,
          glowR
        );
        grad.addColorStop(0, "rgba(251, 191, 36, 0.24)");
        grad.addColorStop(1, "rgba(251, 191, 36, 0.0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(item.x, item.tileCenterY, glowR, 0, Math.PI * 2);
        ctx.fill();
      }

      if (item.flipX) {
        ctx.save();
        ctx.translate(item.x, item.groundY);
        ctx.scale(-1, 1);
        ctx.drawImage(
          cached.img,
          -w * MUSE_PROP_ANCHOR_X,
          -h * item.anchorY,
          w,
          h
        );
        ctx.restore();
      } else {
        ctx.drawImage(
          cached.img,
          item.x - w * MUSE_PROP_ANCHOR_X,
          item.groundY - h * item.anchorY,
          w,
          h
        );
      }

      // Level number displays when global toggle is ON OR when tile matches active magnifying-glass filter
      if (item.showLevelForTile && tileW >= 28) {
        const fontSize = Math.max(12, Math.min(20, Math.round(tileW * (lv >= 7 ? 0.24 : 0.21))));
        const bx = item.x;
        const by = item.tileCenterY + tileH * (lv <= 3 ? 0.24 : 0.32);
        ctx.save();
        ctx.font = `700 ${fontSize}px ui-serif, Georgia, "Times New Roman", serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.shadowColor = "rgba(0, 0, 0, 0.95)";
        ctx.shadowBlur = 5;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 1.4;
        ctx.fillStyle = hasActiveFilter ? "#fde047" : lv >= 7 ? "#fef08a" : "rgba(255, 255, 255, 0.94)";
        ctx.fillText(String(lv), bx, by);
        ctx.restore();
      }
      continue;
    }

    const drawX = item.x - item.widthPx * MUSE_PROP_ANCHOR_X;
    const drawY = item.groundY - item.heightPx * item.anchorY;
    ctx.drawImage(cached.img, drawX, drawY, item.widthPx, item.heightPx);

    if (item.peaceShieldActive) {
      const sr = item.widthPx * 0.48;
      const sy = item.tileCenterY - item.heightPx * 0.08;
      ctx.save();
      const grad = ctx.createRadialGradient(item.x, sy - sr * 0.25, sr * 0.15, item.x, sy, sr);
      grad.addColorStop(0, "rgba(186, 230, 253, 0.08)");
      grad.addColorStop(0.72, "rgba(56, 189, 248, 0.20)");
      grad.addColorStop(1, "rgba(253, 224, 71, 0.42)");
      ctx.fillStyle = grad;
      ctx.strokeStyle = "rgba(125, 211, 252, 0.85)";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(item.x, sy, sr, sr * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

  }

  // Pass B2: Top-layer castle & landmark nameplates (rendered above all terrain/rock/sprite layers)
  for (const item of drawItems) {
    if (!item.titleBadge) continue;
    ctx.save();
    ctx.font = "700 11px system-ui, -apple-system, sans-serif";
    const textW = ctx.measureText(item.titleBadge).width;
    const padX = 8;
    const boxW = textW + padX * 2;
    const boxH = 19;
    const bx = item.x - boxW * 0.5;
    const by = item.tileCenterY - item.heightPx * 0.14 - boxH * 0.5;
    ctx.fillStyle = item.highlightMine ? "rgba(180, 120, 16, 0.94)" : "rgba(15, 23, 42, 0.88)";
    ctx.strokeStyle = item.highlightMine ? "rgba(253, 224, 71, 0.96)" : "rgba(148, 163, 184, 0.75)";
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.roundRect(bx, by, boxW, boxH, 9.5);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#fef9c3";
    ctx.fillText(item.titleBadge, item.x, by + boxH * 0.5 + 0.5);
    ctx.restore();
  }

  // Pass C: Sprint C Ground-locked Tactical Structures ([요충지], [화살탑], [거마], [전진 부지])
  const tacticalStructures = options.tacticalStructures ?? [];
  if (tacticalStructures.length > 0 && cam.zoomDistance <= 92) {
    for (const st of tacticalStructures) {
      if (Math.abs(st.gx - cam.cameraGx) > 42 || Math.abs(st.gz - cam.cameraGz) > 42) continue;
      const isMine = st.owner === "MINE";
      const isEnemy = st.owner === "ENEMY";
      const strokeColor = isMine
        ? "rgba(56, 189, 248, 0.95)"
        : isEnemy
          ? "rgba(244, 63, 94, 0.92)"
          : "rgba(251, 191, 36, 0.92)";
      const fillColor = isMine
        ? "rgba(14, 165, 233, 0.28)"
        : isEnemy
          ? "rgba(225, 29, 72, 0.22)"
          : "rgba(245, 158, 11, 0.24)";
      const stProj = projectFootprintQuad(engine, st.gx, st.gx, st.gz, st.gz, strokeColor, fillColor);
      if (
        !stProj.visible ||
        stProj.centerX < -margin ||
        stProj.centerX > cssW + margin ||
        stProj.quad.south.y < -margin ||
        stProj.quad.north.y > cssH + margin
      ) {
        continue;
      }
      const q = stProj.quad;
      const cx = stProj.centerX;
      const cy = (q.north.y + q.south.y) * 0.5;
      const groundY = q.south.y;

      ctx.save();
      // 1) Range / Supply / Profession Field Skill Aura Ring
      if ((st.kind === "ARROW_TOWER" || st.kind === "CATAPULT" || st.kind === "FIRE_ZONE" || st.kind === "AMBUSH_TRAP" || st.kind === "VANGUARD_BANNER") && st.rangeTiles > 0) {
        const rx = tileW * (st.rangeTiles + 0.35);
        const ry = tileH * (st.rangeTiles + 0.35);
        const auraStroke =
          st.kind === "CATAPULT"
            ? "rgba(245, 158, 11, 0.78)"
            : st.kind === "FIRE_ZONE"
              ? "rgba(251, 113, 133, 0.85)"
              : st.kind === "AMBUSH_TRAP"
                ? "rgba(192, 132, 252, 0.78)"
                : st.kind === "VANGUARD_BANNER"
                  ? "rgba(96, 165, 250, 0.78)"
                  : isMine
                    ? "rgba(56, 189, 248, 0.72)"
                    : "rgba(248, 113, 113, 0.65)";
        const auraFill =
          st.kind === "CATAPULT"
            ? "rgba(245, 158, 11, 0.09)"
            : st.kind === "FIRE_ZONE"
              ? "rgba(249, 115, 22, 0.16)"
              : st.kind === "AMBUSH_TRAP"
                ? "rgba(168, 85, 247, 0.10)"
                : st.kind === "VANGUARD_BANNER"
                  ? "rgba(59, 130, 246, 0.09)"
                  : isMine
                    ? "rgba(14, 165, 233, 0.07)"
                    : "rgba(225, 29, 72, 0.08)";
        ctx.setLineDash([5, 4]);
        ctx.strokeStyle = auraStroke;
        ctx.fillStyle = auraFill;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.setLineDash([]);
      } else if (isMine && st.supplyRadius > 0 && (showSupplyRange || st.kind === "HEAL_TENT" || st.kind === "SUPPLY_DEPOT")) {
        const rx = tileW * (st.supplyRadius + 0.2);
        const ry = tileH * (st.supplyRadius + 0.2);
        ctx.setLineDash([6, 5]);
        ctx.strokeStyle =
          st.kind === "HEAL_TENT"
            ? "rgba(52, 211, 153, 0.72)"
            : st.kind === "SUPPLY_DEPOT"
              ? "rgba(251, 191, 36, 0.72)"
              : "rgba(56, 189, 248, 0.55)";
        ctx.fillStyle =
          st.kind === "HEAL_TENT"
            ? "rgba(16, 185, 129, 0.09)"
            : st.kind === "SUPPLY_DEPOT"
              ? "rgba(245, 158, 11, 0.08)"
              : "rgba(14, 165, 233, 0.05)";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // 2) Tile Footprint Diamond
      ctx.beginPath();
      ctx.moveTo(q.north.x, q.north.y);
      ctx.lineTo(q.east.x, q.east.y);
      ctx.lineTo(q.south.x, q.south.y);
      ctx.lineTo(q.west.x, q.west.y);
      ctx.closePath();
      ctx.fillStyle = q.fillStyle;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = q.borderStroke;
      ctx.stroke();

      // 3) Structure Visual: 10종 전술·직업 구조물 전용 2.5D 아이소메트릭 PNG 스프라이트 렌더링
      const spriteKey: SpriteAssetId =
        st.kind === "KEYPOINT"
          ? "KEYPOINT_FORT"
          : st.kind === "ARROW_TOWER"
            ? "ARROW_TOWER"
            : st.kind === "CHEVAUX"
              ? "CHEVAUX"
              : st.kind === "CATAPULT"
                ? "CATAPULT"
                : st.kind === "FIRE_ZONE"
                  ? "FIRE_ZONE"
                  : st.kind === "AMBUSH_TRAP"
                    ? "AMBUSH_TRAP"
                    : st.kind === "HEAL_TENT"
                      ? "HEAL_TENT"
                      : st.kind === "SUPPLY_DEPOT"
                        ? "SUPPLY_DEPOT"
                        : st.kind === "VANGUARD_BANNER"
                          ? "VANGUARD_BANNER"
                          : "PLAYER_FORT";
      const cached = spriteCache.get(spriteKey);
      const widthScale =
        st.kind === "KEYPOINT" || st.kind === "ARROW_TOWER" || st.kind === "PLAYER_FORT"
          ? 512 / 486
          : st.kind === "VANGUARD_BANNER"
            ? 0.98
            : st.kind === "CHEVAUX" || st.kind === "AMBUSH_TRAP" || st.kind === "FIRE_ZONE"
              ? 0.96
              : 512 / 486;
      const heightRatio =
        st.kind === "KEYPOINT" || st.kind === "ARROW_TOWER" || st.kind === "PLAYER_FORT"
          ? 1.0
          : st.kind === "VANGUARD_BANNER"
            ? 0.9
            : 0.92;
      const anchorRatio = st.kind === "ARROW_TOWER" || st.kind === "VANGUARD_BANNER" ? 0.88 : 0.87;
      const w = tileW * widthScale;
      const h = w * heightRatio;
      if (cached?.loaded) {
        ctx.drawImage(cached.img, cx - w * 0.5, groundY - h * anchorRatio, w, h);
      }

      // 3.5) Structure Durability Bar (HP 게이지 — 교전·방어 시 성채/방어물 내구도 실시간 표시)
      if (st.maxHp > 0 && (st.hp < st.maxHp || isMine || isEnemy)) {
        const hpRatio = Math.max(0, Math.min(1, st.hp / st.maxHp));
        const barW = Math.max(36, Math.min(58, tileW * 0.64));
        const barH = 4;
        const barX = cx - barW * 0.5;
        const barY = groundY - 3;
        ctx.fillStyle = "rgba(15, 23, 42, 0.88)";
        ctx.fillRect(barX - 1, barY - 1, barW + 2, barH + 2);
        ctx.fillStyle = isMine ? "#38bdf8" : isEnemy ? "#fb7185" : "#fbbf24";
        ctx.fillRect(barX, barY, barW * hpRatio, barH);
      }

      // 4) Ground-locked Label Pill
      const icon =
        st.kind === "KEYPOINT"
          ? "🏯"
          : st.kind === "ARROW_TOWER"
            ? "🏹"
            : st.kind === "CHEVAUX"
              ? "🚧"
              : st.kind === "CATAPULT"
                ? "🪨"
                : st.kind === "FIRE_ZONE"
                  ? "🔥"
                  : st.kind === "AMBUSH_TRAP"
                    ? "🪤"
                    : st.kind === "HEAL_TENT"
                      ? "💚"
                      : st.kind === "SUPPLY_DEPOT"
                        ? "📦"
                        : st.kind === "VANGUARD_BANNER"
                          ? "🚩"
                          : "⛺";
      const label = `${icon} ${st.name}${isMine ? " · 아군" : ""}`;
      ctx.font = "700 10px system-ui, -apple-system, sans-serif";
      const textW = ctx.measureText(label).width;
      const boxW = textW + 10;
      const boxH = 15;
      const bx = cx - boxW * 0.5;
      const tileMidY = (stProj.quad.north.y + groundY) * 0.5;
      const by = tileMidY - h * 0.14 - boxH * 0.5;
      ctx.fillStyle =
        st.kind === "FIRE_ZONE"
          ? "rgba(194, 65, 12, 0.94)"
          : st.kind === "HEAL_TENT"
            ? "rgba(6, 95, 70, 0.94)"
            : st.kind === "SUPPLY_DEPOT" || st.kind === "CATAPULT"
              ? "rgba(146, 64, 14, 0.94)"
              : st.kind === "AMBUSH_TRAP"
                ? "rgba(88, 28, 135, 0.94)"
                : isMine
                  ? "rgba(3, 105, 161, 0.92)"
                  : isEnemy
                    ? "rgba(136, 19, 55, 0.92)"
                    : "rgba(120, 53, 15, 0.92)";
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(bx, by, boxW, boxH, 8);
      ctx.fill();
      ctx.stroke();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#fffbeb";
      ctx.fillText(label, cx, by + boxH * 0.5 + 0.5);
      ctx.restore();
    }
  }

  // Pass A1.8: 《삼국지: 천하결전》 S1 10주 3중 동심원 경계선, 120×120 전장 테두리, 4성문 공성 마커 & 주명 워터마크 (60fps 지형 밀착)
  const nowMs = options.nowMs ?? Date.now();
  if (cam.zoomDistance >= 18 && cam.zoomDistance <= 76) {
    const drawRing = (radiusTiles: number, stroke: string, dash: number[], lineW: number) => {
      const segs = 72;
      ctx.save();
      ctx.beginPath();
      let started = false;
      for (let i = 0; i <= segs; i++) {
        const ang = (i / segs) * Math.PI * 2;
        const rgx = 512 + Math.cos(ang) * radiusTiles;
        const rgz = 512 + Math.sin(ang) * radiusTiles;
        const p = engine.projectTilePoint(rgx, rgz, 0.14);
        if (!p.visible) {
          started = false;
          continue;
        }
        if (!started) {
          ctx.moveTo(p.x, p.y);
          started = true;
        } else {
          ctx.lineTo(p.x, p.y);
        }
      }
      ctx.setLineDash(dash);
      ctx.lineWidth = lineW;
      ctx.strokeStyle = stroke;
      ctx.stroke();
      ctx.restore();
    };
    drawRing(14.5, "rgba(251, 191, 36, 0.42)", [8, 6], 1.8);
    drawRing(32.2, "rgba(52, 211, 153, 0.36)", [10, 7], 1.6);

    // 60fps Ground-Locked S1 120x120 Active Playable Perimeter (replaces floating SVG polyline!)
    const s1Corners: ReadonlyArray<readonly [number, number]> = [
      [452, 452],
      [571, 452],
      [571, 571],
      [452, 571],
      [452, 452],
    ];
    ctx.save();
    ctx.beginPath();
    let borderStarted = false;
    for (let i = 0; i < s1Corners.length - 1; i++) {
      const [x0, z0] = s1Corners[i];
      const [x1, z1] = s1Corners[i + 1];
      for (let s = 0; s <= 12; s++) {
        const t = s / 12;
        const p = engine.projectTilePoint(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, 0.15);
        if (!p.visible) {
          borderStarted = false;
          continue;
        }
        if (!borderStarted) {
          ctx.moveTo(p.x, p.y);
          borderStarted = true;
        } else {
          ctx.lineTo(p.x, p.y);
        }
      }
    }
    ctx.setLineDash([10, 6]);
    ctx.lineWidth = 2.0;
    ctx.strokeStyle = "rgba(251, 191, 36, 0.55)";
    ctx.stroke();
    ctx.restore();

    // 4성문 공성 마커 + 외곽 공성 대영 지기/공성 주둔지 + 전선 동맹 주둔지 2.5D 렌더링
    if (cam.zoomDistance <= 54) {
      const builtSet = new Set(options.builtSiegeGateDirs ?? []);
      const declaredSet = new Set(options.declaredSiegeGateDirs ?? []);
      const pulse = 0.5 + 0.5 * Math.sin((options.nowMs ?? 0) * 0.006);
      const gateOffsets: ReadonlyArray<readonly [string, string, number, number]> = [
        ["NORTH", "북문", 0, -3.2],
        ["SOUTH", "남문", 0, 3.2],
        ["WEST", "서문", -3.2, 0],
        ["EAST", "동문", 3.2, 0],
      ];
      ctx.save();
      ctx.font = "700 9.5px system-ui, -apple-system, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (const lm of CONTINENT_LANDMARKS) {
        if (lm.kind !== "CAPITAL") continue;
        if (Math.abs(lm.gx - cam.cameraGx) > 38 || Math.abs(lm.gz - cam.cameraGz) > 38) continue;
        for (const [dirKey, gName, dx, dz] of gateOffsets) {
          const gp = engine.projectTilePoint(lm.gx + dx, lm.gz + dz, 0.2);
          if (gp.visible && gp.x >= -40 && gp.x <= cssW + 40 && gp.y >= -30 && gp.y <= cssH + 30) {
            const bw = 30;
            const bh = 14;
            ctx.fillStyle = "rgba(28, 25, 23, 0.86)";
            ctx.strokeStyle = "rgba(251, 191, 36, 0.72)";
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.roundRect(gp.x - bw * 0.5, gp.y - bh * 0.5, bw, bh, 4);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = "#fde68a";
            ctx.fillText(gName, gp.x, gp.y + 0.5);
          }

          // 외곽 공성 대영 지기 / 건설된 공성 주둔지(攻城大营) 2.5D 텐트
          const cp = engine.projectTilePoint(lm.gx + dx * 1.75, lm.gz + dz * 1.75, 0.15);
          if (!cp.visible || cp.x < -50 || cp.x > cssW + 50 || cp.y < -40 || cp.y > cssH + 40) continue;
          const isBuilt = builtSet.has(dirKey);
          const isDeclared = declaredSet.has(dirKey);
          const s = Math.max(0.65, Math.min(1.25, tileH / 26));

          if (isBuilt) {
            if (isDeclared) {
              ctx.beginPath();
              ctx.ellipse(cp.x, cp.y + 3 * s, (18 + pulse * 5) * s, (9 + pulse * 2.5) * s, 0, 0, Math.PI * 2);
              ctx.strokeStyle = `rgba(244, 63, 94, ${0.45 + pulse * 0.45})`;
              ctx.lineWidth = 2;
              ctx.stroke();
            }
            // 2.5D 공성 주둔지 본진 막사 (전용 아이소메트릭 주둔 진영 스프라이트 우선 렌더링)
            const siegeCampSprite = spriteCache.get("PLAYER_FORT");
            if (siegeCampSprite?.loaded) {
              const cw = Math.max(38 * s, tileW * 0.96);
              ctx.drawImage(siegeCampSprite.img, cp.x - cw * 0.5, cp.y + 6 * s - cw * 0.87, cw, cw);
            } else {
              ctx.fillStyle = "rgba(15, 23, 42, 0.45)";
              ctx.beginPath();
              ctx.ellipse(cp.x, cp.y + 4 * s, 14 * s, 7 * s, 0, 0, Math.PI * 2);
              ctx.fill();
              ctx.fillStyle = isDeclared ? "#be123c" : "#b45309";
              ctx.beginPath();
              ctx.moveTo(cp.x, cp.y - 12 * s);
              ctx.lineTo(cp.x + 12 * s, cp.y + 2 * s);
              ctx.lineTo(cp.x, cp.y + 6 * s);
              ctx.lineTo(cp.x - 12 * s, cp.y + 2 * s);
              ctx.closePath();
              ctx.fill();
            }
            // 라벨
            const label = isDeclared ? `${gName} 선전포고!` : `${gName} 공성대영`;
            const lw = isDeclared ? 68 : 60;
            ctx.fillStyle = isDeclared ? "rgba(136, 19, 55, 0.92)" : "rgba(120, 53, 15, 0.9)";
            ctx.strokeStyle = isDeclared ? "#fda4af" : "#fcd34d";
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.roundRect(cp.x - lw * 0.5, cp.y + 9 * s, lw, 14, 4);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = "#fffbeb";
            ctx.fillText(label, cp.x, cp.y + 9 * s + 7.5);

            // 선전포고 또는 일제 출진 웨이브 활성 시: 공성 주둔지 → 성문 단방향 공성 화살표 + 성문 타격 이펙트
            const recentVolley = (options.activeSiegeVolleys ?? []).find(
              (v) => v.gateDir === dirKey && (options.nowMs ?? Date.now()) - v.triggeredAtMs < 25_000
            );
            if ((isDeclared || recentVolley) && gp.visible) {
              const vx = gp.x - cp.x;
              const vy = gp.y - cp.y;
              const dist = Math.hypot(vx, vy);
              if (dist > 14) {
                const ux = vx / dist;
                const uy = vy / dist;
                const sx = cp.x + ux * 12 * s;
                const sy = cp.y + uy * 12 * s;
                const ex = gp.x - ux * 11 * s;
                const ey = gp.y - uy * 11 * s;
                ctx.save();
                ctx.lineCap = "round";
                ctx.strokeStyle = "rgba(127, 29, 29, 0.65)";
                ctx.lineWidth = 6 * s;
                ctx.beginPath();
                ctx.moveTo(sx, sy);
                ctx.lineTo(ex, ey);
                ctx.stroke();
                ctx.strokeStyle = recentVolley ? "#fb7185" : "#fbbf24";
                ctx.lineWidth = 3 * s;
                ctx.setLineDash([8 * s, 5 * s]);
                ctx.lineDashOffset = -(((options.nowMs ?? 0) * 0.04) % (13 * s));
                ctx.beginPath();
                ctx.moveTo(sx, sy);
                ctx.lineTo(ex, ey);
                ctx.stroke();
                ctx.setLineDash([]);
                // 단방향 화살촉
                const headLen = 9 * s;
                const angle = Math.atan2(uy, ux);
                ctx.fillStyle = recentVolley ? "#fda4af" : "#fde047";
                ctx.beginPath();
                ctx.moveTo(ex + ux * 3, ey + uy * 3);
                ctx.lineTo(ex - headLen * Math.cos(angle - 0.5), ey - headLen * Math.sin(angle - 0.5));
                ctx.lineTo(ex - headLen * Math.cos(angle + 0.5), ey - headLen * Math.sin(angle + 0.5));
                ctx.closePath();
                ctx.fill();
                // 성문 타격 화염 파동 & 피해 배지
                if (recentVolley) {
                  ctx.beginPath();
                  ctx.ellipse(gp.x, gp.y, (16 + pulse * 8) * s, (9 + pulse * 4) * s, 0, 0, Math.PI * 2);
                  ctx.strokeStyle = `rgba(251, 113, 133, ${0.55 + pulse * 0.4})`;
                  ctx.lineWidth = 2.2;
                  ctx.stroke();
                  const dmgLabel = recentVolley.gateBreached
                    ? "성문 함락!"
                    : recentVolley.wallDamageDealt > 0
                    ? `성문 -${recentVolley.wallDamageDealt.toLocaleString()}`
                    : `수비군 -${recentVolley.defendersKilled.toLocaleString()}`;
                  const dw = Math.max(66, dmgLabel.length * 6.5);
                  ctx.fillStyle = "rgba(159, 18, 57, 0.94)";
                  ctx.strokeStyle = "#fecdd3";
                  ctx.lineWidth = 1;
                  ctx.beginPath();
                  ctx.roundRect(gp.x - dw * 0.5, gp.y - 24 * s, dw, 15, 4);
                  ctx.fill();
                  ctx.stroke();
                  ctx.fillStyle = "#fff1f2";
                  ctx.font = "800 9.5px system-ui, -apple-system, sans-serif";
                  ctx.fillText(dmgLabel, gp.x, gp.y - 24 * s + 8);
                }
                ctx.restore();
              }
            }
          } else if (cam.zoomDistance <= 44) {
            // 미건설 공성 대영 지기 (목책 말뚝 + 점선 다이아몬드)
            ctx.save();
            ctx.setLineDash([3, 3]);
            ctx.strokeStyle = "rgba(251, 191, 36, 0.52)";
            ctx.fillStyle = "rgba(245, 158, 11, 0.14)";
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(cp.x, cp.y - 5 * s);
            ctx.lineTo(cp.x + 10 * s, cp.y);
            ctx.lineTo(cp.x, cp.y + 5 * s);
            ctx.lineTo(cp.x - 10 * s, cp.y);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.restore();
            ctx.fillStyle = "rgba(253, 230, 138, 0.82)";
            ctx.font = "600 8.5px system-ui, -apple-system, sans-serif";
            ctx.fillText("공성 지기", cp.x, cp.y + 10 * s);
            ctx.font = "700 9.5px system-ui, -apple-system, sans-serif";
          }
        }
      }

      // 전선 동맹 주둔지 (2배속 신속 조달 영채 — 동관·호로관 외곽)
      const forwardCamps: ReadonlyArray<readonly [string, number, number]> = [
        ["동맹 주둔지 (2×)", 486, 512],
        ["동맹 주둔지 (2×)", 536, 518],
      ];
      for (const [fcName, fgx, fgz] of forwardCamps) {
        if (Math.abs(fgx - cam.cameraGx) > 38 || Math.abs(fgz - cam.cameraGz) > 38) continue;
        const fp = engine.projectTilePoint(fgx, fgz, 0.18);
        if (!fp.visible || fp.x < -60 || fp.x > cssW + 60 || fp.y < -40 || fp.y > cssH + 40) continue;
        const s = Math.max(0.68, Math.min(1.2, tileH / 26));
        const allyCampSprite = spriteCache.get("PLAYER_FORT");
        if (allyCampSprite?.loaded) {
          const fwSprite = Math.max(36 * s, tileW * 0.92);
          ctx.drawImage(allyCampSprite.img, fp.x - fwSprite * 0.5, fp.y + 6 * s - fwSprite * 0.87, fwSprite, fwSprite);
        } else {
          ctx.fillStyle = "rgba(6, 78, 59, 0.42)";
          ctx.beginPath();
          ctx.ellipse(fp.x, fp.y + 4 * s, 14 * s, 7 * s, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#047857";
          ctx.beginPath();
          ctx.moveTo(fp.x, fp.y - 11 * s);
          ctx.lineTo(fp.x + 11 * s, fp.y + 2 * s);
          ctx.lineTo(fp.x, fp.y + 6 * s);
          ctx.lineTo(fp.x - 11 * s, fp.y + 2 * s);
          ctx.closePath();
          ctx.fill();
        }
        const fw = 76;
        ctx.fillStyle = "rgba(6, 78, 59, 0.9)";
        ctx.strokeStyle = "rgba(110, 231, 183, 0.78)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(fp.x - fw * 0.5, fp.y + 9 * s, fw, 14, 4);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#d1fae5";
        ctx.fillText(fcName, fp.x, fp.y + 9 * s + 7.5);
      }
      ctx.restore();
    }

    if (cam.zoomDistance >= 36) {
      const provinceLabels: ReadonlyArray<readonly [string, number, number, string]> = [
        ["사예 · 낙양", 512, 512, "rgba(253, 224, 71, 0.76)"],
        ["기주", 528, 489, "rgba(167, 243, 208, 0.68)"],
        ["예주", 528, 534, "rgba(167, 243, 208, 0.68)"],
        ["옹주", 487, 512, "rgba(167, 243, 208, 0.68)"],
        ["유주", 512, 466, "rgba(191, 219, 254, 0.64)"],
        ["청주", 553, 484, "rgba(191, 219, 254, 0.64)"],
        ["서주", 553, 539, "rgba(191, 219, 254, 0.64)"],
        ["양주", 512, 557, "rgba(191, 219, 254, 0.64)"],
        ["익주", 470, 539, "rgba(191, 219, 254, 0.64)"],
        ["량주", 470, 484, "rgba(191, 219, 254, 0.64)"],
      ];
      ctx.save();
      const wmFont = Math.max(13, Math.min(20, Math.round(cam.zoomDistance * 0.28)));
      ctx.font = `800 ${wmFont}px ui-serif, Georgia, serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (const [name, pgx, pgz, color] of provinceLabels) {
        const p = engine.projectTilePoint(pgx, pgz, 0.2);
        if (!p.visible || p.x < -80 || p.x > cssW + 80 || p.y < -40 || p.y > cssH + 40) continue;
        ctx.fillStyle = "rgba(0, 0, 0, 0.58)";
        ctx.fillText(name, p.x + 1.2, p.y - tileH * 0.9 + 1.2);
        ctx.fillStyle = color;
        ctx.fillText(name, p.x, p.y - tileH * 0.9);
      }
      ctx.restore();
    }
  }

  // Helper: project a tile polyline onto 60fps terrain surface with zero camera lag
  const projectPolyline = (pts: ReadonlyArray<readonly [number, number]>, yOffset: number): ScreenPt[] => {
    const out: ScreenPt[] = [];
    for (let i = 0; i < pts.length; i++) {
      const p = engine.projectTilePoint(pts[i][0], pts[i][1], yOffset);
      if (p.visible) out.push({ x: p.x, y: p.y });
    }
    return out;
  };

  // Cheonha-style crisp single-direction tactical arrow (1:46~1:58 benchmark):
  // Clean solid path avoiding obstacles + single sharp directional arrowhead at destination + subtle traveling glint
  const drawCheonhaSingleArrow = (
    screenPts: ReadonlyArray<ScreenPt>,
    coreColor: string,
    glowColor: string,
    isPreview: boolean
  ) => {
    if (screenPts.length < 2) return;
    const tip = screenPts[screenPts.length - 1];
    let prev = screenPts[screenPts.length - 2];
    for (let i = screenPts.length - 2; i >= 0; i--) {
      if (Math.hypot(tip.x - screenPts[i].x, tip.y - screenPts[i].y) >= 3) {
        prev = screenPts[i];
        break;
      }
    }
    const endAngle = Math.atan2(tip.y - prev.y, tip.x - prev.x);
    const headLen = isPreview ? 12 : 14;
    const headWing = isPreview ? 5.5 : 6.4;

    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    // 1) Dark ground shadow / outline for maximum readability over grass & mountains
    ctx.beginPath();
    ctx.moveTo(screenPts[0].x, screenPts[0].y);
    for (let i = 1; i < screenPts.length; i++) ctx.lineTo(screenPts[i].x, screenPts[i].y);
    ctx.strokeStyle = "rgba(9, 13, 22, 0.78)";
    ctx.lineWidth = isPreview ? 4.4 : 5.0;
    ctx.stroke();

    // 2) Crisp solid tactical line (or subtle long dash for preview)
    ctx.strokeStyle = coreColor;
    ctx.lineWidth = isPreview ? 2.2 : 2.6;
    if (isPreview) {
      ctx.setLineDash([12, 5]);
      ctx.lineDashOffset = -((nowMs * 0.03) % 17);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // 3) Subtle traveling light pulse moving along the path toward the single arrowhead
    let totalLen = 0;
    for (let i = 1; i < screenPts.length; i++) {
      totalLen += Math.hypot(screenPts[i].x - screenPts[i - 1].x, screenPts[i].y - screenPts[i - 1].y);
    }
    if (totalLen > 18) {
      const pulseDist = (nowMs * 0.09) % totalLen;
      let acc = 0;
      for (let i = 1; i < screenPts.length; i++) {
        const a = screenPts[i - 1];
        const b = screenPts[i];
        const seg = Math.hypot(b.x - a.x, b.y - a.y);
        if (acc + seg >= pulseDist && seg > 1e-3) {
          const t = (pulseDist - acc) / seg;
          const px = a.x + (b.x - a.x) * t;
          const py = a.y + (b.y - a.y) * t;
          ctx.fillStyle = glowColor;
          ctx.beginPath();
          ctx.arc(px, py, 3.0, 0, Math.PI * 2);
          ctx.fill();
          break;
        }
        acc += seg;
      }
    }

    // 4) Single crisp directional arrowhead at destination tip pointing strictly in travel direction
    ctx.save();
    ctx.translate(tip.x, tip.y);
    ctx.rotate(endAngle);
    ctx.beginPath();
    ctx.moveTo(2, 0);
    ctx.lineTo(-headLen, -headWing);
    ctx.lineTo(-headLen * 0.72, 0);
    ctx.lineTo(-headLen, headWing);
    ctx.closePath();
    ctx.fillStyle = coreColor;
    ctx.strokeStyle = "rgba(9, 13, 22, 0.9)";
    ctx.lineWidth = 1.4;
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    ctx.restore();
  };

  // Pass D1: 60fps Selected-Tile Obstacle-Avoiding A* Preview Arrow (ground-locked)
  const previewPath = options.previewPath;
  if (previewPath && previewPath.length >= 2) {
    const prevPts = projectPolyline(previewPath, 0.14);
    if (prevPts.length >= 2) {
      drawCheonhaSingleArrow(prevPts, "#38bdf8", "#e0f2fe", true);
    }
  }

  // Pass D2 & E: 60fps Ground-Locked March Arrows + Marching Squad Sprites (100% locked to WebGL2 frame)
  const marches = options.marches ?? [];
  if (marches.length > 0) {
    const baseSquadSize = Math.max(46, Math.min(114, Math.round(tileW * 1.1)));

    // First draw all single-direction tactical arrows underneath marching units
    for (const m of marches) {
      // 《삼국지: 천하결전》 화살표 컬러 체계: 내 출진(황금) · 패배 퇴각(적회색 점선) · 개선 귀환(에메랄드 점선) · 적 출진(진홍)
      const isDashedReturn = Boolean(m.isRetreating || m.isReturn);
      const mainColor = m.isRetreating
        ? "#f87171"
        : m.isReturn
          ? "#34d399"
          : m.isMine
            ? "#facc15"
            : "#ef4444";
      const glowColor = m.isRetreating
        ? "#fecaca"
        : m.isReturn
          ? "#a7f3d0"
          : m.isMine
            ? "#fef9c3"
            : "#fecaca";
      const tailColor = m.isRetreating
        ? "rgba(248, 113, 113, 0.22)"
        : m.isReturn
          ? "rgba(52, 211, 153, 0.22)"
          : m.isMine
            ? "rgba(250, 204, 21, 0.26)"
            : "rgba(239, 68, 68, 0.24)";

      // 1) Faint traveled tail behind unit
      if (m.traveledPath.length >= 2) {
        const tPts = projectPolyline(m.traveledPath, 0.1);
        if (tPts.length >= 2) {
          ctx.save();
          ctx.lineCap = "round";
          ctx.lineJoin = "round";
          ctx.beginPath();
          ctx.moveTo(tPts[0].x, tPts[0].y);
          for (let i = 1; i < tPts.length; i++) ctx.lineTo(tPts[i].x, tPts[i].y);
          ctx.strokeStyle = tailColor;
          ctx.lineWidth = 1.8;
          ctx.stroke();
          ctx.restore();
        }
      }

      // 2) Single-direction arrow from unit feet -> destination (dashed for retreat/return, solid for advance)
      if (m.remainingPath.length >= 2) {
        const rPts = projectPolyline(m.remainingPath, 0.14);
        if (rPts.length >= 2) {
          drawCheonhaSingleArrow(rPts, mainColor, glowColor, isDashedReturn);

          // Subtle target ring at destination
          const dest = rPts[rPts.length - 1];
          const pulse = 0.8 + 0.2 * Math.sin(nowMs * 0.008);
          ctx.save();
          ctx.beginPath();
          ctx.ellipse(dest.x, dest.y, 10.5 * pulse, 5.4 * pulse, 0, 0, Math.PI * 2);
          ctx.fillStyle = m.isRetreating
            ? "rgba(248, 113, 113, 0.16)"
            : m.isMine
              ? "rgba(250, 204, 21, 0.18)"
              : "rgba(239, 68, 68, 0.2)";
          ctx.fill();
          ctx.strokeStyle = mainColor;
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    // Next draw all marching squad sprites sorted back-to-front by screen Y
    const projectedUnits = marches
      .map((m) => {
        const unitP = engine.projectTilePoint(m.gx, m.gz, 0.14);
        const nextP = engine.projectTilePoint(m.nextGx, m.nextGz, 0.14);
        return { m, unitP, nextP };
      })
      .filter((u) => u.unitP.visible && u.unitP.x >= -margin && u.unitP.x <= cssW + margin && u.unitP.y >= -margin && u.unitP.y <= cssH + margin)
      .sort((a, b) => a.unitP.y - b.unitP.y);

    const troopToSpriteId = (
      t: "CAVALRY" | "SPEAR" | "SHIELD" | "ARCHER" | "SIEGE"
    ): SpriteAssetId =>
      t === "CAVALRY"
        ? "BANDIT_CAVALRY"
        : t === "ARCHER"
          ? "BANDIT_ARCHER"
          : t === "SPEAR"
            ? "SQUAD_SPEAR"
            : t === "SHIELD"
              ? "SQUAD_SHIELD"
              : "SQUAD_SIEGE";

    for (const { m, unitP, nextP } of projectedUnits) {
      const formationTroops =
        m.unitTroopTypes && m.unitTroopTypes.length > 0 ? m.unitTroopTypes : [m.troopType];
      const slots = computeMarchFormationSlots(
        unitP.x,
        unitP.y,
        nextP.visible ? nextP.x : unitP.x + 1,
        nextP.visible ? nextP.y : unitP.y,
        baseSquadSize,
        formationTroops
      );
      const facingLeft = nextP.visible ? nextP.x < unitP.x - 0.5 : false;

      ctx.save();
      // 1) Active clash ring when battling
      if (m.isBattling) {
        const clashPulse = 0.85 + 0.28 * Math.sin(nowMs * 0.02);
        ctx.strokeStyle = "rgba(251, 113, 133, 0.92)";
        ctx.fillStyle = "rgba(225, 29, 72, 0.22)";
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.ellipse(unitP.x, unitP.y, baseSquadSize * 0.56 * clashPulse, baseSquadSize * 0.26 * clashPulse, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // 2) Render each general's individual troop sprite in depth-sorted V-wedge formation
      if (m.isRetreating) {
        ctx.globalAlpha = 0.78;
      }
      for (const slot of slots) {
        const cached = spriteCache.get(troopToSpriteId(slot.troopType));
        const bobPx = m.isBattling
          ? Math.sin(nowMs * 0.042 + slot.phaseOffset) * 2.8
          : Math.abs(Math.sin(nowMs * 0.012 + slot.phaseOffset)) * -3.4;

        // Individual ground contact shadow
        ctx.fillStyle = "rgba(0, 0, 0, 0.44)";
        ctx.beginPath();
        ctx.ellipse(slot.x, slot.y, slot.sizePx * 0.34, slot.sizePx * 0.13, 0, 0, Math.PI * 2);
        ctx.fill();

        // Subtle command aura ring under Lead General (주장)
        if (slot.isLead && slots.length > 1) {
          ctx.strokeStyle = m.isRetreating
            ? "rgba(248, 113, 113, 0.82)"
            : m.isMine
              ? "rgba(253, 224, 71, 0.78)"
              : "rgba(251, 113, 133, 0.72)";
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.ellipse(slot.x, slot.y, slot.sizePx * 0.38, slot.sizePx * 0.16, 0, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Subtle animated dust puff behind marching feet
        if (!m.isBattling) {
          const dustPhase = (nowMs * 0.005 + slot.phaseOffset) % 1;
          const dustAlpha = (1 - dustPhase) * 0.26;
          const dustOffsetX = facingLeft ? slot.sizePx * 0.18 : -slot.sizePx * 0.18;
          ctx.fillStyle = `rgba(214, 198, 165, ${dustAlpha.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(slot.x + dustOffsetX * (1 + dustPhase), slot.y - 2 - dustPhase * 4, 2.2 + dustPhase * 3.2, 0, Math.PI * 2);
          ctx.fill();
        }

        if (cached?.loaded) {
          const drawY = slot.y + bobPx;
          if (facingLeft) {
            ctx.save();
            ctx.translate(slot.x, drawY);
            ctx.scale(-1, 1);
            ctx.drawImage(cached.img, -slot.sizePx * 0.5, -slot.sizePx * 0.78, slot.sizePx, slot.sizePx);
            ctx.restore();
          } else {
            ctx.drawImage(cached.img, slot.x - slot.sizePx * 0.5, drawY - slot.sizePx * 0.78, slot.sizePx, slot.sizePx);
          }
        }
      }
      ctx.globalAlpha = 1;

      // 3) Battle callout pill + Cheonha-style floating red casualty damage (-1,786) when battling
      if (m.isBattling) {
        const callout = m.skillCallout ? `⚔️ ${m.skillCallout}` : "⚔️ 교전 중!";
        ctx.font = "800 10.5px system-ui, -apple-system, sans-serif";
        const cw = ctx.measureText(callout).width + 14;
        const cy = unitP.y - baseSquadSize * 0.88;
        ctx.fillStyle = "rgba(136, 19, 55, 0.94)";
        ctx.strokeStyle = "rgba(253, 224, 71, 0.92)";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(unitP.x - cw * 0.5, cy - 10, cw, 20, 10);
        ctx.fill();
        ctx.stroke();
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = "#fef08a";
        ctx.fillText(callout, unitP.x, cy + 0.5);

        // Floating crimson casualty damage popup (-1,786 style) rising smoothly
        const dmgCycle = (nowMs % 1300) / 1300;
        const dmgSeed = Math.abs(m.id.charCodeAt(0) * 137 + Math.floor(nowMs / 1300) * 293) % 1400;
        const dmgVal = 680 + dmgSeed;
        const dmgY = cy - 16 - dmgCycle * 22;
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - dmgCycle * 0.9);
        ctx.font = "900 15px system-ui, -apple-system, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.lineWidth = 3.2;
        ctx.strokeStyle = "rgba(15, 5, 5, 0.95)";
        ctx.strokeText(`-${dmgVal.toLocaleString()}`, unitP.x, dmgY);
        ctx.fillStyle = "#ef4444";
        ctx.fillText(`-${dmgVal.toLocaleString()}`, unitP.x, dmgY);
        ctx.restore();
      }

      // 4) Compact unit HUD nameplate + 3-class icon trio + progress bar right below formation
      const classIcons = formatTroopFormationIcons(formationTroops);
      const label = m.isRetreating
        ? `↩ 중상 퇴각 · ${m.commanderName} · ${m.remainingSeconds}s`
        : `${m.isBattling ? "⚔️" : classIcons} ${m.commanderName} · ${m.remainingSeconds}s`;
      ctx.font = "700 10px system-ui, -apple-system, sans-serif";
      const tw = ctx.measureText(label).width;
      const boxW = Math.max(82, tw + 14);
      const boxH = 23;
      const bx = unitP.x - boxW * 0.5;
      const by = unitP.y + Math.round(baseSquadSize * 0.22);
      ctx.fillStyle = m.isBattling || m.isRetreating ? "rgba(76, 5, 25, 0.92)" : "rgba(12, 10, 9, 0.90)";
      ctx.strokeStyle = m.isBattling || m.isRetreating
        ? "rgba(251, 113, 133, 0.92)"
        : m.isMine
          ? "rgba(251, 191, 36, 0.9)"
          : "rgba(244, 63, 94, 0.85)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(bx, by, boxW, boxH, 7);
      ctx.fill();
      ctx.stroke();

      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = m.isMine ? "#fef3c7" : "#fecdd3";
      ctx.fillText(label, unitP.x, by + 9.5);

      // Progress bar inside nameplate
      const barW = boxW - 14;
      const barX = unitP.x - barW * 0.5;
      const barY = by + 17.5;
      ctx.fillStyle = "rgba(41, 37, 36, 0.95)";
      ctx.fillRect(barX, barY, barW, 3);
      ctx.fillStyle = m.isMine ? "#fbbf24" : "#fb7185";
      ctx.fillRect(barX, barY, barW * Math.max(0, Math.min(1, m.progress)), 3);
      ctx.restore();
    }
  }
}
