import { HexCoord } from "../../domain/value-objects/hex-coord";
import type { PlayerEntity } from "../../domain/entities/game-models";
import type { TroopType } from "../../domain/value-objects/troop-type";

/**
 * 8방향 행군 방위 (llr104/slgclient ArmyLogic.ts의 8방향 기병 러닝 애니메이션 구조에서 학습)
 */
export type EightWayHeading = "E" | "NE" | "N" | "NW" | "W" | "SW" | "S" | "SE";

export interface CastleGateAnchorResult {
  readonly x: number;
  readonly y: number;
  readonly isCastleGate: boolean;
}

export interface DynamicMarchArrowSegment {
  readonly shouldDraw: boolean;
  readonly startX: number;
  readonly startY: number;
  readonly endX: number;
  readonly endY: number;
  readonly remainingLength: number;
  readonly fadeAlpha: number;
}

export interface GateExitEmergence {
  readonly scale: number;
  readonly alpha: number;
  readonly dustBurstAlpha: number;
}

export interface TroopStrideKinematics {
  readonly heading: EightWayHeading;
  readonly facingLeft: boolean;
  readonly bounceY: number;
  readonly tiltRad: number;
  readonly scaleX: number;
  readonly scaleY: number;
  readonly speedLines: boolean;
  readonly pennantAngleRad: number;
}

/**
 * 픽셀 이동 벡터 (dx, dy) → 8방향 방위 계산 (화면 좌표계: +x 동쪽, +y 남쪽)
 */
export function resolveEightWayHeading(dx: number, dy: number): EightWayHeading {
  if (Math.abs(dx) < 1e-4 && Math.abs(dy) < 1e-4) return "E";
  const deg = (Math.atan2(dy, dx) * 180) / Math.PI; // -180..180
  if (deg >= -22.5 && deg < 22.5) return "E";
  if (deg >= 22.5 && deg < 67.5) return "SE";
  if (deg >= 67.5 && deg < 112.5) return "S";
  if (deg >= 112.5 && deg < 157.5) return "SW";
  if (deg >= 157.5 || deg < -157.5) return "W";
  if (deg >= -157.5 && deg < -112.5) return "NW";
  if (deg >= -112.5 && deg < -67.5) return "N";
  return "NE";
}

/**
 * 2×2 주성(Home Castle)에서 출진/귀환 시 지붕 한가운데가 아닌
 * 목표 방향 성문 외곽선(아이소메트릭 2:1 타원 둘레)에서 자연스럽게 출격·입성하도록 좌표 보정
 */
export function computeCastleGatePoint(params: {
  readonly q: number;
  readonly r: number;
  readonly towardPx: { readonly x: number; readonly y: number };
  readonly players: ReadonlyArray<Pick<PlayerEntity, "homeQ" | "homeR">>;
  readonly hexSize: number;
}): CastleGateAnchorResult {
  const { q, r, towardPx, players, hexSize } = params;
  const castleOwner = players.find(
    (pl) => q >= pl.homeQ && q <= pl.homeQ + 1 && r >= pl.homeR && r <= pl.homeR + 1
  );

  if (!castleOwner) {
    const raw = new HexCoord(q, r).toPixel(hexSize);
    return { x: raw.x, y: raw.y, isCastleGate: false };
  }

  const p0 = new HexCoord(castleOwner.homeQ, castleOwner.homeR).toPixel(hexSize);
  const p1 = new HexCoord(castleOwner.homeQ + 1, castleOwner.homeR + 1).toPixel(hexSize);
  const cx = (p0.x + p1.x) * 0.5;
  const cy = (p0.y + p1.y) * 0.5;

  const dx = towardPx.x - cx;
  const dy = towardPx.y - cy;
  const dist = Math.hypot(dx, dy);
  if (dist < 1e-3) {
    return { x: cx, y: cy + hexSize * 0.48, isCastleGate: true };
  }

  // 아이소메트릭 2:1 성문 둘레 반경 (인접 1~2칸 점령 시 목표 코앞으로 과도하게 밀리지 않도록 완만하게 클램프)
  const angle = Math.atan2(dy, dx);
  const gateRx = hexSize * 0.78;
  const gateRy = hexSize * 0.42;
  const rawGateDist = Math.max(1, Math.hypot(Math.cos(angle) * gateRx, Math.sin(angle) * gateRy));
  const clampedScale = Math.min(1, (dist * 0.24) / rawGateDist);

  return {
    x: cx + Math.cos(angle) * gateRx * clampedScale,
    y: cy + Math.sin(angle) * gateRy * clampedScale,
    isCastleGate: true,
  };
}

/**
 * 동적 축소 행군 화살표 계산 (llr104/slgclient ArmyLogic.ts updateArrow() 패턴 적용):
 * 부대 출발지가 아니라 '현재 이동 중인 부대 앞쪽'에서 목표 타일까지만 그려
 * 부대가 지나온 뒤에 화살표 꼬리가 어색하게 남지 않도록 함.
 */
