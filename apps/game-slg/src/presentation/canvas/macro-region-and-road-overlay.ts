import type { CityEntity, HexTileEntity, PlayerEntity } from "@/domain/entities/game-models";
import { getRegionCodeForCoord } from "@/domain/services/road-and-region-policy";
import { resolveProvinceZoneAtCoord } from "@/domain/services/s1-province-map";
import { HexCoord } from "@/domain/value-objects/hex-coord";
import { getHexVertices, type WorldCameraState } from "./map-projection";
import { getTerritoryStyle } from "./territory-palette";

/** 천하결전 S1 성채 코드(S1_LV20_SILI 등) 또는 레거시 5대 성채 코드를 통일된 권역 키로 정규화 */
export function resolveMacroCityRegionKey(cityCode: string): string {
  const match = /^S1_LV\d+_([A-Z]+)$/.exec(cityCode);
  return match?.[1] ? match[1].toLowerCase() : cityCode;
}

/** 타일 좌표의 전략 권역 키 반환 (천하결전 S1 10주 우선, 레거시 5대 주 호환) */
export function resolveMacroTileRegionKey(
  q: number,
  r: number,
  isCheonhaS1: boolean,
  mapSize = 120
): string {
  if (isCheonhaS1) {
    return resolveProvinceZoneAtCoord(q, r, mapSize).region.id;
  }
  return getRegionCodeForCoord(q, r);
}

/**
 * 줌아웃(camera.zoom < 0.72) 전략 세력도 오버레이:
 * - 성채를 점령한 군주/연맹의 세력 색상으로 해당 성채 권역(천하결전 10주 / 레거시 5대 주) 전체를 물들여 표현!
 * - 줌인 시(>= 0.72)에는 투명도 0으로 자연스레 사라져 개별 토지 점령 색과 교대한다.
 */
export function drawMacroCityRegionColors(params: {
  readonly ctx: CanvasRenderingContext2D;
  readonly hexSize: number;
  readonly camera: WorldCameraState;
  readonly tiles: ReadonlyArray<HexTileEntity>;
  readonly cities: ReadonlyArray<CityEntity>;
  readonly players: ReadonlyArray<PlayerEntity>;
  readonly myPlayerId?: string | null;
  readonly mapSize?: number;
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
}): void {
  const {
    ctx,
    hexSize,
    camera,
    tiles,
    cities,
    players,
    myPlayerId = null,
    mapSize = 120,
    minX,
    maxX,
    minY,
    maxY,
  } = params;
  if (camera.zoom >= 0.72) return;

  const isCheonhaS1 = cities.some((c) => c.code.startsWith("S1_LV"));
  const macroAlpha = Math.max(0, Math.min(1, (0.72 - camera.zoom) / 0.18));
  const playersById = new Map(players.map((p) => [p.id, p]));
  const myAllianceId = myPlayerId ? playersById.get(myPlayerId)?.allianceId ?? null : null;
  const colorByRegion = new Map<string, string>();
  const ownerNameByRegion = new Map<string, string>();

  for (const city of cities) {
    if (!city.ownerPlayerId) continue;
    const owner = playersById.get(city.ownerPlayerId);
    if (!owner) continue;
    const style = getTerritoryStyle({
      ownerPlayerId: owner.id,
      ownerAllianceId: city.ownerAllianceId ?? owner.allianceId,
      ownerFactionType: owner.factionType,
      ownerAiTier: owner.aiTier,
      myPlayerId,
      myAllianceId,
    });
    const regionKey = resolveMacroCityRegionKey(city.code);
    colorByRegion.set(regionKey, style.hex);
    ownerNameByRegion.set(regionKey, owner.nickname);
  }
  if (colorByRegion.size === 0) return;

  // 색상별 단일 배치 Path로 합쳐 10,000회 fill() 호출을 <= 10회로 압축 (최대 줌아웃 프리즈 제거)
  const coordsByColor = new Map<string, Array<{ readonly x: number; readonly y: number }>>();
  for (const tile of tiles) {
    if (tile.terrain === "MOUNTAIN" || tile.terrain === "RIVER") continue;
    const { x, y } = new HexCoord(tile.q, tile.r).toPixel(hexSize);
    if (x < minX || x > maxX || y < minY || y > maxY) continue;

    const regionKey = resolveMacroTileRegionKey(tile.q, tile.r, isCheonhaS1, mapSize);
    const regionColor = colorByRegion.get(regionKey);
    if (!regionColor) continue;

    let bucket = coordsByColor.get(regionColor);
    if (!bucket) {
      bucket = [];
      coordsByColor.set(regionColor, bucket);
    }
    bucket.push({ x, y });
  }

  ctx.save();
  ctx.globalAlpha = 0.14 * macroAlpha;
  for (const [regionColor, points] of coordsByColor) {
    ctx.fillStyle = regionColor;
    ctx.beginPath();
    for (const pt of points) {
      const verts = getHexVertices(pt.x, pt.y, hexSize + 0.5);
      ctx.moveTo(verts[0]!.x, verts[0]!.y);
      ctx.lineTo(verts[1]!.x, verts[1]!.y);
      ctx.lineTo(verts[2]!.x, verts[2]!.y);
      ctx.lineTo(verts[3]!.x, verts[3]!.y);
      ctx.closePath();
    }
    ctx.fill();
  }

  // 점령된 성채 위에 권역 지배 군주 명패 추가 강조
  ctx.globalAlpha = macroAlpha;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const city of cities) {
    const regionKey = resolveMacroCityRegionKey(city.code);
    const ownerName = ownerNameByRegion.get(regionKey);
    const regionColor = colorByRegion.get(regionKey);
    if (!ownerName || !regionColor) continue;
    const { x, y } = new HexCoord(city.centerQ, city.centerR).toPixel(hexSize);
    if (x < minX || x > maxX || y < minY || y > maxY) continue;

    const label = `${ownerName} 지배권`;
    ctx.font = "800 13px sans-serif";
    const w = Math.max(82, Math.ceil(ctx.measureText(label).width) + 18);
    ctx.fillStyle = "rgba(10, 15, 22, 0.88)";
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y + 26, w, 20, 4);
    ctx.fill();
    ctx.strokeStyle = regionColor;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = "#FEF3C7";
    ctx.fillText(label, x, y + 36);
  }
  ctx.restore();
}

/**
 * 줌인(>= 0.72) 전용: 도로 타일(isRoad) 미니 표식 + 자동 도로 개척 예정 경로 미리보기
 */
export function drawRoadsAndPreviewPath(_params: {
  readonly ctx: CanvasRenderingContext2D;
  readonly hexSize: number;
  readonly camera: WorldCameraState;
  readonly tiles: ReadonlyArray<HexTileEntity>;
  readonly previewRoadSteps?: ReadonlyArray<{ readonly q: number; readonly r: number }>;
  readonly selectedCoord: { readonly q: number; readonly r: number } | null;
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
  readonly nowMs: number;
}): void {
  // MOD-06: 원거리 클릭 시 노란 점선 + 1/2/3 숫자 원 및 [도로] 배지 노이즈 제거
  // (자동 도로 연결은 점령 시 백그라운드에서 조용히 처리되어 지도가 깔끔하게 유지됨)
  void _params;
}
