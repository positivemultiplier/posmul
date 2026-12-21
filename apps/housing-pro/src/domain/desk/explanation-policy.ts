import type {
  AttemptHistoryItem,
  DeskQuestionItem,
  OptionVerdict,
  QuestionHighlightMap,
  SvgStroke,
} from "./desk-types";
import { extractBoxSubItems, inferBoxItemCorrectness, isBoxCombinationOptions } from "@/lib/box-items";
import { extractSubjectiveSlots, gradeSubjectiveBySlots } from "@/lib/subjective-answer";

/**
 * 태블릿 스터디 데스크 정밀 해설 정책 (외부 의존성 0 순수 모듈)
 * - 과거 규칙 파서가 넣은 껍데기 문구("핵심 요건 불일치 오답 선지입니다" 등)를 검출
 * - RAG(2차 30단원 법령 원문) + Gemini AI 정밀 해설 캐시 필요 여부 판정
 */

export interface DeskOptionExplainEntry {
  summary: string;
  citation?: string | null;
}

export interface DeskBoxItemExplainEntry {
  isTrue: boolean;
  summary: string;
  citation?: string | null;
}

export interface DeskDetailedExplanation {
  coreTakeaway: string;
  /** 객관식 1~5번 선지별 구체 교정 해설 ("1".."5") */
  optionExplains: Record<string, DeskOptionExplainEntry>;
  /** 조합형 <보기> ㄱ~ㅁ 항목별 정오 해설 ("ㄱ".."ㅁ") */
  boxItemExplains?: Record<string, DeskBoxItemExplainEntry>;
  /** 2차 주관식 정답 도출 법령 근거 + 혼동 키워드 비교 */
  subjectiveExplain?: string | null;
  /** 비로그인·AI 오프라인 시 해당 단원 공식 법령 요약 발췌 */
  theoryExcerpt?: string | null;
  generatedBy: "ai" | "db" | "theory_fallback";
  updatedAt: string;
}

const GENERIC_PLACEHOLDER_PATTERNS: ReadonlyArray<RegExp> = [
  /핵심\s*요건\s*불일치/,
  /법령·이론\s*기준에\s*부합하는\s*옳은\s*선지/,
  /바꿔치기\s*함정\s*여부를\s*확인하세요/,
  /함정\s*여부를\s*확인하세요/,
  /기준에\s*부합하는\s*옳은\s*내용입니다/,
  /법령\s*기준과\s*일치합니다/,
  /^(오답|정답)\s*선지입니다\.?$/,
];

/**
 * 과거 규칙 파서가 생성한 껍데기/기계적 템플릿 해설인지 판별합니다.
 */
export function isGenericPlaceholderSummary(text: string | null | undefined): boolean {
  const clean = (text ?? "").trim();
  if (clean.length < 20) return true;
  return GENERIC_PLACEHOLDER_PATTERNS.some((re) => re.test(clean));
}

/**
 * 채점 직후 /api/desk/explain을 호출해 정밀 해설을 보강해야 하는 문항인지 판정합니다.
 */
export function needsRichExplanation(params: {
  questionType: "OBJECTIVE" | "SUBJECTIVE";
  isBoxCombo: boolean;
  options: Array<{ trapSummary: string | null }>;
  detailedExplanation: DeskDetailedExplanation | null;
}): boolean {
  const { questionType, isBoxCombo, options, detailedExplanation } = params;

  if (detailedExplanation && detailedExplanation.generatedBy !== "theory_fallback") {
    if (isBoxCombo) {
      const hasBox =
        Boolean(detailedExplanation.boxItemExplains) &&
        Object.keys(detailedExplanation.boxItemExplains ?? {}).length >= 2;
      if (hasBox) return false;
    } else if (questionType === "SUBJECTIVE") {
      if ((detailedExplanation.subjectiveExplain ?? "").trim().length >= 20) return false;
    } else {
      if (Object.keys(detailedExplanation.optionExplains ?? {}).length >= 2) return false;
    }
  }

  if (questionType === "SUBJECTIVE") return true;
  if (isBoxCombo) return true;
  if (options.length === 0) return true;

  const placeholderCount = options.filter((o) => isGenericPlaceholderSummary(o.trapSummary)).length;
  return placeholderCount >= Math.ceil(options.length / 2);
}

/**
 * DB metadata JSONB에서 안전하게 DeskDetailedExplanation을 추출합니다.
 */
export function parseStoredDetailedExplanation(
  metadata: Record<string, unknown> | null | undefined
): DeskDetailedExplanation | null {
  const raw = metadata?.detailed_explanation;
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.coreTakeaway !== "string" || !obj.coreTakeaway.trim()) return null;
  const genBy =
    obj.generatedBy === "ai" || obj.generatedBy === "db" || obj.generatedBy === "theory_fallback"
      ? obj.generatedBy
      : "db";
  return {
    coreTakeaway: obj.coreTakeaway,
    optionExplains:
      obj.optionExplains && typeof obj.optionExplains === "object"
        ? (obj.optionExplains as Record<string, DeskOptionExplainEntry>)
        : {},
    boxItemExplains:
      obj.boxItemExplains && typeof obj.boxItemExplains === "object"
        ? (obj.boxItemExplains as Record<string, DeskBoxItemExplainEntry>)
        : undefined,
    subjectiveExplain: typeof obj.subjectiveExplain === "string" ? obj.subjectiveExplain : null,
    theoryExcerpt: typeof obj.theoryExcerpt === "string" ? obj.theoryExcerpt : null,
    generatedBy: genBy,
    updatedAt: typeof obj.updatedAt === "string" ? obj.updatedAt : new Date().toISOString(),
  };
}

