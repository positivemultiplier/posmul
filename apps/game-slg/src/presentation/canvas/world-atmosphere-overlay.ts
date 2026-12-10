import type {
  CityEntity,
  HexTileEntity,
  MarchEntity,
  PlayerEntity,
} from "@/domain/entities/game-models";
import { getCityGarrisonStatus } from "@/domain/services/city-siege-policy";
import { HexCoord } from "@/domain/value-objects/hex-coord";
import type { WorldCameraState } from "./pixi-world-engine";

export type AtmosphereMode = "DAY" | "DUSK" | "NIGHT";

const MACRO_PROVINCES: ReadonlyArray<{
  readonly q: number;
  readonly r: number;
  readonly title: string;
  readonly sub: string;
}> = [
  { q: 20, r: 17, title: "사예 · 낙양", sub: "천하 황성" },
  { q: 27, r: 7, title: "하북 · 업성", sub: "북방 출생주" },
  { q: 9, r: 15, title: "관중 · 장안", sub: "서부 출생주" },
  { q: 25, r: 27, title: "예주 · 허창", sub: "중원 자원주" },
  { q: 26, r: 14, title: "연주 · 복양", sub: "동북 자원주" },
  { q: 33, r: 19, title: "서주 · 하비", sub: "동부 출생주" },
  { q: 7, r: 32, title: "파촉 · 성도", sub: "서남 출생주" },
  { q: 19, r: 33, title: "형주 · 양양", sub: "중남 출생주" },
  { q: 31, r: 33, title: "강동 · 건업", sub: "동남 출생주" },
];

export interface BattlefieldParticlesParams {
  readonly ctx: CanvasRenderingContext2D;
  readonly hexSize: number;
  readonly cities: ReadonlyArray<CityEntity>;
  readonly activeMarches: ReadonlyArray<MarchEntity>;
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
  readonly nowMs: number;
}

export interface StrategicMacroParams {
  readonly ctx: CanvasRenderingContext2D;
  readonly hexSize: number;
  readonly camera: WorldCameraState;
  readonly cities: ReadonlyArray<CityEntity>;
  readonly players: ReadonlyArray<PlayerEntity>;
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
  readonly nowMs: number;
}

export interface AtmosphereLightingParams {
  readonly ctx: CanvasRenderingContext2D;
  readonly width: number;
  readonly height: number;
  readonly hexSize: number;
  readonly isoY: number;
  readonly camera: WorldCameraState;
  readonly atmosphere: AtmosphereMode;
  readonly tiles: ReadonlyArray<HexTileEntity>;
  readonly cities: ReadonlyArray<CityEntity>;
  readonly players: ReadonlyArray<PlayerEntity>;
  readonly nowMs: number;
}

