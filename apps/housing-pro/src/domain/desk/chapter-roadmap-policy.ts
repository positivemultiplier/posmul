import type { ChapterProgressStatus, DeskChapterOption } from "./desk-types";

const DAY_MS = 24 * 60 * 60 * 1000;

export const CHAPTER_STATUS_META: Record<
  ChapterProgressStatus,
  { label: string; tone: "neutral" | "brand" | "warn" | "success" }
> = {
  NOT_STARTED: { label: "미시작", tone: "neutral" },
  IN_PROGRESS: { label: "학습 중", tone: "brand" },
  COMPLETED_1R: { label: "회독 완료", tone: "warn" },
  MASTERED: { label: "마스터", tone: "success" },
};

/**
 * 단원별 현재 마스터리 상태를 판정합니다.
 * - MASTERED: 전체 1회 이상 풀이 + 거품 제거 순수 실력 80점 이상 + 취약 잔여 10% 이하(최소 1문항 허용)
 * - COMPLETED_1R: 단원 전체 문항을 1회 이상 완료 (또는 completedRounds >= 1)
 */
export function evaluateChapterStatus(params: {
  solvedCount: number;
  totalQuestions: number;
  trueSkillScore: number | null;
  weakCount: number;
  completedRounds: number;
}): ChapterProgressStatus {
  const { solvedCount, totalQuestions, trueSkillScore, weakCount, completedRounds } = params;
  if (solvedCount <= 0 && completedRounds <= 0) return "NOT_STARTED";

  const hasFinishedOnce =
    completedRounds >= 1 || (totalQuestions > 0 && solvedCount >= totalQuestions);
  if (hasFinishedOnce) {
    const allowedWeak = Math.max(1, Math.floor(totalQuestions * 0.1));
    if ((trueSkillScore ?? 0) >= 80 && weakCount <= allowedWeak) {
      return "MASTERED";
    }
    return "COMPLETED_1R";
  }

  return "IN_PROGRESS";
}

/**
 * 단원 회독 완료 횟수에 따른 에빙하우스 다음 복습 골든타임 산출 (1R=+1일 · 2R=+3일 · 3R=+7일 · 4R+=+14일)
 */
export function computeNextChapterReviewIso(completedRounds: number, nowMs = Date.now()): string {
  const days =
    completedRounds <= 1 ? 1 : completedRounds === 2 ? 3 : completedRounds === 3 ? 7 : 14;
  return new Date(nowMs + days * DAY_MS).toISOString();
}

/**
 * 1단계 단원별 정복 대시보드에서 지금 가장 먼저 눌러야 할 추천 단원을 선정합니다.
 * 1순위: 현재 진행 중인 단원(최근 학습 순 이어하기)
 * 2순위: 망각곡선 복습 예정일이 도래한 완료 단원
 * 3순위: 공식 커리큘럼 순서상 첫 미시작 단원
 * 4순위: 순수 실력 점수가 가장 낮은 단원
 */
export function pickRecommendedChapter(
  chapters: DeskChapterOption[],
  nowMs = Date.now()
): { chapter: DeskChapterOption | null; badge: string; actionLabel: string } {
  if (chapters.length === 0) {
    return { chapter: null, badge: "단원 없음", actionLabel: "학습 시작" };
  }

  const inProgress = chapters
    .filter((c) => c.status === "IN_PROGRESS")
    .sort((a, b) => {
      const ta = a.lastStudiedAt ? new Date(a.lastStudiedAt).getTime() : 0;
      const tb = b.lastStudiedAt ? new Date(b.lastStudiedAt).getTime() : 0;
      return tb - ta;
    });
  if (inProgress.length > 0) {
    return {
      chapter: inProgress[0],
      badge: "진행 중 이어하기",
      actionLabel: `이어서 풀기 (${inProgress[0].solvedCount}/${inProgress[0].totalQuestions}제)`,
    };
  }

  const dueReview = chapters
    .filter(
      (c) =>
        c.status === "COMPLETED_1R" &&
        c.nextReviewAt !== null &&
        new Date(c.nextReviewAt).getTime() <= nowMs
    )
    .sort((a, b) => (a.trueSkillScore ?? 0) - (b.trueSkillScore ?? 0));
  if (dueReview.length > 0) {
    return {
      chapter: dueReview[0],
      badge: "망각 복습 골든타임",
      actionLabel: `${dueReview[0].completedRounds + 1}회독 복습 시작`,
    };
  }

  const firstUnstarted = [...chapters]
    .sort((a, b) => a.globalOrder - b.globalOrder)
    .find((c) => c.status === "NOT_STARTED");
  if (firstUnstarted) {
    return {
      chapter: firstUnstarted,
      badge: "다음 진도 단원",
      actionLabel: `1회독 시작 (${firstUnstarted.totalQuestions}제)`,
    };
  }

  const weakest = [...chapters].sort(
    (a, b) => (a.trueSkillScore ?? 100) - (b.trueSkillScore ?? 100)
  )[0];
  return {
    chapter: weakest,
    badge: "취약 단원 보강",
    actionLabel: "약점 집중 보강",
  };
}

export interface RoadmapOverview {
  totalChapters: number;
  startedCount: number;
  completedCount: number;
  masteredCount: number;
  totalRounds: number;
  learnedDetailCodes: string[];
}

export function computeRoadmapOverview(chapters: DeskChapterOption[]): RoadmapOverview {
  let startedCount = 0;
  let completedCount = 0;
  let masteredCount = 0;
  let totalRounds = 0;
  const learnedDetailCodes: string[] = [];

  for (const ch of chapters) {
    if (ch.status !== "NOT_STARTED" || ch.solvedCount > 0) {
      startedCount += 1;
      learnedDetailCodes.push(ch.detailCode);
    }
    if (ch.status === "COMPLETED_1R" || ch.status === "MASTERED") {
      completedCount += 1;
    }
    if (ch.status === "MASTERED") {
      masteredCount += 1;
    }
    totalRounds += ch.completedRounds;
  }

  return {
    totalChapters: chapters.length,
    startedCount,
    completedCount,
    masteredCount,
    totalRounds,
    learnedDetailCodes,
  };
}

export function formatShortReviewDate(iso: string | null): string | null {
  if (!iso) return null;
  const target = new Date(iso).getTime();
  if (!Number.isFinite(target)) return null;
  const diffDays = Math.ceil((target - Date.now()) / DAY_MS);
  if (diffDays <= 0) return "오늘 복습";
  if (diffDays === 1) return "내일 복습";
  return `${diffDays}일 뒤 복습`;
}
