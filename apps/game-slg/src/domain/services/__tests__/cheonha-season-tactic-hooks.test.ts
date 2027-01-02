import type { BattleUnitInput } from "../battle-simulator.service";
import { TACTICS_CATALOG } from "../tactics-catalog";
import {
  evaluateSeasonTacticHooks,
  getSeasonHookBadgesForTacticName,
} from "../cheonha-season-tactic-hooks";

function makeUnit(tactics: string[], skillName = "기본 공격", troops = 5000): BattleUnitInput {
  return {
    name: "테스트 부대",
    troopType: "SPEAR",
    troops,
    generals: [
      {
        level: 40,
        equippedTactics: tactics,
        general: {
          id: "g-1",
          code: "WEI_YAN",
          name: "위연",
          faction: "SHU",
          rarity: 5,
          might: 92,
          intellect: 70,
          leadership: 88,
          speed: 80,
          aptitudes: { CAVALRY: "A", SHIELD: "A", ARCHER: "C", SPEAR: "S", SIEGE: "B" },
          skillName,
          skillType: "ACTIVE",
          skillRate: 0.45,
          skillPower: 1.5,
          skillDesc: "",
          portraitUrl: null,
        },
      },
    ],
  };
}

describe("cheonha-season-tactic-hooks (MOD-33)", () => {
  it("returns neutral multipliers when no season hook tactics are equipped", () => {
    const res = evaluateSeasonTacticHooks({
      attacker: makeUnit(["돌격"]),
      defender: makeUnit(["수비"]),
    });
    expect(res.attackerMult).toBe(1);
    expect(res.defenderMult).toBe(1);
    expect(res.badgeLabels).toEqual([]);
  });

  it("applies bleed burst and stat steal bidirectionally between attacker and defender", () => {
    const res = evaluateSeasonTacticHooks({
      attacker: makeUnit(["자오의 묘책", "권력의 상징"]),
      defender: makeUnit(["수비"]),
    });
    expect(res.attackerHooks).toContain("BLEED_STACK_BURST");
    expect(res.attackerHooks).toContain("STAT_STEAL");
    expect(res.attackerMult).toBeCloseTo(1.13, 2);
    expect(res.defenderMult).toBeCloseTo(0.95, 2);
    expect(res.badgeLabels).toContain("출혈결산 +8%");
    expect(res.badgeLabels).toContain("속성탈취 ±5%");
  });

  it("applies cumulative loss trigger and late turn burst hooks", () => {
    const res = evaluateSeasonTacticHooks({
      attacker: makeUnit(["사생결의", "심연의 잠룡"], "검소한 소복", 5000),
      defender: makeUnit([]),
    });
    expect(res.attackerHooks).toContain("CUMULATIVE_LOSS_TRIGGER");
    expect(res.attackerHooks).toContain("LATE_TURN_BURST");
    expect(res.attackerMult).toBeCloseTo(1.13, 2);
  });

  it("applies MOD-36 frontline sustain guard and evasion/combo pursuit hooks", () => {
    const res = evaluateSeasonTacticHooks({
      attacker: makeUnit(["용맹한 약진", "천군돌파"]),
      defender: makeUnit(["선봉의 사수"]),
    });
    expect(res.attackerHooks).toContain("EVASION_COMBO_PURSUIT");
    expect(res.defenderHooks).toContain("FRONTLINE_SUSTAIN_GUARD");
    // attacker: +7% (evasion) - 6% (defender frontline guard) = +1% -> 1.01
    expect(res.attackerMult).toBeCloseTo(1.01, 2);
    // defender: +4% (frontline guard) - 3% (attacker evasion pursuit) = +1% -> 1.01
    expect(res.defenderMult).toBeCloseTo(1.01, 2);
    expect(res.badgeLabels).toContain("연타·피신추격 +7%");
  });

  it("MOD-39: 시즌 신규 메타 전법 7종이 TACTICS_CATALOG에 모두 등재되어 시즌 훅 배지를 반환한다", () => {
    const season7 = [
      "검소한 소복",
      "사생결의",
      "자오의 묘책",
      "권력의 상징",
      "남방의 칼날",
      "용맹한 약진",
      "맹호의 걸음",
    ];
    const names = new Set(TACTICS_CATALOG.map((t) => t.name));
    for (const tacticName of season7) {
      expect(names.has(tacticName)).toBe(true);
      expect(getSeasonHookBadgesForTacticName(tacticName).length).toBeGreaterThan(0);
    }
  });
});