/** 채워진 원형 파티클 헬퍼 */
function fillCircle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  fillStyle: string | CanvasGradient
): void {
  ctx.fillStyle = fillStyle;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Pass 5 전장 파티클 렌더러 (결정론적 위상 순환 — 매 프레임 힙 할당 0)
 * - 공성/수성 중(HOLDING) 성채 주변: 타오르는 황금/주황 불티 + 위로 피어오르는 회색 전장 연기
 * - 이동 중인 행군(교전 단계 제외) 바로 뒤: 흩날리는 말발굽 먼지 구름
 */
export function drawBattlefieldParticles(params: BattlefieldParticlesParams): void {
  const { ctx, hexSize, cities, activeMarches, minX, maxX, minY, maxY, nowMs } = params;

  // 1. 공성 중(행군/교전 중 · 성벽 피해 · 수성 중) 대형 성채 다중 화염 기둥 & 전장 흑연 & 불티!
  for (const city of cities) {
    const status = getCityGarrisonStatus({ city, activeMarches });
    if (!status.isUnderSiege) continue;
    const { x, y } = new HexCoord(city.centerQ, city.centerR).toPixel(hexSize);
    if (x < minX || x > maxX || y < minY || y > maxY) continue;

    const isImperial = city.tier <= 1;
    const scale = isImperial ? 1.55 : city.tier === 2 ? 1.25 : 1.0;
    const pulse = 0.5 + 0.5 * Math.sin(nowMs / 180 + city.centerQ);
    const damageIntensity = Math.max(0.55, 1 - status.durabilityPct / 140);
    ctx.save();

    // 대형 성채 전역 붉은 공성 맥동 오라
    const outerRadius = (isImperial ? 96 : 64) * (0.94 + pulse * 0.08);
    const siegeAura = ctx.createRadialGradient(x, y, 8, x, y, outerRadius);
    siegeAura.addColorStop(0, `rgba(251, 146, 60, ${(0.34 * damageIntensity + pulse * 0.12).toFixed(3)})`);
    siegeAura.addColorStop(0.55, `rgba(220, 38, 38, ${(0.22 * damageIntensity + pulse * 0.08).toFixed(3)})`);
    siegeAura.addColorStop(1, "rgba(0, 0, 0, 0)");
    fillCircle(ctx, x, y, outerRadius, siegeAura);

    // 19타일 황성은 5개 성벽 지점, 7타일 주부는 3개 성문 지점에서 동시 발화!
    const fireAnchors: ReadonlyArray<readonly [number, number, number]> = isImperial
      ? [
          [0, -8, 1.15],
          [-56, -14, 0.92],
          [56, -12, 0.92],
          [-34, 34, 0.85],
          [36, 30, 0.85],
        ]
      : [
          [0, -6, 1.05],
          [-38, 8, 0.82],
          [38, 6, 0.82],
        ];

    for (let a = 0; a < fireAnchors.length; a++) {
      const [ox, oy, aScale] = fireAnchors[a]!;
      const fx = x + ox;
      const fy = y + oy;
      const localFlicker = 0.82 + 0.32 * Math.sin(nowMs / 110 + a * 2.1 + city.centerQ);

      // 1) 일렁이는 불기둥 코어 (주황 → 밝은 황금 중심)
      const flameH = 26 * aScale * localFlicker;
      const flameW = 13 * aScale;
      const flameGrad = ctx.createRadialGradient(fx, fy - 4, 1.5, fx, fy - flameH * 0.35, flameH);
      flameGrad.addColorStop(0, "rgba(255, 251, 204, 0.92)");
      flameGrad.addColorStop(0.35, "rgba(251, 146, 60, 0.78)");
      flameGrad.addColorStop(0.75, "rgba(220, 38, 38, 0.42)");
      flameGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = flameGrad;
      ctx.beginPath();
      ctx.ellipse(fx, fy - flameH * 0.38, flameW, flameH * 0.75, 0, 0, Math.PI * 2);
      ctx.fill();

      // 2) 검은 전장 연기 기둥 (지점당 4개 순환 입자)
      for (let i = 0; i < 4; i++) {
        const p = (nowMs / 2100 + i * 0.25 + a * 0.17) % 1;
        const alpha = Math.sin(p * Math.PI) * 0.44;
        const sx = fx + Math.sin(p * 4.8 + i + a) * 10 * aScale + p * 12;
        const sy = fy - 12 - p * 56 * scale * aScale;
        fillCircle(
          ctx,
          sx,
          sy,
          (5.5 + p * 13.5) * aScale,
          i % 2 === 0
            ? `rgba(24, 28, 36, ${alpha.toFixed(3)})`
            : `rgba(55, 62, 74, ${(alpha * 0.85).toFixed(3)})`
        );
      }
    }

    // 3) 성채 전역으로 흩날리는 불티 (24개 순환 입자)
    for (let i = 0; i < 24; i++) {
      const p = (nowMs / 1050 + i * 0.0416) % 1;
      const alpha = (1 - p) * (0.72 + 0.28 * Math.sin(p * Math.PI));
      const spread = isImperial ? 68 : 44;
      const ex = x + (((i * 37) % 100) / 50 - 1) * spread + Math.sin(p * 8.4 + i * 1.9) * 10;
      const ey = y + 14 - p * 64 * scale;
      const color =
        p < 0.3
          ? `rgba(254, 240, 138, ${alpha.toFixed(3)})`
          : p < 0.7
            ? `rgba(251, 146, 60, ${alpha.toFixed(3)})`
            : `rgba(239, 68, 68, ${alpha.toFixed(3)})`;
      fillCircle(ctx, ex, ey, Math.max(1.0, (2.8 - p * 1.6) * scale * 0.8), color);
    }
    ctx.restore();
  }

  // 2. 이동 중인 행군 바로 뒤 말발굽 먼지 구름 (교전 단계 제외)
  for (const march of activeMarches) {
    const isReturn = march.actionType === "RETURN";
    const startMs = Date.parse(march.departedAt);
    const battleEndsMs = march.battleEndsAt ? Date.parse(march.battleEndsAt) : startMs;
    const endMs = Date.parse(march.arrivesAt);
    if (isReturn && nowMs < battleEndsMs) continue;

    const moveStartMs = isReturn ? battleEndsMs : startMs;
    const progress = Math.max(
      0,
      Math.min(1, (nowMs - moveStartMs) / Math.max(1, endMs - moveStartMs))
    );
    if (progress <= 0.01 || progress >= 0.995) continue;

    const originPx = new HexCoord(march.originQ, march.originR).toPixel(hexSize);
    const targetPx = new HexCoord(march.targetQ, march.targetR).toPixel(hexSize);
    const dx = targetPx.x - originPx.x;
    const dy = targetPx.y - originPx.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 1) continue;

    const curX = originPx.x + dx * progress;
    const curY = originPx.y + dy * progress;
    if (curX < minX || curX > maxX || curY < minY || curY > maxY) continue;

    const ux = dx / dist;
    const uy = dy / dist;
    const cycleMs = isReturn ? 420 : 620;

    ctx.save();
    for (let i = 0; i < 6; i++) {
      const p = (nowMs / cycleMs + i * 0.1667) % 1;
      const trailDist = 14 + p * 28;
      const sway = (i % 2 === 0 ? 1 : -1) * (2.5 + p * 6.5) * Math.sin(p * 4.5 + i);
      const mx = curX - ux * trailDist - uy * sway;
      const my = curY - uy * trailDist + ux * sway;
      const alpha = (1 - p) * (isReturn ? 0.36 : 0.44);
      const color =
        i % 2 === 0
          ? `rgba(214, 198, 165, ${alpha.toFixed(3)})`
          : `rgba(184, 164, 128, ${(alpha * 0.85).toFixed(3)})`;
      fillCircle(ctx, mx, my, 2.6 + p * 5.8, color);
    }
    ctx.restore();
  }
}

