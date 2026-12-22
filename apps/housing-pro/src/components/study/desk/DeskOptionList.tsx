"use client";

import { useEffect, useMemo, useState } from "react";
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
  isBoxCombo: boolean;
  boxVerdicts: Record<string, OptionVerdict>;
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
 * 객관식 1~5번 보기 & 2차 주관식 입력기
 * - 조합형(ㄱ·ㄴ·ㄷ·ㄹ): 번호 옆 중복 O·△·X 버튼을 완전히 숨기고, 2열 컴팩트 답안 카드로 위 박스 O/△/X 색상을 실시간 미러링!
 * - 일반 5지선다: 각 보기 우측에 O · △ · X 3버튼 상시 배치 + 채점 시 1:1 자동 대조!
 */
export function DeskOptionList({
  question,
  selectedOption,
  subjectiveInput,
  checked,
  isBoxCombo,
  boxVerdicts,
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

  const [draftMap, setDraftMap] = useState<Record<string, string>>(() =>
    subjectiveSlots.length > 0 ? parseSubjectiveInputToMap(subjectiveInput, subjectiveSlots) : {}
  );

  // 문항이 바뀌거나 외부에서 입력값이 초기화될 때만 드래프트 맵을 동기화 (타이핑 중 공백·빈칸 보존)
  useEffect(() => {
    setDraftMap(
      subjectiveSlots.length > 0 ? parseSubjectiveInputToMap(subjectiveInput, subjectiveSlots) : {}
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [question.id]);

  useEffect(() => {
    if (!subjectiveInput && subjectiveSlots.length > 0) {
      setDraftMap(parseSubjectiveInputToMap("", subjectiveSlots));
    }
  }, [subjectiveInput, subjectiveSlots]);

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
                  value={draftMap[slot.key] ?? ""}
                  onChange={(e) => {
                    const nextMap = { ...draftMap, [slot.key]: e.target.value };
                    setDraftMap(nextMap);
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

  // ㄱ·ㄴ·ㄷ·ㄹ 조합형: 번호 옆 O·△·X 중복 제거 + 박스 판정 컬러 미러링 컴팩트 2열 답안 카드
  if (isBoxCombo) {
    return (
      <div className="space-y-2">
        <div className="text-[11px] font-semibold text-[var(--hp-text-3)] px-0.5">
          최종 정답 번호 선택 (위 박스 O·△·X 판정이 아래 기호에 실시간 반영됩니다)
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {question.options.map((opt) => {
            const isPicked = selectedOption === opt.optionNumber;
            const isAnswer = question.correctOptions.includes(opt.optionNumber);
            const isSuggested = !checked && suggestedComboOption === opt.optionNumber;
            const comboLabels = Array.from(opt.optionText.matchAll(/[ㄱㄴㄷㄹㅁ]/g)).map((m) => m[0]);

            let cardClass = "border-[var(--hp-border)] bg-[var(--hp-bg)] hover:border-[var(--hp-brand)]";
            if (checked) {
              if (isAnswer) cardClass = "border-[var(--hp-success)] bg-[var(--hp-success-soft)]";
              else if (isPicked) cardClass = "border-[var(--hp-danger)] bg-[var(--hp-danger-soft)]";
            } else if (isPicked) {
              cardClass = "border-[var(--hp-brand)] bg-[var(--hp-brand-soft)]";
            } else if (isSuggested) {
              cardClass = "border-[var(--hp-warn)] bg-[var(--hp-warn-soft)]";
            }

            return (
              <button
                key={opt.id}
                type="button"
                disabled={checked}
                onClick={() => onSelectOption(opt.optionNumber)}
                className={`min-h-[54px] px-3.5 py-2.5 rounded-xl border text-left flex items-center justify-between gap-2 transition ${cardClass}`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`w-9 h-9 rounded-lg border text-sm font-bold shrink-0 flex items-center justify-center ${
                      isPicked
                        ? "bg-[var(--hp-brand)] text-white border-transparent"
                        : "bg-[var(--hp-surface)] border-[var(--hp-border-strong)] text-[var(--hp-text)]"
                    }`}
                  >
                    {OPTION_CIRCLES[opt.optionNumber - 1] || opt.optionNumber}
                  </span>

                  {comboLabels.length > 0 ? (
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {comboLabels.map((lbl, i) => {
                        const bv = boxVerdicts[lbl];
                        const chipClass =
                          bv === "O"
                            ? "bg-[var(--hp-success-soft)] border-[var(--hp-success)]/50 text-[var(--hp-success)]"
                            : bv === "TRIANGLE"
                              ? "bg-[var(--hp-warn-soft)] border-[var(--hp-warn)]/60 text-[var(--hp-warn)]"
                              : bv === "X"
                                ? "bg-[var(--hp-danger-soft)] border-[var(--hp-danger)]/40 text-[var(--hp-danger)] opacity-60 line-through"
                                : "bg-[var(--hp-surface)] border-[var(--hp-border-strong)] text-[var(--hp-text)]";
                        return (
                          <span
                            key={`${lbl}-${i}`}
                            className={`px-2 py-0.5 rounded-md border text-xs font-bold ${chipClass}`}
                          >
                            {lbl}
                          </span>
                        );
                      })}
                    </div>
                  ) : (
                    <span className="text-sm font-semibold text-[var(--hp-text)]">
                      {opt.optionText}
                    </span>
                  )}
                </div>

                {isSuggested && (
                  <span className="px-2 py-0.5 rounded-md bg-[var(--hp-warn)] text-white text-[10.5px] font-bold shrink-0">
                    일치
                  </span>
                )}
                {checked && isAnswer && (
                  <span className="px-2 py-0.5 rounded-md bg-[var(--hp-success)] text-white text-[10.5px] font-bold shrink-0">
                    정답
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // 일반 5지선다: 각 보기 우측에 O · △ · X 3버튼 상시 배치
  return (
    <ul className="space-y-2.5">
      {question.options.map((opt) => {
        const isPicked = selectedOption === opt.optionNumber;
        const isAnswer = question.correctOptions.includes(opt.optionNumber);
        const verdict = optionVerdicts[opt.id];
        const zoneKey = `opt:${opt.id}`;
        const evalRes = checked && verdict ? evaluateOptionVerdict(verdict, opt.isCorrect) : null;

        let rowClass = "border-[var(--hp-border)] bg-[var(--hp-bg)]";
        if (checked) {
          if (isAnswer) rowClass = "border-[var(--hp-success)] bg-[var(--hp-success-soft)]";
          else if (isPicked) rowClass = "border-[var(--hp-danger)] bg-[var(--hp-danger-soft)]";
        } else if (isPicked) {
          rowClass = "border-[var(--hp-brand)] bg-[var(--hp-brand-soft)]";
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
