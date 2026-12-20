import type { MarchEntity } from "@/domain/entities/game-models";

/**
 * 타일 위 실시간 교전(CLASH) GIF급 애니메이션 렌더러
 * - 좌우 격돌 흔들림 + 교차 쌍검 충돌 + 번쩍이는 검기 슬래시 + 불꽃 스파크 + 플로팅 피해 수치 + 승패 배너
 */
export function drawTileBattleClash(params: {
  readonly ctx: CanvasRenderingContext2D;
  readonly x: number;
  readonly y: number;
  readonly march: MarchEntity;
  readonly portraitImg: HTMLImageElement | null;
  readonly progress: number; // 0 ~ 1 (3.5초 교전 진행도)
  readonly nowMs: number;
}) {
  const { ctx, x, y, march, portraitImg, progress, nowMs } = params;
  const shakeX = Math.sin(nowMs / 35) * 4.5;
  const shakeY = Math.cos(nowMs / 45) * 2.5;
  const slashPhase = (nowMs / 280) % 1;
  const ringR = 14 + ((nowMs / 420) % 1) * 24;
  const ringAlpha = 1 - ((nowMs / 420) % 1);

  // 23차 #7: 3단계 전투 체감 연출 (1단계 개전 격돌+충돌 섬광 → 2단계 난전 공방 → 3단계 결착!)
  const stage = progress < 0.30 ? 1 : progress < 0.75 ? 2 : 3;
  const stageLabel =
    stage === 1 ? "① 개전 격돌!" : stage === 2 ? "② 난전 공방" : "③ 최종 결착";
  const clashImpulse = stage === 1 ? Math.max(0, 1 - progress / 0.3) : 0;

  ctx.save();

  // 1. 타일 충격파 링 + 1단계/3단계 백색-황금 타격 섬광
  ctx.strokeStyle =
    stage === 1
      ? `rgba(254, 240, 138, ${Math.min(0.95, ringAlpha + 0.25).toFixed(2)})`
      : `rgba(248, 113, 113, ${(ringAlpha * 0.85).toFixed(2)})`;
  ctx.lineWidth = stage === 1 ? 3.8 : 2.6;
  ctx.beginPath();
  ctx.arc(x, y, ringR * (stage === 1 ? 1.25 : 1), 0, Math.PI * 2);
  ctx.stroke();

  if (stage === 1 || stage === 3) {
    const flashAlpha = stage === 1 ? 0.35 + clashImpulse * 0.45 : 0.28 + 0.25 * Math.sin(nowMs / 65);
    const flashGrad = ctx.createRadialGradient(x + 2, y - 2, 2, x + 2, y - 2, 26);
    flashGrad.addColorStop(0, `rgba(255, 255, 255, ${flashAlpha.toFixed(2)})`);
    flashGrad.addColorStop(0.45, `rgba(253, 224, 71, ${(flashAlpha * 0.75).toFixed(2)})`);
    flashGrad.addColorStop(1, "rgba(251, 146, 60, 0)");
    ctx.fillStyle = flashGrad;
    ctx.beginPath();
    ctx.arc(x + 2, y - 2, 26, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. 좌우 양쪽 부대 충돌 돌진 모션 (1단계에서 중앙으로 쾅 격돌!)
  const approachGap = stage === 1 ? (1 - progress / 0.3) * 14 : 0;
  const ax = x - 8 - approachGap + shakeX;
  const ay = y - 2 + shakeY;
  const ex = x + 12 + approachGap - shakeX * 0.8;
  const ey = y - 2 - shakeY * 0.8;
  const r = 14;

  // 적 수비군 원형 방패 마커 (양쪽 부대 충돌 시각화)
  ctx.fillStyle = "#7F1D1D";
  ctx.beginPath();
  ctx.arc(ex, ey, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#FCA5A5";
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.fillStyle = "#FEF2F2";
  ctx.font = "900 9px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("적", ex, ey + 0.5);

  ctx.save();
  ctx.beginPath();
  ctx.arc(ax, ay, r, 0, Math.PI * 2);
  ctx.clip();
  if (portraitImg) {
    ctx.drawImage(portraitImg, ax - r, ay - r, r * 2, r * 2);
  } else {
    ctx.fillStyle = "#1E293B";
    ctx.fillRect(ax - r, ay - r, r * 2, r * 2);
  }
  ctx.restore();
  ctx.strokeStyle = "#FACC15";
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(ax, ay, r, 0, Math.PI * 2);
  ctx.stroke();

  // 3. 교차 쌍검 충돌 모션
  const swordSwing = Math.sin(nowMs / 75) * 0.42;
  for (const dir of [-1, 1] as const) {
    ctx.save();
    ctx.translate(x + 6, y - 4);
    ctx.rotate(dir * (0.62 + swordSwing));
    ctx.strokeStyle = "#F8FAFC";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(0, 10);
    ctx.lineTo(0, -14);
    ctx.stroke();
    ctx.strokeStyle = "#FACC15";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-4, 5);
    ctx.lineTo(4, 5);
    ctx.stroke();
    ctx.restore();
  }

  // 4. 번쩍이는 검기 슬래시 & 10개 불꽃 스파크 파티클
  ctx.strokeStyle = `rgba(254, 240, 138, ${1 - slashPhase})`;
  ctx.lineWidth = 3.2 * (1 - slashPhase);
  ctx.beginPath();
  ctx.arc(x + 4, y - 3, 18, -0.8 + slashPhase * 1.4, 0.7 + slashPhase * 1.4);
  ctx.stroke();

  for (let i = 0; i < 10; i++) {
    const p = ((nowMs / 360) + i * 0.13) % 1;
    const ang = i * 0.63 + 0.3;
    const dist = 6 + p * 22;
    ctx.fillStyle = i % 2 === 0 ? `rgba(251, 146, 60, ${1 - p})` : `rgba(254, 240, 138, ${1 - p})`;
    ctx.beginPath();
    ctx.arc(x + 4 + Math.cos(ang) * dist, y - 3 + Math.sin(ang) * dist, 2.2 * (1 - p * 0.5), 0, Math.PI * 2);
    ctx.fill();
  }

  // 5. 플로팅 피해 수치 (-284, 전법! -490)
  const dmgCycle = Math.floor(nowMs / 520) % 3;
  const floatP = (nowMs % 520) / 520;
  const dmgLabels = ["-245", "전법! -480", "-192"];
  ctx.fillStyle = dmgCycle === 1 ? `rgba(253, 224, 71, ${1 - floatP})` : `rgba(248, 113, 113, ${1 - floatP})`;
  ctx.font = dmgCycle === 1 ? "900 11px sans-serif" : "bold 10px monospace";
  ctx.textAlign = "center";
  ctx.fillText(dmgLabels[dmgCycle] ?? "-210", x + 10, y - 18 - floatP * 18);

  // 6. 상단 교전 게이지 or 막판 승패 배너
  if (progress >= 0.76) {
    const win = march.battleOutcome === "VICTORY";
    const banner = win ? "점령 성공!" : "교전 종료 · 퇴각";
    ctx.fillStyle = win ? "rgba(6, 78, 59, 0.95)" : "rgba(127, 29, 29, 0.95)";
    ctx.beginPath();
    ctx.roundRect(x - 36, y - 38, 72, 17, 4);
    ctx.fill();
    ctx.strokeStyle = win ? "#34D399" : "#F87171";
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "bold 9.5px sans-serif";
    ctx.textBaseline = "middle";
    ctx.fillText(banner, x, y - 29.5);
  } else {
    ctx.fillStyle = "rgba(15, 23, 42, 0.9)";
    ctx.beginPath();
    ctx.roundRect(x - 28, y + 17, 56, 13, 3);
    ctx.fill();
    ctx.fillStyle = "#EF4444";
    ctx.fillRect(x - 26, y + 26, Math.round(52 * progress), 2.5);
    ctx.fillStyle = "#FECACA";
    ctx.font = "bold 8.5px sans-serif";
    ctx.textBaseline = "middle";
    ctx.fillText(stageLabel, x, y + 22);
  }

  ctx.restore();
}
