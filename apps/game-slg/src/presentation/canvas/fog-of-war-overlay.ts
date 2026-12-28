import type { CityEntity, HexTileEntity, MarchEntity, PlayerEntity } from "@/domain/entities/game-models";
import { HexCoord } from "@/domain/value-objects/hex-coord";
import { getHexVertices } from "./map-projection";

/**
 * 전장 안개 (Wispy Cloud Fog of War)
 * - youxiandechilun/sanguo-slg `WorldMapFogController.cs` (WispyFog 운무 스타일) 이식
 * - 완전한 암흑이 아니라 옅은 먹빛·운무(baseVeilAlpha + drifting cloud wisps)로 미개척 영역을 감싸
 *   지형 실루엣은 은은하게 보이면서도 영토 확장·행군 시 구름이 걷히는 개척 쾌감을 제공!
 */
export interface FogVisionSource {
  readonly q: number;
  readonly r: number;
  readonly radius: number;
}

export function collectFriendlyVisionSources(params: {
  readonly tiles: ReadonlyArray<Pick<HexTileEntity, "q" | "r" | "ownerPlayerId" | "ownerAllianceId">>;
  readonly cities: ReadonlyArray<Pick<CityEntity, "centerQ" | "centerR" | "ownerPlayerId" | "ownerAllianceId">>;
  readonly activeMarches: ReadonlyArray<Pick<MarchEntity, "playerId" | "originQ" | "originR" | "targetQ" | "targetR">>;
  readonly myPlayer: Pick<PlayerEntity, "id" | "allianceId" | "homeQ" | "homeR"> | null | undefined;
}): ReadonlyArray<FogVisionSource> {
  const { tiles, cities, activeMarches, myPlayer } = params;
  if (!myPlayer) return [];

  const sources: FogVisionSource[] = [
    // 내 2×2 주성은 넓은 시야 확보
    { q: myPlayer.homeQ + 0.5, r: myPlayer.homeR + 0.5, radius: 6.5 },
  ];

  for (const tile of tiles) {
    const isFriendly =
      tile.ownerPlayerId === myPlayer.id ||
      Boolean(myPlayer.allianceId && tile.ownerAllianceId === myPlayer.allianceId);
    if (isFriendly) {
      sources.push({ q: tile.q, r: tile.r, radius: 3.4 });
    }
  }

  for (const city of cities) {
    const isFriendly =
      city.ownerPlayerId === myPlayer.id ||
      Boolean(myPlayer.allianceId && city.ownerAllianceId === myPlayer.allianceId);
    if (isFriendly) {
      sources.push({ q: city.centerQ, r: city.centerR, radius: 5.2 });
    }
  }

  for (const march of activeMarches) {
    if (march.playerId !== myPlayer.id) continue;
    sources.push({ q: march.targetQ, r: march.targetR, radius: 2.5 });
  }

  return sources;
}

/**
 * 특정 타일 (q, r)의 전장 안개 불투명도 계산 (0 = 완전 시야 확보, 1 = 미개척 운무 구역)
 * - 시야 경계 1.5타일 구간은 부드럽게 페이드(페더링)되어 격자 경계가 딱딱하지 않음
 */
export function computeTileFogOpacity(
  q: number,
  r: number,
  sources: ReadonlyArray<FogVisionSource>
): number {
  if (sources.length === 0) return 0;
  let minNormalized = Infinity;
  for (let i = 0; i < sources.length; i++) {
    const s = sources[i]!;
    const dist = Math.hypot(q - s.q, r - s.r);
    if (dist <= s.radius) return 0;
    const feather = (dist - s.radius) / 1.8;
    if (feather < minNormalized) {
      minNormalized = feather;
    }
  }
  return Math.max(0, Math.min(1, minNormalized));
}

/**
 * 뷰포트 내 미개척 타일에 옅은 운무(Wispy Fog) 레이어를 렌더링한다.
 */
export function drawWispyFogOfWarOverlay(params: {
  readonly ctx: CanvasRenderingContext2D;
  readonly hexSize: number;
  readonly tiles: ReadonlyArray<HexTileEntity>;
  readonly cities: ReadonlyArray<CityEntity>;
  readonly activeMarches: ReadonlyArray<MarchEntity>;
  readonly myPlayer: PlayerEntity | null | undefined;
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
  readonly nowMs: number;
  readonly intensityScale?: number;
}): void {
  const {
    ctx,
    hexSize,
    tiles,
    cities,
    activeMarches,
    myPlayer,
    minX,
    maxX,
    minY,
    maxY,
    nowMs,
    intensityScale = 1,
  } = params;

  if (!myPlayer || intensityScale <= 0.02) return;
  const sources = collectFriendlyVisionSources({ tiles, cities, activeMarches, myPlayer });
  if (sources.length === 0) return;

  const driftX = Math.sin(nowMs / 7500) * 8;
  const driftY = Math.cos(nowMs / 9200) * 4;

  ctx.save();
  for (const tile of tiles) {
    const fogAlpha = computeTileFogOpacity(tile.q, tile.r, sources);
    if (fogAlpha <= 0.04) continue;

    const { x, y } = new HexCoord(tile.q, tile.r).toPixel(hexSize);
    if (x < minX - hexSize || x > maxX + hexSize || y < minY - hexSize || y > maxY + hexSize) {
      continue;
    }

    const alpha = fogAlpha * intensityScale;

    // 1) 은은한 먹빛 장막 (sanguo-slg baseVeilAlpha 스타일 — 지형 실루엣은 살아있게 0.24 상한)
    const verts = getHexVertices(x, y, hexSize * 1.04);
    ctx.fillStyle = `rgba(11, 16, 26, ${(alpha * 0.24).toFixed(3)})`;
    ctx.beginPath();
    verts.forEach((v, idx) => {
      if (idx === 0) ctx.moveTo(v.x, v.y);
      else ctx.lineTo(v.x, v.y);
    });
    ctx.closePath();
    ctx.fill();

    // 2) 흐르는 옅은 운무 구름 덩어리 (결정론적 타일 해시로 3개 중 1개 타일에만 배치해 60fps 유지)
    const hash = Math.abs((tile.q * 73856093) ^ (tile.r * 19349663)) % 3;
    if (hash === 0 && alpha > 0.35) {
      const cx = x + driftX * (tile.q % 2 === 0 ? 1 : -0.7);
      const cy = y + driftY;
      const cloudR = hexSize * 1.12;
      const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, cloudR);
      grad.addColorStop(0, `rgba(216, 226, 240, ${(alpha * 0.16).toFixed(3)})`);
      grad.addColorStop(0.6, `rgba(148, 163, 184, ${(alpha * 0.08).toFixed(3)})`);
      grad.addColorStop(1, "rgba(15, 23, 42, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(cx, cy, cloudR * 1.25, cloudR * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}
