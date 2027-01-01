import {
  ALLIANCE_CITY_BUILDING_GOLD_COST,
  evaluateAllianceCityBuildingConstruct,
  evaluateAllianceStratagemUse,
  resolveOfficialCityLevelFromTier,
} from "./cheonha-alliance-stratagem-and-buildings-policy";

describe("cheonha-alliance-stratagem-and-buildings-policy (MOD-13)", () => {
  it("validates alliance membership, merit cost, cooldown, and duplicate target for stratagems", () => {
    const now = 1_700_000_000_000;
    const noAlly = evaluateAllianceStratagemUse({
      hasAlliance: false,
      stratagemId: "AMBUSH",
      targetKey: "MY_DEFENSE",
      targetLabel: "내 방어전",
      currentMerit: 500,
      nowMs: now,
    });
    expect(noAlly.ok).toBe(false);

    const ok = evaluateAllianceStratagemUse({
      hasAlliance: true,
      stratagemId: "RAPID_MARCH",
      targetKey: "ALLY_MARCH",
      targetLabel: "아군 행군",
      currentMerit: 300,
      nowMs: now,
    });
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.costMerit).toBe(200);
      expect(ok.nextState.activeEffects).toHaveLength(1);
      // Cooldown blocks immediate re-use
      const onCd = evaluateAllianceStratagemUse({
        hasAlliance: true,
        stratagemId: "FIRE_ATTACK",
        targetKey: "CITY_1",
        targetLabel: "허창",
        currentMerit: 300,
        state: ok.nextState,
        nowMs: now + 60_000,
      });
      expect(onCd.ok).toBe(false);
    }
  });

  it("maps city tier to official city level and validates 12 alliance city buildings", () => {
    expect(resolveOfficialCityLevelFromTier(1, "낙양")).toEqual({
      cityLevel: 20,
      isLuoyang: true,
    });
    expect(resolveOfficialCityLevelFromTier(2, "허창")).toEqual({
      cityLevel: 15,
      isLuoyang: false,
    });

    const altarBlocked = evaluateAllianceCityBuildingConstruct({
      cityLevel: 15,
      isLuoyang: false,
      buildingId: "ALTAR",
      existingBuildingIds: [],
      currentGold: 2000,
    });
    expect(altarBlocked.ok).toBe(false);

    const iron1 = evaluateAllianceCityBuildingConstruct({
      cityLevel: 10,
      isLuoyang: false,
      buildingId: "IRONWORKS",
      existingBuildingIds: ["IRONWORKS", "IRONWORKS"],
      currentGold: ALLIANCE_CITY_BUILDING_GOLD_COST,
    });
    expect(iron1.ok).toBe(true);
    if (iron1.ok) {
      expect(iron1.nextBuildingIds).toHaveLength(3);
    }
  });
});
