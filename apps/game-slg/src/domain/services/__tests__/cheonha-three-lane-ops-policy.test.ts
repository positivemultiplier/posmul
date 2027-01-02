import {
  applyThreeLaneOpsMutation,
  createDefaultThreeLaneOpsState,
  hydrateThreeLaneOpsState,
} from "../cheonha-three-lane-ops-policy";

describe("cheonha-three-lane-ops-policy (MOD-29)", () => {
  it("hydrates safely from invalid payload to default 3-lane state", () => {
    const state = hydrateThreeLaneOpsState(null);
    expect(state.buffCityStates.length).toBeGreaterThan(0);
    expect(state.deployments.length).toBeGreaterThan(0);
    expect(state.scoutedEnemyLanes).toEqual([]);
  });

  it("persists buff city capture, buff option selection, and enemy lane scout deterministically", () => {
    const initial = createDefaultThreeLaneOpsState("2027-01-02T00:00:00.000Z");
    const targetCityId = initial.buffCityStates[0]!.cityId;

    const captured = applyThreeLaneOpsMutation({
      state: initial,
      mutation: { kind: "CAPTURE_BUFF_CITY", cityId: targetCityId, newOwnerSide: "BLUE" },
      actorSide: "BLUE",
      nowIso: "2027-01-02T01:00:00.000Z",
    });
    expect(captured.ok).toBe(true);
    if (!captured.ok) return;
    expect(captured.nextState.cityOwners[targetCityId]).toBe("BLUE");

    const buffed = applyThreeLaneOpsMutation({
      state: captured.nextState,
      mutation: { kind: "SELECT_BUFF_OPTION", cityId: targetCityId, option: "ATTACK" },
      actorSide: "BLUE",
      nowIso: "2027-01-02T01:05:00.000Z",
    });
    expect(buffed.ok).toBe(true);
    if (!buffed.ok) return;
    expect(
      buffed.nextState.buffCityStates.find((b) => b.cityId === targetCityId)?.activeBuff
    ).toBe("ATTACK");

    const scouted = applyThreeLaneOpsMutation({
      state: buffed.nextState,
      mutation: { kind: "SCOUT_ENEMY_LANE", lane: "TOP" },
      actorSide: "BLUE",
      nowIso: "2027-01-02T01:10:00.000Z",
    });
    expect(scouted.ok).toBe(true);
    if (!scouted.ok) return;
    expect(scouted.nextState.scoutedEnemyLanes).toContain("TOP");
  });
});
