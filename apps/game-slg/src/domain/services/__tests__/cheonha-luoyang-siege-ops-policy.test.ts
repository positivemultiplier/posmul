import {
  createInitialLuoyangSiegeOpsState,
  evaluateLuoyangSiegeOpsSave,
  hydrateLuoyangSiegeOpsState,
} from "../cheonha-luoyang-siege-ops-policy";

describe("cheonha-luoyang-siege-ops-policy (MOD-25)", () => {
  it("hydrates default 4-gate Luoyang siege state and caps battle log to 10 lines", () => {
    const initial = createInitialLuoyangSiegeOpsState();
    expect(initial.gates.length).toBe(4);
    expect(initial.allianceCamps.length).toBe(2);

    const longLogs = Array.from({ length: 15 }, (_, i) => `[T${i}] log`);
    const hydrated = hydrateLuoyangSiegeOpsState({
      ...initial,
      tick: 24,
      battleLog: longLogs,
    });
    expect(hydrated.tick).toBe(24);
    expect(hydrated.battleLog.length).toBe(10);
  });

  it("validates iron cost deduction and blocks insufficient iron", () => {
    const initial = createInitialLuoyangSiegeOpsState();
    const blocked = evaluateLuoyangSiegeOpsSave({
      nextState: initial,
      currentIron: 500,
      ironCost: 1200,
    });
    expect(blocked.ok).toBe(false);

    const ok = evaluateLuoyangSiegeOpsSave({
      nextState: { ...initial, tick: 15 },
      currentIron: 5000,
      ironCost: 1200,
    });
    expect(ok.ok).toBe(true);
    if (!ok.ok) return;
    expect(ok.nextIron).toBe(3800);
    expect(ok.sanitizedState.tick).toBe(15);
  });
});
