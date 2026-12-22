"use client";

import { useMemo } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  BookOpen,
  Brain,
  CheckCircle2,
  Flame,
  Layers,
  Play,
  RotateCw,
  Sparkles,
  Trophy,
} from "lucide-react";
import type {
  DeskChapterOption,
  DeskStageFilter,
  DeskTelemetrySummary,
} from "@/domain/desk/desk-types";
import {
  CHAPTER_STATUS_META,
  computeRoadmapOverview,
  formatShortReviewDate,
  pickRecommendedChapter,
} from "@/domain/desk/chapter-roadmap-policy";
import { formatStudyDurationKo } from "@/domain/desk/study-time-policy";

interface DeskChapterRoadmapViewProps {
  stage: DeskStageFilter;
  subjectFilter: string;
  chapters: DeskChapterOption[];
  summary: DeskTelemetrySummary;
  onStartChapter: (detailCode: string, onlyWeak?: boolean) => void;
  onEnterCumulative: () => void;
  onEnterFinal: () => void;
}

/**
 * 1단계 · 단원별 정복 대시보드 (태블릿 가로 2~3열 최적화)
 * - 추천 다음 단원 1탭 이어하기
 * - 2차 30단원(관계법규 16 + 관리실무 14) 마스터리·회독 도장·순수 실력·망각 복습일 한눈에 조회
 * - 단원별 [전체 정복] / [약점만 재도전] 직행 + 2단계 누적 종합 / 3단계 전범위 파이널 승급 동선
 */
