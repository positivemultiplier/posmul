"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowUpRight,
  Expand,
  Home,
  Moon,
  Sparkles,
  Sprout,
  Sun,
} from "lucide-react";
import {
  CozyAtmosphereLayer,
  type AtmosphereMode,
} from "@/components/garden/CozyAtmosphereLayer";
import { useProGarden } from "@/lib/pro-garden-store";
import { useStudyAuth } from "@/components/auth/study-auth-provider";
import { getHealingRoomUrl, getPredictionMarketUrl } from "@/lib/posmul-urls";
import {
  computeCompletedBingoLines,
  computeTreeStageProgress,
  isCellHarvested,
} from "@/domain/garden/garden-rules";
import { formatClockHHMMSS, formatCompactMinutes } from "@/lib/study-theme";

export interface TopUrgentWeedInfo {
  title: string;
  subjectShort: string;
  retentionPct: number;
  urgencyLabel: string;
}

interface CozyGardenBannerWidgetProps {
  dateLabel: string;
  totalTodaySeconds: number;
  dailyGoalMinutes: number;
  goalPct: number;
  totalReviewRounds: number;
  overdueWeedsCount: number;
  topUrgentWeed: TopUrgentWeedInfo | null;
  isQuickTimerActive: boolean;
  quickTimerColor: string;
  onOpenTimerOverlay: () => void;
  onJumpToWeedTab: () => void;
}

type SceneModeOverride = "auto" | "early" | "lush" | "worldtree" | "night";

