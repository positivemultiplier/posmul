"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  History,
  Layers,
  Sparkles,
  StickyNote,
} from "lucide-react";
import type {
  AttemptHistoryItem,
  DeskDiagnosis,
  DeskQuestionItem,
  DeskTelemetrySummary,
} from "@/domain/desk/desk-types";
import { DIAGNOSIS_META, formatElapsedCompact } from "@/domain/desk/telemetry-policy";
import type { TheorySheetTarget } from "@/components/study/theory-bottom-sheet";
import { DeskNoteFeedbackTab } from "./DeskNoteFeedbackTab";

type DockTab = "explain" | "history" | "note";
const OPTION_CIRCLES = ["①", "②", "③", "④", "⑤"] as const;

interface DeskSideDockProps {
  question: DeskQuestionItem;
  checked: boolean;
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
  onOpenTheory: (target: TheorySheetTarget) => void;
  onSubmitFeedback: (
    category: "LAW_AMENDED" | "TYPO_OR_ANSWER" | "UX_IDEA" | "OTHER",
    note: string
  ) => Promise<string>;
}

export function DeskSideDock({
  question,
  checked,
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
  onOpenTheory,
  onSubmitFeedback,
}: DeskSideDockProps) {
  const [tab, setTab] = useState<DockTab>("explain");
  const diagMeta = lastDiagnosis ? DIAGNOSIS_META[lastDiagnosis] : null;

  return (
    <aside className="flex flex-col gap-3 min-w-0">
      {/* ① 실시간 거품 제거 합격 스코어보드 */}
      <section className="rounded-2xl bg-[var(--hp-surface)] border border-[var(--hp-border)] p-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[var(--hp-text)]">
            거품 제거 실력 진단
          </span>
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

        {/* 선지 O·△·X 메타인지 정밀 분석 (함정 속음 vs 과잉 의심 · 약점 O/X 직결) */}
        <div className="pt-2.5 border-t border-[var(--hp-border)] space-y-2">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-semibold text-[var(--hp-text)]">
              선지 O·△·X 메타인지 분석
            </span>
            <span className="hp-tabular text-[var(--hp-text-3)]">
              판정 {summary.verdictAnalytics.totalJudged}선지 · 완승 {summary.verdictAnalytics.cleanSweepCount}제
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

        <div className="p-3.5 space-y-3 max-h-[540px] overflow-y-auto">
          {tab === "explain" && (
            <>
              {!checked ? (
                <div className="space-y-3">
                  <div className="rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)] p-3.5 space-y-2">
                    <div className="flex items-center justify-between text-xs font-semibold text-[var(--hp-text)]">
                      <span>출제 이유</span>
                      <span className="px-2 py-0.5 rounded-md bg-[var(--hp-brand-soft)] text-[var(--hp-brand)] text-[11px]">
                        {question.reasonTag}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--hp-text-2)] leading-relaxed">
                      지문 속 숫자·기한·주체를 <strong>손가락으로 톡 탭</strong>해 형광펜을 칠하고,
                      각 보기 옆 <strong>O · △ · X</strong>로 맞음·긴가민가·틀림을 체크하며 풀어보세요.
                      채점 즉시 선지 착각과 함정 속음 성향까지 자동 분석합니다.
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
                <div className="space-y-3">
                  {diagMeta && (
                    <div
                      className={`rounded-xl p-3.5 border space-y-1.5 ${
                        diagMeta.tone === "success"
                          ? "bg-[var(--hp-success-soft)] border-[var(--hp-success)]/35"
                          : diagMeta.tone === "warn"
                            ? "bg-[var(--hp-warn-soft)] border-[var(--hp-warn)]/40"
                            : diagMeta.tone === "danger"
                              ? "bg-[var(--hp-danger-soft)] border-[var(--hp-danger)]/40"
                              : "bg-[var(--hp-brand-soft)] border-[var(--hp-brand-border)]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-[var(--hp-text)] flex items-center gap-1.5">
                          {diagMeta.tone === "success" ? (
                            <CheckCircle2 className="w-4 h-4 text-[var(--hp-success)]" />
                          ) : (
                            <AlertTriangle className="w-4 h-4 text-[var(--hp-danger)]" />
                          )}
                          <span>{diagMeta.label}</span>
                        </span>
                        <span className="text-[11px] hp-tabular text-[var(--hp-text-2)] flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          <span>{formatElapsedCompact(lastActiveMs)}</span>
                          {selectionChanges > 0 && <span>· 번복 {selectionChanges}회</span>}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--hp-text-2)] leading-relaxed">
                        {diagMeta.description}
                      </p>
                      {grantedPmp > 0 && (
                        <div className="text-[11px] font-semibold text-[var(--hp-brand)]">
                          성실 풀이 검증 완료 · +{grantedPmp} PMP 적립
                        </div>
                      )}
                    </div>
                  )}

                  {question.amendedNote && (
                    <div className="rounded-xl bg-[var(--hp-success-soft)] border border-[var(--hp-success)]/30 p-3 text-xs text-[var(--hp-text)]">
                      <div className="font-semibold text-[var(--hp-success)] mb-0.5">
                        개정법령 반영 노트
                      </div>
                      <p className="leading-relaxed">{question.amendedNote}</p>
                    </div>
                  )}

                  {question.questionType === "SUBJECTIVE" && question.subjectiveAnswer && (
                    <div className="rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border-strong)] p-3 space-y-1">
                      <div className="text-[11px] font-semibold text-[var(--hp-text-3)]">
                        공식 주관식 모범답안
                      </div>
                      <div className="text-sm font-bold text-[var(--hp-success)]">
                        {question.subjectiveAnswer}
                      </div>
                    </div>
                  )}

                  {question.options.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-xs font-semibold text-[var(--hp-text)]">
                        선지별 핵심 교정 · 법령 근거
                      </div>
                      {question.options.map((opt) => (
                        <div
                          key={opt.id}
                          className="rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)] p-3 space-y-1.5 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-bold text-[var(--hp-text)]">
                                {OPTION_CIRCLES[opt.optionNumber - 1] || `${opt.optionNumber}.`}
                              </span>
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10.5px] font-semibold ${
                                  opt.isCorrect
                                    ? "bg-[var(--hp-success-soft)] text-[var(--hp-success)]"
                                    : "bg-[var(--hp-danger-soft)] text-[var(--hp-danger)]"
                                }`}
                              >
                                {opt.isCorrect ? "옳음(O)" : "틀림(X)"}
                              </span>
                              {opt.repeatCount >= 2 && (
                                <span className="px-1.5 py-0.5 rounded bg-[var(--hp-surface)] border border-[var(--hp-border)] text-[10.5px] hp-tabular text-[var(--hp-text-2)]">
                                  {opt.repeatCount}회 빈출
                                </span>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                onOpenTheory({
                                  subject: question.subject,
                                  detailCode: question.detailCode,
                                  sectionCode: opt.theorySectionCode,
                                  chapterTitle: question.chapterTitle,
                                  statement: opt.optionText,
                                  isCorrectStatement: opt.isCorrect,
                                  citation: opt.legalCitation,
                                  trapSummary: opt.trapSummary,
                                })
                              }
                              className="px-2 py-1 rounded-lg border border-[var(--hp-border)] text-[11px] text-[var(--hp-text-2)] hover:text-[var(--hp-text)] flex items-center gap-1"
                            >
                              <BookOpen className="w-3 h-3" />
                              <span>이론</span>
                            </button>
                          </div>

                          {opt.trapSummary && (
                            <p className="text-[var(--hp-text-2)] leading-relaxed">
                              {opt.trapSummary}
                            </p>
                          )}
                          {opt.legalCitation && (
                            <div className="text-[11px] text-[var(--hp-text-3)]">
                              근거: {opt.legalCitation}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {tab === "history" && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[var(--hp-text)]">
                  내 회독 성장 블랙박스
                </span>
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
