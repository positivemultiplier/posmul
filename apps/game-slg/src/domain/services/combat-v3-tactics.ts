import { getTroopCounterMultiplier } from "../value-objects/troop-type";
import {
  canTriggerNextChain,
  STATUS_EFFECT_REGISTRY_V3,
  type ElementalExplosionCode,
  type NonControlMarkCode,
  type StatusEffectCodeV3,
} from "./combat-v3-status-registry";
import { getCommonTacticV3ById } from "./common-tactics-v3";
import {
  addStatus,
  applyCurse,
  countBuffs,
  getStatus,
  hasCommonTactic,
  hasItem,
  hasResonance,
  type SideRuntime,
  type SimCtx,
  type UnitV3,
} from "./combat-v3-helpers";
import {
  pushTrace,
  recordStatDeltaTrace,
  unitStatKey,
} from "./combat-v3-trace";

/**
 * 공용 일반전법 24선 전투 실행기 (지휘/패시브/액티브/추격/반응)
 * - 0턴 포진 지휘·패시브 기록 + 턴 중 액티브·추격·반응 발동 및 풀 트레이스 출력
 * - MAX_TRIGGER_CHAIN_DEPTH ≤ 1 엄수, 외부 의존성 0
 */

export interface CommonTacticCallbacks {
  readonly dealDamage: (params: {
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
  }) => number;
  readonly applyMark: (
    caster: UnitV3,
    target: UnitV3,
    mark: NonControlMarkCode,
    allies: SideRuntime,
    enemies: SideRuntime,
    ctx: SimCtx,
    chainDepth: number
  ) => ElementalExplosionCode | null;
  readonly healUnit: (
    target: UnitV3,
    amount: number,
    isExternal: boolean,
    allies: SideRuntime,
    enemies: SideRuntime,
    ctx: SimCtx,
    depth: number,
    skillLabel?: string
  ) => number;
}

