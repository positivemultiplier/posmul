import type {
  BattleReportEntity,
  BattleRoundLog,
  StatusEffectCode,
} from "../entities/game-models";
import { getTacticByName } from "./tactics-catalog";

export interface BattleUnitStats {
  readonly side: "ATTACKER" | "DEFENDER";
  readonly generalName: string;
  readonly totalDamage: number;
  readonly totalHealed: number;
  readonly skillTriggers: number;
  readonly comboTriggers: number;
  readonly statusTriggers: number;
  readonly sharePct: number;
  readonly skillsUsed: ReadonlyArray<string>;
  readonly isMvp: boolean;
}

export interface BattleComboSummary {
  readonly key: string;
  readonly label: string;
  readonly count: number;
  readonly tone: "FIRE" | "CONTROL" | "SHIELD" | "KEY";
}

export interface BattleReportAnalytics {
  readonly attackerStats: ReadonlyArray<BattleUnitStats>;
  readonly defenderStats: ReadonlyArray<BattleUnitStats>;
  readonly mvpName: string | null;
  readonly totalAttackerDamage: number;
  readonly totalAttackerHealed: number;
  readonly totalDefenderDamage: number;
  readonly totalSkillTriggers: number;
  readonly totalComboTriggers: number;
  readonly highlightStepIdx: number;
  readonly highlightStep: BattleRoundLog | null;
  readonly combos: ReadonlyArray<BattleComboSummary>;
  readonly coachingTip: string;
  readonly efficiencyLabel: string;
}

function classifyComboTone(label: string, isKey: boolean): BattleComboSummary["tone"] {
  if (label.includes("화공") || label.includes("연소")) return "FIRE";
  if (label.includes("제압") || label.includes("추격")) return "CONTROL";
  if (label.includes("철벽") || label.includes("유지")) return "SHIELD";
  return isKey ? "KEY" : "FIRE";
}

/**
 * 과거·신규 모든 전투 전보(`BattleReportEntity`)에서 무장별 딜/힐/전법/콤보 활약도와
 * 결정적 한 수(Highlight Step) 및 1줄 전술 코칭을 산출하는 순수 도메인 분석기
 */
