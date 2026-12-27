import Link from "next/link";
import { Film, BarChart3, Sparkles, ArrowRight } from "lucide-react";
import { CompactMoneyWaveCard } from "../../../bounded-contexts/prediction/presentation/components/CompactMoneyWaveCard";
import { getAggregatedPrizePool } from "../../../bounded-contexts/prediction/application/prediction-pool.service";
import { createClient } from "../../../lib/supabase/server";
import { FadeIn } from "../../../shared/ui/components/animations";
import { ClientPredictionGamesGrid } from "../components/ClientPredictionGamesGrid";
import {
  attachHourlyGamePoolsToRows,
  mapPredictionGameRowToCardModel,
  type PredictionGameRow,
} from "../components/prediction-game-mapper";
import { DomainContextHeader } from "../../../shared/ui/components/layout/DomainContextHeader";

export const revalidate = 10;

interface UserPrediction {
  prediction_id: string;
  game_id: string;
  bet_amount: number | null;
  is_active: boolean;
  prediction_data: Record<string, unknown> | null;
}

export default async function PredictionConsumePage() {
  const supabase = await createClient();

  const [userResult, consumePool, gamesResult] = await Promise.all([
    supabase.auth.getUser(),
    getAggregatedPrizePool(supabase, "INVEST"),
    supabase
      .schema("prediction")
      .from("prediction_games")
      .select("*")
      .eq("category", "INVEST")
      .in("status", ["ACTIVE", "DRAFT"])
      .order("created_at", { ascending: false })
      .limit(20),
  ]);

  const user = userResult.data?.user ?? null;
  const gameRows = (gamesResult.data ?? []) as PredictionGameRow[];
  const gameIds = gameRows.map((g) => g.game_id);

  const [gameRowsWithPools, predictionsResult] = await Promise.all([
    attachHourlyGamePoolsToRows(supabase, gameRows),
    user && gameIds.length > 0
      ? supabase
          .schema("prediction")
          .from("predictions")
          .select("prediction_id, game_id, bet_amount, is_active, prediction_data")
          .eq("user_id", user.id)
          .eq("is_active", true)
          .in("game_id", gameIds)
      : Promise.resolve({ data: [] }),
  ]);

  const userPredictions: UserPrediction[] = (predictionsResult.data ?? []) as UserPrediction[];
  const mappedGames = gameRowsWithPools.map(mapPredictionGameRowToCardModel);

  const dataSources = [
    { name: "TimeConsume", desc: "광고·캠페인 조회 지표" },
    { name: "MoneyConsume", desc: "지역 상생 가맹점 매출" },
    { name: "CloudConsume", desc: "크라우드 펀딩 달성률" },
  ];

  return (
    <div className="min-h-screen text-slate-100">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        <FadeIn>
          <DomainContextHeader
            domain="prediction"
            title="소비·임팩트 예측 마켓"
            subtitle="시간(Time)·지역소비(Money)·크라우드펀딩(Cloud) 영역의 시민 참여 성과를 예측합니다"
            backdropSrc="/images/prediction/v2/illust-consume-3d.png"
            metrics={[
              {
                label: "소비예측 상금풀",
                value: consumePool || 12800,
                unit: "PMC",
              },
              { label: "진행 중 마켓", value: mappedGames.length, unit: "개" },
            ]}
          >
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400">
              <span className="font-semibold text-slate-300">공인 검증 데이터:</span>
              {dataSources.map((ds) => (
                <span
                  key={ds.name}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-950/40 border border-sky-800/40 text-sky-300 font-medium"
                >
                  <span className="w-1.5 h-1.5 bg-sky-400 rounded-full animate-pulse" />
                  <span className="font-bold">{ds.name}</span>
                  <span className="text-slate-400 text-[10px]">({ds.desc})</span>
                </span>
              ))}
            </div>
          </DomainContextHeader>

          <div className="mb-6">
            <CompactMoneyWaveCard
              depthLevel={2}
              category="economy"
              initialPool={consumePool}
            />
          </div>

          {/* TimeConsume 스폰서 예측 게임 샘플 (초안 A · 초안 B 비교 체험) */}
          <section className="mb-8 rounded-3xl bg-gradient-to-br from-[#101626] via-[#0e1422] to-[#0b101b] border border-emerald-500/25 p-5 space-y-4 shadow-xl">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 text-[11px] font-black">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>TimeConsume · 스폰서 예측 샘플 (초안 A · B)</span>
                </span>
                <span className="text-xs text-slate-400 hidden sm:inline">
                  YouTube 광고를 시청(+PMP)하고 흥행·선호도를 예측하는 2가지 상세페이지 샘플
                </span>
              </div>
              <Link
                href="/prediction/consume/sponsor-lab"
                className="text-xs font-bold text-sky-400 hover:text-sky-300 inline-flex items-center gap-1"
              >
                <span>전체 비교실 열기</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Link
                href="/prediction/consume/sponsor-lab?draft=a"
                className="group p-4 rounded-2xl bg-slate-950/70 hover:bg-slate-900/90 border border-sky-500/25 hover:border-sky-400/60 transition flex items-start gap-3.5"
              >
                <div className="w-11 h-11 rounded-xl bg-sky-500/15 border border-sky-400/30 text-sky-300 flex items-center justify-center shrink-0">
                  <Film className="w-5 h-5" />
                </div>
                <div className="space-y-1 flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-black text-white group-hover:text-sky-300 transition">
                      샘플 A · YouTube 조회수 흥행 예측형
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-300 text-[10px] font-black shrink-0">
                      샘플 체험
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    신제품 CF 30초 시청(+50 PMP) → 실시간 YouTube 조회수 오라클 보며 &apos;7일 내 100만 돌파&apos; 예측 + 한줄평 토론
                  </p>
                </div>
              </Link>

              <Link
                href="/prediction/consume/sponsor-lab?draft=b"
                className="group p-4 rounded-2xl bg-slate-950/70 hover:bg-slate-900/90 border border-purple-500/25 hover:border-purple-400/60 transition flex items-start gap-3.5"
              >
                <div className="w-11 h-11 rounded-xl bg-purple-500/15 border border-purple-400/30 text-purple-300 flex items-center justify-center shrink-0">
                  <BarChart3 className="w-5 h-5" />
                </div>
                <div className="space-y-1 flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-black text-white group-hover:text-purple-300 transition">
                      샘플 B · 2-Step 예측형 설문 시네마 (3-in-1)
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 text-[10px] font-black shrink-0">
                      샘플 체험
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    광고 30초 시청(+50 PMP) → Step 1 내 제품 평가(설문) → Step 2 전체 대중 1위 예측(PMC) + B2B 익명 리포트
                  </p>
                </div>
              </Link>
            </div>
          </section>

          <ClientPredictionGamesGrid
            games={mappedGames}
            userId={user?.id}
            userPredictions={userPredictions}
            basePath="/prediction/consume"
            showCategoryFilter={false}
            showSortToolbar={true}
          />
        </FadeIn>
      </div>
    </div>
  );
}