/** 0턴(포진): 지휘·패시브 공용 일반전법 적용 및 풀 트레이스 기록 */
export function applyFormationCommonTactics(
  side: SideRuntime,
  opp: SideRuntime,
  ctx: SimCtx
): void {
  const leader = side.units[0];

  for (const u of side.units) {
    for (const id of u.commonTactics) {
      const spec = getCommonTacticV3ById(id);
      if (!spec) continue;

      if (id === "IRON_FORTRESS") {
        for (const a of side.units) addStatus(a, "IRON_WALL", 3, 1, 3, ctx, u);
        pushTrace(ctx, {
          turn: 0, phase: "FORMATION", side: side.side, isDetail: false, isHighlight: false, category: "스킬",
          message: `[${u.spec.name}] 지휘 전법 【금성철벽】 발동 — 1~3턴 아군 전체 철벽 1스택 · 받는 피해 -18.00%`,
        });
      } else if (id === "GUARDIAN_VOW") {
        const shield = Math.round(u.maxTroops * 0.12);
        u.shieldHp += shield;
        addStatus(u, "DAMAGE_SHARE", 8, 1, 1, ctx, u);
        pushTrace(ctx, {
          turn: 0, phase: "FORMATION", side: side.side, isDetail: false, isHighlight: false, category: "스킬",
          message: `[${u.spec.name}] 지휘 전법 【호위결사】 발동 — 주장 피해 40.00% 분담 · 보강 보호막 ${shield.toLocaleString()}`,
        });
      } else if (id === "DISARM_DECREE") {
        const topMightEnemies = [...opp.units]
          .sort((a, b) => b.might - a.might)
          .slice(0, 2);
        const applied: string[] = [];
        for (const e of topMightEnemies) {
          if (ctx.rng() < 0.75 && addStatus(e, "DISARM", 2, 1, 1, ctx, u)) {
            applied.push(e.spec.name);
          }
        }
        pushTrace(ctx, {
          turn: 0, phase: "FORMATION", side: side.side, isDetail: false, isHighlight: false, category: "스킬",
          message:
            applied.length > 0
              ? `[${u.spec.name}] 지휘 전법 【무장박탈】 발동 — [${applied.join("·")}] 2턴 무장해제 부여`
              : `[${u.spec.name}] 지휘 전법 【무장박탈】 발동 — 적 불굴 저항으로 무장해제 불발`,
        });
      } else if (id === "BLOOD_SYPHON_CMD" && leader) {
        pushTrace(ctx, {
          turn: 0, phase: "FORMATION", side: side.side, isDetail: false, isHighlight: false, category: "스킬",
          message: `[${u.spec.name}] 지휘 전법 【전혈회수】 발동 — [${leader.spec.name}] 광전 흡혈 25.00% 상시 부여`,
        });
      } else if (id === "STRATEGIST_BOOST" && leader) {
        if (leader.might >= leader.intellect) {
          const delta = Math.round(leader.might * 0.22 * 100) / 100;
          leader.might = Math.round((leader.might + delta) * 100) / 100;
          recordStatDeltaTrace({
            ctx, side: side.side, targetName: leader.spec.name, statLabel: "무력",
            delta, currentValue: leader.might, isIncrease: true, phase: "FORMATION",
          });
        } else {
          const delta = Math.round(leader.intellect * 0.22 * 100) / 100;
          leader.intellect = Math.round((leader.intellect + delta) * 100) / 100;
          recordStatDeltaTrace({
            ctx, side: side.side, targetName: leader.spec.name, statLabel: "지력",
            delta, currentValue: leader.intellect, isIncrease: true, phase: "FORMATION",
          });
        }
        pushTrace(ctx, {
          turn: 0, phase: "FORMATION", side: side.side, isDetail: false, isHighlight: false, category: "스킬",
          message: `[${u.spec.name}] 지휘 전법 【군사참모】 발동 — [${leader.spec.name}] 주스탯 +22.00% · 1~2턴 필중`,
        });
      } else if (id === "SHADOW_SKIRMISH") {
        for (const a of side.units) {
          if (a.slotIndex > 0) addStatus(a, "STEALTH", 2, 1, 1, ctx, u);
          addStatus(a, "EVASION", 2, 1, 3, ctx, u);
        }
        pushTrace(ctx, {
          turn: 0, phase: "FORMATION", side: side.side, isDetail: false, isHighlight: false, category: "스킬",
          message: `[${u.spec.name}] 지휘 전법 【은영유격】 발동 — 1~2턴 후열 은신 · 전체 회피 +18.00%`,
        });
      } else if (id === "FORCE_TO_INTEL_CONV") {
        const gain = Math.round(u.might * 0.45 * 100) / 100;
        u.intellect = Math.round((u.intellect + gain) * 100) / 100;
        recordStatDeltaTrace({
          ctx, side: side.side, targetName: u.spec.name, statLabel: "지력",
          delta: gain, currentValue: u.intellect, isIncrease: true, phase: "FORMATION",
        });
        pushTrace(ctx, {
          turn: 0, phase: "FORMATION", side: side.side, isDetail: false, isHighlight: false, category: "스킬",
          message: `[${u.spec.name}] 패시브 【무지전환】 적용 — 무력 45.00% 지력 전환 및 평타 화공 전환`,
        });
      } else if (spec.timing === "PASSIVE" || spec.timing === "COMMAND") {
        pushTrace(ctx, {
          turn: 0, phase: "FORMATION", side: side.side, isDetail: true, isHighlight: false, category: "스킬",
          message: `[${u.spec.name}] ${spec.timingLabel} 【${spec.name}】 준비 완료 — ${spec.summary}`,
        });
      }
    }
  }
}

