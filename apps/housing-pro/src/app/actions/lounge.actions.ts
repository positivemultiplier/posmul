"use server";

import { supabaseAdmin } from "@/lib/supabase";
import { ensurePosmulUserLinked, resolveAuthenticatedUser } from "@/lib/auth-provision";
import {
  fetchLoungeProfileMap,
  normalizeLoungeLeague,
  recordLoungeActivityForUser,
} from "@/lib/lounge-server";
import {
  buildDefaultLoungeNickname,
  canChangeLeague,
  computeChaseGap,
  getKstLogicalDateISO,
  getKstPacemakerWeekKey,
  validatePledgeMessage,
  type LoungeActivityType,
  type LoungeLeague,
} from "@/domain/lounge/ranking-policy";
import type {
  LoungeFeedItem,
  LoungeHomeSummary,
  LoungeLeaderboardRow,
  LoungePledgeItem,
  LoungeProfileDto,
  LoungeSnapshot,
} from "@/domain/lounge/lounge-types";

export type {
  LoungeFeedItem,
  LoungeHomeSummary,
  LoungeLeaderboardRow,
  LoungePledgeItem,
  LoungeProfileDto,
  LoungeSnapshot,
};

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** 홈(/) 상단 라이브 바용 초경량 요약 조회 (비로그인 시 가짜 순위 금지) */
export async function getLoungeHomeSummaryAction(): Promise<LoungeHomeSummary> {
  const weekKey = getKstPacemakerWeekKey(new Date());

  try {
    const [sessionUser, countRes] = await Promise.all([
      resolveAuthenticatedUser(),
      supabaseAdmin
        .schema("vertical_housing")
        .from("lounge_weekly_scores")
        .select("id", { count: "exact", head: true })
        .eq("week_key", weekKey),
    ]);

    const activeCount = countRes.count ?? 0;
    if (!sessionUser?.id) {
      return {
        weekKey,
        activeCount,
        isAuthenticated: false,
        myLeague: null,
        myRank: null,
        myTotalScore: 0,
        streakDays: 0,
      };
    }

    const [{ data: profileRow }, { data: myScoreRow }] = await Promise.all([
      supabaseAdmin
        .schema("vertical_housing")
        .from("lounge_profiles")
        .select("league, streak_days")
        .eq("user_id", sessionUser.id)
        .maybeSingle(),
      supabaseAdmin
        .schema("vertical_housing")
        .from("lounge_weekly_scores")
        .select("league, total_score")
        .eq("week_key", weekKey)
        .eq("user_id", sessionUser.id)
        .maybeSingle(),
    ]);

    const myLeague = normalizeLoungeLeague(myScoreRow?.league ?? profileRow?.league);
    const myTotalScore = Number(myScoreRow?.total_score ?? 0);
    let myRank: number | null = null;

    if (myScoreRow) {
      const { count: higherCount } = await supabaseAdmin
        .schema("vertical_housing")
        .from("lounge_weekly_scores")
        .select("id", { count: "exact", head: true })
        .eq("week_key", weekKey)
        .eq("league", myLeague)
        .gt("total_score", myTotalScore);
      myRank = (higherCount ?? 0) + 1;
    }

    return {
      weekKey,
      activeCount,
      isAuthenticated: true,
      myLeague,
      myRank,
      myTotalScore,
      streakDays: Number(profileRow?.streak_days ?? 0),
    };
  } catch (err) {
    console.error("[getLoungeHomeSummaryAction Error]:", err);
    return {
      weekKey,
      activeCount: 0,
      isAuthenticated: false,
      myLeague: null,
      myRank: null,
      myTotalScore: 0,
      streakDays: 0,
    };
  }
}

