import type {
  CityEntity,
  HexTileEntity,
  MarchEntity,
  PlayerEntity,
  TerrainType,
} from "@/domain/entities/game-models";
import { HEX_DIRECTIONS, HexCoord } from "@/domain/value-objects/hex-coord";
import type { TileSpriteAtlas } from "../assets/tile-sprites";
import {
  drawDifferentiatedCity,
  drawDifferentiatedHomeCastle,
  drawWorldOverlays,
} from "./hex-overlays";
import { MAP_ISO_Y } from "./map-projection";

export interface CameraState {
  readonly x: number;
  readonly y: number;
  readonly zoom: number;
}

export interface RenderHexMapParams {
  readonly ctx: CanvasRenderingContext2D;
  readonly width: number;
  readonly height: number;
  readonly hexSize: number;
  readonly camera: CameraState;
  readonly tiles: ReadonlyArray<HexTileEntity>;
  readonly citiesById: ReadonlyMap<string, CityEntity>;
  readonly playersById: ReadonlyMap<string, PlayerEntity>;
  readonly myPlayerId: string | null;
  readonly friendlyKeys: ReadonlySet<string>;
  readonly selectedKey: string | null;
  readonly highlightedTileKeys: ReadonlySet<string>;
  readonly showTileLevels: boolean;
  readonly showSupplyRange: boolean;
  readonly activeMarches: ReadonlyArray<MarchEntity>;
  readonly spriteAtlas: TileSpriteAtlas | null;
  readonly nowMs: number;
}

const TERRAIN_FALLBACK: Record<TerrainType, string> = {
  PLAIN: "#233024",
  FARM: "#313B1E",
  FOREST: "#173124",
  IRON: "#1C2938",
  QUARRY: "#302C28",
  MOUNTAIN: "#171D26",
  RIVER: "#0E344D",
  PASS: "#3D3020",
  CITY: "#402F1A",
};

const RESOURCE_SHORT: Partial<Record<TerrainType, string>> = {
  FARM: "식",
  FOREST: "목",
  IRON: "철",
  QUARRY: "석",
  PASS: "관",
};

const DIR_TO_EDGE: ReadonlyArray<readonly [number, number]> = [
  [5, 0],
  [4, 5],
  [3, 4],
  [2, 3],
  [1, 2],
  [0, 1],
];

function getLevelColor(lv: number): string {
  if (lv >= 9) return "#FDE047"; // 최상급 골드
  if (lv >= 7) return "#FDBA74"; // 고급 오렌지
  if (lv >= 5) return "#7DD3FC"; // 중급 스카이
  if (lv >= 3) return "#BEF264"; // 일반 라임
  return "#F1F5F9"; // 초반 화이트
}

function getHexVertices(cx: number, cy: number, radius: number): Array<{ x: number; y: number }> {
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 180) * (60 * i - 30);
    pts.push({ x: cx + radius * Math.cos(angle), y: cy + radius * Math.sin(angle) });
  }
  return pts;
}

function drawHexPath(ctx: CanvasRenderingContext2D, cx: number, cy: number, radius: number) {
  const pts = getHexVertices(cx, cy, radius);
  ctx.beginPath();
  pts.forEach((p, idx) => {
    if (idx === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });
  ctx.closePath();
}

function drawTileDepthBevel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  hexSize: number,
  depth: number,
  sideColor: string
) {
  const verts = getHexVertices(x, y, hexSize - 0.4);
  ctx.fillStyle = sideColor;
  for (const [a, b] of [
    [0, 1],
    [1, 2],
    [2, 3],
  ] as const) {
    const p1 = verts[a];
    const p2 = verts[b];
    if (!p1 || !p2) continue;
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.lineTo(p2.x, p2.y + depth);
    ctx.lineTo(p1.x, p1.y + depth);
    ctx.closePath();
    ctx.fill();
  }
}

