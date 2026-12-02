/**
 * 홈(`/`) 화면 파생 지표 순수 셀렉터
 * - 오늘 10분 일치율, 최근 집중 단원 복습 숏컷, 과목별 할 일/회독/기억건강도 집계
 */

import {
  getTimetableSlotActual,
  getTimetableSlotPlan,
  type MatrixCellLog,
  type StudySessionLog,
  type StudySubjectNode,
  type StudyTodoItem,
  type TimetableSlotLog,
  type TopicRoundRecord,
} from "@/data/study-textbooks";
import type { ForgettingRemindItem } from "@/lib/forgetting-curve";
import type { RecentStudyReviewShortcut } from "@/components/study/HomeTimerHero";
import { resolveTopicExamLink } from "@/domain/study/topic-to-exam-matcher";

export function computeTodayPlanMatch(todaySlots: Record<string, TimetableSlotLog>): {
  plannedBlocksCount: number;
  planMatchPct: number | null;
} {
  let planned = 0;
  let matched = 0;
  for (const slot of Object.values(todaySlots)) {
    if (!getTimetableSlotPlan(slot)) continue;
    planned += 1;
    if (getTimetableSlotActual(slot)) matched += 1;
  }
  return {
    plannedBlocksCount: planned,
    planMatchPct: planned > 0 ? Math.round((matched / planned) * 100) : null,
  };
}

export function findRecentStudyShortcut(params: {
  studySessions: StudySessionLog[];
  subjects: StudySubjectNode[];
  todayISO: string;
}): RecentStudyReviewShortcut | null {
  const { studySessions, subjects, todayISO } = params;
  const todaySess = studySessions.filter((s) => s.dateISO === todayISO && s.seconds >= 30);
  const latest = todaySess[todaySess.length - 1];
  if (!latest) return null;
  let explicitCode: string | undefined;
  let hierarchyPath: string[] | undefined;
  let matchedSubjectTitle: string | undefined;
  if (latest.topicId) {
    for (const s of subjects) {
      for (const u of s.units) {
        const found = u.topics.find((item) => item.id === latest.topicId);
        if (found) {
          explicitCode = found.chapterCode;
          hierarchyPath = found.hierarchyPath;
          matchedSubjectTitle = s.title;
        }
      }
    }
  }
  const examLink = resolveTopicExamLink({
    explicitChapterCode: explicitCode,
    topicTitle: latest.title || latest.subjectTitle,
    hierarchyPath,
    subjectTitle: matchedSubjectTitle || latest.subjectTitle,
  });
  return {
    title: latest.title || latest.subjectTitle,
    minutes: Math.max(1, Math.round(latest.seconds / 60)),
    topicId: latest.topicId,
    chapterCode: examLink.chapterCode ?? undefined,
    oxKeyword: examLink.oxKeyword,
  };
}

export function groupTodosBySubject(
  todayTodos: StudyTodoItem[],
  subjects: StudySubjectNode[]
): Map<string, StudyTodoItem[]> {
  const map = new Map<string, StudyTodoItem[]>();
  for (const todo of todayTodos) {
    const matched =
      (todo.subjectId ? subjects.find((s) => s.id === todo.subjectId) : undefined) ||
      subjects.find(
        (s) =>
          s.title === todo.subjectTitle ||
          s.shortTitle === todo.subjectTitle ||
          s.title.includes(todo.subjectTitle) ||
          todo.subjectTitle.includes(s.shortTitle || s.title)
      );
    const key = matched?.id || subjects[0]?.id || "other";
    const list = map.get(key) || [];
    list.push(todo);
    map.set(key, list);
  }
  return map;
}

export function computeRoundCountsBySubjectAndTopic(params: {
  subjects: StudySubjectNode[];
  matrixLogs: Record<string, MatrixCellLog>;
  roundsByTopic: Record<string, TopicRoundRecord[]>;
}): {
  subjectRoundMap: Map<string, number>;
  topicRoundMap: Map<string, number>;
  totalReviewRounds: number;
} {
  const { subjects, roundsByTopic } = params;
  const topicToSubject = new Map<string, string>();
  for (const subj of subjects) {
    for (const unit of subj.units) {
      for (const topic of unit.topics) topicToSubject.set(topic.id, subj.id);
    }
  }
  const subjCounts = new Map<string, number>();
  const topCounts = new Map<string, number>();
  let total = 0;

  // 사용자가 실제로 찍은 회독 도장(roundsByTopic)만 단일 진실 원천(SSOT)으로 집계
  // (시드 데모 matrixLogs로 인해 81회독처럼 부풀려지던 현상 원천 제거)
  for (const [topicId, recs] of Object.entries(roundsByTopic || {})) {
    const doneCount = recs.filter((r) => r.status === "done").length;
    if (doneCount <= 0) continue;
    topCounts.set(topicId, doneCount);
    const subjId = topicToSubject.get(topicId);
    if (subjId) {
      subjCounts.set(subjId, (subjCounts.get(subjId) ?? 0) + doneCount);
      total += doneCount;
    }
  }

  return { subjectRoundMap: subjCounts, topicRoundMap: topCounts, totalReviewRounds: total };
}

export function computeSubjectMemoryHealthMap(
  urgentItems: ForgettingRemindItem[]
): Map<string, number> {
  const acc = new Map<string, { sum: number; count: number }>();
  for (const item of urgentItems) {
    const prev = acc.get(item.subject.id) ?? { sum: 0, count: 0 };
    acc.set(item.subject.id, { sum: prev.sum + item.retentionPct, count: prev.count + 1 });
  }
  const result = new Map<string, number>();
  for (const [subjId, v] of acc.entries()) {
    result.set(subjId, Math.round(v.sum / Math.max(1, v.count)));
  }
  return result;
}
