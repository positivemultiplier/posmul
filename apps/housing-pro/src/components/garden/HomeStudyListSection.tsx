"use client";

import Link from "next/link";
import {
  AlertCircle,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  GitCompareArrows,
  Play,
  RotateCw,
  Sparkles,
} from "lucide-react";
import type { ForgettingRemindItem } from "@/lib/forgetting-curve";
import type { StudySessionLog, StudyTodoItem, StudyTopicNode } from "@/data/study-textbooks";
import { getTodoLoggedSeconds } from "@/lib/study-metrics";
import {
  formatClockHHMMSS,
  formatCompactMinutes,
  getMutedTopicColor,
} from "@/lib/study-theme";

export interface HomeSubjectRow {
  id: string;
  title: string;
  shortTitle: string;
  color: string;
  liveSeconds: number;
  isRunning: boolean;
  dayTodos: StudyTodoItem[];
  topics: StudyTopicNode[];
  completedRounds: number;
  memoryHealthPct: number | null;
}

interface HomeWeedsListProps {
  urgentItems: ForgettingRemindItem[];
  onQuickRoundHarvest: (topicId: string, isWeed?: boolean) => void;
}

export function HomeWeedsList({ urgentItems, onQuickRoundHarvest }: HomeWeedsListProps) {
  if (urgentItems.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-[var(--hp-border)] bg-[var(--hp-surface)] p-5 text-center space-y-1.5">
        <Sparkles className="w-5 h-5 text-emerald-400 mx-auto" />
        <p className="text-xs font-semibold">지금 당장 시들어가는 망각 잡초가 없습니다!</p>
        <p className="text-[11px] text-[var(--hp-text-2)]">
          회독을 기록하면 에빙하우스 곡선(1·3·7·14·30일)에 맞춰 자동 알림이 뜹니다.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      {urgentItems.map((item) => (
        <div
          key={item.topicId}
          className="p-3 rounded-xl bg-[var(--hp-surface)] border border-orange-400/30 flex items-center justify-between gap-2.5"
        >
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 text-orange-400 shrink-0" />
              <span className="text-[10.5px] font-bold text-orange-300">
                기억 잔존율 {item.retentionPct}%
              </span>
              <span className="text-[10px] text-[var(--hp-text-3)]">· {item.urgencyLabel}</span>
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
            {item.topic.chapterCode && (
              <Link
                href={`/study/solve?chapter=${encodeURIComponent(item.topic.chapterCode)}`}
                className="px-2 py-1.5 rounded-lg bg-[var(--hp-bg)] border border-[var(--hp-border)] text-[10.5px] font-semibold text-[var(--hp-text-2)] hover:text-[var(--hp-text)] transition"
                title="이 단원 기출 바로 풀기"
              >
                기출
              </Link>
            )}
            <Link
              href="/study/ox"
              className="p-1.5 rounded-lg bg-[var(--hp-bg)] border border-[var(--hp-border)] text-[var(--hp-text-2)] hover:text-[var(--hp-text)]"
              title="3초 선지 O/X 복습"
            >
              <RotateCw className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      ))}
    </div>
  );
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
  onQuickRoundHarvest: (topicId: string, isWeed?: boolean) => void;
}

