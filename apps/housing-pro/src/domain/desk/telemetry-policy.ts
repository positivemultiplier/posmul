import type {
  DeskConfidence,
  DeskDiagnosis,
  DeskTelemetrySummary,
  HighlightTone,
  OptionVerdict,
  OptionVerdictRecord,
  QuestionHighlightMap,
  VerdictAnalyticsSummary,
} from "./desk-types";
import { clampReviewMs, clampSolveMs, isValidPaceSampleMs } from "./study-time-policy";

export const DIAGNOSIS_META: Record<
  DeskDiagnosis,
  { label: string; shortLabel: string; description: string; tone: "success" | "warn" | "danger" | "brand" }
> = {
  REAL_SKILL: {
    label: "진짜 실력",
    shortLabel: "실력",
    description: "확실하게 알고 적정 시간 안에 맞혔습니다.",
    tone: "success",
  },
  SLOW_CORRECT: {
    label: "인출 지연",
    shortLabel: "지연",
    description: "맞혔지만 기준 시간을 초과해 실전 시간 압박 위험이 있습니다.",
    tone: "brand",
  },
  DISGUISED_CORRECT: {
    label: "위장 정답",
    shortLabel: "위장",
    description: "찍었거나 번복·△(세모)·선지 착각이 감지되었습니다. 오답처럼 재출제합니다.",
    tone: "warn",
  },
  DANGEROUS_ILLUSION: {
    label: "위험한 착각",
    shortLabel: "착각",
    description: "확신했지만 틀렸습니다. 시험장 감점 1순위로 최우선 교정합니다.",
    tone: "danger",
  },
  UNLEARNED: {
    label: "미학습 오답",
    shortLabel: "보완",
    description: "아직 개념이 자리 잡지 않은 문항입니다. 핵심 조문을 먼저 익힙니다.",
    tone: "danger",
  },
};

export interface OptionVerdictEvaluation {
  outcome: "EXACT" | "UNSURE" | "ILLUSION";
  /** 기존 /study/ox 약점 복습 DB와 호환되는 숙련도 마크 (O=잘암, STAR=△ 긴가민가, X=선지 착각) */
  masteryMark: "O" | "STAR" | "X";
  badgeText: string;
}

/**
 * 수험생이 풀이 중 선지에 체크한 O / △ / X와 실제 지문 정오(isCorrectStatement)를 1:1 대조합니다.
 */
export function evaluateOptionVerdict(
  verdict: OptionVerdict,
  isCorrectStatement: boolean
): OptionVerdictEvaluation {
  if (verdict === "TRIANGLE") {
    return {
      outcome: "UNSURE",
      masteryMark: "STAR",
      badgeText: `내 판정 △ · 실제 ${isCorrectStatement ? "O" : "X"} (긴가민가 → 자동 복습)`,
    };
  }
  const judgedTrue = verdict === "O";
  if (judgedTrue === isCorrectStatement) {
    return {
      outcome: "EXACT",
      masteryMark: "O",
      badgeText: isCorrectStatement ? "정확 판정 (O)" : "함정 간파 (X)",
    };
  }
  return {
    outcome: "ILLUSION",
    masteryMark: "X",
    badgeText: `선지 착각! 내 판정 ${verdict} ≠ 실제 ${isCorrectStatement ? "O" : "X"}`,
  };
}

/**
 * 문항 내 전체 선지 O·△·X 판정을 일괄 대조해 이벤트 저장용 맵·숙련도·위장정답 신호를 산출합니다.
 */
