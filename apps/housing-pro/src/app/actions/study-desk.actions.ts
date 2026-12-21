"use server";

import { supabaseAdmin } from "@/lib/supabase";
import { resolveAuthenticatedUser } from "@/lib/auth-provision";
import { loadDeskStreamFromDb } from "@/lib/study-desk-loader";
import { syncDeskAttemptSideEffects } from "@/lib/study-desk-sync";
import {
  incrementUserTotalFocusSeconds,
  syncChapterProgressAfterAttempt,
} from "@/lib/study-desk-chapter-sync";
import { clampReviewMs, clampSolveMs } from "@/domain/desk/study-time-policy";
import type { MarkStatus } from "@/app/actions/exam-study.actions";
import type {
  AttemptHistoryItem,
  ChapterProgressSnapshot,
  DeskChapterOption,
  DeskConfidence,
  DeskDiagnosis,
  DeskMode,
  DeskQuestionItem,
  DeskStageFilter,
  DeskTelemetrySummary,
  OptionVerdict,
  OptionVerdictRecord,
  QuestionHighlightMap,
  SelectionTraceEntry,
  SvgStroke,
} from "@/domain/desk/desk-types";
import {
  computeBubbleAdjustedStats,
  diagnoseAttempt,
  evaluateOptionVerdictsBatch,
} from "@/domain/desk/telemetry-policy";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface FetchDeskStreamInput {
  stage?: DeskStageFilter;
  subject?: string;
  detailCode?: string | null;
  mode?: DeskMode;
  batchSize?: number;
  onlyWeak?: boolean;
  excludeQuestionIds?: string[];
}

export interface FetchDeskStreamResult {
  success: boolean;
  isAuthenticated: boolean;
  questions: DeskQuestionItem[];
  summary: DeskTelemetrySummary;
  chapters: DeskChapterOption[];
  error?: string;
}

/**
 * 태블릿 스터디 데스크: 2차(30단원)/1차 적응형 학습 스트림 + 거품 제거 통계 + 과거 흔적 일괄 조회
 */
export async function fetchDeskStreamAction(
  input: FetchDeskStreamInput = {}
): Promise<FetchDeskStreamResult> {
  try {
    const user = await resolveAuthenticatedUser();
    const mode: DeskMode = input.mode ?? "AUTOPILOT";
    const maxBatch = mode === "CHAPTER" || Boolean(input.detailCode) ? 50 : 25;
    const loaded = await loadDeskStreamFromDb({
      userId: user?.id ?? null,
      stage: input.stage ?? "2차",
      subject: input.subject && input.subject !== "ALL" ? input.subject : null,
      detailCode: input.detailCode || null,
      mode,
      batchSize: Math.max(5, Math.min(maxBatch, Math.floor(input.batchSize ?? (maxBatch === 50 ? 50 : 15)))),
      onlyWeak: Boolean(input.onlyWeak),
      excludeQuestionIds: input.excludeQuestionIds ?? [],
    });

    return { success: true, isAuthenticated: Boolean(user), ...loaded };
  } catch (err) {
    return {
      success: false,
      isAuthenticated: false,
      questions: [],
      summary: computeBubbleAdjustedStats({
        latestSamples: [],
        totalAttempts: 0,
        totalCatalogCount: 0,
      }),
      chapters: [],
      error: err instanceof Error ? err.message : "스터디 데스크 로드 중 오류 발생",
    };
  }
}

export interface RecordDeskAttemptInput {
  questionId: string;
  questionType: "OBJECTIVE" | "SUBJECTIVE";
  mode: DeskMode;
  selectedOption: number | null;
  subjectiveInput: string | null;
  isCorrect: boolean;
  confidence: DeskConfidence;
  activeMs: number;
  firstPickMs: number | null;
  selectionChanges: number;
  selectionTrace: SelectionTraceEntry[];
  eliminatedOptions: number[];
  optionMarks: Record<string, MarkStatus>;
  /** 수험생이 풀이 중 각 선지에 체크한 O / △ / X 정오 판정 */
  optionVerdicts?: Record<string, OptionVerdict>;
  /** 선지 ID별 실제 정오 맵 (O·△·X 자동 대조용) */
  optionCorrectMap?: Record<string, boolean>;
  highlights: QuestionHighlightMap;
  stickyNote: string;
  svgStrokes: SvgStroke[];
  correctOptions: number[];
  optionIdsByNumber: Record<number, string>;
}

