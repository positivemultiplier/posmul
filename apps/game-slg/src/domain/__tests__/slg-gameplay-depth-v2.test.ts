import {
  evaluateReserveTroopRisk,
  resolveTileGarrisonPreset,
} from "@/domain/services/tile-defender-tiers";
import {
  canUnlockDoctrine,
  DOCTRINE_CATALOG,
  DOCTRINE_UNLOCK_LEVEL,
  getDoctrineCombatBonus,
  swapGeneralExperience,
} from "@/domain/services/general-progression";
import {
  calculateDuplicateOverflowReward,
  FAIR_CAP_MAX_STARS,
  GACHA_MULTI20_GOLD_COST,
  rollGachaGenerals,
} from "@/domain/services/gacha-policy";
import { simulateBattle } from "@/domain/services/battle-simulator.service";
import type { GeneralEntity } from "@/domain/entities/game-models";

function makeTestGeneral(code: string, name: string, rarity = 5): GeneralEntity {
  return {
    id: `gen-${code}`,
    code,
    name,
    faction: "SHU",
    rarity,
    might: 90,
    intellect: 75,
    leadership: 88,
    speed: 82,
    aptitudes: { CAVALRY: "S", SHIELD: "A", ARCHER: "B", SPEAR: "A", SIEGE: "C" },
    skillName: "선봉 돌파",
    skillType: "ACTIVE",
    skillDesc: "적군에게 강력한 피해를 입힙니다.",
    skillRate: 0.4,
    skillPower: 1.5,
    portraitUrl: null,
  };
}

describe("SLG Gameplay Depth v2 (토지 난이도 · 예비병 경고 · 경험치 치환 · Lv.20 병법 · 20연차)", () => {
  test("Lv.4~10 토지는 결정론적 수비군 난이도 프리셋을 반환하고 Lv.3 이하는 null을 반환한다", () => {
    expect(resolveTileGarrisonPreset({ q: 10, r: 10, resourceLevel: 3 })).toBeNull();

    const p1 = resolveTileGarrisonPreset({ q: 12, r: 14, resourceLevel: 7 });
    const p2 = resolveTileGarrisonPreset({ q: 12, r: 14, resourceLevel: 7 });
    expect(p1).not.toBeNull();
    expect(p1).toEqual(p2);
    expect(["EASY", "NORMAL", "HARD"]).toContain(p1?.difficulty);
  });

  test("예비병 고갈 위험도 평가는 손실 비율 및 잔여 예비병 기준으로 SAFE/CAUTION/CRITICAL을 구분한다", () => {
    const safe = evaluateReserveTroopRisk({
      expectedLoss: 150,
      currentReserveTroops: 2000,
      squadTroops: 1000,
    });
    expect(safe.level).toBe("SAFE");

    const caution = evaluateReserveTroopRisk({
      expectedLoss: 350,
      currentReserveTroops: 1000,
      squadTroops: 1000,
    });
    expect(caution.level).toBe("CAUTION");

    const critical = evaluateReserveTroopRisk({
      expectedLoss: 600,
      currentReserveTroops: 800,
      squadTroops: 1000,
    });
    expect(critical.level).toBe("CRITICAL");
    expect(critical.postBattleReserve).toBe(200);
  });

  test("투프런(2+1) 무손실 경험치 치환은 두 장수의 EXP와 레벨을 정확히 맞교환한다", () => {
    const swapped = swapGeneralExperience(
      { id: "pg-pioneer", exp: 3500, level: 15 },
      { id: "pg-carry", exp: 0, level: 1 }
    );
    expect(swapped.sourceAfter).toEqual({ id: "pg-pioneer", exp: 0, level: 1 });
    expect(swapped.targetAfter).toEqual({ id: "pg-carry", exp: 3500, level: 15 });
    expect(swapped.expDelta).toBe(3500);

    expect(() =>
      swapGeneralExperience(
        { id: "pg-same", exp: 1000, level: 5 },
        { id: "pg-same", exp: 1000, level: 5 }
      )
    ).toThrow();
  });

  test("Lv.20 병법 특성은 20레벨 미만에서는 미적용되고 20레벨 이상에서 전투 보정치를 제공한다", () => {
    expect(DOCTRINE_CATALOG.length).toBeGreaterThanOrEqual(6);
    expect(canUnlockDoctrine(DOCTRINE_UNLOCK_LEVEL - 1)).toBe(false);
    expect(canUnlockDoctrine(DOCTRINE_UNLOCK_LEVEL)).toBe(true);

    const lockedBonus = getDoctrineCombatBonus("GUJEON_STEADY", 19);
    expect(lockedBonus).toEqual({ offenseBonus: 0, defenseBonus: 0, skillRateBonus: 0 });

    const unlockedBonus = getDoctrineCombatBonus("GUJEON_STEADY", 20);
    expect(unlockedBonus.defenseBonus).toBeGreaterThan(0);

    const hero = makeTestGeneral("ZHAO_YUN", "조운", 5);
    const enemy = makeTestGeneral("DENG_AI", "등애", 4);
    const battleWithDoctrine = simulateBattle({
      seed: 20261221,
      isCitySiege: false,
      attacker: {
        name: "1군",
        troopType: "CAVALRY",
        troops: 1000,
        generals: [{ level: 22, doctrineCode: "BLITZ_VANGUARD", general: hero }],
      },
      defender: {
        name: "수비군",
        troopType: "SHIELD",
        troops: 1000,
        generals: [{ level: 20, general: enemy }],
      },
    });
    expect(battleWithDoctrine.rounds.length).toBeGreaterThan(0);
  });

  test("20연차 고속 등용은 정확히 20장을 추첨하고 할인 금화(3,600)를 청구하며 2★ 초과 중복은 전법점·치장 게이지로 전환된다", () => {
    const pool = [
      makeTestGeneral("LU_BU", "여포", 5),
      makeTestGeneral("GUAN_YU", "관우", 5),
      makeTestGeneral("ZHANG_FEI", "장비", 4),
      makeTestGeneral("ZHOU_CANG", "주창", 3),
    ];

    const outcome = rollGachaGenerals({
      pool,
      rolls: 20,
      currentPityCount: 0,
      seed: 2026,
      bannerId: "WARRIOR_PICKUP",
    });
    expect(outcome.pickedGenerals).toHaveLength(20);
    expect(outcome.goldCost).toBe(GACHA_MULTI20_GOLD_COST);

    const underCap = calculateDuplicateOverflowReward(FAIR_CAP_MAX_STARS - 1, 5);
    expect(underCap.convertedToOverflow).toBe(false);

    const overCap = calculateDuplicateOverflowReward(FAIR_CAP_MAX_STARS, 5);
    expect(overCap.convertedToOverflow).toBe(true);
    expect(overCap.tacticPoints).toBe(240);
    expect(overCap.cosmeticAuraGauge).toBe(25);
  });
});
