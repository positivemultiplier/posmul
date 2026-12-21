import type {
  ChaseGapInfo,
  LoungeActivityType,
  LoungeLeague,
} from "@/domain/lounge/ranking-policy";

export interface LoungeHomeSummary {
  weekKey: string;
  activeCount: number;
  isAuthenticated: boolean;
  myLeague: LoungeLeague | null;
  myRank: number | null;
  myTotalScore: number;
  streakDays: number;
}

export interface LoungeProfileDto {
  userId: string;
  league: LoungeLeague;
  nickname: string;
  streakDays: number;
  leagueChangedAt: string | null;
  canChangeLeagueNow: boolean;
  leagueCooldownDays: number;
}

export interface LoungeLeaderboardRow {
  rank: number;
  userId: string;
  nickname: string;
  streakDays: number;
  oxGraduatedCount: number;
  roundsCompletedCount: number;
  scansCount: number;
  pledgeDaysCount: number;
  totalScore: number;
  isMe: boolean;
}

export interface LoungePledgeItem {
  id: string;
  userId: string;
  nickname: string;
  league: LoungeLeague;
  message: string;
  cheerCount: number;
  createdAt: string;
  isMe: boolean;
  cheeredByMe: boolean;
}

export interface LoungeFeedItem {
  id: string;
  userId: string;
  nickname: string;
  activityType: LoungeActivityType;
  summaryText: string;
  cheerCount: number;
  createdAt: string;
  isMe: boolean;
  cheeredByMe: boolean;
}

export interface LoungeSnapshot {
  weekKey: string;
  logicalDate: string;
  serverNowIso: string;
  selectedLeague: LoungeLeague;
  totalWeeklyParticipants: number;
  leagueParticipants: number;
  isAuthenticated: boolean;
  myProfile: LoungeProfileDto | null;
  myStanding: {
    rank: number | null;
    totalScore: number;
    oxGraduatedCount: number;
    roundsCompletedCount: number;
    scansCount: number;
    pledgeDaysCount: number;
    chaseGap: ChaseGapInfo | null;
  } | null;
  leaderboard: LoungeLeaderboardRow[];
  pledges: LoungePledgeItem[];
  myTodayPledge: string | null;
  activityFeed: LoungeFeedItem[];
}
