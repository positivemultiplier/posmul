"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  CalendarRange,
  Camera,
  Check,
  FileCheck2,
  GitBranch,
  Plus,
  RotateCw,
  Sprout,
  Star,
  Wand2,
  X,
} from "lucide-react";
import { MobileAppShell } from "@/components/mobile/mobile-app-shell";
import { useProGarden } from "@/lib/pro-garden-store";
import {
  CROP_META_MAP,
  type MasteryMark,
  type ProjectCategory,
} from "@/domain/garden/types";
import { PERSONA_PRESET_TEMPLATES } from "@/domain/planner/presets";

const CATEGORY_OPTIONS: Array<{ id: ProjectCategory; label: string; desc: string }> = [
  { id: "EXAM_REVIEW", label: "수험 · 자격증", desc: "사과나무 · 다회독" },
  { id: "READING", label: "독서 · 사유", desc: "포도/올리브 · 완독" },
  { id: "SKILL_WORK", label: "직장인 스킬업", desc: "해바라기/밀 · 실무" },
  { id: "ROUTINE", label: "습관 · 루틴", desc: "허브/라벤더 · 100일" },
];

function getRoundHeatmapClass(completed: number, target: number): string {
  if (completed <= 0) return "bg-[var(--hp-bg)] border-[var(--hp-border)]";
  const ratio = completed / Math.max(1, target);
  if (ratio >= 1) return "bg-amber-500/18 border-amber-400/45";
  if (ratio >= 0.5) return "bg-emerald-500/20 border-emerald-400/45";
  return "bg-emerald-500/10 border-emerald-500/30";
}

