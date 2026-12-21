"use client";

import { useCallback, useEffect, useRef, type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import { useStudyCurriculum } from "@/lib/study-curriculum-store";
import { getMutedSubjectColor } from "@/lib/study-theme";
import { recordAttemptReviewTimeAction } from "@/app/actions/study-desk.actions";
import type {
  DeskChapterOption,
  DeskQuestionItem,
  DeskTelemetrySummary,
} from "@/domain/desk/desk-types";
import { addReviewTimeToSummary } from "@/domain/desk/telemetry-policy";

interface UseDeskReviewFlushParams {
  solveMsRef: MutableRefObject<number>;
  reviewMsRef: MutableRefObject<number>;
  setSummary: Dispatch<SetStateAction<DeskTelemetrySummary>>;
  setChapters: Dispatch<SetStateAction<DeskChapterOption[]>>;
}

/**
 * 문항 채점 후 해설·이론 복기 구간(review_ms)과 총 학습시간(풀이+복기)을
 * 1) DB(study_attempt_events.review_ms + study_chapter_progress.total_review_ms)에 저장하고
 * 2) 앱 전역 순공시간(/study/stats · study_user_profiles.total_focus_seconds)에 자동 합산합니다.
 */
export function useDeskReviewFlush({
  solveMsRef,
  reviewMsRef,
  setSummary,
  setChapters,
}: UseDeskReviewFlushParams) {
  const { subjects: curriculumSubjects, recordFocusSession } = useStudyCurriculum();
  const lastSavedAttemptRef = useRef<{ eventId: string | null; question: DeskQuestionItem } | null>(null);

  const markAttemptSaved = useCallback((eventId: string | null, question: DeskQuestionItem) => {
    lastSavedAttemptRef.current = { eventId, question };
  }, []);

  const flushReviewAndFocusSession = useCallback(() => {
    const saved = lastSavedAttemptRef.current;
    if (!saved) return;
    lastSavedAttemptRef.current = null;

    const revMs = reviewMsRef.current;
    const totalSec = Math.min(900, Math.round((solveMsRef.current + revMs) / 1000));

    if (totalSec >= 10) {
      const matchedSubj = curriculumSubjects.find(
        (s) => s.title === saved.question.subject || s.shortTitle === saved.question.subject
      );
      const matchedTopic = matchedSubj?.units
        .flatMap((u) => u.topics)
        .find((t) => t.chapterCode && t.chapterCode === saved.question.detailCode);

      recordFocusSession({
        subjectId: matchedSubj?.id || `desk-${saved.question.subject}`,
        subjectTitle: matchedSubj?.shortTitle || saved.question.subject,
        subjectColor: getMutedSubjectColor(saved.question.subject, matchedSubj?.color),
        title: saved.question.chapterTitle || saved.question.subject,
        seconds: totalSec,
        topicId: matchedTopic?.id,
      });
    }

    if (revMs >= 1000 && saved.eventId) {
      setSummary((prev) => addReviewTimeToSummary(prev, revMs));
      void recordAttemptReviewTimeAction({
        eventId: saved.eventId,
        questionId: saved.question.id,
        reviewMs: revMs,
      }).then((res) => {
        if (res.chapterProgress) {
          const cp = res.chapterProgress;
          setChapters((prev) => prev.map((c) => (c.detailCode !== cp.detailCode ? c : { ...c, ...cp })));
        }
      });
    }
  }, [curriculumSubjects, recordFocusSession, reviewMsRef, solveMsRef, setChapters, setSummary]);

  // 데스크를 이탈(뒤로가기/탭 전환 이탈)할 때 미저장 복기 시간을 안전하게 플러시
  useEffect(() => {
    return () => {
      flushReviewAndFocusSession();
    };
  }, [flushReviewAndFocusSession]);

  return { markAttemptSaved, flushReviewAndFocusSession };
}
