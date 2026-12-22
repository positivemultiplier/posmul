import type {
  DeskChapterOption,
  DeskConfidence,
  DeskDiagnosis,
  DeskStageFilter,
  VerdictAnalyticsSummary,
} from "@/domain/desk/desk-types";
import { computeVerdictAnalytics } from "@/domain/desk/telemetry-policy";
import { clampReviewMs, clampSolveMs, isValidPaceSampleMs } from "@/domain/desk/study-time-policy";
import { formatShortReviewDate } from "@/domain/desk/chapter-roadmap-policy";

export interface MriEventInput {
  id: string; questionId: string; detailCode: string | null; subject: string; chapterTitle: string;
  examYear: number; examRound: number; questionNumber: number; questionType: "OBJECTIVE" | "SUBJECTIVE";
  questionText: string; attemptNo: number; isCorrect: boolean; confidence: DeskConfidence;
  diagnosis: DeskDiagnosis; activeMs: number; reviewMs: number; selectionChanges: number;
  optionMarks: Record<string, unknown> | null; createdAt: string;
}

export interface MriOptionMeta {
  optionText: string; isCorrect: boolean; questionId: string;
}

export interface MriScatterPoint {
  eventId: string; questionId: string; detailCode: string | null; chapterTitle: string;
  subject: string; examLabel: string; questionType: "OBJECTIVE" | "SUBJECTIVE";
  questionPreview: string; diagnosis: DeskDiagnosis; confidence: DeskConfidence;
  isCorrect: boolean; solveSec: number; reviewSec: number; selectionChanges: number;
  /** 0(하단 애매·찍음) ~ 1(상단 확실해) 정규화 Y 좌표 */
  yPlot: number;
}

export interface MriTopTrapItem {
  optionId: string; optionText: string; userVerdict: "O" | "X";
  actualIsCorrect: boolean; chapterTitle: string; examLabel: string; detailCode: string | null;
}

export interface MriChapterTimeBar {
  detailCode: string; title: string; subjectShort: string;
  solveMs: number; reviewMs: number; totalMs: number; trueSkillScore: number | null;
}

export interface MriForgettingItem {
  detailCode: string; title: string; subjectShort: string; completedRounds: number;
  daysUntilReview: number; estimatedRetentionPct: number;
  urgency: "DUE_NOW" | "TOMORROW" | "UPCOMING";
  trueSkillScore: number | null; weakCount: number; reviewLabel: string;
}

export interface MriTypeSplitStat {
  solved: number; rawPct: number | null; trueScore: number | null; avgSec: number | null;
}

export interface DeskMriReport {
  isAuthenticated: boolean; stage: DeskStageFilter; totalAttempts: number;
  uniqueSolvedCount: number; totalCatalogCount: number; completedChapterCount: number;
  startedChapterCount: number; totalChapterCount: number;
  growthStage: { level: 1 | 2 | 3; label: string; badge: string; nextUnlockText: string };
  dna: { title: string; tag: string; summary: string; strengths: string[] };
  scatterPoints: MriScatterPoint[];
  waterfall: {
    rawAccuracyPct: number | null; trueSkillScore: number | null; bubbleGap: number;
    counts: { realSkill: number; slowCorrect: number; disguised: number; illusion: number; unlearned: number };
    leverageCount: number; simulatedScoreAfterFix: number | null; scoreJumpDelta: number;
  };
  verdictRadar: {
    analytics: VerdictAnalyticsSummary;
    /** -100(함정 속음 편향) ~ 0(균형) ~ +100(과잉 의심 편향) */
    biasScore: number;
    topTraps: MriTopTrapItem[];
  };
  timeBalance: {
    totalSolveMs: number; totalReviewMs: number; totalMs: number; reviewSharePct: number;
    status: "NO_DATA" | "UNDER_REVIEW" | "GOLDEN_BALANCE" | "DEEP_STUDY";
    coachTitle: string; coachComment: string;
    avgSolveByDiagnosis: { realSkillSec: number | null; illusionSec: number | null; disguisedSec: number | null; unlearnedSec: number | null };
    chapterBars: MriChapterTimeBar[];
  };
  forgettingTimeline: MriForgettingItem[];
  territory: {
    chapters: DeskChapterOption[];
    quickWinChapter: DeskChapterOption | null;
    typeComparison: { objective: MriTypeSplitStat; subjective: MriTypeSplitStat };
  };
}

