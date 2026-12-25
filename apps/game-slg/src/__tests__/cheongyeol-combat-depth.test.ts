import {
  calculateAvailableStatPoints,
  evaluateAllocatedStatsBonus,
  evaluateNightBattleProtection,
  evaluateSevereInjuryAndRestStacks,
} from "@/domain/services/cheongyeol-combat-depth";

describe("cheongyeol-combat-depth (Official Stat Allocation, Severe Injury/Rest Stacks & Night Protection)", () => {
  test("calculates +10pt per 10 levels and +10pt per promotion tier with stat combat bonuses", () => {
    expect(calculateAvailableStatPoints({ level: 30, promotionTier: 2 })).toBe(50);
    const bonus = evaluateAllocatedStatsBonus({
      FORCE: 20,
      INTELLIGENCE: 10,
      COMMAND: 10,
      INITIATIVE: 10,
    });
    expect(bonus.physicalDamageBonusPct).toBe(9);
    expect(bonus.strategyAndHealBonusPct).toBe(4.5);
    expect(bonus.damageTakenReductionPct).toBe(4.5);
    expect(bonus.initiativeSpeedBonus).toBe(10);
  });

  test("evaluates severe injury (5m / 1m newbie), Luoyang rest fatigue stacks (+3/injury, max 20), and Healer pills", () => {
    const newbie = evaluateSevereInjuryAndRestStacks({ isNewbiePeriod: true });
    expect(newbie.totalDurationMinutes).toBe(1);

    const pvpStacked = evaluateSevereInjuryAndRestStacks({
      isNewbiePeriod: false,
      isLuoyangSiegePhase: true,
      isPvpBattle: true,
      currentRestStacks: 6,
    });
    expect(pvpStacked.totalDurationMinutes).toBe(11);
    expect(pvpStacked.nextRestStacks).toBe(9);

    const firstAid = evaluateSevereInjuryAndRestStacks({
      isNewbiePeriod: false,
      isLuoyangSiegePhase: true,
      currentRestStacks: 6,
      usedFirstAidPill: true,
    });
    expect(firstAid.totalDurationMinutes).toBe(6);

    const jinchuang = evaluateSevereInjuryAndRestStacks({
      isNewbiePeriod: false,
      usedJinchuangPill: true,
    });
    expect(jinchuang.totalDurationMinutes).toBe(0);
  });

  test("enforces official Night Watch (01~02) and Deep Night (02~08) battle protection rules", () => {
    expect(evaluateNightBattleProtection(14).phase).toBe("DAYTIME");
    expect(evaluateNightBattleProtection(1).phase).toBe("NIGHT_WATCH");
    expect(evaluateNightBattleProtection(1).staminaMultiplier).toBe(1.5);

    const deep = evaluateNightBattleProtection(4);
    expect(deep.phase).toBe("DEEP_NIGHT");
    expect(deep.siegeAllowed).toBe(false);
    expect(deep.staminaMultiplier).toBe(2.0);
    expect(deep.defenderBonusPct).toBe(25);
  });
});
