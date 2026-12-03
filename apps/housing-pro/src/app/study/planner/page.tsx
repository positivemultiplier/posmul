"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { MobileAppShell } from "@/components/mobile/mobile-app-shell";
import { CollapsibleTodosDrawer } from "@/components/study/planner/CollapsibleTodosDrawer";
import { useStudyCurriculum } from "@/lib/study-curriculum-store";
import { useProGarden } from "@/lib/pro-garden-store";
import { useGlobalUx } from "@/components/mobile/global-ux-provider";
import {
  addDaysISO,
  getTimetableSlotActual,
  getTimetableSlotPlan,
  type StudyTodoItem,
} from "@/data/study-textbooks";
import { getStudySecondsForDate } from "@/lib/study-metrics";
import { computeForgettingCurveReminders } from "@/lib/forgetting-curve";
import { getMutedSubjectColor } from "@/lib/study-theme";
import { DailyTodoSection } from "@/components/study/planner/DailyTodoSection";
import { TenMinuteTimeline } from "@/components/study/planner/TenMinuteTimeline";
import { RoundRoadmapSection } from "@/components/study/planner/RoundRoadmapSection";
import { PlannerStrategyHud } from "@/components/study/planner/PlannerStrategyHud";
import { CurriculumAddModal } from "@/components/study/curriculum-add-modal";
import { TocScanWizardModal } from "@/components/study/TocScanWizardModal";
import {
  autoScheduleTodosToTimeline,
  findTodoScheduledTimeMap,
  type CurrentSlotPlanInfo,
} from "@/domain/planner/auto-schedule-timeline";

type PlannerViewTab = "daily" | "rounds";

const WEEKDAY_LABELS = ["일", "월", "화", "수", "목", "금", "토"] as const;

function getWeekDates(anchorISO: string): Array<{ iso: string; dayNum: number; weekday: string }> {
  const [y, m, d] = anchorISO.split("-").map(Number);
  const dt = new Date(y || 2026, (m || 1) - 1, d || 1);
  const day = dt.getDay();
  const diffToMon = day === 0 ? -6 : 1 - day;
  const mondayISO = addDaysISO(anchorISO, diffToMon);

  return Array.from({ length: 7 }, (_, i) => {
    const iso = addDaysISO(mondayISO, i);
    const [yy, mm, dd] = iso.split("-").map(Number);
    const cur = new Date(yy || 2026, (mm || 1) - 1, dd || 1);
    return {
      iso,
      dayNum: dd || 1,
      weekday: WEEKDAY_LABELS[cur.getDay()],
    };
  });
}