const DAY_MS = 24 * 60 * 60 * 1000;

function scoreWeight(diagnosis: DeskDiagnosis, qType: "OBJECTIVE" | "SUBJECTIVE"): number {
  if (diagnosis === "REAL_SKILL") return 1;
  if (diagnosis === "SLOW_CORRECT") return 0.85;
  if (diagnosis === "DISGUISED_CORRECT") return qType === "SUBJECTIVE" ? 0.5 : 0.25;
  return 0;
}

function deterministicJitter(index: number, seed: number): number {
  const v = ((index * 37 + seed * 17) % 100) / 100;
  return v;
}

function calcAvgSec(samples: number[]): number | null {
  const valid = samples.filter((ms) => isValidPaceSampleMs(ms));
  if (valid.length === 0) return null;
  const avgMs = valid.reduce((a, b) => a + b, 0) / valid.length;
  return Math.round((avgMs / 1000) * 10) / 10;
}

function calcTypeSplit(events: MriEventInput[]): MriTypeSplitStat {
  if (events.length === 0) {
    return { solved: 0, rawPct: null, trueScore: null, avgSec: null };
  }
  let rawOk = 0;
  let credit = 0;
  const msList: number[] = [];
  for (const ev of events) {
    if (ev.isCorrect) rawOk += 1;
    credit += scoreWeight(ev.diagnosis, ev.questionType);
    msList.push(clampSolveMs(ev.activeMs).ms);
  }
  return {
    solved: events.length,
    rawPct: Math.round((rawOk / events.length) * 100),
    trueScore: Math.round((credit / events.length) * 100),
    avgSec: calcAvgSec(msList),
  };
}

/**
 * 태블릿 스터디 데스크의 시도 이벤트 + 단원 진도 + 오판 선지 정보를
 * 초기 유저 락인용 「내 학습 MRI」 6대 시각화 리포트로 순수 변환합니다.
 */
