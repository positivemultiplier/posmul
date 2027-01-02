import {
  applySeason3DayOpsMutation,
  createDefaultSeason3DayOpsState,
  hydrateSeason3DayOpsState,
} from "../cheonha-season-3day-ops-policy";

describe("cheonha-season-3day-ops-policy (MOD-30)", () => {
  it("hydrates safely from invalid payload to default 3-day war state", () => {
    const state = hydrateSeason3DayOpsState(null);
    expect(state.logistics.supplyActive).toBe(true);
    expect(state.logistics.engineersDeployed).toBe(true);
    expect(state.coreSiegeState.currentDurability).toBeGreaterThan(0);
    expect(state.donationLedger.length).toBeGreaterThan(0);
  });

  it("persists logistics toggles, core city siege attacks, and reset deterministically", () => {
    const initial = createDefaultSeason3DayOpsState("2027-01-02T00:00:00.000Z");

    const toggled = applySeason3DayOpsMutation({
      state: initial,
      mutation: { kind: "TOGGLE_SUPPLY" },
      nowIso: "2027-01-02T01:00:00.000Z",
    });
    expect(toggled.ok).toBe(true);
    if (!toggled.ok) return;
    expect(toggled.nextState.logistics.supplyActive).toBe(false);

    const attacked = applySeason3DayOpsMutation({
      state: toggled.nextState,
      mutation: {
        kind: "EXECUTE_CORE_SIEGE",
        elapsedHours: 50,
        factionAttackBuffPct: 10,
        seasonNumber: 1,
        seasonCode: "S1",
        mvpVanguardName: "관우",
        mvpOfficerName: "제갈량",
      },
      nowIso: "2027-01-02T02:00:00.000Z",
    });
    expect(attacked.ok).toBe(true);
    if (!attacked.ok) return;
    expect(attacked.nextState.coreSiegeState.currentDurability).toBeLessThan(
      initial.coreSiegeState.currentDurability
    );

    const reset = applySeason3DayOpsMutation({
      state: attacked.nextState,
      mutation: { kind: "RESET_CORE_SIEGE" },
      nowIso: "2027-01-02T03:00:00.000Z",
    });
    expect(reset.ok).toBe(true);
    if (!reset.ok) return;
    expect(reset.nextState.coreSiegeState.currentDurability).toBe(
      initial.coreSiegeState.maxDurability
    );
  });
});
