import {
  evaluateNewbieProtection,
  evaluateTileStaminaAndXp,
  getProfessionById,
  getStratagemById,
  PERSONAL_STRATAGEMS,
  SLG_PROFESSIONS,
} from "@/domain/services/pioneering-rules";

describe("pioneering-rules (Cheonha benchmark domain SSOT)", () => {
  test("evaluates 4-tier stamina & XP scaling with zero stamina for overwhelming road clearing", () => {
    const overwhelming = evaluateTileStaminaAndXp(3000, 1000);
    expect(overwhelming.tier).toBe("OVERWHELMING");
    expect(overwhelming.staminaCost).toBe(0);
    expect(overwhelming.xpRate).toBe(0);

    const advantage = evaluateTileStaminaAndXp(1500, 1000);
    expect(advantage.tier).toBe("ADVANTAGE");
    expect(advantage.staminaCost).toBe(20);
    expect(advantage.xpRate).toBe(0.8);

    const even = evaluateTileStaminaAndXp(1000, 1000);
    expect(even.tier).toBe("EVEN");
    expect(even.staminaCost).toBe(20);
    expect(even.xpRate).toBe(1.0);

    const underdog = evaluateTileStaminaAndXp(500, 1000);
    expect(underdog.tier).toBe("UNDERDOG");
    expect(underdog.staminaCost).toBe(20);
    expect(underdog.xpRate).toBe(0.7);
  });

  test("evaluates 72h compressed newbie protection active within 6 hours and expired after", () => {
    const active = evaluateNewbieProtection(2.5);
    expect(active.isActive).toBe(true);
    expect(active.captureDurationMultiplier).toBe(0.35);
    expect(active.heavyLossRefundRate).toBe(0.5);
    expect(active.freeGeneralSwap).toBe(true);

    const expired = evaluateNewbieProtection(7);
    expect(expired.isActive).toBe(false);
    expect(expired.captureDurationMultiplier).toBe(1.0);
    expect(expired.heavyLossRefundRate).toBe(0);
  });

  test("provides all 6 Cheonha professions and 5 personal stratagems", () => {
    expect(SLG_PROFESSIONS).toHaveLength(6);
    expect(getProfessionById("RANGER")?.marchSpeedMultiplier).toBe(1.2);
    expect(getProfessionById("HEALER")?.casualtyReductionPct).toBe(20);

    expect(PERSONAL_STRATAGEMS).toHaveLength(5);
    expect(getStratagemById("SPY").maxDailyCharges).toBe(3);
    expect(getStratagemById("HARVEST").name).toBe("풍작");
  });
});
