"use client";

import { ChevronDown, ChevronUp } from "lucide-react";
import {
  getTimetableSlotActual,
  getTimetableSlotPlan,
  type TimetableSlotLog,
} from "@/data/study-textbooks";
import { getMutedSubjectColor } from "@/lib/study-theme";

const SLOTS_PER_HOUR = [0, 1, 2, 3, 4, 5] as const;

interface HourCellMeta {
  slotKey: string;
  slotIdx: number;
  displayLabel: string;
  runKey: string;
  actualColor: string | null;
  planColor: string | null;
  isPlanMatched: boolean;
  isAnchor: boolean;
  isNowCell: boolean;
  titleTooltip: string;
}

interface LabelSpanRun {
  startSlot: number;
  span: number;
  label: string;
  isActual: boolean;
}

interface TimelineExcelGridProps {
  visibleHours: number[];
  daySlots: Record<string, TimetableSlotLog>;
  slotIndexMap: Map<string, number>;
  rangeAnchorIdx: number | null;
  nowHour: number | null;
  nowSlotKey: string | null;
  showOvernight: boolean;
  resolveDisplayLabel: (raw?: { label: string; topicId?: string } | null) => string;
  onSlotTap: (slotKey: string) => void;
  onToggleOvernight: () => void;
}

export function TimelineExcelGrid({
  visibleHours,
  daySlots,
  slotIndexMap,
  rangeAnchorIdx,
  nowHour,
  nowSlotKey,
  showOvernight,
  resolveDisplayLabel,
  onSlotTap,
  onToggleOvernight,
}: TimelineExcelGridProps) {
  return (
    <div className="rounded-xl bg-[var(--hp-surface)] border border-[var(--hp-border)] overflow-hidden">
      <div className="grid grid-cols-[40px_1fr] border-b border-[var(--hp-border)] px-2 py-1.5 text-[11px] font-medium hp-tabular text-[var(--hp-text-2)]">
        <span className="pl-1">시</span>
        <div className="grid grid-cols-6 text-center">
          <span>10</span>
          <span>20</span>
          <span>30</span>
          <span>40</span>
          <span>50</span>
          <span>60</span>
        </div>
      </div>

      <div className="divide-y divide-[var(--hp-border)]">
        {visibleHours.map((hour) => {
          const isNowHour = nowHour === hour;
          const cells: HourCellMeta[] = SLOTS_PER_HOUR.map((slotIdx) => {
            const slotKey = `${hour}-${slotIdx}`;
            const linearIdx = slotIndexMap.get(slotKey);
            const slot = daySlots[slotKey];
            const actual = getTimetableSlotActual(slot);
            const plan = getTimetableSlotPlan(slot);
            const actualLabel = resolveDisplayLabel(actual);
            const planLabel = resolveDisplayLabel(plan);
            const displayLabel = actualLabel || planLabel;
            const actualColor = actual ? getMutedSubjectColor(actual.label, actual.color) : null;
            const planColor = plan ? getMutedSubjectColor(plan.label, plan.color) : null;
            const isPlanMatched = Boolean(actual && plan);
            const runKey = displayLabel
              ? `${actual ? "A" : "P"}::${actualColor || planColor || ""}::${displayLabel}`
              : "";
            return {
              slotKey,
              slotIdx,
              displayLabel,
              runKey,
              actualColor,
              planColor,
              isPlanMatched,
              isAnchor: linearIdx !== undefined && linearIdx === rangeAnchorIdx,
              isNowCell: nowSlotKey === slotKey,
              titleTooltip: isPlanMatched
                ? `일치! 계획(${planLabel}) · 실제(${actualLabel})`
                : actual
                  ? `실제: ${actualLabel}`
                  : plan
                    ? `계획: ${planLabel}`
                    : `${String(hour).padStart(2, "0")}:${String(slotIdx * 10).padStart(2, "0")}`,
            };
          });

          // 연속된 동일 세부 단원 블록을 계산해 병합된 전체 폭에 세부 단원명을 깔끔히 표시
          const runs: LabelSpanRun[] = [];
          let i = 0;
          while (i < cells.length) {
            const cur = cells[i];
            if (!cur.runKey) {
              i += 1;
              continue;
            }
            let end = i;
            while (end + 1 < cells.length && cells[end + 1].runKey === cur.runKey) {
              end += 1;
            }
            runs.push({
              startSlot: i,
              span: end - i + 1,
              label: cur.displayLabel,
              isActual: Boolean(cur.actualColor),
            });
            i = end + 1;
          }

          return (
            <div
              key={hour}
              className={`grid grid-cols-[40px_1fr] items-center px-2 h-9 ${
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

              <div className="relative grid grid-cols-6 items-center h-7">
                {cells.map((cell, idx) => {
                  const samePrev =
                    idx > 0 && Boolean(cell.runKey) && cells[idx - 1].runKey === cell.runKey;
                  const sameNext =
                    idx < 5 && Boolean(cell.runKey) && cells[idx + 1].runKey === cell.runKey;
                  const radiusClass =
                    samePrev && sameNext
                      ? "rounded-none mx-0"
                      : samePrev
                        ? "rounded-r-[5px] rounded-l-none ml-0 mr-[2px]"
                        : sameNext
                          ? "rounded-l-[5px] rounded-r-none ml-[2px] mr-0"
                          : "rounded-[5px] mx-[2px]";

                  return (
                    <button
                      key={cell.slotKey}
                      type="button"
                      onClick={() => onSlotTap(cell.slotKey)}
                      className={`h-7 border transition ${radiusClass} ${
                        cell.isAnchor
                          ? "ring-2 ring-[var(--hp-accent)] z-10"
                          : cell.isNowCell
                            ? "ring-2 ring-amber-400 z-10"
                            : cell.isPlanMatched
                              ? "ring-1 ring-emerald-400/80"
                              : ""
                      }`}
                      style={{
                        backgroundColor: cell.actualColor
                          ? cell.actualColor
                          : cell.planColor
                            ? `${cell.planColor}28`
                            : "transparent",
                        borderColor: cell.actualColor
                          ? cell.actualColor
                          : cell.planColor
                            ? `${cell.planColor}88`
                            : "var(--hp-border)",
                        borderLeftWidth: samePrev ? 0 : 1,
                        boxShadow:
                          !cell.actualColor && cell.planColor && !samePrev
                            ? `inset 3px 0 0 ${cell.planColor}`
                            : undefined,
                      }}
                      title={cell.titleTooltip}
                      aria-label={`${hour}시 ${cell.slotIdx * 10}분 ${cell.displayLabel || "빈 칸"}`}
                    />
                  );
                })}

                {runs.map((run) => (
                  <div
                    key={`${hour}-run-${run.startSlot}`}
                    className="pointer-events-none absolute inset-y-0 flex items-center px-1.5 overflow-hidden"
                    style={{
                      left: `${(run.startSlot / 6) * 100}%`,
                      width: `${(run.span / 6) * 100}%`,
                    }}
                  >
                    <span
                      className={`text-[10.5px] font-bold leading-none truncate w-full text-center ${
                        run.isActual ? "text-white drop-shadow-sm" : "text-[var(--hp-text)]"
                      }`}
                    >
                      {run.label}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      <button
        type="button"
        onClick={onToggleOvernight}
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
  );
}
