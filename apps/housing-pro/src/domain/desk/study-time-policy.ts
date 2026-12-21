/**
 * 태블릿 스터디 데스크 종합 학습시간 정책 (외부 의존성 0 순수 모듈)
 * - 풀이 시간(solve_ms)과 해설·이론 복기 시간(review_ms) 2구간 분리 관리
 * - 비정상 방치(AFK/절전/딴짓) 시간 4중 차단:
 *   1) 유휴 감지 + 방치 꼬리 자동 회수(Rollback)
 *   2) OS 절전 복귀 벽시계 점프(> 2초) 0ms 무시
 *   3) 문항당 현실 상한 캡 (풀이 최대 5분 · 복기 최대 10분)
 *   4) 평균 페이스 통계 이상치(> 4분 또는 < 2초) 자동 제외
 */

export const SOLVE_IDLE_MS = 45_000;
export const REVIEW_IDLE_MS = 60_000;
export const SOLVE_ROLLBACK_MS = 25_000;
export const REVIEW_ROLLBACK_MS = 35_000;

export const MAX_SOLVE_MS_PER_QUESTION = 300_000; // 문항당 풀이 최대 5분
export const MAX_REVIEW_MS_PER_QUESTION = 600_000; // 문항당 해설·복기 최대 10분
export const MAX_TICK_DELTA_MS = 2_000; // OS 절전 복귀 점프 컷오프

export function clampSolveMs(rawMs: number): { ms: number; capped: boolean } {
  const safe = Number.isFinite(rawMs) ? Math.max(0, Math.floor(rawMs)) : 0;
  if (safe > MAX_SOLVE_MS_PER_QUESTION) {
    return { ms: MAX_SOLVE_MS_PER_QUESTION, capped: true };
  }
  return { ms: safe, capped: false };
}

export function clampReviewMs(rawMs: number): { ms: number; capped: boolean } {
  const safe = Number.isFinite(rawMs) ? Math.max(0, Math.floor(rawMs)) : 0;
  if (safe > MAX_REVIEW_MS_PER_QUESTION) {
    return { ms: MAX_REVIEW_MS_PER_QUESTION, capped: true };
  }
  return { ms: safe, capped: false };
}

/**
 * 유휴 상태 진입 시 방치되었던 꼬리 시간(rollbackMs)을 자동 차감합니다.
 */
export function applyIdleRollback(currentMs: number, rollbackMs: number): number {
  if (!Number.isFinite(currentMs) || currentMs <= 0) return 0;
  return Math.max(0, Math.floor(currentMs - Math.max(0, rollbackMs)));
}

/**
 * 평균 문항 풀이 페이스 계산에 포함할 정상 샘플 여부 (2초 미만 찍기 / 4분 초과 방치성 샘플 제외)
 */
export function isValidPaceSampleMs(ms: number): boolean {
  return Number.isFinite(ms) && ms >= 2_000 && ms <= 240_000;
}

/**
 * 누적 학습시간(ms)을 한국어 친화 표기("45초", "24분", "1시간 18분")로 변환합니다.
 */
export function formatStudyDurationKo(totalMs: number): string {
  const safeMs = Number.isFinite(totalMs) ? Math.max(0, Math.floor(totalMs)) : 0;
  if (safeMs === 0) return "0분";
  const totalSec = Math.floor(safeMs / 1000);
  if (totalSec < 60) return `${totalSec}초`;
  const totalMin = Math.floor(totalSec / 60);
  if (totalMin < 60) return `${totalMin}분`;
  const hours = Math.floor(totalMin / 60);
  const mins = totalMin % 60;
  return mins > 0 ? `${hours}시간 ${mins}분` : `${hours}시간`;
}
