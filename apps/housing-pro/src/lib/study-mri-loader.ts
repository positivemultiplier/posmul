import { supabaseAdmin } from "@/lib/supabase";
import { getCachedExamQuestionCatalog } from "@/lib/exam-public-cache";
import { CURRICULUM_ORDER_MAP } from "@/data/study-textbooks";
import type {
  DeskChapterOption,
  DeskConfidence,
  DeskDiagnosis,
  DeskStageFilter,
} from "@/domain/desk/desk-types";
import { evaluateChapterStatus } from "@/domain/desk/chapter-roadmap-policy";
import { clampReviewMs, clampSolveMs } from "@/domain/desk/study-time-policy";
import {
  buildDeskMriReport,
  type DeskMriReport,
  type MriEventInput,
  type MriOptionMeta,
} from "@/domain/stats/desk-mri-policy";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface RawEventRow {
  id: string;
  question_id: string;
  attempt_no: number;
  is_correct: boolean;
  confidence: DeskConfidence;
  diagnosis: DeskDiagnosis;
  active_ms: number;
  review_ms: number | null;
  selection_changes: number;
  option_marks: Record<string, unknown> | null;
  created_at: string;
}

interface RawChapterProgRow {
  detail_code: string;
  completed_rounds: number;
  total_solve_ms: number | null;
  total_review_ms: number | null;
  last_studied_at: string | null;
  last_completed_at: string | null;
  next_review_at: string | null;
}

interface RawQuestionMetaRow {
  id: string;
  question_type: "OBJECTIVE" | "SUBJECTIVE";
  question_number: number;
  question_text: string;
  chapter_title: string | null;
}

/**
 * 사용자의 태블릿 스터디 데스크 누적 이벤트 + 단원 진도 + 오판 선지를 집계해
 * 「내 학습 MRI」 6대 시각화 리포트를 생성합니다.
 */
