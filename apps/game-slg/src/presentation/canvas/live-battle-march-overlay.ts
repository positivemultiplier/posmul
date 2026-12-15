import { HexCoord } from "@/domain/value-objects/hex-coord";

/** 월드맵 위 실시간 연출용 행군 화살표 (아군 돌격 · 패배 적군 본성 강제 귀환 · 아군 개선 귀환) */
export interface LiveMarchArrowEvent {
  readonly id: string;
  readonly kind: "ATTACK_CHARGE" | "ENEMY_RETREAT" | "MY_RETURN";
  readonly originQ: number;
  readonly originR: number;
  readonly targetQ: number;
  readonly targetR: number;
  readonly startMs: number;
  readonly endMs: number;
  readonly commanderName: string;
  readonly portraitUrl: string | null;
  readonly badgeText: string;
}

/** 월드맵 타일 위 연참 충돌 불꽃 & 떠오르는 연참/피해 텍스트 */
export interface LiveClashBurstEvent {
  readonly id: string;
  readonly q: number;
  readonly r: number;
  readonly startMs: number;
  readonly endMs: number;
  readonly damageText: string;
  readonly streakText: string;
  readonly isMusou: boolean;
}

/**
 * 경로를 따라 흐르는 방향 셰브론(>>>)과 목표 지점 굵은 화살촉(Arrowhead) 공용 헬퍼
 * - 일반 행군(activeMarches)과 연참 돌격·적군 퇴각(liveArrows) 모두에서 선명한 방향성 제공!
 */
