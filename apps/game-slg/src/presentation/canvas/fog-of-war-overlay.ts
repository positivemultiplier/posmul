import type { CityEntity, HexTileEntity, MarchEntity, PlayerEntity } from "@/domain/entities/game-models";
import { HexCoord } from "@/domain/value-objects/hex-coord";
import { getHexVertices } from "./map-projection";

/**
 * 전장 안개 (Wispy Cloud Fog of War)
 * - youxiandechilun/sanguo-slg `WorldMapFogController.cs` (WispyFog 운무 스타일) 이식
 * - 완전한 암흑이 아니라 옅은 먹빛·운무(baseVeilAlpha + drifting cloud wisps)로 미개척 영역을 감싸
 *   지형 실루엣은 은은하게 보이면서도 영토 확장·행군 시 구름이 걷히는 개척 쾌감을 제공!
 * - 성능 최적화:
 *   1) 타일 뷰포트 컬링 선행 (화면 밖 1만+ 타일 Math.hypot 연산 완전 제거)
 *   2) 뷰포트 인근 시야원(sources) 사전 필터링
 *   3) 4단계 양자화 알파 버킷 단일 배치 Path (fill 4회 이하)
 *   4) 프레임당 createRadialGradient 0회 (경량 타원 운무, 최대 36개 상한)
 */
export interface FogVisionSource {
  readonly q: number;
  readonly r: number;
  readonly radius: number;
}

const MAX_CLOUD_WISPS_PER_FRAME = 36;
const FOG_BUCKET_ALPHA_STEPS: ReadonlyArray<number> = [0.25, 0.5, 0.75, 1];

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
 * 뷰포트 픽셀 경계에 영향을 줄 수 있는 시야원(sources)만 사전 필터링해 O(N*M) 병목을 해소한다.
 */
export function filterVisionSourcesForBounds(params: {
  readonly sources: ReadonlyArray<FogVisionSource>;
  readonly hexSize: number;
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
}): ReadonlyArray<FogVisionSource> {
  const { sources, hexSize, minX, maxX, minY, maxY } = params;
  const filtered: FogVisionSource[] = [];
  for (let i = 0; i < sources.length; i++) {
    const s = sources[i]!;
    const { x, y } = new HexCoord(s.q, s.r).toPixel(hexSize);
    const pad = (s.radius + 2.5) * hexSize;
    if (x >= minX - pad && x <= maxX + pad && y >= minY - pad && y <= maxY + pad) {
      filtered.push(s);
    }
  }
  return filtered;
}

/**
 * 특정 타일 (q, r)의 전장 안개 불투명도 계산 (0 = 완전 시야 확보, 1 = 미개척 운무 구역)
 * - 시야 경계 1.8타일 구간은 부드럽게 페이드(페더링)되어 격자 경계가 딱딱하지 않음
 */
export function computeTileFogOpacity(
  q: number,
  r: number,
  sources: ReadonlyArray<FogVisionSource>
): number {
  if (sources.length === 0) return 1;
  let minNormalized = Infinity;
  for (let i = 0; i < sources.length; i++) {
    const s = sources[i]!;
    const dq = q - s.q;
    const dr = r - s.r;
    const dist = Math.hypot(dq, dr);
    if (dist <= s.radius) return 0;
    const feather = (dist - s.radius) / 1.8;
    if (feather < minNormalized) {
      minNormalized = feather;
    }
  }
  return Math.max(0, Math.min(1, minNormalized));
}

