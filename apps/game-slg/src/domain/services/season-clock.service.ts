/**
 * PosMul Game Studio — 가상 게임 시계(Virtual Clock) · 2주 회전 페이즈 · 월정액 상한 캡 · Night Freeze 도메인 서비스
 * - 모든 1x/5x/10x/30x 배속 전환 시 자원 소급 오차 0.00% 보장
 * - 1x 정식 시즌 00:00~08:00 KST 야간 수성 타이머 동결(Night Freeze)로 23:50 막타 알박기 차단
 */

export const ALLOWED_SPEED_MULTIPLIERS = [1, 5, 10, 30] as const;
export type AllowedSpeedMultiplier = (typeof ALLOWED_SPEED_MULTIPLIERS)[number];

export type SeasonDayPhase =
  | "NEWBIE_SHIELD" // Day 1~2: 초보 보호기 (2일)
  | "GROWTH_EXPAND" // Day 3: 집중 성장·개척 (1일)
  | "TOTAL_WAR" // Day 4~6: 본격 전쟁기 (3일)
  | "BALANCE_CLIMAX" // Day 7~9: 배수진·결전 분기 (3일)
  | "GOLDEN_BRIDGE" // Day 10~13: 4일 골든 브릿지 (휴식·연무·S2 정찰·예약)
  | "SETTLEMENT_RESET"; // Day 14: 정산·리셋 (1일)

export interface VirtualClockState {
  readonly accumulatedGameSeconds: number;
  readonly speedChangedAtMs: number;
  readonly speedMultiplier: number;
}

export interface SeasonPhaseInfo {
  readonly virtualDay: number; // 1 ~ 14
  readonly virtualHourOfDay: number; // 0 ~ 23
  readonly phase: SeasonDayPhase;
  readonly phaseLabel: string;
  readonly slot3Unlocked: boolean;
  readonly balanceBuffActive: boolean;
  readonly goldenBridgeDay: number | null; // 1~4 (Day 10~13)
}

export interface SeasonProgressionCap {
  readonly seasonNumber: number;
  readonly maxGeneralLevel: number;
  readonly maxTacticLevel: number;
  readonly maxEffectiveStars: number;
  readonly squadCostLimit: number;
  readonly protagonistTacticCostCap: number;
}

/** 현재 가상 게임 초(Virtual Game Seconds) 산출 — 배속 전환과 무관하게 연속 단조 증가 */
export function computeCurrentGameSeconds(clock: VirtualClockState, nowMs: number = Date.now()): number {
  const elapsedRealSec = Math.max(0, (nowMs - clock.speedChangedAtMs) / 1000);
  return clock.accumulatedGameSeconds + elapsedRealSec * Math.max(1, clock.speedMultiplier);
}

/** 배속 변경 시 새로운 가상 시계 상태와 기존 타이머 리스케일링 비율(old/new) 산출 */
export function transitionSeasonSpeed(params: {
  readonly current: VirtualClockState;
  readonly nextSpeed: AllowedSpeedMultiplier;
  readonly nowMs?: number;
  readonly timeWarpGameSeconds?: number;
}): {
  readonly nextClock: VirtualClockState;
  readonly remainingDurationRatio: number;
} {
  const nowMs = params.nowMs ?? Date.now();
  const accumulated =
    computeCurrentGameSeconds(params.current, nowMs) + Math.max(0, params.timeWarpGameSeconds ?? 0);
  const oldSpeed = Math.max(1, params.current.speedMultiplier);
  const nextSpeed = params.nextSpeed;

  return {
    nextClock: {
      accumulatedGameSeconds: accumulated,
      speedChangedAtMs: nowMs,
      speedMultiplier: nextSpeed,
    },
    remainingDurationRatio: oldSpeed / nextSpeed,
  };
}

/** 진행 중인 타이머(arrivesAt / holdConfirmedAt / shieldUntil)를 배속 변경 비율대로 무손실 리스케일 */
export function rescaleTimestampMs(targetMs: number, nowMs: number, ratio: number): number {
  if (targetMs <= nowMs) return targetMs;
  const remaining = targetMs - nowMs;
  return Math.round(nowMs + remaining * ratio);
}

/** 가상 게임 초 차분 기반 자원 생산량 산출 (30x 전환 소급 폭증 Time-Warp 버그 0.00% 원천 차단) */
export function computeVirtualDeltaHours(
  currentGameSeconds: number,
  lastSyncedGameSeconds: number
): number {
  return Math.max(0, currentGameSeconds - lastSyncedGameSeconds) / 3600;
}

