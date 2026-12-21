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
 * 69단원(2차 30단원) 적응형 문제 배급 엔진 (Pass Autopilot)
 * - AUTOPILOT: 60% 진도 전진 + 30% 취약·위장정답·망각곡선 보완 + 10% 고빈출(S/A) 핀셋
 * - WEAK_DRILL: 위험한 착각 -> 위장정답 -> 오답 -> 시간초과 -> 망각도래 순 집중 공략
 * - SUBJECTIVE: 2차 주관식(16문항×회차)만 추출해 취약 -> 미풀이 진도 순 출제
 * - CHAPTER: 선택한 단원의 미풀이/취약 문항을 연도·번호 순 출제
 */
export function planDeskQueue(params: {
  catalog: AutopilotCatalogItem[];
  latestByQuestion: Map<string, LatestAttemptSnapshot>;
  mode: DeskMode;
  batchSize: number;
  nowMs?: number;
  excludeIds?: Set<string>;
}): PlannedDeskEntry[] {
  const {
    catalog,
    latestByQuestion,
    mode,
    batchSize,
    nowMs = Date.now(),
    excludeIds = new Set<string>(),
  } = params;

  const limit = Math.max(1, Math.min(30, batchSize));
  const eligible = catalog.filter((item) => {
    if (excludeIds.has(item.id)) return false;
    if (mode === "SUBJECTIVE" && item.questionType !== "SUBJECTIVE") return false;
    return true;
  });

  if (eligible.length === 0) return [];

  // 공식 커리큘럼 순서 정렬 (단원 globalOrder -> 최신 기출 연도 -> 문항 번호)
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
      // 오래 전에 틀린 문항을 먼저 불러와 간격 반복 효과 극대화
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

  if (mode === "WEAK_DRILL") {
    for (const w of weakPool) {
      pushUnique(w.item.id, diagnosisToReasonTag(w.snap.diagnosis));
    }
    for (const f of forgettingPool) {
      pushUnique(f.item.id, "망각곡선 복습");
    }
    for (const u of highFreqUnmastered) {
      pushUnique(u.id, "고빈출 핀셋");
    }
    return picked;
  }

  if (mode === "SUBJECTIVE") {
    for (const w of weakPool) {
      pushUnique(w.item.id, diagnosisToReasonTag(w.snap.diagnosis));
    }
    for (const u of unseenPool) {
      pushUnique(u.id, "2차 주관식 집중");
    }
    for (const item of ordered) {
      pushUnique(item.id, "2차 주관식 집중");
    }
    return picked;
  }

  if (mode === "CHAPTER") {
    for (const w of weakPool) {
      pushUnique(w.item.id, diagnosisToReasonTag(w.snap.diagnosis));
    }
    for (const u of unseenPool) {
      pushUnique(u.id, "단원 진도");
    }
    for (const item of ordered) {
      pushUnique(item.id, "단원 진도");
    }
    return picked;
  }

  // AUTOPILOT (기본 60% 진도 + 30% 취약·위장정답·망각곡선 + 10% 고빈출 핀셋 — 교차 배치!)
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

  const progressQueue: PlannedDeskEntry[] = [];
  for (const u of unseenPool) {
    if (progressQueue.length >= targetProgress) break;
    progressQueue.push({ questionId: u.id, reasonTag: "단원 진도" });
  }

  const pinsetQueue: PlannedDeskEntry[] = [];
  for (const h of highFreqUnmastered) {
    if (pinsetQueue.length >= targetPinset) break;
    if (
      weakQueue.some((e) => e.questionId === h.id) ||
      progressQueue.some((e) => e.questionId === h.id)
    ) {
      continue;
    }
    pinsetQueue.push({ questionId: h.id, reasonTag: "고빈출 핀셋" });
  }

  // 진도 2문항마다 보완/핀셋 1문항을 자연스럽게 인터리빙 (지루함 방지 + 간격 반복)
  let pIdx = 0;
  let wIdx = 0;
  let sIdx = 0;
  while (picked.length < limit) {
    let addedAny = false;
    for (let k = 0; k < 2 && pIdx < progressQueue.length; k += 1) {
      if (pushUnique(progressQueue[pIdx].questionId, progressQueue[pIdx].reasonTag)) {
        addedAny = true;
      }
      pIdx += 1;
    }
    if (wIdx < weakQueue.length) {
      if (pushUnique(weakQueue[wIdx].questionId, weakQueue[wIdx].reasonTag)) {
        addedAny = true;
      }
      wIdx += 1;
    } else if (sIdx < pinsetQueue.length) {
      if (pushUnique(pinsetQueue[sIdx].questionId, pinsetQueue[sIdx].reasonTag)) {
        addedAny = true;
      }
      sIdx += 1;
    }
    if (!addedAny) break;
  }

  // 남은 슬롯 채우기 (취약 -> 미풀이 -> 망각도래 -> 전체 순환)
  for (const w of weakPool) {
    pushUnique(w.item.id, diagnosisToReasonTag(w.snap.diagnosis));
  }
  for (const u of unseenPool) {
    pushUnique(u.id, "단원 진도");
  }
  for (const f of forgettingPool) {
    pushUnique(f.item.id, "망각곡선 복습");
  }
  for (const item of ordered) {
    pushUnique(item.id, "단원 진도");
  }

  return picked;
}
