"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, CalendarClock, Compass, Map as MapIcon, Rocket } from "lucide-react";
import type { DeskChapterOption } from "@/domain/desk/desk-types";
import { CHAPTER_STATUS_META } from "@/domain/desk/chapter-roadmap-policy";
import { formatStudyDurationKo } from "@/domain/desk/study-time-policy";
import type { DeskMriReport } from "@/domain/stats/desk-mri-policy";

interface DeskMriTerritoryChartsProps {
  report: DeskMriReport;
}

/**
 * ⑤ 에빙하우스 D-1 망각 방어 곡선 & 타임라인 +
 * ⑥ 2차 30단원 영토 정복 보드 + 15분 컷 최단 정복 추천 + 객관식/주관식 듀얼 게이지
 */
export function DeskMriTerritoryCharts({ report }: DeskMriTerritoryChartsProps) {
  const { forgettingTimeline, territory } = report;
  const [selectedTile, setSelectedTile] = useState<DeskChapterOption | null>(
    () =>
      territory.chapters.find((c) => c.status === "IN_PROGRESS") ??
      territory.chapters.find((c) => c.status === "COMPLETED_1R") ??
      territory.quickWinChapter ??
      null
  );

  const groupedBySubject = useMemo(() => {
    const map = new Map<string, DeskChapterOption[]>();
    for (const ch of territory.chapters) {
      if (!map.has(ch.subject)) map.set(ch.subject, []);
      map.get(ch.subject)!.push(ch);
    }
    return Array.from(map.entries());
  }, [territory.chapters]);

  const { objective, subjective } = territory.typeComparison;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {/* ⑤ 에빙하우스 D-1 망각 방어 타임라인 */}
      <section className="rounded-2xl bg-[var(--hp-surface)] border border-[var(--hp-border)] p-4 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[var(--hp-text)] flex items-center gap-1.5">
              <CalendarClock className="w-4 h-4 text-[var(--hp-warn)]" />
              <span>에빙하우스 망각 방어 타임라인</span>
            </h3>
            <p className="text-[11px] text-[var(--hp-text-3)]">
              24시간 내 10분만 방어하면 기억 잔존율이 33% → 85%로 뛰어오릅니다
            </p>
          </div>
        </div>

        {/* 순수 SVG 망각 급락 곡선 vs 복습 방어 곡선 */}
        <div className="rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)] p-2.5">
          <svg viewBox="0 0 380 118" className="w-full h-auto">
            <line x1="28" y1="14" x2="28" y2="96" stroke="var(--hp-border)" strokeWidth="1" />
            <line x1="28" y1="96" x2="365" y2="96" stroke="var(--hp-border)" strokeWidth="1" />
            {/* 복습 안 함 급락 곡선 */}
            <path
              d="M 28 18 C 65 44, 110 68, 170 76 C 240 84, 305 88, 362 91"
              fill="none"
              stroke="#EF4444"
              strokeWidth="2.2"
            />
            {/* D+1 복습 방어 곡선 */}
            <path
              d="M 118 68 L 122 22 C 175 30, 245 36, 362 42"
              fill="none"
              stroke="#10B981"
              strokeWidth="2.2"
              strokeDasharray="5 3"
            />
            <circle cx="118" cy="68" r="4" fill="#EF4444" />
            <circle cx="122" cy="22" r="4.5" fill="#10B981" />

            <text x="128" y="21" fontSize="9.5" fill="#10B981" fontWeight="700">
              D+1 복습 방어 (85%+)
            </text>
            <text x="235" y="81" fontSize="9" fill="#EF4444" fontWeight="600">
              방치 시 33% 급락
            </text>
            <text x="28" y="109" fontSize="8.5" fill="var(--hp-text-3)">학습 직후</text>
            <text x="118" y="109" fontSize="8.5" fill="var(--hp-warn)" fontWeight="700" textAnchor="middle">
              24시간(D+1)
            </text>
            <text x="240" y="109" fontSize="8.5" fill="var(--hp-text-3)" textAnchor="middle">3일</text>
            <text x="355" y="109" fontSize="8.5" fill="var(--hp-text-3)" textAnchor="end">7일</text>
          </svg>
        </div>

        {forgettingTimeline.length === 0 ? (
          <div className="rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)] p-4 text-center text-xs text-[var(--hp-text-3)]">
            첫 단원을 완료하면 에빙하우스 복습 골든타임 알림 카드가 여기에 표시됩니다.
          </div>
        ) : (
          <div className="space-y-2">
            {forgettingTimeline.map((item) => {
              const badgeClass =
                item.urgency === "DUE_NOW"
                  ? "bg-rose-500/15 text-rose-600 dark:text-rose-400"
                  : item.urgency === "TOMORROW"
                    ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                    : "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400";
              return (
                <div
                  key={item.detailCode}
                  className="rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)] p-3 flex items-center justify-between gap-2.5"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${badgeClass}`}>
                        {item.reviewLabel}
                      </span>
                      <span className="text-[10.5px] hp-tabular text-[var(--hp-text-3)]">
                        {item.completedRounds}R · 추정 기억 {item.estimatedRetentionPct}%
                      </span>
                    </div>
                    <div className="text-xs font-bold text-[var(--hp-text)] truncate">
                      [{item.subjectShort}] {item.title}
                    </div>
                    <div className="h-1.5 rounded-full bg-[var(--hp-surface-2)] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-emerald-500"
                        style={{ width: `${item.estimatedRetentionPct}%` }}
                      />
                    </div>
                  </div>
                  <Link
                    href={`/study/desk?chapter=${item.detailCode}&stage=${encodeURIComponent(report.stage)}`}
                    className="min-h-[38px] px-3 rounded-xl bg-[var(--hp-surface)] border border-[var(--hp-border-strong)] hover:border-[var(--hp-brand)] text-[11px] font-bold text-[var(--hp-text)] inline-flex items-center gap-1 shrink-0"
                  >
                    <span>기억 방어</span>
                    <ArrowRight className="w-3 h-3" />
                  </Link>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* ⑥ 2차 30단원 영토 정복 보드 + 15분 컷 추천 + 객관식/주관식 듀얼 비교 */}
      <section className="rounded-2xl bg-[var(--hp-surface)] border border-[var(--hp-border)] p-4 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[var(--hp-text)] flex items-center gap-1.5">
              <MapIcon className="w-4 h-4 text-[var(--hp-brand)]" />
              <span>{report.stage === "ALL" ? "전범위" : report.stage} 단원 영토 정복 보드</span>
            </h3>
            <p className="text-[11px] text-[var(--hp-text-3)]">
              교두보 {report.completedChapterCount}곳 점령 완료 · 타일을 탭해 상세 확인
            </p>
          </div>
          <span className="text-xs font-bold hp-tabular text-[var(--hp-brand)]">
            {report.completedChapterCount}/{report.totalChapterCount}
          </span>
        </div>

        {/* 과목별 정복 타일 보드 */}
        <div className="space-y-3">
          {groupedBySubject.map(([subj, items]) => (
            <div key={subj} className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-[var(--hp-text-2)]">
                <span className="font-semibold">{subj}</span>
                <span className="hp-tabular text-[var(--hp-text-3)]">
                  {items.filter((i) => i.status === "COMPLETED_1R" || i.status === "MASTERED").length}/
                  {items.length} 완료
                </span>
              </div>
              <div className="grid grid-cols-8 sm:grid-cols-8 gap-1.5">
                {items.map((ch, idx) => {
                  const isSel = selectedTile?.detailCode === ch.detailCode;
                  const tileClass =
                    ch.status === "MASTERED"
                      ? "bg-emerald-500 text-white border-emerald-400"
                      : ch.status === "COMPLETED_1R"
                        ? "bg-amber-400/90 text-slate-950 border-amber-500"
                        : ch.status === "IN_PROGRESS"
                          ? "bg-[var(--hp-brand-soft)] text-[var(--hp-brand)] border-[var(--hp-brand)]"
                          : "bg-[var(--hp-surface-2)] text-[var(--hp-text-3)] border-transparent";
                  return (
                    <button
                      key={ch.detailCode}
                      type="button"
                      onClick={() => setSelectedTile(ch)}
                      title={`${ch.title} (${CHAPTER_STATUS_META[ch.status].label})`}
                      className={`h-9 rounded-lg border text-[11px] font-bold hp-tabular flex items-center justify-center transition ${tileClass} ${
                        isSel ? "ring-2 ring-[var(--hp-text)] scale-105" : ""
                      }`}
                    >
                      {String(idx + 1).padStart(2, "0")}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {/* 선택 타일 상세 팝오버 */}
        {selectedTile && (
          <div className="rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border-strong)] p-3 flex items-center justify-between gap-2.5">
            <div className="min-w-0 space-y-0.5">
              <div className="text-xs font-bold text-[var(--hp-text)] truncate">
                {selectedTile.title}
              </div>
              <div className="text-[11px] hp-tabular text-[var(--hp-text-2)]">
                풀이 {selectedTile.solvedCount}/{selectedTile.totalQuestions}제 · 순수{" "}
                {selectedTile.trueSkillScore !== null ? `${selectedTile.trueSkillScore}점` : "미측정"} ·{" "}
                {formatStudyDurationKo(selectedTile.totalSolveMs + selectedTile.totalReviewMs)}
              </div>
            </div>
            <Link
              href={`/study/desk?chapter=${selectedTile.detailCode}&stage=${encodeURIComponent(report.stage)}`}
              className="min-h-[38px] px-3 rounded-xl hp-cta-brand text-[11px] font-bold inline-flex items-center gap-1 shrink-0"
            >
              <span>출격</span>
              <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
        )}

        {/* 객관식 vs 2차 주관식 듀얼 실력 게이지 */}
        <div className="rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)] p-3 space-y-2">
          <div className="text-xs font-bold text-[var(--hp-text)] flex items-center gap-1.5">
            <Compass className="w-3.5 h-3.5 text-[var(--hp-brand)]" />
            <span>객관식 vs 2차 주관식 듀얼 진단</span>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs hp-tabular">
            <div className="rounded-lg bg-[var(--hp-surface)] border border-[var(--hp-border)] p-2.5 space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-[var(--hp-text-2)]">객관식</span>
                <span className="text-[var(--hp-text-3)]">{objective.solved}제</span>
              </div>
              <div className="text-base font-bold text-[var(--hp-text)]">
                {objective.trueScore !== null ? `순수 ${objective.trueScore}점` : "미풀이"}
              </div>
              <div className="text-[10.5px] text-[var(--hp-text-3)]">
                표면 {objective.rawPct ?? "-"}% · 평균 {objective.avgSec ?? "-"}초
              </div>
            </div>
            <div className="rounded-lg bg-[var(--hp-surface)] border border-[var(--hp-border)] p-2.5 space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-[var(--hp-brand)]">2차 주관식</span>
                <span className="text-[var(--hp-text-3)]">{subjective.solved}제</span>
              </div>
              <div className="text-base font-bold text-[var(--hp-brand)]">
                {subjective.trueScore !== null ? `순수 ${subjective.trueScore}점` : "미풀이"}
              </div>
              <div className="text-[10.5px] text-[var(--hp-text-3)]">
                표면 {subjective.rawPct ?? "-"}% · 평균 {subjective.avgSec ?? "-"}초
              </div>
            </div>
          </div>
        </div>

        {/* 다음 15분 컷 최단 정복 추천 단원 */}
        {territory.quickWinChapter && (
          <Link
            href={`/study/desk?chapter=${territory.quickWinChapter.detailCode}&stage=${encodeURIComponent(report.stage)}`}
            className="rounded-xl bg-emerald-500/10 border border-emerald-500/35 p-3 flex items-center justify-between gap-2.5 hover:border-emerald-500 transition"
          >
            <div className="min-w-0 space-y-0.5">
              <div className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                <Rocket className="w-3.5 h-3.5" />
                <span>다음 최단 정복 추천 · {territory.quickWinChapter.totalQuestions}제 (15분 컷)</span>
              </div>
              <div className="text-xs font-bold text-[var(--hp-text)] truncate">
                [{territory.quickWinChapter.subjectShort}] {territory.quickWinChapter.title}
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          </Link>
        )}
      </section>
    </div>
  );
}
