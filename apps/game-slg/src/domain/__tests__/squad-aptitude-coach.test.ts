import type { PlayerGeneralEntity } from "../entities/game-models";
import { evaluateSquadTroopAptitude } from "../services/squad-aptitude-coach";
import type { AptitudeRank, TroopType } from "../value-objects/troop-type";

function makePg(
  name: string,
  aptitudes: Record<TroopType, AptitudeRank>
): PlayerGeneralEntity {
  return {
    id: `pg-${name}`,
    playerId: "p-1",
    generalId: `g-${name}`,
    level: 20,
    exp: 0,
    stamina: 100,
    stars: 1,
    equippedTactic1: null,
    equippedTactic2: null,
    general: {
      id: `g-${name}`,
      code: name.toUpperCase(),
      name,
      faction: "SHU",
      rarity: 5,
      might: 95,
      intellect: 75,
      leadership: 90,
      speed: 85,
      aptitudes,
      skillName: "청룡언월",
      skillType: "ACTIVE",
      skillDesc: "강력한 일격",
      skillRate: 45,
      skillPower: 220,
      portraitUrl: null,
    },
  };
}

describe("evaluateSquadTroopAptitude (부대 병종 적성 코칭 & 최적 병종 추천)", () => {
  const guanYu = makePg("관우", {
    CAVALRY: "A",
    SHIELD: "A",
    ARCHER: "C",
    SPEAR: "S",
    SIEGE: "B",
  });
  const zhangFei = makePg("장비", {
    CAVALRY: "A",
    SHIELD: "S",
    ARCHER: "C",
    SPEAR: "S",
    SIEGE: "B",
  });
  const zhaoYun = makePg("조운", {
    CAVALRY: "S",
    SHIELD: "A",
    ARCHER: "B",
    SPEAR: "S",
    SIEGE: "B",
  });

  test("창병 S/S/S 편성은 평균 120% 최적 상태로 판정하고 전환 제안을 띄우지 않는다", () => {
    const report = evaluateSquadTroopAptitude({
      slotGenerals: [guanYu, zhangFei, zhaoYun],
      currentTroop: "SPEAR",
    });

    expect(report.avgEfficiencyPct).toBe(120);
    expect(report.lowAptitudeNames).toHaveLength(0);
    expect(report.shouldSuggestSwitch).toBe(false);
    expect(report.bestFieldTroop).toBe("SPEAR");
  });

  test("창병 특화 3인을 궁병(C/C/B)으로 두면 저적성 경고와 창병(120%) 전환을 제안한다", () => {
    const report = evaluateSquadTroopAptitude({
      slotGenerals: [guanYu, zhangFei, zhaoYun],
      currentTroop: "ARCHER",
    });

    expect(report.avgEfficiencyPct).toBe(75);
    expect(report.lowAptitudeNames).toEqual(["관우(C)", "장비(C)", "조운(B)"]);
    expect(report.shouldSuggestSwitch).toBe(true);
    expect(report.bestFieldTroop).toBe("SPEAR");
    expect(report.bestFieldAvgPct).toBe(120);
  });

  test("공성 병기(SIEGE) 선택 시에는 야전 적성 불일치 경고를 띄우지 않고 공성 특화로 안내한다", () => {
    const report = evaluateSquadTroopAptitude({
      slotGenerals: [guanYu, zhangFei, zhaoYun],
      currentTroop: "SIEGE",
    });

    expect(report.isSiegeMode).toBe(true);
    expect(report.shouldSuggestSwitch).toBe(false);
    expect(report.statusLabel).toContain("공성 병기 특화");
  });

  test("빈 부대 슬롯도 안전하게 기본값을 반환한다", () => {
    const report = evaluateSquadTroopAptitude({
      slotGenerals: [null, null, null],
      currentTroop: "CAVALRY",
    });

    expect(report.items).toHaveLength(0);
    expect(report.shouldSuggestSwitch).toBe(false);
  });
});
