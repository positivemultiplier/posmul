import { Suspense } from "react";
import Link from "next/link";
import { createClient } from "../../lib/supabase/server";
import { createClient as createServiceClient } from "@supabase/supabase-js";
import {
  createAdminSupabaseClient,
  ensureUserProfile,
  ensureEconomyAccount,
} from "../auth/auth-helper";
import { getLiveRoomsWithStatusAction } from "../live/actions/live.actions";
import {
  DEFAULT_PERSONALIZATION,
  type UserPersonalizationSettings,
} from "./personalization-types";
import {
  UserDashboardClient,
  type DashboardGameItem,
  type DashboardPredictionItem,
  type DashboardLiveRoomItem,
  type DashboardTransactionItem,
} from "./components/UserDashboardClient";
import type {
  DashboardMetacognitionSummary,
  MetacognitionBrierPoint,
} from "./components/MetacognitionReportCard";
import {
  buildFmDecisionDna,
  type FmDecisionDnaProfile,
} from "./lib/fm-decision-dna";

export const dynamic = "force-dynamic";

const DEMO_USER_ID = "00000000-0000-0000-0000-000000000001";

function parseOptions(raw: any): Array<{ id: string; label: string; odds?: number }> {
  if (!raw) return [];
  try {
    const val = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (Array.isArray(val)) {
      return val.map((o: any, idx: number) => ({
        id: String(o.id || `opt-${idx}`),
        label: String(o.label || o.name || o.text || `선택지 ${idx + 1}`),
        odds: typeof o.odds === "number" ? o.odds : undefined,
      }));
    }
    if (val && typeof val === "object" && Array.isArray(val.options)) {
      return val.options.map((o: any, idx: number) => ({
        id: String(o.id || `opt-${idx}`),
        label: String(o.label || o.name || o.text || `선택지 ${idx + 1}`),
        odds: typeof o.odds === "number" ? o.odds : undefined,
      }));
    }
  } catch {
    // 무시
  }
  return [];
}

