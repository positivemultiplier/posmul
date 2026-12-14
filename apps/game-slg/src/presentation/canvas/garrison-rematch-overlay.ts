import type { MarchEntity } from "@/domain/entities/game-models";
import { TROOP_LABELS, type TroopType } from "@/domain/value-objects/troop-type";
import { HexCoord } from "@/domain/value-objects/hex-coord";
import {
  MUSE_PROP_ANCHOR_Y,
  MUSE_SQUARE_ASSETS,
} from "../assets/muse-square-assets";
import type { LabelCollisionRegistry } from "./label-layout";

/** 월드맵 현지 주둔(GARRISONED) 및 적 주둔 스택 마커 인터페이스 */
export interface GarrisonedSquadMarker {
  readonly id: string;
  readonly name: string;
  readonly q: number;
  readonly r: number;
  readonly troopsCount: number;
  readonly troopType?: TroopType;
  readonly commanderName: string | null;
  readonly commanderPortraitUrl: string | null;
  readonly side?: "FRIENDLY" | "ENEMY";
  readonly stackCount?: number;
  /** 세력 경계선과 일치시킬 강조 색상(hex) */
  readonly accentHex?: string;
}

const unitSpriteCache = new Map<string, HTMLImageElement | "LOADING" | "ERROR">();

export function getSquadUnitSprite(troopType?: TroopType): HTMLImageElement | null {
  if (typeof window === "undefined") return null;
  const url =
    troopType === "CAVALRY"
      ? MUSE_SQUARE_ASSETS.cavalry
      : troopType === "ARCHER"
        ? MUSE_SQUARE_ASSETS.archer
        : troopType === "SIEGE"
          ? MUSE_SQUARE_ASSETS.ram
          : MUSE_SQUARE_ASSETS.infantry;
  const cached = unitSpriteCache.get(url);
  if (cached instanceof HTMLImageElement) return cached;
  if (cached === "LOADING" || cached === "ERROR") return null;
  unitSpriteCache.set(url, "LOADING");
  const img = new Image();
  img.onload = () => unitSpriteCache.set(url, img);
  img.onerror = () => unitSpriteCache.set(url, "ERROR");
  img.src = url;
  return null;
}

/** 주장 원형 초상화 렌더링 헬퍼 (이미지 없을 시 세력 이니셜 폴백) */
function drawCircularPortrait(params: {
  readonly ctx: CanvasRenderingContext2D;
  readonly cx: number;
  readonly cy: number;
  readonly radius: number;
  readonly portraitImg: HTMLImageElement | null;
  readonly fallbackBg: string;
  readonly fallbackChar: string;
}): void {
  const { ctx, cx, cy, radius, portraitImg, fallbackBg, fallbackChar } = params;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.clip();
  if (portraitImg) {
    ctx.drawImage(portraitImg, cx - radius, cy - radius, radius * 2, radius * 2);
  } else {
    ctx.fillStyle = fallbackBg;
    ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
    ctx.fillStyle = "#FFFBEB";
    ctx.font = "bold 11px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(fallbackChar, cx, cy + 0.5);
  }
  ctx.restore();
}

