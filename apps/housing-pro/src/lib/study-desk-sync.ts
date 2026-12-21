import type { User } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/lib/supabase";
import { ensurePosmulUserLinked, makeUserOwnerKey } from "@/lib/auth-provision";
import { recordLoungeActivityForUser } from "@/lib/lounge-server";
import type { MarkStatus } from "@/app/actions/exam-study.actions";
import type { DeskDiagnosis, DeskMode } from "@/domain/desk/desk-types";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VERTICAL_DAILY_MAX_PMP = 300;
const DESK_SOLVE_PMP = 5;

/**
 * 데스크 제출 결과를 기존 study_question_logs · study_option_logs(/study/ox 연동)와
 * 코어 경제 엔진(일일 300 PMP 상한) · 페이스메이커 라운지에 동기화합니다.
 */
export async function syncDeskAttemptSideEffects(params: {
  user: User;
  questionId: string;
  questionType: "OBJECTIVE" | "SUBJECTIVE";
  mode: DeskMode;
  selectedOption: number | null;
  subjectiveInput: string | null;
  isCorrect: boolean;
  diagnosis: DeskDiagnosis;
  safeActiveMs: number;
  effectiveOptionMarks: Record<string, MarkStatus>;
  correctOptions: number[];
  optionIdsByNumber: Record<number, string>;
  nowIso: string;
}): Promise<{ grantedPmp: number; newBalance?: number }> {
  const {
    user,
    questionId,
    questionType,
    mode,
    selectedOption,
    subjectiveInput,
    isCorrect,
    diagnosis,
    safeActiveMs,
    effectiveOptionMarks,
    correctOptions,
    optionIdsByNumber,
    nowIso,
  } = params;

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
        set_key: `DESK::${mode}`,
        question_id: questionId,
        selected_option: selectedOption,
        subjective_input: subjectiveInput?.trim() || null,
        is_correct: isCorrect,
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
  for (const [optId, mark] of Object.entries(effectiveOptionMarks)) {
    if (!UUID_RE.test(optId)) continue;
    addedOptIds.add(optId);
    optRowsToUpsert.push({
      client_key: ownerKey,
      user_id: user.id,
      question_id: questionId,
      option_id: optId,
      mark_status: mark,
      mastered_by_ox: false,
      updated_at: nowIso,
    });
  }

  // 위장정답 또는 오답이면 정답/선택 선지를 자동으로 ★ 약점 수집해 /study/ox와 연결
  if (diagnosis === "DISGUISED_CORRECT" || !isCorrect) {
    const targetOptNums = new Set<number>([
      ...correctOptions,
      ...(selectedOption ? [selectedOption] : []),
    ]);
    for (const num of targetOptNums) {
      const optId = optionIdsByNumber[num];
      if (optId && UUID_RE.test(optId) && !addedOptIds.has(optId)) {
        addedOptIds.add(optId);
        optRowsToUpsert.push({
          client_key: ownerKey,
          user_id: user.id,
          question_id: questionId,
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

  let grantedPmp = 0;
  let newBalance: number | undefined;
  const isSincere = safeActiveMs >= 3000 || questionType === "SUBJECTIVE";

  if (isCorrect && isSincere) {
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

  return { grantedPmp, newBalance };
}
