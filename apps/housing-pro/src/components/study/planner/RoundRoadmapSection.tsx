"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpDown,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  FolderOpen,
  Plus,
  Scissors,
} from "lucide-react";
import {
  diffDaysISO,
  type StudySubjectNode,
  type StudyTopicNode,
  type TopicRoundRecord,
} from "@/data/study-textbooks";
import type { ChapterProgressSummary } from "@/app/actions/exam-study.actions";
import { getMutedSubjectColor, getMutedTopicColor } from "@/lib/study-theme";
import { resolveTopicExamLink } from "@/domain/study/topic-to-exam-matcher";
import { parseStructuredHeading } from "@/domain/planner/toc-heading-format";

interface RoundRoadmapSectionProps {
  todayISO: string;
  selectedDateISO: string;
  subjects: StudySubjectNode[];
  roundsByTopic: Record<string, TopicRoundRecord[]>;
  chapterTotals: Record<string, ChapterProgressSummary>;
  onCycleRound: (topicId: string, roundNo: number, dateISO: string) => void;
  onAddTopicToToday: (params: {
    topicId: string;
    subjectId: string;
    title: string;
    subjectTitle: string;
    subjectColor: string;
  }) => void;
  onExpandTopicSubItems?: (topicId: string) => void;
  onSortSubjectByPage?: (subjectId: string) => void;
}

const ROUND_STAMPS = [1, 2, 3, 4, 5] as const;

function formatShortMMDD(iso: string): string {
  const parts = iso.split("-");
  if (parts.length < 3) return iso;
  return `${Number(parts[1])}/${Number(parts[2])}`;
}

function getPageRangeLabel(topics: StudyTopicNode[]): string | null {
  const starts = topics.map((t) => t.pageStart).filter((p): p is number => typeof p === "number");
  const ends = topics
    .map((t) => t.pageEnd ?? t.pageStart)
    .filter((p): p is number => typeof p === "number");
  if (starts.length === 0) return null;
  const minP = Math.min(...starts);
  const maxP = ends.length > 0 ? Math.max(...ends) : minP;
  return maxP > minP ? `p.${minP}~${maxP}` : `p.${minP}`;
}

