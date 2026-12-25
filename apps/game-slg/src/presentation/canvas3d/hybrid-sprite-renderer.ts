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
  getHybridFootprintSize,
  sampleHybridResourceAtTile,
  type HybridFootprintAnchor,
  type HybridResourceKind,
} from "./hybrid-sprite-policy";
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

export interface HybridSpriteRenderOptions {
  readonly biome: SeasonBiomeConfig;
  readonly playerCastles: ReadonlyArray<HybridPlayerCastleInput>;
  readonly gates: ReadonlyArray<HybridGateInput>;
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
  | "IRON";

const SPRITE_URLS: Record<SpriteAssetId, string> = {
  CAPITAL: MUSE_SQUARE_ASSETS.cityLuoyang,
  FORTRESS: MUSE_SQUARE_ASSETS.cityStandard,
  BUFF_FORTRESS: MUSE_SQUARE_ASSETS.cityBuff,
  PLAYER_CASTLE: MUSE_SQUARE_ASSETS.mainCastle,
  GATE: MUSE_SQUARE_ASSETS.chokepointFortress2x2,
  BRIDGE: MUSE_SQUARE_ASSETS.bridge,
  GRAIN: MUSE_SQUARE_ASSETS.farm,
  TIMBER: MUSE_SQUARE_ASSETS.resourceWood,
  STONE: MUSE_SQUARE_ASSETS.resourceStone,
  IRON: MUSE_SQUARE_ASSETS.resourceIron,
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

interface DrawItem {
  readonly sortY: number;
  readonly x: number;
  readonly y: number;
  readonly widthPx: number;
  readonly heightPx: number;
  readonly assetId: SpriteAssetId;
  readonly levelBadge?: number;
  readonly titleBadge?: string;
  readonly highlightMine?: boolean;
}

const RESOURCE_BADGE_BG: Record<HybridResourceKind, string> = {
  GRAIN: "rgba(180, 128, 22, 0.90)",
  TIMBER: "rgba(22, 118, 62, 0.90)",
  STONE: "rgba(92, 98, 110, 0.90)",
  IRON: "rgba(56, 86, 138, 0.90)",
};

const EMPTY_OWNERS = new Map<number, AllianceOwner>();

export function renderHybridSpriteLayer(
  canvas: HTMLCanvasElement,
  engine: WebGL2TerrainEngine,
  options: HybridSpriteRenderOptions
): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const rect = canvas.getBoundingClientRect();
  const cssW = Math.floor(rect.width);
  const cssH = Math.floor(rect.height);
  if (cssW <= 0 || cssH <= 0) return;

  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  const targetW = Math.max(1, Math.floor(cssW * dpr));
  const targetH = Math.max(1, Math.floor(cssH * dpr));
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);

  const cam = engine.getCameraState();
  if (cam.zoomStage >= 6) return;

  const showResources = cam.zoomDistance <= 58;
  const { biome, playerCastles, gates } = options;

  // Measure live projected 1-tile pixel span around camera center for exact footprint scaling
  const pCenter = engine.projectTilePoint(cam.cameraGx, cam.cameraGz, 0.0);
  const pEast = engine.projectTilePoint(
    Math.min(CONTINENT_GRID_COUNT - 1, cam.cameraGx + 1),
    cam.cameraGz,
    0.0
  );
  const pSouth = engine.projectTilePoint(
    cam.cameraGx,
    Math.min(CONTINENT_GRID_COUNT - 1, cam.cameraGz + 1),
    0.0
  );
  const rawTileSpan = Math.max(
    18,
    Math.min(
      140,
      Math.hypot(pEast.x - pCenter.x, pEast.y - pCenter.y) +
        Math.hypot(pSouth.x - pCenter.x, pSouth.y - pCenter.y)
    ) * 0.68
  );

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

  const drawItems: DrawItem[] = [];
  const margin = 120;

  // 1) Landmarks (5x5 Capitals, 3x3 Fortresses, 2x2 Bridges)
  for (const lm of CONTINENT_LANDMARKS) {
    if (Math.abs(lm.gx - cam.cameraGx) > 48 || Math.abs(lm.gz - cam.cameraGz) > 48) continue;
    const p = engine.projectTilePoint(lm.gx, lm.gz, 0.05);
    if (!p.visible || p.x < -margin || p.x > cssW + margin || p.y < -margin || p.y > cssH + margin) {
      continue;
    }
    const kind = lm.kind === "CAPITAL" ? "CAPITAL" : lm.kind === "BRIDGE" ? "BRIDGE" : "FORTRESS";
    const footprint = getHybridFootprintSize(kind);
    const widthPx = rawTileSpan * footprint * (kind === "CAPITAL" ? 0.92 : 0.96);
    drawItems.push({
      sortY: p.y + footprint * 4,
      x: p.x,
      y: p.y,
      widthPx,
      heightPx: widthPx,
      assetId:
        lm.kind === "CAPITAL"
          ? "CAPITAL"
          : lm.kind === "BRIDGE"
            ? "BRIDGE"
            : lm.id.includes("mid")
              ? "BUFF_FORTRESS"
              : "FORTRESS",
    });
  }

  // 2) Season Gates (2x2 Chokepoint Fortresses)
  for (const gate of gates) {
    if (Math.abs(gate.gx - cam.cameraGx) > 44 || Math.abs(gate.gz - cam.cameraGz) > 44) continue;
    const p = engine.projectTilePoint(gate.gx + 0.5, gate.gz + 0.5, 0.05);
    if (!p.visible || p.x < -margin || p.x > cssW + margin || p.y < -margin || p.y > cssH + margin) {
      continue;
    }
    const widthPx = rawTileSpan * 2.05;
    drawItems.push({
      sortY: p.y + 6,
      x: p.x,
      y: p.y,
      widthPx,
      heightPx: widthPx,
      assetId: "GATE",
    });
  }