/**
 * 문항 제출 시 일반 5지선다 vs 조합형(ㄱ·ㄴ·ㄷ·ㄹ)에 맞춰 실제 판정 맵(effectiveVerdicts)과 정오 맵을 정규화합니다.
 */
export function buildSubmissionVerdictMaps(params: {
  question: DeskQuestionItem;
  optionVerdicts: Record<string, OptionVerdict>;
  boxVerdicts: Record<string, OptionVerdict>;
}): {
  isBoxCombo: boolean;
  optIdsByNum: Record<number, string>;
  optCorrectMap: Record<string, boolean>;
  effectiveVerdicts: Record<string, OptionVerdict>;
} {
  const { question, optionVerdicts, boxVerdicts } = params;
  const optIdsByNum: Record<number, string> = {};
  const optCorrectMap: Record<string, boolean> = {};
  for (const o of question.options) {
    optIdsByNum[o.optionNumber] = o.id;
    optCorrectMap[o.id] = o.isCorrect;
  }

  const boxItems = question.questionType === "OBJECTIVE" ? extractBoxSubItems(question.boxContent) : [];
  const isBoxCombo =
    question.questionType === "OBJECTIVE" &&
    boxItems.length >= 2 &&
    isBoxCombinationOptions(question.options);

  if (!isBoxCombo) {
    return { isBoxCombo: false, optIdsByNum, optCorrectMap, effectiveVerdicts: optionVerdicts };
  }

  const boxActual = inferBoxItemCorrectness(
    question.questionText,
    boxItems,
    question.options,
    question.correctOptions,
    question.isNegativeQuestion
  );
  const effectiveVerdicts: Record<string, OptionVerdict> = {};
  if (boxActual) {
    for (const [lbl, v] of Object.entries(boxVerdicts)) {
      if (typeof boxActual[lbl] === "boolean") {
        effectiveVerdicts[`box:${lbl}`] = v;
        optCorrectMap[`box:${lbl}`] = boxActual[lbl];
      }
    }
  }
  return { isBoxCombo: true, optIdsByNum, optCorrectMap, effectiveVerdicts };
}

/**
 * 객관식·주관식 문항의 정오답을 일관되게 채점합니다.
 */
export function gradeDeskQuestion(
  question: DeskQuestionItem,
  selectedOption: number | null,
  subjectiveInput: string
): boolean {
  if (question.questionType === "OBJECTIVE") {
    return selectedOption !== null && question.correctOptions.includes(selectedOption);
  }
  const slots = extractSubjectiveSlots(
    question.subjectiveAnswer,
    question.questionText,
    question.boxContent
  );
  return Boolean(gradeSubjectiveBySlots(subjectiveInput, question.subjectiveAnswer, slots).isAllCorrect);
}

/**
 * 제출 직후 로컬 문항 목록의 히스토리와 회독 흔적 레이어를 불변 갱신합니다.
 */
export function appendAttemptToQuestionList(params: {
  questions: DeskQuestionItem[];
  questionId: string;
  historyItem: AttemptHistoryItem;
  highlights: QuestionHighlightMap;
  eliminatedOptions: number[];
  stickyNote: string;
  svgStrokes: SvgStroke[];
}): DeskQuestionItem[] {
  const { questions, questionId, historyItem, highlights, eliminatedOptions, stickyNote, svgStrokes } = params;
  return questions.map((q) =>
    q.id !== questionId
      ? q
      : {
          ...q,
          history: [historyItem, ...q.history],
          trace: {
            highlights,
            roundLayers: { ...q.trace.roundLayers, [String(historyItem.attemptNo)]: highlights },
            eliminatedOptions,
            stickyNote,
            svgStrokes,
          },
        }
  );
}

/**
 * AI/RAG 상세 해설이 로드되었을 때 문항과 선지 요약에 불변 반영합니다.
 */
export function applyExplanationToQuestionList(
  questions: DeskQuestionItem[],
  questionId: string,
  explanation: DeskDetailedExplanation
): DeskQuestionItem[] {
  return questions.map((q) =>
    q.id !== questionId
      ? q
      : {
          ...q,
          detailedExplanation: explanation,
          options: q.options.map((o) => {
            const gen = explanation.optionExplains[String(o.optionNumber)];
            return gen ? { ...o, trapSummary: gen.summary, legalCitation: gen.citation || o.legalCitation } : o;
          }),
        }
  );
}

/**
 * 이전 회독 형광펜 오버레이로 표시할 하이라이트 맵을 선택합니다.
 */
export function resolveOverlayHighlights(
  question: DeskQuestionItem | null,
  compareAttemptId: string | null
): QuestionHighlightMap | null {
  if (!question) return null;
  if (compareAttemptId) {
    return question.history.find((h) => h.id === compareAttemptId)?.snapshotHighlights ?? null;
  }
  const latestSnap = question.history[0]?.snapshotHighlights;
  if (latestSnap && Object.keys(latestSnap).length > 0) return latestSnap;
  return Object.keys(question.trace.highlights).length > 0 && question.history.length > 0
    ? question.trace.highlights
    : null;
}