/** 턴 중 지휘(독무살포) + 액티브 공용 일반전법 6종 + 허실강탈 반응 실행 */
export function executeTurnCommonTactics(
  actor: UnitV3,
  allies: SideRuntime,
  enemies: SideRuntime,
  ctx: SimCtx,
  cb: CommonTacticCallbacks
): void {
  if (actor.troops <= 0) return;

  // 지휘: 독무살포 (1~4턴 매 턴 적 1~2인 맹독 + 중독 1스택)
  if (hasCommonTactic(actor, "VENOM_MIST_SPREAD") && ctx.round <= 4) {
    const targets = enemies.units.filter((e) => e.troops > 0).slice(0, 2);
    for (const e of targets) {
      addStatus(e, "POISON", 2, 1, 5, ctx, actor);
      cb.applyMark(actor, e, "MARK_VENOM", allies, enemies, ctx, 0);
    }
    if (targets.length > 0) {
      pushTrace(ctx, {
        turn: ctx.round, phase: "ACTION", side: allies.side, isDetail: false, isHighlight: false, category: "스킬",
        message: `[${actor.spec.name}] 【독무살포】 발동 — 적 ${targets.length}인에 맹독·중독 부여`,
      });
    }
  }

  // 반응: 허실강탈 (버프 3개↑ 또는 천하무쌍 적의 버프 1개 강탈 + 허약)
  if (hasCommonTactic(actor, "BUFF_SIPHON_REACT") && !actor.buffSiphonUsedThisRound) {
    const buffTarget = enemies.units.find(
      (e) => e.troops > 0 && (countBuffs(e) >= 3 || enemies.startedUnrivaled || enemies.streakCount >= 5)
    );
    if (buffTarget) {
      actor.buffSiphonUsedThisRound = true;
      ctx.reactionsTriggered += 1;
      ctx.maxChainDepthReached = Math.max(ctx.maxChainDepthReached, 1);
      const st = ctx.generalStatsMap.get(unitStatKey(actor));
      if (st) st.reactionCount += 1;
      let stolenLabel = "오라";
      for (const k of ["UNYIELDING", "CRITICAL", "MULTI_STRIKE", "IRON_WALL", "EVASION"] as StatusEffectCodeV3[]) {
        if (buffTarget.statuses.delete(k)) {
          stolenLabel = STATUS_EFFECT_REGISTRY_V3[k].label;
          addStatus(allies.units[0] ?? actor, k, 2, 1, 3, ctx, actor);
          break;
        }
      }
      applyCurse(buffTarget, actor, "WEAKEN", 2, ctx);
      pushTrace(ctx, {
        turn: ctx.round, phase: "REACTION", side: allies.side, isDetail: false, isHighlight: true, category: "반응",
        message: `[${actor.spec.name}] 반응 【허실강탈】 발동 — [${buffTarget.spec.name}]의 「${stolenLabel}」 강탈 및 허약 부여`,
      });
    }
  }

  if (getStatus(actor, "SILENCE") > 0) return;

  const counterMult = getTroopCounterMultiplier(allies.troopType, enemies.troopType);
  const aliveEnemies = enemies.units.filter((e) => e.troops > 0);
  if (aliveEnemies.length === 0) return;

  for (const id of actor.commonTactics) {
    if (id === "FIRE_WIND_CHAIN" && ctx.rng() < 0.45) {
      const targets = aliveEnemies.slice(0, 2);
      pushTrace(ctx, {
        turn: ctx.round, phase: "ACTION", side: allies.side, isDetail: false, isHighlight: false, category: "스킬",
        message: `[${actor.spec.name}] 액티브 【화풍연쇄】 발동 — 적 ${targets.length}인에 질풍 부여`,
      });
      // 화염폭풍은 적 전체 광역 폭발이므로 첫 대상 1회만 기폭하고 나머지는 표식만 부착
      let detonated = false;
      for (const e of targets) {
        if (!detonated) {
          if (getStatus(e, "BURN") > 0) e.marks.add("MARK_FIRE");
          if (cb.applyMark(actor, e, "MARK_WIND", allies, enemies, ctx, 0)) detonated = true;
        } else {
          e.marks.add("MARK_WIND");
        }
      }
    } else if (id === "WATER_THUNDER_STRIKE" && ctx.rng() < 0.45) {
      const targets = aliveEnemies.slice(0, 2);
      pushTrace(ctx, {
        turn: ctx.round, phase: "ACTION", side: allies.side, isDetail: false, isHighlight: false, category: "스킬",
        message: `[${actor.spec.name}] 액티브 【수뢰격진】 발동 — 적 ${targets.length}인에 수침 부여`,
      });
      for (const e of targets) cb.applyMark(actor, e, "MARK_WET", allies, enemies, ctx, 0);
    } else if (id === "MOUNTAIN_CRUSH" && ctx.rng() < 0.45) {
      const t = aliveEnemies[0]!;
      const raw = actor.troops * 0.14 * (actor.leadership / 85) * counterMult;
      cb.dealDamage({
        ctx, source: actor, target: t, allies, enemies,
        rawDamage: raw, isTrueDamage: false, isAoe: false, isIntellect: false, isFire: false, chainDepth: 0,
        skillLabel: "태산압정",
      });
      if (ctx.rng() < 0.35) addStatus(t, "STUN", 1, 1, 1, ctx, actor);
    } else if (id === "SILENCE_SEAL" && ctx.rng() < 0.45) {
      const topInt = [...aliveEnemies].sort((a, b) => b.intellect - a.intellect).slice(0, 2);
      for (const e of topInt) {
        if (ctx.rng() < 0.65) addStatus(e, "SILENCE", 1, 1, 1, ctx, actor);
        applyCurse(e, actor, "DECAY", 2, ctx);
      }
      pushTrace(ctx, {
        turn: ctx.round, phase: "ACTION", side: allies.side, isDetail: false, isHighlight: false, category: "스킬",
        message: `[${actor.spec.name}] 액티브 【언로봉쇄】 발동 — [${topInt.map((e) => e.spec.name).join("·")}] 침묵·노화 견제`,
      });
    } else if (id === "CUT_SUPPLY_LINE" && ctx.rng() < 0.5) {
      for (const e of aliveEnemies) {
        applyCurse(e, actor, "HEAL_BLOCK", 2, ctx);
        applyCurse(e, actor, "VULNERABLE", 2, ctx);
      }
      pushTrace(ctx, {
        turn: ctx.round, phase: "ACTION", side: allies.side, isDetail: false, isHighlight: false, category: "스킬",
        message: `[${actor.spec.name}] 액티브 【단량절곡】 발동 — 적 전체 치유봉쇄·취약 2턴 부여`,
      });
    } else if (id === "PURE_CLEANSE" && ctx.rng() < 0.5) {
      const alliesToHeal = allies.units.filter((a) => a.troops > 0).slice(0, 2);
      for (const a of alliesToHeal) {
        for (const bad of ["STUN", "DISARM", "SILENCE", "CONFUSE", "VULNERABLE", "WEAKEN", "HEAL_BLOCK", "DECAY", "BURN", "POISON", "BLEED"] as StatusEffectCodeV3[]) {
          a.statuses.delete(bad);
        }
        addStatus(a, "UNYIELDING", 1, 1, 1, ctx, actor);
        cb.healUnit(a, a.maxTroops * 0.08, true, allies, enemies, ctx, 0, "청명정화");
      }
      pushTrace(ctx, {
        turn: ctx.round, phase: "ACTION", side: allies.side, isDetail: false, isHighlight: false, category: "스킬",
        message: `[${actor.spec.name}] 액티브 【청명정화】 발동 — 아군 ${alliesToHeal.length}인 정화·회복·1턴 불굴`,
      });
    }
  }
}