export default async function DashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const isAuthenticated = !!user;
  const targetUserId = user?.id || DEMO_USER_ID;

  const admin = createServiceClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } }
  );

  // 다른 서비스(pro.posmul.com 등)에서 먼저 가입 후 넘어온 로그인 유저도 코어 프로필/계좌 자동 보장
  if (user) {
    try {
      const helperAdmin = createAdminSupabaseClient();
      await ensureUserProfile(helperAdmin, user);
      await ensureEconomyAccount(helperAdmin, user.id);
    } catch (err) {
      console.warn("[dashboard] cross-service provision warning:", err);
    }
  }

  // 병렬 서버 조회
  const [
    profileRes,
    accountRes,
    scoreRes,
    activeGamesRes,
    sourcesRes,
    myPredsRes,
    liveRoomsRes,
    predStatsRes,
    telemetryRes,
    challengeBetsRes,
  ] = await Promise.all([
    admin
      .schema("user")
      .from("profiles")
      .select("*")
      .eq("id", targetUserId)
      .maybeSingle(),
    admin
      .schema("economy")
      .from("pmp_pmc_accounts")
      .select("pmp_balance, pmc_balance")
      .eq("user_id", targetUserId)
      .maybeSingle(),
    admin
      .schema("ranking")
      .from("user_scores")
      .select("*")
      .eq("user_id", targetUserId)
      .maybeSingle(),
    admin
      .schema("prediction")
      .from("prediction_games")
      .select(
        "game_id, slug, title, category, subcategory, status, prize_pool, total_pool, participants_count, end_time, settlement_date, game_options"
      )
      .eq("status", "ACTIVE")
      .order("created_at", { ascending: false })
      .limit(24),
    admin
      .schema("prediction")
      .from("settlement_sources")
      .select("game_id, source_type"),
    admin
      .schema("prediction")
      .from("predictions")
      .select(
        "prediction_id, game_id, prediction_data, bet_amount, confidence_level, is_active, created_at"
      )
      .eq("user_id", targetUserId)
      .order("created_at", { ascending: false })
      .limit(30),
    getLiveRoomsWithStatusAction(),
    admin
      .schema("prediction")
      .from("user_prediction_stats")
      .select(
        "settled_count, win_count, win_rate, average_confidence, average_brier_score, calibration_gap, skill_weight, calibration_status, recent_trend, brier_history"
      )
      .eq("user_id", targetUserId)
      .maybeSingle(),
    admin
      .schema("prediction")
      .from("decision_telemetry")
      .select(
        "viewed_briefing, viewed_ai_forecasts, deliberation_sec, option_prob_at_time, stake_conviction_ratio, created_at"
      )
      .eq("user_id", targetUserId)
      .order("created_at", { ascending: false })
      .limit(50),
    admin
      .schema("prediction")
      .from("user_challenge_bets")
      .select("id", { count: "exact", head: true })
      .eq("user_id", targetUserId),
  ]);

  const profile = profileRes.data;
  const account = accountRes.data;
  const score = scoreRes.data;

  // 개인맞춤 설정 파싱
  const rawNotif = (profile?.notification_preferences || {}) as Record<string, any>;
  const rawPrivacy = (profile?.privacy_settings || {}) as Record<string, any>;
  const savedP = (rawNotif.personalization || {}) as Partial<UserPersonalizationSettings>;

  const personalization: UserPersonalizationSettings = {
    avatarEmoji: savedP.avatarEmoji || DEFAULT_PERSONALIZATION.avatarEmoji,
    sido: score?.sido || savedP.sido || DEFAULT_PERSONALIZATION.sido,
    jobGroup: score?.job_group || savedP.jobGroup || DEFAULT_PERSONALIZATION.jobGroup,
    favoriteDomains:
      Array.isArray(savedP.favoriteDomains) && savedP.favoriteDomains.length > 0
        ? savedP.favoriteDomains
        : DEFAULT_PERSONALIZATION.favoriteDomains,
    favoriteLiveCategories:
      Array.isArray(savedP.favoriteLiveCategories) && savedP.favoriteLiveCategories.length > 0
        ? savedP.favoriteLiveCategories
        : DEFAULT_PERSONALIZATION.favoriteLiveCategories,
    defaultBetPmp: Number(savedP.defaultBetPmp) || DEFAULT_PERSONALIZATION.defaultBetPmp,
    defaultConfidence:
      Number(savedP.defaultConfidence) || DEFAULT_PERSONALIZATION.defaultConfidence,
    defaultLanding: savedP.defaultLanding || DEFAULT_PERSONALIZATION.defaultLanding,
    notifications: {
      settlementAlert:
        savedP.notifications?.settlementAlert ??
        DEFAULT_PERSONALIZATION.notifications.settlementAlert,
      liveRoomAlert:
        savedP.notifications?.liveRoomAlert ??
        DEFAULT_PERSONALIZATION.notifications.liveRoomAlert,
      moneyWaveAlert:
        savedP.notifications?.moneyWaveAlert ??
        DEFAULT_PERSONALIZATION.notifications.moneyWaveAlert,
      forumReplyAlert:
        savedP.notifications?.forumReplyAlert ??
        DEFAULT_PERSONALIZATION.notifications.forumReplyAlert,
    },
    privacy: {
      profilePublic:
        rawPrivacy.profile_public ??
        savedP.privacy?.profilePublic ??
        DEFAULT_PERSONALIZATION.privacy.profilePublic,
      rankingPublic:
        rawPrivacy.ranking_public ??
        savedP.privacy?.rankingPublic ??
        DEFAULT_PERSONALIZATION.privacy.rankingPublic,
      predictionHistoryPublic:
        rawPrivacy.activity_public ??
        savedP.privacy?.predictionHistoryPublic ??
        DEFAULT_PERSONALIZATION.privacy.predictionHistoryPublic,
    },
  };

  const displayName =
    profile?.display_name ||
    user?.user_metadata?.display_name ||
    user?.user_metadata?.full_name ||
    user?.email?.split("@")[0] ||
    "PosMul 주권시민";

  const username = profile?.username || user?.email?.split("@")[0] || "posmul_citizen";
  const bio =
    profile?.bio ||
    "집단지성과 9대 공인 오라클 데이터로 미래를 예측하고 사회에 환원하는 주권시민입니다.";

  // 오라클 소스 맵
  const oracleMap = new Map<string, string>();
  for (const s of sourcesRes.data || []) {
    oracleMap.set(s.game_id, s.source_type);
  }

  // 활성 게임 목록 변환
  const activeGames: DashboardGameItem[] = (activeGamesRes.data || []).map((g: any) => ({
    game_id: g.game_id,
    slug: g.slug || null,
    title: g.title,
    category: g.category || "INVEST",
    subcategory: g.subcategory || null,
    status: g.status || "ACTIVE",
    prize_pool: Number(g.prize_pool || g.total_pool || 5000),
    participants_count: Number(g.participants_count || 12),
    end_time: g.end_time || g.settlement_date || null,
    oracleSourceType: oracleMap.get(g.game_id) || null,
    options: parseOptions(g.game_options),
  }));

  // 내 예측 게임 상세 조회
  const myRawPreds = myPredsRes.data || [];
  const myGameIds = Array.from(new Set(myRawPreds.map((p: any) => p.game_id).filter(Boolean)));
  const myGameMap = new Map<string, any>();

  if (myGameIds.length > 0) {
    const { data: relatedGames } = await admin
      .schema("prediction")
      .from("prediction_games")
      .select("game_id, slug, title, category, status, settlement_date, game_options")
      .in("game_id", myGameIds);

    for (const rg of relatedGames || []) {
      myGameMap.set(rg.game_id, rg);
    }
  }

  const myPredictions: DashboardPredictionItem[] = myRawPreds.map((p: any) => {
    const game = myGameMap.get(p.game_id);
    const options = parseOptions(game?.game_options);
    const selectedId = p.prediction_data?.selectedOptionId || "";
    const matchedOpt = options.find((o) => o.id === selectedId);

    return {
      prediction_id: p.prediction_id,
      game_id: p.game_id,
      selectedOptionId: selectedId,
      selectedOptionLabel: matchedOpt?.label || selectedId || "선택 완료",
      bet_amount: Number(p.bet_amount || 0),
      confidence_level: Number(p.confidence_level || 75),
      is_active: Boolean(p.is_active),
      created_at: p.created_at,
      gameTitle: game?.title || "PosMul 예측 마켓",
      gameSlug: game?.slug || null,
      gameCategory: game?.category || "INVEST",
      gameStatus: game?.status || "ACTIVE",
      settlementDate: game?.settlement_date || null,
    };
  });

  // LIVE 응원톡 매핑 (DB 기반 동적 조회)
  const liveRooms: DashboardLiveRoomItem[] = (liveRoomsRes.rooms || [])
    .slice(0, 6)
    .map((r) => {
      const catLower =
        r.category === "SPORTS"
          ? "sports"
          : r.category === "ENTERTAINMENT"
          ? "entertainment"
          : "economy";
      return {
        id: r.id,
        title: r.title,
        subtitle: r.subtitle,
        category: catLower,
        categoryLabel: r.categoryLabel,
        status: r.status === "LIVE" ? "LIVE" : "UPCOMING",
        viewerCount: r.viewerCount,
        broadcaster: r.predictionGame?.oracleLabel || "PosMul Live",
        linkedPredictionSlug: r.predictionGame?.slug || "/prediction",
        linkedPredictionTitle: r.predictionGame?.question || r.title,
        oracleLabel: r.predictionGame?.oracleLabel,
        scoreBoard: r.matchScore
          ? {
              leftTeam: r.matchScore.teamA,
              leftScore: r.matchScore.scoreA,
              rightTeam: r.matchScore.teamB,
              rightScore: r.matchScore.scoreB,
              statusText: r.matchScore.statusText,
            }
          : undefined,
      };
    });

  // 통합 지갑 트랜잭션 구성
  const rawTransactions: DashboardTransactionItem[] = [
    {
      id: "tx-welcome-pmp",
      type: "reward",
      title: "주권시민 기본 활동 보너스 적립",
      amount: +10000,
      currency: "PMP",
      status: "completed",
      createdAt: new Date(Date.now() - 1000 * 60 * 60 * 12).toISOString(),
    },
    {
      id: "tx-don-eco",
      type: "donation",
      title: "공익 기부 - 초록우산 환경·아동재단",
      amount: -1000,
      currency: "PMC",
      status: "completed",
      createdAt: new Date(Date.now() - 1000 * 60 * 90).toISOString(),
    },
    {
      id: "tx-con-major",
      type: "consume",
      title: "Major League 공익 캠페인 시청 보상",
      amount: +300,
      currency: "PMP",
      status: "completed",
      createdAt: new Date(Date.now() - 1000 * 60 * 180).toISOString(),
    },
    ...myPredictions.slice(0, 12).map(
      (pred): DashboardTransactionItem => ({
        id: `tx-pred-${pred.prediction_id}`,
        type: "prediction",
        title: `예측 참여: ${pred.gameTitle} (${pred.selectedOptionLabel})`,
        amount: -pred.bet_amount,
        currency: "PMP",
        status: !pred.is_active
          ? "cancelled"
          : pred.gameStatus === "SETTLED"
          ? "completed"
          : "pending",
        createdAt: pred.created_at,
      })
    ),
  ];

  const transactions = rawTransactions.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  const meta = user?.user_metadata || {};
  const appMeta = user?.app_metadata || {};
  let currentProvider = "email";
  if (
    meta.provider === "kakao" ||
    meta.kakao_id ||
    appMeta.provider === "kakao" ||
    user?.email?.startsWith("kakao_") ||
    user?.email?.includes("@kakao")
  ) {
    currentProvider = "kakao";
  } else if (
    meta.provider === "naver" ||
    meta.naver_id ||
    appMeta.provider === "naver" ||
    user?.email?.startsWith("naver_") ||
    meta.naver_id != null
  ) {
    currentProvider = "naver";
  } else if (
    appMeta.provider === "google" ||
    meta.iss?.includes("google") ||
    user?.email?.endsWith("@gmail.com")
  ) {
    currentProvider = "google";
  }

  const connectedProviders: string[] = [];
  if (meta.kakao_id || currentProvider === "kakao") connectedProviders.push("kakao");
  if (meta.naver_id || currentProvider === "naver") connectedProviders.push("naver");
  if (appMeta.provider === "google" || meta.iss?.includes("google") || currentProvider === "google") {
    connectedProviders.push("google");
  }
  if (connectedProviders.length === 0) connectedProviders.push("email");

  // 메타인지 성적표 요약 구성 (prediction.user_prediction_stats + decision_telemetry + ranking.user_scores 폴백)
  const predStats = predStatsRes.data;
  const telemetryRows = Array.isArray(telemetryRes.data) ? telemetryRes.data : [];
  const telemetryCount = telemetryRows.length;
  const briefingViewedCount = telemetryRows.filter((row) => Boolean(row.viewed_briefing)).length;
  const avgDeliberationSec =
    telemetryCount > 0
      ? Math.round(
          telemetryRows.reduce((sum, row) => sum + Number(row.deliberation_sec || 0), 0) /
            telemetryCount
        )
      : 0;

  const rawHistory = Array.isArray(predStats?.brier_history) ? predStats.brier_history : [];
  const brierHistory: MetacognitionBrierPoint[] = rawHistory
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
    .map((item) => ({
      gameId: String(item.gameId ?? ""),
      brierScore: Number(item.brierScore ?? 0.25),
      isCorrect: Boolean(item.isCorrect),
      confidence: Number(item.confidence ?? 0.5),
      settledAt: String(item.settledAt ?? ""),
    }));

  const settledCount = Number(
    predStats?.settled_count ?? score?.expect_settled_count ?? 0
  );
  const winCount = Number(predStats?.win_count ?? score?.expect_wins ?? 0);
  const winRate = Number(
    predStats?.win_rate ??
      score?.expect_win_rate ??
      (settledCount > 0 ? winCount / settledCount : 0)
  );
  const averageConfidence = Number(predStats?.average_confidence ?? 0.5);
  const averageBrierScore = Number(
    predStats?.average_brier_score ?? score?.expect_brier_score ?? 0.25
  );
  const calibrationGap = Number(
    predStats?.calibration_gap ??
      (settledCount > 0 ? averageConfidence - winRate : 0)
  );

  const metacognition: DashboardMetacognitionSummary = {
    settledCount,
    winCount,
    winRate,
    averageConfidence,
    averageBrierScore,
    calibrationGap,
    skillWeight: Number(predStats?.skill_weight ?? score?.expect_skill_weight ?? 1.0),
    calibrationStatus: String(
      predStats?.calibration_status ??
        score?.expect_calibration_status ??
        "INSUFFICIENT_DATA"
    ),
    recentTrend: String(predStats?.recent_trend ?? "STABLE"),
    brierHistory,
    telemetryCount,
    briefingViewRate: telemetryCount > 0 ? briefingViewedCount / telemetryCount : 0,
    avgDeliberationSec,
  };

  const activeDaySet = new Set<string>();
  for (const p of myPredictions) {
    if (p.created_at) activeDaySet.add(String(p.created_at).slice(0, 10));
  }
  for (const t of telemetryRows) {
    if (t.created_at) activeDaySet.add(String(t.created_at).slice(0, 10));
  }

  const fmDna: FmDecisionDnaProfile = buildFmDecisionDna({
    settledCount,
    winCount,
    winRate,
    averageConfidence,
    averageBrierScore,
    calibrationGap,
    skillWeight: metacognition.skillWeight,
    brierHistory,
    telemetryRows,
    challengeCount: Number(challengeBetsRes.count ?? 0),
    forumPostsCount: Number(score?.forum_posts_count ?? 0),
    totalPmcDonated: Number(score?.donation_total_pmc ?? score?.total_pmc_donated ?? 0),
    donationCount: Number(score?.donation_count ?? 0),
    declaredDomains: personalization.favoriteDomains,
    predictionCategories: myPredictions.map((p) => String(p.gameCategory ?? "INVEST")),
    activeDaysCount: activeDaySet.size,
  });

  const initialData = {
    isAuthenticated,
    userId: targetUserId,
    email: user?.email || "citizen@posmul.com",
    provider: currentProvider,
    connectedProviders,
    kakaoConnected: connectedProviders.includes("kakao"),
    naverConnected: connectedProviders.includes("naver"),
    googleConnected: connectedProviders.includes("google"),
    displayName,
    username,
    bio,
    onboardingCompleted: Boolean(profile?.onboarding_completed),
    balances: {
      pmp: Number(account?.pmp_balance ?? 15000),
      pmc: Number(account?.pmc_balance ?? 3500),
    },
    ranking: {
      overallRank: Number(score?.overall_rank ?? 12),
      expectRank: Number(score?.expect_rank ?? 8),
      donationRank: Number(score?.donation_rank ?? 15),
      contributionScore: Number(score?.contribution_score ?? 2850),
      expectParticipations: Number(score?.expect_participations ?? myPredictions.length),
      expectWins: Number(score?.expect_wins ?? 4),
      totalPmcDonated: Number(score?.total_pmc_donated ?? 1450),
      forumPostsCount: Number(score?.forum_posts_count ?? 6),
    },
    metacognition,
    fmDna,
    personalization,
    activeGames,
    myPredictions,
    liveRooms,
    transactions,
  };

  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#07080c] text-zinc-400 flex items-center justify-center text-sm">
          개인 맞춤 대시보드를 불러오는 중입니다...
        </div>
      }
    >
      {!isAuthenticated && (
        <div className="bg-amber-950/70 border-b border-amber-500/40 px-4 py-2.5 text-center text-xs font-bold text-amber-200 flex flex-wrap items-center justify-center gap-3">
          <span>현재 비로그인 미리보기(데모) 상태입니다. 로그인하셔야 내 PMP/PMC 잔액과 참여 기록이 유지됩니다.</span>
          <Link
            href="/auth/login?next=/dashboard"
            className="px-3 py-1 rounded-lg bg-amber-400 text-slate-950 font-black hover:bg-amber-300 transition"
          >
            PosMul 통합 로그인 →
          </Link>
        </div>
      )}
      <UserDashboardClient initialData={initialData} />
    </Suspense>
  );
}
