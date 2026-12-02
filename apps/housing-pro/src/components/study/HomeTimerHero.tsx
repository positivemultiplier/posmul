"use client";

import Link from "next/link";
import {
  AlertTriangle,
  BookOpen,
  Camera,
  ChevronRight,
  CheckCircle2,
  GitCompareArrows,
  HelpCircle,
  Play,
  Repeat,
  RotateCw,
  Sprout,
  Target,
} from "lucide-react";
import { formatClockHHMMSS, formatCompactMinutes } from "@/lib/study-theme";
import type { CurrentSlotPlanInfo } from "@/domain/planner/auto-schedule-timeline";

export interface RecentStudyReviewShortcut {
  title: string;
  minutes: number;
  topicId?: string;
  chapterCode?: string;
  oxKeyword?: string;
}

interface HomeTimerHeroProps {
  dateLabel: string;
  totalTodaySeconds: number;
  dailyGoalMinutes: number;
  goalPct: number;
  planMatchPct: number | null;
  plannedBlocksCount: number;
  totalReviewRounds: number;
  completedTodosCount: number;
  totalTodosCount: number;
  overdueWeedsCount: number;
  treeLevel: number;
  harvestedCells: number;
  isQuickTimerActive: boolean;
  quickTimerColor: string;
  defaultStartLabel?: string;
  currentPlan?: CurrentSlotPlanInfo | null;
  recentReview?: RecentStudyReviewShortcut | null;
  onStartCurrentPlan?: (plan: CurrentSlotPlanInfo) => void;
  onStartQuickDefault?: () => void;
  onQuickRoundFromRecent?: (topicId: string) => void;
  onOpenWelcomeGuide?: () => void;
  onOpenTimerOverlay: () => void;
  onJumpToWeedTab: () => void;
}

function getMiniGardenArt(treeLevel: number): string {
  if (treeLevel >= 4) return "/art/garden-worldtree.jpg";
  if (treeLevel >= 2) return "/art/garden-lush.jpg";
  return "/art/garden-early.jpg";
}

/**
 * Power J 스터디 메인 히어로 (높은 가독성 · 원탭 즉시 시작 · 15% 슬림 감성 정원)
 */