/** 평타 직후 추격 공용 일반전법 2종(파갑강타 · 필중일섬) 실행 */
export function executePursuitCommonTactics(
  actor: UnitV3,
  target: UnitV3,
  allies: SideRuntime,
  enemies: SideRuntime,
  ctx: SimCtx,
  cb: CommonTacticCallbacks
): void {
  if (actor.troops <= 0 || target.troops <= 0 || getStatus(actor, "DISARM") > 0) return;

  if (hasCommonTactic(actor, "ARMOR_BREAKER_FOLLOW") && ctx.rng() < 0.45) {
    // 파쇄: 대상의 철벽 1스택 즉시 파괴 + 취약·균열 부여
    const iw = target.statuses.get("IRON_WALL");
    if (iw && iw.stacks > 0) {
      iw.stacks -= 1;
      if (iw.stacks <= 0) target.statuses.delete("IRON_WALL");
    }
    applyCurse(target, actor, "VULNERABLE", 2, ctx);
    cb.applyMark(actor, target, "MARK_RIFT", allies, enemies, ctx, 0);
    pushTrace(ctx, {
      turn: ctx.round, phase: "ACTION", side: allies.side, isDetail: false, isHighlight: false, category: "스킬",
      message: `[${actor.spec.name}] 추격 【파갑강타】 발동 — [${target.spec.name}] 철벽 파쇄·균열 부여`,
    });
  }

  if (hasCommonTactic(actor, "TRUE_STRIKE_SLASH") && ctx.rng() < 0.45) {
    const raw = Math.sqrt(Math.max(1, actor.troops)) * 4.2 * (actor.might / 82);
    cb.dealDamage({
      ctx, source: actor, target, allies, enemies,
      rawDamage: raw, isTrueDamage: false, isAoe: false, isIntellect: false, isFire: false, chainDepth: 0,
      skillLabel: "필중일섬",
    });
    if (target.troops > 0 && target.troops / target.maxTroops < 0.3) {
      cb.dealDamage({
        ctx, source: actor, target, allies, enemies,
        rawDamage: target.troops + target.shieldHp + 50, isTrueDamage: true, isAoe: false, isIntellect: false, isFire: false, chainDepth: 0,
        skillLabel: "필중일섬 · 처형",
      });
    }
  }
}

