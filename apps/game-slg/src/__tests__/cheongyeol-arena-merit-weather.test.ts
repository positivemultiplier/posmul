import {
  evaluateWeatherAndTerrainModifiers,
  OFFICIAL_MERIT_SHOP_ITEMS,
  purchaseMeritShopItem,
  simulateYanwuBo3Match,
} from "@/domain/services/cheongyeol-arena-merit-weather";

describe("cheongyeol-arena-merit-weather (Sprint 18: 연무대회·공적상점·날씨/지형)", () => {
  it("폭우·산악 지형 기병 돌격 감소 및 수비군 보너스 정확 계산", () => {
    const res = evaluateWeatherAndTerrainModifiers({
      weather: "RAIN",
      terrain: "MOUNTAIN",
      attackerTroop: "CAVALRY",
    });
    expect(res.attackerMult).toBeCloseTo(0.9, 2);
    expect(res.defenderMult).toBeCloseTo(1.12, 2);
  });

  it("공적 상점 교환 및 주간 한도 차단 검증", () => {
    expect(OFFICIAL_MERIT_SHOP_ITEMS).toHaveLength(8);
    const ok = purchaseMeritShopItem({ itemId: "MERIT_HORSE_TOKEN", currentMerit: 1500, purchasedSoFar: 0 });
    expect(ok.ok).toBe(true);
    if (ok.ok) expect(ok.meritLeft).toBe(500);

    const limitErr = purchaseMeritShopItem({ itemId: "MERIT_HORSE_TOKEN", currentMerit: 5000, purchasedSoFar: 4 });
    expect(limitErr.ok).toBe(false);
  });

  it("연무대회 3전 2선승 상성(+15%) 판정 및 전공·황금 보상 검증", () => {
    const match = simulateYanwuBo3Match({
      playerDecks: [
        { name: "1군", power: 15000, troop: "SPEAR" },
        { name: "2군", power: 15000, troop: "SHIELD" },
        { name: "3군", power: 15000, troop: "ARCHER" },
      ],
      enemyDecks: [
        { name: "적1", power: 16000, troop: "CAVALRY" }, // 창병 상성 우세 15000*1.15=17250 승
        { name: "적2", power: 16000, troop: "ARCHER" }, // 방패 상성 우세 승
        { name: "적3", power: 16000, troop: "SPEAR" }, // 궁병 상성 우세 승
      ],
      currentRankPoints: 1280,
    });
    expect(match.wonMatch).toBe(true);
    expect(match.playerWins).toBe(3);
    expect(match.rewardMerit).toBe(450);
    expect(match.rankTier).toBe("황금");
  });
});
