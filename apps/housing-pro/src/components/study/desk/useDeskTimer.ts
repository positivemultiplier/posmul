"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  applyIdleRollback,
  MAX_REVIEW_MS_PER_QUESTION,
  MAX_SOLVE_MS_PER_QUESTION,
  MAX_TICK_DELTA_MS,
  REVIEW_IDLE_MS,
  REVIEW_ROLLBACK_MS,
  SOLVE_IDLE_MS,
  SOLVE_ROLLBACK_MS,
} from "@/domain/desk/study-time-policy";

export type DeskTimerPhase = "IDLE" | "SOLVE" | "REVIEW";
export type DeskPauseReason = "NONE" | "MANUAL" | "IDLE" | "HIDDEN" | "CAPPED";

/**
 * 2구간(풀이 + 해설복기) 종합 학습시간 타이머 & 비정상 방치시간 4중 차단 훅:
 * 1) 무입력 유휴 감지(풀이 45초 / 복기 60초) + 유휴 꼬리 자동 회수(Rollback: -25초 / -35초)
 * 2) 화면 숨김(visibilitychange) · 창 비활성(blur) 즉시 정지 + OS 절전 점프(>2초) 0ms 무시
 * 3) 문항당 현실 상한 캡 (풀이 최대 5분 / 복기 최대 10분)
 * 4) 수동 일시정지 토글 & 현재 구간 시간 0초 초기화 안전장치
 */
