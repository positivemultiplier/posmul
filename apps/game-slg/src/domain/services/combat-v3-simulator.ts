import type { BattleOutcome } from "../entities/game-models";
import { getTroopCounterMultiplier } from "../value-objects/troop-type";
import {
  canTriggerNextChain,
  computeStreakModifier,
  STATUS_EFFECT_REGISTRY_V3,
  type ElementalExplosionCode,
  type StatusEffectCodeV3,
} from "./combat-v3-status-registry";
import type { SquadCompositionV3Result } from "./squad-composition-v3";
import {
  addStatus,
  applyCurse,
  applyOpeningBuffs,
  buildSide,
  countBuffs,
  createMulberry32,
  getStatus,
  hasBond,
  hasCommonTactic,
  hasItem,
  hasResonance,
  hasSet,
  pickTarget,
  sumTroops,
  tickEndOfRound,
  triggerMarkCombinationStep,
  type CombatV3Input,
  type CombatV3RoundLog,
  type CombatV3SquadInput,
  type SideRuntime,
  type SimCtx,
  type UnitV3,
} from "./combat-v3-helpers";
import { applyMarkAndMaybeExplode, dealDamage, healUnit } from "./combat-v3-effects";
import {
  applyFormationCommonTactics,
  executePursuitCommonTactics,
  executeTurnCommonTactics,
} from "./combat-v3-tactics";
import {
  initGeneralStatsMap,
  pushTrace,
  recordActionOrderTrace,
  recordFormationTraces,
  recordStatDeltaTrace,
  recordTurnSnapshot,
  unitStatKey,
  type CombatOrderEntry,
  type CombatTraceCategory,
  type CombatTraceEntry,
  type CombatTracePhase,
  type GeneralBattleStat,
  type TurnBattleSnapshot,
} from "./combat-v3-trace";

export {
  triggerMarkCombinationStep,
  type CombatOrderEntry,
  type CombatTraceCategory,
  type CombatTraceEntry,
  type CombatTracePhase,
  type CombatV3Input,
  type CombatV3RoundLog,
  type CombatV3SquadInput,
  type GeneralBattleStat,
  type TurnBattleSnapshot,
};

export interface CombatV3Result {
  readonly outcome: BattleOutcome;
  readonly roundsPlayed: number;
  readonly attackerLosses: number;
  readonly defenderLosses: number;
  readonly attackerHealed: number;
  readonly defenderHealed: number;
  readonly remainingAttackerTroops: number;
  readonly remainingDefenderTroops: number;
  readonly explosionsTriggered: Readonly<Partial<Record<ElementalExplosionCode, number>>>;
  readonly totalExplosions: number;
  readonly reactionsTriggered: number;
  readonly shutdownTriggered: boolean;
  readonly maxChainDepthReached: number;
  readonly attackerStreakAfter: number;
  readonly defenderStreakAfter: number;
  readonly composition: {
    readonly attacker: SquadCompositionV3Result;
    readonly defender: SquadCompositionV3Result;
  };
  readonly rounds: readonly CombatV3RoundLog[];
  readonly traceEntries: readonly CombatTraceEntry[];
  readonly generalStats: readonly GeneralBattleStat[];
  readonly turnSnapshots: readonly TurnBattleSnapshot[];
}

