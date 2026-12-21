"use client";

import { useMemo } from "react";
import { Circle, Triangle, X } from "lucide-react";
import type {
  DeskQuestionItem,
  OptionVerdict,
  QuestionHighlightMap,
} from "@/domain/desk/desk-types";
import { evaluateOptionVerdict } from "@/domain/desk/telemetry-policy";
import {
  extractSubjectiveSlots,
  gradeSubjectiveBySlots,
  parseSubjectiveInputToMap,
  serializeSubjectiveMap,
} from "@/lib/subjective-answer";
import { HighlightableText } from "./HighlightableText";

const OPTION_CIRCLES = ["①", "②", "③", "④", "⑤"] as const;

const VERDICT_BUTTONS: ReadonlyArray<{
  code: OptionVerdict;
  icon: typeof Circle;
  title: string;
  activeClass: string;
}> = [
  {
    code: "O",
    icon: Circle,
    title: "O (옳은 지문)",
    activeClass: "bg-[var(--hp-success)] text-white border-transparent",
  },
  {
    code: "TRIANGLE",
    icon: Triangle,
    title: "△ (긴가민가 · 자동 복습 수집)",
    activeClass: "bg-[var(--hp-warn)] text-white border-transparent",
  },
  {
    code: "X",
    icon: X,
    title: "X (틀린 지문)",
    activeClass: "bg-[var(--hp-danger)] text-white border-transparent",
  },
];

interface DeskOptionListProps {
  question: DeskQuestionItem;
  selectedOption: number | null;
  subjectiveInput: string;
  checked: boolean;
  optionVerdicts: Record<string, OptionVerdict>;
  suggestedComboOption: number | null;
  highlights: QuestionHighlightMap;
  activeOverlay: QuestionHighlightMap | null;
  highlightMode: boolean;
  drawMode: boolean;
  onToggleTokenHighlight: (zoneKey: string, tokenIndex: number) => void;
  onSelectOption: (optionNumber: number) => void;
  onToggleOptionVerdict: (optionId: string, verdict: OptionVerdict) => void;
  onChangeSubjectiveInput: (val: string) => void;
}

/**
 * 객관식 1~5번 보기 (시험지 문법 그대로 O · △ · X 3버튼 상시 배치 + 채점 시 1:1 자동 대조)
 * & 2차 주관식 다중 슬롯 입력기
 */
