import {
  BINGFA_SLOT_REQUIREMENTS,
  canUnlockBingfaSlot,
  evaluateNewbieSwapAndReset,
  OFFICIAL_INNER_LAND_RULES,
  rollBingfaChoices,
} from "@/domain/services/cheongyeol-bingfa";

describe("cheongyeol-bingfa (Official 3-Slot Bingfa, Pity Reroll & 48h Newbie Swap SSOT)", () => {
  test("enforces Lv.25/30/35 sequential unlock and 10k/30k/50k copper costs", () => {
    expect(BINGFA_SLOT_REQUIREMENTS.map((r) => r.unlockLevel)).toEqual([25, 30, 35]);
    expect(BINGFA_SLOT_REQUIREMENTS.map((r) => r.copperCost)).toEqual([10_000, 30_000, 50_000]);

    const lockedLowLv = canUnlockBingfaSlot({
      slotIndex: 0,
      generalLevel: 24,
      unlockedSlotCount: 0,
      copperBalance: 50_000,
    });
    expect(lockedLowLv.canUnlock).toBe(false);

    const lockedOrder = canUnlockBingfaSlot({
      slotIndex: 1,
      generalLevel: 35,
      unlockedSlotCount: 0,
      copperBalance: 50_000,
    });
    expect(lockedOrder.canUnlock).toBe(false);

    const ok = canUnlockBingfaSlot({
      slotIndex: 0,
      generalLevel: 25,
      unlockedSlotCount: 0,
      copperBalance: 10_000,
    });
    expect(ok.canUnlock).toBe(true);
  });

  test("guarantees EXCLUSIVE bingfa at 10th & every 3rd roll after, excluding fragments >10 and manuscripts >20", () => {
    const roll10 = rollBingfaChoices({ seed: 42, researchCount: 10, equippedIds: [] });
    expect(roll10).toHaveLength(3);
    expect(roll10.some((c) => c.grade === "EXCLUSIVE")).toBe(true);

    const roll13 = rollBingfaChoices({ seed: 77, researchCount: 13, equippedIds: [] });
    expect(roll13.some((c) => c.grade === "EXCLUSIVE")).toBe(true);
    expect(roll13.some((c) => c.grade === "FRAGMENT")).toBe(false);

    const roll21 = rollBingfaChoices({ seed: 99, researchCount: 21, equippedIds: [] });
    expect(roll21.some((c) => c.grade === "FRAGMENT")).toBe(false);
    expect(roll21.some((c) => c.grade === "MANUSCRIPT")).toBe(false);
  });

  test("evaluates 48h newbie free swap/reset rules and official 24-plot inner-land constants", () => {
    const newbie = evaluateNewbieSwapAndReset(24);
    expect(newbie.isNewbiePeriod).toBe(true);
    expect(newbie.weeklyFreeQuota).toBeGreaterThan(100);

    const regular = evaluateNewbieSwapAndReset(72);
    expect(regular.isNewbiePeriod).toBe(false);
    expect(regular.weeklyFreeQuota).toBe(10);

    expect(OFFICIAL_INNER_LAND_RULES.totalPlots).toBe(24);
    expect(OFFICIAL_INNER_LAND_RULES.maxSameResourceType).toBe(20);
    expect(OFFICIAL_INNER_LAND_RULES.maxTuntianAccumulated).toBe(20);
  });
});