/**
 * 문항 제출 시 누적 이벤트 로그 + O·△·X 선지 대조 저장 + 회독별 흔적 레이어 + O/X 복습 및 PMP 동기화
 */
export async function recordDeskAttemptAction(input: RecordDeskAttemptInput): Promise<{
  success: boolean;
  authenticated: boolean;
  attemptNo: number;
  diagnosis: DeskDiagnosis;
  grantedPmp: number;
  newBalance?: number;
  savedEvent?: AttemptHistoryItem;
  verdictRecords: OptionVerdictRecord[];
  chapterProgress?: ChapterProgressSnapshot | null;
  error?: string;
}> {
  const clampedSolve = clampSolveMs(input.activeMs);
  const safeActiveMs = clampedSolve.ms;
  const safeChanges = Math.max(0, Math.min(50, Math.floor(input.selectionChanges)));
  const verdictEval = evaluateOptionVerdictsBatch({
    optionVerdicts: input.optionVerdicts,
    optionCorrectMap: input.optionCorrectMap,
  });

  const localDiagnosis = diagnoseAttempt({
    isCorrect: input.isCorrect,
    confidence: input.confidence,
    activeMs: safeActiveMs,
    selectionChanges: safeChanges,
    questionType: input.questionType,
    triangleCount: verdictEval.triangleCount,
    illusionOptionCount: verdictEval.illusionOptionCount,
  });

  if (!UUID_RE.test(input.questionId)) {
    return {
      success: false,
      authenticated: false,
      attemptNo: 1,
      diagnosis: localDiagnosis,
      grantedPmp: 0,
      verdictRecords: verdictEval.records,
      error: "유효하지 않은 문항 ID입니다.",
    };
  }

  try {
    const user = await resolveAuthenticatedUser();
    if (!user) {
      return {
        success: true,
        authenticated: false,
        attemptNo: 1,
        diagnosis: localDiagnosis,
        grantedPmp: 0,
        verdictRecords: verdictEval.records,
      };
    }

    const [{ data: prevEvents }, { data: existingTrace }] = await Promise.all([
      supabaseAdmin
        .schema("vertical_housing")
        .from("study_attempt_events")
        .select("attempt_no, diagnosis")
        .eq("user_id", user.id)
        .eq("question_id", input.questionId)
        .order("attempt_no", { ascending: false })
        .limit(5),
      supabaseAdmin
        .schema("vertical_housing")
        .from("study_question_traces")
        .select("round_layers")
        .eq("user_id", user.id)
        .eq("question_id", input.questionId)
        .maybeSingle(),
    ]);

    const prevList = (prevEvents ?? []) as Array<{ attempt_no: number; diagnosis: DeskDiagnosis }>;
    const attemptNo = prevList.length > 0 ? prevList[0].attempt_no + 1 : 1;
    const hadPriorRealSkill = prevList.some((p) => p.diagnosis === "REAL_SKILL");

    const diagnosis = diagnoseAttempt({
      isCorrect: input.isCorrect,
      confidence: input.confidence,
      activeMs: safeActiveMs,
      selectionChanges: safeChanges,
      questionType: input.questionType,
      hadPriorRealSkill,
      triangleCount: verdictEval.triangleCount,
      illusionOptionCount: verdictEval.illusionOptionCount,
    });

    const nowIso = new Date().toISOString();
    const trimmedNote = input.stickyNote.trim().slice(0, 500);
    const trimmedStrokes = (input.svgStrokes ?? []).slice(0, 60);
    const derivedEliminated = Object.entries(input.optionIdsByNumber)
      .filter(([, optId]) => input.optionVerdicts?.[optId] === "X")
      .map(([num]) => Number(num));
    const savedEliminated =
      derivedEliminated.length > 0 ? derivedEliminated : (input.eliminatedOptions ?? []);
    const storedOptionMarks =
      Object.keys(verdictEval.recordMap).length > 0 ? verdictEval.recordMap : (input.optionMarks ?? {});

    // 1. Append-Only 텔레메트리 이벤트 저장 (CUMULATIVE는 DB CHECK 호환을 위해 AUTOPILOT로 매핑)
    const dbMode = input.mode === "CUMULATIVE" ? "AUTOPILOT" : input.mode;
    const { data: insertedEv, error: evErr } = await supabaseAdmin
      .schema("vertical_housing")
      .from("study_attempt_events")
      .insert({
        user_id: user.id,
        question_id: input.questionId,
        attempt_no: attemptNo,
        mode: dbMode,
        selected_option: input.selectedOption,
        subjective_input: input.subjectiveInput?.trim() || null,
        is_correct: input.isCorrect,
        confidence: input.confidence,
        diagnosis,
        active_ms: safeActiveMs,
        is_time_capped: clampedSolve.capped,
        first_pick_ms: input.firstPickMs !== null ? Math.max(0, Math.floor(input.firstPickMs)) : null,
        selection_changes: safeChanges,
        selection_trace: (input.selectionTrace ?? []).slice(0, 30),
        eliminated_options: savedEliminated,
        option_marks: storedOptionMarks,
        snapshot_highlights: input.highlights ?? {},
        created_at: nowIso,
      })
      .select("id, created_at")
      .single();

    if (evErr) {
      return {
        success: false,
        authenticated: true,
        attemptNo,
        diagnosis,
        grantedPmp: 0,
        verdictRecords: verdictEval.records,
        error: evErr.message,
      };
    }

    // 2. 문항별 영구 흔적 + 회독별 타임머신 레이어 저장
    const nextRoundLayers: Record<string, QuestionHighlightMap> = {
      ...((existingTrace?.round_layers as Record<string, QuestionHighlightMap> | null) ?? {}),
      [String(attemptNo)]: input.highlights ?? {},
    };

    await supabaseAdmin
      .schema("vertical_housing")
      .from("study_question_traces")
      .upsert(
        {
          user_id: user.id,
          question_id: input.questionId,
          highlights: input.highlights ?? {},
          round_layers: nextRoundLayers,
          eliminated_options: savedEliminated,
          sticky_note: trimmedNote || null,
          svg_strokes: trimmedStrokes,
          updated_at: nowIso,
        },
        { onConflict: "user_id,question_id" }
      );

    // 3. 기존 O/X 복습 DB 동기화 + 성실 풀이 PMP 적립 + 단원 진도 영구 기록 병렬 처리
    const effectiveOptionMarks: Record<string, MarkStatus> = {
      ...(input.optionMarks ?? {}),
      ...verdictEval.masteryByOptionId,
    };
    const [{ grantedPmp, newBalance }, chapterProgress] = await Promise.all([
      syncDeskAttemptSideEffects({
        user,
        questionId: input.questionId,
        questionType: input.questionType,
        mode: input.mode,
        selectedOption: input.selectedOption,
        subjectiveInput: input.subjectiveInput,
        isCorrect: input.isCorrect,
        diagnosis,
        safeActiveMs,
        effectiveOptionMarks,
        correctOptions: input.correctOptions,
        optionIdsByNumber: input.optionIdsByNumber,
        nowIso,
      }),
      syncChapterProgressAfterAttempt({
        userId: user.id,
        questionId: input.questionId,
        nowIso,
      }).catch(() => null),
      incrementUserTotalFocusSeconds(user.id, Math.round(safeActiveMs / 1000)),
    ]);

    return {
      success: true,
      authenticated: true,
      attemptNo,
      diagnosis,
      grantedPmp,
      newBalance,
      verdictRecords: verdictEval.records,
      chapterProgress,
      savedEvent: {
        id: insertedEv.id,
        attemptNo,
        mode: input.mode,
        selectedOption: input.selectedOption,
        subjectiveInput: input.subjectiveInput?.trim() || null,
        isCorrect: input.isCorrect,
        confidence: input.confidence,
        diagnosis,
        activeMs: safeActiveMs,
        selectionChanges: safeChanges,
        eliminatedOptions: savedEliminated,
        snapshotHighlights: input.highlights ?? {},
        createdAt: insertedEv.created_at,
      },
    };
  } catch (err) {
    return {
      success: false,
      authenticated: false,
      attemptNo: 1,
      diagnosis: localDiagnosis,
      grantedPmp: 0,
      verdictRecords: verdictEval.records,
      error: err instanceof Error ? err.message : "풀이 기록 저장 실패",
    };
  }
}

