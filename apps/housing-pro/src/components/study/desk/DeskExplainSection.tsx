"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Clock,
  Loader2,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import type {
  DeskDetailedExplanation,
  DeskDiagnosis,
  DeskQuestionItem,
  OptionVerdict,
} from "@/domain/desk/desk-types";
import {
  DIAGNOSIS_META,
  evaluateOptionVerdict,
  formatElapsedCompact,
} from "@/domain/desk/telemetry-policy";
import {
  isGenericPlaceholderSummary,
  needsRichExplanation,
} from "@/domain/desk/explanation-policy";
import {
  extractBoxSubItems,
  inferBoxItemCorrectness,
  isBoxCombinationOptions,
} from "@/lib/box-items";
import type { TheorySheetTarget } from "@/components/study/theory-bottom-sheet";

const OPTION_CIRCLES = ["①", "②", "③", "④", "⑤"] as const;

interface DeskExplainSectionProps {
  question: DeskQuestionItem;
  lastDiagnosis: DeskDiagnosis | null;
  lastActiveMs: number;
  selectionChanges: number;
  grantedPmp: number;
  boxVerdicts: Record<string, OptionVerdict>;
  onExplanationLoaded: (questionId: string, explanation: DeskDetailedExplanation) => void;
  onOpenTheory: (target: TheorySheetTarget) => void;
}

/**
 * 채점 직후 우측 해설·진단 패널:
 * - 껍데기 문구("핵심 요건 불일치 오답 선지입니다") 대신 RAG(2차 법령 이론 원문)+AI 정밀 해설을 자동 생성 & DB 영구 캐싱
 * - 조합형(ㄱ·ㄴ·ㄷ·ㄹ)은 번호 선지 대신 ㄱ·ㄴ·ㄷ·ㄹ 항목별 상세 정오 해설 표시
 */
