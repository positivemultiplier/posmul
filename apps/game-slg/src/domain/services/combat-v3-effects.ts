import {
  applyNonlinearDiminishing,
  canTriggerNextChain,
  combineNonlinearRates,
  computeStreakModifier,
  type ElementalExplosionCode,
  type NonControlMarkCode,
  type StatusEffectCodeV3,
} from "./combat-v3-status-registry";
import {
  EXPLOSION_LOG_LABEL,
  EXPLOSION_SHORT_KR,
  pushTrace,
  recordDamageTrace,
  recordHealTrace,
  recordRateDiminishTrace,
  unitStatKey,
} from "./combat-v3-trace";
import { PROTAGONIST_KEYSTONES } from "./synergy-items-v3";
import {
  addStatus,
  applyCurse,
  getStatus,
  hasBond,
  hasCommonTactic,
  hasItem,
  hasResonance,
  hasSet,
  pickTarget,
  sideHasCommonTactic,
  sumTroops,
  triggerMarkCombinationStep,
  type SideRuntime,
  type SimCtx,
  type UnitV3,
} from "./combat-v3-helpers";
import {
  computeActualLifestealHeal,
  computeScaleInvariantDefenseMultiplier,
} from "./combat-v3-damage-curve";
import {
  triggerAntiHealTrapReaction,
  triggerIronMaidenReaction,
  triggerOnTakeDamageReaction,
} from "./combat-v3-tactics";

/**
 * 전투 엔진 v3 피해 · 치유 · REACTION · 6대 원소폭발 처리기
 * - 비선형 감쇠, 체인 깊이 1 차단, On-Kill 부상병 회수/연참/무쌍저지
 */

export function healUnit(
  target: UnitV3,
  amount: number,
  isExternal: boolean,
  allies: SideRuntime,
  enemies: SideRuntime,
  ctx: SimCtx,
  depth: number,
  skillLabel = "부상병 회복"
): number {
  if (amount <= 0 || target.troops <= 0) return 0;
  const ks = target.keystone ? PROTAGONIST_KEYSTONES[target.keystone] : null;
  if (
    isExternal &&
    (ks?.externalHealBlocked ||
      hasItem(target, "BLOOD_BUTCHER_BLADE") ||
      (target.spec.code === "LU_BU" && target.awakening === "C"))
  ) {
    return 0;
  }
  let mult = 1 + (allies.comp.laneBuff?.dotAndSustainBonus ?? 0);
  if (getStatus(target, "HEAL_BLOCK") > 0) {
    const hasHuaTuoC = allies.units.some(
      (a) => a.troops > 0 && a.spec.code === "HUA_TUO" && a.awakening === "C"
    );
    mult *= hasHuaTuoC ? 0.5 : 0.3;
  }
  if (hasSet(allies, "PLAGUE_CENSER")) mult *= 0.8;
  const gain = Math.max(0, Math.round(amount * mult));
  const after = Math.min(target.maxTroops, target.troops + gain);
  const actual = Math.max(0, after - target.troops);
  target.troops = after;
  if (actual > 0) {
    if (allies.side === "ATTACKER") ctx.attackerHealed += actual;
    else ctx.defenderHealed += actual;
    recordHealTrace({ ctx, target, skillLabel, healed: actual });
  }
  if (actual > 0 && canTriggerNextChain(depth)) {
    const chengYu = enemies.units.find(
      (e) => e.troops > 0 && e.spec.code === "CHENG_YU" && e.awakening === "C"
    );
    if (chengYu) {
      ctx.reactionsTriggered += 1;
      ctx.maxChainDepthReached = Math.max(ctx.maxChainDepthReached, depth + 1);
      const stat = ctx.generalStatsMap.get(unitStatKey(chengYu));
      if (stat) stat.reactionCount += 1;
      const counterHit = Math.round(actual * 0.7);
      target.troops = Math.max(0, target.troops - counterHit);
      ctx.logs.push({
        round: ctx.round,
        actorSide: enemies.side,
        actorName: chengYu.spec.name,
        action: `역치유의 덫 반격 → ${target.spec.name}`,
        damage: counterHit,
        healed: 0,
        reaction: "ON_ENEMY_HEAL",
      });
      recordDamageTrace({
        ctx, target, source: chengYu, skillLabel: "역치유의 덫", damage: counterHit, phase: "REACTION", isHighlight: true,
      });
    }
    triggerAntiHealTrapReaction({ healedTarget: target, healedAmount: actual, enemies, ctx, chainDepth: depth });
  }
  return actual;
}

