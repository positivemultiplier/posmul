import { simulateBattleWithV3 } from "@/domain/services/combat-v3-battle-adapter";

describe("cheongyeol-combat-v3-bridge (Sprint 13: 공급·상태이상·야간보호 실전 전투 직결)", () => {
  const baseUnit = {
    name: "테스트 부대",
    troopType: "SPEAR" as const,
    troops: 3000,
    generals: [],
  };

  it("공급(사기) 30 미만(-50%) 및 심야 보호(03시 수비+25%)가 전투 리포트와 손실에 실전 반영됨", () => {
    const normalRes = simulateBattleWithV3({
      seed: 20261226,
      attacker: { ...baseUnit, name: "아군 정예", morale: 100 },
      defender: { ...baseUnit, name: "적군 수비대", morale: 100 },
      isCitySiege: false,
      battleHour: 14,
    });

    const penalizedRes = simulateBattleWithV3({
      seed: 20261226,
      attacker: { ...baseUnit, name: "아군 보급부족", morale: 30 },
      defender: { ...baseUnit, name: "적군 심야수비대", morale: 100 },
      isCitySiege: false,
      battleHour: 3, // 심야 보호 (02~08시, 수비 +25%)
      attackerDebuffs: ["WEAKEN"], // 허약 (-70%)
    });

    expect(penalizedRes.summary).toContain("공급 -50%");
    expect(penalizedRes.summary).toContain("야간수비 +25%");
    expect(penalizedRes.summary).toContain("상태배율 ×0.3");
    expect(penalizedRes.defenderLosses).toBeLessThan(normalRes.defenderLosses);
  });
});