export function HomeTimerHero({
  dateLabel,
  totalTodaySeconds,
  dailyGoalMinutes,
  goalPct,
  planMatchPct,
  plannedBlocksCount,
  totalReviewRounds,
  completedTodosCount,
  totalTodosCount,
  overdueWeedsCount,
  treeLevel,
  harvestedCells,
  isQuickTimerActive,
  quickTimerColor,
  defaultStartLabel,
  currentPlan,
  recentReview,
  onStartCurrentPlan,
  onStartQuickDefault,
  onQuickRoundFromRecent,
  onOpenWelcomeGuide,
  onOpenTimerOverlay,
  onJumpToWeedTab,
}: HomeTimerHeroProps) {
  return (
    <section className="px-4 pt-3.5 pb-2 space-y-3">
      {/* 1. 슬림 1줄 감성 정원 미니 칩 + 목차 스캔 퀵 진입 */}
      <div className="flex items-center justify-between gap-2">
        <Link
          href="/garden"
          className="flex items-center gap-2 min-w-0 flex-1 px-3 py-2 rounded-xl bg-[var(--hp-surface)] border border-[var(--hp-border)] hover:border-[var(--hp-border-strong)] transition group"
        >
          <img
            src={getMiniGardenArt(treeLevel)}
            alt="나의 사과나무 정원"
            className="w-6 h-6 rounded-full object-cover border border-[var(--hp-success)] shrink-0"
          />
          <div className="min-w-0 flex items-center gap-1.5 text-xs truncate">
            <Sprout className="w-3.5 h-3.5 text-[var(--hp-success)] shrink-0" />
            <span className="font-semibold text-[var(--hp-text)] truncate">
              Lv.{treeLevel} 정원
            </span>
            <span className="text-[var(--hp-text-3)] hp-tabular shrink-0">
              · 밭 {harvestedCells}/9
            </span>
          </div>
          <ChevronRight className="w-4 h-4 text-[var(--hp-text-3)] group-hover:text-[var(--hp-text)] ml-auto shrink-0 transition" />
        </Link>

        <Link
          href="/study/planner?openToc=1"
          className="px-3 py-2 rounded-xl bg-[var(--hp-surface)] border border-[var(--hp-border)] hover:border-[var(--hp-border-strong)] text-xs font-semibold text-[var(--hp-text)] inline-flex items-center gap-1.5 shrink-0 transition"
          title="교재 목차 사진으로 자동 단원 구성"
        >
          <Camera className="w-3.5 h-3.5 text-[var(--hp-warn)]" />
          <span>목차 스캔</span>
        </Link>

        {onOpenWelcomeGuide && (
          <button
            type="button"
            onClick={onOpenWelcomeGuide}
            className="w-9 h-9 rounded-xl bg-[var(--hp-surface)] border border-[var(--hp-border)] hover:border-[var(--hp-border-strong)] flex items-center justify-center text-[var(--hp-text-2)] hover:text-[var(--hp-text)] shrink-0 transition"
            title="앱 사용 가이드 보기"
            aria-label="앱 사용 가이드 보기"
          >
            <HelpCircle className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* 2. Power J 메인 순공 스톱워치 히어로 카드 */}
      <div className="rounded-2xl bg-[var(--hp-surface)] border border-[var(--hp-border)] p-4 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-[var(--hp-text-2)]">{dateLabel}</span>
          {overdueWeedsCount > 0 ? (
            <button
              type="button"
              onClick={onJumpToWeedTab}
              className="px-2.5 py-1 rounded-full bg-orange-500/12 border border-orange-500/35 text-[var(--hp-orange)] text-[11px] font-semibold inline-flex items-center gap-1 hover:bg-orange-500/20 transition"
            >
              <AlertTriangle className="w-3 h-3" />
              <span>망각 복습 {overdueWeedsCount}건</span>
            </button>
          ) : (
            <span className="text-[11px] text-[var(--hp-success)] font-semibold">
              기억 상태 양호
            </span>
          )}
        </div>

        {/* 초대형 순공 시계 + 1초 원탭 시작 CTA */}
        <div className="text-center space-y-3">
          <div className="flex items-center justify-center gap-2.5">
            {isQuickTimerActive && (
              <span
                className="w-2.5 h-2.5 rounded-full animate-pulse shrink-0"
                style={{ backgroundColor: quickTimerColor }}
              />
            )}
            <span className="text-[46px] leading-none font-light tracking-tight hp-tabular text-[var(--hp-text)]">
              {formatClockHHMMSS(totalTodaySeconds)}
            </span>
          </div>

          {isQuickTimerActive ? (
            <button
              type="button"
              onClick={onOpenTimerOverlay}
              className="w-full h-11 rounded-xl bg-[var(--hp-accent)] text-[var(--hp-accent-fg)] text-xs font-bold flex items-center justify-center gap-2 shadow-sm hover:opacity-92 transition"
            >
              <span
                className="w-2 h-2 rounded-full animate-pulse"
                style={{ backgroundColor: quickTimerColor }}
              />
              <span>집중 중 · 그룹 타이머방 열기</span>
            </button>
          ) : currentPlan && onStartCurrentPlan ? (
            <button
              type="button"
              onClick={() => onStartCurrentPlan(currentPlan)}
              className="w-full h-11 px-3.5 rounded-xl bg-[var(--hp-accent)] text-[var(--hp-accent-fg)] text-xs font-bold flex items-center justify-between gap-2 shadow-sm hover:opacity-92 transition"
            >
              <span className="flex items-center gap-2 min-w-0">
                <Play className="w-3.5 h-3.5 fill-current shrink-0" />
                <span className="truncate">
                  {currentPlan.isRightNow ? "지금 계획" : `${currentPlan.minutesUntilStart}분 뒤 계획`} · {currentPlan.label}
                </span>
              </span>
              <span className="text-[11px] opacity-80 shrink-0">바로 시작</span>
            </button>
          ) : (
            onStartQuickDefault && (
              <button
                type="button"
                onClick={onStartQuickDefault}
                className="w-full h-11 px-3.5 rounded-xl bg-[var(--hp-accent)] text-[var(--hp-accent-fg)] text-xs font-bold flex items-center justify-center gap-2 shadow-sm hover:opacity-92 transition"
              >
                <Play className="w-3.5 h-3.5 fill-current shrink-0" />
                <span className="truncate">
                  {defaultStartLabel ? `${defaultStartLabel} 바로 집중 시작` : "바로 집중 스톱워치 시작"}
                </span>
              </button>
            )
          )}
        </div>

        {/* 목표 달성률 프로그레스 바 */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs hp-tabular">
            <span className="text-[var(--hp-text-2)]">
              오늘 목표 {formatCompactMinutes(dailyGoalMinutes)}
            </span>
            <span className="font-bold text-[var(--hp-text)]">{goalPct}%</span>
          </div>
          <div className="h-2 w-full rounded-full bg-[var(--hp-surface-2)] overflow-hidden">
            <div
              className="h-full rounded-full bg-[var(--hp-accent)] transition-all duration-500"
              style={{ width: `${goalPct}%` }}
            />
          </div>
        </div>

        {/* 3대 Power J 핵심 KPI */}
        <div className="grid grid-cols-3 gap-2">
          <Link
            href="/study/planner"
            className="py-2.5 px-2 rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)] hover:border-[var(--hp-border-strong)] text-center transition"
          >
            <div className="flex items-center justify-center gap-1 text-[11px] text-[var(--hp-text-2)]">
              <Target className="w-3 h-3 text-[var(--hp-info)]" />
              <span>10분 일치</span>
            </div>
            <div className="text-sm font-bold hp-tabular mt-0.5 text-[var(--hp-text)]">
              {planMatchPct !== null ? `${planMatchPct}%` : plannedBlocksCount > 0 ? "0%" : "미설정"}
            </div>
          </Link>

          <Link
            href="/study/planner?tab=rounds"
            className="py-2.5 px-2 rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)] hover:border-[var(--hp-border-strong)] text-center transition"
          >
            <div className="flex items-center justify-center gap-1 text-[11px] text-[var(--hp-text-2)]">
              <Repeat className="w-3 h-3 text-[var(--hp-success)]" />
              <span>누적 회독</span>
            </div>
            <div className="text-sm font-bold hp-tabular mt-0.5 text-[var(--hp-success)]">
              {totalReviewRounds}회독
            </div>
          </Link>

          <Link
            href="/study/stats"
            className="py-2.5 px-2 rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)] hover:border-[var(--hp-border-strong)] text-center transition"
          >
            <div className="flex items-center justify-center gap-1 text-[11px] text-[var(--hp-text-2)]">
              <CheckCircle2 className="w-3 h-3 text-[var(--hp-warn)]" />
              <span>오늘 계획</span>
            </div>
            <div className="text-sm font-bold hp-tabular mt-0.5 text-[var(--hp-text)]">
              {completedTodosCount}/{totalTodosCount}
            </div>
          </Link>
        </div>
      </div>

      {/* 3. 방금 집중한 단원 1탭 복습 루프 */}
      {recentReview && (
        <div className="rounded-xl bg-[var(--hp-surface)] border border-[var(--hp-border)] p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-[var(--hp-success)] font-bold shrink-0">
              방금 집중 · {recentReview.minutes}분
            </span>
            <span className="text-xs font-semibold text-[var(--hp-text)] truncate">
              {recentReview.title}
            </span>
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {recentReview.topicId && onQuickRoundFromRecent && (
              <button
                type="button"
                onClick={() => onQuickRoundFromRecent(recentReview.topicId!)}
                className="h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/35 text-[var(--hp-success)] text-[11px] font-bold hover:bg-emerald-500/25 transition"
              >
                +1R 회독
              </button>
            )}
            <Link
              href={
                recentReview.chapterCode
                  ? `/study/solve?chapter=${encodeURIComponent(recentReview.chapterCode)}`
                  : "/study/solve"
              }
              className="h-8 rounded-lg bg-[var(--hp-bg)] border border-[var(--hp-border)] hover:border-[var(--hp-border-strong)] text-[11px] font-semibold text-[var(--hp-text)] flex items-center justify-center gap-1 transition"
            >
              <BookOpen className="w-3 h-3" />
              <span>기출</span>
            </Link>
            <Link
              href={
                recentReview.chapterCode
                  ? `/study/ox?chapter=${encodeURIComponent(recentReview.chapterCode)}&label=${encodeURIComponent(recentReview.oxKeyword || recentReview.title)}`
                  : "/study/ox?mode=frequent"
              }
              className="h-8 rounded-lg bg-[var(--hp-bg)] border border-[var(--hp-border)] hover:border-[var(--hp-border-strong)] text-[11px] font-semibold text-[var(--hp-text)] flex items-center justify-center gap-1 transition"
            >
              <RotateCw className="w-3 h-3" />
              <span>O/X</span>
            </Link>
            <Link
              href={
                recentReview.chapterCode
                  ? `/study/graph?chapter=${encodeURIComponent(recentReview.chapterCode)}`
                  : "/study/graph"
              }
              className="h-8 rounded-lg bg-[var(--hp-bg)] border border-[var(--hp-border)] hover:border-[var(--hp-border-strong)] text-[11px] font-semibold text-[var(--hp-text)] flex items-center justify-center gap-1 transition"
            >
              <GitCompareArrows className="w-3 h-3" />
              <span>볼트</span>
            </Link>
          </div>
        </div>
      )}
    </section>
  );
}