/** 2.5D 정통 타일형 삼국지 전술 월드맵 렌더러 */
export function renderHexMap(params: RenderHexMapParams): void {
  const {
    ctx,
    width,
    height,
    hexSize,
    camera,
    tiles,
    citiesById,
    playersById,
    myPlayerId,
    friendlyKeys,
    selectedKey,
    highlightedTileKeys,
    showTileLevels,
    showSupplyRange,
    activeMarches,
    spriteAtlas,
    nowMs,
  } = params;

  ctx.save();
  ctx.fillStyle = "#0B1016";
  ctx.fillRect(0, 0, width, height);

  const isoY = MAP_ISO_Y;
  ctx.translate(width / 2 + camera.x, height / 2 + camera.y);
  ctx.scale(camera.zoom, camera.zoom * isoY);

  const margin = hexSize * 4;
  const minWorldX = (-width / 2 - camera.x) / camera.zoom - margin;
  const maxWorldX = (width / 2 - camera.x) / camera.zoom + margin;
  const minWorldY = (-height / 2 - camera.y) / (camera.zoom * isoY) - margin;
  const maxWorldY = (height / 2 - camera.y) / (camera.zoom * isoY) + margin;

  const ownerByCoord = new Map<string, string>();
  for (const t of tiles) {
    if (t.ownerPlayerId) {
      ownerByCoord.set(`${t.q},${t.r}`, t.ownerAllianceId ?? t.ownerPlayerId);
    }
  }

  for (const tile of tiles) {
    const coord = new HexCoord(tile.q, tile.r);
    const { x, y: baseY } = coord.toPixel(hexSize);
    if (x < minWorldX || x > maxWorldX || baseY < minWorldY || baseY > maxWorldY) continue;

    const elevation =
      tile.terrain === "MOUNTAIN"
        ? -7
        : tile.terrain === "CITY"
          ? -5
          : tile.terrain === "RIVER"
            ? 3
            : tile.resourceLevel >= 8
              ? -2
              : 0;
    const y = baseY + elevation;
    const bevelDepth =
      tile.terrain === "MOUNTAIN" ? 11 : tile.terrain === "CITY" ? 9 : tile.terrain === "RIVER" ? 2 : 5;

    drawTileDepthBevel(
      ctx,
      x,
      y,
      hexSize,
      bevelDepth,
      tile.terrain === "MOUNTAIN"
        ? "#0B0E13"
        : tile.terrain === "CITY"
          ? "#3B2810"
          : tile.terrain === "RIVER"
            ? "#051420"
            : "#10161D"
    );

    const tileKey = `${tile.q},${tile.r}`;
    const sprite = spriteAtlas?.terrainSprites[tile.terrain];

    ctx.save();
    drawHexPath(ctx, x, y, hexSize - 0.4);
    ctx.clip();

    if (sprite) {
      ctx.drawImage(sprite, x - hexSize, y - hexSize, hexSize * 2, hexSize * 2);
    } else {
      ctx.fillStyle = TERRAIN_FALLBACK[tile.terrain];
      ctx.fillRect(x - hexSize, y - hexSize, hexSize * 2, hexSize * 2);
    }

    // 고레벨 토지(Lv.8~10) 은은한 황금 풍요 광채
    if (tile.terrain !== "CITY" && tile.resourceLevel >= 8) {
      const richGlow = ctx.createRadialGradient(x, y, 2, x, y, hexSize * 0.9);
      richGlow.addColorStop(0, "rgba(250, 204, 21, 0.22)");
      richGlow.addColorStop(1, "rgba(250, 204, 21, 0)");
      ctx.fillStyle = richGlow;
      ctx.fillRect(x - hexSize, y - hexSize, hexSize * 2, hexSize * 2);
    }

    if (tile.terrain === "RIVER") {
      const shimmer = 0.06 + 0.06 * Math.sin(nowMs / 650 + tile.q * 0.7 + tile.r * 0.5);
      ctx.fillStyle = `rgba(125, 211, 252, ${shimmer})`;
      ctx.fillRect(x - hexSize, y - hexSize, hexSize * 2, hexSize * 2);
    }

    const owner = tile.ownerPlayerId ? playersById.get(tile.ownerPlayerId) : null;
    if (owner) {
      ctx.fillStyle = `${owner.colorHex}36`;
      ctx.fillRect(x - hexSize, y - hexSize, hexSize * 2, hexSize * 2);
    }
    ctx.restore();

    drawHexPath(ctx, x, y, hexSize - 0.4);
    ctx.strokeStyle =
      tile.resourceLevel >= 9 && tile.terrain !== "CITY"
        ? "rgba(250, 204, 21, 0.42)"
        : "rgba(196, 154, 108, 0.16)";
    ctx.lineWidth = tile.resourceLevel >= 9 ? 1.1 : 0.7;
    ctx.stroke();

    // 세력 영토 외곽 네온 경계선
    if (owner) {
      const myGroup = tile.ownerAllianceId ?? tile.ownerPlayerId;
      const verts = getHexVertices(x, y, hexSize - 1.2);
      ctx.save();
      ctx.strokeStyle = owner.colorHex;
      ctx.shadowColor = owner.colorHex;
      ctx.shadowBlur = 7;
      ctx.lineWidth = 2.6;
      for (let i = 0; i < 6; i++) {
        const d = HEX_DIRECTIONS[i];
        if (!d) continue;
        const nGroup = ownerByCoord.get(`${tile.q + d.dq},${tile.r + d.dr}`);
        if (nGroup !== myGroup) {
          const edge = DIR_TO_EDGE[i];
          if (!edge) continue;
          const p1 = verts[edge[0]];
          const p2 = verts[edge[1]];
          if (p1 && p2) {
            ctx.beginPath();
            ctx.moveTo(p1.x, p1.y);
            ctx.lineTo(p2.x, p2.y);
            ctx.stroke();
          }
        }
      }
      ctx.restore();
    }

    // 항상 공급(연지) 범위 표시 옵션
    if (
      showSupplyRange &&
      myPlayerId &&
      !tile.ownerPlayerId &&
      tile.terrain !== "MOUNTAIN" &&
      tile.terrain !== "RIVER" &&
      coord.neighbors().some((n) => friendlyKeys.has(n.key()))
    ) {
      drawHexPath(ctx, x, y, hexSize - 3.4);
      ctx.strokeStyle = "rgba(52, 211, 153, 0.56)";
      ctx.lineWidth = 1.3;
      ctx.stroke();
    }

    if (selectedKey === tileKey) {
      drawHexPath(ctx, x, y, hexSize - 1.5);
      ctx.strokeStyle = "#FACC15";
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    // 성채 / 토지 레벨 / 군주 본성 렌더링
    const isHomeTile = Boolean(owner && owner.homeQ === tile.q && owner.homeR === tile.r);
    if (tile.terrain === "CITY" && tile.cityId) {
      const city = citiesById.get(tile.cityId);
      if (city) drawDifferentiatedCity(ctx, x, y, hexSize, city, nowMs);
    } else if (isHomeTile && owner) {
      drawDifferentiatedHomeCastle({
        ctx,
        x,
        y,
        hexSize,
        colorHex: owner.colorHex,
        nickname: owner.nickname,
        hallLevel: owner.buildings.hall ?? 1,
        isAi: owner.factionType === "AI",
      });
    } else if (showTileLevels && camera.zoom >= 0.52 && tile.resourceLevel > 0) {
      // 정통 삼국지 스타일: 깔끔한 토지 레벨 숫자 항상 표시 (줌인 시 자원 약자 병기)
      const short = RESOURCE_SHORT[tile.terrain];
      const text = camera.zoom >= 0.85 && short ? `${short}${tile.resourceLevel}` : `${tile.resourceLevel}`;
      ctx.save();
      ctx.font = tile.resourceLevel >= 8 ? "900 11.5px sans-serif" : "bold 10.5px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineWidth = 3;
      ctx.strokeStyle = "rgba(8, 12, 18, 0.88)";
      ctx.strokeText(text, x, y + hexSize * 0.28);
      ctx.fillStyle = getLevelColor(tile.resourceLevel);
      ctx.fillText(text, x, y + hexSize * 0.28);
      ctx.restore();
    }
  }

  drawWorldOverlays({ ctx, hexSize, activeMarches, myPlayerId, highlightedTileKeys, nowMs });

  ctx.restore();

  const vig = ctx.createRadialGradient(
    width / 2,
    height / 2,
    Math.min(width, height) * 0.32,
    width / 2,
    height / 2,
    Math.max(width, height) * 0.76
  );
  vig.addColorStop(0, "rgba(0,0,0,0)");
  vig.addColorStop(1, "rgba(6,10,15,0.68)");
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, width, height);
}
