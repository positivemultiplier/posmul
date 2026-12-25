import {
  createAiRaidMarch,
  pickNextAiExpansionTiles,
  resolveAiRaidBattle,
} from "@/domain/services/solo-sparring-ai";

describe("solo-sparring-ai (0원 순수 룰 기반 실전형 AI)", () => {
  it("picks connected enemy expansion tiles outside player home footprint", () => {
    const picked = pickNextAiExpansionTiles({
      homeQ: 60,
      homeR: 60,
      existingEnemyKeys: new Set<string>(),
      playerOwnedKeys: new Set<string>(["60,60", "61,60"]),
      count: 3,
      mapSize: 120,
    });
    expect(picked).toHaveLength(3);
    for (const pt of picked) {
      expect(pt.q).toBeGreaterThanOrEqual(0);
      expect(pt.q).toBeLessThan(120);
      expect(Math.abs(pt.q - 60) > 2 || Math.abs(pt.r - 60) > 2).toBe(true);
    }
  });

  it("scales AI raid march arrival duration by test speed multiplier", () => {
    const now = 1_700_000_000_000;
    const m1 = createAiRaidMarch({
      rivalIndex: 0,
      originQ: 66,
      originR: 58,
      targetQ: 60,
      targetR: 60,
      targetLabel: "동로 요충지",
      nowMs: now,
      speedMultiplier: 1,
    });
    const m5 = createAiRaidMarch({
      rivalIndex: 0,
      originQ: 66,
      originR: 58,
      targetQ: 60,
      targetR: 60,
      targetLabel: "동로 요충지",
      nowMs: now,
      speedMultiplier: 5,
    });
    expect(m1.arrivesAtMs - m1.startedAtMs).toBe(15_000);
    expect(m5.arrivesAtMs - m5.startedAtMs).toBe(3_000);
  });

  it("resolves defense battle with counter, supply, and intercept ambush bonuses", () => {
    const win = resolveAiRaidBattle({
      defenderTroops: 2200,
      defenderTroopType: "SPEAR",
      attackerTroops: 2400,
      attackerTroopType: "CAVALRY",
      inSupplyRange: true,
      isKeypoint: true,
      isInterceptAmbush: true,
    });
    expect(win.defenderWon).toBe(true);
    expect(win.heatGain).toBe(800_000);
    expect(win.counterNote).toContain("상성 유리");
    expect(win.counterNote).toContain("요격매복+12%");

    const lose = resolveAiRaidBattle({
      defenderTroops: 900,
      defenderTroopType: "ARCHER",
      attackerTroops: 2600,
      attackerTroopType: "CAVALRY",
      inSupplyRange: false,
      isKeypoint: false,
    });
    expect(lose.defenderWon).toBe(false);
  });
});
