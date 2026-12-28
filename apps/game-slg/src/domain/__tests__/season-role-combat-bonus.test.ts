import { getSeasonRoleCombatBonuses } from "../services/season-macro-policy";
import { estimateEnemyCastleSiegeDamage } from "../services/castle-assault-policy";

describe("season-macro-policy: 4대 역할 실전 전투·공성·보급 패시브 SSOT", () => {
  test("주력·공병·운송·수비 각 역할이 서로 다른 핵심 실전 보너스를 제공한다", () => {
    const vanguard = getSeasonRoleCombatBonuses("VANGUARD");
    const engineer = getSeasonRoleCombatBonuses("ENGINEER");
    const logistics = getSeasonRoleCombatBonuses("LOGISTICS");
    const defender = getSeasonRoleCombatBonuses("DEFENDER");
    const none = getSeasonRoleCombatBonuses(null);

    expect(vanguard.offenseMult).toBeCloseTo(1.08, 2);
    expect(engineer.siegeMult).toBeCloseTo(1.25, 2);
    expect(logistics.lootMult).toBeCloseTo(1.15, 2);
    expect(logistics.extraWoundedRecoveryRatio).toBeCloseTo(0.05, 2);
    expect(defender.defenseMult).toBeCloseTo(1.1, 2);
    expect(defender.extraWoundedRecoveryRatio).toBeCloseTo(0.1, 2);

    expect(none.offenseMult).toBe(1);
    expect(none.defenseMult).toBe(1);
    expect(none.siegeMult).toBe(1);
    expect(none.lootMult).toBe(1);
  });

  test("공병(ENGINEER)의 공성 철거 +25% 배율이 성벽 철거 예상 피해에 직접 반영된다", () => {
    const base = estimateEnemyCastleSiegeDamage({
      troopType: "SIEGE",
      remainingTroops: 3000,
      siegeBonusMult: getSeasonRoleCombatBonuses("VANGUARD").siegeMult,
    });
    const eng = estimateEnemyCastleSiegeDamage({
      troopType: "SIEGE",
      remainingTroops: 3000,
      siegeBonusMult: getSeasonRoleCombatBonuses("ENGINEER").siegeMult,
    });

    expect(eng).toBeGreaterThan(Math.round(base * 1.2));
  });
});
