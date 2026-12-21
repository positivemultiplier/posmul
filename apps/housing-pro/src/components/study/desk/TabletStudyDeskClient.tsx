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
  AttemptHistoryItem,
  DeskChapterOption,
  DeskConfidence,
  DeskDetailedExplanation,
  DeskDiagnosis,
  DeskMode,
  DeskQuestionItem,
  DeskStageFilter,
  DeskTelemetrySummary,
  OptionVerdict,
  QuestionHighlightMap,
  SelectionTraceEntry,
  SvgStroke,
} from "@/domain/desk/desk-types";
import {
  extractBoxSubItems,
  isBoxCombinationOptions,
} from "@/lib/box-items";
import { buildSubmissionVerdictMaps } from "@/domain/desk/explanation-policy";
import {
  applyAttemptToSummary,
  computeBubbleAdjustedStats,
  diagnoseAttempt,
  evaluateOptionVerdictsBatch,
  toggleHighlightInMap,
} from "@/domain/desk/telemetry-policy";
import {
  extractSubjectiveSlots,
  gradeSubjectiveBySlots,
} from "@/lib/subjective-answer";
import {
  TheoryBottomSheet,
  type TheorySheetTarget,
} from "@/components/study/theory-bottom-sheet";
import { DeskTopBar } from "./DeskTopBar";
import { DeskQuestionCanvas } from "./DeskQuestionCanvas";
import { DeskSideDock } from "./DeskSideDock";
import { DeskChapterDrawer } from "./DeskChapterDrawer";
import { useDeskTimer } from "./useDeskTimer";

const EMPTY_SUMMARY = computeBubbleAdjustedStats({
  latestSamples: [],
  totalAttempts: 0,
  totalCatalogCount: 0,
  targetPassScore: 80,
});

