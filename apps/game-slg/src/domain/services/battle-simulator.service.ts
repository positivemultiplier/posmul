import type { BattleOutcome, BattleRoundLog, GeneralEntity, PolicyCode } from "../entities/game-models";
import {
  getAptitudeMultiplier,
  getTroopCounterMultiplier,
  TROOP_SIEGE_MULTIPLIER,
  type TroopType,
} from "../value-objects/troop-type";
import { evaluateEquippedTacticEffect, POLICY_SPECS } from "./policy-and-tactics";
import {
  evaluateSquadSynergies,
  FORMATION_SPECS,
  type FormationType,
} from "./synergy-and-formation";

export interface BattleUnitInput {
  readonly name: string;
  readonly troopType: TroopType;
  readonly formation?: FormationType;
  readonly policyCode?: PolicyCode;
  readonly troops: number;
  readonly generals: ReadonlyArray<{
    readonly level: number;
    readonly bonusMight?: number;
    readonly bonusIntellect?: number;
    readonly bonusLeadership?: number;
    readonly bonusSpeed?: number;
    readonly equippedTactics?: ReadonlyArray<string>;
    readonly general: GeneralEntity;
  }>;
}

export interface BattleSimulationInput {
  readonly seed: number;
  readonly attacker: BattleUnitInput;
  readonly defender: BattleUnitInput;
  readonly isCitySiege: boolean;
}

export interface BattleSimulationResult {
  readonly outcome: BattleOutcome;
  readonly attackerLosses: number;
  readonly defenderLosses: number;
  readonly remainingAttackerTroops: number;
  readonly remainingDefenderTroops: number;
  readonly siegeDamage: number;
  readonly rounds: BattleRoundLog[];
  readonly summary: string;
}

/** 결정론적 시드 난수 생성기 (Mulberry32) — 서버 재현성 및 단위 테스트 보장 */
function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface ComputedPower {
  readonly offense: number;
  readonly defense: number;
  readonly speed: number;
  readonly skillRateBonus: number;
  readonly siegeBonus: number;
  readonly synergyNames: string[];
  readonly leadGeneral: GeneralEntity | null;
}

function computeUnitPower(unit: BattleUnitInput): ComputedPower {
  const form = FORMATION_SPECS[unit.formation ?? "BALANCED"];
  if (unit.generals.length === 0) {
    return {
      offense: 55 * form.offenseMult,
      defense: 50 * form.defenseMult,
      speed: 60,
      skillRateBonus: 0,
      siegeBonus: form.siegeMult,
      synergyNames: [],
      leadGeneral: null,
    };
  }

  const synergies = evaluateSquadSynergies(unit.generals.map((m) => m.general));
  const synOff = 1 + synergies.reduce((acc, s) => acc + s.offenseBonus, 0);
  const synDef = 1 + synergies.reduce((acc, s) => acc + s.defenseBonus, 0);
  const synSkill = synergies.reduce((acc, s) => acc + s.skillRateBonus, 0);
  const synSiege = 1 + synergies.reduce((acc, s) => acc + s.siegeBonus, 0);

  let offenseSum = 0;
  let defenseSum = 0;
  let speedSum = 0;
  let tacticOffBonus = 0;
  let tacticDefBonus = 0;
  let tacticSkillBonus = 0;

  for (const member of unit.generals) {
    const g = member.general;
    const effMight = g.might + (member.bonusMight ?? 0);
    const effInt = g.intellect + (member.bonusIntellect ?? 0);
    const effLead = g.leadership + (member.bonusLeadership ?? 0);
    const effSpd = g.speed + (member.bonusSpeed ?? 0);
    const lvBonus = 1 + (member.level - 1) * 0.035;
    const apt = getAptitudeMultiplier(g.aptitudes[unit.troopType] ?? "B");
    offenseSum += (Math.max(effMight, effInt) * 0.75 + effLead * 0.25) * apt * lvBonus;
    defenseSum += (effLead * 0.7 + effInt * 0.3) * apt * lvBonus;
    speedSum += effSpd * lvBonus;

    for (const tac of member.equippedTactics ?? []) {
      const eff = evaluateEquippedTacticEffect(tac);
      tacticOffBonus += eff.offenseBonus;
      tacticDefBonus += eff.defenseBonus;
      tacticSkillBonus += eff.skillRateBonus;
    }
  }

  const policy = POLICY_SPECS[unit.policyCode ?? "FARM_ARMY"];
  const policyDef = unit.policyCode === "FORTIFY" ? 1.12 : 1.0;

  const count = unit.generals.length;
  return {
    offense: (offenseSum / count) * form.offenseMult * synOff * (1 + tacticOffBonus) * policy.offenseMult,
    defense: (defenseSum / count) * form.defenseMult * synDef * (1 + tacticDefBonus) * policyDef,
    speed: speedSum / count,
    skillRateBonus: synSkill + tacticSkillBonus,
    siegeBonus: form.siegeMult * synSiege,
    synergyNames: synergies.map((s) => s.title),
    leadGeneral: unit.generals[0]?.general ?? null,
  };
}

/**
 * 정통 8라운드 턴제 삼국지 전투 시뮬레이터 (순수 도메인 서비스)
 */
