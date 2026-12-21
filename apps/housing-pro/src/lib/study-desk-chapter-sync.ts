import { supabaseAdmin } from "@/lib/supabase";
import { recordLoungeActivityForUser } from "@/lib/lounge-server";
import type {
  ChapterProgressSnapshot,
  DeskDiagnosis,
} from "@/domain/desk/desk-types";
import {
  computeNextChapterReviewIso,
  evaluateChapterStatus,
} from "@/domain/desk/chapter-roadmap-policy";
import { clampReviewMs, clampSolveMs } from "@/domain/desk/study-time-policy";

/**
 * 사용자의 전체 누적 집중 초(study_user_profiles.total_focus_seconds)에
 * 검증된 유효 학습시간(회당 최대 600초 상한)을 안전하게 누적합니다.
 */
export async function incrementUserTotalFocusSeconds(
  userId: string,
  rawAddSeconds: number
): Promise<void> {
  const safeAdd = Math.max(0, Math.min(600, Math.floor(rawAddSeconds)));
  if (safeAdd <= 0) return;
  try {
    const { data } = await supabaseAdmin
      .schema("vertical_housing")
      .from("study_user_profiles")
      .select("total_focus_seconds")
      .eq("user_id", userId)
      .maybeSingle();
    if (!data) return;
    const nextSec = Number(data.total_focus_seconds ?? 0) + safeAdd;
    await supabaseAdmin
      .schema("vertical_housing")
      .from("study_user_profiles")
      .update({ total_focus_seconds: nextSec, updated_at: new Date().toISOString() })
      .eq("user_id", userId);
  } catch {
    // 프로필 시간 누적 실패가 학습 저장을 막지 않음
  }
}

/**
 * 문항 1건 제출 직후 해당 단원(detail_code)의 전체 진도·순수 실력·회독 완료 여부를 집계해
 * vertical_housing.study_chapter_progress에 영구 기록합니다.
 */