export default function ProPlannerPage() {
  const {
    projects,
    activeProject,
    setActiveProjectId,
    units,
    dailyField,
    createProject,
    plantUnitInCell,
    updateUnitMastery,
    autoFillFieldWithWeeds,
  } = useProGarden();

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newCategory, setNewCategory] = useState<ProjectCategory>("EXAM_REVIEW");
  const [newTargetRounds, setNewTargetRounds] = useState(3);
  const [rawTocLines, setRawTocLines] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);

  const projectUnits = useMemo(
    () =>
      units
        .filter((u) => u.projectId === activeProject?.id)
        .sort((a, b) => a.orderIndex - b.orderIndex),
    [units, activeProject?.id]
  );

  const plantedUnitIds = useMemo(
    () => new Set(dailyField.cells.map((c) => c.studyUnitId).filter(Boolean)),
    [dailyField.cells]
  );

  const handleCreateCustomProject = () => {
    const cleanTitle = newTitle.trim();
    if (!cleanTitle) {
      setFeedback("씨앗(프로젝트/교재/책) 이름을 입력해 주세요.");
      return;
    }
    const parsedLines = rawTocLines
      .split(/\r?\n/)
      .map((line) => line.replace(/^[-*\d.)\s]+/, "").trim())
      .filter(Boolean);

    createProject({
      title: cleanTitle,
      category: newCategory,
      targetRounds: newTargetRounds,
      unitTitles: parsedLines.length > 0 ? parsedLines : [`${cleanTitle} 1단원`],
      plantIntoField: true,
    });
    setNewTitle("");
    setRawTocLines("");
    setShowCreateForm(false);
    setFeedback(`"${cleanTitle}" 씨앗을 심고 오늘의 밭에 배치했습니다.`);
  };

  const handleQuickPlantUnit = (unitId: string) => {
    const emptyIdx = dailyField.cells.findIndex((c) => c.status === "EMPTY");
    if (emptyIdx === -1) {
      setFeedback("오늘 3×3 밭 9칸이 모두 차 있습니다. 정원에서 수확하거나 교체해 주세요.");
      return;
    }
    plantUnitInCell(emptyIdx, unitId);
    setFeedback(`오늘 밭 ${emptyIdx + 1}번 칸에 심었습니다.`);
  };

  const cycleMastery = (current: MasteryMark): MasteryMark => {
    if (current === "NONE") return "O";
    if (current === "O") return "STAR";
    if (current === "STAR") return "X";
    return "NONE";
  };

  return (
    <MobileAppShell>
      <div className="px-3.5 pt-3 pb-6 space-y-4">
        {/* 상단 헤더 & 4대 페르소나 씨앗 전환 */}
        <section className="rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-3.5 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h1 className="text-[15px] font-bold">생활 · 루틴 씨앗 플래너</h1>
              </div>
              <p className="text-[11px] text-[var(--hp-text-2)] mt-0.5">
                독서·스킬업·루틴 씨앗을 3×3 정원 밭에 배치합니다
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <Link
                href="/study/planner"
                className="px-2.5 py-1.5 rounded-xl border border-[var(--hp-border-strong)] bg-[var(--hp-bg)] text-[11px] font-semibold text-[var(--hp-text)] hover:border-[var(--hp-brand-border)] transition"
              >
                10분 플래너 →
              </Link>
              <button
                type="button"
                onClick={() => setShowCreateForm((v) => !v)}
                className="px-2.5 py-1.5 rounded-xl hp-cta-brand text-xs font-bold flex items-center gap-1 shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                새 씨앗
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {projects.map((proj) => {
              const active = proj.id === activeProject?.id;
              const crop = CROP_META_MAP[proj.cropSpecies];
              return (
                <button
                  key={proj.id}
                  type="button"
                  onClick={() => setActiveProjectId(proj.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-medium border shrink-0 transition ${
                    active
                      ? "hp-cta-brand border-transparent font-bold"
                      : "bg-[var(--hp-bg)] text-[var(--hp-text-2)] border-[var(--hp-border)]"
                  }`}
                >
                  {proj.title} · {crop.label}
                </button>
              );
            })}
          </div>

          {feedback && (
            <div className="rounded-xl bg-emerald-500/12 border border-emerald-500/30 px-3 py-2 text-[11px] text-emerald-300 flex items-center justify-between">
              <span>{feedback}</span>
              <button type="button" onClick={() => setFeedback(null)} className="opacity-70">
                닫기
              </button>
            </div>
          )}
        </section>

        {/* 새 씨앗 프로젝트 생성 & 페르소나 원클릭 프리셋 */}
        {showCreateForm && (
          <section className="rounded-2xl border border-emerald-500/35 bg-[var(--hp-surface)] p-3.5 space-y-3">
            <h2 className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
              <Sprout className="w-4 h-4" />새 씨앗(프로젝트 · 책 · 목표) 심기
            </h2>

            <div className="grid grid-cols-2 gap-1.5">
              {CATEGORY_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setNewCategory(opt.id)}
                  className={`p-2 rounded-xl border text-left transition ${
                    newCategory === opt.id
                      ? "border-emerald-400 bg-emerald-500/15"
                      : "border-[var(--hp-border)] bg-[var(--hp-bg)]"
                  }`}
                >
                  <p className="text-xs font-semibold">{opt.label}</p>
                  <p className="text-[10.5px] text-[var(--hp-text-2)]">{opt.desc}</p>
                </button>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-2">
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="예: 클린 아키텍처 완독"
                className="col-span-2 px-3 py-2 rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)] text-xs"
              />
              <input
                type="number"
                min={1}
                max={100}
                value={newTargetRounds}
                onChange={(e) => setNewTargetRounds(Number(e.target.value) || 1)}
                placeholder="목표 회독"
                className="px-3 py-2 rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)] text-xs"
              />
            </div>

            <textarea
              rows={4}
              value={rawTocLines}
              onChange={(e) => setRawTocLines(e.target.value)}
              placeholder={"목차/단원을 한 줄에 하나씩 붙여넣으세요\n1장. 시작하며\n2장. 핵심 원리\n3장. 실전 적용"}
              className="w-full px-3 py-2 rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)] text-xs"
            />

            <div className="flex items-center justify-between gap-2">
              <Link
                href="/ai-gardener"
                className="text-[11px] text-amber-300 underline"
              >
                AI 정원사로 목차 JSON 자동 파싱 ↗
              </Link>
              <button
                type="button"
                onClick={handleCreateCustomProject}
                className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold"
              >
                씨앗 저장 & 밭에 심기
              </button>
            </div>

            <div className="pt-2 border-t border-[var(--hp-border)] space-y-1.5">
              <p className="text-[11px] text-[var(--hp-text-2)] font-medium">
                또는 4대 페르소나 템플릿 원클릭 복사
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {PERSONA_PRESET_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => {
                      createProject({
                        title: tpl.title,
                        category: tpl.category,
                        cropSpecies: tpl.cropSpecies,
                        targetRounds: tpl.targetRounds,
                        unitTitles: tpl.defaultUnits.map((u) => u.title),
                        plantIntoField: true,
                      });
                      setShowCreateForm(false);
                      setFeedback(`"${tpl.title}" 템플릿을 복사했습니다.`);
                    }}
                    className="p-2 rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)] hover:border-emerald-400/50 text-left"
                  >
                    <p className="text-[11px] font-semibold truncate">{tpl.title}</p>
                    <p className="text-[10px] text-[var(--hp-text-2)] truncate">
                      {tpl.defaultUnits.length}개 단원 · 목표 {tpl.targetRounds}R
                    </p>
                  </button>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* 단원 트리 · 회독 히트맵 · O/★/X 마킹 */}
        <section className="rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-bold">
              단원 히트맵 ({projectUnits.length}개) · 원터치 O/★/X
            </h2>
            <button
              type="button"
              onClick={autoFillFieldWithWeeds}
              className="text-[11px] font-semibold text-emerald-400 flex items-center gap-1"
            >
              <Wand2 className="w-3.5 h-3.5" />
              취약 잡초 밭에 배치
            </button>
          </div>

          <div className="space-y-2">
            {projectUnits.map((unit) => {
              const planted = plantedUnitIds.has(unit.id);
              const heatClass = getRoundHeatmapClass(unit.completedRounds, unit.targetRounds);
              return (
                <div
                  key={unit.id}
                  className={`rounded-xl border p-2.5 flex items-center justify-between gap-2 transition ${heatClass}`}
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold truncate">{unit.title}</p>
                    <p className="text-[10.5px] text-[var(--hp-text-2)] mt-0.5">
                      누적 {unit.completedRounds}/{unit.targetRounds}회독 · 예상{" "}
                      {unit.estimatedMinutes}분
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        updateUnitMastery(unit.id, cycleMastery(unit.masteryMark))
                      }
                      className={`w-8 h-8 rounded-lg border text-xs font-bold flex items-center justify-center transition ${
                        unit.masteryMark === "X"
                          ? "bg-rose-500/20 border-rose-400/50 text-rose-300"
                          : unit.masteryMark === "STAR"
                            ? "bg-amber-500/20 border-amber-400/50 text-amber-300"
                            : unit.masteryMark === "O"
                              ? "bg-emerald-500/20 border-emerald-400/50 text-emerald-300"
                              : "bg-[var(--hp-surface)] border-[var(--hp-border)] text-[var(--hp-text-3)]"
                      }`}
                      title="O / ★ / X 숙련도 순환"
                    >
                      {unit.masteryMark === "X" ? (
                        <X className="w-3.5 h-3.5" />
                      ) : unit.masteryMark === "STAR" ? (
                        <Star className="w-3.5 h-3.5 fill-current" />
                      ) : unit.masteryMark === "O" ? (
                        <Check className="w-3.5 h-3.5" />
                      ) : (
                        "-"
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={planted}
                      onClick={() => handleQuickPlantUnit(unit.id)}
                      className={`px-2.5 h-8 rounded-lg text-[11px] font-semibold transition ${
                        planted
                          ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                          : "bg-[var(--hp-surface)] border border-[var(--hp-border)] hover:border-emerald-400/50"
                      }`}
                    >
                      {planted ? "밭에 심김" : "밭에 심기"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* 1호 버티컬(주택관리사) 기존 전문 엔진 퀵 허브 */}
        <section className="rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-3.5 space-y-2.5">
          <div>
            <h2 className="text-xs font-bold">주택관리사 1호 버티컬 전문 엔진 (보존 · 연동)</h2>
            <p className="text-[11px] text-[var(--hp-text-2)]">
              기존 69단원·1,400제 기출·O/★/X 스와이프·AI 스캔 도구를 바로 실행합니다
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {[
              { href: "/study/planner", label: "69단원 10분 타임라인", icon: CalendarRange },
              { href: "/study/solve", label: "기출 1,400제 실전풀이", icon: FileCheck2 },
              { href: "/study/ox", label: "3초 O/★/X 스와이프", icon: RotateCw },
              { href: "/scan", label: "종이책 AI 비전 스캔", icon: Camera },
              { href: "/study/books", label: "교재 · 시리얼 인증", icon: BookOpen },
              { href: "/study/graph", label: "기출 지식 그래프", icon: GitBranch },
            ].map((tool) => {
              const Icon = tool.icon;
              return (
                <Link
                  key={tool.href}
                  href={tool.href}
                  className="p-2.5 rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)] hover:border-emerald-400/45 flex items-center gap-2 text-xs font-medium transition"
                >
                  <Icon className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span className="truncate">{tool.label}</span>
                </Link>
              );
            })}
          </div>
        </section>
      </div>
    </MobileAppShell>
  );
}
