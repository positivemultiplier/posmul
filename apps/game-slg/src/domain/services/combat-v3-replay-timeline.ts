import type { TroopType } from "../value-objects/troop-type";
import type { CombatV3Result } from "./combat-v3-simulator";
import type { CombatOrderEntry, CombatTracePhase } from "./combat-v3-trace";

/**
 * PosMul Game-SLG 전투 엔진 v3 리플레이 타임라인 빌더
 * - traceEntries · orderSnapshot · turnSnapshots를 3vs3 리플레이 극장 프레임 시퀀스로 변환
 * - 외부 의존성 0 순수 도메인 모듈
 */

export type ReplayAttackStyle =
  | "MELEE_CHARGE"
  | "RANGED_VOLLEY"
  | "EXPLOSION_AOE"
  | "BUFF_AURA"
  | "REACTION_COUNTER"
  | "NONE";

export type ReplaySfxHint =
  | "SWORD_CLASH"
  | "CATAPULT_HIT"
  | "HEAL_CHIME"
  | "WAR_DRUM"
  | "SHUTDOWN"
  | "NONE";

export type ReplayPopupKind =
  | "CRIT"
  | "DAMAGE"
  | "HEAL"
  | "STAT_UP"
  | "STAT_DOWN"
  | "EXPLOSION"
  | "REACTION"
  | "SHUTDOWN";

export interface ReplayUnitSnapshot {
  readonly side: "ATTACKER" | "DEFENDER";
  readonly slotIndex: number;
  readonly generalCode: string;
  readonly generalName: string;
  readonly troopType: TroopType;
  readonly maxTroops: number;
  readonly troops: number;
  readonly buffs: readonly string[];
  readonly debuffs: readonly string[];
  readonly isDefeated: boolean;
}

export interface ReplayFloatingPopup {
  readonly id: string;
  readonly targetSide: "ATTACKER" | "DEFENDER";
  readonly targetSlotIndex: number;
  readonly kind: ReplayPopupKind;
  readonly text: string;
}

export interface ReplayFrameV3 {
  readonly index: number;
  readonly turn: number;
  readonly phase: CombatTracePhase;
  readonly actorSide: "ATTACKER" | "DEFENDER" | "SYSTEM";
  readonly actorSlotIndex: number | null;
  readonly actorName: string | null;
  readonly actorCode: string | null;
  readonly targetSide: "ATTACKER" | "DEFENDER" | null;
  readonly targetSlotIndex: number | null;
  readonly attackStyle: ReplayAttackStyle;
  readonly bannerText: string | null;
  readonly sfxHint: ReplaySfxHint;
  readonly headline: string;
  readonly isBestMoment: boolean;
  readonly orderSnapshot: readonly CombatOrderEntry[];
  readonly units: readonly ReplayUnitSnapshot[];
  readonly attackerTotalTroops: number;
  readonly defenderTotalTroops: number;
  readonly popups: readonly ReplayFloatingPopup[];
}

export interface BestTurnMarker {
  readonly turn: number;
  readonly frameIndex: number;
  readonly label: string;
}

export interface ReplayTimelineV3 {
  readonly frames: readonly ReplayFrameV3[];
  readonly turnStartFrameIndices: Readonly<Record<number, number>>;
  readonly bestTurnMarkers: readonly BestTurnMarker[];
  readonly attackerInitialTroops: number;
  readonly defenderInitialTroops: number;
}

interface MutableUnit {
  readonly side: "ATTACKER" | "DEFENDER";
  readonly slotIndex: number;
  readonly generalCode: string;
  readonly generalName: string;
  readonly troopType: TroopType;
  readonly maxTroops: number;
  troops: number;
  readonly buffs: Set<string>;
  readonly debuffs: Set<string>;
}

const BUFF_KEYWORDS = ["불굴", "철벽", "필중", "보강", "피해분담", "은신", "회피", "연타", "치명", "흡혈"];
const DEBUFF_KEYWORDS = [
  "기절",
  "무장해제",
  "침묵",
  "혼란",
  "치유봉쇄",
  "화기",
  "수침",
  "균열",
  "질풍",
  "맹독",
  "화상",
  "출혈",
  "중독",
  "취약",
  "허약",
  "노화",
];

