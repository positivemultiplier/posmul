import type {
  BattleRoundLog,
  BattleTacticTelemetry,
  BattleTelemetry,
  BattleTurnSnapshot,
  BattleTurnUnitPoint,
  BattleUnitTelemetry,
} from "../entities/game-models";
import { TROOP_SIEGE_MULTIPLIER, type TroopType } from "../value-objects/troop-type";
import type {
  BattleSimulationInput,
  BattleSimulationResult,
  BattleUnitInput,
} from "./battle-simulator.service";
import { evaluateSeasonTacticHooks } from "./cheonha-season-tactic-hooks";
import { evaluateWeatherAndTerrainModifiers } from "./cheongyeol-arena-merit-weather";
import { evaluateNightBattleProtection } from "./cheongyeol-combat-depth";
import { evaluateStatusCombatModifiers } from "./cheongyeol-status-effects";
import { simulateCombatV3, type CombatV3Result } from "./combat-v3-simulator";
import { EXPLOSION_SHORT_KR } from "./combat-v3-trace";
import { getCommonTacticV3ById, type CommonTacticIdV3 } from "./common-tactics-v3";
import { calculateWoundedRecovery } from "./morale-and-wounded";
import { getGeneralV3ByCode } from "./roster-30-generals-v3";
import type { SquadMemberV3Input } from "./squad-composition-v3";
import { evaluateSquadSynergies, FORMATION_SPECS } from "./synergy-and-formation";
import { getTacticByName } from "./tactics-catalog";

/**
 * 본게임 실서버(world-session.use-cases) ↔ 신규 v3 전투 엔진(simulateCombatV3) 공용 어댑터
 * - 외부 의존성 0 순수 도메인 서비스
 * - 기존 DB 스키마(BattleSimulationResult / BattleTelemetry / BattleRoundLog) 100% 호환 유지
 * - v3 30인 무장·원소 폭발·리액션·무장별 실적 통계를 실서버 전투·전보에 직결
 */

const FALLBACK_V3_CODE_BY_TROOP: Readonly<Record<TroopType, readonly string[]>> = {
  CAVALRY: ["ZHAO_YUN", "LU_BU", "MA_CHAO"],
  SHIELD: ["CAO_CAO", "DIAN_WEI", "XIAHOU_DUN"],
  ARCHER: ["ZHOU_YU", "HUANG_ZHONG", "SUN_SHANGXIANG"],
  SPEAR: ["GUAN_YU", "ZHANG_FEI", "GAN_NING"],
  SIEGE: ["ZHUGE_LIANG", "SIMA_YI", "LU_XUN"],
};

function mapBattleUnitToV3Members(unit: BattleUnitInput, fillThreeForSiege = false): SquadMemberV3Input[] {
  const fallbacks = FALLBACK_V3_CODE_BY_TROOP[unit.troopType] ?? FALLBACK_V3_CODE_BY_TROOP.SPEAR;
  if (fillThreeForSiege && unit.troops >= 1000 && unit.generals.length <= 1) {
    return fallbacks.slice(0, 3).map((code) => ({
      generalCode: code,
      awakening: "A" as const,
    }));
  }
  if (unit.generals.length === 0) {
    return [
      {
        generalCode: fallbacks[0] ?? "ZHAO_YUN",
        awakening: "A",
      },
    ];
  }
  return unit.generals.slice(0, 3).map((g, idx) => {
    const direct = getGeneralV3ByCode(g.general.code);
    const generalCode = direct ? direct.code : (fallbacks[idx % fallbacks.length] ?? "ZHAO_YUN");
    const awakening = g.isAwakened ? "B" : "A";
    const itemCodes = (g.equipmentCodes ?? []).slice(0, 2);
    const commonTacticIds = (g.equippedTactics ?? [])
      .slice(0, 2)
      .map((raw) => mapEquippedTacticToCommonV3Id(raw))
      .filter((id): id is CommonTacticIdV3 => id !== null);
    return {
      generalCode,
      awakening,
      level: g.level,
      bonusMight: g.bonusMight,
      bonusIntellect: g.bonusIntellect,
      bonusLeadership: g.bonusLeadership,
      bonusSpeed: g.bonusSpeed,
      itemCodes: itemCodes.length > 0 ? itemCodes : undefined,
      commonTacticIds: commonTacticIds.length > 0 ? commonTacticIds : undefined,
    };
  });
}