export function useDeskTimer(phase: DeskTimerPhase) {
  const [solveMs, setSolveMs] = useState(0);
  const [reviewMs, setReviewMs] = useState(0);
  const [sessionTotalMs, setSessionTotalMs] = useState(0);
  const [manualPaused, setManualPaused] = useState(false);
  const [pauseReason, setPauseReason] = useState<DeskPauseReason>("NONE");
  const [idleTrimmedNotice, setIdleTrimmedNotice] = useState(false);

  const solveMsRef = useRef(0);
  const reviewMsRef = useRef(0);
  const sessionBaseMsRef = useRef(0);
  const lastActivityRef = useRef(Date.now());
  const lastTickRef = useRef(Date.now());
  const lastMoveMarkRef = useRef(0);
  const rolledBackForIdleRef = useRef(false);
  const manualPausedRef = useRef(false);

  const syncSessionTotal = useCallback(() => {
    setSessionTotalMs(sessionBaseMsRef.current + solveMsRef.current + reviewMsRef.current);
  }, []);

  const commitQuestionToSessionBase = useCallback(() => {
    sessionBaseMsRef.current += solveMsRef.current + reviewMsRef.current;
    solveMsRef.current = 0;
    reviewMsRef.current = 0;
    setSolveMs(0);
    setReviewMs(0);
    setManualPaused(false);
    manualPausedRef.current = false;
    setPauseReason("NONE");
    setIdleTrimmedNotice(false);
    rolledBackForIdleRef.current = false;
    lastActivityRef.current = Date.now();
    lastTickRef.current = Date.now();
    setSessionTotalMs(sessionBaseMsRef.current);
  }, []);

  const toggleManualPause = useCallback(() => {
    setManualPaused((prev) => {
      const next = !prev;
      manualPausedRef.current = next;
      if (!next) {
        lastActivityRef.current = Date.now();
        lastTickRef.current = Date.now();
        rolledBackForIdleRef.current = false;
        setPauseReason("NONE");
      } else {
        setPauseReason("MANUAL");
      }
      return next;
    });
  }, []);

  const resetCurrentPhaseTime = useCallback(() => {
    if (phase === "SOLVE") {
      solveMsRef.current = 0;
      setSolveMs(0);
    } else if (phase === "REVIEW") {
      reviewMsRef.current = 0;
      setReviewMs(0);
    }
    setIdleTrimmedNotice(false);
    rolledBackForIdleRef.current = false;
    lastActivityRef.current = Date.now();
    lastTickRef.current = Date.now();
    syncSessionTotal();
  }, [phase, syncSessionTotal]);

  useEffect(() => {
    lastActivityRef.current = Date.now();
    lastTickRef.current = Date.now();
    rolledBackForIdleRef.current = false;
    if (phase === "IDLE") {
      setPauseReason("NONE");
      return;
    }

    const markActivity = () => {
      lastActivityRef.current = Date.now();
      rolledBackForIdleRef.current = false;
      if (!manualPausedRef.current && !document.hidden) {
        setPauseReason((prev) => (prev === "CAPPED" ? "CAPPED" : "NONE"));
      }
    };

    const markPointerMove = () => {
      const now = Date.now();
      if (now - lastMoveMarkRef.current > 1000) {
        lastMoveMarkRef.current = now;
        markActivity();
      }
    };

    const handleBlur = () => {
      lastTickRef.current = Date.now();
      if (!manualPausedRef.current) setPauseReason("HIDDEN");
    };

    const handleFocus = () => {
      lastTickRef.current = Date.now();
      markActivity();
    };

    window.addEventListener("pointerdown", markActivity, { passive: true });
    window.addEventListener("touchstart", markActivity, { passive: true });
    window.addEventListener("keydown", markActivity, { passive: true });
    window.addEventListener("wheel", markActivity, { passive: true });
    window.addEventListener("scroll", markActivity, { passive: true, capture: true });
    window.addEventListener("pointermove", markPointerMove, { passive: true });
    window.addEventListener("blur", handleBlur);
    window.addEventListener("focus", handleFocus);

    const idleThreshold = phase === "REVIEW" ? REVIEW_IDLE_MS : SOLVE_IDLE_MS;
    const rollbackMs = phase === "REVIEW" ? REVIEW_ROLLBACK_MS : SOLVE_ROLLBACK_MS;
    const maxCapMs = phase === "REVIEW" ? MAX_REVIEW_MS_PER_QUESTION : MAX_SOLVE_MS_PER_QUESTION;

    const interval = window.setInterval(() => {
      const now = Date.now();
      const rawDelta = now - lastTickRef.current;
      lastTickRef.current = now;

      if (manualPausedRef.current) {
        setPauseReason("MANUAL");
        return;
      }
      if (document.hidden || !document.hasFocus()) {
        setPauseReason("HIDDEN");
        return;
      }
      // OS 절전 복귀 벽시계 점프(> 2초) 0ms 무시
      if (rawDelta <= 0 || rawDelta > MAX_TICK_DELTA_MS) {
        return;
      }

      // 유휴 감지 + 유휴 꼬리 시간 자동 회수(Rollback)
      if (now - lastActivityRef.current > idleThreshold) {
        if (!rolledBackForIdleRef.current) {
          rolledBackForIdleRef.current = true;
          if (phase === "SOLVE") {
            solveMsRef.current = applyIdleRollback(solveMsRef.current, rollbackMs);
            setSolveMs(solveMsRef.current);
          } else {
            reviewMsRef.current = applyIdleRollback(reviewMsRef.current, rollbackMs);
            setReviewMs(reviewMsRef.current);
          }
          setIdleTrimmedNotice(true);
          syncSessionTotal();
        }
        setPauseReason("IDLE");
        return;
      }

      if (phase === "SOLVE") {
        if (solveMsRef.current >= maxCapMs) {
          setPauseReason("CAPPED");
          return;
        }
        solveMsRef.current = Math.min(maxCapMs, solveMsRef.current + rawDelta);
        setSolveMs(solveMsRef.current);
      } else {
        if (reviewMsRef.current >= maxCapMs) {
          setPauseReason("CAPPED");
          return;
        }
        reviewMsRef.current = Math.min(maxCapMs, reviewMsRef.current + rawDelta);
        setReviewMs(reviewMsRef.current);
      }

      setPauseReason("NONE");
      syncSessionTotal();
    }, 250);

    return () => {
      window.removeEventListener("pointerdown", markActivity);
      window.removeEventListener("touchstart", markActivity);
      window.removeEventListener("keydown", markActivity);
      window.removeEventListener("wheel", markActivity);
      window.removeEventListener("scroll", markActivity, true);
      window.removeEventListener("pointermove", markPointerMove);
      window.removeEventListener("blur", handleBlur);
      window.removeEventListener("focus", handleFocus);
      window.clearInterval(interval);
    };
  }, [phase, syncSessionTotal]);

  return {
    solveMs,
    solveMsRef,
    reviewMs,
    reviewMsRef,
    sessionTotalMs,
    isPaused: manualPaused || pauseReason !== "NONE",
    pauseReason,
    idleTrimmedNotice,
    toggleManualPause,
    resetCurrentPhaseTime,
    commitQuestionToSessionBase,
  };
}