function cloneUnits(units: readonly MutableUnit[]): ReplayUnitSnapshot[] {
  return units.map((u) => ({
    side: u.side,
    slotIndex: u.slotIndex,
    generalCode: u.generalCode,
    generalName: u.generalName,
    troopType: u.troopType,
    maxTroops: u.maxTroops,
    troops: Math.max(0, Math.round(u.troops)),
    buffs: Array.from(u.buffs).slice(0, 4),
    debuffs: Array.from(u.debuffs).slice(0, 4),
    isDefeated: u.troops <= 0,
  }));
}

function sumSide(units: readonly MutableUnit[], side: "ATTACKER" | "DEFENDER"): number {
  return units
    .filter((u) => u.side === side)
    .reduce((acc, u) => acc + Math.max(0, Math.round(u.troops)), 0);
}

function parseNumber(raw: string): number {
  return Number(raw.replace(/,/g, "")) || 0;
}

function findUnitByName(
  units: readonly MutableUnit[],
  name: string | undefined,
  preferredSide?: "ATTACKER" | "DEFENDER"
): MutableUnit | null {
  if (!name) return null;
  if (preferredSide) {
    const exact = units.find((u) => u.side === preferredSide && u.generalName === name);
    if (exact) return exact;
  }
  return units.find((u) => u.generalName === name) ?? null;
}

function extractBannerText(message: string, phase: CombatTracePhase): string | null {
  if (message.includes("무쌍 저지!!")) return "💥 무쌍 저지!!";
  if (phase === "EXPLOSION") {
    if (message.includes("화염폭풍")) return "🔥 화염폭풍!";
    if (message.includes("감전연쇄")) return "⚡ 감전연쇄!";
    if (message.includes("부패폭발")) return "☠️ 부패폭발!";
    if (message.includes("증발안개")) return "🌫️ 증발안개!";
    if (message.includes("뇌전소용돌이")) return "🌪️ 뇌전소용돌이!";
    if (message.includes("갑옷용해")) return "💥 갑옷용해!";
    return "🔥 원소폭발!";
  }
  if (phase === "REACTION") return "⚡ 반응 인터럽트!";
  return null;
}

