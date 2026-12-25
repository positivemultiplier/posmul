import {
  buildSurroundingTacticalStructures,
  evaluateCityBurnState,
  evaluateGateSealDurabilityBonusPct,
  evaluateServerHeatMilestone,
  resolveProvinceZoneAtCoord,
  S1_PROVINCE_REGIONS,
  S1_STRATEGIC_GATES,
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

  test("resolves S1 3-tier concentric province zones (6 starting -> 3 resource -> Sili Luoyang)", () => {
    expect(S1_PROVINCE_REGIONS).toHaveLength(10);
    expect(S1_PROVINCE_REGIONS.filter((r) => r.tier === "STARTING")).toHaveLength(6);
    expect(S1_PROVINCE_REGIONS.filter((r) => r.tier === "RESOURCE")).toHaveLength(3);
    expect(S1_PROVINCE_REGIONS.filter((r) => r.tier === "SILI_CORE")).toHaveLength(1);

    const center = resolveProvinceZoneAtCoord(60, 60, 120);
    expect(center.region.id).toBe("sili");
    expect(center.region.capitalName).toBe("낙양");
    expect(center.region.capitalLevel).toBe(20);
    expect(center.region.maxResourceLevel).toBe(12);
    expect(center.region.hegemonyPoints).toBe(240);

    const resourceZone = resolveProvinceZoneAtCoord(78, 42, 120);
    expect(resourceZone.region.tier).toBe("RESOURCE");
    expect(resourceZone.region.maxResourceLevel).toBe(11);

    const outerZone = resolveProvinceZoneAtCoord(12, 12, 120);
    expect(outerZone.region.tier).toBe("STARTING");
    expect(outerZone.region.maxResourceLevel).toBe(9);
  });

  test("evaluates Lv.11 / Lv.16 strategic gate 10-stack seal durability bonus", () => {
    const lv11Gate = S1_STRATEGIC_GATES.find((g) => g.level === 11)!;
    const lv16Gate = S1_STRATEGIC_GATES.find((g) => g.level === 16)!;
    expect(lv11Gate).toBeDefined();
    expect(lv16Gate).toBeDefined();

    const sealed = evaluateGateSealDurabilityBonusPct({ gate: lv11Gate, elapsedHours: 4 });
    expect(sealed.isOpen).toBe(false);
    expect(sealed.remainingStacks).toBe(10);
    expect(sealed.durabilityBonusPct).toBe(100);

    const partial = evaluateGateSealDurabilityBonusPct({
      gate: lv11Gate,
      elapsedHours: lv11Gate.openHourIn72h + 6,
      stackDecayHours: 2,
    });
    expect(partial.isOpen).toBe(true);
    expect(partial.remainingStacks).toBe(7);
    expect(partial.durabilityBonusPct).toBe(70);

    const unsealed = evaluateGateSealDurabilityBonusPct({
      gate: lv16Gate,
      elapsedHours: lv16Gate.openHourIn72h + 24,
      stackDecayHours: 2,
    });
    expect(unsealed.isOpen).toBe(true);
    expect(unsealed.remainingStacks).toBe(0);
    expect(unsealed.durabilityBonusPct).toBe(0);
  });
});
