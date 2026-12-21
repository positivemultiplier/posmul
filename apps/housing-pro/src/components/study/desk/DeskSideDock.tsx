"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, History, Layers, Sparkles, StickyNote } from "lucide-react";
import type {
  AttemptHistoryItem,
  DeskDetailedExplanation,
  DeskDiagnosis,
  DeskQuestionItem,
  DeskTelemetrySummary,
  OptionVerdict,
} from "@/domain/desk/desk-types";
import { DIAGNOSIS_META, formatElapsedCompact } from "@/domain/desk/telemetry-policy";
import { formatStudyDurationKo } from "@/domain/desk/study-time-policy";
import type { TheorySheetTarget } from "@/components/study/theory-bottom-sheet";
import { DeskNoteFeedbackTab } from "./DeskNoteFeedbackTab";
import { DeskExplainSection } from "./DeskExplainSection";

type DockTab = "explain" | "history" | "note";

interface DeskSideDockProps {
  question: DeskQuestionItem;
  checked: boolean;
  isBoxCombo: boolean;
  boxVerdicts: Record<string, OptionVerdict>;
  lastDiagnosis: DeskDiagnosis | null;
  lastActiveMs: number;
  selectionChanges: number;
  grantedPmp: number;
  summary: DeskTelemetrySummary;
  stickyNote: string;
  onChangeStickyNote: (val: string) => void;
  onSaveStickyNote: () => void;
  savingTrace: boolean;
  compareAttemptId: string | null;
  onSelectCompareAttempt: (attempt: AttemptHistoryItem | null) => void;
  onExplanationLoaded: (questionId: string, explanation: DeskDetailedExplanation) => void;
  onOpenTheory: (target: TheorySheetTarget) => void;
  onSubmitFeedback: (
    category: "LAW_AMENDED" | "TYPO_OR_ANSWER" | "UX_IDEA" | "OTHER",
    note: string
  ) => Promise<string>;
}

