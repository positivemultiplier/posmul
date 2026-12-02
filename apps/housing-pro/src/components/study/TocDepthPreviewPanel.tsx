"use client";

import { useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  Layers,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  draftNodesToSubjectInputs,
  type TocDraftNode,
  type TocLevel,
} from "@/components/study/toc-drag-builder";
import type {
  AutoDepthRecommendation,
  ConcreteCheckpointDepth,
} from "@/domain/planner/toc-depth-optimizer";

interface TocDepthPreviewPanelProps {
  nodes: TocDraftNode[];
  onChangeNodes: (next: TocDraftNode[]) => void;
  recommendation: AutoDepthRecommendation;
  selectedDepth: ConcreteCheckpointDepth;
  onSelectDepth: (depth: ConcreteCheckpointDepth) => void;
  bookTitle: string;
  bookColor: string;
  bookCategory: string;
}

const LEVEL_BADGE: Record<TocLevel, { label: string; cls: string }> = {
  0: { label: "과목", cls: "bg-amber-500/20 text-amber-400 border-amber-400/40" },
  1: { label: "편", cls: "bg-sky-500/15 text-sky-400 border-sky-400/35" },
  2: { label: "장", cls: "bg-violet-500/15 text-violet-400 border-violet-400/35" },
  3: { label: "절", cls: "bg-emerald-500/15 text-emerald-400 border-emerald-400/35" },
};

