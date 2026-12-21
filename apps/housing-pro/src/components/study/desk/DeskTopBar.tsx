"use client";

import Link from "next/link";
import {
  ArrowLeft,
  BookMarked,
  Flame,
  Layers,
  LayoutGrid,
  Moon,
  Printer,
  Search,
  Sparkles,
  Sun,
  Trophy,
  Type,
  Users,
} from "lucide-react";
import type {
  DeskChapterOption,
  DeskCourseStep,
  DeskMode,
  DeskStageFilter,
} from "@/domain/desk/desk-types";

const STAGE_SUBJECTS: Record<DeskStageFilter, string[]> = {
  "2차": ["ALL", "주택관리관계법규", "공동주택관리실무"],
  "1차": ["ALL", "민법", "회계원리", "공동주택시설개론"],
  ALL: ["ALL", "주택관리관계법규", "공동주택관리실무", "민법", "회계원리", "공동주택시설개론"],
};

interface DeskTopBarProps {
  stage: DeskStageFilter;
  subject: string;
  courseStep: DeskCourseStep;
  finalSubMode: "AUTOPILOT" | "WEAK_DRILL" | "SUBJECTIVE";
  activeChapter: DeskChapterOption | null;
  onlyWeak: boolean;
  learnedChapterCount: number;
  theme: "dark" | "light";
  largeFont: boolean;
  onChangeStage: (st: DeskStageFilter) => void;
  onChangeSubject: (subj: string) => void;
  onSelectStep: (step: "CHAPTER_MAP" | "CUMULATIVE" | "FINAL") => void;
  onChangeFinalSubMode: (m: Extract<DeskMode, "AUTOPILOT" | "WEAK_DRILL" | "SUBJECTIVE">) => void;
  onToggleOnlyWeak: () => void;
  onOpenChapterDrawer: () => void;
  onOpenSpotlight: () => void;
  onToggleLargeFont: () => void;
  onToggleTheme: () => void;
}

