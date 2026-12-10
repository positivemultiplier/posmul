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

interface ComputedMemberProfile {
  readonly slotIndex: number;
  readonly slotLabel: "주장" | "부장1" | "부장2";
  readonly general: GeneralEntity;
  readonly offense: number;
  readonly defense: number;
  readonly speed: number;
  readonly skillRateBonus: number;
  readonly buildMult: number;
  readonly equippedTactics: string[];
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
    const awBonus = getGeneralAwakenAndTacticBonus({ isAwakened: member.isAwakened, tacticLevel: member.tacticLevel });
    const effMight = g.might + (member.bonusMight ?? 0) + eqBonus.mightBonus;
    const effInt = g.intellect + (member.bonusIntellect ?? 0) + eqBonus.intellectBonus;
    const effLead = g.leadership + (member.bonusLeadership ?? 0) + eqBonus.leadershipBonus;
    const effSpd = g.speed + (member.bonusSpeed ?? 0) + eqBonus.speedBonus;
    const lvBonus = (1 + (member.level - 1) * 0.035) * awBonus.statMultiplier;
    const apt = getAptitudeMultiplier(g.aptitudes[unit.troopType] ?? "B");

    const buildEval = evaluateGeneralTacticBuild(g, member.equippedTactics?.[0], member.equippedTactics?.[1]);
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
    const memberTactics: string[] = [];

    for (const tac of member.equippedTactics ?? []) {
      equippedTactics.push(tac);
      memberTactics.push(tac);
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
      equippedTactics: memberTactics,
    });
  });

  const count = members.length;
  const buildMult =
    members.reduce((acc, m) => acc + m.buildMult, 0) / Math.max(1, count);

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
    members,
  };
}