export function buildDeskMriReport(params: {
  isAuthenticated: boolean;
  stage: DeskStageFilter;
  totalCatalogCount: number;
  events: MriEventInput[];
  chapters: DeskChapterOption[];
  optionLookup?: Map<string, MriOptionMeta>;
  nowMs?: number;
}): DeskMriReport {
  const {
    isAuthenticated,
    stage,
    totalCatalogCount,
    events,
    chapters,
    optionLookup = new Map<string, MriOptionMeta>(),
    nowMs = Date.now(),
  } = params;

  // 문항별 최신 이벤트 추출 (events는 createdAt DESC 정렬 전제)
  const latestMap = new Map<string, MriEventInput>();
  const eventMarksList: Array<Record<string, unknown> | null> = [];
  let totalSolveMs = 0;
  let totalReviewMs = 0;

  for (const ev of events) {
    totalSolveMs += clampSolveMs(ev.activeMs).ms;
    totalReviewMs += clampReviewMs(ev.reviewMs).ms;
    if (ev.optionMarks) eventMarksList.push(ev.optionMarks);
    if (!latestMap.has(ev.questionId)) {
      latestMap.set(ev.questionId, ev);
    }
  }

  const latestEvents = Array.from(latestMap.values());
  const counts = { realSkill: 0, slowCorrect: 0, disguised: 0, illusion: 0, unlearned: 0 };
  let rawCorrect = 0;
  let creditSum = 0;
  let simulatedCreditSum = 0;

  const diagMs: Record<"REAL_SKILL" | "DANGEROUS_ILLUSION" | "DISGUISED_CORRECT" | "UNLEARNED", number[]> = {
    REAL_SKILL: [],
    DANGEROUS_ILLUSION: [],
    DISGUISED_CORRECT: [],
    UNLEARNED: [],
  };

  for (const ev of latestEvents) {
    if (ev.isCorrect) rawCorrect += 1;
    const w = scoreWeight(ev.diagnosis, ev.questionType);
    creditSum += w;
    const solveMs = clampSolveMs(ev.activeMs).ms;

    if (ev.diagnosis === "REAL_SKILL") {
      counts.realSkill += 1;
      simulatedCreditSum += 1;
      diagMs.REAL_SKILL.push(solveMs);
    } else if (ev.diagnosis === "SLOW_CORRECT") {
      counts.slowCorrect += 1;
      simulatedCreditSum += 0.85;
    } else if (ev.diagnosis === "DISGUISED_CORRECT") {
      counts.disguised += 1;
      simulatedCreditSum += 1;
      diagMs.DISGUISED_CORRECT.push(solveMs);
    } else if (ev.diagnosis === "DANGEROUS_ILLUSION") {
      counts.illusion += 1;
      simulatedCreditSum += 1;
      diagMs.DANGEROUS_ILLUSION.push(solveMs);
    } else {
      counts.unlearned += 1;
      diagMs.UNLEARNED.push(solveMs);
    }
  }

  const uniqueSolvedCount = latestEvents.length;
  const rawAccuracyPct =
    uniqueSolvedCount > 0 ? Math.round((rawCorrect / uniqueSolvedCount) * 100) : null;
  const trueSkillScore =
    uniqueSolvedCount > 0 ? Math.round((creditSum / uniqueSolvedCount) * 100) : null;
  const simulatedScoreAfterFix =
    uniqueSolvedCount > 0 ? Math.round((simulatedCreditSum / uniqueSolvedCount) * 100) : null;
  const leverageCount = counts.illusion + counts.disguised;
  const scoreJumpDelta =
    trueSkillScore !== null && simulatedScoreAfterFix !== null
      ? Math.max(0, simulatedScoreAfterFix - trueSkillScore)
      : 0;

  // 1. 산점도 포인트 (최신 80문항)
  const scatterPoints: MriScatterPoint[] = latestEvents.slice(0, 80).map((ev, idx) => {
    const solveSec = Math.min(150, Math.round(clampSolveMs(ev.activeMs).ms / 1000));
    const reviewSec = Math.round(clampReviewMs(ev.reviewMs).ms / 1000);
    const j = deterministicJitter(idx, ev.questionNumber + ev.examRound);
    const yPlot =
      ev.confidence === "SURE"
        ? ev.diagnosis === "REAL_SKILL"
          ? 0.72 + j * 0.2
          : 0.54 + j * 0.22
        : ev.diagnosis === "DISGUISED_CORRECT"
          ? 0.28 + j * 0.16
          : 0.08 + j * 0.24;

    return {
      eventId: ev.id,
      questionId: ev.questionId,
      detailCode: ev.detailCode,
      chapterTitle: ev.chapterTitle,
      subject: ev.subject,
      examLabel: `${ev.examYear}년 제${ev.examRound}회 ${ev.questionNumber}번`,
      questionType: ev.questionType,
      questionPreview: ev.questionText.replace(/\s+/g, " ").trim().slice(0, 74),
      diagnosis: ev.diagnosis,
      confidence: ev.confidence,
      isCorrect: ev.isCorrect,
      solveSec,
      reviewSec,
      selectionChanges: ev.selectionChanges,
      yPlot: Math.round(yPlot * 100) / 100,
    };
  });

  // 2. 선지 O·△·X 함정 편향 레이더 + 최악의 함정 지문 TOP 4
  const verdictAnalytics = computeVerdictAnalytics(eventMarksList);
  const illusionDenom = verdictAnalytics.trapFooledCount + verdictAnalytics.overDoubtCount;
  const biasScore =
    illusionDenom > 0
      ? Math.round(
          ((verdictAnalytics.overDoubtCount - verdictAnalytics.trapFooledCount) / illusionDenom) * 100
        )
      : 0;

  const topTraps: MriTopTrapItem[] = [];
  const seenTrapIds = new Set<string>();
  for (const ev of events) {
    if (!ev.optionMarks || topTraps.length >= 4) continue;
    for (const [optId, raw] of Object.entries(ev.optionMarks)) {
      if (topTraps.length >= 4 || seenTrapIds.has(optId)) continue;
      if (!raw || typeof raw !== "object") continue;
      const rec = raw as { v?: string; actual?: boolean; outcome?: string };
      if (rec.outcome !== "ILLUSION" || (rec.v !== "O" && rec.v !== "X")) continue;
      const meta = optionLookup.get(optId);
      if (!meta) continue;
      seenTrapIds.add(optId);
      topTraps.push({
        optionId: optId,
        optionText: meta.optionText.replace(/\s+/g, " ").trim(),
        userVerdict: rec.v,
        actualIsCorrect: Boolean(rec.actual),
        chapterTitle: ev.chapterTitle,
        examLabel: `${ev.examYear}년 ${ev.questionNumber}번`,
        detailCode: ev.detailCode,
      });
    }
  }

  // 3. 풀이 vs 복기 황금비율 게이지
  const totalMs = totalSolveMs + totalReviewMs;
  const reviewSharePct = totalMs > 0 ? Math.round((totalReviewMs / totalMs) * 100) : 0;
  let balanceStatus: DeskMriReport["timeBalance"]["status"] = "NO_DATA";
  let coachTitle = "첫 문항을 풀고 해설을 읽어보세요";
  let coachComment = "풀이 시간과 해설 복기 시간을 자동 분리해 순공 품질을 진단합니다.";

  if (totalMs > 0) {
    if (reviewSharePct >= 35 && reviewSharePct <= 55) {
      balanceStatus = "GOLDEN_BALANCE";
      coachTitle = "합격 정석 황금밸런스!";
      coachComment = `해설·이론 복기 비중이 ${reviewSharePct}%로 이상적입니다. 대충 찍고 넘기지 않는 상위 10% 수험 리듬입니다.`;
    } else if (reviewSharePct < 35) {
      balanceStatus = "UNDER_REVIEW";
      coachTitle = "해설 복기 비중을 조금만 늘려보세요";
      coachComment = `복기 비중이 ${reviewSharePct}%입니다. 채점 후 틀린·세모 선지 해설을 30초만 더 정독하면 2회독 점수가 2배 빨라집니다.`;
    } else {
      balanceStatus = "DEEP_STUDY";
      coachTitle = "초정밀 법령 탐구 모드!";
      coachComment = `해설·이론 정독 비중이 ${reviewSharePct}%로 매우 꼼꼼합니다. 1회독 기초 다지기에 탁월하며 2회독부터 속도를 올려보세요.`;
    }
  }

  const chapterBars: MriChapterTimeBar[] = chapters
    .filter((c) => c.totalSolveMs + c.totalReviewMs > 0)
    .map((c) => ({
      detailCode: c.detailCode,
      title: c.title,
      subjectShort: c.subjectShort,
      solveMs: c.totalSolveMs,
      reviewMs: c.totalReviewMs,
      totalMs: c.totalSolveMs + c.totalReviewMs,
      trueSkillScore: c.trueSkillScore,
    }))
    .sort((a, b) => b.totalMs - a.totalMs)
    .slice(0, 6);

  // 4. 에빙하우스 망각 방어 타임라인
  const forgettingTimeline: MriForgettingItem[] = chapters
    .filter((c) => c.completedRounds >= 1 || c.solvedCount > 0)
    .map((c) => {
      const lastMs = c.lastStudiedAt ? new Date(c.lastStudiedAt).getTime() : nowMs;
      const elapsedHours = Math.max(0.5, (nowMs - lastMs) / 3_600_000);
      const r = Math.max(1, c.completedRounds);
      const estimatedRetentionPct = Math.round(
        Math.max(22, Math.min(98, 100 * Math.exp(-elapsedHours / (24 * r * 1.15))))
      );
      const nextMs = c.nextReviewAt ? new Date(c.nextReviewAt).getTime() : lastMs + DAY_MS;
      const daysUntilReview = Math.ceil((nextMs - nowMs) / DAY_MS);
      const urgency: MriForgettingItem["urgency"] =
        daysUntilReview <= 0 ? "DUE_NOW" : daysUntilReview === 1 ? "TOMORROW" : "UPCOMING";
      return {
        detailCode: c.detailCode,
        title: c.title,
        subjectShort: c.subjectShort,
        completedRounds: c.completedRounds,
        daysUntilReview,
        estimatedRetentionPct,
        urgency,
        trueSkillScore: c.trueSkillScore,
        weakCount: c.weakCount,
        reviewLabel:
          formatShortReviewDate(c.nextReviewAt) ?? (daysUntilReview <= 0 ? "오늘 복습" : "내일 복습"),
      };
    })
    .sort((a, b) => a.daysUntilReview - b.daysUntilReview)
    .slice(0, 6);

  // 5. 성장 단계 · DNA · 최단 정복 추천 단원 · 객관식/주관식 분리
  const completedChapterCount = chapters.filter(
    (c) => c.status === "COMPLETED_1R" || c.status === "MASTERED"
  ).length;
  const startedChapterCount = chapters.filter(
    (c) => c.status !== "NOT_STARTED" || c.solvedCount > 0
  ).length;

  const growthStage: DeskMriReport["growthStage"] =
    completedChapterCount >= 13
      ? {
          level: 3,
          label: "Lv.3 충성 · 합격권 도약",
          badge: `${completedChapterCount}/${chapters.length}단원 정복`,
          nextUnlockText: "전범위 파이널 · 2차 주관식 마스터 모드 완주 도전!",
        }
      : completedChapterCount >= 4
        ? {
            level: 2,
            label: "Lv.2 루틴 정착 · 약점 소탕",
            badge: `${completedChapterCount}단원 정복`,
            nextUnlockText: "13단원 이상 정복 시 Lv.3 2차 합격권 마스터 배지 해금",
          }
        : {
            level: 1,
            label: "Lv.1 첫 걸음 · 정밀 부검",
            badge:
              completedChapterCount > 0
                ? `${completedChapterCount}단원 완료`
                : `${uniqueSolvedCount}문항 탐사`,
            nextUnlockText:
              completedChapterCount >= 1
                ? "내일 D-1 복습(2회독) 진입 시 성장 델타가 열립니다"
                : "첫 단원을 완료하면 맞춤 학습 DNA가 정밀 보정됩니다",
          };

  const realSkillSec = calcAvgSec(diagMs.REAL_SKILL);
  const strengths: string[] = [];
  if (balanceStatus === "GOLDEN_BALANCE") strengths.push(`복기 황금비율 ${reviewSharePct}%`);
  else if (balanceStatus === "DEEP_STUDY") strengths.push(`꼼꼼한 정독형 ${reviewSharePct}%`);
  if (realSkillSec !== null && realSkillSec <= 45) strengths.push(`확신 문항 초고속 ${realSkillSec}초`);
  if (verdictAnalytics.cleanSweepCount > 0) {
    strengths.push(`선지 완전정복 ${verdictAnalytics.cleanSweepCount}제`);
  }
  if (completedChapterCount > 0) strengths.push(`${completedChapterCount}개 단원 1회독 돌파`);

  let dnaTitle = "첫 단원 출발 대기";
  let dnaTag = "READY";
  let dnaSummary = "1단계에서 첫 단원을 풀면 내 두뇌 패턴·함정 편향·복기 리듬을 자동 분석합니다.";
  if (uniqueSolvedCount > 0) {
    if ((trueSkillScore ?? 0) >= 75 && completedChapterCount >= 5) {
      dnaTitle = "2차 합격권 마스터";
      dnaTag = "MASTER";
      dnaSummary = `거품 없는 순수 실력 ${trueSkillScore}점! 실전 시험장 페이스에 도달했습니다.`;
    } else if (balanceStatus === "GOLDEN_BALANCE") {
      dnaTitle = "정밀 복기형 전략가";
      dnaTag = "STRATEGIST";
      dnaSummary = `풀이(${100 - reviewSharePct}%)와 해설 복기(${reviewSharePct}%)의 황금 균형! 1회독 기초가 가장 탄탄하게 쌓이는 합격형 스타일입니다.`;
    } else if (balanceStatus === "DEEP_STUDY") {
      dnaTitle = "깊이 파고드는 법령 탐구가";
      dnaTag = "SCHOLAR";
      dnaSummary = "한 문제의 법령 근거를 끝까지 파고드는 성실형입니다. 2회독부터 풀이 속도가 폭발적으로 올라갑니다.";
    } else if ((verdictAnalytics.verdictAccuracyPct ?? 0) >= 72) {
      dnaTitle = "예리한 함정 사냥꾼";
      dnaTag = "HUNTER";
      dnaSummary = `선지 O·X 판독 정밀도 ${verdictAnalytics.verdictAccuracyPct}%! 출제자 함정을 잘 골라내는 감각이 뛰어납니다.`;
    } else {
      dnaTitle = "속전속결 직관 돌파형";
      dnaTag = "EXPLORER";
      dnaSummary = "빠른 호흡으로 진도를 밀고 나가는 스타일입니다. 채점 후 해설 복기만 20초씩 더하면 점수가 급상승합니다.";
    }
  }

  const quickWinChapter =
    [...chapters]
      .filter((c) => c.status === "NOT_STARTED" && c.totalQuestions > 0)
      .sort((a, b) => a.totalQuestions - b.totalQuestions || a.globalOrder - b.globalOrder)[0] ??
    null;

  const objectiveEvents = latestEvents.filter((e) => e.questionType === "OBJECTIVE");
  const subjectiveEvents = latestEvents.filter((e) => e.questionType === "SUBJECTIVE");

  return {
    isAuthenticated,
    stage,
    totalAttempts: events.length,
    uniqueSolvedCount,
    totalCatalogCount,
    completedChapterCount,
    startedChapterCount,
    totalChapterCount: chapters.length,
    growthStage,
    dna: {
      title: dnaTitle,
      tag: dnaTag,
      summary: dnaSummary,
      strengths: strengths.slice(0, 3),
    },
    scatterPoints,
    waterfall: {
      rawAccuracyPct,
      trueSkillScore,
      bubbleGap:
        rawAccuracyPct !== null && trueSkillScore !== null
          ? Math.max(0, rawAccuracyPct - trueSkillScore)
          : 0,
      counts,
      leverageCount,
      simulatedScoreAfterFix,
      scoreJumpDelta,
    },
    verdictRadar: {
      analytics: verdictAnalytics,
      biasScore,
      topTraps,
    },
    timeBalance: {
      totalSolveMs,
      totalReviewMs,
      totalMs,
      reviewSharePct,
      status: balanceStatus,
      coachTitle,
      coachComment,
      avgSolveByDiagnosis: {
        realSkillSec,
        illusionSec: calcAvgSec(diagMs.DANGEROUS_ILLUSION),
        disguisedSec: calcAvgSec(diagMs.DISGUISED_CORRECT),
        unlearnedSec: calcAvgSec(diagMs.UNLEARNED),
      },
      chapterBars,
    },
    forgettingTimeline,
    territory: {
      chapters,
      quickWinChapter,
      typeComparison: {
        objective: calcTypeSplit(objectiveEvents),
        subjective: calcTypeSplit(subjectiveEvents),
      },
    },
  };
}
