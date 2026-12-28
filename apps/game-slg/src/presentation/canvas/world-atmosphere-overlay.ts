import type {
  CityEntity,
  HexTileEntity,
  MarchEntity,
  PlayerEntity,
} from "@/domain/entities/game-models";
import { getCityGarrisonStatus } from "@/domain/services/city-siege-policy";
import { HexCoord } from "@/domain/value-objects/hex-coord";
import type { WorldCameraState } from "./map-projection";

export type AtmosphereMode = "DAY" | "DUSK" | "NIGHT";

export interface BattlefieldParticlesParams {
  readonly ctx: CanvasRenderingContext2D;
  readonly hexSize: number;
  readonly cities: ReadonlyArray<CityEntity>;
  readonly activeMarches: ReadonlyArray<MarchEntity>;
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
  readonly nowMs: number;
}

export interface StrategicMacroParams {
  readonly ctx: CanvasRenderingContext2D;
  readonly hexSize: number;
  readonly camera: WorldCameraState;
  readonly cities: ReadonlyArray<CityEntity>;
  readonly players: ReadonlyArray<PlayerEntity>;
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
  readonly nowMs: number;
}

export interface AtmosphereLightingParams {
  readonly ctx: CanvasRenderingContext2D;
  readonly width: number;
  readonly height: number;
  readonly hexSize: number;
  readonly isoY: number;
  readonly camera: WorldCameraState;
  readonly atmosphere: AtmosphereMode;
  readonly seasonDay?: 1 | 2 | 3;
  readonly tiles: ReadonlyArray<HexTileEntity>;
  readonly cities: ReadonlyArray<CityEntity>;
  readonly players: ReadonlyArray<PlayerEntity>;
  readonly nowMs: number;
}

/**
 * 게임성 우선 초경량 공성 전술 표시기
 * - 기존 다중 화염/연기/불티/말발굽 먼지 파티클과 radialGradient를 전부 제거.
 * - 공성 중인 성채에만 가벼운 단색 전술 경고 링 1개만 표시(프레임당 그라데이션·파티클 0회).
 */
export function drawBattlefieldParticles(params: BattlefieldParticlesParams): void {
  const { ctx, hexSize, cities, activeMarches, minX, maxX, minY, maxY, nowMs } = params;
  if (cities.length === 0) return;

  const pulse = 0.5 + 0.5 * Math.sin(nowMs / 240);

  for (const city of cities) {
    const status = getCityGarrisonStatus({ city, activeMarches });
    if (!status.isUnderSiege) continue;

    const { x, y } = new HexCoord(city.centerQ, city.centerR).toPixel(hexSize);
    if (x < minX || x > maxX || y < minY || y > maxY) continue;

    const isImperial = city.tier <= 1;
    const radiusX = (isImperial ? 92 : city.tier === 2 ? 66 : 48) * (0.96 + pulse * 0.06);
    const radiusY = radiusX * 0.5;

    ctx.save();
    ctx.strokeStyle = `rgba(239, 68, 68, ${(0.58 + pulse * 0.28).toFixed(2)})`;
    ctx.lineWidth = isImperial ? 2.8 : 2.1;
    ctx.beginPath();
    ctx.ellipse(x, y, radiusX, radiusY, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

/**
 * 전략 줌아웃 모드 전용 오버레이 훅 (camera.zoom < 0.62)
 * - 전략 줌에서는 도시명(city-label-overlay)과 10주 권역 색채움(macro-region-and-road-overlay)만 깔끔히 유지
 */
export function drawStrategicMacroOverlay(params: StrategicMacroParams): void {
  void params;
}

/**
 * 초경량 시간대 틴트 (게임성 우선 · 그라데이션/비네팅/공기 입자/불티/야전 횃불 스캔 전면 제거)
 * - DAY: 0 draw calls (즉시 반환)
 * - DUSK / NIGHT: 단색 사각형 fillRect 1회만 적용
 */
export function drawAtmosphereLighting(params: AtmosphereLightingParams): void {
  const { ctx, width, height, atmosphere } = params;
  if (atmosphere === "DAY") return;

  ctx.save();
  ctx.fillStyle =
    atmosphere === "NIGHT"
      ? "rgba(10, 18, 38, 0.22)"
      : "rgba(180, 83, 9, 0.08)";
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}