export async function syncChapterProgressAfterAttempt(params: {
  userId: string;
  questionId: string;
  nowIso: string;
}): Promise<ChapterProgressSnapshot | null> {
  const { userId, questionId, nowIso } = params;

  const { data: qMeta } = await supabaseAdmin
    .schema("vertical_housing")
    .from("exam_questions")
    .select("detail_code, chapter_code, exam_stage, subject")
    .eq("id", questionId)
    .maybeSingle();

  const detailCode = qMeta?.detail_code || qMeta?.chapter_code;
  if (!detailCode || !qMeta) return null;

  // 같은 단원의 전체 유효 문항 목록 조회
  const { data: chQuestions } = await supabaseAdmin
    .schema("vertical_housing")
    .from("exam_questions")
    .select("id, question_type")
    .eq("exam_stage", qMeta.exam_stage)
    .eq("detail_code", detailCode)
    .neq("law_status", "DEPRECATED");

  const qList = (chQuestions ?? []) as Array<{
    id: string;
    question_type: "OBJECTIVE" | "SUBJECTIVE";
  }>;
  if (qList.length === 0) return null;

  const qIds = qList.map((q) => q.id);
  const qTypeById = new Map(qList.map((q) => [q.id, q.question_type]));

  // 유저의 해당 단원 누적 시도 및 기존 단원 진도 병렬 조회
  const [{ data: evRows }, { data: prevRow }] = await Promise.all([
    supabaseAdmin
      .schema("vertical_housing")
      .from("study_attempt_events")
      .select("question_id, is_correct, diagnosis, active_ms, review_ms, created_at")
      .eq("user_id", userId)
      .in("question_id", qIds)
      .order("created_at", { ascending: false })
      .limit(1000),
    supabaseAdmin
      .schema("vertical_housing")
      .from("study_chapter_progress")
      .select("completed_rounds, solved_count, first_started_at, last_completed_at, next_review_at")
      .eq("user_id", userId)
      .eq("detail_code", detailCode)
      .maybeSingle(),
  ]);

  const latestByQ = new Map<
    string,
    { is_correct: boolean; diagnosis: DeskDiagnosis; created_at: string }
  >();
  const postCompleteSolved = new Set<string>();
  const prevLastCompletedMs = prevRow?.last_completed_at
    ? new Date(prevRow.last_completed_at as string).getTime()
    : 0;
  let totalSolveMs = 0;
  let totalReviewMs = 0;

  for (const ev of (evRows ?? []) as Array<{
    question_id: string;
    is_correct: boolean;
    diagnosis: DeskDiagnosis;
    active_ms: number;
    review_ms: number;
    created_at: string;
  }>) {
    totalSolveMs += clampSolveMs(ev.active_ms ?? 0).ms;
    totalReviewMs += clampReviewMs(ev.review_ms ?? 0).ms;
    if (!latestByQ.has(ev.question_id)) {
      latestByQ.set(ev.question_id, ev);
    }
    if (prevLastCompletedMs > 0 && new Date(ev.created_at).getTime() > prevLastCompletedMs) {
      postCompleteSolved.add(ev.question_id);
    }
  }

  const totalQuestions = qList.length;
  const solvedCount = latestByQ.size;
  let realSkillCount = 0;
  let weakCount = 0;
  let rawCorrect = 0;
  let adjustedCredit = 0;

  for (const [qId, ev] of latestByQ.entries()) {
    if (ev.is_correct) rawCorrect += 1;
    if (ev.diagnosis === "REAL_SKILL") {
      realSkillCount += 1;
      adjustedCredit += 1;
    } else if (ev.diagnosis === "SLOW_CORRECT") {
      weakCount += 1;
      adjustedCredit += 0.85;
    } else if (ev.diagnosis === "DISGUISED_CORRECT") {
      weakCount += 1;
      adjustedCredit += qTypeById.get(qId) === "SUBJECTIVE" ? 0.5 : 0.25;
    } else {
      weakCount += 1;
    }
  }

  const rawAccuracyPct = solvedCount > 0 ? Math.round((rawCorrect / solvedCount) * 100) : null;
  const trueSkillScore = solvedCount > 0 ? Math.round((adjustedCredit / solvedCount) * 100) : null;

  const prevRounds = Number(prevRow?.completed_rounds ?? 0);
  const prevSolved = Number(prevRow?.solved_count ?? 0);
  const hitFirstCompletion = prevRounds === 0 && solvedCount >= totalQuestions && prevSolved < totalQuestions;
  const hitNextRoundCompletion = prevRounds >= 1 && postCompleteSolved.size >= totalQuestions;
  const justCompletedRound = hitFirstCompletion || hitNextRoundCompletion;

  const completedRounds = justCompletedRound
    ? prevRounds + 1
    : prevRounds === 0 && solvedCount >= totalQuestions
      ? 1
      : prevRounds;

  const status = evaluateChapterStatus({
    solvedCount,
    totalQuestions,
    trueSkillScore,
    weakCount,
    completedRounds,
  });

  const lastCompletedAt = justCompletedRound
    ? nowIso
    : ((prevRow?.last_completed_at as string | null) ?? (completedRounds >= 1 ? nowIso : null));
  const nextReviewAt = justCompletedRound
    ? computeNextChapterReviewIso(completedRounds)
    : ((prevRow?.next_review_at as string | null) ??
      (completedRounds >= 1 ? computeNextChapterReviewIso(completedRounds) : null));

  await supabaseAdmin
    .schema("vertical_housing")
    .from("study_chapter_progress")
    .upsert(
      {
        user_id: userId,
        detail_code: detailCode,
        exam_stage: qMeta.exam_stage,
        subject: qMeta.subject,
        status,
        completed_rounds: completedRounds,
        solved_count: solvedCount,
        total_questions: totalQuestions,
        real_skill_count: realSkillCount,
        weak_count: weakCount,
        raw_accuracy_pct: rawAccuracyPct,
        true_skill_score: trueSkillScore,
        total_solve_ms: totalSolveMs,
        total_review_ms: totalReviewMs,
        first_started_at: (prevRow?.first_started_at as string | null) ?? nowIso,
        last_studied_at: nowIso,
        last_completed_at: lastCompletedAt,
        next_review_at: nextReviewAt,
        updated_at: nowIso,
      },
      { onConflict: "user_id,detail_code" }
    );

  if (justCompletedRound) {
    void recordLoungeActivityForUser({
      userId,
      activityType: "ROUND_DONE",
      count: 1,
      summaryText: `${qMeta.subject} 단원 ${completedRounds}회독 완료`,
    }).catch(() => {});
  }

  const currentRoundSolvedCount = justCompletedRound
    ? 0
    : completedRounds === 0
      ? solvedCount
      : postCompleteSolved.size;

  return {
    detailCode,
    status,
    completedRounds,
    solvedCount,
    currentRoundSolvedCount,
    totalQuestions,
    realSkillCount,
    weakCount,
    rawAccuracyPct,
    trueSkillScore,
    totalSolveMs,
    totalReviewMs,
    lastStudiedAt: nowIso,
    nextReviewAt,
    justCompletedRound,
  };
}
