"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight, Pencil, Users } from "lucide-react";
import { MobileAppShell } from "@/components/mobile/mobile-app-shell";
import { HomeTimerHero } from "@/components/study/HomeTimerHero";
import {
  computeRoundCountsBySubjectAndTopic,
  computeSubjectMemoryHealthMap,
  computeTodayPlanMatch,
  findRecentStudyShortcut,
  groupTodosBySubject,
} from "@/lib/home-study-selectors";
import {
  FirstVisitWelcomeModal,
  WELCOME_SEEN_STORAGE_KEY,
} from "@/components/study/FirstVisitWelcomeModal";
import {
  QUICK_GUIDE_DISMISSED_KEY,
  QuickStartGuideCard,
} from "@/components/study/QuickStartGuideCard";
import { HomeQuickEditSubjectsList } from "@/components/study/HomeQuickEditSubjectsList";
import {
  autoScheduleTodosToTimeline,
  findCurrentOrUpcomingSlotPlan,
  type CurrentSlotPlanInfo,
} from "@/domain/planner/auto-schedule-timeline";
import {
  HomeSubjectsList,
  HomeWeedsList,
  type HomeSubjectRow,
} from "@/components/garden/HomeStudyListSection";
import { useStudyCurriculum } from "@/lib/study-curriculum-store";
import { useStudyGroupsStore } from "@/lib/study-groups-store";
import { useProGarden } from "@/lib/pro-garden-store";
import { useGlobalUx } from "@/components/mobile/global-ux-provider";
import { getSavedPersonaMode } from "@/lib/pro-workspace-store";
import { computeForgettingCurveReminders } from "@/lib/forgetting-curve";
import { isCellHarvested } from "@/domain/garden/garden-rules";
import type { StudyTodoItem, StudyTopicNode } from "@/data/study-textbooks";
import {
  getStudySecondsForDate,
  getSubjectSecondsForDate,
  getTopicSecondsForDate,
} from "@/lib/study-metrics";
import { getMutedSubjectColor, getMutedTopicColor } from "@/lib/study-theme";

const WEEKDAY_KO = ["일", "월", "화", "수", "목", "금", "토"] as const;
type HomeFilterMode = "all" | "today" | "weeds";

function formatKoreanDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y || 2026, (m || 1) - 1, d || 1);
  return `${m}월 ${d}일 (${WEEKDAY_KO[dt.getDay()]})`;
}

