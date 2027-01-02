import {
  createDefaultScenarioStratagemsState,
  evaluateScenarioAllianceStratagemUse,
  evaluateScenarioPersonalAbilityUse,
} from "../cheonha-scenario-stratagems-policy";

describe("cheonha-scenario-stratagems-policy (MOD-34)", () => {
  it("activates scenario alliance stratagem, enforces cooldown, and grants field recruit reserve troops", () => {
    const state = createDefaultScenarioStratagemsState("2027-01-02");
    const ok = evaluateScenarioAllianceStratagemUse({
      state,
      stratagemId: "FIELD_RECRUIT",
      hasAlliance: true,
      currentMerit: 500,
      nowMs: 1_000_000,
    });
    expect(ok.ok).toBe(true);
    if (!ok.ok) return;
    expect(ok.meritCost).toBe(200);
    expect(ok.reserveTroopsGain).toBe(1200);
    expect(ok.nextState.activeAllianceStratagemId).toBe("FIELD_RECRUIT");

    const cooled = evaluateScenarioAllianceStratagemUse({
      state: ok.nextState,
      stratagemId: "FORCE_MARCH",
      hasAlliance: true,
      currentMerit: 500,
      nowMs: 1_060_000,
    });
    expect(cooled.ok).toBe(false);
  });

  it("uses scenario personal abilities and decrements daily charges", () => {
    const state = createDefaultScenarioStratagemsState("2027-01-02");
    const enlighten = evaluateScenarioPersonalAbilityUse({
      state,
      abilityId: "ENLIGHTEN",
      todayKey: "2027-01-02",
    });
    expect(enlighten.ok).toBe(true);
    if (!enlighten.ok) return;
    expect(enlighten.tacticPointsGain).toBe(400);
    expect(enlighten.nextState.abilityCharges.ENLIGHTEN).toBe(1);
  });
});
