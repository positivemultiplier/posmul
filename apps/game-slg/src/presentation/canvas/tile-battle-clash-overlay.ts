import type { MarchEntity } from "@/domain/entities/game-models";

/**
 * 타일 위 실시간 교전(CLASH) GIF급 애니메이션 렌더러 (순수 2D Canvas)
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

  const stage = progress < 0.30 ? 1 : progress < 0.75 ? 2 : 3;
  const stageLabel =
    stage === 1 ? "① 개전 격돌!" : stage === 2 ? "② 난전 공방" : "③ 최종 결착";
  const clashImpulse = stage === 1 ? Math.max(0, 1 - progress / 0.3) : 0;

  ctx.save();

  // 1. 2:1 등각 바닥 충격파 링 2겹 + 1단계/3단계 백색-황금 타격 섬광 + 전장 먼지 연기
  ctx.strokeStyle =
    stage === 1
      ? `rgba(254, 240, 138, ${Math.min(0.95, ringAlpha + 0.25).toFixed(2)})`
      : `rgba(248, 113, 113, ${(ringAlpha * 0.85).toFixed(2)})`;
  ctx.lineWidth = stage === 1 ? 3.4 : 2.4;
  const isoR = ringR * (stage === 1 ? 1.32 : 1.08);
  ctx.beginPath();
  ctx.ellipse(x, y + 6, isoR, isoR * 0.5, 0, 0, Math.PI * 2);
  ctx.stroke();

  // 보조 내측 잔향 링
  const innerP = ((nowMs / 420) + 0.48) % 1;
  const innerR = 10 + innerP * 20;
  ctx.strokeStyle = `rgba(251, 146, 60, ${((1 - innerP) * 0.55).toFixed(2)})`;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(x, y + 6, innerR, innerR * 0.5, 0, 0, Math.PI * 2);
  ctx.stroke();

  // 전장 먼지·화염 연기 기둥 (바닥에서 은은히 피어오름)
  for (let s = 0; s < 4; s++) {
    const sp = ((nowMs / 680) + s * 0.25) % 1;
    const sx = x + Math.sin(s * 2.1 + sp * 2.4) * (10 + sp * 10);
    const sy = y + 4 - sp * 24;
    const sr = 5 + sp * 9;
    ctx.fillStyle = `rgba(45, 38, 32, ${((1 - sp) * 0.34).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }

  if (stage === 1 || stage === 3) {
    const flashAlpha = stage === 1 ? 0.35 + clashImpulse * 0.45 : 0.28 + 0.25 * Math.sin(nowMs / 65);
    const flashGrad = ctx.createRadialGradient(x + 2, y - 2, 2, x + 2, y - 2, 28);
    flashGrad.addColorStop(0, `rgba(255, 255, 255, ${flashAlpha.toFixed(2)})`);
    flashGrad.addColorStop(0.45, `rgba(253, 224, 71, ${(flashAlpha * 0.75).toFixed(2)})`);
    flashGrad.addColorStop(1, "rgba(251, 146, 60, 0)");
    ctx.fillStyle = flashGrad;
    ctx.beginPath();
    ctx.arc(x + 2, y - 2, 28, 0, Math.PI * 2);
    ctx.fill();
  }

  // 1.5 포물선 화살비 아크 (개전/난전 구간 양측 교차 사격)
  if (stage <= 2) {
    ctx.lineCap = "round";
    for (let a = 0; a < 4; a++) {
      const ap = ((nowMs / 440) + a * 0.24) % 1;
      const dir = a % 2 === 0 ? 1 : -1;
      const sx = x - dir * 30;
      const exA = x + dir * 16;
      const sy = y - 6 + (a - 1.5) * 3;
      const eyA = y + 2 + (a - 1.5) * 2;
      const cxA = (sx + exA) * 0.5;
      const cyA = Math.min(sy, eyA) - 26 - (a % 2) * 6;
      const t0 = Math.max(0, ap - 0.16);
      const t1 = ap;
      const pt = (t: number) => ({
        px: (1 - t) * (1 - t) * sx + 2 * (1 - t) * t * cxA + t * t * exA,
        py: (1 - t) * (1 - t) * sy + 2 * (1 - t) * t * cyA + t * t * eyA,
      });
      const p0 = pt(t0);
      const p1 = pt(t1);
      const arrowAlpha = Math.sin(ap * Math.PI) * 0.88;
      ctx.strokeStyle = dir > 0
        ? `rgba(254, 240, 138, ${arrowAlpha.toFixed(2)})`
        : `rgba(252, 165, 165, ${arrowAlpha.toFixed(2)})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(p0.px, p0.py);
      ctx.lineTo(p1.px, p1.py);
      ctx.stroke();
    }
  }

  // 2. 좌우 양쪽 부대 충돌 돌진 모션
  const approachGap = stage === 1 ? (1 - progress / 0.3) * 14 : 0;
  const ax = x - 8 - approachGap + shakeX;
  const ay = y - 2 + shakeY;
  const ex = x + 12 + approachGap - shakeX * 0.8;
  const ey = y - 2 - shakeY * 0.8;
  const r = 14;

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
  const swordSwing = Math.sin(nowMs / 68) * 0.56;
  const clashImpact = Math.abs(Math.sin(nowMs / 68)) < 0.25 ? 1 : 0;
  for (const dir of [-1, 1] as const) {
    ctx.save();
    ctx.translate(x + 2, y - 5);
    ctx.rotate(dir * (0.58 + swordSwing));
    ctx.strokeStyle = "#0F172A";
    ctx.lineWidth = 5.2;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, 13);
    ctx.lineTo(0, -19);
    ctx.stroke();
    ctx.strokeStyle = clashImpact ? "#FEF08A" : "#F8FAFC";
    ctx.lineWidth = 3.0;
    ctx.beginPath();
    ctx.moveTo(0, 12);
    ctx.lineTo(0, -18);
    ctx.stroke();
    ctx.strokeStyle = "#FACC15";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-6, 5);
    ctx.lineTo(6, 5);
    ctx.stroke();
    ctx.restore();
  }

  // 4. 번쩍이는 검기 슬래시 & 14개 방향성 고속 불꽃 스파크 스트릭
  ctx.strokeStyle = `rgba(254, 240, 138, ${Math.min(1, (1 - slashPhase) + 0.18).toFixed(2)})`;
  ctx.lineWidth = 3.8 * (1 - slashPhase * 0.7);
  ctx.beginPath();
  ctx.arc(x + 2, y - 4, 21, -0.9 + slashPhase * 1.6, 0.8 + slashPhase * 1.6);
  ctx.stroke();

  ctx.lineCap = "round";
  for (let i = 0; i < 14; i++) {
    const p = ((nowMs / 320) + i * 0.11) % 1;
    const ang = i * 0.48 + 0.2;
    const d0 = 4 + p * 22;
    const d1 = d0 + 6.5 * (1 - p * 0.5);
    ctx.strokeStyle = i % 2 === 0
      ? `rgba(251, 146, 60, ${(1 - p).toFixed(2)})`
      : `rgba(254, 240, 138, ${(1 - p).toFixed(2)})`;
    ctx.lineWidth = Math.max(1.0, 2.4 * (1 - p * 0.6));
    ctx.beginPath();
    ctx.moveTo(x + 2 + Math.cos(ang) * d0, y - 4 + Math.sin(ang) * d0);
    ctx.lineTo(x + 2 + Math.cos(ang) * d1, y - 4 + Math.sin(ang) * d1);
    ctx.stroke();
  }

  // 5. 실시간 아군 vs 적군 병력(HP) 감소 바
  const bp = march.battlePreview;
  if (bp) {
    const easeP = Math.min(1, progress * 1.05);
    const curAtk = Math.round(bp.attackerStartTroops - (bp.attackerStartTroops - bp.attackerEndTroops) * easeP);
    const curDef = Math.round(bp.defenderStartTroops - (bp.defenderStartTroops - bp.defenderEndTroops) * easeP);
    const atkRatio = Math.max(0, Math.min(1, curAtk / Math.max(1, bp.attackerStartTroops)));
    const defRatio = Math.max(0, Math.min(1, curDef / Math.max(1, bp.defenderStartTroops)));

    ctx.fillStyle = "rgba(8, 13, 22, 0.92)";
    ctx.beginPath();
    ctx.roundRect(x - 46, y + 17, 92, 22, 4);
    ctx.fill();
    ctx.strokeStyle = "rgba(250, 204, 21, 0.55)";
    ctx.lineWidth = 1.0;
    ctx.stroke();

    ctx.fillStyle = "#1E293B";
    ctx.fillRect(x - 42, y + 20, 39, 5);
    ctx.fillStyle = "#38BDF8";
    ctx.fillRect(x - 42, y + 20, Math.round(39 * atkRatio), 5);
    ctx.fillStyle = "#1E293B";
    ctx.fillRect(x + 3, y + 20, 39, 5);
    ctx.fillStyle = "#F87171";
    ctx.fillRect(x + 3, y + 20, Math.round(39 * defRatio), 5);

    ctx.font = "bold 8px monospace";
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillStyle = "#BAE6FD";
    ctx.fillText(`아 ${curAtk}`, x - 42, y + 32);
    ctx.textAlign = "right";
    ctx.fillStyle = "#FECACA";
    ctx.fillText(`적 ${curDef}`, x + 42, y + 32);

    if (progress >= 0.24 && progress <= 0.72) {
      const skillTxt = `⚡ ${bp.skillCallout}`;
      ctx.font = "900 9px sans-serif";
      const sw = Math.max(76, Math.ceil(ctx.measureText(skillTxt).width) + 14);
      ctx.fillStyle = "rgba(120, 53, 15, 0.96)";
      ctx.beginPath();
      ctx.roundRect(x - sw / 2, y - 42, sw, 17, 4);
      ctx.fill();
      ctx.strokeStyle = "#FDE047";
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = "#FEF08A";
      ctx.textAlign = "center";
      ctx.fillText(skillTxt, x, y - 33.5);
    }
  }

  // 6. 플로팅 피해 수치
  const dmgCycle = Math.floor(nowMs / 460) % 3;
  const floatP = (nowMs % 460) / 460;
  const baseStepDmg = bp
    ? Math.max(40, Math.round((bp.defenderStartTroops - bp.defenderEndTroops) / 4))
    : 220;
  const dmgLabels = [`-${baseStepDmg}`, `전법! -${Math.round(baseStepDmg * 1.6)}`, `-${Math.round(baseStepDmg * 0.85)}`];
  ctx.fillStyle = dmgCycle === 1 ? `rgba(253, 224, 71, ${1 - floatP})` : `rgba(248, 113, 113, ${1 - floatP})`;
  ctx.font = dmgCycle === 1 ? "900 11.5px sans-serif" : "bold 10px monospace";
  ctx.textAlign = "center";
  ctx.fillText(dmgLabels[dmgCycle] ?? "-210", x + 10, y - 20 - floatP * 18);

  // 7. 막판 승패 결착 배너 or 진행 단계 바
  if (progress >= 0.78) {
    const win = (bp?.outcome ?? march.battleOutcome) === "VICTORY";
    const banner = win ? "⚔️ 격파! 점령 개시" : "↩ 교전 패배 · 후퇴";
    ctx.fillStyle = win ? "rgba(6, 78, 59, 0.96)" : "rgba(127, 29, 29, 0.96)";
    ctx.beginPath();
    ctx.roundRect(x - 44, y - 42, 88, 18, 4);
    ctx.fill();
    ctx.strokeStyle = win ? "#34D399" : "#F87171";
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "900 9.5px sans-serif";
    ctx.textBaseline = "middle";
    ctx.fillText(banner, x, y - 33);
  } else if (!bp) {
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
