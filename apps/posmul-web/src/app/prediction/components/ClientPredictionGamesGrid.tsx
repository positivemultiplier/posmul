"use client";

import { useState, useMemo, useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  PredictionGameCard,
  resolveGameVisualMeta,
  splitTitlePrefix,
} from "../../../bounded-contexts/prediction/presentation/components/PredictionGameCard";
import { MoneyWaveWaterfallCard } from "../../../bounded-contexts/prediction/presentation/components/MoneyWaveWaterfallCard";
import { PredictionMascotLoungeBar } from "../../../bounded-contexts/prediction/presentation/components/PredictionMascotLoungeBar";
import {
  PredictionType,
  GameStatus,
} from "../../../bounded-contexts/prediction/domain/value-objects/prediction-types";
import {
  Flame,
  ChevronLeft,
  ChevronRight,
  Bookmark,
  Share2,
  Search,
  Info,
  Pause,
  Play,
  Coins,
  Clock,
  Plus,
  Tv,
  BarChart2,
} from "lucide-react";
import { resolvePredictionBackdropTheme } from "../../../bounded-contexts/prediction/presentation/utils/prediction-visual-theme";
import { ElectionBroadcastBar } from "../../../bounded-contexts/prediction/presentation/components/charts/ElectionBroadcastBar";

export interface PredictionGame {
  id: string;
  slug: string;
  href?: string;
  title: string;
  description: string;
  predictionType: PredictionType;
  category?: string;
  subcategory?: string;
  dataSource?: string;
  backdropImageUrl?: string;
  regionLevel?: "NATION" | "REGION" | "LOCAL" | "DONG";
  regionName?: string;
  options: Array<{
    id: string;
    text: string;
    currentOdds: number;
  }>;
  startTime: string | Date;
  endTime: string | Date;
  settlementTime: string | Date;
  minimumStake: number;
  maximumStake: number;
  maxParticipants?: number;
  currentParticipants: number;
  status: GameStatus;
  totalStake: number;
  gameImportanceScore: number;
  allocatedPrizePool: number;
  createdAt: string | Date;
}

export interface UserPrediction {
  prediction_id: string;
  game_id: string;
  bet_amount: number | null;
  is_active: boolean;
  prediction_data: Record<string, unknown> | null;
}

export type SortOption = "latest" | "prize_pool" | "closing_soon" | "hot";

export interface ClientPredictionGamesGridProps {
  games: PredictionGame[];
  userId?: string;
  userPredictions?: UserPrediction[];
  basePath?: string;
  /** 대분류 카테고리 칩 표시 여부 */
  showCategoryFilter?: boolean;
  /** 정렬 툴바(최신순, 상금순, 마감임박) 표시 여부 */
  showSortToolbar?: boolean;
  /** 초기 정렬 옵션 (URL 쿼리 연동용) */
  initialSort?: SortOption;
  /** 서브마켓 필터 슬롯 */
  extraFilters?: React.ReactNode;
  /** 서버에서 집계한 실시간 플랫폼 MoneyWave 상금풀 */
  platformTotalPool?: number;
}

interface CategoryChipItem {
  id: string;
  label: string;
  aliases: string[];
}

const CATEGORY_CHIPS: CategoryChipItem[] = [
  { id: "ALL", label: "전체 (All)", aliases: ["ALL"] },
  { id: "ECONOMY", label: "경제 · 금융", aliases: ["ECONOMY"] },
  { id: "ENTERTAINMENT", label: "K-콘텐츠 · 엔터", aliases: ["ENTERTAINMENT", "CULTURE"] },
  { id: "POLITICS", label: "정치 · 입법", aliases: ["POLITICS"] },
  { id: "SPORTS", label: "스포츠", aliases: ["SPORTS"] },
  { id: "INVEST", label: "소비 · 트렌드", aliases: ["INVEST", "CONSUME"] },
];

const REGION_LEVEL_CHIPS: Array<{ id: string; label: string }> = [
  { id: "ALL", label: "전체 스케일" },
  { id: "NATION", label: "나라 (전국)" },
  { id: "REGION", label: "시·도 (광역)" },
  { id: "LOCAL", label: "구·군 (우리구)" },
  { id: "DONG", label: "동·읍·면 (우리동네)" },
];

const matchesCategory = (gameCategory: string | undefined, chipId: string): boolean => {
  if (chipId === "ALL") return true;
  const cat = gameCategory?.toUpperCase() || "";
  const chip = CATEGORY_CHIPS.find((c) => c.id === chipId);
  if (!chip) return false;
  return chip.aliases.includes(cat);
};

/**
 * 스포트라이트 마켓용 결정론적 시계열 다중 확률 곡선 SVG 좌표 생성 (Binary / WDL / Ranking 공용)
 */
