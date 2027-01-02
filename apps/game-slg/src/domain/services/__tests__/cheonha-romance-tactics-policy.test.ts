import {
  computeAvailableRomanceTraitPoints,
  createDefaultRomanceTacticsState,
  evaluateAdjustRomanceTacticLevel,
  evaluateResetRomanceTactics,
  evaluateRomanceTacticsCombatBonus,
  evaluateToggleRomanceTactic,
  hydrateRomanceTacticsState,
  MAX_EQUIPPED_ROMANCE_TACTICS,
  MAX_ROMANCE_TRAIT_LEVEL,
} from "../cheonha-romance-tactics-policy";

describe("MOD-37: 연의 전법 6종(4슬롯 장착 · 특성 포인트 분배 · 전투 보너스)", () => {
  it("연의 사건 클리어 수와 전공에 따라 8~12pt 특성 포인트를 산출한다", () => {
    expect(computeAvailableRomanceTraitPoints({ clearedRomanceEventsCount: 0, meritPoints: 0 })).toBe(8);
    expect(computeAvailableRomanceTraitPoints({ clearedRomanceEventsCount: 2, meritPoints: 600 })).toBe(11);
    expect(computeAvailableRomanceTraitPoints({ clearedRomanceEventsCount: 4, meritPoints: 5000 })).toBe(12);
  });

  it("최대 4종 장착 제한 및 장착 해제 시 특성 포인트 반환을 검증한다", () => {
    let state = createDefaultRomanceTacticsState(1000);
    const ids = [
      "FIRE_CHAIN_STRATAGEM",
      "IRON_PHALANX_VOW",
      "SWIFT_CAVALRY_CHARGE",
      "SIEGE_BREAKER_ENGINE",
    ] as const;

    for (const id of ids) {
      const res = evaluateToggleRomanceTactic({ state, tacticId: id, maxTraitPoints: 10, nowMs: 2000 });
      expect(res.ok).toBe(true);
      if (res.ok) state = res.nextState;
    }

    expect(state.equippedIds.length).toBe(MAX_EQUIPPED_ROMANCE_TACTICS);

    const fifth = evaluateToggleRomanceTactic({
      state,
      tacticId: "BENEVOLENT_RESCUE",
      maxTraitPoints: 10,
      nowMs: 2000,
    });
    expect(fifth.ok).toBe(false);

    const unequip = evaluateToggleRomanceTactic({
      state,
      tacticId: "SWIFT_CAVALRY_CHARGE",
      maxTraitPoints: 10,
      nowMs: 3000,
    });
    expect(unequip.ok).toBe(true);
    if (unequip.ok) {
      expect(unequip.nextState.equippedIds.length).toBe(3);
      expect(unequip.nextState.levelsById.SWIFT_CAVALRY_CHARGE).toBeUndefined();
    }
  });

  it("특성 레벨 Lv.1~3 강화·회수 및 전투 보너스(공격·방어·공성·회수) 합산을 검증한다", () => {
    let state = createDefaultRomanceTacticsState(1000);
    const equip1 = evaluateToggleRomanceTactic({
      state,
      tacticId: "FIRE_CHAIN_STRATAGEM",
      maxTraitPoints: 8,
      nowMs: 1100,
    });
    expect(equip1.ok).toBe(true);
    if (equip1.ok) state = equip1.nextState;

    const equip2 = evaluateToggleRomanceTactic({
      state,
      tacticId: "SIEGE_BREAKER_ENGINE",
      maxTraitPoints: 8,
      nowMs: 1200,
    });
    expect(equip2.ok).toBe(true);
    if (equip2.ok) state = equip2.nextState;

    for (let i = 0; i < 2; i++) {
      const up = evaluateAdjustRomanceTacticLevel({
        state,
        tacticId: "SIEGE_BREAKER_ENGINE",
        delta: 1,
        maxTraitPoints: 8,
        nowMs: 1300 + i,
      });
      expect(up.ok).toBe(true);
      if (up.ok) state = up.nextState;
    }

    expect(state.levelsById.SIEGE_BREAKER_ENGINE).toBe(MAX_ROMANCE_TRAIT_LEVEL);

    const overMax = evaluateAdjustRomanceTacticLevel({
      state,
      tacticId: "SIEGE_BREAKER_ENGINE",
      delta: 1,
      maxTraitPoints: 8,
      nowMs: 1400,
    });
    expect(overMax.ok).toBe(false);

    const bonus = evaluateRomanceTacticsCombatBonus(state);
    expect(bonus.offenseBonusPct).toBe(3);
    expect(bonus.siegeDamageBonusPct).toBe(25);
    expect(bonus.spentPoints).toBe(4);
    expect(bonus.summaryBadges).toContain("연의전법 2종");

    const reset = evaluateResetRomanceTactics(2000);
    expect(reset.nextState.equippedIds).toEqual([]);
  });

  it("손상된 JSON 입력에서도 안전하게 하이드레이션한다", () => {
    const hydrated = hydrateRomanceTacticsState({
      equippedIds: ["FIRE_CHAIN_STRATAGEM", "INVALID_ID", "FIRE_CHAIN_STRATAGEM", "IRON_PHALANX_VOW"],
      levelsById: { FIRE_CHAIN_STRATAGEM: 99, IRON_PHALANX_VOW: -2 },
    });
    expect(hydrated.equippedIds).toEqual(["FIRE_CHAIN_STRATAGEM", "IRON_PHALANX_VOW"]);
    expect(hydrated.levelsById.FIRE_CHAIN_STRATAGEM).toBe(3);
    expect(hydrated.levelsById.IRON_PHALANX_VOW).toBe(1);
  });
});
