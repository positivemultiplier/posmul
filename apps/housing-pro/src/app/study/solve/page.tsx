"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ChevronRight, Loader2, Play, RotateCw, X } from "lucide-react";
import { MobileAppShell } from "@/components/mobile/mobile-app-shell";
import { PracticeHubTabs } from "@/components/study/practice-hub-tabs";
import { SolveRunner } from "@/components/study/solve/SolveRunner";
import { useStudyAuth } from "@/components/auth/study-auth-provider";
import { useStudyCurriculum } from "@/lib/study-curriculum-store";
import {
  fetchSolveSetQuestionsAction,
  fetchStudySolveSetsAction,
  type SolveDifficultyFilter,
  type SolveQuestionItem,
  type StudySetSummary,
} from "@/app/actions/exam-study.actions";
import { getMutedSubjectColor } from "@/lib/study-theme";

type RoundPresetId = "1R" | "2R" | "3R" | "4R";

const ROUND_PRESETS: ReadonlyArray<{
  id: RoundPresetId;
  label: string;
  difficulty: SolveDifficultyFilter;
  count: number;
}> = [
  { id: "1R", label: "1회독 S·A", difficulty: "SA", count: 10 },
  { id: "2R", label: "2회독 S·A·B", difficulty: "SAB", count: 15 },
  { id: "3R", label: "3회독+ 전범위", difficulty: "ALL", count: 20 },
  { id: "4R", label: "20제 풀세트", difficulty: "ALL", count: 20 },
];

