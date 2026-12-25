import {
  evaluateStatusCombatModifiers,
  OFFICIAL_BUFF_CATALOG,
  OFFICIAL_DEBUFF_CATALOG,
  OFFICIAL_TACTIC_EXECUTION_ORDER,
} from "@/domain/services/cheongyeol-status-effects";

describe("cheongyeol-status-effects (공식 1269번/1151번 상태이상 11종·버프 9종)", () => {
  it("공식 디버프 11종, 버프 9종, 전법 발동 5단계 카탈로그 확인", () => {
    expect(OFFICIAL_DEBUFF_CATALOG).toHaveLength(11);
    expect(OFFICIAL_BUFF_CATALOG).toHaveLength(9);
    expect(OFFICIAL_TACTIC_EXECUTION_ORDER).toHaveLength(5);
  });

  it("허약(-70%) + 군량 고갈(-70%) + 홍수(통솔-20) + 폭풍(선공-30) + 위협(+10%) 정확 계산", () => {
    const evalRes = evaluateStatusCombatModifiers({
      debuffs: ["WEAKEN", "STARVATION", "FLOOD", "STORM", "INTIMIDATE"],
      buffs: [],
      damageType: "WEAPON",
    });
    expect(evalRes.outgoingDamageMult).toBeCloseTo(0.3, 3);
    expect(evalRes.healingMult).toBeCloseTo(0.3, 3);
    expect(evalRes.commandDelta).toBe(-20);
    expect(evalRes.initiativeDelta).toBe(-30);
    expect(evalRes.incomingDamageMult).toBeCloseTo(1.1, 3);
  });

  it("정신 회복(제어 무효) + 회심(+50%) + 요술(-15%) + 연타(+1평타) + 방어파괴 검증", () => {
    const evalRes = evaluateStatusCombatModifiers({
      debuffs: ["FEAR", "SILENCE", "SORCERY"],
      buffs: ["CLARITY", "CRIT_WEAPON", "DOUBLE_STRIKE", "COUNTER"],
      damageType: "WEAPON",
      defenderShieldStacks: 2,
      defenderHasGuardBreak: true,
    });
    expect(evalRes.canAct).toBe(true);
    expect(evalRes.canCastActive).toBe(true);
    expect(evalRes.normalAttackCount).toBe(2);
    expect(evalRes.outgoingDamageMult).toBeCloseTo(1.35, 3); // 1 + (0.50 - 0.15)
    expect(evalRes.incomingDamageMult).toBe(1.0); // 방어파괴로 방어 스택 무시
    expect(evalRes.maxCountersPerTurn).toBe(5);
  });
});
