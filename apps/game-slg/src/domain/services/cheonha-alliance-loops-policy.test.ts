import {
  evaluateAllianceExpeditionAction,
  evaluateNationFoundingAction,
  evaluateRebelPurgeAction,
  evaluateSupplyTransportAction,
  evaluateSwornBrotherhoodUpdate,
} from "./cheonha-alliance-loops-policy";

describe("cheonha-alliance-loops-policy (MOD-14)", () => {
  it("evaluates supply transport with office cooldown discount and warehouse bonus", () => {
    const now = 1_700_000_000_000;
    const ok = evaluateSupplyTransportAction({
      hasAlliance: true,
      hasOfficeBuilding: true,
      hasWarehouseBuilding: true,
      lastSupplyAtMs: null,
      nowMs: now,
    });
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.resourceEachGain).toBe(840);
      expect(ok.meritGain).toBe(80);
    }

    const onCd = evaluateSupplyTransportAction({
      hasAlliance: true,
      hasOfficeBuilding: true,
      hasWarehouseBuilding: false,
      lastSupplyAtMs: now - 60_000,
      nowMs: now,
    });
    expect(onCd.ok).toBe(false);
  });

  it("evaluates daily rebel purge auction dividend and 48h expedition", () => {
    const purge = evaluateRebelPurgeAction({
      hasAlliance: true,
      hasCampBarracks: true,
      memberCount: 25,
      lastRebelPurgeDayKey: "2027-01-01",
      todayKey: "2027-01-02",
    });
    expect(purge.ok).toBe(true);
    if (purge.ok) {
      expect(purge.goldDividend).toBeGreaterThanOrEqual(300);
      expect(purge.meritGain).toBe(172);
    }

    const exp = evaluateAllianceExpeditionAction({
      hasAlliance: true,
      lastExpeditionAtMs: null,
      nowMs: 1_700_000_000_000,
    });
    expect(exp.ok).toBe(true);
    if (exp.ok) {
      expect(exp.goldGain).toBe(900);
      expect(exp.meritGain).toBe(180);
    }
  });

  it("evaluates 5-member sworn brotherhood upgrade and nation founding", () => {
    const sworn = evaluateSwornBrotherhoodUpdate({
      hasAlliance: true,
      currentLevel: 1,
      targetLevel: 2,
      swornName: "도원결의",
      delegatedSquadIds: ["sq-1", "sq-2", "sq-3"],
      currentGold: 1000,
    });
    expect(sworn.ok).toBe(true);
    if (sworn.ok) {
      expect(sworn.goldCost).toBe(800);
      expect(sworn.cleanSquadIds).toHaveLength(2);
    }

    const nationBlocked = evaluateNationFoundingAction({
      hasAlliance: true,
      ownsCapitalTierCity: false,
      alreadyFounded: false,
      nationTitle: "촉한",
    });
    expect(nationBlocked.ok).toBe(false);

    const nationOk = evaluateNationFoundingAction({
      hasAlliance: true,
      ownsCapitalTierCity: true,
      alreadyFounded: false,
      nationTitle: "촉한",
    });
    expect(nationOk.ok).toBe(true);
  });
});