export function RoundRoadmapSection({
  todayISO,
  selectedDateISO,
  subjects,
  roundsByTopic,
  chapterTotals,
  onCycleRound,
  onAddTopicToToday,
  onExpandTopicSubItems,
  onSortSubjectByPage,
}: RoundRoadmapSectionProps) {
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(subjects[0]?.id || "");
  const [addedTopicIds, setAddedTopicIds] = useState<Set<string>>(new Set());
  const [openUnitIds, setOpenUnitIds] = useState<Record<string, boolean>>({});

  const activeSubject = useMemo(
    () => subjects.find((s) => s.id === selectedSubjectId) || subjects[0],
    [subjects, selectedSubjectId]
  );

  const unitGroups = useMemo(() => {
    if (!activeSubject) return [];
    let globalIdx = 0;
    return activeSubject.units.map((unit) => {
      const items = unit.topics.map((t) => {
        const idx = globalIdx++;
        const records = roundsByTopic[t.id] || [];
        const recordByRound = new Map<number, TopicRoundRecord>();
        let latestDate: string | null = null;
        for (const r of records) {
          recordByRound.set(r.round, r);
          if (!latestDate || r.dateISO > latestDate) latestDate = r.dateISO;
        }
        return {
          topic: t,
          topicColor: getMutedTopicColor(t.color, idx),
          recordByRound,
          completedCount: records.length,
          latestDate,
          chapterProgress: t.chapterCode ? chapterTotals[t.chapterCode] : undefined,
        };
      });
      return {
        unit,
        items,
        pageRange: getPageRangeLabel(unit.topics),
      };
    });
  }, [activeSubject, roundsByTopic, chapterTotals]);

  const allSubjectItems = useMemo(() => unitGroups.flatMap((g) => g.items), [unitGroups]);
  const hasAnyPages = useMemo(
    () => allSubjectItems.some((item) => typeof item.topic.pageStart === "number"),
    [allSubjectItems]
  );
  const hasPartGroups =
    unitGroups.length >= 2 ||
    (unitGroups.length === 1 &&
      unitGroups[0].unit.title &&
      unitGroups[0].unit.title !== "기본 목차");

  const subjectColor = activeSubject
    ? getMutedSubjectColor(
        activeSubject.title,
        activeSubject.color,
        Math.max(0, subjects.findIndex((s) => s.id === activeSubject.id))
      )
    : "#4F7CAC";

  const targetRounds = activeSubject?.targetRounds ?? 3;
  const overallProgressPct = useMemo(() => {
    if (allSubjectItems.length === 0) return 0;
    const totalTarget = allSubjectItems.length * targetRounds;
    const achieved = allSubjectItems.reduce(
      (sum, item) => sum + Math.min(targetRounds, item.completedCount),
      0
    );
    return Math.round((achieved / Math.max(1, totalTarget)) * 100);
  }, [allSubjectItems, targetRounds]);

  const isUnitOpen = (unitId: string, uIdx: number) =>
    openUnitIds[unitId] !== undefined ? openUnitIds[unitId] : uIdx === 0;

  const renderTopicRow = (item: (typeof allSubjectItems)[number]) => {
    const { topic, topicColor, recordByRound, completedCount, latestDate, chapterProgress } = item;
    const isAdded = addedTopicIds.has(topic.id);
    const daysAgo = latestDate ? diffDaysISO(latestDate, todayISO) : null;
    const elapsedLabel =
      daysAgo === null
        ? "미학습"
        : daysAgo === 0
          ? "오늘 회독"
          : daysAgo > 0
            ? `${daysAgo}일 전`
            : `${formatShortMMDD(latestDate!)}`;
    const pageSpan =
      typeof topic.pageStart === "number" &&
      typeof topic.pageEnd === "number" &&
      topic.pageEnd > topic.pageStart
        ? `p.${topic.pageStart}~${topic.pageEnd} (${topic.pageEnd - topic.pageStart + 1}p)`
        : typeof topic.pageStart === "number"
          ? `p.${topic.pageStart}`
          : null;
    const subCount = topic.subItems?.length ?? 0;
    const parsedTopic = parseStructuredHeading(topic.title);
    const examLink = resolveTopicExamLink({
      explicitChapterCode: topic.chapterCode,
      topicTitle: topic.title,
      hierarchyPath: topic.hierarchyPath,
      subjectTitle: activeSubject?.title,
    });

    return (
      <li key={topic.id} className="py-3.5 space-y-2.5">
        <div className="flex items-start gap-2">
          <span
            className="w-2.5 h-2.5 rounded-full mt-1.5 shrink-0"
            style={{ backgroundColor: topicColor }}
          />
          <div className="min-w-0 flex-1">
            {topic.hierarchyPath && topic.hierarchyPath.length >= 2 && (
              <div className="text-[10.5px] text-[var(--hp-text-3)] truncate">
                {topic.hierarchyPath[topic.hierarchyPath.length - 1]}
              </div>
            )}
            <div className="text-[13.5px] font-semibold text-[var(--hp-text)] leading-snug flex items-center gap-1.5 flex-wrap">
              {parsedTopic.badge && (
                <span className="px-1.5 py-0.2 rounded bg-[var(--hp-surface-2)] border border-[var(--hp-border)] text-[10px] font-bold text-[var(--hp-text-2)] hp-tabular shrink-0">
                  {parsedTopic.badge}
                </span>
              )}
              <span>
                {!parsedTopic.badge && topic.topicNo ? `${topic.topicNo}. ` : ""}
                {parsedTopic.label}
              </span>
            </div>
            {pageSpan && (
              <div className="text-[11px] text-[var(--hp-text-3)] mt-0.5 hp-tabular">{pageSpan}</div>
            )}
          </div>
        </div>

        {/* 대형 챕터 원탭 소단원 펼치기 버튼 */}
        {subCount >= 2 && onExpandTopicSubItems && (
          <button
            type="button"
            onClick={() => onExpandTopicSubItems(topic.id)}
            className="w-full px-3 py-2 rounded-lg bg-sky-500/12 hover:bg-sky-500/20 border border-sky-500/35 text-[var(--hp-info)] text-[11px] font-bold flex items-center justify-between gap-2 transition"
          >
            <span className="inline-flex items-center gap-1.5 truncate">
              <Scissors className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">하위 소단원 {subCount}개 · 분량이 큰 단원입니다</span>
            </span>
            <span className="shrink-0 underline">{subCount}개로 쪼개기 →</span>
          </button>
        )}

        <div className="pl-4 flex items-center justify-between gap-2 flex-wrap">
          <div className="text-xs text-[var(--hp-text-2)] hp-tabular flex items-center gap-1.5 flex-wrap">
            <span className="font-semibold text-[var(--hp-text)]">{completedCount}회독</span>
            <span className="text-[var(--hp-text-3)]">·</span>
            <span>{elapsedLabel}</span>
            {(chapterProgress?.solvedCount || topic.questionCount) && (
              <>
                <span className="text-[var(--hp-text-3)]">·</span>
                <span>
                  기출 {chapterProgress?.solvedCount ?? 0}/{topic.questionCount ?? 0}제
                  {chapterProgress && chapterProgress.solvedCount > 0
                    ? ` (${Math.round((chapterProgress.correctCount / chapterProgress.solvedCount) * 100)}%)`
                    : ""}
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {examLink.chapterCode && (
              <>
                <Link
                  href={`/study/solve?chapter=${encodeURIComponent(examLink.chapterCode)}`}
                  className="h-7 px-2.5 rounded-lg text-[11px] font-medium border border-[var(--hp-border)] hover:border-[var(--hp-border-strong)] bg-[var(--hp-surface)] text-[var(--hp-text)] flex items-center gap-0.5 transition"
                >
                  <span>기출</span>
                  <ArrowUpRight className="w-3 h-3 stroke-[1.75]" />
                </Link>
                <Link
                  href={`/study/ox?chapter=${encodeURIComponent(examLink.chapterCode)}&label=${encodeURIComponent(examLink.oxKeyword)}`}
                  className="h-7 px-2 rounded-lg text-[11px] font-medium border border-[var(--hp-border)] hover:border-[var(--hp-border-strong)] bg-[var(--hp-surface)] text-[var(--hp-text)] flex items-center transition"
                >
                  O/X
                </Link>
                <Link
                  href={`/study/graph?chapter=${encodeURIComponent(examLink.chapterCode)}`}
                  className="h-7 px-2 rounded-lg text-[11px] font-medium border border-[var(--hp-border)] hover:border-[var(--hp-border-strong)] bg-[var(--hp-surface)] text-[var(--hp-text)] flex items-center transition"
                >
                  볼트
                </Link>
              </>
            )}
            <button
              type="button"
              onClick={() => {
                if (!activeSubject) return;
                onAddTopicToToday({
                  topicId: topic.id,
                  subjectId: activeSubject.id,
                  title: `${topic.topicNo ? `${topic.topicNo}. ` : ""}${topic.title}`,
                  subjectTitle: activeSubject.shortTitle || activeSubject.title,
                  subjectColor: topicColor,
                });
                setAddedTopicIds((prev) => new Set(prev).add(topic.id));
              }}
              className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold border flex items-center gap-0.5 transition ${
                isAdded
                  ? "bg-[var(--hp-surface-2)] border-[var(--hp-border-strong)] text-[var(--hp-text-2)]"
                  : "border-[var(--hp-border-strong)] bg-[var(--hp-surface)] text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)]"
              }`}
            >
              <Plus className="w-3 h-3 stroke-[2]" />
              <span>{isAdded ? "담김" : "오늘"}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-5 gap-1.5">
          {ROUND_STAMPS.map((roundNo) => {
            const rec = recordByRound.get(roundNo);
            const isDone = rec?.status === "done";
            const isReview = rec?.status === "review";
            return (
              <button
                key={roundNo}
                type="button"
                onClick={() => onCycleRound(topic.id, roundNo, selectedDateISO)}
                className="py-2 px-1 rounded-lg border flex flex-col items-center justify-center leading-tight transition"
                style={{
                  backgroundColor: isDone
                    ? topicColor
                    : isReview
                      ? "rgba(199, 154, 75, 0.16)"
                      : "transparent",
                  borderColor: isDone
                    ? topicColor
                    : isReview
                      ? "var(--hp-warn)"
                      : "var(--hp-border)",
                  color: isDone ? "#FFFFFF" : isReview ? "var(--hp-warn)" : "var(--hp-text-2)",
                }}
              >
                <span className="text-xs hp-tabular font-semibold">
                  {isReview ? `${roundNo}R 재` : `${roundNo}R`}
                </span>
                <span className="text-[10.5px] hp-tabular opacity-85 mt-0.5">
                  {rec ? formatShortMMDD(rec.dateISO) : "-"}
                </span>
              </button>
            );
          })}
        </div>
      </li>
    );
  };

  return (
    <section className="space-y-4">
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        {subjects.map((subj, idx) => {
          const color = getMutedSubjectColor(subj.title, subj.color, idx);
          const selected = subj.id === activeSubject?.id;
          return (
            <button
              key={subj.id}
              type="button"
              onClick={() => setSelectedSubjectId(subj.id)}
              className={`px-3 py-1.5 rounded-lg text-xs flex items-center gap-1.5 whitespace-nowrap border transition ${
                selected
                  ? "bg-[var(--hp-surface-2)] border-[var(--hp-border-strong)] text-[var(--hp-text)] font-semibold"
                  : "bg-[var(--hp-surface)] border-[var(--hp-border)] text-[var(--hp-text-2)]"
              }`}
            >
              <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: color }} />
              <span>{subj.shortTitle || subj.title}</span>
            </button>
          );
        })}
      </div>

      {activeSubject && (
        <div className="p-3.5 rounded-xl bg-[var(--hp-surface)] border border-[var(--hp-border)] space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[var(--hp-text)] truncate">
              {activeSubject.title} · 목표 {targetRounds}회독
            </span>
            <div className="flex items-center gap-2 shrink-0">
              {hasAnyPages && onSortSubjectByPage && (
                <button
                  type="button"
                  onClick={() => onSortSubjectByPage(activeSubject.id)}
                  className="px-2 py-0.5 rounded-md bg-[var(--hp-bg)] border border-[var(--hp-border-strong)] text-[11px] font-semibold text-[var(--hp-text)] inline-flex items-center gap-1 hover:bg-[var(--hp-surface-2)] transition"
                  title="PART와 단원을 책 페이지 순서대로 자동 정렬"
                >
                  <ArrowUpDown className="w-3 h-3 text-[var(--hp-info)]" />
                  <span>페이지순</span>
                </button>
              )}
              <span className="hp-tabular font-bold text-[var(--hp-text)]">{overallProgressPct}%</span>
            </div>
          </div>
          <div className="h-1.5 w-full rounded-full bg-[var(--hp-surface-2)] overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{ width: `${overallProgressPct}%`, backgroundColor: subjectColor }}
            />
          </div>
          <div className="text-[11px] text-[var(--hp-text-3)]">
            1회 탭: 완료({formatShortMMDD(selectedDateISO)}) · 2회 탭: 재복습 · 3회 탭: 취소
          </div>
        </div>
      )}

      {hasPartGroups ? (
        <div className="space-y-2.5">
          {unitGroups.length >= 2 && (
            <div className="flex items-center justify-between px-1 text-[11px] text-[var(--hp-text-3)]">
              <span>총 {unitGroups.length}개 PART</span>
              <button
                type="button"
                onClick={() => {
                  const allOpen = unitGroups.every((g, i) => isUnitOpen(g.unit.id, i));
                  const next: Record<string, boolean> = {};
                  for (const g of unitGroups) next[g.unit.id] = !allOpen;
                  setOpenUnitIds((prev) => ({ ...prev, ...next }));
                }}
                className="font-semibold text-[var(--hp-text-2)] hover:text-[var(--hp-text)] transition"
              >
                {unitGroups.every((g, i) => isUnitOpen(g.unit.id, i))
                  ? "모두 접기"
                  : "모두 펼치기"}
              </button>
            </div>
          )}
          {unitGroups.map(({ unit, items, pageRange }, uIdx) => {
            const open = isUnitOpen(unit.id, uIdx);
            const hasBig = items.some((it) => (it.topic.subItems?.length ?? 0) >= 2);
            const unitDone = items.reduce((sum, it) => sum + it.completedCount, 0);
            const unitProgressPct =
              items.length > 0
                ? Math.min(
                    100,
                    Math.round(
                      (items.reduce((s, it) => s + Math.min(targetRounds, it.completedCount), 0) /
                        Math.max(1, items.length * targetRounds)) *
                        100
                    )
                  )
                : 0;
            const parsedUnit = parseStructuredHeading(unit.title);
            return (
              <div
                key={unit.id}
                className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() =>
                    setOpenUnitIds((prev) => ({ ...prev, [unit.id]: !isUnitOpen(unit.id, uIdx) }))
                  }
                  className="w-full px-3.5 py-3 flex items-center justify-between gap-2 text-left bg-[var(--hp-surface)] hover:bg-[var(--hp-surface-2)] transition"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {open ? (
                      <ChevronDown className="w-4 h-4 text-[var(--hp-text-2)] shrink-0" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-[var(--hp-text-2)] shrink-0" />
                    )}
                    <FolderOpen className="w-4 h-4 shrink-0" style={{ color: subjectColor }} />
                    {parsedUnit.badge && (
                      <span className="px-1.5 py-0.2 rounded bg-[var(--hp-bg)] border border-[var(--hp-border-strong)] text-[10px] font-bold text-[var(--hp-text-2)] hp-tabular shrink-0">
                        {parsedUnit.badge}
                      </span>
                    )}
                    <span className="text-xs font-bold text-[var(--hp-text)] truncate">
                      {parsedUnit.label}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] text-[var(--hp-text-2)] hp-tabular shrink-0">
                    {hasBig && (
                      <span className="px-1.5 py-0.2 rounded bg-sky-500/15 text-[var(--hp-info)] text-[10px] font-bold">
                        쪼개기
                      </span>
                    )}
                    <span>{items.length}단원</span>
                    {pageRange && <span className="text-[var(--hp-text-3)]">{pageRange}</span>}
                    {unitDone > 0 && (
                      <span className="text-[var(--hp-success)] font-semibold">· {unitDone}R</span>
                    )}
                  </div>
                </button>
                {unitProgressPct > 0 && (
                  <div className="h-[2px] w-full bg-[var(--hp-surface-2)]">
                    <div
                      className="h-full transition-all duration-300"
                      style={{ width: `${unitProgressPct}%`, backgroundColor: subjectColor }}
                    />
                  </div>
                )}
                {open && (
                  <ul className="px-3.5 divide-y divide-[var(--hp-border)] border-t border-[var(--hp-border)]">
                    {items.map((it) => renderTopicRow(it))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <ul className="divide-y divide-[var(--hp-border)] border-y border-[var(--hp-border)]">
          {allSubjectItems.map((it) => renderTopicRow(it))}
        </ul>
      )}
    </section>
  );
}
