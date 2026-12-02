"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  EyeOff,
  Library,
  Plus,
} from "lucide-react";
import {
  CUSTOM_SUBJECT_COLOR_PALETTE,
  type StudySubjectNode,
} from "@/data/study-textbooks";
import { getMutedSubjectColor } from "@/lib/study-theme";

interface HomeQuickEditSubjectsListProps {
  subjects: StudySubjectNode[];
  onRenameSubject: (subjectId: string, title: string) => void;
  onRecolorSubject: (subjectId: string, color: string) => void;
  onArchiveSubject: (subjectId: string) => void;
  onAddTopic: (unitId: string, title: string) => void;
  onRenameTopic: (topicId: string, title: string) => void;
  onReorderTopics: (subjectId: string, orderedTopicIds: string[]) => void;
  onSortSubjectByPage?: (subjectId: string) => void;
  onHideTopic: (topicId: string) => void;
  onDoneEditing: () => void;
}

/**
 * 꾸준히 쓰는 유저를 위한 홈 원탭 과목·단원 인라인 편집 모드
 * - 설정 메뉴로 숨어 들어가지 않고 쓰던 화면에서 과목/단원 이름·색상·순서·추가·숨기기를 즉시 편집
 */
export function HomeQuickEditSubjectsList({
  subjects,
  onRenameSubject,
  onRecolorSubject,
  onArchiveSubject,
  onAddTopic,
  onRenameTopic,
  onReorderTopics,
  onSortSubjectByPage,
  onHideTopic,
  onDoneEditing,
}: HomeQuickEditSubjectsListProps) {
  const [openSubjectId, setOpenSubjectId] = useState<string | null>(subjects[0]?.id ?? null);
  const [subjectDrafts, setSubjectDrafts] = useState<Record<string, string>>({});
  const [topicDrafts, setTopicDrafts] = useState<Record<string, string>>({});
  const [newTopicTextBySubj, setNewTopicTextBySubj] = useState<Record<string, string>>({});

  const moveTopic = (subj: StudySubjectNode, idx: number, delta: -1 | 1) => {
    const flat = subj.units.flatMap((u) => u.topics);
    const target = idx + delta;
    if (target < 0 || target >= flat.length) return;
    const ids = flat.map((t) => t.id);
    const [moved] = ids.splice(idx, 1);
    ids.splice(target, 0, moved);
    onReorderTopics(subj.id, ids);
  };

  return (
    <div className="space-y-3">
      <div className="rounded-xl bg-sky-500/10 border border-sky-500/35 px-3 py-2.5 flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-[var(--hp-info)]">
          편집 모드 · 이름/색상/단원 순서를 바로 수정하세요
        </span>
        <button
          type="button"
          onClick={onDoneEditing}
          className="px-2.5 py-1 rounded-lg bg-[var(--hp-accent)] text-[var(--hp-accent-fg)] text-xs font-bold inline-flex items-center gap-1 shrink-0"
        >
          <Check className="w-3.5 h-3.5" />
          <span>완료</span>
        </button>
      </div>

      <div className="space-y-2.5">
        {subjects.map((subj, sIdx) => {
          const isOpen = openSubjectId === subj.id;
          const flatTopics = subj.units.flatMap((u) => u.topics);
          const firstUnitId = subj.units[0]?.id;
          const curColor = getMutedSubjectColor(subj.title, subj.color, sIdx);
          const subjTitleVal = subjectDrafts[subj.id] ?? subj.title;

          return (
            <div
              key={subj.id}
              className="rounded-xl bg-[var(--hp-surface)] border border-[var(--hp-border-strong)] p-3 space-y-2.5"
            >
              {/* 과목 제목 수정 + 숨기기 */}
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setOpenSubjectId(isOpen ? null : subj.id)}
                  className="w-7 h-7 rounded-lg hover:bg-[var(--hp-surface-2)] flex items-center justify-center text-[var(--hp-text-2)] shrink-0"
                  aria-label="단원 펼치기"
                >
                  {isOpen ? (
                    <ChevronDown className="w-4 h-4" />
                  ) : (
                    <ChevronRight className="w-4 h-4" />
                  )}
                </button>
                <input
                  type="text"
                  value={subjTitleVal}
                  onChange={(e) =>
                    setSubjectDrafts((prev) => ({ ...prev, [subj.id]: e.target.value }))
                  }
                  onBlur={() => {
                    const clean = subjTitleVal.trim();
                    if (clean && clean !== subj.title) onRenameSubject(subj.id, clean);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.currentTarget.blur();
                    }
                  }}
                  className="flex-1 min-w-0 h-8 px-2.5 rounded-lg bg-[var(--hp-bg)] border border-[var(--hp-border)] focus:border-[var(--hp-border-strong)] text-xs font-semibold text-[var(--hp-text)] outline-none"
                  aria-label="과목명 수정"
                />
                <button
                  type="button"
                  onClick={() => onArchiveSubject(subj.id)}
                  className="h-8 px-2 rounded-lg hover:bg-rose-500/15 text-[var(--hp-text-3)] hover:text-[var(--hp-danger)] inline-flex items-center gap-1 text-[11px] shrink-0 transition"
                  title="과목 숨기기 (보관함에서 언제든 복원 가능)"
                >
                  <EyeOff className="w-3.5 h-3.5" />
                  <span>숨김</span>
                </button>
              </div>

              {/* 과목 색상 원탭 팔레트 */}
              <div className="flex items-center justify-between gap-2 pl-8">
                <div className="flex items-center gap-1.5">
                  {CUSTOM_SUBJECT_COLOR_PALETTE.slice(0, 7).map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => onRecolorSubject(subj.id, hex)}
                      className={`w-4.5 h-4.5 rounded-full border transition ${
                        curColor.toLowerCase() === hex.toLowerCase()
                          ? "scale-115 ring-2 ring-[var(--hp-text)]"
                          : "border-white/20 opacity-75 hover:opacity-100"
                      }`}
                      style={{ backgroundColor: hex }}
                      aria-label="과목 색상 변경"
                    />
                  ))}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {onSortSubjectByPage && flatTopics.some((t) => typeof t.pageStart === "number") && (
                    <button
                      type="button"
                      onClick={() => onSortSubjectByPage(subj.id)}
                      className="px-2 py-0.5 rounded-md bg-[var(--hp-bg)] border border-[var(--hp-border-strong)] text-[10.5px] font-semibold text-[var(--hp-info)] inline-flex items-center gap-1"
                      title="PART와 단원을 책 페이지 오름차순으로 정렬"
                    >
                      <ArrowUpDown className="w-3 h-3" />
                      <span>페이지순</span>
                    </button>
                  )}
                  <span className="text-[11px] text-[var(--hp-text-3)] hp-tabular">
                    {flatTopics.length}개 단원
                  </span>
                </div>
              </div>

              {/* 단원 편집 리스트 */}
              {isOpen && (
                <div className="pt-2 border-t border-[var(--hp-border)] space-y-1.5">
                  {flatTopics.map((topic, tIdx) => {
                    const tVal = topicDrafts[topic.id] ?? topic.title;
                    return (
                      <div
                        key={topic.id}
                        className="flex items-center gap-1 bg-[var(--hp-bg)] border border-[var(--hp-border)] rounded-lg px-2 py-1"
                      >
                        <span className="text-[10.5px] hp-tabular text-[var(--hp-text-3)] w-5 shrink-0">
                          {tIdx + 1}.
                        </span>
                        <input
                          type="text"
                          value={tVal}
                          onChange={(e) =>
                            setTopicDrafts((prev) => ({ ...prev, [topic.id]: e.target.value }))
                          }
                          onBlur={() => {
                            const clean = tVal.trim();
                            if (clean && clean !== topic.title) onRenameTopic(topic.id, clean);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") e.currentTarget.blur();
                          }}
                          className="flex-1 min-w-0 bg-transparent text-xs text-[var(--hp-text)] outline-none py-0.5"
                        />
                        <button
                          type="button"
                          disabled={tIdx === 0}
                          onClick={() => moveTopic(subj, tIdx, -1)}
                          className="w-6 h-6 rounded hover:bg-[var(--hp-surface)] disabled:opacity-25 flex items-center justify-center text-[var(--hp-text-2)]"
                          title="위로 이동"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={tIdx === flatTopics.length - 1}
                          onClick={() => moveTopic(subj, tIdx, 1)}
                          className="w-6 h-6 rounded hover:bg-[var(--hp-surface)] disabled:opacity-25 flex items-center justify-center text-[var(--hp-text-2)]"
                          title="아래로 이동"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onHideTopic(topic.id)}
                          className="w-6 h-6 rounded hover:bg-rose-500/15 flex items-center justify-center text-[var(--hp-text-3)] hover:text-[var(--hp-danger)]"
                          title="단원 숨기기"
                        >
                          <EyeOff className="w-3 h-3" />
                        </button>
                      </div>
                    );
                  })}

                  {/* 이 과목에 새 단원 바로 추가 */}
                  {firstUnitId && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const text = (newTopicTextBySubj[subj.id] || "").trim();
                        if (!text) return;
                        onAddTopic(firstUnitId, text);
                        setNewTopicTextBySubj((prev) => ({ ...prev, [subj.id]: "" }));
                      }}
                      className="flex items-center gap-1.5 pt-1"
                    >
                      <input
                        type="text"
                        value={newTopicTextBySubj[subj.id] || ""}
                        onChange={(e) =>
                          setNewTopicTextBySubj((prev) => ({ ...prev, [subj.id]: e.target.value }))
                        }
                        placeholder="새 단원 이름 추가 후 Enter..."
                        className="flex-1 h-8 px-2.5 rounded-lg bg-[var(--hp-bg)] border border-dashed border-[var(--hp-border-strong)] text-xs text-[var(--hp-text)] placeholder:text-[var(--hp-text-3)] outline-none"
                      />
                      <button
                        type="submit"
                        className="h-8 px-2.5 rounded-lg bg-[var(--hp-surface-2)] border border-[var(--hp-border-strong)] text-xs font-semibold text-[var(--hp-text)] inline-flex items-center gap-1 shrink-0"
                      >
                        <Plus className="w-3 h-3" />
                        <span>추가</span>
                      </button>
                    </form>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* 하단 교재 추가 & 전체 서재 관리 링크 */}
      <div className="grid grid-cols-2 gap-2">
        <Link
          href="/study/planner?openToc=1"
          className="h-10 rounded-xl bg-[var(--hp-accent)] text-[var(--hp-accent-fg)] text-xs font-bold flex items-center justify-center gap-1.5"
        >
          <Camera className="w-3.5 h-3.5" />
          <span>목차 사진 스캔</span>
        </Link>
        <Link
          href="/study/more?tab=library"
          className="h-10 rounded-xl bg-[var(--hp-surface)] border border-[var(--hp-border-strong)] text-xs font-semibold text-[var(--hp-text)] flex items-center justify-center gap-1.5"
        >
          <Library className="w-3.5 h-3.5" />
          <span>전체 교재 · 복원</span>
        </Link>
      </div>
    </div>
  );
}