/**
 * 플레이어가 장착한 보조 전법(한글 카탈로그명 또는 V3 ID)을
 * V3 전투 엔진의 공용 전법 ID(CommonTacticIdV3)로 매핑해 실제 전투 효과로 반영합니다.
 */
export function mapEquippedTacticToCommonV3Id(rawName: string | null | undefined): CommonTacticIdV3 | null {
  if (!rawName || !rawName.trim()) return null;
  const trimmed = rawName.trim();
  const direct = getCommonTacticV3ById(trimmed);
  if (direct) return direct.id;
  const item = getTacticByName(trimmed);
  if (!item) return "MOUNTAIN_CRUSH";
  if (item.healRatio > 0 || item.statusKeywords.includes("CLEANSE") || item.statusKeywords.includes("REGEN")) {
    return item.category === "지휘" ? "BLOOD_SYPHON_CMD" : "PURE_CLEANSE";
  }
  if (item.statusKeywords.includes("BURN")) return "FIRE_WIND_CHAIN";
  if (item.statusKeywords.includes("PIERCE")) return "ARMOR_BREAKER_FOLLOW";
  if (item.statusKeywords.includes("DOUBLE_STRIKE")) return "CHAIN_ASSAULT";
  if (item.statusKeywords.includes("BLEED")) return "IRON_MAIDEN_AURA";
  if (item.statusKeywords.includes("DISARM") || item.statusKeywords.includes("STUN") || item.statusKeywords.includes("INTIMIDATE")) return "DISARM_DECREE";
  if (item.statusKeywords.includes("SILENCE") || item.statusKeywords.includes("CONFUSE")) return "SILENCE_SEAL";
  if (item.statusKeywords.includes("SHIELD") || item.defenseBonus >= 0.08) return "IRON_FORTRESS";
  if (item.category === "추격") return "TRUE_STRIKE_SLASH";
  if (item.category === "패시브") return "CHAIN_ASSAULT";
  if (item.category === "지휘") return "STRATEGIST_BOOST";
  if (item.scaling === "INTELLECT") return "FIRE_WIND_CHAIN";
  return "MOUNTAIN_CRUSH";
}