export function analyzeBattleReport(report: BattleReportEntity): BattleReportAnalytics {
  const rounds = report.rounds ?? [];
  const atkMap = new Map<
    string,
    {
      totalDamage: number;
      totalHealed: number;
      skillTriggers: number;
      comboTriggers: number;
      statusTriggers: number;
      skills: Set<string>;
    }
  >();
  const defMap = new Map<
    string,
    {
      totalDamage: number;
      totalHealed: number;
      skillTriggers: number;
      comboTriggers: number;
      statusTriggers: number;
      skills: Set<string>;
    }
  >();

  const comboCounts = new Map<string, { label: string; count: number; tone: BattleComboSummary["tone"] }>();
  const enemyAppliedStatuses = new Set<StatusEffectCode>();
  const myAppliedStatuses = new Set<StatusEffectCode>();

  let totalAttackerDamage = 0;
  let totalAttackerHealed = 0;
  let totalDefenderDamage = 0;
  let totalSkillTriggers = 0;
  let totalComboTriggers = 0;

  let highlightStepIdx = rounds.length > 0 ? 0 : -1;
  let bestScore = -1;

  rounds.forEach((log, idx) => {
    const targetMap = log.actor === "ATTACKER" ? atkMap : defMap;
    const name = log.generalName || (log.actor === "ATTACKER" ? "아군 주장" : "수비대");
    const entry = targetMap.get(name) ?? {
      totalDamage: 0,
      totalHealed: 0,
      skillTriggers: 0,
      comboTriggers: 0,
      statusTriggers: 0,
      skills: new Set<string>(),
    };

    entry.totalDamage += Math.max(0, log.damage);
    entry.totalHealed += Math.max(0, log.healed);

    if (log.actor === "ATTACKER") {
      totalAttackerDamage += Math.max(0, log.damage);
      totalAttackerHealed += Math.max(0, log.healed);
    } else {
      totalDefenderDamage += Math.max(0, log.damage);
    }

    // 과거 전보에서도 전법명·노트를 바탕으로 키전법/상태 연쇄 감지
    let inferredCombo = log.comboLabel ?? null;
    let inferredKey = Boolean(log.isKeyTacticCombo);

    if (log.skillTriggered) {
      entry.skillTriggers += 1;
      entry.skills.add(log.skillTriggered);
      if (log.actor === "ATTACKER") totalSkillTriggers += 1;

      const tactic = getTacticByName(log.skillTriggered);
      if (tactic?.isKeyTacticOf && !inferredCombo) {
        inferredKey = true;
        inferredCombo = `키전법 발동 · ${tactic.name}`;
      }
    }

    if (log.statusApplied) {
      entry.statusTriggers += 1;
      if (log.actor === "ATTACKER") myAppliedStatuses.add(log.statusApplied);
      else enemyAppliedStatuses.add(log.statusApplied);
    }

    if (inferredCombo) {
      entry.comboTriggers += 1;
      if (log.actor === "ATTACKER") {
        totalComboTriggers += 1;
        const tone = classifyComboTone(inferredCombo, inferredKey);
        const prev = comboCounts.get(inferredCombo);
        if (prev) prev.count += 1;
        else comboCounts.set(inferredCombo, { label: inferredCombo, count: 1, tone });
      }
    }

    targetMap.set(name, entry);

    // 결정적 한 수 점수: 아군 콤보/전법 폭딜 > 일반 전법 > 높은 피해/회복
    const stepScore =
      log.damage +
      log.healed * 1.15 +
      (log.actor === "ATTACKER" ? 180 : 0) +
      (log.skillTriggered ? 320 : 0) +
      (inferredCombo ? 680 : 0);
    if (stepScore > bestScore) {
      bestScore = stepScore;
      highlightStepIdx = idx;
    }
  });

  // 상태이상 시너지가 2회 이상 교차 발동한 경우 과거 전보에서도 대표 콤보 태그 부여
  if (comboCounts.size === 0 && myAppliedStatuses.size > 0) {
    if (myAppliedStatuses.has("BURN")) {
      comboCounts.set("legacy-burn", { label: "🔥 화공 연소 전술", count: 1, tone: "FIRE" });
    } else if (myAppliedStatuses.has("DISARM") || myAppliedStatuses.has("CONFUSE") || myAppliedStatuses.has("SILENCE")) {
      comboCounts.set("legacy-ctrl", { label: "⚡ 제압 제어 전술", count: 1, tone: "CONTROL" });
    } else if (myAppliedStatuses.has("SHIELD") || myAppliedStatuses.has("REGEN")) {
      comboCounts.set("legacy-shield", { label: "🛡️ 철벽 유지 전술", count: 1, tone: "SHIELD" });
    }
  }

  const toStatList = (
    map: typeof atkMap,
    side: "ATTACKER" | "DEFENDER",
    sideTotalOutput: number
  ): BattleUnitStats[] => {
    const raw = Array.from(map.entries()).map(([generalName, v]) => {
      const contribution = v.totalDamage + v.totalHealed;
      return {
        side,
        generalName,
        totalDamage: v.totalDamage,
        totalHealed: v.totalHealed,
        skillTriggers: v.skillTriggers,
        comboTriggers: v.comboTriggers,
        statusTriggers: v.statusTriggers,
        sharePct:
          sideTotalOutput > 0 ? Math.max(1, Math.round((contribution / sideTotalOutput) * 100)) : 0,
        skillsUsed: Array.from(v.skills),
        contribution,
      };
    });
    raw.sort((a, b) => b.contribution - a.contribution);
    return raw.map((item, idx) => ({
      side: item.side,
      generalName: item.generalName,
      totalDamage: item.totalDamage,
      totalHealed: item.totalHealed,
      skillTriggers: item.skillTriggers,
      comboTriggers: item.comboTriggers,
      statusTriggers: item.statusTriggers,
      sharePct: item.sharePct,
      skillsUsed: item.skillsUsed,
      isMvp: side === "ATTACKER" && idx === 0 && item.contribution > 0,
    }));
  };

  const atkTotalOutput = Math.max(1, totalAttackerDamage + totalAttackerHealed);
  const defTotalOutput = Math.max(1, totalDefenderDamage);
  const attackerStats = toStatList(atkMap, "ATTACKER", atkTotalOutput);
  const defenderStats = toStatList(defMap, "DEFENDER", defTotalOutput);
  const mvpName = attackerStats.find((s) => s.isMvp)?.generalName ?? null;

  // 교환비 평가
  const ratio = report.defenderLosses / Math.max(1, report.attackerLosses);
  const efficiencyLabel =
    report.outcome === "VICTORY" && ratio >= 2.2
      ? `압도적 완승 (교환비 ${ratio.toFixed(1)}:1)`
      : report.outcome === "VICTORY"
        ? `전략 승리 (교환비 ${ratio.toFixed(1)}:1)`
        : report.outcome === "DRAW"
          ? `백중세 교착 (교환비 ${ratio.toFixed(1)}:1)`
          : `전열 재정비 필요 (교환비 ${ratio.toFixed(1)}:1)`;

  // 1줄 전략 코칭 생성
  let coachingTip: string;
  if (report.outcome === "DEFEAT" && enemyAppliedStatuses.has("BURN")) {
    coachingTip =
      "적군 화공(연소) 피해가 컸습니다. [도원 인덕령] 또는 [단기 호주행] 정화 전법을 3번 슬롯에 보강해 보세요.";
  } else if (report.outcome === "DEFEAT" && (enemyAppliedStatuses.has("CONFUSE") || enemyAppliedStatuses.has("DISARM"))) {
    coachingTip =
      "적군 제압(혼란·무장해제)에 묶였습니다. [단기 호주행]이나 [긴급 진형정비]로 상태이상을 해제하면 역전할 수 있습니다.";
  } else if (report.outcome === "DEFEAT") {
    coachingTip =
      "병력·상성 열세였습니다. [편성]에서 적 병종을 카운터 치거나 3번 슬롯에 [선봉의 사수]·[음양 조화] 유지력 전법을 붙여 보세요.";
  } else if (totalComboTriggers >= 2) {
    coachingTip = `${mvpName ?? "아군 주장"} 중심으로 전법 콤보 ${totalComboTriggers}회 폭발! 지금의 [고유+키전법] 시너지를 유지해 성채 공성에 투입하세요.`;
  } else if (totalSkillTriggers === 0) {
    coachingTip =
      "전법 발동이 적었습니다. [황천 뇌법]·[심연의 잠룡] 등 발동률 증가 패시브나 지휘 전법으로 안정성을 높여 보세요.";
  } else {
    coachingTip = `${mvpName ?? "아군 부대"} 활약이 돋보였습니다. 전용 키 전법을 짝지어 장착하면 [키전법 공명] +18% 폭발 보너스가 열립니다.`;
  }

  return {
    attackerStats,
    defenderStats,
    mvpName,
    totalAttackerDamage,
    totalAttackerHealed,
    totalDefenderDamage,
    totalSkillTriggers,
    totalComboTriggers,
    highlightStepIdx,
    highlightStep: highlightStepIdx >= 0 ? rounds[highlightStepIdx] ?? null : null,
    combos: Array.from(comboCounts.entries()).map(([key, v]) => ({
      key,
      label: v.label,
      count: v.count,
      tone: v.tone,
    })),
    coachingTip,
    efficiencyLabel,
  };
}
