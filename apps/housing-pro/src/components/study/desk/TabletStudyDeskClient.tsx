"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Loader2, RefreshCw } from "lucide-react";
import { useStudyAuth } from "@/components/auth/study-auth-provider";
import { useGlobalUx } from "@/components/mobile/global-ux-provider";
import {
  fetchDeskStreamAction,
  recordDeskAttemptAction,
  saveQuestionTraceAction,
  submitQuestionFeedbackAction,
} from "@/app/actions/study-desk.actions";
import type {
  AttemptHistoryItem, DeskChapterOption, DeskConfidence, DeskCourseStep,
  DeskDetailedExplanation, DeskDiagnosis, DeskMode, DeskQuestionItem,
  DeskStageFilter, DeskTelemetrySummary, OptionVerdict, QuestionHighlightMap,
  SelectionTraceEntry, SvgStroke,
} from "@/domain/desk/desk-types";
import {
  applyAttemptToSummary,
  computeBubbleAdjustedStats,
  diagnoseAttempt,
  evaluateOptionVerdictsBatch,
  toggleHighlightInMap,
} from "@/domain/desk/telemetry-policy";
import {
  appendAttemptToQuestionList,
  applyExplanationToQuestionList,
  buildSubmissionVerdictMaps,
  gradeDeskQuestion,
  resolveOverlayHighlights,
} from "@/domain/desk/explanation-policy";
import { computeRoadmapOverview, formatDeskProgressBadge, resolveChapterResumeState } from "@/domain/desk/chapter-roadmap-policy";
import { extractBoxSubItems, isBoxCombinationOptions } from "@/lib/box-items";
import { TheoryBottomSheet, type TheorySheetTarget } from "@/components/study/theory-bottom-sheet";
import { DeskTopBar } from "./DeskTopBar";
import { DeskQuestionCanvas } from "./DeskQuestionCanvas";
import { DeskSideDock } from "./DeskSideDock";
import { DeskChapterDrawer } from "./DeskChapterDrawer";
import { DeskChapterRoadmapView } from "./DeskChapterRoadmapView";
import { DeskChapterCompleteCard } from "./DeskChapterCompleteCard";
import { useDeskTimer } from "./useDeskTimer";
import { useDeskReviewFlush } from "./useDeskReviewFlush";

const EMPTY_SUMMARY = computeBubbleAdjustedStats({
  latestSamples: [], totalAttempts: 0, totalCatalogCount: 0, targetPassScore: 80,
});