export function DeskOptionList({
  question,
  selectedOption,
  subjectiveInput,
  checked,
  optionVerdicts,
  suggestedComboOption,
  highlights,
  activeOverlay,
  highlightMode,
  drawMode,
  onToggleTokenHighlight,
  onSelectOption,
  onToggleOptionVerdict,
  onChangeSubjectiveInput,
}: DeskOptionListProps) {
  const subjectiveSlots = useMemo(
    () =>
      question.questionType === "SUBJECTIVE"
        ? extractSubjectiveSlots(
            question.subjectiveAnswer,
            question.questionText,
            question.boxContent
          )
        : [],
    [question]
  );

  const subjectiveMap = useMemo(
    () =>
      subjectiveSlots.length > 0
        ? parseSubjectiveInputToMap(subjectiveInput, subjectiveSlots)
        : {},
    [subjectiveInput, subjectiveSlots]
  );

  const subjectiveGrade = useMemo(() => {
    if (!checked || question.questionType !== "SUBJECTIVE") return null;
    return gradeSubjectiveBySlots(subjectiveInput, question.subjectiveAnswer, subjectiveSlots);
  }, [checked, question, subjectiveInput, subjectiveSlots]);

  if (question.questionType === "SUBJECTIVE") {
    return (
      <div className="space-y-3 rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border-strong)] p-4">
        <div className="text-xs font-semibold text-[var(--hp-text-2)]">
          2차 주관식 답안 입력 (숫자·법령 용어를 정확히 기입하세요)
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {subjectiveSlots.map((slot) => {
            const slotOk = subjectiveGrade?.slotCorrectness[slot.key] ?? null;
            return (
              <label key={slot.key} className="space-y-1 block">
                <span className="text-xs font-bold text-[var(--hp-text)]">{slot.label}</span>
                <input
                  type="text"
                  disabled={checked}
                  value={subjectiveMap[slot.key] ?? ""}
                  onChange={(e) => {
                    const nextMap = { ...subjectiveMap, [slot.key]: e.target.value };
                    onChangeSubjectiveInput(serializeSubjectiveMap(nextMap, subjectiveSlots));
                  }}
                  placeholder={`${slot.label} 정답 입력`}
                  className={`w-full min-h-[46px] px-3.5 rounded-xl border text-sm font-medium bg-[var(--hp-surface)] text-[var(--hp-text)] focus:outline-none ${
                    slotOk === true
                      ? "border-[var(--hp-success)]"
                      : slotOk === false
                        ? "border-[var(--hp-danger)]"
                        : "border-[var(--hp-border-strong)] focus:border-[var(--hp-brand)]"
                  }`}
                />
              </label>
            );
          })}
        </div>
        {checked && question.subjectiveAnswer && (
          <div className="text-xs font-semibold text-[var(--hp-success)] pt-1">
            공식 정답: {question.subjectiveAnswer}
          </div>
        )}
      </div>
    );
  }

  return (
    <ul className="space-y-2.5">
      {question.options.map((opt) => {
        const isPicked = selectedOption === opt.optionNumber;
        const isAnswer = question.correctOptions.includes(opt.optionNumber);
        const verdict = optionVerdicts[opt.id];
        const isSuggested = !checked && suggestedComboOption === opt.optionNumber;
        const zoneKey = `opt:${opt.id}`;
        const evalRes = checked && verdict ? evaluateOptionVerdict(verdict, opt.isCorrect) : null;

        let rowClass = "border-[var(--hp-border)] bg-[var(--hp-bg)]";
        if (checked) {
          if (isAnswer) {
            rowClass = "border-[var(--hp-success)] bg-[var(--hp-success-soft)]";
          } else if (isPicked) {
            rowClass = "border-[var(--hp-danger)] bg-[var(--hp-danger-soft)]";
          }
        } else if (isPicked) {
          rowClass = "border-[var(--hp-brand)] bg-[var(--hp-brand-soft)]";
        } else if (isSuggested) {
          rowClass = "border-[var(--hp-warn)] bg-[var(--hp-warn-soft)]";
        } else if (verdict === "O") {
          rowClass = "border-[var(--hp-success)]/45 bg-[var(--hp-bg)]";
        } else if (verdict === "TRIANGLE") {
          rowClass = "border-[var(--hp-warn)]/55 bg-[var(--hp-warn-soft)]";
        } else if (verdict === "X") {
          rowClass = "border-[var(--hp-danger)]/35 bg-[var(--hp-bg)]";
        }

        return (
          <li key={opt.id} className={`rounded-xl border p-3 sm:p-3.5 space-y-2 transition ${rowClass}`}>
            <div className="flex items-start gap-2.5">
              {/* 좌측 44px 최종 정답 번호 선택 버튼 */}
              <button
                type="button"
                disabled={checked}
                onClick={() => onSelectOption(opt.optionNumber)}
                className={`w-11 h-11 rounded-xl border text-base font-bold shrink-0 flex items-center justify-center transition ${
                  isPicked
                    ? "bg-[var(--hp-brand)] text-white border-transparent"
                    : "bg-[var(--hp-surface)] border-[var(--hp-border-strong)] text-[var(--hp-text)] hover:border-[var(--hp-brand)]"
                }`}
                aria-label={`${opt.optionNumber}번 선택`}
              >
                {OPTION_CIRCLES[opt.optionNumber - 1] || opt.optionNumber}
              </button>

              {/* 중앙 선지 텍스트 (X 판정 시 은은한 흐림으로 자연 소거, 취소선 없음) */}
              <div
                onClick={() => {
                  if (!highlightMode && !checked) onSelectOption(opt.optionNumber);
                }}
                className={`flex-1 min-w-0 pt-1.5 text-[15px] leading-[1.7] text-[var(--hp-text)] transition-opacity ${
                  !checked && verdict === "X" ? "opacity-55" : ""
                } ${!highlightMode && !checked ? "cursor-pointer" : ""}`}
              >
                <HighlightableText
                  text={opt.optionText}
                  zoneKey={zoneKey}
                  activeHighlights={highlights[zoneKey]}
                  overlayHighlights={activeOverlay?.[zoneKey]}
                  highlightMode={highlightMode && !drawMode}
                  onToggleToken={onToggleTokenHighlight}
                />
              </div>

              {/* 우측 O · △ · X 3버튼 (풀이 중·채점 후 일관 유지) */}
              <div className="flex items-center gap-1 shrink-0 pt-0.5">
                {VERDICT_BUTTONS.map((btn) => {
                  const Icon = btn.icon;
                  const active = verdict === btn.code;
                  return (
                    <button
                      key={btn.code}
                      type="button"
                      onClick={() => onToggleOptionVerdict(opt.id, btn.code)}
                      className={`w-10 h-10 sm:w-11 sm:h-11 rounded-xl border flex items-center justify-center transition ${
                        active
                          ? btn.activeClass
                          : "bg-[var(--hp-surface)] border-[var(--hp-border)] text-[var(--hp-text-3)] hover:text-[var(--hp-text)]"
                      }`}
                      title={btn.title}
                      aria-label={`${opt.optionNumber}번 ${btn.title}`}
                    >
                      <Icon className="w-4 h-4 stroke-[2]" />
                    </button>
                  );
                })}
              </div>
            </div>

            {isSuggested && (
              <div className="pl-[54px] text-[11px] font-semibold text-[var(--hp-warn)]">
                박스 O · X 판정 기준 일치 선지
              </div>
            )}

            {checked && evalRes && (
              <div className="pl-[54px] pt-1 border-t border-[var(--hp-border)] flex items-center gap-2 flex-wrap text-[11.5px] font-semibold">
                <span
                  className={
                    evalRes.outcome === "EXACT"
                      ? "text-[var(--hp-success)]"
                      : evalRes.outcome === "UNSURE"
                        ? "text-[var(--hp-warn)]"
                        : "text-[var(--hp-danger)]"
                  }
                >
                  {evalRes.badgeText}
                </span>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
