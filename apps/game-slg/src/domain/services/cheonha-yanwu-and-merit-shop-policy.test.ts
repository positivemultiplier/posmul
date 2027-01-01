import {
  getKstDayKey,
  getKstWeekKey,
  hydrateYanwuAndMeritShopState,
  resolveMeritShopRewardGrant,
  YANWU_INITIAL_RANK_POINTS,
} from "./cheonha-yanwu-and-merit-shop-policy";
import { YANWU_INITIAL_PREDICTION_COINS } from "./cheongyeol-arena-merit-weather";

describe("MOD-18 cheonha-yanwu-and-merit-shop-policy", () => {
  it("hydrates default state and resets daily/weekly counters when date rolls over", () => {
    const t1 = Date.UTC(2027, 0, 2, 0, 0, 0);
    const fresh = hydrateYanwuAndMeritShopState(null, t1);
    expect(fresh.rankPoints).toBe(YANWU_INITIAL_RANK_POINTS);
    expect(fresh.predictionCoins).toBe(YANWU_INITIAL_PREDICTION_COINS);
    expect(fresh.dailyMatchesUsed).toBe(0);

    const saved = {
      rankPoints: 1480,
      predictionCoins: 7500,
      dailyMatchesUsed: 4,
      dayKey: getKstDayKey(t1),
      weekKey: getKstWeekKey(t1),
      weeklyBought: { MERIT_IRON_SAND: 2 },
      totalWins: 8,
      totalMatches: 10,
    };

    const sameDay = hydrateYanwuAndMeritShopState(saved, t1);
    expect(sameDay.dailyMatchesUsed).toBe(4);
    expect(sameDay.weeklyBought.MERIT_IRON_SAND).toBe(2);

    const nextWeek = t1 + 10 * 24 * 60 * 60 * 1000;
    const rolled = hydrateYanwuAndMeritShopState(saved, nextWeek);
    expect(rolled.rankPoints).toBe(1480);
    expect(rolled.dailyMatchesUsed).toBe(0);
    expect(rolled.weeklyBought).toEqual({});
  });

  it("maps merit shop items to real DB resource and forge material grants", () => {
    expect(resolveMeritShopRewardGrant("MERIT_IRON_SAND").forgeIronSand).toBe(3);
    expect(resolveMeritShopRewardGrant("MERIT_POLISH_STONE").forgePolishStone).toBe(2);
    expect(resolveMeritShopRewardGrant("MERIT_HORSE_TOKEN").forgeHorseTokens).toBe(1);
    expect(resolveMeritShopRewardGrant("MERIT_COPPER_20K").gold).toBe(20_000);
    expect(resolveMeritShopRewardGrant("MERIT_STONE_50K").stone).toBe(50_000);
    expect(resolveMeritShopRewardGrant("MERIT_FOOD_50K").food).toBe(50_000);
    expect(resolveMeritShopRewardGrant("MERIT_BINGFA_BOOK").tacticPoints).toBe(1000);
  });
});
