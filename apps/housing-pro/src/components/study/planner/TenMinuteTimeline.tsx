"use client";

import { useMemo, useState } from "react";
import { Copy, Eraser, RotateCcw, SlidersHorizontal, Undo2 } from "lucide-react";
import { TimelineMatchSummaryCard } from "@/components/study/planner/TimelineMatchSummaryCard";
import {
  TimelineBrushPickerModal,
  type TimelineBrushSelection,
} from "@/components/study/planner/TimelineBrushPickerModal";
import { TimelineExcelGrid } from "@/components/study/planner/TimelineExcelGrid";
import {
  findCurrentOrUpcomingSlotPlan,
  getCurrentTenMinuteSlotKey,
  type CurrentSlotPlanInfo,
} from "@/domain/planner/auto-schedule-timeline";
import { formatTimelineBlockLabel } from "@/domain/planner/toc-heading-format";
import {
  STUDY_DAY_RESET_HOUR,
  getHoursFromReset,
  getTimetableSlotActual,
  getTimetableSlotPlan,
  setTimetableSlotLayer,
  type StudySubjectNode,
  type TimetableSlotLog,
} from "@/data/study-textbooks";
import {
  formatCompactMinutes,
  getMutedSubjectColor,
  getMutedTopicColor,
} from "@/lib/study-theme";

interface TenMinuteTimelineProps {
  selectedDateISO: string;
  isToday?: boolean;
  subjects: StudySubjectNode[];
  daySlots: Record<string, TimetableSlotLog>;
  yesterdaySlots?: Record<string, TimetableSlotLog>;
  actualStudySeconds: number;
  onUpdateSlots: (
    dateISO: string,
    updater: (prev: Record<string, TimetableSlotLog>) => Record<string, TimetableSlotLog>
  ) => void;
  onStartPlanTimer?: (plan: CurrentSlotPlanInfo) => void;
}

const SLOTS_PER_HOUR = [0, 1, 2, 3, 4, 5] as const;