  // 3) Player & AI Main Castles (2x2 footprint centered at gx+0.5, gz+0.5)
  for (const pc of playerCastles) {
    if (Math.abs(pc.gx - cam.cameraGx) > 44 || Math.abs(pc.gz - cam.cameraGz) > 44) continue;
    const p = engine.projectTilePoint(pc.gx + 0.5, pc.gz + 0.5, 0.05);
    if (!p.visible || p.x < -margin || p.x > cssW + margin || p.y < -margin || p.y > cssH + margin) {
      continue;
    }
    const widthPx = rawTileSpan * 2.15;
    drawItems.push({
      sortY: p.y + 8,
      x: p.x,
      y: p.y,
      widthPx,
      heightPx: widthPx,
      assetId: "PLAYER_CASTLE",
      titleBadge: pc.isMine ? "내 주성" : pc.nickname,
      highlightMine: pc.isMine,
    });
  }

  // 4) Deterministic 1x1 Resource Tiles (masked under all 5x5 / 3x3 / 2x2 structures!)
  if (showResources) {
    const scanRadius = Math.min(20, Math.max(10, Math.ceil(cam.zoomDistance * 0.42)));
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

        const p = engine.projectTilePoint(gx, gz, 0.02);
        if (!p.visible || p.x < -48 || p.x > cssW + 48 || p.y < -48 || p.y > cssH + 48) {
          continue;
        }
        const widthPx = rawTileSpan * 1.05;
        drawItems.push({
          sortY: p.y,
          x: p.x,
          y: p.y,
          widthPx,
          heightPx: widthPx,
          assetId: res.kind,
          levelBadge: res.level,
        });
      }
    }
  }

  // Depth-sort back-to-front by screen Y
  drawItems.sort((a, b) => a.sortY - b.sortY);

  for (const item of drawItems) {
    const cached = spriteCache.get(item.assetId);
    if (!cached || !cached.loaded) continue;

    // Resource visual lushness scaling by level (Lv.1-3 compact / Lv.4-6 lush twin / Lv.7-10 abundant triple + aura)
    if (item.levelBadge !== undefined) {
      const lv = item.levelBadge;
      const richnessScale = lv >= 7 ? 1.14 : lv >= 4 ? 1.02 : 0.88;
      const w = item.widthPx * richnessScale;
      const h = item.heightPx * richnessScale;

      if (lv >= 7) {
        const glowR = w * 0.44;
        const grad = ctx.createRadialGradient(
          item.x,
          item.y - h * 0.12,
          glowR * 0.1,
          item.x,
          item.y - h * 0.12,
          glowR
        );
        grad.addColorStop(0, "rgba(251, 191, 36, 0.34)");
        grad.addColorStop(1, "rgba(251, 191, 36, 0.0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(item.x, item.y - h * 0.12, glowR, 0, Math.PI * 2);
        ctx.fill();

        const subW = w * 0.62;
        const subH = h * 0.62;
        ctx.drawImage(
          cached.img,
          item.x - w * 0.24 - subW * MUSE_PROP_ANCHOR_X,
          item.y - h * 0.11 - subH * MUSE_PROP_ANCHOR_Y,
          subW,
          subH
        );
        ctx.drawImage(
          cached.img,
          item.x + w * 0.24 - subW * MUSE_PROP_ANCHOR_X,
          item.y - h * 0.09 - subH * MUSE_PROP_ANCHOR_Y,
          subW,
          subH
        );
      } else if (lv >= 4) {
        const subW = w * 0.64;
        const subH = h * 0.64;
        ctx.drawImage(
          cached.img,
          item.x - w * 0.19 - subW * MUSE_PROP_ANCHOR_X,
          item.y - h * 0.08 - subH * MUSE_PROP_ANCHOR_Y,
          subW,
          subH
        );
      }

      const drawX = item.x - w * MUSE_PROP_ANCHOR_X;
      const drawY = item.y - h * MUSE_PROP_ANCHOR_Y;
      ctx.drawImage(cached.img, drawX, drawY, w, h);

      if (rawTileSpan >= 28) {
        const kind = item.assetId as HybridResourceKind;
        const badgeR = Math.max(7, Math.min(10.5, rawTileSpan * (lv >= 7 ? 0.175 : 0.155)));
        const bx = item.x;
        const by = item.y + Math.max(2, rawTileSpan * 0.06);
        ctx.beginPath();
        ctx.arc(bx, by, badgeR, 0, Math.PI * 2);
        ctx.fillStyle = RESOURCE_BADGE_BG[kind];
        ctx.fill();
        ctx.lineWidth = lv >= 7 ? 1.8 : 1.2;
        ctx.strokeStyle = lv >= 7 ? "rgba(253, 224, 71, 0.98)" : "rgba(255, 245, 210, 0.82)";
        ctx.stroke();

        ctx.font = `700 ${Math.round(badgeR * 1.15)}px ui-serif, Georgia, serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = lv >= 7 ? "#fef08a" : "#fffbeb";
        ctx.fillText(String(lv), bx, by + 0.5);
      }
      continue;
    }

    const drawX = item.x - item.widthPx * MUSE_PROP_ANCHOR_X;
    const drawY = item.y - item.heightPx * MUSE_PROP_ANCHOR_Y;
    ctx.drawImage(cached.img, drawX, drawY, item.widthPx, item.heightPx);

    if (item.titleBadge) {
      ctx.font = "700 11px system-ui, -apple-system, sans-serif";
      const textW = ctx.measureText(item.titleBadge).width;
      const padX = 7;
      const boxW = textW + padX * 2;
      const boxH = 18;
      const bx = item.x - boxW * 0.5;
      const by = item.y + 6;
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
}
