/**
 * 벽시계(Date.now) 기반 집중 타이머 순수 엔진 + 새로고침 복구 유틸
 * - 모바일 화면 잠금 / 브라우저 백그라운드 탭의 setInterval 스로틀링에서도 1초 오차 없이 경과 시간 계산
 * - 일시정지 구간은 제외하고 실제 집중한 구간(segments)만 정밀 보존
 */

export const ACTIVE_TIMER_STORAGE_KEY = "housing_pro_active_timer_v1";
const MAX_SINGLE_SESSION_SECONDS = 18 * 3600;
const MAX_RESTORE_AGE_MS = 24 * 3600 * 1000;

export interface FocusTimeSegment {
  startMs: number;
  endMs: number;
}

export interface QuickTimerState {
  active: boolean;
  paused: boolean;
  overlayOpen: boolean;
  subjectId: string;
  subjectTitle: string;
  subjectColor: string;
  topicId?: string;
  todoId?: string;
  topicTitle: string;
  elapsedSeconds: number;
  startedAtMs: number;
  /** 일시정지 이전까지 확정 누적된 순공 초 */
  accumulatedSeconds: number;
  /** 현재 실행 구간의 벽시계 시작 시각(ms). 일시정지 중에는 0 */
  segmentStartedAtMs: number;
  /** 일시정지로 완료된 이전 집중 구간 목록 */
  completedSegments: FocusTimeSegment[];
}

export const INITIAL_TIMER: QuickTimerState = {
  active: false,
  paused: false,
  overlayOpen: false,
  subjectId: "",
  subjectTitle: "",
  subjectColor: "#4F7CAC",
  topicId: undefined,
  todoId: undefined,
  topicTitle: "",
  elapsedSeconds: 0,
  startedAtMs: 0,
  accumulatedSeconds: 0,
  segmentStartedAtMs: 0,
  completedSegments: [],
};

export function computeLiveElapsedSeconds(timer: QuickTimerState, nowMs = Date.now()): number {
  if (!timer.active) return 0;
  const base = Math.max(0, Math.floor(timer.accumulatedSeconds || 0));
  if (timer.paused || !timer.segmentStartedAtMs || timer.segmentStartedAtMs <= 0) {
    return Math.min(MAX_SINGLE_SESSION_SECONDS, base);
  }
  const delta = Math.max(0, Math.floor((nowMs - timer.segmentStartedAtMs) / 1000));
  return Math.min(MAX_SINGLE_SESSION_SECONDS, base + delta);
}

export function collectFinalFocusSegments(
  timer: QuickTimerState,
  nowMs = Date.now()
): FocusTimeSegment[] {
  const segments: FocusTimeSegment[] = [...(timer.completedSegments || [])];
  if (
    timer.active &&
    !timer.paused &&
    timer.segmentStartedAtMs > 0 &&
    nowMs > timer.segmentStartedAtMs
  ) {
    segments.push({ startMs: timer.segmentStartedAtMs, endMs: nowMs });
  }
  return segments;
}

export function persistActiveTimer(timer: QuickTimerState): void {
  try {
    if (!timer.active) {
      window.localStorage.removeItem(ACTIVE_TIMER_STORAGE_KEY);
      return;
    }
    window.localStorage.setItem(ACTIVE_TIMER_STORAGE_KEY, JSON.stringify(timer));
  } catch {
    // 스토리지 접근 불가 환경 무시
  }
}

export function restoreActiveTimerFromStorage(nowMs = Date.now()): QuickTimerState | null {
  try {
    const raw = window.localStorage.getItem(ACTIVE_TIMER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<QuickTimerState>;
    if (
      !parsed ||
      !parsed.active ||
      typeof parsed.startedAtMs !== "number" ||
      parsed.startedAtMs <= 0 ||
      nowMs - parsed.startedAtMs >= MAX_RESTORE_AGE_MS
    ) {
      window.localStorage.removeItem(ACTIVE_TIMER_STORAGE_KEY);
      return null;
    }
    const restored: QuickTimerState = {
      ...INITIAL_TIMER,
      ...parsed,
      active: true,
      overlayOpen: false,
      accumulatedSeconds:
        typeof parsed.accumulatedSeconds === "number"
          ? parsed.accumulatedSeconds
          : Math.max(0, parsed.elapsedSeconds || 0),
      segmentStartedAtMs:
        typeof parsed.segmentStartedAtMs === "number"
          ? parsed.segmentStartedAtMs
          : parsed.paused
            ? 0
            : parsed.startedAtMs,
      completedSegments: Array.isArray(parsed.completedSegments)
        ? parsed.completedSegments
        : [],
    };
    restored.elapsedSeconds = computeLiveElapsedSeconds(restored, nowMs);
    return restored;
  } catch {
    return null;
  }
}
