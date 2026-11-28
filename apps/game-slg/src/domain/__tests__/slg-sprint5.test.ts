import type { GeneralEntity, HexTileEntity, PlayerGeneralEntity } from "../entities/game-models";
import { simulateBattle } from "../services/battle-simulator.service";
import {
  calculateDailyTaxGold,
  calculateOfficerBonusPct,
  evaluateFieldStructureCombatModifiers,
  generateDeterministicGarrisonInfo,
  getAllianceTechBonuses,
  getGeneralAwakenAndTacticBonus,
  getRecommendedCounterTroop,
  getRecruitDiscountMultiplier,
  getScoutAdvantageMultiplier,
  getTacticUpgradeCost,
  isScoutReportValid,
} from "../services/slg-depth-systems";

const SAMPLE_GENERAL: GeneralEntity = {
  id: "g-zhuge",
  code: "ZHUGE_LIANG",
  name: "제갈량",
  faction: "SHU",
  rarity: 5,
  might: 45,
  intellect: 99,
  leadership: 92,
  speed: 78,
  aptitudes: { CAVALRY: "B", SHIELD: "A", ARCHER: "S", SPEAR: "S", SIEGE: "A" },
  skillName: "신기묘산",
  skillType: "ACTIVE",
  skillDesc: "적군 혼란 및 대미지",
  skillRate: 0.45,
  skillPower: 1.5,
  portraitUrl: null,
};

const SAMPLE_PG: PlayerGeneralEntity = {
  id: "pg-1",
  playerId: "p-1",
  generalId: "g-zhuge",
  level: 10,
  exp: 2400,
  stamina: 100,
  stars: 2,
  isAwakened: true,
  tacticLevel: 5,
  general: SAMPLE_GENERAL,
};

function makeTile(partial: Partial<HexTileEntity>): HexTileEntity {
  return {
    seasonId: "s-1",
    q: 10,
    r: 10,
    terrain: "FARM",
    resourceType: "FOOD",
    resourceLevel: 5,
    ownerPlayerId: null,
    ownerAllianceId: null,
    cityId: null,
    garrisonPower: 1200,
    buildingType: "NONE",
    ...partial,
  };
}

describe("Sprint 5 정통 삼국지 SLG 5대 심화 시스템", () => {
  test("정찰 시스템: 결정론적 수비군 정보, 추천 카운터 병종 및 +8% 기습 보너스 검증", () => {
    const tile = makeTile({ q: 14, r: 22, resourceLevel: 6 });
    const nowIso = "2026-11-28T05:00:00.000Z";
    const info1 = generateDeterministicGarrisonInfo({ seasonId: "season-1", tile, nowIso });
    const info2 = generateDeterministicGarrisonInfo({ seasonId: "season-1", tile, nowIso });

    expect(info1.troopType).toBe(info2.troopType);
    expect(info1.counterTroop).toBe(getRecommendedCounterTroop(info1.troopType));
    expect(isScoutReportValid(info1, new Date("2026-11-28T10:00:00.000Z").getTime())).toBe(true);
    expect(isScoutReportValid(info1, new Date("2026-11-30T10:00:00.000Z").getTime())).toBe(false);

    const counterMult = getScoutAdvantageMultiplier({
      scoutEntry: info1,
      attackerTroop: info1.counterTroop,
      nowMs: new Date("2026-11-28T10:00:00.000Z").getTime(),
    });
    expect(counterMult).toBe(1.08);
  });

  test("6대 내정관 위임 · 징병 할인 · 일일 세금 징수 계산 검증", () => {
    const pct = calculateOfficerBonusPct(SAMPLE_PG);
    expect(pct).toBeGreaterThanOrEqual(15);
    expect(pct).toBeLessThanOrEqual(38);

    const discount = getRecruitDiscountMultiplier(pct);
    expect(discount).toBeLessThan(1.0);
    expect(discount).toBeGreaterThanOrEqual(0.65);

    const baseTax = calculateDailyTaxGold({ hallLevel: 4, taxOfficerBonusPct: 0, nextAttemptIndex: 1 });
    const boostedTax = calculateDailyTaxGold({ hallLevel: 4, taxOfficerBonusPct: pct, nextAttemptIndex: 1 });
    expect(boostedTax).toBeGreaterThan(baseTax);
  });

  test("장수 각성 & 전법 연성(Lv.1~10)이 전투 시뮬레이터 공격력에 실전 반영된다", () => {
    expect(getTacticUpgradeCost(1)).toBe(120);
    expect(getTacticUpgradeCost(5)).toBe(600);

    const bonus = getGeneralAwakenAndTacticBonus({ isAwakened: true, tacticLevel: 6 });
    expect(bonus.statMultiplier).toBe(1.12);
    expect(bonus.tacticPowerMultiplier).toBeCloseTo(1.3, 2);

    const baseBattle = simulateBattle({
      seed: 777,
      isCitySiege: false,
      attacker: {
        name: "기본 부대",
        troopType: "ARCHER",
        troops: 1200,
        generals: [{ level: 10, isAwakened: false, tacticLevel: 1, general: SAMPLE_GENERAL }],
      },
      defender: { name: "수비군", troopType: "SPEAR", troops: 1400, generals: [] },
    });
    const awakenedBattle = simulateBattle({
      seed: 777,
      isCitySiege: false,
      attacker: {
        name: "각성 연성 부대",
        troopType: "ARCHER",
        troops: 1200,
        generals: [{ level: 10, isAwakened: true, tacticLevel: 8, general: SAMPLE_GENERAL }],
      },
      defender: { name: "수비군", troopType: "SPEAR", troops: 1400, generals: [] },
    });

    expect(awakenedBattle.defenderLosses).toBeGreaterThanOrEqual(baseBattle.defenderLosses);
  });

  test("연맹 기술 4종 보너스 및 야전 축성물(화살탑 +12%, 거마책 +35%) 판정 검증", () => {
    const tech = getAllianceTechBonuses({ production: 3, march_speed: 2, siege: 4, territory: 2 });
    expect(tech.productionMultiplier).toBeCloseTo(1.15, 2);
    expect(tech.marchSpeedMultiplier).toBeCloseTo(1.12, 2);
    expect(tech.siegeDamageMultiplier).toBeCloseTo(1.32, 2);
    expect(tech.bonusMaxTiles).toBe(4);

    const target = makeTile({ q: 10, r: 10, buildingType: "BARRICADE", ownerPlayerId: "enemy" });
    const allyWatchtower = makeTile({ q: 11, r: 10, buildingType: "WATCHTOWER", ownerPlayerId: "me" });
    const mods = evaluateFieldStructureCombatModifiers({
      allTiles: [target, allyWatchtower],
      targetTile: target,
      attackerPlayerId: "me",
      attackerAllianceId: null,
    });
    expect(mods.attackerWatchtowerMult).toBe(1.12);
    expect(mods.defenderBarricadeMult).toBe(1.35);
  });
});
