import {
  createDefaultForgeAndStableState,
  evaluateBuyForgeMaterialBundle,
  FORGE_MATERIAL_BUNDLE_GOLD_COST,
  hydrateForgeAndStableState,
} from "./cheonha-forge-and-stable-policy";

describe("cheonha-forge-and-stable-policy (MOD-15)", () => {
  it("hydrates default forge and stable state safely when raw is null or partial", () => {
    const def = hydrateForgeAndStableState(null);
    expect(def.gearList).toHaveLength(2);
    expect(def.ironSand).toBe(12);
    expect(def.polishStone).toBe(10);
    expect(def.horseTokens).toBe(6);

    const partial = hydrateForgeAndStableState({ ironSand: 3, masterLevel: 99 });
    expect(partial.ironSand).toBe(3);
    expect(partial.masterLevel).toBe(10);
    expect(partial.gearList).toHaveLength(2);
  });

  it("evaluates material bundle purchase and enforces gold cost", () => {
    const base = createDefaultForgeAndStableState();
    const fail = evaluateBuyForgeMaterialBundle({
      bundle: "IRON_SAND",
      currentGold: 100,
      state: base,
    });
    expect(fail.ok).toBe(false);

    const ok = evaluateBuyForgeMaterialBundle({
      bundle: "HORSE_TOKEN",
      currentGold: FORGE_MATERIAL_BUNDLE_GOLD_COST,
      state: base,
    });
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.nextState.horseTokens).toBe(base.horseTokens + 3);
      expect(ok.goldCost).toBe(300);
    }
  });
});