export default function StudyHomePage() {
  const router = useRouter();
  const {
    todayISO,
    subjects,
    todos,
    studySessions,
    matrixLogs,
    roundsByTopic,
    timetablesByDate,
    toggleTodo,
    addTodo,
    deleteTodo,
    setTimetableSlots,
    cycleTopicRound,
    decrementTopicRound,
    updateSubjectCustomization,
    updateTopicCustomization,
    archiveSubject,
    addCustomTopic,
    reorderSubjectTopics,
    expandTopicSubItems,
    sortSubjectUnitsByPage,
    hideTopic,
  } = useStudyCurriculum();
  const { joinedRooms, rooms, activeRoomId } = useStudyGroupsStore();
  const { activeTree, dailyField, harvestCell, lastNotice, clearNotice } = useProGarden();
  const { dailyGoalMinutes, quickTimer, startQuickTimer, openTimerOverlay } = useGlobalUx();

  const [expandedSubjectId, setExpandedSubjectId] = useState<string | null>(null);
  const [filterMode, setFilterMode] = useState<HomeFilterMode>("all");
  const [isEditMode, setIsEditMode] = useState(false);
  const [showWelcome, setShowWelcome] = useState(false);
  const [guideDismissed, setGuideDismissed] = useState(true);
  const [quickTodoText, setQuickTodoText] = useState("");
  const [quickTodoSubjectId, setQuickTodoSubjectId] = useState<string>("");
  const [homeToast, setHomeToast] = useState<string | null>(null);

  useEffect(() => {
    if (getSavedPersonaMode() === "pro") {
      router.replace("/pro");
      return;
    }
    if (typeof window === "undefined") return;
    const seen = window.localStorage.getItem(WELCOME_SEEN_STORAGE_KEY);
    if (!seen) setShowWelcome(true);
    const dismissed = window.localStorage.getItem(QUICK_GUIDE_DISMISSED_KEY);
    setGuideDismissed(dismissed === "1");
  }, [router]);

  const showHomeToast = (msg: string) => {
    setHomeToast(msg);
    window.setTimeout(() => setHomeToast(null), 2800);
  };

  const closeWelcome = () => {
    setShowWelcome(false);
    if (typeof window !== "undefined") window.localStorage.setItem(WELCOME_SEEN_STORAGE_KEY, "1");
  };

  const dismissGuide = () => {
    setGuideDismissed(true);
    if (typeof window !== "undefined") window.localStorage.setItem(QUICK_GUIDE_DISMISSED_KEY, "1");
  };

  const todayTodos = useMemo(() => todos.filter((t) => t.dueDate === todayISO), [todos, todayISO]);
  const completedTodayTodosCount = useMemo(
    () => todayTodos.filter((t) => t.completed).length,
    [todayTodos]
  );

  const todaySlots = useMemo(() => timetablesByDate[todayISO] || {}, [timetablesByDate, todayISO]);
  const { planMatchPct, plannedBlocksCount } = useMemo(
    () => computeTodayPlanMatch(todaySlots),
    [todaySlots]
  );
  const harvestedCellsCount = useMemo(
    () => dailyField.cells.filter(isCellHarvested).length,
    [dailyField.cells]
  );
  const currentPlan = useMemo(() => findCurrentOrUpcomingSlotPlan(todaySlots), [todaySlots]);
  const recentReview = useMemo(
    () => findRecentStudyShortcut({ studySessions, subjects, todayISO }),
    [studySessions, subjects, todayISO]
  );
  const todayTodosBySubject = useMemo(
    () => groupTodosBySubject(todayTodos, subjects),
    [todayTodos, subjects]
  );

  const subjectSecondsMap = useMemo(
    () => getSubjectSecondsForDate(studySessions, subjects, todayISO),
    [studySessions, subjects, todayISO]
  );
  const topicSecondsMap = useMemo(
    () => getTopicSecondsForDate(studySessions, todayISO),
    [studySessions, todayISO]
  );
  const { subjectRoundMap, topicRoundMap, totalReviewRounds } = useMemo(
    () => computeRoundCountsBySubjectAndTopic({ subjects, matrixLogs, roundsByTopic }),
    [matrixLogs, roundsByTopic, subjects]
  );
  const forgettingSummary = useMemo(
    () => computeForgettingCurveReminders({ todayISO, subjects, matrixLogs, maxItems: 8 }),
    [todayISO, subjects, matrixLogs]
  );
  const subjectMemoryHealthMap = useMemo(
    () => computeSubjectMemoryHealthMap(forgettingSummary.urgentItems),
    [forgettingSummary.urgentItems]
  );

  const subjectRows = useMemo<HomeSubjectRow[]>(() => {
    return subjects.map((subj, idx) => {
      const color = getMutedSubjectColor(subj.title, subj.color, idx);
      const baseSec = subjectSecondsMap.get(subj.id) ?? 0;
      const isRunningThis = quickTimer.active && quickTimer.subjectId === subj.id;
      const rounds = subjectRoundMap.get(subj.id) ?? 0;
      const trackedHealth = subjectMemoryHealthMap.get(subj.id);
      return {
        id: subj.id, title: subj.title, shortTitle: subj.shortTitle || subj.title, color,
        liveSeconds: baseSec + (isRunningThis ? quickTimer.elapsedSeconds : 0),
        isRunning: isRunningThis, dayTodos: todayTodosBySubject.get(subj.id) || [],
        units: subj.units, topics: subj.units.flatMap((u) => u.topics), completedRounds: rounds,
        memoryHealthPct: trackedHealth ?? (rounds > 0 ? 92 : null),
      };
    });
  }, [subjects, subjectSecondsMap, quickTimer, todayTodosBySubject, subjectRoundMap, subjectMemoryHealthMap]);

  const totalTodaySeconds = useMemo(
    () => getStudySecondsForDate(studySessions, todayISO) + (quickTimer.active ? quickTimer.elapsedSeconds : 0),
    [studySessions, todayISO, quickTimer.active, quickTimer.elapsedSeconds]
  );
  const goalPct = useMemo(
    () => Math.min(100, Math.round((totalTodaySeconds / Math.max(60, dailyGoalMinutes * 60)) * 100)),
    [totalTodaySeconds, dailyGoalMinutes]
  );

  const activeGroup = useMemo(
    () => joinedRooms.find((r) => r.id === activeRoomId) || joinedRooms[0] || rooms[0] || null,
    [joinedRooms, rooms, activeRoomId]
  );
  const groupStudyingCount = useMemo(() => {
    if (!activeGroup) return 0;
    const active = activeGroup.members.filter((m) => m.isStudying).length;
    return activeGroup.onlineCountOverride && active > 0 ? activeGroup.onlineCountOverride : active;
  }, [activeGroup]);

  const triggerNextGardenHarvest = (exceededGoal = false) => {
    const nextIdx = dailyField.cells.findIndex((c) => c.status === "PLANTED" || c.status === "WILTING");
    if (nextIdx !== -1) void harvestCell(nextIdx, { exceededGoal });
  };

  const handleToggleTodoWithGarden = (todo: StudyTodoItem) => {
    const wasCompleted = todo.completed;
    toggleTodo(todo.id);
    if (!wasCompleted) triggerNextGardenHarvest(false);
  };

  const handleQuickRoundHarvest = (topicId: string, isWeed = false) => {
    cycleTopicRound(topicId, (topicRoundMap.get(topicId) ?? 0) + 1, todayISO);
    triggerNextGardenHarvest(isWeed);
  };

  const handleStartSubject = (row: HomeSubjectRow) => {
    if (quickTimer.active && quickTimer.subjectId === row.id && !quickTimer.topicId) {
      openTimerOverlay();
      return;
    }
    const nextTodo = row.dayTodos.find((t) => !t.completed);
    startQuickTimer({
      id: nextTodo?.id || row.id, subjectId: row.id, subjectTitle: row.shortTitle,
      subjectColor: nextTodo?.subjectColor || row.color, topicId: nextTodo?.topicId,
      todoId: nextTodo?.id, title: nextTodo ? nextTodo.title : `${row.shortTitle} 집중 학습`,
    });
  };

  const handleStartTopic = (row: HomeSubjectRow, topic: StudyTopicNode, topicIdx: number) => {
    if (quickTimer.active && quickTimer.topicId === topic.id) { openTimerOverlay(); return; }
    startQuickTimer({
      id: topic.id, subjectId: row.id, subjectTitle: row.shortTitle,
      subjectColor: getMutedTopicColor(topic.color, topicIdx), topicId: topic.id,
      title: `${topic.topicNo ? `${topic.topicNo}. ` : ""}${topic.title}`,
    });
  };

  const handleStartTodo = (row: HomeSubjectRow, todo: StudyTodoItem) => {
    if (quickTimer.active && quickTimer.todoId === todo.id) { openTimerOverlay(); return; }
    startQuickTimer({
      id: todo.id, subjectId: row.id, subjectTitle: row.shortTitle,
      subjectColor: todo.subjectColor || row.color, topicId: todo.topicId,
      todoId: todo.id, title: todo.title,
    });
  };

  const handleStartCurrentPlan = (plan: CurrentSlotPlanInfo) => {
    const matched = subjects.find(
      (s) => s.shortTitle === plan.label || s.title === plan.label ||
        (plan.topicId && s.units.some((u) => u.topics.some((t) => t.id === plan.topicId)))
    );
    startQuickTimer({
      id: plan.topicId || plan.slotKey, subjectId: matched?.id || subjects[0]?.id,
      subjectTitle: matched?.shortTitle || plan.label, subjectColor: plan.color,
      topicId: plan.topicId, title: plan.label,
    });
  };

  const handleAutoSeedTodayPlan = () => {
    const firstSubj = subjects[0];
    if (!firstSubj) return;
    const sampleTopics = firstSubj.units.flatMap((u) => u.topics).slice(0, 2);
    const color = getMutedSubjectColor(firstSubj.title, firstSubj.color, 0);
    const subjTitle = firstSubj.shortTitle || firstSubj.title;
    const createdTodos: StudyTodoItem[] = sampleTopics.map((t, i) => {
      const title = `${t.topicNo ? `${t.topicNo}. ` : ""}${t.title}`;
      if (!todayTodos.some((old) => old.title === title)) {
        addTodo({ title, subjectId: firstSubj.id, subjectTitle: subjTitle, subjectColor: color, topicId: t.id, dueDate: todayISO });
      }
      return { id: `seed-now-${i}`, title, subjectId: firstSubj.id, subjectTitle: subjTitle, subjectColor: color, topicId: t.id, dueDate: todayISO, completed: false };
    });
    const res = autoScheduleTodosToTimeline({ daySlots: todaySlots, todos: createdTodos, subjects });
    if (res.placedBlocksCount > 0) setTimetableSlots(todayISO, () => res.nextSlots);
    closeWelcome();
    showHomeToast(`오늘 할 일 ${createdTodos.length}건과 10분 계획을 자동 세팅했습니다!`);
  };

  const handleQuickAddTodo = () => {
    const clean = quickTodoText.trim();
    if (!clean) return;
    const targetSubj = subjects.find((s) => s.id === quickTodoSubjectId) ?? subjects[0];
    addTodo({
      title: clean, subjectId: targetSubj?.id,
      subjectTitle: targetSubj?.shortTitle || targetSubj?.title || "오늘 공부",
      subjectColor: targetSubj?.color || "#10B981", dueDate: todayISO,
    });
    setQuickTodoText("");
  };

  const firstPendingTodo = todayTodos.find((t) => !t.completed);
  const defaultStartLabel = firstPendingTodo ? firstPendingTodo.title : subjectRows[0]?.shortTitle;
  const handleStartQuickDefault = () => {
    if (firstPendingTodo) {
      const matchedRow = subjectRows.find((r) => r.id === firstPendingTodo.subjectId) || subjectRows[0];
      if (matchedRow) handleStartTodo(matchedRow, firstPendingTodo);
      return;
    }
    if (subjectRows[0]) handleStartSubject(subjectRows[0]);
  };

  const visibleSubjectRows = useMemo(
    () => (filterMode === "today" ? subjectRows.filter((r) => r.dayTodos.length > 0) : subjectRows),
    [filterMode, subjectRows]
  );
  const shouldShowQuickGuide =
    !guideDismissed && !(todayTodos.length > 0 && totalTodaySeconds >= 60);

  return (
    <MobileAppShell>
      <div className="flex-1 flex flex-col">
        <HomeTimerHero
          dateLabel={`${formatKoreanDate(todayISO)} · 05:00 기준`}
          totalTodaySeconds={totalTodaySeconds}
          dailyGoalMinutes={dailyGoalMinutes}
          goalPct={goalPct}
          planMatchPct={planMatchPct}
          plannedBlocksCount={plannedBlocksCount}
          totalReviewRounds={totalReviewRounds}
          completedTodosCount={completedTodayTodosCount}
          totalTodosCount={todayTodos.length}
          overdueWeedsCount={forgettingSummary.overdueCount + forgettingSummary.dueTodayCount}
          treeLevel={activeTree.stage}
          harvestedCells={harvestedCellsCount}
          isQuickTimerActive={quickTimer.active}
          quickTimerColor={quickTimer.subjectColor}
          defaultStartLabel={defaultStartLabel}
          currentPlan={currentPlan}
          recentReview={recentReview}
          onStartCurrentPlan={handleStartCurrentPlan}
          onStartQuickDefault={defaultStartLabel ? handleStartQuickDefault : undefined}
          onQuickRoundFromRecent={(topicId) => handleQuickRoundHarvest(topicId, false)}
          onOpenWelcomeGuide={() => setShowWelcome(true)}
          onOpenTimerOverlay={openTimerOverlay}
          onJumpToWeedTab={() => setFilterMode("weeds")}
        />

        {shouldShowQuickGuide && (
          <QuickStartGuideCard
            hasCustomOrActiveBook={subjects.length > 0}
            hasTodayPlanOrBlocks={todayTodos.length > 0 || plannedBlocksCount > 0}
            hasStudyTimeToday={totalTodaySeconds >= 60}
            onAutoSeedTodayPlan={handleAutoSeedTodayPlan}
            onStartQuickStudy={handleStartQuickDefault}
            onOpenWelcome={() => setShowWelcome(true)}
            onDismiss={dismissGuide}
          />
        )}

        {(homeToast || lastNotice) && (
          <div className="mx-4 mt-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 flex items-center justify-between gap-2 text-xs">
            <span className="text-[var(--hp-success)] font-medium truncate">
              {homeToast || lastNotice?.message}
            </span>
            <button
              type="button"
              onClick={() => { setHomeToast(null); clearNotice(); }}
              className="text-[var(--hp-text-3)] shrink-0"
            >
              닫기
            </button>
          </div>
        )}

        <section className="px-4 pt-3.5 pb-4 flex-1">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--hp-surface)] border border-[var(--hp-border)]">
              {[
                { id: "all" as const, label: "전체 과목" },
                { id: "today" as const, label: `오늘 ${todayTodos.length}` },
                { id: "weeds" as const, label: `망각 ${forgettingSummary.urgentItems.length}` },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => { setFilterMode(tab.id); setIsEditMode(false); }}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                    filterMode === tab.id && !isEditMode
                      ? tab.id === "weeds"
                        ? "bg-orange-500 text-white"
                        : "bg-[var(--hp-accent)] text-[var(--hp-accent-fg)]"
                      : "text-[var(--hp-text-2)] hover:text-[var(--hp-text)]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setIsEditMode((v) => !v)}
              className={`h-8 px-2.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 shrink-0 transition ${
                isEditMode
                  ? "bg-sky-500/15 border-sky-500/45 text-[var(--hp-info)]"
                  : "bg-[var(--hp-surface)] border-[var(--hp-border)] text-[var(--hp-text-2)] hover:text-[var(--hp-text)]"
              }`}
              title="과목·단원 이름, 색상, 순서 바로 편집"
            >
              <Pencil className="w-3 h-3" />
              <span>{isEditMode ? "편집중" : "편집"}</span>
            </button>
          </div>

          {!isEditMode && filterMode !== "weeds" && (
            <div className="mb-3 flex items-center gap-1.5 p-1.5 rounded-xl bg-[var(--hp-surface)] border border-[var(--hp-border)]">
              <select
                value={quickTodoSubjectId || subjects[0]?.id || ""}
                onChange={(e) => setQuickTodoSubjectId(e.target.value)}
                className="max-w-[96px] h-8 bg-[var(--hp-bg)] border border-[var(--hp-border)] rounded-lg px-2 text-xs font-medium truncate"
                aria-label="과목 선택"
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>{s.shortTitle || s.title}</option>
                ))}
              </select>
              <input
                type="text"
                value={quickTodoText}
                onChange={(e) => setQuickTodoText(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); handleQuickAddTodo(); } }}
                placeholder="오늘 공부할 계획 한 줄 추가..."
                className="flex-1 min-w-0 bg-transparent px-2 py-1 text-xs outline-none placeholder:text-[var(--hp-text-3)]"
              />
              <button
                type="button"
                onClick={handleQuickAddTodo}
                className="h-8 px-3 rounded-lg bg-[var(--hp-accent)] text-[var(--hp-accent-fg)] text-xs font-bold shrink-0 transition"
              >
                추가
              </button>
            </div>
          )}

          {isEditMode ? (
            <HomeQuickEditSubjectsList
              subjects={subjects}
              onRenameSubject={(id, title) => {
                updateSubjectCustomization(id, { title, shortTitle: title.slice(0, 6) });
                showHomeToast("과목 이름이 저장되었습니다.");
              }}
              onRecolorSubject={(id, color) => updateSubjectCustomization(id, { color })}
              onArchiveSubject={(id) => {
                archiveSubject(id);
                showHomeToast("과목을 숨겼습니다. (전체 교재·복원에서 언제든 복원)");
              }}
              onAddTopic={(unitId, title) => {
                addCustomTopic(unitId, title, title.slice(0, 6), 30);
                showHomeToast(`"${title}" 단원이 추가되었습니다.`);
              }}
              onRenameTopic={(topicId, title) => {
                updateTopicCustomization(topicId, { title });
                showHomeToast("단원 이름이 저장되었습니다.");
              }}
              onReorderTopics={reorderSubjectTopics}
              onSortSubjectByPage={(id) => { sortSubjectUnitsByPage(id); showHomeToast("페이지 순서대로 정렬했습니다."); }}
              onHideTopic={(topicId) => { hideTopic(topicId); showHomeToast("단원을 숨겼습니다."); }}
              onDoneEditing={() => setIsEditMode(false)}
            />
          ) : filterMode === "weeds" ? (
            <HomeWeedsList
              urgentItems={forgettingSummary.urgentItems}
              onQuickRoundHarvest={handleQuickRoundHarvest}
            />
          ) : (
            <HomeSubjectsList
              rows={visibleSubjectRows}
              expandedSubjectId={expandedSubjectId}
              studySessions={studySessions}
              topicSecondsMap={topicSecondsMap}
              topicRoundMap={topicRoundMap}
              quickTimer={quickTimer}
              onToggleExpand={(id) => setExpandedSubjectId(expandedSubjectId === id ? null : id)}
              onStartSubject={handleStartSubject}
              onStartTodo={handleStartTodo}
              onStartTopic={handleStartTopic}
              onToggleTodo={handleToggleTodoWithGarden}
              onDeleteTodo={(id) => { deleteTodo(id); showHomeToast("오늘 할 일을 삭제했습니다."); }}
              onQuickRoundHarvest={handleQuickRoundHarvest}
              onDecrementRound={(id) => { decrementTopicRound(id); showHomeToast("회독 기록 1회를 취소했습니다."); }}
              onExpandTopicSubItems={(id) => { const cnt = expandTopicSubItems(id); if (cnt > 0) showHomeToast(`하위 소단원 ${cnt}개로 펼쳤습니다!`); }}
            />
          )}
        </section>

        {activeGroup && (
          <section className="px-4 pb-4">
            <div className="p-3.5 rounded-xl bg-[var(--hp-surface)] border border-[var(--hp-border)] flex items-center justify-between gap-3">
              <Link href="/study-room" className="flex items-center gap-2.5 min-w-0 flex-1 text-left">
                <Users className="w-4 h-4 stroke-[1.5] text-[var(--hp-warn)] shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[var(--hp-text)] truncate">
                    {activeGroup.title} · 실시간 스터디룸
                  </div>
                  <div className="text-[11px] text-[var(--hp-text-2)] mt-0.5 hp-tabular">
                    현재 {groupStudyingCount}명 함께 집중 중 · 순공 랭킹 서재 입장
                  </div>
                </div>
              </Link>
              <Link
                href="/study/more?tab=group"
                className="p-1.5 rounded-lg hover:bg-[var(--hp-surface-2)] text-[var(--hp-text-3)] hover:text-[var(--hp-text)] transition shrink-0"
                aria-label="스터디 그룹 관리"
              >
                <ChevronRight className="w-4 h-4 stroke-[1.5]" />
              </Link>
            </div>
          </section>
        )}

        <FirstVisitWelcomeModal
          open={showWelcome}
          onClose={closeWelcome}
          onStartWithTocScan={() => {
            closeWelcome();
            router.push("/study/planner?openToc=1");
          }}
          onStartWithPresetDemo={handleAutoSeedTodayPlan}
          onStartTimerNow={() => {
            closeWelcome();
            handleStartQuickDefault();
          }}
        />
      </div>
    </MobileAppShell>
  );
}