export function dealDamage(params: {
  ctx: SimCtx;
  source: UnitV3;
  target: UnitV3;
  allies: SideRuntime;
  enemies: SideRuntime;
  rawDamage: number;
  isTrueDamage: boolean;
  isAoe: boolean;
  isIntellect: boolean;
  isFire: boolean;
  chainDepth: number;
  skillLabel?: string;
}): number {
  const { ctx, source, target, allies, enemies, isTrueDamage, isAoe, isIntellect, isFire, chainDepth } = params;
  const skillLabel = params.skillLabel ?? source.spec.uniqueSkill.name;
  if (target.troops <= 0 || params.rawDamage <= 0) return 0;

  let dmg = params.rawDamage;
  if (hasCommonTactic(source, "TRUE_DAMAGE_PIERCE")) dmg *= 0.85;
  if (getStatus(target, "VULNERABLE") > 0) dmg *= 1.25;
  if (getStatus(target, "NEG_PENETRATION") > 0) dmg *= 1.3;
  if (getStatus(source, "CONFUSE") > 0 && ctx.rng() < 0.45) dmg *= 0.55;
  dmg *= computeStreakModifier(enemies.streakCount).damageTakenMult;

  for (const it of target.items) {
    if (it.penalty.damageTakenIncrease) dmg *= 1 + it.penalty.damageTakenIncrease;
    if (isAoe && it.penalty.aoeTakenIncrease) dmg *= 1 + it.penalty.aoeTakenIncrease;
    if (isIntellect && it.penalty.intellectTakenIncrease) dmg *= 1 + it.penalty.intellectTakenIncrease;
  }
  if (target.keystone === "GLASS_CANNON_COC") dmg *= 1.3;

  if (!isTrueDamage) {
    // 스케일 불변 방어 곡선 적용 (sanguo-slg formula.go 원리: 공격 스탯 대비 방어·관통 비선형 정규화)
    const armorPen =
      (hasItem(source, "ARMOR_BREAKER_AWL") ? 0.28 : 0) +
      (getStatus(target, "NEG_PENETRATION") > 0 ? 0.25 : 0) +
      (hasCommonTactic(source, "ARMOR_BREAKER_FOLLOW") ? 0.18 : 0);
    const defenseCurve = computeScaleInvariantDefenseMultiplier({
      attackStat: isIntellect ? source.intellect : source.might,
      defenseStat: isIntellect ? target.intellect : target.leadership,
      armorPenetration: armorPen,
    });
    dmg *= defenseCurve.relativeDamageMultiplier;
    const evasionRates: number[] = [];
    if (getStatus(target, "EVASION") > 0) evasionRates.push(0.25);
    if (target.spec.code === "ZHAO_YUN" && target.awakening !== "C") evasionRates.push(0.25);
    if (ctx.round === 1 && hasResonance(enemies, "GUERRILLA_STEALTH")) evasionRates.push(0.15);
    const hasSureHit =
      hasItem(source, "CLAIRVOYANT_BOWSTRING") ||
      (source.spec.code === "LU_BU" && source.awakening === "B") ||
      (source.slotIndex === 0 && ctx.round <= 2 && sideHasCommonTactic(allies, "STRATEGIST_BOOST")) ||
      (allies.units.some((a) => a.troops > 0 && a.spec.code === "GUO_JIA") && ctx.round <= 3 && source.slotIndex === 0);
    if (ctx.round <= 2 && sideHasCommonTactic(enemies, "SHADOW_SKIRMISH")) evasionRates.push(0.18);

    if (!hasSureHit && !isAoe && evasionRates.length > 0 && ctx.rng() < combineNonlinearRates(evasionRates, 0.65)) {
      if (target.spec.code === "ZHAO_YUN" && canTriggerNextChain(chainDepth)) {
        ctx.reactionsTriggered += 1;
        ctx.maxChainDepthReached = Math.max(ctx.maxChainDepthReached, chainDepth + 1);
        source.marks.add("MARK_RIFT");
      }
      return 0;
    }

    const drRates: number[] = [];
    if (ctx.round <= 3 && hasResonance(enemies, "IRON_FORTRESS")) drRates.push(0.12);
    if (ctx.round <= 3 && sideHasCommonTactic(enemies, "IRON_FORTRESS")) drRates.push(0.18);
    if (hasCommonTactic(target, "GIANT_SLAYER_OATH") && (allies.startedUnrivaled || allies.streakCount >= 5 || sumTroops(allies.units) > sumTroops(enemies.units))) {
      drRates.push(0.2);
    }
    if (ctx.round <= 3 && enemies.units.some((e) => e.troops > 0 && e.spec.code === "GUO_JIA")) {
      drRates.push(target.slotIndex === 0 ? 0.3 : 0.14);
    }
    if (enemies.comp.laneBuff?.defenseBonus) drRates.push(enemies.comp.laneBuff.defenseBonus);
    if (getStatus(source, "WEAKEN") > 0) drRates.push(0.4);
    if (drRates.length > 0) {
      let acc = 0;
      for (const r of drRates) {
        const next = Math.min(0.72, applyNonlinearDiminishing(acc, r));
        const delta = Math.max(0, next - acc);
        if (delta > 0.001) {
          recordRateDiminishTrace({
            ctx,
            side: target.side,
            targetName: target.spec.name,
            deltaRate: delta,
            cumulativeRate: next,
          });
        }
        acc = next;
      }
      const trueRatio = hasCommonTactic(source, "TRUE_DAMAGE_PIERCE") ? 0.4 : 0;
      dmg *= trueRatio + (1 - trueRatio) * (1 - acc);
    }

    const iw = target.statuses.get("IRON_WALL");
    if (iw && iw.stacks > 0) {
      const pierceAwl = hasItem(source, "ARMOR_BREAKER_AWL");
      const strategistPierce = source.slotIndex === 0 && ctx.round <= 2 && sideHasCommonTactic(allies, "STRATEGIST_BOOST");
      iw.stacks -= 1;
      if (iw.stacks <= 0) target.statuses.delete("IRON_WALL");
      if (pierceAwl) {
        addStatus(target, "NEG_PENETRATION", 2, 1, 2);
        dmg *= 0.65;
      } else if (strategistPierce && enemies.troopType !== "SHIELD") {
        // 군사참모 1~2턴 필중 돌파: 비방패병(궁병 등)의 얇은 철벽 반감 관통
        dmg *= 0.65;
      } else {
        dmg *= 0.2;
      }
    }
  }

  // 전위·주태·호위결사 단일 호위 피해분담 (광역 화염폭풍에는 적용 안 됨)
  if (!isAoe && target.slotIndex === 0) {
    const guard = enemies.units.find(
      (e) =>
        e.troops > 0 &&
        e.slotIndex !== 0 &&
        (e.spec.code === "DIAN_WEI" || e.spec.code === "ZHOU_TAI" || hasCommonTactic(e, "GUARDIAN_VOW"))
    );
    if (guard && !(guard.spec.code === "DIAN_WEI" && guard.awakening === "B")) {
      const baseShare = guard.spec.code === "DIAN_WEI" || guard.spec.code === "ZHOU_TAI" ? 0.55 : 0.35;
      const shareRatio = Math.min(0.8, baseShare + (hasBond(enemies, "WEI_IRON_WALL") && ctx.round <= 4 ? 0.2 : 0));
      const absorbed = Math.round(dmg * shareRatio);
      dmg = Math.max(1, Math.round(dmg - absorbed));
      const guardDealt = applyFinalHpLoss(guard, absorbed, ctx, source, allies, enemies, isFire, chainDepth);
      recordDamageTrace({ ctx, target: guard, source, skillLabel: `${skillLabel} (호위 분담)`, damage: guardDealt });
      if (guard.troops > 0 && canTriggerNextChain(chainDepth)) {
        triggerOnTakeDamageReaction(guard, source, enemies, allies, ctx, chainDepth, dealDamage);
      }
    }
  }

  const finalDmg = applyFinalHpLoss(target, Math.max(1, Math.round(dmg)), ctx, source, allies, enemies, isFire, chainDepth);
  recordDamageTrace({ ctx, target, source, skillLabel, damage: finalDmg });
  if (finalDmg > 0 && source.slotIndex === 0 && sideHasCommonTactic(allies, "BLOOD_SYPHON_CMD")) {
    const syphonHeal = computeActualLifestealHeal({ actualHpLoss: finalDmg, lifestealRatio: 0.25 });
    if (syphonHeal > 0) {
      healUnit(source, syphonHeal, false, allies, enemies, ctx, Math.max(1, chainDepth), "전혈회수");
    }
  }
  if (!isAoe && finalDmg > 0 && canTriggerNextChain(chainDepth)) {
    triggerIronMaidenReaction({
      victimSide: enemies, attacker: source, attackerSide: allies, damageTaken: finalDmg, ctx, chainDepth, dealDamage,
    });
  }
  if (target.troops > 0 && canTriggerNextChain(chainDepth)) {
    triggerOnTakeDamageReaction(target, source, enemies, allies, ctx, chainDepth, dealDamage);
  }
  return finalDmg;
}