export function TabletStudyDeskClient() {
  const { isLoggedIn, setLocalPmpBalance } = useStudyAuth();
  const { theme, toggleTheme, largeFont, toggleLargeFont, openSpotlight } = useGlobalUx();

  const [stage, setStage] = useState<DeskStageFilter>("2차");
  const [subject, setSubject] = useState<string>("ALL");
  const [courseStep, setCourseStep] = useState<DeskCourseStep>("CHAPTER_MAP");
  const [finalSubMode, setFinalSubMode] = useState<"AUTOPILOT" | "WEAK_DRILL" | "SUBJECTIVE">("AUTOPILOT");
  const [selectedDetailCode, setSelectedDetailCode] = useState<string | null>(null);
  const [onlyWeak, setOnlyWeak] = useState(false);
  const [chapterDoneBanner, setChapterDoneBanner] = useState(false);
  const [chapterResumeBase, setChapterResumeBase] = useState<{ solvedBefore: number; total: number; roundNo: number } | null>(null);
  const [chapterDrawerOpen, setChapterDrawerOpen] = useState(false);
  const [urlHydrated, setUrlHydrated] = useState(false);

  const [questions, setQuestions] = useState<DeskQuestionItem[]>([]);
  const [chapters, setChapters] = useState<DeskChapterOption[]>([]);
  const [summary, setSummary] = useState<DeskTelemetrySummary>(EMPTY_SUMMARY);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(isLoggedIn);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [index, setIndex] = useState(0);

  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [subjectiveInput, setSubjectiveInput] = useState("");
  const [checked, setChecked] = useState(false);
  const [isCorrect, setIsCorrect] = useState<boolean | null>(null);
  const [lastDiagnosis, setLastDiagnosis] = useState<DeskDiagnosis | null>(null);
  const [grantedPmp, setGrantedPmp] = useState(0);
  const [optionVerdicts, setOptionVerdicts] = useState<Record<string, OptionVerdict>>({});
  const [boxVerdicts, setBoxVerdicts] = useState<Record<string, OptionVerdict>>({});
  const [highlights, setHighlights] = useState<QuestionHighlightMap>({});
  const [stickyNote, setStickyNote] = useState("");
  const [svgStrokes, setSvgStrokes] = useState<SvgStroke[]>([]);

  const [highlightMode, setHighlightMode] = useState(true);
  const [drawMode, setDrawMode] = useState(false);
  const [strokeColor, setStrokeColor] = useState("#E11D48");
  const [showPriorOverlay, setShowPriorOverlay] = useState(false);
  const [compareAttemptId, setCompareAttemptId] = useState<string | null>(null);
  const [theoryTarget, setTheoryTarget] = useState<TheorySheetTarget | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [savingTrace, setSavingTrace] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const firstPickMsRef = useRef<number | null>(null);
  const selectionTraceRef = useRef<SelectionTraceEntry[]>([]);
  const selectionChangesRef = useRef(0);
  const seenIdsRef = useRef<string[]>([]);

  const activeMode: DeskMode =
    courseStep === "CHAPTER_STUDY"
      ? "CHAPTER"
      : courseStep === "CUMULATIVE"
        ? "CUMULATIVE"
        : finalSubMode;

  const currentQ = courseStep === "CHAPTER_MAP" ? null : (questions[index] ?? null);
  const currentIsBoxCombo = useMemo(() => {
    if (!currentQ || currentQ.questionType !== "OBJECTIVE") return false;
    const items = extractBoxSubItems(currentQ.boxContent);
    return items.length >= 2 && isBoxCombinationOptions(currentQ.options);
  }, [currentQ]);

  const timerPhase = !currentQ || chapterDoneBanner ? "IDLE" : checked ? "REVIEW" : "SOLVE";
  const {
    solveMs, solveMsRef, reviewMs, reviewMsRef, sessionTotalMs,
    pauseReason, idleTrimmedNotice, toggleManualPause,
    resetCurrentPhaseTime, commitQuestionToSessionBase,
  } = useDeskTimer(timerPhase);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const sp = new URLSearchParams(window.location.search);
      const qMode = sp.get("mode");
      const qStage = sp.get("stage");
      const qChapter = sp.get("chapter");
      if (qStage === "2차" || qStage === "1차" || qStage === "ALL") setStage(qStage);
      if (qChapter) { setSelectedDetailCode(qChapter); setCourseStep("CHAPTER_STUDY"); }
      else if (qMode === "CUMULATIVE") { setCourseStep("CUMULATIVE"); }
      else if (qMode === "AUTOPILOT" || qMode === "WEAK_DRILL" || qMode === "SUBJECTIVE") {
        setFinalSubMode(qMode); setCourseStep("FINAL");
      }
    }
    setUrlHydrated(true);
  }, []);

  const pushToast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(null), 2600);
  }, []);

  const { markAttemptSaved, flushReviewAndFocusSession } = useDeskReviewFlush({
    solveMsRef,
    reviewMsRef,
    setSummary,
    setChapters,
  });

  const hydrateQuestionState = useCallback(
    (q: DeskQuestionItem | null) => {
      if (!q) return;
      setSelectedOption(null); setSubjectiveInput(""); setChecked(false); setIsCorrect(null);
      setLastDiagnosis(null); setGrantedPmp(0); setOptionVerdicts({}); setBoxVerdicts({});
      setHighlights(q.history.length > 0 ? {} : q.trace.highlights ?? {});
      setStickyNote(q.trace.stickyNote ?? ""); setSvgStrokes(q.trace.svgStrokes ?? []);
      setDrawMode(false); setShowPriorOverlay(false); setCompareAttemptId(null);
      commitQuestionToSessionBase();
      firstPickMsRef.current = null; selectionTraceRef.current = []; selectionChangesRef.current = 0;
    },
    [commitQuestionToSessionBase]
  );

  const loadStream = useCallback(
    async (opts?: { append?: boolean; exclude?: string[] }) => {
      setLoading(true);
      setErrorMsg(null);
      setChapterDoneBanner(false);
      try {
        const isMapOnly = courseStep === "CHAPTER_MAP";
        const res = await fetchDeskStreamAction({
          stage,
          subject,
          detailCode: courseStep === "CHAPTER_STUDY" ? selectedDetailCode : null,
          mode: isMapOnly ? "AUTOPILOT" : activeMode,
          batchSize: isMapOnly ? 5 : courseStep === "CHAPTER_STUDY" ? 50 : 15,
          onlyWeak: courseStep === "CHAPTER_STUDY" ? onlyWeak : false,
          excludeQuestionIds: opts?.exclude ?? [],
        });
        if (!res.success) {
          setErrorMsg(res.error || "문항 스트림을 불러오지 못했습니다.");
          return;
        }
        setIsAuthenticated(res.isAuthenticated);
        setSummary(res.summary);
        setChapters(res.chapters);
        if (isMapOnly) return;

        if (opts?.append && res.questions.length > 0) {
          seenIdsRef.current = [...seenIdsRef.current, ...res.questions.map((q) => q.id)];
          setQuestions((prev) => {
            const next = [...prev, ...res.questions];
            setIndex(prev.length);
            hydrateQuestionState(res.questions[0]);
            return next;
          });
        } else {
          setQuestions(res.questions);
          setIndex(0);
          seenIdsRef.current = res.questions.map((q) => q.id);
          const resume = resolveChapterResumeState({
            courseStep, onlyWeak, detailCode: selectedDetailCode,
            chapters: res.chapters, loadedCount: res.questions.length,
          });
          setChapterResumeBase(resume.resumeBase);
          if (resume.toastMessage) pushToast(resume.toastMessage);
          hydrateQuestionState(res.questions[0] ?? null);
        }
      } catch {
        setErrorMsg("네트워크 오류로 스터디 데스크를 불러오지 못했습니다.");
      } finally {
        setLoading(false);
      }
    },
    [stage, subject, courseStep, selectedDetailCode, activeMode, onlyWeak, hydrateQuestionState]
  );

  useEffect(() => {
    if (!urlHydrated) return;
    void loadStream();
  }, [urlHydrated, loadStream]);

  const overlayHighlights = useMemo(
    () => resolveOverlayHighlights(currentQ, compareAttemptId),
    [currentQ, compareAttemptId]
  );

  const handleStartChapter = (detailCode: string, weakOnly = false) => {
    setSelectedDetailCode(detailCode);
    setOnlyWeak(weakOnly);
    setChapterDoneBanner(false);
    setCourseStep("CHAPTER_STUDY");
  };

  const handleSelectOption = (optNum: number) => {
    if (checked) return;
    if (firstPickMsRef.current === null) firstPickMsRef.current = solveMsRef.current;
    if (selectedOption !== null && selectedOption !== optNum) selectionChangesRef.current += 1;
    selectionTraceRef.current.push({ opt: optNum, ms: solveMsRef.current });
    setSelectedOption(optNum);
  };

  const handleSaveTraceOnly = async () => {
    if (!currentQ || savingTrace) return;
    setSavingTrace(true);
    const xNums = currentQ.options.filter((o) => optionVerdicts[o.id] === "X").map((o) => o.optionNumber);
    const res = await saveQuestionTraceAction({
      questionId: currentQ.id, highlights, eliminatedOptions: xNums, stickyNote, svgStrokes,
    });
    setSavingTrace(false);
    pushToast(!res.authenticated ? "임시 반영됨 · 로그인하면 영구 저장됩니다." : res.success ? "어절 형광펜·포스트잇 흔적을 저장했습니다." : res.error || "저장 실패");
  };

  const handleSubmitAnswer = async (confidence: DeskConfidence) => {
    if (!currentQ || checked || submitting) return;
    if (currentQ.questionType === "OBJECTIVE" && selectedOption === null) return;

    const gradedCorrect = gradeDeskQuestion(currentQ, selectedOption, subjectiveInput);
    const { optIdsByNum, optCorrectMap, effectiveVerdicts } = buildSubmissionVerdictMaps({
      question: currentQ, optionVerdicts, boxVerdicts,
    });

    const elapsedMs = solveMsRef.current;
    const changes = selectionChangesRef.current;
    const localVerdicts = evaluateOptionVerdictsBatch({ optionVerdicts: effectiveVerdicts, optionCorrectMap: optCorrectMap });
    const instantDiag = diagnoseAttempt({
      isCorrect: gradedCorrect, confidence, activeMs: elapsedMs, selectionChanges: changes,
      questionType: currentQ.questionType,
      hadPriorRealSkill: currentQ.history.some((h) => h.diagnosis === "REAL_SKILL"),
      triangleCount: localVerdicts.triangleCount, illusionOptionCount: localVerdicts.illusionOptionCount,
    });

    setChecked(true);
    setIsCorrect(gradedCorrect);
    setLastDiagnosis(instantDiag);
    setSubmitting(true);
    const xNums = currentQ.options.filter((o) => optionVerdicts[o.id] === "X").map((o) => o.optionNumber);

    try {
      const res = await recordDeskAttemptAction({
        questionId: currentQ.id, questionType: currentQ.questionType, mode: activeMode,
        selectedOption, subjectiveInput: subjectiveInput.trim() || null, isCorrect: gradedCorrect,
        confidence, activeMs: elapsedMs, firstPickMs: firstPickMsRef.current,
        selectionChanges: changes, selectionTrace: selectionTraceRef.current,
        eliminatedOptions: xNums, optionMarks: localVerdicts.masteryByOptionId,
        optionVerdicts: effectiveVerdicts, optionCorrectMap: optCorrectMap,
        highlights, stickyNote, svgStrokes, correctOptions: currentQ.correctOptions,
        optionIdsByNumber: optIdsByNum,
      });

      const finalDiag = res.success ? res.diagnosis : instantDiag;
      setLastDiagnosis(finalDiag);
      markAttemptSaved(res.savedEvent?.id ?? null, currentQ);
      if (res.grantedPmp > 0) setGrantedPmp(res.grantedPmp);
      if (typeof res.newBalance === "number") setLocalPmpBalance(res.newBalance);
      if (res.chapterProgress) {
        const cp = res.chapterProgress;
        setChapters((prev) => prev.map((c) => (c.detailCode !== cp.detailCode ? c : { ...c, ...cp })));
        if (cp.justCompletedRound) pushToast(`단원 ${cp.completedRounds}회독 완료! DB에 영구 기록되었습니다.`);
      }

      setSummary((prev) =>
        applyAttemptToSummary({
          prev, diagnosis: finalDiag, questionType: currentQ.questionType,
          isFirstEverAttempt: currentQ.history.length === 0, elapsedMs,
          verdictRecords: res.verdictRecords ?? localVerdicts.records,
        })
      );

      const historyItem: AttemptHistoryItem = res.savedEvent ?? {
        id: `local-${Date.now()}`, attemptNo: currentQ.history.length + 1, mode: activeMode,
        selectedOption, subjectiveInput: subjectiveInput.trim() || null, isCorrect: gradedCorrect,
        confidence, diagnosis: finalDiag, activeMs: elapsedMs, selectionChanges: changes,
        eliminatedOptions: xNums, snapshotHighlights: highlights, createdAt: new Date().toISOString(),
      };
      setQuestions((prev) =>
        appendAttemptToQuestionList({
          questions: prev, questionId: currentQ.id, historyItem,
          highlights, eliminatedOptions: xNums, stickyNote, svgStrokes,
        })
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleExplanationLoaded = useCallback((qId: string, explanation: DeskDetailedExplanation) => {
    setQuestions((prev) => applyExplanationToQuestionList(prev, qId, explanation));
  }, []);

  const handleNextQuestion = () => {
    flushReviewAndFocusSession();
    if (index + 1 < questions.length) {
      setIndex(index + 1);
      hydrateQuestionState(questions[index + 1]);
    } else if (courseStep === "CHAPTER_STUDY") {
      commitQuestionToSessionBase();
      setChapterDoneBanner(true);
    } else {
      void loadStream({ append: true, exclude: [...seenIdsRef.current] });
    }
  };

  const overview = useMemo(() => computeRoadmapOverview(chapters), [chapters]);
  const progressBadge = formatDeskProgressBadge({ courseStep, onlyWeak, indexInBatch: index, batchLength: questions.length, resumeBase: chapterResumeBase });
  const activeChapter = chapters.find((c) => c.detailCode === selectedDetailCode) ?? null;
  const nextChapter = useMemo(() => {
    if (!activeChapter) return null;
    const idx = chapters.findIndex((c) => c.detailCode === activeChapter.detailCode);
    return idx >= 0 && idx + 1 < chapters.length ? chapters[idx + 1] : null;
  }, [chapters, activeChapter]);

  return (
    <div className="min-h-screen bg-[var(--hp-bg)] text-[var(--hp-text)] flex flex-col">
      <DeskTopBar
        stage={stage}
        subject={subject}
        courseStep={courseStep}
        finalSubMode={finalSubMode}
        activeChapter={activeChapter}
        onlyWeak={onlyWeak}
        learnedChapterCount={overview.startedCount}
        theme={theme}
        largeFont={largeFont}
        onChangeStage={(st) => { setStage(st); setSubject("ALL"); setSelectedDetailCode(null); setCourseStep("CHAPTER_MAP"); }}
        onChangeSubject={(subj) => setSubject(subj)}
        onSelectStep={(step) => {
          flushReviewAndFocusSession();
          setChapterDoneBanner(false);
          if (step === "CHAPTER_MAP") setCourseStep("CHAPTER_MAP");
          else if (step === "CUMULATIVE") { setSelectedDetailCode(null); setCourseStep("CUMULATIVE"); }
          else { setSelectedDetailCode(null); setCourseStep("FINAL"); }
        }}
        onChangeFinalSubMode={(m) => { setFinalSubMode(m); setCourseStep("FINAL"); }}
        onToggleOnlyWeak={() => setOnlyWeak((v) => !v)}
        onOpenChapterDrawer={() => setChapterDrawerOpen(true)}
        onOpenSpotlight={() => openSpotlight()}
        onToggleLargeFont={toggleLargeFont}
        onToggleTheme={toggleTheme}
      />

      {!isAuthenticated && (
        <div className="bg-[var(--hp-brand-soft)] border-b border-[var(--hp-brand-border)] px-4 py-2 text-center text-xs text-[var(--hp-text)] flex items-center justify-center gap-2 print:hidden">
          <span>체험 모드입니다. 로그인하면 단원별 회독 도장·O·△·X 판정·형광펜 흔적이 클라우드에 영구 기록됩니다.</span>
          <Link href="/auth/login?next=/study/desk" className="px-2.5 py-1 rounded-lg hp-cta-brand text-[11px] font-bold shrink-0">
            로그인
          </Link>
        </div>
      )}

      {toastMsg && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-[var(--hp-accent)] text-[var(--hp-accent-fg)] text-xs font-semibold shadow-xl">
          {toastMsg}
        </div>
      )}

      <main className="flex-1 w-full max-w-[1440px] mx-auto px-3 sm:px-5 py-4">
        {loading && chapters.length === 0 ? (
          <div className="py-24 flex flex-col items-center justify-center gap-3 text-sm text-[var(--hp-text-2)]">
            <Loader2 className="w-6 h-6 animate-spin text-[var(--hp-brand)]" />
            <span>대표님의 3단계 합격 코스 및 단원 기록을 불러오는 중...</span>
          </div>
        ) : courseStep === "CHAPTER_MAP" ? (
          <DeskChapterRoadmapView
            stage={stage}
            subjectFilter={subject}
            chapters={chapters}
            summary={summary}
            onStartChapter={handleStartChapter}
            onEnterCumulative={() => setCourseStep("CUMULATIVE")}
            onEnterFinal={() => setCourseStep("FINAL")}
          />
        ) : chapterDoneBanner && activeChapter ? (
          <DeskChapterCompleteCard
            chapter={activeChapter}
            nextChapter={nextChapter}
            learnedChapterCount={overview.startedCount}
            onlyWeakSession={onlyWeak}
            onRetryWeakOnly={() => handleStartChapter(activeChapter.detailCode, true)}
            onStartNextChapter={(code) => handleStartChapter(code, false)}
            onEnterCumulative={() => { setChapterDoneBanner(false); setCourseStep("CUMULATIVE"); }}
            onBackToRoadmap={() => { setChapterDoneBanner(false); setCourseStep("CHAPTER_MAP"); }}
          />
        ) : loading && !currentQ ? (
          <div className="py-24 flex flex-col items-center justify-center gap-3 text-sm text-[var(--hp-text-2)]">
            <Loader2 className="w-6 h-6 animate-spin text-[var(--hp-brand)]" />
            <span>선택한 코스의 기출 문항을 준비하는 중...</span>
          </div>
        ) : errorMsg || !currentQ ? (
          <div className="max-w-lg mx-auto my-16 rounded-2xl bg-[var(--hp-surface)] border border-[var(--hp-border)] p-6 text-center space-y-3">
            <p className={`text-sm font-semibold ${errorMsg ? "text-[var(--hp-danger)]" : "text-[var(--hp-text)]"}`}>
              {errorMsg ||
                (courseStep === "CUMULATIVE"
                  ? "아직 1단계에서 학습한 단원이 없습니다. 먼저 첫 단원부터 정복하면 배운 범위 누적 종합이 열립니다!"
                  : onlyWeak
                    ? "이 단원에 남은 약점·위장정답 문항이 없습니다!"
                    : "선택한 조건에 해당하는 문항이 없습니다.")}
            </p>
            <button
              type="button"
              onClick={() => {
                if (errorMsg) void loadStream();
                else { setOnlyWeak(false); setCourseStep("CHAPTER_MAP"); }
              }}
              className="min-h-[44px] px-4 rounded-xl hp-cta-brand text-xs font-bold inline-flex items-center gap-1.5"
            >
              <RefreshCw className="w-4 h-4" />
              <span>{errorMsg ? "다시 불러오기" : "1단계 · 30단원 로드맵으로 가기"}</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.62fr)_minmax(340px,1fr)] gap-4 items-start">
            <DeskQuestionCanvas
              question={currentQ}
              indexInBatch={index}
              batchLength={questions.length}
              progressLabel={progressBadge.primary}
              progressSubLabel={progressBadge.secondary}
              activeMs={solveMs}
              reviewMs={reviewMs}
              sessionTotalMs={sessionTotalMs}
              pauseReason={pauseReason}
              idleTrimmedNotice={idleTrimmedNotice}
              onToggleManualPause={toggleManualPause}
              onResetCurrentPhaseTime={resetCurrentPhaseTime}
              selectedOption={selectedOption}
              subjectiveInput={subjectiveInput}
              checked={checked}
              isCorrect={isCorrect}
              optionVerdicts={optionVerdicts}
              boxVerdicts={boxVerdicts}
              highlights={highlights}
              overlayHighlights={overlayHighlights}
              showPriorOverlay={showPriorOverlay}
              highlightMode={highlightMode}
              drawMode={drawMode}
              strokeColor={strokeColor}
              svgStrokes={svgStrokes}
              onToggleHighlightMode={() => { setDrawMode(false); setHighlightMode((v) => !v); }}
              onToggleDrawMode={() => setDrawMode((v) => !v)}
              onChangeStrokeColor={setStrokeColor}
              onUndoStroke={() => setSvgStrokes((prev) => prev.slice(0, -1))}
              onClearStrokes={() => setSvgStrokes([])}
              onAddStroke={(st) => setSvgStrokes((prev) => [...prev, st])}
              onTogglePriorOverlay={() => setShowPriorOverlay((v) => !v)}
              onToggleTokenHighlight={(zone, tok) => setHighlights((prev) => toggleHighlightInMap(prev, zone, tok))}
              onSelectOption={handleSelectOption}
              onToggleOptionVerdict={(optId, v) =>
                setOptionVerdicts((prev) => { const next = { ...prev }; if (next[optId] === v) delete next[optId]; else next[optId] = v; return next; })
              }
              onToggleBoxVerdict={(lbl, v) =>
                setBoxVerdicts((prev) => { const next = { ...prev }; if (next[lbl] === v) delete next[lbl]; else next[lbl] = v; return next; })
              }
              onChangeSubjectiveInput={setSubjectiveInput}
              onSubmitAnswer={(conf) => void handleSubmitAnswer(conf)}
              onNextQuestion={handleNextQuestion}
              submitting={submitting}
            />

            <DeskSideDock
              question={currentQ}
              checked={checked}
              isBoxCombo={currentIsBoxCombo}
              boxVerdicts={boxVerdicts}
              lastDiagnosis={lastDiagnosis}
              lastActiveMs={solveMs}
              selectionChanges={selectionChangesRef.current}
              grantedPmp={grantedPmp}
              summary={summary}
              stickyNote={stickyNote}
              onChangeStickyNote={setStickyNote}
              onSaveStickyNote={() => void handleSaveTraceOnly()}
              savingTrace={savingTrace}
              compareAttemptId={compareAttemptId}
              onSelectCompareAttempt={(a) => { setCompareAttemptId(a ? a.id : null); setShowPriorOverlay(Boolean(a)); }}
              onExplanationLoaded={handleExplanationLoaded}
              onOpenTheory={setTheoryTarget}
              onSubmitFeedback={async (category, note) =>
                (await submitQuestionFeedbackAction({ questionId: currentQ.id, category, note })).message
              }
            />
          </div>
        )}
      </main>

      <DeskChapterDrawer
        open={chapterDrawerOpen} chapters={chapters} selectedDetailCode={selectedDetailCode}
        onSelectChapter={(code) => { if (code) handleStartChapter(code, false); else setCourseStep("CHAPTER_MAP"); }}
        onClose={() => setChapterDrawerOpen(false)}
      />

      <TheoryBottomSheet target={theoryTarget} onClose={() => setTheoryTarget(null)} />
    </div>
  );
}
