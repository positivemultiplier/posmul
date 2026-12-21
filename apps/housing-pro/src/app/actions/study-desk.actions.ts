"use server";

import { supabaseAdmin } from "@/lib/supabase";
import {
  ensurePosmulUserLinked,
  makeUserOwnerKey,
  resolveAuthenticatedUser,
} from "@/lib/auth-provision";
import { recordLoungeActivityForUser } from "@/lib/lounge-server";
import { loadDeskStreamFromDb } from "@/lib/study-desk-loader";
import type { MarkStatus } from "@/app/actions/exam-study.actions";
import type {
  AttemptHistoryItem,
  DeskChapterOption,
  DeskConfidence,
  DeskDiagnosis,
  DeskMode,
  DeskQuestionItem,
  DeskStageFilter,
  DeskTelemetrySummary,
  QuestionHighlightMap,
  SelectionTraceEntry,
  SvgStroke,
} from "@/domain/desk/desk-types";
import {
  computeBubbleAdjustedStats,
  diagnoseAttempt,
} from "@/domain/desk/telemetry-policy";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VERTICAL_DAILY_MAX_PMP = 300;
const DESK_SOLVE_PMP = 5;

export interface FetchDeskStreamInput {
  stage?: DeskStageFilter;
  subject?: string;
  detailCode?: string | null;
  mode?: DeskMode;
  batchSize?: number;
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
    const loaded = await loadDeskStreamFromDb({
      userId: user?.id ?? null,
      stage: input.stage ?? "2차",
      subject: input.subject && input.subject !== "ALL" ? input.subject : null,
      detailCode: input.detailCode || null,
      mode: input.mode ?? "AUTOPILOT",
      batchSize: Math.max(5, Math.min(25, Math.floor(input.batchSize ?? 15))),
      excludeQuestionIds: input.excludeQuestionIds ?? [],
    });

    return {
      success: true,
      isAuthenticated: Boolean(user),
      ...loaded,
    };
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
  highlights: QuestionHighlightMap;
  stickyNote: string;
  svgStrokes: SvgStroke[];
  correctOptions: number[];
  optionIdsByNumber: Record<number, string>;
}

/**
 * 문항 제출 시 누적 이벤트 로그 기록 + 회독별 흔적 레이어 보존 + 기존 O/★/X DB 호환 동기화 + 성실 풀이 PMP 적립
 */