/** 우상단 미니 방패 문장 벡터 (현지 주둔 상징) */
function drawMiniShieldBadge(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = "#065F46";
  ctx.strokeStyle = "#FACC15";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(0, -6.5);
  ctx.lineTo(5.2, -4.2);
  ctx.lineTo(4.6, 1.4);
  ctx.quadraticCurveTo(0, 6.2, 0, 6.6);
  ctx.quadraticCurveTo(0, 6.2, -4.6, 1.4);
  ctx.lineTo(-5.2, -4.2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 방패 중앙 십자 문양
  ctx.strokeStyle = "#A7F3D0";
  ctx.lineWidth = 1.0;
  ctx.beginPath();
  ctx.moveTo(0, -3.5);
  ctx.lineTo(0, 3.2);
  ctx.moveTo(-2.6, -0.8);
  ctx.lineTo(2.6, -0.8);
  ctx.stroke();
  ctx.restore();
}

/** 우상단 교차 쌍검 원형 아이콘 벡터 (무승부 연속 전투 대치 상징) */
function drawMiniCrossedSwordsBadge(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  nowMs: number
): void {
  const glint = Math.sin(nowMs / 160) * 0.08;
  ctx.save();
  ctx.translate(cx, cy);

  ctx.fillStyle = "#7F1D1D";
  ctx.strokeStyle = "#FACC15";
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.arc(0, 0, 7.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  for (const dir of [-1, 1] as const) {
    ctx.save();
    ctx.rotate(dir * (0.72 + glint));
    ctx.strokeStyle = "#F8FAFC";
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(0, 4.2);
    ctx.lineTo(0, -5.0);
    ctx.stroke();

    ctx.strokeStyle = "#FACC15";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-2.5, 2.0);
    ctx.lineTo(2.5, 2.0);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

/**
 * Pass 5 최상단 현지 주둔 부대(GARRISONED) 얼굴 마커 렌더러
 * - 주장 장수 원형 얼굴(반지름 15px) + 에메랄드/황금 이중 방패 링 + [주둔 · N명] 배지
 */
export function drawGarrisonedSquadMarkers(
  ctx: CanvasRenderingContext2D,
  hexSize: number,
  garrisonedSquads: ReadonlyArray<GarrisonedSquadMarker>,
  getCachedPortrait: (url: string | null | undefined) => HTMLImageElement | null,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  labelRegistry?: LabelCollisionRegistry,
  pass: "ALL" | "LABELS_ONLY" | "SPRITES_ONLY" = "ALL"
): void {
  if (garrisonedSquads.length === 0) return;

  // 같은 타일(q, r, side)의 부대들을 군단 단위로 묶어 xN 표기 및 겹침 원천 제거
  const grouped = new Map<
    string,
    {
      readonly rep: GarrisonedSquadMarker;
      totalUnits: number;
      totalTroops: number;
    }
  >();
  for (const sq of garrisonedSquads) {
    const key = `${sq.q},${sq.r},${sq.side ?? "FRIENDLY"}`;
    const prev = grouped.get(key);
    const inc = sq.stackCount ?? 1;
    if (!prev) {
      grouped.set(key, { rep: sq, totalUnits: inc, totalTroops: sq.troopsCount });
    } else {
      prev.totalUnits += inc;
      prev.totalTroops += sq.troopsCount;
    }
  }

  for (const { rep: squad, totalUnits, totalTroops } of grouped.values()) {
    const { x, y } = new HexCoord(squad.q, squad.r).toPixel(hexSize);
    if (x < minX || x > maxX || y < minY || y > maxY) continue;

    const isEnemy = squad.side === "ENEMY";
    const accent = squad.accentHex ?? (isEnemy ? "#EF4444" : "#10B981");
    const portraitImg = getCachedPortrait(squad.commanderPortraitUrl);
    const unitImg = getSquadUnitSprite(squad.troopType);
    const unitSz = Math.round(hexSize * 1.66);

    // 주장 원형 초상 칩은 스프라이트 좌상단 어깨 밖으로 분리
    const chipR = 10.5;
    const cx = x - unitSz * 0.34;
    const cy = y - unitSz * 0.48;

    ctx.save();

    // Pass 1: 이름표 / 주둔 칩 (스프라이트보다 아래 레이어에 그려져 가림 방지)
    if (pass === "ALL" || pass === "LABELS_ONLY") {
      const troopShort = squad.troopType ? TROOP_LABELS[squad.troopType] : "주둔";
      const commanderShort = squad.commanderName ? `${squad.commanderName} ` : "";
      const corpsSuffix = totalUnits >= 2 ? ` ×${totalUnits}` : "";
      const badgeText = isEnemy
        ? `⚔ ${commanderShort}군단 ×${totalUnits}`
        : `[${troopShort}] ${commanderShort}${corpsSuffix}· ${totalTroops.toLocaleString()}`;
      ctx.font = "bold 8.5px sans-serif";
      const badgeW = Math.max(74, Math.ceil(ctx.measureText(badgeText).width) + 12);
      const badgeH = 15;
      const rawBadgeX = x - badgeW / 2;
      const rawBadgeY = y + 12;
      const placed = labelRegistry
        ? labelRegistry.place(rawBadgeX, rawBadgeY, badgeW, badgeH)
        : { x: rawBadgeX, y: rawBadgeY };

      ctx.fillStyle = isEnemy ? "rgba(28, 12, 24, 0.94)" : "rgba(6, 44, 36, 0.94)";
      ctx.beginPath();
      ctx.roundRect(placed.x, placed.y, badgeW, badgeH, 3);
      ctx.fill();
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = isEnemy ? "#F5D0FE" : "#A7F3D0";
      ctx.fillText(badgeText, placed.x + badgeW / 2, placed.y + badgeH / 2 + 0.3);
    }

    // Pass 2: 부대 스프라이트 + 좌상단 초상 칩 + 우상단 군단 xN 뱃지 (항상 이름표보다 위!)
    if (pass === "ALL" || pass === "SPRITES_ONLY") {
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.ellipse(x, y + 6, 25, 10.5, 0, 0, Math.PI * 2);
      ctx.stroke();

      const aura = ctx.createRadialGradient(x, y - 14, 4, x, y - 14, unitSz * 0.54);
      aura.addColorStop(
        0,
        isEnemy ? "rgba(254, 215, 170, 0.28)" : "rgba(167, 243, 208, 0.32)"
      );
      aura.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(x, y - 14, unitSz * 0.54, 0, Math.PI * 2);
      ctx.fill();

      if (unitImg) {
        ctx.fillStyle = "rgba(5, 10, 8, 0.32)";
        ctx.beginPath();
        ctx.ellipse(x + 2, y + 7, 24, 10.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "rgba(4, 7, 6, 0.52)";
        ctx.beginPath();
        ctx.ellipse(x + 1, y + 6, 15.5, 6.8, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.save();
        ctx.shadowColor = isEnemy ? "rgba(254, 202, 202, 0.56)" : "rgba(167, 243, 208, 0.65)";
        ctx.shadowBlur = 7;
        ctx.drawImage(unitImg, x - unitSz / 2, y + 6 - unitSz * MUSE_PROP_ANCHOR_Y, unitSz, unitSz);
        ctx.restore();
      }

      if (totalUnits >= 2) {
        const ghostLayers = Math.min(2, totalUnits - 1);
        for (let g = ghostLayers; g >= 1; g--) {
          ctx.fillStyle = isEnemy ? "rgba(88, 28, 135, 0.85)" : "rgba(6, 78, 59, 0.85)";
          ctx.strokeStyle = accent;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(cx + g * 4, cy - g * 2, chipR - 1, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }

      drawCircularPortrait({
        ctx,
        cx,
        cy,
        radius: chipR,
        portraitImg,
        fallbackBg: isEnemy ? "#581C87" : "#064E3B",
        fallbackChar: (squad.commanderName ?? squad.name).slice(0, 1) || "주",
      });

      ctx.strokeStyle = accent;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.arc(cx, cy, chipR + 0.6, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = "#FACC15";
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.arc(cx, cy, chipR - 1.2, 0, Math.PI * 2);
      ctx.stroke();

      // 우상단 군단 xN 뱃지 (같은 타일 부대 수 표기)
      const rx = x + unitSz * 0.30;
      const ry = y - unitSz * 0.48;
      if (totalUnits >= 2 || isEnemy) {
        ctx.fillStyle = isEnemy ? "#7E22CE" : "#047857";
        ctx.strokeStyle = "#FEF08A";
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.roundRect(rx - 13, ry - 8, 26, 16, 8);
        ctx.fill();
        ctx.stroke();
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = "#FFFBEB";
        ctx.font = "900 8.5px monospace";
        ctx.fillText(`×${totalUnits}`, rx, ry + 0.4);
      } else {
        drawMiniShieldBadge(ctx, rx, ry);
      }
    }

    ctx.restore();
  }
}

/**
 * Pass 5 최상단 무승부 연속 전투(REMATCH) 대치 연출 렌더러
 * - battleEndsMs ~ arrivesAt 대치 구간(3.5초~7초)에 해당 타일 위에서 대치 유지
 * - 주장 얼굴 + 맥동하는 진홍 교전 대치 링 + 교차 쌍검 아이콘 + [연전 N차 · Xs] 배지
 */
export function drawRematchStandbyMarker(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  march: MarchEntity,
  portraitImg: HTMLImageElement | null,
  remainSec: number,
  nowMs: number
): void {
  const pulse = 0.5 + 0.5 * Math.sin(nowMs / 240);
  const ringP = (nowMs / 950) % 1;
  const bobY = Math.sin(nowMs / 260) * 1.2;
  const cy = y - 2 + bobY;
  const avatarR = 16;

  ctx.save();

  // 1. 맥동하는 진홍 전장 열기 글로우
  const auraR = 26 + pulse * 5;
  const aura = ctx.createRadialGradient(x, cy, 4, x, cy, auraR);
  aura.addColorStop(0, `rgba(220, 38, 38, ${(0.38 + pulse * 0.16).toFixed(3)})`);
  aura.addColorStop(1, "rgba(220, 38, 38, 0)");
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(x, cy, auraR, 0, Math.PI * 2);
  ctx.fill();

  // 2. 확장하는 진홍 교전 대치 충격 링
  ctx.strokeStyle = `rgba(239, 68, 68, ${((1 - ringP) * 0.88).toFixed(3)})`;
  ctx.lineWidth = 2.4 - ringP * 0.9;
  ctx.beginPath();
  ctx.arc(x, cy, avatarR + 2 + ringP * 18, 0, Math.PI * 2);
  ctx.stroke();

  // 3. 회전하는 진홍 점선 대치 링
  ctx.save();
  ctx.translate(x, cy);
  ctx.rotate((nowMs / 3200) % (Math.PI * 2));
  ctx.strokeStyle = `rgba(248, 113, 113, ${(0.78 + pulse * 0.2).toFixed(3)})`;
  ctx.lineWidth = 2.0;
  ctx.setLineDash([6, 4]);
  ctx.beginPath();
  ctx.arc(0, 0, avatarR + 6.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // 4. 주장 장수 원형 얼굴 + 진홍/황금 이중 테두리
  drawCircularPortrait({
    ctx,
    cx: x,
    cy,
    radius: avatarR - 1,
    portraitImg,
    fallbackBg: "#7F1D1D",
    fallbackChar: (march.commanderName ?? "전").slice(0, 1) || "전",
  });

  ctx.strokeStyle = "#EF4444";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(x, cy, avatarR, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = "#FACC15";
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.arc(x, cy, avatarR - 2.1, 0, Math.PI * 2);
  ctx.stroke();

  // 5. 우상단 교차 쌍검 아이콘
  drawMiniCrossedSwordsBadge(ctx, x + avatarR * 0.8, cy - avatarR * 0.72, nowMs);

  // 6. 하단 대치 배지: [연전 N차 · Xs]
  const roundNum = (march.rematchCount ?? 1) + 1;
  const badgeText = `[연전 ${roundNum}차 · ${remainSec}s]`;
  ctx.font = "bold 9px sans-serif";
  const badgeW = Math.max(78, Math.ceil(ctx.measureText(badgeText).width) + 14);
  const badgeH = 16;
  const badgeX = x - badgeW / 2;
  const badgeY = cy + avatarR + 4;

  ctx.fillStyle = "rgba(69, 10, 10, 0.95)";
  ctx.beginPath();
  ctx.roundRect(badgeX, badgeY, badgeW, badgeH, 3.5);
  ctx.fill();
  ctx.strokeStyle = "#F87171";
  ctx.lineWidth = 1.25;
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#FEF08A";
  ctx.fillText(badgeText, x, badgeY + badgeH / 2 + 0.3);

  ctx.restore();
}
