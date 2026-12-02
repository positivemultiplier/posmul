"use client";

import { useMemo, useState } from "react";
import { Check, ChevronDown, ChevronRight, FolderOpen, Search, X } from "lucide-react";
import type { StudySubjectNode } from "@/data/study-textbooks";
import { getMutedSubjectColor, getMutedTopicColor } from "@/lib/study-theme";
import {
  formatTimelineBlockLabel,
  parseStructuredHeading,
} from "@/domain/planner/toc-heading-format";

export interface TimelineBrushSelection {
  subjectId: string;
  subjectTitle: string;
  topicId?: string;
  label: string;
  color: string;
}

interface TimelineBrushPickerModalProps {
  isOpen: boolean;
  subjects: StudySubjectNode[];
  currentBrush: TimelineBrushSelection | null;
  onSelect: (brush: TimelineBrushSelection) => void;
  onClose: () => void;
}

export function TimelineBrushPickerModal({
  isOpen,
  subjects,
  currentBrush,
  onSelect,
  onClose,
}: TimelineBrushPickerModalProps) {
  const [query, setQuery] = useState("");
  const [activeSubjectId, setActiveSubjectId] = useState<string>(
    currentBrush?.subjectId || subjects[0]?.id || ""
  );
  const [openUnitIds, setOpenUnitIds] = useState<Record<string, boolean>>({});

  const activeSubjectIdx = useMemo(() => {
    const idx = subjects.findIndex((s) => s.id === activeSubjectId);
    return idx >= 0 ? idx : 0;
  }, [subjects, activeSubjectId]);

  const activeSubject = subjects[activeSubjectIdx] || subjects[0] || null;
  const trimmedQuery = query.trim().toLowerCase();

  // 검색어가 있으면 전 과목 세부 단원 즉시 검색, 없으면 선택 과목의 PART 트리 표시
  const searchResults = useMemo(() => {
    if (!trimmedQuery) return [];
    const list: Array<TimelineBrushSelection & { badge: string | null; unitTitle: string }> = [];
    subjects.forEach((subj, sIdx) => {
      let tGlobal = 0;
      subj.units.forEach((unit) => {
        unit.topics.forEach((topic) => {
          const tColor = getMutedTopicColor(topic.color, tGlobal++);
          const parsed = parseStructuredHeading(topic.title);
          const hay = `${subj.title} ${unit.title} ${topic.title}`.toLowerCase();
          if (hay.includes(trimmedQuery)) {
            list.push({
              subjectId: subj.id,
              subjectTitle: subj.shortTitle || subj.title,
              topicId: topic.id,
              label: formatTimelineBlockLabel(topic.title),
              color: tColor || getMutedSubjectColor(subj.title, subj.color, sIdx),
              badge: parsed.badge,
              unitTitle: parseStructuredHeading(unit.title).label,
            });
          }
        });
      });
    });
    return list.slice(0, 40);
  }, [subjects, trimmedQuery]);

  if (!isOpen) return null;

  const isUnitOpen = (unitId: string, uIdx: number) =>
    openUnitIds[unitId] !== undefined ? openUnitIds[unitId] : uIdx === 0;

  const handlePick = (brush: TimelineBrushSelection) => {
    onSelect(brush);
    setQuery("");
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[80] bg-black/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-2.5 sm:p-3"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[440px] max-h-[82vh] rounded-2xl bg-[var(--hp-bg)] border border-[var(--hp-border-strong)] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 헤더 */}
        <div className="px-4 py-3 border-b border-[var(--hp-border)] flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[var(--hp-text)]">타임라인 과목 · 세부 단원 선택</h3>
            <p className="text-[11px] text-[var(--hp-text-3)]">
              세부 단원을 고르면 10분 시트에 단원명으로 표시됩니다
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg hover:bg-[var(--hp-surface)] flex items-center justify-center text-[var(--hp-text-2)]"
            aria-label="닫기"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 즉시 검색창 */}
        <div className="px-4 pt-3 pb-2 space-y-2 border-b border-[var(--hp-border)]">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[var(--hp-text-3)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="단원 검색 (예: 시설관리, 주택법, 승강기...)"
              className="w-full h-9 pl-9 pr-8 rounded-xl bg-[var(--hp-surface)] border border-[var(--hp-border)] focus:border-[var(--hp-border-strong)] text-xs text-[var(--hp-text)] placeholder:text-[var(--hp-text-3)] outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--hp-text-3)]"
                aria-label="검색어 지우기"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {!trimmedQuery && (
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {subjects.map((subj, idx) => {
                const color = getMutedSubjectColor(subj.title, subj.color, idx);
                const selected = subj.id === activeSubject?.id;
                return (
                  <button
                    key={subj.id}
                    type="button"
                    onClick={() => setActiveSubjectId(subj.id)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] flex items-center gap-1.5 whitespace-nowrap border transition ${
                      selected
                        ? "bg-[var(--hp-surface-2)] border-[var(--hp-border-strong)] text-[var(--hp-text)] font-bold"
                        : "bg-[var(--hp-surface)] border-[var(--hp-border)] text-[var(--hp-text-2)]"
                    }`}
                  >
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: color }} />
                    <span>{subj.shortTitle || subj.title}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* 목록 본문 */}
        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2">
          {trimmedQuery ? (
            searchResults.length === 0 ? (
              <div className="py-10 text-center text-xs text-[var(--hp-text-3)]">
                "{query}"에 해당하는 세부 단원이 없습니다.
              </div>
            ) : (
              <ul className="space-y-1.5">
                {searchResults.map((item) => {
                  const isCurrent = currentBrush?.topicId === item.topicId;
                  return (
                    <li key={`${item.subjectId}-${item.topicId}`}>
                      <button
                        type="button"
                        onClick={() => handlePick(item)}
                        className={`w-full px-3 py-2.5 rounded-xl border text-left flex items-center justify-between gap-2 transition ${
                          isCurrent
                            ? "bg-[var(--hp-surface-2)] border-[var(--hp-border-strong)]"
                            : "bg-[var(--hp-surface)] border-[var(--hp-border)] hover:border-[var(--hp-border-strong)]"
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: item.color }}
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-[var(--hp-text)] truncate">
                              {item.badge ? `[${item.badge}] ` : ""}
                              {item.label}
                            </div>
                            <div className="text-[10.5px] text-[var(--hp-text-3)] truncate">
                              {item.subjectTitle} · {item.unitTitle}
                            </div>
                          </div>
                        </div>
                        {isCurrent && <Check className="w-4 h-4 text-[var(--hp-success)] shrink-0" />}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )
          ) : activeSubject ? (
            <>
              {/* 과목 전체 선택(보조) */}
              <div className="flex items-center justify-between px-1 pb-1">
                <span className="text-[11px] font-semibold text-[var(--hp-text-2)]">
                  {activeSubject.title} · PART별 세부 단원
                </span>
                <button
                  type="button"
                  onClick={() =>
                    handlePick({
                      subjectId: activeSubject.id,
                      subjectTitle: activeSubject.shortTitle || activeSubject.title,
                      label: activeSubject.shortTitle || activeSubject.title,
                      color: getMutedSubjectColor(
                        activeSubject.title,
                        activeSubject.color,
                        activeSubjectIdx
                      ),
                    })
                  }
                  className="text-[11px] text-[var(--hp-info)] font-semibold hover:underline"
                >
                  과목 대표명으로 선택
                </button>
              </div>

              {(() => {
                let globalTopicIdx = 0;
                const subjColor = getMutedSubjectColor(
                  activeSubject.title,
                  activeSubject.color,
                  activeSubjectIdx
                );
                const hasParts =
                  activeSubject.units.length >= 2 ||
                  (activeSubject.units.length === 1 &&
                    activeSubject.units[0].title !== "기본 목차");

                return activeSubject.units.map((unit, uIdx) => {
                  const open = !hasParts || isUnitOpen(unit.id, uIdx);
                  const parsedUnit = parseStructuredHeading(unit.title);
                  const startIdx = globalTopicIdx;
                  globalTopicIdx += unit.topics.length;

                  return (
                    <div
                      key={unit.id}
                      className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] overflow-hidden"
                    >
                      {hasParts && (
                        <button
                          type="button"
                          onClick={() =>
                            setOpenUnitIds((prev) => ({
                              ...prev,
                              [unit.id]: !isUnitOpen(unit.id, uIdx),
                            }))
                          }
                          className="w-full px-3 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-[var(--hp-surface-2)] transition"
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            {open ? (
                              <ChevronDown className="w-3.5 h-3.5 text-[var(--hp-text-2)] shrink-0" />
                            ) : (
                              <ChevronRight className="w-3.5 h-3.5 text-[var(--hp-text-2)] shrink-0" />
                            )}
                            <FolderOpen className="w-3.5 h-3.5 shrink-0" style={{ color: subjColor }} />
                            {parsedUnit.badge && (
                              <span className="px-1.5 py-0.2 rounded bg-[var(--hp-bg)] border border-[var(--hp-border-strong)] text-[10px] font-bold text-[var(--hp-text-2)] shrink-0">
                                {parsedUnit.badge}
                              </span>
                            )}
                            <span className="text-xs font-bold text-[var(--hp-text)] truncate">
                              {parsedUnit.label}
                            </span>
                          </div>
                          <span className="text-[11px] text-[var(--hp-text-3)] hp-tabular shrink-0">
                            {unit.topics.length}단원
                          </span>
                        </button>
                      )}

                      {open && (
                        <ul className="divide-y divide-[var(--hp-border)] border-t border-[var(--hp-border)] bg-[var(--hp-bg)]">
                          {unit.topics.map((topic, localIdx) => {
                            const tColor = getMutedTopicColor(topic.color, startIdx + localIdx);
                            const parsedTopic = parseStructuredHeading(topic.title);
                            const cleanLabel = formatTimelineBlockLabel(topic.title);
                            const isCurrent = currentBrush?.topicId === topic.id;
                            return (
                              <li key={topic.id}>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handlePick({
                                      subjectId: activeSubject.id,
                                      subjectTitle: activeSubject.shortTitle || activeSubject.title,
                                      topicId: topic.id,
                                      label: cleanLabel,
                                      color: tColor,
                                    })
                                  }
                                  className={`w-full px-3 py-2.5 flex items-center justify-between gap-2 text-left transition ${
                                    isCurrent ? "bg-[var(--hp-surface-2)]" : "hover:bg-[var(--hp-surface)]"
                                  }`}
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    <span
                                      className="w-2.5 h-2.5 rounded-full shrink-0"
                                      style={{ backgroundColor: tColor }}
                                    />
                                    {parsedTopic.badge && (
                                      <span className="px-1.5 py-0.2 rounded bg-[var(--hp-surface)] border border-[var(--hp-border)] text-[10px] font-bold text-[var(--hp-text-2)] shrink-0">
                                        {parsedTopic.badge}
                                      </span>
                                    )}
                                    <span className="text-xs font-medium text-[var(--hp-text)] truncate">
                                      {!parsedTopic.badge && topic.topicNo
                                        ? `${topic.topicNo}. `
                                        : ""}
                                      {parsedTopic.label}
                                    </span>
                                  </div>
                                  {isCurrent && (
                                    <Check className="w-4 h-4 text-[var(--hp-success)] shrink-0" />
                                  )}
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                  );
                });
              })()}
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
