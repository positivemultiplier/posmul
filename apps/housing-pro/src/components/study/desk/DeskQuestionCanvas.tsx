"use client";

import { useMemo } from "react";
import {
  ArrowRight,
  Check,
  Clock,
  Eraser,
  Eye,
  EyeOff,
  Highlighter,
  Pause,
  PenTool,
  Play,
  RotateCcw,
  Star,
} from "lucide-react";
import type {
  DeskConfidence,
  DeskQuestionItem,
  OptionVerdict,
  QuestionHighlightMap,
  SvgStroke,
} from "@/domain/desk/desk-types";
import { formatElapsedCompact } from "@/domain/desk/telemetry-policy";
import { formatStudyDurationKo } from "@/domain/desk/study-time-policy";
import type { DeskPauseReason } from "./useDeskTimer";
import { extractBoxSubItems, isBoxCombinationOptions } from "@/lib/box-items";
import { normalizeExamQuestionParts } from "@/domain/desk/exam-text-format";
import { HighlightableText } from "./HighlightableText";
import { SvgScratchpadOverlay } from "./SvgScratchpadOverlay";
import { DeskBoxVerdictPanel } from "./DeskBoxVerdictPanel";
import { DeskOptionList } from "./DeskOptionList";

interface DeskQuestionCanvasProps {
  question: DeskQuestionItem;
  indexInBatch: number;
  batchLength: number;
  progressLabel?: string;
  progressSubLabel?: string | null;
  activeMs: number;
  reviewMs: number;
  sessionTotalMs: number;
  pauseReason: DeskPauseReason;
  idleTrimmedNotice: boolean;
  onToggleManualPause: () => void;
  onResetCurrentPhaseTime: () => void;
  selectedOption: number | null;
  subjectiveInput: string;
  checked: boolean;
  isCorrect: boolean | null;
  optionVerdicts: Record<string, OptionVerdict>;
  boxVerdicts: Record<string, OptionVerdict>;
  highlights: QuestionHighlightMap;
  overlayHighlights: QuestionHighlightMap | null;
  showPriorOverlay: boolean;
  highlightMode: boolean;
  drawMode: boolean;
  strokeColor: string;
  svgStrokes: SvgStroke[];
  onToggleHighlightMode: () => void;
  onToggleDrawMode: () => void;
  onChangeStrokeColor: (color: string) => void;
  onUndoStroke: () => void;
  onClearStrokes: () => void;
  onAddStroke: (stroke: SvgStroke) => void;
  onTogglePriorOverlay: () => void;
  onToggleTokenHighlight: (zoneKey: string, tokenIndex: number) => void;
  onSelectOption: (optionNumber: number) => void;
  onToggleOptionVerdict: (optionId: string, verdict: OptionVerdict) => void;
  onToggleBoxVerdict: (label: string, verdict: OptionVerdict) => void;
  onChangeSubjectiveInput: (val: string) => void;
  onSubmitAnswer: (confidence: DeskConfidence) => void;
  onNextQuestion: () => void;
  submitting: boolean;
}

