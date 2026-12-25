import {
  evaluateBattleDrillAttempt,
  OFFICIAL_BATTLE_DRILL_STAGES,
  OFFICIAL_ROMANCE_EVENTS,
  OFFICIAL_STRATEGY_BOARD_CARDS,
} from "@/domain/services/cheongyeol-battle-drill-and-strategy";

describe("cheongyeol-battle-drill-and-strategy (Sprint 16: 사창점병·군략대·연의)", () => {
  it("사창점병 10장 · 군략대 6종 · 연의 사건 4종 카탈로그 검증", () => {
    expect(OFFICIAL_BATTLE_DRILL_STAGES).toHaveLength(10);
    expect(OFFICIAL_STRATEGY_BOARD_CARDS).toHaveLength(6);
    expect(OFFICIAL_ROMANCE_EVENTS).toHaveLength(4);
  });

  it("사창점병 상성·진형 조합 돌파 판정 검증", () => {
    const win = evaluateBattleDrillAttempt({
      chapter: 5,
      playerTroop: "SPEAR",
      playerFormation: "기형진",
    });
    expect(win.cleared).toBe(true);
    expect(win.score).toBe(100);

    const lose = evaluateBattleDrillAttempt({
      chapter: 5,
      playerTroop: "ARCHER",
      playerFormation: "일자진",
    });
    expect(lose.cleared).toBe(false);
  });
});
