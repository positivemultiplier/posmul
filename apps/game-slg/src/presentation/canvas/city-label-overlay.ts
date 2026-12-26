import type { CityEntity, HexTileEntity, MarchEntity } from "@/domain/entities/game-models";
import { getCheonhaS1Gates } from "@/domain/services/cheonha-s1-world.service";
import {
  getCityGarrisonStatus,
  getNpcCityProfile,
  getRemainingHoldSeconds,
} from "@/domain/services/city-siege-policy";
import { HexCoord } from "@/domain/value-objects/hex-coord";
import {
  LABEL_PRIORITY,
  resolveMapLabelLod,
  type LabelCollisionRegistry,
} from "./label-layout";

function formatShortTimer(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export interface DrawWorldCityLabelsParams {
  readonly ctx: CanvasRenderingContext2D;
  readonly hexSize: number;
  readonly zoom: number;
  readonly cameraX?: number;
  readonly cameraY?: number;
  readonly viewportWidth?: number;
  readonly viewportHeight?: number;
  readonly cities: ReadonlyArray<CityEntity>;
  readonly tiles?: ReadonlyArray<HexTileEntity>;
  readonly activeMarches?: ReadonlyArray<MarchEntity>;
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
  readonly nowMs: number;
  readonly labelRegistry?: LabelCollisionRegistry;
}

/**
 * 최상단 NPC 성채 명패 · 회전 아우라 · 성문 서브 배지 · 수비군/내구도 바 · 공성 교전 배지
 * - 상단 HUD(108px) / 하단 Command Dock(92px) / 좌우 가장자리(14px)와 겹치거나 잘리지 않도록 안전 영역 클램핑
 */
export function drawWorldCityLabels({
  ctx,
  hexSize,
  zoom,
  cameraX = 0,
  cameraY = 0,
  viewportWidth = 0,
  viewportHeight = 0,
  cities,
  tiles = [],
  activeMarches = [],
  minX,
  maxX,
  minY,
  maxY,
  nowMs,
  labelRegistry,
}: DrawWorldCityLabelsParams): void {
  const tileMap = new Map(tiles.map((t) => [`${t.q},${t.r}`, t]));
  const hasViewport = viewportWidth > 0 && viewportHeight > 0;
  const safeLeft = 14;
  const safeRight = viewportWidth - 14;
  const safeTop = 108;
  const safeBottom = viewportHeight - 92;

  for (const city of cities) {
    const { x, y } = new HexCoord(city.centerQ, city.centerR).toPixel(hexSize);
    if (x < minX || x > maxX || y < minY || y > maxY) continue;

    const profile = getNpcCityProfile(city);
    const centerTile = tileMap.get(`${city.centerQ},${city.centerR}`) ?? null;
    const garrison = getCityGarrisonStatus({ city, centerTile, activeMarches });
    const isKing = city.tier <= 1;
    const lod = resolveMapLabelLod(zoom);
    const isStrategic = lod === "STRATEGIC";

    // 1. 황성 / 공성 중 성채 회전 아우라
    if (!isStrategic && (isKing || garrison.isUnderSiege)) {
      ctx.save();
      ctx.translate(x, y - 4);
      ctx.rotate((nowMs / (garrison.isUnderSiege ? 3800 : 7500)) % (Math.PI * 2));
      ctx.strokeStyle = garrison.isUnderSiege ? "rgba(251,146,60,0.88)" : "rgba(250,204,21,0.70)";
      ctx.lineWidth = garrison.isUnderSiege ? 2.2 : 1.6;
      ctx.setLineDash([7, 4]);
      ctx.beginPath();
      ctx.arc(0, 0, isKing ? 58 : 40, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 레퍼런스 스타일 초슬림 성채 명패: 천하결전 공식 레벨(20/15/10) 우선 반영
    const isZoomedOut = isStrategic;
    const s1LevelMatch = /^S1_LV(\d+)_/.exec(city.code);
    const displayLevel = s1LevelMatch ? Number(s1LevelMatch[1]) : profile.level;
    const cityTitle = `${displayLevel} ${city.name}`;
    ctx.font = isKing ? "900 11.5px sans-serif" : "bold 10.5px sans-serif";
    const labelW = Math.max(58, Math.ceil(ctx.measureText(cityTitle).width) + 14);
    const labelH = 18;
    let labelCenterX = x;
    let topY = y + (isKing ? hexSize * 1.15 : hexSize * 0.85);

    if (hasViewport) {
      const centerSx = viewportWidth / 2 + cameraX + x * zoom;
      const centerSy = viewportHeight / 2 + cameraY + y * zoom;
      if (centerSx < -60 || centerSx > viewportWidth + 60 || centerSy < 40 || centerSy > viewportHeight - 30) {
        continue;
      }
      const halfWpx = (labelW * zoom) / 2;
      const clampedSx = Math.max(safeLeft + halfWpx, Math.min(safeRight - halfWpx, centerSx));
      labelCenterX = (clampedSx - viewportWidth / 2 - cameraX) / zoom;

      const rawTopSy = viewportHeight / 2 + cameraY + topY * zoom;
      const labelHpx = labelH * zoom;
      const clampedTopSy = Math.max(safeTop, Math.min(safeBottom - labelHpx, rawTopSy));
      topY = (clampedTopSy - viewportHeight / 2 - cameraY) / zoom;
    }

    let leftX = labelCenterX - labelW / 2;
    if (labelRegistry) {
      const placed = labelRegistry.tryPlace(leftX, topY, labelW, labelH, {
        priority: LABEL_PRIORITY.SIEGE_TARGET,
        maxShiftSteps: 2,
        hideOnOverlap: !isKing && !isStrategic,
      });
      if (!placed) continue;
      leftX = placed.x;
      topY = placed.y;
      labelCenterX = leftX + labelW / 2;
    }

    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";

    // 공성/수성 중일 때만 이름 위에 아주 짧은 외곽선 상태/타이머 표시
    if (garrison.isUnderSiege || city.status === "HOLDING") {
      const subTxt =
        city.status === "HOLDING"
          ? formatShortTimer(getRemainingHoldSeconds(city, nowMs))
          : `공성 ${garrison.durabilityPct}%`;
      ctx.font = "900 9.5px monospace";
      ctx.lineWidth = 3;
      ctx.strokeStyle = "rgba(8, 12, 18, 0.92)";
      ctx.strokeText(subTxt, labelCenterX, topY - 7);
      ctx.fillStyle = "#FCA5A5";
      ctx.fillText(subTxt, labelCenterX, topY - 7);
    }

    // 성채 이름: 박스 없이 깔끔한 외곽선 1줄 (황성 금색 / 일반 성채 크림색)
    ctx.font = isKing ? "900 11.5px sans-serif" : "bold 10.5px sans-serif";
    ctx.lineWidth = 3.4;
    ctx.strokeStyle = "rgba(6, 10, 16, 0.94)";
    ctx.strokeText(cityTitle, labelCenterX, topY + labelH / 2);
    ctx.fillStyle = city.ownerPlayerId ? "#93C5FD" : isKing ? "#FEF08A" : "#F8FAFC";
    ctx.fillText(cityTitle, labelCenterX, topY + labelH / 2);

    // 공성 피해가 있을 때만 아주 얇은 3px 내구도 바 표시
    if (!isZoomedOut && garrison.durabilityPct < 100) {
      const barW = 46;
      const barX = labelCenterX - barW / 2;
      const barY = topY + labelH + 1;
      ctx.fillStyle = "rgba(0, 0, 0, 0.65)";
      ctx.fillRect(barX, barY, barW, 3);
      ctx.fillStyle = garrison.durabilityPct < 45 ? "#EF4444" : "#FACC15";
      ctx.fillRect(barX, barY, Math.max(2, (barW * garrison.durabilityPct) / 100), 3);
    }
    ctx.restore();
  }

  // 천하결전 9대 전략 관문 초슬림 황금/크림 명패 (현재 스트리밍 타일이 실제 PASS일 때만 표기)
  const gates = getCheonhaS1Gates(120);
  for (const gate of gates) {
    const gateTile = tileMap.get(`${gate.q},${gate.r}`);
    if (!gateTile || gateTile.terrain !== "PASS") continue;

    const { x, y } = new HexCoord(gate.q, gate.r).toPixel(hexSize);
    if (x < minX || x > maxX || y < minY || y > maxY) continue;

    const isCoreGate = gate.level >= 16;
    const gateTitle = `⛩ ${gate.level} ${gate.name}`;
    ctx.font = isCoreGate ? "900 10.5px sans-serif" : "bold 10px sans-serif";
    const labelW = Math.max(54, Math.ceil(ctx.measureText(gateTitle).width) + 12);
    const labelH = 16;
    let labelCenterX = x;
    let topY = y + hexSize * 0.72;

    if (hasViewport) {
      const centerSx = viewportWidth / 2 + cameraX + x * zoom;
      const centerSy = viewportHeight / 2 + cameraY + y * zoom;
      if (centerSx < -40 || centerSx > viewportWidth + 40 || centerSy < 40 || centerSy > viewportHeight - 30) {
        continue;
      }
      const halfWpx = (labelW * zoom) / 2;
      const clampedSx = Math.max(safeLeft + halfWpx, Math.min(safeRight - halfWpx, centerSx));
      labelCenterX = (clampedSx - viewportWidth / 2 - cameraX) / zoom;

      const rawTopSy = viewportHeight / 2 + cameraY + topY * zoom;
      const labelHpx = labelH * zoom;
      const clampedTopSy = Math.max(safeTop, Math.min(safeBottom - labelHpx, rawTopSy));
      topY = (clampedTopSy - viewportHeight / 2 - cameraY) / zoom;
    }

    let leftX = labelCenterX - labelW / 2;
    if (labelRegistry) {
      const placed = labelRegistry.tryPlace(leftX, topY, labelW, labelH, {
        priority: LABEL_PRIORITY.SIEGE_TARGET - 1,
        maxShiftSteps: 2,
        hideOnOverlap: true,
      });
      if (!placed) continue;
      leftX = placed.x;
      topY = placed.y;
      labelCenterX = leftX + labelW / 2;
    }

    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    ctx.font = isCoreGate ? "900 10.5px sans-serif" : "bold 10px sans-serif";
    ctx.lineWidth = 3.2;
    ctx.strokeStyle = "rgba(8, 12, 18, 0.94)";
    ctx.strokeText(gateTitle, labelCenterX, topY + labelH / 2);
    ctx.fillStyle = isCoreGate ? "#FDE047" : "#FDE68A";
    ctx.fillText(gateTitle, labelCenterX, topY + labelH / 2);
    ctx.restore();
  }
}