export function TenMinuteTimeline({
  selectedDateISO,
  isToday = false,
  subjects,
  daySlots,
  yesterdaySlots,
  actualStudySeconds,
  onUpdateSlots,
  onStartPlanTimer,
}: TenMinuteTimelineProps) {
  const defaultBrush = useMemo<TimelineBrushSelection | null>(() => {
    const firstSubj = subjects[0];
    if (!firstSubj) return null;
    const firstTopic = firstSubj.units.flatMap((u) => u.topics)[0];
    if (firstTopic) {
      return {
        subjectId: firstSubj.id,
        subjectTitle: firstSubj.shortTitle || firstSubj.title,
        topicId: firstTopic.id,
        label: formatTimelineBlockLabel(firstTopic.title),
        color: getMutedTopicColor(firstTopic.color, 0),
      };
    }
    return {
      subjectId: firstSubj.id,
      subjectTitle: firstSubj.shortTitle || firstSubj.title,
      label: firstSubj.shortTitle || firstSubj.title,
      color: getMutedSubjectColor(firstSubj.title, firstSubj.color, 0),
    };
  }, [subjects]);

  const topicLabelById = useMemo(() => {
    const map = new Map<string, string>();
    for (const subj of subjects) {
      for (const unit of subj.units) {
        for (const topic of unit.topics) {
          map.set(topic.id, formatTimelineBlockLabel(topic.title));
        }
      }
    }
    return map;
  }, [subjects]);

  const [selectedBrush, setSelectedBrush] = useState<TimelineBrushSelection | null>(null);
  const [recentBrushes, setRecentBrushes] = useState<TimelineBrushSelection[]>([]);
  const [isEraseMode, setIsEraseMode] = useState(false);
  const [paintMode, setPaintMode] = useState<"range" | 3 | 6>("range");
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [rangeAnchorIdx, setRangeAnchorIdx] = useState<number | null>(null);
  const [showOvernight, setShowOvernight] = useState(false);
  const [previousSlots, setPreviousSlots] = useState<Record<string, TimetableSlotLog> | null>(null);

  const activeBrush = selectedBrush ?? defaultBrush;

  const quickBrushChips = useMemo<TimelineBrushSelection[]>(() => {
    if (recentBrushes.length > 0) return recentBrushes.slice(0, 4);
    const firstSubj = subjects[0];
    if (!firstSubj) return [];
    const topics = firstSubj.units.flatMap((u) => u.topics).slice(0, 4);
    return topics.map((topic, idx) => ({
      subjectId: firstSubj.id,
      subjectTitle: firstSubj.shortTitle || firstSubj.title,
      topicId: topic.id,
      label: formatTimelineBlockLabel(topic.title),
      color: getMutedTopicColor(topic.color, idx),
    }));
  }, [recentBrushes, subjects]);

  const handleSelectBrush = (brush: TimelineBrushSelection) => {
    setSelectedBrush(brush);
    setIsEraseMode(false);
    setRangeAnchorIdx(null);
    setRecentBrushes((prev) => {
      const key = `${brush.subjectId}::${brush.topicId || brush.label}`;
      const filtered = prev.filter((b) => `${b.subjectId}::${b.topicId || b.label}` !== key);
      return [brush, ...filtered].slice(0, 4);
    });
  };

  const nowInfo = isToday ? getCurrentTenMinuteSlotKey() : null;
  const nowSlotKey = nowInfo ? nowInfo.slotKey : null;
  const nowHour = nowInfo ? nowInfo.hour : null;
  const currentPlan = useMemo(
    () => (isToday ? findCurrentOrUpcomingSlotPlan(daySlots) : null),
    [daySlots, isToday]
  );

  const handleClearAllPlans = () => {
    setPreviousSlots({ ...daySlots });
    onUpdateSlots(selectedDateISO, (prev) => {
      const next: Record<string, TimetableSlotLog> = {};
      for (const [key, slot] of Object.entries(prev)) {
        const updated = setTimetableSlotLayer(slot, "plan", null);
        if (updated) next[key] = updated;
      }
      return next;
    });
    setRangeAnchorIdx(null);
  };

  const handleUndo = () => {
    if (!previousSlots) return;
    const snap = previousSlots;
    setPreviousSlots(null);
    onUpdateSlots(selectedDateISO, () => snap);
  };

  const yesterdayPlanCount = useMemo(() => {
    if (!yesterdaySlots) return 0;
    let cnt = 0;
    for (const sl of Object.values(yesterdaySlots)) {
      if (getTimetableSlotPlan(sl)) cnt += 1;
    }
    return cnt;
  }, [yesterdaySlots]);

  const handleCopyYesterdayPlan = () => {
    if (!yesterdaySlots || yesterdayPlanCount === 0) return;
    setPreviousSlots({ ...daySlots });
    onUpdateSlots(selectedDateISO, (prev) => {
      const next = { ...prev };
      for (const [slotKey, ySlot] of Object.entries(yesterdaySlots)) {
        const yPlan = getTimetableSlotPlan(ySlot);
        if (!yPlan) continue;
        const updated = setTimetableSlotLayer(next[slotKey], "plan", { ...yPlan });
        if (updated) next[slotKey] = updated;
      }
      return next;
    });
  };

  const allHours = useMemo(() => getHoursFromReset(STUDY_DAY_RESET_HOUR), []);
  const visibleHours = useMemo(
    () => (showOvernight ? allHours : allHours.filter((h) => h >= 6 && h <= 23)),
    [allHours, showOvernight]
  );

  const orderedSlotKeys = useMemo(() => {
    const keys: string[] = [];
    for (const h of allHours) {
      for (const s of SLOTS_PER_HOUR) keys.push(`${h}-${s}`);
    }
    return keys;
  }, [allHours]);

  const slotIndexMap = useMemo(() => {
    const map = new Map<string, number>();
    orderedSlotKeys.forEach((k, i) => map.set(k, i));
    return map;
  }, [orderedSlotKeys]);

  const {
    planMinutes, actualSlotMinutes, plannedBlocks, matchedBlocks, unplannedActualBlocks, matchPct,
  } = useMemo(() => {
    let planned = 0, actualCount = 0, matched = 0, unplanned = 0;
    for (const slot of Object.values(daySlots)) {
      const hasPlan = Boolean(getTimetableSlotPlan(slot));
      const hasActual = Boolean(getTimetableSlotActual(slot));
      if (hasPlan) planned += 1;
      if (hasActual) actualCount += 1;
      if (hasPlan && hasActual) matched += 1;
      else if (hasActual && !hasPlan) unplanned += 1;
    }
    return {
      planMinutes: planned * 10, actualSlotMinutes: actualCount * 10,
      plannedBlocks: planned, matchedBlocks: matched, unplannedActualBlocks: unplanned,
      matchPct: planned > 0 ? Math.round((matched / planned) * 100) : null,
    };
  }, [daySlots]);

  const paintSlotRange = (fromIdx: number, toIdx: number, isSingleToggle: boolean) => {
    const start = Math.min(fromIdx, toIdx);
    const end = Math.max(fromIdx, toIdx);
    setPreviousSlots({ ...daySlots });

    onUpdateSlots(selectedDateISO, (prev) => {
      const next = { ...prev };
      for (let i = start; i <= end; i += 1) {
        const key = orderedSlotKeys[i];
        if (!key) continue;
        const existing = next[key];

        if (isEraseMode) {
          const updated = setTimetableSlotLayer(existing, "plan", null);
          if (updated) next[key] = updated;
          else delete next[key];
          continue;
        }
        if (!activeBrush) continue;

        const prevPlan = getTimetableSlotPlan(existing);
        if (isSingleToggle && prevPlan && prevPlan.label === activeBrush.label) {
          const updated = setTimetableSlotLayer(existing, "plan", null);
          if (updated) next[key] = updated;
          else delete next[key];
        } else {
          const updated = setTimetableSlotLayer(existing, "plan", {
            color: activeBrush.color,
            label: activeBrush.label,
            ...(activeBrush.topicId ? { topicId: activeBrush.topicId } : {}),
          });
          if (updated) next[key] = updated;
        }
      }
      return next;
    });
  };

  const handleSlotTap = (slotKey: string) => {
    const idx = slotIndexMap.get(slotKey);
    if (idx === undefined) return;
    // 1탭 30분(3칸) / 1시간(6칸) 쾌속 페인트 모드
    if (!isEraseMode && paintMode !== "range") {
      const existingPlan = getTimetableSlotPlan(daySlots[slotKey]);
      if (existingPlan && activeBrush && existingPlan.label === activeBrush.label) {
        paintSlotRange(idx, idx, true);
      } else {
        const endIdx = Math.min(orderedSlotKeys.length - 1, idx + paintMode - 1);
        paintSlotRange(idx, endIdx, false);
      }
      setRangeAnchorIdx(null);
      return;
    }
    if (rangeAnchorIdx === null) {
      paintSlotRange(idx, idx, true);
      setRangeAnchorIdx(idx);
    } else if (rangeAnchorIdx === idx) {
      paintSlotRange(idx, idx, true);
      setRangeAnchorIdx(null);
    } else {
      paintSlotRange(rangeAnchorIdx, idx, false);
      setRangeAnchorIdx(null);
    }
  };

  const resolveDisplayLabel = (raw?: { label: string; topicId?: string } | null): string => {
    if (!raw) return "";
    if (raw.topicId && topicLabelById.has(raw.topicId)) {
      return topicLabelById.get(raw.topicId)!;
    }
    return formatTimelineBlockLabel(raw.label);
  };

  const actualMinutesLabel =
    actualStudySeconds >= 60
      ? formatCompactMinutes(Math.floor(actualStudySeconds / 60))
      : `${actualStudySeconds}s`;

  return (
    <section className="space-y-2.5 select-none">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-xs font-bold text-[var(--hp-text)]">10분 타임라인 · 계획 vs 실제</h2>
          <p className="text-[11px] text-[var(--hp-text-3)] mt-0.5">
            {isEraseMode
              ? "지울 계획 칸을 탭하세요 (실제 순공은 보존)"
              : paintMode === 3
                ? "1탭으로 30분(3칸)씩 빠르게 배치됩니다"
                : paintMode === 6
                  ? "1탭으로 1시간(6칸)씩 빠르게 배치됩니다"
                  : rangeAnchorIdx !== null
                    ? "끝 칸을 탭하면 시작~끝 구간이 한 번에 채워집니다."
                    : "시작 칸 → 끝 칸 2번 탭으로 10분 블록 배치"}
          </p>
        </div>
        <div className="text-right text-[11px] hp-tabular text-[var(--hp-text-2)] shrink-0 flex items-center gap-1.5">
          <div>
            <div className="font-semibold text-[var(--hp-text)]">실제 {actualMinutesLabel}</div>
            <div className="text-[var(--hp-text-3)]">계획 {formatCompactMinutes(planMinutes)}</div>
          </div>
          {previousSlots && (
            <button
              type="button"
              onClick={handleUndo}
              className="w-8 h-8 rounded-lg bg-[var(--hp-surface)] border border-sky-500/40 text-[var(--hp-info)] flex items-center justify-center transition"
              title="방금 타임라인 변경 되돌리기"
              aria-label="방금 변경 되돌리기"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
          )}
          {plannedBlocks > 0 && (
            <button
              type="button"
              onClick={handleClearAllPlans}
              className="w-8 h-8 rounded-lg bg-[var(--hp-surface)] border border-[var(--hp-border)] hover:border-[var(--hp-border-strong)] flex items-center justify-center text-[var(--hp-text-3)] hover:text-[var(--hp-text)] transition"
              title="오늘 계획 블록 전체 비우기 (실제 순공은 보존)"
              aria-label="계획 블록 전체 비우기"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      <TimelineMatchSummaryCard
        matchPct={matchPct}
        matchedBlocks={matchedBlocks}
        plannedBlocks={plannedBlocks}
        unplannedActualBlocks={unplannedActualBlocks}
        actualSlotMinutes={actualSlotMinutes}
        currentPlan={currentPlan}
        onStartPlanTimer={onStartPlanTimer}
      />

      {plannedBlocks === 0 && yesterdayPlanCount > 0 && (
        <button
          type="button"
          onClick={handleCopyYesterdayPlan}
          className="w-full px-3 py-2 rounded-xl bg-sky-500/10 hover:bg-sky-500/18 border border-sky-500/35 text-xs font-semibold text-[var(--hp-info)] flex items-center justify-between gap-2 transition"
        >
          <span className="inline-flex items-center gap-1.5 truncate">
            <Copy className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">
              어제 10분 계획({yesterdayPlanCount * 10}분) 그대로 불러오기
            </span>
          </span>
          <span className="text-[11px] font-bold shrink-0">1탭 복사 →</span>
        </button>
      )}

      {/* 초슬림 브러시 선택 바 (1탭 바텀시트 피커 + 지우개) */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setIsPickerOpen(true)}
          className="flex-1 min-w-0 h-10 px-3 rounded-xl bg-[var(--hp-surface)] border border-[var(--hp-border-strong)] hover:bg-[var(--hp-surface-2)] flex items-center justify-between gap-2 transition"
        >
          <div className="flex items-center gap-2 min-w-0">
            {isEraseMode ? (
              <Eraser className="w-3.5 h-3.5 text-[var(--hp-warn)] shrink-0" />
            ) : (
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: activeBrush?.color || "#4F7CAC" }}
              />
            )}
            <span className="text-xs font-bold text-[var(--hp-text)] truncate">
              {isEraseMode ? "지우개 모드" : activeBrush?.label || "세부 단원 선택"}
            </span>
            {!isEraseMode && activeBrush?.topicId && (
              <span className="text-[10.5px] text-[var(--hp-text-3)] truncate hidden sm:inline">
                · {activeBrush.subjectTitle}
              </span>
            )}
          </div>
          <span className="text-[11px] font-semibold text-[var(--hp-info)] inline-flex items-center gap-1 shrink-0">
            <SlidersHorizontal className="w-3 h-3" />
            <span>변경</span>
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setIsEraseMode((prev) => !prev);
            setRangeAnchorIdx(null);
          }}
          className={`h-10 px-3 rounded-xl text-xs font-semibold flex items-center gap-1 shrink-0 border transition ${
            isEraseMode
              ? "bg-[var(--hp-accent)] text-[var(--hp-accent-fg)] border-transparent"
              : "bg-[var(--hp-surface)] border-[var(--hp-border)] text-[var(--hp-text-2)] hover:text-[var(--hp-text)]"
          }`}
        >
          <Eraser className="w-3.5 h-3.5 stroke-[1.75]" />
          <span>지우개</span>
        </button>

        {rangeAnchorIdx !== null && (
          <button
            type="button"
            onClick={() => setRangeAnchorIdx(null)}
            className="h-10 px-2.5 rounded-xl text-[11px] border border-[var(--hp-border)] text-[var(--hp-text-2)] shrink-0"
          >
            취소
          </button>
        )}
      </div>

      {/* 최근/추천 세부 단원 원탭 퀵칩 + 1탭 30분/1시간 페인트 단위 토글 + NOW 칩 */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
          {quickBrushChips.map((chip) => {
            const selected =
              !isEraseMode &&
              activeBrush?.subjectId === chip.subjectId &&
              (activeBrush?.topicId || activeBrush?.label) === (chip.topicId || chip.label);
            return (
              <button
                key={`${chip.subjectId}-${chip.topicId || chip.label}`}
                type="button"
                onClick={() => handleSelectBrush(chip)}
                className={`px-2 py-1 rounded-lg text-[10.5px] flex items-center gap-1 whitespace-nowrap border transition ${
                  selected
                    ? "bg-[var(--hp-surface-2)] border-[var(--hp-border-strong)] text-[var(--hp-text)] font-semibold"
                    : "bg-[var(--hp-surface)] border-[var(--hp-border)] text-[var(--hp-text-2)] hover:text-[var(--hp-text)]"
                }`}
              >
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: chip.color }}
                />
                <span className="max-w-[82px] truncate">{chip.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {(
            [
              { id: "range", label: "구간" },
              { id: 3, label: "30m" },
              { id: 6, label: "1h" },
            ] as const
          ).map((m) => (
            <button
              key={String(m.id)}
              type="button"
              onClick={() => {
                setPaintMode(m.id);
                setIsEraseMode(false);
                setRangeAnchorIdx(null);
              }}
              className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold hp-tabular border transition ${
                !isEraseMode && paintMode === m.id
                  ? "bg-[var(--hp-brand-soft)] border-[var(--hp-brand-border)] text-[var(--hp-brand)]"
                  : "bg-[var(--hp-surface)] border-[var(--hp-border)] text-[var(--hp-text-3)] hover:text-[var(--hp-text)]"
              }`}
              title={
                m.id === "range"
                  ? "시작→끝 2번 탭 자유 구간"
                  : `원탭으로 ${m.label} 자동 배치`
              }
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      <TimelineExcelGrid
        visibleHours={visibleHours}
        daySlots={daySlots}
        slotIndexMap={slotIndexMap}
        rangeAnchorIdx={rangeAnchorIdx}
        nowHour={nowHour}
        nowSlotKey={nowSlotKey}
        showOvernight={showOvernight}
        resolveDisplayLabel={resolveDisplayLabel}
        onSlotTap={handleSlotTap}
        onToggleOvernight={() => setShowOvernight((prev) => !prev)}
      />

      <div className="flex items-center justify-end gap-3 text-[11px] text-[var(--hp-text-3)] flex-wrap">
        <span className="flex items-center gap-1.5"><span className="w-3 h-2 rounded-[2px] bg-[#4F7CAC] ring-1 ring-emerald-400/80" />계획 일치</span>
        <span className="flex items-center gap-1.5"><span className="w-3 h-2 rounded-[2px] bg-[#4F7CAC]" />실제 순공</span>
        <span className="flex items-center gap-1.5"><span className="w-3 h-2 rounded-[2px] bg-[#4F7CAC]/25 border border-[#4F7CAC]/70" />계획 블록</span>
      </div>

      <TimelineBrushPickerModal
        isOpen={isPickerOpen}
        subjects={subjects}
        currentBrush={activeBrush}
        onSelect={handleSelectBrush}
        onClose={() => setIsPickerOpen(false)}
      />
    </section>
  );
}
