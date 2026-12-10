import type {
  BattleLogPhase,
  BattleLogTacticCategory,
  BattleOutcome,
  BattleRoundLog,
  GeneralEntity,
  PolicyCode,
  StatusEffectCode,
} from "../entities/game-models";
import {
  getAptitudeMultiplier,
  getTroopCounterMultiplier,
  TROOP_SIEGE_MULTIPLIER,
  type TroopType,
} from "../value-objects/troop-type";
import { sumEquipmentBonuses } from "./equipment-catalog";
import { evaluateGeneralTacticBuild } from "./general-build-guide";
import { calculateWoundedRecovery, getMoraleCombatMultiplier } from "./morale-and-wounded";
import { evaluateEquippedTacticEffect, POLICY_SPECS } from "./policy-and-tactics";
import { getGeneralAwakenAndTacticBonus } from "./slg-depth-systems";
import {
  evaluateSquadSynergies,
  FORMATION_SPECS,
  type FormationType,
} from "./synergy-and-formation";
import {
  getKeyTacticForGeneral,
  getTacticByName,
  type TacticCatalogItem,
} from "./tactics-catalog";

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

const HARMFUL_STATUS_LIST: readonly StatusEffectCode[] = [
  "STUN",
  "SILENCE",
  "DISARM",
  "CONFUSE",
  "BURN",
  "BLEED",
  "INTIMIDATE",
  "WEAKEN",
];

