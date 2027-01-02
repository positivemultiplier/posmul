import {
  evaluateServerHeatTierClaim,
  hydrateClaimedServerHeatTiers,
} from "../cheonha-server-heat-reward-policy";

describe("cheonha-server-heat-reward-policy (MOD-32)", () => {
  it("hydrates valid claimed tiers and strips duplicates or out-of-range values", () => {
    expect(hydrateClaimedServerHeatTiers([2, 1, 2, 99, "bad"])).toEqual([1, 2]);
    expect(hydrateClaimedServerHeatTiers(null)).toEqual([]);
  });

  it("blocks unreached tiers, grants rewards on reached tiers, and prevents duplicate claims", () => {
    const blocked = evaluateServerHeatTierClaim({
      claimedTiers: [],
      tier: 2,
      heatScore: 25_000_000,
    });
    expect(blocked.ok).toBe(false);

    const granted = evaluateServerHeatTierClaim({
      claimedTiers: [],
      tier: 1,
      heatScore: 25_000_000,
    });
    expect(granted.ok).toBe(true);
    if (!granted.ok) return;
    expect(granted.goldReward).toBe(150);
    expect(granted.tacticPointsReward).toBe(300);
    expect(granted.meritReward).toBe(100);
    expect(granted.nextClaimedTiers).toEqual([1]);

    const dup = evaluateServerHeatTierClaim({
      claimedTiers: granted.nextClaimedTiers,
      tier: 1,
      heatScore: 25_000_000,
    });
    expect(dup.ok).toBe(false);
  });
});
