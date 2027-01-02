import {
  computeAuthoritativeServerHeatScore,
  evaluateServerHeatTierClaim,
  hydrateClaimedServerHeatTiers,
} from "../cheonha-server-heat-reward-policy";

describe("cheonha-server-heat-reward-policy (MOD-32 + QA-01)", () => {
  it("hydrates valid claimed tiers and strips duplicates or out-of-range values", () => {
    expect(hydrateClaimedServerHeatTiers([2, 1, 2, 99, "bad"])).toEqual([1, 2]);
    expect(hydrateClaimedServerHeatTiers(null)).toEqual([]);
  });

  it("computes deterministic authoritative server heat score from DB world metrics", () => {
    const base = computeAuthoritativeServerHeatScore({
      occupiedTileCount: 0,
      capturedCityCount: 0,
      battleReportCount: 0,
      totalMerit: 0,
      capturedKeypointCount: 0,
      destroyedStructureCount: 0,
      revivedCityCount: 0,
    });
    expect(base).toBe(20_000_000);

    const active = computeAuthoritativeServerHeatScore({
      occupiedTileCount: 25,
      capturedCityCount: 2,
      battleReportCount: 10,
      totalMerit: 1000,
      capturedKeypointCount: 2,
      destroyedStructureCount: 3,
      revivedCityCount: 1,
    });
    expect(active).toBeGreaterThan(40_000_000);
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
