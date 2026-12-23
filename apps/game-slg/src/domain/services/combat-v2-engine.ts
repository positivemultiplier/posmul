import type {
  BattleOutcome,
  BattleRoundLog,
  GeneralEntity,
  StatusEffectCode,
} from "../entities/game-models";
import {
  getAptitudeMultiplier,
  getTroopCounterMultiplier,
  TROOP_SIEGE_MULTIPLIER,
  type TroopType,
} from "../value-objects/troop-type";
import { getTacticByName } from "./tactics-catalog";

/**
 * PosMul 삼국지 천하결전 전투 엔진 v2 (GDD v1.0 · Combat Lead & Sim QA 의결 정본)
 * - 진영당 최대 3인 개별 CombatantState (주장 격파 시 즉시 승패 확정)
 * - 12종(+REGEN 호환) 상태효과 스택 엔진 & [Setup × Payoff] 동적 상태 폭발 콤보
 * - 곱연산 글로벌 피감 70% 하드캡 + 최소 피해 20% 하한 (0딜 무적 0건 보장)
 * - 스킬 Lv.1~5 S-커브(70% 성장 압축, 발동률 레벨 독립 고정) + 성채 연전 피로(Siege Fatigue)
 */

export const MAX_DAMAGE_REDUCTION_CAP = 0.7;
export const MIN_DAMAGE_FLOOR_RATIO = 0.2;