function applyFinalHpLoss(
  target: UnitV3,
  dmg: number,
  ctx: SimCtx,
  killer: UnitV3,
  killerSide: SideRuntime,
  victimSide: SideRuntime,
  isFire: boolean,
  chainDepth: number
): number {
  let remaining = dmg;
  if (target.shieldHp > 0) {
    const absorbed = Math.min(target.shieldHp, remaining);
    target.shieldHp -= absorbed;
    remaining -= absorbed;
  }
  const prevTroops = target.troops;
  target.troops = Math.max(0, target.troops - remaining);
  if (target.troops === 0 && target.spec.code === "ZHOU_TAI" && target.awakening === "A" && !target.fatalSaveUsed) {
    target.fatalSaveUsed = true;
    target.troops = 1;
    addStatus(target, "IRON_WALL", 2, 2, 3);
  }
  const dealt = Math.max(0, prevTroops - target.troops);

  // 육손 ON_ENEMY_BURN_HIT 반응 (화상 전이 + 3스택↑ 침묵)
  if (isFire && dealt > 0 && canTriggerNextChain(chainDepth)) {
    const luXun = killerSide.units.find((u) => u.troops > 0 && u.spec.code === "LU_XUN");
    if (luXun && !luXun.reactionUsedThisRound) {
      luXun.reactionUsedThisRound = true;
      ctx.reactionsTriggered += 1;
      ctx.maxChainDepthReached = Math.max(ctx.maxChainDepthReached, chainDepth + 1);
      const stat = ctx.generalStatsMap.get(unitStatKey(luXun));
      if (stat) stat.reactionCount += 1;
      const other = victimSide.units.find((e) => e.troops > 0 && e.slotIndex !== target.slotIndex);
      if (other) {
        addStatus(other, "BURN", 2, luXun.awakening === "A" ? 2 : 1, 5, ctx, luXun);
        other.marks.add("MARK_FIRE");
        const silenced = getStatus(other, "BURN") >= 3 && addStatus(other, "SILENCE", 1, 1, 1, ctx, luXun);
        const msg = `화소연영 전이 → ${other.spec.name}${silenced ? " (침묵!)" : ""}`;
        ctx.logs.push({
          round: ctx.round,
          actorSide: killerSide.side,
          actorName: luXun.spec.name,
          action: msg,
          damage: 0,
          healed: 0,
          reaction: "ON_ENEMY_BURN_HIT",
        });
        pushTrace(ctx, {
          turn: ctx.round, phase: "REACTION", side: killerSide.side,
          isDetail: false, isHighlight: true, category: "반응",
          message: `[${luXun.spec.name}] 반응 발동 — ${msg}`,
        });
      }
    }
  }

  // On-Kill 사출 처리: 연참 + 부상병 회수 + 여포 일기당천 추가 타격 + 무쌍 저지
  if (prevTroops > 0 && target.troops === 0) {
    const diaoC = killerSide.units.some((u) => u.troops > 0 && u.spec.code === "DIAO_CHAN" && u.awakening === "C");
    const step = diaoC && (killer.spec.code === "LU_BU" || killer.spec.code === "PROTAGONIST") ? 2 : 1;
    killerSide.streakCount += step + (hasItem(killer, "BLOOD_BUTCHER_BLADE") ? 1 : 0);

    let totalKillHeal = 0;
    if (killer.spec.code === "LU_BU" && killer.awakening === "A") {
      totalKillHeal += healUnit(killer, killer.maxTroops * 0.2, false, killerSide, victimSide, ctx, Math.max(1, chainDepth));
      const nextTarget = pickTarget(victimSide);
      if (nextTarget && canTriggerNextChain(chainDepth) && killer.extraKillStrikesThisRound < 2) {
        killer.extraKillStrikesThisRound += 1;
        ctx.maxChainDepthReached = Math.max(ctx.maxChainDepthReached, chainDepth + 1);
        const followDmg = Math.round(Math.sqrt(Math.max(1, killer.troops)) * 5.2);
        dealDamage({
          ctx, source: killer, target: nextTarget, allies: killerSide, enemies: victimSide,
          rawDamage: followDmg, isTrueDamage: false, isAoe: false, isIntellect: false, isFire: false, chainDepth: chainDepth + 1,
        });
      }
    }
    if (hasItem(killer, "BLOOD_BUTCHER_BLADE")) {
      totalKillHeal += healUnit(killer, killer.maxTroops * 0.35, false, killerSide, victimSide, ctx, Math.max(1, chainDepth), "피의 도살도");
    }
    if (hasCommonTactic(killer, "BLOOD_STREAK_ENGINE")) {
      killerSide.streakCount += 1;
      killer.bloodStreakBuffTurns = 2;
      totalKillHeal += healUnit(killer, killer.maxTroops * 0.25, false, killerSide, victimSide, ctx, Math.max(1, chainDepth), "혈전연참");
    }
    if (hasResonance(killerSide, "STREAK_BATTERY")) {
      for (const a of killerSide.units) {
        totalKillHeal += healUnit(a, a.maxTroops * 0.15, true, killerSide, victimSide, ctx, Math.max(1, chainDepth));
      }
    }
    if (hasSet(killerSide, "STREAK_BANNER") && ctx.round <= 5) {
      for (const a of killerSide.units) a.streakBannerBuffTurns = 2;
    }
    const isShutdownKill = victimSide.startedUnrivaled || victimSide.streakCount >= 5;
    if (isShutdownKill) {
      ctx.shutdownTriggered = true;
      for (const a of killerSide.units) {
        totalKillHeal += healUnit(a, a.maxTroops * 0.18, true, killerSide, victimSide, ctx, Math.max(1, chainDepth));
      }
    }
    const streakEvent = isShutdownKill
      ? "STREAK_SHUTDOWN"
      : killerSide.streakCount >= 5
        ? "STREAK_UNRIVALED"
        : killerSide.streakCount >= 2
          ? "STREAK_CHAIN"
          : undefined;
    const killMsg = isShutdownKill
      ? `무쌍 저지!! ${target.spec.name} 격파 (부대 전원 부상병 회수)`
      : `${target.spec.name} 사출 (${killerSide.streakCount}연참)`;
    ctx.logs.push({
      round: ctx.round,
      actorSide: killerSide.side,
      actorName: killer.spec.name,
      action: killMsg,
      damage: dealt,
      healed: totalKillHeal,
      ...(streakEvent ? { streakEvent } : {}),
    });
    if (isShutdownKill) ctx.currentTurnEvents.push("⚡ 무쌍 저지!!");
    pushTrace(ctx, {
      turn: ctx.round,
      phase: "ACTION",
      side: killerSide.side,
      isDetail: false,
      isHighlight: Boolean(isShutdownKill || killerSide.streakCount >= 5),
      category: "피해/회복",
      message: `[${killer.spec.name}] ${killMsg}`,
    });
  }
  return dealt;
}

