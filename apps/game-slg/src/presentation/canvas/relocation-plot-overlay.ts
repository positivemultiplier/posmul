/**
 * 《삼국지: 천하결전》 월드맵 위 건설 중 / 완공된 '부지' 아이소메트릭 공사장 + [🔨 부지] 이름표 오버레이
 */

import { MAP_HEX_SIZE, resolveFocusWorldPixel } from "./map-projection";

export interface RelocationPlotCanvasMarker {
  readonly q: number;
  readonly r: number;
  readonly startedAtMs: number;
  readonly completesAtMs: number;
  readonly ownerName: string;
  readonly allianceTag?: string | null;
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
  if (x < minX - 160 || x > maxX + 160 || y < minY - 160 || y > maxY + 160) return;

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

  // 1) 부지 2x2 마름모 토지 경계선 (천하결전 보라/금 테두리) + 다져진 흙 터
  drawDiamond(ctx, x, y, rx, ry);
  const dirtGrad = ctx.createRadialGradient(x, y, rx * 0.1, x, y, rx * 0.98);
  dirtGrad.addColorStop(0, "#C9B08A");
  dirtGrad.addColorStop(0.68, "#A98F6B");
  dirtGrad.addColorStop(1, "#7F6A4F");
  ctx.fillStyle = dirtGrad;
  ctx.fill();
  ctx.strokeStyle = isReady ? "rgba(250, 204, 21, 0.92)" : "rgba(168, 85, 247, 0.88)";
  ctx.lineWidth = isReady ? 2.4 : 2.0;
  ctx.stroke();

  // 내부 석재 기초 바닥판 (중앙 마름모)
  drawDiamond(ctx, x, y + 2, rx * 0.56, ry * 0.56);
  ctx.fillStyle = "rgba(218, 206, 184, 0.88)";
  ctx.fill();
  ctx.strokeStyle = "rgba(104, 86, 62, 0.72)";
  ctx.lineWidth = 1.1;
  ctx.stroke();

  // 2) 아이소메트릭 목조 비계(Scaffolding) 기둥 + 가로 들보 + 목재 더미
  const corners = [
    { cx: x - rx * 0.48, cy: y - ry * 0.16, h: 17 },
    { cx: x + rx * 0.44, cy: y - ry * 0.14, h: 19 },
    { cx: x - rx * 0.18, cy: y - ry * 0.44, h: 16 },
    { cx: x + rx * 0.18, cy: y + ry * 0.36, h: 15 },
    { cx: x - rx * 0.34, cy: y + ry * 0.24, h: 14 },
  ];

  // 그림자
  ctx.fillStyle = "rgba(20, 14, 8, 0.28)";
  for (const c of corners) {
    ctx.beginPath();
    ctx.ellipse(c.cx + 5, c.cy + 2, 7, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // 목조 기둥 & 가로 비계대
  ctx.strokeStyle = "#5B3B1E";
  ctx.lineWidth = 2.4;
  ctx.lineCap = "round";
  for (const c of corners) {
    ctx.beginPath();
    ctx.moveTo(c.cx, c.cy);
    ctx.lineTo(c.cx, c.cy - c.h);
    ctx.stroke();

    // 가로 보강목
    ctx.strokeStyle = "#8C5E32";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(c.cx - 6, c.cy - c.h * 0.65);
    ctx.lineTo(c.cx + 6, c.cy - c.h * 0.65);
    ctx.stroke();
    ctx.strokeStyle = "#5B3B1E";
    ctx.lineWidth = 2.4;
  }

  // 상단 연결 들보 (비계 틀)
  ctx.strokeStyle = "#9C6B3B";
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(corners[0]!.cx, corners[0]!.cy - corners[0]!.h * 0.85);
  ctx.lineTo(corners[2]!.cx, corners[2]!.cy - corners[2]!.h * 0.85);
  ctx.lineTo(corners[1]!.cx, corners[1]!.cy - corners[1]!.h * 0.85);
  ctx.stroke();

  // 우측 목재 자재 더미
  ctx.fillStyle = "#7D4F28";
  ctx.fillRect(x + rx * 0.18, y + ry * 0.06, 12, 3.2);
  ctx.fillStyle = "#A46F3E";
  ctx.fillRect(x + rx * 0.20, y + ry * 0.06 - 3, 10, 2.8);

  // 건설 중 은은한 펄스 링 (완공 시 황금 링)
  const pulse = 0.5 + 0.5 * Math.sin(nowMs * 0.005);
  ctx.strokeStyle = isReady
    ? `rgba(250, 204, 21, ${0.55 + pulse * 0.35})`
    : `rgba(192, 132, 252, ${0.42 + pulse * 0.3})`;
  ctx.lineWidth = 1.6;
  drawDiamond(ctx, x, y, rx * (1.03 + pulse * 0.03), ry * (1.03 + pulse * 0.03));
  ctx.stroke();

  // 3) 천하결전 스타일 상단 [🔨 부지] 이름표 배너 + 녹색 내구도 바 (1000/1000)
  const labelY = y - ry - 18;
  const pillW = isReady ? 94 : 108;
  const pillH = 22;
  const pillX = x - pillW / 2;

  // 다크 슬레이트 배너 배경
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

  // 망치 아이콘 (간결한 벡터)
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