function quantizeFogBucket(fogAlpha: number): number {
  if (fogAlpha < 0.35) return 0;
  if (fogAlpha < 0.62) return 1;
  if (fogAlpha < 0.86) return 2;
  return 3;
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
  const allSources = collectFriendlyVisionSources({ tiles, cities, activeMarches, myPlayer });
  if (allSources.length === 0) return;

  const localSources = filterVisionSourcesForBounds({
    sources: allSources,
    hexSize,
    minX,
    maxX,
    minY,
    maxY,
  });

  const driftX = Math.sin(nowMs / 7500) * 8;
  const driftY = Math.cos(nowMs / 9200) * 4;
  const veilBuckets: Array<Array<{ readonly x: number; readonly y: number }>> = [[], [], [], []];
  const cloudWisps: Array<{ readonly x: number; readonly y: number; readonly alpha: number }> = [];

  // 1) 뷰포트 컬링을 먼저 수행해 화면 밖 1만+ 타일 연산을 0으로 차단
  for (let i = 0; i < tiles.length; i++) {
    const tile = tiles[i]!;
    const { x, y } = new HexCoord(tile.q, tile.r).toPixel(hexSize);
    if (x < minX - hexSize || x > maxX + hexSize || y < minY - hexSize || y > maxY + hexSize) {
      continue;
    }

    const fogAlpha = localSources.length === 0 ? 1 : computeTileFogOpacity(tile.q, tile.r, localSources);
    if (fogAlpha <= 0.04) continue;

    veilBuckets[quantizeFogBucket(fogAlpha)]!.push({ x, y });

    if (cloudWisps.length < MAX_CLOUD_WISPS_PER_FRAME && fogAlpha > 0.35) {
      const hash = Math.abs((tile.q * 73856093) ^ (tile.r * 19349663)) % 5;
      if (hash === 0) {
        cloudWisps.push({
          x: x + driftX * (tile.q % 2 === 0 ? 1 : -0.7),
          y: y + driftY,
          alpha: fogAlpha * intensityScale,
        });
      }
    }
  }

  ctx.save();
  // 2) 먹빛 장막을 4개 알파 버킷 단일 배치 Path로 채움 (fill 호출 <= 4회)
  for (let b = 0; b < veilBuckets.length; b++) {
    const pts = veilBuckets[b]!;
    if (pts.length === 0) continue;
    const bucketAlpha = FOG_BUCKET_ALPHA_STEPS[b]! * intensityScale * 0.24;
    ctx.fillStyle = `rgba(11, 16, 26, ${bucketAlpha.toFixed(3)})`;
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const pt = pts[i]!;
      const verts = getHexVertices(pt.x, pt.y, hexSize * 1.04);
      ctx.moveTo(verts[0]!.x, verts[0]!.y);
      ctx.lineTo(verts[1]!.x, verts[1]!.y);
      ctx.lineTo(verts[2]!.x, verts[2]!.y);
      ctx.lineTo(verts[3]!.x, verts[3]!.y);
      ctx.closePath();
    }
    ctx.fill();
  }

  // 3) 흐르는 운무 구름 (createRadialGradient 0회 — 이중 반투명 타원 패스)
  if (cloudWisps.length > 0) {
    const rxOuter = hexSize * 1.38;
    const ryOuter = hexSize * 0.68;
    const rxInner = hexSize * 0.85;
    const ryInner = hexSize * 0.42;

    ctx.fillStyle = `rgba(148, 163, 184, ${(0.075 * intensityScale).toFixed(3)})`;
    ctx.beginPath();
    for (let i = 0; i < cloudWisps.length; i++) {
      const c = cloudWisps[i]!;
      ctx.moveTo(c.x + rxOuter, c.y);
      ctx.ellipse(c.x, c.y, rxOuter, ryOuter, 0, 0, Math.PI * 2);
    }
    ctx.fill();

    ctx.fillStyle = `rgba(216, 226, 240, ${(0.11 * intensityScale).toFixed(3)})`;
    ctx.beginPath();
    for (let i = 0; i < cloudWisps.length; i++) {
      const c = cloudWisps[i]!;
      ctx.moveTo(c.x + rxInner, c.y);
      ctx.ellipse(c.x, c.y, rxInner, ryInner, 0, 0, Math.PI * 2);
    }
    ctx.fill();
  }
  ctx.restore();
}
