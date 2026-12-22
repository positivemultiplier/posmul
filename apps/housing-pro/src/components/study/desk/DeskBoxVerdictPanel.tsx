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
  extractBoxSubItems,
  inferBoxItemCorrectness,
  isBoxCombinationOptions,
} from "@/lib/box-items";
import { formatExamBoxContent } from "@/domain/desk/exam-text-format";
import { HighlightableText } from "./HighlightableText";

interface DeskBoxVerdictPanelProps {
  question: DeskQuestionItem;
  checked: boolean;
  boxVerdicts: Record<string, OptionVerdict>;
  highlights: QuestionHighlightMap;
  activeOverlay: QuestionHighlightMap | null;
  highlightMode: boolean;
  drawMode: boolean;
  onToggleBoxVerdict: (label: string, verdict: OptionVerdict) => void;
  onToggleTokenHighlight: (zoneKey: string, tokenIndex: number) => void;
}

const VERDICT_BUTTONS: ReadonlyArray<{
  code: OptionVerdict;
  icon: typeof Circle;
  title: string;
  activeClass: string;
}> = [
  {
    code: "O",
    icon: Circle,
    title: "O (옳은 항목)",
    activeClass: "bg-[var(--hp-success)] text-white border-transparent",
  },
  {
    code: "TRIANGLE",
    icon: Triangle,
    title: "△ (긴가민가)",
    activeClass: "bg-[var(--hp-warn)] text-white border-transparent",
  },
  {
    code: "X",
    icon: X,
    title: "X (틀린 항목)",
    activeClass: "bg-[var(--hp-danger)] text-white border-transparent",
  },
];

/**
 * <보기> 박스 패널:
 * - ㄱ., ㄴ., ㄷ., ㄹ. 항목이 2개 이상이면 각 항목 우측에 O · △ · X 3버튼 배치
 * - 채점 후 조합형 문항이면 실제 정오와 내 판정을 1:1 대조 배지로 표시
 * - 일반 박스는 기존 HighlightableText로 렌더링
 */