export function computeDynamicMarchArrowSegment(params: {
  readonly curX: number;
  readonly curY: number;
  readonly targetX: number;
  readonly targetY: number;
  readonly leadOffsetPx?: number;
  readonly minVisiblePx?: number;
}): DynamicMarchArrowSegment {
  const { curX, curY, targetX, targetY, leadOffsetPx = 12, minVisiblePx = 10 } = params;
  const dx = targetX - curX;
  const dy = targetY - curY;
  const rawDist = Math.hypot(dx, dy);

  if (rawDist <= minVisiblePx) {
    return {
      shouldDraw: false,
      startX: curX,
      startY: curY,
      endX: targetX,
      endY: targetY,
      remainingLength: 0,
      fadeAlpha: 0,
    };
  }

  const ux = dx / rawDist;
  const uy = dy / rawDist;
  const actualLead = Math.min(leadOffsetPx, rawDist * 0.35);
  const startX = curX + ux * actualLead;
  const startY = curY + uy * actualLead;
  const remainingLength = Math.max(0, rawDist - actualLead);
  const fadeAlpha = remainingLength < 28 ? Math.max(0.15, remainingLength / 28) : 1;

  return {
    shouldDraw: remainingLength >= 6,
    startX,
    startY,
    endX: targetX,
    endY: targetY,
    remainingLength,
    fadeAlpha,
  };
}

/**
 * 주성 성문 출격 시 초반 0~14% 구간에서 성문 밖으로 미끄러져 나오며 커지는 이징 + 흙먼지 버스트
 */
export function computeGateExitEmergence(
  progress: number,
  isCastleGateOrigin: boolean
): GateExitEmergence {
  if (!isCastleGateOrigin || progress >= 0.14) {
    return { scale: 1, alpha: 1, dustBurstAlpha: 0 };
  }
  const t = Math.max(0, Math.min(1, progress / 0.14));
  // easeOutCubic
  const eased = 1 - Math.pow(1 - t, 3);
  return {
    scale: 0.62 + 0.38 * eased,
    alpha: 0.35 + 0.65 * eased,
    dustBurstAlpha: Math.sin(t * Math.PI) * 0.72,
  };
}

/**
 * 8방향 + 병종별 행군 모션 키네마틱스 (기병 질주 / 보병 행군 / 궁병 경보 / 공성 병기)
 */
export function computeTroopStrideKinematics(params: {
  readonly troopType: TroopType | undefined;
  readonly dx: number;
  readonly dy: number;
  readonly nowMs: number;
  readonly phaseSeed?: number;
}): TroopStrideKinematics {
  const { troopType, dx, dy, nowMs, phaseSeed = 0 } = params;
  const heading = resolveEightWayHeading(dx, dy);
  const facingLeft = dx < -0.5;
  const isNorthward = heading === "N" || heading === "NE" || heading === "NW";
  const isSouthward = heading === "S" || heading === "SE" || heading === "SW";
  const t = nowMs + phaseSeed * 17;

  // 북향 이동 시 원근 압축(약간 좁아지며 앞으로 숙임), 남향 이동 시 카메라 쪽 돌진감 강조
  const dirScaleY = isNorthward ? 0.94 : isSouthward ? 1.04 : 1.0;
  const dirScaleX = isNorthward ? 0.96 : 1.0;
  const leanSign = facingLeft ? -1 : 1;

  if (troopType === "CAVALRY") {
    const gallop = Math.sin(t / 56);
    return {
      heading,
      facingLeft,
      bounceY: -Math.abs(gallop) * 4.8,
      tiltRad: leanSign * 0.13 + Math.sin(t / 64) * 0.065,
      scaleX: dirScaleX * (1 + Math.abs(gallop) * 0.04),
      scaleY: dirScaleY * (1 - Math.abs(gallop) * 0.03),
      speedLines: true,
      pennantAngleRad: Math.atan2(-dy, -dx) + Math.sin(t / 70) * 0.22,
    };
  }

  if (troopType === "SIEGE") {
    return {
      heading,
      facingLeft,
      bounceY: Math.sin(t / 220) * 1.1,
      tiltRad: Math.sin(t / 240) * 0.025,
      scaleX: dirScaleX,
      scaleY: dirScaleY,
      speedLines: false,
      pennantAngleRad: Math.atan2(-dy, -dx) + Math.sin(t / 150) * 0.1,
    };
  }

  if (troopType === "ARCHER") {
    const step = Math.sin(t / 92);
    return {
      heading,
      facingLeft,
      bounceY: -Math.abs(step) * 2.6,
      tiltRad: leanSign * 0.05 + Math.sin(t / 108) * 0.05,
      scaleX: dirScaleX,
      scaleY: dirScaleY,
      speedLines: false,
      pennantAngleRad: Math.atan2(-dy, -dx) + Math.sin(t / 95) * 0.18,
    };
  }

  // INFANTRY / SPEAR / SHIELD / 기본
  const marchStep = Math.sin(t / 122);
  return {
    heading,
    facingLeft,
    bounceY: -Math.abs(marchStep) * 2.3,
    tiltRad: leanSign * 0.04 + Math.sin(t / 138) * 0.075,
    scaleX: dirScaleX,
    scaleY: dirScaleY,
    speedLines: false,
    pennantAngleRad: Math.atan2(-dy, -dx) + Math.sin(t / 110) * 0.16,
  };
}

/**
 * 타일 면전 보호(protectedUntil) 잔여 밀리초 계산 (llr104/slgclient BuildTipsLogic.ts 면전 타이머 패턴)
 */
export function getTileProtectionRemainingMs(
  protectedUntil: string | null | undefined,
  nowMs: number
): number {
  if (!protectedUntil) return 0;
  const endMs = new Date(protectedUntil).getTime();
  if (!Number.isFinite(endMs) || endMs <= nowMs) return 0;
  return endMs - nowMs;
}

export function formatCountdownMMSS(remainingMs: number): string {
  const totalSec = Math.max(0, Math.ceil(remainingMs / 1000));
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${String(min).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}
