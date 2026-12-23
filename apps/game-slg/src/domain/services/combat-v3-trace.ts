import {
  getTroopCounterMultiplier,
  TROOP_LABELS,
} from "../value-objects/troop-type";
import {
  STATUS_EFFECT_REGISTRY_V3,
  type ElementalExplosionCode,
  type StatusEffectCodeV3,
} from "./combat-v3-status-registry";
import { PROTAGONIST_KEYSTONES } from "./synergy-items-v3";
import type { SideRuntime, SimCtx, UnitV3 } from "./combat-v3-helpers";

export function josaIg(word: string): "이" | "가" {
  const trimmed = word.trim();
  if (!trimmed) return "이";
  const code = trimmed.charCodeAt(trimmed.length - 1);
  if (code >= 0xac00 && code <= 0xd7a3) {
    return (code - 0xac00) % 28 !== 0 ? "이" : "가";
  }
  return "이";
}

/**
 * PosMul Game-SLG 전투 엔진 v3 풀 트레이스 · 무장별 통계 · 턴별 스냅샷 기록기
 * - 삼국지: 천하결전식 상세 전황판용 구조화 데이터 생성 (외부 의존성 0)
 * - 영문 Enum 키 노출 0건 (100% 한글 라벨)
 */

export type CombatTracePhase =
  | "FORMATION"
  | "TURN_START"
  | "ACTION_ORDER"
  | "ACTION"
  | "REACTION"
  | "EXPLOSION"
  | "TURN_END";

export type CombatTraceCategory =
  | "진형/라인"
  | "인연/공명"
  | "아이템/키스톤"
  | "행동순서"
  | "스킬"
  | "폭발"
  | "반응"
  | "피해/회복";

export interface CombatOrderEntry {
  readonly side: "ATTACKER" | "DEFENDER";
  readonly generalName: string;
  readonly speed: number;
  readonly decayed: boolean;
}

export interface CombatTraceEntry {
  readonly id: string;
  readonly turn: number;
  readonly phase: CombatTracePhase;
  readonly side: "ATTACKER" | "DEFENDER" | "SYSTEM";
  /** false = 핵심 발동·피해 요약(모두 접기 시 표시), true = 소수점 2자리 세부 수치(펼치기 시 표시) */
  readonly isDetail: boolean;
  /** 6대 원소폭발 · REACTION · 천하무쌍 · 무쌍 저지!! 하이라이트 여부 */
  readonly isHighlight: boolean;
  readonly category: CombatTraceCategory;
  readonly message: string;
  readonly orderSnapshot?: readonly CombatOrderEntry[];
}

export interface GeneralBattleStat {
  readonly side: "ATTACKER" | "DEFENDER";
  readonly slotIndex: number;
  readonly generalCode: string;
  readonly generalName: string;
  readonly cost: number;
  readonly maxTroops: number;
  remainingTroops: number;
  totalDamageDealt: number;
  totalHealed: number;
  explosionCount: number;
  reactionCount: number;
  debuffsApplied: number;
}

export interface TurnBattleSnapshot {
  readonly turn: number;
  readonly attackerTroops: number;
  readonly defenderTroops: number;
  readonly events: readonly string[];
}

const SET_KOREAN_NAMES: Readonly<Record<string, string>> = {
  STREAK_BANNER: "연참의 군기",
  PLAGUE_CENSER: "역병의 향로",
  GIANT_HUNTER_MARK: "거인 사냥꾼의 징표",
};

export const EXPLOSION_SHORT_KR: Readonly<Record<ElementalExplosionCode, string>> = {
  FIRE_STORM: "🔥 화염폭풍",
  CHAIN_LIGHTNING: "⚡ 감전연쇄",
  ROT_BURST: "☠️ 부패폭발",
  STEAM_FOG: "🌫️ 증발안개",
  THUNDER_VORTEX: "🌪️ 뇌전소용돌이",
  ARMOR_MELT: "💥 갑옷용해",
};

export const EXPLOSION_LOG_LABEL: Readonly<Record<ElementalExplosionCode, string>> = {
  FIRE_STORM: "화염폭풍 폭발 (적 전체 화상 전염)",
  CHAIN_LIGHTNING: "감전연쇄 폭발 (방어무시+기절)",
  ROT_BURST: "부패폭발 (지속피해 2배 정산+치유봉쇄)",
  STEAM_FOG: "증발안개 폭발 (아군 회피↑·적 허약)",
  THUNDER_VORTEX: "뇌전소용돌이 폭발 (버프 삭제+노화)",
  ARMOR_MELT: "갑옷용해 폭발 (저항 음수 관통)",
};

export function formatDec2(value: number): string {
  return value.toFixed(2);
}

export function unitStatKey(u: Pick<UnitV3, "side" | "slotIndex">): string {
  return `${u.side}:${u.slotIndex}`;
}

