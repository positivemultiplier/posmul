import {
  evaluateActivateStrategyCard,
  evaluateClaimRomanceEvent,
  hydrateDrillStrategyRomanceState,
} from "./cheonha-drill-strategy-romance-policy";

describe("MOD-19 cheonha-drill-strategy-romance-policy", () => {
  it("hydrates cleared chapters sorted and deduplicated", () => {
    const state = hydrateDrillStrategyRomanceState({
      clearedChapters: [3, 1, 3, 99, 2],
      activeStrategyCardId: "STRAT_FAST_PIONEER",
      claimedRomanceIds: ["ROM_1", "ROM_1"],
    });
    expect(state.clearedChapters).toEqual([1, 2, 3]);
    expect(state.claimedRomanceIds).toEqual(["ROM_1"]);
  });

  it("activates a strategy board card and enforces cooldown", () => {
    const now = 1_700_000_000_000;
    const base = hydrateDrillStrategyRomanceState(null);
    const act1 = evaluateActivateStrategyCard({
      state: base,
      cardId: "STRAT_GRAIN_LINE",
      nowMs: now,
    });
    expect(act1.ok).toBe(true);
    if (!act1.ok) return;
    expect(act1.nextState.activeStrategyCardId).toBe("STRAT_GRAIN_LINE");

    const act2 = evaluateActivateStrategyCard({
      state: act1.nextState,
      cardId: "STRAT_GRAIN_LINE",
      nowMs: now + 1000,
    });
    expect(act2.ok).toBe(false);
  });

  it("claims romance event reward once and blocks duplicate claim", () => {
    const base = hydrateDrillStrategyRomanceState(null);
    const first = evaluateClaimRomanceEvent({ state: base, eventId: "ROM_1" });
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(first.event.rewardGold).toBe(200);

    const dup = evaluateClaimRomanceEvent({ state: first.nextState, eventId: "ROM_1" });
    expect(dup.ok).toBe(false);
  });
});
