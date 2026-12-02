"use client";

import { CheckCircle2, Play, Target } from "lucide-react";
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
 * 10분 타임라인 상단 계획 일치율 게이지 & 지금 시간대 계획 바로 시작 카드
 */
export function TimelineMatchSummaryCard({
  matchPct,
  matchedBlocks,
  plannedBlocks,
  unplannedActualBlocks,
  actualSlotMinutes,
  currentPlan,
  onStartPlanTimer,
}: TimelineMatchSummaryCardProps) {
  return (
    <div className="rounded-xl bg-[var(--hp-surface)] border border-[var(--hp-border)] p-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Target className="w-3.5 h-3.5 text-[var(--hp-info)] shrink-0" />
          <span className="text-xs font-semibold text-[var(--hp-text)] truncate">
            10분 계획 일치율
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0 hp-tabular">
          {matchPct !== null ? (
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                matchPct >= 80
                  ? "bg-emerald-500/15 text-[var(--hp-success)] border border-emerald-500/35"
                  : matchPct >= 50
                    ? "bg-sky-500/15 text-[var(--hp-info)] border border-sky-500/35"
                    : "bg-amber-500/15 text-[var(--hp-warn)] border border-amber-500/35"
              }`}
            >
              {matchPct}% 적중
            </span>
          ) : (
            <span className="text-[11px] text-[var(--hp-text-3)]">계획 블록을 먼저 칠해 보세요</span>
          )}
        </div>
      </div>

      <div className="h-2 w-full rounded-full bg-[var(--hp-surface-2)] overflow-hidden">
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

      <div className="flex items-center justify-between text-[11px] text-[var(--hp-text-2)] hp-tabular">
        <span className="inline-flex items-center gap-1">
          <CheckCircle2 className="w-3 h-3 text-[var(--hp-success)]" />
          <span>
            적중 {matchedBlocks}/{plannedBlocks}칸 ({matchedBlocks * 10}분)
          </span>
        </span>
        <span>
          {unplannedActualBlocks > 0
            ? `계획 외 순공 +${unplannedActualBlocks * 10}분`
            : `타임라인 ${actualSlotMinutes}분`}
        </span>
      </div>

      {currentPlan && onStartPlanTimer && (
        <button
          type="button"
          onClick={() => onStartPlanTimer(currentPlan)}
          className="w-full pt-2 mt-1 border-t border-[var(--hp-border)] flex items-center justify-between gap-2 text-left group"
        >
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="w-2 h-2 rounded-full animate-pulse shrink-0"
              style={{ backgroundColor: currentPlan.color }}
            />
            <span className="text-xs font-semibold text-[var(--hp-text)] truncate">
              {currentPlan.isRightNow ? "지금 계획" : `${currentPlan.minutesUntilStart}분 뒤 계획`} · {currentPlan.label}
            </span>
          </div>
          <span className="px-2.5 py-1 rounded-lg hp-cta-brand text-[11px] font-bold inline-flex items-center gap-1 shrink-0">
            <Play className="w-2.5 h-2.5 fill-current" />
            <span>바로 시작</span>
          </span>
        </button>
      )}
    </div>
  );
}
