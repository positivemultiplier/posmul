"use client";

import { Camera, History, Zap } from "lucide-react";
import { formatCompactMinutes } from "@/lib/study-theme";

interface PlannerStrategyHudProps {
  completedTodosCount: number;
  totalTodosCount: number;
  dayStudySeconds: number;
  urgentWeedsCount: number;
  yesterdayPendingCount: number;
  plannedBlocksCount: number;
  matchedBlocksCount: number;
  planMatchPct: number | null;
  onOpenTocModal: () => void;
  onAutoScheduleWeeds: () => void;
  onCarryoverYesterday: () => void;
}

/**
 * 초슬림 1줄 플래너 액션 바 (중복 숫자 카드 제거 · 필요한 액션만 깔끔히 노출)
 */
export function PlannerStrategyHud({
  dayStudySeconds,
  urgentWeedsCount,
  yesterdayPendingCount,
  planMatchPct,
  onOpenTocModal,
  onAutoScheduleWeeds,
  onCarryoverYesterday,
}: PlannerStrategyHudProps) {
  const studyLabel =
    dayStudySeconds >= 60
      ? formatCompactMinutes(Math.floor(dayStudySeconds / 60))
      : `${dayStudySeconds}s`;

  return (
    <div className="flex items-center justify-between gap-2">
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        <button
          type="button"
          onClick={onOpenTocModal}
          className="h-8 px-2.5 rounded-lg hp-cta-brand text-xs font-bold flex items-center gap-1.5 shrink-0 transition"
        >
          <Camera className="w-3.5 h-3.5" />
          <span>목차 스캔</span>
        </button>

        {urgentWeedsCount > 0 && (
          <button
            type="button"
            onClick={onAutoScheduleWeeds}
            className="h-8 px-2.5 rounded-lg bg-orange-500/12 hover:bg-orange-500/20 border border-orange-500/35 text-[var(--hp-orange)] text-xs font-semibold flex items-center gap-1 shrink-0 transition"
          >
            <Zap className="w-3.5 h-3.5" />
            <span>망각 {urgentWeedsCount}</span>
          </button>
        )}

        {yesterdayPendingCount > 0 && (
          <button
            type="button"
            onClick={onCarryoverYesterday}
            className="h-8 px-2.5 rounded-lg bg-sky-500/12 hover:bg-sky-500/20 border border-sky-500/35 text-[var(--hp-info)] text-xs font-semibold flex items-center gap-1 shrink-0 transition"
          >
            <History className="w-3.5 h-3.5" />
            <span>이월 {yesterdayPendingCount}</span>
          </button>
        )}
      </div>

      <div className="flex items-center gap-1.5 text-[11px] hp-tabular text-[var(--hp-text-2)] shrink-0">
        <span>순공 {studyLabel}</span>
        {planMatchPct !== null && (
          <span className="font-bold text-[var(--hp-brand)]">· 일치 {planMatchPct}%</span>
        )}
      </div>
    </div>
  );
}
