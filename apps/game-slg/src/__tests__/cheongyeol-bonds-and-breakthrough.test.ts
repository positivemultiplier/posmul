import {
  evaluateActiveHistoricalBonds,
  evaluateGeneralBreakthroughAndAwakening,
  evaluateInitiativeOrderChance,
  OFFICIAL_HISTORICAL_BONDS,
  validateMultiSquadResourceLock,
} from "@/domain/services/cheongyeol-bonds-and-breakthrough";

describe("cheongyeol-bonds-and-breakthrough (Sprint 17: 인연 12종·돌파·각성·선공70·중복잠금)", () => {
  it("역사 인연 12종 및 도원결의 발동 검증", () => {
    expect(OFFICIAL_HISTORICAL_BONDS).toHaveLength(12);
    const active = evaluateActiveHistoricalBonds(["유비", "관우", "장비"]);
    expect(active.map((b) => b.name)).toContain("도원결의");
  });

  it("무장 5홍성 돌파(+50pt · 피해 ±10%) 및 Lv.20 각성 3슬롯 해금 검증", () => {
    const bt = evaluateGeneralBreakthroughAndAwakening({ level: 20, redStars: 5, isAwakened: true });
    expect(bt.extraFreeStatPoints).toBe(50);
    expect(bt.damageDealtBonusPct).toBe(10);
    expect(bt.tacticSlotsUnlocked).toBe(3);
  });

  it("선공 차이 70 초과 확정 선행 및 1~5군 중복 자원 잠금 검증", () => {
    expect(evaluateInitiativeOrderChance(180, 100).guaranteedFirst).toBe(true);
    expect(evaluateInitiativeOrderChance(120, 100).guaranteedFirst).toBe(false);

    const check = validateMultiSquadResourceLock([
      { squadName: "1군", generals: ["유비", "관우", "장비"], tactics: ["허점공략", "청낭 치료"] },
      { squadName: "2군", generals: ["조조", "곽가", "순욱"], tactics: ["허점공략", "예리한 통찰"] },
    ]);
    expect(check.isValid).toBe(false);
    expect(check.duplicateTactics).toEqual(["허점공략"]);
  });
});
