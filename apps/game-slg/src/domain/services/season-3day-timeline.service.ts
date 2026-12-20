/**
 * Phase C-1: 72시간 3일천하 시즌 타임라인 상태 머신 (순수 도메인)
 * - DAY_1_EXPANSION (0~24h): 토지 개척 · 2시간당 1성 페이스 · 후반 소규모 교전
 * - DAY_2_WARFARE   (24~48h): 전면전 · 3번째 버프성 쟁탈 · 무훈 경쟁
 * - DAY_3_SIEGE     (48~72h): 적 핵심성(본진) 공성 개시 & 결판
 * - OVERTIME_ARENA  (72h+): 핵심성 미함락 시 자동 돌입 — 연무전(Bo3) 대표전 + 버프성 증폭(+3%/h, 최대 +24%)
 */

export type Season3DayPhase =
  | "DAY_1_EXPANSION"
  | "DAY_2_WARFARE"
  | "DAY_3_SIEGE"
  | "OVERTIME_ARENA";

export interface Season3DayPhaseSpec {
  readonly phase: Season3DayPhase;
  readonly shortBadge: string;
  readonly title: string;
  readonly hourRangeLabel: string;
  readonly objective: string;
  readonly coreSiegeUnlocked: boolean;
  readonly arenaTiebreakerActive: boolean;
}

export interface Season3DayTimelineState {
  readonly elapsedHours: number;
  readonly remainingHoursTo72: number;
  readonly overtimeHours: number;
  readonly phase: Season3DayPhase;
  readonly spec: Season3DayPhaseSpec;
  readonly overtimeBuffAmpPct: number; // 연장 1시간당 +3%, 최대 +24%
  readonly coreCityCaptured: boolean;
  readonly countdownLabel: string;
  readonly expectedCitiesAdvanced: number; // Day 1 기준 약 2시간당 1성 진출 페이스
}

export interface SeasonWarpPreset {
  readonly id: Season3DayPhase;
  readonly label: string;
  readonly elapsedHours: number;
  readonly hint: string;
}

export const SEASON_TOTAL_HOURS = 72;
export const OVERTIME_BUFF_STEP_PCT_PER_HOUR = 3;
export const OVERTIME_BUFF_MAX_PCT = 24;

export const SEASON_3DAY_PHASE_SPECS: Readonly<Record<Season3DayPhase, Season3DayPhaseSpec>> = {
  DAY_1_EXPANSION: {
    phase: "DAY_1_EXPANSION",
    shortBadge: "Day 1",
    title: "Day 1 · 개척과 진출",
    hourRangeLabel: "0 ~ 24h",
    objective: "토지 개척 · 약 2시간마다 1성 진출 · 관료 정찰로 상대 자유 2연맹 탐색",
    coreSiegeUnlocked: false,
    arenaTiebreakerActive: false,
  },
  DAY_2_WARFARE: {
    phase: "DAY_2_WARFARE",
    shortBadge: "Day 2",
    title: "Day 2 · 전면전과 버프성 쟁탈",
    hourRangeLabel: "24 ~ 48h",
    objective: "3번째 버프성(호로·낙양·적벽) 쟁탈 · 산맥 샛길 로밍 · 무훈 경쟁",
    coreSiegeUnlocked: false,
    arenaTiebreakerActive: false,
  },
  DAY_3_SIEGE: {
    phase: "DAY_3_SIEGE",
    shortBadge: "Day 3",
    title: "Day 3 · 핵심성 공성과 결판",
    hourRangeLabel: "48 ~ 72h",
    objective: "적 핵심성(본진) 성벽 공성 개시 · 공병/보급 총력전 · 함락 시 기부 확정",
    coreSiegeUnlocked: true,
    arenaTiebreakerActive: false,
  },
  OVERTIME_ARENA: {
    phase: "OVERTIME_ARENA",
    shortBadge: "연장전",
    title: "연장전 · 연무 대표전 & 버프 증폭",
    hourRangeLabel: "72h+",
    objective: "연무전(Bo3) 대표전으로 결판 · 라인 버프성 효과 시간당 +3% 증폭 (최대 +24%)",
    coreSiegeUnlocked: true,
    arenaTiebreakerActive: true,
  },
};

