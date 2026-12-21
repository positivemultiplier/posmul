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
  EMPTY_QUESTION_TRACE,
  type AttemptHistoryItem,
  type DeskChapterOption,
  type DeskConfidence,
  type DeskDiagnosis,
  type DeskMode,
  type DeskOptionItem,
  type DeskQuestionItem,
  type DeskStageFilter,
  type DeskTelemetrySummary,
  type QuestionHighlightMap,
  type QuestionTraceData,
  type SvgStroke,
} from "@/domain/desk/desk-types";
import {
  computeBubbleAdjustedStats,
  computeVerdictAnalytics,
  type AttemptMetricSample,
} from "@/domain/desk/telemetry-policy";
import { parseStoredDetailedExplanation } from "@/domain/desk/explanation-policy";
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

export async function loadDeskStreamFromDb(
  params: LoadDeskStreamParams
): Promise<LoadedDeskStream> {
  const { userId, stage, subject, detailCode, mode, batchSize, excludeQuestionIds } = params;
  const excludeSet = new Set(excludeQuestionIds.filter((id) => UUID_RE.test(id)));

  const catalogRows = await getCachedExamQuestionCatalog();
  const stageRows = catalogRows.filter((row) =>
    stage === "ALL" ? true : row.exam_stage === stage
  );

  // 대상 트랙의 문항 유형(OBJECTIVE/SUBJECTIVE) 및 중요도 조회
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

  // 로그인 유저의 시도 이벤트 조회 (최근 2,000건)
  const latestByQuestion = new Map<string, LatestAttemptSnapshot>();
  const historyByQuestion = new Map<string, AttemptHistoryItem[]>();
  const eventOptionMarksList: Array<Record<string, unknown> | null> = [];
  let totalAttempts = 0;

  if (userId) {
    const { data: evRows } = await supabaseAdmin
      .schema("vertical_housing")
      .from("study_attempt_events")
      .select(
        "id, question_id, attempt_no, mode, selected_option, subjective_input, is_correct, confidence, diagnosis, active_ms, selection_changes, eliminated_options, option_marks, snapshot_highlights, created_at"
      )
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(2000);

    const events = (evRows ?? []) as RawEventRow[];
    totalAttempts = events.length;

    for (const ev of events) {
      if (ev.option_marks) eventOptionMarksList.push(ev.option_marks);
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
          selectionChanges: ev.selection_changes,
          eliminatedOptions: Array.isArray(ev.eliminated_options) ? ev.eliminated_options : [],
          snapshotHighlights: ev.snapshot_highlights ?? {},
          createdAt: ev.created_at,
        });
        historyByQuestion.set(ev.question_id, list);
      }
    }
  }

  // 단원별 진도 & 약점 집계
  const chapterMap = new Map<string, DeskChapterOption>();
  const autopilotCatalog: AutopilotCatalogItem[] = [];
  const latestStageSamples: AttemptMetricSample[] = [];

  for (const row of stageRows) {
    const code = row.detail_code || row.chapter_code || "ETC";
    const orderMeta = CURRICULUM_ORDER_MAP[code];
    const globalOrder = orderMeta?.globalOrder ?? 999;
    const meta = metaById.get(row.id);
    const qType = meta?.question_type ?? "OBJECTIVE";

    const snap = latestByQuestion.get(row.id);
    if (snap) {
      latestStageSamples.push({
        questionId: row.id,
        questionType: qType,
        isCorrect: snap.isCorrect,
        diagnosis: snap.diagnosis,
        activeMs: historyByQuestion.get(row.id)?.[0]?.activeMs ?? 0,
      });
    }

    const existingCh = chapterMap.get(code);
    const isWeak = Boolean(snap && snap.diagnosis !== "REAL_SKILL");
    if (!existingCh) {
      chapterMap.set(code, {
        detailCode: code,
        subject: row.subject,
        subjectShort: orderMeta?.subjectShort || row.subject.slice(0, 4),
        title: orderMeta?.title || row.detail_title || row.chapter_title || code,
        globalOrder,
        totalQuestions: 1,
        solvedCount: snap ? 1 : 0,
        weakCount: isWeak ? 1 : 0,
      });
    } else {
      existingCh.totalQuestions += 1;
      if (snap) existingCh.solvedCount += 1;
      if (isWeak) existingCh.weakCount += 1;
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

  const chapters = Array.from(chapterMap.values()).sort((a, b) => a.globalOrder - b.globalOrder);
  const verdictAnalytics = computeVerdictAnalytics(eventOptionMarksList);
  const summary = computeBubbleAdjustedStats({
    latestSamples: latestStageSamples,
    totalAttempts,
    totalCatalogCount: stageRows.length,
    targetPassScore: stage === "2차" ? 80 : 60,
    verdictAnalytics,
  });

  const planned = planDeskQueue({
    catalog: autopilotCatalog,
    latestByQuestion,
    mode: detailCode ? "CHAPTER" : mode,
    batchSize,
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
    id: string;
    question_id: string;
    option_number: number;
    option_text: string;
    is_correct: boolean;
    trap_summary: string | null;
    legal_citation: string | null;
    theory_section_code: string | null;
    repeat_count: number | null;
    appeared_citations: unknown;
    is_amended: boolean | null;
    amended_note: string | null;
    original_option_text: string | null;
  }>) {
    if (!optsByQ.has(o.question_id)) optsByQ.set(o.question_id, []);
    optsByQ.get(o.question_id)!.push({
      id: o.id,
      optionNumber: o.option_number,
      optionText: o.option_text,
      isCorrect: o.is_correct,
      trapSummary: o.trap_summary ?? null,
      legalCitation: o.legal_citation ?? null,
      theorySectionCode: o.theory_section_code ?? null,
      repeatCount: o.repeat_count ?? 1,
      appearedCitations: Array.isArray(o.appeared_citations)
        ? (o.appeared_citations as OxCitationItem[])
        : [],
      isAmended: Boolean(o.is_amended),
      amendedNote: o.amended_note ?? null,
      originalOptionText: o.original_option_text ?? null,
      savedMark: markByOpt.get(o.id) ?? null,
    });
  }

  const qById = new Map(
    ((qRows ?? []) as Array<{
      id: string;
      exam_year: number;
      exam_round: number;
      exam_stage: string;
      subject: string;
      detail_code: string | null;
      chapter_title: string | null;
      importance_tier: string | null;
      question_number: number;
      question_type: "OBJECTIVE" | "SUBJECTIVE";
      question_text: string;
      box_content: string | null;
      correct_options: number[] | null;
      subjective_answer: string | null;
      law_status: LawStatus | null;
      amended_note: string | null;
      original_snapshot: OriginalQuestionSnapshot | null;
      metadata: Record<string, unknown> | null;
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