/**
 * 정통 8라운드 턴제 삼국지 3인 1부대 전투 시뮬레이터 v2.5 (순수 도메인 서비스)
 * - 주장·부장1·부장2 전원 속도순 독립 행동 + 각자 고유전법·보조전법 2슬롯 발동
 * - 부장 ↔ 주장 상태이상 교차 연계 콤보 (연소 합동폭발 / 협공 제압추격 / 삼인 철벽결속)
 * - 3인 완편성·국가·역사인연·전술아키타입·삼각역할 5대 시너지 반영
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

  const executeMemberTurn = (
    round: number,
    side: "ATTACKER" | "DEFENDER",
    member: ComputedMemberProfile | null,
    isFirstSideActionInRound: boolean
  ) => {
    if (atkTroops <= 0 || defTroops <= 0) return;

    const isAtk = side === "ATTACKER";
    const actorPower = isAtk ? atkPower : defPower;
    const targetPower = isAtk ? defPower : atkPower;
    const actorStatuses = isAtk ? atkStatuses : defStatuses;
    const targetStatuses = isAtk ? defStatuses : atkStatuses;
    const initialActor = isAtk ? initialAtk : initialDef;
    const counter = isAtk ? atkCounter : defCounter;

    let actorTroops = isAtk ? atkTroops : defTroops;
    const actingGeneral = member?.general ?? null;
    const generalName = actingGeneral
      ? actingGeneral.name
      : isAtk
        ? input.attacker.name
        : input.defender.name;

    // 1. 라운드당 진영 최초 1회: 지속 상태이상(화상 6% 피해 / 재생 4% 회복)
    const dotNotes: string[] = [];
    let regenHealed = 0;

    if (isFirstSideActionInRound) {
      if ((actorStatuses.BURN?.turns ?? 0) > 0) {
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

      if ((actorStatuses.REGEN?.turns ?? 0) > 0) {
        const rawRegen = Math.round(actorTroops * 0.04);
        const nextTroops = Math.min(initialActor, actorTroops + rawRegen);
        regenHealed = Math.max(0, nextTroops - actorTroops);
        actorTroops = nextTroops;
        if (isAtk) atkTroops = actorTroops;
        else defTroops = actorTroops;
        if (regenHealed > 0) dotNotes.push(`재생 +${regenHealed}`);
      }
    }

    // 2. 개별 장수(주장/부장1/부장2) 고유 전법 or 보조 전법 발동 + 키전법 공명 + 동료 연계 폭발
    let skillTriggered: string | null = null;
    let skillMult = 1.0;
    let skillHealed = 0;
    let statusApplied: StatusEffectCode | null = null;
    let comboLabel: string | null = null;
    let isKeyTacticCombo = false;

    const actorCount = Math.max(1, actorPower.members.length);
    // 3인 완편성 시 인당 피해 스케일 정규화 (1인=1.00, 2인 합계=1.21x, 3인 합계=1.36x)
    const perMemberScale = 1 / Math.pow(actorCount, 0.72);
    const memberTactics = member?.equippedTactics ?? [];
    const memberSkillBonus = member?.skillRateBonus ?? actorPower.skillRateBonus;

    // 전용 키 전법 보유 여부 (본인 장착 or 부대 내 동료가 보조 장착 시 공명!)
    const keyTacticSpec = actingGeneral ? getKeyTacticForGeneral(actingGeneral.code) : null;
    const hasPairedKeyTactic = Boolean(
      keyTacticSpec && actorPower.equippedTactics.includes(keyTacticSpec.name)
    );

    if (actingGeneral && rng() < Math.min(0.95, actingGeneral.skillRate + memberSkillBonus)) {
      skillTriggered = actingGeneral.skillName;
      if (actingGeneral.code === "LIU_BEI" || actingGeneral.code === "HUA_TUO" || actingGeneral.code === "DA_QIAO") {
        skillHealed = Math.round(actorTroops * 0.08 * actingGeneral.skillPower * perMemberScale);
        skillMult = 1.15;
      } else {
        skillMult = actingGeneral.skillPower;
      }
      statusApplied = resolveGeneralStatus(actingGeneral);
      if (hasPairedKeyTactic && keyTacticSpec) {
        isKeyTacticCombo = true;
        skillMult *= 1.18;
        if (skillHealed > 0) skillHealed = Math.round(skillHealed * 1.18);
        comboLabel = `키전법 공명 · ${keyTacticSpec.name}`;
      }
    } else if (
      memberTactics.length > 0 &&
      rng() < Math.min(0.75, 0.38 + memberSkillBonus * 0.5)
    ) {
      const tacticIndex = (round - 1 + (member?.slotIndex ?? 0)) % memberTactics.length;
      const chosenTactic = memberTactics[tacticIndex];
      if (chosenTactic) {
        skillTriggered = chosenTactic;
        const tacticMeta = getTacticByName(chosenTactic);
        skillMult = tacticMeta ? Math.max(1.2, Math.min(1.55, tacticMeta.powerPct / 150)) : 1.25;
        statusApplied = resolveTacticStatus(chosenTactic);
        if (chosenTactic === "음양 조화" || chosenTactic === "도원 인덕령" || chosenTactic === "청낭 구명술") {
          skillHealed = Math.round(actorTroops * 0.05 * perMemberScale);
        }
        if (keyTacticSpec && chosenTactic === keyTacticSpec.name) {
          isKeyTacticCombo = true;
          skillMult *= 1.16;
          comboLabel = `키전법 해방 · ${chosenTactic}`;
        }
      }
    }

    // [Setup × Payoff] 상태이상 연쇄 폭발 콤보 판정 (부장 ↔ 주장 교차 연계 시 배율 추가 상승!)
    let comboMult = 1.0;
    if (skillTriggered) {
      const burnEntry = targetStatuses.BURN;
      const ctrlEntry = targetStatuses.DISARM ?? targetStatuses.CONFUSE ?? targetStatuses.WEAKEN ?? targetStatuses.SILENCE;
      const sustainEntry = actorStatuses.SHIELD ?? actorStatuses.REGEN;

      if (burnEntry && burnEntry.turns > 0 && (statusApplied === "BURN" || statusApplied === "STUN" || statusApplied === "PIERCE")) {
        const isPartnerLink = burnEntry.appliedBy !== generalName;
        comboMult = isPartnerLink ? 1.38 : 1.32;
        comboLabel = isPartnerLink
          ? `🔥 합동 화공폭발 (${burnEntry.appliedBy}→${generalName})`
          : isKeyTacticCombo
            ? `🔥 화공 극폭발 (${comboLabel})`
            : "🔥 연소 폭발 콤보";
      } else if (
        ctrlEntry &&
        ctrlEntry.turns > 0 &&
        (statusApplied === "DISARM" || statusApplied === "PIERCE" || statusApplied === "DOUBLE_STRIKE" || statusApplied === "INTIMIDATE")
      ) {
        const isPartnerLink = ctrlEntry.appliedBy !== generalName;
        comboMult = isPartnerLink ? 1.32 : 1.26;
        comboLabel = isPartnerLink
          ? `⚡ 협공 제압추격 (${ctrlEntry.appliedBy}→${generalName})`
          : isKeyTacticCombo
            ? `⚡ 제압 극연쇄 (${comboLabel})`
            : "⚡ 제압 추격 콤보";
      } else if (
        sustainEntry &&
        sustainEntry.turns > 0 &&
        (statusApplied === "SHIELD" || statusApplied === "REGEN" || statusApplied === "CLEANSE")
      ) {
        const isPartnerLink = sustainEntry.appliedBy !== generalName;
        skillHealed = Math.round((skillHealed || actorTroops * 0.032 * perMemberScale) * (isPartnerLink ? 1.35 : 1.25));
        comboLabel = isPartnerLink
          ? `🛡️ 동료 철벽결속 (${sustainEntry.appliedBy}→${generalName})`
          : isKeyTacticCombo
            ? `🛡️ 철벽 결속 (${comboLabel})`
            : "🛡️ 철벽 유지력 콤보";
      }
    }

    // 3. 전투 피해 계산 (개별 무장 스탯 + 부대 시너지 + 인원 정규화 + 병종상성 + 콤보 폭발)
    const troopFactor = Math.sqrt(actorTroops) * 2.1 * perMemberScale;
    const memberOffense = member?.offense ?? actorPower.offense;
    const memberBuildMult = member?.buildMult ?? actorPower.buildMult;
    const statRatio = Math.max(
      0.55,
      Math.min(2.45, memberOffense / Math.max(35, targetPower.defense))
    );
    const variance = 0.9 + rng() * 0.2;

    let statusDamageMult = 1.0;
    if ((actorStatuses.CONFUSE?.turns ?? 0) > 0) statusDamageMult *= 0.55;
    if ((actorStatuses.DISARM?.turns ?? 0) > 0 && skillTriggered === null) statusDamageMult *= 0.45;
    if ((actorStatuses.WEAKEN?.turns ?? 0) > 0) statusDamageMult *= 0.65;
    if ((targetStatuses.SHIELD?.turns ?? 0) > 0) statusDamageMult *= 0.7;

    const rawDamage = Math.max(
      10,
      Math.round(
        troopFactor * statRatio * counter * skillMult * comboMult * memberBuildMult * variance * statusDamageMult
      )
    );

    if (isAtk) {
      defTroops = Math.max(0, defTroops - rawDamage);
      if (skillHealed > 0) atkTroops = Math.min(initialAtk, atkTroops + skillHealed);
    } else {
      atkTroops = Math.max(0, atkTroops - rawDamage);
      if (skillHealed > 0) defTroops = Math.min(initialDef, defTroops + skillHealed);
    }

    // 4. 신규 상태이상 2턴 부여 (누가 걸었는지 appliedBy 기록 → 다음 부장/주장이 교차 폭발!)
    if (statusApplied) {
      const entry: ActiveStatusEntry = { turns: STATUS_DURATION_TURNS, appliedBy: generalName };
      if (isSelfBuffStatus(statusApplied)) {
        actorStatuses[statusApplied] = entry;
      } else {
        targetStatuses[statusApplied] = entry;
      }
    }

    const totalHealed = regenHealed + skillHealed;
    const statusLabel = statusApplied ? STATUS_EFFECT_LABELS[statusApplied] : null;
    const statusTag = statusLabel ? ` · [${statusLabel}] ${STATUS_DURATION_TURNS}턴 부여` : "";
    const comboTag = comboLabel ? ` · ★${comboLabel}` : "";
    const dotTag = dotNotes.length > 0 ? ` (${dotNotes.join(", ")})` : "";
    const roleTag = member ? `[${member.slotLabel}] ` : "";
    const note = skillTriggered
      ? `${roleTag}${generalName}의 전법 [${skillTriggered}] 발동!${comboTag} 피해 ${rawDamage}${totalHealed > 0 ? `, 회복 ${totalHealed}` : ""}${statusTag}${dotTag}`
      : `${roleTag}${generalName} 돌격! 피해 ${rawDamage}${dotTag}`;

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

  // 매 라운드 양 진영 편성 무장(최대 3인 vs 3인) 전원 속도순으로 행동!
  const turnQueue: Array<{ side: "ATTACKER" | "DEFENDER"; member: ComputedMemberProfile | null; speed: number }> = [];
  if (atkPower.members.length > 0) {
    for (const m of atkPower.members) {
      turnQueue.push({ side: "ATTACKER", member: m, speed: m.speed });
    }
  } else {
    turnQueue.push({ side: "ATTACKER", member: null, speed: atkPower.speed });
  }
  if (defPower.members.length > 0) {
    for (const m of defPower.members) {
      turnQueue.push({ side: "DEFENDER", member: m, speed: m.speed });
    }
  } else {
    turnQueue.push({ side: "DEFENDER", member: null, speed: defPower.speed });
  }

  turnQueue.sort((a, b) => {
    if (b.speed !== a.speed) return b.speed - a.speed;
    return a.side === "ATTACKER" ? -1 : 1;
  });

  for (let round = 1; round <= 8; round++) {
    if (atkTroops <= 0 || defTroops <= 0) break;
    let atkDidFirst = false;
    let defDidFirst = false;

    for (const item of turnQueue) {
      if (atkTroops <= 0 || defTroops <= 0) break;
      const isFirst = item.side === "ATTACKER" ? !atkDidFirst : !defDidFirst;
      if (item.side === "ATTACKER") atkDidFirst = true;
      else defDidFirst = true;
      executeMemberTurn(round, item.side, item.member, isFirst);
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
