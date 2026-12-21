import type {
  DeskConfidence,
  DeskDiagnosis,
  DeskTelemetrySummary,
  HighlightTone,
  QuestionHighlightMap,
} from "./desk-types";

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
    description: "찍었거나 선지 사이에서 번복해 맞혔습니다. 오답처럼 재출제합니다.",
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

export interface DiagnoseAttemptInput {
  isCorrect: boolean;
  confidence: DeskConfidence;
  activeMs: number;
  selectionChanges: number;
  questionType: "OBJECTIVE" | "SUBJECTIVE";
  hadPriorRealSkill?: boolean;
}

/**
 * 2차 실전 기준 적정 풀이시간: 객관식 75초, 주관식 90초
 * 초고속 찍기 의심 임계: 3.5초 미만(단, 이전 회독에서 이미 진짜 실력이었던 문항 제외)
 */
export function diagnoseAttempt(input: DiagnoseAttemptInput): DeskDiagnosis {
  const {
    isCorrect,
    confidence,
    activeMs,
    selectionChanges,
    questionType,
    hadPriorRealSkill = false,
  } = input;

  if (!isCorrect) {
    return confidence === "SURE" ? "DANGEROUS_ILLUSION" : "UNLEARNED";
  }

  const fastGuessSuspected =
    questionType === "OBJECTIVE" && !hadPriorRealSkill && activeMs > 0 && activeMs < 3500;

  if (confidence === "GUESS" || confidence === "UNSURE" || selectionChanges >= 2 || fastGuessSuspected) {
    return "DISGUISED_CORRECT";
  }

  const targetMs = questionType === "SUBJECTIVE" ? 90_000 : 75_000;
  if (activeMs > targetMs) {
    return "SLOW_CORRECT";
  }

  return "REAL_SKILL";
}

export interface AttemptMetricSample {
  questionId: string;
  questionType?: "OBJECTIVE" | "SUBJECTIVE";
  isCorrect: boolean;
  diagnosis: DeskDiagnosis;
  activeMs: number;
}

/**
 * 거품 제거 순수 실력 점수 계산:
 * - REAL_SKILL: 1.0
 * - SLOW_CORRECT: 0.85
 * - DISGUISED_CORRECT: 객관식 0.25 (5지선다 찍기 기대값 보정) / 주관식 0.50
 * - 오답: 0.0
 * 문항별 '가장 최근 시도' 기준으로 현재 실력 스냅샷을 계산합니다.
 */
export function computeBubbleAdjustedStats(params: {
  latestSamples: AttemptMetricSample[];
  totalAttempts: number;
  totalCatalogCount: number;
  targetPassScore?: number;
}): DeskTelemetrySummary {
  const {
    latestSamples,
    totalAttempts,
    totalCatalogCount,
    targetPassScore = 80,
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

    if (s.activeMs > 0 && s.activeMs < 600_000) {
      totalMs += s.activeMs;
      validMsCount += 1;
    }
  }

  const n = latestSamples.length;
  const rawAccuracyPct = Math.round((rawCorrect / n) * 100);
  const trueSkillScore = Math.round((adjustedCredit / n) * 100);
  const bubbleGap = Math.max(0, rawAccuracyPct - trueSkillScore);
  const avgActiveMs = validMsCount > 0 ? Math.round(totalMs / validMsCount) : 0;

  return {
    totalAttempts,
    uniqueSolvedCount: n,
    totalCatalogCount,
    rawAccuracyPct,
    trueSkillScore,
    bubbleGap,
    avgActiveMs,
    slowCount: counts.slowCorrect,
    counts,
    targetPassScore,
  };
}

/**
 * 지문/선지 텍스트를 공백과 어절 토큰으로 분리 (어절 원탭 형광펜용)
 */
export function tokenizeTextForHighlight(text: string): Array<{ text: string; clickable: boolean }> {
  if (!text) return [];
  const parts = text.split(/(\s+)/);
  return parts
    .filter((p) => p.length > 0)
    .map((p) => ({
      text: p,
      clickable: !/^\s+$/.test(p),
    }));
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

  if (nextTone) {
    nextZone[idxKey] = nextTone;
  } else {
    delete nextZone[idxKey];
  }

  const nextMap: QuestionHighlightMap = { ...map };
  if (Object.keys(nextZone).length === 0) {
    delete nextMap[zoneKey];
  } else {
    nextMap[zoneKey] = nextZone;
  }
  return nextMap;
}

export function countHighlights(map: QuestionHighlightMap): number {
  let total = 0;
  for (const zone of Object.values(map)) {
    total += Object.keys(zone).length;
  }
  return total;
}

export function formatElapsedCompact(ms: number): string {
  const sec = Math.max(0, Math.floor(ms / 1000));
  const min = Math.floor(sec / 60);
  const rem = sec % 60;
  return `${min}:${String(rem).padStart(2, "0")}`;
}

/**
 * 1문항 제출 직후 우측 거품 제거 스코어보드를 0ms 즉시 갱신하는 순수 함수
 */
export function applyAttemptToSummary(params: {
  prev: DeskTelemetrySummary;
  diagnosis: DeskDiagnosis;
  questionType: "OBJECTIVE" | "SUBJECTIVE";
  isFirstEverAttempt: boolean;
  elapsedMs: number;
}): DeskTelemetrySummary {
  const { prev, diagnosis, questionType, isFirstEverAttempt, elapsedMs } = params;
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

  return {
    ...prev,
    totalAttempts: prev.totalAttempts + 1,
    uniqueSolvedCount: prev.uniqueSolvedCount + (isFirstEverAttempt ? 1 : 0),
    rawAccuracyPct: rawPct,
    trueSkillScore: trueScore,
    bubbleGap: rawPct !== null && trueScore !== null ? Math.max(0, rawPct - trueScore) : 0,
    avgActiveMs: prev.avgActiveMs > 0 ? Math.round((prev.avgActiveMs + elapsedMs) / 2) : elapsedMs,
    slowCount: nextCounts.slowCorrect,
    counts: nextCounts,
  };
}
