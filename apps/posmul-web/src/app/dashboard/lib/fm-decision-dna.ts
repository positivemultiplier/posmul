/**
 * PosMul Decision DNA (FM 풋볼매니저 스타일 24개 세부 스탯 · 6각형 레이더 · 행동 기반 4축 16유형)
 * IDEA-001 프로토타입 계산 엔진
 */

export interface FmDetailStat {
  key: string;
  label: string;
  /** 1~20 FM 스케일 (null = 아직 미측정/스카우팅 전 '?') */
  value: number | null;
  /** 전월 대비 변화 (+1 이상 초록 ↗, -1 이하 로즈 ↘, 0 유지) */
  delta: number;
  /** 산출 근거 1줄 설명 */
  sourceHint: string;
}

export interface FmHexAxis {
  key: "insight" | "calibration" | "deliberation" | "contrarian" | "conviction" | "altruism";
  label: string;
  /** 0~99 레이더 스케일 */
  score: number;
}

export interface FmInterestSlice {
  key: string;
  label: string;
  /** 프로필에 설정한 선언 관심 여부 */
  declared: boolean;
  /** 실제 행동(예측 참여) 비중 % */
  actualPct: number;
  count: number;
}

export interface FmPlayerTrait {
  id: string;
  title: string;
  desc: string;
  tone: "emerald" | "sky" | "amber" | "purple" | "rose";
}

export interface FmDecisionTypeInfo {
  code: string; // 예: DCAS
  title: string;
  tagline: string;
  rivalCode: string;
  axes: [
    { left: string; right: string; pick: "L" | "R"; ratio: number },
    { left: string; right: string; pick: "L" | "R"; ratio: number },
    { left: string; right: string; pick: "L" | "R"; ratio: number },
    { left: string; right: string; pick: "L" | "R"; ratio: number },
  ];
}

export interface FmDecisionDnaProfile {
  isSamplePreview?: boolean;
  overallRating: number; // 0~99 OVR
  scoutedCount: number; // 해금된 세부 스탯 수 (최대 24)
  totalStatCount: number; // 24
  decisionType: FmDecisionTypeInfo;
  hexAxes: FmHexAxis[];
  analytical: FmDetailStat[]; // 8개
  mental: FmDetailStat[]; // 8개
  impact: FmDetailStat[]; // 8개
  traits: FmPlayerTrait[];
  interestSpectrum: FmInterestSlice[];
  interestGapNote: string | null;
}

export interface FmDnaRawInputs {
  settledCount: number;
  winCount: number;
  winRate: number; // 0~1
  averageConfidence: number; // 0~1
  averageBrierScore: number; // 0~1
  calibrationGap: number; // -1~1
  skillWeight: number;
  brierHistory: Array<{
    brierScore: number;
    isCorrect: boolean;
    confidence: number;
  }>;
  telemetryRows: Array<{
    viewed_briefing?: boolean | null;
    viewed_ai_forecasts?: boolean | null;
    deliberation_sec?: number | null;
    option_prob_at_time?: number | null;
    stake_conviction_ratio?: number | null;
  }>;
  challengeCount: number;
  forumPostsCount: number;
  totalPmcDonated: number;
  donationCount: number;
  declaredDomains: string[];
  predictionCategories: string[];
  activeDaysCount: number;
}

const DECISION_TYPE_CATALOG: Record<
  string,
  { title: string; tagline: string; rivalCode: string }