/** 대형 전략 깃발 배지 헬퍼 (성채·핵심 본성 공용) */
function drawMacroBannerFlag(params: {
  readonly ctx: CanvasRenderingContext2D;
  readonly x: number;
  readonly y: number;
  readonly bannerColor: string;
  readonly borderColor: string;
  readonly emblem: string;
  readonly label: string;
  readonly scale: number;
  readonly wavePhase: number;
}): void {
  const { ctx, x, y, bannerColor, borderColor, emblem, label, scale, wavePhase } = params;
  const wave = Math.sin(wavePhase) * 2.5;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  // 황금 깃대 + 창촉
  ctx.strokeStyle = "#FDE68A";
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-12, 6);
  ctx.lineTo(-12, -32);
  ctx.stroke();
  fillCircle(ctx, -12, -33.5, 2.6, "#FACC15");

  // 펄럭이는 제비꼬리 대형 군기
  ctx.fillStyle = bannerColor;
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-11, -30);
  ctx.quadraticCurveTo(4, -32 + wave * 0.5, 20, -29 + wave);
  ctx.lineTo(14, -20 + wave * 0.8);
  ctx.lineTo(20, -11 + wave);
  ctx.quadraticCurveTo(4, -14 + wave * 0.5, -11, -12);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 군기 중앙 문장 글자
  ctx.fillStyle = "#FFFBEB";
  ctx.font = "900 11px serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(emblem, 2, -21 + wave * 0.45);

  // 하단 전략 지명 라벨
  ctx.font = "900 10.5px sans-serif";
  const w = Math.max(54, Math.ceil(ctx.measureText(label).width) + 14);
  ctx.fillStyle = "rgba(12, 18, 28, 0.92)";
  ctx.beginPath();
  ctx.roundRect(-w / 2, -6, w, 17, 3);
  ctx.fill();
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 1.3;
  ctx.stroke();
  ctx.fillStyle = "#FEF3C7";
  ctx.fillText(label, 0, 2.8);

  ctx.restore();
}

