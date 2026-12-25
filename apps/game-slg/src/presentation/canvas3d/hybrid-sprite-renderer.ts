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

export interface HybridMarchRenderInput {
  readonly id: string;
  readonly isMine: boolean;
  readonly commanderName: string;
  readonly troopType: "CAVALRY" | "SPEAR" | "SHIELD" | "ARCHER" | "SIEGE";
  readonly gx: number;
  readonly gz: number;
  readonly nextGx: number;
  readonly nextGz: number;
  readonly traveledPath: ReadonlyArray<readonly [number, number]>;
  readonly remainingPath: ReadonlyArray<readonly [number, number]>;
  readonly progress: number;
  readonly isBattling: boolean;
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
  | "BANDIT_ARCHER"
  | "ARROW_TOWER"
  | "CHEVAUX"
  | "KEYPOINT_FORT"
  | "PLAYER_FORT";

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
  ARROW_TOWER: "/assets/muse-square/beacon.png",
  CHEVAUX: "/assets/muse-square/wall.png",
  KEYPOINT_FORT: "/assets/muse-square/chokepoint-fortress-2x2.png",
  PLAYER_FORT: "/assets/muse-square/camp-tile.png",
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

      // 3) Structure Visual: 전용 2.5D 아이소메트릭 PNG 스프라이트 렌더링 (촛불 도형 완전 제거)
      const spriteKey: SpriteAssetId =
        st.kind === "KEYPOINT"
          ? "KEYPOINT_FORT"
          : st.kind === "ARROW_TOWER"
            ? "ARROW_TOWER"
            : st.kind === "CHEVAUX"
              ? "CHEVAUX"
              : "PLAYER_FORT";
      const cached = spriteCache.get(spriteKey);
      const widthScale =
        st.kind === "KEYPOINT"
          ? 1.24
          : st.kind === "ARROW_TOWER"
            ? 1.05
            : st.kind === "CHEVAUX"
              ? 0.96
              : 1.08;
      const w = tileW * widthScale;
      if (cached?.loaded) {
        ctx.drawImage(cached.img, cx - w * 0.5, groundY - w * 0.78, w, w);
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

  // Pass A1.8: 《삼국지: 천하결전》 S1 10주 3중 동심원 경계선 & 주명 워터마크 (60fps 지형 밀착)
  const nowMs = options.nowMs ?? Date.now();
  if (cam.zoomDistance >= 24 && cam.zoomDistance <= 128) {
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

    if (cam.zoomDistance >= 42) {
      const provinceLabels: ReadonlyArray<readonly [string, number, number, string]> = [
        ["사예 · 낙양", 512, 512, "rgba(253, 224, 71, 0.72)"],
        ["기주", 528, 489, "rgba(167, 243, 208, 0.62)"],
        ["예주", 528, 534, "rgba(167, 243, 208, 0.62)"],
        ["옹주", 487, 512, "rgba(167, 243, 208, 0.62)"],
        ["유주", 512, 466, "rgba(191, 219, 254, 0.58)"],
        ["청주", 553, 484, "rgba(191, 219, 254, 0.58)"],
        ["서주", 553, 539, "rgba(191, 219, 254, 0.58)"],
        ["양주", 512, 557, "rgba(191, 219, 254, 0.58)"],
        ["익주", 470, 539, "rgba(191, 219, 254, 0.58)"],
        ["량주", 470, 484, "rgba(191, 219, 254, 0.58)"],
      ];
      ctx.save();
      const wmFont = Math.max(13, Math.min(22, Math.round(cam.zoomDistance * 0.24)));
      ctx.font = `800 ${wmFont}px ui-serif, Georgia, serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (const [name, pgx, pgz, color] of provinceLabels) {
        const p = engine.projectTilePoint(pgx, pgz, 0.2);
        if (!p.visible || p.x < -80 || p.x > cssW + 80 || p.y < -40 || p.y > cssH + 40) continue;
        ctx.fillStyle = "rgba(0, 0, 0, 0.55)";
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

  // Helper: draw flowing directional chevrons along a screen-space polyline
  const drawFlowingChevrons = (
    screenPts: ReadonlyArray<ScreenPt>,
    color: string,
    spacingPx: number,
    phasePx: number
  ) => {
    if (screenPts.length < 2) return;
    ctx.save();
    ctx.fillStyle = color;
    ctx.strokeStyle = "rgba(15, 23, 42, 0.85)";
    ctx.lineWidth = 1.4;
    let accum = 0;
    let nextMark = phasePx % spacingPx;
    for (let i = 1; i < screenPts.length; i++) {
      const a = screenPts[i - 1];
      const b = screenPts[i];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy);
      if (len < 1e-3) continue;
      const angle = Math.atan2(dy, dx);
      while (nextMark <= accum + len) {
        const t = (nextMark - accum) / len;
        const mx = a.x + dx * t;
        const my = a.y + dy * t;
        ctx.save();
        ctx.translate(mx, my);
        ctx.rotate(angle);
        ctx.beginPath();
        ctx.moveTo(5.5, 0);
        ctx.lineTo(-3.5, -3.6);
        ctx.lineTo(-1.6, 0);
        ctx.lineTo(-3.5, 3.6);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
        nextMark += spacingPx;
      }
      accum += len;
    }
    ctx.restore();
  };

  // Pass D1: 60fps Selected-Tile A* Preview Path (ground-hugging, zero lag)
  const previewPath = options.previewPath;
  if (previewPath && previewPath.length >= 2) {
    const prevPts = projectPolyline(previewPath, 0.14);
    if (prevPts.length >= 2) {
      ctx.save();
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(prevPts[0].x, prevPts[0].y);
      for (let i = 1; i < prevPts.length; i++) ctx.lineTo(prevPts[i].x, prevPts[i].y);
      ctx.strokeStyle = "rgba(15, 23, 42, 0.72)";
      ctx.lineWidth = 5.5;
      ctx.stroke();
      ctx.setLineDash([8, 6]);
      ctx.lineDashOffset = -((nowMs * 0.032) % 14);
      ctx.strokeStyle = "rgba(56, 189, 248, 0.94)";
      ctx.lineWidth = 2.6;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      drawFlowingChevrons(prevPts, "#7dd3fc", 34, (nowMs * 0.042) % 34);
    }
  }

  // Pass D2 & E: 60fps Ground-Locked March Trails + Marching Squad Sprites (100% locked to WebGL2 frame)
  const marches = options.marches ?? [];
  if (marches.length > 0) {
    const baseSquadSize = Math.max(46, Math.min(114, Math.round(tileW * 1.1)));

    // First draw all march trails underneath all marching units
    for (const m of marches) {
      const mainColor = m.isMine ? "#fbbf24" : "#fb7185";
      const chevronColor = m.isMine ? "#fef08a" : "#fecdd3";
      const tailColor = m.isMine ? "rgba(251, 191, 36, 0.28)" : "rgba(244, 63, 94, 0.28)";

      // 1) Faint traveled trail behind unit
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
          ctx.lineWidth = 2.2;
          ctx.setLineDash([4, 5]);
          ctx.stroke();
          ctx.restore();
        }
      }

      // 2) Bright active remaining path starting right at unit feet -> destination
      if (m.remainingPath.length >= 2) {
        const rPts = projectPolyline(m.remainingPath, 0.14);
        if (rPts.length >= 2) {
          ctx.save();
          ctx.lineCap = "round";
          ctx.lineJoin = "round";
          ctx.beginPath();
          ctx.moveTo(rPts[0].x, rPts[0].y);
          for (let i = 1; i < rPts.length; i++) ctx.lineTo(rPts[i].x, rPts[i].y);
          ctx.strokeStyle = "rgba(15, 23, 42, 0.78)";
          ctx.lineWidth = 6.2;
          ctx.stroke();
          ctx.strokeStyle = mainColor;
          ctx.lineWidth = 3.0;
          ctx.setLineDash([10, 5]);
          ctx.lineDashOffset = -((nowMs * 0.045) % 15);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();

          drawFlowingChevrons(rPts, chevronColor, 30, (nowMs * 0.055) % 30);

          // Destination ground target pulse ring
          const dest = rPts[rPts.length - 1];
          const pulse = 0.75 + 0.25 * Math.sin(nowMs * 0.008);
          ctx.save();
          ctx.beginPath();
          ctx.ellipse(dest.x, dest.y, 12 * pulse, 6.2 * pulse, 0, 0, Math.PI * 2);
          ctx.fillStyle = m.isMine ? "rgba(251, 191, 36, 0.22)" : "rgba(244, 63, 94, 0.24)";
          ctx.fill();
          ctx.strokeStyle = mainColor;
          ctx.lineWidth = 1.8;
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

    for (const { m, unitP, nextP } of projectedUnits) {
      const assetId: SpriteAssetId =
        m.troopType === "CAVALRY"
          ? "BANDIT_CAVALRY"
          : m.troopType === "ARCHER"
            ? "BANDIT_ARCHER"
            : "BANDIT_INFANTRY";
      const cached = spriteCache.get(assetId);
      const facingLeft = nextP.visible ? nextP.x < unitP.x - 0.5 : false;
      const bobPx = m.isBattling
        ? Math.sin(nowMs * 0.042) * 3.2
        : Math.abs(Math.sin(nowMs * 0.012)) * -3.8;

      ctx.save();
      // 1) Ground contact shadow right on the polyline anchor
      ctx.fillStyle = "rgba(0, 0, 0, 0.48)";
      ctx.beginPath();
      ctx.ellipse(unitP.x, unitP.y, baseSquadSize * 0.34, baseSquadSize * 0.13, 0, 0, Math.PI * 2);
      ctx.fill();

      // 2) Active clash ring when battling
      if (m.isBattling) {
        const clashPulse = 0.85 + 0.28 * Math.sin(nowMs * 0.02);
        ctx.strokeStyle = "rgba(251, 113, 133, 0.92)";
        ctx.fillStyle = "rgba(225, 29, 72, 0.22)";
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.ellipse(unitP.x, unitP.y, baseSquadSize * 0.48 * clashPulse, baseSquadSize * 0.22 * clashPulse, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // 3) Squad sprite anchored cleanly by feet onto unitP
      if (cached?.loaded) {
        const drawY = unitP.y + bobPx;
        if (facingLeft) {
          ctx.save();
          ctx.translate(unitP.x, drawY);
          ctx.scale(-1, 1);
          ctx.drawImage(cached.img, -baseSquadSize * 0.5, -baseSquadSize * 0.78, baseSquadSize, baseSquadSize);
          ctx.restore();
        } else {
          ctx.drawImage(cached.img, unitP.x - baseSquadSize * 0.5, drawY - baseSquadSize * 0.78, baseSquadSize, baseSquadSize);
        }
      }

      // 4) Battle callout pill above unit when battling
      if (m.isBattling) {
        const callout = m.skillCallout ? `⚔️ ${m.skillCallout}` : "⚔️ 교전 중!";
        ctx.font = "800 10.5px system-ui, -apple-system, sans-serif";
        const cw = ctx.measureText(callout).width + 14;
        const cy = unitP.y - baseSquadSize * 0.86;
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
      }

      // 5) Compact unit HUD nameplate + progress bar right below feet
      const label = `${m.isBattling ? "⚔️" : m.isMine ? "🚩" : "🔥"} ${m.commanderName} · ${m.remainingSeconds}s`;
      ctx.font = "700 10.5px system-ui, -apple-system, sans-serif";
      const tw = ctx.measureText(label).width;
      const boxW = Math.max(76, tw + 14);
      const boxH = 24;
      const bx = unitP.x - boxW * 0.5;
      const by = unitP.y + 6;
      ctx.fillStyle = m.isBattling ? "rgba(76, 5, 25, 0.92)" : "rgba(12, 10, 9, 0.90)";
      ctx.strokeStyle = m.isBattling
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
