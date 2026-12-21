"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { KnowledgeTrailTarget } from "@/components/study/concept-linked-text";
import { ConceptTrailDrawer } from "@/components/study/concept-trail-drawer";
import { GlobalSpotlightSearch } from "@/components/mobile/global-spotlight-search";
import { GroupFocusOverlay } from "@/components/study/timer/GroupFocusOverlay";
import { useStudyCurriculum } from "@/lib/study-curriculum-store";
import { getMutedSubjectColor } from "@/lib/study-theme";
import {
  INITIAL_TIMER,
  collectFinalFocusSegments,
  computeLiveElapsedSeconds,
  persistActiveTimer,
  restoreActiveTimerFromStorage,
  type FocusTimeSegment,
  type QuickTimerState,
} from "@/domain/timer/wall-clock-timer";

export type { FocusTimeSegment, QuickTimerState };

const FONT_SCALE_STORAGE_KEY = "housing_pro_large_font_v1";
const THEME_STORAGE_KEY = "housing_pro_theme_v1";
const DAILY_GOAL_STORAGE_KEY = "housing_pro_daily_goal_min_v1";
const RECENT_CONCEPTS_STORAGE_KEY = "housing_pro_recent_concepts_v1";

export type StudyThemeMode = "dark" | "light";

export interface StartTimerPayload {
  id: string;
  title: string;
  subjectId?: string;
  subjectTitle: string;
  subjectColor?: string;
  topicId?: string;
  todoId?: string;
}

interface GlobalUxContextValue {
  /** 다크(기본) / 라이트 테마 */
  theme: StudyThemeMode;
  toggleTheme: () => void;
  /** 일일 순공 목표(분) */
  dailyGoalMinutes: number;
  setDailyGoalMinutes: (minutes: number) => void;
  /** 가독성 큰 글씨 모드 (112.5%) */
  largeFont: boolean;
  toggleLargeFont: () => void;
  /** 전역 1초 개념·기출 검색 모달 */
  isSpotlightOpen: boolean;
  openSpotlight: (initialQuery?: string) => void;
  closeSpotlight: () => void;
  /** 어느 화면에서든 개념 드릴다운 드로어 열기 */
  openConceptTrail: (target: KnowledgeTrailTarget) => void;
  /** 최근 열어본 개념 ID 목록 */
  recentConceptIds: string[];
  /** 전역 집중 타이머 (실행 즉시 그룹 우선 풀스크린 오버레이 표시) */
  quickTimer: QuickTimerState;
  startQuickTimer: (topic?: StartTimerPayload) => void;
  openTimerOverlay: () => void;
  minimizeTimerOverlay: () => void;
  toggleQuickTimerPause: () => void;
  stopAndSaveQuickTimer: () => { savedSeconds: number; topicTitle: string };
}

const GlobalUxContext = createContext<GlobalUxContextValue | null>(null);