function buildSpotlightChartPaths(
  gameId: string,
  targetPcts: number[],
  colors: string[]
) {
  const seed =
    gameId.charCodeAt(0) * 13 +
    gameId.charCodeAt(Math.floor(gameId.length / 2)) * 7 +
    gameId.charCodeAt(gameId.length - 1) * 19;

  // 차트 높이 180px (0% = 165, 90% = 20)
  const pctToY = (pct: number) => {
    const clamped = Math.max(2, Math.min(88, pct));
    return Math.round(165 - (clamped / 90) * 145);
  };

  const toStepCurve = (pts: number[][]) =>
    pts
      .map(([x, y], idx) => {
        if (idx === 0) return `M ${x} ${y}`;
        const [prevX, prevY] = pts[idx - 1];
        const midX = Math.round((prevX + x) / 2);
        return `C ${midX} ${prevY}, ${midX} ${y}, ${x} ${y}`;
      })
      .join(" ");

  const xCoords = [0, 70, 140, 210, 280, 350, 420, 485];

  const series = targetPcts.map((targetPct, sIdx) => {
    const localSeed = seed + sIdx * 29;
    const baseStart = Math.max(8, Math.min(82, targetPct + ((localSeed % 17) - 8)));
    const p1 = Math.max(6, Math.min(84, baseStart + (((localSeed * 3) % 13) - 6)));
    const p2 = Math.max(6, Math.min(84, Math.round((p1 + targetPct) / 2) + ((localSeed % 11) - 5)));
    const p3 = Math.max(6, Math.min(85, Math.round((p2 + targetPct * 2) / 3) + ((localSeed % 7) - 3)));

    const seriesPcts = [
      baseStart,
      Math.max(5, Math.min(85, baseStart + (sIdx % 2 === 0 ? 3 : -2))),
      p1,
      Math.max(5, Math.min(85, p1 + (sIdx % 2 === 0 ? -3 : 3))),
      p2,
      p3,
      Math.max(5, Math.min(85, Math.round((p3 + targetPct) / 2))),
      targetPct,
    ];

    const pts = xCoords.map((x, idx) => [x, pctToY(seriesPcts[idx])]);
    const path = toStepCurve(pts);
    return {
      path,
      areaPath: `${path} L 485 165 L 0 165 Z`,
      last: pts[pts.length - 1],
      color: colors[sIdx] || "#38bdf8",
    };
  });

  return series;
}