> = {
  DCAS: {
    title: "고독한 월가의 저격수",
    tagline: "브리핑을 끝까지 파고들어 대중과 반대로 강하게 꽂는 냉철한 승부사",
    rivalCode: "IMBW",
  },
  DCAW: {
    title: "역발상 소셜 전략가",
    tagline: "남들이 놓친 진실을 집요하게 파헤쳐 공익 임팩트로 연결하는 개척자",
    rivalCode: "IMBS",
  },
  DCBS: {
    title: "정밀한 팩트 감별사",
    tagline: "다수 의견에 휩쓸리지 않고 차분히 확률을 조율하는 슈퍼포캐스터",
    rivalCode: "IMAW",
  },
  DCBW: {
    title: "조용한 현자형 기부자",
    tagline: "깊은 숙의와 독립적 시각으로 꾸준히 공익 재원을 쌓는 균형가",
    rivalCode: "IMAS",
  },
  DMAS: {
    title: "대세를 읽는 승부사",
    tagline: "데이터로 흐름을 검증한 뒤 확신이 서면 과감히 승부를 거는 리더",
    rivalCode: "ICBW",
  },
  DMAW: {
    title: "선한 영향력의 지휘관",
    tagline: "정확한 맥락 분석과 결단력으로 동네 나눔을 이끄는 행동가",
    rivalCode: "ICBS",
  },
  DMBS: {
    title: "완벽주의 브라이어 장인",
    tagline: "철저한 브리핑 검증과 안정적인 분산으로 꾸준히 상위권을 지키는 분석가",
    rivalCode: "ICAW",
  },
  DMBW: {
    title: "팩트로 세상을 바꾸는 전략가",
    tagline: "차분한 숙의와 따뜻한 나눔을 겸비한 PosMul의 정석 주권시민",
    rivalCode: "ICAS",
  },
  ICAS: {
    title: "번개 같은 역발상 승부사",
    tagline: "직관으로 남다른 각도를 포착해 한 방에 판을 뒤집는 야생마",
    rivalCode: "DMBW",
  },
  ICAW: {
    title: "의협심 강한 모험가",
    tagline: "과감한 역배 직관으로 얻은 성과를 아낌없이 나누는 의리파",
    rivalCode: "DMBS",
  },
  ICBS: {
    title: "유연한 감각파 스카우터",
    tagline: "빠른 눈치로 소수 시그널을 포착하면서도 리스크를 관리하는 실속파",
    rivalCode: "DMAW",
  },
  ICBW: {
    title: "자유로운 영혼의 나눔가",
    tagline: "틀에 갇히지 않은 직관과 따뜻한 시선으로 세상을 보는 크리에이터",
    rivalCode: "DMAS",
  },
  IMAS: {
    title: "스피드 트렌드 서퍼",
    tagline: "대중의 에너지를 단숨에 캐치해 챌린지·실시간 판을 흔드는 승부사",
    rivalCode: "DCBW",
  },
  IMAW: {
    title: "열정 넘치는 동네 분위기메이커",
    tagline: "빠른 참여와 화끈한 나눔으로 커뮤니티에 활력을 불어넣는 리더",
    rivalCode: "DCBS",
  },
  IMBS: {
    title: "안정적인 흐름 포착가",
    tagline: "대중 컨센서스를 빠르게 읽고 무리 없이 점수를 쌓는 스마트 플레이어",
    rivalCode: "DCAW",
  },
  IMBW: {
    title: "트렌드를 읽는 따뜻한 동네 리더",
    tagline: "부담 없이 소통하고 즐기며 꾸준히 선한 영향력을 전파하는 시민",
    rivalCode: "DCAS",
  },
};

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

/**
 * 베이지안 수축(Prior Shrinkage): 신입 10점 출발, 표본이 쌓여야 18~20(월드클래스) 도달
 */
function shrinkToFm20(raw0to1: number, sampleCount: number, prior = 10, k = 5): number | null {
  if (sampleCount <= 0) return null;
  const raw20 = 1 + clamp(raw0to1, 0, 1) * 19;
  const shrunk = (sampleCount * raw20 + k * prior) / (sampleCount + k);
  return Math.round(clamp(shrunk, 1, 20));
}

function avgStats(stats: FmDetailStat[]): number {
  const valid = stats.map((s) => s.value).filter((v): v is number => v !== null);
  if (valid.length === 0) return 50;
  const mean20 = valid.reduce((a, b) => a + b, 0) / valid.length;
  return Math.round(clamp((mean20 / 20) * 99, 10, 99));
}

function normalizeCategory(raw: string): { key: string; label: string } {
  const up = raw.toUpperCase();
  if (up.includes("INVEST") || up.includes("ECON")) return { key: "INVEST", label: "경제·금융" };
  if (up.includes("SPORT")) return { key: "SPORTS", label: "스포츠" };
  if (up.includes("ENTER") || up.includes("CULTURE")) return { key: "ENTERTAINMENT", label: "엔터·콘텐츠" };
  if (up.includes("POLITIC") || up.includes("POLICY")) return { key: "POLITICS", label: "정책·입법" };
  if (up.includes("CONSUME") || up.includes("USER")) return { key: "USER_PROPOSED", label: "소비·라이프" };
  return { key: "USER_PROPOSED", label: "소비·라이프" };
}

