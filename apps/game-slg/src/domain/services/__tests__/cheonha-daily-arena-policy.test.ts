import {
  createDefaultDailyArenaState,
  DAILY_ARENA_PREDICTION_HIT_MERIT_BONUS,
  DAILY_ARENA_WIN_GOLD_REWARD,
  DAILY_ARENA_WIN_MERIT_REWARD,
  evaluateDailyArenaSettlement,
  hydrateDailyArenaState,
} from "../cheonha-daily-arena-policy";

describe("cheonha-daily-arena-policy (MOD-31)", () => {
  it("hydrates safely and resets daily reward count on a new day", () => {
    const prev = {
      wins: 3,
      losses: 1,
      predictionHits: 2,
      dailyRewardDayKey: "2027-01-01",
      dailyRewardCount: 5,
      recentMatches: [],
    };
    const nextDay = hydrateDailyArenaState(prev, "2027-01-02");
    expect(nextDay.wins).toBe(3);
    expect(nextDay.dailyRewardCount).toBe(0);
    expect(nextDay.dailyRewardDayKey).toBe("2027-01-02");
  });

  it("grants win + prediction bonus rewards and blocks duplicate matchId settlement", () => {
    const initial = createDefaultDailyArenaState("2027-01-02");
    const first = evaluateDailyArenaSettlement({
      prevState: initial,
      matchId: "arena-1001",
      opponentName: "조조 선봉대",
      winnerSide: "BLUE",
      blueWins: 2,
      redWins: 1,
      predictedSide: "BLUE",
      todayKey: "2027-01-02",
      nowIso: "2027-01-02T05:00:00.000Z",
    });
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(first.goldReward).toBe(DAILY_ARENA_WIN_GOLD_REWARD);
    expect(first.meritReward).toBe(
      DAILY_ARENA_WIN_MERIT_REWARD + DAILY_ARENA_PREDICTION_HIT_MERIT_BONUS
    );
    expect(first.nextState.wins).toBe(1);
    expect(first.nextState.predictionHits).toBe(1);

    const dup = evaluateDailyArenaSettlement({
      prevState: first.nextState,
      matchId: "arena-1001",
      opponentName: "조조 선봉대",
      winnerSide: "BLUE",
      blueWins: 2,
      redWins: 1,
      predictedSide: "BLUE",
      todayKey: "2027-01-02",
    });
    expect(dup.ok).toBe(false);
  });
});