export async function loadDeskMriFromDb(params: {
  userId: string | null;
  stage: DeskStageFilter;
}): Promise<DeskMriReport> {
  const { userId, stage } = params;
  const catalogRows = await getCachedExamQuestionCatalog();
  const stageRows = catalogRows.filter((row) =>
    stage === "ALL" ? true : row.exam_stage === stage
  );
  const stageIdSet = new Set(stageRows.map((r) => r.id));

  // 1. 카탈로그 문항 메타(객/주관식, 문항번호) 조회
  const metaById = new Map<string, { question_type: "OBJECTIVE" | "SUBJECTIVE"; question_number: number; question_text: string; chapter_title: string | null }>();
  const stageIds = stageRows.map((r) => r.id);
  for (let i = 0; i < stageIds.length; i += 400) {
    const chunk = stageIds.slice(i, i + 400);
    const { data } = await supabaseAdmin
      .schema("vertical_housing")
      .from("exam_questions")
      .select("id, question_type, question_number, question_text, chapter_title")
      .in("id", chunk);
    for (const row of (data ?? []) as RawQuestionMetaRow[]) {
      metaById.set(row.id, row);
    }
  }

  // 2. 로그인 유저 이벤트 + 단원 진도 병렬 조회
  let rawEvents: RawEventRow[] = [];
  const savedChapterProg = new Map<string, RawChapterProgRow>();

  if (userId) {
    const [{ data: evRows }, { data: chRows }] = await Promise.all([
      supabaseAdmin
        .schema("vertical_housing")
        .from("study_attempt_events")
        .select("id, question_id, attempt_no, is_correct, confidence, diagnosis, active_ms, review_ms, selection_changes, option_marks, created_at")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(1500),
      supabaseAdmin
        .schema("vertical_housing")
        .from("study_chapter_progress")
        .select("detail_code, completed_rounds, total_solve_ms, total_review_ms, last_studied_at, last_completed_at, next_review_at")
        .eq("user_id", userId),
    ]);
    rawEvents = ((evRows ?? []) as RawEventRow[]).filter((ev) => stageIdSet.has(ev.question_id));
    for (const row of (chRows ?? []) as RawChapterProgRow[]) {
      savedChapterProg.set(row.detail_code, row);
    }
  }

  // 3. 오판(ILLUSION) 선지 텍스트 최대 24개 조회
  const trapOptionIds = new Set<string>();
  for (const ev of rawEvents) {
    if (!ev.option_marks || trapOptionIds.size >= 24) continue;
    for (const [optId, raw] of Object.entries(ev.option_marks)) {
      if (trapOptionIds.size >= 24) break;
      if (!UUID_RE.test(optId) || !raw || typeof raw !== "object") continue;
      if ((raw as { outcome?: string }).outcome === "ILLUSION") {
        trapOptionIds.add(optId);
      }
    }
  }

  const optionLookup = new Map<string, MriOptionMeta>();
  if (trapOptionIds.size > 0) {
    const { data: optRows } = await supabaseAdmin
      .schema("vertical_housing")
      .from("exam_options")
      .select("id, question_id, option_text, is_correct")
      .in("id", Array.from(trapOptionIds));
    for (const o of (optRows ?? []) as Array<{ id: string; question_id: string; option_text: string; is_correct: boolean }>) {
      optionLookup.set(o.id, {
        optionText: o.option_text,
        isCorrect: o.is_correct,
        questionId: o.question_id,
      });
    }
  }

  // 4. 문항별 최신 스냅샷·시간 집계 + 단원별 진도 집계
  const latestByQ = new Map<string, { isCorrect: boolean; diagnosis: DeskDiagnosis; createdAtMs: number }>();
  const timeByQ = new Map<string, { solveMs: number; reviewMs: number }>();
  for (const ev of rawEvents) {
    const t = timeByQ.get(ev.question_id) ?? { solveMs: 0, reviewMs: 0 };
    t.solveMs += clampSolveMs(ev.active_ms ?? 0).ms;
    t.reviewMs += clampReviewMs(ev.review_ms ?? 0).ms;
    timeByQ.set(ev.question_id, t);
    if (!latestByQ.has(ev.question_id)) {
      latestByQ.set(ev.question_id, {
        isCorrect: ev.is_correct,
        diagnosis: ev.diagnosis,
        createdAtMs: new Date(ev.created_at).getTime(),
      });
    }
  }

  interface ChapterAcc {
    detailCode: string; subject: string; subjectShort: string; title: string; globalOrder: number;
    totalQuestions: number; objectiveCount: number; subjectiveCount: number;
    solvedCount: number; postCompleteSolved: number; realSkillCount: number; weakCount: number;
    rawCorrect: number; adjustedCredit: number; solveMs: number; reviewMs: number; latestAttemptMs: number;
  }

  const chapterAccMap = new Map<string, ChapterAcc>();
  const catalogById = new Map(stageRows.map((r) => [r.id, r]));

  for (const row of stageRows) {
    const code = row.detail_code || row.chapter_code || "ETC";
    const orderMeta = CURRICULUM_ORDER_MAP[code];
    const meta = metaById.get(row.id);
    const qType = meta?.question_type ?? "OBJECTIVE";
    let acc = chapterAccMap.get(code);
    if (!acc) {
      acc = {
        detailCode: code,
        subject: row.subject,
        subjectShort: orderMeta?.subjectShort || row.subject.slice(0, 4),
        title: orderMeta?.title || row.detail_title || row.chapter_title || code,
        globalOrder: orderMeta?.globalOrder ?? 999,
        totalQuestions: 0, objectiveCount: 0, subjectiveCount: 0,
        solvedCount: 0, postCompleteSolved: 0, realSkillCount: 0, weakCount: 0,
        rawCorrect: 0, adjustedCredit: 0, solveMs: 0, reviewMs: 0, latestAttemptMs: 0,
      };
      chapterAccMap.set(code, acc);
    }

    acc.totalQuestions += 1;
    if (qType === "SUBJECTIVE") acc.subjectiveCount += 1;
    else acc.objectiveCount += 1;

    const qTime = timeByQ.get(row.id);
    if (qTime) { acc.solveMs += qTime.solveMs; acc.reviewMs += qTime.reviewMs; }

    const snap = latestByQ.get(row.id);
    if (snap) {
      acc.solvedCount += 1;
      const savedCh = savedChapterProg.get(code);
      const lastCompMs = savedCh?.last_completed_at ? new Date(savedCh.last_completed_at).getTime() : 0;
      if (lastCompMs > 0 && snap.createdAtMs > lastCompMs) acc.postCompleteSolved += 1;
      if (snap.createdAtMs > acc.latestAttemptMs) acc.latestAttemptMs = snap.createdAtMs;
      if (snap.isCorrect) acc.rawCorrect += 1;
      if (snap.diagnosis === "REAL_SKILL") { acc.realSkillCount += 1; acc.adjustedCredit += 1; }
      else if (snap.diagnosis === "SLOW_CORRECT") { acc.weakCount += 1; acc.adjustedCredit += 0.85; }
      else if (snap.diagnosis === "DISGUISED_CORRECT") { acc.weakCount += 1; acc.adjustedCredit += qType === "SUBJECTIVE" ? 0.5 : 0.25; }
      else { acc.weakCount += 1; }
    }
  }

  const chapters: DeskChapterOption[] = Array.from(chapterAccMap.values())
    .sort((a, b) => a.globalOrder - b.globalOrder)
    .map((acc) => {
      const saved = savedChapterProg.get(acc.detailCode);
      const completedRounds = Math.max(
        saved?.completed_rounds ?? 0,
        acc.totalQuestions > 0 && acc.solvedCount >= acc.totalQuestions ? 1 : 0
      );
      const rawAccuracyPct = acc.solvedCount > 0 ? Math.round((acc.rawCorrect / acc.solvedCount) * 100) : null;
      const trueSkillScore = acc.solvedCount > 0 ? Math.round((acc.adjustedCredit / acc.solvedCount) * 100) : null;
      const status = evaluateChapterStatus({
        solvedCount: acc.solvedCount, totalQuestions: acc.totalQuestions,
        trueSkillScore, weakCount: acc.weakCount, completedRounds,
      });
      const currentRoundSolvedCount =
        completedRounds === 0 ? acc.solvedCount : acc.postCompleteSolved >= acc.totalQuestions ? 0 : acc.postCompleteSolved;

      return {
        detailCode: acc.detailCode, subject: acc.subject, subjectShort: acc.subjectShort,
        title: acc.title, globalOrder: acc.globalOrder, totalQuestions: acc.totalQuestions,
        objectiveCount: acc.objectiveCount, subjectiveCount: acc.subjectiveCount,
        solvedCount: acc.solvedCount, currentRoundSolvedCount, realSkillCount: acc.realSkillCount,
        weakCount: acc.weakCount, rawAccuracyPct, trueSkillScore, completedRounds, status,
        totalSolveMs: Math.max(Number(saved?.total_solve_ms ?? 0), acc.solveMs),
        totalReviewMs: Math.max(Number(saved?.total_review_ms ?? 0), acc.reviewMs),
        lastStudiedAt: saved?.last_studied_at ?? (acc.latestAttemptMs > 0 ? new Date(acc.latestAttemptMs).toISOString() : null),
        nextReviewAt: saved?.next_review_at ?? null,
      };
    });

  const mriEvents: MriEventInput[] = rawEvents.map((ev) => {
    const cat = catalogById.get(ev.question_id);
    const meta = metaById.get(ev.question_id);
    const code = cat?.detail_code || cat?.chapter_code || null;
    const orderMeta = code ? CURRICULUM_ORDER_MAP[code] : undefined;
    return {
      id: ev.id,
      questionId: ev.question_id,
      detailCode: code,
      subject: cat?.subject ?? "주택관리관계법규",
      chapterTitle: orderMeta?.title || meta?.chapter_title || cat?.chapter_title || code || "기타 단원",
      examYear: cat?.exam_year ?? 2025,
      examRound: cat?.exam_round ?? 28,
      questionNumber: meta?.question_number ?? 0,
      questionType: meta?.question_type ?? "OBJECTIVE",
      questionText: meta?.question_text ?? "",
      attemptNo: ev.attempt_no,
      isCorrect: ev.is_correct,
      confidence: ev.confidence,
      diagnosis: ev.diagnosis,
      activeMs: ev.active_ms ?? 0,
      reviewMs: ev.review_ms ?? 0,
      selectionChanges: ev.selection_changes ?? 0,
      optionMarks: ev.option_marks,
      createdAt: ev.created_at,
    };
  });

  return buildDeskMriReport({
    isAuthenticated: Boolean(userId),
    stage,
    totalCatalogCount: stageRows.length,
    events: mriEvents,
    chapters,
    optionLookup,
  });
}
