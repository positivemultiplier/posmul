"use client";

import { useMemo, useState } from "react";
import { ChevronDown, ChevronUp, Eraser, RotateCcw, Undo2 } from "lucide-react";
import { TimelineMatchSummaryCard } from "@/components/study/planner/TimelineMatchSummaryCard";
import {
  findCurrentOrUpcomingSlotPlan,
  getCurrentTenMinuteSlotKey,
  type CurrentSlotPlanInfo,
} from "@/domain/planner/auto-schedule-timeline";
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
  actualStudySeconds: number;
  onUpdateSlots: (
    dateISO: string,
    updater: (prev: Record<string, TimetableSlotLog>) => Record<string, TimetableSlotLog>
  ) => void;
  onStartPlanTimer?: (plan: CurrentSlotPlanInfo) => void;
}

const SLOTS_PER_HOUR = [0, 1, 2, 3, 4, 5] as const;

export function TenMinuteTimeline({
  selectedDateISO, isToday = false, subjects, daySlots, actualStudySeconds,
  onUpdateSlots, onStartPlanTimer,
}: TenMinuteTimelineProps) {
  const [brushIndex, setBrushIndex] = useState<number | "erase">(0);
  const [selectedTopicId, setSelectedTopicId] = useState<string>("");
  const [rangeAnchorIdx, setRangeAnchorIdx] = useState<number | null>(null);
  const [showOvernight, setShowOvernight] = useState(false);
  const [previousSlots, setPreviousSlots] = useState<Record<string, TimetableSlotLog> | null>(null);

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

  const allHours = useMemo(() => getHoursFromReset(STUDY_DAY_RESET_HOUR), []);
  const visibleHours = useMemo(() => {
    if (showOvernight) return allHours;
    return allHours.filter((h) => h >= 6 && h <= 23);
  }, [allHours, showOvernight]);

  const orderedSlotKeys = useMemo(() => {
    const keys: string[] = [];
    for (const h of allHours) {
      for (const s of SLOTS_PER_HOUR) {
        keys.push(`${h}-${s}`);
      }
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

  const activeSubject =
    brushIndex === "erase" ? null : subjects[brushIndex] || subjects[0] || null;
  const activeTopics = useMemo(
    () => (activeSubject ? activeSubject.units.flatMap((u) => u.topics) : []),
    [activeSubject]
  );
  const activeTopicIdx = activeTopics.findIndex((t) => t.id === selectedTopicId);
  const activeTopic = activeTopicIdx >= 0 ? activeTopics[activeTopicIdx] : null;
  const activeBrushColor =
    brushIndex === "erase"
      ? null
      : activeTopic
        ? getMutedTopicColor(activeTopic.color, activeTopicIdx)
        : activeSubject
          ? getMutedSubjectColor(activeSubject.title, activeSubject.color, Number(brushIndex))
          : null;
  const activeBrushLabel =
    brushIndex === "erase"
      ? "지우개 (탭한 계획 칸 삭제)"
      : activeTopic
        ? `${activeSubject?.shortTitle || ""} · ${activeTopic.title}`
        : activeSubject?.shortTitle || activeSubject?.title || "과목";

  const paintSlotRange = (fromIdx: number, toIdx: number, isSingleToggle: boolean) => {
    const start = Math.min(fromIdx, toIdx);
    const end = Math.max(fromIdx, toIdx);
    setPreviousSlots({ ...daySlots });

    onUpdateSlots(selectedDateISO, (prev) => {
      const next = { ...prev };
      const subj = brushIndex === "erase" ? null : subjects[brushIndex] || subjects[0];
      const paintColor = activeTopic
        ? getMutedTopicColor(activeTopic.color, activeTopicIdx)
        : subj
          ? getMutedSubjectColor(subj.title, subj.color, Number(brushIndex))
          : "";
      const paintLabel = activeTopic
        ? activeTopic.title
        : subj
          ? subj.shortTitle || subj.title
          : "";

      for (let i = start; i <= end; i += 1) {
        const key = orderedSlotKeys[i];
        if (!key) continue;
        const existing = next[key];

        if (brushIndex === "erase") {
          const updated = setTimetableSlotLayer(existing, "plan", null);
          if (updated) next[key] = updated;
          else delete next[key];
          continue;
        }

        const prevPlan = getTimetableSlotPlan(existing);
        if (isSingleToggle && prevPlan && prevPlan.label === paintLabel) {
          const updated = setTimetableSlotLayer(existing, "plan", null);
          if (updated) next[key] = updated;
          else delete next[key];
        } else if (subj) {
          const updated = setTimetableSlotLayer(existing, "plan", {
            color: paintColor,
            label: paintLabel,
            ...(activeTopic ? { topicId: activeTopic.id } : {}),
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

  const actualMinutesLabel =
    actualStudySeconds >= 60
      ? formatCompactMinutes(Math.floor(actualStudySeconds / 60))
      : `${actualStudySeconds}s`;

  return (
    <section className="space-y-3 select-none">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-xs font-semibold text-[var(--hp-text)]">10분 타임라인 · 계획 vs 실제</h2>
          <p className="text-[11px] text-[var(--hp-text-3)] mt-0.5">
            {rangeAnchorIdx !== null
              ? "끝 칸을 탭하면 시작~끝 구간이 한 번에 채워집니다."
              : "과목·단원 브러시 선택 후 시작 칸 → 끝 칸 2번 탭"}
          </p>
        </div>
        <div className="text-right text-[11.5px] hp-tabular text-[var(--hp-text-2)] shrink-0 flex items-center gap-2">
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

      {/* 1줄: 과목 브러시 팔레트 (활성 과목 전체 동적 표시) */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {subjects.map((subj, idx) => {
          const color = getMutedSubjectColor(subj.title, subj.color, idx);
          const selected = brushIndex === idx;
          return (
            <button
              key={subj.id}
              type="button"
              onClick={() => {
                setBrushIndex(idx);
                setSelectedTopicId("");
                setRangeAnchorIdx(null);
              }}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] flex items-center gap-1.5 whitespace-nowrap border transition ${
                selected
                  ? "bg-[var(--hp-surface-2)] border-[var(--hp-border-strong)] text-[var(--hp-text)] font-medium"
                  : "bg-[var(--hp-surface)] border-[var(--hp-border)] text-[var(--hp-text-2)]"
              }`}
            >
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: color }}
              />
              <span>{subj.shortTitle || subj.title}</span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => {
            setBrushIndex("erase");
            setSelectedTopicId("");
            setRangeAnchorIdx(null);
          }}
          className={`px-2.5 py-1.5 rounded-lg text-[11px] flex items-center gap-1 whitespace-nowrap border transition ${
            brushIndex === "erase"
              ? "bg-[var(--hp-accent)] text-[var(--hp-accent-fg)] border-transparent font-medium"
              : "bg-[var(--hp-surface)] border-[var(--hp-border)] text-[var(--hp-text-2)]"
          }`}
        >
          <Eraser className="w-3 h-3 stroke-[1.5]" />
          <span>지우개</span>
        </button>

        {rangeAnchorIdx !== null && (
          <button
            type="button"
            onClick={() => setRangeAnchorIdx(null)}
            className="px-2 py-1.5 rounded-lg text-[11px] border border-[var(--hp-border)] text-[var(--hp-text-3)] whitespace-nowrap"
          >
            구간 취소
          </button>
        )}
      </div>

      {/* 2줄: 선택 과목의 단원 브러시 (단원별 고유 색상으로 타임라인 배치) */}
      {brushIndex !== "erase" && activeTopics.length > 0 && (
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => {
              setSelectedTopicId("");
              setRangeAnchorIdx(null);
            }}
            className={`px-2 py-1 rounded text-[10.5px] whitespace-nowrap border ${
              selectedTopicId === ""
                ? "bg-[var(--hp-surface-2)] border-[var(--hp-border-strong)] text-[var(--hp-text)] font-medium"
                : "border-transparent text-[var(--hp-text-3)]"
            }`}
          >
            과목 전체
          </button>
          {activeTopics.map((topic, tIdx) => {
            const tColor = getMutedTopicColor(topic.color, tIdx);
            const selected = selectedTopicId === topic.id;
            return (
              <button
                key={topic.id}
                type="button"
                onClick={() => {
                  setSelectedTopicId(selected ? "" : topic.id);
                  setRangeAnchorIdx(null);
                }}
                className={`px-2 py-1 rounded text-[10.5px] flex items-center gap-1 whitespace-nowrap border transition ${
                  selected
                    ? "bg-[var(--hp-surface-2)] border-[var(--hp-border-strong)] text-[var(--hp-text)] font-medium"
                    : "border-transparent text-[var(--hp-text-3)] hover:text-[var(--hp-text-2)]"
                }`}
              >
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: tColor }}
                />
                <span className="max-w-[130px] truncate">
                  {topic.topicNo ? `${topic.topicNo}. ` : ""}
                  {topic.title}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* 선택 브러시 1줄 상태바 + 현재 시각(NOW) 표시 */}
      <div className="px-3 py-1.5 rounded-lg bg-[var(--hp-surface)] border border-[var(--hp-border)] flex items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-1.5 min-w-0">
          {activeBrushColor ? (
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: activeBrushColor }}
            />
          ) : (
            <Eraser className="w-3 h-3 text-[var(--hp-text-2)] shrink-0" />
          )}
          <span className="text-[var(--hp-text-3)] shrink-0">브러시</span>
          <span className="font-semibold text-[var(--hp-text)] truncate">{activeBrushLabel}</span>
        </div>
        {nowInfo && (
          <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-[var(--hp-warn)] text-[10px] font-bold hp-tabular shrink-0">
            NOW {String(nowInfo.hour).padStart(2, "0")}:{String(nowInfo.slotIndex * 10).padStart(2, "0")}
          </span>
        )}
      </div>

      {/* 10분 타임라인 그리드 (28px 넉넉한 터치 높이 + 블록 내 과목 약칭 직접 표시) */}
      <div className="rounded-xl bg-[var(--hp-surface)] border border-[var(--hp-border)] overflow-hidden">
        <div className="grid grid-cols-[42px_repeat(6,1fr)] border-b border-[var(--hp-border)] px-2 py-2 text-[11px] font-medium hp-tabular text-[var(--hp-text-2)] text-center">
          <span className="text-left pl-1">시</span>
          <span>10</span>
          <span>20</span>
          <span>30</span>
          <span>40</span>
          <span>50</span>
          <span>60</span>
        </div>

        <div className="divide-y divide-[var(--hp-border)]">
          {visibleHours.map((hour) => {
            const isNowHour = nowHour === hour;
            return (
              <div
                key={hour}
                className={`grid grid-cols-[42px_repeat(6,1fr)] items-center px-2 h-9 ${
                  isNowHour ? "bg-amber-500/[0.06]" : ""
                }`}
              >
                <span
                  className={`text-xs hp-tabular pl-1 flex items-center gap-1 ${
                    isNowHour ? "font-bold text-[var(--hp-warn)]" : "text-[var(--hp-text-2)]"
                  }`}
                >
                  <span>{String(hour).padStart(2, "0")}</span>
                  {isNowHour && <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />}
                </span>

                {SLOTS_PER_HOUR.map((slotIdx) => {
                  const slotKey = `${hour}-${slotIdx}`;
                  const linearIdx = slotIndexMap.get(slotKey);
                  const isAnchor = linearIdx !== undefined && linearIdx === rangeAnchorIdx;
                  const slot = daySlots[slotKey];
                  const actual = getTimetableSlotActual(slot);
                  const plan = getTimetableSlotPlan(slot);
                  const actualColor = actual ? getMutedSubjectColor(actual.label, actual.color) : null;
                  const planColor = plan ? getMutedSubjectColor(plan.label, plan.color) : null;
                  const isPlanMatched = Boolean(actual && plan);
                  const isNowCell = nowSlotKey === slotKey;

                  // 직전 칸과 라벨이 다를 때만 2글자 약칭을 블록 위에 직접 표시
                  const curLabel = actual?.label || plan?.label || "";
                  const prevKey = slotIdx > 0 ? `${hour}-${slotIdx - 1}` : null;
                  const prevSlot = prevKey ? daySlots[prevKey] : undefined;
                  const prevLabel =
                    getTimetableSlotActual(prevSlot)?.label ||
                    getTimetableSlotPlan(prevSlot)?.label ||
                    "";
                  const shortTag =
                    curLabel && curLabel !== prevLabel
                      ? curLabel.replace(/^\d+\.\s*/, "").slice(0, 2)
                      : "";

                  return (
                    <button
                      key={slotKey}
                      type="button"
                      onClick={() => handleSlotTap(slotKey)}
                      className={`h-7 mx-[2px] rounded-[5px] border flex items-center justify-center overflow-hidden transition ${
                        isAnchor
                          ? "ring-2 ring-[var(--hp-accent)]"
                          : isNowCell
                            ? "ring-2 ring-amber-400"
                            : isPlanMatched
                              ? "ring-1 ring-emerald-400/80"
                              : ""
                      }`}
                      style={{
                        backgroundColor: actualColor
                          ? actualColor
                          : planColor
                            ? `${planColor}33`
                            : "transparent",
                        borderColor: actualColor
                          ? actualColor
                          : planColor
                            ? `${planColor}99`
                            : "var(--hp-border)",
                      }}
                      title={
                        isPlanMatched
                          ? `일치! 계획(${plan!.label}) · 실제(${actual!.label})`
                          : actual
                            ? `실제: ${actual.label}`
                            : plan
                              ? `계획: ${plan.label}`
                              : `${String(hour).padStart(2, "0")}:${String(slotIdx * 10).padStart(2, "0")}`
                      }
                      aria-label={`${hour}시 ${slotIdx * 10}분 슬롯`}
                    >
                      {shortTag && (
                        <span
                          className={`text-[10px] font-bold leading-none truncate px-0.5 ${
                            actualColor ? "text-white drop-shadow-sm" : "text-[var(--hp-text)]"
                          }`}
                        >
                          {shortTag}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setShowOvernight((prev) => !prev)}
          className="w-full py-2 border-t border-[var(--hp-border)] text-[11px] text-[var(--hp-text-3)] hover:text-[var(--hp-text-2)] flex items-center justify-center gap-1 transition"
        >
          {showOvernight ? (
            <>
              <ChevronUp className="w-3.5 h-3.5 stroke-[1.5]" />
              <span>새벽 구간(00~05시) 접기</span>
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5 stroke-[1.5]" />
              <span>새벽 구간(00~05시) 펼치기</span>
            </>
          )}
        </button>
      </div>

      <div className="flex items-center justify-end gap-3 text-[11px] text-[var(--hp-text-3)] flex-wrap">
        <span className="flex items-center gap-1.5"><span className="w-3 h-2 rounded-[2px] bg-[#4F7CAC] ring-1 ring-emerald-400/80" />계획 일치</span>
        <span className="flex items-center gap-1.5"><span className="w-3 h-2 rounded-[2px] bg-[#4F7CAC]" />실제 순공</span>
        <span className="flex items-center gap-1.5"><span className="w-3 h-2 rounded-[2px] bg-[#4F7CAC]/25 border border-[#4F7CAC]/70" />계획 블록</span>
      </div>
    </section>
  );
}