export function DeskTopBar({
  stage,
  subject,
  courseStep,
  finalSubMode,
  activeChapter,
  onlyWeak,
  learnedChapterCount,
  theme,
  largeFont,
  onChangeStage,
  onChangeSubject,
  onSelectStep,
  onChangeFinalSubMode,
  onToggleOnlyWeak,
  onOpenChapterDrawer,
  onOpenSpotlight,
  onToggleLargeFont,
  onToggleTheme,
}: DeskTopBarProps) {
  const availableSubjects = STAGE_SUBJECTS[stage];

  return (
    <header className="sticky top-0 z-30 bg-[var(--hp-surface)]/95 backdrop-blur-md border-b border-[var(--hp-border)] print:hidden">
      {/* 1줄: 앱 헤더 · 트랙 전환 · 다크모드 · 도구 */}
      <div className="max-w-[1440px] mx-auto px-3 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Link
            href="/"
            className="w-10 h-10 rounded-xl border border-[var(--hp-border)] hover:bg-[var(--hp-surface-2)] flex items-center justify-center shrink-0"
            aria-label="홈으로 돌아가기"
          >
            <ArrowLeft className="w-4.5 h-4.5" />
          </Link>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-sm sm:text-base font-bold tracking-tight truncate">
                태블릿 합격 스터디 데스크
              </h1>
              <span className="px-2 py-0.5 rounded-md bg-[var(--hp-brand-soft)] text-[var(--hp-brand)] text-[11px] font-bold shrink-0">
                {stage === "ALL" ? "전범위" : `${stage} 집중`}
              </span>
            </div>
            <p className="text-[11px] text-[var(--hp-text-3)] hidden sm:block">
              1단계 단원 정복 → 2단계 배운 범위 누적 종합 → 3단계 전범위 파이널
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <div className="flex items-center p-0.5 rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)]">
            {(["2차", "1차", "ALL"] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => onChangeStage(st)}
                className={`min-h-[36px] px-2.5 rounded-lg text-xs font-bold transition ${
                  stage === st
                    ? "hp-cta-brand"
                    : "text-[var(--hp-text-2)] hover:text-[var(--hp-text)]"
                }`}
              >
                {st === "ALL" ? "전체" : st}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onOpenChapterDrawer}
            className="min-h-[40px] px-3 rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border-strong)] text-xs font-semibold flex items-center gap-1.5 hover:bg-[var(--hp-surface-2)]"
          >
            <BookMarked className="w-4 h-4 text-[var(--hp-brand)]" />
            <span className="max-w-[140px] truncate">
              {activeChapter ? activeChapter.title : "단원 바로가기"}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenSpotlight}
            className="w-10 h-10 rounded-xl border border-[var(--hp-border)] flex items-center justify-center text-[var(--hp-text-2)] hover:text-[var(--hp-text)]"
            title="1초 법령·개념 검색"
          >
            <Search className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onToggleLargeFont}
            className={`w-10 h-10 rounded-xl border flex items-center justify-center transition ${
              largeFont
                ? "bg-[var(--hp-brand-soft)] border-[var(--hp-brand)] text-[var(--hp-brand)]"
                : "border-[var(--hp-border)] text-[var(--hp-text-2)]"
            }`}
            title="큰 글씨 토글"
          >
            <Type className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            className={`min-h-[40px] px-3 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition ${
              theme === "dark"
                ? "bg-amber-400/15 border-amber-400/45 text-amber-300"
                : "bg-[var(--hp-bg)] border-[var(--hp-border-strong)] text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)]"
            }`}
            title={theme === "dark" ? "라이트모드로 전환" : "다크모드로 전환"}
          >
            {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            <span>{theme === "dark" ? "라이트" : "다크"}</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="w-10 h-10 rounded-xl border border-[var(--hp-border)] flex items-center justify-center text-[var(--hp-text-2)] hover:text-[var(--hp-text)]"
            title="현재 문항 + 내 흔적 PDF 인쇄"
          >
            <Printer className="w-4 h-4" />
          </button>

          <Link
            href="/lounge"
            className="min-h-[40px] px-3 rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)] text-xs font-semibold flex items-center gap-1.5 text-[var(--hp-text-2)] hover:text-[var(--hp-text)]"
          >
            <Users className="w-4 h-4 text-[var(--hp-success)]" />
            <span className="hidden md:inline">함께 달리기</span>
          </Link>
        </div>
      </div>

      {/* 2줄: 3단계 합격 코스 탭 + 단계별 서브 컨트롤 & 과목 필터 */}
      <div className="max-w-[1440px] mx-auto px-3 sm:px-5 pb-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => onSelectStep("CHAPTER_MAP")}
            className={`min-h-[38px] px-3 rounded-xl border text-xs font-bold flex items-center gap-1.5 whitespace-nowrap transition ${
              courseStep === "CHAPTER_MAP" || courseStep === "CHAPTER_STUDY"
                ? "hp-cta-brand border-transparent"
                : "bg-[var(--hp-bg)] border-[var(--hp-border)] text-[var(--hp-text-2)]"
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>1단계 · 단원별 정복</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectStep("CUMULATIVE")}
            className={`min-h-[38px] px-3 rounded-xl border text-xs font-bold flex items-center gap-1.5 whitespace-nowrap transition ${
              courseStep === "CUMULATIVE"
                ? "hp-cta-brand border-transparent"
                : "bg-[var(--hp-bg)] border-[var(--hp-border)] text-[var(--hp-text-2)]"
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>2단계 · 누적 종합 ({learnedChapterCount}단원)</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectStep("FINAL")}
            className={`min-h-[38px] px-3 rounded-xl border text-xs font-bold flex items-center gap-1.5 whitespace-nowrap transition ${
              courseStep === "FINAL"
                ? "hp-cta-brand border-transparent"
                : "bg-[var(--hp-bg)] border-[var(--hp-border)] text-[var(--hp-text-2)]"
            }`}
          >
            <Trophy className="w-3.5 h-3.5" />
            <span>3단계 · 전범위 파이널</span>
          </button>

          {courseStep === "CHAPTER_STUDY" && activeChapter && (
            <button
              type="button"
              onClick={onToggleOnlyWeak}
              className={`min-h-[38px] px-2.5 rounded-xl border text-xs font-semibold flex items-center gap-1 whitespace-nowrap ${
                onlyWeak
                  ? "bg-[var(--hp-warn-soft)] border-[var(--hp-warn)] text-[var(--hp-warn)]"
                  : "bg-[var(--hp-bg)] border-[var(--hp-border)] text-[var(--hp-text-2)]"
              }`}
            >
              <Flame className="w-3.5 h-3.5" />
              <span>{onlyWeak ? "단원 약점만 ON" : "단원 약점만"}</span>
            </button>
          )}

          {courseStep === "FINAL" && (
            <div className="flex items-center gap-1 pl-1">
              {(
                [
                  { id: "AUTOPILOT", label: "전범위 자동", icon: Sparkles },
                  { id: "WEAK_DRILL", label: "위장·착각 폭격", icon: Flame },
                  { id: "SUBJECTIVE", label: "2차 주관식", icon: BookMarked },
                ] as const
              ).map((sub) => {
                const Icon = sub.icon;
                const active = finalSubMode === sub.id;
                return (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => onChangeFinalSubMode(sub.id)}
                    className={`min-h-[34px] px-2.5 rounded-lg border text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap ${
                      active
                        ? "bg-[var(--hp-brand-soft)] border-[var(--hp-brand)] text-[var(--hp-brand)]"
                        : "bg-[var(--hp-bg)] border-[var(--hp-border)] text-[var(--hp-text-2)]"
                    }`}
                  >
                    <Icon className="w-3 h-3" />
                    <span>{sub.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
          {availableSubjects.map((subj) => {
            const active = subject === subj;
            return (
              <button
                key={subj}
                type="button"
                onClick={() => onChangeSubject(subj)}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap border transition ${
                  active
                    ? "bg-[var(--hp-accent)] text-[var(--hp-accent-fg)] border-transparent"
                    : "bg-[var(--hp-bg)] border-[var(--hp-border)] text-[var(--hp-text-2)]"
                }`}
              >
                {subj === "ALL" ? "전 과목" : subj}
              </button>
            );
          })}
        </div>
      </div>
    </header>
  );
}
