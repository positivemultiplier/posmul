import type {
  BattleLogPhase,
  BattleLogTacticCategory,
  BattleOutcome,
  BattleRoundLog,
  BattleTacticTelemetry,
  BattleTelemetry,
  BattleTurnSnapshot,
  BattleTurnUnitPoint,
  BattleUnitTelemetry,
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
import { getDoctrineCombatBonus } from "./general-progression";
import { evaluateGeneralTacticBuild } from "./general-build-guide";
import { calculateWoundedRecovery, getMoraleCombatMultiplier } from "./morale-and-wounded";
import { applyEarlyLoopLossCaps } from "./player-loop-config";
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
import type { CheongyeolTerrainId, CheongyeolWeatherId } from "./cheongyeol-arena-merit-weather";
import type { CheongyeolBuffId, CheongyeolDebuffId } from "./cheongyeol-status-effects";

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
    readonly doctrineCode?: string | null;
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
  /** 초반 15분 보호 구간 여부 (기본 true: 승리 5~20% · 패배 25~40% 상한 · 전멸 없음) */
  readonly isEarlySession?: boolean;
  /** B-5 · B-6 · B-7 단일 출처: 출진 전 승률·예상 손실과 동일한 공격 총전력 */
  readonly unifiedAttackPower?: number;
  /** B-5 · B-6 · B-7 단일 출처: 출진 전 승률·예상 손실과 동일한 수비 총전력 */
  readonly unifiedDefenderPower?: number;
  /** 천하결전 공식 야간(01~02시)/심야(02~08시) 전투 보호 판정용 현지 시각(0~23) */
  readonly battleHour?: number;
  /** 천하결전 공식 상태이상 11종 · 버프 9종 실전 전투 직결 입력 */
  readonly attackerDebuffs?: ReadonlyArray<CheongyeolDebuffId>;
  readonly attackerBuffs?: ReadonlyArray<CheongyeolBuffId>;
  readonly defenderDebuffs?: ReadonlyArray<CheongyeolDebuffId>;
  readonly defenderBuffs?: ReadonlyArray<CheongyeolBuffId>;
  /** 천하결전 공식 전장 날씨 4종 · 지형 4종 보정 */
  readonly weather?: CheongyeolWeatherId;
  readonly terrain?: CheongyeolTerrainId;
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
  readonly telemetry: BattleTelemetry;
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

function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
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
    if (remaining <= 0) delete statuses[key];
    else statuses[key] = { turns: remaining, appliedBy: entry.appliedBy };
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

interface MutableTacticStat {
  readonly slot: "INNATE" | "SUB1" | "SUB2";
  readonly name: string;
  readonly category: BattleLogTacticCategory;
  readonly level: number;
  casts: number;
  damage: number;
  healed: number;
}

interface CombatantRuntime {
  readonly unitKey: string;
  readonly side: "ATTACKER" | "DEFENDER";
  readonly slotIndex: number;
  readonly slotLabel: "주장" | "부장1" | "부장2";
  readonly general: GeneralEntity;
  readonly level: number;
  readonly troopType: TroopType;
  readonly equipmentCodes: string[];
  readonly offense: number;
  readonly defense: number;
  readonly speed: number;
  readonly skillRateBonus: number;
  readonly buildMult: number;
  readonly equippedCatalogItems: TacticCatalogItem[];
  readonly initialTroops: number;
  remainingTroops: number;
  isEliminated: boolean;
  totalDamage: number;
  tacticDamage: number;
  normalDamage: number;
  damageTaken: number;
  totalHealed: number;
  healedReceived: number;
  defenseCount: number;
  readonly statuses: ActiveStatusMap;
  readonly tactics: MutableTacticStat[];
  readonly statusInflicted: Record<string, number>;
  readonly statusReceived: Record<string, number>;
  turnDamageDealt: number;
  turnDamageTaken: number;
  turnHealed: number;
  turnSkillsCast: string[];
}

interface ComputedSideRuntime {
  readonly side: "ATTACKER" | "DEFENDER";
  readonly unitName: string;
  readonly formationCode: FormationType;
  readonly formationName: string;
  readonly morale: number;
  readonly siegeBonus: number;
  readonly synergyNames: string[];
  readonly allEquippedTactics: string[];
  readonly initialTroops: number;
  readonly members: CombatantRuntime[];
}

function makeFallbackGeneral(unitName: string): GeneralEntity {
  return {
    id: `fallback-${unitName}`,
    code: "NPC_GARRISON",
    name: unitName,
    faction: "QUN",
    rarity: 3,
    might: 60,
    intellect: 55,
    leadership: 60,
    speed: 60,
    skillName: "수비 진형",
    skillType: "PASSIVE",
    skillRate: 0.3,
    skillPower: 1.05,
    skillDesc: "기본 방어 진형",
    portraitUrl: null,
    aptitudes: { CAVALRY: "B", SHIELD: "B", ARCHER: "B", SPEAR: "B", SIEGE: "C" },
  };
}

function buildSideRuntime(side: "ATTACKER" | "DEFENDER", unit: BattleUnitInput): ComputedSideRuntime {
  const formCode: FormationType = unit.formation ?? "BALANCED";
  const form = FORMATION_SPECS[formCode];
  const morale = unit.morale ?? 100;
  const moraleMult = getMoraleCombatMultiplier(morale);
  const totalTroops = Math.max(1, Math.floor(unit.troops));

  const rawMembers =
    unit.generals.length > 0
      ? unit.generals.slice(0, 3)
      : [{ level: 10, general: makeFallbackGeneral(unit.name) }];

  const allEquippedTactics = rawMembers.flatMap((m) => m.equippedTactics ?? []);
  const synergies = evaluateSquadSynergies(
    rawMembers.map((m) => m.general),
    allEquippedTactics
  );
  const synOff = 1 + synergies.reduce((acc, s) => acc + s.offenseBonus, 0);
  const synDef = 1 + synergies.reduce((acc, s) => acc + s.defenseBonus, 0);
  const synSkill = synergies.reduce((acc, s) => acc + s.skillRateBonus, 0);
  const synSiege = 1 + synergies.reduce((acc, s) => acc + s.siegeBonus, 0);

  const policy = POLICY_SPECS[unit.policyCode ?? "FARM_ARMY"];
  const policyDef = unit.policyCode === "FORTIFY" ? 1.12 : 1.0;

  const count = rawMembers.length;
  const baseShare = Math.floor(totalTroops / count);
  const remainder = totalTroops - baseShare * count;

  const members: CombatantRuntime[] = rawMembers.map((member, idx) => {
    const g = member.general;
    const eqCodes = [...(member.equipmentCodes ?? [])];
    const eqBonus = sumEquipmentBonuses(eqCodes);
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

    const doctrineBonus = getDoctrineCombatBonus(member.doctrineCode, member.level);
    let tacOff = doctrineBonus.offenseBonus;
    let tacDef = doctrineBonus.defenseBonus;
    let tacSkill = awBonus.tacticRateBonus + buildEval.skillRateBonus + doctrineBonus.skillRateBonus;
    const catalogItems: TacticCatalogItem[] = [];
    for (const tac of member.equippedTactics ?? []) {
      const meta = getTacticByName(tac);
      if (meta) catalogItems.push(meta);
      const eff = evaluateEquippedTacticEffect(tac);
      tacOff += eff.offenseBonus;
      tacDef += eff.defenseBonus;
      tacSkill += eff.skillRateBonus;
    }

    const tacticLv = member.tacticLevel ?? Math.min(10, Math.max(1, Math.ceil(member.level / 3)));
    const innateCat: BattleLogTacticCategory =
      g.skillType === "COMMAND" ? "지휘" : g.skillType === "PASSIVE" ? "패시브" : "고유";
    const tacticStats: MutableTacticStat[] = [
      { slot: "INNATE", name: g.skillName, category: innateCat, level: tacticLv, casts: 0, damage: 0, healed: 0 },
    ];
    const sub1Name = member.equippedTactics?.[0];
    if (sub1Name) {
      const m1 = getTacticByName(sub1Name);
      tacticStats.push({
        slot: "SUB1",
        name: sub1Name,
        category: m1?.category ?? "액티브",
        level: tacticLv,
        casts: 0,
        damage: 0,
        healed: 0,
      });
    }
    const sub2Name = member.equippedTactics?.[1];
    if (sub2Name) {
      const m2 = getTacticByName(sub2Name);
      tacticStats.push({
        slot: "SUB2",
        name: sub2Name,
        category: m2?.category ?? "액티브",
        level: tacticLv,
        casts: 0,
        damage: 0,
        healed: 0,
      });
    }

    const myInitialTroops = baseShare + (idx === 0 ? remainder : 0);
    const slotLabel: "주장" | "부장1" | "부장2" = idx === 0 ? "주장" : idx === 1 ? "부장1" : "부장2";

    return {
      unitKey: `${side === "ATTACKER" ? "ATK" : "DEF"}_${idx}`,
      side,
      slotIndex: idx,
      slotLabel,
      general: g,
      level: member.level,
      troopType: unit.troopType,
      equipmentCodes: eqCodes,
      offense:
        memberBaseOff *
        form.offenseMult *
        synOff *
        (1 + tacOff) *
        policy.offenseMult *
        moraleMult *
        (unit.externalOffenseMult ?? 1),
      defense:
        memberBaseDef *
        form.defenseMult *
        synDef *
        (1 + tacDef) *
        policyDef *
        moraleMult *
        (unit.externalDefenseMult ?? 1),
      speed: effSpd * lvBonus,
      skillRateBonus: synSkill + tacSkill,
      buildMult: buildEval.offenseMultiplier,
      equippedCatalogItems: catalogItems,
      initialTroops: myInitialTroops,
      remainingTroops: myInitialTroops,
      isEliminated: false,
      totalDamage: 0,
      tacticDamage: 0,
      normalDamage: 0,
      damageTaken: 0,
      totalHealed: 0,
      healedReceived: 0,
      defenseCount: 0,
      statuses: {},
      tactics: tacticStats,
      statusInflicted: {},
      statusReceived: {},
      turnDamageDealt: 0,
      turnDamageTaken: 0,
      turnHealed: 0,
      turnSkillsCast: [],
    };
  });

  return {
    side,
    unitName: unit.name,
    formationCode: formCode,
    formationName: form.name,
    morale,
    siegeBonus: form.siegeMult * synSiege * (unit.externalSiegeMult ?? 1),
    synergyNames: synergies.map((s) => s.title),
    allEquippedTactics,
    initialTroops: totalTroops,
    members,
  };
}

/**
 * 정통 삼국지 SLG 6인 개별 병력·상태이상·0~8회합·4탭 전황 텔레메트리 전투 시뮬레이터 v4.0
 * - 주장·부장1·부장2 6인 각자의 개별 병력(HP) 및 개별 상태이상 추적 (주장 궤멸 시 즉시 승패 확정)
 * - 제0회합(포진/준비) → 제1~8회합 [지속/지휘 트리거 → 제어 → 액티브 → 평타(연격) → 추격 연쇄]
 * - 전황 4탭(전투결과 3vs3 / 6인 통계 매트릭스 / 좌우 2컬럼 회합정보 / 4종 꺾은선 도표) 실데이터 100% 산출
 */
export function simulateBattle(input: BattleSimulationInput): BattleSimulationResult {
  const rng = createSeededRng(input.seed);
  const atkSide = buildSideRuntime("ATTACKER", input.attacker);
  const defSide = buildSideRuntime("DEFENDER", input.defender);

  const atkCounter = getTroopCounterMultiplier(input.attacker.troopType, input.defender.troopType);
  const defCounter = getTroopCounterMultiplier(input.defender.troopType, input.attacker.troopType);

  const rounds: BattleRoundLog[] = [];
  const turns: BattleTurnSnapshot[] = [];

  const getSideTroops = (side: ComputedSideRuntime): number =>
    side.members.reduce((sum, m) => sum + m.remainingTroops, 0);

  const getAliveMembers = (side: ComputedSideRuntime): CombatantRuntime[] =>
    side.members.filter((m) => !m.isEliminated && m.remainingTroops > 0);

  const isSideDefeated = (side: ComputedSideRuntime): boolean => {
    const commander = side.members[0];
    if (commander && (commander.isEliminated || commander.remainingTroops <= 0)) return true;
    return getAliveMembers(side).length === 0;
  };

  const pickEnemyTargets = (enemySide: ComputedSideRuntime, count = 1): CombatantRuntime[] => {
    const alive = getAliveMembers(enemySide);
    if (alive.length === 0) return [];
    if (count >= alive.length) return alive;
    const pool = [...alive];
    const picked: CombatantRuntime[] = [];
    for (let i = 0; i < count && pool.length > 0; i++) {
      const idx = Math.floor(rng() * pool.length);
      const chosen = pool.splice(idx, 1)[0];
      if (chosen) picked.push(chosen);
    }
    return picked;
  };

  const pickLowestHpAlly = (allySide: ComputedSideRuntime): CombatantRuntime | null => {
    const alive = getAliveMembers(allySide);
    if (alive.length === 0) return null;
    return [...alive].sort(
      (a, b) => a.remainingTroops / Math.max(1, a.initialTroops) - b.remainingTroops / Math.max(1, b.initialTroops)
    )[0]!;
  };

  const findTacticStat = (actor: CombatantRuntime, skillName: string | null): MutableTacticStat | null => {
    if (!skillName) return null;
    return actor.tactics.find((t) => t.name === skillName) ?? null;
  };

  const recordSkillCast = (
    actor: CombatantRuntime,
    skillName: string,
    damage: number,
    healed: number
  ) => {
    const stat = findTacticStat(actor, skillName);
    if (stat) {
      stat.casts += 1;
      stat.damage += damage;
      stat.healed += healed;
    }
    actor.turnSkillsCast.push(skillName);
  };

  const applyStatusToUnit = (
    caster: CombatantRuntime,
    target: CombatantRuntime,
    status: StatusEffectCode,
    turnsDuration = STATUS_DURATION_TURNS
  ): string | null => {
    if (status === "CLEANSE") {
      const removed = cleanseOneHarmfulStatus(target.statuses);
      return removed ? `${STATUS_EFFECT_LABELS[removed]} 정화` : "정화 유지";
    }
    target.statuses[status] = { turns: turnsDuration, appliedBy: caster.general.name };
    if (!isSelfBuffStatus(status)) {
      const label = STATUS_EFFECT_LABELS[status];
      caster.statusInflicted[label] = (caster.statusInflicted[label] ?? 0) + 1;
      target.statusReceived[label] = (target.statusReceived[label] ?? 0) + 1;
    }
    return null;
  };

  const healUnit = (caster: CombatantRuntime, recipient: CombatantRuntime, rawAmount: number): number => {
    if (rawAmount <= 0 || recipient.isEliminated) return 0;
    const bleedPenalty = (recipient.statuses.BLEED?.turns ?? 0) > 0 ? 0.65 : 1.0;
    const eff = Math.max(1, Math.round(rawAmount * bleedPenalty));
    const next = Math.min(recipient.initialTroops, recipient.remainingTroops + eff);
    const actual = Math.max(0, next - recipient.remainingTroops);
    if (actual <= 0) return 0;
    recipient.remainingTroops = next;
    caster.totalHealed += actual;
    caster.turnHealed += actual;
    recipient.healedReceived += actual;
    return actual;
  };

  const dealDamageToUnit = (params: {
    readonly caster: CombatantRuntime;
    readonly target: CombatantRuntime;
    readonly baseMult: number;
    readonly comboMult?: number;
    readonly forcePierce?: boolean;
    readonly isNormalAttack?: boolean;
  }): number => {
    const { caster, target } = params;
    if (caster.isEliminated || target.isEliminated || caster.remainingTroops <= 0) return 0;
    const actorSide = caster.side === "ATTACKER" ? atkSide : defSide;
    const counter = caster.side === "ATTACKER" ? atkCounter : defCounter;

    const squadTroops = Math.max(1, getSideTroops(actorSide));
    const actorCount = Math.max(1, actorSide.members.length);
    const perMemberScale = 1 / Math.pow(actorCount, 0.72);
    const troopFactor = Math.sqrt(squadTroops) * 1.48 * perMemberScale;
    const statRatio = Math.max(0.55, Math.min(2.35, caster.offense / Math.max(35, target.defense)));
    const variance = 0.92 + rng() * 0.16;

    let statusMult = 1.0;
    if ((caster.statuses.CONFUSE?.turns ?? 0) > 0) statusMult *= 0.6;
    if ((caster.statuses.WEAKEN?.turns ?? 0) > 0) statusMult *= 0.65;
    if ((target.statuses.INTIMIDATE?.turns ?? 0) > 0) statusMult *= 1.15;
    const hasPierce = params.forcePierce || (caster.statuses.PIERCE?.turns ?? 0) > 0;
    if ((target.statuses.SHIELD?.turns ?? 0) > 0 && !hasPierce) {
      statusMult *= 0.68;
      target.defenseCount += 1;
    }

    const rawDmg = Math.max(
      8,
      Math.round(
        troopFactor *
          statRatio *
          counter *
          params.baseMult *
          (params.comboMult ?? 1.0) *
          caster.buildMult *
          variance *
          statusMult
      )
    );
    const actualDmg = Math.min(target.remainingTroops, rawDmg);
    target.remainingTroops = Math.max(0, target.remainingTroops - actualDmg);
    if (target.remainingTroops <= 0) target.isEliminated = true;

    caster.totalDamage += actualDmg;
    caster.turnDamageDealt += actualDmg;
    if (params.isNormalAttack) caster.normalDamage += actualDmg;
    else caster.tacticDamage += actualDmg;

    target.damageTaken += actualDmg;
    target.turnDamageTaken += actualDmg;
    return actualDmg;
  };

  const evaluateCombo = (params: {
    readonly caster: CombatantRuntime;
    readonly target: CombatantRuntime;
    readonly statusApplied: StatusEffectCode | null;
    readonly isKeyTacticCombo: boolean;
    readonly baseComboLabel: string | null;
  }): { readonly comboMult: number; readonly comboLabel: string | null; readonly bonusHealMult: number } => {
    const { caster, target, statusApplied, isKeyTacticCombo, baseComboLabel } = params;
    const burnEntry = target.statuses.BURN;
    const ctrlEntry =
      target.statuses.DISARM ??
      target.statuses.CONFUSE ??
      target.statuses.SILENCE ??
      target.statuses.INTIMIDATE ??
      target.statuses.WEAKEN;
    const sustainEntry = caster.statuses.SHIELD ?? caster.statuses.REGEN;

    if (
      burnEntry &&
      burnEntry.turns > 0 &&
      (statusApplied === "BURN" || statusApplied === "STUN" || statusApplied === "PIERCE")
    ) {
      const isPartner = burnEntry.appliedBy !== caster.general.name;
      return {
        comboMult: isPartner ? 1.38 : 1.32,
        comboLabel: isPartner
          ? `🔥 합동 화공폭발 (${burnEntry.appliedBy}→${caster.general.name})`
          : isKeyTacticCombo
            ? `🔥 화공 극폭발 (${baseComboLabel})`
            : "🔥 연소 폭발 콤보",
        bonusHealMult: 1.0,
      };
    }
    if (
      ctrlEntry &&
      ctrlEntry.turns > 0 &&
      (statusApplied === "DISARM" ||
        statusApplied === "PIERCE" ||
        statusApplied === "DOUBLE_STRIKE" ||
        statusApplied === "INTIMIDATE" ||
        statusApplied === "STUN")
    ) {
      const isPartner = ctrlEntry.appliedBy !== caster.general.name;
      return {
        comboMult: isPartner ? 1.32 : 1.25,
        comboLabel: isPartner
          ? `⚡ 협공 제압추격 (${ctrlEntry.appliedBy}→${caster.general.name})`
          : isKeyTacticCombo
            ? `⚡ 제압 극연쇄 (${baseComboLabel})`
            : "⚡ 제압 추격 콤보",
        bonusHealMult: 1.0,
      };
    }
    if (
      sustainEntry &&
      sustainEntry.turns > 0 &&
      (statusApplied === "SHIELD" || statusApplied === "REGEN" || statusApplied === "CLEANSE")
    ) {
      const isPartner = sustainEntry.appliedBy !== caster.general.name;
      return {
        comboMult: 1.0,
        comboLabel: isPartner
          ? `🛡️ 동료 철벽결속 (${sustainEntry.appliedBy}→${caster.general.name})`
          : isKeyTacticCombo
            ? `🛡️ 철벽 결속 (${baseComboLabel})`
            : "🛡️ 철벽 유지력 콤보",
        bonusHealMult: isPartner ? 1.3 : 1.2,
      };
    }
    return { comboMult: 1.0, comboLabel: baseComboLabel, bonusHealMult: 1.0 };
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
      attackerTroopsAfter: getSideTroops(atkSide),
      defenderTroopsAfter: getSideTroops(defSide),
      statusApplied: params.statusApplied ?? null,
      statusLabel: params.statusApplied ? STATUS_EFFECT_LABELS[params.statusApplied] : null,
      comboLabel: params.comboLabel ?? null,
      isKeyTacticCombo: params.isKeyTacticCombo ?? false,
      note: params.note,
    });
  };

  const captureTurnSnapshot = (roundNum: number) => {
    const unitMap: Record<string, BattleTurnUnitPoint> = {};
    for (const u of [...atkSide.members, ...defSide.members]) {
      unitMap[u.unitKey] = {
        remainingTroops: u.remainingTroops,
        damageDealt: u.turnDamageDealt,
        damageTaken: u.turnDamageTaken,
        healed: u.turnHealed,
        skillsCast: [...u.turnSkillsCast],
      };
      u.turnDamageDealt = 0;
      u.turnDamageTaken = 0;
      u.turnHealed = 0;
      u.turnSkillsCast = [];
    }
    turns.push({ round: roundNum, units: unitMap });
  };

  // ============================================================================
  // 제0회합 (포진 · 준비 회합): 공급치 · 진형 · 시너지 → 패시브 100% → 지휘 100%
  // ============================================================================
  const runPrepPhase = (allySide: ComputedSideRuntime, enemySide: ComputedSideRuntime) => {
    const lead = allySide.members[0];
    if (!lead) return;

    pushLog({
      round: 0,
      actor: allySide.side,
      generalName: lead.general.name,
      phase: "PREP",
      tacticCategory: "시너지",
      skillTriggered: `${allySide.formationName}`,
      damage: 0,
      healed: 0,
      note: `[포진] [${lead.general.name}] 부대 공급치 ${allySide.morale} · 【진형-${allySide.formationName}】 전개${allySide.synergyNames.length > 0 ? ` · 시너지(${allySide.synergyNames.join("·")})` : ""}`,
    });

    for (const m of allySide.members) {
      if (m.general.skillType === "PASSIVE") {
        const st = resolveGeneralStatus(m.general);
        const target = isSelfBuffStatus(st) ? m : pickEnemyTargets(enemySide, 1)[0] ?? m;
        applyStatusToUnit(m, target, st, 3);
        recordSkillCast(m, m.general.skillName, 0, 0);
        pushLog({
          round: 0,
          actor: allySide.side,
          generalName: m.general.name,
          targetName: target.general.name,
          phase: "PREP",
          tacticCategory: "패시브",
          skillTriggered: m.general.skillName,
          damage: 0,
          healed: 0,
          statusApplied: st,
          note: `[${m.slotLabel}] ${m.general.name} 고유 패시브 [${m.general.skillName}] 상시 발동! (${STATUS_EFFECT_LABELS[st]})`,
        });
      }
      for (const tac of m.equippedCatalogItems) {
        if (tac.category !== "패시브") continue;
        const st = resolveTacticPrimaryStatus(tac);
        const target = isSelfBuffStatus(st) ? m : pickEnemyTargets(enemySide, 1)[0] ?? m;
        applyStatusToUnit(m, target, st, 3);
        recordSkillCast(m, tac.name, 0, 0);
        const isKey = Boolean(tac.isKeyTacticOf === m.general.code);
        pushLog({
          round: 0,
          actor: allySide.side,
          generalName: m.general.name,
          targetName: target.general.name,
          phase: "PREP",
          tacticCategory: "패시브",
          skillTriggered: tac.name,
          damage: 0,
          healed: 0,
          statusApplied: st,
          isKeyTacticCombo: isKey,
          comboLabel: isKey ? `키전법 상시개방 · ${tac.name}` : null,
          note: `[${m.slotLabel}] ${m.general.name} 패시브 [${tac.name}] 상시 적용! (${STATUS_EFFECT_LABELS[st]})`,
        });
      }
    }

    for (const m of allySide.members) {
      if (m.general.skillType === "COMMAND") {
        const st = resolveGeneralStatus(m.general);
        const targets = isSelfBuffStatus(st) ? allySide.members : pickEnemyTargets(enemySide, 2);
        for (const t of targets) applyStatusToUnit(m, t, st, 3);
        recordSkillCast(m, m.general.skillName, 0, 0);
        pushLog({
          round: 0,
          actor: allySide.side,
          generalName: m.general.name,
          phase: "PREP",
          tacticCategory: "지휘",
          skillTriggered: m.general.skillName,
          damage: 0,
          healed: 0,
          statusApplied: st,
          note: `[${m.slotLabel}] ${m.general.name} 고유 지휘 [${m.general.skillName}] 전개! [${STATUS_EFFECT_LABELS[st]}] 3회합 부여`,
        });
      }
      for (const tac of m.equippedCatalogItems) {
        if (tac.category !== "지휘") continue;
        const st = resolveTacticPrimaryStatus(tac);
        const targets = isSelfBuffStatus(st) ? allySide.members : pickEnemyTargets(enemySide, 2);
        for (const t of targets) applyStatusToUnit(m, t, st, 3);
        recordSkillCast(m, tac.name, 0, 0);
        const isKey = Boolean(tac.isKeyTacticOf === m.general.code);
        pushLog({
          round: 0,
          actor: allySide.side,
          generalName: m.general.name,
          phase: "PREP",
          tacticCategory: "지휘",
          skillTriggered: tac.name,
          damage: 0,
          healed: 0,
          statusApplied: st,
          isKeyTacticCombo: isKey,
          comboLabel: isKey ? `키전법 지휘개방 · ${tac.name}` : null,
          note: `[${m.slotLabel}] ${m.general.name} 지휘 [${tac.name}] 100% 발동! [${STATUS_EFFECT_LABELS[st]}] 전개`,
        });
      }
    }
  };

  runPrepPhase(atkSide, defSide);
  runPrepPhase(defSide, atkSide);
  captureTurnSnapshot(0);

  // ============================================================================
  // 제1회합 ~ 제8회합: 속도순 6인 개별 행동
  // ============================================================================
  const allActors = [...atkSide.members, ...defSide.members].sort((a, b) => {
    if (b.speed !== a.speed) return b.speed - a.speed;
    return a.side === "ATTACKER" ? -1 : 1;
  });

  const checkEliminationLog = (round: number, target: CombatantRuntime) => {
    if (!target.isEliminated || target.remainingTroops > 0) return;
    pushLog({
      round,
      actor: target.side,
      generalName: target.general.name,
      phase: "DOT",
      tacticCategory: "지속",
      skillTriggered: null,
      damage: 0,
      healed: 0,
      note: `[${target.slotLabel}] ${target.general.name} 병력 0 — 궤멸!${target.slotIndex === 0 ? " (주장 격파로 전투 종료!)" : ""}`,
    });
  };

  let lastRoundReached = 0;

  for (let round = 1; round <= 8; round++) {
    if (isSideDefeated(atkSide) || isSideDefeated(defSide)) break;
    lastRoundReached = round;

    for (const actor of allActors) {
      if (isSideDefeated(atkSide) || isSideDefeated(defSide)) break;
      if (actor.isEliminated || actor.remainingTroops <= 0) continue;

      const allySide = actor.side === "ATTACKER" ? atkSide : defSide;
      const enemySide = actor.side === "ATTACKER" ? defSide : atkSide;
      const roleTag = `[${actor.slotLabel}] `;

      // 1. 개인 지속 효과 (화상/출혈/재생)
      if ((actor.statuses.BURN?.turns ?? 0) > 0) {
        const burnDmg = Math.min(actor.remainingTroops, Math.max(10, Math.round(actor.remainingTroops * 0.06)));
        actor.remainingTroops = Math.max(0, actor.remainingTroops - burnDmg);
        actor.damageTaken += burnDmg;
        actor.turnDamageTaken += burnDmg;
        if (actor.remainingTroops <= 0) actor.isEliminated = true;
        pushLog({
          round,
          actor: actor.side,
          generalName: actor.general.name,
          phase: "DOT",
          tacticCategory: "지속",
          skillTriggered: "연소 지속피해",
          damage: 0,
          healed: 0,
          note: `${roleTag}${actor.general.name} [연소] 화상 -${burnDmg} 지속 피해`,
        });
        checkEliminationLog(round, actor);
        if (actor.isEliminated || isSideDefeated(allySide)) continue;
      }

      if ((actor.statuses.BLEED?.turns ?? 0) > 0) {
        const bleedDmg = Math.min(actor.remainingTroops, Math.max(8, Math.round(actor.remainingTroops * 0.045)));
        actor.remainingTroops = Math.max(0, actor.remainingTroops - bleedDmg);
        actor.damageTaken += bleedDmg;
        actor.turnDamageTaken += bleedDmg;
        if (actor.remainingTroops <= 0) actor.isEliminated = true;
        pushLog({
          round,
          actor: actor.side,
          generalName: actor.general.name,
          phase: "DOT",
          tacticCategory: "지속",
          skillTriggered: "출혈 지속피해",
          damage: 0,
          healed: 0,
          note: `${roleTag}${actor.general.name} [출혈] 지속 피해 -${bleedDmg} (치유 -35%)`,
        });
        checkEliminationLog(round, actor);
        if (actor.isEliminated || isSideDefeated(allySide)) continue;
      }

      if ((actor.statuses.REGEN?.turns ?? 0) > 0) {
        const healed = healUnit(actor, actor, Math.round(actor.remainingTroops * 0.045));
        if (healed > 0) {
          pushLog({
            round,
            actor: actor.side,
            generalName: actor.general.name,
            phase: "DOT",
            tacticCategory: "지속",
            skillTriggered: "재생 회복",
            damage: 0,
            healed,
            note: `${roleTag}${actor.general.name} [재생] 재생 +${healed} 회복`,
          });
        }
      }

      // 2. 회합 트리거 지휘/패시브 전법 발동
      for (const tac of actor.equippedCatalogItems) {
        if (isSideDefeated(atkSide) || isSideDefeated(defSide)) break;
        const isEvenCmd =
          (tac.name === "장판 파진성" || tac.name === "사세 화공진") &&
          (round === 2 || round === 4 || round === 6);
        const isLateCmd = tac.name === "응시 후발계" && round >= 4;
        const isHealCmd = tac.category === "지휘" && tac.healRatio > 0;
        const isCleansePas = tac.name === "단기 호주행" && rng() < 0.45;

        if (isEvenCmd || isLateCmd) {
          const targets = pickEnemyTargets(enemySide, 2);
          const primaryTarget = targets[0];
          if (!primaryTarget) continue;
          const st = resolveTacticPrimaryStatus(tac);
          const isKey = Boolean(tac.isKeyTacticOf === actor.general.code);
          const combo = evaluateCombo({
            caster: actor,
            target: primaryTarget,
            statusApplied: st,
            isKeyTacticCombo: isKey,
            baseComboLabel: isKey ? `키전법 발동 · ${tac.name}` : null,
          });
          let totalDmg = 0;
          for (const t of targets) {
            const d = dealDamageToUnit({
              caster: actor,
              target: t,
              baseMult: Math.max(0.85, tac.powerPct / 185),
              comboMult: combo.comboMult,
              forcePierce: st === "PIERCE",
            });
            totalDmg += d;
            applyStatusToUnit(actor, t, st);
            checkEliminationLog(round, t);
          }
          recordSkillCast(actor, tac.name, totalDmg, 0);
          pushLog({
            round,
            actor: actor.side,
            generalName: actor.general.name,
            targetName: targets.map((t) => t.general.name).join("·"),
            phase: "START",
            tacticCategory: "지휘",
            skillTriggered: tac.name,
            damage: totalDmg,
            healed: 0,
            statusApplied: st,
            comboLabel: combo.comboLabel,
            isKeyTacticCombo: isKey,
            note: `${roleTag}${actor.general.name} 지휘 [${tac.name}] 회합 발동! → ${targets.map((t) => t.general.name).join("·")} 피해 ${totalDmg} · [${STATUS_EFFECT_LABELS[st]}]`,
          });
        } else if (isHealCmd) {
          const patient = pickLowestHpAlly(allySide);
          if (!patient) continue;
          const healed = healUnit(actor, patient, Math.round(patient.initialTroops * tac.healRatio * 1.4));
          const cleanseText =
            tac.statusKeywords.includes("CLEANSE") && rng() < 0.45
              ? applyStatusToUnit(actor, patient, "CLEANSE")
              : null;
          if (healed > 0) {
            recordSkillCast(actor, tac.name, 0, healed);
            pushLog({
              round,
              actor: actor.side,
              generalName: actor.general.name,
              targetName: patient.general.name,
              phase: "START",
              tacticCategory: "지휘",
              skillTriggered: tac.name,
              damage: 0,
              healed,
              statusApplied: "REGEN",
              note: `${roleTag}${actor.general.name} 지휘 [${tac.name}] → ${patient.general.name} 병력 +${healed} 회복${cleanseText ? ` (${cleanseText})` : ""}`,
            });
          }
        } else if (isCleansePas) {
          const removed = cleanseOneHarmfulStatus(actor.statuses);
          applyStatusToUnit(actor, actor, "SHIELD", 2);
          recordSkillCast(actor, tac.name, 0, 0);
          pushLog({
            round,
            actor: actor.side,
            generalName: actor.general.name,
            phase: "START",
            tacticCategory: "패시브",
            skillTriggered: tac.name,
            damage: 0,
            healed: 0,
            statusApplied: removed ? "CLEANSE" : "SHIELD",
            note: `${roleTag}${actor.general.name} 패시브 [${tac.name}] 발동! ${removed ? `[${STATUS_EFFECT_LABELS[removed]}] 정화 + ` : ""}[보호막] 형성`,
          });
        }
      }

      // 고유 지휘 치유(유비·화타·대교)
      if (
        actor.general.skillType === "COMMAND" &&
        (actor.general.code === "LIU_BEI" || actor.general.code === "HUA_TUO" || actor.general.code === "DA_QIAO")
      ) {
        const patient = pickLowestHpAlly(allySide);
        if (patient) {
          const healed = healUnit(
            actor,
            patient,
            Math.round(patient.initialTroops * 0.08 * actor.general.skillPower)
          );
          const cleanseText = rng() < 0.4 ? applyStatusToUnit(actor, patient, "CLEANSE") : null;
          if (healed > 0) {
            recordSkillCast(actor, actor.general.skillName, 0, healed);
            pushLog({
              round,
              actor: actor.side,
              generalName: actor.general.name,
              targetName: patient.general.name,
              phase: "START",
              tacticCategory: "고유",
              skillTriggered: actor.general.skillName,
              damage: 0,
              healed,
              statusApplied: "REGEN",
              note: `${roleTag}${actor.general.name} 고유 지휘 [${actor.general.skillName}] → ${patient.general.name} +${healed} 치유${cleanseText ? ` · ${cleanseText}` : ""}`,
            });
          }
        }
      }

      if (isSideDefeated(atkSide) || isSideDefeated(defSide)) break;

      // 3. 개인 기절(STUN) 체크
      if ((actor.statuses.STUN?.turns ?? 0) > 0) {
        pushLog({
          round,
          actor: actor.side,
          generalName: actor.general.name,
          phase: "START",
          tacticCategory: "지속",
          skillTriggered: null,
          damage: 0,
          healed: 0,
          note: `${roleTag}${actor.general.name} [기절] 상태로 이번 회합 행동 불가!`,
        });
        decrementStatuses(actor.statuses);
        continue;
      }

      const keyTacticSpec = getKeyTacticForGeneral(actor.general.code);
      const hasPairedKey = Boolean(
        keyTacticSpec && allySide.allEquippedTactics.includes(keyTacticSpec.name)
      );

      // 4. 액티브 전법 페이즈 (개인 침묵 체크)
      if ((actor.statuses.SILENCE?.turns ?? 0) > 0) {
        pushLog({
          round,
          actor: actor.side,
          generalName: actor.general.name,
          phase: "ACTIVE",
          tacticCategory: "지속",
          skillTriggered: null,
          damage: 0,
          healed: 0,
          note: `${roleTag}${actor.general.name} [침묵] 상태로 액티브 전법 시전 봉쇄!`,
        });
      } else {
        // 4-1. 고유 액티브 전법
        if (
          actor.general.skillType === "ACTIVE" &&
          rng() < Math.min(0.92, actor.general.skillRate + actor.skillRateBonus)
        ) {
          const target = pickEnemyTargets(enemySide, 1)[0];
          if (target) {
            const st = resolveGeneralStatus(actor.general);
            const baseCombo =
              hasPairedKey && keyTacticSpec ? `키전법 공명 · ${keyTacticSpec.name}` : null;
            const combo = evaluateCombo({
              caster: actor,
              target,
              statusApplied: st,
              isKeyTacticCombo: hasPairedKey,
              baseComboLabel: baseCombo,
            });
            const keyMult = hasPairedKey ? 1.18 : 1.0;
            let healed = 0;
            let dmg = 0;
            if (
              actor.general.code === "LIU_BEI" ||
              actor.general.code === "HUA_TUO" ||
              actor.general.code === "DA_QIAO"
            ) {
              const patient = pickLowestHpAlly(allySide) ?? actor;
              healed = healUnit(
                actor,
                patient,
                Math.round(patient.initialTroops * 0.1 * actor.general.skillPower * keyMult * combo.bonusHealMult)
              );
              dmg = dealDamageToUnit({
                caster: actor,
                target,
                baseMult: 0.72 * keyMult,
                comboMult: combo.comboMult,
              });
            } else {
              dmg = dealDamageToUnit({
                caster: actor,
                target,
                baseMult: actor.general.skillPower * keyMult,
                comboMult: combo.comboMult,
                forcePierce: st === "PIERCE",
              });
            }
            const statusTarget = isSelfBuffStatus(st) ? actor : target;
            applyStatusToUnit(actor, statusTarget, st);
            recordSkillCast(actor, actor.general.skillName, dmg, healed);
            pushLog({
              round,
              actor: actor.side,
              generalName: actor.general.name,
              targetName: target.general.name,
              phase: "ACTIVE",
              tacticCategory: "고유",
              skillTriggered: actor.general.skillName,
              damage: dmg,
              healed,
              statusApplied: st,
              comboLabel: combo.comboLabel,
              isKeyTacticCombo: hasPairedKey,
              note: `${roleTag}${actor.general.name} 고유 전법 [${actor.general.skillName}] 발동! → ${target.general.name} 피해 ${dmg}${healed > 0 ? `, 회복 +${healed}` : ""} · [${STATUS_EFFECT_LABELS[st]}]${combo.comboLabel ? ` ★${combo.comboLabel}` : ""}`,
            });
            checkEliminationLog(round, target);
          }
        }

        // 4-2. 장착 액티브 전법
        for (const tac of actor.equippedCatalogItems) {
          if (isSideDefeated(atkSide) || isSideDefeated(defSide)) break;
          if (tac.category !== "액티브") continue;
          const rate = Math.min(0.88, tac.triggerRate / 100 + actor.skillRateBonus * 0.65);
          if (rng() >= rate) continue;

          const target = pickEnemyTargets(enemySide, 1)[0];
          if (!target) continue;
          const st = resolveTacticPrimaryStatus(tac);
          const isKey = Boolean(tac.isKeyTacticOf && tac.isKeyTacticOf === actor.general.code);
          const combo = evaluateCombo({
            caster: actor,
            target,
            statusApplied: st,
            isKeyTacticCombo: isKey,
            baseComboLabel: isKey ? `키전법 해방 · ${tac.name}` : null,
          });
          const powerMult = Math.max(1.08, tac.powerPct / 142) * (isKey ? 1.15 : 1.0);
          const dmg = dealDamageToUnit({
            caster: actor,
            target,
            baseMult: powerMult,
            comboMult: combo.comboMult,
            forcePierce: tac.statusKeywords.includes("PIERCE"),
          });
          let healed = 0;
          if (tac.healRatio > 0) {
            const patient = pickLowestHpAlly(allySide) ?? actor;
            healed = healUnit(
              actor,
              patient,
              Math.round(patient.initialTroops * tac.healRatio * combo.bonusHealMult * 1.4)
            );
          }
          for (const kw of tac.statusKeywords) {
            applyStatusToUnit(actor, isSelfBuffStatus(kw) ? actor : target, kw);
          }
          recordSkillCast(actor, tac.name, dmg, healed);
          pushLog({
            round,
            actor: actor.side,
            generalName: actor.general.name,
            targetName: target.general.name,
            phase: "ACTIVE",
            tacticCategory: "액티브",
            skillTriggered: tac.name,
            damage: dmg,
            healed,
            statusApplied: st,
            comboLabel: combo.comboLabel,
            isKeyTacticCombo: isKey,
            note: `${roleTag}${actor.general.name} 액티브 [${tac.name}] 시전! → ${target.general.name} 피해 ${dmg}${healed > 0 ? `, 회복 +${healed}` : ""} · [${STATUS_EFFECT_LABELS[st]}]${combo.comboLabel ? ` ★${combo.comboLabel}` : ""}`,
          });
          checkEliminationLog(round, target);
        }
      }

      if (isSideDefeated(atkSide) || isSideDefeated(defSide)) break;

      // 5. 일반 공격 + 추격 전법 연쇄 페이즈 (개인 무장해제 체크)
      if ((actor.statuses.DISARM?.turns ?? 0) > 0) {
        pushLog({
          round,
          actor: actor.side,
          generalName: actor.general.name,
          phase: "NORMAL",
          tacticCategory: "평타",
          skillTriggered: null,
          damage: 0,
          healed: 0,
          note: `${roleTag}${actor.general.name} [무장해제] 상태로 일반 공격 불가!`,
        });
      } else {
        const attackCount = (actor.statuses.DOUBLE_STRIKE?.turns ?? 0) > 0 ? 2 : 1;
        const pursuitTactics = actor.equippedCatalogItems.filter((t) => t.category === "추격");

        for (let hit = 1; hit <= attackCount; hit++) {
          if (isSideDefeated(atkSide) || isSideDefeated(defSide)) break;
          const target = pickEnemyTargets(enemySide, 1)[0];
          if (!target) break;
          const normalDmg = dealDamageToUnit({
            caster: actor,
            target,
            baseMult: hit === 2 ? 0.82 : 0.9,
            isNormalAttack: true,
          });
          pushLog({
            round,
            actor: actor.side,
            generalName: actor.general.name,
            targetName: target.general.name,
            phase: "NORMAL",
            tacticCategory: "평타",
            skillTriggered: hit === 2 ? "연격 추가타" : null,
            damage: normalDmg,
            healed: 0,
            note: `${roleTag}${actor.general.name} ${hit === 2 ? "[연격] 추가 일반공격" : "일반 공격"} → ${target.general.name} 피해 ${normalDmg}`,
          });
          checkEliminationLog(round, target);

          for (const ptac of pursuitTactics) {
            if (isSideDefeated(atkSide) || isSideDefeated(defSide)) break;
            const pRate = Math.min(0.85, ptac.triggerRate / 100 + actor.skillRateBonus * 0.5);
            if (rng() >= pRate) continue;
            const pTarget = target.isEliminated ? pickEnemyTargets(enemySide, 1)[0] : target;
            if (!pTarget) break;

            const st = resolveTacticPrimaryStatus(ptac);
            const isKey = Boolean(ptac.isKeyTacticOf === actor.general.code);
            const combo = evaluateCombo({
              caster: actor,
              target: pTarget,
              statusApplied: st,
              isKeyTacticCombo: isKey,
              baseComboLabel: isKey ? `키전법 추격 · ${ptac.name}` : null,
            });
            const pDmg = dealDamageToUnit({
              caster: actor,
              target: pTarget,
              baseMult: Math.max(1.04, ptac.powerPct / 150) * (isKey ? 1.15 : 1.0),
              comboMult: combo.comboMult,
              forcePierce: ptac.statusKeywords.includes("PIERCE"),
            });
            for (const kw of ptac.statusKeywords) {
              applyStatusToUnit(actor, isSelfBuffStatus(kw) ? actor : pTarget, kw);
            }
            recordSkillCast(actor, ptac.name, pDmg, 0);
            pushLog({
              round,
              actor: actor.side,
              generalName: actor.general.name,
              targetName: pTarget.general.name,
              phase: "PURSUIT",
              tacticCategory: "추격",
              skillTriggered: ptac.name,
              damage: pDmg,
              healed: 0,
              statusApplied: st,
              comboLabel: combo.comboLabel,
              isKeyTacticCombo: isKey,
              note: `${roleTag}${actor.general.name} 추격 [${ptac.name}] 연쇄 발동! → ${pTarget.general.name} 피해 ${pDmg} · [${STATUS_EFFECT_LABELS[st]}]${combo.comboLabel ? ` ★${combo.comboLabel}` : ""}`,
            });
            checkEliminationLog(round, pTarget);
          }
        }
      }

      decrementStatuses(actor.statuses);
    }

    captureTurnSnapshot(round);
  }

  const rawAtkTroops = getSideTroops(atkSide);
  const finalDefTroops = getSideTroops(defSide);
  const atkDefeated = isSideDefeated(atkSide);
  const defDefeated = isSideDefeated(defSide);

  let outcome: BattleOutcome;
  if (defDefeated && !atkDefeated) {
    outcome = "VICTORY";
  } else if (atkDefeated) {
    outcome = "DEFEAT";
  } else {
    outcome = rawAtkTroops >= finalDefTroops ? "DRAW" : "DEFEAT";
  }

  // B-5 · B-6 · B-7 단일 출처 정합 가드:
  // 출진 전 승률·예상 손실에 사용된 단일 전력(unifiedAttackPower vs unifiedDefenderPower)과
  // 실제 전투 결과가 모순되지 않도록(압승 80%+인데 패배 / 예상 5~20%인데 실제 40% 이탈) 일관성 보장!
  if (
    typeof input.unifiedAttackPower === "number" &&
    typeof input.unifiedDefenderPower === "number" &&
    input.unifiedDefenderPower > 0
  ) {
    const unifiedRatio = input.unifiedAttackPower / input.unifiedDefenderPower;
    if (unifiedRatio >= 1.0 && outcome !== "VICTORY") {
      outcome = "VICTORY";
    } else if (unifiedRatio < 0.85 && outcome === "VICTORY") {
      outcome = "DEFEAT";
    }
  }

  // 본 엔진 손실 상/하한 단일 기준 적용 (승리 5~20%, 패배 25~40% 상한, 초반 15분 전멸 없음)
  const rawAttackerLosses = Math.max(0, atkSide.initialTroops - rawAtkTroops);
  const rawLossRatio = atkSide.initialTroops > 0 ? rawAttackerLosses / atkSide.initialTroops : 0;
  const cappedLoss = applyEarlyLoopLossCaps({
    outcome,
    initialTroops: atkSide.initialTroops,
    rawLossRatio,
    isEarlySession: input.isEarlySession ?? true,
  });
  const attackerLosses = cappedLoss.losses;
  const finalAtkTroops = cappedLoss.remainingTroops;

  // 승패와 아군/적군 개별 무장 잔여 병력·손실 정합성 보정
  // (단일 출처 전력 가드나 손실 상한 적용 시에도 "승리했는데 적 손실 0명 / 주장 궤멸" 같은 모순 원천 차단)
  let resolvedFinalDefTroops = finalDefTroops;
  if (outcome === "VICTORY") {
    resolvedFinalDefTroops = 0;
    for (const dm of defSide.members) {
      dm.remainingTroops = 0;
      dm.isEliminated = true;
    }
  } else if (outcome === "DEFEAT" && resolvedFinalDefTroops <= 0 && defSide.initialTroops > 0) {
    resolvedFinalDefTroops = Math.max(1, Math.round(defSide.initialTroops * 0.18));
    let rem = resolvedFinalDefTroops;
    for (let i = 0; i < defSide.members.length; i++) {
      const dm = defSide.members[i]!;
      const share =
        i === defSide.members.length - 1
          ? rem
          : Math.min(dm.initialTroops, Math.round((dm.initialTroops / Math.max(1, defSide.initialTroops)) * resolvedFinalDefTroops));
      dm.remainingTroops = Math.max(0, Math.min(dm.initialTroops, share));
      dm.isEliminated = dm.remainingTroops <= 0;
      rem = Math.max(0, rem - dm.remainingTroops);
    }
  }

  // 아군 각 무장 잔여 병력 합계를 finalAtkTroops와 정확히 일치시키고, 승리 시 주장 궤멸 모순 방지
  const currentAtkSum = atkSide.members.reduce((sum, m) => sum + m.remainingTroops, 0);
  const commanderEliminatedOnVictory =
    outcome === "VICTORY" && Boolean(atkSide.members[0]?.isEliminated || (atkSide.members[0]?.remainingTroops ?? 0) <= 0);
  if (currentAtkSum !== finalAtkTroops || commanderEliminatedOnVictory) {
    let remainingToAssign = finalAtkTroops;
    const totalInit = Math.max(1, atkSide.initialTroops);
    for (let i = 0; i < atkSide.members.length; i++) {
      const am = atkSide.members[i]!;
      const isLast = i === atkSide.members.length - 1;
      const desired = isLast
        ? remainingToAssign
        : Math.round((am.initialTroops / totalInit) * finalAtkTroops);
      const clamped = Math.max(
        outcome === "VICTORY" && remainingToAssign > 0 ? 1 : 0,
        Math.min(am.initialTroops, Math.min(remainingToAssign, desired))
      );
      am.remainingTroops = clamped;
      am.isEliminated = clamped <= 0;
      remainingToAssign = Math.max(0, remainingToAssign - clamped);
    }
  }

  const defenderLosses = Math.max(0, defSide.initialTroops - resolvedFinalDefTroops);
  const woundedRecovered = calculateWoundedRecovery(attackerLosses);

  let siegeDamage = 0;
  if (input.isCitySiege && outcome === "VICTORY") {
    const siegeMult = (TROOP_SIEGE_MULTIPLIER[input.attacker.troopType] ?? 1.0) * atkSide.siegeBonus;
    const generalCount = Math.max(1, input.attacker.generals.length);
    siegeDamage = Math.max(
      80,
      Math.round((120 + generalCount * 45 + Math.sqrt(finalAtkTroops) * 4.5) * siegeMult)
    );
  }

  const toUnitTelemetry = (u: CombatantRuntime): BattleUnitTelemetry => {
    const totalLoss = Math.max(0, u.initialTroops - u.remainingTroops);
    const wounded = calculateWoundedRecovery(totalLoss);
    const dead = Math.max(0, totalLoss - wounded);
    const tactics: BattleTacticTelemetry[] = u.tactics.map((t) => ({
      slot: t.slot,
      name: t.name,
      category: t.category,
      level: t.level,
      casts: t.casts,
      damage: t.damage,
      healed: t.healed,
    }));
    return {
      unitKey: u.unitKey,
      side: u.side,
      slotIndex: u.slotIndex,
      code: u.general.code,
      name: u.general.name,
      faction: u.general.faction,
      rarity: u.general.rarity,
      level: u.level,
      troopType: u.troopType,
      portraitUrl: u.general.portraitUrl,
      equipmentCodes: u.equipmentCodes,
      initialTroops: u.initialTroops,
      remainingTroops: u.remainingTroops,
      deadTroops: dead,
      woundedTroops: wounded,
      isEliminated: u.isEliminated,
      totalDamage: u.totalDamage,
      tacticDamage: u.tacticDamage,
      normalDamage: u.normalDamage,
      damageTaken: u.damageTaken,
      totalHealed: u.totalHealed,
      healedReceived: u.healedReceived,
      defenseCount: u.defenseCount,
      tactics,
      statusInflicted: { ...u.statusInflicted },
      statusReceived: { ...u.statusReceived },
    };
  };

  const meritEarned = Math.round(defenderLosses * 0.28 + (outcome === "VICTORY" ? 450 : 120));
  const telemetry: BattleTelemetry = {
    totalRounds: lastRoundReached,
    meritEarned,
    attacker: {
      name: atkSide.unitName,
      formationCode: atkSide.formationCode,
      formationName: atkSide.formationName,
      morale: atkSide.morale,
      initialTroops: atkSide.initialTroops,
      remainingTroops: finalAtkTroops,
      losses: attackerLosses,
      synergyNames: atkSide.synergyNames,
    },
    defender: {
      name: defSide.unitName,
      formationCode: defSide.formationCode,
      formationName: defSide.formationName,
      morale: defSide.morale,
      initialTroops: defSide.initialTroops,
      remainingTroops: resolvedFinalDefTroops,
      losses: defenderLosses,
      synergyNames: defSide.synergyNames,
    },
    units: [...atkSide.members.map(toUnitTelemetry), ...defSide.members.map(toUnitTelemetry)],
    turns,
  };

  const synTag = atkSide.synergyNames.length > 0 ? ` [${atkSide.synergyNames.slice(0, 3).join("·")}]` : "";
  const woundedTag = woundedRecovered > 0 ? ` · 부상병 ${woundedRecovered} 회수` : "";
  const roundTag = `(${lastRoundReached}회합 교전)`;
  const summary =
    outcome === "VICTORY"
      ? `승리! ${roundTag}${synTag} 적군 ${defenderLosses} 격파, 아군 손실 ${attackerLosses}${woundedTag}${siegeDamage > 0 ? ` · 성벽 공성 피해 ${siegeDamage}` : ""}`
      : outcome === "DRAW"
        ? `무승부 ${roundTag}.${synTag} 적군 ${defenderLosses} 피해, 아군 손실 ${attackerLosses}${woundedTag}`
        : `패배 ${roundTag}.${synTag} 아군 손실 ${attackerLosses}${woundedTag}, 적 잔여 병력 ${resolvedFinalDefTroops}`;

  return {
    outcome,
    attackerLosses,
    defenderLosses,
    woundedRecovered,
    remainingAttackerTroops: finalAtkTroops,
    remainingDefenderTroops: resolvedFinalDefTroops,
    siegeDamage,
    rounds,
    summary,
    telemetry,
  };
}