/** 반응: 철의 처녀(아군 피격 시 35% 가시 반격 + 출혈, 턴당 2회) */
export function triggerIronMaidenReaction(params: {
  victimSide: SideRuntime;
  attacker: UnitV3;
  attackerSide: SideRuntime;
  damageTaken: number;
  ctx: SimCtx;
  chainDepth: number;
  dealDamage: CommonTacticCallbacks["dealDamage"];
}): void {
  const { victimSide, attacker, attackerSide, damageTaken, ctx, chainDepth, dealDamage } = params;
  if (damageTaken <= 0 || attacker.troops <= 0 || !canTriggerNextChain(chainDepth)) return;
  const holder = victimSide.units.find(
    (u) => u.troops > 0 && hasCommonTactic(u, "IRON_MAIDEN_AURA") && u.ironMaidenCountThisRound < 2
  );
  if (!holder) return;

  holder.ironMaidenCountThisRound += 1;
  ctx.reactionsTriggered += 1;
  ctx.maxChainDepthReached = Math.max(ctx.maxChainDepthReached, chainDepth + 1);
  const st = ctx.generalStatsMap.get(unitStatKey(holder));
  if (st) st.reactionCount += 1;
  addStatus(attacker, "BLEED", 2, 1, 5, ctx, holder);
  const thornDmg = Math.max(20, Math.round(damageTaken * 0.35));
  dealDamage({
    ctx, source: holder, target: attacker, allies: victimSide, enemies: attackerSide,
    rawDamage: thornDmg, isTrueDamage: false, isAoe: false, isIntellect: false, isFire: false, chainDepth: chainDepth + 1,
    skillLabel: "철의 처녀 가시반격",
  });
}

/** 반응: 역치유의 덫(적 회복 시 60% 고정피해 반격, 턴당 2회) */
export function triggerAntiHealTrapReaction(params: {
  healedTarget: UnitV3;
  healedAmount: number;
  enemies: SideRuntime;
  ctx: SimCtx;
  chainDepth: number;
}): void {
  const { healedTarget, healedAmount, enemies, ctx, chainDepth } = params;
  if (healedAmount <= 0 || !canTriggerNextChain(chainDepth)) return;
  const holder = enemies.units.find(
    (e) => e.troops > 0 && hasCommonTactic(e, "ANTI_HEAL_TRAP") && e.antiHealTrapCountThisRound < 2
  );
  if (!holder) return;

  holder.antiHealTrapCountThisRound += 1;
  ctx.reactionsTriggered += 1;
  ctx.maxChainDepthReached = Math.max(ctx.maxChainDepthReached, chainDepth + 1);
  const st = ctx.generalStatsMap.get(unitStatKey(holder));
  if (st) st.reactionCount += 1;
  const hit = Math.round(healedAmount * 0.6);
  healedTarget.troops = Math.max(0, healedTarget.troops - hit);
  if (st) st.totalDamageDealt += hit;
  pushTrace(ctx, {
    turn: ctx.round, phase: "REACTION", side: enemies.side, isDetail: false, isHighlight: true, category: "반응",
    message: `[${holder.spec.name}] 반응 【역치유의 덫】 발동 — [${healedTarget.spec.name}]에게 고정피해 ${hit.toLocaleString()}(${Math.round(healedTarget.troops).toLocaleString()}) 역타격`,
  });
}

