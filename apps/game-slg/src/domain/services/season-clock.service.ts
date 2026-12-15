/**
 * PosMul Game Studio — 72시간 3일천하 가상 시계(Virtual Clock) · Day 1/2/3 페이즈 · 상한 캡 · Night Freeze 도메인 서비스
 * - 정본 시즌 길이: 72시간 (3일천하 — Day 1 진출 / Day 2 공성 준비 / Day 3 최종 공성 · 기부 확정)
 * - 모든 1x/5x/10x/30x 배속 전환 시 자원 소급 오차 0.00% 보장
 * - 1x 정식 시즌 00:00~08:00 KST 야간 수성 타이머 동결(Night Freeze)로 23:50 막타 알박기 차단
 */

export const ALLOWED_SPEED_MULTIPLIERS = [1, 5, 10, 30] as const;
export type AllowedSpeedMultiplier = (typeof ALLOWED_SPEED_MULTIPLIERS)[number];

export const SEASON_DURATION_HOURS = 72 as const;
export const SEASON_DURATION_SECONDS = SEASON_DURATION_HOURS * 3600; // 259,200초 (72시간)

export type SeasonDayPhase =
  | "DAY1_ADVANCE" // Day 1 (0~24h): 진출 — 도로 개척 · 전방 막사 · 관문 쟁탈
  | "DAY2_SIEGE_PREP" // Day 2 (24~48h): 공성 준비 — 공성병기 운송과 호위 · 연참 대첩
  | "DAY3_FINAL_SIEGE" // Day 3 (48~72h): 최종 공성 — 1틱 공방 · 기부 확정으로 시즌 종료
  | "SEASON_ENDED"; // 72h 도달: 시즌 종료 · 기부 확정 · 다음 시즌 예고

export interface SeasonThreeDayStageSpec {
  readonly day: 1 | 2 | 3;
  readonly phase: Exclude<SeasonDayPhase, "SEASON_ENDED">;
  readonly hourRangeLabel: string;
  readonly title: string;
  readonly shortLabel: string;
  readonly headline: string;
  readonly goals: ReadonlyArray<string>;
}

/** 72시간 3일천하 공식 Day 1 / Day 2 / Day 3 단계표 (단일 진실 공급원) */
export const SEASON_THREE_DAY_BLUEPRINT: ReadonlyArray<SeasonThreeDayStageSpec> = [
  {
    day: 1,
    phase: "DAY1_ADVANCE",
    hourRangeLabel: "00h ~ 24h",
    title: "Day 1 · 진출",
    shortLabel: "진출",
    headline: "도로 개척 · 전방 막사 · 관문 쟁탈",
    goals: [
      "공병 투입으로 전방 공성 도로 개척",
      "자원지 확보 후 전방 막사 전진 건설 (회복 분당 30)",
      "중원 진입 관문 쟁탈 및 세력 교두보 확보",
    ],
  },
  {
    day: 2,
    phase: "DAY2_SIEGE_PREP",
    hourRangeLabel: "24h ~ 48h",
    title: "Day 2 · 공성 준비",
    shortLabel: "공성 준비",
    headline: "공성병기 운송과 호위 · 연참 대첩",
    goals: [
      "개척된 도로 위로 충차·공성병기 운송 및 호위 편성",
      "관문·부두 병목 습격 격퇴 및 보급선 사수",
      "3연참~천하무쌍 연참 대첩으로 적 주력 격멸",
    ],
  },
  {
    day: 3,
    phase: "DAY3_FINAL_SIEGE",
    hourRangeLabel: "48h ~ 72h",
    title: "Day 3 · 최종 공성",
    shortLabel: "최종 공성",
    headline: "1틱 공방 · 기부 확정으로 시즌 종료",
    goals: [
      "성벽 5% 최종 임계선 근접 막타 1틱 공방 돌파",
      "성채 점령 및 수성 확정으로 PosMul K-물품기부 확정",
      "72시간 종료 시 시즌 랭킹(공병·운송 우대) 확정 및 다음 시즌 예고",
    ],
  },
];

export interface VirtualClockState {
  readonly accumulatedGameSeconds: number;
  readonly speedChangedAtMs: number;
  readonly speedMultiplier: number;
}

export interface SeasonPhaseInfo {
  readonly virtualDay: 1 | 2 | 3;
  readonly virtualHourOfDay: number; // 0 ~ 23
  readonly elapsedSeconds: number;
  readonly remainingSeconds: number; // 0 ~ 259,200
  readonly countdownLabel: string; // HH:MM:SS (예: 71:59:42)
  readonly phase: SeasonDayPhase;
  readonly phaseLabel: string;
  readonly dayHeadline: string;
  readonly dayGoals: ReadonlyArray<string>;
  readonly isSeasonEnded: boolean;
  readonly slot3Unlocked: boolean;
  readonly balanceBuffActive: boolean;
}

export interface SeasonProgressionCap {
  readonly seasonNumber: number;
  readonly maxGeneralLevel: number;
  readonly maxTacticLevel: number;
  readonly maxEffectiveStars: number;
  readonly squadCostLimit: number;
  readonly protagonistTacticCostCap: number;
}

