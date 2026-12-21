/**
 * PosMul Housing-Pro v2 — '함께 달리기' (/lounge) 페이스메이커 라운지 순수 도메인 정책
 *
 * 핵심 규칙:
 * - 리그 2종: WORKER(직장인 리그, 기본값) / FULLTIME(전업 집중 리그), 주 1회 변경 제한
 * - 주간 점수(월요일 04:00 KST ~ 차주 월요일 04:00 KST):
 *   약점 O/X 졸업 +3 · 69단원 회독(1R) +5 · 종이책 AI 스캔 +4 · 오늘의 한 줄 다짐 +2
 * - 경제 불변식: 일일 300 PMP 상한(grant_vertical_pmp_capped) 공유 · PMC 직접 지급 절대 금지
 */

export type LoungeLeague = "WORKER" | "FULLTIME";

export type LoungeActivityType =
  | "OX_GRADUATED"
  | "ROUND_DONE"
  | "PAGE_SCAN"
  | "STREAK_MILESTONE";

export interface LoungeLeagueSpec {
  id: LoungeLeague;
  label: string;
  shortLabel: string;
  description: string;
}

export const LOUNGE_LEAGUE_SPECS: Record<LoungeLeague, LoungeLeagueSpec> = {
  WORKER: {
    id: "WORKER",
    label: "직장인 리그",
    shortLabel: "직장인",
    description: "하루 30분~2시간 퇴근·출근 틈새 회독",
  },
  FULLTIME: {
    id: "FULLTIME",
    label: "전업 집중 리그",
    shortLabel: "전업 집중",
    description: "하루 4시간 이상 전업·집중 회독",
  },
};

export const LOUNGE_SCORE_WEIGHTS = {
  OX_GRADUATED: 3,
  ROUND_DONE: 5,
  PAGE_SCAN: 4,
  DAILY_PLEDGE: 2,
} as const;

export const LOUNGE_ECONOMY_POLICY = {
  DAILY_PMP_CAP: 300,
  DAILY_PLEDGE_PMP: 10,
  STREAK_3D_PMP: 10,
  ALLOW_DIRECT_PMC: false as const,
} as const;

export const LEAGUE_CHANGE_COOLDOWN_DAYS = 7;
export const PLEDGE_MIN_LENGTH = 2;
export const PLEDGE_MAX_LENGTH = 60;

// KST(UTC+9) 04:00 경계 = UTC+5 (9 - 4 = 5시간 오프셋)의 자정과 동일
const KST_RESET_SHIFT_MS = 5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface WeeklyScoreBreakdown {
  oxGraduatedCount: number;
  roundsCompletedCount: number;
  scansCount: number;
  pledgeDaysCount: number;
}

/**
 * 주간 페이스메이커 총점 계산 (순수 함수)
 */
export function computeWeeklyScore(input: WeeklyScoreBreakdown): number {
  const ox = Math.max(0, Math.floor(input.oxGraduatedCount));
  const rounds = Math.max(0, Math.floor(input.roundsCompletedCount));
  const scans = Math.max(0, Math.floor(input.scansCount));
  const pledges = Math.max(0, Math.floor(input.pledgeDaysCount));

  return (
    ox * LOUNGE_SCORE_WEIGHTS.OX_GRADUATED +
    rounds * LOUNGE_SCORE_WEIGHTS.ROUND_DONE +
    scans * LOUNGE_SCORE_WEIGHTS.PAGE_SCAN +
    pledges * LOUNGE_SCORE_WEIGHTS.DAILY_PLEDGE
  );
}

export interface ChaseGapInfo {
  isLeader: boolean;
  pointsGap: number;
  oxNeeded: number;
  label: string;
}

/**
 * 내 바로 앞 순위 유저와의 점수 차이를 "앞 순위까지 약점 O/X N개"로 직관적 환산
 */
export function computeChaseGap(params: {
  myRank: number | null;
  myScore: number;
  aheadScore: number | null;
}): ChaseGapInfo {
  const { myRank, myScore, aheadScore } = params;

  if (myRank === 1 || aheadScore === null) {
    return {
      isLeader: true,
      pointsGap: 0,
      oxNeeded: 0,
      label: "현재 리그 선두 유지 중",
    };
  }

  const rawDiff = Math.max(0, Math.floor(aheadScore) - Math.floor(myScore));
  // 동점(0점 차)이어도 추월을 위해서는 최소 1점(약점 O/X 1개)이 필요
  const pointsGap = rawDiff === 0 ? 1 : rawDiff;
  const oxNeeded = Math.ceil(pointsGap / LOUNGE_SCORE_WEIGHTS.OX_GRADUATED);

  return {
    isLeader: false,
    pointsGap,
    oxNeeded,
    label: `앞 순위까지 약점 O/X ${oxNeeded}개`,
  };
}

/**
 * KST 04:00 초기화 기준 논리 일자(YYYY-MM-DD)
 * - 00:00~03:59 KST는 전날로 취급
 * - 04:00~23:59 KST는 당일로 취급
 */