/** 피격 시 고유 REACTION (전위 악래의 호위 반격 · 황개 고육지계) */
export function triggerOnTakeDamageReaction(
  victim: UnitV3,
  attacker: UnitV3,
  victimSide: SideRuntime,
  attackerSide: SideRuntime,
  ctx: SimCtx,
  chainDepth: number,
  dealDamage: CommonTacticCallbacks["dealDamage"]
): void {
  if (!canTriggerNextChain(chainDepth)) return;
  const nextDepth = chainDepth + 1;

  if (victim.spec.code === "DIAN_WEI") {
    ctx.reactionsTriggered += 1;
    ctx.maxChainDepthReached = Math.max(ctx.maxChainDepthReached, nextDepth);
    const stat = ctx.generalStatsMap.get(unitStatKey(victim));
    if (stat) stat.reactionCount += 1;
    const shieldGain = Math.round(victim.maxTroops * (hasResonance(victimSide, "IRON_FORTRESS") ? 0.085 : 0.07));
    victim.shieldHp = Math.min(victim.maxTroops * 0.4, victim.shieldHp + shieldGain);
    addStatus(attacker, "BLEED", 2, victim.awakening === "A" ? 2 : 1, 5, ctx, victim);
    const thornRatio = hasItem(victim, "THORN_IRON_ARMOR") ? 0.35 : 0;
    const counterDmg = Math.round(Math.sqrt(Math.max(1, victim.troops)) * (1.8 + thornRatio * 5.2) * (victim.leadership / 80));
    const skillName = thornRatio > 0 ? "악래의 호위 · 가시철갑 반격" : "악래의 호위 반격";
    const reflected = dealDamage({
      ctx, source: victim, target: attacker, allies: victimSide, enemies: attackerSide,
      rawDamage: counterDmg, isTrueDamage: thornRatio > 0, isAoe: false, isIntellect: false, isFire: false, chainDepth: nextDepth,
      skillLabel: skillName,
    });
    ctx.logs.push({
      round: ctx.round, actorSide: victimSide.side, actorName: victim.spec.name,
      action: `악래의 호위 반격${thornRatio > 0 ? " (가시철갑 고정피해)" : ""} → ${attacker.spec.name}`,
      damage: reflected, healed: 0, reaction: "ON_TAKE_DAMAGE",
    });
    pushTrace(ctx, {
      turn: ctx.round, phase: "REACTION", side: victimSide.side, isDetail: false, isHighlight: true, category: "반응",
      message: `[${victim.spec.name}] 반응 발동 — 【${skillName}】 (${reflected.toLocaleString()} 피해)`,
    });
  } else if (victim.spec.code === "HUANG_GAI" && !victim.reactionUsedThisRound) {
    victim.reactionUsedThisRound = true;
    ctx.reactionsTriggered += 1;
    ctx.maxChainDepthReached = Math.max(ctx.maxChainDepthReached, nextDepth);
    const stat = ctx.generalStatsMap.get(unitStatKey(victim));
    if (stat) stat.reactionCount += 1;
    for (const e of attackerSide.units.filter((u) => u.troops > 0)) {
      addStatus(e, "BURN", 2, victim.awakening === "A" ? 2 : 1, 5, ctx, victim);
      e.marks.add("MARK_FIRE");
    }
    ctx.logs.push({
      round: ctx.round, actorSide: victimSide.side, actorName: victim.spec.name,
      action: "고육지계 피격 반응 → 적 전체 화기·화상 부착",
      damage: 0, healed: 0, reaction: "ON_TAKE_DAMAGE",
    });
    pushTrace(ctx, {
      turn: ctx.round, phase: "REACTION", side: victimSide.side, isDetail: false, isHighlight: true, category: "반응",
      message: `[${victim.spec.name}] 반응 발동 — 【고육지계】 적 전체 화기·화상 부착`,
    });
  }
}
