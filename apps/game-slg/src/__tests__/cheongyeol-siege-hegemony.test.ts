import {
  evaluateSeasonHegemonyOutcome,
  evaluateTwoPhaseSiegeWave,
  OFFICIAL_S1_CITY_REWARDS,
  OFFICIAL_SIEGE_RULES,
} from "@/domain/services/cheongyeol-siege-hegemony";

describe("cheongyeol-siege-hegemony (Official S1 15 Cities, 2-Phase Siege & Hegemony Settlement SSOT)", () => {
  test("contains all 15 official S1 city/gate reward tiers including Luoyang Lv.20 (+240 score, +30 quota)", () => {
    expect(OFFICIAL_S1_CITY_REWARDS).toHaveLength(15);
    const luoyang = OFFICIAL_S1_CITY_REWARDS.find((c) => c.id === "s1-luoyang-20")!;
    expect(luoyang.level).toBe(20);
    expect(luoyang.hegemonyScore).toBe(240);
    expect(luoyang.hegemonyQuota).toBe(30);
    expect(luoyang.allianceMemberCapBonus).toBe(20);
    expect(luoyang.firstCaptureCopper).toBe(100_000);
    expect(OFFICIAL_SIEGE_RULES.maxActiveSiegeCampsPerAlliance).toBe(2);
    expect(OFFICIAL_SIEGE_RULES.minScheduledSiegeCountdownMinutes).toBe(60);
  });

  test("enforces 2-phase siege (MAIN_FORCE clears garrison -> DEMOLITION + Engineer destroys durability)", () => {
    const phase1 = evaluateTwoPhaseSiegeWave({
      remainingGarrison: 5000,
      remainingDurability: 10000,
      squadRole: "DEMOLITION",
      baseSiegeDamage: 200,
    });
    expect(phase1.phase).toBe("CLEAR_GARRISON");
    expect(phase1.activeRole).toBe("MAIN_FORCE");
    expect(phase1.effectiveDurabilityDamage).toBe(0);

    const phase2 = evaluateTwoPhaseSiegeWave({
      remainingGarrison: 0,
      remainingDurability: 10000,
      squadRole: "DEMOLITION",
      baseSiegeDamage: 200,
      isEngineerProfession: true,
      hasBatteringRamOrCatapult: true,
    });
    expect(phase2.phase).toBe("DESTROY_DURABILITY");
    expect(phase2.activeRole).toBe("DEMOLITION");
    expect(phase2.effectiveDurabilityDamage).toBe(Math.round(200 * 1.25 * 1.45));
  });

  test("evaluates Hegemony vs Chulok settlement rewards accurately", () => {
    const hegemony = evaluateSeasonHegemonyOutcome({
      allianceServerRank: 1,
      capturedCapitalQuota: 30,
      playerRankInAlliance: 25,
    });
    expect(hegemony.tier).toBe("HEGEMONY");
    expect(hegemony.freePackPulls).toBe(10);
    expect(hegemony.fameReward).toBe(1000);
    expect(hegemony.goldReward).toBe(1000);
    expect(hegemony.unlocksHegemonySpecialShop).toBe(true);

    const chulok = evaluateSeasonHegemonyOutcome({
      allianceServerRank: 5,
      capturedCapitalQuota: 0,
      playerRankInAlliance: 10,
    });
    expect(chulok.tier).toBe("CHULOK");
    expect(chulok.freePackPulls).toBe(5);
    expect(chulok.fameReward).toBe(500);
    expect(chulok.goldReward).toBe(500);
  });
});