export const STATUS_LABELS_V2: Readonly<Record<StatusEffectCode, string>> = {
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

const HARMFUL_STATUSES: ReadonlySet<StatusEffectCode> = new Set([
  "BURN",
  "BLEED",
  "DISARM",
  "SILENCE",
  "STUN",
  "CONFUSE",
  "INTIMIDATE",
  "WEAKEN",
]);

const STACKABLE_STATUSES: ReadonlySet<StatusEffectCode> = new Set(["BURN", "BLEED", "SHIELD"]);

/** 스킬 Lv.1~5 S-커브 배율표 (발동률은 레벨과 무관하게 고정, 위력만 70% 범위 압축 성장) */
const SKILL_S_CURVE_TABLE: readonly number[] = [1.0, 1.18, 1.38, 1.56, 1.7];

export function computeSkillSCurveMultiplier(tacticLevel: number): number {
  const idx = Math.max(0, Math.min(SKILL_S_CURVE_TABLE.length - 1, Math.floor(tacticLevel) - 1));
  return SKILL_S_CURVE_TABLE[idx] ?? 1.0;
}

/** 곱연산 피감 계산 + 70% 글로벌 하드캡 + 파어(PIERCE) 관통 적용 */
export function computeEffectiveDamageReduction(
  reductionSources: ReadonlyArray<number>,
  hasPierce: boolean
): number {
  let passThrough = 1.0;
  for (const raw of reductionSources) {
    const clamped = Math.max(0, Math.min(0.6, raw));
    passThrough *= 1 - clamped;
  }
  const rawReduction = 1 - passThrough;
  const piercedReduction = hasPierce ? rawReduction * 0.65 : rawReduction;
  return Math.max(0, Math.min(MAX_DAMAGE_REDUCTION_CAP, piercedReduction));
}

/** 성채 연속 전투 피로도 (1인 풀각성 탱덱 무한 공성 방지) */
export function computeSiegeFatigueMultiplier(consecutiveWins: number): number {
  if (consecutiveWins <= 0) return 1.0;
  if (consecutiveWins === 1) return 0.94;
  if (consecutiveWins === 2) return 0.87;
  if (consecutiveWins === 3) return 0.78;
  return 0.68;
}

/** 단독 징병대 A안: 주인공 1인 편성일 때만 1장수 출진 예외 허용 */
export function canDeploySoloRecruitSquad(params: {
  readonly memberCount: number;
  readonly isProtagonistSolo: boolean;
}): boolean {
  if (params.memberCount >= 2) return true;
  if (params.memberCount === 1 && params.isProtagonistSolo) return true;
  return false;
}

export interface CombatV2MemberInput {
  readonly general: GeneralEntity;
  readonly level: number;
  readonly tacticLevel?: number;
  readonly equippedTactics?: ReadonlyArray<string>;
  readonly isProtagonist?: boolean;
}

export interface CombatV2SquadInput {
  readonly name: string;
  readonly troopType: TroopType;
  readonly troops: number;
  readonly consecutiveSiegeWins?: number;
  readonly members: ReadonlyArray<CombatV2MemberInput>;
}

export interface CombatV2Input {
  readonly seed: number;
  readonly attacker: CombatV2SquadInput;
  readonly defender: CombatV2SquadInput;
  readonly isCitySiege: boolean;
  readonly maxRounds?: number;
}

export interface CombatV2Result {
  readonly outcome: BattleOutcome;
  readonly roundsPlayed: number;
  readonly attackerLosses: number;
  readonly defenderLosses: number;
  readonly remainingAttackerTroops: number;
  readonly remainingDefenderTroops: number;
  readonly comboExplosionsTriggered: number;
  readonly siegeDamage: number;
  readonly rounds: BattleRoundLog[];
}

interface StatusEntry {
  turns: number;
  stacks: number;
}

interface CombatantState {
  readonly side: "ATTACKER" | "DEFENDER";
  readonly slotIndex: number;
  readonly isCommander: boolean;
  readonly name: string;
  readonly code: string;
  readonly isProtagonist: boolean;
  readonly might: number;
  readonly intellect: number;
  readonly leadership: number;
  readonly speed: number;
  readonly skillName: string;
  readonly skillType: GeneralEntity["skillType"];
  readonly skillRate: number;
  readonly skillPower: number;
  readonly tacticMult: number;
  readonly tactics: readonly string[];
  readonly maxTroops: number;
  troops: number;
  readonly statuses: Partial<Record<StatusEffectCode, StatusEntry>>;
}

function createMulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function distributeTroops(total: number, count: number): number[] {
  const safeTotal = Math.max(count, Math.floor(total));
  if (count <= 1) return [safeTotal];
  if (count === 2) {
    const first = Math.round(safeTotal * 0.55);
    return [first, Math.max(1, safeTotal - first)];
  }
  const c = Math.round(safeTotal * 0.4);
  const v1 = Math.round(safeTotal * 0.3);
  const v2 = Math.max(1, safeTotal - c - v1);
  return [c, v1, v2];
}

function buildCombatants(
  side: "ATTACKER" | "DEFENDER",
  squad: CombatV2SquadInput
): CombatantState[] {
  const fatigue = computeSiegeFatigueMultiplier(squad.consecutiveSiegeWins ?? 0);
  if (squad.members.length === 0) {
    const troops = Math.max(1, Math.floor(squad.troops));
    return [
      {
        side,
        slotIndex: 0,
        isCommander: true,
        name: squad.name,
        code: "GARRISON",
        isProtagonist: false,
        might: 62 * fatigue,
        intellect: 58 * fatigue,
        leadership: 65 * fatigue,
        speed: 55,
        skillName: "수비 진형",
        skillType: "PASSIVE",
        skillRate: 0.25,
        skillPower: 1.15,
        tacticMult: 1.0,
        tactics: [],
        maxTroops: troops,
        troops,
        statuses: {},
      },
    ];
  }

  const members = squad.members.slice(0, 3);
  const slices = distributeTroops(squad.troops, members.length);
  // 국가 시너지 (주인공 '천명의 군주' 와일드카드 지원: 3인 동일 국가 시 공방 +10%)
  const nonWildcardFactions = new Set(
    members.filter((m) => !m.isProtagonist).map((m) => m.general.faction)
  );
  const nationMult = members.length === 3 && nonWildcardFactions.size <= 1 ? 1.1 : 1.0;

  return members.map((m, idx) => {
    const g = m.general;
    const apt = getAptitudeMultiplier(g.aptitudes[squad.troopType] ?? "B");
    const lvScale = 1 + Math.max(0, m.level - 1) * 0.025;
    const mult = apt * lvScale * nationMult * fatigue;
    const troops = slices[idx] ?? 100;
    return {
      side,
      slotIndex: idx,
      isCommander: idx === 0,
      name: g.name,
      code: g.code,
      isProtagonist: Boolean(m.isProtagonist),
      might: g.might * mult,
      intellect: g.intellect * mult,
      leadership: g.leadership * mult,
      speed: g.speed * (1 + Math.max(0, m.level - 1) * 0.01),
      skillName: g.skillName,
      skillType: g.skillType,
      skillRate: g.skillRate,
      skillPower: g.skillPower,
      tacticMult: computeSkillSCurveMultiplier(m.tacticLevel ?? 1),
      tactics: [...(m.equippedTactics ?? [])],
      maxTroops: troops,
      troops,
      statuses: {},
    };
  });
}

function applyStatus(target: CombatantState, code: StatusEffectCode, turns = 2): void {
  if (code === "CLEANSE") {
    for (const key of Object.keys(target.statuses) as StatusEffectCode[]) {
      if (HARMFUL_STATUSES.has(key)) {
        delete target.statuses[key];
        return;
      }
    }
    return;
  }
  const cur = target.statuses[code];
  if (cur && STACKABLE_STATUSES.has(code)) {
    cur.turns = Math.max(cur.turns, turns);
    cur.stacks = Math.min(2, cur.stacks + 1);
  } else {
    target.statuses[code] = { turns, stacks: 1 };
  }
}

function tickDownStatuses(unit: CombatantState): void {
  for (const key of Object.keys(unit.statuses) as StatusEffectCode[]) {
    const entry = unit.statuses[key];
    if (!entry) continue;
    entry.turns -= 1;
    if (entry.turns <= 0) delete unit.statuses[key];
  }
}

function sumTroops(units: ReadonlyArray<CombatantState>): number {
  return units.reduce((acc, u) => acc + Math.max(0, u.troops), 0);
}

function isSideDefeated(units: ReadonlyArray<CombatantState>): boolean {
  const commander = units.find((u) => u.isCommander);
  return !commander || commander.troops <= 0 || sumTroops(units) <= 0;
}

function pickLivingTarget(
  enemies: ReadonlyArray<CombatantState>,
  rng: () => number
): CombatantState | null {
  const alive = enemies.filter((e) => e.troops > 0);
  if (alive.length === 0) return null;
  const idx = Math.floor(rng() * alive.length);
  return alive[idx] ?? alive[0] ?? null;
}

/** 3인 개별 CombatantState × 12종 상태효과 × [Setup × Payoff] 전투 v2 시뮬레이션 */
export function simulateCombatV2(input: CombatV2Input): CombatV2Result {
  const rng = createMulberry32(input.seed);
  const maxRounds = input.maxRounds ?? 8;
  const attackers = buildCombatants("ATTACKER", input.attacker);
  const defenders = buildCombatants("DEFENDER", input.defender);
  const initialAtk = sumTroops(attackers);
  const initialDef = sumTroops(defenders);

  const atkCounter = getTroopCounterMultiplier(input.attacker.troopType, input.defender.troopType);
  const defCounter = getTroopCounterMultiplier(input.defender.troopType, input.attacker.troopType);

  const rounds: BattleRoundLog[] = [];
  let comboExplosionsTriggered = 0;

  // 0턴 개시: 지휘/패시브 전법 초기 상태효과 전개
  const applyOpeningCommandTactics = (allies: CombatantState[], enemies: CombatantState[]) => {
    for (const unit of allies) {
      for (const name of unit.tactics) {
        const spec = getTacticByName(name);
        if (!spec || (spec.category !== "지휘" && spec.category !== "패시브")) continue;
        for (const kw of spec.statusKeywords) {
          if (kw === "SHIELD" || kw === "REGEN" || kw === "DOUBLE_STRIKE" || kw === "CLEANSE") {
            applyStatus(unit, kw, 2);
          } else {
            const target = pickLivingTarget(enemies, rng);
            if (target) applyStatus(target, kw, 2);
          }
        }
      }
    }
  };
  applyOpeningCommandTactics(attackers, defenders);
  applyOpeningCommandTactics(defenders, attackers);

  let roundsPlayed = 0;
  for (let round = 1; round <= maxRounds; round++) {
    if (isSideDefeated(attackers) || isSideDefeated(defenders)) break;
    roundsPlayed = round;

    // 속도 내림차순 개별 행동 순서 결정
    const turnOrder = [...attackers, ...defenders]
      .filter((u) => u.troops > 0)
      .sort((a, b) => b.speed - a.speed || a.slotIndex - b.slotIndex);

    for (const actor of turnOrder) {
      if (actor.troops <= 0 || isSideDefeated(attackers) || isSideDefeated(defenders)) continue;

      const isAtk = actor.side === "ATTACKER";
      const allies = isAtk ? attackers : defenders;
      const enemies = isAtk ? defenders : attackers;
      const counter = isAtk ? atkCounter : defCounter;

      // 1. 턴 개시 지속 피해(연소·출혈) 및 재생(출혈 시 치유 -35%)
      const burn = actor.statuses.BURN;
      if (burn) {
        const burnDmg = Math.min(actor.troops, Math.max(8, Math.round(actor.troops * 0.05 * burn.stacks)));
        actor.troops = Math.max(0, actor.troops - burnDmg);
      }
      const bleed = actor.statuses.BLEED;
      if (bleed && actor.troops > 0) {
        const bleedDmg = Math.min(actor.troops, Math.max(6, Math.round(actor.troops * 0.04 * bleed.stacks)));
        actor.troops = Math.max(0, actor.troops - bleedDmg);
      }
      if (actor.troops <= 0) {
        tickDownStatuses(actor);
        continue;
      }

      let healed = 0;
      if (actor.statuses.REGEN) {
        const bleedHealPenalty = actor.statuses.BLEED ? 0.65 : 1.0;
        const rawHeal = Math.round(actor.maxTroops * 0.04 * bleedHealPenalty);
        const next = Math.min(actor.maxTroops, actor.troops + rawHeal);
        healed += Math.max(0, next - actor.troops);
        actor.troops = next;
      }

      // 2. 기절(STUN) 시 행동 불가
      if (actor.statuses.STUN) {
        tickDownStatuses(actor);
        rounds.push({
          round,
          actor: actor.side,
          generalName: actor.name,
          skillTriggered: null,
          damage: 0,
          healed,
          attackerTroopsAfter: sumTroops(attackers),
          defenderTroopsAfter: sumTroops(defenders),
          statusApplied: "STUN",
          statusLabel: STATUS_LABELS_V2.STUN,
          note: `${actor.name} 기절 상태로 행동 불가!`,
        });
        continue;
      }

      const target = pickLivingTarget(enemies, rng);
      if (!target) break;

      // 3. 고유 전법 / 장착 전법 발동 및 [Setup × Payoff] 판정
      let skillTriggered: string | null = null;
      let powerMult = 1.0;
      let statusApplied: StatusEffectCode | null = null;
      let bonusComboMult = 1.0;
      let isIntellectAttack = actor.intellect > actor.might;
      let hasPierce = Boolean(actor.statuses.PIERCE);

      const silenced = Boolean(actor.statuses.SILENCE);
      const disarmed = Boolean(actor.statuses.DISARM);

      if (!actor.isProtagonist && !silenced && rng() < Math.min(0.92, actor.skillRate)) {
        skillTriggered = actor.skillName;
        powerMult = actor.skillPower * (0.85 + (actor.tacticMult - 1) * 0.45);
        if (actor.code === "LIU_BEI" || actor.code === "HUA_TUO") {
          const healMult = actor.statuses.BLEED ? 0.65 : 1.0;
          for (const ally of allies.filter((a) => a.troops > 0)) {
            const gain = Math.round(ally.maxTroops * 0.055 * healMult);
            const after = Math.min(ally.maxTroops, ally.troops + gain);
            healed += Math.max(0, after - ally.troops);
            ally.troops = after;
          }
          statusApplied = "REGEN";
        } else if (actor.code === "ZHOU_YU" || actor.code === "ZHANG_JIAO" || actor.code === "YUAN_SHAO") {
          statusApplied = "BURN";
          isIntellectAttack = true;
        } else if (actor.code === "DONG_ZHUO") {
          statusApplied = "BLEED";
        } else if (actor.code === "SUN_JIAN" || actor.code === "ZHANG_FEI") {
          statusApplied = "INTIMIDATE";
          hasPierce = true;
        }
      } else if (actor.tactics.length > 0) {
        const chosenName = actor.tactics[(round + actor.slotIndex) % actor.tactics.length];
        const spec = getTacticByName(chosenName);
        if (spec) {
          const blocked =
            (spec.category === "액티브" && silenced) || (spec.category === "추격" && disarmed);
          const rate = Math.min(0.95, spec.triggerRate / 100);
          if (!blocked && rng() < rate) {
            skillTriggered = spec.name;
            powerMult = (spec.powerPct / 120) * (0.88 + (actor.tacticMult - 1) * 0.4);
            isIntellectAttack = spec.scaling === "INTELLECT";
            statusApplied = spec.statusKeywords[0] ?? null;
            if (spec.statusKeywords.includes("PIERCE")) hasPierce = true;
            if (spec.healRatio > 0) {
              const healMult = actor.statuses.BLEED ? 0.65 : 1.0;
              const gain = Math.round(actor.maxTroops * spec.healRatio * healMult);
              const after = Math.min(actor.maxTroops, actor.troops + gain);
              healed += Math.max(0, after - actor.troops);
              actor.troops = after;
            }
          }
        }
      }

      // [Setup × Payoff] 동적 상태 폭발 콤보 3종
      if (statusApplied === "BURN" && target.statuses.BURN) {
        bonusComboMult *= 1.45;
        comboExplosionsTriggered += 1;
      }
      if (target.statuses.INTIMIDATE) {
        bonusComboMult *= 1.35; // 위협 대상 확정 치명타
        comboExplosionsTriggered += 1;
      }
      const strikeCount = !disarmed && actor.statuses.DOUBLE_STRIKE ? 2 : 1;
      if (strikeCount === 2) {
        bonusComboMult *= 1.32;
      }

      // 4. 최종 피해 산출 (곱연산 70% 피감 하드캡 + 20% 최소 피해 하한 + 후반 교착 격화)
      const atkStat = isIntellectAttack ? actor.intellect : actor.might;
      const defStat = isIntellectAttack ? target.intellect * 0.85 + target.leadership * 0.15 : target.leadership;
      const effectiveDef = Math.max(25, hasPierce ? defStat * 0.75 : defStat);
      const statRatio = Math.max(0.55, Math.min(2.35, atkStat / effectiveDef));
      const lateRoundEscalation = 1 + Math.max(0, round - 4) * 0.08;
      const baseAttack =
        Math.sqrt(Math.max(1, actor.troops)) *
        4.75 *
        statRatio *
        counter *
        powerMult *
        bonusComboMult *
        lateRoundEscalation;

      const reductions: number[] = [];
      if (target.statuses.SHIELD) {
        reductions.push(0.22 * target.statuses.SHIELD.stacks);
      }
      if (actor.statuses.WEAKEN) {
        reductions.push(0.3);
      }
      if (actor.statuses.CONFUSE && rng() < 0.45) {
        reductions.push(0.45);
      }
      if (disarmed && skillTriggered === null) {
        reductions.push(0.55);
      }

      const effectiveDr = computeEffectiveDamageReduction(reductions, hasPierce);
      const damageMultiplier = Math.max(MIN_DAMAGE_FLOOR_RATIO, 1 - effectiveDr);
      const variance = 0.92 + rng() * 0.16;
      const finalDamage = Math.max(10, Math.round(baseAttack * damageMultiplier * variance));

      target.troops = Math.max(0, target.troops - finalDamage);

      // 상태효과 적용
      if (statusApplied) {
        if (
          statusApplied === "SHIELD" ||
          statusApplied === "REGEN" ||
          statusApplied === "DOUBLE_STRIKE" ||
          statusApplied === "CLEANSE" ||
          statusApplied === "PIERCE"
        ) {
          applyStatus(actor, statusApplied, 2);
        } else {
          applyStatus(target, statusApplied, 2);
        }
      }

      tickDownStatuses(actor);

      const statusLabel = statusApplied ? STATUS_LABELS_V2[statusApplied] : null;
      rounds.push({
        round,
        actor: actor.side,
        generalName: actor.name,
        skillTriggered,
        damage: finalDamage,
        healed,
        attackerTroopsAfter: sumTroops(attackers),
        defenderTroopsAfter: sumTroops(defenders),
        statusApplied,
        statusLabel,
        note: skillTriggered
          ? `${actor.name} [${skillTriggered}] → ${target.name} 피해 ${finalDamage}${statusLabel ? ` (${statusLabel})` : ""}`
          : `${actor.name} 통상 공격 → ${target.name} 피해 ${finalDamage}`,
      });
    }
  }

  const remainingAtk = sumTroops(attackers);
  const remainingDef = sumTroops(defenders);
  const atkDefeated = isSideDefeated(attackers);
  const defDefeated = isSideDefeated(defenders);

  let outcome: BattleOutcome;
  if (defDefeated && !atkDefeated) {
    outcome = "VICTORY";
  } else if (atkDefeated) {
    outcome = "DEFEAT";
  } else {
    outcome = "DRAW";
  }

  let siegeDamage = 0;
  if (input.isCitySiege && outcome === "VICTORY") {
    const siegeMult = TROOP_SIEGE_MULTIPLIER[input.attacker.troopType] ?? 1.0;
    siegeDamage = Math.max(
      80,
      Math.round((120 + attackers.length * 45 + Math.sqrt(Math.max(1, remainingAtk)) * 4.2) * siegeMult)
    );
  }

  return {
    outcome,
    roundsPlayed,
    attackerLosses: Math.max(0, initialAtk - remainingAtk),
    defenderLosses: Math.max(0, initialDef - remainingDef),
    remainingAttackerTroops: remainingAtk,
    remainingDefenderTroops: remainingDef,
    comboExplosionsTriggered,
    siegeDamage,
    rounds,
  };
}

// ── v3 전투 엔진 확장(36종 상태효과 · 6대 원소폭발 · 비선형 감쇠 · REACTION 훅 · 연참/무쌍저지) ──
export {
  ALL_STATUS_CODES_V3,
  applyNonlinearDiminishing,
  canTriggerNextChain,
  combineNonlinearRates,
  computeStreakModifier,
  ELEMENTAL_EXPLOSION_RECIPES,
  MAX_TRIGGER_CHAIN_DEPTH,
  NON_CONTROL_MARK_CODES,
  resolveElementalExplosion,
  STATUS_EFFECT_REGISTRY_V3,
  type ControlEffectCode,
  type CurseEffectCode,
  type ElementalExplosionCode,
  type ElementalExplosionRecipe,
  type NonControlMarkCode,
  type ReactionTriggerEvent,
  type SkillTimingV3,
  type StatusCategoryV3,
  type StatusEffectCodeV3,
  type StatusEffectSpecV3,
  type StreakCombatModifier,
} from "./combat-v3-status-registry";
export {
  buildReplayTimelineV3,
  type BestTurnMarker,
  type ReplayAttackStyle,
  type ReplayFloatingPopup,
  type ReplayFrameV3,
  type ReplayPopupKind,
  type ReplaySfxHint,
  type ReplayTimelineV3,
  type ReplayUnitSnapshot,
} from "./combat-v3-replay-timeline";

export {
  simulateCombatV3,
  triggerMarkCombinationStep,
  type CombatOrderEntry,
  type CombatTraceCategory,
  type CombatTraceEntry,
  type CombatTracePhase,
  type CombatV3Input,
  type CombatV3Result,
  type CombatV3RoundLog,
  type CombatV3SquadInput,
  type GeneralBattleStat,
  type TurnBattleSnapshot,
} from "./combat-v3-simulator";