export function buildFmDecisionDna(input: FmDnaRawInputs): FmDecisionDnaProfile {
  const nSettled = input.settledCount;
  const nTel = input.telemetryRows.length;

  // 텔레메트리 파생 지표
  const briefingRate =
    nTel > 0
      ? input.telemetryRows.filter((r) => Boolean(r.viewed_briefing)).length / nTel
      : 0;
  const aiViewRate =
    nTel > 0
      ? input.telemetryRows.filter((r) => Boolean(r.viewed_ai_forecasts)).length / nTel
      : 0;
  const avgDelibSec =
    nTel > 0
      ? input.telemetryRows.reduce((s, r) => s + Number(r.deliberation_sec || 0), 0) / nTel
      : 0;
  const probs = input.telemetryRows
    .map((r) => Number(r.option_prob_at_time))
    .filter((v) => Number.isFinite(v) && v > 0 && v <= 1);
  const avgChosenProb =
    probs.length > 0 ? probs.reduce((a, b) => a + b, 0) / probs.length : 0.55;
  const contrarianRaw = clamp(1 - avgChosenProb, 0, 1);

  const convs = input.telemetryRows
    .map((r) => Number(r.stake_conviction_ratio))
    .filter((v) => Number.isFinite(v) && v > 0);
  const avgConviction =
    convs.length > 0 ? convs.reduce((a, b) => a + b, 0) / convs.length : 0.15;

  // Brier 표준편차 기반 일관성
  let consistencyRaw = 0.6;
  if (input.brierHistory.length >= 2) {
    const scores = input.brierHistory.map((h) => h.brierScore);
    const mean = scores.reduce((a, b) => a + b, 0) / scores.length;
    const variance = scores.reduce((a, b) => a + (b - mean) ** 2, 0) / scores.length;
    consistencyRaw = clamp(1 - Math.sqrt(variance) * 2.5, 0, 1);
  }

  // 카테고리 커버리지
  const uniqueCats = new Set(input.predictionCategories.map((c) => normalizeCategory(c).key));
  const coverageRaw = clamp(uniqueCats.size / 5, 0, 1);

  // 1. 분석·지성 스탯 (8개)
  const analytical: FmDetailStat[] = [
    {
      key: "precision",
      label: "예측 정밀도",
      value: shrinkToFm20(1 - input.averageBrierScore, nSettled),
      delta: nSettled >= 3 && input.averageBrierScore <= 0.18 ? 1 : 0,
      sourceHint: "정산된 게임의 Brier Score 정밀도",
    },
    {
      key: "calibration",
      label: "확률 보정력",
      value: shrinkToFm20(1 - Math.abs(input.calibrationGap) * 2, nSettled),
      delta: nSettled >= 3 && Math.abs(input.calibrationGap) <= 0.08 ? 1 : 0,
      sourceHint: "내 확신도와 실제 적중률의 일치 정도",
    },
    {
      key: "briefing",
      label: "브리핑 정독률",
      value: shrinkToFm20(briefingRate, nTel),
      delta: briefingRate >= 0.6 ? 1 : 0,
      sourceHint: "예측 전 양쪽 균형 브리핑을 열람한 비율",
    },
    {
      key: "deliberation",
      label: "숙고 깊이",
      value: shrinkToFm20(clamp(avgDelibSec / 90, 0, 1), nTel),
      delta: 0,
      sourceHint: "판단 전 평균 숙고 시간 (decision_telemetry)",
    },
    {
      key: "earlyBird",
      label: "선제 포착력",
      value: shrinkToFm20(clamp((input.skillWeight - 0.6) / 1.1, 0, 1), nSettled),
      delta: 0,
      sourceHint: "초기 시그널 포착 및 스킬 가중치",
    },
    {
      key: "coverage",
      label: "다분야 커버리지",
      value: shrinkToFm20(coverageRaw, input.predictionCategories.length),
      delta: 0,
      sourceHint: "경제·소비·정책·엔터 등 참여 분야 다양성",
    },
    {
      key: "aiVerify",
      label: "AI 비교 검증",
      value: shrinkToFm20(aiViewRate, nTel),
      delta: 0,
      sourceHint: "AI 초기 전망과 내 판단을 대조 검증한 비율",
    },
    {
      key: "trend",
      label: "트렌드 판독력",
      value: shrinkToFm20(input.winRate, nSettled),
      delta: 0,
      sourceHint: "시장 흐름·적중률 종합 지표",
    },
  ];

  // 2. 멘탈·성향 스탯 (8개)
  const mental: FmDetailStat[] = [
    {
      key: "contrarian",
      label: "역발상 배짱",
      value: shrinkToFm20(contrarianRaw, probs.length),
      delta: 0,
      sourceHint: "대중 소수파 선택 및 독립 판단 비중",
    },
    {
      key: "herdResist",
      label: "군중 저항력",
      value: shrinkToFm20(clamp(1 - Math.max(0, avgChosenProb - 0.65) * 2.5, 0, 1), probs.length),
      delta: 0,
      sourceHint: "80%+ 쏠림 구간에 무비판 추종하지 않는 성향",
    },
    {
      key: "antiOverconf",
      label: "과신 억제력",
      value: shrinkToFm20(clamp(1 - Math.max(0, input.calibrationGap) * 2.5, 0, 1), nSettled),
      delta: input.calibrationGap > 0.15 ? -1 : 0,
      sourceHint: "과도한 확신 편향을 제어하는 메타인지",
    },
    {
      key: "conviction",
      label: "승부처 결단력",
      value: shrinkToFm20(clamp(avgConviction * 3.5, 0, 1), convs.length),
      delta: 0,
      sourceHint: "보유 PMP 대비 확신 구간의 결단 비중",
    },
    {
      key: "challenge",
      label: "챌린지 투지",
      value: shrinkToFm20(clamp(input.challengeCount / 8, 0, 1), input.challengeCount),
      delta: input.challengeCount >= 2 ? 1 : 0,
      sourceHint: "친구·커뮤니티 예측 대결(/challenge) 활동",
    },
    {
      key: "resilience",
      label: "연패 회복력",
      value: shrinkToFm20(clamp(input.winRate * 0.9 + 0.1, 0, 1), nSettled >= 2 ? nSettled : 0),
      delta: 0,
      sourceHint: "미적중 이후 다음 예측의 정밀도 회복력",
    },
    {
      key: "consistency",
      label: "일관성",
      value: shrinkToFm20(consistencyRaw, input.brierHistory.length >= 2 ? input.brierHistory.length : 0),
      delta: 0,
      sourceHint: "최근 정산 게임의 정밀도 안정성",
    },
    {
      key: "flexibility",
      label: "유연성",
      value: shrinkToFm20(clamp((briefingRate + (1 - Math.abs(input.calibrationGap))) / 2, 0, 1), nTel > 0 && nSettled > 0 ? nSettled : 0),
      delta: 0,
      sourceHint: "근거를 읽고 기존 편향을 교정하는 유연성",
    },
  ];

  // 3. 생태계·임팩트 스탯 (8개)
  const impact: FmDetailStat[] = [
    {
      key: "altruism",
      label: "공익 나눔력",
      value: shrinkToFm20(clamp(Math.log10(Math.max(1, input.totalPmcDonated)) / 5.5, 0, 1), input.donationCount),
      delta: input.donationCount > 0 ? 1 : 0,
      sourceHint: "누적 PMC 공익 예산 집행 지정권 행사",
    },
    {
      key: "kGoods",
      label: "K-물품 안목",
      value: shrinkToFm20(clamp(input.donationCount / 6, 0, 1), input.donationCount),
      delta: 0,
      sourceHint: "국산 K-물품 위시리스트 직배송 참여 다양성",
    },
    {
      key: "localPride",
      label: "동네 애향심",
      value: shrinkToFm20(clamp((input.donationCount + input.forumPostsCount) / 10, 0, 1), input.donationCount + input.forumPostsCount),
      delta: 0,
      sourceHint: "우리 동네(읍·면·동·시도) 랭킹 기여도",
    },
    {
      key: "forum",
      label: "공론장 기여",
      value: shrinkToFm20(clamp(input.forumPostsCount / 12, 0, 1), input.forumPostsCount),
      delta: 0,
      sourceHint: "/forum 뉴스·예산·아고라 공론 활동",
    },
    {
      key: "persuasion",
      label: "토론 설득력",
      value: shrinkToFm20(clamp(input.forumPostsCount / 15, 0, 1), input.forumPostsCount >= 2 ? input.forumPostsCount : 0),
      delta: 0,
      sourceHint: "아고라 추천 수령 및 개념글 승격 비율",
    },
    {
      key: "stamina",
      label: "꾸준함 (체력)",
      value: shrinkToFm20(clamp(input.activeDaysCount / 14, 0, 1), input.activeDaysCount),
      delta: input.activeDaysCount >= 5 ? 1 : 0,
      sourceHint: "최근 30일 활동 지속성 및 출석 리듬",
    },
    {
      key: "vertical",
      label: "버티컬 전문성",
      value: null, // Housing-Pro 등 버티컬 활동 연동 시 자동 해금
      delta: 0,
      sourceHint: "Housing-Pro 등 전문직 버티컬 연동 시 해금",
    },
    {
      key: "sponsorEye",
      label: "스폰서 감식안",
      value: null, // TimeConsume 스폰서 예측 참여 시 자동 해금
      delta: 0,
      sourceHint: "TimeConsume 스폰서 예측 참여 시 해금",
    },
  ];

  const allStats = [...analytical, ...mental, ...impact];
  const scoutedCount = allStats.filter((s) => s.value !== null).length;

  // 6각형 레이더 (0~99)
  const hexAxes: FmHexAxis[] = [
    { key: "insight", label: "통찰력", score: avgStats([analytical[0], analytical[4], analytical[7]]) },
    { key: "calibration", label: "객관성", score: avgStats([analytical[1], mental[2], mental[6]]) },
    { key: "deliberation", label: "숙의력", score: avgStats([analytical[2], analytical[3], analytical[6]]) },
    { key: "contrarian", label: "역발상", score: avgStats([mental[0], mental[1], mental[7]]) },
    { key: "conviction", label: "승부욕", score: avgStats([mental[3], mental[4], mental[5]]) },
    { key: "altruism", label: "온기", score: avgStats([impact[0], impact[1], impact[2], impact[3]]) },
  ];

  const overallRating = Math.round(
    hexAxes.reduce((sum, ax) => sum + ax.score, 0) / hexAxes.length
  );

  // 행동 기반 4축 16유형 판정
  const isDeep = briefingRate >= 0.45 || avgDelibSec >= 35;
  const isContrarian = contrarianRaw >= 0.48;
  const isAggressive = avgConviction >= 0.2 || input.challengeCount >= 2;
  const isWarm = input.donationCount >= 1 || input.totalPmcDonated >= 500;

  const code = `${isDeep ? "D" : "I"}${isContrarian ? "C" : "M"}${isAggressive ? "A" : "B"}${isWarm ? "W" : "S"}`;
  const catalogEntry = DECISION_TYPE_CATALOG[code] ?? DECISION_TYPE_CATALOG.DMBW;

  const decisionType: FmDecisionTypeInfo = {
    code,
    title: catalogEntry.title,
    tagline: catalogEntry.tagline,
    rivalCode: catalogEntry.rivalCode,
    axes: [
      { left: "D 숙의형", right: "I 직관형", pick: isDeep ? "L" : "R", ratio: Math.round(clamp(briefingRate * 100, 20, 85)) },
      { left: "C 역발상", right: "M 흐름형", pick: isContrarian ? "L" : "R", ratio: Math.round(clamp(contrarianRaw * 100, 20, 85)) },
      { left: "A 승부사", right: "B 균형형", pick: isAggressive ? "L" : "R", ratio: Math.round(clamp(avgConviction * 220, 25, 85)) },
      { left: "W 온기나눔", right: "S 실력집중", pick: isWarm ? "L" : "R", ratio: isWarm ? 68 : 35 },
    ],
  };

  // 히든 특성 자동 해금
  const traits: FmPlayerTrait[] = [];
  if (briefingRate >= 0.6 && nTel >= 2) {
    traits.push({
      id: "fact-checker",
      title: "팩트체크 광인",
      desc: "대부분의 예측 전 양쪽 균형 브리핑을 정독합니다",
      tone: "sky",
    });
  }
  if (nSettled >= 3 && input.averageBrierScore <= 0.18) {
    traits.push({
      id: "super-calibrator",
      title: "초정밀 브라이어 감각",
      desc: "확신도와 실제 적중률이 정교하게 일치합니다",
      tone: "emerald",
    });
  }
  if (contrarianRaw >= 0.52 && probs.length >= 2) {
    traits.push({
      id: "contrarian-hunter",
      title: "강심장 역발상가",
      desc: "대중 쏠림에 휩쓸리지 않고 소수파 기회를 노립니다",
      tone: "purple",
    });
  }
  if (input.challengeCount >= 2) {
    traits.push({
      id: "challenge-killer",
      title: "챌린지 승부사",
      desc: "친구·커뮤니티와의 정면 대결을 즐깁니다",
      tone: "amber",
    });
  }
  if (input.donationCount >= 1) {
    traits.push({
      id: "warm-donor",
      title: "우리동네 키다리아저씨",
      desc: "예측으로 얻은 PMC를 실제 공익 기부에 집행했습니다",
      tone: "rose",
    });
  }

  // 관심사 스펙트럼 (선언 관심 vs 실제 참여)
  const ALL_CATS = [
    { key: "INVEST", label: "경제·금융" },
    { key: "USER_PROPOSED", label: "소비·라이프" },
    { key: "ENTERTAINMENT", label: "엔터·콘텐츠" },
    { key: "SPORTS", label: "스포츠" },
    { key: "POLITICS", label: "정책·입법" },
  ];
  const counts = new Map<string, number>();
  for (const raw of input.predictionCategories) {
    const norm = normalizeCategory(raw);
    counts.set(norm.key, (counts.get(norm.key) ?? 0) + 1);
  }
  const totalPreds = input.predictionCategories.length;
  const interestSpectrum: FmInterestSlice[] = ALL_CATS.map((cat) => {
    const cnt = counts.get(cat.key) ?? 0;
    return {
      key: cat.key,
      label: cat.label,
      declared: input.declaredDomains.includes(cat.key),
      actualPct: totalPreds > 0 ? Math.round((cnt / totalPreds) * 100) : 0,
      count: cnt,
    };
  }).sort((a, b) => b.actualPct - a.actualPct);

  let interestGapNote: string | null = null;
  if (totalPreds >= 2) {
    const topActual = interestSpectrum[0];
    if (topActual && !topActual.declared && topActual.actualPct >= 30) {
      interestGapNote = `프로필엔 체크하지 않았지만, 실제 행동 데이터는 '${topActual.label}' 분야 비중이 ${topActual.actualPct}%로 가장 높습니다!`;
    } else if (topActual && topActual.actualPct > 0) {
      interestGapNote = `실제 예측 행동에서 가장 집중하는 핵심 분야는 '${topActual.label}(${topActual.actualPct}%)'입니다.`;
    }
  }

  return {
    overallRating,
    scoutedCount,
    totalStatCount: 24,
    decisionType,
    hexAxes,
    analytical,
    mental,
    impact,
    traits,
    interestSpectrum,
    interestGapNote,
  };
}

