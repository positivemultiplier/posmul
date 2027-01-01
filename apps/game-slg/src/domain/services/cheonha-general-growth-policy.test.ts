import {
  evaluateGeneralBreakthrough,
  evaluateInitiativeOrderChance,
  findHistoricalBondsForGeneral,
  getBreakthroughCost,
} from "./cheonha-general-growth-policy";

describe("MOD-16 cheonha-general-growth-policy", () => {
  it("calculates progressive breakthrough costs from 0 to 5 red stars and stops at 5", () => {
    expect(getBreakthroughCost(0)).toEqual({ targetStars: 1, goldCost: 1500, tacticPointsCost: 200 });
    expect(getBreakthroughCost(4)).toEqual({ targetStars: 5, goldCost: 8500, tacticPointsCost: 1000 });
    expect(getBreakthroughCost(5)).toBeNull();
  });

  it("validates gold and tactic points and returns +10 free stats and +-2% combat bonuses per red star", () => {
    const failGold = evaluateGeneralBreakthrough({
      currentStars: 0,
      level: 25,
      isAwakened: true,
      goldBalance: 500,
      tacticPointsBalance: 500,
    });
    expect(failGold.ok).toBe(false);

    const ok = evaluateGeneralBreakthrough({
      currentStars: 2,
      level: 25,
      isAwakened: true,
      goldBalance: 5000,
      tacticPointsBalance: 800,
    });
    expect(ok.ok).toBe(true);
    expect(ok.nextStars).toBe(3);
    expect(ok.extraFreeStatPoints).toBe(30);
    expect(ok.damageDealtBonusPct).toBe(6);
    expect(ok.damageTakenReductionPct).toBe(6);
  });

  it("matches official historical bonds and detects unlocked vs missing members", () => {
    const bondsFull = findHistoricalBondsForGeneral("관우", ["유비", "관우", "장비"]);
    const taoyuan = bondsFull.find((b) => b.bond.id === "BOND_TAOYUAN");
    expect(taoyuan?.isUnlocked).toBe(true);
    expect(taoyuan?.missingMembers).toEqual([]);

    const bondsPartial = findHistoricalBondsForGeneral("관우", ["유비", "관우"]);
    const taoyuanPartial = bondsPartial.find((b) => b.bond.id === "BOND_TAOYUAN");
    expect(taoyuanPartial?.isUnlocked).toBe(false);
    expect(taoyuanPartial?.missingMembers).toEqual(["장비"]);
  });

  it("enforces guaranteed first move when initiative difference exceeds 70", () => {
    expect(evaluateInitiativeOrderChance(180, 100).guaranteedFirst).toBe(true);
    expect(evaluateInitiativeOrderChance(140, 100).guaranteedFirst).toBe(false);
  });
});
