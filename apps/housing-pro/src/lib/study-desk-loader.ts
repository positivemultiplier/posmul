import { supabaseAdmin } from "@/lib/supabase";
import { makeUserOwnerKey } from "@/lib/auth-provision";
import { getCachedExamQuestionCatalog } from "@/lib/exam-public-cache";
import { CURRICULUM_ORDER_MAP } from "@/data/study-textbooks";
import type {
  LawStatus,
  MarkStatus,
  OriginalQuestionSnapshot,
  OxCitationItem,
} from "@/app/actions/exam-study.actions";
import {
  EMPTY_QUESTION_TRACE, type AttemptHistoryItem, type DeskChapterOption,
  type DeskConfidence, type DeskDiagnosis, type DeskMode, type DeskOptionItem,
  type DeskQuestionItem, type DeskStageFilter, type DeskTelemetrySummary,
  type QuestionHighlightMap, type QuestionTraceData, type SvgStroke,
} from "@/domain/desk/desk-types";
import {
  computeBubbleAdjustedStats,
  computeVerdictAnalytics,
  type AttemptMetricSample,
} from "@/domain/desk/telemetry-policy";
import { parseStoredDetailedExplanation } from "@/domain/desk/explanation-policy";
import { evaluateChapterStatus } from "@/domain/desk/chapter-roadmap-policy";
import { clampReviewMs, clampSolveMs } from "@/domain/desk/study-time-policy";
import {
  planDeskQueue,
  type AutopilotCatalogItem,
  type LatestAttemptSnapshot,
} from "@/domain/desk/autopilot-queue";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface LoadDeskStreamParams {
  userId: string | null;
  stage: DeskStageFilter;
  subject: string | null;
  detailCode: string | null;
  mode: DeskMode;
  batchSize: number;
  onlyWeak?: boolean;
  excludeQuestionIds: string[];
}

export interface LoadedDeskStream {
  questions: DeskQuestionItem[];
  summary: DeskTelemetrySummary;
  chapters: DeskChapterOption[];
}

interface RawEventRow {
  id: string;
  question_id: string;
  attempt_no: number;
  mode: string;
  selected_option: number | null;
  subjective_input: string | null;
  is_correct: boolean;
  confidence: DeskConfidence;
  diagnosis: DeskDiagnosis;
  active_ms: number;
  review_ms: number | null;
  selection_changes: number;
  eliminated_options: number[] | null;
  option_marks: Record<string, unknown> | null;
  snapshot_highlights: QuestionHighlightMap | null;
  created_at: string;
}

interface RawTraceRow {
  question_id: string;
  highlights: QuestionHighlightMap | null;
  round_layers: Record<string, QuestionHighlightMap> | null;
  eliminated_options: number[] | null;
  sticky_note: string | null;
  svg_strokes: SvgStroke[] | null;
}

interface RawChapterProgressRow {
  detail_code: string;
  completed_rounds: number;
  total_solve_ms: number | null;
  total_review_ms: number | null;
  last_studied_at: string | null;
  last_completed_at: string | null;
  next_review_at: string | null;
}

