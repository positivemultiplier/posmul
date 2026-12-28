import type {
  CityEntity,
  HexTileEntity,
  PlayerEntity,
} from "@/domain/entities/game-models";
import { getCheonhaS1Gates } from "@/domain/services/cheonha-s1-world.service";
import {
  doesMainCastleOverlapAnyCity,
  getCityFootprintRadius,
  MAIN_CASTLE_FOOTPRINT_RADIUS,
} from "@/domain/services/map-footprint-policy";
import { HexCoord } from "@/domain/value-objects/hex-coord";
import {
  LOW_PROFILE_ANCHOR_Y,
  LOW_PROFILE_FILL_RATIO,
  MUSE_PROP_ANCHOR_X,
  MUSE_PROP_ANCHOR_Y,
  type MuseSquareAssetKey,
} from "../assets/muse-square-assets";
import {
  colorNumToRgba,
  drawSquareClusterFortressWall2D,
  getSquareDiamondVertices,
  MAP_TILE_SIZE,
} from "./map-projection";
import { getTerritoryStyle } from "./territory-palette";

const TILE_SIZE = MAP_TILE_SIZE;
const TILE_W = TILE_SIZE * 2;
const TILE_H = TILE_SIZE;

export type LoadedWorldAssets = Partial<Record<MuseSquareAssetKey, HTMLImageElement>>;

export function traceDiamond2D(
  ctx: CanvasRenderingContext2D,
  verts: ReadonlyArray<{ readonly x: number; readonly y: number }>
): void {
  ctx.beginPath();
  ctx.moveTo(verts[0]!.x, verts[0]!.y);
  ctx.lineTo(verts[1]!.x, verts[1]!.y);
  ctx.lineTo(verts[2]!.x, verts[2]!.y);
  ctx.lineTo(verts[3]!.x, verts[3]!.y);
  ctx.closePath();
}

export function drawAnchoredSprite2D(params: {
  readonly ctx: CanvasRenderingContext2D;
  readonly img: HTMLImageElement;
  readonly x: number;
  readonly groundY: number;
  readonly drawW: number;
  readonly anchorX?: number;
  readonly anchorY: number;
  readonly flipX?: boolean;
}): void {
  const {
    ctx,
    img,
    x,
    groundY,
    drawW,
    anchorX = MUSE_PROP_ANCHOR_X,
    anchorY,
    flipX = false,
  } = params;
  if (!img.complete || img.naturalWidth <= 0 || img.naturalHeight <= 0) return;
  const drawH = (drawW * img.naturalHeight) / img.naturalWidth;
  if (flipX) {
    ctx.save();
    ctx.translate(x, groundY);
    ctx.scale(-1, 1);
    ctx.drawImage(img, -drawW * anchorX, -drawH * anchorY, drawW, drawH);
    ctx.restore();
  } else {
    ctx.drawImage(img, x - drawW * anchorX, groundY - drawH * anchorY, drawW, drawH);
  }
}

/** 천하결전 10주·9대 관문(또는 일반 성채)을 잇는 6갈래 역사 대가도 세그먼트 */
export function buildDynamicImperialRoadSegments(
  cities: ReadonlyArray<CityEntity>
): ReadonlyArray<
  readonly [{ readonly x: number; readonly y: number }, { readonly x: number; readonly y: number }]
