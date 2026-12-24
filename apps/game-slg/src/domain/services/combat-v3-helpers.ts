import {
  canTriggerNextChain,
  resolveElementalExplosion,
  type CurseEffectCode,
  type ElementalExplosionCode,
  type NonControlMarkCode,
  type ReactionTriggerEvent,
  type StatusEffectCodeV3,
} from "./combat-v3-status-registry";
import type { StrategicLanePosition } from "./faction-lane-buff.service";
import type { AwakeningBranch, GeneralV3Spec } from "./roster-30-generals-v3";
import {
  evaluateSquadCompositionV3,
  type SquadCompositionV3Result,
  type SquadMemberV3Input,
} from "./squad-composition-v3";
import {
  getSynergyItemByCode,
  PROTAGONIST_KEYSTONES,
  type ProtagonistKeystoneCode,
  type SynergyItemSpec,
} from "./synergy-items-v3";
import type { TroopType } from "../value-objects/troop-type";
import { getCommonTacticV3ById, type CommonTacticIdV3 } from "./common-tactics-v3";
import {
  josaIg,
  pushTrace,
  recordStackTrace,
  recordStatDeltaTrace,
  unitStatKey,
  type CombatTraceEntry,
  type GeneralBattleStat,
  type TurnBattleSnapshot,
} from "./combat-v3-trace";

/**
 * 전투 엔진 v3 런타임 상태 · 편성 빌더 · 표식 스텝 · 턴 종료 처리 헬퍼
 * - 외부 의존성 0 순수 도메인 보조 모듈
 */

export interface CombatV3SquadInput {
  readonly name: string;
  readonly troopType: TroopType;
  readonly troops: number;
  readonly lanePosition?: StrategicLanePosition | null;
  /** 전투 진입 시 누적 연참 수 (5 이상이면 천하무쌍 현상수배 상태) */
  readonly initialStreakCount?: number;
  /** 월드맵 전술 배율 (정찰·매복·망루·목책·사기 등, 기본 1.0) */
  readonly tacticalPowerMultiplier?: number;
  readonly members: ReadonlyArray<SquadMemberV3Input>;
}

export interface CombatV3Input {
  readonly seed: number;
  readonly attacker: CombatV3SquadInput;
  readonly defender: CombatV3SquadInput;
  readonly isCitySiege?: boolean;
  readonly maxRounds?: number;
}

export interface CombatV3RoundLog {
  readonly round: number;
  readonly actorSide: "ATTACKER" | "DEFENDER";
  readonly actorName: string;
  readonly action: string;
  readonly damage: number;
  readonly healed: number;
  readonly explosion?: ElementalExplosionCode;
  readonly reaction?: ReactionTriggerEvent;
  readonly streakEvent?: "STREAK_CHAIN" | "STREAK_UNRIVALED" | "STREAK_SHUTDOWN";
}

export interface UnitV3 {
  readonly side: "ATTACKER" | "DEFENDER";
  readonly slotIndex: number;
  readonly spec: GeneralV3Spec;
  readonly awakening: AwakeningBranch;
  readonly items: readonly SynergyItemSpec[];
  readonly commonTactics: readonly CommonTacticIdV3[];
  readonly keystone: ProtagonistKeystoneCode | null;
  troops: number;
  readonly maxTroops: number;
  shieldHp: number;
  might: number;
  intellect: number;
  leadership: number;
  speed: number;
  readonly marks: Set<NonControlMarkCode>;
  readonly statuses: Map<StatusEffectCodeV3, { stacks: number; turns: number }>;
  mirrorShieldUsed: boolean;
  cocUsedThisRound: boolean;
  firstAttackDone: boolean;
  unyieldingBlockCount: number;
  streakBannerBuffTurns: number;
  bloodStreakBuffTurns: number;
  disarmCounterUsedThisRound: boolean;
  reactionUsedThisRound: boolean;
  ironMaidenCountThisRound: number;
  antiHealTrapCountThisRound: number;
  buffSiphonUsedThisRound: boolean;
  extraKillStrikesThisRound: number;
  fatalSaveUsed: boolean;
}

export interface SideRuntime {
  readonly side: "ATTACKER" | "DEFENDER";
  readonly troopType: TroopType;
  readonly comp: SquadCompositionV3Result;
  readonly units: UnitV3[];
  streakCount: number;
  readonly startedUnrivaled: boolean;
}

