"use client";

import { Play } from "lucide-react";
import type { CurrentSlotPlanInfo } from "@/domain/planner/auto-schedule-timeline";

interface TimelineMatchSummaryCardProps {
  matchPct: number | null;
  matchedBlocks: number;
  plannedBlocks: number;
  unplannedActualBlocks: number;
  actualSlotMinutes: number;
  currentPlan: CurrentSlotPlanInfo | null;
  onStartPlanTimer?: (plan: CurrentSlotPlanInfo) => void;
}

/**
 * 초슬림 계획 일치율 게이지 & 지금 계획 바로 시작 바
 * - 계획 블록이 없고 지금 시작할 계획도 없으면 렌더링하지 않아 화면 여백을 확보
 */
export function TimelineMatchSummaryCard({
  matchPct,
  matchedBlocks,
  plannedBlocks,
  currentPlan,
  onStartPlanTimer,
}: TimelineMatchSummaryCardProps) {
  if (plannedBlocks === 0 && !currentPlan) return null;

  return (
    <div className="rounded-xl bg-[var(--hp-surface)] border border-[var(--hp-border)] px-3 py-2 space-y-2">
      {plannedBlocks > 0 && (
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2 text-[11px] hp-tabular">
            <span className="text-[var(--hp-text-2)] font-medium">
              계획 일치{" "}
              <strong className="text-[var(--hp-text)]">
                {matchedBlocks}/{plannedBlocks}칸
              </strong>
            </span>
            <span
              className={`font-bold ${
                (matchPct ?? 0) >= 80
                  ? "text-[var(--hp-success)]"
                  : (matchPct ?? 0) >= 50
                    ? "text-[var(--hp-info)]"
                    : "text-[var(--hp-warn)]"
              }`}
            >
              {matchPct ?? 0}%
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-[var(--hp-surface-2)] overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                (matchPct ?? 0) >= 80
                  ? "bg-gradient-to-r from-emerald-500 to-teal-400"
                  : (matchPct ?? 0) >= 50
                    ? "bg-gradient-to-r from-sky-500 to-cyan-400"
                    : "bg-gradient-to-r from-amber-500 to-orange-400"
              }`}
              style={{ width: `${matchPct ?? 0}%` }}
            />
          </div>
        </div>
      )}

      {currentPlan && onStartPlanTimer && (
        <button
          type="button"
          onClick={() => onStartPlanTimer(currentPlan)}
          className="w-full pt-1.5 border-t border-[var(--hp-border)] first:pt-0 first:border-t-0 flex items-center justify-between gap-2 text-left"
        >
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="w-2 h-2 rounded-full animate-pulse shrink-0"
              style={{ backgroundColor: currentPlan.color }}
            />
            <span className="text-xs font-semibold text-[var(--hp-text)] truncate">
              {currentPlan.isRightNow ? "지금" : `${currentPlan.minutesUntilStart}분 뒤`} ·{" "}
              {currentPlan.label}
            </span>
          </div>
          <span className="px-2.5 py-1 rounded-lg hp-cta-brand text-[11px] font-bold inline-flex items-center gap-1 shrink-0">
            <Play className="w-2.5 h-2.5 fill-current" />
            <span>시작</span>
          </span>
        </button>
      )}
    </div>
  );
}