export function HomeSubjectsList({
  rows,
  expandedSubjectId,
  studySessions,
  topicSecondsMap,
  topicRoundMap,
  quickTimer,
  onToggleExpand,
  onStartSubject,
  onStartTodo,
  onStartTopic,
  onToggleTodo,
  onQuickRoundHarvest,
}: HomeSubjectsListProps) {
  return (
    <ul className="divide-y divide-[var(--hp-border)]">
      {rows.map((row) => {
        const isExpanded = expandedSubjectId === row.id;
        return (
          <li key={row.id} className="py-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => onToggleExpand(row.id)}
                className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
              >
                {isExpanded ? (
                  <ChevronDown className="w-3.5 h-3.5 stroke-[1.5] text-[var(--hp-text-3)] shrink-0" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 stroke-[1.5] text-[var(--hp-text-3)] shrink-0" />
                )}
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: row.color }}
                />
                <div className="min-w-0">
                  <div className="text-sm font-medium text-[var(--hp-text)] truncate">
                    {row.title}
                  </div>
                  <div className="text-[11px] text-[var(--hp-text-3)] mt-0.5 flex items-center gap-1.5">
                    <span>{row.topics.length}단원</span>
                    {row.completedRounds > 0 && (
                      <span className="text-emerald-400 font-semibold">
                        · {row.completedRounds}회독
                      </span>
                    )}
                    {row.memoryHealthPct !== null && (
                      <span
                        className={`font-semibold ${
                          row.memoryHealthPct >= 75
                            ? "text-emerald-400"
                            : row.memoryHealthPct >= 45
                              ? "text-amber-400"
                              : "text-rose-400"
                        }`}
                      >
                        · 기억 {row.memoryHealthPct}%
                      </span>
                    )}
                    {row.dayTodos.length > 0 && <span>· 오늘 {row.dayTodos.length}건</span>}
                  </div>
                  {row.memoryHealthPct !== null && (
                    <div className="mt-1.5 h-[3px] w-28 rounded-full bg-[var(--hp-surface-2)] overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          row.memoryHealthPct >= 75
                            ? "bg-emerald-400"
                            : row.memoryHealthPct >= 45
                              ? "bg-amber-400"
                              : "bg-rose-400"
                        }`}
                        style={{ width: `${row.memoryHealthPct}%` }}
                      />
                    </div>
                  )}
                </div>
              </button>

              <div className="flex items-center gap-3 shrink-0">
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
                      className="flex items-center justify-between gap-2 py-1.5 px-2.5 rounded-lg bg-[var(--hp-surface)] border border-[var(--hp-border)]"
                    >
                      <button
                        type="button"
                        onClick={() => onToggleTodo(todo)}
                        className="flex items-center gap-2 min-w-0 flex-1 text-left"
                      >
                        <span
                          className={`w-3.5 h-3.5 rounded-[3px] border flex items-center justify-center shrink-0 ${
                            todo.completed
                              ? "bg-[var(--hp-accent)] border-[var(--hp-accent)] text-[var(--hp-accent-fg)]"
                              : "border-[var(--hp-border-strong)]"
                          }`}
                        >
                          {todo.completed && <Check className="w-2.5 h-2.5 stroke-[2.2]" />}
                        </span>
                        <span
                          className="w-1.5 h-1.5 rounded-full shrink-0"
                          style={{ backgroundColor: todo.subjectColor || row.color }}
                        />
                        <span
                          className={`text-xs truncate ${
                            todo.completed
                              ? "line-through text-[var(--hp-text-3)]"
                              : "text-[var(--hp-text)]"
                          }`}
                        >
                          {todo.title}
                        </span>
                      </button>
                      <div className="flex items-center gap-2 shrink-0">
                        {loggedSec > 0 && (
                          <span className="text-[10.5px] hp-tabular text-[var(--hp-text-3)]">
                            {loggedSec >= 60
                              ? formatCompactMinutes(Math.floor(loggedSec / 60))
                              : `${loggedSec}s`}
                          </span>
                        )}
                        {!todo.completed && (
                          <button
                            type="button"
                            onClick={() => onStartTodo(row, todo)}
                            className={`w-6 h-6 rounded-full border flex items-center justify-center transition ${
                              isTodoRunning
                                ? "bg-[var(--hp-accent)] text-[var(--hp-accent-fg)] border-transparent"
                                : "border-[var(--hp-border)] hover:border-[var(--hp-border-strong)] text-[var(--hp-text-2)]"
                            }`}
                            aria-label={`${todo.title} 타이머 시작`}
                          >
                            <Play className="w-2.5 h-2.5 stroke-[2] translate-x-[0.5px]" />
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            {isExpanded && row.topics.length > 0 && (
              <ul className="pl-5 pt-1 space-y-1">
                {row.topics.map((topic, tIdx) => {
                  const tColor = getMutedTopicColor(topic.color, tIdx);
                  const isTopicRunning = quickTimer.active && quickTimer.topicId === topic.id;
                  const tSec =
                    (topicSecondsMap.get(topic.id) ?? 0) +
                    (isTopicRunning ? quickTimer.elapsedSeconds : 0);
                  const topicRounds = topicRoundMap.get(topic.id) ?? 0;

                  const solveHref = topic.chapterCode
                    ? `/study/solve?chapter=${encodeURIComponent(topic.chapterCode)}`
                    : "/study/solve";
                  const vaultHref = topic.chapterCode
                    ? `/study/graph?chapter=${encodeURIComponent(topic.chapterCode)}`
                    : "/study/graph";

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
                            <div className="text-[13px] font-semibold text-[var(--hp-text)] leading-snug">
                              {topic.topicNo ? `${topic.topicNo}. ` : ""}
                              {topic.title}
                            </div>
                            <div className="text-[11px] text-[var(--hp-text-2)] mt-1 flex items-center gap-2 hp-tabular">
                              <span>{formatClockHHMMSS(tSec)}</span>
                              {topicRounds > 0 && (
                                <span className="text-[var(--hp-success)] font-semibold">
                                  · {topicRounds}회독 완료
                                </span>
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

                      {/* 단원 직결 4대 액션 바 (넉넉한 터치 높이 32px) */}
                      <div className="grid grid-cols-4 gap-1.5">
                        <button
                          type="button"
                          onClick={() => onQuickRoundHarvest(topic.id, false)}
                          className="h-8 rounded-lg bg-emerald-500/12 border border-emerald-500/35 text-[var(--hp-success)] text-[11px] font-bold hover:bg-emerald-500/20 transition"
                          title="1회독 완료 기록"
                        >
                          +1R 회독
                        </button>
                        <Link
                          href={solveHref}
                          className="h-8 rounded-lg bg-[var(--hp-bg)] border border-[var(--hp-border)] hover:border-[var(--hp-border-strong)] text-[11px] font-semibold text-[var(--hp-text)] flex items-center justify-center gap-1 transition"
                        >
                          <BookOpen className="w-3 h-3 text-[var(--hp-text-2)]" />
                          <span>기출</span>
                        </Link>
                        <Link
                          href="/study/ox"
                          className="h-8 rounded-lg bg-[var(--hp-bg)] border border-[var(--hp-border)] hover:border-[var(--hp-border-strong)] text-[11px] font-semibold text-[var(--hp-text)] flex items-center justify-center gap-1 transition"
                        >
                          <RotateCw className="w-3 h-3 text-[var(--hp-text-2)]" />
                          <span>O/X</span>
                        </Link>
                        <Link
                          href={vaultHref}
                          className="h-8 rounded-lg bg-[var(--hp-bg)] border border-[var(--hp-border)] hover:border-[var(--hp-border-strong)] text-[11px] font-semibold text-[var(--hp-text)] flex items-center justify-center gap-1 transition"
                        >
                          <GitCompareArrows className="w-3 h-3 text-[var(--hp-text-2)]" />
                          <span>볼트</span>
                        </Link>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </li>
        );
      })}
    </ul>
  );
}
