import { run30v30AiSeasonSimulation } from "@/domain/services/ai-30v30-qa-simulator";
import {
  buildSiegeCampOnFoundation,
  cancelScheduledSiege,
  createAllianceForwardCamp,
  createFourGateCitySiege,
  declareScheduledSiege,
  delegateSquadToSiegeCamp,
  resolveAutoSiegeWave,
  SIEGE_CAMP_IRON_COST,
  transferSquadToAllianceCamp,
} from "@/domain/services/cheongyeol-siege-camp";

describe("Cheongyeol Siege Camp (공성 주둔지) & Alliance Forward Camp (동맹 주둔지)", () => {
  it("runs full 4-gate siege camp lifecycle: foundation -> declare -> 2-role delegate -> auto-wave breach", () => {
    const gates = createFourGateCitySiege(512, 512, "COUNTY");
    expect(gates).toHaveLength(4);
    const westGate = gates.find((g) => g.direction === "WEST")!;

    const built = buildSiegeCampOnFoundation({
      cityId: "county-1",
      cityName: "현성",
      gate: westGate,
      ownerSide: "BLUE",
      availableIron: SIEGE_CAMP_IRON_COST + 1000,
    });
    expect(built.ok).toBe(true);
    expect(built.camp?.phase).toBe("CAMP_BUILT");

    // Declare & cancel enforces 5-tick cooldown
    const declared1 = declareScheduledSiege(built.camp!, 10, 3);
    expect(declared1.ok).toBe(true);
    const canceled = cancelScheduledSiege(declared1.camp, 11);
    const blockedRetry = declareScheduledSiege(canceled, 13, 3);
    expect(blockedRetry.ok).toBe(false);

    // Re-declare after cooldown
    const declared2 = declareScheduledSiege(canceled, 17, 2);
    expect(declared2.ok).toBe(true);
    expect(declared2.camp.launchTick).toBe(19);

    // Delegate Main Assault + Siege Demolition squads
    const d1 = delegateSquadToSiegeCamp(declared2.camp, {
      squadId: "sq-main",
      playerId: "p1",
      commanderName: "조조 주력",
      role: "ASSAULT_MAIN",
      power: 35000,
      siegeValue: 900,
      troops: 18000,
    });
    const d2 = delegateSquadToSiegeCamp(d1.camp, {
      squadId: "sq-demo",
      playerId: "p2",
      commanderName: "천공 철거대",
      role: "SIEGE_DEMOLITION",
      power: 8000,
      siegeValue: 3200,
      troops: 14000,
    });
    expect(d2.ok).toBe(true);

    // Before launchTick: waits
    const waiting = resolveAutoSiegeWave(d2.camp, westGate, 18);
    expect(waiting.defendersKilled).toBe(0);
    expect(waiting.wallDamageDealt).toBe(0);

    // At launchTick: kills defenders & breaches gate -> activates co-build
    const wave = resolveAutoSiegeWave(d2.camp, westGate, 19);
    expect(wave.defendersKilled).toBeGreaterThan(0);
    expect(wave.wallDamageDealt).toBeGreaterThan(0);
    expect(wave.gateBreached).toBe(true);
    expect(wave.camp.coBuildActive).toBe(true);
  });

  it("manages Alliance Forward Camp (동맹 주둔지) 2x transfer speed & garrison slot cap", () => {
    let camp = createAllianceForwardCamp({
      id: "ally-camp-1",
      allianceSide: "BLUE",
      name: "동관 전진 동맹 주둔지",
      gx: 486,
      gz: 512,
    });
    expect(camp.transferSpeedMultiplier).toBe(2.0);
    for (let i = 1; i <= camp.maxGarrisonSlots; i++) {
      const res = transferSquadToAllianceCamp(camp, `sq-${i}`);
      expect(res.ok).toBe(true);
      camp = res.camp;
    }
    const overflow = transferSquadToAllianceCamp(camp, "sq-overflow");
    expect(overflow.ok).toBe(false);
  });
});

describe("30 vs 30 (60 AI) Full-Season QA Stress Simulator", () => {
  it("completes a full 72-tick 30v30 season with 0 critical bugs and high A* pathfinding success", () => {
    const report = run30v30AiSeasonSimulation({
      seed: 20261226,
      totalTicks: 72,
      agentsPerSide: 30,
    });
    expect(report.agentsPerSide).toBe(30);
    expect(report.totalTicks).toBe(72);
    expect(report.siegeCampsBuilt).toBe(2);
    expect(report.allianceCampsBuilt).toBe(2);
    expect(report.gatesBreached).toBeGreaterThanOrEqual(1);
    expect(report.totalPathChecks).toBeGreaterThan(100);
    expect(report.pathSuccessRatePct).toBeGreaterThanOrEqual(95);
    expect(report.criticalCount).toBe(0);
    expect(report.classStats).toHaveLength(6);
  });
});
