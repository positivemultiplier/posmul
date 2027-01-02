import { ZERO_ALLOCATED_STATS } from "../cheongyeol-combat-depth";
import {
  evaluateGeneralStatAllocationSave,
  hydrateGeneralStatAllocByPg,
} from "../cheonha-stat-allocation-policy";

describe("cheonha-stat-allocation-policy (MOD-23)", () => {
  it("calculates point budget from level + stars (10pt per 10 levels + 10pt per star) and saves cleanly", () => {
    // Lv.30 (30pt) + 2홍성 (20pt) = 50pt
    const res = evaluateGeneralStatAllocationSave({
      map: {},
      playerGeneralId: "pg-guanyu",
      generalLevel: 30,
      generalStars: 2,
      allocation: { FORCE: 35, INTELLIGENCE: 0, COMMAND: 5, INITIATIVE: 10 },
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.maxPoints).toBe(50);
    expect(res.usedPoints).toBe(50);
    expect(res.remainingPoints).toBe(0);
    expect(res.bonus.initiativeSpeedBonus).toBe(10);
    expect(res.nextMap["pg-guanyu"]).toEqual({
      FORCE: 35,
      INTELLIGENCE: 0,
      COMMAND: 5,
      INITIATIVE: 10,
    });
  });

  it("rejects over-budget or negative allocations and allows free reset to zero", () => {
    const over = evaluateGeneralStatAllocationSave({
      map: {},
      playerGeneralId: "pg-1",
      generalLevel: 20,
      generalStars: 0,
      allocation: { FORCE: 25, INTELLIGENCE: 0, COMMAND: 0, INITIATIVE: 0 },
    });
    expect(over.ok).toBe(false);

    const neg = evaluateGeneralStatAllocationSave({
      map: {},
      playerGeneralId: "pg-1",
      generalLevel: 20,
      generalStars: 0,
      allocation: { FORCE: -5, INTELLIGENCE: 0, COMMAND: 0, INITIATIVE: 0 },
    });
    expect(neg.ok).toBe(false);

    const hydrated = hydrateGeneralStatAllocByPg({
      "pg-1": { FORCE: 10, INTELLIGENCE: 5, COMMAND: 0, INITIATIVE: 5 },
    });
    const reset = evaluateGeneralStatAllocationSave({
      map: hydrated,
      playerGeneralId: "pg-1",
      generalLevel: 20,
      generalStars: 0,
      allocation: ZERO_ALLOCATED_STATS,
    });
    expect(reset.ok).toBe(true);
    if (!reset.ok) return;
    expect(reset.usedPoints).toBe(0);
    expect(reset.remainingPoints).toBe(20);
  });
});
