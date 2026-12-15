import type { CityEntity, HexTileEntity, MarchEntity } from "@/domain/entities/game-models";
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
    const isDetail = lod === "DETAIL";
    // 건물 본체·성벽을 가리지 않도록 성벽 하단 바깥쪽 오프셋
    const offsetY = isKing ? hexSize * 1.65 : city.tier === 2 ? hexSize * 1.2 : hexSize * 0.98;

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

    // 1-b. 공성 교전 중 상단 라이브 화염 배지 (이름표·병력수와 겹치지 않게 상단 독립 슬롯 + 충돌 검사!)
    if (!isStrategic && garrison.isUnderSiege) {
      const pulse = 0.78 + 0.22 * Math.sin(nowMs / 180);
      const badgeText = `🔥 공성 교전 중 · 내구 ${garrison.durabilityPct}%`;
      ctx.save();
      ctx.font = "900 9.5px sans-serif";
      const bw = Math.max(108, Math.ceil(ctx.measureText(badgeText).width) + 14);
      const bh = 18;
      const desiredBx = x - bw / 2;
      const desiredBy = y - (isKing ? 84 : 62) - bh / 2;
      const placedBadge = labelRegistry
        ? labelRegistry.tryPlace(desiredBx, desiredBy, bw, bh, {
            priority: LABEL_PRIORITY.SIEGE_TARGET,
            maxShiftSteps: 2,
            hideOnOverlap: true,
            preferUpFirst: true,
          })
        : { x: desiredBx, y: desiredBy };
      if (placedBadge) {
        ctx.fillStyle = `rgba(127, 29, 29, ${pulse.toFixed(2)})`;
        ctx.beginPath();
        ctx.roundRect(placedBadge.x, placedBadge.y, bw, bh, 4);
        ctx.fill();
        ctx.strokeStyle = "#FDBA74";
        ctx.lineWidth = 1.3;
        ctx.stroke();
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = "#FEF3C7";
        ctx.fillText(badgeText, placedBadge.x + bw / 2, placedBadge.y + bh / 2);
      }
      ctx.restore();
    }

    // 2. 확대 줌(DETAIL, >= 1.25x) 전용 좌측 성곽 외곽 성문 서브 배지 (예: "13 서성문")
    if (isDetail) {
      const primaryGate = profile.gateLabel.split("·")[0]?.trim() || "서성문";
      const gateTag = `${profile.level} ${primaryGate}`;
      ctx.save();
      ctx.font = "bold 8.5px sans-serif";
      const gateW = Math.max(48, Math.ceil(ctx.measureText(gateTag).width) + 12);
      const gx = x - (isKing ? 72 : 52);
      const gy = y - (isKing ? 22 : 16);

      ctx.fillStyle = "rgba(18, 24, 34, 0.88)";
      ctx.beginPath();
      ctx.roundRect(gx - gateW / 2, gy - 8, gateW, 15, 3);
      ctx.fill();
      ctx.strokeStyle = "rgba(189, 160, 110, 0.62)";
      ctx.lineWidth = 0.9;
      ctx.stroke();

      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#E9DFC8";
      ctx.fillText(gateTag, gx, gy - 0.5);
      ctx.restore();
    }

    // 3. 성채 메인 명패 (B-4: 원거리 줌에서도 레벨 배지 + 이름 표시! D-9: 이름표 위 상태 배지, D-10: 원형 세력 아이콘 통일)
    const isZoomedOut = isStrategic;
    const labelW = isZoomedOut ? (isKing ? 114 : 102) : isKing ? 128 : 114;
    const labelH = isZoomedOut ? 22 : 36;
    let labelCenterX = x;
    let topY = y + offsetY;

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

    // D-9 & B-5: 이름표 위 상태 배지 (집결 중 / 공성 중 / 수성 중 / 기부확정)
    const cityStatusTag =
      garrison.isUnderSiege
        ? { text: "공성 중", color: "#FB923C", bg: "rgba(127, 29, 29, 0.92)" }
        : city.status === "HOLDING"
          ? { text: "수성 중", color: "#FCA5A5", bg: "rgba(69, 10, 10, 0.90)" }
          : city.status === "DONATED"
            ? { text: "기부확정", color: "#6EE7B7", bg: "rgba(6, 78, 59, 0.90)" }
            : garrison.activeSiegeMarchCount > 0
              ? { text: "집결 중", color: "#FDBA74", bg: "rgba(124, 45, 18, 0.92)" }
              : null;

    ctx.save();
    if (cityStatusTag) {
      ctx.font = "900 8.5px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      if (isZoomedOut) {
        // B-5: 원거리에서는 상태 문구를 색 글자로 잔존!
        ctx.lineWidth = 2.6;
        ctx.strokeStyle = "rgba(10, 14, 22, 0.92)";
        ctx.strokeText(cityStatusTag.text, labelCenterX, topY - 8);
        ctx.fillStyle = cityStatusTag.color;
        ctx.fillText(cityStatusTag.text, labelCenterX, topY - 8);
      } else {
        // D-9: 기본/확대에서는 이름표 바로 위 상태 배지!
        const sw = Math.max(44, Math.ceil(ctx.measureText(cityStatusTag.text).width) + 10);
        const sx = labelCenterX - sw / 2;
        const sy = topY - 14;
        ctx.fillStyle = cityStatusTag.bg;
        ctx.beginPath();
        ctx.roundRect(sx, sy, sw, 12.5, 6);
        ctx.fill();
        ctx.strokeStyle = cityStatusTag.color;
        ctx.lineWidth = 1.0;
        ctx.stroke();
        ctx.fillStyle = cityStatusTag.color;
        ctx.fillText(cityStatusTag.text, labelCenterX, sy + 6.4);
      }
    }

    ctx.fillStyle = "rgba(16, 22, 30, 0.95)";
    ctx.beginPath();
    ctx.roundRect(leftX, topY, labelW, labelH, 4);
    ctx.fill();
    ctx.strokeStyle = garrison.isUnderSiege ? "#FB923C" : "#DFC186";
    ctx.lineWidth = garrison.isUnderSiege ? 1.6 : 1.3;
    ctx.stroke();

    // D-10: 좌측 원형 세력 아이콘 통일 (황성 금색 / 점령 세력색)
    const factionCircleR = isZoomedOut ? 7.5 : 8.5;
    const factionCircleX = leftX + factionCircleR + 4;
    const factionCircleY = topY + (isZoomedOut ? labelH / 2 : 10);
    ctx.fillStyle = city.ownerPlayerId ? "#2563EB" : isKing ? "#B45309" : "#475569";
    ctx.beginPath();
    ctx.arc(factionCircleX, factionCircleY, factionCircleR, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#FEF08A";
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#FFFBEB";
    ctx.font = "900 8px sans-serif";
    ctx.fillText(city.ownerPlayerId ? "점" : isKing ? "황" : "성", factionCircleX, factionCircleY + 0.3);

    // B-4: 원거리(축소) 줌에서는 [레벨 배지 + 성 이름] 표시!
    if (isZoomedOut) {
      const lvX = factionCircleX + factionCircleR + 4;
      const lvW = 24;
      ctx.fillStyle = isKing ? "rgba(180, 122, 24, 0.92)" : "rgba(49, 59, 74, 0.95)";
      ctx.beginPath();
      ctx.roundRect(lvX, topY + 4, lvW, 14, 2);
      ctx.fill();
      ctx.fillStyle = "#FEF08A";
      ctx.font = "900 9px monospace";
      ctx.fillText(`L${profile.level}`, lvX + lvW / 2, topY + 11.2);

      ctx.fillStyle = "#FFF7E2";
      ctx.font = isKing ? "900 10.5px sans-serif" : "bold 10px sans-serif";
      const nameStartX = lvX + lvW + 3;
      const nameCenterX = nameStartX + (leftX + labelW - nameStartX) / 2;
      ctx.fillText(city.name, nameCenterX, topY + labelH / 2 + 0.4);
      ctx.restore();
      continue;
    }

    // 좌측 레벨 금빛 배지 칸 (기본/확대 줌 전용)
    const lvBoxX = factionCircleX + factionCircleR + 4;
    const lvBoxW = 22;
    ctx.fillStyle = isKing ? "rgba(180, 122, 24, 0.88)" : "rgba(49, 59, 74, 0.95)";
    ctx.beginPath();
    ctx.roundRect(lvBoxX, topY + 3, lvBoxW, 14, 2);
    ctx.fill();

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#FFF7D6";
    ctx.font = "900 9px monospace";
    ctx.fillText(`${profile.level}`, lvBoxX + lvBoxW / 2, topY + 10);

    // 성 이름
    ctx.fillStyle = "#FFF7E2";
    ctx.font = isKing ? "bold 10.5px sans-serif" : "bold 10px sans-serif";
    const nameX = lvBoxX + lvBoxW + 2;
    ctx.fillText(city.name, nameX + (leftX + labelW - nameX) / 2, topY + 10);

    // 중단 상태 & 주둔 수비군 표시
    if (city.status === "HOLDING") {
      const remain = getRemainingHoldSeconds(city, nowMs);
      ctx.fillStyle = "#FCA5A5";
      ctx.font = "bold 8.5px monospace";
      ctx.fillText(`수성 ${formatShortTimer(remain)} · 수비 ${garrison.aliveSquads}부대`, labelCenterX, topY + 21.5);
    } else if (city.status === "DONATED") {
      ctx.fillStyle = "#6EE7B7";
      ctx.font = "bold 8.5px sans-serif";
      ctx.fillText(`기부확정 · 수비 ${garrison.aliveSquads}부대`, labelCenterX, topY + 21.5);
    } else {
      ctx.fillStyle = garrison.isUnderSiege ? "#FDBA74" : "#F0D395";
      ctx.font = "bold 8.5px sans-serif";
      ctx.fillText(
        `수비 ${garrison.aliveSquads}/${garrison.totalSquads}부대 · ${isKing ? "5×5" : "3×3"}`,
        labelCenterX,
        topY + 21.5
      );
    }

    // 최하단 성벽 내구도 미니 게이지 바
    const barX = leftX + 5;
    const barY = topY + 29;
    const barW = labelW - 10;
    ctx.fillStyle = "rgba(0, 0, 0, 0.65)";
    ctx.fillRect(barX, barY, barW, 3.5);
    ctx.fillStyle =
      garrison.durabilityPct < 45
        ? "#EF4444"
        : garrison.durabilityPct < 80
          ? "#F97316"
          : "#FACC15";
    ctx.fillRect(barX, barY, Math.max(2, (barW * garrison.durabilityPct) / 100), 3.5);

    // 4. 확대 줌(DETAIL, >= 1.25x) 전용 성채 고유 전략 특성 금빛 타이틀
    if (isDetail) {
      ctx.font = "900 10px sans-serif";
      ctx.lineWidth = 3;
      ctx.strokeStyle = "rgba(10, 12, 16, 0.92)";
      ctx.strokeText(profile.traitTitle, labelCenterX, topY + labelH + 10);
      ctx.fillStyle = "#F6D992";
      ctx.fillText(profile.traitTitle, labelCenterX, topY + labelH + 10);
    }
    ctx.restore();
  }
}
