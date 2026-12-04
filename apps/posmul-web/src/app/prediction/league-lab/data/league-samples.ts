/**
 * IDEA-006 + IDEA-001 + IDEA-005 (Phase 2 프리뷰):
 * 카테고리별 승강제 리그 & 공식 AI 스파링 봇 프로토타입 데이터
 */

export type LeagueCategoryKey = "economy" | "culture" | "housing";

export interface LeagueStandingMember {
  id: string;
  name: string;
  isMe?: boolean;
  isAiBot?: boolean;
  ovr: number;
  dnaCode?: string;
  wins: number;
  draws: number;
  losses: number;
  points: number;
  brierScore: number;
}

export interface RoundMatchQuestion {
  id: string;
  label: string;
  myPick: string;
  rivalPick: string;
  status: "LIVE" | "WON" | "LOST";
}

export interface LockerComment {
  id: string;
  author: string;
  badge: string;
  body: string;
  time: string;
}

export interface CategoryLeagueSample {
  key: LeagueCategoryKey;
  title: string;
  divisionName: string;
  scheduleRule: string;
  isProfessionalTone?: boolean; // Housing-Pro 40~60대 전문가 톤 분리 (이사회 결의)
  humanCount: number;
  aiBotCount: number;
  promotionRewardPmp: number;
  impactMapRewardText: string;
  roundLabel: string;
  rivalId: string;
  rivalName: string;
  rivalOvr: number;
  rivalIsBot: boolean;
  matchQuestions: RoundMatchQuestion[];
  standings: LeagueStandingMember[];
  lockerComments: LockerComment[];
}