export function evaluateOptionVerdictsBatch(params: {
  optionVerdicts?: Record<string, OptionVerdict>;
  optionCorrectMap?: Record<string, boolean>;
}): {
  recordMap: Record<string, OptionVerdictRecord>;
  records: OptionVerdictRecord[];
  masteryByOptionId: Record<string, "O" | "STAR" | "X">;
  triangleCount: number;
  illusionOptionCount: number;
} {
  const { optionVerdicts = {}, optionCorrectMap = {} } = params;
  const recordMap: Record<string, OptionVerdictRecord> = {};
  const records: OptionVerdictRecord[] = [];
  const masteryByOptionId: Record<string, "O" | "STAR" | "X"> = {};
  let triangleCount = 0;
  let illusionOptionCount = 0;

  for (const [optId, verdict] of Object.entries(optionVerdicts)) {
    if (verdict !== "O" && verdict !== "TRIANGLE" && verdict !== "X") continue;
    const actual = optionCorrectMap[optId];
    if (typeof actual !== "boolean") continue;
    const evalRes = evaluateOptionVerdict(verdict, actual);
    const rec: OptionVerdictRecord = { v: verdict, actual, outcome: evalRes.outcome };
    recordMap[optId] = rec;
    records.push(rec);
    masteryByOptionId[optId] = evalRes.masteryMark;
    if (verdict === "TRIANGLE") triangleCount += 1;
    if (evalRes.outcome === "ILLUSION") illusionOptionCount += 1;
  }

  return { recordMap, records, masteryByOptionId, triangleCount, illusionOptionCount };
}

export interface DiagnoseAttemptInput {
  isCorrect: boolean;
  confidence: DeskConfidence;
  activeMs: number;
  selectionChanges: number;
  questionType: "OBJECTIVE" | "SUBJECTIVE";
  hadPriorRealSkill?: boolean;
  triangleCount?: number;
  illusionOptionCount?: number;
}

/**
 * 2차 실전 기준 적정 풀이시간: 객관식 75초, 주관식 90초
 * - 정답이라도 △ 2개 이상 또는 선지 착각 1개 이상이면 자동으로 위장정답 처리
 */
export function diagnoseAttempt(input: DiagnoseAttemptInput): DeskDiagnosis {
  const {
    isCorrect,
    confidence,
    activeMs,
    selectionChanges,
    questionType,
    hadPriorRealSkill = false,
    triangleCount = 0,
    illusionOptionCount = 0,
  } = input;

  if (!isCorrect) {
    return confidence === "SURE" ? "DANGEROUS_ILLUSION" : "UNLEARNED";
  }

  const fastGuessSuspected =
    questionType === "OBJECTIVE" && !hadPriorRealSkill && activeMs > 0 && activeMs < 3500;

  if (
    confidence === "GUESS" ||
    confidence === "UNSURE" ||
    selectionChanges >= 2 ||
    triangleCount >= 2 ||
    illusionOptionCount >= 1 ||
    fastGuessSuspected
  ) {
    return "DISGUISED_CORRECT";
  }

  const targetMs = questionType === "SUBJECTIVE" ? 90_000 : 75_000;
  if (activeMs > targetMs) {
    return "SLOW_CORRECT";
  }

  return "REAL_SKILL";
}

export function buildBiasAdvice(stats: {
  totalJudged: number;
  trapFooledCount: number;
  overDoubtCount: number;
  triangleRatePct: number;
  verdictAccuracyPct: number | null;
}): string {
  const { totalJudged, trapFooledCount, overDoubtCount, triangleRatePct, verdictAccuracyPct } = stats;
  if (totalJudged < 3) {
    return "보기 옆 O·△·X를 3개 이상 체크하면 함정 속음/과잉 의심 성향을 분석해 드립니다.";
  }
  if (trapFooledCount >= 2 && trapFooledCount > overDoubtCount) {
    return "틀린 지문을 O로 속는 '함정 취약' 경향이 있습니다. 숫자·주체·예외어를 끝까지 확인하세요.";
  }
  if (overDoubtCount >= 2 && overDoubtCount > trapFooledCount) {
    return "옳은 지문을 X로 지우는 '과잉 의심' 경향이 있습니다. 원문 핵심 원칙을 신뢰해 보세요.";
  }
  if (triangleRatePct >= 35) {
    return "세모(△) 비중이 높습니다. 우측 약점 O/X 복습으로 긴가민가 지문을 확실히 굳히세요.";
  }
  if (verdictAccuracyPct !== null && verdictAccuracyPct >= 85) {
    return "선지 정밀 판독력이 매우 탄탄합니다. 이 페이스대로 2차 실전 속도를 끌어올리세요.";
  }
  return "균형 잡힌 판독 중입니다. 착각·△ 선지를 즉시 O/X 카드로 정복하면 점수가 급상승합니다.";
}