export async function loadDeskStreamFromDb(
  params: LoadDeskStreamParams
): Promise<LoadedDeskStream> {
  const { userId, stage, subject, detailCode, mode, batchSize, onlyWeak = false, excludeQuestionIds } =
    params;
  const excludeSet = new Set(excludeQuestionIds.filter((id) => UUID_RE.test(id)));

  const catalogRows = await getCachedExamQuestionCatalog();
  const stageRows = catalogRows.filter((row) =>
    stage === "ALL" ? true : row.exam_stage === stage
  );

  // 1. 대상 트랙 문항 유형·중요도·문항번호 조회
  const stageIds = stageRows.map((r) => r.id);
  const metaById = new Map<
    string,
    { question_type: "OBJECTIVE" | "SUBJECTIVE"; importance_tier: string | null; question_number: number }
  >();

  for (let i = 0; i < stageIds.length; i += 400) {
    const chunk = stageIds.slice(i, i + 400);
    const { data } = await supabaseAdmin
      .schema("vertical_housing")
      .from("exam_questions")
      .select("id, question_type, importance_tier, question_number")
      .in("id", chunk);
    for (const row of (data ?? []) as Array<{
      id: string;
      question_type: "OBJECTIVE" | "SUBJECTIVE";
      importance_tier: string | null;
      question_number: number;
    }>) {
      metaById.set(row.id, row);
    }
  }

  // 2. 로그인 유저의 누적 시도 이벤트 + 영구 단원 진도 병렬 조회
  const latestByQuestion = new Map<string, LatestAttemptSnapshot>();
  const historyByQuestion = new Map<string, AttemptHistoryItem[]>();
  const timeByQuestion = new Map<string, { solveMs: number; reviewMs: number }>();
  const eventOptionMarksList: Array<Record<string, unknown> | null> = [];
  const savedChapterProg = new Map<string, RawChapterProgressRow>();
  let totalAttempts = 0;

  if (userId) {
    const [{ data: evRows }, { data: chProgRows }] = await Promise.all([
      supabaseAdmin
        .schema("vertical_housing")
        .from("study_attempt_events")
        .select(
          "id, question_id, attempt_no, mode, selected_option, subjective_input, is_correct, confidence, diagnosis, active_ms, review_ms, selection_changes, eliminated_options, option_marks, snapshot_highlights, created_at"
        )
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(5000),
      supabaseAdmin
        .schema("vertical_housing")
        .from("study_chapter_progress")
        .select("detail_code, completed_rounds, total_solve_ms, total_review_ms, last_studied_at, last_completed_at, next_review_at")
        .eq("user_id", userId),
    ]);

    for (const row of (chProgRows ?? []) as RawChapterProgressRow[]) {
      savedChapterProg.set(row.detail_code, row);
    }

    const events = (evRows ?? []) as RawEventRow[];
    totalAttempts = events.length;

    for (const ev of events) {
      if (ev.option_marks) eventOptionMarksList.push(ev.option_marks);
      const qTime = timeByQuestion.get(ev.question_id) ?? { solveMs: 0, reviewMs: 0 };
      qTime.solveMs += clampSolveMs(ev.active_ms ?? 0).ms;
      qTime.reviewMs += clampReviewMs(ev.review_ms ?? 0).ms;
      timeByQuestion.set(ev.question_id, qTime);

      if (!latestByQuestion.has(ev.question_id)) {
        latestByQuestion.set(ev.question_id, {
          questionId: ev.question_id,
          attemptNo: ev.attempt_no,
          diagnosis: ev.diagnosis,
          isCorrect: ev.is_correct,
          createdAtMs: new Date(ev.created_at).getTime(),
        });
      }
      const list = historyByQuestion.get(ev.question_id) ?? [];
      if (list.length < 8) {
        list.push({
          id: ev.id,
          attemptNo: ev.attempt_no,
          mode: ev.mode,
          selectedOption: ev.selected_option,
          subjectiveInput: ev.subjective_input,
          isCorrect: ev.is_correct,
          confidence: ev.confidence,
          diagnosis: ev.diagnosis,
          activeMs: ev.active_ms,
          reviewMs: ev.review_ms ?? 0,
          selectionChanges: ev.selection_changes,
          eliminatedOptions: Array.isArray(ev.eliminated_options) ? ev.eliminated_options : [],
          snapshotHighlights: ev.snapshot_highlights ?? {},
          createdAt: ev.created_at,
        });
        historyByQuestion.set(ev.question_id, list);
      }
    }
  }

  // 3. 단원별 마스터리·순수실력·회독 수 집계 (기존 시도 이력과 study_chapter_progress 통합)
  interface ChapterAcc {
    detailCode: string;
    subject: string;
    subjectShort: string;
    title: string;
    globalOrder: number;
    totalQuestions: number;
    objectiveCount: number;
    subjectiveCount: number;
    solvedCount: number;
    postCompleteSolved: number;
    realSkillCount: number;
    weakCount: number;
    rawCorrect: number;
    adjustedCredit: number;
    solveMs: number;
    reviewMs: number;
    latestAttemptMs: number;
  }

  const chapterAccMap = new Map<string, ChapterAcc>();
  const chapterRoundDoneIds = new Set<string>();
  const autopilotCatalog: AutopilotCatalogItem[] = [];
  const latestStageSamples: AttemptMetricSample[] = [];
  let stageTotalSolveMs = 0;
  let stageTotalReviewMs = 0;

  for (const row of stageRows) {
    const code = row.detail_code || row.chapter_code || "ETC";
    const orderMeta = CURRICULUM_ORDER_MAP[code];
    const globalOrder = orderMeta?.globalOrder ?? 999;
    const meta = metaById.get(row.id);
    const qType = meta?.question_type ?? "OBJECTIVE";
    const snap = latestByQuestion.get(row.id);
    const qTime = timeByQuestion.get(row.id);

    if (qTime) {
      stageTotalSolveMs += qTime.solveMs;
      stageTotalReviewMs += qTime.reviewMs;
    }

    if (snap) {
      latestStageSamples.push({
        questionId: row.id,
        questionType: qType,
        isCorrect: snap.isCorrect,
        diagnosis: snap.diagnosis,
        activeMs: historyByQuestion.get(row.id)?.[0]?.activeMs ?? 0,
      });
    }

    let acc = chapterAccMap.get(code);
    if (!acc) {
      acc = {
        detailCode: code,
        subject: row.subject,
        subjectShort: orderMeta?.subjectShort || row.subject.slice(0, 4),
        title: orderMeta?.title || row.detail_title || row.chapter_title || code,
        globalOrder,
        totalQuestions: 0,
        objectiveCount: 0,
        subjectiveCount: 0,
        solvedCount: 0,
        postCompleteSolved: 0,
        realSkillCount: 0,
        weakCount: 0,
        rawCorrect: 0,
        adjustedCredit: 0,
        solveMs: 0,
        reviewMs: 0,
        latestAttemptMs: 0,
      };
      chapterAccMap.set(code, acc);
    }

    acc.totalQuestions += 1;
    if (qType === "SUBJECTIVE") acc.subjectiveCount += 1;
    else acc.objectiveCount += 1;
    if (qTime) {
      acc.solveMs += qTime.solveMs;
      acc.reviewMs += qTime.reviewMs;
    }

    if (snap) {
      acc.solvedCount += 1;
      const savedCh = savedChapterProg.get(code);
      const lastCompMs = savedCh?.last_completed_at ? new Date(savedCh.last_completed_at).getTime() : 0;
      if (lastCompMs > 0 && snap.createdAtMs > lastCompMs) acc.postCompleteSolved += 1;
      if (detailCode && code === detailCode && ((savedCh?.completed_rounds ?? 0) === 0 || (lastCompMs > 0 && snap.createdAtMs > lastCompMs))) {
        chapterRoundDoneIds.add(row.id);
      }
      if (snap.createdAtMs > acc.latestAttemptMs) acc.latestAttemptMs = snap.createdAtMs;
      if (snap.isCorrect) acc.rawCorrect += 1;
      if (snap.diagnosis === "REAL_SKILL") {
        acc.realSkillCount += 1;
        acc.adjustedCredit += 1;
      } else if (snap.diagnosis === "SLOW_CORRECT") {
        acc.weakCount += 1;
        acc.adjustedCredit += 0.85;
      } else if (snap.diagnosis === "DISGUISED_CORRECT") {
        acc.weakCount += 1;
        acc.adjustedCredit += qType === "SUBJECTIVE" ? 0.5 : 0.25;
      } else {
        acc.weakCount += 1;
      }
    }

    if (subject && row.subject !== subject) continue;
    if (detailCode && code !== detailCode) continue;

    autopilotCatalog.push({
      id: row.id,
      examStage: row.exam_stage,
      subject: row.subject,
      detailCode: code,
      importanceTier: meta?.importance_tier ?? null,
      questionType: qType,
      examYear: row.exam_year,
      questionNumber: meta?.question_number ?? 0,
      globalOrder,
    });
  }

  const learnedDetailCodes = new Set<string>();
  const chapters: DeskChapterOption[] = Array.from(chapterAccMap.values())
    .sort((a, b) => a.globalOrder - b.globalOrder)
    .map((acc) => {
      const saved = savedChapterProg.get(acc.detailCode);
      const completedRounds = Math.max(
        saved?.completed_rounds ?? 0,
        acc.totalQuestions > 0 && acc.solvedCount >= acc.totalQuestions ? 1 : 0
      );
      const rawAccuracyPct =
        acc.solvedCount > 0 ? Math.round((acc.rawCorrect / acc.solvedCount) * 100) : null;
      const trueSkillScore =
        acc.solvedCount > 0 ? Math.round((acc.adjustedCredit / acc.solvedCount) * 100) : null;
      const status = evaluateChapterStatus({
        solvedCount: acc.solvedCount,
        totalQuestions: acc.totalQuestions,
        trueSkillScore,
        weakCount: acc.weakCount,
        completedRounds,
      });
      if (acc.solvedCount > 0 || completedRounds > 0) learnedDetailCodes.add(acc.detailCode);
      const currentRoundSolvedCount =
        completedRounds === 0 ? acc.solvedCount : acc.postCompleteSolved >= acc.totalQuestions ? 0 : acc.postCompleteSolved;

      return {
        detailCode: acc.detailCode,
        subject: acc.subject,
        subjectShort: acc.subjectShort,
        title: acc.title,
        globalOrder: acc.globalOrder,
        totalQuestions: acc.totalQuestions,
        objectiveCount: acc.objectiveCount,
        subjectiveCount: acc.subjectiveCount,
        solvedCount: acc.solvedCount,
        currentRoundSolvedCount,
        realSkillCount: acc.realSkillCount,
        weakCount: acc.weakCount,
        rawAccuracyPct,
        trueSkillScore,
        completedRounds,
        status,
        totalSolveMs: Math.max(Number(saved?.total_solve_ms ?? 0), acc.solveMs),
        totalReviewMs: Math.max(Number(saved?.total_review_ms ?? 0), acc.reviewMs),
        lastStudiedAt:
          saved?.last_studied_at ??
          (acc.latestAttemptMs > 0 ? new Date(acc.latestAttemptMs).toISOString() : null),
        nextReviewAt: saved?.next_review_at ?? null,
      };
    });

  const verdictAnalytics = computeVerdictAnalytics(eventOptionMarksList);
  const summary = computeBubbleAdjustedStats({
    latestSamples: latestStageSamples,
    totalAttempts,
    totalCatalogCount: stageRows.length,
    targetPassScore: stage === "2차" ? 80 : 60,
    totalSolveMs: stageTotalSolveMs,
    totalReviewMs: stageTotalReviewMs,
    verdictAnalytics,
  });

  const effectiveMode: DeskMode = detailCode ? "CHAPTER" : mode;
  const selectedCh = detailCode ? chapters.find((c) => c.detailCode === detailCode) : null;
  const effectiveRoundDoneIds =
    selectedCh && selectedCh.completedRounds >= 1 && selectedCh.currentRoundSolvedCount === 0
      ? new Set<string>()
      : chapterRoundDoneIds;
  const planned = planDeskQueue({
    catalog: autopilotCatalog,
    latestByQuestion,
    mode: effectiveMode,
    batchSize: effectiveMode === "CHAPTER" ? Math.min(50, batchSize) : Math.min(25, batchSize),
    onlyWeak,
    learnedDetailCodes,
    chapterRoundDoneIds: effectiveMode === "CHAPTER" ? effectiveRoundDoneIds : undefined,
    excludeIds: excludeSet,
  });

  if (planned.length === 0) {
    return { questions: [], summary, chapters };
  }

  const plannedIds = planned.map((p) => p.questionId);
  const reasonById = new Map(planned.map((p) => [p.questionId, p.reasonTag]));

  const [{ data: qRows, error: qErr }, { data: optRows, error: oErr }, tracesRes, optMarksRes] =
    await Promise.all([
      supabaseAdmin
        .schema("vertical_housing")
        .from("exam_questions")
        .select(
          "id, exam_year, exam_round, exam_stage, subject, detail_code, chapter_title, importance_tier, question_number, question_type, question_text, box_content, correct_options, subjective_answer, law_status, amended_note, original_snapshot, metadata"
        )
        .in("id", plannedIds),
      supabaseAdmin
        .schema("vertical_housing")
        .from("exam_options")
        .select(
          "id, question_id, option_number, option_text, is_correct, trap_summary, legal_citation, theory_section_code, repeat_count, appeared_citations, is_amended, amended_note, original_option_text"
        )
        .in("question_id", plannedIds)
        .order("option_number", { ascending: true }),
      userId
        ? supabaseAdmin
            .schema("vertical_housing")
            .from("study_question_traces")
            .select(
              "question_id, highlights, round_layers, eliminated_options, sticky_note, svg_strokes"
            )
            .eq("user_id", userId)
            .in("question_id", plannedIds)
        : Promise.resolve({ data: [] as RawTraceRow[] }),
      userId
        ? supabaseAdmin
            .schema("vertical_housing")
            .from("study_option_logs")
            .select("option_id, mark_status")
            .eq("client_key", makeUserOwnerKey(userId))
            .in("question_id", plannedIds)
        : Promise.resolve({ data: [] as Array<{ option_id: string; mark_status: MarkStatus }> }),
    ]);

  if (qErr) throw new Error(qErr.message);
  if (oErr) throw new Error(oErr.message);

  const traceByQ = new Map<string, QuestionTraceData>();
  for (const tr of (tracesRes.data ?? []) as RawTraceRow[]) {
    traceByQ.set(tr.question_id, {
      highlights: tr.highlights ?? {},
      roundLayers: tr.round_layers ?? {},
      eliminatedOptions: Array.isArray(tr.eliminated_options) ? tr.eliminated_options : [],
      stickyNote: tr.sticky_note ?? "",
      svgStrokes: Array.isArray(tr.svg_strokes) ? tr.svg_strokes : [],
    });
  }

  const markByOpt = new Map<string, MarkStatus>(
    ((optMarksRes.data ?? []) as Array<{ option_id: string; mark_status: MarkStatus }>).map(
      (m) => [m.option_id, m.mark_status]
    )
  );

  const optsByQ = new Map<string, DeskOptionItem[]>();
  for (const o of (optRows ?? []) as Array<{
    id: string; question_id: string; option_number: number; option_text: string;
    is_correct: boolean; trap_summary: string | null; legal_citation: string | null;
    theory_section_code: string | null; repeat_count: number | null; appeared_citations: unknown;
    is_amended: boolean | null; amended_note: string | null; original_option_text: string | null;
  }>) {
    if (!optsByQ.has(o.question_id)) optsByQ.set(o.question_id, []);
    optsByQ.get(o.question_id)!.push({
      id: o.id, optionNumber: o.option_number, optionText: o.option_text, isCorrect: o.is_correct,
      trapSummary: o.trap_summary ?? null, legalCitation: o.legal_citation ?? null,
      theorySectionCode: o.theory_section_code ?? null, repeatCount: o.repeat_count ?? 1,
      appearedCitations: Array.isArray(o.appeared_citations) ? (o.appeared_citations as OxCitationItem[]) : [],
      isAmended: Boolean(o.is_amended), amendedNote: o.amended_note ?? null,
      originalOptionText: o.original_option_text ?? null, savedMark: markByOpt.get(o.id) ?? null,
    });
  }

  const qById = new Map(
    ((qRows ?? []) as Array<{
      id: string; exam_year: number; exam_round: number; exam_stage: string; subject: string;
      detail_code: string | null; chapter_title: string | null; importance_tier: string | null;
      question_number: number; question_type: "OBJECTIVE" | "SUBJECTIVE"; question_text: string;
      box_content: string | null; correct_options: number[] | null; subjective_answer: string | null;
      law_status: LawStatus | null; amended_note: string | null;
      original_snapshot: OriginalQuestionSnapshot | null; metadata: Record<string, unknown> | null;
    }>).map((q) => [q.id, q])
  );

  const questions: DeskQuestionItem[] = [];
  for (const id of plannedIds) {
    const q = qById.get(id);
    if (!q) continue;
    questions.push({
      id: q.id,
      examYear: q.exam_year,
      examRound: q.exam_round,
      examStage: q.exam_stage,
      subject: q.subject,
      detailCode: q.detail_code,
      chapterTitle: q.chapter_title,
      importanceTier: q.importance_tier,
      questionNumber: q.question_number,
      questionType: q.question_type,
      questionText: q.question_text,
      boxContent: q.box_content,
      correctOptions: q.correct_options ?? [],
      subjectiveAnswer: q.subjective_answer,
      lawStatus: q.law_status ?? "VALID",
      amendedNote: q.amended_note,
      originalSnapshot: q.original_snapshot,
      isNegativeQuestion: Boolean(q.metadata?.isNegativeQuestion),
      options: optsByQ.get(q.id) ?? [],
      reasonTag: reasonById.get(q.id) ?? "단원 진도",
      detailedExplanation: parseStoredDetailedExplanation(q.metadata),
      trace: traceByQ.get(q.id) ?? EMPTY_QUESTION_TRACE,
      history: historyByQuestion.get(q.id) ?? [],
    });
  }

  return { questions, summary, chapters };
}
