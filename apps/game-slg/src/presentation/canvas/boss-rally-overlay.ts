import type {
  AllianceRallyEntity,
  WorldBossEntity,
} from "@/domain/entities/game-models";
import { HexCoord } from "@/domain/value-objects/hex-coord";
import {
  MUSE_PROP_ANCHOR_Y,
  MUSE_SQUARE_ASSETS,
} from "../assets/muse-square-assets";

const bossUnitImageCache = new Map<string, HTMLImageElement | "LOADING" | "ERROR">();

function getBossUnitSprite(boss: WorldBossEntity): HTMLImageElement | null {
  if (typeof window === "undefined") return null;
  const code = boss.code.toUpperCase();
  const url =
    code.includes("CAVALRY") || code.includes("LU_BU") || boss.level >= 9
      ? MUSE_SQUARE_ASSETS.cavalry
      : code.includes("ARCHER") || code.includes("HUANG") || boss.level % 2 === 1
        ? MUSE_SQUARE_ASSETS.archer
        : MUSE_SQUARE_ASSETS.infantry;
  const cached = bossUnitImageCache.get(url);
  if (cached instanceof HTMLImageElement) return cached;
  if (cached === "LOADING" || cached === "ERROR") return null;
  bossUnitImageCache.set(url, "LOADING");
  const img = new Image();
  img.onload = () => bossUnitImageCache.set(url, img);
  img.onerror = () => bossUnitImageCache.set(url, "ERROR");
  img.src = url;
  return null;
}