/** /lounge 전체 스냅샷 조회 (주간 Top 10 · 추격 게이지 · 오늘의 다짐 · 실시간 피드) */
export async function getLoungeSnapshotAction(
  requestedLeague?: LoungeLeague
): Promise<LoungeSnapshot> {
  const now = new Date();
  const weekKey = getKstPacemakerWeekKey(now);
  const logicalDate = getKstLogicalDateISO(now);
  const sessionUser = await resolveAuthenticatedUser();
  const myUserId = sessionUser?.id ?? null;

  let myProfile: LoungeProfileDto | null = null;
  if (myUserId) {
    const { data: prof } = await supabaseAdmin
      .schema("vertical_housing")
      .from("lounge_profiles")
      .select("user_id, league, nickname, streak_days, league_changed_at")
      .eq("user_id", myUserId)
      .maybeSingle();

    const cooldown = canChangeLeague(prof?.league_changed_at ?? null, now);
    myProfile = {
      userId: myUserId,
      league: normalizeLoungeLeague(prof?.league),
      nickname: prof?.nickname || buildDefaultLoungeNickname(myUserId),
      streakDays: Number(prof?.streak_days ?? 0),
      leagueChangedAt: prof?.league_changed_at ?? null,
      canChangeLeagueNow: cooldown.allowed,
      leagueCooldownDays: cooldown.remainingDays,
    };
  }

  const selectedLeague: LoungeLeague =
    requestedLeague === "FULLTIME" || requestedLeague === "WORKER"
      ? requestedLeague
      : myProfile?.league ?? "WORKER";

  const [totalParticipantsRes, leagueScoresRes, pledgesRes, feedRes, myCheersRes] =
    await Promise.all([
      supabaseAdmin
        .schema("vertical_housing")
        .from("lounge_weekly_scores")
        .select("id", { count: "exact", head: true })
        .eq("week_key", weekKey),
      supabaseAdmin
        .schema("vertical_housing")
        .from("lounge_weekly_scores")
        .select(
          "user_id, league, ox_graduated_count, rounds_completed_count, scans_count, pledge_days_count, total_score, updated_at"
        )
        .eq("week_key", weekKey)
        .eq("league", selectedLeague)
        .order("total_score", { ascending: false })
        .order("updated_at", { ascending: true })
        .limit(200),
      supabaseAdmin
        .schema("vertical_housing")
        .from("lounge_daily_pledges")
        .select("id, user_id, league, message, cheer_count, created_at")
        .eq("logical_date", logicalDate)
        .order("created_at", { ascending: false })
        .limit(20),
      supabaseAdmin
        .schema("vertical_housing")
        .from("lounge_activity_feed")
        .select("id, user_id, activity_type, summary_text, cheer_count, created_at")
        .order("created_at", { ascending: false })
        .limit(10),
      myUserId
        ? supabaseAdmin
            .schema("vertical_housing")
            .from("lounge_cheers")
            .select("target_type, target_id")
            .eq("user_id", myUserId)
        : Promise.resolve({ data: [] as Array<{ target_type: string; target_id: string }> }),
    ]);

  const leagueRows = leagueScoresRes.data ?? [];
  const pledgeRows = pledgesRes.data ?? [];
  const feedRows = feedRes.data ?? [];

  const relatedUserIds = Array.from(
    new Set<string>([
      ...leagueRows.slice(0, 10).map((r) => r.user_id),
      ...pledgeRows.map((r) => r.user_id),
      ...feedRows.map((r) => r.user_id),
    ])
  );

  const profileMap = await fetchLoungeProfileMap(relatedUserIds);

  const getNickname = (uid: string) =>
    profileMap.get(uid)?.nickname || buildDefaultLoungeNickname(uid);

  const leaderboard: LoungeLeaderboardRow[] = leagueRows.slice(0, 10).map((row, idx) => ({
    rank: idx + 1,
    userId: row.user_id,
    nickname: getNickname(row.user_id),
    streakDays: profileMap.get(row.user_id)?.streakDays ?? 0,
    oxGraduatedCount: Number(row.ox_graduated_count ?? 0),
    roundsCompletedCount: Number(row.rounds_completed_count ?? 0),
    scansCount: Number(row.scans_count ?? 0),
    pledgeDaysCount: Number(row.pledge_days_count ?? 0),
    totalScore: Number(row.total_score ?? 0),
    isMe: myUserId !== null && row.user_id === myUserId,
  }));

  let myStanding: LoungeSnapshot["myStanding"] = null;
  if (myUserId) {
    const myIdx = leagueRows.findIndex((r) => r.user_id === myUserId);
    if (myIdx >= 0) {
      const me = leagueRows[myIdx];
      const ahead = myIdx > 0 ? leagueRows[myIdx - 1] : null;
      const myScore = Number(me.total_score ?? 0);
      myStanding = {
        rank: myIdx + 1,
        totalScore: myScore,
        oxGraduatedCount: Number(me.ox_graduated_count ?? 0),
        roundsCompletedCount: Number(me.rounds_completed_count ?? 0),
        scansCount: Number(me.scans_count ?? 0),
        pledgeDaysCount: Number(me.pledge_days_count ?? 0),
        chaseGap: computeChaseGap({
          myRank: myIdx + 1,
          myScore,
          aheadScore: ahead ? Number(ahead.total_score ?? 0) : null,
        }),
      };
    } else {
      const lastEntry = leagueRows[leagueRows.length - 1];
      myStanding = {
        rank: null,
        totalScore: 0,
        oxGraduatedCount: 0,
        roundsCompletedCount: 0,
        scansCount: 0,
        pledgeDaysCount: 0,
        chaseGap: lastEntry
          ? computeChaseGap({
              myRank: leagueRows.length + 1,
              myScore: 0,
              aheadScore: Number(lastEntry.total_score ?? 0),
            })
          : null,
      };
    }
  }

  const cheeredPledgeSet = new Set<string>();
  const cheeredFeedSet = new Set<string>();
  for (const c of myCheersRes.data ?? []) {
    if (c.target_type === "PLEDGE") cheeredPledgeSet.add(c.target_id);
    if (c.target_type === "FEED") cheeredFeedSet.add(c.target_id);
  }

  const pledges: LoungePledgeItem[] = pledgeRows.map((p) => ({
    id: p.id,
    userId: p.user_id,
    nickname: getNickname(p.user_id),
    league: normalizeLoungeLeague(p.league),
    message: p.message,
    cheerCount: Number(p.cheer_count ?? 0),
    createdAt: p.created_at,
    isMe: myUserId !== null && p.user_id === myUserId,
    cheeredByMe: cheeredPledgeSet.has(p.id),
  }));

  const activityFeed: LoungeFeedItem[] = feedRows.map((f) => ({
    id: f.id,
    userId: f.user_id,
    nickname: getNickname(f.user_id),
    activityType: f.activity_type as LoungeActivityType,
    summaryText: f.summary_text,
    cheerCount: Number(f.cheer_count ?? 0),
    createdAt: f.created_at,
    isMe: myUserId !== null && f.user_id === myUserId,
    cheeredByMe: cheeredFeedSet.has(f.id),
  }));

  return {
    weekKey,
    logicalDate,
    serverNowIso: now.toISOString(),
    selectedLeague,
    totalWeeklyParticipants: totalParticipantsRes.count ?? 0,
    leagueParticipants: leagueRows.length,
    isAuthenticated: myUserId !== null,
    myProfile,
    myStanding,
    leaderboard,
    pledges,
    myTodayPledge: pledges.find((p) => p.isMe)?.message ?? null,
    activityFeed,
  };
}