/**
 * 전략 줌아웃 모드 전용 오버레이 (camera.zoom < 0.62)
 * - 5대 주(州) 대지명을 웅장한 금빛 고지도 서체로 강조
 * - 세력별 핵심 본성 및 5대 성채 대형 깃발 배지 표시
 */
export function drawStrategicMacroOverlay(params: StrategicMacroParams): void {
  const { ctx, hexSize, camera, cities, players, minX, maxX, minY, maxY, nowMs } = params;
  if (camera.zoom >= 0.62) return;

  const macroAlpha = Math.max(0, Math.min(1, (0.62 - camera.zoom) / 0.14));
  const invScale = 1 / Math.max(0.45, camera.zoom);

  ctx.save();
  ctx.globalAlpha = macroAlpha;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  // 1. 5대 주(州) 웅장한 금빛 고지도 대지명
  for (const prov of MACRO_PROVINCES) {
    const { x, y } = new HexCoord(prov.q, prov.r).toPixel(hexSize);
    if (x < minX || x > maxX || y < minY || y > maxY) continue;

    ctx.save();
    ctx.translate(x, y - 10);

    const lineGrad = ctx.createLinearGradient(-72, 0, 72, 0);
    lineGrad.addColorStop(0, "rgba(250, 204, 21, 0)");
    lineGrad.addColorStop(0.5, "rgba(250, 204, 21, 0.72)");
    lineGrad.addColorStop(1, "rgba(250, 204, 21, 0)");
    ctx.strokeStyle = lineGrad;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-72, -21);
    ctx.lineTo(72, -21);
    ctx.moveTo(-54, 29);
    ctx.lineTo(54, 29);
    ctx.stroke();

    ctx.font = '900 32px "Georgia", "Batang", serif';
    ctx.lineWidth = 6.5;
    ctx.strokeStyle = "rgba(12, 16, 22, 0.88)";
    ctx.strokeText(prov.title, 0, 0);

    const goldGrad = ctx.createLinearGradient(0, -16, 0, 14);
    goldGrad.addColorStop(0, "#FEF9C3");
    goldGrad.addColorStop(0.5, "#FACC15");
    goldGrad.addColorStop(1, "#CA8A04");
    ctx.fillStyle = goldGrad;
    ctx.fillText(prov.title, 0, 0);

    ctx.font = '700 14px "Georgia", "Batang", serif';
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = "rgba(12, 16, 22, 0.82)";
    ctx.strokeText(prov.sub, 0, 21);
    ctx.fillStyle = "#FDE68A";
    ctx.fillText(prov.sub, 0, 21);
    ctx.restore();
  }

  // 2. 5대 성채 대형 전략 깃발 배지
  const cityScale = Math.min(1.55, 0.92 * invScale * 0.72);
  for (const city of cities) {
    const { x, y } = new HexCoord(city.centerQ, city.centerR).toPixel(hexSize);
    if (x < minX || x > maxX || y < minY || y > maxY) continue;

    const isImperial = city.tier === 1;
    const bannerColor =
      city.status === "HOLDING"
        ? "#991B1B"
        : city.status === "DONATED"
          ? "#065F46"
          : isImperial
            ? "#92400E"
            : "#1E3A5F";
    const borderColor =
      city.status === "HOLDING" ? "#FCA5A5" : city.status === "DONATED" ? "#6EE7B7" : "#FACC15";

    drawMacroBannerFlag({
      ctx,
      x,
      y: y - hexSize * 0.55,
      bannerColor,
      borderColor,
      emblem: isImperial ? "황" : city.tier === 2 ? "도" : "주",
      label: city.name,
      scale: isImperial ? cityScale * 1.15 : cityScale,
      wavePhase: nowMs / 240 + city.centerQ,
    });
  }

  // 3. 세력별 핵심 군주 본성 대형 깃발 배지
  const playerScale = Math.min(1.3, 0.78 * invScale * 0.7);
  for (const p of players) {
    const { x, y } = new HexCoord(p.homeQ, p.homeR).toPixel(hexSize);
    if (x < minX || x > maxX || y < minY || y > maxY) continue;

    drawMacroBannerFlag({
      ctx,
      x,
      y: y - hexSize * 0.4,
      bannerColor: p.colorHex,
      borderColor: p.factionType === "USER" ? "#FDE047" : "#E2E8F0",
      emblem: p.nickname.slice(0, 1) || "군",
      label: p.nickname,
      scale: playerScale,
      wavePhase: nowMs / 270 + p.homeQ + p.homeR,
    });
  }

  ctx.restore();
}

