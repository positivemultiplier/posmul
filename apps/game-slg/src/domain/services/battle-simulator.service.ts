import type { BattleOutcome, BattleRoundLog, GeneralEntity, PolicyCode, StatusEffectCode } from "../entities/game-models";
import { getAptitudeMultiplier, getTroopCounterMultiplier, TROOP_SIEGE_MULTIPLIER, type TroopType } from "../value-objects/troop-type";
import { sumEquipmentBonuses } from "./equipment-catalog";
import { calculateWoundedRecovery, getMoraleCombatMultiplier } from "./morale-and-wounded";
import { evaluateGeneralTacticBuild } from "./general-build-guide";
import { evaluateEquippedTacticEffect, POLICY_SPECS } from "./policy-and-tactics";
import { getGeneralAwakenAndTacticBonus } from "./slg-depth-systems";
import { evaluateSquadSynergies, FORMATION_SPECS, type FormationType } from "./synergy-and-formation";
import { getKeyTacticForGeneral, getTacticByName } from "./tactics-catalog";

export interface BattleUnitInput {
  readonly name: string;
  readonly troopType: TroopType;
  readonly formation?: FormationType;
  readonly policyCode?: PolicyCode;
  readonly morale?: number;
  readonly externalOffenseMult?: number;
  readonly externalDefenseMult?: number;
  readonly externalSiegeMult?: number;
  readonly troops: number;
  readonly generals: ReadonlyArray<{
    readonly level: number;
    readonly bonusMight?: number;
    readonly bonusIntellect?: number;
    readonly bonusLeadership?: number;
    readonly bonusSpeed?: number;
    readonly isAwakened?: boolean;
    readonly tacticLevel?: number;
    readonly equippedTactics?: ReadonlyArray<string>;
    readonly equipmentCodes?: ReadonlyArray<string>;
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
  readonly woundedRecovered: number;
  readonly remainingAttackerTroops: number;
  readonly remainingDefenderTroops: number;
  readonly siegeDamage: number;
  readonly rounds: BattleRoundLog[];
  readonly summary: string;
}

/** 상태이상 12종(+재생 호환) 한글 라벨 */
export const STATUS_EFFECT_LABELS: Record<StatusEffectCode, string> = {
  BURN: "연소",
  BLEED: "출혈",
  SHIELD: "보호막",
  DISARM: "무장해제",
  SILENCE: "침묵",
  STUN: "기절",
  CONFUSE: "혼란",
  INTIMIDATE: "위협",
  WEAKEN: "허약",
  DOUBLE_STRIKE: "연격",
  PIERCE: "파어",
  CLEANSE: "정화",
  REGEN: "재생",
};

const STATUS_DURATION_TURNS = 2;

/** 장수 고유 전법 -> 부여 상태이상 매핑 */
const GENERAL_STATUS_MAP: Readonly<Record<string, StatusEffectCode>> = {
  ZHOU_YU: "BURN",
  LU_XUN: "BURN",
  HUANG_GAI: "BURN",
  ZHANG_JIAO: "BURN",
  YUAN_SHAO: "BURN",
  DONG_ZHUO: "BLEED",
  SUN_JIAN: "INTIMIDATE",
  ZHUGE_LIANG: "CONFUSE",
  SIMA_YI: "CONFUSE",
  GUO_JIA: "CONFUSE",
  DIAO_CHAN: "CONFUSE",
  JIA_XU: "CONFUSE",
  PANG_TONG: "CONFUSE",
  GUAN_YU: "DISARM",
  ZHANG_FEI: "DISARM",
  ZHANG_LIAO: "DISARM",
  LU_BU: "DISARM",
  MA_CHAO: "DISARM",
  CAO_CAO: "WEAKEN",
  SUN_QUAN: "WEAKEN",
  CHEN_GONG: "WEAKEN",
  GAN_NING: "WEAKEN",
  SUN_SHANGXIANG: "WEAKEN",
  ZHAO_YUN: "SHIELD",
  XIAHOU_DUN: "SHIELD",
  XU_CHU: "SHIELD",
  DIAN_WEI: "SHIELD",
  CAO_REN: "SHIELD",
  TAISHI_CI: "SHIELD",
  LIU_BEI: "REGEN",
  HUA_TUO: "REGEN",
  DA_QIAO: "REGEN",
  XIAO_QIAO: "REGEN",
};

/** 장착 보조 전법 -> 부여 상태이상 매핑 */
const TACTIC_STATUS_MAP: Readonly<Record<string, StatusEffectCode>> = {
  "맹렬한 화염": "BURN",
  "결사 돌진": "BURN",
  "심연의 잠룡": "CONFUSE",
  "끝없는 대응": "CONFUSE",
  "적시의 행동": "CONFUSE",
  "천군돌파": "DISARM",
  "병기 파괴": "DISARM",
  "군자의 복수": "BLEED",
  "합비 돌격진": "INTIMIDATE",
  "연환 기책": "CONFUSE",
  "응시 후발계": "BURN",
  "제왕 어영진": "SHIELD",
  "황천 뇌법": "BURN",
  "청룡 단절참": "DISARM",
  "장판 파진성": "PIERCE",
  "단기 호주행": "CLEANSE",
  "와룡 기문진": "SILENCE",
  "적벽 동남풍": "BURN",
  "도원 인덕령": "REGEN",
  "강동 제형술": "DOUBLE_STRIKE",
  "청낭 구명술": "REGEN",
  "강동 맹호돌": "INTIMIDATE",
  "사세 화공진": "BURN",
  "폭정 철혈령": "BLEED",
  "일기당천": "DISARM",
  "용맹한 삼군": "WEAKEN",
  "선봉의 사수": "SHIELD",
  "난공불락": "SHIELD",
  "음양 조화": "REGEN",
};

function isSelfBuffStatus(status: StatusEffectCode): boolean {
  return (
    status === "SHIELD" ||
    status === "REGEN" ||
    status === "DOUBLE_STRIKE" ||
    status === "PIERCE" ||
    status === "CLEANSE"
  );
}

function resolveGeneralStatus(general: GeneralEntity): StatusEffectCode {
  const mapped = GENERAL_STATUS_MAP[general.code];
  if (mapped) return mapped;
  if (general.skillType === "COMMAND") return "SHIELD";
  return general.intellect >= general.might ? "CONFUSE" : "WEAKEN";
}

function resolveTacticStatus(tacticName: string): StatusEffectCode {
  return TACTIC_STATUS_MAP[tacticName] ?? "WEAKEN";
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
  readonly buildMult: number;
  readonly morale: number;
  readonly synergyNames: string[];
  readonly equippedTactics: string[];
  readonly leadGeneral: GeneralEntity | null;
}

type ActiveStatusMap = Partial<Record<StatusEffectCode, number>>;

function decrementStatuses(statuses: ActiveStatusMap): void {
  const keys = Object.keys(statuses) as StatusEffectCode[];
  for (const key of keys) {
    const remaining = (statuses[key] ?? 0) - 1;
    if (remaining <= 0) {
      delete statuses[key];
    } else {
      statuses[key] = remaining;
    }
  }
}

function computeUnitPower(unit: BattleUnitInput): ComputedPower {
  const form = FORMATION_SPECS[unit.formation ?? "BALANCED"];
  const morale = unit.morale ?? 100;
  const moraleMult = getMoraleCombatMultiplier(morale);

  if (unit.generals.length === 0) {
    return {
      offense: 55 * form.offenseMult * moraleMult * (unit.externalOffenseMult ?? 1),
      defense: 50 * form.defenseMult * moraleMult * (unit.externalDefenseMult ?? 1),
      speed: 60,
      skillRateBonus: 0,
      siegeBonus: form.siegeMult * (unit.externalSiegeMult ?? 1),
      buildMult: 1.0,
      morale,
      synergyNames: [],
      equippedTactics: [],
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
  const equippedTactics: string[] = [];

  for (const member of unit.generals) {
    const g = member.general;
    const eqBonus = sumEquipmentBonuses(member.equipmentCodes ?? []);
    const awBonus = getGeneralAwakenAndTacticBonus({ isAwakened: member.isAwakened, tacticLevel: member.tacticLevel });
    const effMight = g.might + (member.bonusMight ?? 0) + eqBonus.mightBonus;
    const effInt = g.intellect + (member.bonusIntellect ?? 0) + eqBonus.intellectBonus;
    const effLead = g.leadership + (member.bonusLeadership ?? 0) + eqBonus.leadershipBonus;
    const effSpd = g.speed + (member.bonusSpeed ?? 0) + eqBonus.speedBonus;
    const lvBonus = (1 + (member.level - 1) * 0.035) * awBonus.statMultiplier;
    const apt = getAptitudeMultiplier(g.aptitudes[unit.troopType] ?? "B");

    const buildEval = evaluateGeneralTacticBuild(g, member.equippedTactics?.[0], member.equippedTactics?.[1]);
    offenseSum += (Math.max(effMight, effInt) * 0.75 + effLead * 0.25) * apt * lvBonus * awBonus.tacticPowerMultiplier * buildEval.offenseMultiplier;
    defenseSum += (effLead * 0.7 + effInt * 0.3) * apt * lvBonus;
    speedSum += effSpd * lvBonus;
    tacticSkillBonus += awBonus.tacticRateBonus + buildEval.skillRateBonus;

    for (const tac of member.equippedTactics ?? []) {
      equippedTactics.push(tac);
      const eff = evaluateEquippedTacticEffect(tac);
      tacticOffBonus += eff.offenseBonus;
      tacticDefBonus += eff.defenseBonus;
      tacticSkillBonus += eff.skillRateBonus;
    }
  }

  const policy = POLICY_SPECS[unit.policyCode ?? "FARM_ARMY"];
  const policyDef = unit.policyCode === "FORTIFY" ? 1.12 : 1.0;

  const count = unit.generals.length;
  const buildMult =
    unit.generals.reduce(
      (acc, m) => acc + evaluateGeneralTacticBuild(m.general, m.equippedTactics?.[0], m.equippedTactics?.[1]).offenseMultiplier,
      0
    ) / count;

  return {
    offense:
      (offenseSum / count) *
      form.offenseMult *
      synOff *
      (1 + tacticOffBonus) *
      policy.offenseMult *
      moraleMult *
      (unit.externalOffenseMult ?? 1),
    defense:
      (defenseSum / count) *
      form.defenseMult *
      synDef *
      (1 + tacticDefBonus) *
      policyDef *
      moraleMult *
      (unit.externalDefenseMult ?? 1),
    speed: speedSum / count,
    skillRateBonus: synSkill + tacticSkillBonus,
    siegeBonus: form.siegeMult * synSiege * (unit.externalSiegeMult ?? 1),
    buildMult,
    morale,
    synergyNames: synergies.map((s) => s.title),
    equippedTactics,
    leadGeneral: unit.generals[0]?.general ?? null,
  };
}

/**
 * 정통 8라운드 턴제 삼국지 전투 시뮬레이터 v2 (순수 도메인 서비스)
 * - 보물 3슬롯 스탯 합산 · 원정 사기 배율 · 상태이상 6종 · 부상병 50% 회수 지원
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

  const atkStatuses: ActiveStatusMap = {};
  const defStatuses: ActiveStatusMap = {};
  const rounds: BattleRoundLog[] = [];

  const executeTurn = (round: number, side: "ATTACKER" | "DEFENDER") => {
    if (atkTroops <= 0 || defTroops <= 0) return;

    const isAtk = side === "ATTACKER";
    const actorPower = isAtk ? atkPower : defPower;
    const targetPower = isAtk ? defPower : atkPower;
    const actorStatuses = isAtk ? atkStatuses : defStatuses;
    const targetStatuses = isAtk ? defStatuses : atkStatuses;
    const initialActor = isAtk ? initialAtk : initialDef;
    const counter = isAtk ? atkCounter : defCounter;

    let actorTroops = isAtk ? atkTroops : defTroops;
    const lead = actorPower.leadGeneral;
    const generalName = lead ? lead.name : isAtk ? input.attacker.name : input.defender.name;

    // 1. 턴 시작 지속 상태이상(화상 6% 피해 / 재생 4% 회복)
    const dotNotes: string[] = [];
    let regenHealed = 0;

    if ((actorStatuses.BURN ?? 0) > 0) {
      const burnDamage = Math.min(actorTroops, Math.max(10, Math.round(actorTroops * 0.06)));
      actorTroops = Math.max(0, actorTroops - burnDamage);
      if (isAtk) atkTroops = actorTroops;
      else defTroops = actorTroops;
      dotNotes.push(`화상 -${burnDamage}`);

      if (actorTroops <= 0) {
        decrementStatuses(actorStatuses);
        rounds.push({
          round,
          actor: side,
          generalName,
          skillTriggered: null,
          damage: 0,
          healed: 0,
          attackerTroopsAfter: atkTroops,
          defenderTroopsAfter: defTroops,
          statusApplied: null,
          statusLabel: null,
          note: `${generalName} 부대 화상 지속 피해(${burnDamage})로 궤멸!`,
        });
        return;
      }
    }

    if ((actorStatuses.REGEN ?? 0) > 0) {
      const rawRegen = Math.round(actorTroops * 0.04);
      const nextTroops = Math.min(initialActor, actorTroops + rawRegen);
      regenHealed = Math.max(0, nextTroops - actorTroops);
      actorTroops = nextTroops;
      if (isAtk) atkTroops = actorTroops;
      else defTroops = actorTroops;
      if (regenHealed > 0) dotNotes.push(`재생 +${regenHealed}`);
    }

    // 2. 고유 전법 또는 장착 보조 전법 발동 판정 + 상태이상 + [고유+키전법+상태폭발] 콤보 판정
    let skillTriggered: string | null = null;
    let skillMult = 1.0;
    let skillHealed = 0;
    let statusApplied: StatusEffectCode | null = null;
    let comboLabel: string | null = null;
    let isKeyTacticCombo = false;

    // 무장 전용 키 전법 보유 여부 확인 (고유전법 + 키전법 쌍 시너지!)
    const keyTacticSpec = lead ? getKeyTacticForGeneral(lead.code) : null;
    const hasPairedKeyTactic = Boolean(
      keyTacticSpec && actorPower.equippedTactics.includes(keyTacticSpec.name)
    );

    if (lead && rng() < Math.min(0.95, lead.skillRate + actorPower.skillRateBonus)) {
      skillTriggered = lead.skillName;
      if (lead.code === "LIU_BEI" || lead.code === "HUA_TUO") {
        skillHealed = Math.round(actorTroops * 0.08 * lead.skillPower);
        skillMult = 1.15;
      } else {
        skillMult = lead.skillPower;
      }
      statusApplied = resolveGeneralStatus(lead);
      if (hasPairedKeyTactic && keyTacticSpec) {
        isKeyTacticCombo = true;
        skillMult *= 1.18;
        if (skillHealed > 0) skillHealed = Math.round(skillHealed * 1.18);
        comboLabel = `키전법 공명 · ${keyTacticSpec.name}`;
      }
    } else if (
      actorPower.equippedTactics.length > 0 &&
      rng() < Math.min(0.75, 0.35 + actorPower.skillRateBonus * 0.5)
    ) {
      const tacticIndex = (round - 1) % actorPower.equippedTactics.length;
      const chosenTactic = actorPower.equippedTactics[tacticIndex];
      if (chosenTactic) {
        skillTriggered = chosenTactic;
        const tacticMeta = getTacticByName(chosenTactic);
        skillMult = tacticMeta ? Math.max(1.2, Math.min(1.55, tacticMeta.powerPct / 150)) : 1.25;
        statusApplied = resolveTacticStatus(chosenTactic);
        if (chosenTactic === "음양 조화" || chosenTactic === "도원 인덕령" || chosenTactic === "청낭 구명술") {
          skillHealed = Math.round(actorTroops * 0.045);
        }
        if (keyTacticSpec && chosenTactic === keyTacticSpec.name) {
          isKeyTacticCombo = true;
          skillMult *= 1.16;
          comboLabel = `키전법 해방 · ${chosenTactic}`;
        }
      }
    }

    // [Setup × Payoff] 상태이상 연쇄 폭발 콤보 판정
    let comboMult = 1.0;
    if (skillTriggered) {
      if ((targetStatuses.BURN ?? 0) > 0 && (statusApplied === "BURN" || statusApplied === "STUN" || statusApplied === "PIERCE")) {
        comboMult = 1.32;
        comboLabel = isKeyTacticCombo ? `🔥 화공 극폭발 (${comboLabel})` : "🔥 연소 폭발 콤보";
      } else if (
        ((targetStatuses.DISARM ?? 0) > 0 || (targetStatuses.CONFUSE ?? 0) > 0 || (targetStatuses.WEAKEN ?? 0) > 0) &&
        (statusApplied === "DISARM" || statusApplied === "PIERCE" || statusApplied === "DOUBLE_STRIKE" || statusApplied === "INTIMIDATE")
      ) {
        comboMult = 1.26;
        comboLabel = isKeyTacticCombo ? `⚡ 제압 극연쇄 (${comboLabel})` : "⚡ 제압 추격 콤보";
      } else if (
        ((actorStatuses.SHIELD ?? 0) > 0 || (actorStatuses.REGEN ?? 0) > 0) &&
        (statusApplied === "SHIELD" || statusApplied === "REGEN" || statusApplied === "CLEANSE")
      ) {
        skillHealed = Math.round((skillHealed || actorTroops * 0.03) * 1.25);
        comboLabel = isKeyTacticCombo ? `🛡️ 철벽 결속 (${comboLabel})` : "🛡️ 철벽 유지력 콤보";
      }
    }

    // 3. 전투 피해 계산 (병력·스탯·병종상성·전법배율·정답조합배율·상태이상·콤보 폭발 보정)
    const troopFactor = Math.sqrt(actorTroops) * 2.1;
    const statRatio = Math.max(
      0.55,
      Math.min(2.4, actorPower.offense / Math.max(35, targetPower.defense))
    );
    const variance = 0.9 + rng() * 0.2;

    let statusDamageMult = 1.0;
    if ((actorStatuses.CONFUSE ?? 0) > 0) statusDamageMult *= 0.55;
    if ((actorStatuses.DISARM ?? 0) > 0 && skillTriggered === null) statusDamageMult *= 0.45;
    if ((actorStatuses.WEAKEN ?? 0) > 0) statusDamageMult *= 0.65;
    if ((targetStatuses.SHIELD ?? 0) > 0) statusDamageMult *= 0.7;

    const rawDamage = Math.max(
      12,
      Math.round(
        troopFactor * statRatio * counter * skillMult * comboMult * actorPower.buildMult * variance * statusDamageMult
      )
    );

    if (isAtk) {
      defTroops = Math.max(0, defTroops - rawDamage);
      if (skillHealed > 0) atkTroops = Math.min(initialAtk, atkTroops + skillHealed);
    } else {
      atkTroops = Math.max(0, atkTroops - rawDamage);
      if (skillHealed > 0) defTroops = Math.min(initialDef, defTroops + skillHealed);
    }

    // 4. 기존 상태이상 턴 감쇄 후 신규 상태이상 2턴 부여
    decrementStatuses(actorStatuses);
    if (statusApplied) {
      if (isSelfBuffStatus(statusApplied)) {
        actorStatuses[statusApplied] = STATUS_DURATION_TURNS;
      } else {
        targetStatuses[statusApplied] = STATUS_DURATION_TURNS;
      }
    }

    const totalHealed = regenHealed + skillHealed;
    const statusLabel = statusApplied ? STATUS_EFFECT_LABELS[statusApplied] : null;
    const statusTag = statusLabel ? ` · [${statusLabel}] ${STATUS_DURATION_TURNS}턴 부여` : "";
    const comboTag = comboLabel ? ` · ★${comboLabel}` : "";
    const dotTag = dotNotes.length > 0 ? ` (${dotNotes.join(", ")})` : "";
    const note = skillTriggered
      ? `${generalName}의 전법 [${skillTriggered}] 발동!${comboTag} 피해 ${rawDamage}${totalHealed > 0 ? `, 회복 ${totalHealed}` : ""}${statusTag}${dotTag}`
      : `${generalName} 부대 돌격! 피해 ${rawDamage}${dotTag}`;

    rounds.push({
      round,
      actor: side,
      generalName,
      skillTriggered,
      damage: rawDamage,
      healed: totalHealed,
      attackerTroopsAfter: atkTroops,
      defenderTroopsAfter: defTroops,
      statusApplied,
      statusLabel,
      comboLabel,
      isKeyTacticCombo,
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
  const woundedRecovered = calculateWoundedRecovery(attackerLosses);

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
  const woundedTag = woundedRecovered > 0 ? ` · 부상병 ${woundedRecovered} 회수` : "";
  const summary =
    outcome === "VICTORY"
      ? `승리!${synTag} 적군 ${defenderLosses} 격파, 아군 손실 ${attackerLosses}${woundedTag}${siegeDamage > 0 ? ` · 성벽 공성 피해 ${siegeDamage}` : ""}`
      : outcome === "DRAW"
        ? `무승부(8라운드 경과).${synTag} 적군 ${defenderLosses} 피해, 아군 손실 ${attackerLosses}${woundedTag}`
        : `패배.${synTag} 아군 손실 ${attackerLosses}${woundedTag}, 적 잔여 병력 ${defTroops}`;

  return {
    outcome,
    attackerLosses,
    defenderLosses,
    woundedRecovered,
    remainingAttackerTroops: atkTroops,
    remainingDefenderTroops: defTroops,
    siegeDamage,
    rounds,
    summary,
  };
}