export function applyMarkAndMaybeExplode(
  caster: UnitV3,
  target: UnitV3,
  mark: NonControlMarkCode,
  allies: SideRuntime,
  enemies: SideRuntime,
  ctx: SimCtx,
  chainDepth: number
): ElementalExplosionCode | null {
  if (target.troops <= 0) return null;
  const step = triggerMarkCombinationStep({
    existingMarks: target.marks,
    incomingMark: mark,
    currentChainDepth: chainDepth,
  });
  target.marks.clear();
  for (const m of step.nextMarks) target.marks.add(m);
  if (!step.explosion) return null;

  ctx.maxChainDepthReached = Math.max(ctx.maxChainDepthReached, step.nextChainDepth);
  ctx.totalExplosions += 1;
  ctx.explosions[step.explosion] = (ctx.explosions[step.explosion] ?? 0) + 1;
  const casterStat = ctx.generalStatsMap.get(unitStatKey(caster));
  if (casterStat) casterStat.explosionCount += 1;
  ctx.currentTurnEvents.push(EXPLOSION_SHORT_KR[step.explosion]);
  pushTrace(ctx, {
    turn: ctx.round,
    phase: "EXPLOSION",
    side: allies.side,
    isDetail: false,
    isHighlight: true,
    category: "폭발",
    message: `[${caster.spec.name}] ${EXPLOSION_SHORT_KR[step.explosion]} 기폭 — ${EXPLOSION_LOG_LABEL[step.explosion]}`,
  });

  const resonanceMult =
    (hasResonance(allies, "ELEMENTAL_2_PLUS_1") ? 1.25 : 1.0) *
    (1 + (allies.comp.laneBuff?.aoeAndExplosionBonus ?? 0));
  const base = Math.sqrt(Math.max(1, caster.troops)) * 3.8 * (Math.max(caster.intellect, caster.might) / 85) * resonanceMult;

  if (step.explosion === "FIRE_STORM") {
    const isShieldOrSiege = enemies.troopType === "SHIELD" || ctx.isCitySiege;
    let mult = 1.05;
    if (isShieldOrSiege) {
      mult *= 1.7;
      if (hasBond(allies, "RED_CLIFF_FIRE")) mult *= 1.3;
      if (allies.units.some((a) => a.troops > 0 && a.spec.code === "ZHOU_YU" && a.awakening === "A")) mult *= 1.4;
    }
    const ratio = isShieldOrSiege ? 0.78 : 0.52;
    for (const e of enemies.units.filter((u) => u.troops > 0)) {
      addStatus(e, "BURN", 2, 1, 5);
      // 방패 밀집 진형 소각: 화염폭풍이 철벽 1스택을 태워 무력화
      if (isShieldOrSiege) {
        const iw = e.statuses.get("IRON_WALL");
        if (iw && iw.stacks > 0) {
          iw.stacks -= 1;
          if (iw.stacks <= 0) e.statuses.delete("IRON_WALL");
        }
      }
      dealDamage({
        ctx, source: caster, target: e, allies, enemies,
        rawDamage: base * mult * ratio, isTrueDamage: false, isAoe: true, isIntellect: true, isFire: true, chainDepth: step.nextChainDepth,
      });
    }
    if (hasItem(caster, "CHIBI_FIRE_TALISMAN")) {
      healUnit(caster, caster.maxTroops * 0.08, false, allies, enemies, ctx, step.nextChainDepth, "적벽의 화부");
    }
  } else if (step.explosion === "CHAIN_LIGHTNING") {
    for (const e of enemies.units.filter((u) => u.troops > 0)) {
      addStatus(e, "STUN", 1, 1, 1);
      if (hasItem(caster, "CHAIN_LINK_SHACKLE")) applyCurse(e, caster, "DECAY", 1);
      dealDamage({
        ctx, source: caster, target: e, allies, enemies,
        rawDamage: base * 0.85, isTrueDamage: true, isAoe: true, isIntellect: true, isFire: false, chainDepth: step.nextChainDepth,
      });
    }
  } else if (step.explosion === "ROT_BURST") {
    const dotStacks = getStatus(target, "POISON") + getStatus(target, "BLEED");
    applyCurse(target, caster, "HEAL_BLOCK", 2);
    dealDamage({
      ctx, source: caster, target, allies, enemies,
      rawDamage: base * (1.1 + dotStacks * 0.35), isTrueDamage: true, isAoe: false, isIntellect: true, isFire: false, chainDepth: step.nextChainDepth,
    });
  } else if (step.explosion === "STEAM_FOG") {
    for (const a of allies.units.filter((u) => u.troops > 0)) addStatus(a, "EVASION", 2, 1, 3);
    for (const e of enemies.units.filter((u) => u.troops > 0)) applyCurse(e, caster, "WEAKEN", 1);
  } else if (step.explosion === "THUNDER_VORTEX") {
    const removable: StatusEffectCodeV3[] = ["UNYIELDING", "IRON_WALL", "FORTIFY", "CRITICAL", "EVASION"];
    let removed = 0;
    for (const k of removable) {
      if (removed >= 2) break;
      if (target.statuses.delete(k)) removed += 1;
    }
    applyCurse(target, caster, "DECAY", 2);
    dealDamage({
      ctx, source: caster, target, allies, enemies,
      rawDamage: base * 1.15, isTrueDamage: false, isAoe: false, isIntellect: true, isFire: false, chainDepth: step.nextChainDepth,
    });
  } else if (step.explosion === "ARMOR_MELT") {
    addStatus(target, "NEG_PENETRATION", 2, 1, 2);
    dealDamage({
      ctx, source: caster, target, allies, enemies,
      rawDamage: base * (enemies.troopType === "SHIELD" ? 1.45 : 1.1), isTrueDamage: true, isAoe: false, isIntellect: false, isFire: true, chainDepth: step.nextChainDepth,
    });
  }

  ctx.logs.push({
    round: ctx.round, actorSide: allies.side, actorName: caster.spec.name,
    action: EXPLOSION_LOG_LABEL[step.explosion], damage: Math.round(base), healed: 0, explosion: step.explosion,
  });
  return step.explosion;
}
