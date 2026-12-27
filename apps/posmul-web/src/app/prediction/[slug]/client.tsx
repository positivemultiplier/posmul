/**
 * Universal Prediction Game Detail Client Component
 * 모든 예측 카드(Binary / 승무패 WDL / 랭킹 Ranking)의 특성에 완벽 대응하는 통합 상세페이지 컴포넌트
 */
"use client";

import { useState, useTransition, useMemo, useEffect, useRef } from "react";
import Image from "next/image";
import dynamic from "next/dynamic";
import { recordDecisionTelemetryAction } from "@/app/prediction/components/prediction-telemetry.actions";
import {
  MIN_MEANINGFUL_BRIEFING_DWELL_MS,
  buildMicroMirrorFeedback,
  clampDeliberationSec,
  calculateStakeConvictionRatio,
  computeRevealedConfidence,
  type MicroMirrorFeedback,
} from "@/bounded-contexts/prediction/domain/value-objects/decision-telemetry.types";
import { resolvePredictionBackdropTheme } from "@/bounded-contexts/prediction/presentation/utils/prediction-visual-theme";
import { ConvictionStakeSelector } from "@/bounded-contexts/prediction/presentation/components/ConvictionStakeSelector";
import { ElectionBroadcastBar } from "@/bounded-contexts/prediction/presentation/components/charts/ElectionBroadcastBar";
import { ImageTakedownModal } from "@/bounded-contexts/prediction/presentation/components/ImageTakedownModal";
import { useRouter } from "next/navigation";
import { openLiveRoomForGameAction } from "@/app/live/actions/live.actions";
import { ProbabilityLineChart } from "@/bounded-contexts/prediction/presentation/components/charts/ProbabilityLineChart";
import type { BalancedBriefingDTO } from "@/bounded-contexts/prediction/domain/value-objects/briefing.types";
import type { AiForecastDTO } from "@/bounded-contexts/prediction/domain/value-objects/ai-forecast.types";

const BettingDistributionChart = dynamic(
  () =>
    import(
      "@/bounded-contexts/prediction/presentation/components/charts/BettingDistributionChart"
    ).then((m) => m.BettingDistributionChart),
  {
    ssr: false,
    loading: () => (
      <div className="h-[240px] w-full animate-pulse rounded-xl bg-slate-900/60" />
    ),
  }
);


import { MoneyWaveWaterfallCard } from "@/bounded-contexts/prediction/presentation/components/MoneyWaveWaterfallCard";
import {
  resolveGameVisualMeta,
  splitTitlePrefix,
} from "@/bounded-contexts/prediction/presentation/components/PredictionGameCard";
import { BalancedDecisionBriefing } from "@/bounded-contexts/prediction/presentation/components/BalancedDecisionBriefing";
import { AiForecastSection } from "@/bounded-contexts/prediction/presentation/components/AiForecastSection";
import { RelatedNewsSection } from "@/bounded-contexts/prediction/presentation/components/RelatedNewsSection";
import { SportsMatchupBadgeCluster } from "@/bounded-contexts/prediction/presentation/components/SportsTeamBadge";
import { extractSportsMatchupBadges } from "@/bounded-contexts/prediction/domain/value-objects/sports-team-palettes";
import type { RelatedNewsItem } from "@/bounded-contexts/prediction/infrastructure/adapters/naver-news.adapter";
import type { UserChallengeDTO } from "@/app/challenge/types";
import { type UserLearningProfileSummary } from "@/bounded-contexts/prediction/domain/services/collective-intelligence-engine";
import {
  analyzePredictionCapmAndEconomy,
  evaluateOptionParticipationEconomics,
  type PredictionMarketEconomySummary,
} from "@/bounded-contexts/prediction/domain/services/prediction-economic-model";
import { placeBet } from "../sports/soccer/[slug]/actions";
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  TrendingUp,
  PieChart,
  ShieldCheck,
  Radio,
  Coins,
  Sparkles,
  CheckCircle2,
  BarChart3,
  Trophy,
  Scale,
  Layers,
  Tv,
  BarChart2,
} from "lucide-react";
import Link from "next/link";
import { Card } from "@/shared/ui/components/base";

export interface PredictionOption {
  id: string;
  label: string;
  description?: string;
  probability: number;
  rawVolumeProbability?: number;
  priorProbability?: number;
  credibleInterval?: readonly [number, number];
  capmBeta?: number;
  capmRequiredReturn?: number;
  jensenAlpha?: number;
  agencyExclusivityBonus?: number;
  odds: number;
  volume: number;
  change24h: number;
}

export interface PredictionCollectiveIntelligence {
  effectiveEvidenceStrength: number;
  totalPriorStrength: number;
  normalizedEntropy: number;
  isLowSampleStabilized: boolean;
  recentOptionShares: Record<string, number>;
  gameImportance?: number;
  marketEconomy?: PredictionMarketEconomySummary;
}

export interface PredictionGameDetail {
  id: string;
  title: string;
  description: string;
  predictionType: "binary" | "wdl" | "ranking";
  options: PredictionOption[];
  totalVolume: number;
  participantCount: number;
  minimumStake: number;
  maximumStake: number;
  endTime: string;
  settlementTime: string;
  status: "ACTIVE" | "ENDED" | "SETTLED";
  category: string;
  subcategory?: string;
  dataSource?: string;
  backdropImageUrl?: string;
  externalId?: string;
  settlementType?: string;
  liveRoom?: {
    id: string;
    title: string;
    viewerCount: number;
    statusText: string;
  };
  creator: {
    name: string;
    reputation: number;
    avatar: string;
  };
  prizePool: number;
  collectiveIntelligence?: PredictionCollectiveIntelligence;
}

interface UniversalPredictionDetailClientProps {
  game: PredictionGameDetail;
  userBalance: {
    pmp: number;
    pmc: number;
  };
  userBets: Array<{
    betId: string;
    selectedOption: string;
    betAmount: number;
    status: string;
    createdAt: string;
  }>;
  slug: string;
  initialChartData?: Array<{ time: string; [key: string]: string | number }>;
  userLearningProfile?: UserLearningProfileSummary;
  tailChallenges?: UserChallengeDTO[];
  initialBriefing?: BalancedBriefingDTO | null;
  initialForecasts?: AiForecastDTO[] | null;
  relatedNews?: RelatedNewsItem[];
  featureFlags?: {
    naverNews: boolean;
    sportsBadge: boolean;
    aiBriefing: boolean;
    aiForecasts: boolean;
    hourglass: boolean;
    liveBanner: boolean;
    allowBetting: boolean;
  };
}

type ChartTabType = "trend" | "distribution" | "my_bets";

interface OptionColorTheme {
  hex: string;
  activeCard: string;
  inactiveCard: string;
  badgeBg: string;
  text: string;
  barBg: string;
  chipBorder: string;
}

const BINARY_THEMES: OptionColorTheme[] = [
  {
    hex: "#10B981",
    activeCard:
      "border-emerald-400 bg-emerald-950/70 text-white ring-2 ring-emerald-500/50 shadow-[0_0_15px_rgba(16,185,129,0.25)]",
    inactiveCard:
      "border-emerald-500/30 bg-emerald-950/20 text-slate-300 hover:border-emerald-500/60",
    badgeBg: "bg-emerald-500 text-slate-950",
    text: "text-emerald-400",
    barBg: "bg-emerald-500",
    chipBorder: "border-emerald-500/40 bg-emerald-950/30 text-emerald-300",
  },
  {
    hex: "#F43F5E",
    activeCard:
      "border-rose-400 bg-rose-950/70 text-white ring-2 ring-rose-500/50 shadow-[0_0_15px_rgba(244,63,94,0.25)]",
    inactiveCard:
      "border-rose-500/30 bg-rose-950/20 text-slate-300 hover:border-rose-500/60",
    badgeBg: "bg-rose-500 text-white",
    text: "text-rose-400",
    barBg: "bg-rose-500",
    chipBorder: "border-rose-500/40 bg-rose-950/30 text-rose-300",
  },
];

