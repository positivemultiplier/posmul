"use client";

import Link from "next/link";
import {
  Camera,
  CheckCircle2,
  Circle,
  HelpCircle,
  Play,
  Sparkles,
  X,
} from "lucide-react";

export const QUICK_GUIDE_DISMISSED_KEY = "housing_pro_quick_guide_dismissed_v1";

interface QuickStartGuideCardProps {
  hasTodayPlanOrBlocks: boolean;
  hasStudyTimeToday: boolean;
  hasCustomOrActiveBook: boolean;
  onAutoSeedTodayPlan: () => void;
  onStartQuickStudy: () => void;
  onOpenWelcome: () => void;
  onDismiss: () => void;
}

/**
 * 홈 상단 '처음 오셨나요? 3단계 시작 가이드' 카드
 * - 뭘 눌러야 할지 막막한 초기 상태를 1 -> 2 -> 3 원탭으로 해소
 * - 모든 단계가 완료되거나 닫으면 숨겨져 숙련 유저 화면을 방해하지 않음
 */
export function QuickStartGuideCard({
  hasTodayPlanOrBlocks,
  hasStudyTimeToday,
  hasCustomOrActiveBook,
  onAutoSeedTodayPlan,
  onStartQuickStudy,
  onOpenWelcome,
  onDismiss,
}: QuickStartGuideCardProps) {
  const doneCount =
    (hasCustomOrActiveBook ? 1 : 0) +
    (hasTodayPlanOrBlocks ? 1 : 0) +
    (hasStudyTimeToday ? 1 : 0);

  return (
    <section className="mx-4 mt-2.5 rounded-2xl bg-[var(--hp-surface)] border border-sky-500/35 p-3.5 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Sparkles className="w-4 h-4 text-[var(--hp-info)] shrink-0" />
          <span className="text-xs font-bold text-[var(--hp-text)] truncate">
            처음 시작 3단계 ({doneCount}/3)
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onOpenWelcome}
            className="px-2 py-1 rounded-lg hover:bg-[var(--hp-surface-2)] text-[11px] font-medium text-[var(--hp-text-2)] inline-flex items-center gap-1"
          >
            <HelpCircle className="w-3 h-3" />
            <span>소개</span>
          </button>
          <button
            type="button"
            onClick={onDismiss}
            className="w-7 h-7 rounded-lg hover:bg-[var(--hp-surface-2)] flex items-center justify-center text-[var(--hp-text-3)] hover:text-[var(--hp-text)]"
            aria-label="시작 가이드 숨기기"
            title="가이드 숨기기"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="space-y-1.5">
        {/* STEP 1 */}
        <div className="flex items-center justify-between gap-2 p-2 rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)]">
          <div className="flex items-center gap-2 min-w-0">
            {hasCustomOrActiveBook ? (
              <CheckCircle2 className="w-4 h-4 text-[var(--hp-success)] shrink-0" />
            ) : (
              <Circle className="w-4 h-4 text-[var(--hp-text-3)] shrink-0" />
            )}
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[var(--hp-text)] truncate">
                1. 내 교재 목차 추가하기
              </div>
              <div className="text-[10.5px] text-[var(--hp-text-3)] truncate">
                사진 찍으면 단원·시간 자동 구성 (기본 교재도 바로 사용 가능)
              </div>
            </div>
          </div>
          <Link
            href="/study/planner?openToc=1"
            className="px-2.5 py-1.5 rounded-lg bg-[var(--hp-surface)] border border-[var(--hp-border-strong)] text-[11px] font-semibold text-[var(--hp-text)] inline-flex items-center gap-1 shrink-0"
          >
            <Camera className="w-3 h-3 text-[var(--hp-warn)]" />
            <span>목차 스캔</span>
          </Link>
        </div>

        {/* STEP 2 */}
        <div className="flex items-center justify-between gap-2 p-2 rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)]">
          <div className="flex items-center gap-2 min-w-0">
            {hasTodayPlanOrBlocks ? (
              <CheckCircle2 className="w-4 h-4 text-[var(--hp-success)] shrink-0" />
            ) : (
              <Circle className="w-4 h-4 text-[var(--hp-text-3)] shrink-0" />
            )}
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[var(--hp-text)] truncate">
                2. 오늘 할 일 &amp; 10분 계획 채우기
              </div>
              <div className="text-[10.5px] text-[var(--hp-text-3)] truncate">
                버튼 한 번으로 오늘 계획 2건 + 10분 시간표 자동 배치
              </div>
            </div>
          </div>
          {hasTodayPlanOrBlocks ? (
            <Link
              href="/study/planner"
              className="px-2.5 py-1.5 rounded-lg bg-[var(--hp-surface)] border border-[var(--hp-border)] text-[11px] font-semibold text-[var(--hp-text-2)] shrink-0"
            >
              수정하기
            </Link>
          ) : (
            <button
              type="button"
              onClick={onAutoSeedTodayPlan}
              className="px-2.5 py-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/40 text-[var(--hp-info)] text-[11px] font-bold shrink-0 transition"
            >
              자동 채우기
            </button>
          )}
        </div>

        {/* STEP 3 */}
        <div className="flex items-center justify-between gap-2 p-2 rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)]">
          <div className="flex items-center gap-2 min-w-0">
            {hasStudyTimeToday ? (
              <CheckCircle2 className="w-4 h-4 text-[var(--hp-success)] shrink-0" />
            ) : (
              <Circle className="w-4 h-4 text-[var(--hp-text-3)] shrink-0" />
            )}
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[var(--hp-text)] truncate">
                3. 스톱워치 켜고 첫 순공 기록하기
              </div>
              <div className="text-[10.5px] text-[var(--hp-text-3)] truncate">
                종료 시 10분 타임라인·일치율·회독 통계 자동 누적
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onStartQuickStudy}
            className="px-2.5 py-1.5 rounded-lg bg-[var(--hp-accent)] text-[var(--hp-accent-fg)] text-[11px] font-bold inline-flex items-center gap-1 shrink-0"
          >
            <Play className="w-3 h-3 fill-current" />
            <span>시작</span>
          </button>
        </div>
      </div>
    </section>
  );
}
