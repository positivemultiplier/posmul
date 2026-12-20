import type { MarchEntity } from "@/domain/entities/game-models";
import {
  AI_ROLE_VISUALS,
  type AiBattlefieldRole,
} from "@/domain/services/ai-ambient-battlefield.service";
import { TROOP_LABELS, type TroopType } from "@/domain/value-objects/troop-type";
import { HexCoord } from "@/domain/value-objects/hex-coord";
import {
  MUSE_PROP_ANCHOR_Y,
  MUSE_SQUARE_ASSETS,
} from "../assets/muse-square-assets";
import {
  LABEL_PRIORITY,
  resolveMapLabelLod,
  type LabelCollisionRegistry,
} from "./label-layout";

/** 같은 타일 군단 통합 임계치 및 표시 상한 (실제 부대 수 불변, 표시만 정리) */
export const CORPS_COLLAPSE_THRESHOLD = 10;
export const CORPS_DISPLAY_CAP = 99;

export function formatCorpsCountBadge(totalUnits: number): string {
  return totalUnits > CORPS_DISPLAY_CAP ? `×${CORPS_DISPLAY_CAP}+` : `×${totalUnits}`;
}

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
  /** AI 전장 4대 역할(수비 · 순찰 · 공병/운송 · 라이벌) */
  readonly aiRole?: AiBattlefieldRole;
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
  pass: "ALL" | "LABELS_ONLY" | "SPRITES_ONLY" = "ALL",
  options?: {
    readonly zoom?: number;
    readonly sideFilter?: "ALL" | "FRIENDLY_ONLY" | "ENEMY_ONLY";
  }
): void {
  if (garrisonedSquads.length === 0) return;

  const zoom = options?.zoom ?? 1.0;
  const lod = resolveMapLabelLod(zoom);
  const isStrategic = lod === "STRATEGIC";
  const sideFilter = options?.sideFilter ?? "ALL";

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
    const isEnemy = sq.side === "ENEMY";
    if (sideFilter === "FRIENDLY_ONLY" && isEnemy) continue;
    if (sideFilter === "ENEMY_ONLY" && !isEnemy) continue;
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
    // #1 에셋 접지: 주둔 부대를 1타일 다이아몬드 풋프린트 안(52px)으로 축소 + 발밑 y+11 밀착
    const unitSz = Math.round(hexSize * 1.18);
    const groundY = y + Math.round(hexSize * 0.25);
    const isLargeCorps = totalUnits >= CORPS_COLLAPSE_THRESHOLD;
    const roleMeta = squad.aiRole ? AI_ROLE_VISUALS[squad.aiRole] : null;

    // 주장 원형 초상 칩은 스프라이트 좌상단 어깨 밖으로 분리
    const chipR = 9.5;
    const cx = x - unitSz * 0.36;
    const cy = groundY - unitSz * 0.62;

    ctx.save();

    // Pass 1: 레퍼런스 스타일 초슬림 이름표 (검은 사각 박스·이모지·병력수·역할 태그 전부 제거 → 스프라이트 머리 위 깔끔한 외곽선 이름 1단어!)
    if (!isStrategic && (pass === "ALL" || pass === "LABELS_ONLY")) {
      const commanderShort = (squad.commanderName || squad.name || "부대").slice(0, 4);
      const countSuffix = totalUnits >= 2 ? ` ×${totalUnits}` : "";
      const cleanText = `${commanderShort}${countSuffix}`;

      ctx.font = "900 10.5px sans-serif";
      const textW = Math.ceil(ctx.measureText(cleanText).width) + 6;
      const textH = 14;
      const rawX = x - textW / 2;
      const rawY = groundY - unitSz * 0.78;
      const placed = labelRegistry
        ? labelRegistry.tryPlace(rawX, rawY, textW, textH, {
            priority: isEnemy ? LABEL_PRIORITY.AI_UNIT : LABEL_PRIORITY.MY_UNIT,
            maxShiftSteps: isEnemy ? 1 : 2,
            hideOnOverlap: isEnemy,
          })
        : { x: rawX, y: rawY };

      if (placed) {
        const cxText = placed.x + textW / 2;
        const cyText = placed.y + textH / 2;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.lineJoin = "round";
        ctx.lineWidth = 3.2;
        ctx.strokeStyle = "rgba(6, 10, 16, 0.92)";
        ctx.strokeText(cleanText, cxText, cyText);
        ctx.fillStyle = isEnemy ? "#E9D5FF" : "#93C5FD";
        ctx.fillText(cleanText, cxText, cyText);
      }
    }

    // Pass 2: 부대 스프라이트만 깔끔하게 (초상 칩·방패 아이콘·×N 배지·과한 오라 전부 제거 → 레퍼런스처럼 지형 위에 병사가 자연스럽게 서있게!)
    if (pass === "ALL" || pass === "SPRITES_ONLY") {
      if (!isEnemy || isStrategic) {
        ctx.strokeStyle = isEnemy ? "rgba(192, 132, 252, 0.55)" : "rgba(56, 189, 248, 0.65)";
        ctx.lineWidth = isStrategic ? 2.0 : 1.3;
        ctx.beginPath();
        ctx.ellipse(x, groundY, isStrategic ? 20 : 16, isStrategic ? 8.5 : 6.5, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (unitImg) {
        ctx.drawImage(unitImg, x - unitSz / 2, groundY - unitSz * MUSE_PROP_ANCHOR_Y, unitSz, unitSz);
      } else {
        drawCircularPortrait({
          ctx,
          cx: x,
          cy: y - 4,
          radius: 12,
          portraitImg,
          fallbackBg: isEnemy ? "#581C87" : "#064E3B",
          fallbackChar: (squad.commanderName ?? squad.name).slice(0, 1) || "군",
        });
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
