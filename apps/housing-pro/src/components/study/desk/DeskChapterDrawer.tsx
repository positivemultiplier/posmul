"use client";

import { BookOpen, X } from "lucide-react";
import type { DeskChapterOption } from "@/domain/desk/desk-types";

interface DeskChapterDrawerProps {
  open: boolean;
  chapters: DeskChapterOption[];
  selectedDetailCode: string | null;
  onSelectChapter: (detailCode: string | null) => void;
  onClose: () => void;
}

/**
 * 2차 30단원(관계법규 16 + 관리실무 14) / 1차 39단원 공식 범위 선택 패널
 */
export function DeskChapterDrawer({
  open,
  chapters,
  selectedDetailCode,
  onSelectChapter,
  onClose,
}: DeskChapterDrawerProps) {
  if (!open) return null;

  const grouped = new Map<string, DeskChapterOption[]>();
  for (const ch of chapters) {
    if (!grouped.has(ch.subject)) grouped.set(ch.subject, []);
    grouped.get(ch.subject)!.push(ch);
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-[var(--hp-overlay)] flex justify-end"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md h-full bg-[var(--hp-surface)] border-l border-[var(--hp-border)] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3.5 border-b border-[var(--hp-border)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4.5 h-4.5 text-[var(--hp-brand)]" />
            <span className="text-sm font-bold text-[var(--hp-text)]">
              공식 단원 범위 선택 ({chapters.length}개 단원)
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-xl hover:bg-[var(--hp-surface-2)] flex items-center justify-center text-[var(--hp-text-2)]"
            aria-label="단원 선택 닫기"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-3 border-b border-[var(--hp-border)]">
          <button
            type="button"
            onClick={() => {
              onSelectChapter(null);
              onClose();
            }}
            className={`w-full min-h-[44px] px-3.5 rounded-xl border text-xs font-bold text-left flex items-center justify-between transition ${
              selectedDetailCode === null
                ? "bg-[var(--hp-brand-soft)] border-[var(--hp-brand)] text-[var(--hp-brand)]"
                : "bg-[var(--hp-bg)] border-[var(--hp-border)] text-[var(--hp-text)]"
            }`}
          >
            <span>전범위 자동 합격 스트림 (Pass Autopilot)</span>
            <span className="text-[11px] hp-tabular">전체</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-4">
          {Array.from(grouped.entries()).map(([subject, items]) => (
            <div key={subject} className="space-y-1.5">
              <div className="px-1 text-xs font-bold text-[var(--hp-text-2)]">
                {subject} ({items.length}단원)
              </div>
              <div className="space-y-1.5">
                {items.map((ch) => {
                  const active = selectedDetailCode === ch.detailCode;
                  const pct =
                    ch.totalQuestions > 0
                      ? Math.round((ch.solvedCount / ch.totalQuestions) * 100)
                      : 0;
                  return (
                    <button
                      key={ch.detailCode}
                      type="button"
                      onClick={() => {
                        onSelectChapter(ch.detailCode);
                        onClose();
                      }}
                      className={`w-full min-h-[48px] px-3 py-2 rounded-xl border text-left transition flex items-center justify-between gap-2 ${
                        active
                          ? "bg-[var(--hp-brand-soft)] border-[var(--hp-brand)]"
                          : "bg-[var(--hp-bg)] border-[var(--hp-border)] hover:border-[var(--hp-border-strong)]"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[var(--hp-text)] truncate">
                          {ch.title}
                        </div>
                        <div className="text-[11px] hp-tabular text-[var(--hp-text-3)] mt-0.5">
                          풀이 {ch.solvedCount}/{ch.totalQuestions}제 ({pct}%)
                          {ch.weakCount > 0 && (
                            <span className="text-[var(--hp-danger)] font-semibold ml-1.5">
                              · 보완 {ch.weakCount}
                            </span>
                          )}
                        </div>
                      </div>
                      <span className="text-[10.5px] hp-tabular px-2 py-0.5 rounded bg-[var(--hp-surface)] border border-[var(--hp-border)] text-[var(--hp-text-2)] shrink-0">
                        {ch.detailCode}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