/**
 * 채점 후 해설 읽기 · 이론 확인 · 메모 작성에 사용한 복기 시간(review_ms)을
 * 상한 캡(최대 10분) 적용 후 이벤트·단원 총 학습시간·프로필 순공시간에 누적합니다.
 */
export async function recordAttemptReviewTimeAction(input: {
  eventId: string;
  questionId: string;
  reviewMs: number;
}): Promise<{
  success: boolean;
  recordedMs: number;
  chapterProgress?: ChapterProgressSnapshot | null;
}> {
  const clamped = clampReviewMs(input.reviewMs);
  if (clamped.ms < 1000 || !UUID_RE.test(input.eventId) || !UUID_RE.test(input.questionId)) {
    return { success: true, recordedMs: 0, chapterProgress: null };
  }
  try {
    const user = await resolveAuthenticatedUser();
    if (!user) return { success: true, recordedMs: 0, chapterProgress: null };

    const { data: ev } = await supabaseAdmin
      .schema("vertical_housing")
      .from("study_attempt_events")
      .select("review_ms")
      .eq("id", input.eventId)
      .eq("user_id", user.id)
      .maybeSingle();

    const prevReview = Number(ev?.review_ms ?? 0);
    const nextReview = Math.min(600_000, prevReview + clamped.ms);
    const deltaRecorded = Math.max(0, nextReview - prevReview);

    if (deltaRecorded > 0) {
      await supabaseAdmin
        .schema("vertical_housing")
        .from("study_attempt_events")
        .update({
          review_ms: nextReview,
          ...(clamped.capped ? { is_time_capped: true } : {}),
        })
        .eq("id", input.eventId)
        .eq("user_id", user.id);
    }

    const [chapterProgress] = await Promise.all([
      syncChapterProgressAfterAttempt({
        userId: user.id,
        questionId: input.questionId,
        nowIso: new Date().toISOString(),
      }).catch(() => null),
      incrementUserTotalFocusSeconds(user.id, Math.round(deltaRecorded / 1000)),
    ]);

    return { success: true, recordedMs: deltaRecorded, chapterProgress };
  } catch {
    return { success: false, recordedMs: 0, chapterProgress: null };
  }
}