export function DeskSideDock({
  question,
  checked,
  isBoxCombo,
  boxVerdicts,
  lastDiagnosis,
  lastActiveMs,
  selectionChanges,
  grantedPmp,
  summary,
  stickyNote,
  onChangeStickyNote,
  onSaveStickyNote,
  savingTrace,
  compareAttemptId,
  onSelectCompareAttempt,
  onExplanationLoaded,
  onOpenTheory,
  onSubmitFeedback,
}: DeskSideDockProps) {
  const [tab, setTab] = useState<DockTab>("explain");

  return (
    <aside className="flex flex-col gap-3 min-w-0">
      {/* ① 실시간 거품 제거 합격 스코어보드 + 선지 O·△·X 메타인지 분석 */}
      <section className="rounded-2xl bg-[var(--hp-surface)] border border-[var(--hp-border)] p-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[var(--hp-text)]">거품 제거 실력 진단</span>
          <span className="text-[11px] hp-tabular text-[var(--hp-text-3)]">
            목표 {summary.targetPassScore}점 · 누적 {summary.uniqueSolvedCount}/{summary.totalCatalogCount}제
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)] p-2.5">
            <div className="text-[10.5px] text-[var(--hp-text-3)]">표면 점수</div>
            <div className="text-lg font-bold hp-tabular text-[var(--hp-text)]">
              {summary.rawAccuracyPct !== null ? `${summary.rawAccuracyPct}점` : "-"}
            </div>
          </div>
          <div className="rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-brand-border)] p-2.5">
            <div className="text-[10.5px] text-[var(--hp-brand)] font-medium">순수 실력</div>
            <div className="text-lg font-bold hp-tabular text-[var(--hp-brand)]">
              {summary.trueSkillScore !== null ? `${summary.trueSkillScore}점` : "-"}
            </div>
          </div>
          <div className="rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)] p-2.5">
            <div className="text-[10.5px] text-[var(--hp-text-3)]">거품 · 평균시간</div>
            <div className="text-sm font-semibold hp-tabular text-[var(--hp-text)] mt-0.5">
              -{summary.bubbleGap}점 · {summary.avgActiveMs > 0 ? formatElapsedCompact(summary.avgActiveMs) : "-"}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-4 gap-1.5 text-center text-[10.5px] hp-tabular">
          <div className="py-1 rounded-lg bg-[var(--hp-success-soft)] text-[var(--hp-success)] font-medium">
            실력 {summary.counts.realSkill}
          </div>
          <div className="py-1 rounded-lg bg-[var(--hp-warn-soft)] text-[var(--hp-warn)] font-medium">
            위장 {summary.counts.disguised}
          </div>
          <div className="py-1 rounded-lg bg-[var(--hp-danger-soft)] text-[var(--hp-danger)] font-medium">
            착각 {summary.counts.illusion}
          </div>
          <div className="py-1 rounded-lg bg-[var(--hp-surface-2)] text-[var(--hp-text-2)] font-medium">
            보완 {summary.counts.unlearned}
          </div>
        </div>

        <div className="flex items-center justify-between text-[11px] hp-tabular text-[var(--hp-text-2)] bg-[var(--hp-bg)] border border-[var(--hp-border)] rounded-xl px-3 py-1.5">
          <span className="font-semibold text-[var(--hp-text)]">누적 총 학습</span>
          <span>
            {formatStudyDurationKo(summary.totalSolveMs + summary.totalReviewMs)} (풀이{" "}
            {formatStudyDurationKo(summary.totalSolveMs)} · 복기{" "}
            {formatStudyDurationKo(summary.totalReviewMs)})
          </span>
        </div>

        {/* 선지 O·△·X 메타인지 정밀 분석 */}
        <div className="pt-2.5 border-t border-[var(--hp-border)] space-y-2">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-semibold text-[var(--hp-text)]">선지 O·△·X 메타인지 분석</span>
            <span className="hp-tabular text-[var(--hp-text-3)]">
              판정 {summary.verdictAnalytics.totalJudged}건 · 완승 {summary.verdictAnalytics.cleanSweepCount}제
            </span>
          </div>

          <div className="grid grid-cols-4 gap-1.5 text-center text-[10.5px] hp-tabular">
            <div className="py-1.5 px-1 rounded-lg bg-[var(--hp-bg)] border border-[var(--hp-border)]">
              <div className="text-[9.5px] text-[var(--hp-text-3)]">선지판독</div>
              <div className="font-bold text-[var(--hp-brand)]">
                {summary.verdictAnalytics.verdictAccuracyPct !== null
                  ? `${summary.verdictAnalytics.verdictAccuracyPct}%`
                  : "-"}
              </div>
            </div>
            <div className="py-1.5 px-1 rounded-lg bg-[var(--hp-bg)] border border-[var(--hp-border)]">
              <div className="text-[9.5px] text-[var(--hp-text-3)]">함정속음</div>
              <div className="font-bold text-[var(--hp-danger)]">
                {summary.verdictAnalytics.trapFooledCount}
              </div>
            </div>
            <div className="py-1.5 px-1 rounded-lg bg-[var(--hp-bg)] border border-[var(--hp-border)]">
              <div className="text-[9.5px] text-[var(--hp-text-3)]">과잉의심</div>
              <div className="font-bold text-[var(--hp-orange)]">
                {summary.verdictAnalytics.overDoubtCount}
              </div>
            </div>
            <div className="py-1.5 px-1 rounded-lg bg-[var(--hp-bg)] border border-[var(--hp-border)]">
              <div className="text-[9.5px] text-[var(--hp-text-3)]">세모(△)</div>
              <div className="font-bold text-[var(--hp-warn)]">
                {summary.verdictAnalytics.triangleCount}
              </div>
            </div>
          </div>

          <p className="text-[11px] text-[var(--hp-text-2)] leading-snug">
            {summary.verdictAnalytics.biasAdvice}
          </p>

          {(summary.verdictAnalytics.triangleCount > 0 ||
            summary.verdictAnalytics.trapFooledCount + summary.verdictAnalytics.overDoubtCount > 0) && (
            <Link
              href="/study/ox?mode=weak"
              className="w-full min-h-[36px] px-3 rounded-xl bg-[var(--hp-brand-soft)] border border-[var(--hp-brand-border)] text-[11px] font-bold text-[var(--hp-brand)] flex items-center justify-between transition hover:brightness-95"
            >
              <span>△·착각 선지 1문장 O/X 바로 복습</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          )}
        </div>
      </section>

      {/* ② 우측 사이드 독 3탭 */}
      <section className="rounded-2xl bg-[var(--hp-surface)] border border-[var(--hp-border)] flex flex-col overflow-hidden">
        <div className="grid grid-cols-3 gap-1 p-1.5 bg-[var(--hp-bg)] border-b border-[var(--hp-border)]">
          {(
            [
              { id: "explain", label: "해설·진단", icon: Sparkles },
              { id: "history", label: `회독(${question.history.length})`, icon: History },
              { id: "note", label: "메모·제보", icon: StickyNote },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`min-h-[42px] px-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
                  active
                    ? "bg-[var(--hp-surface)] text-[var(--hp-brand)] shadow-sm border border-[var(--hp-border)]"
                    : "text-[var(--hp-text-2)] hover:text-[var(--hp-text)]"
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>

        <div className="p-3.5 space-y-3 max-h-[580px] overflow-y-auto">
          {tab === "explain" &&
            (!checked ? (
              <div className="space-y-3">
                <div className="rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)] p-3.5 space-y-2">
                  <div className="flex items-center justify-between text-xs font-semibold text-[var(--hp-text)]">
                    <span>출제 이유</span>
                    <span className="px-2 py-0.5 rounded-md bg-[var(--hp-brand-soft)] text-[var(--hp-brand)] text-[11px]">
                      {question.reasonTag}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--hp-text-2)] leading-relaxed">
                    {isBoxCombo
                      ? "박스 ㄱ·ㄴ·ㄷ·ㄹ 각 항목 옆에 O · △ · X를 체크하면 일치하는 조합 번호를 자동으로 표시해 드립니다. 채점 즉시 항목별 법령 정밀 해설이 펼쳐집니다."
                      : "지문 속 숫자·기한·주체를 손가락으로 톡 탭해 형광펜을 칠하고, 각 보기 옆 O · △ · X로 맞음·긴가민가·틀림을 체크하며 풀어보세요."}
                  </p>
                </div>

                {stickyNote.trim() && (
                  <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3 space-y-1">
                    <div className="text-[11px] font-semibold text-[var(--hp-warn)]">
                      내가 남긴 포스트잇 메모
                    </div>
                    <p className="text-xs text-[var(--hp-text)] whitespace-pre-wrap leading-relaxed">
                      {stickyNote}
                    </p>
                  </div>
                )}

                {question.history.length > 0 && (
                  <div className="rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)] p-3 space-y-1.5">
                    <div className="text-[11px] font-semibold text-[var(--hp-text-2)]">
                      직전 회독 기록 ({question.history[0].attemptNo}회독)
                    </div>
                    <div className="flex items-center justify-between text-xs hp-tabular">
                      <span className="font-medium text-[var(--hp-text)]">
                        {DIAGNOSIS_META[question.history[0].diagnosis].label}
                      </span>
                      <span className="text-[var(--hp-text-3)]">
                        {formatElapsedCompact(question.history[0].activeMs)} · 번복{" "}
                        {question.history[0].selectionChanges}회
                      </span>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <DeskExplainSection
                question={question}
                lastDiagnosis={lastDiagnosis}
                lastActiveMs={lastActiveMs}
                selectionChanges={selectionChanges}
                grantedPmp={grantedPmp}
                boxVerdicts={boxVerdicts}
                onExplanationLoaded={onExplanationLoaded}
                onOpenTheory={onOpenTheory}
              />
            ))}

          {tab === "history" && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[var(--hp-text)]">내 회독 성장 블랙박스</span>
                {compareAttemptId && (
                  <button
                    type="button"
                    onClick={() => onSelectCompareAttempt(null)}
                    className="text-[11px] text-[var(--hp-brand)] font-semibold"
                  >
                    겹쳐보기 해제
                  </button>
                )}
              </div>

              {question.history.length === 0 ? (
                <div className="py-8 text-center text-xs text-[var(--hp-text-3)]">
                  아직 이 문항의 누적 회독 기록이 없습니다. 첫 풀이를 제출하면 시간·확신도·흔적이
                  타임라인으로 쌓입니다.
                </div>
              ) : (
                <div className="space-y-2">
                  {question.history.map((h) => {
                    const meta = DIAGNOSIS_META[h.diagnosis];
                    const selected = compareAttemptId === h.id;
                    return (
                      <button
                        key={h.id}
                        type="button"
                        onClick={() => onSelectCompareAttempt(selected ? null : h)}
                        className={`w-full text-left rounded-xl p-3 border transition space-y-1 ${
                          selected
                            ? "bg-sky-500/10 border-sky-500"
                            : "bg-[var(--hp-bg)] border-[var(--hp-border)] hover:border-[var(--hp-border-strong)]"
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs hp-tabular">
                          <span className="font-bold text-[var(--hp-text)] flex items-center gap-1.5">
                            <Layers className="w-3.5 h-3.5 text-sky-500" />
                            <span>
                              {h.attemptNo}회독 · {meta.label}
                            </span>
                          </span>
                          <span className="text-[11px] text-[var(--hp-text-3)]">
                            {new Date(h.createdAt).toLocaleDateString("ko-KR", {
                              month: "numeric",
                              day: "numeric",
                            })}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[11px] hp-tabular text-[var(--hp-text-2)]">
                          <span>
                            {h.selectedOption
                              ? `${h.selectedOption}번 선택`
                              : h.subjectiveInput || "응답"}{" "}
                            ·{" "}
                            {h.confidence === "SURE"
                              ? "확실"
                              : h.confidence === "GUESS"
                                ? "찍음"
                                : "애매"}
                          </span>
                          <span>
                            {formatElapsedCompact(h.activeMs)} · 번복 {h.selectionChanges}회
                          </span>
                        </div>
                        <div className="text-[10.5px] text-sky-600 dark:text-sky-400">
                          {selected
                            ? "좌측 시험지에 이 회독 흔적 겹쳐보는 중"
                            : "탭하면 이 회독의 형광펜 흔적 비교"}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {tab === "note" && (
            <DeskNoteFeedbackTab
              stickyNote={stickyNote}
              onChangeStickyNote={onChangeStickyNote}
              onSaveStickyNote={onSaveStickyNote}
              savingTrace={savingTrace}
              onSubmitFeedback={onSubmitFeedback}
            />
          )}
        </div>
      </section>
    </aside>
  );
}