export function drawAnimatedMarchArrowPath(params: {
  readonly ctx: CanvasRenderingContext2D;
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
  readonly strokeColor: string;
  readonly glowColor: string;
  readonly lineWidth: number;
  readonly dashed: boolean;
  readonly nowMs: number;
  readonly speedDivisor?: number;
  readonly opacity?: number;
}): void {
  const {
    ctx,
    x1,
    y1,
    x2,
    y2,
    strokeColor,
    glowColor,
    lineWidth,
    dashed,
    nowMs,
    speedDivisor = 22,
    opacity = 1,
  } = params;

  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  if (dist < 4) return;
  const angle = Math.atan2(dy, dx);

  ctx.save();
  ctx.globalAlpha = Math.max(0.1, Math.min(1, opacity));
  // 1. 어두운 외곽 받침선 (지형 위에서도 화살표가 100% 선명하게! 옅은 AI 경로선은 받침도 은은하게)
  ctx.strokeStyle = opacity >= 0.7 ? "rgba(8, 12, 18, 0.72)" : "rgba(8, 12, 18, 0.30)";
  ctx.lineWidth = lineWidth + 3.2;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  // 2. 메인 흐르는 화살표 줄기
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = lineWidth;
  if (dashed) {
    ctx.setLineDash([11, 6]);
    ctx.lineDashOffset = -(nowMs / speedDivisor) % 17;
  }
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.setLineDash([]);

  // 3. 경로를 따라 전진하는 빛나는 셰브론 화살표 (>>>)
  const spacing = 36;
  const phase = (nowMs / (speedDivisor * 18)) % 1;
  const count = Math.max(1, Math.floor(dist / spacing));
  ctx.strokeStyle = glowColor;
  ctx.lineWidth = 2.0;
  for (let i = 0; i < count; i++) {
    const t = (i + phase) / count;
    if (t < 0.08 || t > 0.92) continue;
    const cx = x1 + dx * t;
    const cy = y1 + dy * t;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(-4.5, -4.5);
    ctx.lineTo(2.5, 0);
    ctx.lineTo(-4.5, 4.5);
    ctx.stroke();
    ctx.restore();
  }

  // 4. 목표 좌표(도착지) 굵은 화살촉(Arrowhead) + 타겟 링
  const tipDist = Math.max(0, dist - 12);
  const tipX = x1 + (dx / dist) * tipDist;
  const tipY = y1 + (dy / dist) * tipDist;
  ctx.save();
  ctx.translate(tipX, tipY);
  ctx.rotate(angle);
  ctx.fillStyle = strokeColor;
  ctx.strokeStyle = "rgba(10, 14, 20, 0.85)";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(10, 0);
  ctx.lineTo(-7, -7.5);
  ctx.lineTo(-3.5, 0);
  ctx.lineTo(-7, 7.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.restore();
}

/**
 * 실시간 아군 돌격 화살표 · 패배 적군 본성 강제 귀환("집으로 보내기!") 이동 · 연참 충돌 불꽃 렌더러
 */
export function drawLiveBattleMarchEvents(params: {
  readonly ctx: CanvasRenderingContext2D;
  readonly hexSize: number;
  readonly liveArrows: ReadonlyArray<LiveMarchArrowEvent>;
  readonly liveClashes: ReadonlyArray<LiveClashBurstEvent>;
  readonly getCachedPortrait: (url: string | null | undefined) => HTMLImageElement | null;
  readonly nowMs: number;
}): void {
  const { ctx, hexSize, liveArrows, liveClashes, getCachedPortrait, nowMs } = params;

  // 1. 실시간 돌격 / 적군 패퇴 귀환 / 아군 개선 귀환 화살표 + 부대 이동
  for (const ev of liveArrows) {
    if (nowMs < ev.startMs || nowMs > ev.endMs) continue;
    const progress = Math.max(0, Math.min(1, (nowMs - ev.startMs) / Math.max(1, ev.endMs - ev.startMs)));
    const p1 = new HexCoord(ev.originQ, ev.originR).toPixel(hexSize);
    const p2 = new HexCoord(ev.targetQ, ev.targetR).toPixel(hexSize);

    const isCharge = ev.kind === "ATTACK_CHARGE";
    const isEnemyRetreat = ev.kind === "ENEMY_RETREAT";

    const strokeColor = isCharge ? "#FACC15" : isEnemyRetreat ? "#F87171" : "#34D399";
    const glowColor = isCharge ? "#FEF9C3" : isEnemyRetreat ? "#FED7AA" : "#A7F3D0";

    // 화살표 경로 + 셰브론 + 목표 화살촉
    drawAnimatedMarchArrowPath({
      ctx,
      x1: p1.x,
      y1: p1.y,
      x2: p2.x,
      y2: p2.y,
      strokeColor,
      glowColor,
      lineWidth: isCharge ? 4.2 : 3.2,
      dashed: !isCharge,
      nowMs,
      speedDivisor: isCharge ? 14 : 18,
    });

    // 이동 중인 부대 현재 위치 (살짝 통통 튀는 말발굽 리듬!)
    const curX = p1.x + (p2.x - p1.x) * progress;
    const curY = p1.y + (p2.y - p1.y) * progress - Math.abs(Math.sin(nowMs / 110)) * 3.5;
    const angle = Math.atan2(p2.y - p1.y, p2.x - p1.x);
    const avatarR = isCharge ? 20 : 16;

    // 고속 잔상(트레일)
    for (const off of [0.05, 0.1, 0.15]) {
      const tp = Math.max(0, progress - off);
      const tx = p1.x + (p2.x - p1.x) * tp;
      const ty = p1.y + (p2.y - p1.y) * tp;
      ctx.save();
      ctx.fillStyle = isCharge
        ? `rgba(250, 204, 21, ${(0.34 - off * 1.8).toFixed(2)})`
        : isEnemyRetreat
          ? `rgba(239, 68, 68, ${(0.34 - off * 1.8).toFixed(2)})`
          : `rgba(52, 211, 153, ${(0.32 - off * 1.8).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(tx, ty, avatarR * (0.78 - off), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 전방 돌격 삼각 화살촉
    ctx.save();
    ctx.translate(curX, curY);
    ctx.rotate(angle);
    ctx.fillStyle = strokeColor;
    ctx.beginPath();
    ctx.moveTo(avatarR + 10, 0);
    ctx.lineTo(avatarR + 1, -6);
    ctx.lineTo(avatarR + 1, 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // 주장 원형 초상화 (적군 패퇴 시 흑백/붉은 틴트 느낌)
    const portraitImg = getCachedPortrait(ev.portraitUrl);
    ctx.save();
    ctx.beginPath();
    ctx.arc(curX, curY, avatarR - 1, 0, Math.PI * 2);
    ctx.clip();
    if (portraitImg) {
      if (isEnemyRetreat) ctx.filter = "grayscale(75%) brightness(0.85)";
      ctx.drawImage(portraitImg, curX - avatarR, curY - avatarR, avatarR * 2, avatarR * 2);
      ctx.filter = "none";
    } else {
      ctx.fillStyle = isCharge ? "#854D0E" : isEnemyRetreat ? "#7F1D1D" : "#065F46";
      ctx.fillRect(curX - avatarR, curY - avatarR, avatarR * 2, avatarR * 2);
      ctx.fillStyle = "#FFFBEB";
      ctx.font = "900 12px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(ev.commanderName.slice(0, 1) || "군", curX, curY + 0.5);
    }
    ctx.restore();

    // 외곽 테두리 링
    ctx.save();
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = isCharge ? 3.0 : 2.2;
    ctx.beginPath();
    ctx.arc(curX, curY, avatarR, 0, Math.PI * 2);
    ctx.stroke();

    // 하단 이동 상태 배지 (예: "여포 돌격!" / "🏠 하후돈 퇴각!")
    ctx.font = "900 9.5px sans-serif";
    const w = Math.max(74, Math.ceil(ctx.measureText(ev.badgeText).width) + 14);
    const by = curY + avatarR + 4;
    ctx.fillStyle = isCharge
      ? "rgba(66, 32, 6, 0.95)"
      : isEnemyRetreat
        ? "rgba(69, 10, 10, 0.94)"
        : "rgba(6, 52, 42, 0.94)";
    ctx.beginPath();
    ctx.roundRect(curX - w / 2, by, w, 16, 3);
    ctx.fill();
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = glowColor;
    ctx.fillText(ev.badgeText, curX, by + 8.3);
    ctx.restore();
  }

  // 2. 타일 위 실시간 연참 충돌 충격파 & 쌍검 불꽃 & 떠오르는 천하무쌍 텍스트!
  for (const clash of liveClashes) {
    if (nowMs < clash.startMs || nowMs > clash.endMs) continue;
    const p = Math.max(0, Math.min(1, (nowMs - clash.startMs) / Math.max(1, clash.endMs - clash.startMs)));
    const { x, y } = new HexCoord(clash.q, clash.r).toPixel(hexSize);

    ctx.save();
    // 퍼져나가는 충격파 링 2겹
    const ringR = 16 + p * (clash.isMusou ? 72 : 48);
    ctx.strokeStyle = clash.isMusou
      ? `rgba(250, 204, 21, ${(1 - p).toFixed(2)})`
      : `rgba(251, 146, 60, ${(1 - p).toFixed(2)})`;
    ctx.lineWidth = clash.isMusou ? 4.5 * (1 - p * 0.6) : 3.2 * (1 - p * 0.6);
    ctx.beginPath();
    ctx.arc(x, y, ringR, 0, Math.PI * 2);
    ctx.stroke();

    // 중앙 화염 광구 + X자 참격 섬광
    const flashAlpha = Math.max(0, 1 - p * 1.35);
    if (flashAlpha > 0) {
      const grad = ctx.createRadialGradient(x, y, 2, x, y, clash.isMusou ? 44 : 30);
      grad.addColorStop(0, `rgba(255, 251, 224, ${(flashAlpha * 0.95).toFixed(2)})`);
      grad.addColorStop(0.45, `rgba(251, 146, 60, ${(flashAlpha * 0.72).toFixed(2)})`);
      grad.addColorStop(1, "rgba(220, 38, 38, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, clash.isMusou ? 44 : 30, 0, Math.PI * 2);
      ctx.fill();

      // X자 황금 쌍검 참격
      const slashLen = (clash.isMusou ? 32 : 22) * (0.6 + p * 0.8);
      ctx.strokeStyle = `rgba(254, 240, 138, ${flashAlpha.toFixed(2)})`;
      ctx.lineWidth = clash.isMusou ? 4.0 : 2.8;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(x - slashLen, y - slashLen * 0.7);
      ctx.lineTo(x + slashLen, y + slashLen * 0.7);
      ctx.moveTo(x + slashLen, y - slashLen * 0.7);
      ctx.lineTo(x - slashLen, y + slashLen * 0.7);
      ctx.stroke();
    }

    // 위로 솟아오르는 연참 칭호 + 데미지 팝업 텍스트 (유닛 하단 이름표·병력수와 완전 분리된 상단 전용 슬롯!)
    const floatY = y - 54 - p * 26;
    const textAlpha = p < 0.75 ? 1 : (1 - p) / 0.25;
    ctx.globalAlpha = Math.max(0, Math.min(1, textAlpha));
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    ctx.font = clash.isMusou ? '900 18px "Georgia", serif' : "900 11.5px sans-serif";
    ctx.lineWidth = 4.2;
    ctx.strokeStyle = "rgba(18, 6, 4, 0.95)";
    ctx.strokeText(clash.streakText, x, floatY);
    ctx.fillStyle = clash.isMusou ? "#FEF08A" : "#FDBA74";
    ctx.fillText(clash.streakText, x, floatY);

    if (clash.damageText) {
      ctx.font = "900 10.5px monospace";
      ctx.lineWidth = 3.2;
      ctx.strokeText(clash.damageText, x, floatY + 14);
      ctx.fillStyle = "#FCA5A5";
      ctx.fillText(clash.damageText, x, floatY + 14);
    }

    ctx.restore();
  }
}
