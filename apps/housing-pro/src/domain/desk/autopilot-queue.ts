import type { DeskDiagnosis, DeskMode, DeskReasonTag } from "./desk-types";

export interface AutopilotCatalogItem {
  id: string;
  examStage: string;
  subject: string;
  detailCode: string | null;
  importanceTier: string | null;
  questionType: "OBJECTIVE" | "SUBJECTIVE";
  examYear: number;
  questionNumber: number;
  globalOrder: number;
}

export interface LatestAttemptSnapshot {
  questionId: string;
  attemptNo: number;
  diagnosis: DeskDiagnosis;
  isCorrect: boolean;
  createdAtMs: number;
}

export interface PlannedDeskEntry {
  questionId: string;
  reasonTag: DeskReasonTag;
}

const DAY_MS = 24 * 60 * 60 * 1000;

function getForgettingDueMs(attemptNo: number): number {
  if (attemptNo <= 1) return 1 * DAY_MS;
  if (attemptNo === 2) return 3 * DAY_MS;
  if (attemptNo === 3) return 7 * DAY_MS;
  return 14 * DAY_MS;
}

function getWeakPriority(diagnosis: DeskDiagnosis): number {
  switch (diagnosis) {
    case "DANGEROUS_ILLUSION":
      return 0;
    case "DISGUISED_CORRECT":
      return 1;
    case "UNLEARNED":
      return 2;
    case "SLOW_CORRECT":
      return 3;
    default:
      return 9;
  }
}

function diagnosisToReasonTag(diagnosis: DeskDiagnosis): DeskReasonTag {
  switch (diagnosis) {
    case "DANGEROUS_ILLUSION":
      return "위험한 착각 교정";
    case "DISGUISED_CORRECT":
      return "위장정답 재소환";
    case "UNLEARNED":
      return "오답 보완";
    case "SLOW_CORRECT":
      return "시간단축 훈련";
    default:
      return "망각곡선 복습";
  }
}

/**
 * 3단계 합격 코스 적응형 배급 엔진:
 * - CHAPTER (1단계 단원별 정복): 미풀이 객관식 -> 미풀이 주관식 -> 단원 취약 -> 전체 순환 (onlyWeak 시 취약만)
 * - CUMULATIVE (2단계 누적 종합): 내가 배운 단원(learnedDetailCodes) 안에서만 취약·위장정답·망각곡선 종합 출제
 * - AUTOPILOT / WEAK_DRILL / SUBJECTIVE (3단계 전범위 파이널)
 */