export function getKstLogicalDateISO(now: Date = new Date()): string {
  const shifted = new Date(now.getTime() + KST_RESET_SHIFT_MS);
  const year = shifted.getUTCFullYear();
  const month = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const day = String(shifted.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * 월요일 04:00 KST ~ 차주 월요일 04:00 KST 기준 ISO 주차 키 (예: "2026-W52")
 */
export function getKstPacemakerWeekKey(now: Date = new Date()): string {
  const shifted = new Date(now.getTime() + KST_RESET_SHIFT_MS);
  const utcDate = new Date(
    Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate())
  );
  // ISO 8601: 월=1 ... 일=7, 목요일이 속한 연도를 ISO 연도로 사용
  const dayNum = utcDate.getUTCDay() || 7;
  utcDate.setUTCDate(utcDate.getUTCDate() + 4 - dayNum);
  const isoYear = utcDate.getUTCFullYear();
  const yearStart = new Date(Date.UTC(isoYear, 0, 1));
  const weekNo = Math.ceil(
    ((utcDate.getTime() - yearStart.getTime()) / DAY_MS + 1) / 7
  );
  return `${isoYear}-W${String(weekNo).padStart(2, "0")}`;
}

/**
 * 다음 월요일 04:00 KST까지 남은 밀리초 계산
 */
export function getWeekRemainingMs(now: Date = new Date()): number {
  const shiftedMs = now.getTime() + KST_RESET_SHIFT_MS;
  const shifted = new Date(shiftedMs);
  // 월=0, 화=1, ..., 일=6
  const mondayBasedDay = (shifted.getUTCDay() + 6) % 7;
  const daysUntilNextMonday = 7 - mondayBasedDay;
  const nextMondayStartUtcMs = Date.UTC(
    shifted.getUTCFullYear(),
    shifted.getUTCMonth(),
    shifted.getUTCDate() + daysUntilNextMonday,
    0,
    0,
    0,
    0
  );
  return Math.max(0, nextMondayStartUtcMs - shiftedMs);
}

/**
 * 주간 잔여 시간 카운트다운 문자열 ("N일 HH:MM:SS")
 */
export function formatWeekRemainingLabel(remainingMs: number): string {
  const totalSec = Math.max(0, Math.floor(remainingMs / 1000));
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;

  const hh = String(hours).padStart(2, "0");
  const mm = String(minutes).padStart(2, "0");
  const ss = String(seconds).padStart(2, "0");

  return days > 0 ? `${days}일 ${hh}:${mm}:${ss}` : `${hh}:${mm}:${ss}`;
}

/**
 * 주 1회(7일) 리그 변경 제한 판정
 */
export function canChangeLeague(
  leagueChangedAtIso: string | null | undefined,
  now: Date = new Date()
): { allowed: boolean; remainingDays: number } {
  if (!leagueChangedAtIso) {
    return { allowed: true, remainingDays: 0 };
  }
  const changedMs = Date.parse(leagueChangedAtIso);
  if (Number.isNaN(changedMs)) {
    return { allowed: true, remainingDays: 0 };
  }
  const elapsedMs = now.getTime() - changedMs;
  const cooldownMs = LEAGUE_CHANGE_COOLDOWN_DAYS * DAY_MS;
  if (elapsedMs >= cooldownMs) {
    return { allowed: true, remainingDays: 0 };
  }
  const remainingDays = Math.max(1, Math.ceil((cooldownMs - elapsedMs) / DAY_MS));
  return { allowed: false, remainingDays };
}

const URL_OR_SPAM_PATTERNS = [
  /https?:\/\//i,
  /\bwww\./i,
  /open\.kakao/i,
  /t\.me\//i,
  /discord\.gg/i,
  /\b[a-z0-9-]+\.(com|net|kr|co\.kr|io|me|org)\b/i,
];

const REPEATED_CHAR_SPAM = /(.)\1{5,}/;

/**
 * 오늘의 한 줄 다짐 유효성 검증 (2~60자, URL/오픈채팅/반복문자 스팸 차단)
 */
export function validatePledgeMessage(raw: string): {
  valid: boolean;
  cleaned: string;
  error?: string;
} {
  const cleaned = raw.replace(/\s+/g, " ").trim();
  if (cleaned.length < PLEDGE_MIN_LENGTH) {
    return {
      valid: false,
      cleaned,
      error: `다짐은 최소 ${PLEDGE_MIN_LENGTH}자 이상 입력해 주세요.`,
    };
  }
  if (cleaned.length > PLEDGE_MAX_LENGTH) {
    return {
      valid: false,
      cleaned,
      error: `다짐은 최대 ${PLEDGE_MAX_LENGTH}자까지 입력할 수 있습니다.`,
    };
  }
  if (URL_OR_SPAM_PATTERNS.some((pattern) => pattern.test(cleaned))) {
    return {
      valid: false,
      cleaned,
      error: "외부 링크·오픈채팅 주소는 다짐에 포함할 수 없습니다.",
    };
  }
  if (REPEATED_CHAR_SPAM.test(cleaned)) {
    return {
      valid: false,
      cleaned,
      error: "같은 문자를 6회 이상 반복한 내용은 등록할 수 없습니다.",
    };
  }
  return { valid: true, cleaned };
}

/**
 * 개인정보 보호용 익명 마스킹 기본 닉네임 생성 ("수험생_XXXX")
 */
export function buildDefaultLoungeNickname(userId: string): string {
  const suffix = userId.replace(/[^a-zA-Z0-9]/g, "").slice(0, 4).toUpperCase() || "0000";
  return `수험생_${suffix}`;
}