const WDL_THEMES: OptionColorTheme[] = [
  BINARY_THEMES[0], // 1안 (승/첫번째): 에메랄드
  {
    hex: "#F59E0B",
    activeCard:
      "border-amber-400 bg-amber-950/65 text-white ring-2 ring-amber-500/50 shadow-[0_0_15px_rgba(245,158,11,0.25)]",
    inactiveCard:
      "border-amber-500/30 bg-amber-950/20 text-slate-300 hover:border-amber-500/60",
    badgeBg: "bg-amber-400 text-slate-950",
    text: "text-amber-400",
    barBg: "bg-amber-400",
    chipBorder: "border-amber-500/40 bg-amber-950/30 text-amber-300",
  },
  BINARY_THEMES[1], // 3안 (패/세번째): 로즈
];

export const RANKING_THEMES: OptionColorTheme[] = [
  {
    hex: "#38BDF8",
    activeCard:
      "border-sky-400 bg-sky-950/70 text-white ring-2 ring-sky-500/50 shadow-[0_0_15px_rgba(56,189,248,0.25)]",
    inactiveCard:
      "border-sky-500/25 bg-slate-950/60 text-slate-300 hover:border-sky-400/60",
    badgeBg: "bg-sky-400 text-slate-950",
    text: "text-sky-400",
    barBg: "bg-sky-500",
    chipBorder: "border-sky-500/40 bg-sky-950/30 text-sky-300",
  },
  {
    hex: "#A855F7",
    activeCard:
      "border-purple-400 bg-purple-950/70 text-white ring-2 ring-purple-500/50 shadow-[0_0_15px_rgba(168,85,247,0.25)]",
    inactiveCard:
      "border-purple-500/25 bg-slate-950/60 text-slate-300 hover:border-purple-400/60",
    badgeBg: "bg-purple-500 text-white",
    text: "text-purple-400",
    barBg: "bg-purple-500",
    chipBorder: "border-purple-500/40 bg-purple-950/30 text-purple-300",
  },
  BINARY_THEMES[0],
  WDL_THEMES[1],
  BINARY_THEMES[1],
  {
    hex: "#06B6D4",
    activeCard:
      "border-cyan-400 bg-cyan-950/70 text-white ring-2 ring-cyan-500/50 shadow-[0_0_15px_rgba(6,182,212,0.25)]",
    inactiveCard:
      "border-cyan-500/25 bg-slate-950/60 text-slate-300 hover:border-cyan-400/60",
    badgeBg: "bg-cyan-400 text-slate-950",
    text: "text-cyan-400",
    barBg: "bg-cyan-500",
    chipBorder: "border-cyan-500/40 bg-cyan-950/30 text-cyan-300",
  },
  {
    hex: "#EC4899",
    activeCard:
      "border-pink-400 bg-pink-950/70 text-white ring-2 ring-pink-500/50 shadow-[0_0_15px_rgba(236,72,153,0.25)]",
    inactiveCard:
      "border-pink-500/25 bg-slate-950/60 text-slate-300 hover:border-pink-400/60",
    badgeBg: "bg-pink-500 text-white",
    text: "text-pink-400",
    barBg: "bg-pink-500",
    chipBorder: "border-pink-500/40 bg-pink-950/30 text-pink-300",
  },
];

export function getOracleSpecInfo(dataSource?: string, title?: string) {
  const ds = (dataSource || "").toLowerCase();
  const t = (title || "").toUpperCase();

  if (ds === "kobis" || t.includes("박스오피스")) {
    return {
      provider: "영화진흥위원회 통합전산망 (KOBIS Open API)",
      endpoint: "searchDailyBoxOfficeList / searchWeeklyBoxOfficeList",
      badge: "KOBIS 공인 박스오피스 오라클",
      scheduleDesc: "주말 마감 후 월요일 09:00 공식 누적 관객수 자동 판정",
    };
  }
  if (ds === "kcontent" || t.includes("시청률") || t.includes("드라마") || t.includes("OTT") || t.includes("예능") || t.includes("K-POP") || t.includes("멜론")) {
    if (t.includes("OTT") || t.includes("넷플릭스")) {
      return {
        provider: "Netflix Tudum / FlixPatrol 공식 TOP 10 집계",
        endpoint: "KContentOracleAdapter (ott_top1)",
        badge: "글로벌 OTT 공식 순위 오라클",
        scheduleDesc: "집계 발표 직후 대한민국 시리즈 TOP 10 1위 여부 판정",
      };
    }
    if (t.includes("K-POP") || t.includes("음원") || t.includes("멜론")) {
      return {
        provider: "써클차트(Circle Chart) · 멜론 주간 디지털 차트",
        endpoint: "KContentOracleAdapter (music_chart_top10)",
        badge: "공인 음원차트 오라클",
        scheduleDesc: "주간 차트 발표 시점 순위 자동 대조 판정",
      };
    }
    return {
      provider: "닐슨코리아(Nielsen Korea) 전국 가구 시청률 공시",
      endpoint: "KContentOracleAdapter (nielsen_national_household)",
      badge: "닐슨코리아 공인 시청률 오라클",
      scheduleDesc: "본방송 익일 오전 07:00~09:00 공식 시청률 발표 즉시 판정",
    };
  }
  if (ds === "coingecko" || t.includes("비트코인") || t.includes("BTC")) {
    return {
      provider: "CoinGecko 글로벌 암호화폐 인덱스 · 업비트 시세",
      endpoint: "api.coingecko.com/api/v3/simple/price",
      badge: "CoinGecko 실시간 시세 오라클",
      scheduleDesc: "마감 시각 기준 공식 종가/고가 인덱스 자동 대조 판정",
    };
  }
  if (ds === "alpha-vantage" || t.includes("나스닥") || t.includes("코스피") || t.includes("삼성전자")) {
    return {
      provider: "KRX 한국거래소 종가 / Alpha Vantage Global Market",
      endpoint: "TIME_SERIES_DAILY (Official Close Price)",
      badge: "증시 공식 종가 오라클",
      scheduleDesc: "정규장 마감 후 공식 확정 종가 자동 대조 판정",
    };
  }
  if (ds === "dart" || t.includes("실적공시") || t.includes("영업이익")) {
    return {
      provider: "금융감독원 전자공시시스템 (OpenDART API)",
      endpoint: "opendart.fss.or.kr/api/fnlttSinglAcntAll.json",
      badge: "금감원 OpenDART 전자공시 오라클",
      scheduleDesc: "분기·사업보고서 연결재무제표 영업이익 확정치 자동 판정",
    };
  }
  if (ds === "ecos" || t.includes("한국은행") || t.includes("금통위") || t.includes("경상수지") || t.includes("GDP")) {
    return {
      provider: "한국은행 경제통계시스템 (BOK ECOS Open API)",
      endpoint: "ecos.bok.or.kr/api/StatisticSearch (722Y001 / 200Y101)",
      badge: "한국은행 ECOS 공식 통계 오라클",
      scheduleDesc: "금통위/속보치 공식 발표 직후 ECOS 통계표 자동 판정",
    };
  }
  if (ds === "football_data" || ds === "thesportsdb" || t.includes("EPL") || t.includes("KBO") || t.includes("프로야구") || t.includes("손흥민") || t.includes("LCK") || t.includes("T1")) {
    if (t.includes("LCK") || t.includes("T1") || t.includes("젠지")) {
      return {
        provider: "LCK 공식 경기 기록실 & Riot Esports API",
        endpoint: "lolesports / Match Official Series Result",
        badge: "LCK 공식 매치 오라클",
        scheduleDesc: "공식 매치 세트 스코어 종료 즉시 자동 판정",
      };
    }
    return {
      provider: t.includes("KBO") || t.includes("프로야구")
        ? "KBO 공식 기록실 & TheSportsDB 매치 스코어"
        : "Football-Data.org / EPL 공식 경기 기록",
      endpoint: "Match Official FullTime Score & Player Stats",
      badge: "공식 스포츠 매치 기록 오라클",
      scheduleDesc: "경기 종료(Full-Time) 공식 기록 확정 직후 자동 판정",
    };
  }
  return {
    provider: "통계청 국가통계포털 (KOSIS) · 국회 열린국회정보 API",
    endpoint: "kosis.kr/openapi / open.assembly.go.kr",
    badge: "국가 공인 오픈데이터 오라클",
    scheduleDesc: "공식 통계 및 본회의 표결 공표 직후 자동 판정",
  };
}

