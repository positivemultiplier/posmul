import {
  evaluateAllianceCityReward,
  evaluateAllianceDailyStipend,
} from "../services/cheonha-alliance-benefits-policy";

describe("MOD-11 cheonha-alliance-benefits-policy", () => {
  test("동맹 성지 등급(T1/T2/T3)에 따라 일일 봉록이 정확히 합산되며 하루 1회 수령 가능하다", () => {
    const res = evaluateAllianceDailyStipend({
      inAlliance: true,
      allianceCities: [{ tier: 1 }, { tier: 2 }, { tier: 3 }],
      lastStipendDayKey: "2027-01-01",
      todayKey: "2027-01-02",
    });
    expect(res.canClaim).toBe(true);
    expect(res.resourceEach).toBe(500 + 3000 + 1500 + 700);
    expect(res.goldReward).toBe(300 + 1500 + 800 + 400);

    const claimed = evaluateAllianceDailyStipend({
      inAlliance: true,
      allianceCities: [{ tier: 1 }],
      lastStipendDayKey: "2027-01-02",
      todayKey: "2027-01-02",
    });
    expect(claimed.canClaim).toBe(false);
    expect(claimed.alreadyClaimedToday).toBe(true);
  });

  test("동맹 점령 성지 보상은 중복 수령이 차단되며 T1 성지는 2배 지급된다", () => {
    const t1 = evaluateAllianceCityReward({
      cityName: "낙양",
      cityTier: 1,
      isAllianceOwned: true,
      alreadyClaimed: false,
    });
    expect(t1.ok).toBe(true);
    expect(t1.goldReward).toBe(2000);
    expect(t1.meritReward).toBe(500);

    const dup = evaluateAllianceCityReward({
      cityName: "낙양",
      cityTier: 1,
      isAllianceOwned: true,
      alreadyClaimed: true,
    });
    expect(dup.ok).toBe(false);
  });
});