export function TabletStudyDeskClient() {
  const { isLoggedIn, setLocalPmpBalance } = useStudyAuth();
  const { theme, toggleTheme, largeFont, toggleLargeFont, openSpotlight } = useGlobalUx();

  const [stage, setStage] = useState<DeskStageFilter>("2차");
  const [subject, setSubject] = useState<string>("ALL");
  const [mode, setMode] = useState<DeskMode>("AUTOPILOT");
  const [selectedDetailCode, setSelectedDetailCode] = useState<string | null>(null);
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

  const currentQ = questions[index] ?? null;
  const currentIsBoxCombo = useMemo(() => {
    if (!currentQ || currentQ.questionType !== "OBJECTIVE") return false;
    const items = extractBoxSubItems(currentQ.boxContent);
    return items.length >= 2 && isBoxCombinationOptions(currentQ.options);
  }, [currentQ]);
  const { activeMs, activeMsRef, isIdlePaused, resetTimer } = useDeskTimer(
    Boolean(currentQ) && !checked
  );

  useEffect(() => {
    if (typeof window !== "undefined") {
      const sp = new URLSearchParams(window.location.search);
      const qMode = sp.get("mode");
      const qStage = sp.get("stage");
      const qChapter = sp.get("chapter");
      if (qMode === "AUTOPILOT" || qMode === "WEAK_DRILL" || qMode === "SUBJECTIVE") setMode(qMode);
      if (qStage === "2차" || qStage === "1차" || qStage === "ALL") setStage(qStage);
      if (qChapter) setSelectedDetailCode(qChapter);
    }
    setUrlHydrated(true);
  }, []);

  const pushToast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(null), 2400);
  }, []);

  const hydrateQuestionState = useCallback(
    (q: DeskQuestionItem | null) => {
      if (!q) return;
      setSelectedOption(null);
      setSubjectiveInput("");
      setChecked(false);
      setIsCorrect(null);
      setLastDiagnosis(null);
      setGrantedPmp(0);
      setOptionVerdicts({});
      setBoxVerdicts({});
      setHighlights(q.history.length > 0 ? {} : q.trace.highlights ?? {});
      setStickyNote(q.trace.stickyNote ?? "");
      setSvgStrokes(q.trace.svgStrokes ?? []);
      setDrawMode(false);
      setShowPriorOverlay(false);
      setCompareAttemptId(null);
      resetTimer();
      firstPickMsRef.current = null;
      selectionTraceRef.current = [];
      selectionChangesRef.current = 0;
    },
    [resetTimer]
  );

  const loadStream = useCallback(
    async (opts?: { append?: boolean; exclude?: string[] }) => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const res = await fetchDeskStreamAction({
          stage,
          subject,
          detailCode: selectedDetailCode,
          mode: selectedDetailCode ? "CHAPTER" : mode,
          batchSize: 15,
          excludeQuestionIds: opts?.exclude ?? [],
        });
        if (!res.success) {
          setErrorMsg(res.error || "문항 스트림을 불러오지 못했습니다.");
          return;
        }
        setIsAuthenticated(res.isAuthenticated);
        setSummary(res.summary);
        setChapters(res.chapters);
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
          hydrateQuestionState(res.questions[0] ?? null);
        }
      } catch {
        setErrorMsg("네트워크 오류로 스터디 데스크를 불러오지 못했습니다.");
      } finally {
        setLoading(false);
      }
    },
    [stage, subject, selectedDetailCode, mode, hydrateQuestionState]
  );

  useEffect(() => {
    if (!urlHydrated) return;
    void loadStream();
  }, [urlHydrated, loadStream]);

  const overlayHighlights = useMemo<QuestionHighlightMap | null>(() => {
    if (!currentQ) return null;
    if (compareAttemptId) {
      return currentQ.history.find((h) => h.id === compareAttemptId)?.snapshotHighlights ?? null;
    }
    const latestSnap = currentQ.history[0]?.snapshotHighlights;
    if (latestSnap && Object.keys(latestSnap).length > 0) return latestSnap;
    return Object.keys(currentQ.trace.highlights).length > 0 && currentQ.history.length > 0
      ? currentQ.trace.highlights
      : null;
  }, [currentQ, compareAttemptId]);

  const handleSelectOption = (optNum: number) => {
    if (checked) return;
    if (firstPickMsRef.current === null) firstPickMsRef.current = activeMsRef.current;
    if (selectedOption !== null && selectedOption !== optNum) selectionChangesRef.current += 1;
    selectionTraceRef.current.push({ opt: optNum, ms: activeMsRef.current });
    setSelectedOption(optNum);
  };

  const handleSaveTraceOnly = async () => {
    if (!currentQ || savingTrace) return;
    setSavingTrace(true);
    const xNums = currentQ.options
      .filter((o) => optionVerdicts[o.id] === "X")
      .map((o) => o.optionNumber);
    const res = await saveQuestionTraceAction({ questionId: currentQ.id, highlights, eliminatedOptions: xNums, stickyNote, svgStrokes });
    setSavingTrace(false);
    pushToast(!res.authenticated ? "임시 반영됨 · 로그인하면 클라우드에 영구 저장됩니다." : res.success ? "어절 형광펜·포스트잇 흔적을 저장했습니다." : res.error || "저장 실패");
  };

  const handleSubmitAnswer = async (confidence: DeskConfidence) => {
    if (!currentQ || checked || submitting) return;
    if (currentQ.questionType === "OBJECTIVE" && selectedOption === null) return;

    const gradedCorrect =
      currentQ.questionType === "OBJECTIVE"
        ? currentQ.correctOptions.includes(selectedOption as number)
        : Boolean(
            gradeSubjectiveBySlots(
              subjectiveInput,
              currentQ.subjectiveAnswer,
              extractSubjectiveSlots(currentQ.subjectiveAnswer, currentQ.questionText, currentQ.boxContent)
            ).isAllCorrect
          );

    const { optIdsByNum, optCorrectMap, effectiveVerdicts } = buildSubmissionVerdictMaps({
      question: currentQ,
      optionVerdicts,
      boxVerdicts,
    });

    const elapsedMs = activeMsRef.current;
    const changes = selectionChangesRef.current;
    const localVerdicts = evaluateOptionVerdictsBatch({
      optionVerdicts: effectiveVerdicts,
      optionCorrectMap: optCorrectMap,
    });
    const instantDiag = diagnoseAttempt({
      isCorrect: gradedCorrect,
      confidence,
      activeMs: elapsedMs,
      selectionChanges: changes,
      questionType: currentQ.questionType,
      hadPriorRealSkill: currentQ.history.some((h) => h.diagnosis === "REAL_SKILL"),
      triangleCount: localVerdicts.triangleCount,
      illusionOptionCount: localVerdicts.illusionOptionCount,
    });

    setChecked(true);
    setIsCorrect(gradedCorrect);
    setLastDiagnosis(instantDiag);
    setSubmitting(true);

    const xNums = currentQ.options.filter((o) => optionVerdicts[o.id] === "X").map((o) => o.optionNumber);

    try {
      const res = await recordDeskAttemptAction({
        questionId: currentQ.id,
        questionType: currentQ.questionType,
        mode: selectedDetailCode ? "CHAPTER" : mode,
        selectedOption,
        subjectiveInput: subjectiveInput.trim() || null,
        isCorrect: gradedCorrect,
        confidence,
        activeMs: elapsedMs,
        firstPickMs: firstPickMsRef.current,
        selectionChanges: changes,
        selectionTrace: selectionTraceRef.current,
        eliminatedOptions: xNums,
        optionMarks: localVerdicts.masteryByOptionId,
        optionVerdicts: effectiveVerdicts,
        optionCorrectMap: optCorrectMap,
        highlights,
        stickyNote,
        svgStrokes,
        correctOptions: currentQ.correctOptions,
        optionIdsByNumber: optIdsByNum,
      });

      const finalDiag = res.success ? res.diagnosis : instantDiag;
      setLastDiagnosis(finalDiag);
      if (res.grantedPmp > 0) setGrantedPmp(res.grantedPmp);
      if (typeof res.newBalance === "number") setLocalPmpBalance(res.newBalance);

      setSummary((prev) =>
        applyAttemptToSummary({
          prev,
          diagnosis: finalDiag,
          questionType: currentQ.questionType,
          isFirstEverAttempt: currentQ.history.length === 0,
          elapsedMs,
          verdictRecords: res.verdictRecords ?? localVerdicts.records,
        })
      );

      const newHistoryItem: AttemptHistoryItem = res.savedEvent ?? {
        id: `local-${Date.now()}`, attemptNo: currentQ.history.length + 1, mode, selectedOption,
        subjectiveInput: subjectiveInput.trim() || null, isCorrect: gradedCorrect, confidence,
        diagnosis: finalDiag, activeMs: elapsedMs, selectionChanges: changes,
        eliminatedOptions: xNums, snapshotHighlights: highlights, createdAt: new Date().toISOString(),
      };
      setQuestions((prev) =>
        prev.map((q) =>
          q.id !== currentQ.id
            ? q
            : {
                ...q,
                history: [newHistoryItem, ...q.history],
                trace: {
                  highlights,
                  roundLayers: { ...q.trace.roundLayers, [String(newHistoryItem.attemptNo)]: highlights },
                  eliminatedOptions: xNums,
                  stickyNote,
                  svgStrokes,
                },
              }
        )
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleExplanationLoaded = useCallback((qId: string, explanation: DeskDetailedExplanation) => {
    setQuestions((prev) =>
      prev.map((q) =>
        q.id !== qId
          ? q
          : {
              ...q,
              detailedExplanation: explanation,
              options: q.options.map((o) => {
                const gen = explanation.optionExplains[String(o.optionNumber)];
                return gen ? { ...o, trapSummary: gen.summary, legalCitation: gen.citation || o.legalCitation } : o;
              }),
            }
      )
    );
  }, []);

  const handleNextQuestion = () => {
    if (index + 1 < questions.length) {
      setIndex(index + 1);
      hydrateQuestionState(questions[index + 1]);
    } else {
      void loadStream({ append: true, exclude: [...seenIdsRef.current] });
    }
  };

  const activeChapter = chapters.find((c) => c.detailCode === selectedDetailCode) ?? null;

  return (
    <div className="min-h-screen bg-[var(--hp-bg)] text-[var(--hp-text)] flex flex-col">
      <DeskTopBar
        stage={stage}
        subject={subject}
        mode={mode}
        selectedDetailCode={selectedDetailCode}
        activeChapter={activeChapter}
        theme={theme}
        largeFont={largeFont}
        onChangeStage={(st) => { setStage(st); setSubject("ALL"); setSelectedDetailCode(null); }}
        onChangeSubject={(subj) => { setSubject(subj); setSelectedDetailCode(null); }}
        onChangeMode={(m) => { setSelectedDetailCode(null); setMode(m); }}
        onOpenChapterDrawer={() => setChapterDrawerOpen(true)}
        onOpenSpotlight={() => openSpotlight()}
        onToggleLargeFont={toggleLargeFont}
        onToggleTheme={toggleTheme}
      />

      {!isAuthenticated && (
        <div className="bg-[var(--hp-brand-soft)] border-b border-[var(--hp-brand-border)] px-4 py-2 text-center text-xs text-[var(--hp-text)] flex items-center justify-center gap-2 print:hidden">
          <span>체험 모드입니다. 로그인하면 풀이시간·O·△·X 판정·형광펜 흔적이 클라우드에 영구 저장됩니다.</span>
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
        {loading && !currentQ ? (
          <div className="py-24 flex flex-col items-center justify-center gap-3 text-sm text-[var(--hp-text-2)]">
            <Loader2 className="w-6 h-6 animate-spin text-[var(--hp-brand)]" />
            <span>대표님의 2차 적응형 합격 스트림을 조합하는 중...</span>
          </div>
        ) : errorMsg || !currentQ ? (
          <div className="max-w-lg mx-auto my-16 rounded-2xl bg-[var(--hp-surface)] border border-[var(--hp-border)] p-6 text-center space-y-3">
            <p className={`text-sm font-semibold ${errorMsg ? "text-[var(--hp-danger)]" : "text-[var(--hp-text)]"}`}>
              {errorMsg || "선택한 조건에 해당하는 문항이 없습니다."}
            </p>
            <button
              type="button"
              onClick={() => {
                if (errorMsg) void loadStream();
                else {
                  setSelectedDetailCode(null);
                  setSubject("ALL");
                  setMode("AUTOPILOT");
                }
              }}
              className="min-h-[44px] px-4 rounded-xl hp-cta-brand text-xs font-bold inline-flex items-center gap-1.5"
            >
              <RefreshCw className="w-4 h-4" />
              <span>{errorMsg ? "다시 불러오기" : "2차 자동 합격 스트림으로 돌아가기"}</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.62fr)_minmax(340px,1fr)] gap-4 items-start">
            <DeskQuestionCanvas
              question={currentQ}
              indexInBatch={index}
              batchLength={questions.length}
              activeMs={activeMs}
              isIdlePaused={isIdlePaused}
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
              lastActiveMs={activeMs}
              selectionChanges={selectionChangesRef.current}
              grantedPmp={grantedPmp}
              summary={summary}
              stickyNote={stickyNote}
              onChangeStickyNote={setStickyNote}
              onSaveStickyNote={() => void handleSaveTraceOnly()}
              savingTrace={savingTrace}
              compareAttemptId={compareAttemptId}
              onSelectCompareAttempt={(a) => {
                setCompareAttemptId(a ? a.id : null);
                setShowPriorOverlay(Boolean(a));
              }}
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
        open={chapterDrawerOpen}
        chapters={chapters}
        selectedDetailCode={selectedDetailCode}
        onSelectChapter={(code) => setSelectedDetailCode(code)}
        onClose={() => setChapterDrawerOpen(false)}
      />

      <TheoryBottomSheet target={theoryTarget} onClose={() => setTheoryTarget(null)} />
    </div>
  );
}