/** 14일(2주) 초고속 회전 시즌 현재 일차 및 페이즈 산출 */
export function getSeasonPhaseInfo(currentGameSeconds: number): SeasonPhaseInfo {
  const safeSec = Math.max(0, currentGameSeconds);
  const totalDays = Math.floor(safeSec / 86400);
  const virtualDay = Math.min(14, totalDays + 1);
  const virtualHourOfDay = Math.floor((safeSec % 86400) / 3600);

  if (virtualDay <= 2) {
    return {
      virtualDay,
      virtualHourOfDay,
      phase: "NEWBIE_SHIELD",
      phaseLabel: "초보 보호기",
      slot3Unlocked: false,
      balanceBuffActive: false,
      goldenBridgeDay: null,
    };
  }
  if (virtualDay === 3) {
    return {
      virtualDay,
      virtualHourOfDay,
      phase: "GROWTH_EXPAND",
      phaseLabel: "성장·개척기",
      slot3Unlocked: false,
      balanceBuffActive: false,
      goldenBridgeDay: null,
    };
  }
  if (virtualDay <= 6) {
    return {
      virtualDay,
      virtualHourOfDay,
      phase: "TOTAL_WAR",
      phaseLabel: "본격 전쟁기",
      slot3Unlocked: true,
      balanceBuffActive: false,
      goldenBridgeDay: null,
    };
  }
  if (virtualDay <= 9) {
    return {
      virtualDay,
      virtualHourOfDay,
      phase: "BALANCE_CLIMAX",
      phaseLabel: "배수진·결전기",
      slot3Unlocked: true,
      balanceBuffActive: true,
      goldenBridgeDay: null,
    };
  }
  if (virtualDay <= 13) {
    return {
      virtualDay,
      virtualHourOfDay,
      phase: "GOLDEN_BRIDGE",
      phaseLabel: "골든 브릿지(휴전·준비)",
      slot3Unlocked: true,
      balanceBuffActive: false,
      goldenBridgeDay: virtualDay - 9,
    };
  }
  return {
    virtualDay: 14,
    virtualHourOfDay,
    phase: "SETTLEMENT_RESET",
    phaseLabel: "정산·리셋일",
    slot3Unlocked: true,
    balanceBuffActive: false,
    goldenBridgeDay: null,
  };
}

/**
 * 월정액·소과금 공정 경쟁을 위한 시즌 단계적 상한 캡 (GDD v1.0 의결 반영)
 * - S1 통솔 상한 19코(도원결의 7+6+6 편성 보장!) · 주인공 전법 캡 S1=7코 / S2+=8코
 */
export function getSeasonProgressionCap(seasonNumber: number): SeasonProgressionCap {
  if (seasonNumber <= 1) {
    return {
      seasonNumber: 1,
      maxGeneralLevel: 30,
      maxTacticLevel: 5,
      maxEffectiveStars: 2,
      squadCostLimit: 19,
      protagonistTacticCostCap: 7,
    };
  }
  if (seasonNumber === 2) {
    return {
      seasonNumber: 2,
      maxGeneralLevel: 40,
      maxTacticLevel: 7,
      maxEffectiveStars: 3,
      squadCostLimit: 20,
      protagonistTacticCostCap: 8,
    };
  }
  return {
    seasonNumber,
    maxGeneralLevel: 50,
    maxTacticLevel: 10,
    maxEffectiveStars: 5,
    squadCostLimit: 20,
    protagonistTacticCostCap: 8,
  };
}

/**
 * Night Freeze (야간 수성 카운트다운 동결 — 23:50 막타 공짜 수성 알박기 원천 봉쇄!)
 * - 1x 정식 시즌에서 00:00~08:00 KST 구간은 수성 시간으로 카운트하지 않고 자동 연장
 * - 테스트 배속(>= 5x)에서는 즉시 테스트 편의를 위해 배속 축소만 적용(최소 180초)
 */
export function calculateHoldConfirmedAtWithNightFreeze(params: {
  readonly occupiedAtMs: number;
  readonly baseHoldSeconds: number;
  readonly speedMultiplier: number;
  readonly nightStartHourKst?: number;
  readonly nightEndHourKst?: number;
}): number {
  const {
    occupiedAtMs,
    baseHoldSeconds,
    speedMultiplier,
    nightStartHourKst = 0,
    nightEndHourKst = 8,
  } = params;

  const effectiveHoldSec = Math.max(180, Math.round(baseHoldSeconds / Math.max(1, speedMultiplier)));
  if (speedMultiplier >= 5) {
    return occupiedAtMs + effectiveHoldSec * 1000;
  }

  // 1x 정식 시즌: 분 단위 스텝으로 순수 교전 가능 시간(비야간)만 카운트하여 23:50 알박기 완전 차단
  const KST_OFFSET_MS = 9 * 3600 * 1000;
  let remainingSec = effectiveHoldSec;
  let cursorMs = occupiedAtMs;

  while (remainingSec > 0) {
    const kstDate = new Date(cursorMs + KST_OFFSET_MS);
    const kstHour = kstDate.getUTCHours();
    const isNight =
      nightStartHourKst < nightEndHourKst
        ? kstHour >= nightStartHourKst && kstHour < nightEndHourKst
        : kstHour >= nightStartHourKst || kstHour < nightEndHourKst;

    const stepSec = Math.min(remainingSec, 60);
    if (isNight) {
      // 야간 구간은 수성 카운트다운 동결(실제 시간만 전진)
      cursorMs += 60 * 1000;
    } else {
      cursorMs += stepSec * 1000;
      remainingSec -= stepSec;
    }
  }
  return cursorMs;
}