/**
 * 문항 흔적(어절 형광펜 · 포스트잇 메모 · X 소거 · SVG 낙서)만 단독 저장
 */
export async function saveQuestionTraceAction(input: {
  questionId: string;
  highlights: QuestionHighlightMap;
  eliminatedOptions: number[];
  stickyNote: string;
  svgStrokes: SvgStroke[];
}): Promise<{ success: boolean; authenticated: boolean; error?: string }> {
  if (!UUID_RE.test(input.questionId)) {
    return { success: false, authenticated: false, error: "유효하지 않은 문항 ID입니다." };
  }
  try {
    const user = await resolveAuthenticatedUser();
    if (!user) return { success: true, authenticated: false };

    const { error } = await supabaseAdmin
      .schema("vertical_housing")
      .from("study_question_traces")
      .upsert(
        {
          user_id: user.id,
          question_id: input.questionId,
          highlights: input.highlights ?? {},
          eliminated_options: input.eliminatedOptions ?? [],
          sticky_note: input.stickyNote.trim().slice(0, 500) || null,
          svg_strokes: (input.svgStrokes ?? []).slice(0, 60),
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id,question_id" }
      );
    if (error) return { success: false, authenticated: true, error: error.message };
    return { success: true, authenticated: true };
  } catch (err) {
    return {
      success: false,
      authenticated: false,
      error: err instanceof Error ? err.message : "흔적 저장 실패",
    };
  }
}

/**
 * 대표님 테스트베드 1초 현장 오류/개정법령/UX 개선 신고 저장
 */
export async function submitQuestionFeedbackAction(input: {
  questionId: string;
  category: "LAW_AMENDED" | "TYPO_OR_ANSWER" | "UX_IDEA" | "OTHER";
  note: string;
}): Promise<{ success: boolean; authenticated: boolean; message: string }> {
  const clean = input.note.trim();
  if (!UUID_RE.test(input.questionId)) {
    return { success: false, authenticated: false, message: "유효하지 않은 문항입니다." };
  }
  if (clean.length < 2 || clean.length > 500) {
    return {
      success: false,
      authenticated: false,
      message: "내용은 2자 이상 500자 이하로 입력해 주세요.",
    };
  }
  try {
    const user = await resolveAuthenticatedUser();
    if (!user) {
      return {
        success: false,
        authenticated: false,
        message: "로그인 후 현장 신고/메모를 저장할 수 있습니다.",
      };
    }
    const { error } = await supabaseAdmin
      .schema("vertical_housing")
      .from("study_question_feedback")
      .insert({
        user_id: user.id,
        question_id: input.questionId,
        category: input.category,
        note: clean,
      });
    if (error) return { success: false, authenticated: true, message: error.message };
    return {
      success: true,
      authenticated: true,
      message: "현장 제보가 기록되었습니다. 검수 큐에 반영됩니다.",
    };
  } catch (err) {
    return {
      success: false,
      authenticated: false,
      message: err instanceof Error ? err.message : "신고 저장 실패",
    };
  }
}
