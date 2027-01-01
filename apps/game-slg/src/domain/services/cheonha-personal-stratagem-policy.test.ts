import {
  computePersonalStratagemCharges,
  DEFAULT_PERSONAL_STRATAGEM_CHARGES,
  evaluatePersonalStratagemUse,
} from "./cheonha-personal-stratagem-policy";

describe("cheonha-personal-stratagem-policy (MOD-12)", () => {
  it("resets charges on a new day key and preserves clamped counts on the same day", () => {
    const fresh = computePersonalStratagemCharges({
      stored: {
        dayKey: "2027-01-01",
        charges: { SPY: 0, CHARGE: 0, RAPID_RECRUIT: 0, HARVEST: 0, REINFORCE: 0 },
      },
      todayKey: "2027-01-02",
    });
    expect(fresh).toEqual(DEFAULT_PERSONAL_STRATAGEM_CHARGES);

    const sameDay = computePersonalStratagemCharges({
      stored: {
        dayKey: "2027-01-02",
        charges: { SPY: 1, CHARGE: 0, RAPID_RECRUIT: 2, HARVEST: 1, REINFORCE: 99 },
      },
      todayKey: "2027-01-02",
    });
    expect(sameDay).toEqual({
      SPY: 1,
      CHARGE: 0,
      RAPID_RECRUIT: 2,
      HARVEST: 1,
      REINFORCE: 2,
    });
  });

  it("applies profession bonuses for HARVEST, RAPID_RECRUIT, REINFORCE, and CHARGE", () => {
    const harvest = evaluatePersonalStratagemUse({
      stratagemId: "HARVEST",
      professionId: "LOGISTICS",
      currentCharges: DEFAULT_PERSONAL_STRATAGEM_CHARGES,
    });
    expect(harvest.ok).toBe(true);
    if (harvest.ok) {
      expect(harvest.resourceEachGain).toBe(1500);
      expect(harvest.nextCharges.HARVEST).toBe(1);
    }

    const recruit = evaluatePersonalStratagemUse({
      stratagemId: "RAPID_RECRUIT",
      professionId: "VANGUARD",
      currentCharges: DEFAULT_PERSONAL_STRATAGEM_CHARGES,
    });
    expect(recruit.ok).toBe(true);
    if (recruit.ok) {
      expect(recruit.reserveTroopsGain).toBe(1875);
      expect(recruit.nextCharges.RAPID_RECRUIT).toBe(1);
    }

    const reinforce = evaluatePersonalStratagemUse({
      stratagemId: "REINFORCE",
      professionId: "HEALER",
      currentCharges: DEFAULT_PERSONAL_STRATAGEM_CHARGES,
    });
    expect(reinforce.ok).toBe(true);
    if (reinforce.ok) {
      expect(reinforce.primarySquadTroopsGain).toBe(650);
    }

    const charge = evaluatePersonalStratagemUse({
      stratagemId: "CHARGE",
      professionId: "RANGER",
      currentCharges: DEFAULT_PERSONAL_STRATAGEM_CHARGES,
    });
    expect(charge.ok).toBe(true);
    if (charge.ok) {
      expect(charge.activateChargeBoost).toBe(true);
      expect(charge.note).toContain("+55%");
    }
  });

  it("rejects when daily charges are exhausted", () => {
    const res = evaluatePersonalStratagemUse({
      stratagemId: "SPY",
      professionId: null,
      currentCharges: { ...DEFAULT_PERSONAL_STRATAGEM_CHARGES, SPY: 0 },
    });
    expect(res.ok).toBe(false);
  });
});