function finalizeVerdictSummary(raw: {
  totalJudged: number;
  exactCount: number;
  triangleCount: number;
  trapFooledCount: number;
  overDoubtCount: number;
  cleanSweepCount: number;
}): VerdictAnalyticsSummary {
  const decisiveCount = raw.exactCount + raw.trapFooledCount + raw.overDoubtCount;
  const verdictAccuracyPct =
    decisiveCount > 0 ? Math.round((raw.exactCount / decisiveCount) * 100) : null;
  const triangleRatePct =
    raw.totalJudged > 0 ? Math.round((raw.triangleCount / raw.totalJudged) * 100) : 0;

  return {
    ...raw,
    verdictAccuracyPct,
    triangleRatePct,
    biasAdvice: buildBiasAdvice({
      totalJudged: raw.totalJudged,
      trapFooledCount: raw.trapFooledCount,
      overDoubtCount: raw.overDoubtCount,
      triangleRatePct,
      verdictAccuracyPct,
    }),
  };
}

export const EMPTY_VERDICT_ANALYTICS: VerdictAnalyticsSummary = finalizeVerdictSummary({
  totalJudged: 0,
  exactCount: 0,
  triangleCount: 0,
  trapFooledCount: 0,
  overDoubtCount: 0,
  cleanSweepCount: 0,
});

function isVerdictRecord(val: unknown): val is OptionVerdictRecord {
  if (!val || typeof val !== "object") return false;
  const obj = val as Record<string, unknown>;
  return (
    (obj.v === "O" || obj.v === "TRIANGLE" || obj.v === "X") &&
    typeof obj.actual === "boolean" &&
    (obj.outcome === "EXACT" || obj.outcome === "UNSURE" || obj.outcome === "ILLUSION")
  );
}

/**
 * 누적 시도 이벤트의 option_marks JSONB 배열로부터 선지 O·△·X 메타인지 통계를 산출합니다.
 */
export function computeVerdictAnalytics(
  eventOptionMarksList: Array<Record<string, unknown> | null | undefined>
): VerdictAnalyticsSummary {
  let totalJudged = 0;
  let exactCount = 0;
  let triangleCount = 0;
  let trapFooledCount = 0;
  let overDoubtCount = 0;
  let cleanSweepCount = 0;

  for (const marks of eventOptionMarksList) {
    if (!marks || typeof marks !== "object") continue;
    let qCount = 0;
    let qClean = true;
    for (const val of Object.values(marks)) {
      if (!isVerdictRecord(val)) continue;
      qCount += 1;
      totalJudged += 1;
      if (val.outcome === "EXACT") {
        exactCount += 1;
      } else if (val.outcome === "UNSURE") {
        triangleCount += 1;
        qClean = false;
      } else {
        qClean = false;
        if (val.v === "O" && !val.actual) trapFooledCount += 1;
        else if (val.v === "X" && val.actual) overDoubtCount += 1;
      }
    }
    if (qCount >= 3 && qClean) cleanSweepCount += 1;
  }

  return finalizeVerdictSummary({
    totalJudged,
    exactCount,
    triangleCount,
    trapFooledCount,
    overDoubtCount,
    cleanSweepCount,
  });
}

/**
 * 1문항 채점 직후 선지 O·△·X 메타인지 통계를 0ms 즉시 갱신합니다.
 */
