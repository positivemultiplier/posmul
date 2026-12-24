import { SEASON1_ACTIVE_BOUNDS } from "../continent-pathfinder";
import {
  applyGateSiegeDamage,
  computeUnlockedZoneSummary,
  createInitialSeasonGateStates,
  getSeason1BorderPoints,
} from "../season-gate-unlock";

describe("P2: Season 1 256x256 Border & Gate/Bridge Siege Unlock", () => {
  it("generates a closed Season 1 256x256 boundary polyline matching active bounds", () => {
    const pts = getSeason1BorderPoints(8);
    expect(pts.length).toBe(33);
    expect(pts[0]).toEqual([SEASON1_ACTIVE_BOUNDS.minGx, SEASON1_ACTIVE_BOUNDS.minGz]);
    expect(pts[pts.length - 1]).toEqual([SEASON1_ACTIVE_BOUNDS.minGx, SEASON1_ACTIVE_BOUNDS.minGz]);
    for (const [gx, gz] of pts) {
      expect(gx).toBeGreaterThanOrEqual(SEASON1_ACTIVE_BOUNDS.minGx);
      expect(gx).toBeLessThanOrEqual(SEASON1_ACTIVE_BOUNDS.maxGx);
      expect(gz).toBeGreaterThanOrEqual(SEASON1_ACTIVE_BOUNDS.minGz);
      expect(gz).toBeLessThanOrEqual(SEASON1_ACTIVE_BOUNDS.maxGz);
    }
  });

  it("initializes 4 strategic gates/bridges inside Season 1 active bounds", () => {
    const gates = createInitialSeasonGateStates();
    expect(gates).toHaveLength(4);
    for (const g of gates) {
      expect(g.status).toBe("LOCKED");
      expect(g.currentDurability).toBe(g.maxDurability);
      expect(g.gx).toBeGreaterThanOrEqual(SEASON1_ACTIVE_BOUNDS.minGx);
      expect(g.gx).toBeLessThanOrEqual(SEASON1_ACTIVE_BOUNDS.maxGx);
      expect(g.gz).toBeGreaterThanOrEqual(SEASON1_ACTIVE_BOUNDS.minGz);
      expect(g.gz).toBeLessThanOrEqual(SEASON1_ACTIVE_BOUNDS.maxGz);
    }
  });

  it("transitions gate LOCKED -> CONTESTED -> UNLOCKED and aggregates zone buffs", () => {
    const initial = createInitialSeasonGateStates();
    const hit1 = applyGateSiegeDamage(initial, "gate-top-qishan", 2000, "BLUE");
    expect(hit1).not.toBeNull();
    expect(hit1!.updatedGate.status).toBe("CONTESTED");
    expect(hit1!.updatedGate.currentDurability).toBe(3000);
    expect(hit1!.newlyUnlocked).toBe(false);

    const hit2 = applyGateSiegeDamage(hit1!.nextStates, "gate-top-qishan", 4000, "BLUE");
    expect(hit2!.updatedGate.status).toBe("UNLOCKED");
    expect(hit2!.updatedGate.currentDurability).toBe(0);
    expect(hit2!.updatedGate.ownerSide).toBe("BLUE");
    expect(hit2!.newlyUnlocked).toBe(true);
    expect(hit2!.damageDealt).toBe(3000);

    const summary = computeUnlockedZoneSummary(hit2!.nextStates);
    expect(summary.unlockedCount).toBe(1);
    expect(summary.marchSpeedBonusPct).toBe(12);
    expect(summary.coreSiegeRouteOpen).toBe(true);
    expect(summary.unlockedZoneNames).toContain("북로 관중 회랑");

    // Unlocking the southern bridge removes river penalty
    const hitBridge = applyGateSiegeDamage(hit2!.nextStates, "bridge-bot-xiangyang", 9999, "BLUE");
    const summary2 = computeUnlockedZoneSummary(hitBridge!.nextStates);
    expect(summary2.unlockedCount).toBe(2);
    expect(summary2.marchSpeedBonusPct).toBe(18);
    expect(summary2.riverPenaltyRemoved).toBe(true);
  });
});
