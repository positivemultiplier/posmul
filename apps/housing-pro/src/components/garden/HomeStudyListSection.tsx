"use client";

import { useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  FolderOpen,
  GitCompareArrows,
  Play,
  RotateCw,
  Scissors,
  X,
} from "lucide-react";
import type {
  StudySessionLog,
  StudyTodoItem,
  StudyTopicNode,
  StudyUnitNode,
} from "@/data/study-textbooks";
import { getTodoLoggedSeconds } from "@/lib/study-metrics";
import {
  formatClockHHMMSS,
  formatCompactMinutes,
  getMutedTopicColor,
} from "@/lib/study-theme";
import { resolveTopicExamLink } from "@/domain/study/topic-to-exam-matcher";
import { parseStructuredHeading } from "@/domain/planner/toc-heading-format";

export { HomeWeedsList } from "@/components/garden/HomeWeedsList";

export interface HomeSubjectRow {
  id: string;
  title: string;
  shortTitle: string;
  color: string;
  liveSeconds: number;
  isRunning: boolean;
  dayTodos: StudyTodoItem[];
  units: StudyUnitNode[];
  topics: StudyTopicNode[];
  completedRounds: number;
  memoryHealthPct: number | null;
}

interface HomeSubjectsListProps {
  rows: HomeSubjectRow[];
  expandedSubjectId: string | null;
  studySessions: StudySessionLog[];
  topicSecondsMap: Map<string, number>;
  topicRoundMap: Map<string, number>;
  quickTimer: {
    active: boolean;
    todoId?: string;
    topicId?: string;
    elapsedSeconds: number;
  };
  onToggleExpand: (subjectId: string) => void;
  onStartSubject: (row: HomeSubjectRow) => void;
  onStartTodo: (row: HomeSubjectRow, todo: StudyTodoItem) => void;
  onStartTopic: (row: HomeSubjectRow, topic: StudyTopicNode, topicIdx: number) => void;
  onToggleTodo: (todo: StudyTodoItem) => void;
  onDeleteTodo?: (todoId: string) => void;
  onQuickRoundHarvest: (topicId: string, isWeed?: boolean) => void;
  onDecrementRound?: (topicId: string) => void;
  onExpandTopicSubItems?: (topicId: string) => void;
}

function getUnitPageBadge(topics: StudyTopicNode[]): string | null {
  const starts = topics.map((t) => t.pageStart).filter((p): p is number => typeof p === "number");
  const ends = topics
    .map((t) => t.pageEnd ?? t.pageStart)
    .filter((p): p is number => typeof p === "number");
  if (starts.length === 0) return null;
  const minP = Math.min(...starts);
  const maxP = ends.length > 0 ? Math.max(...ends) : minP;
  return maxP > minP ? `p.${minP}~${maxP}` : `p.${minP}`;
}