function executeTurnAction(actor: UnitV3, allies: SideRuntime, enemies: SideRuntime, ctx: SimCtx): void {
  if (actor.troops <= 0 || getStatus(actor, "STUN") > 0) return;
  const target = pickTarget(enemies);
  if (!target) return;

  const counterMult = getTroopCounterMultiplier(allies.troopType, enemies.troopType);
  const streakMod = computeStreakModifier(allies.streakCount);
  const aoeLaneMult = 1 + (allies.comp.laneBuff?.aoeAndExplosionBonus ?? 0);
  const enemyIsUnrivaled = enemies.startedUnrivaled || enemies.streakCount >= 5;
  const antiMetaLaneMult = 1 + (enemyIsUnrivaled ? allies.comp.laneBuff?.antiUnrivaledBonus ?? 0 : 0);
  const hairpinMult = 1 + actor.unyieldingBlockCount * 0.12;
  const bannerMult = (actor.streakBannerBuffTurns > 0 ? 1.25 : 1.0) * (actor.bloodStreakBuffTurns > 0 ? 1.15 : 1.0);

  const allyTotal = sumTroops(allies.units);
  const enemyTotal = sumTroops(enemies.units);
  const enemyIsGiant = enemyIsUnrivaled || enemyTotal >= allyTotal * 1.2;
  let giantMult = antiMetaLaneMult;
  if (hasCommonTactic(actor, "GIANT_SLAYER_OATH") && (enemyIsUnrivaled || enemyTotal > allyTotal)) {
    giantMult *= 1.35;
  }
  if (hasSet(allies, "GIANT_HUNTER_MARK")) {
    if (enemyIsGiant) {
      giantMult *= 1.35;
      applyCurse(target, actor, "HEAL_BLOCK", 2, ctx);
    } else if (enemyTotal < allyTotal * 0.9) {
      giantMult *= 0.85;
    }
  }

  // 공용 일반전법(독무살포 · 허실강탈 반응 · 액티브 6종) 실행
  const tacticCallbacks = { dealDamage, applyMark: applyMarkAndMaybeExplode, healUnit };
  executeTurnCommonTactics(actor, allies, enemies, ctx, tacticCallbacks);

  // 법정 REACTION: 적이 버프 3개↑ 또는 천하무쌍 시 강탈해 아군 주장에게 2배 이식
  if (actor.spec.code === "FA_ZHENG" && (countBuffs(target) >= 3 || enemyIsUnrivaled)) {
    ctx.reactionsTriggered += 1;
    ctx.maxChainDepthReached = Math.max(ctx.maxChainDepthReached, 1);
    const faStat = ctx.generalStatsMap.get(unitStatKey(actor));
    if (faStat) faStat.reactionCount += 1;
    let stolenKey: StatusEffectCodeV3 | null = null;
    for (const k of ["UNYIELDING", "CRITICAL", "MULTI_STRIKE", "IRON_WALL"] as StatusEffectCodeV3[]) {
      if (target.statuses.delete(k)) {
        stolenKey = k;
        const leader = allies.units[0];
        if (leader && leader.troops > 0) addStatus(leader, k, 2, actor.awakening === "A" ? 2 : 1, 3, ctx, actor);
        break;
      }
    }
    const faMsg = stolenKey
      ? `이아치아 버프 강탈(${STATUS_EFFECT_REGISTRY_V3[stolenKey].label}) → 아군 주장 이식`
      : "이아치아 반응 → 적 천하무쌍 견제";
    ctx.logs.push({
      round: ctx.round,
      actorSide: allies.side,
      actorName: actor.spec.name,
      action: faMsg,
      damage: 0,
      healed: 0,
      reaction: "ON_ENEMY_BUFF_3",
    });
    pushTrace(ctx, {
      turn: ctx.round, phase: "REACTION", side: allies.side,
      isDetail: false, isHighlight: true, category: "반응",
      message: `[${actor.spec.name}] 반응 발동 — ${faMsg}`,
    });
  }

  // 장춘화 선제 스탯 강탈 + 천하무쌍 2배 절단
  if (actor.spec.code === "ZHANG_CHUNHUA" && getStatus(actor, "SILENCE") === 0) {
    const ratio = actor.awakening === "B" && enemyIsUnrivaled ? 0.38 : 0.18;
    const leader = allies.units[0];
    for (const e of enemies.units.filter((u) => u.troops > 0).slice(0, 2)) {
      const mSteal = Math.round(e.might * ratio * 100) / 100;
      const iSteal = Math.round(e.intellect * ratio * 100) / 100;
      e.might = Math.max(25, Math.round((e.might - mSteal) * 100) / 100);
      e.intellect = Math.max(25, Math.round((e.intellect - iSteal) * 100) / 100);
      recordStatDeltaTrace({
        ctx, side: e.side, targetName: e.spec.name, statLabel: "무력",
        delta: mSteal, currentValue: e.might, isIncrease: false,
      });
      recordStatDeltaTrace({
        ctx, side: e.side, targetName: e.spec.name, statLabel: "지력",
        delta: iSteal, currentValue: e.intellect, isIncrease: false,
      });
      if (leader && leader.troops > 0) {
        const mGain = Math.round(mSteal * 0.7 * 100) / 100;
        const iGain = Math.round(iSteal * 0.7 * 100) / 100;
        leader.might = Math.min(180, Math.round((leader.might + mGain) * 100) / 100);
        leader.intellect = Math.min(180, Math.round((leader.intellect + iGain) * 100) / 100);
        recordStatDeltaTrace({
          ctx, side: leader.side, targetName: leader.spec.name, statLabel: "무력",
          delta: mGain, currentValue: leader.might, isIncrease: true,
        });
      }
      applyCurse(e, actor, "WEAKEN", 1, ctx);
      if (actor.awakening === "B" && enemyIsUnrivaled) applyCurse(e, actor, "HEAL_BLOCK", 2, ctx);
    }
  }

  // 노숙 짝수 턴 철벽 + 보급
  if (actor.spec.code === "LU_SU" && ctx.round % 2 === 0) {
    const leader = allies.units[0];
    if (leader && leader.troops > 0) {
      if (actor.awakening === "B") addStatus(leader, "IRON_WALL", 2, 2, 3);
      healUnit(leader, leader.maxTroops * 0.1, true, allies, enemies, ctx, 0);
    }
  }

  // 사마의: 1~3턴 철벽+보강 수비, 4턴+ 잔여 병력 비례 압도(OVERPOWER) 복리 광역 타격
  if (actor.spec.code === "SIMA_YI") {
    if (ctx.round <= 3 && actor.awakening !== "C") {
      addStatus(actor, "IRON_WALL", 2, 1, 3);
      actor.shieldHp = Math.min(actor.maxTroops * 0.45, actor.shieldHp + Math.round(actor.maxTroops * 0.1));
    } else {
      const compound = actor.awakening === "A" ? Math.pow(1.15, Math.max(0, ctx.round - 4)) : 1.0;
      const overpowerBase = actor.troops * 0.17 * compound * counterMult * aoeLaneMult;
      let totalDmg = 0;
      for (const e of enemies.units.filter((u) => u.troops > 0)) {
        totalDmg += dealDamage({
          ctx, source: actor, target: e, allies, enemies,
          rawDamage: overpowerBase, isTrueDamage: false, isAoe: true, isIntellect: true, isFire: false, chainDepth: 0,
        });
      }
      ctx.logs.push({
        round: ctx.round,
        actorSide: allies.side,
        actorName: actor.spec.name,
        action: "낭고지상 · 압도 광역 강타",
        damage: totalDmg,
        healed: 0,
      });
      return;
    }
  }

  // 주유: 적 전체 화기 + 화상 2스택 (화염폭풍 광역 기폭은 1회로 제한해 3중 중첩 방지)
  if (actor.spec.code === "ZHOU_YU" && getStatus(actor, "SILENCE") === 0) {
    const fireDmg = Math.sqrt(Math.max(1, actor.troops)) * 3.1 * (actor.intellect / 85) * counterMult * aoeLaneMult * bannerMult;
    let totalDmg = 0;
    let explodedOnce = false;
    for (const e of enemies.units.filter((u) => u.troops > 0)) {
      addStatus(e, "BURN", 2, 2, 5, ctx, actor);
      totalDmg += dealDamage({
        ctx, source: actor, target: e, allies, enemies,
        rawDamage: fireDmg, isTrueDamage: false, isAoe: true, isIntellect: true, isFire: true, chainDepth: 0,
      });
      if (!explodedOnce) {
        if (applyMarkAndMaybeExplode(actor, e, "MARK_FIRE", allies, enemies, ctx, 0)) explodedOnce = true;
      } else {
        e.marks.add("MARK_FIRE");
      }
    }
    ctx.logs.push({
      round: ctx.round,
      actorSide: allies.side,
      actorName: actor.spec.name,
      action: "신화계 · 적 전체 화기 + 화상 2스택",
      damage: totalDmg,
      healed: 0,
    });
    return;
  }

  // 황개: 능동 고육지계 자해(4%) → 적 전체 화기+화상, B각성은 짝수 턴 또는 주장 생존 시 55% 확률로 전열 질풍 기폭
  if (actor.spec.code === "HUANG_GAI") {
    actor.troops = Math.max(1, actor.troops - Math.round(actor.maxTroops * 0.04));
    const aliveEnemies = enemies.units.filter((u) => u.troops > 0);
    for (const e of aliveEnemies) {
      addStatus(e, "BURN", 2, 1, 5, ctx, actor);
      e.marks.add("MARK_FIRE");
    }
    const leaderAlive = Boolean(allies.units[0] && allies.units[0].troops > 0);
    if (actor.awakening === "B" && aliveEnemies[0] && (leaderAlive ? ctx.round % 2 === 0 || ctx.rng() < 0.45 : ctx.rng() < 0.35)) {
      applyMarkAndMaybeExplode(actor, aliveEnemies[0], "MARK_WIND", allies, enemies, ctx, 0);
    }
    return;
  }

  // 관우: 위진화하 + C각성 거인 도살자(천하무쌍/병력 우위 시 2배 + 치유봉쇄 + 병력 30%↓ 처형)
  if (actor.spec.code === "GUAN_YU" && getStatus(actor, "SILENCE") === 0) {
    const giantSlayerHit = actor.awakening === "C" && (enemyIsUnrivaled || enemyTotal > allyTotal);
    const dmgMult = (giantSlayerHit ? 2.15 : 1.15) * counterMult * giantMult * bannerMult * hairpinMult;
    const base = Math.sqrt(Math.max(1, actor.troops)) * 4.5 * (actor.might / 82) * dmgMult;
    let totalDmg = 0;
    let executed = false;
    for (const e of enemies.units.filter((u) => u.troops > 0).slice(0, 2)) {
      applyMarkAndMaybeExplode(actor, e, "MARK_WET", allies, enemies, ctx, 0);
      if (giantSlayerHit) applyCurse(e, actor, "HEAL_BLOCK", 2);
      const isTrue = hasResonance(allies, "GIANT_SLAYER") && (enemyIsUnrivaled || countBuffs(e) >= 3);
      totalDmg += dealDamage({
        ctx, source: actor, target: e, allies, enemies,
        rawDamage: base * (isTrue ? 1.3 : 1.0), isTrueDamage: isTrue, isAoe: false, isIntellect: false, isFire: false, chainDepth: 0,
      });
      if (e.troops > 0 && e.troops / e.maxTroops < 0.3 && actor.awakening !== "B") {
        executed = true;
        totalDmg += dealDamage({
          ctx, source: actor, target: e, allies, enemies,
          rawDamage: e.troops + e.shieldHp + 50, isTrueDamage: true, isAoe: false, isIntellect: false, isFire: false, chainDepth: 0,
        });
      }
    }
    ctx.logs.push({
      round: ctx.round,
      actorSide: allies.side,
      actorName: actor.spec.name,
      action: `${giantSlayerHit ? "거인 도살자(2배+치유봉쇄)" : "위진화하"}${executed ? " + 처형!" : ""}`,
      damage: totalDmg,
      healed: 0,
    });
    return;
  }

  // 일반/추격 공격 (여포 연타 + 연환돌격 + 폭주의 쌍검/폭주연쇄 CoC + 추격 공용전법)
  if (getStatus(actor, "DISARM") > 0 || actor.keystone === "ELEMENTAL_DETONATOR") return;
  const isIntellect = actor.intellect > actor.might || hasCommonTactic(actor, "FORCE_TO_INTEL_CONV");
  const isFireBasic = hasCommonTactic(actor, "FORCE_TO_INTEL_CONV");
  const atkStat = isIntellect ? actor.intellect : actor.might;
  const defStat = isIntellect ? target.intellect : target.leadership;
  const statRatio = Math.max(0.65, Math.min(2.3, atkStat / Math.max(30, defStat)));
  const multiStrikeRate =
    (actor.spec.code === "LU_BU" ? 0.45 : 0) +
    (getStatus(actor, "MULTI_STRIKE") > 0 ? 0.25 : 0) +
    (hasCommonTactic(actor, "CHAIN_ASSAULT") ? 0.3 : 0);
  const hits = multiStrikeRate > 0 && ctx.rng() < Math.min(0.95, multiStrikeRate) ? 2 : 1;

  for (let h = 0; h < hits; h++) {
    const curTarget = pickTarget(enemies);
    if (!curTarget) break;

    const firstHitCrit = !actor.firstAttackDone && actor.spec.code === "LU_BU" && hasBond(allies, "CHAIN_PLOT");
    const critRate = Math.min(
      0.9,
      0.18 + (getStatus(actor, "CRITICAL") > 0 ? 0.32 : 0) + (hasCommonTactic(actor, "CHAIN_ASSAULT") ? 0.12 : 0)
    );
    const isCrit = firstHitCrit || ctx.rng() < critRate;
    const critMult = isCrit ? (hasResonance(allies, "GUERRILLA_STEALTH") ? 1.7 : 1.55) : 1.0;

    let power = Math.sqrt(Math.max(1, actor.troops)) * 4.5 * statRatio * counterMult * streakMod.damageDealtMult * giantMult * bannerMult * hairpinMult * critMult;
    if (actor.spec.code === "LU_BU") power *= 1.32;

    const dealt = dealDamage({
      ctx, source: actor, target: curTarget, allies, enemies,
      rawDamage: power, isTrueDamage: false, isAoe: false, isIntellect, isFire: isFireBasic, chainDepth: 0,
    });

    if (curTarget.troops > 0) {
      executePursuitCommonTactics(actor, curTarget, allies, enemies, ctx, tacticCallbacks);
    }

    if (!actor.firstAttackDone) {
      actor.firstAttackDone = true;
      if (hasItem(actor, "GALE_FEATHER") && ctx.round === 1) {
        applyMarkAndMaybeExplode(actor, curTarget, "MARK_WIND", allies, enemies, ctx, 0);
      }
    }

    const hasCoC =
      hasItem(actor, "FRENZY_TWIN_BLADES") ||
      actor.keystone === "GLASS_CANNON_COC" ||
      hasCommonTactic(actor, "OVERDRIVE_COC");
    if (isCrit && hasCoC && !actor.cocUsedThisRound && canTriggerNextChain(0) && curTarget.troops > 0) {
      actor.cocUsedThisRound = true;
      ctx.maxChainDepthReached = Math.max(ctx.maxChainDepthReached, 1);
      const cocDmg = dealDamage({
        ctx, source: actor, target: curTarget, allies, enemies,
        rawDamage: power * 0.88, isTrueDamage: false, isAoe: false, isIntellect: false, isFire: false, chainDepth: 1,
        skillLabel: hasCommonTactic(actor, "OVERDRIVE_COC") ? "폭주연쇄(치명타 시전)" : "치명타 시 시전(폭주의 쌍검)",
      });
      ctx.logs.push({
        round: ctx.round,
        actorSide: allies.side,
        actorName: actor.spec.name,
        action: `치명타 시 시전(CoC) 무료 추가타 → ${curTarget.spec.name}`,
        damage: cocDmg,
        healed: 0,
      });
    }

    if (h === 1 && curTarget.troops > 0 && hasItem(curTarget, "BINDING_IRON_CHAIN") && !curTarget.disarmCounterUsedThisRound && ctx.rng() < 0.5) {
      curTarget.disarmCounterUsedThisRound = true;
      ctx.reactionsTriggered += 1;
      ctx.maxChainDepthReached = Math.max(ctx.maxChainDepthReached, 1);
      addStatus(actor, "DISARM", 1, 1, 1);
      ctx.logs.push({
        round: ctx.round,
        actorSide: enemies.side,
        actorName: curTarget.spec.name,
        action: `속박의 철사슬 반격 → ${actor.spec.name} 무장해제`,
        damage: 0,
        healed: 0,
        reaction: "ON_ENEMY_MULTI_STRIKE",
      });
    }

    if (actor.keystone === "BLOOD_PACT" && dealt > 0) {
      healUnit(actor, dealt * 0.45, false, allies, enemies, ctx, 1);
    }
  }
}

