"use client";

import Link from "next/link";
import { Camera, History, Sprout, Target, Zap } from "lucide-react";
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
 * Power J 전략 플래너 HUD (높은 가독성 · 컴팩트 2줄 구조)
 * - 10분 일치율 · 실행률 · 순공시간 · 망각 경보 4대 지표 (최소 11px 타이포)
 * - [📸 목차 사진 자동구성] · [⚡ 망각 복습 편성] · [↩ 어제 이월] 원탭 바
 */
export function PlannerStrategyHud({
  completedTodosCount,
  totalTodosCount,
  dayStudySeconds,
  urgentWeedsCount,
  yesterdayPendingCount,
  plannedBlocksCount,
  matchedBlocksCount,
  planMatchPct,
  onOpenTocModal,
  onAutoScheduleWeeds,
  onCarryoverYesterday,
}: PlannerStrategyHudProps) {
  const completionPct =
    totalTodosCount > 0 ? Math.round((completedTodosCount / totalTodosCount) * 100) : 0;

  const matchToneClass =
    planMatchPct === null
      ? "text-[var(--hp-text)]"
      : planMatchPct >= 80
        ? "text-[var(--hp-success)]"
        : planMatchPct >= 50
          ? "text-[var(--hp-info)]"
          : "text-[var(--hp-warn)]";

  return (
    <div className="space-y-2.5">
      {/* 1. Power J 4대 핵심 지표 (또렷한 폰트 & 라이트/다크 시맨틱 대비) */}
      <div className="grid grid-cols-4 gap-1.5 text-center">
        <div className="py-2 px-1 rounded-xl bg-[var(--hp-surface)] border border-sky-500/30">
          <p className="text-[11px] text-[var(--hp-text-2)] flex items-center justify-center gap-0.5">
            <Target className="w-3 h-3 text-[var(--hp-info)] shrink-0" />
            <span>일치율</span>
          </p>
          <p className={`text-sm font-bold hp-tabular mt-0.5 ${matchToneClass}`}>
            {planMatchPct !== null ? `${planMatchPct}%` : "-"}
          </p>
          <p className="text-[10.5px] text-[var(--hp-text-3)] hp-tabular">
            {plannedBlocksCount > 0 ? `${matchedBlocksCount}/${plannedBlocksCount}칸` : "미설정"}
          </p>
        </div>

        <div className="py-2 px-1 rounded-xl bg-[var(--hp-surface)] border border-[var(--hp-border)]">
          <p className="text-[11px] text-[var(--hp-text-2)]">실행률</p>
          <p className="text-sm font-bold text-[var(--hp-success)] hp-tabular mt-0.5">
            {completionPct}%
          </p>
          <p className="text-[10.5px] text-[var(--hp-text-3)] hp-tabular">
            {completedTodosCount}/{totalTodosCount}건
          </p>
        </div>

        <div className="py-2 px-1 rounded-xl bg-[var(--hp-surface)] border border-[var(--hp-border)]">
          <p className="text-[11px] text-[var(--hp-text-2)]">순공</p>
          <p className="text-sm font-bold text-[var(--hp-text)] hp-tabular mt-0.5">
            {dayStudySeconds >= 60
              ? formatCompactMinutes(Math.floor(dayStudySeconds / 60))
              : `${dayStudySeconds}s`}
          </p>
          <p className="text-[10.5px] text-[var(--hp-text-3)]">자동기록</p>
        </div>

        <div className="py-2 px-1 rounded-xl bg-[var(--hp-surface)] border border-[var(--hp-border)]">
          <p className="text-[11px] text-[var(--hp-text-2)]">망각</p>
          <p
            className={`text-sm font-bold hp-tabular mt-0.5 ${
              urgentWeedsCount > 0 ? "text-[var(--hp-orange)]" : "text-[var(--hp-success)]"
            }`}
          >
            {urgentWeedsCount}건
          </p>
          <p className="text-[10.5px] text-[var(--hp-text-3)]">복습필요</p>
        </div>
      </div>

      {/* 2. 원탭 액션 바 (터치 높이 36px 확보) */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        <button
          type="button"
          onClick={onOpenTocModal}
          className="h-9 px-3 rounded-xl bg-[var(--hp-accent)] text-[var(--hp-accent-fg)] text-xs font-bold flex items-center gap-1.5 shrink-0 shadow-sm hover:opacity-90 transition"
        >
          <Camera className="w-3.5 h-3.5" />
          <span>목차 사진 스캔</span>
        </button>

        <button
          type="button"
          onClick={onAutoScheduleWeeds}
          className="h-9 px-3 rounded-xl bg-orange-500/12 hover:bg-orange-500/20 border border-orange-500/35 text-[var(--hp-orange)] text-xs font-semibold flex items-center gap-1 shrink-0 transition"
        >
          <Zap className="w-3.5 h-3.5" />
          <span>망각 편성</span>
          {urgentWeedsCount > 0 && (
            <span className="px-1.5 py-0.2 rounded-full bg-orange-500 text-white text-[10px] font-bold">
              {urgentWeedsCount}
            </span>
          )}
        </button>

        {yesterdayPendingCount > 0 && (
          <button
            type="button"
            onClick={onCarryoverYesterday}
            className="h-9 px-3 rounded-xl bg-sky-500/12 hover:bg-sky-500/20 border border-sky-500/35 text-[var(--hp-info)] text-xs font-semibold flex items-center gap-1 shrink-0 transition"
          >
            <History className="w-3.5 h-3.5" />
            <span>어제 이월 ({yesterdayPendingCount})</span>
          </button>
        )}

        <Link
          href="/garden"
          className="h-9 px-3 rounded-xl bg-[var(--hp-surface)] border border-[var(--hp-border)] hover:border-[var(--hp-border-strong)] text-[var(--hp-text-2)] hover:text-[var(--hp-text)] text-xs font-medium flex items-center gap-1 shrink-0 transition"
        >
          <Sprout className="w-3.5 h-3.5 text-[var(--hp-success)]" />
          <span>정원</span>
        </Link>
      </div>
    </div>
  );
}
