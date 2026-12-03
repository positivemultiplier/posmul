/**
 * IDEA-003: 진한 인간 실선 vs 흐린 AI 점선 가이드 (Binary · WDL · Ranking) 프로토타입 데이터
 */

export type PrototypeGameType = "BINARY" | "WDL" | "RANKING";
export type AiProviderKey = "consensus" | "gemini" | "gpt" | "claude" | "exaone";

export interface OptionMeta {
  id: string;
  label: string;
  color: string;
  humanPct: number;
  aiConsensusPct: number;
}

export interface AiModelSeries {
  key: AiProviderKey;
  label: string;
  badgeColor: string;
  /** X축 체크포인트별(오픈 → 중간 뉴스 → 마감 전) 주력 옵션 확률 추이 */
  points: Array<{
    timeIdx: number; // timeLabels의 인덱스
    stageLabel: "오픈" | "중간 뉴스" | "마감 전";
    /** 각 옵션 ID별 확률 (합계 = 100) */
    probs: Record<string, number>;
    note: string;
  }>;
}

export interface PrototypeMarketSample {
  type: PrototypeGameType;
  typeBadge: string;
  title: string;
  subtitle: string;
  newsEventIdx: number;
  newsEventLabel: string;
  timeLabels: string[];
  options: OptionMeta[];
  /** 시간순 인간 시민 확률 추이 (각 옵션 ID별 %, 합계 100) */
  humanSeries: Array<Record<string, number>>;
  /** AI 가이드 기준이 되는 대표 옵션 ID (Binary=YES, WDL/Ranking=AI 1픽) */
  primaryAiOptionId: string;
  aiModels: AiModelSeries[];
}

export const AI_PROVIDER_META: Array<{
  key: AiProviderKey;
  label: string;
  color: string;
}> = [
  { key: "consensus", label: "AI 평균", color: "#94a3b8" },
  { key: "gemini", label: "Gemini", color: "#38bdf8" },
  { key: "gpt", label: "GPT", color: "#34d399" },
  { key: "claude", label: "Claude", color: "#c084fc" },
  { key: "exaone", label: "EXAONE", color: "#fb7185" },
];