export function DeskBoxVerdictPanel({
  question,
  checked,
  boxVerdicts,
  highlights,
  activeOverlay,
  highlightMode,
  drawMode,
  onToggleBoxVerdict,
  onToggleTokenHighlight,
}: DeskBoxVerdictPanelProps) {
  const boxItems = useMemo(
    () => (question.questionType === "OBJECTIVE" ? extractBoxSubItems(question.boxContent) : []),
    [question.questionType, question.boxContent]
  );

  const isCombo = useMemo(
    () =>
      question.questionType === "OBJECTIVE" &&
      boxItems.length >= 2 &&
      isBoxCombinationOptions(question.options),
    [question.questionType, boxItems.length, question.options]
  );

  const boxCorrectness = useMemo(() => {
    if (!checked || !isCombo) return null;
    return inferBoxItemCorrectness(
      question.questionText,
      boxItems,
      question.options,
      question.correctOptions,
      question.isNegativeQuestion
    );
  }, [checked, isCombo, question, boxItems]);

  if (!question.boxContent) return null;

  // 조합형(① ㄱ, ㄴ 등) 문항일 때만 박스 항목별 O·△·X 3버튼 노출 (일반/주관식 지문은 헤더+보더로 질문지와 명확히 분리)
  if (!isCombo) {
    const formattedBox = formatExamBoxContent(question.boxContent);
    const isSubjective = question.questionType === "SUBJECTIVE";
    return (
      <div className="rounded-xl overflow-hidden border-2 border-[var(--hp-border-strong)] border-l-4 border-l-[var(--hp-brand)] bg-[var(--hp-surface-2)]/55 dark:bg-slate-900/75">
        <div className="px-4 py-2 border-b border-[var(--hp-border)] bg-[var(--hp-surface-2)]/80 dark:bg-slate-800/80 flex items-center justify-between gap-2 flex-wrap">
          <span className="text-[11.5px] font-bold tracking-wide text-[var(--hp-brand)]">
            {isSubjective ? "< 법령 지문 · 빈칸 보기 >" : "< 보 기 · 지 문 >"}
          </span>
          {isSubjective && (
            <span className="text-[11px] text-[var(--hp-text-3)]">
              지문 속 괄호 빈칸을 확인해 아래 입력칸에 기입하세요
            </span>
          )}
        </div>
        <div className="p-4 text-[14.5px] leading-[1.9] text-[var(--hp-text)] whitespace-pre-line">
          <HighlightableText
            text={formattedBox}
            zoneKey="box"
            activeHighlights={highlights.box}
            overlayHighlights={activeOverlay?.box}
            highlightMode={highlightMode && !drawMode}
            onToggleToken={onToggleTokenHighlight}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border-strong)] p-3.5 space-y-2">
      <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--hp-text-3)] px-1">
        <span>보기 항목별 O · △ · X 판정</span>
        {isCombo && <span>체크하면 일치 선지를 표시합니다</span>}
      </div>

      <ul className="space-y-2">
        {boxItems.map((item) => {
          const verdict = boxVerdicts[item.label];
          const actual = boxCorrectness?.[item.label];
          const zoneKey = `box:${item.label}`;
          const evalRes =
            checked && verdict && typeof actual === "boolean"
              ? evaluateOptionVerdict(verdict, actual)
              : null;

          let borderClass = "border-[var(--hp-border)] bg-[var(--hp-surface)]";
          if (!checked && verdict === "O") borderClass = "border-[var(--hp-success)]/50 bg-[var(--hp-surface)]";
          else if (!checked && verdict === "TRIANGLE") borderClass = "border-[var(--hp-warn)]/60 bg-[var(--hp-warn-soft)]";
          else if (!checked && verdict === "X") borderClass = "border-[var(--hp-danger)]/40 bg-[var(--hp-surface)]";

          return (
            <li key={item.label} className={`rounded-xl border p-2.5 space-y-1.5 transition ${borderClass}`}>
              <div className="flex items-start gap-2">
                <span className="text-xs font-bold text-[var(--hp-brand)] pt-1.5 shrink-0">
                  {item.label}.
                </span>
                <div
                  className={`flex-1 min-w-0 pt-1 text-[14.5px] leading-[1.7] text-[var(--hp-text)] ${
                    !checked && verdict === "X" ? "opacity-55" : ""
                  }`}
                >
                  <HighlightableText
                    text={item.text}
                    zoneKey={zoneKey}
                    activeHighlights={highlights[zoneKey]}
                    overlayHighlights={activeOverlay?.[zoneKey]}
                    highlightMode={highlightMode && !drawMode}
                    onToggleToken={onToggleTokenHighlight}
                  />
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {VERDICT_BUTTONS.map((btn) => {
                    const Icon = btn.icon;
                    const active = verdict === btn.code;
                    return (
                      <button
                        key={btn.code}
                        type="button"
                        onClick={() => onToggleBoxVerdict(item.label, btn.code)}
                        className={`w-10 h-10 rounded-xl border flex items-center justify-center transition ${
                          active
                            ? btn.activeClass
                            : "bg-[var(--hp-bg)] border-[var(--hp-border)] text-[var(--hp-text-3)] hover:text-[var(--hp-text)]"
                        }`}
                        title={btn.title}
                        aria-label={`${item.label} ${btn.title}`}
                      >
                        <Icon className="w-4 h-4 stroke-[2]" />
                      </button>
                    );
                  })}
                </div>
              </div>

              {checked && typeof actual === "boolean" && (
                <div className="pl-5 flex items-center gap-2 flex-wrap text-[11px]">
                  <span
                    className={`px-2 py-0.5 rounded font-semibold ${
                      actual
                        ? "bg-[var(--hp-success-soft)] text-[var(--hp-success)]"
                        : "bg-[var(--hp-danger-soft)] text-[var(--hp-danger)]"
                    }`}
                  >
                    실제 {actual ? "O" : "X"}
                  </span>
                  {evalRes && (
                    <span
                      className={`font-semibold ${
                        evalRes.outcome === "EXACT"
                          ? "text-[var(--hp-success)]"
                          : evalRes.outcome === "UNSURE"
                            ? "text-[var(--hp-warn)]"
                            : "text-[var(--hp-danger)]"
                      }`}
                    >
                      {evalRes.badgeText}
                    </span>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
