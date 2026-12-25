import {
  buildSurroundingTacticalStructures,
  evaluateCityBurnState,
  evaluateServerHeatMilestone,
  SERVER_HEAT_TIERS,
} from "@/domain/services/battlefield-structures";

describe("battlefield-structures (Sprint C & D domain SSOT)", () => {
  test("places 2 keypoints, 2 arrow towers, and 2 chevaux around home castle with 1:1 coords", () => {
    const structures = buildSurroundingTacticalStructures(512, 512, 452, 120);
    expect(structures).toHaveLength(6);
    expect(structures.filter((s) => s.kind === "KEYPOINT")).toHaveLength(2);
    expect(structures.filter((s) => s.kind === "ARROW_TOWER")).toHaveLength(2);
    expect(structures.filter((s) => s.kind === "CHEVAUX")).toHaveLength(2);

    const kp = structures.find((s) => s.kind === "KEYPOINT")!;
    expect(kp.supplyRadius).toBe(6);
    expect(kp.gx - 452).toBe(kp.q);
    expect(kp.gz - 452).toBe(kp.r);
  });

  test("evaluates city burning, revival buff, and ruin phases", () => {
    const t0 = 1_000_000;
    const burning = evaluateCityBurnState({
      declaredAtMs: t0,
      nowMs: t0 + 10 * 60 * 1000,
      captured: false,
    });
    expect(burning.phase).toBe("BURNING");
    expect(burning.remainingSeconds).toBe(20 * 60);

    const revived = evaluateCityBurnState({
      declaredAtMs: t0,
      nowMs: t0 + 15 * 60 * 1000,
      captured: true,
    });
    expect(revived.phase).toBe("REVIVED");
    expect(revived.recruitSpeedBonusPct).toBe(20);
    expect(revived.mobilizeSpeedBonusPct).toBe(40);

    const ruined = evaluateCityBurnState({
      declaredAtMs: t0,
      nowMs: t0 + 35 * 60 * 1000,
      captured: false,
    });
    expect(ruined.phase).toBe("RUINED");
  });

  test("evaluates 5-tier server heat milestones and PosMul PMC donation pools", () => {
    expect(SERVER_HEAT_TIERS).toHaveLength(5);

    const mid = evaluateServerHeatMilestone(45_000_000);
    expect(mid.currentTier).toBe(2);
    expect(mid.allianceHonorBonusPct).toBe(8);
    expect(mid.pmcDonationPool).toBe(120_000);
    expect(mid.nextTier?.tier).toBe(3);

    const max = evaluateServerHeatMilestone(110_000_000);
    expect(max.currentTier).toBe(5);
    expect(max.allianceHonorBonusPct).toBe(20);
    expect(max.pmcDonationPool).toBe(1_000_000);
    expect(max.nextTier).toBeNull();
  });
});