/** 72시간 카운트다운 포맷터 (HH:MM:SS) */
export function formatCountdown72h(remainingSeconds: number): string {
  const safe = Math.max(0, Math.floor(remainingSeconds));
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  return `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

/** 현재 가상 게임 초(Virtual Game Seconds) 산출 — 배속 전환과 무관하게 연속 단조 증가 */
export function computeCurrentGameSeconds(clock: VirtualClockState, nowMs: number = Date.now()): number {
  const elapsedRealSec = Math.max(0, (nowMs - clock.speedChangedAtMs) / 1000);
  return clock.accumulatedGameSeconds + elapsedRealSec * Math.max(1, clock.speedMultiplier);
}

/**
 * 72시간 3일천하 실시간 표시용 경과 초 산출
 * - 운영/프리뷰 시드가 과거 시각에 생성되어 72시간을 이미 훌쩍 넘긴 경우(override 미지정 시),
 *   프리뷰가 영구 00:00:00으로 정지하지 않도록 72시간 모듈로 사이클로 생동감 있는 카운트다운을 제공.
 */
export function computeDisplay72hElapsedSeconds(params: {
  readonly clock: VirtualClockState;
  readonly nowMs?: number;
  readonly previewOverrideSeconds?: number | null;
  readonly wrapCycleIfExceeded?: boolean;
}): number {
  if (typeof params.previewOverrideSeconds === "number") {
    return Math.max(0, Math.min(SEASON_DURATION_SECONDS, params.previewOverrideSeconds));
  }
  const raw = computeCurrentGameSeconds(params.clock, params.nowMs);
  if (params.wrapCycleIfExceeded && raw >= SEASON_DURATION_SECONDS) {
    return raw % SEASON_DURATION_SECONDS;
  }
  return Math.max(0, Math.min(SEASON_DURATION_SECONDS, raw));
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

/** 72시간 3일천하 시즌 현재 Day(1/2/3), 남은 카운트다운, 단계 및 목표 산출 */
export function getSeasonPhaseInfo(currentGameSeconds: number): SeasonPhaseInfo {
  const safeSec = Math.max(0, currentGameSeconds);
  const clampedElapsed = Math.min(SEASON_DURATION_SECONDS, safeSec);
  const remainingSeconds = Math.max(0, SEASON_DURATION_SECONDS - clampedElapsed);
  const countdownLabel = formatCountdown72h(remainingSeconds);
  const virtualHourOfDay = Math.floor((clampedElapsed % 86400) / 3600);

  if (safeSec >= SEASON_DURATION_SECONDS) {
    const day3 = SEASON_THREE_DAY_BLUEPRINT[2]!;
    return {
      virtualDay: 3,
      virtualHourOfDay: 23,
      elapsedSeconds: SEASON_DURATION_SECONDS,
      remainingSeconds: 0,
      countdownLabel: "00:00:00",
      phase: "SEASON_ENDED",
      phaseLabel: "시즌 종료 · 기부 확정",
      dayHeadline: "72시간 3일천하 결산 · 기부 확정 · 다음 시즌 예고",
      dayGoals: day3.goals,
      isSeasonEnded: true,
      slot3Unlocked: true,
      balanceBuffActive: false,
    };
  }

  if (clampedElapsed < 24 * 3600) {
    const day1 = SEASON_THREE_DAY_BLUEPRINT[0]!;
    return {
      virtualDay: 1,
      virtualHourOfDay,
      elapsedSeconds: clampedElapsed,
      remainingSeconds,
      countdownLabel,
      phase: "DAY1_ADVANCE",
      phaseLabel: day1.shortLabel,
      dayHeadline: day1.headline,
      dayGoals: day1.goals,
      isSeasonEnded: false,
      slot3Unlocked: false,
      balanceBuffActive: false,
    };
  }

  if (clampedElapsed < 48 * 3600) {
    const day2 = SEASON_THREE_DAY_BLUEPRINT[1]!;
    return {
      virtualDay: 2,
      virtualHourOfDay,
      elapsedSeconds: clampedElapsed,
      remainingSeconds,
      countdownLabel,
      phase: "DAY2_SIEGE_PREP",
      phaseLabel: day2.shortLabel,
      dayHeadline: day2.headline,
      dayGoals: day2.goals,
      isSeasonEnded: false,
      slot3Unlocked: true,
      balanceBuffActive: false,
    };
  }

  const day3 = SEASON_THREE_DAY_BLUEPRINT[2]!;
  return {
    virtualDay: 3,
    virtualHourOfDay,
    elapsedSeconds: clampedElapsed,
    remainingSeconds,
    countdownLabel,
    phase: "DAY3_FINAL_SIEGE",
    phaseLabel: day3.shortLabel,
    dayHeadline: day3.headline,
    dayGoals: day3.goals,
    isSeasonEnded: false,
    slot3Unlocked: true,
    balanceBuffActive: true,
  };
}

/**
 * 구독 등급(소대장/연대장/사단장)·무과금 공정 경쟁을 위한 시즌 단계적 상한 캡
 * - S1 통솔 상한 19코(도원결의 7+6+6 편성 보장) · 주인공 전법 캡 S1=7코 / S2+=8코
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
 * Night Freeze (야간 수성 카운트다운 동결 — 23:50 막타 공짜 수성 알박기 원천 봉쇄)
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
      cursorMs += 60 * 1000;
    } else {
      cursorMs += stepSec * 1000;
      remainingSec -= stepSec;
    }
  }
  return cursorMs;
}