export interface SimCtx {
  readonly rng: () => number;
  readonly isCitySiege: boolean;
  readonly explosions: Partial<Record<ElementalExplosionCode, number>>;
  readonly logs: CombatV3RoundLog[];
  readonly traces: CombatTraceEntry[];
  readonly generalStatsMap: Map<string, GeneralBattleStat>;
  readonly turnSnapshots: TurnBattleSnapshot[];
  readonly currentTurnEvents: string[];
  traceSeq: number;
  totalExplosions: number;
  reactionsTriggered: number;
  shutdownTriggered: boolean;
  maxChainDepthReached: number;
  attackerHealed: number;
  defenderHealed: number;
  round: number;
}

export function createMulberry32(seed: number): () => number {
  let t = (seed >>> 0) || 1;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export function hasItem(u: UnitV3, code: string): boolean {
  return u.items.some((i) => i.code === code);
}

export function hasCommonTactic(u: UnitV3, id: CommonTacticIdV3): boolean {
  return u.commonTactics.includes(id);
}

export function sideHasCommonTactic(s: SideRuntime, id: CommonTacticIdV3): boolean {
  return s.units.some((u) => u.troops > 0 && u.commonTactics.includes(id));
}

export function hasSet(
  s: SideRuntime,
  key: "STREAK_BANNER" | "PLAGUE_CENSER" | "GIANT_HUNTER_MARK"
): boolean {
  return s.comp.activeSquadSets.includes(key);
}

export function hasResonance(s: SideRuntime, code: string): boolean {
  return s.comp.tagResonances.some((r) => r.code === code);
}

export function hasBond(s: SideRuntime, code: string): boolean {
  return s.comp.historicalBonds.some((b) => b.code === code);
}

export function sumTroops(units: readonly UnitV3[]): number {
  return units.reduce((acc, u) => acc + Math.max(0, Math.round(u.troops)), 0);
}

export function getStatus(u: UnitV3, code: StatusEffectCodeV3): number {
  return u.statuses.get(code)?.stacks ?? 0;
}

export function addStatus(
  u: UnitV3,
  code: StatusEffectCodeV3,
  turns: number,
  stacks = 1,
  maxStacks = 5,
  ctx?: SimCtx,
  caster?: UnitV3
): boolean {
  const isHardCtrl =
    code === "STUN" ||
    code === "DISARM" ||
    code === "SILENCE" ||
    code === "CONFUSE" ||
    code === "TAUNT";
  if (isHardCtrl && getStatus(u, "UNYIELDING") > 0) {
    if (hasItem(u, "CLEAR_HAIRPIN")) {
      u.unyieldingBlockCount = Math.min(3, u.unyieldingBlockCount + 1);
    }
    return false;
  }
  const cur = u.statuses.get(code);
  const nextStacks = Math.min(maxStacks, (cur?.stacks ?? 0) + stacks);
  u.statuses.set(code, {
    stacks: nextStacks,
    turns: Math.max(cur?.turns ?? 0, turns),
  });
  if (ctx) {
    if (caster && caster.side !== u.side) {
      const stat = ctx.generalStatsMap.get(unitStatKey(caster));
      if (stat) stat.debuffsApplied += 1;
    }
    if (code === "BURN" || code === "POISON" || code === "BLEED" || code === "IRON_WALL") {
      recordStackTrace({
        ctx,
        side: u.side,
        targetName: u.spec.name,
        code,
        addedStacks: stacks,
        totalStacks: nextStacks,
        phase: ctx.round === 0 ? "FORMATION" : "ACTION",
      });
    }
  }
  return true;
}

export function applyCurse(
  target: UnitV3,
  caster: UnitV3,
  code: CurseEffectCode,
  turns: number,
  ctx?: SimCtx
): void {
  if (hasItem(target, "MIRROR_SHIELD") && !target.mirrorShieldUsed) {
    target.mirrorShieldUsed = true;
    addStatus(caster, code, turns, 1, 2, ctx, target);
    if (ctx) {
      pushTrace(ctx, {
        turn: ctx.round,
        phase: "REACTION",
        side: target.side,
        isDetail: false,
        isHighlight: true,
        category: "반응",
        message: `[${target.spec.name}]의 【거울의 방패】가 저주를 무효화하고 [${caster.spec.name}]에게 반사했습니다.`,
      });
    }
    return;
  }
  addStatus(target, code, turns, 1, 2, ctx, caster);
}

export function countBuffs(u: UnitV3): number {
  const keys: StatusEffectCodeV3[] = [
    "IRON_WALL", "EVASION", "FORTIFY", "UNYIELDING", "DAMAGE_SHARE", "STEALTH", "MULTI_STRIKE", "CRITICAL",
  ];
  return keys.reduce((acc, k) => acc + (getStatus(u, k) > 0 ? 1 : 0), 0);
}

export function countDebuffs(u: UnitV3): number {
  let n = u.marks.size;
  const keys: StatusEffectCodeV3[] = [
    "STUN", "DISARM", "SILENCE", "CONFUSE", "TAUNT", "VULNERABLE", "WEAKEN", "HEAL_BLOCK", "DECAY", "POISON", "BURN", "BLEED", "NEG_PENETRATION",
  ];
  for (const k of keys) if (getStatus(u, k) > 0) n += 1;
  return n;
}

/** 표식 부착 + 6대 원소폭발 단일 스텝 판정 (외부 단위 테스트 검증 겸용) */
export function triggerMarkCombinationStep(params: {
  readonly existingMarks: ReadonlySet<NonControlMarkCode>;
  readonly incomingMark: NonControlMarkCode;
  readonly currentChainDepth: number;
}): {
  readonly nextMarks: ReadonlySet<NonControlMarkCode>;
  readonly explosion: ElementalExplosionCode | null;
  readonly nextChainDepth: number;
  readonly blockedByRecursionGuard: boolean;
} {
  const next = new Set(params.existingMarks);
  const match = resolveElementalExplosion(next, params.incomingMark);
  if (!match) {
    next.add(params.incomingMark);
    return {
      nextMarks: next,
      explosion: null,
      nextChainDepth: params.currentChainDepth,
      blockedByRecursionGuard: false,
    };
  }
  if (!canTriggerNextChain(params.currentChainDepth)) {
    next.add(params.incomingMark);
    return {
      nextMarks: next,
      explosion: null,
      nextChainDepth: params.currentChainDepth,
      blockedByRecursionGuard: true,
    };
  }
  next.delete(match.consumedMark);
  return {
    nextMarks: next,
    explosion: match.recipe.code,
    nextChainDepth: params.currentChainDepth + 1,
    blockedByRecursionGuard: false,
  };
}

export function buildSide(
  side: "ATTACKER" | "DEFENDER",
  input: CombatV3SquadInput
): SideRuntime {
  const comp = evaluateSquadCompositionV3({
    members: input.members,
    lanePosition: input.lanePosition ?? null,
  });
  const count = Math.max(1, comp.resolvedGenerals.length);
  const totalTroops = Math.max(1, Math.round(input.troops));
  const basePerTroops = Math.floor(totalTroops / count);
  const remainderTroops = totalTroops - basePerTroops * count;
  const laneSpeedBonus = comp.laneBuff?.speedBonus ?? 0;
  const tacticalMult = Math.max(0.5, Math.min(2.0, input.tacticalPowerMultiplier ?? 1));

  const units: UnitV3[] = comp.resolvedGenerals.map((spec, idx) => {
    const raw = input.members[idx];
    const items = (raw?.itemCodes ?? [])
      .map((c) => getSynergyItemByCode(c))
      .filter((i): i is SynergyItemSpec => i !== null);
    const commonTactics = (raw?.commonTacticIds ?? [])
      .map((id) => getCommonTacticV3ById(id)?.id ?? null)
      .filter((id): id is CommonTacticIdV3 => id !== null)
      .slice(0, 2);
    const keystone = raw?.keystone ?? null;
    const ks = keystone ? PROTAGONIST_KEYSTONES[keystone] : null;
    let maxTroops = Math.max(1, basePerTroops + (idx === 0 ? remainderTroops : 0));
    const lvDelta = Math.max(0, Math.min(49, (raw?.level ?? 1) - 1));
    // 공정 상한(Lv.1~50) 기준 레벨 성장 반영: Lv.50 도달 시 공 +15% · 방 +10% + 투자 보너스 스탯 직결
    const baseMight = spec.stats.might * (1 + lvDelta * 0.003) + (raw?.bonusMight ?? 0);
    const baseInt = spec.stats.intellect * (1 + lvDelta * 0.003) + (raw?.bonusIntellect ?? 0);
    const baseLdr = spec.stats.leadership * (1 + lvDelta * 0.002) + (raw?.bonusLeadership ?? 0);
    const baseSpd = spec.stats.speed + (raw?.bonusSpeed ?? 0);
    let speed = Math.round(baseSpd) + (ks?.speedDelta ?? 0) + laneSpeedBonus;
    let might = Math.round(baseMight * tacticalMult);
    let intellect = Math.round(baseInt * tacticalMult);
    const leadership = Math.round(baseLdr);

    for (const item of items) {
      if (item.effect.speedBonus) speed += item.effect.speedBonus;
      if (item.penalty.speedPenalty) speed -= item.penalty.speedPenalty;
      if (item.penalty.maxTroopsPenalty) {
        maxTroops = Math.round(maxTroops * (1 - item.penalty.maxTroopsPenalty));
      }
      if (item.effect.hybridConvertRatio) {
        if (might >= intellect) intellect += Math.round(might * item.effect.hybridConvertRatio);
        else might += Math.round(intellect * item.effect.hybridConvertRatio);
      }
    }
    return {
      side,
      slotIndex: idx,
      spec,
      awakening: raw?.awakening ?? "A",
      items,
      commonTactics,
      keystone,
      troops: maxTroops,
      maxTroops,
      shieldHp: 0,
      might,
      intellect,
      leadership,
      speed,
      marks: new Set<NonControlMarkCode>(),
      statuses: new Map(),
      mirrorShieldUsed: false,
      cocUsedThisRound: false,
      firstAttackDone: false,
      unyieldingBlockCount: 0,
      streakBannerBuffTurns: 0,
      bloodStreakBuffTurns: 0,
      disarmCounterUsedThisRound: false,
      reactionUsedThisRound: false,
      ironMaidenCountThisRound: 0,
      antiHealTrapCountThisRound: 0,
      buffSiphonUsedThisRound: false,
      extraKillStrikesThisRound: 0,
      fatalSaveUsed: false,
    };
  });

  const initStreak = Math.max(0, Math.floor(input.initialStreakCount ?? 0));
  return {
    side,
    troopType: input.troopType,
    comp,
    units,
    streakCount: initStreak,
    startedUnrivaled: initStreak >= 5,
  };
}

export function applyOpeningBuffs(side: SideRuntime, opp: SideRuntime, ctx?: SimCtx): void {
  const leader = side.units[0];
  for (const u of side.units) {
    if (hasItem(u, "CLEAR_HAIRPIN")) addStatus(u, "UNYIELDING", 2, 1, 1, ctx);
    if (hasItem(u, "SHADOW_CLOAK")) addStatus(u, "STEALTH", 2, 1, 1, ctx);
    if (u.keystone === "MASTER_OF_REVERSAL") addStatus(u, "UNYIELDING", 8, 1, 1, ctx);
    if (u.spec.code === "ZHAO_YUN") addStatus(u, "UNYIELDING", 8, 1, 1, ctx);
    if (u.spec.code === "GAN_NING" && u.awakening !== "C") addStatus(u, "STEALTH", 2, 1, 1, ctx);
    if (u.spec.code === "SIMA_YI" && u.awakening !== "C") {
      addStatus(u, "IRON_WALL", 3, 2, 3, ctx);
      u.shieldHp += Math.round(u.maxTroops * 0.16);
    }
    if (u.spec.code === "GUO_JIA" && leader) {
      addStatus(leader, "UNYIELDING", u.awakening === "A" ? 3 : 2, 1, 1, ctx);
      addStatus(leader, "CRITICAL", 3, 1, 3, ctx);
      if (u.awakening === "A") addStatus(leader, "MULTI_STRIKE", 3, 1, 2, ctx);
    }
    if (u.spec.code === "DIAO_CHAN" && leader) {
      addStatus(leader, "CRITICAL", 3, 1, 3, ctx);
      const oppLeader = opp.units[0];
      if (oppLeader) {
        applyCurse(oppLeader, u, "VULNERABLE", hasBond(side, "CHAIN_PLOT") ? 3 : 2, ctx);
        addStatus(oppLeader, "CONFUSE", 2, 1, 1, ctx, u);
      }
    }
    if (u.spec.code === "LU_SU" && leader && u.slotIndex !== 0) {
      const ratio = u.awakening === "A" ? 0.4 : 0.25;
      const intGain = Math.round(u.intellect * ratio);
      const leadGain = Math.round(u.leadership * ratio);
      leader.intellect += intGain;
      leader.leadership += leadGain;
      if (ctx) {
        recordStatDeltaTrace({
          ctx, side: side.side, targetName: leader.spec.name, statLabel: "지력",
          delta: intGain, currentValue: leader.intellect, isIncrease: true, phase: "FORMATION",
        });
        recordStatDeltaTrace({
          ctx, side: side.side, targetName: leader.spec.name, statLabel: "통솔",
          delta: leadGain, currentValue: leader.leadership, isIncrease: true, phase: "FORMATION",
        });
      }
    }
  }
}

export function pickTarget(enemies: SideRuntime): UnitV3 | null {
  const alive = enemies.units.filter((u) => u.troops > 0);
  if (alive.length === 0) return null;
  const visible = alive.filter((u) => getStatus(u, "STEALTH") === 0);
  const pool = visible.length > 0 ? visible : alive;
  return pool[0] ?? null;
}

export function tickEndOfRound(side: SideRuntime, opp: SideRuntime, ctx?: SimCtx): void {
  const plagueBonus = hasResonance(opp, "VENOM_PLAGUE") ? 0.08 : 0;
  const laneDotMult = 1 + (opp.comp.laneBuff?.dotAndSustainBonus ?? 0);
  for (const u of side.units) {
    if (u.troops <= 0) continue;
    u.cocUsedThisRound = false;
    u.disarmCounterUsedThisRound = false;
    u.reactionUsedThisRound = false;
    u.ironMaidenCountThisRound = 0;
    u.antiHealTrapCountThisRound = 0;
    u.buffSiphonUsedThisRound = false;
    u.extraKillStrikesThisRound = 0;
    if (u.streakBannerBuffTurns > 0) u.streakBannerBuffTurns -= 1;
    if (u.bloodStreakBuffTurns > 0) u.bloodStreakBuffTurns -= 1;

    const totalDots = getStatus(u, "BURN") + getStatus(u, "POISON") + getStatus(u, "BLEED");
    if (totalDots > 0) {
      const debuffMult = 1 + Math.min(0.4, countDebuffs(u) * plagueBonus);
      const dotDmg = Math.round(u.maxTroops * 0.02 * totalDots * debuffMult * laneDotMult);
      u.troops = Math.max(0, u.troops - dotDmg);
      if (ctx && dotDmg > 0) {
        pushTrace(ctx, {
          turn: ctx.round,
          phase: "TURN_END",
          side: u.side,
          isDetail: true,
          isHighlight: false,
          category: "피해/회복",
          message: `[${u.spec.name}]${josaIg(u.spec.name)} 지속 피해(${totalDots}스택)로 병력이 ${dotDmg.toLocaleString()}(${Math.round(u.troops).toLocaleString()}) 손실됐습니다.`,
        });
      }
    }
    if (hasSet(opp, "PLAGUE_CENSER") && countDebuffs(u) >= 3 && totalDots > 0 && u.troops > 0) {
      const censerDmg = Math.round(u.maxTroops * 0.02 * totalDots * laneDotMult);
      u.troops = Math.max(0, u.troops - censerDmg);
      if (ctx && censerDmg > 0) {
        pushTrace(ctx, {
          turn: ctx.round,
          phase: "TURN_END",
          side: opp.side,
          isDetail: false,
          isHighlight: false,
          category: "아이템/키스톤",
          message: `[${u.spec.name}]${josaIg(u.spec.name)} 【역병의 향로】 2세트 효과로 병력이 ${censerDmg.toLocaleString()}(${Math.round(u.troops).toLocaleString()}) 손실됐습니다.`,
        });
      }
    }

    for (const [k, v] of Array.from(u.statuses.entries())) {
      if (v.turns <= 1) u.statuses.delete(k);
      else v.turns -= 1;
    }
  }
}