export function ClientPredictionGamesGrid({
  games,
  userId,
  userPredictions = [],
  basePath = "/prediction",
  showCategoryFilter = false,
  showSortToolbar = true,
  initialSort = "latest",
  extraFilters,
  platformTotalPool,
}: ClientPredictionGamesGridProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
  const [selectedRegionLevel, setSelectedRegionLevel] = useState<string>("ALL");
  const [sortBy, setSortBy] = useState<SortOption>(initialSort);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [spotlightIndex, setSpotlightIndex] = useState<number>(0);
  const [isAutoPlaying, setIsAutoPlaying] = useState<boolean>(true);
  const [isSpotlightHovered, setIsSpotlightHovered] = useState<boolean>(false);
  const [broadcastMode, setBroadcastMode] = useState<boolean>(true);

  useEffect(() => {
    setSortBy(initialSort);
  }, [initialSort]);

  const getPredictionForGame = (gameId: string): UserPrediction | undefined => {
    return userPredictions.find((p) => p.game_id === gameId && p.is_active);
  };

  // 1단계: 카테고리 + 공간 계층 + 검색어 필터링
  const filteredGames = useMemo(() => {
    return games.filter((game) => {
      const catMatch = !showCategoryFilter || matchesCategory(game.category, selectedCategory);
      if (!catMatch) return false;
      const regionMatch =
        selectedRegionLevel === "ALL" ||
        (game.regionLevel || "NATION") === selectedRegionLevel;
      if (!regionMatch) return false;
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        game.title.toLowerCase().includes(q) ||
        game.description.toLowerCase().includes(q) ||
        (game.subcategory || "").toLowerCase().includes(q) ||
        (game.regionName || "").toLowerCase().includes(q)
      );
    });
  }, [games, showCategoryFilter, selectedCategory, selectedRegionLevel, searchQuery]);

  // 2단계: 정렬 적용
  const sortedGames = useMemo(() => {
    const list = [...filteredGames];
    if (sortBy === "prize_pool") {
      return list.sort((a, b) => (b.allocatedPrizePool || 0) - (a.allocatedPrizePool || 0));
    }
    if (sortBy === "hot") {
      return list.sort(
        (a, b) =>
          (b.currentParticipants || 0) * 100 +
          (b.allocatedPrizePool || 0) -
          ((a.currentParticipants || 0) * 100 + (a.allocatedPrizePool || 0))
      );
    }
    if (sortBy === "closing_soon") {
      const now = Date.now();
      return list.sort((a, b) => {
        const timeA = new Date(a.endTime).getTime();
        const timeB = new Date(b.endTime).getTime();
        if (timeA < now && timeB >= now) return 1;
        if (timeB < now && timeA >= now) return -1;
        return timeA - timeB;
      });
    }
    return list.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }, [filteredGames, sortBy]);

  // 스포트라이트 후보: RANKING / WIN_DRAW_LOSE / BINARY 3대 분류 및 카테고리 균형 큐레이션 (최대 5개)
  const spotlightCandidates = useMemo(() => {
    const base = filteredGames.length > 0 ? filteredGames : games;
    const scoreOf = (g: PredictionGame) =>
      (g.allocatedPrizePool || 0) + (g.gameImportanceScore || 1) * 300;
    const ranked = [...base].sort((a, b) => scoreOf(b) - scoreOf(a));

    const picked: PredictionGame[] = [];
    const pickedIds = new Set<string>();
    const pickedCategories = new Set<string>();

    const pickOne = (predicate: (g: PredictionGame) => boolean) => {
      const found = ranked.find((g) => !pickedIds.has(g.id) && predicate(g));
      if (found) {
        picked.push(found);
        pickedIds.add(found.id);
        if (found.category) pickedCategories.add(found.category);
      }
    };

    // 1~3번 슬라이드에 3대 분류(Ranking, WDL, Binary) 대표 마켓 우선 편성
    pickOne(
      (g) => g.predictionType === PredictionType.RANKING || g.options.length >= 4
    );
    pickOne((g) => g.predictionType === PredictionType.WIN_DRAW_LOSE);
    pickOne((g) => g.predictionType === PredictionType.BINARY);

    // 남은 슬라이드는 아직 노출 안 된 카테고리 우선 + 점수 순 채우기
    for (let i = picked.length; i < 5; i++) {
      pickOne((g) => Boolean(g.category && !pickedCategories.has(g.category)));
    }
    for (const g of ranked) {
      if (picked.length >= 5) break;
      if (!pickedIds.has(g.id)) {
        picked.push(g);
        pickedIds.add(g.id);
      }
    }

    return picked;
  }, [filteredGames, games]);

  // 자동 슬라이드 전환 (5초 간격, 마우스 오버 시 일시정지)
  useEffect(() => {
    if (!isAutoPlaying || isSpotlightHovered || spotlightCandidates.length <= 1) {
      return;
    }
    const timer = setInterval(() => {
      setSpotlightIndex((prev) => (prev + 1) % spotlightCandidates.length);
    }, 5000);
    return () => clearInterval(timer);
  }, [isAutoPlaying, isSpotlightHovered, spotlightCandidates.length]);

  const safeSpotlightIdx =
    spotlightCandidates.length > 0 ? spotlightIndex % spotlightCandidates.length : 0;
  const featuredGame = spotlightCandidates[safeSpotlightIdx];
  const prevSpotlightGame =
    spotlightCandidates.length > 2
      ? spotlightCandidates[
          (safeSpotlightIdx - 1 + spotlightCandidates.length) % spotlightCandidates.length
        ]
      : undefined;
  const nextSpotlightGame =
    spotlightCandidates.length > 1
      ? spotlightCandidates[(safeSpotlightIdx + 1) % spotlightCandidates.length]
      : undefined;

  // 우측 Hot topics TOP 5
  const hotTopics = useMemo(() => {
    const base = games.length > 0 ? games : [];
    return [...base]
      .sort(
        (a, b) =>
          (b.allocatedPrizePool || 0) +
          (b.currentParticipants || 0) * 80 -
          ((a.allocatedPrizePool || 0) + (a.currentParticipants || 0) * 80)
      )
      .slice(0, 5);
  }, [games]);

  const totalActivePrizePool = useMemo(() => {
    const gamesSum = games.reduce((acc, g) => acc + Math.round(g.allocatedPrizePool || 1200), 0);
    if (typeof platformTotalPool === "number" && platformTotalPool > 0) {
      return Math.round(platformTotalPool);
    }
    return gamesSum;
  }, [games, platformTotalPool]);

  return (
    <div className="space-y-6">
      {/* 최상단 인터랙티브 '프레디 & 포스멀 프렌즈' 예측 스카우팅 라운지 바 */}
      <PredictionMascotLoungeBar
        activeCount={sortedGames.length}
        totalPool={totalActivePrizePool}
      />

      {/* =====================================================================
          상단 2-Column 비대칭 대시보드 (Polymarket Featured Spotlight + Hot Topics)
         ===================================================================== */}
      {featuredGame && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* 좌측 (8 cols): Featured Market Spotlight */}
          <div
            className="lg:col-span-8 flex flex-col justify-between"
            onMouseEnter={() => setIsSpotlightHovered(true)}
            onMouseLeave={() => setIsSpotlightHovered(false)}
          >
            {(() => {
              const meta = resolveGameVisualMeta(
                featuredGame.title,
                featuredGame.category,
                featuredGame.subcategory
              );
              const { prefixTag, cleanTitle } = splitTitlePrefix(featuredGame.title);
              const isBinary =
                featuredGame.predictionType === PredictionType.BINARY ||
                featuredGame.options.length <= 2;
              const isWdl =
                featuredGame.predictionType === PredictionType.WIN_DRAW_LOSE &&
                featuredGame.options.length === 3;
              const isRanking = !isBinary && !isWdl;

              const rawOptions =
                featuredGame.options.length > 0
                  ? featuredGame.options
                  : [
                      { id: "yes", text: "예 (Yes)", currentOdds: 0.68 },
                      { id: "no", text: "아니오 (No)", currentOdds: 0.32 },
                    ];

              const orderedOptions = isRanking
                ? [...rawOptions].sort((a, b) => (b.currentOdds || 0) - (a.currentOdds || 0))
                : rawOptions;

              const topOptions = orderedOptions.slice(0, isBinary ? 2 : 3);
              const seriesColors = isWdl
                ? ["#10b981", "#f59e0b", "#f43f5e"]
                : isRanking
                ? ["#38bdf8", "#f59e0b", "#a78bfa"]
                : ["#38bdf8", "#f59e0b"];

              const pcts = topOptions.map((opt, idx) => {
                if (typeof opt.currentOdds === "number" && opt.currentOdds > 0) {
                  return Math.round(opt.currentOdds * 100);
                }
                if (isBinary && idx === 1 && topOptions[0]) {
                  return Math.max(1, 100 - Math.round((topOptions[0].currentOdds || 0.6) * 100));
                }
                return Math.round(100 / Math.max(2, orderedOptions.length));
              });

              const chartSeries = buildSpotlightChartPaths(
                featuredGame.id,
                pcts,
                seriesColors
              );
              const targetHref = featuredGame.href ?? `${basePath}/${featuredGame.slug}`;
              const descFirstLine =
                featuredGame.description.split("\n")[0] ||
                "공인 기관 실시간 데이터를 기반으로 자동 정산되는 핵심 예측 의제입니다.";
              const backdropTheme = resolvePredictionBackdropTheme({
                category: featuredGame.category,
                subcategory: featuredGame.subcategory,
                title: featuredGame.title,
                customBackdropUrl: featuredGame.backdropImageUrl,
              });
              const broadcastOptions = topOptions.map((opt, idx) => ({
                id: opt.id || `opt-${idx}`,
                label: opt.text,
                pct: pcts[idx] ?? 0,
                color: seriesColors[idx] || "#38bdf8",
              }));

              return (
                <div
                  className={`relative overflow-hidden rounded-2xl bg-gradient-to-br ${backdropTheme.cardSurfaceClass} backdrop-blur-md border ${backdropTheme.cardBorderClass} p-5 sm:p-6 shadow-2xl flex flex-col justify-between h-full`}
                >
                  {/* 최상단 1px 유리 하이라이트 */}
                  <div
                    aria-hidden="true"
                    className={`pointer-events-none absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent ${backdropTheme.topEdgeLineClass} to-transparent z-20`}
                  />
                  {/* 아주 연한 현실 실사 에디토리얼 백드롭 */}
                  <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0">
                    <div
                      className="absolute inset-0 bg-cover bg-center bg-no-repeat opacity-[0.23] scale-105 transition-all duration-700"
                      style={{ backgroundImage: `url('${backdropTheme.backdropSrc}')` }}
                    />
                    <div className="absolute inset-0 bg-gradient-to-r from-[#0b101d]/93 via-[#0d1322]/82 to-[#0b101d]/62" />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0b101d]/92 via-transparent to-[#0b101d]/40" />
                  </div>

                  {/* 스포트라이트 상단 헤더 */}
                  <div className="relative z-10 flex items-start justify-between gap-4 mb-5">
                    <Link href={targetHref} className="flex items-center gap-3.5 group">
                      <div
                        className={`w-12 h-12 rounded-xl ${meta.bgClass} border ${meta.borderClass} flex flex-col items-center justify-center shrink-0 shadow-md`}
                      >
                        <span className={meta.textClass}>{meta.symbol}</span>
                        {meta.subLabel && (
                          <span className="text-[9px] font-bold text-white/85 leading-none mt-0.5">
                            {meta.subLabel}
                          </span>
                        )}
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-sky-300 font-bold mb-0.5">
                          <span>{prefixTag || meta.categoryLabel}</span>
                          <span className="text-slate-500">·</span>
                          <span className="text-slate-300 font-medium">{meta.sourceLabel}</span>
                          {/* 의제 핵심 설명 호버 말풍선 */}
                          <div className="relative group/desc inline-flex items-center">
                            <span
                              tabIndex={0}
                              role="button"
                              aria-label="의제 설명 보기"
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                              }}
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-[10px] font-semibold text-slate-400 hover:text-sky-300 transition-colors"
                            >
                              <Info className="w-3 h-3" />
                              <span className="hidden sm:inline">요약</span>
                            </span>
                            <div className="pointer-events-none opacity-0 translate-y-1 group-hover/desc:opacity-100 group-hover/desc:translate-y-0 group-focus-within/desc:opacity-100 group-focus-within/desc:translate-y-0 transition-all duration-150 absolute left-0 top-full mt-2 z-40 w-64 sm:w-80 p-3 rounded-xl bg-slate-900/95 backdrop-blur-md border border-sky-500/30 shadow-2xl text-xs font-normal text-slate-200 leading-relaxed">
                              <div className="text-[10.5px] font-bold text-sky-400 mb-1">
                                {meta.sourceLabel} 기준
                              </div>
                              {descFirstLine}
                            </div>
                          </div>
                        </div>
                        <h2 className="text-lg sm:text-xl font-extrabold text-white group-hover:text-sky-300 transition-colors leading-snug">
                          {cleanTitle}
                        </h2>
                      </div>
                    </Link>

                    <div className="flex items-center gap-1.5 sm:gap-2 text-slate-400 shrink-0">
                      <span
                        className={`hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                          isRanking
                            ? "bg-sky-500/10 text-sky-300 border-sky-500/30"
                            : isWdl
                            ? "bg-amber-500/10 text-amber-300 border-amber-500/30"
                            : "bg-emerald-500/10 text-emerald-300 border-emerald-500/30"
                        }`}
                      >
                        {isRanking ? "다자 순위" : isWdl ? "3지선다 승부" : "양자택일"}
                      </span>
                      {spotlightCandidates.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setIsAutoPlaying((prev) => !prev)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-white/[0.08] text-[11px] font-bold text-slate-300 hover:text-white transition"
                          title={isAutoPlaying ? "자동 슬라이드 일시정지" : "자동 슬라이드 재생"}
                        >
                          {isAutoPlaying ? (
                            <Pause className="w-3 h-3 text-sky-400" />
                          ) : (
                            <Play className="w-3 h-3 text-emerald-400" />
                          )}
                          <span>
                            {safeSpotlightIdx + 1}/{spotlightCandidates.length}
                          </span>
                        </button>
                      )}
                      <Link
                        href={targetHref}
                        className="p-2 rounded-lg bg-slate-900/80 hover:bg-slate-800 border border-white/[0.06] text-slate-400 hover:text-white transition"
                        title="마켓 상세 보기"
                      >
                        <Share2 className="w-4 h-4" />
                      </Link>
                      <button
                        type="button"
                        className="p-2 rounded-lg bg-slate-900/80 hover:bg-slate-800 border border-white/[0.06] text-slate-400 hover:text-amber-300 transition"
                        title="관심 마켓 북마크"
                      >
                        <Bookmark className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* 스포트라이트 본문: 좌측(핵심 선택지 확률 바 + 상금/참여 CTA) / 우측(시간축 정렬 다중 확률 차트) */}
                  <div className="relative z-10 grid grid-cols-1 md:grid-cols-12 gap-6 items-stretch my-auto">
                    {/* 좌측 5 cols: 핵심 선택지 확률 바 & 참여 CTA (불필요 설명 박스 제거) */}
                    <div className="md:col-span-5 flex flex-col justify-between space-y-4">
                      <div className="space-y-3">
                        {topOptions.map((opt, idx) => {
                          const pct = pcts[idx] ?? 0;
                          const colorDot = seriesColors[idx] || "#38bdf8";
                          return (
                            <Link
                              key={opt.id || idx}
                              href={targetHref}
                              className="block p-3 rounded-xl bg-slate-950/55 border border-white/[0.06] hover:border-sky-400/40 transition-all group/opt"
                            >
                              <div className="flex items-center justify-between gap-2 mb-2">
                                <span className="flex items-center gap-2 text-sm font-bold text-slate-100 group-hover/opt:text-white truncate pr-2">
                                  <span
                                    className="w-2.5 h-2.5 rounded-full shrink-0"
                                    style={{ backgroundColor: colorDot }}
                                  />
                                  {isRanking && (
                                    <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-white/[0.08] text-sky-300 shrink-0">
                                      {idx + 1}위
                                    </span>
                                  )}
                                  <span className="truncate">{opt.text}</span>
                                </span>
                                <span className="text-xl font-black text-white tracking-tight shrink-0 font-mono">
                                  {pct}%
                                </span>
                              </div>
                              <div className="w-full h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
                                <div
                                  className="h-full rounded-full transition-all duration-500"
                                  style={{
                                    width: `${Math.min(100, Math.max(4, pct))}%`,
                                    backgroundColor: colorDot,
                                  }}
                                />
                              </div>
                            </Link>
                          );
                        })}
                        {isRanking && orderedOptions.length > 3 && (
                          <div className="text-[11px] font-semibold text-slate-400 text-right pr-1">
                            외 +{orderedOptions.length - 3}개 후보
                          </div>
                        )}
                      </div>

                      {/* 하단 볼륨 & 즉시 참여 CTA */}
                      <div className="flex items-center justify-between pt-3 border-t border-white/[0.06]">
                        <div>
                          <div className="text-sm font-extrabold text-amber-300">
                            {Math.round(featuredGame.allocatedPrizePool || 1800).toLocaleString()} PMC Pool
                          </div>
                          <div className="text-[11px] text-slate-400 mt-0.5">
                            {featuredGame.currentParticipants.toLocaleString()}명 참여 · 최소{" "}
                            {featuredGame.minimumStake.toLocaleString()} PMP
                          </div>
                        </div>
                        <Link
                          href={targetHref}
                          className="px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-xs transition shadow-lg shadow-sky-500/20"
                        >
                          예측 참여 →
                        </Link>
                      </div>
                    </div>

                    {/* 우측 7 cols: 실시간 확률 추이 차트 + 한국 개표방송 중계 모드 토글 */}
                    <div className="md:col-span-7 flex flex-col justify-between gap-3 bg-[#0a0e18]/80 backdrop-blur-md rounded-xl p-4 border border-white/[0.08]">
                      {/* 상단 차트 범례 + 방송 중계 모드 토글 */}
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-3">
                          {topOptions.map((opt, idx) => (
                            <span
                              key={opt.id || idx}
                              className={`inline-flex items-center gap-1.5 font-semibold ${
                                idx === 0 ? "text-slate-100" : "text-slate-400"
                              }`}
                            >
                              <span
                                className="w-2 h-2 rounded-full shrink-0"
                                style={{ backgroundColor: seriesColors[idx] || "#38bdf8" }}
                              />
                              <span className="truncate max-w-[110px]">{opt.text}</span>
                              <strong className={idx === 0 ? "text-white" : "text-slate-200"}>
                                {pcts[idx] ?? 0}%
                              </strong>
                            </span>
                          ))}
                        </div>
                        <button
                          type="button"
                          onClick={() => setBroadcastMode((prev) => !prev)}
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[10.5px] font-extrabold transition shrink-0 ${
                            broadcastMode
                              ? "bg-amber-500/18 text-amber-200 border-amber-400/40"
                              : "bg-slate-900/80 text-slate-400 border-white/10 hover:text-white"
                          }`}
                          title="개표방송 중계 연출 ON/OFF"
                        >
                          {broadcastMode ? (
                            <>
                              <Tv className="w-3 h-3" />
                              <span>개표방송 중계</span>
                            </>
                          ) : (
                            <>
                              <BarChart2 className="w-3 h-3" />
                              <span>심플 차트</span>
                            </>
                          )}
                        </button>
                      </div>

                      {broadcastMode && (
                        <ElectionBroadcastBar
                          mode={isBinary ? "binary" : isWdl ? "wdl" : "ranking"}
                          options={broadcastOptions}
                          compact={true}
                        />
                      )}

                      {/* SVG 시계열 차트 */}
                      <div className="relative h-[190px] w-full my-auto">
                        <svg
                          className="w-full h-full overflow-visible"
                          viewBox="0 0 530 180"
                          preserveAspectRatio="none"
                        >
                          <defs>
                            <linearGradient
                              id={`spotlight-area-${featuredGame.id.replace(/[^a-zA-Z0-9_-]/g, "")}`}
                              x1="0"
                              y1="0"
                              x2="0"
                              y2="1"
                            >
                              <stop
                                offset="0%"
                                stopColor={chartSeries[0]?.color || "#38bdf8"}
                                stopOpacity="0.26"
                              />
                              <stop
                                offset="100%"
                                stopColor={chartSeries[0]?.color || "#38bdf8"}
                                stopOpacity="0"
                              />
                            </linearGradient>
                          </defs>
                          {/* 수직 시간축 기준선 (3일 전 ~ 오늘 LIVE 등간격 정렬) */}
                          {[0, 162, 324, 485].map((vx) => (
                            <line
                              key={`vx-${vx}`}
                              x1={vx}
                              y1="20"
                              x2={vx}
                              y2="165"
                              stroke={vx === 485 ? "rgba(56,189,248,0.18)" : "rgba(255,255,255,0.04)"}
                              strokeDasharray={vx === 485 ? "2 2" : "3 3"}
                              strokeWidth="1"
                            />
                          ))}

                          {/* 수평 그리드 점선 & 우측 Y축 퍼센트 라벨 */}
                          {[
                            { y: 20, label: "80%" },
                            { y: 56, label: "60%" },
                            { y: 92, label: "40%" },
                            { y: 128, label: "20%" },
                            { y: 165, label: "0%" },
                          ].map((row) => (
                            <g key={row.label}>
                              <line
                                x1="0"
                                y1={row.y}
                                x2="485"
                                y2={row.y}
                                stroke="rgba(255,255,255,0.06)"
                                strokeDasharray="3 3"
                                strokeWidth="1"
                              />
                              <text
                                x="495"
                                y={row.y + 4}
                                fill="#64748b"
                                fontSize="10"
                                fontWeight="600"
                              >
                                {row.label}
                              </text>
                            </g>
                          ))}

                          {/* 하위 옵션 라인부터 순차 렌더링 후 1번 메인 라인 최상단 */}
                          {chartSeries[0] && (
                            <path
                              d={chartSeries[0].areaPath}
                              fill={`url(#spotlight-area-${featuredGame.id.replace(/[^a-zA-Z0-9_-]/g, "")})`}
                            />
                          )}
                          {[...chartSeries]
                            .map((s, originalIdx) => ({ ...s, originalIdx }))
                            .reverse()
                            .map((s) => (
                              <g key={s.originalIdx}>
                                <path
                                  d={s.path}
                                  fill="none"
                                  stroke={s.color}
                                  strokeWidth={s.originalIdx === 0 ? "2.5" : "2"}
                                  strokeOpacity={s.originalIdx === 0 ? "1" : "0.82"}
                                />
                                {s.originalIdx === 0 && (
                                  <circle
                                    cx={s.last[0]}
                                    cy={s.last[1]}
                                    r="9"
                                    fill={s.color}
                                    fillOpacity="0.2"
                                  />
                                )}
                                <circle
                                  cx={s.last[0]}
                                  cy={s.last[1]}
                                  r={s.originalIdx === 0 ? "4.5" : "3.8"}
                                  fill={s.color}
                                />
                              </g>
                            ))}
                        </svg>
                      </div>

                      {/* 하단 X축 시간 흐름 (SVG 데이터 영역 x=0~485 폭에 1:1 정렬, 불필요 문구 제거) */}
                      <div className="w-full pr-[44px] flex items-center justify-between text-[11px] text-slate-400 pt-2 border-t border-white/[0.05]">
                        <span>3일 전</span>
                        <span>2일 전</span>
                        <span>어제</span>
                        <span className="text-sky-400 font-bold">오늘 (LIVE)</span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* 스포트라이트 하단 캐러셀 컨트롤 바 (< 이전 의제 | 다음 의제 >) */}
            {spotlightCandidates.length > 1 && (
              <div className="flex items-center justify-between mt-3 px-1">
                <div className="flex items-center gap-2.5">
                  <div className="flex items-center gap-1.5">
                    {spotlightCandidates.map((cand, idx) => (
                      <button
                        key={cand.id}
                        type="button"
                        onClick={() => setSpotlightIndex(idx)}
                        className={`h-2 rounded-full transition-all ${
                          idx === safeSpotlightIdx
                            ? "w-6 bg-sky-400"
                            : "w-2 bg-slate-700 hover:bg-slate-500"
                        }`}
                        aria-label={`대표 마켓 ${idx + 1}번 보기`}
                      />
                    ))}
                  </div>
                  <span className="text-[10.5px] font-semibold text-slate-500">
                    {isAutoPlaying && !isSpotlightHovered
                      ? "자동 순환"
                      : isSpotlightHovered
                      ? "마우스 일시정지"
                      : "수동 선택"}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  {prevSpotlightGame && (
                    <button
                      type="button"
                      onClick={() =>
                        setSpotlightIndex(
                          (safeSpotlightIdx - 1 + spotlightCandidates.length) %
                            spotlightCandidates.length
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#121621] hover:bg-slate-800 border border-white/[0.08] text-xs font-semibold text-slate-300 transition"
                    >
                      <ChevronLeft className="w-3.5 h-3.5 text-slate-400" />
                      <span className="max-w-[120px] truncate">
                        {splitTitlePrefix(prevSpotlightGame.title).prefixTag ||
                          splitTitlePrefix(prevSpotlightGame.title).cleanTitle}
                      </span>
                    </button>
                  )}
                  {nextSpotlightGame && (
                    <button
                      type="button"
                      onClick={() =>
                        setSpotlightIndex((safeSpotlightIdx + 1) % spotlightCandidates.length)
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#121621] hover:bg-slate-800 border border-white/[0.08] text-xs font-semibold text-slate-300 transition"
                    >
                      <span className="max-w-[120px] truncate">
                        {splitTitlePrefix(nextSpotlightGame.title).prefixTag ||
                          splitTitlePrefix(nextSpotlightGame.title).cleanTitle}
                      </span>
                      <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* 우측 (4 cols): 실시간 폭포수 MoneyWave 카드 + Hot Topics TOP 5 */}
          <div className="lg:col-span-4 flex flex-col justify-between space-y-3.5">
            {/* 상단: 일정 시간마다 물폭포가 쏟아져 차오르는 실시간 MoneyWave 풀 카드 */}
            <MoneyWaveWaterfallCard totalPrizePool={totalActivePrizePool} />

            {/* 하단 Hot topics TOP 5 랭킹 보드 (불꽃 호랑이 챔피 응원 & 메달 배지) */}
            <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#16182c]/95 via-[#121626]/92 to-[#121220]/95 border border-orange-400/20 p-4 flex-1 flex flex-col justify-start shadow-xl">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-10 -right-10 w-36 h-36 rounded-full bg-orange-500/15 blur-3xl"
              />
              <div className="relative z-10 flex items-center justify-between mb-2.5">
                <div className="flex items-center gap-2">
                  <Image
                    src="/images/characters/sprites/beomi/expr-1.png"
                    alt="챔피 응원"
                    width={32}
                    height={32}
                    unoptimized
                    className="w-8 h-8 object-contain shrink-0"
                    style={{ filter: "drop-shadow(0 3px 8px rgba(249,115,22,0.45))" }}
                  />
                  <div>
                    <div className="flex items-center gap-1 text-sm font-extrabold text-white leading-none">
                      <span>Hot topics</span>
                      <ChevronRight className="w-4 h-4 text-slate-400" />
                    </div>
                    <span className="text-[10.5px] font-semibold text-orange-300 flex items-center gap-1 mt-0.5">
                      <Flame className="w-3 h-3 fill-orange-500/35" />
                      <span>챔피의 실시간 급상승 픽</span>
                    </span>
                  </div>
                </div>
              </div>

              <div className="relative z-10 divide-y divide-white/[0.06]">
                {hotTopics.map((topic, idx) => {
                  const { prefixTag, cleanTitle } = splitTitlePrefix(topic.title);
                  const topicHref = topic.href ?? `${basePath}/${topic.slug}`;
                  const rankBadgeClass =
                    idx === 0
                      ? "bg-amber-400/20 text-amber-300 border-amber-400/45"
                      : idx === 1
                      ? "bg-slate-300/20 text-slate-200 border-slate-300/40"
                      : idx === 2
                      ? "bg-orange-500/20 text-orange-300 border-orange-400/40"
                      : "bg-slate-800/80 text-slate-400 border-white/10";
                  return (
                    <Link
                      key={topic.id}
                      href={topicHref}
                      className="flex items-center justify-between py-2 group hover:bg-white/[0.04] px-1.5 rounded-xl transition"
                    >
                      <div className="flex items-center gap-2.5 min-w-0 pr-2">
                        <span
                          className={`w-5 h-5 rounded-full border text-[10px] font-black flex items-center justify-center shrink-0 ${rankBadgeClass}`}
                        >
                          {idx + 1}
                        </span>
                        <span className="text-xs font-bold text-slate-200 group-hover:text-sky-300 truncate">
                          {prefixTag ? `[${prefixTag}] ` : ""}
                          {cleanTitle}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-xs font-extrabold text-amber-200/95">
                          {Math.round(topic.allocatedPrizePool || 1200).toLocaleString()} PMC
                        </span>
                        <Flame className="w-3.5 h-3.5 text-orange-400 fill-orange-500/40" />
                        <ChevronRight className="w-3.5 h-3.5 text-slate-600 group-hover:text-slate-300" />
                      </div>
                    </Link>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          하단 All Markets 헤더 + 검색창 + 카테고리/정렬 필터 툴바
         ===================================================================== */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-black text-white tracking-tight">
              All markets
            </h2>
            <span className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 text-xs font-bold">
              {sortedGames.length}
            </span>
            {extraFilters}
          </div>

          {/* 우측 검색창 + 정렬 툴바 + AI 생성 */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="마켓·종목·지표 검색..."
                className="pl-8 pr-3 py-1.5 rounded-xl bg-[#121621] border border-white/[0.08] text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-sky-500/50 w-44 sm:w-52"
              />
            </div>

            {showSortToolbar && (
              <div className="flex items-center bg-[#121621] p-0.5 rounded-xl border border-white/[0.08] text-xs font-medium">
                <button
                  type="button"
                  onClick={() => setSortBy("latest")}
                  className={`px-2.5 py-1 rounded-lg transition-all ${
                    sortBy === "latest"
                      ? "bg-slate-800 text-white font-bold"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  최신순
                </button>
                <button
                  type="button"
                  onClick={() => setSortBy("hot")}
                  className={`px-2.5 py-1 rounded-lg transition-all flex items-center gap-1 ${
                    sortBy === "hot"
                      ? "bg-slate-800 text-white font-bold"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  <Flame className="w-3 h-3 text-orange-400" />
                  <span>인기순</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSortBy("prize_pool")}
                  className={`px-2.5 py-1 rounded-lg transition-all flex items-center gap-1 ${
                    sortBy === "prize_pool"
                      ? "bg-slate-800 text-white font-bold"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  <Coins className="w-3 h-3 text-amber-400" />
                  <span>상금순</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSortBy("closing_soon")}
                  className={`px-2.5 py-1 rounded-lg transition-all flex items-center gap-1 ${
                    sortBy === "closing_soon"
                      ? "bg-slate-800 text-white font-bold"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  <Clock className="w-3 h-3 text-sky-400" />
                  <span>마감임박</span>
                </button>
              </div>
            )}

            <Link
              href="/challenge/create"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black text-xs shadow-md shadow-amber-500/20 transition-all whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>예측 만들기</span>
            </Link>
          </div>
        </div>

        {/* 4단계 공간 스케일 필터 바 (나라 · 시·도 · 우리구 · 우리동네) */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {REGION_LEVEL_CHIPS.map((chip) => {
            const count =
              chip.id === "ALL"
                ? games.length
                : games.filter((g) => (g.regionLevel || "NATION") === chip.id).length;
            const isSelected = selectedRegionLevel === chip.id;

            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => {
                  setSelectedRegionLevel(chip.id);
                  setSpotlightIndex(0);
                }}
                className={`px-3 py-1 rounded-full text-[11.5px] font-bold whitespace-nowrap transition-all duration-150 flex items-center gap-1.5 shrink-0 ${
                  isSelected
                    ? "bg-sky-500/20 text-sky-300 border border-sky-400/50 shadow-sm"
                    : "bg-[#121621] text-slate-400 hover:bg-slate-800 hover:text-slate-200 border border-white/[0.07]"
                }`}
              >
                <span>{chip.label}</span>
                <span
                  className={`text-[10px] font-extrabold ${
                    isSelected ? "text-sky-200" : "text-slate-500"
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* 카테고리 칩 바 (All markets 필터 표시 시) */}
        {showCategoryFilter && (
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
            {CATEGORY_CHIPS.map((chip) => {
              const count =
                chip.id === "ALL"
                  ? games.length
                  : games.filter((g) => matchesCategory(g.category, chip.id)).length;
              const isSelected = selectedCategory === chip.id;

              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => {
                    setSelectedCategory(chip.id);
                    setSpotlightIndex(0);
                  }}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all duration-150 flex items-center gap-1.5 shrink-0 ${
                    isSelected
                      ? "bg-white text-slate-950 shadow-sm"
                      : "bg-[#121621] text-slate-400 hover:bg-slate-800 hover:text-slate-200 border border-white/[0.07]"
                  }`}
                >
                  <span>{chip.label}</span>
                  <span
                    className={`text-[10px] font-extrabold ${
                      isSelected ? "text-slate-700" : "text-slate-500"
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* 카드 그리드 (3열 Polymarket 넉넉한 와이드 스타일) */}
        {sortedGames.length === 0 ? (
          <div className="text-center py-14 px-6 text-slate-300 bg-gradient-to-br from-[#121830]/90 to-[#0d1221]/95 rounded-2xl border border-sky-400/20 flex flex-col items-center gap-3 shadow-xl">
            <Image
              src="/images/characters/sprites/ollie/expr-3.png"
              alt="탐정 프레디 안내"
              width={68}
              height={68}
              unoptimized
              className="w-16 h-16 object-contain"
              style={{ filter: "drop-shadow(0 6px 14px rgba(56,189,248,0.4))" }}
            />
            <p className="text-sm font-bold text-white">
              {selectedRegionLevel === "DONG"
                ? "우리동네(동·읍·면) 마켓은 커뮤니티 성장에 맞춰 확장 중이에요!"
                : "어엇?! 조건에 맞는 예측 마켓을 아직 못 찾았어요."}
            </p>
            <p className="text-xs text-slate-400 max-w-md">
              {selectedRegionLevel === "DONG"
                ? "초기 단계에서는 구·군(우리구)과 시·도 단위를 중심으로 운영되며, 동네 행사·주민센터 소식은 곧 확장됩니다."
                : "다른 카테고리·공간 스케일을 선택하거나 검색어를 초기화해 보세요."}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3 gap-5">
            {sortedGames.map((game) => {
              const myPrediction = getPredictionForGame(game.id);

              const safeGame = {
                ...game,
                id: game.id,
                startTime: new Date(game.startTime),
                endTime: new Date(game.endTime),
                settlementTime: new Date(game.settlementTime),
                createdAt: new Date(game.createdAt),
              };

              return (
                <div key={game.slug || game.id}>
                  <Link
                    href={game.href ?? `${basePath}/${game.slug}`}
                    prefetch={false}
                    className="block"
                  >
                    <PredictionGameCard
                      game={safeGame}
                      userId={userId}
                      myPrediction={myPrediction}
                    />
                  </Link>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
