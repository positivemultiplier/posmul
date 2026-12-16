import type { CityEntity, MarchEntity } from "@/domain/entities/game-models";
import { getNpcCityProfile, getRemainingHoldSeconds } from "@/domain/services/city-siege-policy";

function formatShortTimer(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

/**
 * 등급별(Tier 1 황성 낙양 / Tier 2 도읍 장안·허창 / Tier 3 주성 업성·건업)
 * 건축 실루엣이 완전히 다른 성채 렌더러
 */
export function drawDifferentiatedCity(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  hexSize: number,
  city: CityEntity,
  nowMs: number
) {
  const pulse = 0.5 + 0.5 * Math.sin(nowMs / 460);
  const isImperial = city.tier === 1;
  const isMetro = city.tier === 2;
  const scale = isImperial ? 1.16 : isMetro ? 1.0 : 0.88;
  const profile = getNpcCityProfile(city);
  const cityLv = profile.level;

  // 23차 #15: 거점 성채 2중 타원 접지 그림자 (지도 위에 떠 보이지 않게 착지감 강화!)
  ctx.save();
  ctx.fillStyle = "rgba(4, 7, 12, 0.28)";
  ctx.beginPath();
  ctx.ellipse(x, y + 11 * scale, 28 * scale, 12 * scale, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(4, 7, 12, 0.48)";
  ctx.beginPath();
  ctx.ellipse(x, y + 9 * scale, 21 * scale, 8.5 * scale, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 성채 오라
  const auraR = hexSize * (isImperial ? 1.25 : isMetro ? 1.05 : 0.9);
  const aura = ctx.createRadialGradient(x, y, 4, x, y, auraR);
  aura.addColorStop(
    0,
    city.status === "HOLDING"
      ? "rgba(239, 68, 68, 0.52)"
      : city.status === "DONATED"
        ? "rgba(16, 185, 129, 0.48)"
        : isImperial
          ? "rgba(250, 204, 21, 0.52)"
          : "rgba(223, 193, 134, 0.35)"
  );
  aura.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(x, y, auraR, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  if (isImperial) {
    // Tier 1 황성(낙양): 이중 황금 성곽 + 4방 망루 + 3층 황금 대전 처마
    ctx.strokeStyle = `rgba(250, 204, 21, ${0.55 + pulse * 0.35})`;
    ctx.lineWidth = 1.6;
    ctx.setLineDash([5, 3]);
    ctx.beginPath();
    ctx.arc(0, 0, 25, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // 외성 석곽
    ctx.fillStyle = "#5A4528";
    ctx.strokeStyle = "#F4D58D";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(-20, -11, 40, 22, 3);
    ctx.fill();
    ctx.stroke();

    // 4방 망루
    for (const [tx, ty] of [[-19, -12], [13, -12], [-19, 6], [13, 6]] as const) {
      ctx.fillStyle = "#78582B";
      ctx.fillRect(tx, ty, 6, 6);
      ctx.fillStyle = "#FACC15";
      ctx.fillRect(tx - 1, ty - 2, 8, 2.5);
    }

    // 3층 황금 대전 지붕
    for (let layer = 0; layer < 3; layer++) {
      const w = 24 - layer * 5;
      const ly = 3 - layer * 6.5;
      ctx.fillStyle = layer === 2 ? "#FDE047" : "#D99B26";
      ctx.strokeStyle = "#FEF9C3";
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(-w / 2 - 2, ly);
      ctx.lineTo(0, ly - 6);
      ctx.lineTo(w / 2 + 2, ly);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  } else if (isMetro) {
    // Tier 2 도읍 대성(장안·허창): 이중 석벽 + 비취 청기와 2층 누각 + 쌍전깃발
    ctx.fillStyle = "#3D4A58";
    ctx.strokeStyle = "#DFC186";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(-18, -9, 36, 19, 3);
    ctx.fill();
    ctx.stroke();

    // 성문 아치
    ctx.fillStyle = "#161D26";
    ctx.beginPath();
    ctx.arc(0, 10, 4.5, Math.PI, 0);
    ctx.fill();

    // 비취색 2층 누각 지붕
    ctx.fillStyle = "#2E7D6B";
    ctx.strokeStyle = "#A7F3D0";
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(-14, 0);
    ctx.lineTo(0, -10);
    ctx.lineTo(14, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#349A84";
    ctx.beginPath();
    ctx.moveTo(-9, -7);
    ctx.lineTo(0, -15);
    ctx.lineTo(9, -7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 쌍전깃발
    ctx.strokeStyle = "#FDE047";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-14, -9);
    ctx.lineTo(-14, -18);
    ctx.moveTo(14, -9);
    ctx.lineTo(14, -18);
    ctx.stroke();
    ctx.fillStyle = "#EF4444";
    ctx.fillRect(-14, -18, 6, 4);
    ctx.fillRect(14, -18, 6, 4);
  } else {
    // Tier 3 주성 거점(업성·건업): 육각 회청 석성 + 중앙 망루
    ctx.fillStyle = "#4B5563";
    ctx.strokeStyle = "#CBD5E1";
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const ang = (Math.PI / 3) * i - Math.PI / 6;
      const px = Math.cos(ang) * 16;
      const py = Math.sin(ang) * 13;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 중앙 석조 망루
    ctx.fillStyle = "#64748B";
    ctx.fillRect(-7, -11, 14, 14);
    ctx.fillStyle = "#B45309";
    ctx.beginPath();
    ctx.moveTo(-10, -10);
    ctx.lineTo(0, -17);
    ctx.lineTo(10, -10);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // 성채 명패 (등급 + 이름 + 수성/기부 상태)
  const labelW = isImperial ? 84 : 76;
  ctx.fillStyle = "rgba(18, 24, 32, 0.92)";
  ctx.beginPath();
  ctx.roundRect(x - labelW / 2, y + hexSize * 0.44, labelW, 25, 3);
  ctx.fill();
  ctx.strokeStyle = city.status === "HOLDING" ? "#F87171" : "#DFC186";
  ctx.lineWidth = 1.1;
  ctx.stroke();

  ctx.fillStyle = "#FFF7E2";
  ctx.font = "bold 10px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(`Lv.${cityLv} ${city.name}`, x, y + hexSize * 0.44 + 8.5);

  if (city.status === "HOLDING") {
    const remain = getRemainingHoldSeconds(city, nowMs);
    ctx.fillStyle = "#FCA5A5";
    ctx.font = "bold 8.5px monospace";
    ctx.fillText(`수성 ${formatShortTimer(remain)}`, x, y + hexSize * 0.44 + 19);
  } else if (city.status === "DONATED") {
    ctx.fillStyle = "#6EE7B7";
    ctx.font = "bold 8.5px sans-serif";
    ctx.fillText("기부확정", x, y + hexSize * 0.44 + 19);
  } else {
    ctx.fillStyle = "#F0D395";
    ctx.font = "bold 8.5px sans-serif";
    ctx.fillText(`${profile.gradeLabel} · 패업+${profile.hegemonyScore}`, x, y + hexSize * 0.44 + 19);
  }
}

/**
 * 군주 본성 외형 진화 렌더러
 * - 유저 본성: 군왕전(hall) Lv.1~2 목책 군영 → Lv.3~5 청기와 석성 → Lv.6~10 황금 대성채
 * - AI 군웅: 붉은 철갑 군웅 요새
 */
export function drawDifferentiatedHomeCastle(params: {
  readonly ctx: CanvasRenderingContext2D;
  readonly x: number;
  readonly y: number;
  readonly hexSize: number;
  readonly colorHex: string;
  readonly nickname: string;
  readonly hallLevel: number;
  readonly isAi: boolean;
}) {
  const { ctx, x, y, hexSize, colorHex, nickname, hallLevel, isAi } = params;

  ctx.save();
  ctx.translate(x, y);

  if (isAi) {
    // AI 군웅 요새 (검붉은 성벽 + 쌍깃발)
    ctx.fillStyle = "#3B1818";
    ctx.strokeStyle = colorHex;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-15, -8, 30, 17, 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#7F1D1D";
    ctx.beginPath();
    ctx.moveTo(-12, -7);
    ctx.lineTo(0, -16);
    ctx.lineTo(12, -7);
    ctx.closePath();
    ctx.fill();
  } else if (hallLevel >= 6) {
    // Lv.6~10 황금 용루 대성채
    ctx.fillStyle = "#4A3B22";
    ctx.strokeStyle = "#F4D58D";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(-17, -9, 34, 19, 3);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#D9A441";
    ctx.beginPath();
    ctx.moveTo(-14, -4);
    ctx.lineTo(0, -16);
    ctx.lineTo(14, -4);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#FEF08A";
    ctx.stroke();
  } else if (hallLevel >= 3) {
    // Lv.3~5 청기와 석성
    ctx.fillStyle = "#394654";
    ctx.strokeStyle = colorHex;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-15, -8, 30, 17, 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#2E6F62";
    ctx.beginPath();
    ctx.moveTo(-12, -6);
    ctx.lineTo(0, -15);
    ctx.lineTo(12, -6);
    ctx.closePath();
    ctx.fill();
  } else {
    // Lv.1~2 목책 군영
    ctx.fillStyle = "#5C4026";
    ctx.strokeStyle = colorHex;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(-13, -7, 26, 15, 2);
    ctx.fill();
    ctx.stroke();

    // 본진 천막 지붕
    ctx.fillStyle = "#C8B89A";
    ctx.beginPath();
    ctx.moveTo(-9, -4);
    ctx.lineTo(0, -13);
    ctx.lineTo(9, -4);
    ctx.closePath();
    ctx.fill();
  }

  // 세력 군기
  ctx.strokeStyle = "#EFE7D6";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(11, -5);
  ctx.lineTo(11, -18);
  ctx.stroke();
  ctx.fillStyle = colorHex;
  ctx.beginPath();
  ctx.moveTo(11, -18);
  ctx.lineTo(19, -15);
  ctx.lineTo(11, -12);
  ctx.closePath();
  ctx.fill();

  ctx.restore();

  const tag = isAi ? nickname : `Lv.${hallLevel} ${nickname}`;
  const w = Math.max(64, tag.length * 7.5 + 12);
  ctx.fillStyle = "rgba(16, 22, 30, 0.92)";
  ctx.beginPath();
  ctx.roundRect(x - w / 2, y + hexSize * 0.42, w, 17, 3);
  ctx.fill();
  ctx.strokeStyle = `${colorHex}EE`;
  ctx.lineWidth = 1.1;
  ctx.stroke();

  ctx.fillStyle = "#F8FAFC";
  ctx.font = "bold 9px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(tag, x, y + hexSize * 0.42 + 8.5);
}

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
