import {
  calcCompositeUnitPower,
  COMBAT_PRE_BATTLE_MODIFIER_ORDER,
  COMBAT_TURN_PHASE_ORDER,
  computeActualLifestealHeal,
  computeAdditiveBuffMultiplicativeReduction,
  computeInitiativeWinProbability,
  computeScaleInvariantDefenseMultiplier,
  MAX_ARMOR_PENETRATION,
  MAX_LIFESTEAL_RATIO,
  resolveEnemyCastleDurabilityAndCaptive,
} from "../services/combat-v3-damage-curve";
import { resolveOfficialCasualtyByBattleContext } from "../services/morale-and-wounded";

describe("전투 v3 스케일 불변 방어 곡선 · 흡혈 클램프 · 종합 전투력 · 공성 포로화", () => {
  test("동일 공격/방어 스탯(관통 0)에서는 상대 배율이 1.0으로 정규화되어 기존 밸런스 유지", () => {
    const res = computeScaleInvariantDefenseMultiplier({
      attackStat: 90,
      defenseStat: 90,
      armorPenetration: 0,
    });
    expect(res.relativeDamageMultiplier).toBeCloseTo(1.0, 2);
  });

  test("방어 스탯이 매우 높아도 감쇠 캡(0.85)과 상대 배율 하한(0.85)으로 0뎀 붕괴 방지", () => {
    const low = computeScaleInvariantDefenseMultiplier({
      attackStat: 80,
      defenseStat: 8000,
    });
    expect(low.rawDefenseReduction).toBeLessThanOrEqual(0.85);
    expect(low.relativeDamageMultiplier).toBeGreaterThanOrEqual(0.85);

    const pierced = computeScaleInvariantDefenseMultiplier({
      attackStat: 100,
      defenseStat: 120,
      armorPenetration: 1.5, // 150% 입력해도 80% 하드 캡
    });
    expect(pierced.appliedPenetration).toBe(MAX_ARMOR_PENETRATION);
    expect(pierced.relativeDamageMultiplier).toBeGreaterThan(1.0);
  });

  test("실제 HP 손실 기준 흡혈은 60% 상한으로 클램프되고 0 피해 시 0 반환", () => {
    expect(
      computeActualLifestealHeal({ actualHpLoss: 0, lifestealRatio: 0.5 })
    ).toBe(0);
    expect(
      computeActualLifestealHeal({ actualHpLoss: 1000, lifestealRatio: 0.95 })
    ).toBe(Math.round(1000 * MAX_LIFESTEAL_RATIO));
  });

  test("종합 전투력은 병력·핵심 스탯·각성·전법 레벨 상승에 따라 단조 증가", () => {
    const base = calcCompositeUnitPower({
      troops: 3000,
      might: 80,
      intellect: 70,
      leadership: 75,
      speed: 65,
      tacticLevel: 1,
      isAwakened: false,
    });
    const upgraded = calcCompositeUnitPower({
      troops: 3000,
      might: 95,
      intellect: 70,
      leadership: 85,
      speed: 75,
      tacticLevel: 10,
      isAwakened: true,
      armorPen: 0.25,
    });
    expect(upgraded).toBeGreaterThan(base);
  });

  test("상대 성 공성 승리 후 내구도 0 도달 시 연맹 소속이면 포로화, 무소속이면 미성립", () => {
    const partial = resolveEnemyCastleDurabilityAndCaptive({
      defenderNickname: "조조",
      currentDurability: 500,
      attackerSiegeDestroyPower: 180,
      attackerAllianceId: "ally-shu",
    });
    expect(partial.remainingDurability).toBe(320);
    expect(partial.capturedAsCaptive).toBe(false);

    const captured = resolveEnemyCastleDurabilityAndCaptive({
      defenderNickname: "조조",
      currentDurability: 150,
      attackerSiegeDestroyPower: 220,
      attackerAllianceId: "ally-shu",
    });
    expect(captured.durabilityDamage).toBe(150);
    expect(captured.remainingDurability).toBe(0);
    expect(captured.capturedAsCaptive).toBe(true);

    const noAlliance = resolveEnemyCastleDurabilityAndCaptive({
      defenderNickname: "조조",
      currentDurability: 150,
      attackerSiegeDestroyPower: 220,
      attackerAllianceId: null,
    });
    expect(noAlliance.remainingDurability).toBe(0);
    expect(noAlliance.capturedAsCaptive).toBe(false);
    expect(noAlliance.captiveBlockedReason).toBeTruthy();
  });

  test("천하방주 공식 선공 확률 곡선, 5단계 발동 순서, 합산증가/곱연산감소 및 외성(25%)/내성(10%) 사망률 검증", () => {
    expect(COMBAT_TURN_PHASE_ORDER).toEqual([
      "COMMAND",
      "PASSIVE",
      "ACTIVE",
      "NORMAL_ATTACK",
      "PURSUIT",
    ]);
    expect(COMBAT_PRE_BATTLE_MODIFIER_ORDER[0]).toBe("SUPPLY");
    expect(COMBAT_PRE_BATTLE_MODIFIER_ORDER[7]).toBe("TACTIC");

    expect(computeInitiativeWinProbability(0)).toBe(0.5);
    expect(computeInitiativeWinProbability(10)).toBe(0.63);
    expect(computeInitiativeWinProbability(30)).toBe(0.84);
    expect(computeInitiativeWinProbability(70)).toBe(1.0);
    expect(computeInitiativeWinProbability(95)).toBe(1.0);
    expect(computeInitiativeWinProbability(-70)).toBe(0.0);

    // 증가 합산(+15% +10% = 1.25), 감소 곱연산(-20%, -20% = 0.64) -> 1.25 * 0.64 = 0.80
    expect(computeAdditiveBuffMultiplicativeReduction([0.15, 0.1], [0.2, 0.2])).toBe(0.8);
    expect(computeAdditiveBuffMultiplicativeReduction([], [0.9, 0.9])).toBe(0.1);

    const field = resolveOfficialCasualtyByBattleContext(1000, "FIELD");
    expect(field.deadTroops).toBe(250);
    expect(field.woundedRecovered).toBe(750);

    const inner = resolveOfficialCasualtyByBattleContext(1000, "INNER_LAND");
    expect(inner.deadTroops).toBe(100);
    expect(inner.woundedRecovered).toBe(900);
  });
});
