import {
  KILL_STREAK_SKINS,
  type KillStreakSkinId,
} from "@/domain/services/siege-convoy-and-limit.service";
import { HexCoord } from "@/domain/value-objects/hex-coord";

/** 인-월드(전장 위) 3/4/5/10연참 초웅장 소용돌이(Vortex) + 문명 치장 테마 스킨 + 도발 말풍선 */
export interface InWorldKillStreakEvent {
  readonly id: string;
  readonly q: number;
  readonly r: number;
  readonly startMs: number;
  readonly endMs: number;
  readonly streakCount: number;
  readonly meritEarned?: number;
  readonly isMusou?: boolean;
  readonly playerNickname: string;
  readonly portraitUrl: string | null;
  readonly skinId: KillStreakSkinId;
  readonly tauntMessage?: string;
  /** 23차 #10: 연참·천하무쌍 저지 역전 연출 */
  readonly kind?: "STREAK" | "SHUTDOWN";
  readonly stoppedByNickname?: string;
  readonly stoppedStreakCount?: number;
}

/** 문명 치장 스킨별 고유 기하 시그니처 VFX (단순 색상 변경 X -> 형태 차별화!) */
function drawCivilizationSignatureEffect(
  ctx: CanvasRenderingContext2D,
  skinId: KillStreakSkinId,
  haloR: number,
  nowMs: number,
  isSuper: boolean
): void {
  if (skinId === "ZEUS_LIGHTNING") {
    // 태평 천둥 낙뢰: 사방에서 지그재그 번개 볼트 6갈래 내리꽂힘
    ctx.save();
    const boltCount = isSuper ? 6 : 4;
    for (let b = 0; b < boltCount; b++) {
      const baseAng = (Math.PI * 2 * b) / boltCount + Math.sin(nowMs / 180 + b) * 0.25;
      ctx.strokeStyle = b % 2 === 0 ? "#FFFFFF" : "#7DD3FC";
      ctx.lineWidth = b % 2 === 0 ? 3.2 : 2.2;
      ctx.beginPath();
      let r = haloR * 0.35;
      ctx.moveTo(Math.cos(baseAng) * r, Math.sin(baseAng) * r);
      for (let seg = 1; seg <= 4; seg++) {
        r += haloR * 0.24;
        const jitter = (seg % 2 === 0 ? 1 : -1) * (8 + ((nowMs / 40 + b * 7 + seg) % 6));
        const perp = baseAng + Math.PI / 2;
        ctx.lineTo(
          Math.cos(baseAng) * r + Math.cos(perp) * jitter,
          Math.sin(baseAng) * r + Math.sin(perp) * jitter
        );
      }
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  if (skinId === "ROME_EAGLE") {
    // 로마 황금 독수리 & 월계관: 좌우 황금 날개 광선 + 월계수 잎사귀 아크
    ctx.save();
    for (const dir of [-1, 1] as const) {
      ctx.strokeStyle = "#FDE047";
      ctx.lineWidth = 3.6;
      for (let feather = 0; feather < 4; feather++) {
        const yOff = -16 + feather * 11;
        const len = haloR * (1.28 - feather * 0.14);
        ctx.beginPath();
        ctx.moveTo(dir * (haloR * 0.48), yOff);
        ctx.quadraticCurveTo(dir * (len * 0.78), yOff - 14, dir * len, yOff - 6);
        ctx.stroke();
      }
    }
    // 황금 월계관 잎사귀 링
    ctx.fillStyle = "#FEF08A";
    for (let i = 0; i < 16; i++) {
      const ang = (Math.PI * 2 * i) / 16 + (nowMs / 2800);
      ctx.save();
      ctx.translate(Math.cos(ang) * (haloR + 4), Math.sin(ang) * (haloR + 4));
      ctx.rotate(ang + Math.PI / 2);
      ctx.beginPath();
      ctx.ellipse(0, 0, 7, 3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
    return;
  }

  if (skinId === "YISUNSHIN_DRAGON") {
    // 적벽 청룡 해일: 이중 파도 소용돌이 + 에메랄드 물보라 링
    ctx.save();
    const waveR = haloR * (0.9 + ((nowMs / 650) % 1) * 0.42);
    const waveAlpha = Math.max(0, 1 - ((nowMs / 650) % 1));
    ctx.strokeStyle = `rgba(45, 212, 191, ${(waveAlpha * 0.92).toFixed(2)})`;
    ctx.lineWidth = 5.0 * waveAlpha + 1;
    ctx.beginPath();
    ctx.arc(0, 0, waveR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.rotate((nowMs / 360) % (Math.PI * 2));
    for (let i = 0; i < 4; i++) {
      const a = (Math.PI / 2) * i;
      ctx.strokeStyle = i % 2 === 0 ? "#99F6E4" : "#14B8A6";
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.arc(0, 0, haloR * 0.85, a, a + Math.PI * 0.42);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  if (skinId === "DARK_OVERLORD") {
    // 흑염 패왕: 검붉은 가시 화염 오라 + X자 핏빛 검기 참격
    ctx.save();
    const spikes = 14;
    ctx.fillStyle = "rgba(159, 18, 57, 0.55)";
    ctx.strokeStyle = "#FB7185";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const ang = (Math.PI * i) / spikes + (nowMs / 700);
      const r = i % 2 === 0 ? haloR * 1.18 : haloR * 0.78;
      const px = Math.cos(ang) * r;
      const py = Math.sin(ang) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // X자 핏빛 검기
    const slash = haloR * 1.05;
    ctx.strokeStyle = "rgba(255, 228, 230, 0.88)";
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(-slash, -slash * 0.65);
    ctx.lineTo(slash, slash * 0.65);
    ctx.moveTo(slash, -slash * 0.65);
    ctx.lineTo(-slash, slash * 0.65);
    ctx.stroke();
    ctx.restore();
  }
}

/**
 * 천하결전 오마주 고도화: 전장 위 3/4/5/10연참 초웅장 소용돌이(Vortex) 빌보드 렌더러
 */
export function drawInWorldKillStreaksV2(params: {
  readonly ctx: CanvasRenderingContext2D;
  readonly hexSize: number;
  readonly streaks: ReadonlyArray<InWorldKillStreakEvent>;
  readonly getCachedPortrait: (url: string | null | undefined) => HTMLImageElement | null;
  readonly nowMs: number;
}): void {
  const { ctx, hexSize, streaks, getCachedPortrait, nowMs } = params;

  for (const st of streaks) {
    if (nowMs < st.startMs || nowMs > st.endMs) continue;

    // 23차 #10: 천하무쌍/연참 저지 역전(SHUTDOWN) 전용 인월드 배너!
    if (st.kind === "SHUTDOWN") {
      const p = Math.max(0, Math.min(1, (nowMs - st.startMs) / Math.max(1, st.endMs - st.startMs)));
      const { x, y } = new HexCoord(st.q, st.r).toPixel(hexSize);
      const cy = y - 94;
      const alpha = p > 0.8 ? Math.max(0, (1 - p) / 0.2) : 1;
      const scaleIn = p < 0.12 ? 0.65 + (p / 0.12) * 0.45 : p < 0.22 ? 1.1 - ((p - 0.12) / 0.1) * 0.1 : 1.0;

      ctx.save();
      ctx.translate(x, cy);
      ctx.scale(scaleIn, scaleIn);
      ctx.globalAlpha = alpha;

      // 청백색 번개 역전 충격파 링
      const ringR = 46 + p * 36;
      ctx.strokeStyle = `rgba(56, 189, 248, ${(1 - p * 0.7).toFixed(2)})`;
      ctx.lineWidth = 4.2 * (1 - p * 0.5);
      ctx.beginPath();
      ctx.arc(0, 0, ringR, 0, Math.PI * 2);
      ctx.stroke();

      // 역전 가로 배너
      const stopper = st.stoppedByNickname ?? "수비 영웅";
      const brokenCnt = st.stoppedStreakCount ?? st.streakCount;
      const mainTitle = `⚡ 연참 저지! 역전!`;
      const subTitle = `[${stopper}]님이 [${st.playerNickname}] ${brokenCnt}연참 종결!`;
      ctx.font = "900 11px sans-serif";
      const bw = Math.max(196, Math.ceil(ctx.measureText(subTitle).width) + 28);

      const bgGrad = ctx.createLinearGradient(-bw / 2, -26, bw / 2, 26);
      bgGrad.addColorStop(0, "rgba(12, 26, 48, 0.96)");
      bgGrad.addColorStop(0.5, "rgba(23, 37, 84, 0.98)");
      bgGrad.addColorStop(1, "rgba(12, 26, 48, 0.96)");
      ctx.fillStyle = bgGrad;
      ctx.beginPath();
      ctx.roundRect(-bw / 2, -26, bw, 52, 8);
      ctx.fill();
      ctx.strokeStyle = "#38BDF8";
      ctx.lineWidth = 2.2;
      ctx.stroke();

      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = '900 18px "Gungsuh", "Batang", serif';
      ctx.fillStyle = "#E0F2FE";
      ctx.fillText(mainTitle, 0, -8);

      ctx.font = "900 11px sans-serif";
      ctx.fillStyle = "#FDE047";
      ctx.fillText(subTitle, 0, 13);
      ctx.restore();
      continue;
    }

    // 1~2부대 격파는 인-월드 연참 카운터 무표시, 3부대부터(또는 무훈 임계 천하무쌍) 표시
    const isTenMusou =
      st.streakCount >= 10 || (st.meritEarned ?? 0) >= 3000 || Boolean(st.isMusou);
    if (st.streakCount < 3 && !isTenMusou) continue;
    const p = Math.max(0, Math.min(1, (nowMs - st.startMs) / Math.max(1, st.endMs - st.startMs)));
    const { x, y } = new HexCoord(st.q, st.r).toPixel(hexSize);
    // 교전 타일 바로 위 고정 슬롯(이름표보다 최상위 패스에서 렌더링되어 항상 위에 표시!)
    const cy = y - 96;
    const skin = KILL_STREAK_SKINS[st.skinId];
    const hasVortex = st.streakCount >= 4 || isTenMusou;
    const isSuperPenta = st.streakCount >= 5 || isTenMusou;

    // 탄성 팝인 바운스 (쾅! 하고 1.28배 튀었다가 1.0 안착)
    const scaleIn =
      p < 0.1
        ? 0.52 + (p / 0.1) * 0.76
        : p < 0.2
          ? 1.28 - ((p - 0.1) / 0.1) * 0.28
          : 1.0;
    const alpha = p > 0.82 ? Math.max(0, (1 - p) / 0.18) : 1;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, cy);
    ctx.scale(scaleIn, scaleIn);

    // 1) 5연참 이상: 하늘 끝까지 치솟는 초고휘도 수직 뇌광/에너지 기둥 (Beam Pillar)
    if (isSuperPenta) {
      const pillarAlpha = p < 0.2 ? p / 0.2 : Math.max(0.28, 1 - p * 0.65);
      const colW = isTenMusou ? 84 : 60;
      const colGrad = ctx.createLinearGradient(0, 120, 0, -280);
      colGrad.addColorStop(0, "rgba(255,255,255,0)");
      colGrad.addColorStop(0.25, skin.glowColor);
      colGrad.addColorStop(0.55, `${skin.primaryColor}CC`);
      colGrad.addColorStop(1, "rgba(255,255,255,0)");
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = pillarAlpha * 0.9;
      ctx.fillStyle = colGrad;
      ctx.fillRect(-colW / 2, -280, colW, 400);
      // 중앙 순백 초고휘도 코어 빔
      ctx.fillStyle = `rgba(255, 255, 255, ${(pillarAlpha * 0.72).toFixed(2)})`;
      ctx.fillRect(-colW * 0.14, -260, colW * 0.28, 360);
      ctx.restore();
    }

    // 2) 4연참 이상: 다층 수묵·청염 회전 소용돌이(Vortex Halo) + 방사형 빛줄기(God Rays)
    const haloR = isTenMusou ? 88 : isSuperPenta ? 78 : hasVortex ? 66 : 46;
    if (hasVortex) {
      // 어두운 수묵 내부 원판(불투명도 0.88) -> 뒤쪽 텍스트/지명 비침 완전 제거!
      const inkGlow = ctx.createRadialGradient(0, 0, haloR * 0.15, 0, 0, haloR + 28);
      inkGlow.addColorStop(0, "rgba(6, 10, 20, 0.90)");
      inkGlow.addColorStop(0.62, "rgba(8, 14, 26, 0.78)");
      inkGlow.addColorStop(0.82, `${skin.primaryColor}55`);
      inkGlow.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = inkGlow;
      ctx.beginPath();
      ctx.arc(0, 0, haloR + 28, 0, Math.PI * 2);
      ctx.fill();

      // 방사형 빛줄기 (God Rays 8갈래)
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.rotate((nowMs / 1800) % (Math.PI * 2));
      for (let rIdx = 0; rIdx < 8; rIdx++) {
        ctx.rotate(Math.PI / 4);
        const rayGrad = ctx.createLinearGradient(0, 0, haloR * 1.4, 0);
        rayGrad.addColorStop(0, `${skin.secondaryColor}88`);
        rayGrad.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = rayGrad;
        ctx.beginPath();
        ctx.moveTo(0, -3);
        ctx.lineTo(haloR * 1.4, -10);
        ctx.lineTo(haloR * 1.4, 10);
        ctx.lineTo(0, 3);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // 반시계 회전 5겹 수묵+청염 소용돌이 아크
      ctx.save();
      ctx.rotate(-((nowMs / 320) % (Math.PI * 2)));
      for (let arcIdx = 0; arcIdx < 5; arcIdx++) {
        const startA = (arcIdx * Math.PI * 2) / 5;
        ctx.strokeStyle =
          arcIdx % 2 === 0
            ? isSuperPenta
              ? "#FFFFFF"
              : skin.secondaryColor
            : skin.primaryColor;
        ctx.lineWidth = isTenMusou ? 6.5 - arcIdx * 0.7 : 5.2 - arcIdx * 0.6;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.arc(0, 0, haloR - arcIdx * 5.5, startA, startA + Math.PI * 0.88);
        ctx.stroke();
      }
      ctx.restore();

      // 문명 치장 스킨 고유 기하 VFX
      drawCivilizationSignatureEffect(ctx, st.skinId, haloR, nowMs, isSuperPenta);

      // 사방으로 튀는 고휘도 스파크 18개
      const sparkCount = isTenMusou ? 22 : isSuperPenta ? 16 : 12;
      for (let s = 0; s < sparkCount; s++) {
        const sp = ((nowMs / 380) + s * 0.13) % 1;
        const ang = s * 0.72 + p * 2.4;
        const dist = haloR * 0.55 + sp * 46;
        ctx.fillStyle = s % 2 === 0 ? "#FFFFFF" : skin.primaryColor;
        ctx.beginPath();
        ctx.arc(Math.cos(ang) * dist, Math.sin(ang) * dist, 3.2 * (1 - sp * 0.55), 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // 3연참: 선명한 청색 안개 + 수묵 대비 링
      const glow = ctx.createRadialGradient(0, 0, 8, 0, 0, 54);
      glow.addColorStop(0, "rgba(8, 16, 30, 0.82)");
      glow.addColorStop(0.55, skin.glowColor);
      glow.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, 54, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3) 상단 대형 원형 주력 무장 초상화 (반지름 25px!)
    const avY = -30;
    const avR = isTenMusou ? 28 : 25;
    const portrait = getCachedPortrait(st.portraitUrl);
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, avY, avR, 0, Math.PI * 2);
    ctx.clip();
    if (portrait) {
      ctx.drawImage(portrait, -avR, avY - avR, avR * 2, avR * 2);
    } else {
      ctx.fillStyle = "#1E293B";
      ctx.fillRect(-avR, avY - avR, avR * 2, avR * 2);
    }
    ctx.restore();

    ctx.strokeStyle = "#0F172A";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, avY, avR + 1, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = isSuperPenta ? "#FFFFFF" : skin.primaryColor;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.arc(0, avY, avR + 1, 0, Math.PI * 2);
    ctx.stroke();

    // 4) 중앙 초대형 메탈릭 붓글씨 (10연참+는 2단 분리로 원형 링 안에 완벽 수납!)
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const numText = `${st.streakCount}`;
    const wordText = "연참";

    const numFont = isTenMusou ? '900 36px "Georgia", serif' : isSuperPenta ? '900 34px "Georgia", serif' : '900 28px "Georgia", serif';
    const wordFont = '900 21px "Georgia", serif';

    ctx.font = numFont;
    const numW = ctx.measureText(numText).width;
    ctx.font = wordFont;
    const wordW = ctx.measureText(wordText).width;
    const totalW = numW + 7 + wordW;
    const startX = -totalW / 2;
    const mainY = isTenMusou ? 6 : 12;

    // 숫자 (메탈릭 그라데이션)
    ctx.font = numFont;
    ctx.textAlign = "left";
    ctx.lineWidth = 7.5;
    ctx.strokeStyle = "rgba(6, 10, 18, 0.98)";
    ctx.strokeText(numText, startX, mainY);
    const numGrad = ctx.createLinearGradient(0, mainY - 18, 0, mainY + 16);
    numGrad.addColorStop(0, "#FFFFFF");
    numGrad.addColorStop(0.5, skin.secondaryColor);
    numGrad.addColorStop(1, skin.primaryColor);
    ctx.fillStyle = numGrad;
    ctx.fillText(numText, startX, mainY);

    // "연참"
    ctx.font = wordFont;
    ctx.lineWidth = 6.2;
    ctx.strokeStyle = "rgba(6, 10, 18, 0.98)";
    ctx.strokeText(wordText, startX + numW + 7, mainY + 2);
    ctx.fillStyle = "#FFFFFF";
    ctx.fillText(wordText, startX + numW + 7, mainY + 2);

    // 10연참+ / 무훈 임계 전용: 초대형 황금 붓글씨 서예("천하무쌍") + 먹물 스플래시 + 붉은 낙관 도장([無雙])
    if (isTenMusou) {
      ctx.save();
      // 먹물 붓터치 가로 배경띠 (뒤쪽 지형·이름표 완벽 차단)
      const brushGrad = ctx.createLinearGradient(-96, 28, 96, 28);
      brushGrad.addColorStop(0, "rgba(8, 10, 14, 0)");
      brushGrad.addColorStop(0.16, "rgba(12, 10, 14, 0.95)");
      brushGrad.addColorStop(0.84, "rgba(12, 10, 14, 0.95)");
      brushGrad.addColorStop(1, "rgba(8, 10, 14, 0)");
      ctx.fillStyle = brushGrad;
      ctx.beginPath();
      ctx.roundRect(-96, 12, 192, 34, 8);
      ctx.fill();

      // 금빛 붓글씨 메인 문구: "천하무쌍"
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = '900 28px "Gungsuh", "Batang", "Georgia", serif';
      ctx.lineWidth = 7.5;
      ctx.strokeStyle = "rgba(28, 12, 4, 0.98)";
      ctx.strokeText("천하무쌍", -8, 29);

      const calligraphyGrad = ctx.createLinearGradient(0, 14, 0, 44);
      calligraphyGrad.addColorStop(0, "#FFFBEB");
      calligraphyGrad.addColorStop(0.45, "#FDE047");
      calligraphyGrad.addColorStop(1, "#EA580C");
      ctx.fillStyle = calligraphyGrad;
      ctx.fillText("천하무쌍", -8, 29);

      // 우측 붉은 서예 낙관 인장 (無雙)
      const sealX = 62;
      const sealY = 20;
      ctx.fillStyle = "#B91C1C";
      ctx.strokeStyle = "#FEF08A";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(sealX, sealY, 20, 20, 2.5);
      ctx.fill();
      ctx.stroke();
      ctx.font = '900 8.5px "Batang", serif';
      ctx.fillStyle = "#FFF7ED";
      ctx.fillText("無雙", sealX + 10, sealY + 10.5);
      ctx.restore();
    }

    // 5) 하단 반투명 리본 명패 (유저명 + 스킨 엠블럼)
    const ribbonY = isTenMusou ? 50 : 32;
    ctx.textAlign = "center";
    ctx.font = "900 11.5px sans-serif";
    const ribbonText = `${skin.emblemText} ${st.playerNickname}`;
    const nw = Math.max(92, Math.ceil(ctx.measureText(ribbonText).width) + 28);
    const ribbonGrad = ctx.createLinearGradient(-nw / 2, 0, nw / 2, 0);
    ribbonGrad.addColorStop(0, "rgba(15, 23, 42, 0.15)");
    ribbonGrad.addColorStop(0.2, "rgba(15, 23, 42, 0.95)");
    ribbonGrad.addColorStop(0.8, "rgba(15, 23, 42, 0.95)");
    ribbonGrad.addColorStop(1, "rgba(15, 23, 42, 0.15)");
    ctx.fillStyle = ribbonGrad;
    ctx.fillRect(-nw / 2, ribbonY, nw, 19);

    ctx.strokeStyle = skin.primaryColor;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-nw * 0.42, ribbonY);
    ctx.lineTo(nw * 0.42, ribbonY);
    ctx.moveTo(-nw * 0.42, ribbonY + 19);
    ctx.lineTo(nw * 0.42, ribbonY + 19);
    ctx.stroke();

    ctx.fillStyle = "#F8FAFC";
    ctx.fillText(ribbonText, 0, ribbonY + 10);

    // 6) 5연참 이상 도발 대사 말풍선 (링 외곽 바깥쪽으로 깔끔하게 분리)
    const tauntText = st.tauntMessage || (st.streakCount >= 5 ? "내 앞을 막는 자, 모두 본성으로 돌아가라!" : "");
    if (tauntText && st.streakCount >= 5) {
      ctx.font = "900 10.5px sans-serif";
      const tw = Math.max(114, Math.ceil(ctx.measureText(tauntText).width) + 20);
      const bx = haloR * 0.62;
      const by = -haloR * 0.96;
      ctx.fillStyle = "rgba(14, 19, 30, 0.96)";
      ctx.beginPath();
      ctx.roundRect(bx, by, tw, 23, 6);
      ctx.fill();
      ctx.strokeStyle = skin.primaryColor;
      ctx.lineWidth = 1.8;
      ctx.stroke();

      ctx.fillStyle = "rgba(14, 19, 30, 0.96)";
      ctx.beginPath();
      ctx.moveTo(bx + 1, by + 13);
      ctx.lineTo(bx - 8, by + 18);
      ctx.lineTo(bx + 1, by + 20);
      ctx.closePath();
      ctx.fill();

      ctx.textAlign = "left";
      ctx.fillStyle = skin.secondaryColor;
      ctx.fillText(`"${tauntText}"`, bx + 10, by + 12);
    }

    ctx.restore();
  }
}