/** 내 리그(주 1회 변경 제한) 및 익명 닉네임(1~12자) 업데이트 */
export async function updateLoungeProfileAction(params: {
  league?: LoungeLeague;
  nickname?: string;
}): Promise<{ success: boolean; message: string; profile?: LoungeProfileDto }> {
  const sessionUser = await resolveAuthenticatedUser();
  if (!sessionUser?.id) {
    return { success: false, message: "로그인 후 라운지 프로필을 설정할 수 있습니다." };
  }
  await ensurePosmulUserLinked(sessionUser);

  const now = new Date();
  const weekKey = getKstPacemakerWeekKey(now);
  const { data: existing } = await supabaseAdmin
    .schema("vertical_housing")
    .from("lounge_profiles")
    .select("league, nickname, streak_days, league_changed_at")
    .eq("user_id", sessionUser.id)
    .maybeSingle();

  const currentLeague = normalizeLoungeLeague(existing?.league);
  const nextLeague =
    params.league === "FULLTIME" || params.league === "WORKER" ? params.league : currentLeague;
  const isLeagueChanging = Boolean(existing) && nextLeague !== currentLeague;
  let nextLeagueChangedAt = existing?.league_changed_at ?? null;

  if (isLeagueChanging) {
    const check = canChangeLeague(existing?.league_changed_at ?? null, now);
    if (!check.allowed) {
      return {
        success: false,
        message: `리그는 주 1회만 변경할 수 있습니다. (${check.remainingDays}일 후 변경 가능)`,
      };
    }
    nextLeagueChangedAt = now.toISOString();
  } else if (!existing && nextLeague !== "WORKER") {
    nextLeagueChangedAt = now.toISOString();
  }

  let nextNickname = existing?.nickname || buildDefaultLoungeNickname(sessionUser.id);
  if (typeof params.nickname === "string") {
    const cleaned = params.nickname.replace(/\s+/g, " ").trim();
    if (cleaned.length < 1 || cleaned.length > 12) {
      return { success: false, message: "닉네임은 1자 이상 12자 이하로 입력해 주세요." };
    }
    if (/https?:\/\/|open\.kakao|www\./i.test(cleaned)) {
      return { success: false, message: "닉네임에 외부 링크를 포함할 수 없습니다." };
    }
    nextNickname = cleaned;
  }

  const { error } = await supabaseAdmin
    .schema("vertical_housing")
    .from("lounge_profiles")
    .upsert(
      {
        user_id: sessionUser.id,
        league: nextLeague,
        nickname: nextNickname,
        streak_days: Number(existing?.streak_days ?? 0),
        league_changed_at: nextLeagueChangedAt,
        updated_at: now.toISOString(),
      },
      { onConflict: "user_id" }
    );

  if (error) return { success: false, message: "프로필 저장 중 오류가 발생했습니다." };

  await supabaseAdmin
    .schema("vertical_housing")
    .from("lounge_weekly_scores")
    .update({ league: nextLeague, updated_at: now.toISOString() })
    .eq("week_key", weekKey)
    .eq("user_id", sessionUser.id);

  const cooldown = canChangeLeague(nextLeagueChangedAt, now);
  return {
    success: true,
    message: isLeagueChanging
      ? `${nextLeague === "FULLTIME" ? "전업 집중" : "직장인"} 리그로 변경했습니다.`
      : "라운지 프로필을 저장했습니다.",
    profile: {
      userId: sessionUser.id,
      league: nextLeague,
      nickname: nextNickname,
      streakDays: Number(existing?.streak_days ?? 0),
      leagueChangedAt: nextLeagueChangedAt,
      canChangeLeagueNow: cooldown.allowed,
      leagueCooldownDays: cooldown.remainingDays,
    },
  };
}