export default function StudySolvePage() {
  const { effectiveOwnerKey } = useStudyAuth();
  const { subjects } = useStudyCurriculum();

  const [sets, setSets] = useState<StudySetSummary[]>([]);
  const [weakOptionCount, setWeakOptionCount] = useState(0);
  const [loadingSets, setLoadingSets] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [category, setCategory] = useState<"CHAPTER" | "ROUND">("CHAPTER");
  const [subjectFilter, setSubjectFilter] = useState<string>("전체");
  const [yearFilter, setYearFilter] = useState<string>("전체");
  const [chapterCodeFilter, setChapterCodeFilter] = useState<string | null>(null);

  // 회독 난이도 & 문항 수 선택 (기존 기능 복원)
  const [difficultyFilter, setDifficultyFilter] = useState<SolveDifficultyFilter>("ALL");
  const [maxQuestions, setMaxQuestions] = useState<number>(20);

  const [activeSet, setActiveSet] = useState<StudySetSummary | null>(null);
  const [activeQuestions, setActiveQuestions] = useState<SolveQuestionItem[]>([]);
  const [loadingQuestions, setLoadingQuestions] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const ch = params.get("chapter");
    if (ch) {
      setCategory("CHAPTER");
      setSubjectFilter("전체");
      setChapterCodeFilter(ch);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoadingSets(true);
    setErrorMsg(null);

    void fetchStudySolveSetsAction(effectiveOwnerKey)
      .then((res) => {
        if (cancelled) return;
        if (res.success) {
          setSets(res.sets);
          setWeakOptionCount(res.weakOptionCount);
        } else {
          setErrorMsg(res.error || "기출 세트를 불러오지 못했습니다.");
        }
      })
      .catch(() => {
        if (!cancelled) setErrorMsg("네트워크 오류로 기출 세트를 불러오지 못했습니다.");
      })
      .finally(() => {
        if (!cancelled) setLoadingSets(false);
      });

    return () => {
      cancelled = true;
    };
  }, [effectiveOwnerKey]);

  const availableSubjects = useMemo(() => {
    const ordered: string[] = [];
    const seen = new Set<string>();
    for (const s of sets) {
      if (s.subject && !seen.has(s.subject)) {
        seen.add(s.subject);
        ordered.push(s.subject);
      }
    }
    return ["전체", ...ordered];
  }, [sets]);

  const subjectColorByTitle = useMemo(() => {
    const map = new Map<string, string>();
    subjects.forEach((s, idx) => {
      map.set(s.title, getMutedSubjectColor(s.title, s.color, idx));
    });
    return map;
  }, [subjects]);

  const availableYears = useMemo(() => {
    const ys = new Set<string>();
    for (const s of sets) {
      if (s.category === "ROUND") {
        const y = s.setKey.split("::")[1];
        if (y) ys.add(y);
      }
    }
    return ["전체", ...Array.from(ys).sort((a, b) => Number(b) - Number(a))];
  }, [sets]);

  const filteredSets = useMemo(() => {
    return sets.filter((s) => {
      if (s.category !== category) return false;
      if (chapterCodeFilter) {
        return s.setKey.includes(`::${chapterCodeFilter}::`);
      }
      if (category === "ROUND" && yearFilter !== "전체") {
        if (s.setKey.split("::")[1] !== yearFilter) return false;
      }
      if (subjectFilter !== "전체" && s.subject !== subjectFilter) return false;
      return true;
    });
  }, [sets, category, subjectFilter, yearFilter, chapterCodeFilter]);

  const handleOpenSet = async (target: StudySetSummary) => {
    setActiveSet(target);
    setLoadingQuestions(true);
    setErrorMsg(null);
    try {
      const res = await fetchSolveSetQuestionsAction(effectiveOwnerKey, target.setKey, {
        offset: 0,
        limit: maxQuestions,
        maxQuestions,
        difficultyFilter,
      });
      if (res.success && res.questions.length > 0) {
        setActiveQuestions(res.questions);
      } else {
        setErrorMsg(res.error || "해당 조건의 문항이 없습니다.");
        setActiveSet(null);
      }
    } catch {
      setErrorMsg("문항 로드 중 오류가 발생했습니다.");
      setActiveSet(null);
    } finally {
      setLoadingQuestions(false);
    }
  };

  return (
    <MobileAppShell>
      {activeSet && !loadingQuestions && activeQuestions.length > 0 ? (
        <SolveRunner
          setKey={activeSet.setKey}
          setTitle={activeSet.title}
          questions={activeQuestions}
          onExit={() => {
            setActiveSet(null);
            setActiveQuestions([]);
          }}
          onSolvedCountChange={(nextSolved) => {
            setSets((prev) =>
              prev.map((s) =>
                s.setKey === activeSet.setKey ? { ...s, solvedCount: nextSolved } : s
              )
            );
          }}
        />
      ) : (
        <div className="flex-1 flex flex-col">
          <PracticeHubTabs />
          {/* 상단 필터 */}
          <div className="px-4 pt-2.5 pb-3 border-b border-[var(--hp-border)] space-y-2.5 bg-[var(--hp-bg)]">
            <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-[var(--hp-surface)] border border-[var(--hp-border)]">
              <button
                type="button"
                onClick={() => setCategory("CHAPTER")}
                className={`py-1.5 rounded-md text-xs font-medium transition ${
                  category === "CHAPTER"
                    ? "bg-[var(--hp-accent)] text-[var(--hp-accent-fg)]"
                    : "text-[var(--hp-text-2)]"
                }`}
              >
                단원별
              </button>
              <button
                type="button"
                onClick={() => {
                  setCategory("ROUND");
                  setChapterCodeFilter(null);
                }}
                className={`py-1.5 rounded-md text-xs font-medium transition ${
                  category === "ROUND"
                    ? "bg-[var(--hp-accent)] text-[var(--hp-accent-fg)]"
                    : "text-[var(--hp-text-2)]"
                }`}
              >
                회차별
              </button>
            </div>

            {/* 난이도(S·A / S·A·B / 전체) & 문항 수(5/10/15/20) */}
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                {ROUND_PRESETS.slice(0, 3).map((p) => {
                  const active = difficultyFilter === p.difficulty;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setDifficultyFilter(p.difficulty);
                        setMaxQuestions(p.count);
                      }}
                      className={`px-2 py-1 rounded border whitespace-nowrap ${
                        active
                          ? "bg-[var(--hp-surface-2)] border-[var(--hp-border-strong)] text-[var(--hp-text)] font-medium"
                          : "border-[var(--hp-border)] text-[var(--hp-text-3)]"
                      }`}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>

              <select
                value={maxQuestions}
                onChange={(e) => setMaxQuestions(Number(e.target.value))}
                className="h-7 px-2 rounded bg-[var(--hp-surface)] border border-[var(--hp-border)] text-[11px] hp-tabular text-[var(--hp-text)] shrink-0"
                aria-label="문항 수 선택"
              >
                {[5, 10, 15, 20].map((n) => (
                  <option key={n} value={n}>
                    {n}제
                  </option>
                ))}
              </select>
            </div>

            {/* 과목 필터 (실제 데이터 기반 동적 생성) */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {availableSubjects.map((subj, idx) => {
                const selected = !chapterCodeFilter && subjectFilter === subj;
                const dotColor =
                  subj === "전체"
                    ? null
                    : subjectColorByTitle.get(subj) || getMutedSubjectColor(subj, undefined, idx);
                return (
                  <button
                    key={subj}
                    type="button"
                    onClick={() => {
                      setChapterCodeFilter(null);
                      setSubjectFilter(subj);
                    }}
                    className={`px-2.5 py-1 rounded-md text-[11px] flex items-center gap-1.5 whitespace-nowrap border transition ${
                      selected
                        ? "bg-[var(--hp-surface-2)] border-[var(--hp-border-strong)] text-[var(--hp-text)] font-medium"
                        : "border-transparent text-[var(--hp-text-2)]"
                    }`}
                  >
                    {dotColor && (
                      <span
                        className="w-1.5 h-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: dotColor }}
                      />
                    )}
                    <span>{subj}</span>
                  </button>
                );
              })}
            </div>

            {/* 연도 필터 (회차별 모드) */}
            {category === "ROUND" && availableYears.length > 2 && (
              <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                {availableYears.map((y) => (
                  <button
                    key={y}
                    type="button"
                    onClick={() => setYearFilter(y)}
                    className={`px-2 py-0.5 rounded text-[11px] hp-tabular border ${
                      yearFilter === y
                        ? "bg-[var(--hp-surface-2)] border-[var(--hp-border-strong)] text-[var(--hp-text)]"
                        : "border-transparent text-[var(--hp-text-3)]"
                    }`}
                  >
                    {y === "전체" ? "전체 연도" : `${y}년`}
                  </button>
                ))}
              </div>
            )}

            {chapterCodeFilter && (
              <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-sky-500/12 border border-sky-500/35 text-xs">
                <div className="min-w-0 truncate">
                  <span className="font-semibold text-[var(--hp-info)]">
                    선택 단원 필터
                  </span>
                  <span className="text-[var(--hp-text-2)] ml-1.5">
                    ({filteredSets.length}개 세트)
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {filteredSets.length > 0 && !loadingSets && (
                    <button
                      type="button"
                      onClick={() => void handleOpenSet(filteredSets[0])}
                      className="px-2.5 py-1 rounded-md bg-[var(--hp-accent)] text-[var(--hp-accent-fg)] text-[11px] font-bold inline-flex items-center gap-1 hover:opacity-90 transition"
                    >
                      <Play className="w-3 h-3 fill-current" />
                      <span>바로 풀기</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setChapterCodeFilter(null)}
                    className="px-2 py-1 rounded-md border border-[var(--hp-border)] text-[11px] text-[var(--hp-text-2)] hover:text-[var(--hp-text)] inline-flex items-center gap-0.5"
                  >
                    <X className="w-3 h-3 stroke-[1.75]" />
                    <span>해제</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="px-4 py-4 space-y-4">
            <Link
              href="/study/ox?mode=weak"
              className="p-3.5 rounded-xl bg-[var(--hp-surface)] border border-[var(--hp-border)] hover:border-[var(--hp-border-strong)] flex items-center justify-between gap-2 transition"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <RotateCw className="w-4 h-4 stroke-[1.5] text-[var(--hp-text-2)] shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-medium text-[var(--hp-text)]">
                    체크한 ★ · X 보기 모아서 O/X 복습
                  </div>
                  <div className="text-[11px] text-[var(--hp-text-3)] mt-0.5 hp-tabular">
                    누적 약점 보기 {weakOptionCount}건
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 stroke-[1.5] text-[var(--hp-text-3)] shrink-0" />
            </Link>

            {errorMsg && (
              <div className="p-3 rounded-xl bg-[var(--hp-surface)] border border-[var(--hp-danger)] text-xs text-[var(--hp-danger)]">
                {errorMsg}
              </div>
            )}

            {loadingSets || loadingQuestions ? (
              <div className="py-16 flex flex-col items-center justify-center gap-2 text-xs text-[var(--hp-text-3)]">
                <Loader2 className="w-5 h-5 animate-spin stroke-[1.5]" />
                <span>
                  {loadingQuestions
                    ? `${maxQuestions}제 세트 불러오는 중...`
                    : "기출 목록 불러오는 중..."}
                </span>
              </div>
            ) : filteredSets.length === 0 ? (
              <div className="py-12 px-4 rounded-xl bg-[var(--hp-surface)] border border-[var(--hp-border)] text-center space-y-2.5 text-xs text-[var(--hp-text-3)]">
                <p>조건에 맞는 기출 세트가 없습니다.</p>
                {(chapterCodeFilter || subjectFilter !== "전체" || yearFilter !== "전체") && (
                  <button
                    type="button"
                    onClick={() => {
                      setChapterCodeFilter(null);
                      setSubjectFilter("전체");
                      setYearFilter("전체");
                    }}
                    className="px-3.5 py-1.5 rounded-lg bg-[var(--hp-accent)] text-[var(--hp-accent-fg)] font-semibold text-xs"
                  >
                    전체 기출 보기
                  </button>
                )}
              </div>
            ) : (
              <ul className="divide-y divide-[var(--hp-border)] border-y border-[var(--hp-border)]">
                {filteredSets.map((set) => {
                  const pct =
                    set.questionCount > 0
                      ? Math.round((set.solvedCount / set.questionCount) * 100)
                      : 0;
                  const color = getMutedSubjectColor(set.subject);

                  return (
                    <li key={set.setKey}>
                      <button
                        type="button"
                        onClick={() => void handleOpenSet(set)}
                        className="w-full py-3.5 flex items-center justify-between gap-3 text-left hover:opacity-85 transition"
                      >
                        <div className="flex items-start gap-2.5 min-w-0 flex-1">
                          <span
                            className="w-2 h-2 rounded-full mt-1.5 shrink-0"
                            style={{ backgroundColor: color }}
                          />
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-[var(--hp-text)] truncate">
                              {set.title}
                            </div>
                            <div className="text-[11px] text-[var(--hp-text-3)] mt-0.5 truncate">
                              {set.subtitle}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5 shrink-0">
                          <span className="text-xs hp-tabular text-[var(--hp-text-2)]">
                            {set.solvedCount}/{set.questionCount} ({pct}%)
                          </span>
                          <ChevronRight className="w-4 h-4 stroke-[1.5] text-[var(--hp-text-3)]" />
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}
    </MobileAppShell>
  );
}