/** 장수 고유 전법 -> 대표 상태이상 매핑 */
const GENERAL_STATUS_MAP: Readonly<Record<string, StatusEffectCode>> = {
  ZHOU_YU: "BURN",
  LU_XUN: "BURN",
  HUANG_GAI: "BURN",
  ZHANG_JIAO: "BURN",
  YUAN_SHAO: "BURN",
  DONG_ZHUO: "BLEED",
  SUN_JIAN: "INTIMIDATE",
  ZHUGE_LIANG: "CONFUSE",
  SIMA_YI: "SHIELD",
  GUO_JIA: "CONFUSE",
  DIAO_CHAN: "CONFUSE",
  JIA_XU: "CONFUSE",
  PANG_TONG: "CONFUSE",
  GUAN_YU: "DISARM",
  ZHANG_FEI: "INTIMIDATE",
  ZHANG_LIAO: "INTIMIDATE",
  LU_BU: "DOUBLE_STRIKE",
  MA_CHAO: "DOUBLE_STRIKE",
  CAO_CAO: "WEAKEN",
  SUN_QUAN: "DOUBLE_STRIKE",
  CHEN_GONG: "WEAKEN",
  GAN_NING: "PIERCE",
  SUN_SHANGXIANG: "PIERCE",
  ZHAO_YUN: "SHIELD",
  XIAHOU_DUN: "SHIELD",
  XU_CHU: "SHIELD",
  DIAN_WEI: "SHIELD",
  CAO_REN: "SHIELD",
  TAISHI_CI: "DOUBLE_STRIKE",
  LIU_BEI: "REGEN",
  HUA_TUO: "REGEN",
  DA_QIAO: "REGEN",
  XIAO_QIAO: "REGEN",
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

function resolveTacticPrimaryStatus(tactic: TacticCatalogItem | null): StatusEffectCode {
  return tactic?.statusKeywords[0] ?? "WEAKEN";
}

/** 결정론적 시드 난수 생성기 (Mulberry32) */
function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface ComputedMemberProfile {
  readonly slotIndex: number;
  readonly slotLabel: "주장" | "부장1" | "부장2";
  readonly general: GeneralEntity;
  readonly offense: number;
  readonly defense: number;
  readonly speed: number;
  readonly skillRateBonus: number;
  readonly buildMult: number;
  readonly equippedTacticNames: string[];
  readonly equippedCatalogItems: TacticCatalogItem[];
}

interface ComputedPower {
  readonly formationName: string;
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
  readonly members: ComputedMemberProfile[];
}

interface ActiveStatusEntry {
  turns: number;
  appliedBy: string;
}

type ActiveStatusMap = Partial<Record<StatusEffectCode, ActiveStatusEntry>>;

function decrementStatuses(statuses: ActiveStatusMap): void {
  const keys = Object.keys(statuses) as StatusEffectCode[];
  for (const key of keys) {
    const entry = statuses[key];
    if (!entry) continue;
    const remaining = entry.turns - 1;
    if (remaining <= 0) {
      delete statuses[key];
    } else {
      statuses[key] = { turns: remaining, appliedBy: entry.appliedBy };
    }
  }
}

function cleanseOneHarmfulStatus(statuses: ActiveStatusMap): StatusEffectCode | null {
  for (const code of HARMFUL_STATUS_LIST) {
    if ((statuses[code]?.turns ?? 0) > 0) {
      delete statuses[code];
      return code;
    }
  }
  return null;
}

function computeUnitPower(unit: BattleUnitInput): ComputedPower {
  const form = FORMATION_SPECS[unit.formation ?? "BALANCED"];
  const morale = unit.morale ?? 100;
  const moraleMult = getMoraleCombatMultiplier(morale);

  if (unit.generals.length === 0) {
    return {
      formationName: form.name,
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
      members: [],
    };
  }

  const allEquippedTactics = unit.generals.flatMap((m) => m.equippedTactics ?? []);
  const synergies = evaluateSquadSynergies(
    unit.generals.map((m) => m.general),
    allEquippedTactics
  );
  const synOff = 1 + synergies.reduce((acc, s) => acc + s.offenseBonus, 0);
  const synDef = 1 + synergies.reduce((acc, s) => acc + s.defenseBonus, 0);
  const synSkill = synergies.reduce((acc, s) => acc + s.skillRateBonus, 0);
  const synSiege = 1 + synergies.reduce((acc, s) => acc + s.siegeBonus, 0);

  const policy = POLICY_SPECS[unit.policyCode ?? "FARM_ARMY"];
  const policyDef = unit.policyCode === "FORTIFY" ? 1.12 : 1.0;

  let offenseSum = 0;
  let defenseSum = 0;
  let speedSum = 0;
  let tacticOffBonus = 0;
  let tacticDefBonus = 0;
  let tacticSkillBonus = 0;
  const equippedTactics: string[] = [];
  const members: ComputedMemberProfile[] = [];

  unit.generals.slice(0, 3).forEach((member, idx) => {
    const g = member.general;
    const eqBonus = sumEquipmentBonuses(member.equipmentCodes ?? []);
    const awBonus = getGeneralAwakenAndTacticBonus({
      isAwakened: member.isAwakened,
      tacticLevel: member.tacticLevel,
    });
    const effMight = g.might + (member.bonusMight ?? 0) + eqBonus.mightBonus;
    const effInt = g.intellect + (member.bonusIntellect ?? 0) + eqBonus.intellectBonus;
    const effLead = g.leadership + (member.bonusLeadership ?? 0) + eqBonus.leadershipBonus;
    const effSpd = g.speed + (member.bonusSpeed ?? 0) + eqBonus.speedBonus;
    const lvBonus = (1 + (member.level - 1) * 0.035) * awBonus.statMultiplier;
    const apt = getAptitudeMultiplier(g.aptitudes[unit.troopType] ?? "B");

    const buildEval = evaluateGeneralTacticBuild(
      g,
      member.equippedTactics?.[0],
      member.equippedTactics?.[1]
    );
    const memberBaseOff =
      (Math.max(effMight, effInt) * 0.75 + effLead * 0.25) *
      apt *
      lvBonus *
      awBonus.tacticPowerMultiplier *
      buildEval.offenseMultiplier;
    const memberBaseDef = (effLead * 0.7 + effInt * 0.3) * apt * lvBonus;
    const memberSpd = effSpd * lvBonus;

    let memberTacOff = 0;
    let memberTacDef = 0;
    let memberTacSkill = awBonus.tacticRateBonus + buildEval.skillRateBonus;
    const memberTacticNames: string[] = [];
    const memberCatalogItems: TacticCatalogItem[] = [];

    for (const tac of member.equippedTactics ?? []) {
      equippedTactics.push(tac);
      memberTacticNames.push(tac);
      const meta = getTacticByName(tac);
      if (meta) memberCatalogItems.push(meta);
      const eff = evaluateEquippedTacticEffect(tac);
      tacticOffBonus += eff.offenseBonus;
      tacticDefBonus += eff.defenseBonus;
      tacticSkillBonus += eff.skillRateBonus;
      memberTacOff += eff.offenseBonus;
      memberTacDef += eff.defenseBonus;
      memberTacSkill += eff.skillRateBonus;
    }

    offenseSum += memberBaseOff;
    defenseSum += memberBaseDef;
    speedSum += memberSpd;
    tacticSkillBonus += awBonus.tacticRateBonus + buildEval.skillRateBonus;

    const slotLabel: "주장" | "부장1" | "부장2" =
      idx === 0 ? "주장" : idx === 1 ? "부장1" : "부장2";

    members.push({
      slotIndex: idx,
      slotLabel,
      general: g,
      offense:
        memberBaseOff *
        form.offenseMult *
        synOff *
        (1 + memberTacOff) *
        policy.offenseMult *
        moraleMult *
        (unit.externalOffenseMult ?? 1),
      defense:
        memberBaseDef *
        form.defenseMult *
        synDef *
        (1 + memberTacDef) *
        policyDef *
        moraleMult *
        (unit.externalDefenseMult ?? 1),
      speed: memberSpd,
      skillRateBonus: synSkill + memberTacSkill,
      buildMult: buildEval.offenseMultiplier,
      equippedTacticNames: memberTacticNames,
      equippedCatalogItems: memberCatalogItems,
    });
  });

  const count = members.length;
  const buildMult = members.reduce((acc, m) => acc + m.buildMult, 0) / Math.max(1, count);

  return {
    formationName: form.name,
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
    members,
  };
}

/**
 * 정통 삼국지 SLG 0~8회합 3인 1부대 전투 시뮬레이터 v3.0 (순수 도메인 서비스)
 * - 제0회합(준비 회합): 진형·3인 시너지 선포 → 패시브 100% 전개 → 지휘 100% 전개
 * - 제1~8회합: 속도순 6인 전원 행동 [지속효과/지휘 트리거 → 제어(기절/침묵/무장해제) → 액티브 전법 → 일반공격(연격 2타) → 추격 전법 연쇄]
 * - tactics-catalog.ts 35종 전법의 실제 category/triggerRate/powerPct/statusKeywords/healRatio 100% 직결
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

  const pickTargetName = (enemyPower: ComputedPower, fallbackName: string): string => {
    if (enemyPower.members.length === 0) return fallbackName;
    const idx = Math.floor(rng() * enemyPower.members.length);
    return enemyPower.members[idx]?.general.name ?? fallbackName;
  };

  const applyStatus = (
    side: "ATTACKER" | "DEFENDER",
    status: StatusEffectCode,
    appliedBy: string,
    turns = STATUS_DURATION_TURNS
  ): string | null => {
    const actorStatuses = side === "ATTACKER" ? atkStatuses : defStatuses;
    const targetStatuses = side === "ATTACKER" ? defStatuses : atkStatuses;
    if (status === "CLEANSE") {
      const removed = cleanseOneHarmfulStatus(actorStatuses);
      return removed ? `${STATUS_EFFECT_LABELS[removed]} 정화` : "정화 유지";
    }
    const entry: ActiveStatusEntry = { turns, appliedBy };
    if (isSelfBuffStatus(status)) {
      actorStatuses[status] = entry;
    } else {
      targetStatuses[status] = entry;
    }
    return null;
  };

  const applyHeal = (side: "ATTACKER" | "DEFENDER", rawAmount: number): number => {
    if (rawAmount <= 0) return 0;
    const actorStatuses = side === "ATTACKER" ? atkStatuses : defStatuses;
    // 출혈(BLEED) 보유 시 치유 효율 -35% (설계서 정본 규칙!)
    const bleedPenalty = (actorStatuses.BLEED?.turns ?? 0) > 0 ? 0.65 : 1.0;
    const effHeal = Math.max(1, Math.round(rawAmount * bleedPenalty));
    if (side === "ATTACKER") {
      const next = Math.min(initialAtk, atkTroops + effHeal);
      const actual = Math.max(0, next - atkTroops);
      atkTroops = next;
      return actual;
    }
    const next = Math.min(initialDef, defTroops + effHeal);
    const actual = Math.max(0, next - defTroops);
    defTroops = next;
    return actual;
  };

  const computeHitDamage = (params: {
    readonly side: "ATTACKER" | "DEFENDER";
    readonly member: ComputedMemberProfile | null;
    readonly baseMult: number;
    readonly comboMult?: number;
    readonly forcePierce?: boolean;
  }): number => {
    const isAtk = params.side === "ATTACKER";
    const actorPower = isAtk ? atkPower : defPower;
    const targetPower = isAtk ? defPower : atkPower;
    const actorStatuses = isAtk ? atkStatuses : defStatuses;
    const targetStatuses = isAtk ? defStatuses : atkStatuses;
    const actorTroops = isAtk ? atkTroops : defTroops;
    const counter = isAtk ? atkCounter : defCounter;

    const actorCount = Math.max(1, actorPower.members.length);
    const perMemberScale = 1 / Math.pow(actorCount, 0.78);
    const troopFactor = Math.sqrt(Math.max(1, actorTroops)) * 1.45 * perMemberScale;
    const memberOffense = params.member?.offense ?? actorPower.offense;
    const memberBuildMult = params.member?.buildMult ?? actorPower.buildMult;
    const statRatio = Math.max(0.55, Math.min(2.35, memberOffense / Math.max(35, targetPower.defense)));
    const variance = 0.92 + rng() * 0.16;

    let statusMult = 1.0;
    if ((actorStatuses.CONFUSE?.turns ?? 0) > 0) statusMult *= 0.6;
    if ((actorStatuses.WEAKEN?.turns ?? 0) > 0) statusMult *= 0.65;
    if ((targetStatuses.INTIMIDATE?.turns ?? 0) > 0) statusMult *= 1.15;
    const hasPierce = params.forcePierce || (actorStatuses.PIERCE?.turns ?? 0) > 0;
    if ((targetStatuses.SHIELD?.turns ?? 0) > 0 && !hasPierce) {
      statusMult *= 0.7;
    }

    const dmg = Math.max(
      8,
      Math.round(
        troopFactor *
          statRatio *
          counter *
          params.baseMult *
          (params.comboMult ?? 1.0) *
          memberBuildMult *
          variance *
          statusMult
      )
    );
    if (isAtk) defTroops = Math.max(0, defTroops - dmg);
    else atkTroops = Math.max(0, atkTroops - dmg);
    return dmg;
  };

  const evaluateComboTrigger = (params: {
    readonly side: "ATTACKER" | "DEFENDER";
    readonly generalName: string;
    readonly statusApplied: StatusEffectCode | null;
    readonly isKeyTacticCombo: boolean;
    readonly baseComboLabel: string | null;
  }): { readonly comboMult: number; readonly comboLabel: string | null; readonly bonusHealMult: number } => {
    const actorStatuses = params.side === "ATTACKER" ? atkStatuses : defStatuses;
    const targetStatuses = params.side === "ATTACKER" ? defStatuses : atkStatuses;
    const burnEntry = targetStatuses.BURN;
    const ctrlEntry =
      targetStatuses.DISARM ??
      targetStatuses.CONFUSE ??
      targetStatuses.SILENCE ??
      targetStatuses.INTIMIDATE ??
      targetStatuses.WEAKEN;
    const sustainEntry = actorStatuses.SHIELD ?? actorStatuses.REGEN;

    if (
      burnEntry &&
      burnEntry.turns > 0 &&
      (params.statusApplied === "BURN" || params.statusApplied === "STUN" || params.statusApplied === "PIERCE")
    ) {
      const isPartner = burnEntry.appliedBy !== params.generalName;
      return {
        comboMult: isPartner ? 1.38 : 1.32,
        comboLabel: isPartner
          ? `🔥 합동 화공폭발 (${burnEntry.appliedBy}→${params.generalName})`
          : params.isKeyTacticCombo
            ? `🔥 화공 극폭발 (${params.baseComboLabel})`
            : "🔥 연소 폭발 콤보",
        bonusHealMult: 1.0,
      };
    }

    if (
      ctrlEntry &&
      ctrlEntry.turns > 0 &&
      (params.statusApplied === "DISARM" ||
        params.statusApplied === "PIERCE" ||
        params.statusApplied === "DOUBLE_STRIKE" ||
        params.statusApplied === "INTIMIDATE" ||
        params.statusApplied === "STUN")
    ) {
      const isPartner = ctrlEntry.appliedBy !== params.generalName;
      return {
        comboMult: isPartner ? 1.32 : 1.25,
        comboLabel: isPartner
          ? `⚡ 협공 제압추격 (${ctrlEntry.appliedBy}→${params.generalName})`
          : params.isKeyTacticCombo
            ? `⚡ 제압 극연쇄 (${params.baseComboLabel})`
            : "⚡ 제압 추격 콤보",
        bonusHealMult: 1.0,
      };
    }

    if (
      sustainEntry &&
      sustainEntry.turns > 0 &&
      (params.statusApplied === "SHIELD" || params.statusApplied === "REGEN" || params.statusApplied === "CLEANSE")
    ) {
      const isPartner = sustainEntry.appliedBy !== params.generalName;
      return {
        comboMult: 1.0,
        comboLabel: isPartner
          ? `🛡️ 동료 철벽결속 (${sustainEntry.appliedBy}→${params.generalName})`
          : params.isKeyTacticCombo
            ? `🛡️ 철벽 결속 (${params.baseComboLabel})`
            : "🛡️ 철벽 유지력 콤보",
        bonusHealMult: isPartner ? 1.3 : 1.2,
      };
    }

    return { comboMult: 1.0, comboLabel: params.baseComboLabel, bonusHealMult: 1.0 };
  };

  const pushLog = (params: {
    readonly round: number;
    readonly actor: "ATTACKER" | "DEFENDER";
    readonly generalName: string;
    readonly targetName?: string | null;
    readonly phase: BattleLogPhase;
    readonly tacticCategory: BattleLogTacticCategory;
    readonly skillTriggered: string | null;
    readonly damage: number;
    readonly healed: number;
    readonly statusApplied?: StatusEffectCode | null;
    readonly comboLabel?: string | null;
    readonly isKeyTacticCombo?: boolean;
    readonly note: string;
  }) => {
    rounds.push({
      round: params.round,
      actor: params.actor,
      generalName: params.generalName,
      targetName: params.targetName ?? null,
      phase: params.phase,
      tacticCategory: params.tacticCategory,
      skillTriggered: params.skillTriggered,
      damage: params.damage,
      healed: params.healed,
      attackerTroopsAfter: atkTroops,
      defenderTroopsAfter: defTroops,
      statusApplied: params.statusApplied ?? null,
      statusLabel: params.statusApplied ? STATUS_EFFECT_LABELS[params.statusApplied] : null,
      comboLabel: params.comboLabel ?? null,
      isKeyTacticCombo: params.isKeyTacticCombo ?? false,
      note: params.note,
    });
  };

  // ============================================================================
  // 제0회합 (준비 회합): 진형·시너지 선포 → 패시브 100% 전개 → 지휘 100% 전개
  // ============================================================================
  const runPrepPhase = (side: "ATTACKER" | "DEFENDER") => {
    const power = side === "ATTACKER" ? atkPower : defPower;
    const unitName = side === "ATTACKER" ? input.attacker.name : input.defender.name;
    const leadName = power.leadGeneral?.name ?? unitName;

    // 1. 진형 & 3인 부대 시너지 선포
    if (power.synergyNames.length > 0) {
      pushLog({
        round: 0,
        actor: side,
        generalName: leadName,
        phase: "PREP",
        tacticCategory: "시너지",
        skillTriggered: `${power.formationName} · ${power.synergyNames[0]}`,
        damage: 0,
        healed: 0,
        note: `[준비] ${unitName} ${power.formationName} 전개! 발동 시너지: ${power.synergyNames.join(" · ")}`,
      });
    }

    // 2. 패시브 전법 100% 전개 (고유 PASSIVE + 장착 패시브)
    for (const member of power.members) {
      if (member.general.skillType === "PASSIVE") {
        const st = resolveGeneralStatus(member.general);
        applyStatus(side, st, member.general.name, 3);
        pushLog({
          round: 0,
          actor: side,
          generalName: member.general.name,
          phase: "PREP",
          tacticCategory: "패시브",
          skillTriggered: member.general.skillName,
          damage: 0,
          healed: 0,
          statusApplied: st,
          note: `[${member.slotLabel}] ${member.general.name}의 고유 패시브 [${member.general.skillName}] 상시 발동! (${STATUS_EFFECT_LABELS[st]} 전개)`,
        });
      }
      for (const tac of member.equippedCatalogItems) {
        if (tac.category !== "패시브") continue;
        const st = resolveTacticPrimaryStatus(tac);
        applyStatus(side, st, member.general.name, 3);
        const keySpec = getKeyTacticForGeneral(member.general.code);
        const isKey = Boolean(keySpec && keySpec.name === tac.name);
        pushLog({
          round: 0,
          actor: side,
          generalName: member.general.name,
          phase: "PREP",
          tacticCategory: "패시브",
          skillTriggered: tac.name,
          damage: 0,
          healed: 0,
          statusApplied: st,
          isKeyTacticCombo: isKey,
          comboLabel: isKey ? `키전법 상시개방 · ${tac.name}` : null,
          note: `[${member.slotLabel}] ${member.general.name}의 패시브 [${tac.name}] 상시 적용! (${STATUS_EFFECT_LABELS[st]} · 발동률/능력 강화)`,
        });
      }
    }

    // 3. 지휘 전법 100% 전개 (고유 COMMAND + 장착 지휘)
    for (const member of power.members) {
      if (member.general.skillType === "COMMAND") {
        const st = resolveGeneralStatus(member.general);
        applyStatus(side, st, member.general.name, 3);
        pushLog({
          round: 0,
          actor: side,
          generalName: member.general.name,
          phase: "PREP",
          tacticCategory: "지휘",
          skillTriggered: member.general.skillName,
          damage: 0,
          healed: 0,
          statusApplied: st,
          note: `[${member.slotLabel}] ${member.general.name}의 고유 지휘 [${member.general.skillName}] 전개! [${STATUS_EFFECT_LABELS[st]}] 3회합 부여`,
        });
      }
      for (const tac of member.equippedCatalogItems) {
        if (tac.category !== "지휘") continue;
        const st = resolveTacticPrimaryStatus(tac);
        applyStatus(side, st, member.general.name, 3);
        const keySpec = getKeyTacticForGeneral(member.general.code);
        const isKey = Boolean(keySpec && keySpec.name === tac.name);
        pushLog({
          round: 0,
          actor: side,
          generalName: member.general.name,
          phase: "PREP",
          tacticCategory: "지휘",
          skillTriggered: tac.name,
          damage: 0,
          healed: 0,
          statusApplied: st,
          isKeyTacticCombo: isKey,
          comboLabel: isKey ? `키전법 지휘개방 · ${tac.name}` : null,
          note: `[${member.slotLabel}] ${member.general.name}의 지휘 [${tac.name}] 100% 발동! [${STATUS_EFFECT_LABELS[st]}] 부여`,
        });
      }
    }
  };

  runPrepPhase("ATTACKER");
  runPrepPhase("DEFENDER");

  // ============================================================================
  // 제1회합 ~ 제8회합: 속도순 6인 전원 행동
  // ============================================================================
  const turnQueue: Array<{ side: "ATTACKER" | "DEFENDER"; member: ComputedMemberProfile | null; speed: number }> = [];
  if (atkPower.members.length > 0) {
    for (const m of atkPower.members) turnQueue.push({ side: "ATTACKER", member: m, speed: m.speed });
  } else {
    turnQueue.push({ side: "ATTACKER", member: null, speed: atkPower.speed });
  }
  if (defPower.members.length > 0) {
    for (const m of defPower.members) turnQueue.push({ side: "DEFENDER", member: m, speed: m.speed });
  } else {
    turnQueue.push({ side: "DEFENDER", member: null, speed: defPower.speed });
  }
  turnQueue.sort((a, b) => (b.speed !== a.speed ? b.speed - a.speed : a.side === "ATTACKER" ? -1 : 1));

  const executeMemberRound = (
    round: number,
    side: "ATTACKER" | "DEFENDER",
    member: ComputedMemberProfile | null,
    isFirstSideActionInRound: boolean
  ) => {
    if (atkTroops <= 0 || defTroops <= 0) return;

    const isAtk = side === "ATTACKER";
    const actorPower = isAtk ? atkPower : defPower;
    const enemyPower = isAtk ? defPower : atkPower;
    const actorStatuses = isAtk ? atkStatuses : defStatuses;
    const enemyFallbackName = isAtk ? input.defender.name : input.attacker.name;
    const general = member?.general ?? null;
    const generalName = general ? general.name : isAtk ? input.attacker.name : input.defender.name;
    const roleTag = member ? `[${member.slotLabel}] ` : "";
    const actorCount = Math.max(1, actorPower.members.length);
    const perMemberScale = 1 / Math.pow(actorCount, 0.78);

    // 1. 회합 개시 지속 효과 (연소/출혈 피해 · 재생 회복) — 진영당 회합 최초 1회
    if (isFirstSideActionInRound) {
      if ((actorStatuses.BURN?.turns ?? 0) > 0) {
        const curTroops = isAtk ? atkTroops : defTroops;
        const burnDmg = Math.min(curTroops, Math.max(10, Math.round(curTroops * 0.055)));
        if (isAtk) atkTroops = Math.max(0, atkTroops - burnDmg);
        else defTroops = Math.max(0, defTroops - burnDmg);
        pushLog({
          round,
          actor: side,
          generalName,
          phase: "DOT",
          tacticCategory: "지속",
          skillTriggered: "연소 지속피해",
          damage: 0,
          healed: 0,
          note: `${generalName} 부대 [연소] 화상 -${burnDmg} 지속 피해`,
        });
        if (atkTroops <= 0 || defTroops <= 0) return;
      }

      if ((actorStatuses.BLEED?.turns ?? 0) > 0) {
        const curTroops = isAtk ? atkTroops : defTroops;
        const bleedDmg = Math.min(curTroops, Math.max(8, Math.round(curTroops * 0.04)));
        if (isAtk) atkTroops = Math.max(0, atkTroops - bleedDmg);
        else defTroops = Math.max(0, defTroops - bleedDmg);
        pushLog({
          round,
          actor: side,
          generalName,
          phase: "DOT",
          tacticCategory: "지속",
          skillTriggered: "출혈 지속피해",
          damage: 0,
          healed: 0,
          note: `${generalName} 부대 [출혈] 지속 피해 -${bleedDmg} (치유 -35%)`,
        });
        if (atkTroops <= 0 || defTroops <= 0) return;
      }

      if ((actorStatuses.REGEN?.turns ?? 0) > 0) {
        const curTroops = isAtk ? atkTroops : defTroops;
        const healed = applyHeal(side, Math.round(curTroops * 0.038));
        if (healed > 0) {
          pushLog({
            round,
            actor: side,
            generalName,
            phase: "DOT",
            tacticCategory: "지속",
            skillTriggered: "재생 회복",
            damage: 0,
            healed,
            note: `${generalName} 부대 [재생] 재생 +${healed} 회복`,
          });
        }
      }
    }

    // 2. 무장별 회합 트리거 지휘/패시브 전법 발동 (예: 2·4회합 장판 파진성/사세 화공진, 4회합+ 응시 후발계, 매 회합 치유 지휘)
    if (member) {
      for (const tac of member.equippedCatalogItems) {
        if (atkTroops <= 0 || defTroops <= 0) return;
        const isEvenTurnCommand =
          (tac.name === "장판 파진성" || tac.name === "사세 화공진") &&
          (round === 2 || round === 4 || round === 6);
        const isLateBurstCommand = tac.name === "응시 후발계" && round >= 4;
        const isHealCommand = tac.category === "지휘" && tac.healRatio > 0;
        const isCleansePassive = tac.name === "단기 호주행" && rng() < 0.45;

        if (isEvenTurnCommand || isLateBurstCommand) {
          const st = resolveTacticPrimaryStatus(tac);
          const targetName = pickTargetName(enemyPower, enemyFallbackName);
          const combo = evaluateComboTrigger({
            side,
            generalName,
            statusApplied: st,
            isKeyTacticCombo: Boolean(tac.isKeyTacticOf === member.general.code),
            baseComboLabel: tac.isKeyTacticOf === member.general.code ? `키전법 발동 · ${tac.name}` : null,
          });
          const dmg = computeHitDamage({
            side,
            member,
            baseMult: Math.max(1.15, tac.powerPct / 135),
            comboMult: combo.comboMult,
            forcePierce: st === "PIERCE",
          });
          applyStatus(side, st, generalName);
          pushLog({
            round,
            actor: side,
            generalName,
            targetName,
            phase: "START",
            tacticCategory: "지휘",
            skillTriggered: tac.name,
            damage: dmg,
            healed: 0,
            statusApplied: st,
            comboLabel: combo.comboLabel,
            isKeyTacticCombo: tac.isKeyTacticOf === member.general.code,
            note: `${roleTag}${generalName}의 지휘 [${tac.name}] 회합 발동! → ${targetName} 피해 ${dmg} · [${STATUS_EFFECT_LABELS[st]}] 부여`,
          });
        } else if (isHealCommand) {
          const curTroops = isAtk ? atkTroops : defTroops;
          const healed = applyHeal(side, Math.round(curTroops * tac.healRatio * perMemberScale));
          const cleanseText =
            tac.statusKeywords.includes("CLEANSE") && rng() < 0.4
              ? applyStatus(side, "CLEANSE", generalName)
              : null;
          if (healed > 0) {
            pushLog({
              round,
              actor: side,
              generalName,
              phase: "START",
              tacticCategory: "지휘",
              skillTriggered: tac.name,
              damage: 0,
              healed,
              statusApplied: "REGEN",
              note: `${roleTag}${generalName}의 지휘 [${tac.name}] 아군 병력 +${healed} 회복${cleanseText ? ` (${cleanseText})` : ""}`,
            });
          }
        } else if (isCleansePassive) {
          const removed = cleanseOneHarmfulStatus(actorStatuses);
          applyStatus(side, "SHIELD", generalName, 2);
          pushLog({
            round,
            actor: side,
            generalName,
            phase: "START",
            tacticCategory: "패시브",
            skillTriggered: tac.name,
            damage: 0,
            healed: 0,
            statusApplied: removed ? "CLEANSE" : "SHIELD",
            note: `${roleTag}${generalName}의 패시브 [${tac.name}] 발동! ${removed ? `[${STATUS_EFFECT_LABELS[removed]}] 정화 + ` : ""}[보호막] 형성`,
          });
        }
      }

      // 고유 지휘 치유(유비·화타·대교) 매 회합 회복
      if (
        member.general.skillType === "COMMAND" &&
        (member.general.code === "LIU_BEI" || member.general.code === "HUA_TUO" || member.general.code === "DA_QIAO")
      ) {
        const curTroops = isAtk ? atkTroops : defTroops;
        const healed = applyHeal(side, Math.round(curTroops * 0.055 * member.general.skillPower * perMemberScale));
        const cleanseText = rng() < 0.4 ? applyStatus(side, "CLEANSE", generalName) : null;
        if (healed > 0) {
          pushLog({
            round,
            actor: side,
            generalName,
            phase: "START",
            tacticCategory: "고유",
            skillTriggered: member.general.skillName,
            damage: 0,
            healed,
            statusApplied: "REGEN",
            note: `${roleTag}${generalName}의 고유 지휘 [${member.general.skillName}] 병력 +${healed} 치유${cleanseText ? ` · ${cleanseText}` : ""}`,
          });
        }
      }
    }

    if (atkTroops <= 0 || defTroops <= 0) return;

    // 3. 기절(STUN) 하드 제어 체크
    if ((actorStatuses.STUN?.turns ?? 0) > 0) {
      pushLog({
        round,
        actor: side,
        generalName,
        phase: "START",
        tacticCategory: "지속",
        skillTriggered: null,
        damage: 0,
        healed: 0,
        note: `${roleTag}${generalName} [기절] 상태로 이번 회합 행동 불가!`,
      });
      return;
    }

    const memberSkillBonus = member?.skillRateBonus ?? actorPower.skillRateBonus;
    const keyTacticSpec = general ? getKeyTacticForGeneral(general.code) : null;
    const hasPairedKeyTactic = Boolean(
      keyTacticSpec && actorPower.equippedTactics.includes(keyTacticSpec.name)
    );

    // 4. 액티브 전법 페이즈 (고유 액티브 + 장착 액티브 전법 각각 판정!)
    const isSilenced = (actorStatuses.SILENCE?.turns ?? 0) > 0;
    if (isSilenced) {
      pushLog({
        round,
        actor: side,
        generalName,
        phase: "ACTIVE",
        tacticCategory: "지속",
        skillTriggered: null,
        damage: 0,
        healed: 0,
        note: `${roleTag}${generalName} [침묵] 상태로 액티브 전법 시전 봉쇄!`,
      });
    } else if (general && member) {
      // 4-1. 고유 액티브 전법 (또는 지휘·패시브 외 고유 전법)
      if (
        general.skillType === "ACTIVE" &&
        rng() < Math.min(0.92, general.skillRate + memberSkillBonus)
      ) {
        const st = resolveGeneralStatus(general);
        const targetName = pickTargetName(enemyPower, enemyFallbackName);
        const baseComboLabel =
          hasPairedKeyTactic && keyTacticSpec ? `키전법 공명 · ${keyTacticSpec.name}` : null;
        const combo = evaluateComboTrigger({
          side,
          generalName,
          statusApplied: st,
          isKeyTacticCombo: hasPairedKeyTactic,
          baseComboLabel,
        });
        const keyMult = hasPairedKeyTactic ? 1.18 : 1.0;
        let healed = 0;
        let dmg = 0;
        if (general.code === "LIU_BEI" || general.code === "HUA_TUO" || general.code === "DA_QIAO") {
          const curTroops = isAtk ? atkTroops : defTroops;
          healed = applyHeal(
            side,
            Math.round(curTroops * 0.08 * general.skillPower * keyMult * combo.bonusHealMult * perMemberScale)
          );
          dmg = computeHitDamage({ side, member, baseMult: 0.75 * keyMult, comboMult: combo.comboMult });
        } else {
          dmg = computeHitDamage({
            side,
            member,
            baseMult: general.skillPower * keyMult,
            comboMult: combo.comboMult,
            forcePierce: st === "PIERCE",
          });
        }
        applyStatus(side, st, generalName);
        pushLog({
          round,
          actor: side,
          generalName,
          targetName,
          phase: "ACTIVE",
          tacticCategory: "고유",
          skillTriggered: general.skillName,
          damage: dmg,
          healed,
          statusApplied: st,
          comboLabel: combo.comboLabel,
          isKeyTacticCombo: hasPairedKeyTactic,
          note: `${roleTag}${generalName} 고유 전법 [${general.skillName}] 발동! → ${targetName} 피해 ${dmg}${healed > 0 ? `, 회복 +${healed}` : ""} · [${STATUS_EFFECT_LABELS[st]}]${combo.comboLabel ? ` ★${combo.comboLabel}` : ""}`,
        });
        if (atkTroops <= 0 || defTroops <= 0) return;
      }

      // 4-2. 장착 액티브 전법 (tactics-catalog.ts 실제 triggerRate/powerPct/statusKeywords 적용!)
      for (const tac of member.equippedCatalogItems) {
        if (atkTroops <= 0 || defTroops <= 0) return;
        if (tac.category !== "액티브") continue;
        const rate = Math.min(0.88, tac.triggerRate / 100 + memberSkillBonus * 0.65);
        if (rng() >= rate) continue;

        const st = resolveTacticPrimaryStatus(tac);
        const targetName = pickTargetName(enemyPower, enemyFallbackName);
        const isKey = Boolean(tac.isKeyTacticOf && tac.isKeyTacticOf === general.code);
        const combo = evaluateComboTrigger({
          side,
          generalName,
          statusApplied: st,
          isKeyTacticCombo: isKey,
          baseComboLabel: isKey ? `키전법 해방 · ${tac.name}` : null,
        });
        const powerMult = Math.max(1.1, tac.powerPct / 140) * (isKey ? 1.15 : 1.0);
        const dmg = computeHitDamage({
          side,
          member,
          baseMult: powerMult,
          comboMult: combo.comboMult,
          forcePierce: tac.statusKeywords.includes("PIERCE"),
        });
        const curTroops = isAtk ? atkTroops : defTroops;
        const healed =
          tac.healRatio > 0
            ? applyHeal(side, Math.round(curTroops * tac.healRatio * combo.bonusHealMult * perMemberScale))
            : 0;
        for (const kw of tac.statusKeywords) {
          applyStatus(side, kw, generalName);
        }
        pushLog({
          round,
          actor: side,
          generalName,
          targetName,
          phase: "ACTIVE",
          tacticCategory: "액티브",
          skillTriggered: tac.name,
          damage: dmg,
          healed,
          statusApplied: st,
          comboLabel: combo.comboLabel,
          isKeyTacticCombo: isKey,
          note: `${roleTag}${generalName} 액티브 [${tac.name}] 시전! → ${targetName} 피해 ${dmg}${healed > 0 ? `, 회복 +${healed}` : ""} · [${STATUS_EFFECT_LABELS[st]}]${combo.comboLabel ? ` ★${combo.comboLabel}` : ""}`,
        });
      }
    }

    if (atkTroops <= 0 || defTroops <= 0) return;

    // 5. 일반 공격 + 추격 전법 연쇄 페이즈 (무장해제 시 차단, 연격 시 2회 타격 + 추격 2회 찬스!)
    if ((actorStatuses.DISARM?.turns ?? 0) > 0) {
      pushLog({
        round,
        actor: side,
        generalName,
        phase: "NORMAL",
        tacticCategory: "평타",
        skillTriggered: null,
        damage: 0,
        healed: 0,
        note: `${roleTag}${generalName} [무장해제] 상태로 일반 공격 불가!`,
      });
      return;
    }

    const attackCount = (actorStatuses.DOUBLE_STRIKE?.turns ?? 0) > 0 ? 2 : 1;
    const pursuitTactics = member
      ? member.equippedCatalogItems.filter((t) => t.category === "추격")
      : [];

    for (let hit = 1; hit <= attackCount; hit++) {
      if (atkTroops <= 0 || defTroops <= 0) return;
      const targetName = pickTargetName(enemyPower, enemyFallbackName);
      const normalDmg = computeHitDamage({
        side,
        member,
        baseMult: hit === 2 ? 0.85 : 0.92,
      });
      pushLog({
        round,
        actor: side,
        generalName,
        targetName,
        phase: "NORMAL",
        tacticCategory: "평타",
        skillTriggered: hit === 2 ? "연격 추가타" : null,
        damage: normalDmg,
        healed: 0,
        note: `${roleTag}${generalName} ${hit === 2 ? "[연격] 추가 일반공격" : "일반 공격"} → ${targetName} 피해 ${normalDmg}`,
      });

      // 일반 공격 직후 장착 추격 전법 판정!
      for (const ptac of pursuitTactics) {
        if (atkTroops <= 0 || defTroops <= 0) return;
        const pRate = Math.min(0.85, ptac.triggerRate / 100 + memberSkillBonus * 0.5);
        if (rng() >= pRate) continue;

        const st = resolveTacticPrimaryStatus(ptac);
        const isKey = Boolean(general && ptac.isKeyTacticOf === general.code);
        const combo = evaluateComboTrigger({
          side,
          generalName,
          statusApplied: st,
          isKeyTacticCombo: isKey,
          baseComboLabel: isKey ? `키전법 추격 · ${ptac.name}` : null,
        });
        const pDmg = computeHitDamage({
          side,
          member,
          baseMult: Math.max(1.05, ptac.powerPct / 150) * (isKey ? 1.15 : 1.0),
          comboMult: combo.comboMult,
          forcePierce: ptac.statusKeywords.includes("PIERCE"),
        });
        for (const kw of ptac.statusKeywords) {
          applyStatus(side, kw, generalName);
        }
        pushLog({
          round,
          actor: side,
          generalName,
          targetName,
          phase: "PURSUIT",
          tacticCategory: "추격",
          skillTriggered: ptac.name,
          damage: pDmg,
          healed: 0,
          statusApplied: st,
          comboLabel: combo.comboLabel,
          isKeyTacticCombo: isKey,
          note: `${roleTag}${generalName} 추격 [${ptac.name}] 연쇄 발동! → ${targetName} 피해 ${pDmg} · [${STATUS_EFFECT_LABELS[st]}]${combo.comboLabel ? ` ★${combo.comboLabel}` : ""}`,
        });
      }
    }
  };

  let lastRoundReached = 0;
  for (let round = 1; round <= 8; round++) {
    if (atkTroops <= 0 || defTroops <= 0) break;
    lastRoundReached = round;
    let atkDidFirst = false;
    let defDidFirst = false;

    for (const item of turnQueue) {
      if (atkTroops <= 0 || defTroops <= 0) break;
      const isFirst = item.side === "ATTACKER" ? !atkDidFirst : !defDidFirst;
      if (item.side === "ATTACKER") atkDidFirst = true;
      else defDidFirst = true;
      executeMemberRound(round, item.side, item.member, isFirst);
    }

    decrementStatuses(atkStatuses);
    decrementStatuses(defStatuses);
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

  let siegeDamage = 0;
  if (input.isCitySiege && outcome === "VICTORY") {
    const siegeMult = (TROOP_SIEGE_MULTIPLIER[input.attacker.troopType] ?? 1.0) * atkPower.siegeBonus;
    const generalCount = Math.max(1, input.attacker.generals.length);
    siegeDamage = Math.max(
      80,
      Math.round((120 + generalCount * 45 + Math.sqrt(atkTroops) * 4.5) * siegeMult)
    );
  }

  const synTag = atkPower.synergyNames.length > 0 ? ` [${atkPower.synergyNames.slice(0, 3).join("·")}]` : "";
  const woundedTag = woundedRecovered > 0 ? ` · 부상병 ${woundedRecovered} 회수` : "";
  const roundTag = `(${lastRoundReached}회합 교전)`;
  const summary =
    outcome === "VICTORY"
      ? `승리! ${roundTag}${synTag} 적군 ${defenderLosses} 격파, 아군 손실 ${attackerLosses}${woundedTag}${siegeDamage > 0 ? ` · 성벽 공성 피해 ${siegeDamage}` : ""}`
      : outcome === "DRAW"
        ? `무승부 ${roundTag}.${synTag} 적군 ${defenderLosses} 피해, 아군 손실 ${attackerLosses}${woundedTag}`
        : `패배 ${roundTag}.${synTag} 아군 손실 ${attackerLosses}${woundedTag}, 적 잔여 병력 ${defTroops}`;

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