> {
  if (cities.length < 2) return [];
  const isCheonhaS1 = cities.some((c) => c.code.startsWith("S1_LV"));

  if (isCheonhaS1) {
    const cityPosByRegion = new Map<string, { readonly q: number; readonly r: number }>();
    for (const c of cities) {
      const m = /^S1_LV\d+_([A-Z]+)$/.exec(c.code);
      if (m?.[1]) cityPosByRegion.set(m[1].toLowerCase(), { q: c.centerQ, r: c.centerR });
    }
    const gatePosById = new Map(
      getCheonhaS1Gates().map((g) => [g.id, { q: g.q, r: g.r }] as const)
    );
    const resolveNode = (key: string) => cityPosByRegion.get(key) ?? gatePosById.get(key) ?? null;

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

  const sorted = [...cities].sort((a, b) => a.tier - b.tier || a.centerQ - b.centerQ);
  const hub = sorted[0];
  if (!hub) return [];
  return sorted.slice(1).map(
    (c) =>
      [
        new HexCoord(hub.centerQ, hub.centerR).toPixel(TILE_SIZE),
        new HexCoord(c.centerQ, c.centerR).toPixel(TILE_SIZE),
      ] as const
  );
}

/** 10대 주부(5×5 / 3×3) · 9대 전략 관문 · 유저/AI 2×2 주성 · 야전 축성물 2D Canvas 렌더러 */
export function renderWorldStructures2D(params: {
  readonly ctx: CanvasRenderingContext2D;
  readonly assets: LoadedWorldAssets;
  readonly cities: ReadonlyArray<CityEntity>;
  readonly players: ReadonlyArray<PlayerEntity>;
  readonly playersById: ReadonlyMap<string, PlayerEntity>;
  readonly myPlayerId: string | null;
  readonly myAllianceId: string | null;
  readonly visibleTiles: ReadonlyArray<{
    readonly tile: HexTileEntity;
    readonly x: number;
    readonly y: number;
  }>;
  readonly allReservedKeys: ReadonlySet<string>;
  readonly lod: {
    readonly propDetailAlpha: number;
    readonly strategicBlockAlpha: number;
  };
  readonly inView: (x: number, y: number, pad?: number) => boolean;
}): void {
  const {
    ctx,
    assets,
    cities,
    players,
    playersById,
    myPlayerId,
    myAllianceId,
    visibleTiles,
    allReservedKeys,
    lod,
    inView,
  } = params;

  const structAlpha = Math.max(lod.propDetailAlpha, lod.strategicBlockAlpha * 0.28);
  if (structAlpha <= 0.02) return;

  ctx.save();

  // 1) 10대 주부 (황성 5×5 / 주부 3×3)
  const sortedCities = [...cities].sort(
    (a, b) => a.centerQ + a.centerR - (b.centerQ + b.centerR) || a.centerQ - b.centerQ
  );
  for (const city of sortedCities) {
    const { x, y } = new HexCoord(city.centerQ, city.centerR).toPixel(TILE_SIZE);
    if (!inView(x, y, TILE_SIZE * 6)) continue;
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
    const isUnderSiege = city.status === "HOLDING" || city.currentDurability < city.maxDurability;
    const isImperial = city.tier === 1 || radius >= 2;
    const footprintTiles = radius >= 2 ? 5.0 : 3.0;
    const img = isImperial
      ? assets.cityLuoyang ?? assets.mainCastle
      : assets.cityStandard ?? assets.castle ?? assets.mainCastle;
    const hasLoadedImg = Boolean(img && img.complete && img.naturalWidth > 0);

    if (lod.propDetailAlpha > 0.02) {
      ctx.globalAlpha = lod.propDetailAlpha;
      if (hasLoadedImg) {
        // 천하결전식 주성막기·점유 가독성: 5×5 / 3×3 실점유 석조 기단 패드 + 4꼭짓점 봉쇄 마커
        const borderVerts = getSquareDiamondVertices(x, y, TILE_SIZE * footprintTiles);
        const edgeColorNum = isUnderSiege ? 0xf97316 : city.ownerPlayerId ? style.borderNum : 0xf59e0b;
        traceDiamond2D(ctx, borderVerts);
        ctx.fillStyle = "rgba(24, 32, 28, 0.34)";
        ctx.fill();
        ctx.strokeStyle = colorNumToRgba(edgeColorNum, 0.78);
        ctx.lineWidth = isImperial ? 2.2 : 1.8;
        ctx.stroke();
        ctx.fillStyle = colorNumToRgba(edgeColorNum, 0.92);
        for (const v of borderVerts) {
          ctx.beginPath();
          ctx.arc(v.x, v.y, isImperial ? 3.2 : 2.6, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        drawSquareClusterFortressWall2D({
          ctx,
          centerQ: city.centerQ,
          centerR: city.centerR,
          radius,
          bannerColorNum: city.ownerPlayerId ? style.borderNum : 0xf59e0b,
          kind: radius >= 2 ? "IMPERIAL_CITY" : "PROVINCIAL_CITY",
          isUnderSiege,
        });
      }
    }

    if (img && hasLoadedImg) {
      ctx.globalAlpha = structAlpha;
      drawAnchoredSprite2D({
        ctx,
        img,
        x,
        groundY: y + TILE_H * (footprintTiles * 0.5),
        drawW: TILE_W * footprintTiles * LOW_PROFILE_FILL_RATIO,
        anchorY: isImperial ? LOW_PROFILE_ANCHOR_Y.imperialCapital : LOW_PROFILE_ANCHOR_Y.city,
      });
    }
  }

  // 2) 천하결전 9대 전략 관문 (저상형 season-gate.png 1:1 비율 + 2×2 슬림 황금 다이아몬드 경계)
  const isCheonhaS1 = cities.some((c) => c.code.startsWith("S1_LV"));
  const gateImg = assets.gate ?? assets.chokepointFortress2x2 ?? null;
  if (isCheonhaS1 && gateImg) {
    for (const gate of getCheonhaS1Gates()) {
      const { x, y } = new HexCoord(gate.q, gate.r).toPixel(TILE_SIZE);
      if (!inView(x, y, TILE_SIZE * 4)) continue;
      if (lod.propDetailAlpha > 0.02) {
        ctx.globalAlpha = lod.propDetailAlpha;
        const gateBorderVerts = getSquareDiamondVertices(x, y, TILE_SIZE * 2.0);
        traceDiamond2D(ctx, gateBorderVerts);
        ctx.strokeStyle = colorNumToRgba(0xf59e0b, 0.52);
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
      ctx.globalAlpha = structAlpha;
      drawAnchoredSprite2D({
        ctx,
        img: gateImg,
        x,
        groundY: y + TILE_H * 1.0,
        drawW: TILE_W * 2.0 * LOW_PROFILE_FILL_RATIO,
        anchorY: LOW_PROFILE_ANCHOR_Y.gate,
      });
    }
  }

  // 3) 유저/AI 2×2 주성
  const defaultHomeImg = assets.mainCastle ?? assets.castle ?? null;
  const eliteHomeImg = assets.mainCastleElite ?? defaultHomeImg;
  const sortedPlayers = [...players].sort(
    (a, b) => a.homeQ + a.homeR - (b.homeQ + b.homeR) || a.homeQ - b.homeQ
  );
  for (const p of sortedPlayers) {
    if (p.id !== myPlayerId && doesMainCastleOverlapAnyCity(p.homeQ, p.homeR, cities, 1)) {
      continue;
    }
    const p0 = new HexCoord(p.homeQ, p.homeR).toPixel(TILE_SIZE);
    const p1 = new HexCoord(p.homeQ + 1, p.homeR + 1).toPixel(TILE_SIZE);
    const cx = (p0.x + p1.x) * 0.5;
    const cy = (p0.y + p1.y) * 0.5;
    if (!inView(cx, cy, TILE_SIZE * 4)) continue;

    const pStyle = getTerritoryStyle({
      ownerPlayerId: p.id,
      ownerAllianceId: p.allianceId,
      ownerFactionType: p.factionType,
      ownerAiTier: p.aiTier,
      myPlayerId,
      myAllianceId,
    });
    const homeImg = (p.buildings?.hall ?? 1) >= 6 ? eliteHomeImg : defaultHomeImg;
    const hasHomeImg = Boolean(homeImg && homeImg.complete && homeImg.naturalWidth > 0);

    if (p.id === myPlayerId) {
      // 내 주성: 천하결전식 2×2 주성막기(길막) 정밀 석조 기단 패드 + 4꼭짓점 봉쇄 앵커
      if (lod.propDetailAlpha > 0.02) {
        ctx.globalAlpha = lod.propDetailAlpha;
        const myBorderVerts = getSquareDiamondVertices(cx, cy, TILE_SIZE * 2.0);
        traceDiamond2D(ctx, myBorderVerts);
        ctx.fillStyle = "rgba(14, 34, 48, 0.34)";
        ctx.fill();
        ctx.strokeStyle = colorNumToRgba(0x38bdf8, 0.88);
        ctx.lineWidth = 2.1;
        ctx.stroke();
        ctx.fillStyle = "rgba(125, 211, 252, 0.95)";
        for (const v of myBorderVerts) {
          ctx.beginPath();
          ctx.arc(v.x, v.y, 2.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      continue;
    }

    if (lod.propDetailAlpha > 0.02) {
      ctx.globalAlpha = lod.propDetailAlpha;
      if (hasHomeImg) {
        const borderVerts = getSquareDiamondVertices(cx, cy, TILE_SIZE * 2.0);
        traceDiamond2D(ctx, borderVerts);
        ctx.fillStyle = "rgba(24, 30, 28, 0.32)";
        ctx.fill();
        ctx.strokeStyle = colorNumToRgba(pStyle.borderNum, 0.78);
        ctx.lineWidth = 1.8;
        ctx.stroke();
        ctx.fillStyle = colorNumToRgba(pStyle.borderNum, 0.9);
        for (const v of borderVerts) {
          ctx.beginPath();
          ctx.arc(v.x, v.y, 2.4, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        drawSquareClusterFortressWall2D({
          ctx,
          centerQ: p.homeQ,
          centerR: p.homeR,
          radius: MAIN_CASTLE_FOOTPRINT_RADIUS,
          bannerColorNum: pStyle.borderNum,
          kind: "HOME_CASTLE",
        });
      }
    }

    ctx.globalAlpha = structAlpha;
    if (homeImg && hasHomeImg) {
      // 2×2 AI 주성 하단 접지 그림자
      ctx.save();
      ctx.globalAlpha = structAlpha * 0.24;
      ctx.fillStyle = "#0F172A";
      ctx.beginPath();
      ctx.ellipse(cx + 3, cy + TILE_H * 0.34, TILE_W * 0.72, TILE_H * 0.36, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      drawAnchoredSprite2D({
        ctx,
        img: homeImg,
        x: cx,
        groundY: cy + TILE_H * 1.0,
        drawW: TILE_W * 2.0 * LOW_PROFILE_FILL_RATIO,
        anchorY: LOW_PROFILE_ANCHOR_Y.mainCastle,
      });
    } else {
      ctx.fillStyle = "#4B3D2A";
      ctx.strokeStyle = colorNumToRgba(pStyle.borderNum, 1);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(cx - 28, cy - 12, 56, 26, 4);
      ctx.fill();
      ctx.stroke();
    }
  }

  // 4) 야전 축성물 (FORT · WATCHTOWER · BARRICADE · TUNTIAN)
  ctx.globalAlpha = structAlpha;
  for (const { tile, x, y } of visibleTiles) {
    if (tile.cityId || allReservedKeys.has(`${tile.q},${tile.r}`)) continue;
    const bt = tile.buildingType;
    const img =
      bt === "FORT"
        ? assets.campTile
        : bt === "WATCHTOWER"
          ? assets.beacon
          : bt === "BARRICADE"
            ? assets.wall
            : bt === "TUNTIAN"
              ? assets.village
              : null;
    if (!img) continue;
    const isLow = bt === "FORT" || bt === "WATCHTOWER";
    const span =
      bt === "FORT"
        ? 1.0 * LOW_PROFILE_FILL_RATIO
        : bt === "WATCHTOWER"
          ? 0.94 * LOW_PROFILE_FILL_RATIO
          : 0.62;
    // 야전 축성물 하단 2:1 접지 그림자 (자원 프롭과 일관된 착지감)
    ctx.save();
    ctx.globalAlpha = structAlpha * 0.24;
    ctx.fillStyle = "#0F172A";
    ctx.beginPath();
    ctx.ellipse(x + 2, y + TILE_H * 0.14, TILE_W * span * 0.34, TILE_H * span * 0.17, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    drawAnchoredSprite2D({
      ctx,
      img,
      x,
      groundY: y + TILE_H * (isLow ? 0.5 : 0.28),
      drawW: TILE_W * span,
      anchorY:
        bt === "FORT"
          ? LOW_PROFILE_ANCHOR_Y.fort
          : bt === "WATCHTOWER"
            ? LOW_PROFILE_ANCHOR_Y.arrowTower
            : MUSE_PROP_ANCHOR_Y,
    });
  }

  ctx.restore();
}
