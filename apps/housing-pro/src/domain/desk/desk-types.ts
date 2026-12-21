import type {
  LawStatus,
  MarkStatus,
  OriginalQuestionSnapshot,
  OxCitationItem,
} from "@/app/actions/exam-study.actions";
import type { DeskDetailedExplanation } from "./explanation-policy";

export type { DeskDetailedExplanation } from "./explanation-policy";

export type DeskConfidence = "SURE" | "UNSURE" | "GUESS";

/** 수험생이 풀이 중 각 선지·<보기> 항목 옆에 체크하는 정오 판정 (O: 옳음 / TRIANGLE: △ 긴가민가 / X: 틀림) */
export type OptionVerdict = "O" | "TRIANGLE" | "X";

export interface OptionVerdictRecord {
  v: OptionVerdict;
  actual: boolean;
  outcome: "EXACT" | "UNSURE" | "ILLUSION";
}

export interface VerdictAnalyticsSummary {
  totalJudged: number;
  exactCount: number;
  triangleCount: number;
  /** 내 판정 O ≠ 실제 X (거짓 함정에 속음) */
  trapFooledCount: number;
  /** 내 판정 X ≠ 실제 O (맞는 지문을 과잉 의심해 지움) */
  overDoubtCount: number;
  /** 확신 판정(O/X) 중 실제 지문 정오와 일치한 비율(%) */
  verdictAccuracyPct: number | null;
  /** 전체 판정 중 세모(△) 비중(%) */
  triangleRatePct: number;
  /** 한 문항에서 3개 이상 선지를 판정하고 세모·착각 0건으로 완전 정복한 문항 수 */
  cleanSweepCount: number;
  /** 함정 취약 / 과잉 의심 / △ 의존도 성향별 1줄 코칭 */
  biasAdvice: string;
}

export type DeskDiagnosis =
  | "REAL_SKILL"
  | "SLOW_CORRECT"
  | "DISGUISED_CORRECT"
  | "DANGEROUS_ILLUSION"
  | "UNLEARNED";

export type DeskMode = "CHAPTER" | "CUMULATIVE" | "AUTOPILOT" | "WEAK_DRILL" | "SUBJECTIVE";

export type ChapterProgressStatus = "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED_1R" | "MASTERED";

export type DeskCourseStep = "CHAPTER_MAP" | "CHAPTER_STUDY" | "CUMULATIVE" | "FINAL";

export type DeskStageFilter = "2차" | "1차" | "ALL";

export type HighlightTone = "yellow" | "red";

/**
 * zoneKey -> (tokenIndex string -> tone)
 * 예: { "q": { "4": "yellow", "8": "red" }, "box": { "2": "yellow" }, "opt:<uuid>": { "3": "red" } }
 */
export type QuestionHighlightMap = Record<string, Record<string, HighlightTone>>;

export interface SvgStroke {
  id: string;
  color: string;
  width: number;
  /** 0~100 상대 좌표 [xPct, yPct] 배열 — 화면 크기/회전 변화에도 비율 유지 */
  points: Array<[number, number]>;
}

export interface QuestionTraceData {
  highlights: QuestionHighlightMap;
  roundLayers: Record<string, QuestionHighlightMap>;
  eliminatedOptions: number[];
  stickyNote: string;
  svgStrokes: SvgStroke[];
}

export interface SelectionTraceEntry {
  opt: number;
  ms: number;
}

export interface AttemptHistoryItem {
  id: string;
  attemptNo: number;
  mode: string;
  selectedOption: number | null;
  subjectiveInput: string | null;
  isCorrect: boolean;
  confidence: DeskConfidence;
  diagnosis: DeskDiagnosis;
  activeMs: number;
  reviewMs?: number;
  selectionChanges: number;
  eliminatedOptions: number[];
  snapshotHighlights: QuestionHighlightMap;
  createdAt: string;
}

export type DeskReasonTag =
  | "위험한 착각 교정"
  | "위장정답 재소환"
  | "오답 보완"
  | "시간단축 훈련"
  | "망각곡선 복습"
  | "단원 진도"
  | "누적 범위 종합"
  | "고빈출 핀셋"
  | "2차 주관식 집중";

export interface DeskOptionItem {
  id: string;
  optionNumber: number;
  optionText: string;
  isCorrect: boolean;
  trapSummary: string | null;
  legalCitation: string | null;
  theorySectionCode: string | null;
  repeatCount: number;
  appearedCitations: OxCitationItem[];
  isAmended: boolean;
  amendedNote: string | null;
  originalOptionText: string | null;
  savedMark: MarkStatus | null;
}

export interface DeskQuestionItem {
  id: string;
  examYear: number;
  examRound: number;
  examStage: string;
  subject: string;
  detailCode: string | null;
  chapterTitle: string | null;
  importanceTier: string | null;
  questionNumber: number;
  questionType: "OBJECTIVE" | "SUBJECTIVE";
  questionText: string;
  boxContent: string | null;
  correctOptions: number[];
  subjectiveAnswer: string | null;
  lawStatus: LawStatus;
  amendedNote: string | null;
  originalSnapshot: OriginalQuestionSnapshot | null;
  isNegativeQuestion: boolean;
  options: DeskOptionItem[];
  reasonTag: DeskReasonTag;
  detailedExplanation: DeskDetailedExplanation | null;
  trace: QuestionTraceData;
  history: AttemptHistoryItem[];
}

export interface DeskTelemetrySummary {
  totalAttempts: number;
  uniqueSolvedCount: number;
  totalCatalogCount: number;
  rawAccuracyPct: number | null;
  trueSkillScore: number | null;
  bubbleGap: number;
  avgActiveMs: number;
  slowCount: number;
  counts: {
    realSkill: number;
    slowCorrect: number;
    disguised: number;
    illusion: number;
    unlearned: number;
  };
  targetPassScore: number;
  totalSolveMs: number;
  totalReviewMs: number;
  verdictAnalytics: VerdictAnalyticsSummary;
}

export interface DeskChapterOption {
  detailCode: string;
  subject: string;
  subjectShort: string;
  title: string;
  globalOrder: number;
  totalQuestions: number;
  objectiveCount: number;
  subjectiveCount: number;
  solvedCount: number;
  currentRoundSolvedCount: number;
  realSkillCount: number;
  weakCount: number;
  rawAccuracyPct: number | null;
  trueSkillScore: number | null;
  completedRounds: number;
  status: ChapterProgressStatus;
  totalSolveMs: number;
  totalReviewMs: number;
  lastStudiedAt: string | null;
  nextReviewAt: string | null;
}

export interface ChapterProgressSnapshot {
  detailCode: string;
  status: ChapterProgressStatus;
  completedRounds: number;
  solvedCount: number;
  currentRoundSolvedCount: number;
  totalQuestions: number;
  realSkillCount: number;
  weakCount: number;
  rawAccuracyPct: number | null;
  trueSkillScore: number | null;
  totalSolveMs: number;
  totalReviewMs: number;
  lastStudiedAt: string;
  nextReviewAt: string | null;
  justCompletedRound: boolean;
}

export const EMPTY_QUESTION_TRACE: QuestionTraceData = {
  highlights: {},
  roundLayers: {},
  eliminatedOptions: [],
  stickyNote: "",
  svgStrokes: [],
};