export function CozyGardenBannerWidget({
  dateLabel,
  totalTodaySeconds,
  dailyGoalMinutes,
  goalPct,
  totalReviewRounds,
  overdueWeedsCount,
  topUrgentWeed,
  isQuickTimerActive,
  quickTimerColor,
  onOpenTimerOverlay,
  onJumpToWeedTab,
}: CozyGardenBannerWidgetProps) {
  const { profile } = useStudyAuth();
  const { activeTree, dailyField } = useProGarden();
  const [sceneOverride, setSceneOverride] = useState<SceneModeOverride>("auto");

  const stageInfo = useMemo(
    () => computeTreeStageProgress(activeTree.totalNutrients),
    [activeTree.totalNutrients]
  );
  const bingoStats = useMemo(() => computeCompletedBingoLines(dailyField), [dailyField]);

  const { artSrc, atmosphereMode } = useMemo<{
    artSrc: string;
    atmosphereMode: AtmosphereMode;
  }>(() => {
    if (sceneOverride === "early") {
      return { artSrc: "/art/garden-early.jpg", atmosphereMode: "morning" };
    }
    if (sceneOverride === "lush") {
      return { artSrc: "/art/garden-lush.jpg", atmosphereMode: "golden" };
    }
    if (sceneOverride === "worldtree") {
      return { artSrc: "/art/garden-worldtree.jpg", atmosphereMode: "golden" };
    }
    if (sceneOverride === "night") {
      return { artSrc: "/art/garden-night.jpg", atmosphereMode: "night" };
    }

    const hour = new Date().getHours();
    if (hour >= 20 || hour < 5) {
      return { artSrc: "/art/garden-night.jpg", atmosphereMode: "night" };
    }
    if (activeTree.stage >= 4 || bingoStats.isFullHarvest) {
      return { artSrc: "/art/garden-worldtree.jpg", atmosphereMode: "golden" };
    }
    if (activeTree.stage >= 3 || bingoStats.harvestedCount >= 4) {
      return { artSrc: "/art/garden-lush.jpg", atmosphereMode: "golden" };
    }
    return { artSrc: "/art/garden-early.jpg", atmosphereMode: "morning" };
  }, [sceneOverride, activeTree.stage, bingoStats.harvestedCount, bingoStats.isFullHarvest]);

  const cycleSceneOverride = () => {
    setSceneOverride((prev) => {
      if (prev === "auto") return "lush";
      if (prev === "lush") return "worldtree";
      if (prev === "worldtree") return "night";
      if (prev === "night") return "early";
      return "auto";
    });
  };

  return (
    <section className="px-4 pt-3 pb-2">
      <div className="relative overflow-hidden rounded-2xl border border-[var(--hp-border-strong)] shadow-xl bg-[#18231D]">
        {/* 고해상도 지브리 · 수채화 2.5D 아이소메트릭 일러스트 (여백 0px 무손실 크롭) */}
        <div className="relative h-[244px] w-full overflow-hidden">
          <img
            src={artSrc}
            alt="나의 사과나무 2.5D 코지 정원"
            className="w-full h-full object-cover object-center scale-[1.02] transition-all duration-700 select-none"
          />

          {/* 시네마틱 가독성 비네트 */}
          <div className="absolute inset-0 bg-gradient-to-b from-black/48 via-black/10 to-black/82 pointer-events-none" />

          {/* 살아 숨 쉬는 환경 파티클 (사선 햇살 · 꽃잎 · 황금 스파클 · 반딧불이) */}
          <CozyAtmosphereLayer mode={atmosphereMode} />

          {/* 좌상단: 거목 진화 단계 & 미니 양분 진행 바 */}
          <div className="absolute top-2.5 left-2.5 flex flex-col gap-1">
            <div className="flex items-center gap-1.5">
              <span className="px-2.5 py-1 rounded-full bg-black/55 backdrop-blur-md border border-white/15 text-[10.5px] font-semibold text-amber-100 flex items-center gap-1">
                <Sprout className="w-3 h-3 text-emerald-300" />
                <span>
                  Lv.{stageInfo.stage} {stageInfo.stageLabel}
                </span>
                <span className="text-amber-300/90 hp-tabular">· {stageInfo.progressPct}%</span>
              </span>
              {overdueWeedsCount > 0 && (
                <button
                  type="button"
                  onClick={onJumpToWeedTab}
                  className="px-2 py-1 rounded-full bg-orange-500/90 hover:bg-orange-400 backdrop-blur-md text-[10px] font-bold text-white shadow transition"
                >
                  잡초 {overdueWeedsCount}
                </button>
              )}
            </div>
          </div>

          {/* 우상단: 무드 전환 · 힐링룸 오두막 · 정원 확장 */}
          <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
            <button
              type="button"
              onClick={cycleSceneOverride}
              title="정원 시간대/풍년 무드 미리보기"
              className="w-7 h-7 rounded-full bg-black/50 backdrop-blur-md border border-white/15 text-amber-100 flex items-center justify-center hover:bg-black/70 transition"
            >
              {artSrc.includes("night") ? (
                <Moon className="w-3.5 h-3.5" />
              ) : (
                <Sun className="w-3.5 h-3.5" />
              )}
            </button>
            <a
              href={getHealingRoomUrl()}
              target="_blank"
              rel="noreferrer"
              className="px-2.5 py-1 rounded-full bg-black/50 backdrop-blur-md border border-white/15 text-[10.5px] font-medium text-white flex items-center gap-1 hover:bg-black/70 transition"
            >
              <Home className="w-3 h-3 text-amber-300" />
              <span>오두막</span>
            </a>
            <Link
              href="/garden"
              className="px-2.5 py-1 rounded-full bg-amber-300/95 text-slate-950 text-[10.5px] font-bold flex items-center gap-1 hover:bg-amber-200 transition shadow"
            >
              <Expand className="w-3 h-3" />
              <span>정원</span>
            </Link>
          </div>

          {/* 하단 오버레이: 순공 시계 + 3×3 초미니 입체 밭 */}
          <div className="absolute bottom-2.5 left-3 right-3 flex items-end justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="text-[10.5px] text-amber-100/85 font-medium flex items-center gap-1.5">
                <span>{dateLabel}</span>
                <span className="px-1.5 py-0.2 rounded bg-emerald-400/25 border border-emerald-300/35 text-emerald-200 text-[10px] font-semibold">
                  누적 {totalReviewRounds}회독
                </span>
              </div>
              <div className="text-[36px] leading-none font-light tracking-tight text-white hp-tabular mt-1 drop-shadow">
                {formatClockHHMMSS(totalTodaySeconds)}
              </div>
              <div className="mt-2 max-w-[215px] space-y-1">
                <div className="h-[3.5px] w-full rounded-full bg-white/25 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-emerald-300 via-lime-300 to-amber-300 transition-all duration-300"
                    style={{ width: `${goalPct}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[10px] text-white/80 hp-tabular">
                  <span>목표 {formatCompactMinutes(dailyGoalMinutes)}</span>
                  <span>
                    {goalPct}% · {profile.pmpBalance.toLocaleString()} PMP
                  </span>
                </div>
              </div>
            </div>

            {/* 우하단: 3×3 입체 밭 도트 매트릭스 */}
            <Link
              href="/garden"
              className="shrink-0 p-2 rounded-xl bg-black/55 backdrop-blur-md border border-amber-200/25 flex flex-col items-center gap-1 hover:bg-black/75 transition shadow-lg"
              title="오늘 3×3 밭 상세 보기 및 수확"
            >
              <div className="grid grid-cols-3 gap-1">
                {dailyField.cells.slice(0, 9).map((cell) => {
                  const harvested = isCellHarvested(cell);
                  const isGolden = cell.status === "GOLDEN_HARVESTED";
                  const isWeed =
                    cell.cellType === "WEED_REVIEW" && cell.status === "PLANTED";
                  return (
                    <span
                      key={cell.index}
                      title={cell.title || `${cell.index + 1}번 칸`}
                      className={`w-3.5 h-3.5 rounded-[4px] border transition ${
                        isGolden
                          ? "bg-amber-300 border-amber-100 shadow-[0_0_7px_#FDE047]"
                          : harvested
                            ? "bg-rose-400 border-rose-200 shadow-[0_0_5px_rgba(251,113,133,0.7)]"
                            : isWeed
                              ? "bg-orange-400/90 border-orange-200 animate-pulse"
                              : cell.status === "PLANTED"
                                ? "bg-emerald-400/70 border-emerald-200/80"
                                : "bg-white/12 border-white/20"
                      }`}
                    />
                  );
                })}
              </div>
              <span className="text-[9.5px] text-amber-100 font-semibold hp-tabular">
                밭 {bingoStats.harvestedCount}/9
                {bingoStats.count > 0 ? ` · 빙고${bingoStats.count}` : ""}
              </span>
            </Link>
          </div>
        </div>

        {/* 차별화 킬러 스트립: 진행중 타이머 OR 에빙하우스 망각 경보 OR PMP 출전 */}
        <div className="px-3 py-2 bg-[var(--hp-surface)] border-t border-[var(--hp-border)] flex items-center justify-between gap-2 text-[11px]">
          {isQuickTimerActive ? (
            <button
              type="button"
              onClick={onOpenTimerOverlay}
              className="flex items-center gap-1.5 font-semibold text-emerald-400 truncate"
            >
              <span
                className="w-2 h-2 rounded-full animate-pulse shrink-0"
                style={{ backgroundColor: quickTimerColor }}
              />
              <span className="truncate">진행 중인 스터디 타이머 화면 열기</span>
            </button>
          ) : topUrgentWeed ? (
            <button
              type="button"
              onClick={onJumpToWeedTab}
              className="flex items-center gap-1.5 text-left min-w-0 flex-1 group"
            >
              <AlertCircle className="w-3.5 h-3.5 text-orange-400 shrink-0" />
              <span className="truncate text-[var(--hp-text)]">
                <strong className="text-orange-300 font-semibold">
                  기억 {topUrgentWeed.retentionPct}%
                </strong>{" "}
                · {topUrgentWeed.subjectShort} {topUrgentWeed.title}
              </span>
            </button>
          ) : (
            <span className="text-[var(--hp-text-2)] flex items-center gap-1 truncate">
              <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="truncate">
                할 일·회독을 체크하면 3×3 밭에 사과가 열리고 PMP가 쌓입니다
              </span>
            </span>
          )}
          <a
            href={getPredictionMarketUrl()}
            target="_blank"
            rel="noreferrer"
            className="shrink-0 text-amber-300 font-semibold flex items-center gap-0.5 hover:underline"
          >
            <span>예측 출전</span>
            <ArrowUpRight className="w-3 h-3" />
          </a>
        </div>
      </div>
    </section>
  );
}