/**
 * 대표님 확인용: 데이터가 충분히 누적된 상태의 FM 완전체 미리보기 샘플
 */
export const SAMPLE_FM_DNA_PROFILE: FmDecisionDnaProfile = {
  isSamplePreview: true,
  overallRating: 84,
  scoutedCount: 22,
  totalStatCount: 24,
  decisionType: {
    code: "DCAW",
    title: "역발상 소셜 전략가",
    tagline: "남들이 놓친 진실을 집요하게 파헤쳐 공익 임팩트로 연결하는 개척자",
    rivalCode: "IMBS",
    axes: [
      { left: "D 숙의형", right: "I 직관형", pick: "L", ratio: 78 },
      { left: "C 역발상", right: "M 흐름형", pick: "L", ratio: 64 },
      { left: "A 승부사", right: "B 균형형", pick: "L", ratio: 71 },
      { left: "W 온기나눔", right: "S 실력집중", pick: "L", ratio: 82 },
    ],
  },
  hexAxes: [
    { key: "insight", label: "통찰력", score: 87 },
    { key: "calibration", label: "객관성", score: 82 },
    { key: "deliberation", label: "숙의력", score: 91 },
    { key: "contrarian", label: "역발상", score: 79 },
    { key: "conviction", label: "승부욕", score: 76 },
    { key: "altruism", label: "온기", score: 89 },
  ],
  analytical: [
    { key: "precision", label: "예측 정밀도", value: 18, delta: 2, sourceHint: "Brier Score 상위 6%" },
    { key: "calibration", label: "확률 보정력", value: 16, delta: 1, sourceHint: "과신 편향 +3%p (정교)" },
    { key: "briefing", label: "브리핑 정독률", value: 19, delta: 1, sourceHint: "최근 20게임 중 18회 열람" },
    { key: "deliberation", label: "숙고 깊이", value: 17, delta: 0, sourceHint: "평균 숙고 시간 68초" },
    { key: "earlyBird", label: "선제 포착력", value: 16, delta: 2, sourceHint: "마감 24시간+ 조기 참여 다수" },
    { key: "coverage", label: "다분야 커버리지", value: 15, delta: 1, sourceHint: "4개 이상 카테고리 균형 참여" },
    { key: "aiVerify", label: "AI 비교 검증", value: 18, delta: 1, sourceHint: "AI 전망 대조 후 독립 결정" },
    { key: "trend", label: "트렌드 판독력", value: 14, delta: 0, sourceHint: "신제품·소비 이슈 적중률 74%" },
  ],
  mental: [
    { key: "contrarian", label: "역발상 배짱", value: 17, delta: 2, sourceHint: "30% 이하 소수파 4회 적중" },
    { key: "herdResist", label: "군중 저항력", value: 16, delta: 0, sourceHint: "막판 쏠림 추종률 12%" },
    { key: "antiOverconf", label: "과신 억제력", value: 15, delta: 1, sourceHint: "90% 확신 시 적중률 86%" },
    { key: "conviction", label: "승부처 결단력", value: 14, delta: -1, sourceHint: "핵심 이슈 집중 투입 효율" },
    { key: "challenge", label: "챌린지 투지", value: 16, delta: 2, sourceHint: "친구 라이벌전 7승 2패" },
    { key: "resilience", label: "연패 회복력", value: 15, delta: 0, sourceHint: "실패 직후 다음 판 적중률 78%" },
    { key: "consistency", label: "일관성", value: 17, delta: 1, sourceHint: "최근 10게임 편차 매우 안정" },
    { key: "flexibility", label: "유연성", value: 14, delta: 0, sourceHint: "근거 확인 후 판단 수정 탄력" },
  ],
  impact: [
    { key: "altruism", label: "공익 나눔력", value: 18, delta: 2, sourceHint: "누적 125,000 PMC 지정 집행" },
    { key: "kGoods", label: "K-물품 안목", value: 17, delta: 1, sourceHint: "보육원 가전·운동화 4건 참여" },
    { key: "localPride", label: "동네 애향심", value: 19, delta: 1, sourceHint: "광주 동구 랭킹 2위" },
    { key: "forum", label: "공론장 기여", value: 13, delta: 0, sourceHint: "아고라·예산 감시 14건" },
    { key: "persuasion", label: "토론 설득력", value: 15, delta: 1, sourceHint: "개념글 3회 승격" },
    { key: "stamina", label: "꾸준함 (체력)", value: 16, delta: 0, sourceHint: "최근 30일 중 22일 활동" },
    { key: "vertical", label: "버티컬 전문성", value: null, delta: 0, sourceHint: "Housing-Pro 연동 시 자동 해금" },
    { key: "sponsorEye", label: "스폰서 감식안", value: null, delta: 0, sourceHint: "TimeConsume 스폰서 예측 시 해금" },
  ],
  traits: [
    {
      id: "fact-checker",
      title: "팩트체크 광인",
      desc: "90% 이상 예측 전 양쪽 균형 브리핑을 정독합니다",
      tone: "sky",
    },
    {
      id: "contrarian-hunter",
      title: "강심장 역발상가",
      desc: "대중 쏠림에 흔들리지 않고 소수파 기회를 정확히 포착합니다",
      tone: "purple",
    },
    {
      id: "warm-donor",
      title: "우리동네 키다리아저씨",
      desc: "실력으로 얻은 PMC를 우리 동네 K-물품 기부에 적극 집행합니다",
      tone: "rose",
    },
    {
      id: "challenge-killer",
      title: "챌린지 승부사",
      desc: "친구·커뮤니티와의 1:1 판단력 대결에서 높은 승률을 기록 중입니다",
      tone: "amber",
    },
  ],
  interestSpectrum: [
    { key: "USER_PROPOSED", label: "소비·라이프", declared: false, actualPct: 38, count: 15 },
    { key: "INVEST", label: "경제·금융", declared: true, actualPct: 28, count: 11 },
    { key: "ENTERTAINMENT", label: "엔터·콘텐츠", declared: true, actualPct: 18, count: 7 },
    { key: "POLITICS", label: "정책·입법", declared: false, actualPct: 10, count: 4 },
    { key: "SPORTS", label: "스포츠", declared: false, actualPct: 6, count: 2 },
  ],
  interestGapNote:
    "프로필에는 '경제·금융'을 1순위로 체크했지만, 실제 행동 데이터는 '소비·라이프(38%)' 분야에 가장 열정적으로 참여하고 있습니다!",
};