export function DeskChapterRoadmapView({
  stage,
  subjectFilter,
  chapters,
  summary,
  onStartChapter,
  onEnterCumulative,
  onEnterFinal,
}: DeskChapterRoadmapViewProps) {
  const overview = useMemo(() => computeRoadmapOverview(chapters), [chapters]);
  const visibleChapters = useMemo(
    () =>
      subjectFilter === "ALL"
        ? chapters
        : chapters.filter((c) => c.subject === subjectFilter),
    [chapters, subjectFilter]
  );

  const recommended = useMemo(
    () => pickRecommendedChapter(visibleChapters.length > 0 ? visibleChapters : chapters),
    [visibleChapters, chapters]
  );

  const groupedBySubject = useMemo(() => {
    const map = new Map<string, DeskChapterOption[]>();
    for (const ch of visibleChapters) {
      if (!map.has(ch.subject)) map.set(ch.subject, []);
      map.get(ch.subject)!.push(ch);
    }
    return Array.from(map.entries());
  }, [visibleChapters]);

  const progressPct =
    overview.totalChapters > 0
      ? Math.round((overview.completedCount / overview.totalChapters) * 100)
      : 0;

  return (
    <div className="space-y-5">
      {/* ① 3단계 합격 코스 진척 헤더 */}
      <section className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.4fr)_minmax(320px,1fr)] gap-3.5">
        {/* 추천 다음 단원 1탭 카드 */}
        <div className="rounded-2xl bg-[var(--hp-surface)] border border-[var(--hp-brand-border)] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="px-2.5 py-1 rounded-lg bg-[var(--hp-brand-soft)] text-[var(--hp-brand)] text-xs font-bold inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                <span>1단계 단원 정복 · {recommended.badge}</span>
              </span>
              <span className="text-xs hp-tabular text-[var(--hp-text-3)]">
                {stage === "ALL" ? "전범위" : `${stage}`} {overview.completedCount}/{overview.totalChapters}단원 완료 ({progressPct}%)
              </span>
            </div>

            {recommended.chapter ? (
              <>
                <h2 className="text-lg sm:text-xl font-bold text-[var(--hp-text)] tracking-tight">
                  {recommended.chapter.title}
                </h2>
                <div className="flex items-center gap-2 flex-wrap text-xs text-[var(--hp-text-2)] hp-tabular">
                  <span className="px-2 py-0.5 rounded bg-[var(--hp-surface-2)] font-semibold">
                    {recommended.chapter.subject}
                  </span>
                  <span>
                    객관식 {recommended.chapter.objectiveCount}제 · 주관식 {recommended.chapter.subjectiveCount}제
                  </span>
                  <span>
                    · 풀이 {recommended.chapter.solvedCount}/{recommended.chapter.totalQuestions}제
                  </span>
                  {recommended.chapter.trueSkillScore !== null && (
                    <span className="text-[var(--hp-brand)] font-semibold">
                      · 순수 실력 {recommended.chapter.trueSkillScore}점
                    </span>
                  )}
                </div>
              </>
            ) : (
              <p className="text-sm text-[var(--hp-text-2)]">학습할 단원을 불러오는 중입니다.</p>
            )}
          </div>

          {recommended.chapter && (
            <div className="flex items-center gap-2.5 flex-wrap">
              <button
                type="button"
                onClick={() => onStartChapter(recommended.chapter!.detailCode, false)}
                className="flex-1 min-w-[200px] min-h-[50px] px-5 rounded-xl hp-cta-brand text-sm font-bold flex items-center justify-between gap-2 transition"
              >
                <span className="flex items-center gap-2">
                  <Play className="w-4 h-4 fill-current" />
                  <span>{recommended.actionLabel}</span>
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>

              {recommended.chapter.weakCount > 0 && (
                <button
                  type="button"
                  onClick={() => onStartChapter(recommended.chapter!.detailCode, true)}
                  className="min-h-[50px] px-4 rounded-xl bg-[var(--hp-warn-soft)] border border-[var(--hp-warn)]/45 text-[var(--hp-warn)] text-xs font-bold flex items-center gap-1.5"
                >
                  <Flame className="w-4 h-4" />
                  <span>이 단원 약점 {recommended.chapter.weakCount}제만</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* 2단계 누적 종합 & 3단계 파이널 승급 카드 */}
        <div className="rounded-2xl bg-[var(--hp-surface)] border border-[var(--hp-border)] p-4 flex flex-col justify-between gap-3">
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)] p-2.5">
              <div className="text-[10.5px] text-[var(--hp-text-3)]">완료 · 마스터</div>
              <div className="text-base font-bold hp-tabular text-[var(--hp-text)]">
                {overview.completedCount} ·{" "}
                <span className="text-[var(--hp-success)]">{overview.masteredCount}</span>
              </div>
            </div>
            <div className="rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)] p-2.5">
              <div className="text-[10.5px] text-[var(--hp-text-3)]">누적 회독</div>
              <div className="text-base font-bold hp-tabular text-[var(--hp-brand)]">
                {overview.totalRounds}R
              </div>
            </div>
            <div className="rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)] p-2.5">
              <div className="text-[10.5px] text-[var(--hp-text-3)]">총 학습시간</div>
              <div className="text-sm font-bold hp-tabular text-[var(--hp-text)] mt-0.5">
                {formatStudyDurationKo(summary.totalSolveMs + summary.totalReviewMs)}
              </div>
              <div className="text-[9.5px] hp-tabular text-[var(--hp-text-3)]">
                풀이 {formatStudyDurationKo(summary.totalSolveMs)} · 복기{" "}
                {formatStudyDurationKo(summary.totalReviewMs)}
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <button
              type="button"
              onClick={onEnterCumulative}
              className="w-full min-h-[46px] px-3.5 rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border-strong)] hover:border-[var(--hp-brand)] flex items-center justify-between gap-2 text-left transition"
            >
              <span className="flex items-center gap-2 min-w-0">
                <Layers className="w-4 h-4 text-[var(--hp-brand)] shrink-0" />
                <span className="text-xs font-bold text-[var(--hp-text)] truncate">
                  2단계 · 배운 범위 누적 종합 ({overview.startedCount}개 단원만)
                </span>
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-[var(--hp-text-3)] shrink-0" />
            </button>

            <button
              type="button"
              onClick={onEnterFinal}
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)] hover:border-[var(--hp-border-strong)] flex items-center justify-between gap-2 text-left transition"
            >
              <span className="flex items-center gap-2 min-w-0">
                <Trophy className="w-4 h-4 text-[var(--hp-warn)] shrink-0" />
                <span className="text-xs font-semibold text-[var(--hp-text-2)] truncate">
                  3단계 · 전범위 파이널 총정리 · 2차 주관식
                </span>
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-[var(--hp-text-3)] shrink-0" />
            </button>

            <Link
              href="/study/stats"
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[var(--hp-brand-soft)] border border-[var(--hp-brand-border)] hover:border-[var(--hp-brand)] flex items-center justify-between gap-2 text-left transition"
            >
              <span className="flex items-center gap-2 min-w-0">
                <Brain className="w-4 h-4 text-[var(--hp-brand)] shrink-0" />
                <span className="text-xs font-bold text-[var(--hp-brand)] truncate">
                  내 학습 MRI · 6대 정밀 분석 리포트 보기
                </span>
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-[var(--hp-brand)] shrink-0" />
            </Link>
          </div>
        </div>
      </section>

      {/* ② 과목별 공식 단원 로드맵 그리드 */}
      {groupedBySubject.map(([subj, items]) => {
        const doneInSubj = items.filter(
          (i) => i.status === "COMPLETED_1R" || i.status === "MASTERED"
        ).length;
        return (
          <section key={subj} className="space-y-3">
            <div className="flex items-center justify-between gap-2 px-0.5">
              <h3 className="text-sm sm:text-base font-bold text-[var(--hp-text)] flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-[var(--hp-brand)]" />
                <span>{subj}</span>
                <span className="text-xs font-medium text-[var(--hp-text-3)] hp-tabular">
                  ({doneInSubj}/{items.length}단원 완료)
                </span>
              </h3>
              <span className="text-[11px] text-[var(--hp-text-3)]">
                객관식 개념 정립 → 주관식 인출 순서로 출제됩니다
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {items.map((ch, idx) => {
                const statusMeta = CHAPTER_STATUS_META[ch.status];
                const pct =
                  ch.totalQuestions > 0
                    ? Math.min(100, Math.round((ch.solvedCount / ch.totalQuestions) * 100))
                    : 0;
                const reviewLabel = formatShortReviewDate(ch.nextReviewAt);

                const badgeClass =
                  statusMeta.tone === "success"
                    ? "bg-[var(--hp-success-soft)] text-[var(--hp-success)]"
                    : statusMeta.tone === "warn"
                      ? "bg-[var(--hp-warn-soft)] text-[var(--hp-warn)]"
                      : statusMeta.tone === "brand"
                        ? "bg-[var(--hp-brand-soft)] text-[var(--hp-brand)]"
                        : "bg-[var(--hp-surface-2)] text-[var(--hp-text-3)]";

                return (
                  <div
                    key={ch.detailCode}
                    className="rounded-2xl bg-[var(--hp-surface)] border border-[var(--hp-border)] hover:border-[var(--hp-border-strong)] p-4 flex flex-col justify-between gap-3 transition"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold hp-tabular text-[var(--hp-text-3)]">
                          {String(idx + 1).padStart(2, "0")} · {ch.detailCode}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10.5px] font-bold inline-flex items-center gap-1 ${badgeClass}`}
                        >
                          {ch.status === "MASTERED" && <Award className="w-3 h-3" />}
                          {ch.status === "COMPLETED_1R" && <CheckCircle2 className="w-3 h-3" />}
                          <span>
                            {ch.completedRounds > 0 && ch.status !== "MASTERED"
                              ? `${ch.completedRounds}R 완료`
                              : statusMeta.label}
                          </span>
                        </span>
                      </div>

                      <div className="text-sm font-bold text-[var(--hp-text)] leading-snug">
                        {ch.title}
                      </div>

                      {/* 진도 바 */}
                      <div className="space-y-1">
                        <div className="h-1.5 rounded-full bg-[var(--hp-surface-2)] overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all"
                            style={{
                              width: `${pct}%`,
                              backgroundColor:
                                ch.status === "MASTERED"
                                  ? "var(--hp-success)"
                                  : "var(--hp-brand)",
                            }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[11px] hp-tabular text-[var(--hp-text-2)]">
                          <span>
                            풀이 {ch.solvedCount}/{ch.totalQuestions}제 ({pct}%)
                          </span>
                          <span>
                            {ch.trueSkillScore !== null ? `순수 ${ch.trueSkillScore}점` : `객${ch.objectiveCount}·주${ch.subjectiveCount}`}
                          </span>
                        </div>
                      </div>

                      {(ch.weakCount > 0 || reviewLabel || ch.totalSolveMs + ch.totalReviewMs > 0) && (
                        <div className="flex items-center justify-between gap-2 flex-wrap text-[11px] hp-tabular">
                          {ch.totalSolveMs + ch.totalReviewMs > 0 ? (
                            <span className="text-[var(--hp-text-2)] font-medium">
                              학습 {formatStudyDurationKo(ch.totalSolveMs + ch.totalReviewMs)} (풀이{" "}
                              {formatStudyDurationKo(ch.totalSolveMs)} · 복기{" "}
                              {formatStudyDurationKo(ch.totalReviewMs)})
                            </span>
                          ) : ch.weakCount > 0 ? (
                            <span className="text-[var(--hp-danger)] font-semibold">
                              보완·위장 {ch.weakCount}제
                            </span>
                          ) : (
                            <span className="text-[var(--hp-success)] font-medium">약점 없음</span>
                          )}
                          {reviewLabel && (
                            <span className="text-[var(--hp-text-3)] flex items-center gap-1">
                              <RotateCw className="w-3 h-3" />
                              <span>{reviewLabel}</span>
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => onStartChapter(ch.detailCode, false)}
                        className="flex-1 min-h-[40px] px-3 rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border-strong)] hover:border-[var(--hp-brand)] text-xs font-bold text-[var(--hp-text)] transition"
                      >
                        {ch.solvedCount === 0
                          ? "1회독 시작"
                          : ch.completedRounds === 0 && ch.solvedCount < ch.totalQuestions
                            ? `이어 풀기 (남은 ${ch.totalQuestions - ch.solvedCount}제)`
                            : ch.completedRounds >= 1 &&
                                ch.currentRoundSolvedCount > 0 &&
                                ch.currentRoundSolvedCount < ch.totalQuestions
                              ? `${ch.completedRounds + 1}회독 이어 풀기 (${ch.currentRoundSolvedCount}/${ch.totalQuestions})`
                              : `${ch.completedRounds + 1}회독 도전`}
                      </button>

                      {ch.weakCount > 0 && (
                        <button
                          type="button"
                          onClick={() => onStartChapter(ch.detailCode, true)}
                          className="min-h-[40px] px-3 rounded-xl bg-[var(--hp-warn-soft)] border border-[var(--hp-warn)]/40 text-xs font-bold text-[var(--hp-warn)]"
                        >
                          약점 {ch.weakCount}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
