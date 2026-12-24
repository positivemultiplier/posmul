/**
 * 《삼국지: 천하결전》 월드맵 위 2×2 건설 중 / 완공된 '부지' 전용 스프라이트 + [🔨 부지] 이름표 오버레이
 */

import { MUSE_PROP_ANCHOR_Y, MUSE_SQUARE_ASSETS } from "../assets/muse-square-assets";
import { MAP_HEX_SIZE, resolveFocusWorldPixel } from "./map-projection";

export interface RelocationPlotCanvasMarker {
  readonly q: number;
  readonly r: number;
  readonly startedAtMs: number;
  readonly completesAtMs: number;
  readonly ownerName: string;
  readonly allianceTag?: string | null;
}

let cachedPlotSprite: HTMLImageElement | "LOADING" | "ERROR" | null = null;

function getRelocationPlotSprite(): HTMLImageElement | null {
  if (typeof window === "undefined") return null;
  if (cachedPlotSprite instanceof HTMLImageElement) return cachedPlotSprite;
  if (cachedPlotSprite === "LOADING" || cachedPlotSprite === "ERROR") return null;
  cachedPlotSprite = "LOADING";
  const img = new Image();
  img.onload = () => {
    cachedPlotSprite = img;
  };
  img.onerror = () => {
    cachedPlotSprite = "ERROR";
  };
  img.src = MUSE_SQUARE_ASSETS.relocationPlot2x2;
  return null;
}

function drawDiamond(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number
) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - ry);
  ctx.lineTo(cx + rx, cy);
  ctx.lineTo(cx, cy + ry);
  ctx.lineTo(cx - rx, cy);
  ctx.closePath();
}

export function drawRelocationPlotOverlay(params: {
  readonly ctx: CanvasRenderingContext2D;
  readonly plot: RelocationPlotCanvasMarker;
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
  readonly nowMs: number;
}) {
  const { ctx, plot, minX, maxX, minY, maxY, nowMs } = params;
  // 유저 주성과 동일한 2×2 영역 ([q..q+1] × [r..r+1]) 정중앙에 0px 오차로 착지
  const { x, y } = resolveFocusWorldPixel(
    { q: plot.q, r: plot.r, centerSpan2x2: true },
    MAP_HEX_SIZE
  );
  if (x < minX - 180 || x > maxX + 180 || y < minY - 180 || y > maxY + 180) return;

  const isReady = nowMs >= plot.completesAtMs;
  const remSec = Math.max(0, Math.ceil((plot.completesAtMs - nowMs) / 1000));
  const remMin = Math.floor(remSec / 60);
  const remS = remSec % 60;
  const timerText = isReady
    ? "완공"
    : `${String(remMin).padStart(2, "0")}:${String(remS).padStart(2, "0")}`;

  // 2×2 사각 다이아몬드 정확 규격: 가로 반경 = 2 * MAP_HEX_SIZE (88px), 세로 반경 = 1 * MAP_HEX_SIZE (44px)
  const rx = MAP_HEX_SIZE * 1.96;
  const ry = MAP_HEX_SIZE * 0.98;

  ctx.save();

  // 1) 2×2 영지 경계선 (천하결전 보라/황금 테두리) + 은은한 펄스
  const pulse = 0.5 + 0.5 * Math.sin(nowMs * 0.005);
  drawDiamond(ctx, x, y, rx, ry);
  ctx.fillStyle = "rgba(148, 124, 92, 0.28)";
  ctx.fill();
  ctx.strokeStyle = isReady
    ? `rgba(250, 204, 21, ${0.72 + pulse * 0.25})`
    : `rgba(168, 85, 247, ${0.72 + pulse * 0.24})`;
  ctx.lineWidth = isReady ? 2.4 : 2.0;
  ctx.stroke();

  // 2) 전용 2×2 아이소메트릭 부지 공사장 투명 PNG 스프라이트 (y=0.825 앵커 정확 착지)
  const plotImg = getRelocationPlotSprite();
  if (plotImg) {
    const drawSize = MAP_HEX_SIZE * 2 * 2.04;
    const anchorY = y + MAP_HEX_SIZE * 0.98;
    ctx.drawImage(
      plotImg,
      x - drawSize / 2,
      anchorY - drawSize * MUSE_PROP_ANCHOR_Y,
      drawSize,
      drawSize
    );
  } else {
    // 이미지 로딩 직전 1프레임용 목조 기초 폴백
    drawDiamond(ctx, x, y, rx * 0.72, ry * 0.72);
    ctx.fillStyle = "rgba(196, 174, 138, 0.85)";
    ctx.fill();
    ctx.strokeStyle = "#6B4F32";
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }

  // 3) 천하결전 스타일 상단 [🔨 부지] 이름표 배너 + 녹색 내구도 바 (1000/1000)
  const labelY = y - ry - 16;
  const pillW = isReady ? 94 : 108;
  const pillH = 22;
  const pillX = x - pillW / 2;

  ctx.fillStyle = "rgba(22, 26, 35, 0.92)";
  ctx.beginPath();
  ctx.roundRect(pillX, labelY - pillH / 2, pillW, pillH, 4);
  ctx.fill();
  ctx.strokeStyle = isReady ? "rgba(250, 204, 21, 0.85)" : "rgba(168, 85, 247, 0.85)";
  ctx.lineWidth = 1.3;
  ctx.stroke();

  // 좌측 원형 망치 배지
  const badgeX = pillX + 11;
  ctx.fillStyle = isReady ? "#854D0E" : "#4C1D95";
  ctx.beginPath();
  ctx.arc(badgeX, labelY, 9.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#E9D5A1";
  ctx.lineWidth = 1.1;
  ctx.stroke();

  ctx.strokeStyle = "#FEF3C7";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(badgeX - 3, labelY + 3.5);
  ctx.lineTo(badgeX + 2.5, labelY - 2);
  ctx.stroke();
  ctx.fillStyle = "#FDE68A";
  ctx.fillRect(badgeX + 0.5, labelY - 5, 5.2, 3.2);

  // "부지" + 타이머/완공 텍스트
  ctx.font = "bold 10.5px sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#F5E6C4";
  ctx.fillText("부지", pillX + 25, labelY + 0.5);

  ctx.font = "bold 9px monospace";
  ctx.textAlign = "right";
  ctx.fillStyle = isReady ? "#4ADE80" : "#DDD6FE";
  ctx.fillText(timerText, pillX + pillW - 7, labelY + 0.5);

  // 내구도 녹색 바 (1000/1000)
  const barW = pillW - 10;
  const barH = 4;
  const barX = x - barW / 2;
  const barY = labelY + pillH / 2 + 2;
  ctx.fillStyle = "rgba(10, 14, 20, 0.88)";
  ctx.fillRect(barX, barY, barW, barH);
  ctx.fillStyle = "#22C55E";
  ctx.fillRect(barX + 0.5, barY + 0.5, barW - 1, barH - 1);

  ctx.restore();
}
