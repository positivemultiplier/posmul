import type { BattleTelemetry } from "../entities/game-models";
import {
  buildBattleReportThreeSecVerdict,
  getRecommendedCounterTroop,
} from "../services/battle-report-verdict";
import type { TroopType } from "../value-objects/troop-type";

function makeTelemetry(params: {
  attackerTroop: TroopType;
  defenderTroop: TroopType;
  attackerLosses: number;
  defenderLosses: number;
  attackerMorale?: number;
}): BattleTelemetry {
  return {
    totalRounds: 4,
    meritEarned: 180,
    attacker: {
      name: "아군 1부대",
      formationCode: "FISH_SCALE",
      formationName: "어린진",
      morale: params.attackerMorale ?? 95,
      initialTroops: 3000,
      remainingTroops: Math.max(0, 3000 - params.attackerLosses),
      losses: params.attackerLosses,
      synergyNames: [],
    },
    defender: {
      name: "적군 수비대",
      formationCode: "CRANE_WING",
      formationName: "학익진",
      morale: 90,
      initialTroops: 3000,
      remainingTroops: Math.max(0, 3000 - params.defenderLosses),
      losses: params.defenderLosses,
      synergyNames: [],
    },
    units: [
      {
        unitKey: "atk-1",
        side: "ATTACKER",
        slotIndex: 0,
        code: "ZHAO_YUN",
        name: "조운",
        faction: "SHU",
        rarity: 5,
        level: 20,
        troopType: params.attackerTroop,
        portraitUrl: null,
        equipmentCodes: [],
        initialTroops: 3000,
        remainingTroops: Math.max(0, 3000 - params.attackerLosses),
        deadTroops: Math.round(params.attackerLosses * 0.4),
        woundedTroops: Math.round(params.attackerLosses * 0.6),
        isEliminated: params.attackerLosses >= 3000,
        totalDamage: 2400,
        tacticDamage: 1200,
        normalDamage: 1200,
        damageTaken: params.attackerLosses,
        totalHealed: 0,
        healedReceived: 0,
        defenseCount: 2,
        tactics: [],
        statusInflicted: {},
        statusReceived: {},
      },
      {
        unitKey: "def-1",
        side: "DEFENDER",
        slotIndex: 0,
        code: "XIAHOU_DUN",
        name: "하후돈",
        faction: "WEI",
        rarity: 5,
        level: 20,
        troopType: params.defenderTroop,
        portraitUrl: null,
        equipmentCodes: [],
        initialTroops: 3000,
        remainingTroops: Math.max(0, 3000 - params.defenderLosses),
        deadTroops: Math.round(params.defenderLosses * 0.4),
        woundedTroops: Math.round(params.defenderLosses * 0.6),
        isEliminated: params.defenderLosses >= 3000,
        totalDamage: 1200,
        tacticDamage: 600,
        normalDamage: 600,
        damageTaken: params.defenderLosses,
        totalHealed: 0,
        healedReceived: 0,
        defenseCount: 1,
        tactics: [],
        statusInflicted: {},
        statusReceived: {},
      },
    ],
    turns: [],
  };
}

describe("buildBattleReportThreeSecVerdict (3초 전투 리포트 전략 진단)", () => {
  test("창병이 기병을 상대하면 상성 유리(+18%)와 압승 교환비를 표시한다", () => {
    const verdict = buildBattleReportThreeSecVerdict({
      outcome: "VICTORY",
      telemetry: makeTelemetry({
        attackerTroop: "SPEAR",
        defenderTroop: "CAVALRY",
        attackerLosses: 400,
        defenderLosses: 1200,
      }),
    });

    expect(verdict.counterRelation).toBe("ADVANTAGE");
    expect(verdict.counterBadgeText).toContain("+18%");
    expect(verdict.exchangeGrade).toBe("DOMINANT");
    expect(verdict.exchangeBadgeText).toBe("교환비 3.0:1");
    expect(verdict.actionHint).toBeNull();
  });

  test("기병이 창병을 상대하면 상성 열세(-15%)와 궁병 교체 처방을 제시한다", () => {
    const verdict = buildBattleReportThreeSecVerdict({
      outcome: "DEFEAT",
      telemetry: makeTelemetry({
        attackerTroop: "CAVALRY",
        defenderTroop: "SPEAR",
        attackerLosses: 1500,
        defenderLosses: 600,
      }),
    });

    expect(verdict.counterRelation).toBe("DISADVANTAGE");
    expect(verdict.counterBadgeText).toContain("-15%");
    expect(verdict.exchangeGrade).toBe("UNFAVORABLE");
    expect(verdict.recommendedCounterTroop).toBe("ARCHER");
    expect(verdict.actionHint).toContain("궁병");
  });

  test("공성 병기 야전 투입 시 열세 경고와 교체 가이드를 안내한다", () => {
    const verdict = buildBattleReportThreeSecVerdict({
      outcome: "DEFEAT",
      telemetry: makeTelemetry({
        attackerTroop: "SIEGE",
        defenderTroop: "SHIELD",
        attackerLosses: 1000,
        defenderLosses: 200,
      }),
      siegeDamage: 0,
    });

    expect(verdict.counterRelation).toBe("SIEGE_MISMATCH");
    expect(verdict.actionHint).toContain("기병");
  });

  test("무손실 승리 및 사기 저하 처방과 4대 병종 카운터 매핑이 정확하다", () => {
    const perfect = buildBattleReportThreeSecVerdict({
      outcome: "VICTORY",
      telemetry: makeTelemetry({
        attackerTroop: "ARCHER",
        defenderTroop: "SPEAR",
        attackerLosses: 0,
        defenderLosses: 800,
      }),
    });
    expect(perfect.exchangeGrade).toBe("PERFECT");
    expect(perfect.exchangeBadgeText).toBe("무손실 완승");

    const lowMorale = buildBattleReportThreeSecVerdict({
      outcome: "DRAW",
      telemetry: makeTelemetry({
        attackerTroop: "SPEAR",
        defenderTroop: "SPEAR",
        attackerLosses: 500,
        defenderLosses: 500,
        attackerMorale: 55,
      }),
    });
    expect(lowMorale.actionHint).toContain("사기 저하");

    expect(getRecommendedCounterTroop("CAVALRY")).toBe("SPEAR");
    expect(getRecommendedCounterTroop("SPEAR")).toBe("ARCHER");
    expect(getRecommendedCounterTroop("ARCHER")).toBe("SHIELD");
    expect(getRecommendedCounterTroop("SHIELD")).toBe("CAVALRY");
  });
});