/** `simulateCombatV3` 결과 → 천하결전식 3vs3 리플레이 프레임 타임라인 변환 */
export function buildReplayTimelineV3(params: {
  readonly result: CombatV3Result;
  readonly attackerTroopType: TroopType;
  readonly defenderTroopType: TroopType;
  readonly defenderDisplayName?: string;
}): ReplayTimelineV3 {
  const { result, attackerTroopType, defenderTroopType, defenderDisplayName } = params;

  const units: MutableUnit[] = result.generalStats.map((g) => ({
    side: g.side,
    slotIndex: g.slotIndex,
    generalCode: g.generalCode,
    generalName: g.generalName,
    troopType: g.side === "ATTACKER" ? attackerTroopType : defenderTroopType,
    maxTroops: g.maxTroops,
    troops: g.maxTroops,
    buffs: new Set<string>(),
    debuffs: new Set<string>(),
  }));

  const attackerInitialTroops = sumSide(units, "ATTACKER");
  const defenderInitialTroops = sumSide(units, "DEFENDER");

  const frames: ReplayFrameV3[] = [];
  const turnStartFrameIndices: Record<number, number> = {};
  const bestTurnMarkers: BestTurnMarker[] = [];
  const bestTurnRecorded = new Set<number>();

  let currentOrder: readonly CombatOrderEntry[] = [];
  let popupSeq = 0;

  // 0번 프레임: 포진 개시 화면
  turnStartFrameIndices[0] = 0;
  frames.push({
    index: 0,
    turn: 0,
    phase: "FORMATION",
    actorSide: "SYSTEM",
    actorSlotIndex: null,
    actorName: null,
    actorCode: null,
    targetSide: null,
    targetSlotIndex: null,
    attackStyle: "NONE",
    bannerText: "⚔ 포진 완료 · 개전!",
    sfxHint: "WAR_DRUM",
    headline: "양군 포진 완료 — 9전법·공명·인연·전장 버프 전개!",
    isBestMoment: false,
    orderSnapshot: [],
    units: cloneUnits(units),
    attackerTotalTroops: attackerInitialTroops,
    defenderTotalTroops: defenderInitialTroops,
    popups: [],
  });

  for (const entry of result.traceEntries) {
    if (entry.phase === "ACTION_ORDER" && entry.orderSnapshot) {
      currentOrder = entry.orderSnapshot;
      turnStartFrameIndices[entry.turn] = frames.length;
      frames.push({
        index: frames.length,
        turn: entry.turn,
        phase: "ACTION_ORDER",
        actorSide: "SYSTEM",
        actorSlotIndex: null,
        actorName: null,
        actorCode: null,
        targetSide: null,
        targetSlotIndex: null,
        attackStyle: "NONE",
        bannerText: null,
        sfxHint: "NONE",
        headline: `${entry.turn}번째 턴 시작 — 행동 순서 확정 (${currentOrder.map((o) => o.generalName).join(" → ")})`,
        isBestMoment: false,
        orderSnapshot: currentOrder,
        units: cloneUnits(units),
        attackerTotalTroops: sumSide(units, "ATTACKER"),
        defenderTotalTroops: sumSide(units, "DEFENDER"),
        popups: [],
      });
      continue;
    }

    // 0턴 포진의 세부 줄은 상태만 반영하고 프레임 과밀 방지
    const msg = entry.message;
    const popups: ReplayFloatingPopup[] = [];
    let actorUnit: MutableUnit | null = null;
    let targetUnit: MutableUnit | null = null;
    let attackStyle: ReplayAttackStyle = "NONE";
    let sfxHint: ReplaySfxHint = "NONE";

    // 1) 피해 패턴: [대상]이/가 [시전자]의 【스킬】 효과로 병력이 X(Y) 손실됐습니다.
    const dmgMatch = msg.match(/^\[([^\]]+)\](?:이|가|이\(가\)) \[([^\]]+)\]의 【([^】]+)】 효과로 병력이 ([\d,]+)\(([\d,]+)\) 손실됐습니다\./);
    // 2) DOT/세트 피해 패턴: [대상]이/가 ... 병력이 X(Y) 손실됐습니다.
    const dotMatch = !dmgMatch
      ? msg.match(/^\[([^\]]+)\](?:이|가|이\(가\)) .+ 병력이 ([\d,]+)\(([\d,]+)\) 손실됐습니다\./)
      : null;
    // 3) 회복 패턴: [대상]이/가 【스킬】 효과로 병력이 X(Y) 회복됐습니다.
    const healMatch = msg.match(/^\[([^\]]+)\](?:이|가|이\(가\)) 【([^】]+)】 효과로 병력이 ([\d,]+)\(([\d,]+)\) 회복됐습니다\./);
    // 4) 스탯 변동 패턴: [대상]의 【무력】이/가 X(Y) 증가/감소했습니다.
    const statMatch = msg.match(/^\[([^\]]+)\]의 【(무력|지력|통솔|선공)】(?:이|가|이\(가\)) ([\d.]+)\(([\d.]+)\) (증가|감소)했습니다\./);
    // 5) 비선형 받피감 패턴
    const drMatch = msg.match(/^\[([^\]]+)\]의 【받는 피해】(?:이|가|이\(가\)) ([\d.]+)%\(-([\d.]+)%\) 감소했습니다\./);

    if (dmgMatch) {
      const targetName = dmgMatch[1];
      const sourceName = dmgMatch[2];
      const skillName = dmgMatch[3] ?? "";
      const dmgVal = parseNumber(dmgMatch[4] ?? "0");
      const remVal = parseNumber(dmgMatch[5] ?? "0");
      const oppSide = entry.side === "ATTACKER" ? "DEFENDER" : "ATTACKER";

      actorUnit = findUnitByName(units, sourceName, entry.side === "SYSTEM" ? undefined : entry.side);
      targetUnit = findUnitByName(units, targetName, oppSide);
      if (targetUnit) {
        targetUnit.troops = remVal;
        const isCrit =
          skillName.includes("치명") ||
          skillName.includes("거인") ||
          skillName.includes("처형") ||
          dmgVal >= 700;
        popupSeq += 1;
        popups.push({
          id: `p-${popupSeq}`,
          targetSide: targetUnit.side,
          targetSlotIndex: targetUnit.slotIndex,
          kind: isCrit ? "CRIT" : "DAMAGE",
          text: isCrit ? `회심 ${dmgVal.toLocaleString()}` : `-${dmgVal.toLocaleString()}`,
        });
      }
      const isRanged =
        actorUnit?.troopType === "ARCHER" ||
        skillName.includes("화") ||
        skillName.includes("압도") ||
        skillName.includes("폭발");
      attackStyle = isRanged ? "RANGED_VOLLEY" : "MELEE_CHARGE";
      sfxHint = isRanged ? "CATAPULT_HIT" : "SWORD_CLASH";
    } else if (dotMatch) {
      const targetName = dotMatch[1];
      const dmgVal = parseNumber(dotMatch[2] ?? "0");
      const remVal = parseNumber(dotMatch[3] ?? "0");
      targetUnit = findUnitByName(units, targetName);
      if (targetUnit) {
        targetUnit.troops = remVal;
        popupSeq += 1;
        popups.push({
          id: `p-${popupSeq}`,
          targetSide: targetUnit.side,
          targetSlotIndex: targetUnit.slotIndex,
          kind: "DAMAGE",
          text: `지속 -${dmgVal.toLocaleString()}`,
        });
      }
      sfxHint = "SWORD_CLASH";
    } else if (healMatch) {
      const targetName = healMatch[1];
      const healVal = parseNumber(healMatch[3] ?? "0");
      const remVal = parseNumber(healMatch[4] ?? "0");
      targetUnit = findUnitByName(units, targetName, entry.side === "SYSTEM" ? undefined : entry.side);
      actorUnit = targetUnit;
      if (targetUnit) {
        targetUnit.troops = remVal;
        popupSeq += 1;
        popups.push({
          id: `p-${popupSeq}`,
          targetSide: targetUnit.side,
          targetSlotIndex: targetUnit.slotIndex,
          kind: "HEAL",
          text: `+${healVal.toLocaleString()}`,
        });
      }
      attackStyle = "BUFF_AURA";
      sfxHint = "HEAL_CHIME";
    } else if (statMatch) {
      const targetName = statMatch[1];
      const statLabel = statMatch[2];
      const delta = statMatch[3];
      const isUp = statMatch[5] === "증가";
      targetUnit = findUnitByName(units, targetName, entry.side === "SYSTEM" ? undefined : entry.side);
      if (targetUnit) {
        popupSeq += 1;
        popups.push({
          id: `p-${popupSeq}`,
          targetSide: targetUnit.side,
          targetSlotIndex: targetUnit.slotIndex,
          kind: isUp ? "STAT_UP" : "STAT_DOWN",
          text: `${isUp ? "↑" : "↓"} ${statLabel} ${isUp ? "+" : "-"}${delta}`,
        });
      }
    } else if (drMatch) {
      const targetName = drMatch[1];
      const cumPct = drMatch[3];
      targetUnit = findUnitByName(units, targetName, entry.side === "SYSTEM" ? undefined : entry.side);
      if (targetUnit) {
        popupSeq += 1;
        popups.push({
          id: `p-${popupSeq}`,
          targetSide: targetUnit.side,
          targetSlotIndex: targetUnit.slotIndex,
          kind: "STAT_UP",
          text: `↑ 받피감 -${cumPct}%`,
        });
      }
    } else {
      const firstBracket = msg.match(/^\[([^\]]+)\]/);
      actorUnit = findUnitByName(
        units,
        firstBracket?.[1],
        entry.side === "SYSTEM" ? undefined : entry.side
      );
      // 상태 버프/디버프 키워드 갱신
      const sideForStatus = actorUnit?.side ?? (entry.side === "SYSTEM" ? "ATTACKER" : entry.side);
      const statusTargets = actorUnit ? [actorUnit] : units.filter((u) => u.side === sideForStatus);
      for (const kw of BUFF_KEYWORDS) {
        if (msg.includes(kw)) {
          for (const st of statusTargets) st.buffs.add(kw);
        }
      }
      for (const kw of DEBUFF_KEYWORDS) {
        if (msg.includes(kw)) {
          const debuffSide = msg.includes("적")
            ? sideForStatus === "ATTACKER"
              ? "DEFENDER"
              : "ATTACKER"
            : sideForStatus;
          for (const st of units.filter((u) => u.side === debuffSide)) st.debuffs.add(kw);
        }
      }
    }

    // 0턴 포진의 세부(isDetail) 항목은 상태만 반영하고 프레임 생성 스킵
    if (entry.turn === 0 && entry.isDetail) continue;
    // 일반 전투 중 받피감·스택 상세 줄 중 팝업 없는 건 스킵해 재생 템포 쾌적하게 유지
    if (entry.isDetail && popups.length === 0) continue;

    const bannerText = extractBannerText(msg, entry.phase);
    if (entry.phase === "EXPLOSION") {
      attackStyle = "EXPLOSION_AOE";
      sfxHint = "CATAPULT_HIT";
    } else if (entry.phase === "REACTION") {
      attackStyle = "REACTION_COUNTER";
      sfxHint = "WAR_DRUM";
    }
    if (msg.includes("무쌍 저지!!")) {
      sfxHint = "SHUTDOWN";
    }

    if (turnStartFrameIndices[entry.turn] === undefined) {
      turnStartFrameIndices[entry.turn] = frames.length;
    }

    const frameIndex = frames.length;
    const isBestMoment = Boolean(
      entry.isHighlight || entry.phase === "EXPLOSION" || msg.includes("무쌍 저지!!")
    );
    if (isBestMoment && entry.turn > 0 && !bestTurnRecorded.has(entry.turn)) {
      bestTurnRecorded.add(entry.turn);
      bestTurnMarkers.push({
        turn: entry.turn,
        frameIndex,
        label: bannerText ?? `${entry.turn}턴 하이라이트`,
      });
    }

    frames.push({
      index: frameIndex,
      turn: entry.turn,
      phase: entry.phase,
      actorSide: actorUnit?.side ?? entry.side,
      actorSlotIndex: actorUnit?.slotIndex ?? null,
      actorName: actorUnit?.generalName ?? null,
      actorCode: actorUnit?.generalCode ?? null,
      targetSide: targetUnit?.side ?? null,
      targetSlotIndex: targetUnit?.slotIndex ?? null,
      attackStyle,
      bannerText,
      sfxHint,
      headline: msg,
      isBestMoment,
      orderSnapshot: currentOrder,
      units: cloneUnits(units),
      attackerTotalTroops: sumSide(units, "ATTACKER"),
      defenderTotalTroops: sumSide(units, "DEFENDER"),
      popups,
    });
  }

  // 최종 결산 프레임: 도메인 최종 잔여 병력과 100% 일치 보정
  for (const g of result.generalStats) {
    const u = units.find((x) => x.side === g.side && x.slotIndex === g.slotIndex);
    if (u) u.troops = g.remainingTroops;
  }
  const outcomeLabel =
    result.outcome === "VICTORY"
      ? "🏆 아군 승리!"
      : result.outcome === "DEFEAT"
        ? "☠ 적군 승리"
        : "⚖ 무승부";
  frames.push({
    index: frames.length,
    turn: result.roundsPlayed,
    phase: "TURN_END",
    actorSide: "SYSTEM",
    actorSlotIndex: null,
    actorName: null,
    actorCode: null,
    targetSide: null,
    targetSlotIndex: null,
    attackStyle: "NONE",
    bannerText: outcomeLabel,
    sfxHint: result.outcome === "VICTORY" ? "WAR_DRUM" : "NONE",
    headline: `전투 종료 — ${outcomeLabel} (아군 잔여 ${result.remainingAttackerTroops.toLocaleString()} vs 적군 잔여 ${result.remainingDefenderTroops.toLocaleString()})`,
    isBestMoment: false,
    orderSnapshot: currentOrder,
    units: cloneUnits(units),
    attackerTotalTroops: result.remainingAttackerTroops,
    defenderTotalTroops: result.remainingDefenderTroops,
    popups: [],
  });

  // 중립 토지/성채 단일 수비군인 경우 폴백 무장명(예: 조조)을 실제 수비군 명칭(예: Lv.4 형주 강궁대)으로 정합 치환
  const defenderStats = result.generalStats.filter((g) => g.side === "DEFENDER");
  const isNeutralNpcDefender =
    Boolean(defenderDisplayName) &&
    defenderStats.length === 1 &&
    defenderDisplayName !== defenderStats[0]!.generalName &&
    /(Lv\.|수비|강궁|등갑|기병|장창|궁병|산적|황건|수성)/.test(defenderDisplayName!);
  const rawDefName = isNeutralNpcDefender ? defenderStats[0]!.generalName : null;
  const remapName = (text: string): string =>
    rawDefName && defenderDisplayName ? text.split(rawDefName).join(defenderDisplayName) : text;

  const finalFrames: readonly ReplayFrameV3[] =
    rawDefName && defenderDisplayName
      ? frames.map((f) => ({
          ...f,
          actorName: f.actorSide === "DEFENDER" && f.actorName === rawDefName ? defenderDisplayName : f.actorName,
          headline: remapName(f.headline),
          orderSnapshot: f.orderSnapshot.map((o) =>
            o.side === "DEFENDER" && o.generalName === rawDefName
              ? { ...o, generalName: defenderDisplayName }
              : o
          ),
          units: f.units.map((u) =>
            u.side === "DEFENDER" && u.generalName === rawDefName
              ? { ...u, generalName: defenderDisplayName }
              : u
          ),
        }))
      : frames;

  return {
    frames: finalFrames,
    turnStartFrameIndices,
    bestTurnMarkers,
    attackerInitialTroops,
    defenderInitialTroops,
  };
}
