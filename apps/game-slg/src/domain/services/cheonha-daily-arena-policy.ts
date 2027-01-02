import type { FactionSide } from "./arena-tournament.service";

/**
 * MOD-31: 1일 연무전(Bo3 블라인드 덱 · 승자 예측 티켓 · 전적 & 일일 보상) 실서버 DB 영속화 정책
 * - buildings_json.daily_arena_state 단일 진실 공급원(SSOT)
 */

export const DAILY_ARENA_MAX_REWARDS_PER_DAY = 5;
export const DAILY_ARENA_WIN_GOLD_REWARD = 120;
export const DAILY_ARENA_WIN_MERIT_REWARD = 150;
export const DAILY_ARENA_LOSS_MERIT_REWARD = 40;
export const DAILY_ARENA_PREDICTION_HIT_MERIT_BONUS = 80;

export interface DailyArenaMatchSummary {
  readonly matchId: string;
  readonly opponentName: string;
  readonly winnerSide: FactionSide;
  readonly blueWins: number;
  readonly redWins: number;
  readonly predictedSide: FactionSide | null;
  readonly predictionHit: boolean;
  readonly goldGranted: number;
  readonly meritGranted: number;
  readonly settledAtIso: string;
}

export interface DailyArenaServerState {
  readonly wins: number;
  readonly losses: number;
  readonly predictionHits: number;
  readonly dailyRewardDayKey: string;
  readonly dailyRewardCount: number;
  readonly recentMatches: ReadonlyArray<DailyArenaMatchSummary>;
}

export function createDefaultDailyArenaState(todayKey?: string): DailyArenaServerState {
  return {
    wins: 0,
    losses: 0,
    predictionHits: 0,
    dailyRewardDayKey: todayKey ?? new Date().toISOString().slice(0, 10),
    dailyRewardCount: 0,
    recentMatches: [],
  };
}

export function hydrateDailyArenaState(raw: unknown, todayKey?: string): DailyArenaServerState {
  const day = todayKey ?? new Date().toISOString().slice(0, 10);
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return createDefaultDailyArenaState(day);
  }
  const rec = raw as Record<string, unknown>;
  const savedDay = typeof rec.dailyRewardDayKey === "string" ? rec.dailyRewardDayKey : day;
  const isSameDay = savedDay === day;

  const recentMatches = Array.isArray(rec.recentMatches)
    ? (rec.recentMatches as ReadonlyArray<DailyArenaMatchSummary>).slice(0, 15)
    : [];

  return {
    wins: Math.max(0, Math.floor(Number(rec.wins ?? 0) || 0)),
    losses: Math.max(0, Math.floor(Number(rec.losses ?? 0) || 0)),
    predictionHits: Math.max(0, Math.floor(Number(rec.predictionHits ?? 0) || 0)),
    dailyRewardDayKey: day,
    dailyRewardCount: isSameDay ? Math.max(0, Math.floor(Number(rec.dailyRewardCount ?? 0) || 0)) : 0,
    recentMatches,
  };
}

export function evaluateDailyArenaSettlement(params: {
  readonly prevState: DailyArenaServerState;
  readonly matchId: string;
  readonly opponentName: string;
  readonly winnerSide: FactionSide;
  readonly blueWins: number;
  readonly redWins: number;
  readonly predictedSide: FactionSide | null;
  readonly todayKey?: string;
  readonly nowIso?: string;
}):
  | {
      readonly ok: true;
      readonly nextState: DailyArenaServerState;
      readonly goldReward: number;
      readonly meritReward: number;
      readonly predictionHit: boolean;
      readonly note: string;
    }
  | { readonly ok: false; readonly reason: string } {
  const day = params.todayKey ?? new Date().toISOString().slice(0, 10);
  const nowIso = params.nowIso ?? new Date().toISOString();
  const base = hydrateDailyArenaState(params.prevState, day);

  if (base.recentMatches.some((m) => m.matchId === params.matchId)) {
    return { ok: false, reason: "이미 실서버에 기록된 연무전 경기입니다." };
  }

  const isWin = params.winnerSide === "BLUE";
  const predictionHit = Boolean(params.predictedSide && params.predictedSide === params.winnerSide);
  const canGrantReward = base.dailyRewardCount < DAILY_ARENA_MAX_REWARDS_PER_DAY;

  const goldReward = canGrantReward && isWin ? DAILY_ARENA_WIN_GOLD_REWARD : 0;
  const baseMerit = canGrantReward
    ? isWin
      ? DAILY_ARENA_WIN_MERIT_REWARD
      : DAILY_ARENA_LOSS_MERIT_REWARD
    : 0;
  const predBonus = canGrantReward && predictionHit ? DAILY_ARENA_PREDICTION_HIT_MERIT_BONUS : 0;
  const meritReward = baseMerit + predBonus;

  const summary: DailyArenaMatchSummary = {
    matchId: params.matchId,
    opponentName: params.opponentName,
    winnerSide: params.winnerSide,
    blueWins: params.blueWins,
    redWins: params.redWins,
    predictedSide: params.predictedSide,
    predictionHit,
    goldGranted: goldReward,
    meritGranted: meritReward,
    settledAtIso: nowIso,
  };

  const nextState: DailyArenaServerState = {
    wins: base.wins + (isWin ? 1 : 0),
    losses: base.losses + (isWin ? 0 : 1),
    predictionHits: base.predictionHits + (predictionHit ? 1 : 0),
    dailyRewardDayKey: day,
    dailyRewardCount: canGrantReward ? base.dailyRewardCount + 1 : base.dailyRewardCount,
    recentMatches: [summary, ...base.recentMatches].slice(0, 15),
  };

  const rewardText = canGrantReward
    ? ` (황금 +${goldReward}, 전공 +${meritReward}${predictionHit ? " · 예측 적중 보너스 포함" : ""})`
    : " (일일 보상 5/5 소진 · 전적만 기록)";

  return {
    ok: true,
    nextState,
    goldReward,
    meritReward,
    predictionHit,
    note: isWin
      ? `🏆 1일 연무전 승리 (${params.blueWins}:${params.redWins})${rewardText}`
      : `⚔️ 1일 연무전 패배 (${params.blueWins}:${params.redWins})${rewardText}`,
  };
}