/** 야전 황금 성화(城火) 등불 글로우 헬퍼 (스크린 좌표계 + 뷰포트 컬링) */
function drawNightTorchAtCoord(params: {
  readonly ctx: CanvasRenderingContext2D;
  readonly q: number;
  readonly r: number;
  readonly hexSize: number;
  readonly isoY: number;
  readonly width: number;
  readonly height: number;
  readonly camera: WorldCameraState;
  readonly baseRadius: number;
  readonly intensity: number;
  readonly flicker: number;
}): void {
  const { ctx, q, r, hexSize, isoY, width, height, camera, baseRadius, intensity, flicker } = params;
  const px = new HexCoord(q, r).toPixel(hexSize);
  const sx = width / 2 + camera.x + px.x * camera.zoom;
  const sy = height / 2 + camera.y + px.y * camera.zoom * isoY;
  const radius = baseRadius * camera.zoom * flicker;
  if (sx < -radius || sx > width + radius || sy < -radius || sy > height + radius) return;

  const grad = ctx.createRadialGradient(sx, sy, 1, sx, sy, radius);
  grad.addColorStop(0, `rgba(254, 243, 199, ${(0.55 * intensity).toFixed(3)})`);
  grad.addColorStop(0.28, `rgba(251, 191, 36, ${(0.34 * intensity).toFixed(3)})`);
  grad.addColorStop(0.65, `rgba(234, 88, 12, ${(0.14 * intensity).toFixed(3)})`);
  grad.addColorStop(1, "rgba(0, 0, 0, 0)");
  fillCircle(ctx, sx, sy, radius, grad);
}

/**
 * 스크린 공간 주간(DAY) · 황혼(DUSK) · 야전(NIGHT) 시네마틱 라이팅 & 비네팅
 * - DAY: 맑은 중원 햇살 비네팅 + 은은한 공기 입자
 * - DUSK: 따뜻한 석양 황금/크림슨 대기 오버레이
 * - NIGHT: 청남빛 야전 달빛 필터 + 화면 내 성채·본성·전진 요새(FORT) 황금 성화 등불 글로우
 */