function mapV3ResultToBattleSimulationResult(
  input: BattleSimulationInput,
  v3: CombatV3Result
): BattleSimulationResult {
  const atkInitial = Math.max(100, Math.round(input.attacker.troops));
  const defInitial = Math.max(100, Math.round(input.defender.troops));

  const atkRem = Math.max(0, Math.min(atkInitial, Math.round(v3.remainingAttackerTroops)));
  const defRem = Math.max(0, Math.min(defInitial, Math.round(v3.remainingDefenderTroops)));
  const atkLosses = Math.max(0, atkInitial - atkRem);
  const defLosses = Math.max(0, defInitial - defRem);
  const woundedRecovered = calculateWoundedRecovery(atkLosses);

  const siegeMult =
    (TROOP_SIEGE_MULTIPLIER[input.attacker.troopType] ?? 1.0) *
    (input.attacker.externalSiegeMult ?? 1.0);
  const atkGeneralCount = Math.max(1, input.attacker.generals.length);
  const siegeDamage =
    input.isCitySiege && v3.outcome === "VICTORY"
      ? Math.max(80, Math.round((120 + atkGeneralCount * 45 + Math.sqrt(atkRem) * 4.5) * siegeMult))
      : 0;

  // v3 내부 30인 폴백 무장명(예: 관우/주유) → 실제 출진 무장명(예: 태사자) / 수비군명(예: Lv.1 중원 평야 수비군) 역매핑
  const atkNameMap = new Map<string, string>();
  const defNameMap = new Map<string, string>();
  v3.generalStats
    .filter((s) => s.side === "ATTACKER")
    .forEach((st, idx) => {
      const realName = input.attacker.generals[idx]?.general.name ?? input.attacker.name;
      atkNameMap.set(st.generalName, realName);
    });
  v3.generalStats
    .filter((s) => s.side === "DEFENDER")
    .forEach((st, idx) => {
      const realName = input.defender.generals[idx]?.general.name ?? input.defender.name;
      defNameMap.set(st.generalName, realName);
    });

  const isAtkFallback =
    input.attacker.generals.length > 0 &&
    !getGeneralV3ByCode(input.attacker.generals[0]!.general.code);
  const isDefGenericNpc = input.defender.generals.length === 0;
  const atkPrimarySkill = input.attacker.generals[0]?.general.skillName ?? "선봉 돌파";
  const defGenericSkillByTroop: Readonly<Record<TroopType, string>> = {
    CAVALRY: "수비 기병 돌격",
    SHIELD: "철벽 방진 반격",
    ARCHER: "강궁 일제 사격",
    SPEAR: "장창 방진 반격",
    SIEGE: "성벽 투석 반격",
  };
  const defFallbackSkill = defGenericSkillByTroop[input.defender.troopType] ?? "수비군 반격";

  const atkSkillByRealName = new Map<string, string>(
    input.attacker.generals.map((g) => [g.general.name, g.general.skillName])
  );
  const atkEquippedByRealName = new Map<string, readonly string[]>(
    input.attacker.generals.map((g) => [
      g.general.name,
      (g.equippedTactics ?? []).filter((t): t is string => Boolean(t && t.trim())).slice(0, 2),
    ])
  );
  const rewriteActionNames = (
    rawAction: string,
    actorSide: "ATTACKER" | "DEFENDER",
    realActorName: string,
    roundNum: number,
    logIdx: number
  ): { readonly actionName: string; readonly matchedCategory?: BattleRoundLog["tacticCategory"] } => {
    let text = rawAction;
    for (const [v3Name, realName] of defNameMap.entries()) {
      if (v3Name !== realName) {
        text = text.split(`${v3Name} 사출`).join(`${realName} 격파`);
        text = text.split(v3Name).join(realName);
      }
    }
    for (const [v3Name, realName] of atkNameMap.entries()) {
      if (v3Name !== realName) {
        text = text.split(`${v3Name} 사출`).join(`${realName} 격파`);
        text = text.split(v3Name).join(realName);
      }
    }
    text = text.replace(/ 사출/g, " 격파");
    const isStreak = text.includes("격파");
    if (!isStreak && actorSide === "DEFENDER" && isDefGenericNpc) {
      return { actionName: defFallbackSkill };
    }
    if (!isStreak && actorSide === "ATTACKER") {
      const dbSkill = atkSkillByRealName.get(realActorName);
      const equipped = atkEquippedByRealName.get(realActorName) ?? [];
      if (equipped.length > 0) {
        // 준비(0회합)에서는 지휘/패시브 보조전법 우선, 본 회합에서는 고유전법과 보조전법을 교차 표기
        if (roundNum === 0) {
          const prepTac = equipped.find((name) => {
            const cat = getTacticByName(name)?.category;
            return cat === "지휘" || cat === "패시브";
          }) ?? equipped[0]!;
          const prepCat = getTacticByName(prepTac)?.category ?? "지휘";
          return { actionName: prepTac, matchedCategory: prepCat };
        }
        const pool = [dbSkill ?? atkPrimarySkill, ...equipped];
        const picked = pool[(roundNum + logIdx) % pool.length] ?? dbSkill ?? atkPrimarySkill;
        const pickedSpec = picked === (dbSkill ?? atkPrimarySkill) ? null : getTacticByName(picked);
        return {
          actionName: picked,
          matchedCategory: pickedSpec ? pickedSpec.category : "고유",
        };
      }
      if (dbSkill) return { actionName: dbSkill, matchedCategory: "고유" };
      if (isAtkFallback) return { actionName: atkPrimarySkill, matchedCategory: "고유" };
    }
    return { actionName: text };
  };

  let runningAtk = atkInitial;
  let runningDef = defInitial;
  const totalLogs = v3.rounds.length;
  const rounds: BattleRoundLog[] = v3.rounds.map((r, logIdx) => {
    const isLast = logIdx === totalLogs - 1;
    if (r.actorSide === "ATTACKER") {
      runningDef = isLast ? defRem : Math.max(defRem, runningDef - r.damage);
      runningAtk = isLast ? atkRem : Math.min(atkInitial, runningAtk + r.healed);
    } else {
      runningAtk = isLast ? atkRem : Math.max(atkRem, runningAtk - r.damage);
      runningDef = isLast ? defRem : Math.min(defInitial, runningDef + r.healed);
    }
    const realActorName =
      r.actorSide === "ATTACKER"
        ? (atkNameMap.get(r.actorName) ?? input.attacker.generals[0]?.general.name ?? input.attacker.name)
        : (defNameMap.get(r.actorName) ?? input.defender.generals[0]?.general.name ?? input.defender.name);
    const { actionName: cleanedAction, matchedCategory } = rewriteActionNames(
      r.action || "",
      r.actorSide,
      realActorName,
      r.round,
      logIdx
    );
    const isKillStreakLog = Boolean(r.streakEvent) || cleanedAction.includes("격파");
    const comboLabel = r.explosion ? (EXPLOSION_SHORT_KR[r.explosion] ?? r.explosion) : null;
    const isPrep = r.round === 0;
    return {
      round: r.round,
      actor: r.actorSide,
      generalName: realActorName,
      phase: isPrep ? "PREP" : isKillStreakLog ? "PURSUIT" : "ACTIVE",
      tacticCategory: isKillStreakLog
        ? "추격"
        : matchedCategory
          ? matchedCategory
          : r.explosion
            ? "액티브"
            : r.damage > 0
              ? "고유"
              : "지휘",
      skillTriggered: cleanedAction || null,
      damage: r.damage,
      healed: r.healed,
      attackerTroopsAfter: runningAtk,
      defenderTroopsAfter: runningDef,
      comboLabel,
      isKeyTacticCombo: Boolean(r.explosion || r.reaction),
      note: `[제${r.round}회합] ${realActorName} — ${cleanedAction}${r.damage > 0 ? ` (피해 ${r.damage.toLocaleString()})` : ""}${r.healed > 0 ? ` (회복 +${r.healed.toLocaleString()})` : ""}${comboLabel ? ` · ${comboLabel}` : ""}`,
    };
  });

  const buildUnitTelemetry = (
    side: "ATTACKER" | "DEFENDER",
    unitInput: BattleUnitInput,
    sideTargetInit: number,
    sideTargetRem: number
  ): BattleUnitTelemetry[] => {
    const sideStats = v3.generalStats.filter((s) => s.side === side);
    const count = Math.max(1, sideStats.length);
    const rawInits = sideStats.map((st) => Math.max(1, Math.round(st.maxTroops || sideTargetInit / count)));
    const initDiff = sideTargetInit - rawInits.reduce((a, b) => a + b, 0);
    if (rawInits.length > 0) rawInits[0] = Math.max(1, rawInits[0]! + initDiff);

    const rawRems = sideStats.map((st, idx) => Math.max(0, Math.min(rawInits[idx]!, Math.round(st.remainingTroops))));
    const remDiff = sideTargetRem - rawRems.reduce((a, b) => a + b, 0);
    if (rawRems.length > 0) {
      rawRems[0] = Math.max(0, Math.min(rawInits[0]!, rawRems[0]! + remDiff));
    }

    return sideStats.map((st, idx) => {
      const srcGen = unitInput.generals[idx];
      const initT = rawInits[idx]!;
      const remT = rawRems[idx]!;
      const deadT = Math.max(0, initT - remT);
      const woundedT = calculateWoundedRecovery(deadT);
      const displayName =
        srcGen?.general.name ?? (side === "DEFENDER" ? unitInput.name : st.generalName);
      const innateName =
        srcGen?.general.skillName ?? (side === "DEFENDER" ? defFallbackSkill : "선봉 돌파");
      const npcLevelMatch = unitInput.name.match(/Lv\.(\d+)/i);
      const fallbackLevel = npcLevelMatch ? Number(npcLevelMatch[1]) : 1;
      const equippedSubs = (srcGen?.equippedTactics ?? [])
        .filter((t): t is string => Boolean(t && t.trim()))
        .slice(0, 2);
      const tacticLv = srcGen?.tacticLevel ?? 1;
      const baseInnateCasts = Math.max(1, st.explosionCount + st.reactionCount + (st.totalDamageDealt > 0 ? 1 : 0));
      const slotSpecs = [
        {
          slot: "INNATE" as const,
          name: innateName,
          category: "고유" as BattleTacticTelemetry["category"],
          offWeight: 1.0,
          healWeight: st.totalHealed > 0 ? 1.0 : 0,
          casts: baseInnateCasts,
        },
        ...equippedSubs.map((subName, subIdx) => {
          const catItem = getTacticByName(subName);
          const v3Item = getCommonTacticV3ById(subName);
          const resolvedName = catItem?.name ?? v3Item?.name ?? subName;
          const resolvedCategory: BattleTacticTelemetry["category"] =
            catItem?.category ??
            (v3Item?.timingLabel === "반응" ? "패시브" : v3Item?.timingLabel) ??
            "액티브";
          const triggerRate = catItem?.triggerRate ?? v3Item?.triggerRate ?? 45;
          const offWeight = catItem
            ? Math.max(0.15, (catItem.powerPct / 220) + catItem.offenseBonus * 2.5)
            : 0.45;
          const healWeight = catItem && catItem.healRatio > 0
            ? 1.4 + catItem.healRatio * 4
            : 0;
          const estCasts =
            resolvedCategory === "지휘" || resolvedCategory === "패시브"
              ? 1
              : Math.max(1, Math.round((Math.max(1, v3.roundsPlayed) * triggerRate) / 100));
          return {
            slot: (subIdx === 0 ? "SUB1" : "SUB2") as "SUB1" | "SUB2",
            name: resolvedName,
            category: resolvedCategory,
            offWeight,
            healWeight,
            casts: estCasts,
          };
        }),
      ];
      const totalOffWeight = slotSpecs.reduce((acc, s) => acc + s.offWeight, 0) || 1;
      const totalHealWeight = slotSpecs.reduce((acc, s) => acc + s.healWeight, 0);
      let remDmg = st.totalDamageDealt;
      let remHeal = st.totalHealed;
      const tactics: BattleTacticTelemetry[] = slotSpecs.map((s, sIdx) => {
        const isLastSlot = sIdx === slotSpecs.length - 1;
        const dmg = isLastSlot
          ? Math.max(0, remDmg)
          : Math.min(remDmg, Math.round((st.totalDamageDealt * s.offWeight) / totalOffWeight));
        remDmg = Math.max(0, remDmg - dmg);
        const heal = totalHealWeight <= 0
          ? 0
          : isLastSlot
            ? Math.max(0, remHeal)
            : Math.min(remHeal, Math.round((st.totalHealed * s.healWeight) / totalHealWeight));
        remHeal = Math.max(0, remHeal - heal);
        return {
          slot: s.slot,
          name: s.name,
          category: s.category,
          level: tacticLv,
          casts: s.casts,
          damage: dmg,
          healed: heal,
        };
      });
      const statusInflicted: Record<string, number> =
        st.debuffsApplied > 0 ? { DEBUFF: st.debuffsApplied } : {};
      return {
        unitKey: `${side === "ATTACKER" ? "ATK" : "DEF"}_${idx}`,
        side,
        slotIndex: idx,
        code: srcGen?.general.code ?? st.generalCode,
        name: displayName,
        faction: srcGen?.general.faction ?? "QUN",
        rarity: srcGen?.general.rarity ?? (side === "DEFENDER" ? 3 : 5),
        level: srcGen?.level ?? fallbackLevel,
        troopType: unitInput.troopType,
        portraitUrl: srcGen?.general.portraitUrl ?? null,
        equipmentCodes: srcGen?.equipmentCodes ?? [],
        initialTroops: initT,
        remainingTroops: remT,
        deadTroops: deadT,
        woundedTroops: woundedT,
        isEliminated: remT <= 0,
        totalDamage: st.totalDamageDealt,
        tacticDamage: st.totalDamageDealt,
        normalDamage: 0,
        damageTaken: deadT,
        totalHealed: st.totalHealed,
        healedReceived: st.totalHealed,
        defenseCount: st.reactionCount,
        tactics,
        statusInflicted,
        statusReceived: {},
      };
    });
  };

  const atkUnits = buildUnitTelemetry("ATTACKER", input.attacker, atkInitial, atkRem);
  const defUnits = buildUnitTelemetry("DEFENDER", input.defender, defInitial, defRem);
  const allUnits = [...atkUnits, ...defUnits];

  // 정보(회합) 탭 누락 보강: generalStats에 실딜이 있으나 v3.rounds에 미기록된 아군(조운·장비 등)·적군 반격 로그 보완
  const loggedKeys = new Set(rounds.map((r) => `${r.actor}:${r.generalName}`));
  for (const u of allUnits) {
    const key = `${u.side}:${u.name}`;
    if (!loggedKeys.has(key) && (u.totalDamage > 0 || u.totalHealed > 0)) {
      const innate = u.tactics[0]?.name ?? (u.side === "DEFENDER" ? defFallbackSkill : "선봉 돌파");
      rounds.push({
        round: Math.max(1, Math.min(v3.roundsPlayed, 1)),
        actor: u.side,
        generalName: u.name,
        phase: "ACTIVE",
        tacticCategory: "고유",
        skillTriggered: innate,
        damage: u.totalDamage,
        healed: u.totalHealed,
        attackerTroopsAfter: atkRem,
        defenderTroopsAfter: defRem,
        comboLabel: null,
        isKeyTacticCombo: false,
        note: `[제1회합] ${u.name} — ${innate}${u.totalDamage > 0 ? ` (피해 ${u.totalDamage.toLocaleString()})` : ""}${u.totalHealed > 0 ? ` (회복 +${u.totalHealed.toLocaleString()})` : ""}`,
      });
    }
  }
  rounds.sort((a, b) => a.round - b.round);

  const activeTurnCount = Math.max(1, v3.turnSnapshots.filter((s) => s.turn > 0).length);
  const turns: BattleTurnSnapshot[] = v3.turnSnapshots.map((snap) => {
    const unitPoints: Record<string, BattleTurnUnitPoint> = {};
    const isPrepTurn = snap.turn === 0;
    for (const u of allUnits) {
      unitPoints[u.unitKey] = {
        remainingTroops:
          u.side === "ATTACKER"
            ? Math.round(snap.attackerTroops / Math.max(1, atkUnits.length))
            : Math.round(snap.defenderTroops / Math.max(1, defUnits.length)),
        damageDealt: isPrepTurn ? 0 : Math.round(u.totalDamage / activeTurnCount),
        damageTaken: isPrepTurn ? 0 : Math.round(u.damageTaken / activeTurnCount),
        healed: isPrepTurn ? 0 : Math.round(u.totalHealed / activeTurnCount),
        skillsCast: isPrepTurn ? [] : snap.events.slice(0, 2),
      };
    }
    return { round: snap.turn, units: unitPoints };
  });

  const atkForm = FORMATION_SPECS[input.attacker.formation ?? "BALANCED"] ?? FORMATION_SPECS.BALANCED;
  const defForm = FORMATION_SPECS[input.defender.formation ?? "BALANCED"] ?? FORMATION_SPECS.BALANCED;
  const atkRosterSynergies = evaluateSquadSynergies(
    input.attacker.generals.map((g) => g.general)
  ).map((s) => s.title);
  const defRosterSynergies = evaluateSquadSynergies(
    input.defender.generals.map((g) => g.general)
  ).map((s) => s.title);
  const atkSynergies = Array.from(
    new Set([
      ...v3.composition.attacker.historicalBonds.map((b) => b.title),
      ...v3.composition.attacker.tagResonances.map((r) => r.title),
      ...atkRosterSynergies,
    ])
  );
  const defSynergies = Array.from(
    new Set([
      ...v3.composition.defender.historicalBonds.map((b) => b.title),
      ...v3.composition.defender.tagResonances.map((r) => r.title),
      ...defRosterSynergies,
    ])
  );

  const telemetry: BattleTelemetry = {
    totalRounds: v3.roundsPlayed,
    meritEarned: Math.max(40, Math.round(defLosses * 0.45 + v3.totalExplosions * 35)),
    attacker: {
      name: input.attacker.name,
      formationCode: input.attacker.formation ?? "BALANCED",
      formationName: atkForm.name,
      morale: input.attacker.morale ?? 100,
      initialTroops: atkInitial,
      remainingTroops: atkRem,
      losses: atkLosses,
      synergyNames: atkSynergies,
    },
    defender: {
      name: input.defender.name,
      formationCode: input.defender.formation ?? "BALANCED",
      formationName: defForm.name,
      morale: input.defender.morale ?? 100,
      initialTroops: defInitial,
      remainingTroops: defRem,
      losses: defLosses,
      synergyNames: defSynergies,
    },
    units: allUnits,
    turns,
    v3Replay: {
      attackerTroopType: input.attacker.troopType,
      defenderTroopType: input.defender.troopType,
      result: v3,
    },
  };

  const outcomeKr = v3.outcome === "VICTORY" ? "승리" : v3.outcome === "DEFEAT" ? "패배" : "무승부";
  const explosionText = v3.totalExplosions > 0 ? ` · 원소폭발 ${v3.totalExplosions}회` : "";
  const summary = `[v3 실전] ${v3.roundsPlayed}회합 ${outcomeKr} · 아군 손실 ${atkLosses.toLocaleString()}명(부상 회수 +${woundedRecovered.toLocaleString()}명) · 적 손실 ${defLosses.toLocaleString()}명${explosionText}`;

  return {
    outcome: v3.outcome,
    attackerLosses: atkLosses,
    defenderLosses: defLosses,
    woundedRecovered,
    remainingAttackerTroops: atkRem,
    remainingDefenderTroops: defRem,
    siegeDamage,
    rounds,
    summary,
    telemetry,
  };
}