/** 부활 대기 잔여 시간을 MM:SS 형식으로 포맷 */
function formatRespawnTimer(respawnAt: string | null, nowMs: number): string {
  if (!respawnAt) return "00:00";
  const targetMs = Date.parse(respawnAt);
  if (Number.isNaN(targetMs)) return "00:00";
  const remainSec = Math.max(0, Math.ceil((targetMs - nowMs) / 1000));
  const m = Math.floor(remainSec / 60);
  const s = remainSec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

/** 집결 출발까지 남은 초 계산 */
function getRallyRemainingSec(launchesAt: string, nowMs: number): number {
  const targetMs = Date.parse(launchesAt);
  if (Number.isNaN(targetMs)) return 0;
  return Math.max(0, Math.ceil((targetMs - nowMs) / 1000));
}

/** 원형 테두리 헬퍼 (중복 보일러플레이트 절감) */
function strokeRing(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  strokeStyle: string,
  lineWidth: number
): void {
  ctx.strokeStyle = strokeStyle;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
}

/** 보스 원형 배지 내부의 교차 쌍검 + 해골 실루엣 벡터 렌더러 */
function drawCrossedSwordsAndSkull(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  alpha: number
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.globalAlpha = alpha;

  // 1. 배면 교차 쌍검 벡터 (±42도 회전)
  for (const dir of [-1, 1] as const) {
    ctx.save();
    ctx.rotate(dir * 0.74);

    // 강철 도신 + 중앙 광택선
    ctx.fillStyle = "#E2E8F0";
    ctx.beginPath();
    ctx.moveTo(0, -13.5);
    ctx.lineTo(2.1, -9.5);
    ctx.lineTo(1.7, 5.5);
    ctx.lineTo(-1.7, 5.5);
    ctx.lineTo(-2.1, -9.5);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = "#FFFFFF";
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(0, -12.2);
    ctx.lineTo(0, 4.5);
    ctx.stroke();

    // 황금 코등이 + 손잡이 + 폼멜
    ctx.fillStyle = "#FACC15";
    ctx.fillRect(-4.6, 5.2, 9.2, 2.1);
    ctx.fillStyle = "#78350F";
    ctx.fillRect(-1.3, 7.3, 2.6, 4.2);
    ctx.fillStyle = "#FDE047";
    ctx.beginPath();
    ctx.arc(0, 12.1, 1.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 2. 전면 해골 실루엣 벡터 (크라운 + 광대뼈 + 턱선)
  ctx.fillStyle = "#FFF7ED";
  ctx.strokeStyle = "#450A0A";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(0, -2.1, 6.4, Math.PI * 0.86, Math.PI * 2.14, false);
  ctx.lineTo(5.6, 2.4);
  ctx.lineTo(3.8, 3.6);
  ctx.lineTo(3.4, 6.8);
  ctx.lineTo(-3.4, 6.8);
  ctx.lineTo(-3.8, 3.6);
  ctx.lineTo(-5.6, 2.4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 좌우 붉은 안와(눈구멍) + 발광 동공
  for (const eyeX of [-2.4, 2.4] as const) {
    ctx.fillStyle = "#450A0A";
    ctx.beginPath();
    ctx.ellipse(eyeX, -0.7, 1.85, 2.0, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#FB7185";
    ctx.beginPath();
    ctx.arc(eyeX, -0.7, 0.75, 0, Math.PI * 2);
    ctx.fill();
  }

  // 코 구멍 (역삼각형) + 치열 구분선
  ctx.fillStyle = "#450A0A";
  ctx.beginPath();
  ctx.moveTo(0, 1.0);
  ctx.lineTo(-1.1, 3.0);
  ctx.lineTo(1.1, 3.0);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = "#7F1D1D";
  ctx.lineWidth = 0.85;
  ctx.beginPath();
  ctx.moveTo(-1.4, 4.4);
  ctx.lineTo(-1.4, 6.7);
  ctx.moveTo(0, 4.4);
  ctx.lineTo(0, 6.7);
  ctx.moveTo(1.4, 4.4);
  ctx.lineTo(1.4, 6.7);
  ctx.stroke();

  ctx.restore();
}

/** 생존 중(ALIVE) 중원 보스 마커 렌더러 */
function drawAliveWorldBoss(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  hexSize: number,
  boss: WorldBossEntity,
  nowMs: number
): void {
  const centerY = y - 4;
  const pulse = 0.5 + 0.5 * Math.sin(nowMs / 360);

  ctx.save();

  // 1. 맥동하는 붉은 전장 오라 (Radial Gradient)
  const auraR = hexSize * (1.2 + pulse * 0.16);
  const aura = ctx.createRadialGradient(x, centerY, 4, x, centerY, auraR);
  aura.addColorStop(0, `rgba(220, 38, 38, ${(0.52 + pulse * 0.16).toFixed(3)})`);
  aura.addColorStop(0.55, `rgba(153, 27, 27, ${(0.24 + pulse * 0.08).toFixed(3)})`);
  aura.addColorStop(1, "rgba(127, 29, 29, 0)");
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(x, centerY, auraR, 0, Math.PI * 2);
  ctx.fill();

  // 2. 회전하는 크림슨 점선 링 + 역회전 내측 황금 점선 링
  ctx.save();
  ctx.translate(x, centerY);
  ctx.rotate((nowMs / 4600) % (Math.PI * 2));
  ctx.setLineDash([7, 4]);
  strokeRing(ctx, 0, 0, 26, `rgba(248, 113, 113, ${(0.76 + pulse * 0.2).toFixed(3)})`, 2.0);
  ctx.restore();

  ctx.save();
  ctx.translate(x, centerY);
  ctx.rotate(-((nowMs / 6400) % (Math.PI * 2)));
  ctx.setLineDash([4, 5]);
  strokeRing(ctx, 0, 0, 21.5, "rgba(251, 191, 36, 0.65)", 1.2);
  ctx.restore();

  // 3. 중앙 적 군단 부대 스프라이트 (Muse 투명 PNG + 2중 접지 그림자, 로딩 전 해골 폴백)
  const unitImg = getBossUnitSprite(boss);
  if (unitImg) {
    // 2중 접지 타원 그림자 (눈밭·초원 밀착)
    ctx.fillStyle = "rgba(5, 10, 8, 0.30)";
    ctx.beginPath();
    ctx.ellipse(x + 2, y + 7, 25, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(4, 7, 6, 0.50)";
    ctx.beginPath();
    ctx.ellipse(x + 1, y + 6, 17, 7.5, 0, 0, Math.PI * 2);
    ctx.fill();

    const sz = Math.round(hexSize * 1.32);
    ctx.drawImage(unitImg, x - sz / 2, y + 7 - sz * MUSE_PROP_ANCHOR_Y, sz, sz);
  } else {
    const badgeR = 17.5;
    const badgeGrad = ctx.createRadialGradient(x - 4, centerY - 5, 2, x, centerY, badgeR);
    badgeGrad.addColorStop(0, "#EF4444");
    badgeGrad.addColorStop(0.6, "#991B1B");
    badgeGrad.addColorStop(1, "#450A0A");
    ctx.fillStyle = badgeGrad;
    ctx.beginPath();
    ctx.arc(x, centerY, badgeR, 0, Math.PI * 2);
    ctx.fill();
    strokeRing(ctx, x, centerY, badgeR, "#F87171", 2.2);
    strokeRing(ctx, x, centerY, badgeR - 2.3, "rgba(250, 204, 21, 0.85)", 1.0);
    drawCrossedSwordsAndSkull(ctx, x, centerY, 0.96, 1.0);
  }

  // 4. 하단 깔끔한 명패: Lv + 이름 + 실시간 HP 게이지 바 + 작은 골드 태그 '전설 보물'
  const titleText = `Lv.${boss.level} ${boss.name}`;
  ctx.font = "bold 10px sans-serif";
  const plateW = Math.max(114, Math.ceil(ctx.measureText(titleText).width) + 22);
  const plateH = 37;
  const plateX = x - plateW / 2;
  const plateY = y + hexSize * 0.52;

  ctx.fillStyle = "rgba(20, 10, 14, 0.95)";
  ctx.beginPath();
  ctx.roundRect(plateX, plateY, plateW, plateH, 4);
  ctx.fill();
  ctx.strokeStyle = "#EF4444";
  ctx.lineWidth = 1.3;
  ctx.stroke();

  // 명패 1행: 보스 레벨 및 이름
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#FFF7ED";
  ctx.fillText(titleText, x, plateY + 9);

  // 명패 2행: 실시간 HP 게이지 바 (크림슨 → 오렌지 그라데이션)
  const hpRatio = boss.maxHp > 0 ? Math.max(0, Math.min(1, boss.currentHp / boss.maxHp)) : 0;
  const barPad = 7;
  const barX = plateX + barPad;
  const barY = plateY + 16;
  const barW = plateW - barPad * 2;
  const barH = 5.5;

  ctx.fillStyle = "rgba(15, 23, 42, 0.96)";
  ctx.beginPath();
  ctx.roundRect(barX, barY, barW, barH, 2.5);
  ctx.fill();

  if (hpRatio > 0) {
    const fillW = Math.max(3, barW * hpRatio);
    const hpGrad = ctx.createLinearGradient(barX, barY, barX + barW, barY);
    hpGrad.addColorStop(0, "#DC2626");
    hpGrad.addColorStop(0.55, "#EF4444");
    hpGrad.addColorStop(1, "#FB923C");
    ctx.fillStyle = hpGrad;
    ctx.beginPath();
    ctx.roundRect(barX, barY, fillW, barH, 2.5);
    ctx.fill();
    ctx.fillStyle = "rgba(255, 255, 255, 0.25)";
    ctx.fillRect(barX + 1.5, barY + 0.8, Math.max(0, fillW - 3), 1.2);
  }

  ctx.strokeStyle = "rgba(248, 113, 113, 0.4)";
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.roundRect(barX, barY, barW, barH, 2.5);
  ctx.stroke();

  // 명패 3행: 작은 골드 태그 '전설 보물' + 실시간 HP%
  const tagW = 46;
  const tagH = 11;
  const tagX = barX;
  const tagY = plateY + 23.5;
  const goldGrad = ctx.createLinearGradient(tagX, tagY, tagX + tagW, tagY);
  goldGrad.addColorStop(0, "#92400E");
  goldGrad.addColorStop(1, "#B45309");
  ctx.fillStyle = goldGrad;
  ctx.beginPath();
  ctx.roundRect(tagX, tagY, tagW, tagH, 2.5);
  ctx.fill();
  ctx.strokeStyle = "#FACC15";
  ctx.lineWidth = 0.85;
  ctx.stroke();

  ctx.fillStyle = "#FEF08A";
  ctx.font = "bold 7.5px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("전설 보물", tagX + tagW / 2, tagY + tagH / 2 + 0.3);

  ctx.fillStyle = "#FDBA74";
  ctx.font = "bold 8px monospace";
  ctx.textAlign = "right";
  ctx.fillText(`${Math.round(hpRatio * 100)}%`, barX + barW, tagY + tagH / 2 + 0.3);

  ctx.restore();
}

/** 격파됨(DEFEATED) 중원 보스 마커 렌더러 */
function drawDefeatedWorldBoss(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  hexSize: number,
  boss: WorldBossEntity,
  nowMs: number
): void {
  const centerY = y - 4;
  ctx.save();

  // 반투명 슬레이트 원형 베이스 + 점선 링 + 흐릿한 실루엣
  ctx.fillStyle = "rgba(30, 41, 59, 0.56)";
  ctx.beginPath();
  ctx.arc(x, centerY, 16, 0, Math.PI * 2);
  ctx.fill();

  ctx.setLineDash([5, 4]);
  strokeRing(ctx, x, centerY, 22, "rgba(148, 163, 184, 0.52)", 1.6);
  ctx.setLineDash([]);
  strokeRing(ctx, x, centerY, 16, "rgba(100, 116, 139, 0.6)", 1.2);
  drawCrossedSwordsAndSkull(ctx, x, centerY, 0.84, 0.36);

  // 하단 슬레이트 명패 (격파됨 · 부활 대기 MM:SS)
  const titleText = `Lv.${boss.level} ${boss.name}`;
  const statusText = `격파됨 · 부활 대기 ${formatRespawnTimer(boss.respawnAt, nowMs)}`;
  ctx.font = "bold 8.5px monospace";
  const statusW = ctx.measureText(statusText).width;
  ctx.font = "bold 9.5px sans-serif";
  const titleW = ctx.measureText(titleText).width;

  const plateW = Math.max(116, Math.ceil(Math.max(titleW, statusW)) + 16);
  const plateH = 28;
  const plateX = x - plateW / 2;
  const plateY = y + hexSize * 0.52;

  ctx.fillStyle = "rgba(15, 23, 42, 0.88)";
  ctx.beginPath();
  ctx.roundRect(plateX, plateY, plateW, plateH, 3.5);
  ctx.fill();
  ctx.strokeStyle = "rgba(148, 163, 184, 0.55)";
  ctx.lineWidth = 1.1;
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#CBD5E1";
  ctx.font = "bold 9.5px sans-serif";
  ctx.fillText(titleText, x, plateY + 9);

  ctx.fillStyle = "#94A3B8";
  ctx.font = "bold 8.5px monospace";
  ctx.fillText(statusText, x, plateY + 20.5);

  ctx.restore();
}

/**
 * Pass 5 최상단 중원 맵 보스 4종 마커 렌더러
 * - ALIVE: 맥동 붉은 오라 + 회전 크림슨 점선 링 + 진홍 배지(교차 쌍검·해골) + 하단 명패(HP바·전설 보물)
 * - DEFEATED: 반투명 슬레이트 링 + 격파됨 · 부활 대기 MM:SS
 */
export function drawWorldBossMarkers(
  ctx: CanvasRenderingContext2D,
  hexSize: number,
  worldBosses: ReadonlyArray<WorldBossEntity>,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  nowMs: number
): void {
  if (worldBosses.length === 0) return;

  for (const boss of worldBosses) {
    const { x, y } = new HexCoord(boss.q, boss.r).toPixel(hexSize);
    if (x < minX || x > maxX || y < minY || y > maxY) continue;
    if (boss.status === "ALIVE") {
      drawAliveWorldBoss(ctx, x, y, hexSize, boss, nowMs);
    } else {
      drawDefeatedWorldBoss(ctx, x, y, hexSize, boss, nowMs);
    }
  }
}

/**
 * Pass 5 최상단 연맹 공성 집결(Rally) 마커 렌더러
 * - status === "GATHERING" 목표 좌표에 황금+크림슨 펄스 소집 링 + 상단 배지 표시
 */
export function drawAllianceRallyMarkers(
  ctx: CanvasRenderingContext2D,
  hexSize: number,
  activeRallies: ReadonlyArray<AllianceRallyEntity>,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  nowMs: number
): void {
  if (activeRallies.length === 0) return;

  const p1 = (nowMs / 1150) % 1;
  const p2 = (nowMs / 1150 + 0.5) % 1;
  const rotCw = (nowMs / 3400) % (Math.PI * 2);
  const rotCcw = -((nowMs / 4800) % (Math.PI * 2));
  const badgeBob = Math.sin(nowMs / 320) * 2;

  for (const rally of activeRallies) {
    if (rally.status !== "GATHERING") continue;

    const { x, y } = new HexCoord(rally.targetQ, rally.targetR).toPixel(hexSize);
    if (x < minX || x > maxX || y < minY || y > maxY) continue;

    ctx.save();

    // 1. 황금 + 크림슨 역위상 확장 펄스 소집 링
    strokeRing(
      ctx,
      x,
      y,
      hexSize * (0.48 + p1 * 0.78),
      `rgba(250, 204, 21, ${((1 - p1) * 0.92).toFixed(3)})`,
      2.6 - p1 * 1.0
    );
    strokeRing(
      ctx,
      x,
      y,
      hexSize * (0.48 + p2 * 0.78),
      `rgba(239, 68, 68, ${((1 - p2) * 0.88).toFixed(3)})`,
      2.4 - p2 * 0.9
    );

    // 2. 회전하는 크림슨 외곽 소집 점선 링
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotCw);
    ctx.setLineDash([8, 4]);
    strokeRing(ctx, 0, 0, hexSize * 0.86, "rgba(239, 68, 68, 0.88)", 2.0);
    ctx.restore();

    // 3. 역회전 황금 내측 조준 링 + 4방 소집 화살표 틱
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotCcw);
    const innerR = hexSize * 0.68;
    strokeRing(ctx, 0, 0, innerR, "rgba(250, 204, 21, 0.9)", 1.6);
    ctx.fillStyle = "#FACC15";
    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.rotate((Math.PI / 2) * i);
      ctx.beginPath();
      ctx.moveTo(0, -innerR + 4.5);
      ctx.lineTo(-3.6, -innerR - 3.5);
      ctx.lineTo(3.6, -innerR - 3.5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    // 4. 상단 집결 배지: [연맹태그] 집결 N명 · Xs
    const remainSec = getRallyRemainingSec(rally.launchesAt, nowMs);
    const badgeText = `[${rally.allianceTag}] 집결 ${rally.memberCount}명 · ${remainSec}s`;

    ctx.font = "bold 9.5px sans-serif";
    const badgeW = Math.max(96, Math.ceil(ctx.measureText(badgeText).width) + 18);
    const badgeH = 20;
    const badgeX = x - badgeW / 2;
    const badgeY = y - hexSize * 1.18 - badgeH / 2 + badgeBob;

    const badgeBg = ctx.createLinearGradient(badgeX, badgeY, badgeX + badgeW, badgeY);
    badgeBg.addColorStop(0, "rgba(127, 29, 29, 0.96)");
    badgeBg.addColorStop(0.5, "rgba(45, 12, 18, 0.96)");
    badgeBg.addColorStop(1, "rgba(127, 29, 29, 0.96)");
    ctx.fillStyle = badgeBg;
    ctx.beginPath();
    ctx.roundRect(badgeX, badgeY, badgeW, badgeH, 4);
    ctx.fill();
    ctx.strokeStyle = "#FACC15";
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // 하단 중앙 황금 포인터 꼬리
    const tailY = badgeY + badgeH;
    ctx.fillStyle = "#FACC15";
    ctx.beginPath();
    ctx.moveTo(x - 4.5, tailY);
    ctx.lineTo(x + 4.5, tailY);
    ctx.lineTo(x, tailY + 5);
    ctx.closePath();
    ctx.fill();

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#FEF08A";
    ctx.fillText(badgeText, x, badgeY + badgeH / 2 + 0.3);

    ctx.restore();
  }
}