export function HomeSubjectsList({
  rows, expandedSubjectId, studySessions, topicSecondsMap, topicRoundMap, quickTimer,
  onToggleExpand, onStartSubject, onStartTodo, onStartTopic, onToggleTodo,
  onDeleteTodo, onQuickRoundHarvest, onDecrementRound, onExpandTopicSubItems,
}: HomeSubjectsListProps) {
  const [openUnitIds, setOpenUnitIds] = useState<Record<string, boolean>>({});

  const isUnitOpen = (unitId: string, unitIdx: number) =>
    openUnitIds[unitId] !== undefined ? openUnitIds[unitId] : unitIdx === 0;

  const toggleUnit = (unitId: string, unitIdx: number) => {
    setOpenUnitIds((prev) => ({ ...prev, [unitId]: !isUnitOpen(unitId, unitIdx) }));
  };

  const renderTopicCard = (row: HomeSubjectRow, topic: StudyTopicNode, tIdx: number) => {
    const tColor = getMutedTopicColor(topic.color, tIdx);
    const isTopicRunning = quickTimer.active && quickTimer.topicId === topic.id;
    const tSec =
      (topicSecondsMap.get(topic.id) ?? 0) + (isTopicRunning ? quickTimer.elapsedSeconds : 0);
    const topicRounds = topicRoundMap.get(topic.id) ?? 0;
    const parsedTopic = parseStructuredHeading(topic.title);
    const examLink = resolveTopicExamLink({
      explicitChapterCode: topic.chapterCode,
      topicTitle: topic.title,
      hierarchyPath: topic.hierarchyPath,
      subjectTitle: row.title,
    });
    const solveHref = examLink.chapterCode
      ? `/study/solve?chapter=${encodeURIComponent(examLink.chapterCode)}`
      : "/study/solve";
    const oxHref = examLink.chapterCode
      ? `/study/ox?chapter=${encodeURIComponent(examLink.chapterCode)}&label=${encodeURIComponent(examLink.oxKeyword)}`
      : "/study/ox?mode=frequent";
    const vaultHref = examLink.chapterCode
      ? `/study/graph?chapter=${encodeURIComponent(examLink.chapterCode)}&label=${encodeURIComponent(examLink.oxKeyword)}`
      : "/study/graph";
    const pageSpan =
      typeof topic.pageStart === "number" &&
      typeof topic.pageEnd === "number" &&
      topic.pageEnd > topic.pageStart
        ? `p.${topic.pageStart}~${topic.pageEnd} (${topic.pageEnd - topic.pageStart + 1}p)`
        : typeof topic.pageStart === "number"
          ? `p.${topic.pageStart}`
          : null;
    const subCount = topic.subItems?.length ?? 0;

    return (
      <li
        key={topic.id}
        className="p-3 rounded-xl bg-[var(--hp-surface)] border border-[var(--hp-border)] hover:border-[var(--hp-border-strong)] transition space-y-2.5"
      >
        <div className="flex items-start justify-between gap-2.5">
          <button
            type="button"
            onClick={() => onStartTopic(row, topic, tIdx)}
            className="flex items-start gap-2 min-w-0 flex-1 text-left"
          >
            <span
              className="w-2.5 h-2.5 rounded-full mt-1 shrink-0"
              style={{ backgroundColor: tColor }}
            />
            <div className="min-w-0">
              {topic.hierarchyPath && topic.hierarchyPath.length >= 2 && (
                <div className="text-[10.5px] text-[var(--hp-text-3)] truncate">
                  {topic.hierarchyPath[topic.hierarchyPath.length - 1]}
                </div>
              )}
              <div className="text-[13px] font-semibold text-[var(--hp-text)] leading-snug flex items-center gap-1.5 flex-wrap">
                {parsedTopic.badge && (
                  <span className="px-1.5 py-0.2 rounded bg-[var(--hp-bg)] border border-[var(--hp-border)] text-[10px] font-bold text-[var(--hp-text-2)] hp-tabular shrink-0">
                    {parsedTopic.badge}
                  </span>
                )}
                <span>
                  {!parsedTopic.badge && topic.topicNo ? `${topic.topicNo}. ` : ""}
                  {parsedTopic.label}
                </span>
              </div>
              <div className="text-[11px] text-[var(--hp-text-2)] mt-1 flex items-center gap-1.5 flex-wrap hp-tabular">
                <span>{formatClockHHMMSS(tSec)}</span>
                {pageSpan && <span className="text-[var(--hp-text-3)]">· {pageSpan}</span>}
                {topicRounds > 0 && (
                  <span className="text-[var(--hp-success)] font-semibold">· {topicRounds}회독</span>
                )}
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onStartTopic(row, topic, tIdx)}
            className={`w-9 h-9 rounded-full border flex items-center justify-center shrink-0 transition ${
              isTopicRunning
                ? "bg-[var(--hp-accent)] text-[var(--hp-accent-fg)] border-transparent"
                : "border-[var(--hp-border-strong)] text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)]"
            }`}
            aria-label={`${topic.title} 타이머 시작`}
          >
            <Play className="w-3.5 h-3.5 stroke-[2] translate-x-[0.5px]" />
          </button>
        </div>

        {subCount >= 2 && onExpandTopicSubItems && (
          <button
            type="button"
            onClick={() => onExpandTopicSubItems(topic.id)}
            className="w-full px-2.5 py-2 rounded-lg bg-sky-500/12 hover:bg-sky-500/20 border border-sky-500/35 text-[var(--hp-info)] text-[11px] font-bold flex items-center justify-between gap-2 transition"
          >
            <span className="inline-flex items-center gap-1.5 truncate">
              <Scissors className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">하위 소단원 {subCount}개 포함 · 쪼개서 공부하기</span>
            </span>
            <span className="shrink-0 underline">{subCount}개로 펼치기 →</span>
          </button>
        )}

        <div className="grid grid-cols-4 gap-1.5">
          {topicRounds > 0 && onDecrementRound ? (
            <div className="h-8 rounded-lg bg-emerald-500/12 border border-emerald-500/35 flex items-center justify-between overflow-hidden">
              <button
                type="button"
                onClick={() => onDecrementRound(topic.id)}
                className="w-6 h-full text-xs font-bold text-[var(--hp-text-2)] hover:bg-emerald-500/20 transition"
                title="회독 1회 취소 (-1R)"
                aria-label="회독 1회 취소"
              >
                -
              </button>
              <span className="text-[11px] font-bold text-[var(--hp-success)] hp-tabular">
                {topicRounds}R
              </span>
              <button
                type="button"
                onClick={() => onQuickRoundHarvest(topic.id, false)}
                className="w-6 h-full text-xs font-bold text-[var(--hp-success)] hover:bg-emerald-500/20 transition"
                title="회독 1회 추가 (+1R)"
                aria-label="회독 1회 추가"
              >
                +
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onQuickRoundHarvest(topic.id, false)}
              className="h-8 rounded-lg bg-emerald-500/12 border border-emerald-500/35 text-[var(--hp-success)] text-[11px] font-bold hover:bg-emerald-500/20 transition"
              title="1회독 완료 기록 (실수 시 - 버튼으로 바로 취소 가능)"
            >
              +1R 회독
            </button>
          )}
          <Link
            href={solveHref}
            className="h-8 rounded-lg bg-[var(--hp-bg)] border border-[var(--hp-border)] hover:border-[var(--hp-border-strong)] text-[11px] font-semibold text-[var(--hp-text)] flex items-center justify-center gap-1 transition"
            title={examLink.matchedLabel ? `연관 기출: ${examLink.matchedLabel}` : "단원 기출 풀기"}
          >
            <BookOpen className="w-3 h-3 text-[var(--hp-text-2)]" />
            <span>기출</span>
          </Link>
          <Link
            href={oxHref}
            className="h-8 rounded-lg bg-[var(--hp-bg)] border border-[var(--hp-border)] hover:border-[var(--hp-border-strong)] text-[11px] font-semibold text-[var(--hp-text)] flex items-center justify-center gap-1 transition"
            title={examLink.chapterCode ? `${examLink.oxKeyword} 선지 O/X 바로 풀기` : "빈출 선지 O/X"}
          >
            <RotateCw className="w-3 h-3 text-[var(--hp-text-2)]" />
            <span>O/X</span>
          </Link>
          <Link
            href={vaultHref}
            className="h-8 rounded-lg bg-[var(--hp-bg)] border border-[var(--hp-border)] hover:border-[var(--hp-border-strong)] text-[11px] font-semibold text-[var(--hp-text)] flex items-center justify-center gap-1 transition"
            title={examLink.matchedLabel ? `연관 볼트: ${examLink.matchedLabel}` : "볼트 지식그래프"}
          >
            <GitCompareArrows className="w-3 h-3 text-[var(--hp-text-2)]" />
            <span>볼트</span>
          </Link>
        </div>
      </li>
    );
  };

  return (
    <ul className="divide-y divide-[var(--hp-border)]">
      {rows.map((row) => {
        const isExpanded = expandedSubjectId === row.id;
        const hasPartGroups =
          row.units.length >= 2 ||
          (row.units.length === 1 && row.units[0].title && row.units[0].title !== "기본 목차");
        const allPartsOpen =
          hasPartGroups && row.units.every((u, idx) => isUnitOpen(u.id, idx));

        return (
          <li key={row.id} className="py-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => onToggleExpand(row.id)}
                className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
              >
                {isExpanded ? (
                  <ChevronDown className="w-4 h-4 stroke-[1.75] text-[var(--hp-text-2)] shrink-0" />
                ) : (
                  <ChevronRight className="w-4 h-4 stroke-[1.75] text-[var(--hp-text-2)] shrink-0" />
                )}
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: row.color }}
                />
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[var(--hp-text)] truncate">
                    {row.title}
                  </div>
                  <div className="text-[11px] text-[var(--hp-text-2)] mt-0.5 flex items-center gap-1.5 flex-wrap">
                    {hasPartGroups && <span>{row.units.length} PART ·</span>}
                    <span>{row.topics.length}단원</span>
                    {row.completedRounds > 0 && (
                      <span className="text-[var(--hp-success)] font-semibold">
                        · {row.completedRounds}회독
                      </span>
                    )}
                    {row.dayTodos.length > 0 && <span>· 오늘 {row.dayTodos.length}건</span>}
                  </div>
                </div>
              </button>

              <div className="flex items-center gap-2.5 shrink-0">
                <span className="text-sm hp-tabular text-[var(--hp-text-2)]">
                  {formatClockHHMMSS(row.liveSeconds)}
                </span>
                <button
                  type="button"
                  onClick={() => onStartSubject(row)}
                  className={`w-9 h-9 rounded-full border flex items-center justify-center transition ${
                    row.isRunning
                      ? "bg-[var(--hp-accent)] text-[var(--hp-accent-fg)] border-transparent"
                      : "border-[var(--hp-border-strong)] text-[var(--hp-text)] hover:bg-[var(--hp-surface)]"
                  }`}
                  aria-label={`${row.title} 타이머 시작`}
                >
                  <Play className="w-3.5 h-3.5 stroke-[1.75] translate-x-[0.5px]" />
                </button>
              </div>
            </div>

            {row.dayTodos.length > 0 && (
              <ul className="pl-5 space-y-1.5">
                {row.dayTodos.map((todo) => {
                  const isTodoRunning = quickTimer.active && quickTimer.todoId === todo.id;
                  const loggedSec =
                    getTodoLoggedSeconds(studySessions, todo.id, todo.loggedSeconds ?? 0) +
                    (isTodoRunning ? quickTimer.elapsedSeconds : 0);
                  return (
                    <li
                      key={todo.id}
                      className="flex items-center justify-between gap-2 py-2 px-3 rounded-xl bg-[var(--hp-surface)] border border-[var(--hp-border)]"
                    >
                      <button
                        type="button"
                        onClick={() => onToggleTodo(todo)}
                        className="flex items-center gap-2 min-w-0 flex-1 text-left"
                      >
                        <span
                          className={`w-4 h-4 rounded-[4px] border flex items-center justify-center shrink-0 ${
                            todo.completed
                              ? "bg-[var(--hp-accent)] border-[var(--hp-accent)] text-[var(--hp-accent-fg)]"
                              : "border-[var(--hp-border-strong)]"
                          }`}
                        >
                          {todo.completed && <Check className="w-2.5 h-2.5 stroke-[2.2]" />}
                        </span>
                        <span
                          className={`text-xs truncate ${
                            todo.completed
                              ? "line-through text-[var(--hp-text-3)]"
                              : "text-[var(--hp-text)] font-medium"
                          }`}
                        >
                          {todo.title}
                        </span>
                      </button>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {loggedSec > 0 && (
                          <span className="text-[11px] hp-tabular text-[var(--hp-text-3)]">
                            {loggedSec >= 60
                              ? formatCompactMinutes(Math.floor(loggedSec / 60))
                              : `${loggedSec}s`}
                          </span>
                        )}
                        {!todo.completed && (
                          <button
                            type="button"
                            onClick={() => onStartTodo(row, todo)}
                            className={`w-7 h-7 rounded-full border flex items-center justify-center transition ${
                              isTodoRunning
                                ? "bg-[var(--hp-accent)] text-[var(--hp-accent-fg)] border-transparent"
                                : "border-[var(--hp-border-strong)] text-[var(--hp-text-2)] hover:text-[var(--hp-text)]"
                            }`}
                            aria-label={`${todo.title} 타이머 시작`}
                          >
                            <Play className="w-3 h-3 stroke-[2] translate-x-[0.5px]" />
                          </button>
                        )}
                        {onDeleteTodo && (
                          <button
                            type="button"
                            onClick={() => onDeleteTodo(todo.id)}
                            className="w-6 h-6 rounded-md hover:bg-[var(--hp-surface-2)] text-[var(--hp-text-3)] hover:text-[var(--hp-danger)] flex items-center justify-center transition"
                            aria-label={`${todo.title} 삭제`}
                            title="오늘 할 일 삭제"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            {isExpanded && row.topics.length > 0 && (
              <div className="pl-2 pt-1 space-y-2">
                {hasPartGroups && row.units.length >= 2 && (
                  <div className="flex items-center justify-between px-1 text-[11px] text-[var(--hp-text-3)]">
                    <span>{row.units.length}개 PART로 묶임</span>
                    <button
                      type="button"
                      onClick={() => {
                        const next: Record<string, boolean> = {};
                        for (const u of row.units) next[u.id] = !allPartsOpen;
                        setOpenUnitIds((prev) => ({ ...prev, ...next }));
                      }}
                      className="font-semibold text-[var(--hp-text-2)] hover:text-[var(--hp-text)] transition"
                    >
                      {allPartsOpen ? "모두 접기" : "모두 펼치기"}
                    </button>
                  </div>
                )}

                {hasPartGroups ? (
                  row.units.map((unit, uIdx) => {
                    const open = isUnitOpen(unit.id, uIdx);
                    const pageBadge = getUnitPageBadge(unit.topics);
                    const unitRounds = unit.topics.reduce(
                      (sum, t) => sum + (topicRoundMap.get(t.id) ?? 0),
                      0
                    );
                    const unitDoneTopics = unit.topics.filter(
                      (t) => (topicRoundMap.get(t.id) ?? 0) > 0
                    ).length;
                    const unitPct =
                      unit.topics.length > 0
                        ? Math.round((unitDoneTopics / unit.topics.length) * 100)
                        : 0;
                    const hasExpandableBig = unit.topics.some(
                      (t) => (t.subItems?.length ?? 0) >= 2
                    );
                    const parsedUnit = parseStructuredHeading(unit.title);
                    return (
                      <div
                        key={unit.id}
                        className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] overflow-hidden"
                      >
                        <button
                          type="button"
                          onClick={() => toggleUnit(unit.id, uIdx)}
                          className="w-full px-3 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-[var(--hp-surface)] transition"
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            {open ? (
                              <ChevronDown className="w-3.5 h-3.5 text-[var(--hp-text-2)] shrink-0" />
                            ) : (
                              <ChevronRight className="w-3.5 h-3.5 text-[var(--hp-text-2)] shrink-0" />
                            )}
                            <FolderOpen
                              className="w-3.5 h-3.5 shrink-0"
                              style={{ color: row.color }}
                            />
                            {parsedUnit.badge && (
                              <span className="px-1.5 py-0.2 rounded bg-[var(--hp-surface)] border border-[var(--hp-border-strong)] text-[10px] font-bold text-[var(--hp-text-2)] hp-tabular shrink-0">
                                {parsedUnit.badge}
                              </span>
                            )}
                            <span className="text-xs font-bold text-[var(--hp-text)] truncate">
                              {parsedUnit.label}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 text-[11px] text-[var(--hp-text-2)] hp-tabular shrink-0">
                            {hasExpandableBig && (
                              <span className="px-1.5 py-0.2 rounded bg-sky-500/15 text-[var(--hp-info)] text-[10px] font-bold">
                                쪼개기
                              </span>
                            )}
                            <span>{unit.topics.length}장</span>
                            {pageBadge && <span className="text-[var(--hp-text-3)]">{pageBadge}</span>}
                            {unitRounds > 0 && (
                              <span className="text-[var(--hp-success)] font-semibold">
                                · {unitRounds}R
                              </span>
                            )}
                          </div>
                        </button>
                        {unitPct > 0 && (
                          <div className="h-[2px] w-full bg-[var(--hp-surface-2)]">
                            <div
                              className="h-full transition-all duration-300"
                              style={{ width: `${unitPct}%`, backgroundColor: row.color }}
                            />
                          </div>
                        )}
                        {open && (
                          <ul className="px-2.5 pb-2.5 pt-1 space-y-2 border-t border-[var(--hp-border)]">
                            {unit.topics.map((topic, tIdx) => renderTopicCard(row, topic, tIdx))}
                          </ul>
                        )}
                      </div>
                    );
                  })
                ) : (
                  <ul className="space-y-2">
                    {row.topics.map((topic, tIdx) => renderTopicCard(row, topic, tIdx))}
                  </ul>
                )}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