export async function recordDeskAttemptAction(input: RecordDeskAttemptInput): Promise<{
  success: boolean;
  authenticated: boolean;
  attemptNo: number;
  diagnosis: DeskDiagnosis;
  grantedPmp: number;
  newBalance?: number;
  savedEvent?: AttemptHistoryItem;
  error?: string;
}> {
  const safeActiveMs = Math.max(0, Math.min(3_600_000, Math.floor(input.activeMs)));
  const safeChanges = Math.max(0, Math.min(50, Math.floor(input.selectionChanges)));

  const localDiagnosis = diagnoseAttempt({
    isCorrect: input.isCorrect,
    confidence: input.confidence,
    activeMs: safeActiveMs,
    selectionChanges: safeChanges,
    questionType: input.questionType,
  });

  if (!UUID_RE.test(input.questionId)) {
    return {
      success: false,
      authenticated: false,
      attemptNo: 1,
      diagnosis: localDiagnosis,
      grantedPmp: 0,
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
    });

    const nowIso = new Date().toISOString();
    const trimmedNote = input.stickyNote.trim().slice(0, 500);
    const trimmedStrokes = (input.svgStrokes ?? []).slice(0, 60);

    // 1. Append-Only 텔레메트리 이벤트 저장
    const { data: insertedEv, error: evErr } = await supabaseAdmin
      .schema("vertical_housing")
      .from("study_attempt_events")
      .insert({
        user_id: user.id,
        question_id: input.questionId,
        attempt_no: attemptNo,
        mode: input.mode,
        selected_option: input.selectedOption,
        subjective_input: input.subjectiveInput?.trim() || null,
        is_correct: input.isCorrect,
        confidence: input.confidence,
        diagnosis,
        active_ms: safeActiveMs,
        first_pick_ms: input.firstPickMs !== null ? Math.max(0, Math.floor(input.firstPickMs)) : null,
        selection_changes: safeChanges,
        selection_trace: (input.selectionTrace ?? []).slice(0, 30),
        eliminated_options: input.eliminatedOptions ?? [],
        option_marks: input.optionMarks ?? {},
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
          eliminated_options: input.eliminatedOptions ?? [],
          sticky_note: trimmedNote || null,
          svg_strokes: trimmedStrokes,
          updated_at: nowIso,
        },
        { onConflict: "user_id,question_id" }
      );

    // 3. 기존 study_question_logs & study_option_logs 호환 동기화 (/study/ox · /study/stats 자동 연동)
    const ownerKey = makeUserOwnerKey(user.id);
    const derivedQMark: MarkStatus =
      diagnosis === "REAL_SKILL" || diagnosis === "SLOW_CORRECT"
        ? "O"
        : diagnosis === "DISGUISED_CORRECT"
          ? "STAR"
          : "X";

    await supabaseAdmin
      .schema("vertical_housing")
      .from("study_question_logs")
      .upsert(
        {
          client_key: ownerKey,
          user_id: user.id,
          set_key: `DESK::${input.mode}`,
          question_id: input.questionId,
          selected_option: input.selectedOption,
          subjective_input: input.subjectiveInput?.trim() || null,
          is_correct: input.isCorrect,
          question_mark: derivedQMark,
          box_marks: {},
          updated_at: nowIso,
        },
        { onConflict: "client_key,question_id" }
      );

    const optRowsToUpsert: Array<{
      client_key: string;
      user_id: string;
      question_id: string;
      option_id: string;
      mark_status: MarkStatus;
      mastered_by_ox: boolean;
      updated_at: string;
    }> = [];

    const addedOptIds = new Set<string>();
    for (const [optId, mark] of Object.entries(input.optionMarks ?? {})) {
      if (!UUID_RE.test(optId)) continue;
      addedOptIds.add(optId);
      optRowsToUpsert.push({
        client_key: ownerKey,
        user_id: user.id,
        question_id: input.questionId,
        option_id: optId,
        mark_status: mark,
        mastered_by_ox: false,
        updated_at: nowIso,
      });
    }

    if (diagnosis === "DISGUISED_CORRECT" || !input.isCorrect) {
      const targetOptNums = new Set<number>([
        ...input.correctOptions,
        ...(input.selectedOption ? [input.selectedOption] : []),
      ]);
      for (const num of targetOptNums) {
        const optId = input.optionIdsByNumber[num];
        if (optId && UUID_RE.test(optId) && !addedOptIds.has(optId)) {
          addedOptIds.add(optId);
          optRowsToUpsert.push({
            client_key: ownerKey,
            user_id: user.id,
            question_id: input.questionId,
            option_id: optId,
            mark_status: "STAR",
            mastered_by_ox: false,
            updated_at: nowIso,
          });
        }
      }
    }

    if (optRowsToUpsert.length > 0) {
      await supabaseAdmin
        .schema("vertical_housing")
        .from("study_option_logs")
        .upsert(optRowsToUpsert, { onConflict: "client_key,option_id" });
    }

    // 4. 성실 풀이 검증(최소 3초 이상 또는 주관식) + 정답 시 코어 경제 엔진 PMP 지급 (일일 300 Cap)
    let grantedPmp = 0;
    let newBalance: number | undefined;
    const isSincere = safeActiveMs >= 3000 || input.questionType === "SUBJECTIVE";

    if (input.isCorrect && isSincere) {
      try {
        await ensurePosmulUserLinked(user);
        const { data: rpcResult } = await supabaseAdmin
          .schema("economy")
          .rpc("grant_vertical_pmp_capped", {
            p_user_id: user.id,
            p_requested_pmp: DESK_SOLVE_PMP,
            p_daily_cap: VERTICAL_DAILY_MAX_PMP,
            p_tx_type: "VERTICAL_HOUSING_STUDY",
            p_description: `태블릿 스터디 데스크 성실 풀이 (${diagnosis})`,
            p_metadata: { source: "housing-pro-desk", diagnosis, active_ms: safeActiveMs },
          });
        const row = Array.isArray(rpcResult) ? rpcResult[0] : rpcResult;
        grantedPmp = Number(row?.granted_pmp ?? 0);
        if (row?.new_pmp_balance !== undefined) {
          newBalance = Number(row.new_pmp_balance);
        }
      } catch {
        // 원장 오류는 학습 저장을 막지 않음
      }

      void recordLoungeActivityForUser({
        userId: user.id,
        activityType: "OX_GRADUATED",
        count: 1,
        summaryText: "태블릿 스터디 데스크 2차 기출 1문항 정복",
      }).catch(() => {});
    }

    return {
      success: true,
      authenticated: true,
      attemptNo,
      diagnosis,
      grantedPmp,
      newBalance,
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
        eliminatedOptions: input.eliminatedOptions ?? [],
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
      error: err instanceof Error ? err.message : "풀이 기록 저장 실패",
    };
  }
}

/**
 * 문항 흔적(어절 형광펜 · 포스트잇 메모 · 취소선 · SVG 낙서)만 단독 저장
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
