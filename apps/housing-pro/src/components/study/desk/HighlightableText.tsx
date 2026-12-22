"use client";

import { useMemo } from "react";
import type { HighlightTone } from "@/domain/desk/desk-types";
import { tokenizeExamTextForHighlight } from "@/domain/desk/exam-text-format";

interface HighlightableTextProps {
  text: string;
  zoneKey: string;
  /** 현재 활성(이번 회독) 어절 형광펜 맵: tokenIndex -> tone */
  activeHighlights?: Record<string, HighlightTone>;
  /** 과거 회독 타임머신 비교용 오버레이 맵 */
  overlayHighlights?: Record<string, HighlightTone>;
  /** true일 때 어절을 손가락/정전식 펜으로 톡 탭해 노랑->빨강->해제 순환 */
  highlightMode: boolean;
  /** 취소선 소거 상태 (흐림+가로선) */
  struck?: boolean;
  onToggleToken: (zoneKey: string, tokenIndex: number) => void;
  className?: string;
}

/**
 * 손가락/정전식 펜 전용 어절 원탭 형광펜 렌더러
 * - PDF 좌표와 달리 화면 회전·폰트 확대·선지 셔플에도 흔적이 1px도 밀리지 않음
 * - 1탭: 노란 형광펜 / 2탭: 빨간 함정 밑줄 / 3탭: 해제
 * - 이전 회독 흔적(overlayHighlights)은 점선 파랑 보더로 겹쳐 보여 타임머신 비교 지원
 */
export function HighlightableText({
  text,
  zoneKey,
  activeHighlights,
  overlayHighlights,
  highlightMode,
  struck = false,
  onToggleToken,
  className = "",
}: HighlightableTextProps) {
  const tokens = useMemo(() => tokenizeExamTextForHighlight(text), [text]);

  return (
    <span className={`${struck ? "line-through opacity-45" : ""} ${className}`}>
      {tokens.map((tok, idx) => {
        if (tok.kind === "blank_empty") {
          return (
            <span
              key={idx}
              className="inline-block whitespace-nowrap mx-0.5 px-1 rounded border border-[var(--hp-border-strong)] bg-[var(--hp-surface-2)]/70 font-semibold text-[var(--hp-text)]"
            >
              {tok.text}
            </span>
          );
        }

        if (tok.kind === "blank_label") {
          return (
            <span
              key={idx}
              className="inline-block whitespace-nowrap mx-0.5 px-1.5 rounded-md border border-[var(--hp-brand)]/45 bg-[var(--hp-brand-soft)] text-[var(--hp-brand)] font-bold"
            >
              {tok.text}
            </span>
          );
        }

        if (!tok.clickable) {
          return <span key={idx}>{tok.text}</span>;
        }

        const key = String(idx);
        const tone = activeHighlights?.[key];
        const prevTone = overlayHighlights?.[key];

        let toneClass = "";
        if (tone === "yellow") {
          toneClass =
            "bg-amber-300/45 dark:bg-amber-400/30 text-[var(--hp-text)] rounded px-0.5 -mx-0.5";
        } else if (tone === "red") {
          toneClass =
            "bg-rose-500/20 dark:bg-rose-500/28 text-rose-700 dark:text-rose-200 underline decoration-rose-500 decoration-2 underline-offset-4 rounded px-0.5 -mx-0.5 font-semibold";
        }

        let overlayClass = "";
        if (prevTone && !tone) {
          overlayClass =
            prevTone === "red"
              ? "border-b-2 border-dashed border-sky-500 bg-sky-500/12 rounded-sm px-0.5 -mx-0.5"
              : "border-b border-dashed border-sky-400/80 bg-sky-400/10 rounded-sm px-0.5 -mx-0.5";
        } else if (prevTone && tone) {
          overlayClass = "ring-1 ring-sky-400/70";
        }

        if (!highlightMode) {
          return (
            <span key={idx} className={`${toneClass} ${overlayClass}`}>
              {tok.text}
            </span>
          );
        }

        return (
          <span
            key={idx}
            role="button"
            tabIndex={-1}
            onClick={(e) => {
              e.stopPropagation();
              onToggleToken(zoneKey, idx);
            }}
            className={`cursor-pointer select-none transition-colors active:scale-95 hover:bg-amber-200/35 dark:hover:bg-amber-400/20 ${toneClass} ${overlayClass}`}
            title="탭하여 형광펜(노랑→빨강→해제)"
          >
            {tok.text}
          </span>
        );
      })}
    </span>
  );
}
