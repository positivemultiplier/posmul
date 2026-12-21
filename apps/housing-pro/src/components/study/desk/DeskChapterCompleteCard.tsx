"use client";

import { ArrowRight, Award, Flame, Layers, LayoutGrid, RotateCw } from "lucide-react";
import type { DeskChapterOption } from "@/domain/desk/desk-types";
import { formatShortReviewDate } from "@/domain/desk/chapter-roadmap-policy";
import { formatStudyDurationKo } from "@/domain/desk/study-time-policy";

interface DeskChapterCompleteCardProps {
  chapter: DeskChapterOption;
  nextChapter: DeskChapterOption | null;
  learnedChapterCount: number;
  onlyWeakSession: boolean;
  onRetryWeakOnly: () => void;
  onStartNextChapter: (detailCode: string) => void;
  onEnterCumulative: () => void;
  onBackToRoadmap: () => void;
}

/**
 * 1단계 단원 집중 학습 완주 시 표시되는 영구 기록 완료 리포트 카드
 */
export function DeskChapterCompleteCard({
  chapter,
  nextChapter,
  learnedChapterCount,
  onlyWeakSession,
  onRetryWeakOnly,
  onStartNextChapter,
  onEnterCumulative,
  onBackToRoadmap,
}: DeskChapterCompleteCardProps) {
  const reviewLabel = formatShortReviewDate(chapter.nextReviewAt);

  return (
    <div className="max-w-2xl mx-auto my-8 rounded-2xl bg-[var(--hp-surface)] border border-[var(--hp-brand-border)] p-6 space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1.5">
          <span className="px-2.5 py-1 rounded-lg bg-[var(--hp-success-soft)] text-[var(--hp-success)] text-xs font-bold inline-flex items-center gap-1.5">
            <Award className="w-3.5 h-3.5" />
            <span>
              {onlyWeakSession
                ? "단원 약점 집중 보완 완료 · 기록 반영됨"
                : `${Math.max(1, chapter.completedRounds)}회독 완료 · DB 영구 기록됨`}
            </span>
          </span>
          <h2 className="text-xl font-bold text-[var(--hp-text)]">{chapter.title}</h2>
          <p className="text-xs text-[var(--hp-text-2)]">
            {chapter.subject} · {chapter.detailCode}
            {reviewLabel ? ` · 다음 망각 복습: ${reviewLabel}` : ""}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)] p-3 text-center">
          <div className="text-[11px] text-[var(--hp-text-3)]">단원 풀이</div>
          <div className="text-lg font-bold hp-tabular text-[var(--hp-text)]">
            {chapter.solvedCount}/{chapter.totalQuestions}제
          </div>
        </div>
        <div className="rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-brand-border)] p-3 text-center">
          <div className="text-[11px] text-[var(--hp-brand)] font-semibold">순수 실력</div>
          <div className="text-lg font-bold hp-tabular text-[var(--hp-brand)]">
            {chapter.trueSkillScore !== null ? `${chapter.trueSkillScore}점` : "-"}
          </div>
        </div>
        <div className="rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)] p-3 text-center">
          <div className="text-[11px] text-[var(--hp-text-3)]">잔여 약점·위장</div>
          <div className="text-lg font-bold hp-tabular text-[var(--hp-danger)]">
            {chapter.weakCount}제
          </div>
        </div>
        <div className="rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)] p-3 text-center">
          <div className="text-[11px] text-[var(--hp-text-3)]">단원 총 학습</div>
          <div className="text-sm font-bold hp-tabular text-[var(--hp-text)] mt-0.5">
            {formatStudyDurationKo(chapter.totalSolveMs + chapter.totalReviewMs)}
          </div>
          <div className="text-[10px] hp-tabular text-[var(--hp-text-3)]">
            풀이 {formatStudyDurationKo(chapter.totalSolveMs)} · 복기{" "}
            {formatStudyDurationKo(chapter.totalReviewMs)}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
        {chapter.weakCount > 0 && (
          <button
            type="button"
            onClick={onRetryWeakOnly}
            className="min-h-[48px] px-4 rounded-xl bg-[var(--hp-warn-soft)] border border-[var(--hp-warn)]/45 text-[var(--hp-warn)] text-sm font-bold flex items-center justify-center gap-2"
          >
            <Flame className="w-4 h-4" />
            <span>이 단원 약점 {chapter.weakCount}제만 즉시 재도전</span>
          </button>
        )}

        {nextChapter && (
          <button
            type="button"
            onClick={() => onStartNextChapter(nextChapter.detailCode)}
            className="min-h-[48px] px-4 rounded-xl hp-cta-brand text-sm font-bold flex items-center justify-center gap-2"
          >
            <span>다음 단원: {nextChapter.title.slice(0, 14)}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        )}

        <button
          type="button"
          onClick={onEnterCumulative}
          className="min-h-[46px] px-4 rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border-strong)] hover:border-[var(--hp-brand)] text-xs font-bold text-[var(--hp-text)] flex items-center justify-center gap-2"
        >
          <Layers className="w-4 h-4 text-[var(--hp-brand)]" />
          <span>2단계 · 배운 {learnedChapterCount}개 단원 누적 종합</span>
        </button>

        <button
          type="button"
          onClick={onBackToRoadmap}
          className="min-h-[46px] px-4 rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)] text-xs font-semibold text-[var(--hp-text-2)] hover:text-[var(--hp-text)] flex items-center justify-center gap-2"
        >
          {onlyWeakSession ? <RotateCw className="w-4 h-4" /> : <LayoutGrid className="w-4 h-4" />}
          <span>30단원 로드맵으로 돌아가기</span>
        </button>
      </div>
    </div>
  );
}