export function DeskQuestionCanvas({
  question,
  indexInBatch,
  batchLength,
  progressLabel,
  progressSubLabel,
  activeMs,
  reviewMs,
  sessionTotalMs,
  pauseReason,
  idleTrimmedNotice,
  onToggleManualPause,
  onResetCurrentPhaseTime,
  selectedOption,
  subjectiveInput,
  checked,
  isCorrect,
  optionVerdicts,
  boxVerdicts,
  highlights,
  overlayHighlights,
  showPriorOverlay,
  highlightMode,
  drawMode,
  strokeColor,
  svgStrokes,
  onToggleHighlightMode,
  onToggleDrawMode,
  onChangeStrokeColor,
  onUndoStroke,
  onClearStrokes,
  onAddStroke,
  onTogglePriorOverlay,
  onToggleTokenHighlight,
  onSelectOption,
  onToggleOptionVerdict,
  onToggleBoxVerdict,
  onChangeSubjectiveInput,
  onSubmitAnswer,
  onNextQuestion,
  submitting,
}: DeskQuestionCanvasProps) {
  const canSubmit =
    question.questionType === "OBJECTIVE"
      ? selectedOption !== null
      : subjectiveInput.trim().length > 0;

  const targetSec = question.questionType === "SUBJECTIVE" ? 90 : 75;
  const isOverTime = activeMs > targetSec * 1000;
  const activeOverlay = showPriorOverlay ? overlayHighlights : null;

  const normalizedParts = useMemo(
    () => normalizeExamQuestionParts(question.questionText, question.boxContent),
    [question.questionText, question.boxContent]
  );

  const normalizedQuestion = useMemo(
    () => ({
      ...question,
      questionText: normalizedParts.questionText,
      boxContent: normalizedParts.boxContent,
    }),
    [question, normalizedParts]
  );

  const isBoxCombo = useMemo(() => {
    if (question.questionType !== "OBJECTIVE") return false;
    const items = extractBoxSubItems(normalizedParts.boxContent);
    return items.length >= 2 && isBoxCombinationOptions(question.options);
  }, [question.questionType, normalizedParts.boxContent, question.options]);

  // 박스 조합형(ㄱ·ㄴ·ㄷ·ㄹ)에서 사용자가 체크한 O/X 조합과 일치하는 객관식 선지 자동 추천
  const suggestedComboOption = useMemo(() => {
    if (!isBoxCombo) return null;
    const boxItems = extractBoxSubItems(normalizedParts.boxContent);

    const isNeg =
      question.isNegativeQuestion ||
      /(옳지\s*않은|틀린\s*것|아닌\s*것|해당하지\s*않는|포함되지\s*않는|잘못\s*연결|바르지\s*않은)/.test(
        normalizedParts.questionText
      );
    const targetVerdict: OptionVerdict = isNeg ? "X" : "O";
    const markedCnt = boxItems.filter((it) => Boolean(boxVerdicts[it.label])).length;
    if (markedCnt === 0) return null;

    const targetLabels = boxItems
      .filter((it) => boxVerdicts[it.label] === targetVerdict)
      .map((it) => it.label);
    if (targetLabels.length === 0 && markedCnt < boxItems.length) return null;

    const matched = question.options.find((opt) => {
      const clean = opt.optionText.replace(/[\s,·ㆍ]/g, "");
      if (targetLabels.length === 0) return clean === "없음";
      const optLabels = Array.from(opt.optionText.matchAll(/[ㄱㄴㄷㄹㅁ]/g)).map((m) => m[0]);
      return (
        optLabels.length === targetLabels.length &&
        targetLabels.every((lbl, i) => optLabels[i] === lbl)
      );
    });
    return matched ? matched.optionNumber : null;
  }, [isBoxCombo, normalizedParts.boxContent, normalizedParts.questionText, question.isNegativeQuestion, question.options, boxVerdicts]);

  return (
    <section className="flex flex-col gap-3 min-w-0">
      {/* ① 손가락/정전식 펜 전용 툴바 */}
      <div className="rounded-2xl bg-[var(--hp-surface)] border border-[var(--hp-border)] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap min-w-0">
          <span className="px-2.5 py-1 rounded-lg bg-[var(--hp-brand-soft)] text-[var(--hp-brand)] text-xs font-bold hp-tabular">
            {progressLabel || `${indexInBatch + 1} / ${batchLength}`}
          </span>
          {progressSubLabel && (
            <span className="px-2 py-0.5 rounded-md bg-[var(--hp-surface-2)] text-[var(--hp-text-2)] text-[11px] font-semibold hp-tabular">
              {progressSubLabel}
            </span>
          )}
          <span className="px-2 py-1 rounded-lg bg-[var(--hp-surface-2)] text-[var(--hp-text)] text-xs font-semibold">
            {question.subject}
          </span>
          <span className="text-xs hp-tabular text-[var(--hp-text-2)]">
            {question.examYear}년 제{question.examRound}회 · {question.questionNumber}번
            {question.questionType === "SUBJECTIVE" ? " (주관식)" : ""}
          </span>
          <span className="px-2 py-0.5 rounded-md border border-[var(--hp-border-strong)] text-[11px] font-medium text-[var(--hp-text-2)]">
            {question.reasonTag}
          </span>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onToggleManualPause}
              className={`h-10 px-2.5 rounded-xl border flex items-center gap-1.5 text-xs font-bold hp-tabular transition ${
                pauseReason !== "NONE"
                  ? "bg-[var(--hp-surface-2)] border-[var(--hp-border-strong)] text-[var(--hp-text-3)]"
                  : checked
                    ? "bg-[var(--hp-brand-soft)] border-[var(--hp-brand-border)] text-[var(--hp-brand)]"
                    : isOverTime
                      ? "bg-[var(--hp-danger-soft)] border-[var(--hp-danger)]/40 text-[var(--hp-danger)]"
                      : "bg-[var(--hp-bg)] border-[var(--hp-border)] text-[var(--hp-text)]"
              }`}
              title={`클릭하여 일시정지/재개 · ${checked ? "해설·복기(60초 무입력 자동정지·회수, 최대 10분)" : `풀이 권장 ${targetSec}초(45초 무입력 자동정지·회수, 최대 5분)`}`}
            >
              {pauseReason === "MANUAL" ? (
                <Play className="w-3.5 h-3.5" />
              ) : pauseReason !== "NONE" ? (
                <Pause className="w-3.5 h-3.5" />
              ) : (
                <Clock className="w-3.5 h-3.5" />
              )}
              <span>{checked ? `복기 ${formatElapsedCompact(reviewMs)}` : `풀이 ${formatElapsedCompact(activeMs)}`}</span>
              {pauseReason === "IDLE" && <span className="text-[10px]">자리비움 제외</span>}
              {pauseReason === "MANUAL" && <span className="text-[10px]">일시정지</span>}
              {pauseReason === "CAPPED" && <span className="text-[10px]">상한</span>}
              {pauseReason === "NONE" && idleTrimmedNotice && (
                <span className="text-[10px] text-[var(--hp-warn)]">방치제외</span>
              )}
            </button>

            <button
              type="button"
              onClick={onResetCurrentPhaseTime}
              className="w-9 h-10 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] text-[var(--hp-text-3)] hover:text-[var(--hp-text)] flex items-center justify-center"
              title="딴짓한 현재 구간 시간 0초로 초기화"
              aria-label="현재 구간 시간 초기화"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>

            {sessionTotalMs >= 60_000 && (
              <span
                className="hidden sm:inline-flex h-10 px-2.5 rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)] items-center text-[11px] font-semibold hp-tabular text-[var(--hp-text-2)]"
                title="이번 세션 유효 누적 학습시간 (풀이 + 복기)"
              >
                세션 {formatStudyDurationKo(sessionTotalMs)}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={onToggleHighlightMode}
            className={`min-h-[42px] px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition ${
              highlightMode && !drawMode
                ? "bg-amber-400/25 border-amber-500 text-amber-800 dark:text-amber-200"
                : "bg-[var(--hp-bg)] border-[var(--hp-border)] text-[var(--hp-text-2)]"
            }`}
            title="손가락으로 단어를 톡 탭해 노랑→빨강 형광펜"
          >
            <Highlighter className="w-4 h-4" />
            <span>어절 형광펜</span>
          </button>

          <button
            type="button"
            onClick={onToggleDrawMode}
            className={`min-h-[42px] px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition ${
              drawMode
                ? "bg-[var(--hp-brand)] border-transparent text-white"
                : "bg-[var(--hp-bg)] border-[var(--hp-border)] text-[var(--hp-text-2)]"
            }`}
            title="켜면 화면 스크롤이 잠기고 손가락/정전식 펜으로 자유 낙서 가능"
          >
            <PenTool className="w-4 h-4" />
            <span>{drawMode ? "낙서 ON" : "펜 낙서"}</span>
          </button>

          {overlayHighlights && (
            <button
              type="button"
              onClick={onTogglePriorOverlay}
              className={`min-h-[42px] px-2.5 rounded-xl border text-xs font-semibold flex items-center gap-1 transition ${
                showPriorOverlay
                  ? "bg-sky-500/15 border-sky-500 text-sky-700 dark:text-sky-300"
                  : "bg-[var(--hp-bg)] border-[var(--hp-border)] text-[var(--hp-text-2)]"
              }`}
              title="이전 회독 때 형광펜 친 어절 겹쳐보기"
            >
              {showPriorOverlay ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
              <span className="hidden sm:inline">이전 흔적</span>
            </button>
          )}
        </div>
      </div>

      {/* 펜 낙서 ON 전용 미니 색상·지우개 바 */}
      {drawMode && (
        <div className="rounded-xl bg-[var(--hp-brand-soft)] border border-[var(--hp-brand-border)] px-3.5 py-2 flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-[var(--hp-brand)]">낙서 모드 (스크롤 잠금)</span>
            {["#E11D48", "#2563EB", "#059669", "#D97706"].map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => onChangeStrokeColor(c)}
                className={`w-7 h-7 rounded-full border-2 transition ${
                  strokeColor === c ? "border-[var(--hp-text)] scale-110" : "border-white/70"
                }`}
                style={{ backgroundColor: c }}
                aria-label={`펜 색상 ${c}`}
              />
            ))}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onUndoStroke}
              disabled={svgStrokes.length === 0}
              className="min-h-[36px] px-2.5 rounded-lg bg-[var(--hp-surface)] border border-[var(--hp-border)] text-[var(--hp-text)] flex items-center gap-1 disabled:opacity-40"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>되돌리기</span>
            </button>
            <button
              type="button"
              onClick={onClearStrokes}
              disabled={svgStrokes.length === 0}
              className="min-h-[36px] px-2.5 rounded-lg bg-[var(--hp-surface)] border border-[var(--hp-border)] text-[var(--hp-danger)] flex items-center gap-1 disabled:opacity-40"
            >
              <Eraser className="w-3.5 h-3.5" />
              <span>전체 지우기</span>
            </button>
          </div>
        </div>
      )}

      {/* ② 메인 시험지 영역 (+ 투명 SVG 낙서 레이어) */}
      <div className="relative rounded-2xl bg-[var(--hp-surface)] border border-[var(--hp-border)] p-5 sm:p-6 space-y-5 overflow-hidden">
        <SvgScratchpadOverlay
          strokes={svgStrokes}
          drawMode={drawMode}
          strokeColor={strokeColor}
          onAddStroke={onAddStroke}
        />

        <div className="space-y-2 pb-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2 py-0.5 rounded-md bg-[var(--hp-brand-soft)] text-[var(--hp-brand)] text-[10.5px] font-bold">
              질문
            </span>
            {question.chapterTitle && (
              <span className="text-xs font-medium text-[var(--hp-text-3)]">
                {question.detailCode ? `[${question.detailCode}] ` : ""}
                {question.chapterTitle}
              </span>
            )}
          </div>

          <h2 className="text-[16.5px] sm:text-[17.5px] font-semibold leading-[1.75] text-[var(--hp-text)]">
            <HighlightableText
              text={normalizedParts.questionText}
              zoneKey="q"
              activeHighlights={highlights.q}
              overlayHighlights={activeOverlay?.q}
              highlightMode={highlightMode && !drawMode}
              onToggleToken={onToggleTokenHighlight}
            />
          </h2>
        </div>

        <DeskBoxVerdictPanel
          question={normalizedQuestion}
          checked={checked}
          boxVerdicts={boxVerdicts}
          highlights={highlights}
          activeOverlay={activeOverlay}
          highlightMode={highlightMode}
          drawMode={drawMode}
          onToggleBoxVerdict={onToggleBoxVerdict}
          onToggleTokenHighlight={onToggleTokenHighlight}
        />

        <DeskOptionList
          question={normalizedQuestion}
          selectedOption={selectedOption}
          subjectiveInput={subjectiveInput}
          checked={checked}
          isBoxCombo={isBoxCombo}
          boxVerdicts={boxVerdicts}
          optionVerdicts={optionVerdicts}
          suggestedComboOption={suggestedComboOption}
          highlights={highlights}
          activeOverlay={activeOverlay}
          highlightMode={highlightMode}
          drawMode={drawMode}
          onToggleTokenHighlight={onToggleTokenHighlight}
          onSelectOption={onSelectOption}
          onToggleOptionVerdict={onToggleOptionVerdict}
          onChangeSubjectiveInput={onChangeSubjectiveInput}
        />
      </div>

      {/* ③ 하단 52px 대형 원탭 제출 / 다음 문제 액션 바 */}
      <div className="rounded-2xl bg-[var(--hp-surface)] border border-[var(--hp-border)] p-3 flex items-center gap-2.5 print:hidden">
        {!checked ? (
          <>
            <button
              type="button"
              disabled={!canSubmit || submitting}
              onClick={() => onSubmitAnswer("SURE")}
              className="flex-1 min-h-[52px] px-4 rounded-xl hp-cta-brand text-sm sm:text-[15px] font-bold flex items-center justify-center gap-2 disabled:opacity-40 transition"
            >
              <Check className="w-4.5 h-4.5 stroke-[2.4]" />
              <span>확실해 제출</span>
            </button>

            <button
              type="button"
              disabled={!canSubmit || submitting}
              onClick={() => onSubmitAnswer("GUESS")}
              className="flex-1 min-h-[52px] px-4 rounded-xl bg-[var(--hp-warn-soft)] border border-[var(--hp-warn)]/50 text-[var(--hp-warn)] text-sm sm:text-[15px] font-bold flex items-center justify-center gap-2 disabled:opacity-40 transition hover:brightness-95"
            >
              <Star className="w-4.5 h-4.5 stroke-[2.2]" />
              <span>애매 · 찍음 제출</span>
            </button>
          </>
        ) : (
          <div className="flex-1 flex items-center justify-between gap-3">
            <div className="text-sm font-bold text-[var(--hp-text)] pl-1">
              {isCorrect ? (
                <span className="text-[var(--hp-success)]">정답입니다! 우측 진단을 확인하세요.</span>
              ) : (
                <span className="text-[var(--hp-danger)]">오답입니다! 자동 보완 큐에 예약되었습니다.</span>
              )}
            </div>
            <button
              type="button"
              onClick={onNextQuestion}
              className="min-h-[52px] px-6 rounded-xl hp-cta-brand text-sm sm:text-[15px] font-bold flex items-center justify-center gap-2 shrink-0"
            >
              <span>다음 문제</span>
              <ArrowRight className="w-4.5 h-4.5 stroke-[2.2]" />
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
