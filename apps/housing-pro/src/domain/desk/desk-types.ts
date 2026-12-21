import type {
  LawStatus,
  MarkStatus,
  OriginalQuestionSnapshot,
  OxCitationItem,
} from "@/app/actions/exam-study.actions";

export type DeskConfidence = "SURE" | "UNSURE" | "GUESS";

export type DeskDiagnosis =
  | "REAL_SKILL"
  | "SLOW_CORRECT"
  | "DISGUISED_CORRECT"
  | "DANGEROUS_ILLUSION"
  | "UNLEARNED";

export type DeskMode = "AUTOPILOT" | "CHAPTER" | "WEAK_DRILL" | "SUBJECTIVE";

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
}

export interface DeskChapterOption {
  detailCode: string;
  subject: string;
  subjectShort: string;
  title: string;
  globalOrder: number;
  totalQuestions: number;
  solvedCount: number;
  weakCount: number;
}

export const EMPTY_QUESTION_TRACE: QuestionTraceData = {
  highlights: {},
  roundLayers: {},
  eliminatedOptions: [],
  stickyNote: "",
  svgStrokes: [],
};
