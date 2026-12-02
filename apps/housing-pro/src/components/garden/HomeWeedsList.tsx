"use client";

import Link from "next/link";
import { AlertCircle, RotateCw, Sparkles } from "lucide-react";
import type { ForgettingRemindItem } from "@/lib/forgetting-curve";
import { resolveTopicExamLink } from "@/domain/study/topic-to-exam-matcher";

interface HomeWeedsListProps {
  urgentItems: ForgettingRemindItem[];
  onQuickRoundHarvest: (topicId: string, isWeed?: boolean) => void;
}

export function HomeWeedsList({ urgentItems, onQuickRoundHarvest }: HomeWeedsListProps) {
  if (urgentItems.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-[var(--hp-border)] bg-[var(--hp-surface)] p-5 text-center space-y-1.5">
        <Sparkles className="w-5 h-5 text-[var(--hp-success)] mx-auto" />
        <p className="text-xs font-semibold">지금 당장 시들어가는 망각 복습 단원이 없습니다!</p>
        <p className="text-[11px] text-[var(--hp-text-2)]">
          회독을 기록하면 에빙하우스 곡선(1·3·7·14·30일)에 맞춰 자동 알림이 뜹니다.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      {urgentItems.map((item) => {
        const examLink = resolveTopicExamLink({
          explicitChapterCode: item.topic.chapterCode,
          topicTitle: item.topic.title,
          hierarchyPath: item.topic.hierarchyPath,
          subjectTitle: item.subject.title,
        });
        const solveHref = examLink.chapterCode
          ? `/study/solve?chapter=${encodeURIComponent(examLink.chapterCode)}`
          : "/study/solve";
        const oxHref = examLink.chapterCode
          ? `/study/ox?chapter=${encodeURIComponent(examLink.chapterCode)}&label=${encodeURIComponent(examLink.oxKeyword)}`
          : "/study/ox?mode=frequent";

        return (
          <div
            key={item.topicId}
            className="p-3 rounded-xl bg-[var(--hp-surface)] border border-orange-500/35 flex items-center justify-between gap-2.5"
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 text-[var(--hp-orange)] shrink-0" />
                <span className="text-[11px] font-bold text-[var(--hp-orange)]">
                  기억 잔존율 {item.retentionPct}%
                </span>
                <span className="text-[11px] text-[var(--hp-text-3)]">· {item.urgencyLabel}</span>
              </div>
              <p className="text-xs font-semibold truncate mt-1">
                [{item.subject.shortTitle}] {item.topic.title}
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => onQuickRoundHarvest(item.topicId, true)}
                className="px-2.5 py-1.5 rounded-lg bg-amber-400 text-slate-950 text-[11px] font-bold hover:bg-amber-300 transition"
              >
                복습 +1R
              </button>
              <Link
                href={solveHref}
                className="px-2 py-1.5 rounded-lg bg-[var(--hp-bg)] border border-[var(--hp-border)] text-[11px] font-semibold text-[var(--hp-text-2)] hover:text-[var(--hp-text)] transition"
              >
                기출
              </Link>
              <Link
                href={oxHref}
                className="p-1.5 rounded-lg bg-[var(--hp-bg)] border border-[var(--hp-border)] text-[var(--hp-text-2)] hover:text-[var(--hp-text)]"
                title="단원 선지 O/X 바로 복습"
              >
                <RotateCw className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        );
      })}
    </div>
  );
}