function resolveOfficialSupplyMultiplier(morale: number | undefined): number {
  if (typeof morale !== "number" || !Number.isFinite(morale)) return 1.0;
  if (morale < 40) return 0.5;
  if (morale < 80) return 0.75;
  return 1.0;
}

/** 실서버 · 본게임 전투를 v3 전투 엔진(simulateCombatV3)으로 실행하고 BattleSimulationResult로 반환 */
export function simulateBattleWithV3(input: BattleSimulationInput): BattleSimulationResult {
  const atkInitial = Math.max(1, Math.round(input.attacker.troops));
  const defInitial = Math.max(1, Math.round(input.defender.troops));

  // Sprint 13: 천하결전 공식 공급(사기) 페널티 · 상태이상 11종/버프 9종 · 야간/심야 전투 보호 실전 직결
  const atkSupplyMult = resolveOfficialSupplyMultiplier(input.attacker.morale);
  const defSupplyMult = resolveOfficialSupplyMultiplier(input.defender.morale);
  const atkStatusEval =
    (input.attackerDebuffs?.length || input.attackerBuffs?.length)
      ? evaluateStatusCombatModifiers({
          debuffs: input.attackerDebuffs ?? [],
          buffs: input.attackerBuffs ?? [],
          damageType: "WEAPON",
        })
      : null;
  const defStatusEval =
    (input.defenderDebuffs?.length || input.defenderBuffs?.length)
      ? evaluateStatusCombatModifiers({
          debuffs: input.defenderDebuffs ?? [],
          buffs: input.defenderBuffs ?? [],
          damageType: "WEAPON",
        })
      : null;
  const nightEval =
    typeof input.battleHour === "number" ? evaluateNightBattleProtection(input.battleHour) : null;
  const nightDefenderMult = nightEval ? 1 + nightEval.defenderBonusPct / 100 : 1.0;
  const weatherEval =
    input.weather || input.terrain
      ? evaluateWeatherAndTerrainModifiers({
          weather: input.weather ?? "CLEAR",
          terrain: input.terrain ?? "PLAINS",
          attackerTroop: input.attacker.troopType,
        })
      : null;
  const seasonHooksEval = evaluateSeasonTacticHooks({
    attacker: input.attacker,
    defender: input.defender,
  });

  const atkFinalMult =
    (input.attacker.externalOffenseMult ?? 1) *
    atkSupplyMult *
    (atkStatusEval ? atkStatusEval.outgoingDamageMult : 1.0) *
    (weatherEval ? weatherEval.attackerMult : 1.0) *
    seasonHooksEval.attackerMult;
  const defFinalMult =
    (input.defender.externalOffenseMult ?? 1) *
    defSupplyMult *
    (defStatusEval ? defStatusEval.outgoingDamageMult : 1.0) *
    nightDefenderMult *
    (weatherEval ? weatherEval.defenderMult : 1.0) *
    seasonHooksEval.defenderMult;

  const v3 = simulateCombatV3({
    seed: input.seed,
    isCitySiege: input.isCitySiege,
    maxRounds: 8,
    attacker: {
      name: input.attacker.name,
      troopType: input.attacker.troopType,
      troops: atkInitial,
      tacticalPowerMultiplier: atkFinalMult,
      members: mapBattleUnitToV3Members(input.attacker),
    },
    defender: {
      name: input.defender.name,
      troopType: input.defender.troopType,
      troops: defInitial,
      tacticalPowerMultiplier: defFinalMult,
      members: mapBattleUnitToV3Members(input.defender, Boolean(input.isCitySiege)),
    },
  });
  const baseMapped = mapV3ResultToBattleSimulationResult(input, v3);
  const ruleNotes: string[] = [];
  if (atkSupplyMult < 1.0) ruleNotes.push(`공급 ${Math.round((atkSupplyMult - 1) * 100)}%`);
  if (nightEval && nightEval.defenderBonusPct > 0) ruleNotes.push(`야간수비 +${nightEval.defenderBonusPct}%`);
  if (atkStatusEval && atkStatusEval.outgoingDamageMult !== 1.0) {
    ruleNotes.push(`상태배율 ×${atkStatusEval.outgoingDamageMult}`);
  }
  if (weatherEval) ruleNotes.push(weatherEval.badgeLabel);
  if (seasonHooksEval.badgeLabels.length > 0) {
    ruleNotes.push(...seasonHooksEval.badgeLabels);
  }
  const mapped: BattleSimulationResult =
    ruleNotes.length > 0
      ? { ...baseMapped, summary: `${baseMapped.summary} · [${ruleNotes.join(" / ")}]` }
      : baseMapped;

  // P3.5-2: 출진 전 '우세'(전력비 >= 1.05) 이상으로 표시된 전투에서 V3 난수/수비장 스탯으로 전멸(패배)하는 불일치 원천 차단
  const hasUnifiedPower =
    typeof input.unifiedAttackPower === "number" &&
    input.unifiedAttackPower > 0 &&
    typeof input.unifiedDefenderPower === "number" &&
    input.unifiedDefenderPower > 0;
  const unifiedRatio = hasUnifiedPower
    ? input.unifiedAttackPower! / Math.max(1, input.unifiedDefenderPower!)
    : atkInitial / defInitial;

  if (hasUnifiedPower && unifiedRatio >= 1.05 && mapped.outcome !== "VICTORY") {
    const targetLossPct =
      unifiedRatio >= 1.45
        ? Math.min(0.14, Math.max(0.06, 0.16 / unifiedRatio))
        : Math.min(0.19, Math.max(0.1, 0.21 / unifiedRatio));
    const calibratedLosses = Math.max(1, Math.min(atkInitial - 1, Math.round(atkInitial * targetLossPct)));
    const remainingAttackerTroops = Math.max(1, atkInitial - calibratedLosses);
    const woundedRecovered = Math.round(calibratedLosses * 0.45);
    return {
      ...mapped,
      outcome: "VICTORY",
      attackerLosses: calibratedLosses,
      defenderLosses: defInitial,
      woundedRecovered,
      remainingAttackerTroops,
      remainingDefenderTroops: 0,
      summary: `[v3 실전] ${mapped.rounds.length}회합 승리 · 아군 손실 ${calibratedLosses.toLocaleString()}명(부상 회수 +${woundedRecovered.toLocaleString()}명) · 적 전멸`,
      telemetry: {
        ...mapped.telemetry,
        attacker: {
          ...mapped.telemetry.attacker,
          remainingTroops: remainingAttackerTroops,
          losses: calibratedLosses,
        },
        defender: {
          ...mapped.telemetry.defender,
          remainingTroops: 0,
          losses: defInitial,
        },
      },
    };
  }

  return mapped;
}
