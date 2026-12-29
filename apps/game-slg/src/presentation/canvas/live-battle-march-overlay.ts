import { HexCoord } from "@/domain/value-objects/hex-coord";
import { computeDynamicMarchArrowSegment } from "./march-motion-kinematics";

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
 * - llr104/slgclient ArmyLogic.ts의 동적 축소 화살표 + sanguo-slg 경로 가시성 패턴 적용
 */
export function drawAnimatedMarchArrowPath(params: {
  readonly ctx: CanvasRenderingContext2D;
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
  readonly strokeColor: string;
  readonly glowColor: string;
  readonly chevronColor?: string;
  readonly chevronSpacingPx?: number;
  readonly lineWidth: number;
  readonly dashed: boolean;
  readonly nowMs: number;
  readonly speedDivisor?: number;
  readonly opacity?: number;
  readonly showTargetReticle?: boolean;
}): void {
  const {
    ctx,
    x1,
    y1,
    x2,
    y2,
    strokeColor,
    glowColor,
    chevronColor,
    chevronSpacingPx = 22,
    lineWidth,
    dashed,
    nowMs,
    speedDivisor = 22,
    opacity = 1,
    showTargetReticle = false,
  } = params;

  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  if (dist < 6) return;
  const angle = Math.atan2(dy, dx);
  const ux = dx / dist;
  const uy = dy / dist;

  // 화살촉 바로 앞까지만 경로 연결
  const tipOffset = Math.min(8, dist * 0.25);
  const shaftEndX = x2 - ux * tipOffset;
  const shaftEndY = y2 - uy * tipOffset;
  const safeAlpha = Math.max(0.14, Math.min(1, opacity));

  ctx.save();
  ctx.globalAlpha = safeAlpha;

  // 1) 레퍼런스 스타일(삼국지 천하결전): 지면 위 얇고 정갈한 기본 가이드선 (과도한 검정 림 제거)
  ctx.strokeStyle = strokeColor;
  ctx.globalAlpha = safeAlpha * 0.34;
  ctx.lineWidth = Math.max(1.2, lineWidth * 0.72);
  ctx.lineCap = "round";
  if (dashed) {
    ctx.setLineDash([6, 5]);
    ctx.lineDashOffset = -(nowMs / speedDivisor) % 11;
  }
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(shaftEndX, shaftEndY);
  ctx.stroke();
  ctx.setLineDash([]);

  // 2) 등간격 연속 방향 화살표 체인(> > >) — 깔끔하고 통일감 있는 기본 행군선 코어
  const spacing = Math.max(14, chevronSpacingPx);
  const flowOffset = ((nowMs / (speedDivisor * 2.2)) % spacing);
  const chevSize = Math.max(3.6, Math.min(6.2, lineWidth * 2.15));
  const chevColor = chevronColor ?? glowColor;
  for (let d = flowOffset; d < dist - 10; d += spacing) {
    if (d < 4) continue;
    const mx = x1 + ux * d;
    const my = y1 + uy * d;
    const edgeFade = Math.min(1, d / 16) * Math.min(1, (dist - d) / 16);
    ctx.save();
    ctx.globalAlpha = safeAlpha * (0.52 + 0.42 * edgeFade);
    ctx.translate(mx, my);
    ctx.rotate(angle);
    ctx.strokeStyle = "rgba(8, 12, 18, 0.45)";
    ctx.lineWidth = Math.max(2.2, lineWidth * 0.95);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(-chevSize, -chevSize * 0.76);
    ctx.lineTo(chevSize * 0.42, 0);
    ctx.lineTo(-chevSize, chevSize * 0.76);
    ctx.stroke();

    ctx.strokeStyle = chevColor;
    ctx.lineWidth = Math.max(1.4, lineWidth * 0.62);
    ctx.beginPath();
    ctx.moveTo(-chevSize, -chevSize * 0.76);
    ctx.lineTo(chevSize * 0.42, 0);
    ctx.lineTo(-chevSize, chevSize * 0.76);
    ctx.stroke();
    ctx.restore();
  }

  // 3) 목표 지점 절제된 접지 링 (행군 깃발이 꽂힐 자리 표시)
  if (showTargetReticle) {
    const pulse = 0.5 + 0.5 * Math.sin(nowMs / 260);
    ctx.save();
    ctx.strokeStyle = glowColor;
    ctx.lineWidth = 1.25;
    ctx.globalAlpha = safeAlpha * (0.35 + pulse * 0.25);
    ctx.beginPath();
    ctx.ellipse(x2, y2 + 2, 10 + pulse * 2.2, 5 + pulse * 1.1, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 4) 날렵한 종단 화살촉
  const tipX = x2 - ux * Math.min(5, dist * 0.16);
  const tipY = y2 - uy * Math.min(5, dist * 0.16);
  const headScale = Math.max(0.78, Math.min(1.15, lineWidth / 2.2));
  ctx.save();
  ctx.globalAlpha = safeAlpha;
  ctx.translate(tipX, tipY);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(7.2 * headScale, 0);
  ctx.lineTo(-4.8 * headScale, -4.4 * headScale);
  ctx.lineTo(-2.0 * headScale, 0);
  ctx.lineTo(-4.8 * headScale, 4.4 * headScale);
  ctx.closePath();
  ctx.strokeStyle = "rgba(8, 12, 18, 0.5)";
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = strokeColor;
  ctx.fill();
  ctx.restore();

  ctx.restore();
}

/**
 * MOD-06: 목표 타일 지점에 꽂히는 행군 깃발 (기본 적기 + 무지개 하늘/금빛 난세 치장 지원)
 */
export function drawMarchDestinationFlag(params: {
  readonly ctx: CanvasRenderingContext2D;
  readonly x: number;
  readonly y: number;
  readonly poleColor: string;
  readonly clothPrimary: string;
  readonly clothSecondary: string;
  readonly trimColor: string;
  readonly emblemText: string;
  readonly nowMs: number;
  readonly opacity?: number;
}): void {
  const {
    ctx,
    x,
    y,
    poleColor,
    clothPrimary,
    clothSecondary,
    trimColor,
    emblemText,
    nowMs,
    opacity = 1,
  } = params;
  const wave = Math.sin(nowMs / 240) * 1.8;

  ctx.save();
  ctx.globalAlpha = Math.max(0.2, Math.min(1, opacity));

  // 지면 접지 그림자
  ctx.fillStyle = "rgba(8, 12, 18, 0.42)";
  ctx.beginPath();
  ctx.ellipse(x, y + 2, 7.5, 3.6, 0, 0, Math.PI * 2);
  ctx.fill();

  // 깃대
  const poleTopY = y - 24;
  ctx.strokeStyle = poleColor;
  ctx.lineWidth = 2.0;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x, y + 1);
  ctx.lineTo(x, poleTopY);
  ctx.stroke();

  // 깃대 상단 금구슬
  ctx.fillStyle = trimColor;
  ctx.beginPath();
  ctx.arc(x, poleTopY - 1.5, 2.2, 0, Math.PI * 2);
  ctx.fill();

  // 나부끼는 삼각/직사각 군기 천
  const clothGrad = ctx.createLinearGradient(x, poleTopY, x + 18, poleTopY + 11);
  clothGrad.addColorStop(0, clothPrimary);
  clothGrad.addColorStop(1, clothSecondary);
  ctx.fillStyle = clothGrad;
  ctx.beginPath();
  ctx.moveTo(x + 1, poleTopY + 1);
  ctx.quadraticCurveTo(x + 10, poleTopY + 2 + wave, x + 19, poleTopY + 5.5 - wave * 0.6);
  ctx.quadraticCurveTo(x + 10, poleTopY + 11 + wave * 0.5, x + 1, poleTopY + 13);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = trimColor;
  ctx.lineWidth = 0.9;
  ctx.stroke();

  // 군기 중앙 한자 문양
  ctx.fillStyle = trimColor;
  ctx.font = "900 7.5px serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(emblemText, x + 7.5, poleTopY + 7 + wave * 0.25);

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

    // 이동 중인 부대 현재 위치 (살짝 통통 튀는 말발굽 리듬!)
    const curX = p1.x + (p2.x - p1.x) * progress;
    const curY = p1.y + (p2.y - p1.y) * progress - Math.abs(Math.sin(nowMs / 110)) * 3.5;
    const angle = Math.atan2(p2.y - p1.y, p2.x - p1.x);
    const avatarR = isCharge ? 20 : 16;

    // 동적 축소 화살표: 현재 부대 위치 앞에서 목표 지점까지만 렌더링
    const dynArrow = computeDynamicMarchArrowSegment({
      curX,
      curY: p1.y + (p2.y - p1.y) * progress,
      targetX: p2.x,
      targetY: p2.y,
      leadOffsetPx: avatarR * 0.7,
    });
    if (dynArrow.shouldDraw) {
      drawAnimatedMarchArrowPath({
        ctx,
        x1: dynArrow.startX,
        y1: dynArrow.startY,
        x2: dynArrow.endX,
        y2: dynArrow.endY,
        strokeColor,
        glowColor,
        lineWidth: isCharge ? 3.8 : 2.8,
        dashed: !isCharge,
        nowMs,
        speedDivisor: isCharge ? 14 : 18,
        opacity: dynArrow.fadeAlpha,
        showTargetReticle: isCharge,
      });
    }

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
    // 퍼져나가는 2:1 등각 바닥 충격파 링 2겹
    const ringR = 18 + p * (clash.isMusou ? 76 : 52);
    ctx.strokeStyle = clash.isMusou
      ? `rgba(250, 204, 21, ${(1 - p).toFixed(2)})`
      : `rgba(251, 146, 60, ${(1 - p).toFixed(2)})`;
    ctx.lineWidth = clash.isMusou ? 4.4 * (1 - p * 0.6) : 3.0 * (1 - p * 0.6);
    ctx.beginPath();
    ctx.ellipse(x, y + 6, ringR, ringR * 0.5, 0, 0, Math.PI * 2);
    ctx.stroke();

    const innerRingR = ringR * 0.64;
    ctx.strokeStyle = `rgba(254, 240, 138, ${((1 - p) * 0.65).toFixed(2)})`;
    ctx.lineWidth = 1.8 * (1 - p * 0.5);
    ctx.beginPath();
    ctx.ellipse(x, y + 6, innerRingR, innerRingR * 0.5, 0, 0, Math.PI * 2);
    ctx.stroke();

    // 사방으로 뻗어 나가는 고속 불꽃 스파크 스트릭 (10방향)
    const sparkCount = clash.isMusou ? 12 : 8;
    ctx.lineCap = "round";
    for (let s = 0; s < sparkCount; s++) {
      const ang = (s / sparkCount) * Math.PI * 2 + 0.35;
      const r0 = 8 + p * (clash.isMusou ? 46 : 32);
      const r1 = r0 + (clash.isMusou ? 14 : 9) * (1 - p * 0.65);
      ctx.strokeStyle = s % 2 === 0
        ? `rgba(254, 240, 138, ${(1 - p).toFixed(2)})`
        : `rgba(251, 146, 60, ${(1 - p).toFixed(2)})`;
      ctx.lineWidth = clash.isMusou ? 2.4 * (1 - p * 0.5) : 1.8 * (1 - p * 0.5);
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(ang) * r0, y + Math.sin(ang) * r0 * 0.68);
      ctx.lineTo(x + Math.cos(ang) * r1, y + Math.sin(ang) * r1 * 0.68);
      ctx.stroke();
    }

    // 중앙 화염 광구 + X자 참격 섬광
    const flashAlpha = Math.max(0, 1 - p * 1.35);
    if (flashAlpha > 0) {
      const grad = ctx.createRadialGradient(x, y, 2, x, y, clash.isMusou ? 46 : 32);
      grad.addColorStop(0, `rgba(255, 251, 224, ${(flashAlpha * 0.95).toFixed(2)})`);
      grad.addColorStop(0.45, `rgba(251, 146, 60, ${(flashAlpha * 0.72).toFixed(2)})`);
      grad.addColorStop(1, "rgba(220, 38, 38, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, clash.isMusou ? 46 : 32, 0, Math.PI * 2);
      ctx.fill();

      // X자 황금 쌍검 참격
      const slashLen = (clash.isMusou ? 34 : 24) * (0.6 + p * 0.8);
      ctx.strokeStyle = `rgba(254, 240, 138, ${flashAlpha.toFixed(2)})`;
      ctx.lineWidth = clash.isMusou ? 4.2 : 2.8;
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
