import {
  evaluateFactionTacticEligibility,
  OFFICIAL_FACTION_TACTICS,
} from "@/domain/services/cheongyeol-advanced-troops";
import {
  estimateArrivalSupply,
  evaluateLowTroopsPenalty,
  evaluateOfficialSupplyPenalty,
  evaluateSquadFactionAndTroopBonus,
  OFFICIAL_FORMATIONS_8,
  resolveLandDevelopmentBattle,
  resolveLandDevelopmentPlan,
  resolveOfficialFormation,
} from "@/domain/services/cheongyeol-rules";
import { SLG_PROFESSIONS } from "@/domain/services/pioneering-rules";
import {
  evaluateOfficialFormationCombatMult,
  LEGACY_TO_OFFICIAL_FORMATION,
  OFFICIAL_TO_LEGACY_FORMATION,
} from "@/domain/services/synergy-and-formation";

describe("cheongyeol-rules (Official S1 Supply, Low-Troops, Synergy, Land Development & 8 Formations SSOT)", () => {
  test("evaluates official supply thresholds (80 -> -25%, 40 -> -50%)", () => {
    expect(evaluateOfficialSupplyPenalty(100).damageMultiplier).toBe(1.0);
    expect(evaluateOfficialSupplyPenalty(80).damageMultiplier).toBe(1.0);
    expect(evaluateOfficialSupplyPenalty(79).damageMultiplier).toBe(0.75);
    expect(evaluateOfficialSupplyPenalty(40).damageMultiplier).toBe(0.75);
    expect(evaluateOfficialSupplyPenalty(39).damageMultiplier).toBe(0.5);

    expect(estimateArrivalSupply({ distanceFromSupplyOrigin: 5 })).toBe(100);
    expect(estimateArrivalSupply({ distanceFromSupplyOrigin: 12, hasForwardDepot: true })).toBe(100);
    expect(estimateArrivalSupply({ distanceFromSupplyOrigin: 15, hasForwardDepot: false })).toBe(60);
  });

  test("evaluates <50% troop penalty (-20% damage) and faction/troop synergy bonuses", () => {
    const low = evaluateLowTroopsPenalty(2400, 5000);
    expect(low.isPenalized).toBe(true);
    expect(low.damageMultiplier).toBe(0.8);

    const healthy = evaluateLowTroopsPenalty(3000, 5000);
    expect(healthy.isPenalized).toBe(false);
    expect(healthy.damageMultiplier).toBe(1.0);

    const syn = evaluateSquadFactionAndTroopBonus({
      sameFactionCount: 3,
      troopType: "SPEAR",
      sameTroopCount: 3,
    });
    expect(syn.factionStatBonusPct).toBe(10);
    expect(syn.troopDamageDealtBonusPct).toBe(3);
    expect(syn.troopDamageTakenReductionPct).toBe(2);
  });

  test("enforces official land development rules (Lv.2~3->7, Lv.4~5->8, inner-city blocked, limit 15/23)", () => {
    const lv3 = resolveLandDevelopmentPlan({
      resourceLevel: 3,
      currentDevelopedCount: 2,
      isLogisticsProfession: false,
    });
    expect(lv3.canDevelop).toBe(true);
    expect(lv3.targetLevel).toBe(7);
    expect(lv3.maxLimit).toBe(15);

    const lv5 = resolveLandDevelopmentPlan({
      resourceLevel: 5,
      currentDevelopedCount: 15,
      isLogisticsProfession: true,
    });
    expect(lv5.canDevelop).toBe(true);
    expect(lv5.targetLevel).toBe(8);
    expect(lv5.maxLimit).toBe(23);

    const innerBlocked = resolveLandDevelopmentPlan({
      resourceLevel: 3,
      isInnerCity: true,
      currentDevelopedCount: 0,
    });
    expect(innerBlocked.canDevelop).toBe(false);

    const limitBlocked = resolveLandDevelopmentPlan({
      resourceLevel: 4,
      currentDevelopedCount: 15,
      isLogisticsProfession: false,
    });
    expect(limitBlocked.canDevelop).toBe(false);

    const battle = resolveLandDevelopmentBattle({
      q: 58,
      r: 62,
      plan: lv3,
      myPlayerId: "p1",
      myPlayerName: "주공",
      squadName: "1군단",
      squadTroops: 8000,
      squadMaxTroops: 8000,
      squadTroopType: "CAVALRY",
      supplyPoints: 100,
      nowMs: 1_766_700_000_000,
    });
    expect(battle.battleReport.rounds.length).toBeGreaterThan(0);
    expect(battle.battleReport.telemetry?.v3Replay).toBeDefined();
  });

  test("defines all 8 official formations with exact 100% hit-rate sum, mappers, and 6-profession skills", () => {
    expect(OFFICIAL_FORMATIONS_8).toHaveLength(8);
    for (const f of OFFICIAL_FORMATIONS_8) {
      expect(f.slots).toHaveLength(3);
      const hitSum = f.slots.reduce((acc, s) => acc + s.hitRatePct, 0);
      expect(hitSum).toBe(100);
      const mult = evaluateOfficialFormationCombatMult(f.id);
      expect(mult.offenseMult).toBeGreaterThanOrEqual(1.0);
      expect(mult.defenseMult).toBeGreaterThanOrEqual(1.0);
    }

    expect(LEGACY_TO_OFFICIAL_FORMATION.BALANCED).toBe("LINE");
    expect(OFFICIAL_TO_LEGACY_FORMATION.WINNOW).toBe("CRANE_WING");

    const winnow = resolveOfficialFormation("WINNOW");
    expect(winnow.name).toBe("기형진");
    expect(winnow.frontDamageTakenReductionPct).toBe(6);
    expect(winnow.backDamageDealtBonusPct).toBe(12);

    const square = resolveOfficialFormation("SQUARE");
    expect(square.name).toBe("방원진");
    expect(square.backComboRateBonusPct).toBe(40);

    const fish = resolveOfficialFormation("FISH_SCALE");
    expect(fish.name).toBe("어린진");
    expect(fish.frontDodgeBonusPct).toBe(12);
    expect(fish.backCritAndStrategyBonusPct).toBe(8);

    expect(SLG_PROFESSIONS).toHaveLength(6);
    for (const p of SLG_PROFESSIONS) {
      expect(p.signatureSkill.length).toBeGreaterThan(2);
    }
  });

  test("evaluates #5413 4대 진영 전법 and 이적령(진영 변환) eligibility", () => {
    expect(Object.keys(OFFICIAL_FACTION_TACTICS)).toHaveLength(4);
    const shuActive = evaluateFactionTacticEligibility(["SHU", "SHU", "SHU"]);
    expect(shuActive.status).toBe("ACTIVE");
    expect(shuActive.tactic?.name).toBe("촉의 의지");

    const weiTransfer = evaluateFactionTacticEligibility(["WEI", "WEI", "WU"]);
    expect(weiTransfer.status).toBe("TRANSFER_READY");
    expect(weiTransfer.transferCandidate).toBe(true);
    expect(weiTransfer.tactic?.name).toBe("위의 출정");

    const mixed = evaluateFactionTacticEligibility(["SHU", "WEI", "WU"]);
    expect(mixed.status).toBe("INACTIVE");
  });
});
