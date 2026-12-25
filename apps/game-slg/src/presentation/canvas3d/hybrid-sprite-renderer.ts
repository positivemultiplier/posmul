import {
  MUSE_PROP_ANCHOR_X,
  MUSE_PROP_ANCHOR_Y,
  MUSE_SQUARE_ASSETS,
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
import type { TacticalStructureEntity } from "@/domain/services/battlefield-structures";
import type { WebGL2TerrainEngine } from "./webgl2-terrain-engine";

export interface HybridPlayerCastleInput {
  readonly id: string;
  readonly nickname: string;
  readonly isMine: boolean;
  readonly gx: number;
  readonly gz: number;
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

export interface HybridSpriteRenderOptions {
  readonly biome: SeasonBiomeConfig;
  readonly playerCastles: ReadonlyArray<HybridPlayerCastleInput>;
  readonly gates: ReadonlyArray<HybridGateInput>;
  readonly ownedTiles?: ReadonlyArray<HybridOwnedTileInput>;
  readonly banditCamps?: ReadonlyArray<HybridBanditCampInput>;
  readonly tacticalStructures?: ReadonlyArray<TacticalStructureEntity>;
  readonly showResourceLevels?: boolean;
  readonly showSupplyRange?: boolean;
  readonly filterKinds?: ReadonlyArray<HybridResourceKind>;
  readonly filterLevels?: ReadonlyArray<number>;
  readonly highlightedTile?: { readonly gx: number; readonly gz: number } | null;
}

type SpriteAssetId =
  | "CAPITAL"
  | "FORTRESS"
  | "BUFF_FORTRESS"
  | "PLAYER_CASTLE"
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
  | "BANDIT_ARCHER";

const SPRITE_URLS: Record<SpriteAssetId, string> = {
  CAPITAL: "/assets/hybrid-25d/imperial-capital.png",
  FORTRESS: "/assets/hybrid-25d/main-castle.png",
  BUFF_FORTRESS: "/assets/hybrid-25d/imperial-capital.png",
  PLAYER_CASTLE: "/assets/hybrid-25d/main-castle.png",
  GATE: "/assets/hybrid-25d/season-gate.png",
  BRIDGE: MUSE_SQUARE_ASSETS.bridge,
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
  readonly footprintQuad?: FootprintQuad;
}

const EMPTY_OWNERS = new Map<number, AllianceOwner>();

/**
 * Projects the exact 4 outer isometric corners of a multi-tile footprint directly
 * onto the WebGL2 terrain grid so structures kiss the tile borders with 0px drift.
 */
function projectFootprintQuad(
  engine: WebGL2TerrainEngine,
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
  engine: WebGL2TerrainEngine,
  options: HybridSpriteRenderOptions
): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const metrics = engine.getIsometricTileMetrics();
  const rect = canvas.getBoundingClientRect();
  const cssW = metrics.cssW > 0 ? metrics.cssW : Math.floor(rect.width);
  const cssH = metrics.cssH > 0 ? metrics.cssH : Math.floor(rect.height);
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

  const showResources = cam.zoomDistance <= 58;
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
    if (Math.abs(lm.gx - cam.cameraGx) > 48 || Math.abs(lm.gz - cam.cameraGz) > 48) continue;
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

    const widthPx = footprintW * (isCapital ? 1.08 : isBridge ? 1.04 : 1.08);
    drawItems.push({
      sortY: quad.south.y,
      x: centerX,
      groundY: quad.south.y,
      tileCenterY: (quad.north.y + quad.south.y) * 0.5,
      widthPx,
      heightPx: widthPx,
      anchorY: 0.855,
      assetId: isCapital ? "CAPITAL" : isBridge ? "BRIDGE" : isBuff ? "BUFF_FORTRESS" : "FORTRESS",
      footprintQuad: quad,
    });
  }

  // 2) Season Gates (2x2 Chokepoint Fortresses occupying [gx..gx+1]x[gz..gz+1])
  for (const gate of gates) {
    if (Math.abs(gate.gx - cam.cameraGx) > 44 || Math.abs(gate.gz - cam.cameraGz) > 44) continue;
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
    const widthPx = footprintW * 1.08;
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
    if (Math.abs(pc.gx - cam.cameraGx) > 44 || Math.abs(pc.gz - cam.cameraGz) > 44) continue;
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
    const widthPx = footprintW * 1.12;
    drawItems.push({
      sortY: quad.south.y,
      x: centerX,
      groundY: quad.south.y,
      tileCenterY: (quad.north.y + quad.south.y) * 0.5,
      widthPx,
      heightPx: widthPx,
      anchorY: 0.855,
      assetId: "PLAYER_CASTLE",
      titleBadge: pc.isMine ? "내 주성" : pc.nickname,
      highlightMine: pc.isMine,
      footprintQuad: quad,
    });
  }

  // 4) Deterministic 1x1 Resource Tiles (Full 12-asset 4x3 tier set + filtered level number display)
  if (showResources) {
    const scanRadius = Math.min(36, Math.max(16, Math.ceil(cam.zoomDistance * 0.78)));
    const minGx = Math.max(0, cam.cameraGx - scanRadius);
    const maxGx = Math.min(CONTINENT_GRID_COUNT - 1, cam.cameraGx + scanRadius);
    const minGz = Math.max(0, cam.cameraGz - scanRadius);
    const maxGz = Math.min(CONTINENT_GRID_COUNT - 1, cam.cameraGz + scanRadius);

    for (let gz = minGz; gz <= maxGz; gz++) {
      for (let gx = minGx; gx <= maxGx; gx++) {
        const tile = getTileInfo(gx, gz, biome, EMPTY_OWNERS);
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
  if (ownedTiles.length > 0 && showResources) {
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

  // Pass B: Depth-sorted sprites back-to-front by ground contact Y
  drawItems.sort((a, b) => a.sortY - b.sortY);

  for (const item of drawItems) {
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

    if (item.titleBadge) {
      ctx.font = "700 11px system-ui, -apple-system, sans-serif";
      const textW = ctx.measureText(item.titleBadge).width;
      const padX = 7;
      const boxW = textW + padX * 2;
      const boxH = 18;
      const bx = item.x - boxW * 0.5;
      const by = item.groundY + 5;
      ctx.fillStyle = item.highlightMine ? "rgba(180, 120, 16, 0.92)" : "rgba(15, 23, 42, 0.86)";
      ctx.strokeStyle = item.highlightMine ? "rgba(253, 224, 71, 0.95)" : "rgba(148, 163, 184, 0.7)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(bx, by, boxW, boxH, 9);
      ctx.fill();
      ctx.stroke();

      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#fef9c3";
      ctx.fillText(item.titleBadge, item.x, by + boxH * 0.5 + 0.5);
    }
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
      // 1) Range / Supply Aura Ring
      if (st.kind === "ARROW_TOWER" && st.rangeTiles > 0) {
        const rx = tileW * (st.rangeTiles + 0.35);
        const ry = tileH * (st.rangeTiles + 0.35);
        ctx.setLineDash([5, 4]);
        ctx.strokeStyle = "rgba(248, 113, 113, 0.65)";
        ctx.fillStyle = "rgba(225, 29, 72, 0.08)";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.setLineDash([]);
      } else if (isMine && st.supplyRadius > 0 && showSupplyRange) {
        const rx = tileW * (st.supplyRadius + 0.2);
        const ry = tileH * (st.supplyRadius + 0.2);
        ctx.setLineDash([6, 5]);
        ctx.strokeStyle = "rgba(56, 189, 248, 0.55)";
        ctx.fillStyle = "rgba(14, 165, 233, 0.05)";
        ctx.lineWidth = 1.5;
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

      // 3) Structure Visual (Sprite for Keypoint/Fort, Crisp Isometric Canvas for Arrow Tower / Chevaux)
      if (st.kind === "KEYPOINT" || st.kind === "PLAYER_FORT") {
        const cached = spriteCache.get(st.kind === "KEYPOINT" ? "GATE" : "PLAYER_CASTLE");
        const w = tileW * (st.kind === "KEYPOINT" ? 1.18 : 1.05);
        if (cached?.loaded) {
          ctx.drawImage(cached.img, cx - w * 0.5, groundY - w * 0.8, w, w);
        }
      } else if (st.kind === "ARROW_TOWER") {
        const h = Math.max(24, tileW * 0.72);
        const bw = Math.max(10, tileW * 0.24);
        // Wooden tower legs & platform
        ctx.fillStyle = "#78350f";
        ctx.strokeStyle = "#fde68a";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(cx - bw * 0.7, cy + 2);
        ctx.lineTo(cx - bw * 0.45, cy - h * 0.72);
        ctx.lineTo(cx + bw * 0.45, cy - h * 0.72);
        ctx.lineTo(cx + bw * 0.7, cy + 2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Watchtower roof
        ctx.fillStyle = "#991b1b";
        ctx.beginPath();
        ctx.moveTo(cx, cy - h);
        ctx.lineTo(cx + bw * 0.85, cy - h * 0.68);
        ctx.lineTo(cx - bw * 0.85, cy - h * 0.68);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        // CHEVAUX (거마 목책 바리케이드)
        const rw = Math.max(14, tileW * 0.34);
        ctx.strokeStyle = "#d97706";
        ctx.lineWidth = 3;
        ctx.lineCap = "round";
        for (const ox of [-rw * 0.5, 0, rw * 0.5]) {
          ctx.beginPath();
          ctx.moveTo(cx + ox - 6, cy + 4);
          ctx.lineTo(cx + ox + 6, cy - 10);
          ctx.moveTo(cx + ox + 6, cy + 4);
          ctx.lineTo(cx + ox - 6, cy - 10);
          ctx.stroke();
        }
        ctx.strokeStyle = "#fef3c7";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx - rw * 0.85, cy - 3);
        ctx.lineTo(cx + rw * 0.85, cy - 3);
        ctx.stroke();
      }

      // 4) Ground-locked Label Pill
      const icon =
        st.kind === "KEYPOINT"
          ? "🏯"
          : st.kind === "ARROW_TOWER"
            ? "🏹"
            : st.kind === "CHEVAUX"
              ? "🚧"
              : "⛺";
      const label = `${icon} ${st.name}${isMine ? " · 아군" : ""}`;
      ctx.font = "700 10.5px system-ui, -apple-system, sans-serif";
      const textW = ctx.measureText(label).width;
      const boxW = textW + 12;
      const boxH = 17;
      const bx = cx - boxW * 0.5;
      const by = groundY + 3;
      ctx.fillStyle = isMine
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
}
