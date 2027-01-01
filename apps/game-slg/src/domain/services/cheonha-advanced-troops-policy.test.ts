import {
  evaluateSquadAdvancedTroopPromotion,
  evaluateSquadTroopMasteryEquip,
  getAllowedMasteriesForAdvancedTroop,
  hydrateAdvancedTroopsBySquad,
} from "./cheonha-advanced-troops-policy";

describe("MOD-20 cheonha-advanced-troops-policy", () => {
  it("validates Lv.35 and 50,000 copper for advanced troop promotion and blocks mismatched troops", () => {
    const mismatch = evaluateSquadAdvancedTroopPromotion({
      baseTroop: "CAVALRY",
      advancedTroopId: "LONG_SPEAR",
      maxGeneralLevel: 40,
      goldBalance: 100_000,
      existing: null,
    });
    expect(mismatch.ok).toBe(false);

    const lowLevel = evaluateSquadAdvancedTroopPromotion({
      baseTroop: "SPEAR",
      advancedTroopId: "LONG_SPEAR",
      maxGeneralLevel: 30,
      goldBalance: 100_000,
      existing: null,
    });
    expect(lowLevel.ok).toBe(false);

    const ok = evaluateSquadAdvancedTroopPromotion({
      baseTroop: "SPEAR",
      advancedTroopId: "LONG_SPEAR",
      maxGeneralLevel: 35,
      goldBalance: 50_000,
      existing: null,
    });
    expect(ok.ok).toBe(true);
    if (!ok.ok) return;
    expect(ok.spec.name).toBe("장창병");
    expect(ok.goldCost).toBe(50_000);
  });

  it("validates Lv.40 and 30,000 copper for exclusive and common troop masteries", () => {
    const allowed = getAllowedMasteriesForAdvancedTroop("LONG_SPEAR");
    expect(allowed).toContain("타오르는 투지");
    expect(allowed).toContain("창벽");

    const ok = evaluateSquadTroopMasteryEquip({
      existing: { advancedTroopId: "LONG_SPEAR", masteryName: null, promotedAtMs: 1000 },
      masteryName: "타오르는 투지",
      maxGeneralLevel: 40,
      goldBalance: 30_000,
    });
    expect(ok.ok).toBe(true);

    const hydrated = hydrateAdvancedTroopsBySquad({
      "sq-1": { advancedTroopId: "LONG_SPEAR", masteryName: "타오르는 투지", promotedAtMs: 1234 },
      "sq-bad": { advancedTroopId: "INVALID", masteryName: null, promotedAtMs: 0 },
    });
    expect(hydrated["sq-1"]?.advancedTroopId).toBe("LONG_SPEAR");
    expect(hydrated["sq-bad"]).toBeUndefined();
  });
});