/** MVP 체험용 Day 1 / Day 2 / Day 3 / 연장전 시점 전환(타임 워프) 프리셋 */
export const SEASON_3DAY_WARP_PRESETS: ReadonlyArray<SeasonWarpPreset> = [
  { id: "DAY_1_EXPANSION", label: "Day 1 (10h)", elapsedHours: 10, hint: "개척 · 2h당 1성 페이스" },
  { id: "DAY_2_WARFARE", label: "Day 2 (36h)", elapsedHours: 36, hint: "전면전 · 버프성 쟁탈" },
  { id: "DAY_3_SIEGE", label: "Day 3 (60h)", elapsedHours: 60, hint: "핵심성 공성 개시" },
  { id: "OVERTIME_ARENA", label: "연장전 (76h)", elapsedHours: 76, hint: "연무전 + 버프 +12%" },
];

/** 연장전 버프성 단계 증폭 계산: 72시간 초과 1시간당 +3%, 최대 +24% */
export function calculateOvertimeBuffAmplificationPct(elapsedHours: number): number {
  if (elapsedHours <= SEASON_TOTAL_HOURS) return 0;
  const overtimeFullHours = Math.floor(elapsedHours - SEASON_TOTAL_HOURS);
  return Math.min(OVERTIME_BUFF_MAX_PCT, Math.max(0, overtimeFullHours * OVERTIME_BUFF_STEP_PCT_PER_HOUR));
}

/** 72시간 카운트다운 또는 연장 경과 표기 포맷 */
export function formatSeason3DayCountdown(elapsedHours: number): string {
  const safeHours = Math.max(0, elapsedHours);
  if (safeHours < SEASON_TOTAL_HOURS) {
    const remTotalMin = Math.round((SEASON_TOTAL_HOURS - safeHours) * 60);
    const h = Math.floor(remTotalMin / 60);
    const m = remTotalMin % 60;
    return `잔여 ${h}h ${String(m).padStart(2, "0")}m`;
  }
  const otTotalMin = Math.round((safeHours - SEASON_TOTAL_HOURS) * 60);
  const h = Math.floor(otTotalMin / 60);
  const m = otTotalMin % 60;
  return `연장 +${h}h ${String(m).padStart(2, "0")}m`;
}

/** 경과 시간(hour) 및 핵심성 함락 여부에 따른 3일천하 페이즈 상태 산출 */
export function resolveSeason3DayTimeline(params: {
  readonly elapsedHours: number;
  readonly coreCityCaptured?: boolean;
}): Season3DayTimelineState {
  const elapsedHours = Math.max(0, params.elapsedHours);
  const coreCityCaptured = Boolean(params.coreCityCaptured);

  let phase: Season3DayPhase;
  if (elapsedHours < 24) {
    phase = "DAY_1_EXPANSION";
  } else if (elapsedHours < 48) {
    phase = "DAY_2_WARFARE";
  } else if (elapsedHours < SEASON_TOTAL_HOURS) {
    phase = "DAY_3_SIEGE";
  } else {
    // 72h 초과 시에는 함락 여부와 무관하게 연장전 페이즈·증폭 수치를 일관되게 유지!
    phase = "OVERTIME_ARENA";
  }

  const remainingHoursTo72 = Math.max(0, Number((SEASON_TOTAL_HOURS - elapsedHours).toFixed(2)));
  const overtimeHours = Math.max(0, Number((elapsedHours - SEASON_TOTAL_HOURS).toFixed(2)));
  const overtimeBuffAmpPct =
    phase === "OVERTIME_ARENA" ? calculateOvertimeBuffAmplificationPct(elapsedHours) : 0;

  return {
    elapsedHours,
    remainingHoursTo72,
    overtimeHours,
    phase,
    spec: SEASON_3DAY_PHASE_SPECS[phase],
    overtimeBuffAmpPct,
    coreCityCaptured,
    countdownLabel: formatSeason3DayCountdown(elapsedHours),
    expectedCitiesAdvanced: Math.min(5, Math.floor(elapsedHours / 2)),
  };
}