/** v3 순수 도메인 3인 vs 3인 전투 시뮬레이터 */
export function simulateCombatV3(input: CombatV3Input): CombatV3Result {
  const maxRounds = Math.max(1, Math.min(12, input.maxRounds ?? 8));
  const atkSide = buildSide("ATTACKER", input.attacker);
  const defSide = buildSide("DEFENDER", input.defender);
  const initialAtk = sumTroops(atkSide.units);
  const initialDef = sumTroops(defSide.units);

  const ctx: SimCtx = {
    rng: createMulberry32(input.seed),
    isCitySiege: Boolean(input.isCitySiege),
    explosions: {},
    logs: [],
    traces: [],
    generalStatsMap: initGeneralStatsMap(atkSide, defSide),
    turnSnapshots: [],
    currentTurnEvents: [],
    traceSeq: 0,
    totalExplosions: 0,
    reactionsTriggered: 0,
    shutdownTriggered: false,
    maxChainDepthReached: 0,
    attackerHealed: 0,
    defenderHealed: 0,
    round: 0,
  };

  recordFormationTraces(atkSide, defSide, ctx);
  applyOpeningBuffs(atkSide, defSide, ctx);
  applyOpeningBuffs(defSide, atkSide, ctx);
  applyFormationCommonTactics(atkSide, defSide, ctx);
  applyFormationCommonTactics(defSide, atkSide, ctx);
  recordTurnSnapshot(0, initialAtk, initialDef, ctx);

  let roundsPlayed = 0;
  for (let round = 1; round <= maxRounds; round++) {
    if (sumTroops(atkSide.units) <= 0 || sumTroops(defSide.units) <= 0) break;
    ctx.round = round;
    roundsPlayed = round;

    const effSpeed = (u: { speed: number; streakBannerBuffTurns: number; statuses: Map<StatusEffectCodeV3, { stacks: number; turns: number }> }) =>
      u.speed * ((u.statuses.get("DECAY")?.stacks ?? 0) > 0 ? 0.6 : 1) + (u.streakBannerBuffTurns > 0 ? 20 : 0);

    const order = [...atkSide.units, ...defSide.units]
      .filter((u) => u.troops > 0)
      .sort((a, b) => effSpeed(b) - effSpeed(a) || a.slotIndex - b.slotIndex);

    recordActionOrderTrace(
      round,
      order,
      (u) => getStatus(u, "DECAY") > 0,
      (u) => effSpeed(u),
      ctx
    );

    for (const actor of order) {
      if (sumTroops(atkSide.units) <= 0 || sumTroops(defSide.units) <= 0) break;
      const allies = actor.side === "ATTACKER" ? atkSide : defSide;
      const enemies = actor.side === "ATTACKER" ? defSide : atkSide;
      executeTurnAction(actor, allies, enemies, ctx);
    }

    tickEndOfRound(atkSide, defSide, ctx);
    tickEndOfRound(defSide, atkSide, ctx);
    recordTurnSnapshot(round, sumTroops(atkSide.units), sumTroops(defSide.units), ctx);
  }

  for (const u of [...atkSide.units, ...defSide.units]) {
    const stat = ctx.generalStatsMap.get(unitStatKey(u));
    if (stat) stat.remainingTroops = Math.max(0, Math.round(u.troops));
  }

  const remAtk = sumTroops(atkSide.units);
  const remDef = sumTroops(defSide.units);
  let outcome: BattleOutcome;
  if (remDef <= 0 && remAtk > 0) outcome = "VICTORY";
  else if (remAtk <= 0 && remDef > 0) outcome = "DEFEAT";
  else if (remAtk > remDef * 1.05) outcome = "VICTORY";
  else if (remDef > remAtk * 1.05) outcome = "DEFEAT";
  else outcome = "DRAW";

  if (outcome === "VICTORY" && defSide.startedUnrivaled) ctx.shutdownTriggered = true;
  if (outcome === "DEFEAT" && atkSide.startedUnrivaled) ctx.shutdownTriggered = true;

  return {
    outcome,
    roundsPlayed,
    attackerLosses: Math.max(0, initialAtk - remAtk),
    defenderLosses: Math.max(0, initialDef - remDef),
    attackerHealed: ctx.attackerHealed,
    defenderHealed: ctx.defenderHealed,
    remainingAttackerTroops: remAtk,
    remainingDefenderTroops: remDef,
    explosionsTriggered: ctx.explosions,
    totalExplosions: ctx.totalExplosions,
    reactionsTriggered: ctx.reactionsTriggered,
    shutdownTriggered: ctx.shutdownTriggered,
    maxChainDepthReached: ctx.maxChainDepthReached,
    attackerStreakAfter: atkSide.streakCount,
    defenderStreakAfter: defSide.streakCount,
    composition: { attacker: atkSide.comp, defender: defSide.comp },
    rounds: ctx.logs,
    traceEntries: ctx.traces,
    generalStats: Array.from(ctx.generalStatsMap.values()),
    turnSnapshots: ctx.turnSnapshots,
  };
}