export function DeskExplainSection({
  question,
  lastDiagnosis,
  lastActiveMs,
  selectionChanges,
  grantedPmp,
  boxVerdicts,
  onExplanationLoaded,
  onOpenTheory,
}: DeskExplainSectionProps) {
  const [loadingAi, setLoadingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const requestedQIdRef = useRef<string | null>(null);

  const boxItems = useMemo(
    () => (question.questionType === "OBJECTIVE" ? extractBoxSubItems(question.boxContent) : []),
    [question.questionType, question.boxContent]
  );
  const isBoxCombo = useMemo(
    () =>
      question.questionType === "OBJECTIVE" &&
      boxItems.length >= 2 &&
      isBoxCombinationOptions(question.options),
    [question.questionType, boxItems.length, question.options]
  );
  const boxCorrectness = useMemo(() => {
    if (!isBoxCombo) return null;
    return inferBoxItemCorrectness(
      question.questionText,
      boxItems,
      question.options,
      question.correctOptions,
      question.isNegativeQuestion
    );
  }, [isBoxCombo, question, boxItems]);

  const shouldFetchRich = useMemo(
    () =>
      needsRichExplanation({
        questionType: question.questionType,
        isBoxCombo,
        options: question.options,
        detailedExplanation: question.detailedExplanation,
      }),
    [question.questionType, isBoxCombo, question.options, question.detailedExplanation]
  );

  const requestExplain = useCallback(
    async (force = false) => {
      setLoadingAi(true);
      setAiError(null);
      try {
        const res = await fetch("/api/desk/explain", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ questionId: question.id, force }),
        });
        const data = (await res.json()) as {
          success?: boolean;
          explanation?: DeskDetailedExplanation;
          error?: string;
        };
        if (res.ok && data.success && data.explanation) {
          onExplanationLoaded(question.id, data.explanation);
        } else {
          setAiError(data.error || "정밀 해설을 불러오지 못했습니다.");
        }
      } catch {
        setAiError("네트워크 오류로 정밀 해설을 불러오지 못했습니다.");
      } finally {
        setLoadingAi(false);
      }
    },
    [question.id, onExplanationLoaded]
  );

  useEffect(() => {
    if (!shouldFetchRich) return;
    if (requestedQIdRef.current === question.id) return;
    requestedQIdRef.current = question.id;
    void requestExplain(false);
  }, [question.id, shouldFetchRich, requestExplain]);

  const diagMeta = lastDiagnosis ? DIAGNOSIS_META[lastDiagnosis] : null;
  const detail = question.detailedExplanation;

  return (
    <div className="space-y-3">
      {/* 1. 메타인지 진단 배너 */}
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
          <p className="text-xs text-[var(--hp-text-2)] leading-relaxed">{diagMeta.description}</p>
          {grantedPmp > 0 && (
            <div className="text-[11px] font-semibold text-[var(--hp-brand)]">
              성실 풀이 검증 완료 · +{grantedPmp} PMP 적립
            </div>
          )}
        </div>
      )}

      {/* 2. 개정법령 주의 노트 */}
      {question.amendedNote && (
        <div className="rounded-xl bg-[var(--hp-success-soft)] border border-[var(--hp-success)]/30 p-3 text-xs text-[var(--hp-text)]">
          <div className="font-semibold text-[var(--hp-success)] mb-0.5">개정법령 반영 노트</div>
          <p className="leading-relaxed">{question.amendedNote}</p>
        </div>
      )}

      {/* 3. 정밀 해설 로딩 / 핵심 출제 포인트 */}
      {loadingAi ? (
        <div className="rounded-xl bg-[var(--hp-brand-soft)] border border-[var(--hp-brand-border)] p-4 flex items-center gap-2.5 text-xs text-[var(--hp-brand)] font-semibold">
          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
          <span>2차 법령 이론 원문 기반으로 1타 정밀 해설을 생성하고 영구 캐싱 중...</span>
        </div>
      ) : (
        <div className="rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border-strong)] p-3 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-[var(--hp-brand)] flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5" />
              <span>핵심 출제 포인트</span>
            </span>
            <button
              type="button"
              onClick={() => void requestExplain(true)}
              className="px-2 py-1 rounded-lg border border-[var(--hp-border)] text-[10.5px] font-semibold text-[var(--hp-text-2)] hover:text-[var(--hp-text)] flex items-center gap-1"
              title="최신 법령 원문 기준으로 정밀 해설을 다시 생성"
            >
              <RefreshCw className="w-3 h-3" />
              <span>해설 보강</span>
            </button>
          </div>
          <p className="text-xs text-[var(--hp-text)] leading-relaxed">
            {detail?.coreTakeaway ||
              (aiError ?? "우측 상단 '해설 보강' 버튼을 누르면 선지별 정밀 법령 해설이 생성됩니다.")}
          </p>
        </div>
      )}

      {/* 4A. 주관식 상세 해설 */}
      {question.questionType === "SUBJECTIVE" && (
        <div className="rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border-strong)] p-3.5 space-y-2">
          <div>
            <div className="text-[11px] font-semibold text-[var(--hp-text-3)]">
              공식 주관식 모범답안
            </div>
            <div className="text-sm font-bold text-[var(--hp-success)] mt-0.5">
              {question.subjectiveAnswer || "모범답안 확인 필요"}
            </div>
          </div>
          {detail?.subjectiveExplain && (
            <p className="text-xs text-[var(--hp-text-2)] leading-relaxed pt-2 border-t border-[var(--hp-border)]">
              {detail.subjectiveExplain}
            </p>
          )}
        </div>
      )}

      {/* 4B. 조합형(ㄱ·ㄴ·ㄷ·ㄹ) 항목별 정밀 해설 */}
      {isBoxCombo && (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-[var(--hp-text)]">
              보기 항목별(ㄱ·ㄴ·ㄷ·ㄹ) 정밀 해설
            </span>
            <button
              type="button"
              onClick={() =>
                onOpenTheory({
                  subject: question.subject,
                  detailCode: question.detailCode,
                  chapterTitle: question.chapterTitle,
                  statement: question.questionText,
                })
              }
              className="px-2 py-1 rounded-lg border border-[var(--hp-border)] text-[11px] text-[var(--hp-text-2)] hover:text-[var(--hp-text)] flex items-center gap-1"
            >
              <BookOpen className="w-3 h-3" />
              <span>단원 이론</span>
            </button>
          </div>

          {boxItems.map((item) => {
            const boxExp = detail?.boxItemExplains?.[item.label];
            const isTrue = boxExp?.isTrue ?? boxCorrectness?.[item.label];
            const userV = boxVerdicts[item.label];
            const verdictEval =
              userV && typeof isTrue === "boolean" ? evaluateOptionVerdict(userV, isTrue) : null;

            return (
              <div
                key={item.label}
                className="rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)] p-3 space-y-1.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold text-[var(--hp-brand)]">{item.label}.</span>
                    {typeof isTrue === "boolean" && (
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10.5px] font-semibold ${
                          isTrue
                            ? "bg-[var(--hp-success-soft)] text-[var(--hp-success)]"
                            : "bg-[var(--hp-danger-soft)] text-[var(--hp-danger)]"
                        }`}
                      >
                        {isTrue ? "옳음 (O)" : "틀림 (X)"}
                      </span>
                    )}
                  </div>
                  {verdictEval && (
                    <span
                      className={`text-[10.5px] font-semibold ${
                        verdictEval.outcome === "EXACT"
                          ? "text-[var(--hp-success)]"
                          : verdictEval.outcome === "UNSURE"
                            ? "text-[var(--hp-warn)]"
                            : "text-[var(--hp-danger)]"
                      }`}
                    >
                      {verdictEval.badgeText}
                    </span>
                  )}
                </div>

                {boxExp?.summary ? (
                  <p className="text-[var(--hp-text)] leading-relaxed">{boxExp.summary}</p>
                ) : (
                  <p className="text-[var(--hp-text-3)]">
                    {loadingAi ? "항목별 해설 생성 중..." : "상단 '해설 보강'을 누르면 상세 해설이 채워집니다."}
                  </p>
                )}

                {boxExp?.citation && (
                  <div className="text-[11px] text-[var(--hp-text-3)]">근거: {boxExp.citation}</div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* 4C. 일반 5지선다 선지별 정밀 해설 (껍데기 문구 완전 차단!) */}
      {!isBoxCombo && question.options.length > 0 && (
        <div className="space-y-2">
          <div className="text-xs font-semibold text-[var(--hp-text)]">
            선지별 핵심 교정 · 법령 근거
          </div>
          {question.options.map((opt) => {
            const aiEntry = detail?.optionExplains?.[String(opt.optionNumber)];
            const cleanDbSummary = !isGenericPlaceholderSummary(opt.trapSummary)
              ? opt.trapSummary
              : null;
            const summaryText = aiEntry?.summary || cleanDbSummary;
            const citationText = aiEntry?.citation || opt.legalCitation;

            return (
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
                        citation: citationText,
                        trapSummary: summaryText,
                      })
                    }
                    className="px-2 py-1 rounded-lg border border-[var(--hp-border)] text-[11px] text-[var(--hp-text-2)] hover:text-[var(--hp-text)] flex items-center gap-1"
                  >
                    <BookOpen className="w-3 h-3" />
                    <span>이론</span>
                  </button>
                </div>

                {summaryText ? (
                  <p className="text-[var(--hp-text)] leading-relaxed">{summaryText}</p>
                ) : (
                  <p className="text-[var(--hp-text-3)]">
                    {loadingAi
                      ? "선지 정밀 해설 생성 중..."
                      : "상단 '해설 보강' 또는 우측 '이론' 버튼으로 상세 근거를 확인하세요."}
                  </p>
                )}

                {citationText && (
                  <div className="text-[11px] text-[var(--hp-text-3)]">근거: {citationText}</div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* 5. 비로그인·오프라인 폴백 단원 공식 법령 요약 원문 */}
      {detail?.theoryExcerpt && (
        <div className="rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)] p-3 space-y-1.5">
          <div className="text-[11px] font-semibold text-[var(--hp-brand)]">
            해당 단원 핵심 법령 요약 원문
          </div>
          <p className="text-[11.5px] text-[var(--hp-text-2)] whitespace-pre-wrap leading-relaxed">
            {detail.theoryExcerpt}
          </p>
        </div>
      )}

      {/* 6. 법령 면책 고지 (Housing-Pro 필수 가드레일) */}
      <p className="text-[10.5px] text-[var(--hp-text-3)] leading-snug pt-1 border-t border-[var(--hp-border)]">
        본 해설은 학습 참고용이며, 최종 법령 기준 및 신고·집행 책임은 국가법령정보센터 원문 및
        관할 지자체 기준을 확인하시기 바랍니다.
      </p>
    </div>
  );
}