export function planDeskQueue(params: {
  catalog: AutopilotCatalogItem[];
  latestByQuestion: Map<string, LatestAttemptSnapshot>;
  mode: DeskMode;
  batchSize: number;
  nowMs?: number;
  excludeIds?: Set<string>;
  onlyWeak?: boolean;
  learnedDetailCodes?: Set<string>;
  chapterRoundDoneIds?: Set<string>;
}): PlannedDeskEntry[] {
  const {
    catalog,
    latestByQuestion,
    mode,
    batchSize,
    nowMs = Date.now(),
    excludeIds = new Set<string>(),
    onlyWeak = false,
    learnedDetailCodes,
    chapterRoundDoneIds,
  } = params;

  const limit = Math.max(1, Math.min(50, batchSize));
  const eligible = catalog.filter((item) => {
    if (excludeIds.has(item.id)) return false;
    if (mode === "SUBJECTIVE" && item.questionType !== "SUBJECTIVE") return false;
    if (mode === "CUMULATIVE") {
      if (!learnedDetailCodes || learnedDetailCodes.size === 0) return false;
      if (!item.detailCode || !learnedDetailCodes.has(item.detailCode)) return false;
    }
    return true;
  });

  if (eligible.length === 0) return [];

  const ordered = [...eligible].sort((a, b) => {
    if (a.globalOrder !== b.globalOrder) return a.globalOrder - b.globalOrder;
    if (a.examYear !== b.examYear) return b.examYear - a.examYear;
    return a.questionNumber - b.questionNumber;
  });

  const weakPool: Array<{ item: AutopilotCatalogItem; snap: LatestAttemptSnapshot; score: number }> = [];
  const forgettingPool: Array<{ item: AutopilotCatalogItem; overdueMs: number }> = [];
  const unseenPool: AutopilotCatalogItem[] = [];
  const highFreqUnmastered: AutopilotCatalogItem[] = [];

  for (const item of ordered) {
    const snap = latestByQuestion.get(item.id);
    if (!snap) {
      unseenPool.push(item);
      if (item.importanceTier === "S" || item.importanceTier === "A") {
        highFreqUnmastered.push(item);
      }
      continue;
    }

    if (snap.diagnosis !== "REAL_SKILL") {
      const prio = getWeakPriority(snap.diagnosis);
      const ageHours = Math.min(720, Math.max(0, (nowMs - snap.createdAtMs) / 3_600_000));
      weakPool.push({ item, snap, score: prio * 1000 - ageHours });
      if (item.importanceTier === "S" || item.importanceTier === "A") {
        highFreqUnmastered.push(item);
      }
    } else {
      const dueMs = getForgettingDueMs(snap.attemptNo);
      const elapsed = nowMs - snap.createdAtMs;
      if (elapsed >= dueMs) {
        forgettingPool.push({ item, overdueMs: elapsed - dueMs });
      }
    }
  }

  weakPool.sort((a, b) => a.score - b.score);
  forgettingPool.sort((a, b) => b.overdueMs - a.overdueMs);

  const picked: PlannedDeskEntry[] = [];
  const used = new Set<string>();

  const pushUnique = (questionId: string, reasonTag: DeskReasonTag) => {
    if (used.has(questionId) || picked.length >= limit) return false;
    used.add(questionId);
    picked.push({ questionId, reasonTag });
    return true;
  };

  // 1단계: 단원 집중 정복 모드 (현재 회독에 아직 안 푼 문항만 객관식 -> 주관식 고정 순으로 출제)
  if (mode === "CHAPTER") {
    if (onlyWeak) {
      for (const w of weakPool) pushUnique(w.item.id, diagnosisToReasonTag(w.snap.diagnosis));
      for (const f of forgettingPool) pushUnique(f.item.id, "망각곡선 복습");
      return picked;
    }

    const roundDoneIds = chapterRoundDoneIds ?? new Set(latestByQuestion.keys());
    const remainingInRound = ordered.filter((item) => !roundDoneIds.has(item.id));
    if (remainingInRound.length > 0) {
      for (const u of remainingInRound) {
        if (u.questionType === "OBJECTIVE") pushUnique(u.id, "단원 진도");
      }
      for (const u of remainingInRound) {
        if (u.questionType === "SUBJECTIVE") pushUnique(u.id, "2차 주관식 집중");
      }
      return picked;
    }

    // 현재 회독을 모두 완료한 뒤 새 회독을 처음부터 시작하는 경우: 객관식 -> 주관식 순환
    for (const o of ordered) {
      if (o.questionType === "OBJECTIVE") pushUnique(o.id, "단원 진도");
    }
    for (const s of ordered) {
      if (s.questionType === "SUBJECTIVE") pushUnique(s.id, "2차 주관식 집중");
    }
    return picked;
  }

  // 2단계: 내가 배운 단원들 범위 안에서만 종합 훈련 (안 배운 단원 0건!)
  if (mode === "CUMULATIVE") {
    for (const w of weakPool) pushUnique(w.item.id, diagnosisToReasonTag(w.snap.diagnosis));
    for (const f of forgettingPool) pushUnique(f.item.id, "망각곡선 복습");
    for (const u of unseenPool) pushUnique(u.id, "누적 범위 종합");
    // 배운 단원들의 오래된 문항부터 재복습
    const byOldest = [...ordered].sort((a, b) => {
      const ta = latestByQuestion.get(a.id)?.createdAtMs ?? 0;
      const tb = latestByQuestion.get(b.id)?.createdAtMs ?? 0;
      return ta - tb;
    });
    for (const item of byOldest) pushUnique(item.id, "누적 범위 종합");
    return picked;
  }

  if (mode === "WEAK_DRILL") {
    for (const w of weakPool) pushUnique(w.item.id, diagnosisToReasonTag(w.snap.diagnosis));
    for (const f of forgettingPool) pushUnique(f.item.id, "망각곡선 복습");
    for (const u of highFreqUnmastered) pushUnique(u.id, "고빈출 핀셋");
    return picked;
  }

  if (mode === "SUBJECTIVE") {
    for (const w of weakPool) pushUnique(w.item.id, diagnosisToReasonTag(w.snap.diagnosis));
    for (const u of unseenPool) pushUnique(u.id, "2차 주관식 집중");
    for (const item of ordered) pushUnique(item.id, "2차 주관식 집중");
    return picked;
  }

  // 3단계 전범위 파이널 AUTOPILOT (60% 진도 + 30% 취약·망각 + 10% 고빈출 핀셋)
  const targetWeak = Math.round(limit * 0.3);
  const targetPinset = Math.max(1, Math.round(limit * 0.1));
  const targetProgress = Math.max(1, limit - targetWeak - targetPinset);

  const weakQueue: PlannedDeskEntry[] = [];
  for (const w of weakPool) {
    if (weakQueue.length >= targetWeak) break;
    weakQueue.push({ questionId: w.item.id, reasonTag: diagnosisToReasonTag(w.snap.diagnosis) });
  }
  for (const f of forgettingPool) {
    if (weakQueue.length >= targetWeak) break;
    weakQueue.push({ questionId: f.item.id, reasonTag: "망각곡선 복습" });
  }

  const progressQueue: PlannedDeskEntry[] = unseenPool
    .slice(0, targetProgress)
    .map((u) => ({ questionId: u.id, reasonTag: "단원 진도" }));

  const pinsetQueue: PlannedDeskEntry[] = [];
  for (const h of highFreqUnmastered) {
    if (pinsetQueue.length >= targetPinset) break;
    if (weakQueue.some((e) => e.questionId === h.id) || progressQueue.some((e) => e.questionId === h.id)) {
      continue;
    }
    pinsetQueue.push({ questionId: h.id, reasonTag: "고빈출 핀셋" });
  }

  let pIdx = 0;
  let wIdx = 0;
  let sIdx = 0;
  while (picked.length < limit) {
    let addedAny = false;
    for (let k = 0; k < 2 && pIdx < progressQueue.length; k += 1) {
      if (pushUnique(progressQueue[pIdx].questionId, progressQueue[pIdx].reasonTag)) addedAny = true;
      pIdx += 1;
    }
    if (wIdx < weakQueue.length) {
      if (pushUnique(weakQueue[wIdx].questionId, weakQueue[wIdx].reasonTag)) addedAny = true;
      wIdx += 1;
    } else if (sIdx < pinsetQueue.length) {
      if (pushUnique(pinsetQueue[sIdx].questionId, pinsetQueue[sIdx].reasonTag)) addedAny = true;
      sIdx += 1;
    }
    if (!addedAny) break;
  }

  for (const w of weakPool) pushUnique(w.item.id, diagnosisToReasonTag(w.snap.diagnosis));
  for (const u of unseenPool) pushUnique(u.id, "단원 진도");
  for (const f of forgettingPool) pushUnique(f.item.id, "망각곡선 복습");
  for (const item of ordered) pushUnique(item.id, "단원 진도");

  return picked;
}