export function simulateBattle(input: BattleSimulationInput): BattleSimulationResult {
  const rng = createSeededRng(input.seed);
  const atkPower = computeUnitPower(input.attacker);
  const defPower = computeUnitPower(input.defender);

  const atkCounter = getTroopCounterMultiplier(input.attacker.troopType, input.defender.troopType);
  const defCounter = getTroopCounterMultiplier(input.defender.troopType, input.attacker.troopType);

  let atkTroops = Math.max(1, Math.floor(input.attacker.troops));
  let defTroops = Math.max(1, Math.floor(input.defender.troops));
  const initialAtk = atkTroops;
  const initialDef = defTroops;

  const rounds: BattleRoundLog[] = [];

  const executeTurn = (round: number, side: "ATTACKER" | "DEFENDER") => {
    if (atkTroops <= 0 || defTroops <= 0) return;

    const isAtk = side === "ATTACKER";
    const actorPower = isAtk ? atkPower : defPower;
    const targetPower = isAtk ? defPower : atkPower;
    const actorTroops = isAtk ? atkTroops : defTroops;
    const counter = isAtk ? atkCounter : defCounter;

    const lead = actorPower.leadGeneral;
    let skillTriggered: string | null = null;
    let skillMult = 1.0;
    let healed = 0;

    if (lead && rng() < Math.min(0.95, lead.skillRate + actorPower.skillRateBonus)) {
      skillTriggered = lead.skillName;
      if (lead.code === "LIU_BEI" || lead.code === "HUA_TUO") {
        healed = Math.round(actorTroops * 0.08 * lead.skillPower);
        skillMult = 1.15;
      } else {
        skillMult = lead.skillPower;
      }
    }

    const troopFactor = Math.sqrt(actorTroops) * 2.1;
    const statRatio = Math.max(0.55, Math.min(1.85, actorPower.offense / Math.max(35, targetPower.defense)));
    const variance = 0.9 + rng() * 0.2;
    const rawDamage = Math.max(12, Math.round(troopFactor * statRatio * counter * skillMult * variance));

    if (isAtk) {
      defTroops = Math.max(0, defTroops - rawDamage);
      if (healed > 0) atkTroops = Math.min(initialAtk, atkTroops + healed);
    } else {
      atkTroops = Math.max(0, atkTroops - rawDamage);
      if (healed > 0) defTroops = Math.min(initialDef, defTroops + healed);
    }

    const generalName = lead ? lead.name : isAtk ? input.attacker.name : input.defender.name;
    const note = skillTriggered
      ? `${generalName}의 고유 전법 [${skillTriggered}] 발동! 피해 ${rawDamage}${healed > 0 ? `, 회복 ${healed}` : ""}`
      : `${generalName} 부대 돌격! 피해 ${rawDamage}`;

    rounds.push({
      round,
      actor: side,
      generalName,
      skillTriggered,
      damage: rawDamage,
      healed,
      attackerTroopsAfter: atkTroops,
      defenderTroopsAfter: defTroops,
      note,
    });
  };

  for (let round = 1; round <= 8; round++) {
    if (atkTroops <= 0 || defTroops <= 0) break;
    const attackerFirst = atkPower.speed >= defPower.speed;
    if (attackerFirst) {
      executeTurn(round, "ATTACKER");
      executeTurn(round, "DEFENDER");
    } else {
      executeTurn(round, "DEFENDER");
      executeTurn(round, "ATTACKER");
    }
  }

  let outcome: BattleOutcome;
  if (defTroops <= 0 && atkTroops > 0) {
    outcome = "VICTORY";
  } else if (atkTroops <= 0) {
    outcome = "DEFEAT";
  } else {
    outcome = atkTroops >= defTroops ? "DRAW" : "DEFEAT";
  }

  const attackerLosses = Math.max(0, initialAtk - atkTroops);
  const defenderLosses = Math.max(0, initialDef - defTroops);

  // 성채 공성 시 승리 부대의 잔여 병력·병종 배율로 성벽 내구도 피해 계산
  let siegeDamage = 0;
  if (input.isCitySiege && outcome === "VICTORY") {
    const siegeMult = (TROOP_SIEGE_MULTIPLIER[input.attacker.troopType] ?? 1.0) * atkPower.siegeBonus;
    const generalCount = Math.max(1, input.attacker.generals.length);
    siegeDamage = Math.max(
      80,
      Math.round((120 + generalCount * 45 + Math.sqrt(atkTroops) * 4.5) * siegeMult)
    );
  }

  const synTag = atkPower.synergyNames.length > 0 ? ` [${atkPower.synergyNames.join("·")} 발동]` : "";
  const summary =
    outcome === "VICTORY"
      ? `승리!${synTag} 적군 ${defenderLosses} 격파, 아군 손실 ${attackerLosses}${siegeDamage > 0 ? ` · 성벽 공성 피해 ${siegeDamage}` : ""}`
      : outcome === "DRAW"
        ? `무승부(8라운드 경과).${synTag} 적군 ${defenderLosses} 피해, 아군 손실 ${attackerLosses}`
        : `패배.${synTag} 아군 손실 ${attackerLosses}, 적 잔여 병력 ${defTroops}`;

  return {
    outcome,
    attackerLosses,
    defenderLosses,
    remainingAttackerTroops: atkTroops,
    remainingDefenderTroops: defTroops,
    siegeDamage,
    rounds,
    summary,
  };
}