function getShortOptionTag(label: string, fallback: string) {
  const clean = label.replace(/\([^)]*\)/g, "").trim();
  if (!clean) return fallback;
  return clean.length > 9 ? `${clean.slice(0, 9)}…` : clean;
}

export function UniversalPredictionDetailClient({
  game,
  userBalance,
  userBets,
  slug,
  initialChartData,
  userLearningProfile: _userLearningProfile,
  tailChallenges: _tailChallenges = [],
  initialBriefing,
  initialForecasts,
  relatedNews,
  featureFlags,
}: UniversalPredictionDetailClientProps) {
  const flags = {
    naverNews: featureFlags?.naverNews ?? true,
    sportsBadge: featureFlags?.sportsBadge ?? true,
    aiBriefing: featureFlags?.aiBriefing ?? true,
    aiForecasts: featureFlags?.aiForecasts ?? true,
    hourglass: featureFlags?.hourglass ?? true,
    liveBanner: featureFlags?.liveBanner ?? true,
    allowBetting: featureFlags?.allowBetting ?? true,
  };
  const [chartTab, setChartTab] = useState<ChartTabType>("trend");
  const [broadcastMode, setBroadcastMode] = useState<boolean>(true);
  const [isPending, startTransition] = useTransition();

  // 무자각 의사결정 텔레메트리 추적용 Refs (단순 스크롤 스침 제외 · 누적 3.5초 이상 정독 또는 클릭 시 인정)
  const openedAtRef = useRef<number>(Date.now());
  const briefingSectionRef = useRef<HTMLDivElement | null>(null);
  const aiSectionRef = useRef<HTMLDivElement | null>(null);
  const viewedBriefingRef = useRef<boolean>(false);
  const viewedAiRef = useRef<boolean>(false);
  const briefingDwellMsRef = useRef<number>(0);
  const aiDwellMsRef = useRef<number>(0);
  const briefingVisibleSinceRef = useRef<number | null>(null);
  const aiVisibleSinceRef = useRef<number | null>(null);
  const chartTabSwitchesRef = useRef<number>(0);

  useEffect(() => {
    openedAtRef.current = Date.now();
    if (typeof IntersectionObserver === "undefined") return;

    const flushVisibleDwell = () => {
      const now = Date.now();
      if (briefingVisibleSinceRef.current !== null) {
        briefingDwellMsRef.current += now - briefingVisibleSinceRef.current;
        briefingVisibleSinceRef.current = now;
        if (briefingDwellMsRef.current >= MIN_MEANINGFUL_BRIEFING_DWELL_MS) {
          viewedBriefingRef.current = true;
        }
      }
      if (aiVisibleSinceRef.current !== null) {
        aiDwellMsRef.current += now - aiVisibleSinceRef.current;
        aiVisibleSinceRef.current = now;
        if (aiDwellMsRef.current >= MIN_MEANINGFUL_BRIEFING_DWELL_MS) {
          viewedAiRef.current = true;
        }
      }
    };

    const observer = new IntersectionObserver(
      (entries) => {
        const now = Date.now();
        for (const entry of entries) {
          if (entry.target === briefingSectionRef.current) {
            if (entry.isIntersecting) {
              if (briefingVisibleSinceRef.current === null) {
                briefingVisibleSinceRef.current = now;
              }
            } else if (briefingVisibleSinceRef.current !== null) {
              briefingDwellMsRef.current += now - briefingVisibleSinceRef.current;
              briefingVisibleSinceRef.current = null;
              if (briefingDwellMsRef.current >= MIN_MEANINGFUL_BRIEFING_DWELL_MS) {
                viewedBriefingRef.current = true;
              }
            }
          } else if (entry.target === aiSectionRef.current) {
            if (entry.isIntersecting) {
              if (aiVisibleSinceRef.current === null) {
                aiVisibleSinceRef.current = now;
              }
            } else if (aiVisibleSinceRef.current !== null) {
              aiDwellMsRef.current += now - aiVisibleSinceRef.current;
              aiVisibleSinceRef.current = null;
              if (aiDwellMsRef.current >= MIN_MEANINGFUL_BRIEFING_DWELL_MS) {
                viewedAiRef.current = true;
              }
            }
          }
        }
      },
      { threshold: 0.35 }
    );

    const dwellTicker = window.setInterval(flushVisibleDwell, 1000);
    if (briefingSectionRef.current) observer.observe(briefingSectionRef.current);
    if (aiSectionRef.current) observer.observe(aiSectionRef.current);
    return () => {
      window.clearInterval(dwellTicker);
      observer.disconnect();
    };
  }, []);

  const handleSwitchChartTab = (nextTab: ChartTabType) => {
    if (nextTab !== chartTab) {
      chartTabSwitchesRef.current += 1;
      setChartTab(nextTab);
    }
  };
  const router = useRouter();
  const [balance, setBalance] = useState(userBalance);
  const [bets, setBets] = useState(userBets);
  const [isOpeningLive, setIsOpeningLive] = useState(false);
  const [liveOpenNotice, setLiveOpenNotice] = useState<string | null>(null);

  const handleOpenLiveRoom = async () => {
    setIsOpeningLive(true);
    setLiveOpenNotice(null);
    try {
      const res = await openLiveRoomForGameAction(game.id);
      if (res.success && res.roomId) {
        router.push(`/live/${encodeURIComponent(res.roomId)}`);
      } else if (res.requireLogin) {
        setLiveOpenNotice("LIVE 방을 개설하려면 먼저 로그인해 주세요.");
      } else {
        setLiveOpenNotice(res.error || "LIVE 방 개설에 실패했습니다.");
      }
    } finally {
      setIsOpeningLive(false);
    }
  };

  // 옵션 개수와 선언된 predictionType을 결합해 실제 3대 분류 결정
  const effectiveType: "binary" | "wdl" | "ranking" = useMemo(() => {
    if (game.predictionType === "ranking" || game.options.length >= 4) return "ranking";
    if (game.predictionType === "wdl" || game.options.length === 3) return "wdl";
    return "binary";
  }, [game.predictionType, game.options.length]);

  const [selectedOption, setSelectedOption] = useState<string>(game.options[0]?.id || "");
  const [stakeAmount, setStakeAmount] = useState<number>(game.minimumStake || 100);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [mirrorFeedback, setMirrorFeedback] = useState<MicroMirrorFeedback | null>(null);

  const impliedMarketConfidence = useMemo(() => {
    const prob = game.options.find((opt) => opt.id === selectedOption)?.probability ?? 0.65;
    return Math.min(0.95, Math.max(0.5, prob));
  }, [game.options, selectedOption]);

  // CAPM · Agency Theory · Prospect Theory 시장 전체 분석 (시장 내재 확률 기반)
  const marketEconomy = useMemo(() => {
    return analyzePredictionCapmAndEconomy({
      options: game.options.map((opt) => ({
        id: opt.id,
        label: opt.label,
        probability: opt.probability,
        volume: opt.volume,
      })),
      totalVolume: game.totalVolume,
      participantCount: game.participantCount,
      prizePool: game.prizePool,
      gameImportance: game.collectiveIntelligence?.gameImportance,
      normalizedEntropy: game.collectiveIntelligence?.normalizedEntropy,
      userConfidence: impliedMarketConfidence,
    });
  }, [
    game.options,
    game.totalVolume,
    game.participantCount,
    game.prizePool,
    game.collectiveIntelligence,
    impliedMarketConfidence,
  ]);

  // 현재 선택한 옵션 & 입력 PMP 기준 실시간 경제학 시뮬레이션
  const participationEconomy = useMemo(() => {
    return evaluateOptionParticipationEconomics({
      selectedOptionId: selectedOption,
      stakeAmount,
      confidence: impliedMarketConfidence,
      userPmpBalance: balance.pmp,
      totalVolume: game.totalVolume,
      prizePool: game.prizePool,
      participantCount: game.participantCount,
      gameImportance: game.collectiveIntelligence?.gameImportance,
      marketEconomy,
    });
  }, [
    selectedOption,
    stakeAmount,
    impliedMarketConfidence,
    balance.pmp,
    game.totalVolume,
    game.prizePool,
    game.participantCount,
    game.collectiveIntelligence,
    marketEconomy,
  ]);

  // 메인 피드 카드와의 일관된 시각적 연속성
  const { prefixTag, cleanTitle } = splitTitlePrefix(game.title);
  const meta = resolveGameVisualMeta(game.title, game.category, game.subcategory);
  const backdropTheme = resolvePredictionBackdropTheme({
    category: game.category,
    subcategory: game.subcategory,
    title: game.title,
    customBackdropUrl: game.backdropImageUrl,
  });
  const oracleSpec = getOracleSpecInfo(game.dataSource, game.title);

  // 옵션별 고유 테마 컬러 맵 (모든 차트/게이지/선택버튼에서 1:1 색 일관성 보장)
  const optionThemeMap = useMemo(() => {
    const palette =
      effectiveType === "binary"
        ? BINARY_THEMES
        : effectiveType === "wdl"
        ? WDL_THEMES
        : RANKING_THEMES;

    const map: Record<string, OptionColorTheme> = {};
    game.options.forEach((opt, idx) => {
      map[opt.id] = palette[idx % palette.length];
    });
    return map;
  }, [game.options, effectiveType]);

  // 랭킹 분류용: 확률 내림차순 정렬 (원래 인덱스와 매칭 유지)
  const sortedOptionsByProb = useMemo(() => {
    return [...game.options].sort((a, b) => b.probability - a.probability);
  }, [game.options]);

  const topOption = sortedOptionsByProb[0] ?? game.options[0] ?? { id: "opt-1", label: "선택 1", probability: 0.5 };
  const firstOpt = game.options[0] ?? { id: "opt-1", label: "찬성", probability: 0.5 };
  const leadPct = Math.round((firstOpt.probability || 0.5) * 100);
  const isUp = leadPct >= 50;

  // 시계열 차트 데이터 조립 (실제 히스토리 우선 -> 없으면 합계 100% 보존 보간 추이 생성)
  const lineChartData = useMemo(() => {
    if (initialChartData && initialChartData.length >= 2) {
      // 값 정규화 (0~1 소수 범위면 100 곱하기)
      let maxVal = 0;
      initialChartData.forEach((pt) => {
        game.options.forEach((opt) => {
          const v = Number(pt[opt.id]);
          if (Number.isFinite(v) && v > maxVal) maxVal = v;
        });
      });
      const scale = maxVal > 0 && maxVal <= 1.05 ? 100 : 1;

      return initialChartData.map((pt) => {
        const formatted: { time: string; [key: string]: string | number } = {
          time: pt.time,
        };
        game.options.forEach((opt) => {
          const v = Number(pt[opt.id]);
          formatted[opt.id] = Number.isFinite(v)
            ? Math.round(v * scale)
            : Math.round((opt.probability || 0) * 100);
        });
        return formatted;
      });
    }

    // 다중 옵션에서도 합계 100%가 정확히 유지되는 시계열 추이 생성
    const currentPcts = game.options.map((o) => Math.max(1, Math.round((o.probability || 0) * 100)));
    const curSum = currentPcts.reduce((a, b) => a + b, 0) || 100;
    const normalizedCurrent = currentPcts.map((p) => Math.round((p / curSum) * 100));

    const buildPoint = (timeLabel: string, shifts: number[]) => {
      const shifted = normalizedCurrent.map((p, idx) => Math.max(2, p + (shifts[idx] ?? 0)));
      const sum = shifted.reduce((a, b) => a + b, 0);
      const res: { time: string; [key: string]: string | number } = { time: timeLabel };
      let runningSum = 0;
      game.options.forEach((opt, idx) => {
        if (idx === game.options.length - 1) {
          res[opt.id] = Math.max(1, 100 - runningSum);
        } else {
          const val = Math.max(1, Math.round((shifted[idx] / sum) * 100));
          res[opt.id] = val;
          runningSum += val;
        }
      });
      return res;
    };

    const shifts00 = game.options.map((_, i) => (i === 0 ? -6 : i === 1 ? 4 : 2));
    const shifts06 = game.options.map((_, i) => (i === 0 ? -2 : i === 1 ? 3 : -1));
    const shifts12 = game.options.map((_, i) => (i === 0 ? 4 : i === 1 ? -3 : -1));
    const shiftsNow = game.options.map(() => 0);

    return [
      buildPoint("00:00", shifts00),
      buildPoint("06:00", shifts06),
      buildPoint("12:00", shifts12),
      buildPoint("현재", shiftsNow),
    ];
  }, [initialChartData, game.options]);

  const handlePlaceBet = async () => {
    if (!selectedOption) return;
    setFeedbackMsg(null);
    setMirrorFeedback(null);
    const balanceBefore = balance.pmp;
    const deliberationSec = clampDeliberationSec(Date.now() - openedAtRef.current);
    const stakeConvictionRatio = calculateStakeConvictionRatio(stakeAmount, balanceBefore);
    const revealedConfidence = computeRevealedConfidence({
      stakeConvictionRatio,
      deliberationSec,
      viewedBriefing: viewedBriefingRef.current,
      viewedAiForecasts: viewedAiRef.current,
    });
    const selectedOptObj = game.options.find((o) => o.id === selectedOption);

    startTransition(async () => {
      try {
        const result = await placeBet({
          gameId: game.id,
          optionId: selectedOption,
          stakeAmount,
          confidence: revealedConfidence,
        });
        if (result.success && result.newBalance !== undefined) {
          setBalance({ ...balance, pmp: result.newBalance });
          setFeedbackMsg("예측 투표에 성공적으로 참여하였습니다!");
          setMirrorFeedback(
            buildMicroMirrorFeedback({
              optionProb: selectedOptObj?.probability,
              stakeAmount,
              minimumStake: game.minimumStake,
              viewedBriefing: viewedBriefingRef.current,
              viewedAiForecasts: viewedAiRef.current,
              deliberationSec,
            })
          );

          // 무자각 의사결정 텔레메트리 백그라운드 기록 (투표 완료 흐름 비차단)
          void recordDecisionTelemetryAction({
            gameId: game.id,
            predictionId: result.predictionId,
            selectedOptionId: selectedOption,
            stakeAmount,
            balanceBefore,
            optionProbAtTime: selectedOptObj?.probability,
            deliberationSec,
            viewedBriefing: viewedBriefingRef.current,
            viewedAiForecasts: viewedAiRef.current,
            chartTabSwitches: chartTabSwitchesRef.current,
            deviceType:
              typeof window !== "undefined" && window.innerWidth < 768
                ? "mobile"
                : "desktop",
          }).catch(() => undefined);
          setBets([
            {
              betId: `bet-${Date.now()}`,
              selectedOption,
              betAmount: stakeAmount,
              status: "ACTIVE",
              createdAt: new Date().toISOString(),
            },
            ...bets,
          ]);
        } else {
          setFeedbackMsg(result.message || result.error || "예측 참여에 실패하였습니다.");
        }
      } catch (err: any) {
        setFeedbackMsg(err.message || "오류가 발생했습니다.");
      }
    });
  };

  // ==========================================================
  // 헤더 우측 게이지 3종 렌더링 (Binary / WDL / Ranking)
  // ==========================================================
  const renderHeaderGauge = () => {
    if (effectiveType === "wdl") {
      // 3색 도넛 세그먼트 게이지
      const p1 = Math.round((game.options[0]?.probability || 0.4) * 100);
      const p2 = Math.round((game.options[1]?.probability || 0.3) * 100);
      const p3 = Math.max(1, 100 - p1 - p2);
      const maxOpt = topOption;
      const maxPct = Math.round((maxOpt.probability || 0.4) * 100);
      const maxColorClass = optionThemeMap[maxOpt.id]?.text || "text-emerald-400";

      const radius = 22;
      const circ = 2 * Math.PI * radius;
      const offset1 = circ - (p1 / 100) * circ;
      const offset2 = circ - ((p1 + p2) / 100) * circ;

      return (
        <div className="flex items-center gap-3 shrink-0 self-end md:self-center pl-2">
          <div className="hidden sm:flex flex-col items-end text-[10.5px] font-bold space-y-0.5">
            <div className="flex items-center gap-1.5 text-emerald-400">
              <span>{getShortOptionTag(game.options[0]?.label || "1안", "1안")}</span>
              <span className="font-black">{p1}%</span>
            </div>
            <div className="flex items-center gap-1.5 text-amber-400">
              <span>{getShortOptionTag(game.options[1]?.label || "2안", "2안")}</span>
              <span className="font-black">{p2}%</span>
            </div>
            <div className="flex items-center gap-1.5 text-rose-400">
              <span>{getShortOptionTag(game.options[2]?.label || "3안", "3안")}</span>
              <span className="font-black">{p3}%</span>
            </div>
          </div>

          <div className="relative flex flex-col items-center justify-center w-[62px] h-[62px]">
            <svg className="w-[62px] h-[62px] -rotate-90 overflow-visible" viewBox="0 0 56 56">
              <circle cx="28" cy="28" r={radius} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="5.5" />
              <circle cx="28" cy="28" r={radius} fill="none" stroke="#F43F5E" strokeWidth="5.5" strokeDasharray={circ} strokeDashoffset={0} />
              <circle cx="28" cy="28" r={radius} fill="none" stroke="#F59E0B" strokeWidth="5.5" strokeDasharray={circ} strokeDashoffset={offset2} />
              <circle cx="28" cy="28" r={radius} fill="none" stroke="#10B981" strokeWidth="5.5" strokeDasharray={circ} strokeDashoffset={offset1} />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
              <span className="text-[14px] font-black text-white">{maxPct}%</span>
              <span className={`text-[9px] font-extrabold ${maxColorClass} mt-0.5`}>선두</span>
            </div>
          </div>
        </div>
      );
    }

    if (effectiveType === "ranking") {
      // 1위 독주 스카이 블루 링 게이지
      const topPct = Math.round((topOption.probability || 0.35) * 100);
      const radius = 22;
      const circ = 2 * Math.PI * radius;
      const offset = circ - (topPct / 100) * circ;

      return (
        <div className="flex items-center gap-3 shrink-0 self-end md:self-center pl-2">
          <div className="hidden sm:flex flex-col items-end">
            <span className="text-[10px] font-bold text-sky-400">현재 1위 후보</span>
            <span className="text-xs font-black text-white max-w-[120px] truncate">
              {topOption.label}
            </span>
          </div>

          <div className="relative flex flex-col items-center justify-center w-[62px] h-[62px]">
            <svg className="w-[62px] h-[62px] -rotate-90 overflow-visible" viewBox="0 0 56 56">
              <circle cx="28" cy="28" r={radius} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="5.5" />
              <circle
                cx="28"
                cy="28"
                r={radius}
                fill="none"
                stroke="#38BDF8"
                strokeWidth="5.5"
                strokeDasharray={circ}
                strokeDashoffset={offset}
                strokeLinecap="round"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
              <span className="text-[14px] font-black text-white">{topPct}%</span>
              <span className="text-[9px] font-extrabold text-sky-400 mt-0.5">1위 독주</span>
            </div>
          </div>
        </div>
      );
    }

    // Binary: 반원 아크 게이지
    return (
      <div className="flex items-center gap-3 shrink-0 self-end md:self-center pl-2">
        <div className="relative flex flex-col items-center justify-center w-[88px] h-[54px]">
          <svg className="w-[84px] h-[48px] overflow-visible" viewBox="0 0 70 38">
            <path
              d="M 8 34 A 27 27 0 0 1 62 34"
              fill="none"
              stroke="rgba(255,255,255,0.1)"
              strokeWidth="5.5"
              strokeLinecap="round"
            />
            <path
              d="M 8 34 A 27 27 0 0 1 62 34"
              fill="none"
              stroke={isUp ? "#10b981" : "#f43f5e"}
              strokeWidth="5.5"
              strokeLinecap="round"
              strokeDasharray={Math.PI * 27}
              strokeDashoffset={Math.PI * 27 * (1 - leadPct / 100)}
              className="transition-all duration-700"
            />
          </svg>
          <div className="absolute bottom-0 flex flex-col items-center leading-none">
            <span className="text-[15px] font-black text-white tracking-tight">
              {leadPct}%
            </span>
            <span className={`text-[9.5px] font-bold ${isUp ? "text-emerald-400" : "text-rose-400"}`}>
              {isUp ? `${getShortOptionTag(firstOpt.label, "상승/찬성")} 우세` : `${getShortOptionTag(game.options[1]?.label || "반대", "반대")} 우세`}
            </span>
          </div>
        </div>
      </div>
    );
  };

  // ==========================================================
  // 우측 참여 패널 옵션 선택 UI (3종 분류별 차별화 렌더링)
  // ==========================================================
  const renderParticipationOptions = () => {
    // 1. Binary (양자택일): 대립 점유율 바 + 2분할 에메랄드 vs 로즈 캡슐
    if (effectiveType === "binary") {
      const opt1 = game.options[0];
      const opt2 = game.options[1];
      const p1 = Math.round((opt1?.probability || 0.5) * 100);
      const p2 = Math.max(1, 100 - p1);

      return (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs font-bold text-slate-300">
            <span className="flex items-center gap-1.5">
              <Scale className="w-3.5 h-3.5 text-emerald-400" />
              <span>양자택일 예측 선택</span>
            </span>
            <span className="text-[10.5px] text-slate-400">
              {p1}% vs {p2}%
            </span>
          </div>

          {/* 2분할 점유율 배틀 게이지 바 */}
          <div className="w-full h-2 rounded-full bg-slate-900 overflow-hidden flex border border-white/[0.06]">
            <div
              className="h-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-500"
              style={{ width: `${p1}%` }}
            />
            <div
              className="h-full bg-gradient-to-r from-rose-500 to-pink-500 transition-all duration-500"
              style={{ width: `${p2}%` }}
            />
          </div>

          <div className="grid grid-cols-1 gap-2.5">
            {game.options.map((opt, idx) => {
              const isSelected = selectedOption === opt.id;
              const theme = optionThemeMap[opt.id] || BINARY_THEMES[idx % 2];

              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSelectedOption(opt.id)}
                  className={`p-3.5 rounded-2xl border text-left flex justify-between items-center transition-all ${
                    isSelected ? theme.activeCard : theme.inactiveCard
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0 pr-2">
                    <span
                      className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 text-[10px] font-bold ${
                        isSelected ? theme.badgeBg : "bg-slate-800 text-slate-400"
                      }`}
                    >
                      {isSelected ? <CheckCircle2 className="w-3.5 h-3.5" /> : idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="font-extrabold text-xs truncate">{opt.label}</div>
                      <div className="text-[10.5px] text-slate-400 mt-0.5 truncate">
                        {opt.description ? `${opt.description} · ` : ""}예상 리워드 {(opt.odds || 2.0).toFixed(2)}x
                      </div>
                    </div>
                  </div>
                  <span className={`text-sm font-black shrink-0 ${theme.text}`}>
                    {((opt.probability || 0.5) * 100).toFixed(0)}%
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      );
    }

    // 2. WDL (승무패 · 3지선다): 3색 스코어 요약칩 + 3색 밸런스 바 + 3색 캡슐 카드
    if (effectiveType === "wdl") {
      const p0 = Math.round((game.options[0]?.probability || 0.34) * 100);
      const p1 = Math.round((game.options[1]?.probability || 0.33) * 100);
      const p2 = Math.max(1, 100 - p0 - p1);
      const wdlPcts = [p0, p1, p2];

      return (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs font-bold text-slate-300">
            <span className="flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-amber-400" />
              <span>승무패 · 3지선다 선택</span>
            </span>
            <span className="text-[10px] px-2 py-0.5 rounded bg-amber-950/60 text-amber-300 border border-amber-500/30">
              3파전 균형
            </span>
          </div>

          {/* 3열 콤팩트 스코어보드 퀵 셀렉트 칩 */}
          <div className="grid grid-cols-3 gap-1.5">
            {game.options.slice(0, 3).map((opt, idx) => {
              const isSelected = selectedOption === opt.id;
              const theme = optionThemeMap[opt.id] || WDL_THEMES[idx];
              return (
                <button
                  key={`chip-${opt.id}`}
                  type="button"
                  onClick={() => setSelectedOption(opt.id)}
                  className={`p-2 rounded-xl border text-center transition-all ${
                    isSelected
                      ? `${theme.chipBorder} ring-1 ring-white/40`
                      : "border-white/[0.07] bg-slate-950/60 text-slate-400 hover:border-white/20"
                  }`}
                >
                  <div className="text-[10px] font-bold truncate">
                    {getShortOptionTag(opt.label, `선택 ${idx + 1}`)}
                  </div>
                  <div className={`text-sm font-black mt-0.5 ${theme.text}`}>
                    {wdlPcts[idx]}%
                  </div>
                </button>
              );
            })}
          </div>

          {/* 3색 밸런스 점유율 바 */}
          <div className="w-full h-2 rounded-full bg-slate-900 overflow-hidden flex border border-white/[0.06]">
            <div className="h-full bg-emerald-500 transition-all duration-500" style={{ width: `${p0}%` }} />
            <div className="h-full bg-amber-400 transition-all duration-500" style={{ width: `${p1}%` }} />
            <div className="h-full bg-rose-500 transition-all duration-500" style={{ width: `${p2}%` }} />
          </div>

          {/* 3색 개별 선택 카드 (긴 옵션 라벨도 깨지지 않게 온전히 표시) */}
          <div className="grid grid-cols-1 gap-2">
            {game.options.map((opt, idx) => {
              const isSelected = selectedOption === opt.id;
              const theme = optionThemeMap[opt.id] || WDL_THEMES[idx % 3];

              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSelectedOption(opt.id)}
                  className={`p-3 rounded-2xl border text-left flex justify-between items-center transition-all ${
                    isSelected ? theme.activeCard : theme.inactiveCard
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0 pr-2">
                    <span
                      className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 text-[10px] font-black ${
                        isSelected ? theme.badgeBg : "bg-slate-800 text-slate-300"
                      }`}
                    >
                      {isSelected ? <CheckCircle2 className="w-3.5 h-3.5" /> : idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="font-extrabold text-xs truncate">{opt.label}</div>
                      <div className="text-[10.5px] text-slate-400 mt-0.5 truncate">
                        {opt.description ? `${opt.description} · ` : ""}예상 리워드 {(opt.odds || 3.0).toFixed(2)}x
                      </div>
                    </div>
                  </div>
                  <span className={`text-sm font-black shrink-0 ${theme.text}`}>
                    {((opt.probability || 0.33) * 100).toFixed(0)}%
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      );
    }

    // 3. Ranking (랭킹 · 다지선다 순위 예측): 실시간 순위 경쟁 프로그레스 리스트
    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between text-xs font-bold text-slate-300">
          <span className="flex items-center gap-1.5">
            <Trophy className="w-3.5 h-3.5 text-sky-400" />
            <span>순위 경쟁 후보 선택 ({game.options.length}개)</span>
          </span>
          <span className="text-[10px] px-2 py-0.5 rounded bg-sky-950/70 text-sky-300 border border-sky-500/30">
            실시간 지지율 순
          </span>
        </div>

        <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
          {sortedOptionsByProb.map((opt, rankIdx) => {
            const isSelected = selectedOption === opt.id;
            const theme = optionThemeMap[opt.id] || RANKING_THEMES[rankIdx % RANKING_THEMES.length];
            const pct = Math.round((opt.probability || 0.2) * 100);
            const rankBadge =
              rankIdx === 0
                ? "bg-amber-400 text-slate-950"
                : rankIdx === 1
                ? "bg-slate-300 text-slate-950"
                : rankIdx === 2
                ? "bg-amber-700 text-white"
                : "bg-slate-800 text-slate-400";

            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSelectedOption(opt.id)}
                className={`relative overflow-hidden w-full p-3 rounded-2xl border text-left transition-all ${
                  isSelected ? theme.activeCard : theme.inactiveCard
                }`}
              >
                {/* 배경 지분율 프로그레스 바 (미세한 실시간 게이지 효과) */}
                <div
                  className={`absolute left-0 top-0 bottom-0 opacity-15 transition-all duration-500 ${theme.barBg}`}
                  style={{ width: `${pct}%` }}
                />

                <div className="relative z-10 flex justify-between items-center">
                  <div className="flex items-center gap-2.5 min-w-0 pr-2">
                    <span
                      className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 text-[10px] font-black ${
                        isSelected ? theme.badgeBg : rankBadge
                      }`}
                    >
                      {isSelected ? <CheckCircle2 className="w-3.5 h-3.5" /> : `${rankIdx + 1}위`}
                    </span>
                    <div className="min-w-0">
                      <div className="font-extrabold text-xs truncate flex items-center gap-1.5">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: theme.hex }}
                        />
                        <span className="truncate">{opt.label}</span>
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5 truncate">
                        {opt.description ? `${opt.description} · ` : ""}예상 리워드 {(opt.odds || 4.0).toFixed(2)}x
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className={`text-sm font-black ${theme.text}`}>{pct}%</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  const typeBadgeMeta =
    effectiveType === "wdl"
      ? { label: "승무패 · 3지선다", className: "bg-amber-950/70 text-amber-300 border-amber-700/50" }
      : effectiveType === "ranking"
      ? { label: "랭킹 · 순위예측", className: "bg-purple-950/70 text-purple-300 border-purple-700/50" }
      : { label: "양자택일 · Binary", className: "bg-cyan-950/70 text-cyan-300 border-cyan-700/50" };

  return (
    <div className="min-h-screen text-slate-100 selection:bg-cyan-500 selection:text-white">
      {/* 상단 서브 헤더 네비게이션 */}
      <header className="sticky top-[60px] md:top-[142px] z-20 backdrop-blur-xl bg-[#090b12]/85 border-b border-white/[0.08]">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between">
          <Link
            href="/prediction"
            className="flex items-center gap-2 text-slate-400 hover:text-white text-xs font-bold transition-colors group"
          >
            <ArrowLeft className="w-4 h-4 group-hover:-translate-x-0.5 transition-transform" />
            <span>전체 예측 피드로 돌아가기</span>
          </Link>
          <div className="flex items-center gap-2.5 text-xs">
            <span className={`hidden sm:inline-flex px-2.5 py-0.5 rounded-full border font-bold ${typeBadgeMeta.className}`}>
              {typeBadgeMeta.label}
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-sky-950/80 text-sky-300 border border-sky-800/50 font-bold">
              {prefixTag || meta.categoryLabel}
            </span>
            <span className="text-amber-300 font-bold flex items-center gap-1">
              <Coins className="w-3.5 h-3.5 text-amber-400" />
              <span>보유: {balance.pmp.toLocaleString()} PMP</span>
            </span>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-6 space-y-6">
        {/* 연동된 실시간 라이브 응원톡 콤팩트 배너 (실제 개설된 경우만 LIVE 배너 노출) */}
        {!flags.liveBanner ? null : game.liveRoom ? (
          <Link
            href={`/live/${game.liveRoom.id}`}
            className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-gradient-to-r from-red-950/60 via-rose-900/30 to-slate-900 border border-red-500/35 hover:border-red-400 transition group text-xs"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-red-600 text-white text-[10.5px] font-black shrink-0">
                <Radio className="w-3 h-3 animate-pulse" />
                <span>LIVE 응원톡</span>
              </span>
              <span className="text-slate-200 font-bold truncate">
                {game.liveRoom.statusText}
              </span>
            </div>
            <span className="text-red-300 group-hover:text-white font-black shrink-0 flex items-center gap-1 transition">
              <span>입장하기</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </Link>
        ) : game.status === "ACTIVE" ? (
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 rounded-xl bg-slate-900/60 border border-white/[0.06] text-xs">
            <div className="flex items-center gap-2 text-slate-400">
              <Radio className="w-3.5 h-3.5 text-slate-500" />
              <span>
                {liveOpenNotice ?? "아직 개설된 LIVE 응원톡 방이 없습니다."}
              </span>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => void handleOpenLiveRoom()}
                disabled={isOpeningLive}
                className="px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 font-bold transition cursor-pointer disabled:opacity-50"
              >
                {isOpeningLive ? "개설 중..." : "+ LIVE 방 개설하기"}
              </button>
              <Link
                href="/live"
                className="text-slate-400 hover:text-slate-200 font-semibold flex items-center gap-1 transition"
              >
                <span>전체 라운지</span>
                <ArrowRight className="w-3 h-3" />
              </Link>
            </div>
          </div>
        ) : null}

        {/* 상세페이지 메인 헤더: 아주 연한 현실 실사 백드롭 + 심볼 + 제목 + 분류별 전용 게이지 + 이미지 교체 요청 */}
        <div
          className={`relative overflow-hidden rounded-2xl bg-gradient-to-br ${backdropTheme.cardSurfaceClass} backdrop-blur-md border ${backdropTheme.cardBorderClass} p-5 md:p-6 shadow-2xl`}
        >
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent ${backdropTheme.topEdgeLineClass} to-transparent z-20`}
          />
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0">
            <div
              className="absolute inset-0 bg-cover bg-center bg-no-repeat opacity-[0.25] scale-105"
              style={{ backgroundImage: `url('${backdropTheme.backdropSrc}')` }}
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#0b101d]/93 via-[#0d1423]/82 to-[#0b101d]/62" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0b101d]/90 via-transparent to-[#0b101d]/40" />
          </div>
          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-4">
              {/* 메인 피드 카드와 일치하는 스포츠 팀 컬러 SVG 배지 또는 마이크로 심볼 아바타 */}
              {(() => {
                const sportsMatchup = flags.sportsBadge
                  ? extractSportsMatchupBadges({
                      title: game.title,
                      category: game.category,
                      subcategory: game.subcategory,
                      optionLabels: game.options.map((o) => o.label),
                    })
                  : null;
                if (sportsMatchup) {
                  return <SportsMatchupBadgeCluster matchup={sportsMatchup} variant="detail" />;
                }
                return (
                  <div
                    className={`w-14 h-14 rounded-2xl ${meta.bgClass} border ${meta.borderClass} flex flex-col items-center justify-center shrink-0 shadow-lg`}
                  >
                    <span className={`${meta.textClass} text-2xl`}>{meta.symbol}</span>
                    {meta.subLabel && (
                      <span className="text-[9px] font-black opacity-85 text-white leading-none mt-0.5">
                        {meta.subLabel}
                      </span>
                    )}
                  </div>
                );
              })()}

              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 font-semibold">
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-950/70 text-emerald-300 border border-emerald-700/50 font-bold">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                    <span>{oracleSpec.badge}</span>
                  </span>
                  <span>•</span>
                  <span className="text-amber-400 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    마감: {new Date(game.endTime).toLocaleDateString("ko-KR")}
                  </span>
                  <span>•</span>
                  <span className="text-sky-400 font-bold">
                    참여 시민 {game.participantCount.toLocaleString()}명 · 누적 {game.totalVolume.toLocaleString()} PMP
                  </span>
                </div>

                <h1 className="text-xl md:text-2xl font-black text-white leading-snug">
                  {cleanTitle}
                </h1>
              </div>
            </div>

            {/* 우측 헤더: Binary / WDL / Ranking 전용 게이지 + 권리신고/이미지 교체 요청 */}
            <div className="flex flex-col items-end gap-2 shrink-0">
              {renderHeaderGauge()}
              <ImageTakedownModal gameId={game.id} gameTitle={cleanTitle} />
            </div>
          </div>
        </div>

        {/* 2-Column Grid Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* ======================================================== */}
          {/* Left Column (2 cols): 그래프 ➔ 의사결정 브리핑 ➔ 의제 정보 ➔ 소셜 갤러리 */}
          {/* ======================================================== */}
          <div className="lg:col-span-2 space-y-6">
            {/* 1. 데이터 센터 */}
            <Card className="p-5 bg-[#111622] border-white/[0.08] space-y-4 shadow-xl">
              <div className="flex items-center justify-between gap-2 border-b border-white/[0.08] pb-3">
                <div className="flex items-center gap-2 shrink-0 whitespace-nowrap">
                  <BarChart3 className="w-4 h-4 text-sky-400 shrink-0" />
                  <span className="text-sm font-extrabold text-white whitespace-nowrap">데이터 센터</span>
                </div>

                <div className="flex flex-nowrap items-center gap-1 text-xs font-bold bg-slate-950/80 p-1 rounded-xl border border-white/[0.06] overflow-x-auto">
                  <button
                    type="button"
                    onClick={() => handleSwitchChartTab("trend")}
                    className={`px-2.5 sm:px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                      chartTab === "trend"
                        ? "bg-sky-500 text-white shadow-md font-extrabold"
                        : "text-slate-400 hover:text-white"
                    }`}
                  >
                    <TrendingUp className="w-3.5 h-3.5 shrink-0" />
                    <span>추이</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSwitchChartTab("distribution")}
                    className={`px-2.5 sm:px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                      chartTab === "distribution"
                        ? "bg-sky-500 text-white shadow-md font-extrabold"
                        : "text-slate-400 hover:text-white"
                    }`}
                  >
                    <PieChart className="w-3.5 h-3.5 shrink-0" />
                    <span>비중</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSwitchChartTab("my_bets")}
                    className={`px-2.5 sm:px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                      chartTab === "my_bets"
                        ? "bg-purple-600 text-white shadow-md font-extrabold"
                        : "text-slate-400 hover:text-white"
                    }`}
                  >
                    <span>내 참여 ({bets.length})</span>
                  </button>
                </div>
              </div>

              {/* 탭 1: 실시간 시계열 확률 추이 차트 + 한국 개표방송 중계 연출 */}
              {chartTab === "trend" && (
                <div className="space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 px-1">
                    <span>
                      {effectiveType === "ranking"
                        ? "후보별 실시간 지지율 순위 경쟁 추이"
                        : effectiveType === "wdl"
                        ? "3대 선택지 실시간 여론 밸런스 추이"
                        : "시간대별 찬/반 확률 변동 추이"}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setBroadcastMode((prev) => !prev)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-extrabold transition ${
                          broadcastMode
                            ? "bg-amber-500/18 text-amber-200 border-amber-400/40"
                            : "bg-slate-900/80 text-slate-400 border-white/10 hover:text-white"
                        }`}
                      >
                        {broadcastMode ? (
                          <>
                            <Tv className="w-3.5 h-3.5" />
                            <span>개표방송 중계 ON</span>
                          </>
                        ) : (
                          <>
                            <BarChart2 className="w-3.5 h-3.5" />
                            <span>심플 차트</span>
                          </>
                        )}
                      </button>
                      <span className="text-emerald-400 font-bold inline-flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                        <span>LIVE</span>
                      </span>
                    </div>
                  </div>

                  {broadcastMode && (
                    <ElectionBroadcastBar
                      mode={effectiveType}
                      options={game.options.map((opt, idx) => ({
                        id: opt.id,
                        label: opt.label,
                        pct: Math.round((opt.probability || 0) * 100),
                        color:
                          optionThemeMap[opt.id]?.hex ||
                          RANKING_THEMES[idx % RANKING_THEMES.length].hex,
                      }))}
                      timeline={lineChartData}
                    />
                  )}

                  <div className="min-h-[260px] w-full flex flex-col justify-end">
                    <ProbabilityLineChart
                      data={lineChartData}
                      lines={game.options.map((opt, idx) => ({
                        dataKey: opt.id,
                        name: opt.label,
                        color: optionThemeMap[opt.id]?.hex || RANKING_THEMES[idx % RANKING_THEMES.length].hex,
                        strokeWidth: 2.5,
                      }))}
                      isDarkMode={true}
                      broadcastMode={broadcastMode}
                    />
                  </div>
                </div>
              )}

              {/* 탭 2: 옵션별 참여 비중 분포 (도넛 차트 + 옵션 컬러 범례 매트릭스) */}
              {chartTab === "distribution" && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs text-slate-400 px-1">
                    <span>시민들이 선택한 각 옵션별 지분율 및 PMP 배분 현황</span>
                    <span className="text-purple-400 font-bold">누적 {game.totalVolume.toLocaleString()} PMP</span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center py-2">
                    <div className="flex items-center justify-center">
                      <BettingDistributionChart
                        data={game.options.map((opt, i) => ({
                          option: opt.label,
                          amount: opt.volume || Math.max(1000, Math.round((game.totalVolume || 35000) * (opt.probability || 0.3))),
                          percentage: Math.round((opt.probability || 0.3) * 100),
                          color: optionThemeMap[opt.id]?.hex || RANKING_THEMES[i % RANKING_THEMES.length].hex,
                        }))}
                        isDarkMode={true}
                      />
                    </div>
                    <div className="space-y-2">
                      {sortedOptionsByProb.map((opt, idx) => {
                        const hex = optionThemeMap[opt.id]?.hex || RANKING_THEMES[idx % RANKING_THEMES.length].hex;
                        const pct = Math.round((opt.probability || 0.3) * 100);
                        const vol = opt.volume || Math.round((game.totalVolume || 35000) * (opt.probability || 0.3));
                        return (
                          <div
                            key={`legend-${opt.id}`}
                            className="flex items-center justify-between p-2.5 rounded-xl bg-slate-950/70 border border-white/[0.06] text-xs"
                          >
                            <div className="flex items-center gap-2 min-w-0 pr-2">
                              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: hex }} />
                              <span className="font-bold text-slate-200 truncate">{opt.label}</span>
                            </div>
                            <div className="flex items-center gap-2.5 shrink-0">
                              <span className="text-[11px] text-slate-400">{vol.toLocaleString()} PMP</span>
                              <span className="font-black text-white w-9 text-right">{pct}%</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* 탭 3: 내 참여 내역 */}
              {chartTab === "my_bets" && (
                <div className="space-y-3">
                  <div className="text-xs text-slate-400 px-1">
                    본인이 이 의제에 참여한 예측 투표 내역입니다.
                  </div>
                  {bets.length === 0 ? (
                    <div className="text-xs text-slate-400 text-center py-12 bg-slate-950/40 rounded-xl border border-white/[0.04]">
                      아직 이 의제에 참여한 투표 내역이 없습니다. 우측 패널에서 첫 예측에 참여해보세요!
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {bets.map((b) => {
                        const matchedOpt = game.options.find((o) => o.id === b.selectedOption);
                        return (
                          <div key={b.betId} className="flex justify-between items-center p-3.5 rounded-xl bg-slate-950 border border-white/[0.06] text-xs">
                            <div>
                              <span className="font-extrabold text-sky-300">
                                {matchedOpt?.label || b.selectedOption}
                              </span>
                              <div className="text-[10px] text-slate-500 mt-0.5">
                                {new Date(b.createdAt).toLocaleString("ko-KR")}
                              </div>
                            </div>
                            <span className="font-black text-amber-300 text-sm">
                              {b.betAmount.toLocaleString()} PMP
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

            </Card>

            {/* 2. AI 균형 의사결정 브리핑 (유형별 고가독성 비교 뷰) */}
            {flags.aiBriefing && (
              <div
                ref={briefingSectionRef}
                onClick={() => {
                  viewedBriefingRef.current = true;
                }}
              >
                <BalancedDecisionBriefing
                  gameId={game.id}
                  gameTitle={game.title}
                  options={game.options}
                  selectedOptionId={selectedOption}
                  onSelectOption={setSelectedOption}
                  initialBriefing={initialBriefing}
                />
              </div>
            )}

            {/* 3. 연동된 AI 모델별 독립 예측 현황 */}
            {flags.aiForecasts && (
              <div
                ref={aiSectionRef}
                onClick={() => {
                  viewedAiRef.current = true;
                }}
              >
                <AiForecastSection
                  gameId={game.id}
                  initialForecasts={initialForecasts}
                />
              </div>
            )}

            {/* 4. 관련 최신 뉴스 (네이버 뉴스 Open API · 30분 캐시 · 최신 기사 필터) */}
            {flags.naverNews && <RelatedNewsSection articles={relatedNews} />}
          </div>

          {/* ======================================================== */}
          {/* Right Column (1 col): 황금 모래시계 (최상단) & 3종 맞춤형 참여 패널 */}
          {/* ======================================================== */}
          <div className="space-y-5">
            {/* 상세페이지 황금 모래시계 위젯 (시선 집중 최상단 배치) */}
            {flags.hourglass && (
              <MoneyWaveWaterfallCard totalPrizePool={Math.round(game.prizePool || 22817)} />
            )}

            {/* 시민 예측 참여 패널 (Binary / WDL / Ranking 맞춤형 단일 참여 플로우) */}
            <Card className="p-5 bg-gradient-to-b from-[#131b2e] via-[#0f172a] to-[#090b12] border-sky-400/20 space-y-4 shadow-2xl">
              <div className="flex justify-between items-center pb-3 border-b border-white/[0.08] gap-2">
                <span className="text-sm font-extrabold text-white flex items-center gap-1.5 whitespace-nowrap">
                  <Sparkles className="w-4 h-4 text-amber-400" />
                  <span>시민 예측 참여</span>
                </span>
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-sky-500/12 border border-sky-400/30 text-[10.5px] font-bold text-sky-200">
                  <Image
                    src="/images/characters/sprites/ollie/expr-1.png"
                    alt="탐정 프레디"
                    width={22}
                    height={22}
                    unoptimized
                    className="w-5 h-5 object-contain"
                  />
                  <span>DNA 자동 기록</span>
                </span>
              </div>

              {/* 3대 분류 맞춤형 옵션 선택기 */}
              {renderParticipationOptions()}

              {/* 핵심 예상 리워드 1줄 요약 바 */}
              <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-slate-950/80 border border-white/[0.07] text-xs">
                <span className="text-slate-400 font-semibold">예상 수령</span>
                <span className="font-black text-emerald-300">
                  ~{participationEconomy.baseEstimatedPmc.toLocaleString()} PMC
                </span>
              </div>

              {/* 3단 확신 칩 선택기 + 직접 입력 토글 + DNA 마이크로 거울 피드백 */}
              <ConvictionStakeSelector
                stakeAmount={stakeAmount}
                onChangeStake={setStakeAmount}
                balancePmp={balance.pmp}
                minimumStake={game.minimumStake || 100}
                maximumStake={game.maximumStake || 50000}
                mirrorFeedback={mirrorFeedback}
                feedbackMsg={feedbackMsg}
              />

              {/* 예측 제출 버튼 */}
              <button
                type="button"
                onClick={handlePlaceBet}
                disabled={
                  game.status !== "ACTIVE" ||
                  stakeAmount > balance.pmp ||
                  stakeAmount < (game.minimumStake || 100) ||
                  isPending
                }
                className={`w-full py-3.5 rounded-xl text-white font-extrabold text-sm shadow-xl transition-all ${
                  game.status !== "ACTIVE" ||
                  stakeAmount > balance.pmp ||
                  stakeAmount < (game.minimumStake || 100) ||
                  isPending
                    ? "bg-slate-800 text-slate-500 cursor-not-allowed opacity-60"
                    : "bg-gradient-to-r from-sky-500 via-cyan-500 to-emerald-500 shadow-cyan-500/20 hover:from-sky-400 hover:to-emerald-400"
                }`}
              >
                {game.status === "SETTLED"
                  ? "결과 정산 완료된 의제"
                  : game.status !== "ACTIVE"
                  ? "예측 참여 마감된 의제"
                  : isPending
                  ? "참여 처리 중..."
                  : stakeAmount > balance.pmp
                  ? "PMP 잔액 부족"
                  : stakeAmount < (game.minimumStake || 100)
                  ? `최소 ${(game.minimumStake || 100).toLocaleString()} PMP 이상 필요`
                  : "예측 투표 참여하기"}
              </button>
            </Card>
          </div>
        </div>
      </main>
    </div>
  );
}