export function applyVerdictRecordsToAnalytics(
  prev: VerdictAnalyticsSummary,
  records: OptionVerdictRecord[]
): VerdictAnalyticsSummary {
  if (records.length === 0) return prev;
  let { totalJudged, exactCount, triangleCount, trapFooledCount, overDoubtCount, cleanSweepCount } =
    prev;

  let qClean = true;
  for (const rec of records) {
    totalJudged += 1;
    if (rec.outcome === "EXACT") {
      exactCount += 1;
    } else if (rec.outcome === "UNSURE") {
      triangleCount += 1;
      qClean = false;
    } else {
      qClean = false;
      if (rec.v === "O" && !rec.actual) trapFooledCount += 1;
      else if (rec.v === "X" && rec.actual) overDoubtCount += 1;
    }
  }
  if (records.length >= 3 && qClean) cleanSweepCount += 1;

  return finalizeVerdictSummary({
    totalJudged,
    exactCount,
    triangleCount,
    trapFooledCount,
    overDoubtCount,
    cleanSweepCount,
  });
}

export interface AttemptMetricSample {
  questionId: string;
  questionType?: "OBJECTIVE" | "SUBJECTIVE";
  isCorrect: boolean;
  diagnosis: DeskDiagnosis;
  activeMs: number;
}

export function computeBubbleAdjustedStats(params: {
  latestSamples: AttemptMetricSample[];
  totalAttempts: number;
  totalCatalogCount: number;
  targetPassScore?: number;
  totalSolveMs?: number;
  totalReviewMs?: number;
  verdictAnalytics?: VerdictAnalyticsSummary;
}): DeskTelemetrySummary {
  const {
    latestSamples,
    totalAttempts,
    totalCatalogCount,
    targetPassScore = 80,
    totalSolveMs = 0,
    totalReviewMs = 0,
    verdictAnalytics = EMPTY_VERDICT_ANALYTICS,
  } = params;

  const counts = {
    realSkill: 0,
    slowCorrect: 0,
    disguised: 0,
    illusion: 0,
    unlearned: 0,
  };

  if (latestSamples.length === 0) {
    return {
      totalAttempts,
      uniqueSolvedCount: 0,
      totalCatalogCount,
      rawAccuracyPct: null,
      trueSkillScore: null,
      bubbleGap: 0,
      avgActiveMs: 0,
      slowCount: 0,
      counts,
      targetPassScore,
      totalSolveMs,
      totalReviewMs,
      verdictAnalytics,
    };
  }

  let rawCorrect = 0;
  let adjustedCredit = 0;
  let totalMs = 0;
  let validMsCount = 0;

  for (const s of latestSamples) {
    if (s.isCorrect) rawCorrect += 1;
    switch (s.diagnosis) {
      case "REAL_SKILL":
        counts.realSkill += 1;
        adjustedCredit += 1;
        break;
      case "SLOW_CORRECT":
        counts.slowCorrect += 1;
        adjustedCredit += 0.85;
        break;
      case "DISGUISED_CORRECT":
        counts.disguised += 1;
        adjustedCredit += s.questionType === "SUBJECTIVE" ? 0.5 : 0.25;
        break;
      case "DANGEROUS_ILLUSION":
        counts.illusion += 1;
        break;
      case "UNLEARNED":
        counts.unlearned += 1;
        break;
    }
    if (isValidPaceSampleMs(s.activeMs)) {
      totalMs += s.activeMs;
      validMsCount += 1;
    }
  }

  const n = latestSamples.length;
  const rawAccuracyPct = Math.round((rawCorrect / n) * 100);
  const trueSkillScore = Math.round((adjustedCredit / n) * 100);

  return {
    totalAttempts,
    uniqueSolvedCount: n,
    totalCatalogCount,
    rawAccuracyPct,
    trueSkillScore,
    bubbleGap: Math.max(0, rawAccuracyPct - trueSkillScore),
    avgActiveMs: validMsCount > 0 ? Math.round(totalMs / validMsCount) : 0,
    slowCount: counts.slowCorrect,
    counts,
    targetPassScore,
    totalSolveMs,
    totalReviewMs,
    verdictAnalytics,
  };
}

export function tokenizeTextForHighlight(text: string): Array<{ text: string; clickable: boolean }> {
  if (!text) return [];
  return text
    .split(/(\s+)/)
    .filter((p) => p.length > 0)
    .map((p) => ({ text: p, clickable: !/^\s+$/.test(p) }));
}