export function TocDepthPreviewPanel({
  nodes,
  onChangeNodes,
  recommendation,
  selectedDepth,
  onSelectDepth,
  bookTitle,
  bookColor,
  bookCategory,
}: TocDepthPreviewPanelProps) {
  const [editRawTree, setEditRawTree] = useState(false);

  const previewSubjects = useMemo(
    () =>
      draftNodesToSubjectInputs({
        nodes,
        defaultSubjectTitle: bookTitle.trim() || "새 교재",
        defaultColor: bookColor,
        category: bookCategory,
        checkpointDepth: selectedDepth,
      }),
    [nodes, bookTitle, bookColor, bookCategory, selectedDepth]
  );

  const previewTopics = useMemo(
    () =>
      previewSubjects.flatMap((s) =>
        s.units.flatMap((u) =>
          u.topics.map((t) => ({
            subjectTitle: s.title,
            unitTitle: u.title,
            ...t,
          }))
        )
      ),
    [previewSubjects]
  );

  const totalPreviewMinutes = useMemo(
    () => previewTopics.reduce((sum, t) => sum + (t.estimatedMinutes ?? 35), 0),
    [previewTopics]
  );

  const updateNodeLevel = (id: string, delta: -1 | 1) => {
    onChangeNodes(
      nodes.map((n) => {
        if (n.id !== id) return n;
        const nextLevel = Math.max(0, Math.min(3, n.level + delta)) as TocLevel;
        return { ...n, level: nextLevel };
      })
    );
  };

  const updateNodeTitle = (id: string, title: string) => {
    onChangeNodes(nodes.map((n) => (n.id === id ? { ...n, title } : n)));
  };

  const removeNode = (id: string) => {
    onChangeNodes(nodes.filter((n) => n.id !== id));
  };

  return (
    <div className="space-y-3">
      {/* 1. 자동 Depth 결정 알고리즘 카드 */}
      <div className="rounded-xl bg-[var(--hp-surface)] border border-sky-400/35 p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--hp-text)]">
            <Sparkles className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <span>자동 Depth 기준 알고리즘</span>
          </div>
          <span className="text-[10.5px] font-semibold text-sky-400 hp-tabular">
            총 {previewTopics.length}개 단원 · 약 {Math.round((totalPreviewMinutes / 60) * 10) / 10}h
          </span>
        </div>

        <p className="text-[11px] leading-relaxed text-[var(--hp-text-2)]">
          {recommendation.reason}
        </p>

        {/* Depth 선택 스위치 (대형 챕터 있으면 4단, 없으면 3단) */}
        <div
          className={`grid gap-1.5 ${
            recommendation.bigChapterNames.length > 0 ? "grid-cols-2" : "grid-cols-3"
          }`}
        >
          {recommendation.candidates
            .filter((cand) => cand.depth !== "adaptive" || recommendation.bigChapterNames.length > 0)
            .map((cand) => {
              const isSelected = selectedDepth === cand.depth;
              const isRecommended = recommendation.recommendedDepth === cand.depth;
              return (
                <button
                  key={String(cand.depth)}
                  type="button"
                  disabled={cand.unitCount === 0}
                  onClick={() => onSelectDepth(cand.depth)}
                  className={`p-2 rounded-xl border text-left transition disabled:opacity-35 ${
                    isSelected
                      ? "bg-[var(--hp-accent)] text-[var(--hp-accent-fg)] border-transparent shadow-sm"
                      : "bg-[var(--hp-bg)] border-[var(--hp-border)] text-[var(--hp-text-2)] hover:border-[var(--hp-border-strong)]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-bold truncate">{cand.shortLabel}</span>
                    {isRecommended && (
                      <span
                        className={`px-1 py-0.2 rounded text-[9.5px] font-bold shrink-0 ${
                          isSelected
                            ? "bg-black/20 text-current"
                            : "bg-sky-500/20 text-[var(--hp-info)]"
                        }`}
                      >
                        추천
                      </span>
                    )}
                  </div>
                  <div className="mt-1 text-[10.5px] opacity-80 hp-tabular">
                    {cand.unitCount}개 · 평균 {cand.avgMinutes}분
                  </div>
                </button>
              );
            })}
        </div>
      </div>

      {/* 2. 실시간 생성될 회독표 · 스톱워치 단원 미리보기 */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--hp-text-2)]">
            <Layers className="w-3.5 h-3.5" />
            <span>
              {editRawTree
                ? `원본 목차 계층 편집 (${nodes.length}줄)`
                : `타이머 · 회독표에 등록될 단원 (${previewTopics.length}개)`}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setEditRawTree((v) => !v)}
            className="px-2 py-1 rounded-lg bg-[var(--hp-surface)] border border-[var(--hp-border)] text-[10.5px] font-semibold text-[var(--hp-text-2)] hover:text-[var(--hp-text)] inline-flex items-center gap-1 transition"
          >
            <SlidersHorizontal className="w-3 h-3" />
            <span>{editRawTree ? "미리보기 보기" : "계층 세부 편집"}</span>
          </button>
        </div>

        {editRawTree ? (
          <div className="max-h-[250px] overflow-y-auto space-y-1.5 pr-0.5">
            {nodes.map((node) => {
              const badge = LEVEL_BADGE[node.level];
              return (
                <div
                  key={node.id}
                  style={{ marginLeft: `${node.level * 10}px` }}
                  className="p-1.5 rounded-lg bg-[var(--hp-surface)] border border-[var(--hp-border)] flex items-center gap-1.5"
                >
                  <span
                    className={`px-1.5 py-0.5 rounded border text-[9.5px] font-bold shrink-0 ${badge.cls}`}
                  >
                    {badge.label}
                  </span>
                  <input
                    type="text"
                    value={node.title}
                    onChange={(e) => updateNodeTitle(node.id, e.target.value)}
                    className="flex-1 min-w-0 bg-transparent text-[11.5px] text-[var(--hp-text)] outline-none"
                  />
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      disabled={node.level <= 0}
                      onClick={() => updateNodeLevel(node.id, -1)}
                      className="w-6 h-6 rounded hover:bg-[var(--hp-surface-2)] disabled:opacity-25 flex items-center justify-center text-[var(--hp-text-2)]"
                      title="상위 계층으로 올리기"
                    >
                      <ArrowLeft className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      disabled={node.level >= 3}
                      onClick={() => updateNodeLevel(node.id, 1)}
                      className="w-6 h-6 rounded hover:bg-[var(--hp-surface-2)] disabled:opacity-25 flex items-center justify-center text-[var(--hp-text-2)]"
                      title="하위 계층으로 내리기"
                    >
                      <ArrowRight className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeNode(node.id)}
                      className="w-6 h-6 rounded hover:bg-rose-500/15 flex items-center justify-center text-[var(--hp-text-3)] hover:text-rose-400"
                      title="항목 삭제"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="max-h-[250px] overflow-y-auto rounded-xl bg-[var(--hp-surface)] border border-[var(--hp-border)] divide-y divide-[var(--hp-border)]">
            {previewTopics.map((topic, idx) => (
              <div key={`${topic.title}-${idx}`} className="px-3 py-2 flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  {topic.hierarchyPath && topic.hierarchyPath.length > 0 && (
                    <div className="text-[10px] text-[var(--hp-text-3)] truncate">
                      {topic.hierarchyPath.join(" › ")}
                    </div>
                  )}
                  <div className="text-xs font-medium text-[var(--hp-text)] truncate mt-0.5">
                    <span className="text-[var(--hp-text-3)] hp-tabular mr-1.5">
                      {String(idx + 1).padStart(2, "0")}.
                    </span>
                    {topic.title}
                  </div>
                  {topic.subItems && topic.subItems.length > 0 && (
                    <div className="text-[10px] text-sky-400/90 mt-0.5 truncate">
                      포함 세부항목 {topic.subItems.length}개: {topic.subItems.slice(0, 2).join(", ")}
                      {topic.subItems.length > 2 ? "…" : ""}
                    </div>
                  )}
                </div>
                <div className="text-right shrink-0 hp-tabular space-y-0.5">
                  <div className="text-[10.5px] font-semibold text-[var(--hp-text-2)] inline-flex items-center gap-0.5">
                    <Clock className="w-2.5 h-2.5 text-[var(--hp-text-3)]" />
                    <span>{topic.estimatedMinutes ?? 35}분</span>
                  </div>
                  {typeof topic.pageStart === "number" && (
                    <div className="text-[9.5px] text-[var(--hp-text-3)]">
                      p.{topic.pageStart}
                      {typeof topic.pageEnd === "number" && topic.pageEnd > topic.pageStart
                        ? `~${topic.pageEnd}`
                        : ""}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
