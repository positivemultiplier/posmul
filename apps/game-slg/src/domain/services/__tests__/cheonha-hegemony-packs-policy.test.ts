import {
  createInitialHegemonyPackState,
  evaluateHegemonyPackRoll,
  hydrateHegemonyPackState,
  resolveHegemonyPullCost,
} from "../cheonha-hegemony-packs-policy";
import {
  OFFICIAL_FIVE_PULL_GOLD_COST,
  OFFICIAL_HALF_PRICE_GOLD_COST,
  OFFICIAL_SINGLE_GOLD_COST,
} from "../cheongyeol-gacha-packs";

describe("cheonha-hegemony-packs-policy (MOD-21)", () => {
  const fixedNow = Date.parse("2027-01-02T03:00:00Z"); // KST 2027-01-02 12:00

  it("resolves daily single-pull cost progression: 0 -> 195 -> 390 and resets next KST day", () => {
    const s0 = createInitialHegemonyPackState(fixedNow);
    expect(resolveHegemonyPullCost(s0, 1)).toMatchObject({
      goldCost: 0,
      tier: "DAILY_FREE",
    });

    const r1 = evaluateHegemonyPackRoll({
      state: s0,
      playerId: "p-1",
      packId: "PACK_1_YELLOW_TURBAN",
      rollCount: 1,
      goldBalance: 0,
      nowMs: fixedNow,
    });
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;
    expect(r1.goldCost).toBe(0);
    expect(r1.nextState.dailyFreeUsed).toBe(true);
    expect(r1.nextState.dailyHalfUsed).toBe(false);

    expect(resolveHegemonyPullCost(r1.nextState, 1)).toMatchObject({
      goldCost: OFFICIAL_HALF_PRICE_GOLD_COST,
      tier: "DAILY_HALF",
    });

    const r2 = evaluateHegemonyPackRoll({
      state: r1.nextState,
      playerId: "p-1",
      packId: "PACK_1_YELLOW_TURBAN",
      rollCount: 1,
      goldBalance: 500,
      nowMs: fixedNow,
    });
    expect(r2.ok).toBe(true);
    if (!r2.ok) return;
    expect(r2.goldCost).toBe(OFFICIAL_HALF_PRICE_GOLD_COST);
    expect(resolveHegemonyPullCost(r2.nextState, 1)).toMatchObject({
      goldCost: OFFICIAL_SINGLE_GOLD_COST,
      tier: "SINGLE",
    });

    // Next KST day resets daily free & half-price flags while preserving pity/totals
    const nextDayMs = fixedNow + 24 * 60 * 60 * 1000;
    const hydratedNextDay = hydrateHegemonyPackState(r2.nextState, nextDayMs);
    expect(hydratedNextDay.dailyFreeUsed).toBe(false);
    expect(hydratedNextDay.dailyHalfUsed).toBe(false);
    expect(hydratedNextDay.totalRolls).toBe(2);
  });

  it("blocks 5-pull when gold is insufficient and guarantees 5-star at 20th pity roll", () => {
    const base = createInitialHegemonyPackState(fixedNow);
    const blocked = evaluateHegemonyPackRoll({
      state: base,
      playerId: "p-2",
      packId: "PACK_2_WARLORDS",
      rollCount: 5,
      goldBalance: OFFICIAL_FIVE_PULL_GOLD_COST - 1,
      nowMs: fixedNow,
    });
    expect(blocked.ok).toBe(false);

    const nearPity = { ...base, pityCounter: 19, dailyFreeUsed: true, dailyHalfUsed: true };
    const hit = evaluateHegemonyPackRoll({
      state: nearPity,
      playerId: "p-2",
      packId: "PACK_2_WARLORDS",
      rollCount: 1,
      goldBalance: 1000,
      excludedGeneral: "조조",
      excludedTactic: "허점공략",
      nowMs: fixedNow,
    });
    expect(hit.ok).toBe(true);
    if (!hit.ok) return;
    expect(hit.outcomes[0]?.rarity).toBe(5);
    expect(hit.outcomes[0]?.wasPityTriggered).toBe(true);
    expect(hit.outcomes[0]?.pulledName).not.toBe("조조");
    expect(hit.outcomes[0]?.pulledName).not.toBe("허점공략");
    expect(hit.nextState.pityCounter).toBe(0);
    expect(hit.nextState.totalFiveStars).toBe(1);
    expect(hit.tacticPointsReward).toBe(120);
  });
});
