"use client";

import { useMemo } from "react";
import { Check, Star, Strikethrough, X } from "lucide-react";
import type { MarkStatus } from "@/app/actions/exam-study.actions";
import type { DeskQuestionItem, QuestionHighlightMap } from "@/domain/desk/desk-types";
import {
  extractSubjectiveSlots,
  gradeSubjectiveBySlots,
  parseSubjectiveInputToMap,
  serializeSubjectiveMap,
} from "@/lib/subjective-answer";
import { HighlightableText } from "./HighlightableText";

const OPTION_CIRCLES = ["①", "②", "③", "④", "⑤"] as const;

interface DeskOptionListProps {
  question: DeskQuestionItem;
  selectedOption: number | null;
  subjectiveInput: string;
  checked: boolean;
  eliminatedOptions: number[];
  optionMarks: Record<string, MarkStatus>;
  highlights: QuestionHighlightMap;
  activeOverlay: QuestionHighlightMap | null;
  highlightMode: boolean;
  drawMode: boolean;
  onToggleTokenHighlight: (zoneKey: string, tokenIndex: number) => void;
  onSelectOption: (optionNumber: number) => void;
  onToggleEliminate: (optionNumber: number) => void;
  onToggleOptionMark: (optionId: string, mark: MarkStatus) => void;
  onChangeSubjectiveInput: (val: string) => void;
}

/**
 * 객관식 1~5번 보기(손가락/정전식 펜 44px 터치 타겟 + 취소선 소거 + O/★/X 태깅) & 2차 주관식 다중 슬롯 입력기
 */
export function DeskOptionList({
  question,
  selectedOption,
  subjectiveInput,
  checked,
  eliminatedOptions,
  optionMarks,
  highlights,
  activeOverlay,
  highlightMode,
  drawMode,
  onToggleTokenHighlight,
  onSelectOption,
  onToggleEliminate,
  onToggleOptionMark,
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
        const isEliminated = eliminatedOptions.includes(opt.optionNumber);
        const optMark = optionMarks[opt.id];
        const zoneKey = `opt:${opt.id}`;

        let rowClass = "border-[var(--hp-border)] bg-[var(--hp-bg)]";
        if (checked) {
          if (isAnswer) {
            rowClass = "border-[var(--hp-success)] bg-[var(--hp-success-soft)]";
          } else if (isPicked) {
            rowClass = "border-[var(--hp-danger)] bg-[var(--hp-danger-soft)]";
          }
        } else if (isPicked) {
          rowClass = "border-[var(--hp-brand)] bg-[var(--hp-brand-soft)]";
        }

        return (
          <li key={opt.id} className={`rounded-xl border p-3 sm:p-3.5 transition ${rowClass}`}>
            <div className="flex items-start gap-2.5">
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

              <div
                onClick={() => {
                  if (!highlightMode && !checked) {
                    onSelectOption(opt.optionNumber);
                  }
                }}
                className={`flex-1 min-w-0 pt-1.5 text-[15px] leading-[1.7] text-[var(--hp-text)] ${
                  !highlightMode && !checked ? "cursor-pointer" : ""
                }`}
              >
                <HighlightableText
                  text={opt.optionText}
                  zoneKey={zoneKey}
                  activeHighlights={highlights[zoneKey]}
                  overlayHighlights={activeOverlay?.[zoneKey]}
                  highlightMode={highlightMode && !drawMode}
                  struck={isEliminated && !checked}
                  onToggleToken={onToggleTokenHighlight}
                />
              </div>

              <div className="flex items-center gap-1 shrink-0 pt-0.5">
                {!checked ? (
                  <button
                    type="button"
                    onClick={() => onToggleEliminate(opt.optionNumber)}
                    className={`w-11 h-11 rounded-xl border flex items-center justify-center transition ${
                      isEliminated
                        ? "bg-[var(--hp-accent)] text-[var(--hp-accent-fg)] border-transparent"
                        : "bg-[var(--hp-surface)] border-[var(--hp-border)] text-[var(--hp-text-3)] hover:text-[var(--hp-text)]"
                    }`}
                    title="이 선지 소거(취소선)"
                    aria-label={`${opt.optionNumber}번 선지 소거`}
                  >
                    <Strikethrough className="w-4 h-4" />
                  </button>
                ) : (
                  (
                    [
                      { code: "O", icon: Check, title: "확실함(O)" },
                      { code: "STAR", icon: Star, title: "위장·헷갈림(★)" },
                      { code: "X", icon: X, title: "모름(X)" },
                    ] as const
                  ).map((btn) => {
                    const Icon = btn.icon;
                    const active = optMark === btn.code;
                    return (
                      <button
                        key={btn.code}
                        type="button"
                        onClick={() => onToggleOptionMark(opt.id, btn.code)}
                        className={`w-10 h-10 rounded-xl border flex items-center justify-center transition ${
                          active
                            ? btn.code === "O"
                              ? "bg-[var(--hp-success)] text-white border-transparent"
                              : btn.code === "STAR"
                                ? "bg-[var(--hp-warn)] text-white border-transparent"
                                : "bg-[var(--hp-danger)] text-white border-transparent"
                            : "bg-[var(--hp-surface)] border-[var(--hp-border)] text-[var(--hp-text-3)]"
                        }`}
                        title={btn.title}
                        aria-label={btn.title}
                      >
                        <Icon className="w-4 h-4" />
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