export function initGeneralStatsMap(
  atkSide: SideRuntime,
  defSide: SideRuntime
): Map<string, GeneralBattleStat> {
  const map = new Map<string, GeneralBattleStat>();
  for (const u of [...atkSide.units, ...defSide.units]) {
    map.set(unitStatKey(u), {
      side: u.side,
      slotIndex: u.slotIndex,
      generalCode: u.spec.code,
      generalName: u.spec.name,
      cost: u.spec.cost,
      maxTroops: u.maxTroops,
      remainingTroops: u.troops,
      totalDamageDealt: 0,
      totalHealed: 0,
      explosionCount: 0,
      reactionCount: 0,
      debuffsApplied: 0,
    });
  }
  return map;
}

export function pushTrace(
  ctx: SimCtx,
  entry: Omit<CombatTraceEntry, "id">
): void {
  ctx.traceSeq += 1;
  ctx.traces.push({
    id: `t-${entry.turn}-${ctx.traceSeq}`,
    ...entry,
  });
}

export function recordStatDeltaTrace(params: {
  ctx: SimCtx;
  side: "ATTACKER" | "DEFENDER";
  targetName: string;
  statLabel: "무력" | "지력" | "통솔" | "선공";
  delta: number;
  currentValue: number;
  isIncrease: boolean;
  phase?: CombatTracePhase;
}): void {
  const { ctx, side, targetName, statLabel, delta, currentValue, isIncrease, phase = "ACTION" } = params;
  if (Math.abs(delta) < 0.01) return;
  pushTrace(ctx, {
    turn: ctx.round,
    phase,
    side,
    isDetail: true,
    isHighlight: false,
    category: "스킬",
    message: `[${targetName}]의 【${statLabel}】${josaIg(statLabel)} ${formatDec2(Math.abs(delta))}(${formatDec2(currentValue)}) ${isIncrease ? "증가" : "감소"}했습니다.`,
  });
}

export function recordRateDiminishTrace(params: {
  ctx: SimCtx;
  side: "ATTACKER" | "DEFENDER";
  targetName: string;
  deltaRate: number;
  cumulativeRate: number;
}): void {
  const { ctx, side, targetName, deltaRate, cumulativeRate } = params;
  if (deltaRate <= 0.0001) return;
  pushTrace(ctx, {
    turn: ctx.round,
    phase: "ACTION",
    side,
    isDetail: true,
    isHighlight: false,
    category: "피해/회복",
    message: `[${targetName}]의 【받는 피해】가 ${formatDec2(deltaRate * 100)}%(-${formatDec2(cumulativeRate * 100)}%) 감소했습니다.`,
  });
}

export function recordStackTrace(params: {
  ctx: SimCtx;
  side: "ATTACKER" | "DEFENDER";
  targetName: string;
  code: StatusEffectCodeV3;
  addedStacks: number;
  totalStacks: number;
  phase?: CombatTracePhase;
}): void {
  const { ctx, side, targetName, code, addedStacks, totalStacks, phase = "ACTION" } = params;
  const label = STATUS_EFFECT_REGISTRY_V3[code].label;
  pushTrace(ctx, {
    turn: ctx.round,
    phase,
    side,
    isDetail: true,
    isHighlight: false,
    category: "스킬",
    message: `[${targetName}]의 「${label}」${josaIg(label)} ${addedStacks}스택(총 ${totalStacks}스택) 중첩됐습니다.`,
  });
}

export function recordDamageTrace(params: {
  ctx: SimCtx;
  target: UnitV3;
  source: UnitV3;
  skillLabel: string;
  damage: number;
  phase?: CombatTracePhase;
  isHighlight?: boolean;
}): void {
  const { ctx, target, source, skillLabel, damage, phase = "ACTION", isHighlight = false } = params;
  if (damage <= 0) return;
  const stat = ctx.generalStatsMap.get(unitStatKey(source));
  if (stat) stat.totalDamageDealt += damage;
  pushTrace(ctx, {
    turn: ctx.round,
    phase,
    side: source.side,
    isDetail: false,
    isHighlight,
    category: phase === "EXPLOSION" ? "폭발" : phase === "REACTION" ? "반응" : "피해/회복",
    message: `[${target.spec.name}]${josaIg(target.spec.name)} [${source.spec.name}]의 【${skillLabel}】 효과로 병력이 ${damage.toLocaleString()}(${Math.max(0, Math.round(target.troops)).toLocaleString()}) 손실됐습니다.`,
  });
}

export function recordHealTrace(params: {
  ctx: SimCtx;
  target: UnitV3;
  skillLabel: string;
  healed: number;
  phase?: CombatTracePhase;
}): void {
  const { ctx, target, skillLabel, healed, phase = "ACTION" } = params;
  if (healed <= 0) return;
  const stat = ctx.generalStatsMap.get(unitStatKey(target));
  if (stat) stat.totalHealed += healed;
  pushTrace(ctx, {
    turn: ctx.round,
    phase,
    side: target.side,
    isDetail: false,
    isHighlight: false,
    category: "피해/회복",
    message: `[${target.spec.name}]${josaIg(target.spec.name)} 【${skillLabel}】 효과로 병력이 ${healed.toLocaleString()}(${Math.round(target.troops).toLocaleString()}) 회복됐습니다.`,
  });
}