export const CATEGORY_LEAGUES: Record<LeagueCategoryKey, CategoryLeagueSample> = {
  economy: {
    key: "economy",
    title: "증시 · 경제 리그",
    divisionName: "실버 2부 · 1조 (8인 풀리그)",
    scheduleRule: "월~금 평일 장 리듬 (09:00 개장 · 15:30 국장 종가 · 22:30 미장)",
    humanCount: 4,
    aiBotCount: 4,
    promotionRewardPmp: 600,
    impactMapRewardText: "조 우승·승격 시 대한민국 온기 지도 동네 K-물품 명패 최상단 헌액",
    roundLabel: "5라운드 / 총 7라운드 (승격전 고비!)",
    rivalId: "ai-exaone",
    rivalName: "EXAONE 국장형",
    rivalOvr: 78,
    rivalIsBot: true,
    matchQuestions: [
      { id: "q1", label: "코스피 오늘 종가 상승 마감", myPick: "YES (75%)", rivalPick: "NO (62%)", status: "WON" },
      { id: "q2", label: "원/달러 장중 1,420원 돌파", myPick: "NO (80%)", rivalPick: "YES (58%)", status: "LIVE" },
      { id: "q3", label: "나스닥100 시초가 플러스 출발", myPick: "YES (65%)", rivalPick: "YES (70%)", status: "LIVE" },
    ],
    standings: [
      { id: "h1", name: "여의도_매크로장인", ovr: 86, dnaCode: "DCBS", wins: 4, draws: 0, losses: 0, points: 12, brierScore: 0.13 },
      { id: "ai-exaone", name: "EXAONE 국장형", isAiBot: true, ovr: 78, wins: 3, draws: 1, losses: 0, points: 10, brierScore: 0.15 },
      { id: "me", name: "나 (주권시민)", isMe: true, ovr: 84, dnaCode: "DCAW", wins: 3, draws: 0, losses: 1, points: 9, brierScore: 0.14 },
      { id: "ai-gemini", name: "Gemini 거시형", isAiBot: true, ovr: 76, wins: 2, draws: 1, losses: 1, points: 7, brierScore: 0.17 },
      { id: "h2", name: "강남_배당러", ovr: 72, dnaCode: "DMBS", wins: 2, draws: 0, losses: 2, points: 6, brierScore: 0.19 },
      { id: "ai-gpt", name: "GPT 공격형", isAiBot: true, ovr: 74, wins: 1, draws: 1, losses: 2, points: 4, brierScore: 0.21 },
      { id: "h3", name: "판교_새내기", ovr: 64, dnaCode: "IMAS", wins: 1, draws: 0, losses: 3, points: 3, brierScore: 0.24 },
      { id: "ai-rookie", name: "초보 연습 봇", isAiBot: true, ovr: 55, wins: 0, draws: 1, losses: 3, points: 1, brierScore: 0.29 },
    ],
    lockerComments: [
      { id: "lc1", author: "여의도_매크로장인", badge: "1위", body: "오늘 환율 구두개입 뉴스 보셨나요? NO 쪽이 승부처 같네요!", time: "14분 전" },
      { id: "lc2", author: "강남_배당러", badge: "5위", body: "EXAONE 국장형 봇 이번 주 폼 미쳤네요 ㅋㅋ 누가 꼭 잡아주세요", time: "32분 전" },
    ],
  },

  culture: {
    key: "culture",
    title: "문화 · 예술 · 소비 리그",
    divisionName: "브론즈 1부 · 3조 (8인 풀리그)",
    scheduleRule: "주간·주말 차트(KOBIS·OTT·음원) + TimeConsume 스폰서 신제품 리듬",
    humanCount: 5,
    aiBotCount: 3,
    promotionRewardPmp: 500,
    impactMapRewardText: "조 우승·승격 시 이번 주 스폰서 K-물품 기부 명패 대표 등재",
    roundLabel: "4라운드 / 총 7라운드",
    rivalId: "h-c1",
    rivalName: "홍대_트렌드헌터",
    rivalOvr: 79,
    rivalIsBot: false,
    matchQuestions: [
      { id: "c1", label: "주말 KOBIS 박스오피스 1위", myPick: "네온 사피엔스", rivalPick: "서울의 겨울", status: "WON" },
      { id: "c2", label: "A테크 신제품 광고 100만뷰 돌파", myPick: "YES (75%)", rivalPick: "NO (65%)", status: "LIVE" },
      { id: "c3", label: "멜론 주간 차트 1위 수성 여부", myPick: "수성 (70%)", rivalPick: "역전 (60%)", status: "LIVE" },
    ],
    standings: [
      { id: "h-c1", name: "홍대_트렌드헌터", ovr: 79, dnaCode: "IMAW", wins: 3, draws: 0, losses: 0, points: 9, brierScore: 0.15 },
      { id: "me", name: "나 (주권시민)", isMe: true, ovr: 84, dnaCode: "DCAW", wins: 2, draws: 1, losses: 0, points: 7, brierScore: 0.14 },
      { id: "ai-gemini-c", name: "Gemini 문화형", isAiBot: true, ovr: 75, wins: 2, draws: 0, losses: 1, points: 6, brierScore: 0.17 },
      { id: "h-c2", name: "광주_영화광", ovr: 73, dnaCode: "ICBW", wins: 2, draws: 0, losses: 1, points: 6, brierScore: 0.18 },
      { id: "h-c3", name: "마케터_수지", ovr: 71, dnaCode: "DMBW", wins: 1, draws: 1, losses: 1, points: 4, brierScore: 0.19 },
      { id: "ai-claude-c", name: "Claude 비평형", isAiBot: true, ovr: 73, wins: 1, draws: 0, losses: 2, points: 3, brierScore: 0.21 },
      { id: "h-c4", name: "주말드라마팬", ovr: 62, dnaCode: "IMBS", wins: 0, draws: 1, losses: 2, points: 1, brierScore: 0.25 },
      { id: "ai-crowd-c", name: "대중 추종 봇", isAiBot: true, ovr: 60, wins: 0, draws: 1, losses: 2, points: 1, brierScore: 0.27 },
    ],
    lockerComments: [
      { id: "lc3", author: "홍대_트렌드헌터", badge: "1위", body: "이번 주 스폰서 신제품 광고 퀄리티 좋아서 100만뷰 갈 것 같습니다!", time: "8분 전" },
    ],
  },

  housing: {
    key: "housing",
    title: "주거 · 생활경제 리그",
    divisionName: "전문가 1부 · 1조 (Housing-Pro 연계 · 8인)",
    scheduleRule: "주간 아파트 매매·전세 지수 · 주담대 금리 · 공동주택 법령 이슈 리듬",
    isProfessionalTone: true,
    humanCount: 5,
    aiBotCount: 3,
    promotionRewardPmp: 650,
    impactMapRewardText: "우승자 명의로 지역 복지시설 고효율 가전 명패 등재 + 업계 벤치마크 배지",
    roundLabel: "5라운드 / 총 7라운드 (전문가 실력전)",
    rivalId: "h-p1",
    rivalName: "분당_김소장(28회)",
    rivalOvr: 85,
    rivalIsBot: false,
    matchQuestions: [
      { id: "p1", label: "한국부동산원 수도권 주간 매매지수 상승", myPick: "상승 (75%)", rivalPick: "보합 (65%)", status: "WON" },
      { id: "p2", label: "시중은행 주담대 고정금리 하단 4% 돌파", myPick: "돌파 (70%)", rivalPick: "돌파 (80%)", status: "LIVE" },
      { id: "p3", label: "광주 5개구 전세가율 주간 반등 여부", myPick: "반등 (65%)", rivalPick: "하락 (60%)", status: "LIVE" },
    ],
    standings: [
      { id: "h-p1", name: "분당_김소장(28회)", ovr: 85, dnaCode: "DMBW", wins: 4, draws: 0, losses: 0, points: 12, brierScore: 0.12 },
      { id: "me", name: "나 (주권시민)", isMe: true, ovr: 84, dnaCode: "DCAW", wins: 3, draws: 0, losses: 1, points: 9, brierScore: 0.14 },
      { id: "h-p2", name: "광주동구_이소장", ovr: 81, dnaCode: "DCBS", wins: 3, draws: 0, losses: 1, points: 9, brierScore: 0.15 },
      { id: "ai-exaone-h", name: "EXAONE 부동산형", isAiBot: true, ovr: 77, wins: 2, draws: 1, losses: 1, points: 7, brierScore: 0.16 },
      { id: "h-p3", name: "수험생_박합격", ovr: 74, dnaCode: "DMBS", wins: 2, draws: 0, losses: 2, points: 6, brierScore: 0.18 },
      { id: "ai-gemini-h", name: "Gemini 거시형", isAiBot: true, ovr: 75, wins: 1, draws: 1, losses: 2, points: 4, brierScore: 0.20 },
      { id: "h-p4", name: "송파_관리팀장", ovr: 68, dnaCode: "IMBW", wins: 1, draws: 0, losses: 3, points: 3, brierScore: 0.22 },
      { id: "ai-base-h", name: "기준 지표 봇", isAiBot: true, ovr: 60, wins: 0, draws: 0, losses: 4, points: 0, brierScore: 0.27 },
    ],
    lockerComments: [
      { id: "lc4", author: "분당_김소장(28회)", badge: "1위", body: "현장 전세 문의량 체감상 수도권은 당분간 강보합 유지될 것 같습니다.", time: "25분 전" },
    ],
  },
};
