"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight, Plus, Users } from "lucide-react";
import { MobileAppShell } from "@/components/mobile/mobile-app-shell";
import { HomeTimerHero, type RecentStudyReviewShortcut } from "@/components/study/HomeTimerHero";
import {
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
import {
  getTimetableSlotActual,
  getTimetableSlotPlan,
  type StudyTodoItem,
  type StudyTopicNode,
} from "@/data/study-textbooks";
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

export default function StudyHomeWithCozyGardenPage() {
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
    cycleTopicRound,
  } = useStudyCurriculum();
  const { joinedRooms, rooms, activeRoomId } = useStudyGroupsStore();
  const { activeTree, dailyField, harvestCell, lastNotice, clearNotice } = useProGarden();
  const { dailyGoalMinutes, quickTimer, startQuickTimer, openTimerOverlay } = useGlobalUx();

  const [expandedSubjectId, setExpandedSubjectId] = useState<string | null>(null);
  const [filterMode, setFilterMode] = useState<HomeFilterMode>("all");
  const [quickTodoText, setQuickTodoText] = useState("");
  const [quickTodoSubjectId, setQuickTodoSubjectId] = useState<string>("");

  useEffect(() => {
    if (getSavedPersonaMode() === "pro") {
      router.replace("/pro");
    }
  }, [router]);

  const todayTodos = useMemo(
    () => todos.filter((t) => t.dueDate === todayISO),
    [todos, todayISO]
  );

  const completedTodayTodosCount = useMemo(
    () => todayTodos.filter((t) => t.completed).length,
    [todayTodos]
  );

  const { planMatchPct, plannedBlocksCount } = useMemo(() => {
    const daySlots = timetablesByDate[todayISO] || {};
    let planned = 0;
    let matched = 0;
    for (const slot of Object.values(daySlots)) {
      const plan = getTimetableSlotPlan(slot);
      if (!plan) continue;
      planned += 1;
      if (getTimetableSlotActual(slot)) matched += 1;
    }
    return {
      plannedBlocksCount: planned,
      planMatchPct: planned > 0 ? Math.round((matched / planned) * 100) : null,
    };
  }, [timetablesByDate, todayISO]);

  const harvestedCellsCount = useMemo(
    () => dailyField.cells.filter(isCellHarvested).length,
    [dailyField.cells]
  );

  const currentPlan = useMemo(
    () => findCurrentOrUpcomingSlotPlan(timetablesByDate[todayISO] || {}),
    [timetablesByDate, todayISO]
  );

  const recentReview = useMemo<RecentStudyReviewShortcut | null>(() => {
    const todaySess = studySessions.filter((s) => s.dateISO === todayISO && s.seconds >= 30);
    const latest = todaySess[todaySess.length - 1];
    if (!latest) return null;
    let chapterCode: string | undefined;
    if (latest.topicId) {
      for (const s of subjects) {
        for (const u of s.units) {
          const t = u.topics.find((item) => item.id === latest.topicId);
          if (t?.chapterCode) chapterCode = t.chapterCode;
        }
      }
    }
    return {
      title: latest.title || latest.subjectTitle,
      minutes: Math.max(1, Math.round(latest.seconds / 60)),
      topicId: latest.topicId,
      chapterCode,
    };
  }, [studySessions, subjects, todayISO]);

  const handleStartCurrentPlan = (plan: CurrentSlotPlanInfo) => {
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

  const todayTodosBySubject = useMemo(() => {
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
  }, [todayTodos, subjects]);

  const subjectSecondsMap = useMemo(
    () => getSubjectSecondsForDate(studySessions, subjects, todayISO),
    [studySessions, subjects, todayISO]
  );

  const topicSecondsMap = useMemo(
    () => getTopicSecondsForDate(studySessions, todayISO),
    [studySessions, todayISO]
  );

  const { subjectRoundMap, topicRoundMap, totalReviewRounds } = useMemo(() => {
    const topicToSubject = new Map<string, string>();
    for (const subj of subjects) {
      for (const unit of subj.units) {
        for (const topic of unit.topics) topicToSubject.set(topic.id, subj.id);
      }
    }
    const subjCounts = new Map<string, number>();
    const topCounts = new Map<string, number>();
    let total = 0;

    for (const [key, cell] of Object.entries(matrixLogs)) {
      if (cell.status !== "done" && cell.status !== "partial") continue;
      total += 1;
      const sep = key.indexOf("::");
      if (sep <= 0) continue;
      const topicId = key.slice(0, sep);
      topCounts.set(topicId, (topCounts.get(topicId) ?? 0) + 1);
      const subjId = topicToSubject.get(topicId);
      if (subjId) subjCounts.set(subjId, (subjCounts.get(subjId) ?? 0) + 1);
    }
    for (const [topicId, recs] of Object.entries(roundsByTopic || {})) {
      const doneCount = recs.filter((r) => r.status === "done").length;
      if (doneCount > (topCounts.get(topicId) ?? 0)) {
        const diff = doneCount - (topCounts.get(topicId) ?? 0);
        total += diff;
        topCounts.set(topicId, doneCount);
        const subjId = topicToSubject.get(topicId);
        if (subjId) subjCounts.set(subjId, (subjCounts.get(subjId) ?? 0) + diff);
      }
    }
    return { subjectRoundMap: subjCounts, topicRoundMap: topCounts, totalReviewRounds: total };
  }, [matrixLogs, roundsByTopic, subjects]);

  const forgettingSummary = useMemo(
    () => computeForgettingCurveReminders({ todayISO, subjects, matrixLogs, maxItems: 8 }),
    [todayISO, subjects, matrixLogs]
  );

  const subjectMemoryHealthMap = useMemo(() => {
    const acc = new Map<string, { sum: number; count: number }>();
    for (const item of forgettingSummary.urgentItems) {
      const prev = acc.get(item.subject.id) ?? { sum: 0, count: 0 };
      acc.set(item.subject.id, { sum: prev.sum + item.retentionPct, count: prev.count + 1 });
    }
    const result = new Map<string, number>();
    for (const [subjId, v] of acc.entries()) {
      result.set(subjId, Math.round(v.sum / Math.max(1, v.count)));
    }
    return result;
  }, [forgettingSummary.urgentItems]);

  const subjectRows = useMemo<HomeSubjectRow[]>(() => {
    return subjects.map((subj, idx) => {
      const color = getMutedSubjectColor(subj.title, subj.color, idx);
      const baseSec = subjectSecondsMap.get(subj.id) ?? 0;
      const isRunningThis = quickTimer.active && quickTimer.subjectId === subj.id;
      const rounds = subjectRoundMap.get(subj.id) ?? 0;
      const trackedHealth = subjectMemoryHealthMap.get(subj.id);
      return {
        id: subj.id,
        title: subj.title,
        shortTitle: subj.shortTitle || subj.title,
        color,
        liveSeconds: baseSec + (isRunningThis ? quickTimer.elapsedSeconds : 0),
        isRunning: isRunningThis,
        dayTodos: todayTodosBySubject.get(subj.id) || [],
        topics: subj.units.flatMap((u) => u.topics),
        completedRounds: rounds,
        memoryHealthPct: trackedHealth ?? (rounds > 0 ? 92 : null),
      };
    });
  }, [
    subjects,
    subjectSecondsMap,
    quickTimer,
    todayTodosBySubject,
    subjectRoundMap,
    subjectMemoryHealthMap,
  ]);

  const totalTodaySeconds = useMemo(() => {
    const baseSec = getStudySecondsForDate(studySessions, todayISO);
    return baseSec + (quickTimer.active ? quickTimer.elapsedSeconds : 0);
  }, [studySessions, todayISO, quickTimer.active, quickTimer.elapsedSeconds]);

  const goalPct = useMemo(() => {
    const goalSec = Math.max(60, dailyGoalMinutes * 60);
    return Math.min(100, Math.round((totalTodaySeconds / goalSec) * 100));
  }, [totalTodaySeconds, dailyGoalMinutes]);

  const activeGroup = useMemo(() => {
    const found = joinedRooms.find((r) => r.id === activeRoomId);
    return found || joinedRooms[0] || rooms[0] || null;
  }, [joinedRooms, rooms, activeRoomId]);

  const groupStudyingCount = useMemo(() => {
    if (!activeGroup) return 0;
    const membersActive = activeGroup.members.filter((m) => m.isStudying).length;
    return activeGroup.onlineCountOverride && membersActive > 0
      ? activeGroup.onlineCountOverride
      : membersActive;
  }, [activeGroup]);

  const triggerNextGardenHarvest = (exceededGoal = false) => {
    const nextIdx = dailyField.cells.findIndex(
      (c) => c.status === "PLANTED" || c.status === "WILTING"
    );
    if (nextIdx !== -1) void harvestCell(nextIdx, { exceededGoal });
  };

  const handleToggleTodoWithGarden = (todo: StudyTodoItem) => {
    const wasCompleted = todo.completed;
    toggleTodo(todo.id);
    if (!wasCompleted) triggerNextGardenHarvest(false);
  };

  const handleQuickRoundHarvest = (topicId: string, isWeed = false) => {
    const cur = topicRoundMap.get(topicId) ?? 0;
    cycleTopicRound(topicId, cur + 1, todayISO);
    triggerNextGardenHarvest(isWeed);
  };

  const handleStartSubject = (row: HomeSubjectRow) => {
    if (quickTimer.active && quickTimer.subjectId === row.id && !quickTimer.topicId) {
      openTimerOverlay();
      return;
    }
    const nextPendingTodo = row.dayTodos.find((t) => !t.completed);
    startQuickTimer({
      id: nextPendingTodo?.id || row.id,
      subjectId: row.id,
      subjectTitle: row.shortTitle,
      subjectColor: nextPendingTodo?.subjectColor || row.color,
      topicId: nextPendingTodo?.topicId,
      todoId: nextPendingTodo?.id,
      title: nextPendingTodo ? nextPendingTodo.title : `${row.shortTitle} 집중 학습`,
    });
  };

  const handleStartTopic = (row: HomeSubjectRow, topic: StudyTopicNode, topicIdx: number) => {
    if (quickTimer.active && quickTimer.topicId === topic.id) {
      openTimerOverlay();
      return;
    }
    startQuickTimer({
      id: topic.id, subjectId: row.id, subjectTitle: row.shortTitle,
      subjectColor: getMutedTopicColor(topic.color, topicIdx), topicId: topic.id,
      title: `${topic.topicNo ? `${topic.topicNo}. ` : ""}${topic.title}`,
    });
  };

  const handleStartTodo = (row: HomeSubjectRow, todo: StudyTodoItem) => {
    if (quickTimer.active && quickTimer.todoId === todo.id) {
      openTimerOverlay();
      return;
    }
    startQuickTimer({
      id: todo.id, subjectId: row.id, subjectTitle: row.shortTitle,
      subjectColor: todo.subjectColor || row.color, topicId: todo.topicId,
      todoId: todo.id, title: todo.title,
    });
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
  const defaultStartLabel = firstPendingTodo
    ? firstPendingTodo.title
    : subjectRows[0]?.shortTitle;
  const handleStartQuickDefault = () => {
    if (firstPendingTodo) {
      const matchedRow =
        subjectRows.find((r) => r.id === firstPendingTodo.subjectId) || subjectRows[0];
      if (matchedRow) handleStartTodo(matchedRow, firstPendingTodo);
      return;
    }
    if (subjectRows[0]) handleStartSubject(subjectRows[0]);
  };

  const visibleSubjectRows = useMemo(
    () => (filterMode === "today" ? subjectRows.filter((r) => r.dayTodos.length > 0) : subjectRows),
    [filterMode, subjectRows]
  );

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
          onOpenTimerOverlay={openTimerOverlay}
          onJumpToWeedTab={() => setFilterMode("weeds")}
        />

        {lastNotice && (
          <div className="mx-4 mt-1 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 flex items-center justify-between gap-2 text-[11px]">
            <span className="text-emerald-300 font-medium truncate">{lastNotice.message}</span>
            <button type="button" onClick={clearNotice} className="text-[var(--hp-text-3)] shrink-0">
              닫기
            </button>
          </div>
        )}

        <section className="px-5 pt-3 pb-4 flex-1">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--hp-surface)] border border-[var(--hp-border)]">
              {[
                { id: "all" as const, label: "전체 과목" },
                { id: "today" as const, label: `오늘 ${todayTodos.length}` },
                { id: "weeds" as const, label: `망각 잡초 ${forgettingSummary.urgentItems.length}` },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterMode(tab.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition ${
                    filterMode === tab.id
                      ? tab.id === "weeds"
                        ? "bg-orange-500/90 text-white"
                        : "bg-[var(--hp-accent)] text-[var(--hp-accent-fg)]"
                      : "text-[var(--hp-text-2)] hover:text-[var(--hp-text)]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <Link
              href="/study/planner"
              className="text-[11px] text-[var(--hp-text-2)] hover:text-[var(--hp-text)] flex items-center gap-0.5 shrink-0"
            >
              <Plus className="w-3 h-3 stroke-[1.75]" />
              <span>계획 추가</span>
            </Link>
          </div>

          {/* 원라인 퀵 계획 추가 바 (홈에서 바로 오늘 할 일 등록 -> 즉시 타이머/수확) */}
          {filterMode !== "weeds" && (
            <div className="mb-3 flex items-center gap-1.5 p-1.5 rounded-xl bg-[var(--hp-surface)] border border-[var(--hp-border)]">
              <select
                value={quickTodoSubjectId || subjects[0]?.id || ""}
                onChange={(e) => setQuickTodoSubjectId(e.target.value)}
                className="max-w-[96px] bg-[var(--hp-bg)] border border-[var(--hp-border)] rounded-lg px-2 py-1.5 text-[11px] font-medium truncate"
                aria-label="과목 선택"
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.shortTitle || s.title}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={quickTodoText}
                onChange={(e) => setQuickTodoText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleQuickAddTodo();
                  }
                }}
                placeholder="오늘 공부할 계획 한 줄 추가..."
                className="flex-1 min-w-0 bg-transparent px-2 py-1 text-xs outline-none placeholder:text-[var(--hp-text-3)]"
              />
              <button
                type="button"
                onClick={handleQuickAddTodo}
                className="px-2.5 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-300 text-[11px] font-bold shrink-0 transition"
              >
                추가
              </button>
            </div>
          )}

          {filterMode === "weeds" ? (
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
              onQuickRoundHarvest={handleQuickRoundHarvest}
            />
          )}
        </section>

        {activeGroup && (
          <section className="px-5 pb-4">
            <div className="p-3.5 rounded-xl bg-[var(--hp-surface)] border border-[var(--hp-border)] flex items-center justify-between gap-3">
              <Link href="/study-room" className="flex items-center gap-2.5 min-w-0 flex-1 text-left">
                <Users className="w-4 h-4 stroke-[1.5] text-amber-400 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-medium text-[var(--hp-text)] truncate">
                    {activeGroup.title} · 코지 스터디룸
                  </div>
                  <div className="text-[11px] text-[var(--hp-text-2)] mt-0.5 hp-tabular">
                    현재 {groupStudyingCount}명 함께 집중 중 · 실시간 순공 랭킹 서재 입장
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
      </div>
    </MobileAppShell>
  );
}