export default function StudyPlannerPage() {
  const {
    todayISO, subjects, catalog, activeBookIds, categories, todos, studySessions,
    matrixLogs, roundsByTopic, chapterTotals, timetablesByDate, toggleBookActive,
    addCustomBook, addCustomSubject, addCustomTopicsBulk, replaceCustomBookStructure,
    addTodo, toggleTodo, updateTodo, deleteTodo, setTimetableSlots, cycleTopicRound,
    expandTopicSubItems, sortSubjectUnitsByPage,
  } = useStudyCurriculum();
  const { dailyField, harvestCell, syncFieldFromStudyPlan } = useProGarden();
  const { startQuickTimer } = useGlobalUx();

  const [selectedDateISO, setSelectedDateISO] = useState<string>(todayISO);
  const [activeTab, setActiveTab] = useState<PlannerViewTab>("daily");
  const [isTocScanOpen, setIsTocScanOpen] = useState(false);
  const [isLibraryModalOpen, setIsLibraryModalOpen] = useState(false);
  const [plannerToast, setPlannerToast] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("openToc") === "1") {
      setIsTocScanOpen(true);
    }
    if (params.get("tab") === "rounds") {
      setActiveTab("rounds");
    }
  }, []);

  const weekDates = useMemo(() => getWeekDates(selectedDateISO), [selectedDateISO]);
  const yesterdayISO = useMemo(() => addDaysISO(selectedDateISO, -1), [selectedDateISO]);
  const daySlots = useMemo(
    () => timetablesByDate[selectedDateISO] || {},
    [timetablesByDate, selectedDateISO]
  );

  const selectedDayStudySeconds = useMemo(
    () => getStudySecondsForDate(studySessions, selectedDateISO),
    [studySessions, selectedDateISO]
  );

  const { plannedBlocksCount, matchedBlocksCount, planMatchPct } = useMemo(() => {
    let planned = 0;
    let matched = 0;
    for (const slot of Object.values(daySlots)) {
      if (!getTimetableSlotPlan(slot)) continue;
      planned += 1;
      if (getTimetableSlotActual(slot)) matched += 1;
    }
    return {
      plannedBlocksCount: planned,
      matchedBlocksCount: matched,
      planMatchPct: planned > 0 ? Math.round((matched / planned) * 100) : null,
    };
  }, [daySlots]);

  const selectedDayTodos = useMemo(
    () => todos.filter((t) => t.dueDate === selectedDateISO),
    [todos, selectedDateISO]
  );
  const scheduledTimeByTodoId = useMemo(
    () => findTodoScheduledTimeMap(daySlots, selectedDayTodos),
    [daySlots, selectedDayTodos]
  );
  const completedTodosCount = useMemo(
    () => selectedDayTodos.filter((t) => t.completed).length,
    [selectedDayTodos]
  );
  const yesterdayPendingTodos = useMemo(
    () => todos.filter((t) => t.dueDate === yesterdayISO && !t.completed),
    [todos, yesterdayISO]
  );

  const totalTopicCount = useMemo(
    () => subjects.reduce((sum, s) => sum + s.units.reduce((uSum, u) => uSum + u.topics.length, 0), 0),
    [subjects]
  );

  // 주간 7일 날짜별 실행 밀도 히트맵 계산
  const weekDensityMap = useMemo(() => {
    const map = new Map<string, { total: number; done: number }>();
    for (const d of weekDates) {
      const list = todos.filter((t) => t.dueDate === d.iso);
      map.set(d.iso, {
        total: list.length,
        done: list.filter((t) => t.completed).length,
      });
    }
    return map;
  }, [todos, weekDates]);

  // 에빙하우스 망각곡선 경보 계산 (실제 회독 roundsByTopic 단일 진실 원천)
  const forgetting = useMemo(
    () =>
      computeForgettingCurveReminders({
        todayISO,
        subjects,
        roundsByTopic,
        matrixLogs,
        maxItems: 5,
      }),
    [matrixLogs, roundsByTopic, subjects, todayISO]
  );

  const monthLabel = useMemo(() => {
    const [y, m] = selectedDateISO.split("-");
    return `${y}년 ${Number(m)}월`;
  }, [selectedDateISO]);

  const showNotice = (msg: string) => {
    setPlannerToast(msg);
    window.setTimeout(() => setPlannerToast(null), 2800);
  };

  const handleToggleTodoWithGarden = (todoId: string) => {
    const target = todos.find((t) => t.id === todoId);
    toggleTodo(todoId);
    if (target && !target.completed) {
      const nextIdx = dailyField.cells.findIndex(
        (c) => c.status === "PLANTED" || c.status === "WILTING"
      );
      if (nextIdx !== -1) {
        void harvestCell(nextIdx);
      }
      showNotice(`"${target.title}" 완료 기록됨`);
    }
  };

  const handleCycleRoundWithGarden = (topicId: string, roundNo: number, dateISO: string) => {
    cycleTopicRound(topicId, roundNo, dateISO);
    const nextIdx = dailyField.cells.findIndex(
      (c) => c.status === "PLANTED" || c.status === "WILTING"
    );
    if (nextIdx !== -1) {
      void harvestCell(nextIdx);
    }
  };

  const handleAutoScheduleWeeds = () => {
    const topWeeds = forgetting.urgentItems.slice(0, 3);
    if (topWeeds.length === 0) {
      showNotice("현재 시급한 에빙하우스 망각 복습 단원이 없습니다.");
      return;
    }
    for (const item of topWeeds) {
      const title = `[망각복습 ${item.retentionPct}%] ${item.topic.title}`;
      const alreadyExists = selectedDayTodos.some((t) => t.title === title);
      if (!alreadyExists) {
        addTodo({
          title,
          subjectId: item.subject.id,
          subjectTitle: item.subject.shortTitle || item.subject.title,
          subjectColor: getMutedSubjectColor(item.subject.title, item.subject.color),
          topicId: item.topicId,
          dueDate: selectedDateISO,
        });
      }
    }
    syncFieldFromStudyPlan(
      topWeeds.map((w) => ({
        title: `${w.subject.shortTitle} · ${w.topic.title}`,
        isWeed: true,
        completed: false,
      }))
    );
    showNotice(`망각 복습 단원 ${topWeeds.length}건을 오늘 플래너에 자동 편성했습니다.`);
  };

  const handleCarryoverYesterday = () => {
    if (yesterdayPendingTodos.length === 0) return;
    let moved = 0;
    for (const old of yesterdayPendingTodos) {
      const exists = selectedDayTodos.some((t) => t.title === old.title);
      if (!exists) {
        addTodo({
          title: old.title,
          subjectId: old.subjectId,
          subjectTitle: old.subjectTitle,
          subjectColor: old.subjectColor,
          topicId: old.topicId,
          dueDate: selectedDateISO,
        });
        moved += 1;
      }
    }
    showNotice(`어제 미완료 계획 ${moved}건을 오늘 일정으로 이월했습니다.`);
  };

  const handleStartTimerForTodo = (todo: StudyTodoItem) => {
    startQuickTimer({
      id: todo.id,
      subjectId: todo.subjectId,
      subjectTitle: todo.subjectTitle,
      subjectColor: getMutedSubjectColor(todo.subjectTitle, todo.subjectColor),
      topicId: todo.topicId,
      todoId: todo.id,
      title: todo.title,
    });
  };

  const handleAutoScheduleAllTodos = () => {
    const res = autoScheduleTodosToTimeline({
      daySlots,
      todos: selectedDayTodos,
      subjects,
    });
    if (res.placedTodosCount === 0) {
      showNotice("배치할 새 미완료 할 일이 없거나 이미 타임라인에 모두 배치되어 있습니다.");
      return;
    }
    setTimetableSlots(selectedDateISO, () => res.nextSlots);
    showNotice(
      `할 일 ${res.placedTodosCount}건(${res.placedBlocksCount * 10}분)을 ${res.firstPlacedTimeLabel}부터 10분 타임라인에 자동 배치했습니다.`
    );
  };

  const handlePlaceSingleTodo = (todo: StudyTodoItem) => {
    const res = autoScheduleTodosToTimeline({
      daySlots,
      todos: [todo],
      subjects,
    });
    if (res.placedTodosCount === 0) {
      showNotice(`"${todo.title}" 항목이 이미 10분 타임라인에 배치되어 있습니다.`);
      return;
    }
    setTimetableSlots(selectedDateISO, () => res.nextSlots);
    showNotice(
      `"${todo.title}"을 ${res.firstPlacedTimeLabel}부터 ${res.placedBlocksCount * 10}분 블록으로 배치했습니다.`
    );
  };

  const handleStartPlanTimer = (plan: CurrentSlotPlanInfo) => {
    const matchedSubj = subjects.find(
      (s) =>
        s.shortTitle === plan.label ||
        s.title === plan.label ||
        (plan.topicId && s.units.some((u) => u.topics.some((t) => t.id === plan.topicId)))
    );
    startQuickTimer({
      id: plan.topicId || plan.slotKey,
      subjectId: matchedSubj?.id || subjects[0]?.id,
      subjectTitle: matchedSubj?.shortTitle || plan.label,
      subjectColor: plan.color,
      topicId: plan.topicId,
      title: plan.label,
    });
  };

  return (
    <MobileAppShell>
      {/* 상단 주간 날짜 히트맵 스트립 + Power J 전략 HUD + 2탭 세그먼트 */}
      <div className="px-4 pt-3 pb-3 border-b border-[var(--hp-border)] space-y-3 bg-[var(--hp-bg)]">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setSelectedDateISO(addDaysISO(selectedDateISO, -7))}
              className="w-7 h-7 rounded-md hover:bg-[var(--hp-surface)] flex items-center justify-center text-[var(--hp-text-2)]"
              aria-label="이전 주"
            >
              <ChevronLeft className="w-4 h-4 stroke-[1.5]" />
            </button>
            <span className="text-xs font-medium hp-tabular px-1">{monthLabel}</span>
            <button
              type="button"
              onClick={() => setSelectedDateISO(addDaysISO(selectedDateISO, 7))}
              className="w-7 h-7 rounded-md hover:bg-[var(--hp-surface)] flex items-center justify-center text-[var(--hp-text-2)]"
              aria-label="다음 주"
            >
              <ChevronRight className="w-4 h-4 stroke-[1.5]" />
            </button>
          </div>

          {selectedDateISO !== todayISO && (
            <button
              type="button"
              onClick={() => setSelectedDateISO(todayISO)}
              className="px-2.5 py-1 rounded-md border border-[var(--hp-border)] text-[11px] text-[var(--hp-text-2)] hover:text-[var(--hp-text)]"
            >
              오늘
            </button>
          )}
        </div>

        {/* 7일 날짜 스트립 + 완료 밀도 히트맵 도트 */}
        <div className="grid grid-cols-7 gap-1">
          {weekDates.map((d) => {
            const isSelected = d.iso === selectedDateISO;
            const isToday = d.iso === todayISO;
            const density = weekDensityMap.get(d.iso);
            const dotClass =
              density && density.done >= 3
                ? "bg-amber-400"
                : density && density.done >= 1
                  ? "bg-emerald-400"
                  : density && density.total > 0
                    ? "bg-[var(--hp-text-3)]"
                    : isToday
                      ? isSelected
                        ? "bg-[var(--hp-accent-fg)]"
                        : "bg-[var(--hp-accent)]"
                      : "bg-transparent";

            return (
              <button
                key={d.iso}
                type="button"
                onClick={() => setSelectedDateISO(d.iso)}
                className={`py-2 rounded-lg flex flex-col items-center gap-0.5 transition ${
                  isSelected
                    ? "bg-[var(--hp-accent)] text-[var(--hp-accent-fg)]"
                    : "hover:bg-[var(--hp-surface)] text-[var(--hp-text-2)]"
                }`}
              >
                <span className="text-[10px] opacity-75">{d.weekday}</span>
                <span className="text-xs font-medium hp-tabular">{d.dayNum}</span>
                <span className={`w-1.5 h-1.5 rounded-full ${dotClass}`} />
              </button>
            );
          })}
        </div>

        {/* Power J 전략 HUD (10분 일치율 · 실행률 · 순공시간 · 망각경보 + 목차 사진 자동구성) */}
        <PlannerStrategyHud
          completedTodosCount={completedTodosCount}
          totalTodosCount={selectedDayTodos.length}
          dayStudySeconds={selectedDayStudySeconds}
          urgentWeedsCount={forgetting.overdueCount + forgetting.dueTodayCount}
          yesterdayPendingCount={yesterdayPendingTodos.length}
          plannedBlocksCount={plannedBlocksCount}
          matchedBlocksCount={matchedBlocksCount}
          planMatchPct={planMatchPct}
          onOpenTocModal={() => setIsTocScanOpen(true)}
          onAutoScheduleWeeds={handleAutoScheduleWeeds}
          onCarryoverYesterday={handleCarryoverYesterday}
        />

        {plannerToast && (
          <div className="rounded-xl bg-emerald-500/12 border border-emerald-400/35 px-3 py-2 text-[11px] text-emerald-400 font-medium">
            {plannerToast}
          </div>
        )}

        {/* 일간 10분 타임라인 | 회독표 2탭 */}
        <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-[var(--hp-surface)] border border-[var(--hp-border)]">
          {[
            { id: "daily" as const, label: "일간 10분 타임라인" },
            { id: "rounds" as const, label: `회독표 (${totalTopicCount}단원)` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`py-1.5 rounded-md text-xs font-semibold transition ${
                activeTab === tab.id
                  ? "bg-[var(--hp-accent)] text-[var(--hp-accent-fg)]"
                  : "text-[var(--hp-text-2)] hover:text-[var(--hp-text)]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* 본문: 10분 타임라인 우선 노출, 오늘 할 일은 필요할 때만 펼치는 초슬림 접힘 바 */}
      <div className="px-4 py-4 space-y-4">
        {activeTab === "daily" ? (
          <>
            <TenMinuteTimeline
              selectedDateISO={selectedDateISO}
              isToday={selectedDateISO === todayISO}
              subjects={subjects}
              daySlots={daySlots}
              yesterdaySlots={timetablesByDate[yesterdayISO]}
              actualStudySeconds={selectedDayStudySeconds}
              onUpdateSlots={setTimetableSlots}
              onStartPlanTimer={handleStartPlanTimer}
            />

            <CollapsibleTodosDrawer
              completedCount={completedTodosCount}
              totalCount={selectedDayTodos.length}
              hasPending={selectedDayTodos.some((t) => !t.completed)}
              onAutoScheduleAll={handleAutoScheduleAllTodos}
            >
              <DailyTodoSection
                selectedDateISO={selectedDateISO}
                yesterdayISO={yesterdayISO}
                subjects={subjects}
                todos={todos}
                studySessions={studySessions}
                onAddTodo={addTodo}
                onToggleTodo={handleToggleTodoWithGarden}
                onUpdateTodo={updateTodo}
                onDeleteTodo={deleteTodo}
                onStartTimerForTodo={handleStartTimerForTodo}
                onPlaceTodoToTimeline={handlePlaceSingleTodo}
                onAutoScheduleAllTodos={handleAutoScheduleAllTodos}
                scheduledTimeByTodoId={scheduledTimeByTodoId}
              />
            </CollapsibleTodosDrawer>
          </>
        ) : (
          <RoundRoadmapSection
            todayISO={todayISO}
            selectedDateISO={selectedDateISO}
            subjects={subjects}
            roundsByTopic={roundsByTopic}
            chapterTotals={chapterTotals}
            onCycleRound={handleCycleRoundWithGarden}
            onAddTopicToToday={(params) =>
              addTodo({
                title: params.title,
                subjectId: params.subjectId,
                subjectTitle: params.subjectTitle,
                subjectColor: params.subjectColor,
                topicId: params.topicId,
                dueDate: selectedDateISO,
              })
            }
            onExpandTopicSubItems={(topicId) => {
              const cnt = expandTopicSubItems(topicId);
              if (cnt > 0) showNotice(`하위 소단원 ${cnt}개로 깔끔하게 펼쳤습니다!`);
            }}
            onSortSubjectByPage={(subjectId) => {
              sortSubjectUnitsByPage(subjectId);
              showNotice("PART와 단원을 책 페이지 순서대로 정렬했습니다.");
            }}
          />
        )}
      </div>

      {/* 원스톱 목차 사진 스캔 · 자동 Depth 구성 마법사 */}
      <TocScanWizardModal
        isOpen={isTocScanOpen}
        onClose={() => setIsTocScanOpen(false)}
        subjects={subjects}
        categories={categories}
        onAddBook={addCustomBook}
        onOpenLibrary={() => {
          setIsTocScanOpen(false);
          setIsLibraryModalOpen(true);
        }}
        onAddFirstTopicsToToday={(items) => {
          for (const it of items) {
            addTodo({
              title: it.title,
              subjectTitle: it.subjectTitle,
              subjectColor: it.subjectColor,
              dueDate: selectedDateISO,
            });
          }
        }}
        onCompleteNotice={(msg) => {
          showNotice(msg);
          setActiveTab("rounds");
        }}
      />

      {/* 기존 교재 라이브러리 검색·가져오기 모달 */}
      <CurriculumAddModal
        isOpen={isLibraryModalOpen}
        initialStep="search"
        onClose={() => setIsLibraryModalOpen(false)}
        catalog={catalog}
        activeBookIds={activeBookIds}
        onToggleBookActive={toggleBookActive}
        subjects={subjects}
        categories={categories}
        onAddBook={addCustomBook}
        onAddSubject={addCustomSubject}
        onAddTopicsBulk={addCustomTopicsBulk}
        onReplaceBookStructure={replaceCustomBookStructure}
      />
    </MobileAppShell>
  );
}