export function nextHighlightTone(current?: HighlightTone): HighlightTone | undefined {
  if (!current) return "yellow";
  if (current === "yellow") return "red";
  return undefined;
}

export function toggleHighlightInMap(
  map: QuestionHighlightMap,
  zoneKey: string,
  tokenIndex: number
): QuestionHighlightMap {
  const prevZone = map[zoneKey] ?? {};
  const idxKey = String(tokenIndex);
  const nextTone = nextHighlightTone(prevZone[idxKey]);
  const nextZone: Record<string, HighlightTone> = { ...prevZone };
  if (nextTone) nextZone[idxKey] = nextTone;
  else delete nextZone[idxKey];

  const nextMap: QuestionHighlightMap = { ...map };
  if (Object.keys(nextZone).length === 0) delete nextMap[zoneKey];
  else nextMap[zoneKey] = nextZone;
  return nextMap;
}

export function formatElapsedCompact(ms: number): string {
  const sec = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
}

export function applyAttemptToSummary(params: {
  prev: DeskTelemetrySummary;
  diagnosis: DeskDiagnosis;
  questionType: "OBJECTIVE" | "SUBJECTIVE";
  isFirstEverAttempt: boolean;
  elapsedMs: number;
  verdictRecords?: OptionVerdictRecord[];
}): DeskTelemetrySummary {
  const { prev, diagnosis, questionType, isFirstEverAttempt, elapsedMs, verdictRecords = [] } = params;
  const nextCounts = { ...prev.counts };
  if (diagnosis === "REAL_SKILL") nextCounts.realSkill += 1;
  else if (diagnosis === "SLOW_CORRECT") nextCounts.slowCorrect += 1;
  else if (diagnosis === "DISGUISED_CORRECT") nextCounts.disguised += 1;
  else if (diagnosis === "DANGEROUS_ILLUSION") nextCounts.illusion += 1;
  else nextCounts.unlearned += 1;

  const totalDiagnosed =
    nextCounts.realSkill +
    nextCounts.slowCorrect +
    nextCounts.disguised +
    nextCounts.illusion +
    nextCounts.unlearned;
  const rawCorrect = nextCounts.realSkill + nextCounts.slowCorrect + nextCounts.disguised;
  const credit =
    nextCounts.realSkill * 1 +
    nextCounts.slowCorrect * 0.85 +
    nextCounts.disguised * (questionType === "SUBJECTIVE" ? 0.5 : 0.25);

  const rawPct = totalDiagnosed > 0 ? Math.round((rawCorrect / totalDiagnosed) * 100) : null;
  const trueScore = totalDiagnosed > 0 ? Math.round((credit / totalDiagnosed) * 100) : null;

  const clampedSolve = clampSolveMs(elapsedMs).ms;
  const nextAvg = isValidPaceSampleMs(clampedSolve)
    ? prev.avgActiveMs > 0
      ? Math.round((prev.avgActiveMs + clampedSolve) / 2)
      : clampedSolve
    : prev.avgActiveMs;

  return {
    ...prev,
    totalAttempts: prev.totalAttempts + 1,
    uniqueSolvedCount: prev.uniqueSolvedCount + (isFirstEverAttempt ? 1 : 0),
    rawAccuracyPct: rawPct,
    trueSkillScore: trueScore,
    bubbleGap: rawPct !== null && trueScore !== null ? Math.max(0, rawPct - trueScore) : 0,
    avgActiveMs: nextAvg,
    slowCount: nextCounts.slowCorrect,
    counts: nextCounts,
    totalSolveMs: prev.totalSolveMs + clampedSolve,
    verdictAnalytics: applyVerdictRecordsToAnalytics(prev.verdictAnalytics, verdictRecords),
  };
}

export function addReviewTimeToSummary(
  prev: DeskTelemetrySummary,
  reviewMs: number
): DeskTelemetrySummary {
  const clamped = clampReviewMs(reviewMs).ms;
  if (clamped <= 0) return prev;
  return { ...prev, totalReviewMs: prev.totalReviewMs + clamped };
}