function recordSideFormation(side: SideRuntime, opp: SideRuntime, ctx: SimCtx): void {
  const myTroop = TROOP_LABELS[side.troopType];
  const oppTroop = TROOP_LABELS[opp.troopType];
  const counter = getTroopCounterMultiplier(side.troopType, opp.troopType);
  pushTrace(ctx, {
    turn: 0,
    phase: "FORMATION",
    side: side.side,
    isDetail: false,
    isHighlight: false,
    category: "진형/라인",
    message: `병종 상성 [${myTroop}] vs [${oppTroop}] 피해 배율 ×${formatDec2(counter)} 적용`,
  });

  if (side.comp.laneBuff) {
    pushTrace(ctx, {
      turn: 0,
      phase: "FORMATION",
      side: side.side,
      isDetail: false,
      isHighlight: false,
      category: "진형/라인",
      message: `${side.comp.laneBuff.label} — ${side.comp.laneBuff.description}`,
    });
  }

  for (const res of side.comp.tagResonances) {
    pushTrace(ctx, {
      turn: 0,
      phase: "FORMATION",
      side: side.side,
      isDetail: false,
      isHighlight: false,
      category: "인연/공명",
      message: `${res.title} 활성 — ${res.description}`,
    });
  }

  for (const bond of side.comp.historicalBonds) {
    pushTrace(ctx, {
      turn: 0,
      phase: "FORMATION",
      side: side.side,
      isDetail: false,
      isHighlight: false,
      category: "인연/공명",
      message: `역사 인연 【${bond.title}】(${bond.membersLabel}) — ${bond.description}`,
    });
  }

  for (const setCode of side.comp.activeSquadSets) {
    pushTrace(ctx, {
      turn: 0,
      phase: "FORMATION",
      side: side.side,
      isDetail: false,
      isHighlight: false,
      category: "아이템/키스톤",
      message: `2세트 공명 【${SET_KOREAN_NAMES[setCode] ?? setCode}】 활성화`,
    });
  }

  for (const u of side.units) {
    if (u.keystone) {
      const ks = PROTAGONIST_KEYSTONES[u.keystone];
      pushTrace(ctx, {
        turn: 0,
        phase: "FORMATION",
        side: side.side,
        isDetail: false,
        isHighlight: false,
        category: "아이템/키스톤",
        message: `[${u.spec.name}] 주인공 키스톤 【${ks.name}】 장착 (${ks.benefitDesc})`,
      });
    }
    if (u.items.length > 0) {
      pushTrace(ctx, {
        turn: 0,
        phase: "FORMATION",
        side: side.side,
        isDetail: true,
        isHighlight: false,
        category: "아이템/키스톤",
        message: `[${u.spec.name}] 시너지 장비 [${u.items.map((i) => i.name).join(" · ")}] 적용`,
      });
    }
  }

  if (side.startedUnrivaled) {
    pushTrace(ctx, {
      turn: 0,
      phase: "FORMATION",
      side: side.side,
      isDetail: false,
      isHighlight: true,
      category: "진형/라인",
      message: `🔥 천하무쌍(${side.streakCount}연참) 오라 진입 — 화력 증폭 및 현상수배 받는 피해 +25.00%`,
    });
  }
}

export function recordFormationTraces(
  atkSide: SideRuntime,
  defSide: SideRuntime,
  ctx: SimCtx
): void {
  recordSideFormation(atkSide, defSide, ctx);
  recordSideFormation(defSide, atkSide, ctx);
}

export function recordActionOrderTrace(
  turn: number,
  order: readonly UnitV3[],
  decayedCheck: (u: UnitV3) => boolean,
  effectiveSpeed: (u: UnitV3) => number,
  ctx: SimCtx
): void {
  const snapshot: CombatOrderEntry[] = order.map((u) => ({
    side: u.side,
    generalName: u.spec.name,
    speed: Math.round(effectiveSpeed(u) * 100) / 100,
    decayed: decayedCheck(u),
  }));
  pushTrace(ctx, {
    turn,
    phase: "ACTION_ORDER",
    side: "SYSTEM",
    isDetail: false,
    isHighlight: false,
    category: "행동순서",
    message: "행동 순서 판단 완료",
    orderSnapshot: snapshot,
  });
}

export function recordTurnSnapshot(
  turn: number,
  attackerTroops: number,
  defenderTroops: number,
  ctx: SimCtx
): void {
  ctx.turnSnapshots.push({
    turn,
    attackerTroops,
    defenderTroops,
    events: [...ctx.currentTurnEvents],
  });
  ctx.currentTurnEvents.length = 0;
}
