"use client";

import { useState, type ReactNode } from "react";
import { ChevronDown, ChevronUp, ListTodo, Sparkles } from "lucide-react";

interface CollapsibleTodosDrawerProps {
  completedCount: number;
  totalCount: number;
  hasPending: boolean;
  onAutoScheduleAll: () => void;
  children: ReactNode;
}

export function CollapsibleTodosDrawer({
  completedCount,
  totalCount,
  hasPending,
  onAutoScheduleAll,
  children,
}: CollapsibleTodosDrawerProps) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div className="rounded-xl bg-[var(--hp-surface)] border border-[var(--hp-border)] overflow-hidden">
      <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          className="flex items-center gap-2 min-w-0 flex-1 text-left"
        >
          <ListTodo className="w-4 h-4 text-[var(--hp-text-2)] shrink-0" />
          <span className="text-xs font-bold text-[var(--hp-text)]">오늘 할 일</span>
          <span className="text-[11px] hp-tabular text-[var(--hp-text-3)]">
            {completedCount}/{totalCount}건
          </span>
        </button>
        <div className="flex items-center gap-1.5 shrink-0">
          {hasPending && (
            <button
              type="button"
              onClick={onAutoScheduleAll}
              className="px-2 py-1 rounded-lg bg-sky-500/12 hover:bg-sky-500/20 border border-sky-500/30 text-[var(--hp-info)] text-[10.5px] font-semibold inline-flex items-center gap-1 transition"
            >
              <Sparkles className="w-3 h-3" />
              <span>자동 배치</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsOpen((prev) => !prev)}
            className="px-2 py-1 rounded-lg border border-[var(--hp-border)] text-[11px] text-[var(--hp-text-2)] hover:text-[var(--hp-text)] inline-flex items-center gap-0.5 transition"
          >
            <span>{isOpen ? "접기" : "펼치기"}</span>
            {isOpen ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {isOpen && (
        <div className="px-3.5 pb-4 pt-2 border-t border-[var(--hp-border)] bg-[var(--hp-bg)]">
          {children}
        </div>
      )}
    </div>
  );
}