export function GlobalUxProvider({ children }: { children: ReactNode }) {
  const { subjects, recordFocusSession } = useStudyCurriculum();

  const [theme, setTheme] = useState<StudyThemeMode>("light");
  const [dailyGoalMinutes, setDailyGoalMinutesState] = useState<number>(360);
  const [largeFont, setLargeFont] = useState(false);
  const [isSpotlightOpen, setIsSpotlightOpen] = useState(false);
  const [spotlightInitialQuery, setSpotlightInitialQuery] = useState("");
  const [activeTrailTarget, setActiveTrailTarget] = useState<KnowledgeTrailTarget | null>(null);
  const [recentConceptIds, setRecentConceptIds] = useState<string[]>([]);
  const [quickTimer, setQuickTimer] = useState<QuickTimerState>(INITIAL_TIMER);

  useEffect(() => {
    try {
      const savedTheme = window.localStorage.getItem(THEME_STORAGE_KEY);
      const preferDark =
        savedTheme === "dark" ||
        (!savedTheme && window.matchMedia("(prefers-color-scheme: dark)").matches);
      if (preferDark) {
        setTheme("dark");
        document.documentElement.classList.add("hp-theme-dark", "dark");
      } else {
        setTheme("light");
        document.documentElement.classList.remove("hp-theme-dark", "dark");
      }

      const savedGoal = Number(window.localStorage.getItem(DAILY_GOAL_STORAGE_KEY));
      if (Number.isFinite(savedGoal) && savedGoal >= 60 && savedGoal <= 960) {
        setDailyGoalMinutesState(Math.round(savedGoal));
      }

      const savedFont = window.localStorage.getItem(FONT_SCALE_STORAGE_KEY);
      if (savedFont === "1") {
        setLargeFont(true);
        document.documentElement.classList.add("hp-font-lg");
      }

      const savedRecent = window.localStorage.getItem(RECENT_CONCEPTS_STORAGE_KEY);
      if (savedRecent) {
        const parsed = JSON.parse(savedRecent);
        if (Array.isArray(parsed)) {
          setRecentConceptIds(
            parsed.filter((x): x is string => typeof x === "string").slice(0, 8)
          );
        }
      }

      // 실행 중이던 타이머가 새로고침/모바일 백그라운드 리로드로 끊어졌을 때 벽시계 기준 자동 복구
      const restored = restoreActiveTimerFromStorage();
      if (restored) {
        setQuickTimer(restored);
      }
    } catch {
      // 스토리지 접근 불가 환경 무시
    }
  }, []);

  // 벽시계(Date.now) 기반 경과 시간 동기화: 백그라운드 탭·화면 잠금 스로틀링에서도 1초 오차 없음
  useEffect(() => {
    if (!quickTimer.active || quickTimer.paused) return;
    const syncElapsedFromClock = () => {
      const nowMs = Date.now();
      setQuickTimer((prev) => {
        if (!prev.active || prev.paused) return prev;
        const nextElapsed = computeLiveElapsedSeconds(prev, nowMs);
        return nextElapsed === prev.elapsedSeconds
          ? prev
          : { ...prev, elapsedSeconds: nextElapsed };
      });
    };

    syncElapsedFromClock();
    const id = window.setInterval(syncElapsedFromClock, 1000);
    const handleVisibility = () => {
      if (document.visibilityState === "visible") syncElapsedFromClock();
    };
    window.addEventListener("focus", syncElapsedFromClock);
    window.addEventListener("pageshow", syncElapsedFromClock);
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      window.clearInterval(id);
      window.removeEventListener("focus", syncElapsedFromClock);
      window.removeEventListener("pageshow", syncElapsedFromClock);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [quickTimer.active, quickTimer.paused]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next: StudyThemeMode = prev === "dark" ? "light" : "dark";
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, next);
      } catch {
        // 스토리지 오류 무시
      }
      if (next === "dark") {
        document.documentElement.classList.add("hp-theme-dark", "dark");
      } else {
        document.documentElement.classList.remove("hp-theme-dark", "dark");
      }
      return next;
    });
  }, []);

  const setDailyGoalMinutes = useCallback((minutes: number) => {
    const clamped = Math.max(60, Math.min(960, Math.round(minutes)));
    setDailyGoalMinutesState(clamped);
    try {
      window.localStorage.setItem(DAILY_GOAL_STORAGE_KEY, String(clamped));
    } catch {
      // 스토리지 오류 무시
    }
  }, []);

  const toggleLargeFont = useCallback(() => {
    setLargeFont((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(FONT_SCALE_STORAGE_KEY, next ? "1" : "0");
      } catch {
        // 스토리지 오류 무시
      }
      if (next) {
        document.documentElement.classList.add("hp-font-lg");
      } else {
        document.documentElement.classList.remove("hp-font-lg");
      }
      return next;
    });
  }, []);

  const openSpotlight = useCallback((initialQuery = "") => {
    setSpotlightInitialQuery(initialQuery);
    setIsSpotlightOpen(true);
  }, []);

  const closeSpotlight = useCallback(() => {
    setIsSpotlightOpen(false);
  }, []);

  const openConceptTrail = useCallback((target: KnowledgeTrailTarget) => {
    setActiveTrailTarget(target);
    if (target.kind === "concept") {
      setRecentConceptIds((prev) => {
        const next = [target.conceptId, ...prev.filter((id) => id !== target.conceptId)].slice(
          0,
          8
        );
        try {
          window.localStorage.setItem(RECENT_CONCEPTS_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // 스토리지 오류 무시
        }
        return next;
      });
    }
  }, []);

  const startQuickTimer = useCallback(
    (payload?: StartTimerPayload) => {
      const nowMs = Date.now();
      // 이미 다른 타이머가 5초 이상 실행 중이었다면 기록 유실 없이 먼저 저장
      if (quickTimer.active) {
        const prevLiveSec = computeLiveElapsedSeconds(quickTimer, nowMs);
        if (prevLiveSec >= 5) {
          const prevSegments = collectFinalFocusSegments(quickTimer, nowMs);
          recordFocusSession({
            subjectId: quickTimer.subjectId,
            subjectTitle: quickTimer.subjectTitle,
            subjectColor: quickTimer.subjectColor,
            title: quickTimer.topicTitle,
            seconds: prevLiveSec,
            startedAtMs: quickTimer.startedAtMs || undefined,
            segments: prevSegments.length > 0 ? prevSegments : undefined,
            topicId: quickTimer.topicId,
            todoId: quickTimer.todoId,
          });
        }
      }

      if (payload) {
        const matchedSubj =
          (payload.subjectId ? subjects.find((s) => s.id === payload.subjectId) : undefined) ||
          subjects.find(
            (s) =>
              s.title === payload.subjectTitle ||
              s.shortTitle === payload.subjectTitle ||
              s.title.includes(payload.subjectTitle)
          );
        const resolvedSubjId = matchedSubj?.id || payload.subjectId || subjects[0]?.id || "custom";
        const resolvedSubjTitle =
          matchedSubj?.shortTitle || matchedSubj?.title || payload.subjectTitle;
        const nextState: QuickTimerState = {
          active: true,
          paused: false,
          overlayOpen: true,
          subjectId: resolvedSubjId,
          subjectTitle: resolvedSubjTitle,
          subjectColor: getMutedSubjectColor(
            resolvedSubjTitle,
            payload.subjectColor || matchedSubj?.color
          ),
          topicId: payload.topicId,
          todoId: payload.todoId,
          topicTitle: payload.title,
          elapsedSeconds: 0,
          startedAtMs: nowMs,
          accumulatedSeconds: 0,
          segmentStartedAtMs: nowMs,
          completedSegments: [],
        };
        persistActiveTimer(nextState);
        setQuickTimer(nextState);
        return;
      }

      const firstSubj = subjects[0];
      const fallbackSubjTitle = firstSubj?.shortTitle || firstSubj?.title || "민법";
      const nextState: QuickTimerState = {
        active: true,
        paused: false,
        overlayOpen: true,
        subjectId: firstSubj?.id || "custom",
        subjectTitle: fallbackSubjTitle,
        subjectColor: getMutedSubjectColor(fallbackSubjTitle, firstSubj?.color),
        topicId: undefined,
        todoId: undefined,
        topicTitle: `${fallbackSubjTitle} 집중 학습`,
        elapsedSeconds: 0,
        startedAtMs: nowMs,
        accumulatedSeconds: 0,
        segmentStartedAtMs: nowMs,
        completedSegments: [],
      };
      persistActiveTimer(nextState);
      setQuickTimer(nextState);
    },
    [quickTimer, recordFocusSession, subjects]
  );

  const openTimerOverlay = useCallback(() => {
    setQuickTimer((prev) => (prev.active ? { ...prev, overlayOpen: true } : prev));
  }, []);

  const minimizeTimerOverlay = useCallback(() => {
    setQuickTimer((prev) => (prev.active ? { ...prev, overlayOpen: false } : prev));
  }, []);

  const toggleQuickTimerPause = useCallback(() => {
    const nowMs = Date.now();
    setQuickTimer((prev) => {
      if (!prev.active) return prev;
      let next: QuickTimerState;
      if (!prev.paused) {
        const liveSec = computeLiveElapsedSeconds(prev, nowMs);
        const nextSegments =
          prev.segmentStartedAtMs > 0 && nowMs > prev.segmentStartedAtMs
            ? [...prev.completedSegments, { startMs: prev.segmentStartedAtMs, endMs: nowMs }]
            : prev.completedSegments;
        next = {
          ...prev,
          paused: true,
          elapsedSeconds: liveSec,
          accumulatedSeconds: liveSec,
          segmentStartedAtMs: 0,
          completedSegments: nextSegments,
        };
      } else {
        next = {
          ...prev,
          paused: false,
          segmentStartedAtMs: nowMs,
        };
      }
      persistActiveTimer(next);
      return next;
    });
  }, []);

  const stopAndSaveQuickTimer = useCallback(() => {
    const nowMs = Date.now();
    const savedSeconds = computeLiveElapsedSeconds(quickTimer, nowMs);
    const topicTitle = quickTimer.topicTitle;
    const finalSegments = collectFinalFocusSegments(quickTimer, nowMs);
    // 5초 이상 집중한 실제 타이머 세션을 SSOT(studySessions)에 벽시계 초 단위로 정확히 저장
    if (quickTimer.active && savedSeconds >= 5) {
      recordFocusSession({
        subjectId: quickTimer.subjectId,
        subjectTitle: quickTimer.subjectTitle,
        subjectColor: quickTimer.subjectColor,
        title: quickTimer.topicTitle,
        seconds: savedSeconds,
        startedAtMs: quickTimer.startedAtMs || undefined,
        segments: finalSegments.length > 0 ? finalSegments : undefined,
        topicId: quickTimer.topicId,
        todoId: quickTimer.todoId,
      });
    }
    persistActiveTimer(INITIAL_TIMER);
    setQuickTimer(INITIAL_TIMER);
    return { savedSeconds, topicTitle };
  }, [quickTimer, recordFocusSession]);

  const value = useMemo<GlobalUxContextValue>(
    () => ({
      theme,
      toggleTheme,
      dailyGoalMinutes,
      setDailyGoalMinutes,
      largeFont,
      toggleLargeFont,
      isSpotlightOpen,
      openSpotlight,
      closeSpotlight,
      openConceptTrail,
      recentConceptIds,
      quickTimer,
      startQuickTimer,
      openTimerOverlay,
      minimizeTimerOverlay,
      toggleQuickTimerPause,
      stopAndSaveQuickTimer,
    }),
    [
      theme,
      toggleTheme,
      dailyGoalMinutes,
      setDailyGoalMinutes,
      largeFont,
      toggleLargeFont,
      isSpotlightOpen,
      openSpotlight,
      closeSpotlight,
      openConceptTrail,
      recentConceptIds,
      quickTimer,
      startQuickTimer,
      openTimerOverlay,
      minimizeTimerOverlay,
      toggleQuickTimerPause,
      stopAndSaveQuickTimer,
    ]
  );

  return (
    <GlobalUxContext.Provider value={value}>
      {children}

      {/* 전역 집중 타이머 오버레이 (실행 즉시 그룹 우선 노출 · 개인 집중 1탭 전환) */}
      <GroupFocusOverlay
        timer={quickTimer}
        onMinimize={minimizeTimerOverlay}
        onTogglePause={toggleQuickTimerPause}
        onStopAndSave={stopAndSaveQuickTimer}
      />

      {/* 전역 1초 Spotlight 개념·기출 검색 모달 */}
      <GlobalSpotlightSearch
        open={isSpotlightOpen}
        initialQuery={spotlightInitialQuery}
        recentConceptIds={recentConceptIds}
        onClose={closeSpotlight}
        onSelectTarget={(target) => {
          setIsSpotlightOpen(false);
          openConceptTrail(target);
        }}
      />

      {/* 전역 꼬리물기 드릴다운 드로어 */}
      <ConceptTrailDrawer
        initialTarget={activeTrailTarget}
        onClose={() => setActiveTrailTarget(null)}
      />
    </GlobalUxContext.Provider>
  );
}

export function useGlobalUx() {
  const ctx = useContext(GlobalUxContext);
  if (!ctx) {
    throw new Error("useGlobalUx must be used within GlobalUxProvider");
  }
  return ctx;
}