export function drawAtmosphereLighting(params: AtmosphereLightingParams): void {
  const { ctx, width, height, hexSize, isoY, camera, atmosphere, tiles, cities, players, nowMs } = params;
  const maxDim = Math.max(width, height);
  ctx.save();

  if (atmosphere === "DAY") {
    const sun = ctx.createRadialGradient(width * 0.16, height * 0.12, 10, width * 0.16, height * 0.12, maxDim * 0.72);
    sun.addColorStop(0, "rgba(255, 250, 224, 0.12)");
    sun.addColorStop(0.5, "rgba(254, 243, 199, 0.04)");
    sun.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = sun;
    ctx.fillRect(0, 0, width, height);

    for (let i = 0; i < 20; i++) {
      const mx = ((i * 197 + nowMs * (0.012 + (i % 3) * 0.004)) % (width + 40)) - 20;
      const my = (i * 131 + Math.sin(nowMs / 1800 + i * 1.3) * 28 + height) % height;
      const alpha = 0.18 + 0.18 * Math.sin(nowMs / 950 + i * 2.1);
      fillCircle(ctx, mx, my, 1.1 + (i % 3) * 0.45, `rgba(255, 251, 235, ${alpha.toFixed(3)})`);
    }
  } else if (atmosphere === "DUSK") {
    const duskSky = ctx.createLinearGradient(0, 0, 0, height);
    duskSky.addColorStop(0, "rgba(217, 119, 6, 0.2)");
    duskSky.addColorStop(0.48, "rgba(180, 83, 9, 0.1)");
    duskSky.addColorStop(1, "rgba(127, 29, 29, 0.22)");
    ctx.fillStyle = duskSky;
    ctx.fillRect(0, 0, width, height);

    const sunset = ctx.createRadialGradient(width * 0.82, height * 0.18, 12, width * 0.82, height * 0.18, maxDim * 0.68);
    sunset.addColorStop(0, "rgba(251, 146, 60, 0.22)");
    sunset.addColorStop(0.45, "rgba(239, 68, 68, 0.08)");
    sunset.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = sunset;
    ctx.fillRect(0, 0, width, height);

    for (let i = 0; i < 16; i++) {
      const mx = ((i * 211 + nowMs * 0.015) % (width + 40)) - 20;
      const my = (i * 149 + Math.cos(nowMs / 1600 + i) * 24 + height) % height;
      const alpha = 0.22 + 0.18 * Math.sin(nowMs / 820 + i);
      fillCircle(ctx, mx, my, 1.3 + (i % 2) * 0.5, `rgba(253, 224, 71, ${alpha.toFixed(3)})`);
    }
  } else {
    // NIGHT: 짙은 청남빛 야전 달빛 필터 + 성채/본성/전진요새 황금 성화 등불 글로우
    ctx.fillStyle = "rgba(8, 16, 36, 0.34)";
    ctx.fillRect(0, 0, width, height);

    const moon = ctx.createRadialGradient(width * 0.5, height * 0.08, 10, width * 0.5, height * 0.08, maxDim * 0.72);
    moon.addColorStop(0, "rgba(147, 197, 253, 0.11)");
    moon.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = moon;
    ctx.fillRect(0, 0, width, height);

    ctx.save();
    ctx.globalCompositeOperation = "screen";
    for (const city of cities) {
      drawNightTorchAtCoord({
        ctx, q: city.centerQ, r: city.centerR, hexSize, isoY, width, height, camera,
        baseRadius: city.tier === 1 ? 82 : city.tier === 2 ? 64 : 52,
        intensity: 1.0,
        flicker: 0.88 + 0.12 * Math.sin(nowMs / 170 + city.centerQ) * Math.cos(nowMs / 290 + city.centerR),
      });
    }
    for (const p of players) {
      drawNightTorchAtCoord({
        ctx, q: p.homeQ, r: p.homeR, hexSize, isoY, width, height, camera,
        baseRadius: 46,
        intensity: 0.85,
        flicker: 0.88 + 0.12 * Math.sin(nowMs / 190 + p.homeQ * 2 + p.homeR),
      });
    }
    for (const tile of tiles) {
      if (tile.buildingType !== "FORT") continue;
      drawNightTorchAtCoord({
        ctx, q: tile.q, r: tile.r, hexSize, isoY, width, height, camera,
        baseRadius: 34,
        intensity: 0.78,
        flicker: 0.86 + 0.14 * Math.sin(nowMs / 160 + tile.q * 3 + tile.r),
      });
    }
    ctx.restore();
  }

  // 공통 시네마틱 비네팅
  const vigColor =
    atmosphere === "NIGHT"
      ? "rgba(4, 9, 22, 0.62)"
      : atmosphere === "DUSK"
        ? "rgba(28, 12, 18, 0.54)"
        : "rgba(10, 15, 20, 0.44)";
  const vig = ctx.createRadialGradient(
    width / 2, height / 2, Math.min(width, height) * 0.36,
    width / 2, height / 2, maxDim * 0.82
  );
  vig.addColorStop(0, "rgba(0,0,0,0)");
  vig.addColorStop(1, vigColor);
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, width, height);

  ctx.restore();
}