export const PROTOTYPE_MARKETS: Record<PrototypeGameType, PrototypeMarketSample> = {
  BINARY: {
    type: "BINARY",
    typeBadge: "BINARY · 양자택일",
    title: "이번 주 원/달러 환율, 장중 1,420원을 돌파할까?",
    subtitle: "인간 시민은 NO(60%) 우세, AI 평균 가이드는 YES(62%)로 의견이 갈린 대결 구간입니다.",
    newsEventIdx: 3,
    newsEventLabel: "미 CPI 지표 발표",
    timeLabels: ["D-6 오픈", "D-5", "D-4", "D-3 뉴스", "D-2", "D-1", "현재"],
    options: [
      { id: "yes", label: "돌파 (YES)", color: "#10b981", humanPct: 40, aiConsensusPct: 62 },
      { id: "no", label: "미달 (NO)", color: "#f43f5e", humanPct: 60, aiConsensusPct: 38 },
    ],
    humanSeries: [
      { yes: 52, no: 48 },
      { yes: 49, no: 51 },
      { yes: 46, no: 54 },
      { yes: 54, no: 46 },
      { yes: 45, no: 55 },
      { yes: 42, no: 58 },
      { yes: 40, no: 60 },
    ],
    primaryAiOptionId: "yes",
    aiModels: [
      {
        key: "consensus",
        label: "AI 평균",
        badgeColor: "#94a3b8",
        points: [
          { timeIdx: 0, stageLabel: "오픈", probs: { yes: 51, no: 49 }, note: "초기 중립 구간, 달러 강세 소폭 우위" },
          { timeIdx: 3, stageLabel: "중간 뉴스", probs: { yes: 65, no: 35 }, note: "CPI 상회 직후 4대 AI 평균 YES 65%로 급상승" },
          { timeIdx: 6, stageLabel: "마감 전", probs: { yes: 62, no: 38 }, note: "외환당국 구두개입 반영해 62%로 소폭 조정" },
        ],
      },
      {
        key: "gemini",
        label: "Gemini",
        badgeColor: "#38bdf8",
        points: [
          { timeIdx: 0, stageLabel: "오픈", probs: { yes: 54, no: 46 }, note: "미 국채금리 상승 추세 반영" },
          { timeIdx: 3, stageLabel: "중간 뉴스", probs: { yes: 71, no: 29 }, note: "CPI 발표 직후 단기 오버슈팅 확률 71% 상향" },
          { timeIdx: 6, stageLabel: "마감 전", probs: { yes: 68, no: 32 }, note: "아시아 통화 동반 약세 근거 유지" },
        ],
      },
      {
        key: "gpt",
        label: "GPT",
        badgeColor: "#34d399",
        points: [
          { timeIdx: 0, stageLabel: "오픈", probs: { yes: 48, no: 52 }, note: "1,420원 심리적 저항선 부담 반영" },
          { timeIdx: 3, stageLabel: "중간 뉴스", probs: { yes: 62, no: 38 }, note: "연준 금리 동결 장기화 시그널 반영" },
          { timeIdx: 6, stageLabel: "마감 전", probs: { yes: 58, no: 42 }, note: "수출 네고 물량 출회 가능성으로 58% 하향" },
        ],
      },
      {
        key: "claude",
        label: "Claude",
        badgeColor: "#c084fc",
        points: [
          { timeIdx: 0, stageLabel: "오픈", probs: { yes: 52, no: 48 }, note: "거시 변동성 구간, 보수적 상방 우위" },
          { timeIdx: 3, stageLabel: "중간 뉴스", probs: { yes: 67, no: 33 }, note: "실질금리 스프레드 확대 근거로 상향" },
          { timeIdx: 6, stageLabel: "마감 전", probs: { yes: 66, no: 34 }, note: "장중 터치 기준 66% 유지" },
        ],
      },
      {
        key: "exaone",
        label: "EXAONE",
        badgeColor: "#fb7185",
        points: [
          { timeIdx: 0, stageLabel: "오픈", probs: { yes: 50, no: 50 }, note: "국내 외환시장 수급 균형 진단" },
          { timeIdx: 3, stageLabel: "중간 뉴스", probs: { yes: 60, no: 40 }, note: "국내 외국인 주식 순매도 연계 상향" },
          { timeIdx: 6, stageLabel: "마감 전", probs: { yes: 56, no: 44 }, note: "한국은행 개입 경계감 가장 강하게 반영(56%)" },
        ],
      },
    ],
  },

  WDL: {
    type: "WDL",
    typeBadge: "WDL · 3지선다",
    title: "차기 한국은행 금융통화위원회, 기준금리 결정은?",
    subtitle: "시민은 '동결(55%)' 쏠림인 반면, AI 가이드는 '인상(35%)' 가능성을 10%p 더 높게 경계합니다.",
    newsEventIdx: 3,
    newsEventLabel: "가계부채 속보치 공개",
    timeLabels: ["D-6 오픈", "D-5", "D-4", "D-3 뉴스", "D-2", "D-1", "현재"],
    options: [
      { id: "hike", label: "인상 (+25bp)", color: "#10b981", humanPct: 25, aiConsensusPct: 35 },
      { id: "hold", label: "동결 (유지)", color: "#f59e0b", humanPct: 55, aiConsensusPct: 45 },
      { id: "cut", label: "인하 (-25bp)", color: "#f43f5e", humanPct: 20, aiConsensusPct: 20 },
    ],
    humanSeries: [
      { hike: 20, hold: 50, cut: 30 },
      { hike: 21, hold: 52, cut: 27 },
      { hike: 22, hold: 54, cut: 24 },
      { hike: 28, hold: 52, cut: 20 },
      { hike: 26, hold: 54, cut: 20 },
      { hike: 25, hold: 55, cut: 20 },
      { hike: 25, hold: 55, cut: 20 },
    ],
    primaryAiOptionId: "hold",
    aiModels: [
      {
        key: "consensus",
        label: "AI 평균",
        badgeColor: "#94a3b8",
        points: [
          { timeIdx: 0, stageLabel: "오픈", probs: { hike: 22, hold: 56, cut: 22 }, note: "초기 동결 우세" },
          { timeIdx: 3, stageLabel: "중간 뉴스", probs: { hike: 34, hold: 46, cut: 20 }, note: "가계부채 급증 뉴스 후 동결 확률 10%p 하향" },
          { timeIdx: 6, stageLabel: "마감 전", probs: { hike: 35, hold: 45, cut: 20 }, note: "동결 1픽 유지하되 인상 경계 35% 유지" },
        ],
      },
      {
        key: "gemini",
        label: "Gemini",
        badgeColor: "#38bdf8",
        points: [
          { timeIdx: 0, stageLabel: "오픈", probs: { hike: 20, hold: 58, cut: 22 }, note: "내수 둔화 반영 동결 58%" },
          { timeIdx: 3, stageLabel: "중간 뉴스", probs: { hike: 32, hold: 48, cut: 20 }, note: "수도권 주담대 지표로 동결 비중 축소" },
          { timeIdx: 6, stageLabel: "마감 전", probs: { hike: 34, hold: 46, cut: 20 }, note: "동결 46% 1순위" },
        ],
      },
      {
        key: "gpt",
        label: "GPT",
        badgeColor: "#34d399",
        points: [
          { timeIdx: 0, stageLabel: "오픈", probs: { hike: 25, hold: 55, cut: 20 }, note: "연준 보조 맞추기 동결 우세" },
          { timeIdx: 3, stageLabel: "중간 뉴스", probs: { hike: 36, hold: 44, cut: 20 }, note: "환율·부채 동시 압박 반영" },
          { timeIdx: 6, stageLabel: "마감 전", probs: { hike: 38, hold: 42, cut: 20 }, note: "인상 38%까지 추격" },
        ],
      },
      {
        key: "claude",
        label: "Claude",
        badgeColor: "#c084fc",
        points: [
          { timeIdx: 0, stageLabel: "오픈", probs: { hike: 21, hold: 57, cut: 22 }, note: "물가 경로 안정 근거" },
          { timeIdx: 3, stageLabel: "중간 뉴스", probs: { hike: 33, hold: 47, cut: 20 }, note: "소수의견 인상 등장 가능성 반영" },
          { timeIdx: 6, stageLabel: "마감 전", probs: { hike: 33, hold: 47, cut: 20 }, note: "동결 47% 유지" },
        ],
      },
      {
        key: "exaone",
        label: "EXAONE",
        badgeColor: "#fb7185",
        points: [
          { timeIdx: 0, stageLabel: "오픈", probs: { hike: 22, hold: 54, cut: 24 }, note: "국내 자영업 연체율 부담 감안" },
          { timeIdx: 3, stageLabel: "중간 뉴스", probs: { hike: 35, hold: 45, cut: 20 }, note: "금융안정 발언 톤 강경화 반영" },
          { timeIdx: 6, stageLabel: "마감 전", probs: { hike: 35, hold: 45, cut: 20 }, note: "동결 45% · 인상 35% 팽팽" },
        ],
      },
    ],
  },

  RANKING: {
    type: "RANKING",
    typeBadge: "RANKING · 5파전 순위",
    title: "이번 주말 한국 박스오피스 1위(KOBIS 관객 수) 작품은?",
    subtitle: "시민 1위는 '작품 A(42%)'지만, AI 4대 모델은 예매율 추세로 '작품 B(45%)'의 역전을 점칩니다!",
    newsEventIdx: 3,
    newsEventLabel: "금요일 오후 예매율 역전",
    timeLabels: ["월 오픈", "화", "수", "목 시사회", "금 오후", "토 오전", "현재"],
    options: [
      { id: "movieA", label: "후보 A · 서울의 겨울", color: "#38bdf8", humanPct: 42, aiConsensusPct: 34 },
      { id: "movieB", label: "후보 B · 네온 사피엔스", color: "#f59e0b", humanPct: 28, aiConsensusPct: 45 },
      { id: "movieC", label: "후보 C · 마지막 항해", color: "#a855f7", humanPct: 16, aiConsensusPct: 12 },
      { id: "movieD", label: "후보 D · 패밀리 런", color: "#10b981", humanPct: 9, aiConsensusPct: 6 },
      { id: "movieE", label: "후보 E · 기타 신작", color: "#64748b", humanPct: 5, aiConsensusPct: 3 },
    ],
    humanSeries: [
      { movieA: 48, movieB: 20, movieC: 18, movieD: 9, movieE: 5 },
      { movieA: 47, movieB: 22, movieC: 17, movieD: 9, movieE: 5 },
      { movieA: 45, movieB: 24, movieC: 17, movieD: 9, movieE: 5 },
      { movieA: 44, movieB: 26, movieC: 16, movieD: 9, movieE: 5 },
      { movieA: 43, movieB: 27, movieC: 16, movieD: 9, movieE: 5 },
      { movieA: 42, movieB: 28, movieC: 16, movieD: 9, movieE: 5 },
      { movieA: 42, movieB: 28, movieC: 16, movieD: 9, movieE: 5 },
    ],
    primaryAiOptionId: "movieB",
    aiModels: [
      {
        key: "consensus",
        label: "AI 평균",
        badgeColor: "#94a3b8",
        points: [
          { timeIdx: 0, stageLabel: "오픈", probs: { movieA: 44, movieB: 26, movieC: 16, movieD: 9, movieE: 5 }, note: "개봉 전 인지도는 A 우세" },
          { timeIdx: 3, stageLabel: "중간 뉴스", probs: { movieA: 37, movieB: 39, movieC: 14, movieD: 6, movieE: 4 }, note: "시사회 호평 직후 B가 1위 추월" },
          { timeIdx: 6, stageLabel: "마감 전", probs: { movieA: 34, movieB: 45, movieC: 12, movieD: 6, movieE: 3 }, note: "금요일 예매율 가속 반영 → AI 1픽 B(45%)" },
        ],
      },
      {
        key: "gemini",
        label: "Gemini",
        badgeColor: "#38bdf8",
        points: [
          { timeIdx: 0, stageLabel: "오픈", probs: { movieA: 42, movieB: 28, movieC: 16, movieD: 9, movieE: 5 }, note: "초기 A 우세" },
          { timeIdx: 3, stageLabel: "중간 뉴스", probs: { movieA: 35, movieB: 42, movieC: 13, movieD: 6, movieE: 4 }, note: "유튜브 리뷰 급증 시그널 포착" },
          { timeIdx: 6, stageLabel: "마감 전", probs: { movieA: 32, movieB: 48, movieC: 11, movieD: 6, movieE: 3 }, note: "B 48% 단독 1위 예측" },
        ],
      },
      {
        key: "gpt",
        label: "GPT",
        badgeColor: "#34d399",
        points: [
          { timeIdx: 0, stageLabel: "오픈", probs: { movieA: 46, movieB: 24, movieC: 16, movieD: 9, movieE: 5 }, note: "스크린 수 우위 A 평가" },
          { timeIdx: 3, stageLabel: "중간 뉴스", probs: { movieA: 39, movieB: 37, movieC: 14, movieD: 6, movieE: 4 }, note: "격차 급축소" },
          { timeIdx: 6, stageLabel: "마감 전", probs: { movieA: 36, movieB: 43, movieC: 12, movieD: 6, movieE: 3 }, note: "B 43% 역전 예측" },
        ],
      },
      {
        key: "claude",
        label: "Claude",
        badgeColor: "#c084fc",
        points: [
          { timeIdx: 0, stageLabel: "오픈", probs: { movieA: 45, movieB: 25, movieC: 16, movieD: 9, movieE: 5 }, note: "균형 평가" },
          { timeIdx: 3, stageLabel: "중간 뉴스", probs: { movieA: 37, movieB: 39, movieC: 14, movieD: 6, movieE: 4 }, note: "CGV 골든에그 지수 96% 반영" },
          { timeIdx: 6, stageLabel: "마감 전", probs: { movieA: 35, movieB: 44, movieC: 12, movieD: 6, movieE: 3 }, note: "B 44% 우세" },
        ],
      },
      {
        key: "exaone",
        label: "EXAONE",
        badgeColor: "#fb7185",
        points: [
          { timeIdx: 0, stageLabel: "오픈", probs: { movieA: 43, movieB: 27, movieC: 16, movieD: 9, movieE: 5 }, note: "국내 커뮤니티 화제성 분석" },
          { timeIdx: 3, stageLabel: "중간 뉴스", probs: { movieA: 37, movieB: 38, movieC: 15, movieD: 6, movieE: 4 }, note: "입소문 지수 B 1위 전환" },
          { timeIdx: 6, stageLabel: "마감 전", probs: { movieA: 33, movieB: 45, movieC: 13, movieD: 6, movieE: 3 }, note: "B 45% 1위 예측" },
        ],
      },
    ],
  },
};

export interface AiLeagueRow {
  rank: number;
  name: string;
  isHuman?: boolean;
  badge: string;
  winRatePct: number;
  brierScore: number;
  virtualPmp: number;
  color: string;
}

export const AI_SPARRING_LEAGUE: AiLeagueRow[] = [
  { rank: 1, name: "PosMul 상위 10% 시민 (슈퍼포캐스터)", isHuman: true, badge: "인간 리그", winRatePct: 79, brierScore: 0.12, virtualPmp: 142500, color: "#fbbf24" },
  { rank: 2, name: "LG EXAONE", badge: "AI 스파링", winRatePct: 74, brierScore: 0.14, virtualPmp: 128400, color: "#fb7185" },
  { rank: 3, name: "Google Gemini", badge: "AI 스파링", winRatePct: 71, brierScore: 0.16, virtualPmp: 119200, color: "#38bdf8" },
  { rank: 4, name: "Anthropic Claude", badge: "AI 스파링", winRatePct: 69, brierScore: 0.17, virtualPmp: 114500, color: "#c084fc" },
  { rank: 5, name: "OpenAI GPT", badge: "AI 스파링", winRatePct: 66, brierScore: 0.19, virtualPmp: 108000, color: "#34d399" },
];