/** 오늘의 한 줄 다짐 작성/수정 (첫 작성 시 +2점 · +10 PMP 일일 상한 공유) */
export async function submitDailyPledgeAction(params: {
  message: string;
}): Promise<{ success: boolean; message: string; isFirstToday?: boolean; grantedPmp?: number }> {
  const sessionUser = await resolveAuthenticatedUser();
  if (!sessionUser?.id) {
    return { success: false, message: "로그인 후 오늘의 한 줄 다짐을 남길 수 있습니다." };
  }
  const validation = validatePledgeMessage(params.message);
  if (!validation.valid) {
    return { success: false, message: validation.error || "다짐 형식이 올바르지 않습니다." };
  }
  await ensurePosmulUserLinked(sessionUser);

  const now = new Date();
  const { data, error } = await supabaseAdmin
    .schema("vertical_housing")
    .rpc("rpc_upsert_daily_pledge", {
      p_user_id: sessionUser.id,
      p_logical_date: getKstLogicalDateISO(now),
      p_week_key: getKstPacemakerWeekKey(now),
      p_message: validation.cleaned,
      p_default_nickname: buildDefaultLoungeNickname(sessionUser.id),
    });

  if (error) {
    console.error("[submitDailyPledgeAction RPC Error]:", error.message);
    return { success: false, message: "다짐 저장 중 오류가 발생했습니다." };
  }

  const row = Array.isArray(data) ? data[0] : data;
  const isFirstToday = Boolean(row?.is_first_today);
  const grantedPmp = Number(row?.granted_pmp ?? 0);

  return {
    success: true,
    isFirstToday,
    grantedPmp,
    message: isFirstToday
      ? grantedPmp > 0
        ? `오늘의 다짐 등록 완료 (+2점 · +${grantedPmp} PMP 적립)`
        : "오늘의 다짐 등록 완료 (+2점 · 오늘 PMP 일일 상한 300 도달)"
      : "오늘의 한 줄 다짐을 수정했습니다.",
  };
}

/** 원탭 응원 토글 (중복 방지 + cheer_count 원자 증감) */
export async function toggleLoungeCheerAction(params: {
  targetType: "PLEDGE" | "FEED";
  targetId: string;
}): Promise<{ success: boolean; cheered: boolean; cheerCount: number; message?: string }> {
  const sessionUser = await resolveAuthenticatedUser();
  if (!sessionUser?.id) {
    return { success: false, cheered: false, cheerCount: 0, message: "로그인 후 응원할 수 있습니다." };
  }
  if (!UUID_REGEX.test(params.targetId)) {
    return { success: false, cheered: false, cheerCount: 0, message: "유효하지 않은 항목입니다." };
  }

  const { data, error } = await supabaseAdmin
    .schema("vertical_housing")
    .rpc("rpc_toggle_lounge_cheer", {
      p_user_id: sessionUser.id,
      p_target_type: params.targetType,
      p_target_id: params.targetId,
    });

  if (error) {
    return { success: false, cheered: false, cheerCount: 0, message: "응원 처리에 실패했습니다." };
  }
  const row = Array.isArray(data) ? data[0] : data;
  return {
    success: true,
    cheered: Boolean(row?.cheered),
    cheerCount: Number(row?.cheer_count ?? 0),
  };
}

/** 클라이언트 회독표(69단원 1R 체크)에서 호출하는 서버 액션 훅 */
export async function recordLoungeRoundAction(params: {
  topicTitle: string;
  round: number;
}): Promise<{ recorded: boolean }> {
  const sessionUser = await resolveAuthenticatedUser();
  if (!sessionUser?.id) return { recorded: false };

  const safeTitle = params.topicTitle.trim().slice(0, 48) || "단원";
  const safeRound = Math.max(1, Math.min(20, Math.floor(params.round || 1)));
  const res = await recordLoungeActivityForUser({
    userId: sessionUser.id,
    activityType: "ROUND_DONE",
    count: 1,
    summaryText: `${safeTitle} ${safeRound}회독 완료`,
  });
  return { recorded: res.recorded };
}
