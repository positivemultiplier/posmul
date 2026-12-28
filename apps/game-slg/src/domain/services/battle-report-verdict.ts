/**
 * 3초 전투 리포트 전략 진단 SSOT (`battle-report-verdict.ts`)
 * - 《삼국지: 전략판 / 천하결전》 핵심 UX: 전보를 열자마자 3초 안에
 *   ① 병종 상성(유리/열세/호각) ② 전과 교환비(적 손실÷아군 손실) ③ 즉각 행동 처방을 판독
 * - 순수 TypeScript 도메인 서비스 (외부 의존성 없음)
 */
import type { BattleOutcome, BattleTelemetry } from "../entities/game-models";
import {
  getTroopCounterMultiplier,
  TROOP_LABELS,
  type TroopType,
} from "../value-objects/troop-type";

export type BattleCounterRelation = "ADVANTAGE" | "DISADVANTAGE" | "NEUTRAL" | "SIEGE_MISMATCH";
export type BattleExchangeGrade = "PERFECT" | "DOMINANT" | "FAVORABLE" | "UNFAVORABLE";

export interface BattleReportThreeSecVerdict {
  readonly attackerTroop: TroopType;
  readonly defenderTroop: TroopType;
  readonly counterMultiplier: number;
  readonly counterRelation: BattleCounterRelation;
  readonly counterBadgeText: string;
  readonly exchangeRatio: number;
  readonly exchangeGrade: BattleExchangeGrade;
  readonly exchangeBadgeText: string;
  readonly recommendedCounterTroop: TroopType | null;
  readonly actionHint: string | null;
}

/** 수비 측 병종을 역상성으로 카운터하는 최적 병종 반환 */
export function getRecommendedCounterTroop(enemyTroop: TroopType): TroopType {
  switch (enemyTroop) {
    case "CAVALRY":
      return "SPEAR";
    case "SPEAR":
      return "ARCHER";
    case "ARCHER":
      return "SHIELD";
    case "SHIELD":
      return "CAVALRY";
    case "SIEGE":
      return "CAVALRY";
  }
}

/** 전보 텔레메트리에서 3초 핵심 승패 요인(상성 · 교환비 · 처방)을 산출 */
export function buildBattleReportThreeSecVerdict(params: {
  readonly outcome: BattleOutcome;
  readonly telemetry: BattleTelemetry;
  readonly siegeDamage?: number;
}): BattleReportThreeSecVerdict {
  const { outcome, telemetry, siegeDamage = 0 } = params;

  const atkUnits = telemetry.units.filter((u) => u.side === "ATTACKER");
  const defUnits = telemetry.units.filter((u) => u.side === "DEFENDER");

  const attackerTroop: TroopType =
    telemetry.v3Replay?.attackerTroopType ?? atkUnits[0]?.troopType ?? "SPEAR";
  const defenderTroop: TroopType =
    telemetry.v3Replay?.defenderTroopType ?? defUnits[0]?.troopType ?? "SPEAR";

  const counterMultiplier = getTroopCounterMultiplier(attackerTroop, defenderTroop);
  const atkLabel = TROOP_LABELS[attackerTroop];
  const defLabel = TROOP_LABELS[defenderTroop];

  let counterRelation: BattleCounterRelation = "NEUTRAL";
  let counterBadgeText = `${atkLabel} vs ${defLabel} · 상성 호각`;

  if (attackerTroop === "SIEGE" && defenderTroop !== "SIEGE") {
    counterRelation = "SIEGE_MISMATCH";
    counterBadgeText =
      siegeDamage > 0
        ? `공성 병기 특화 (성벽 2.2× · 야전 -25%)`
        : `공성 병기 야전 열세 (-25%)`;
  } else if (counterMultiplier > 1.0) {
    counterRelation = "ADVANTAGE";
    const pct = Math.round((counterMultiplier - 1) * 100);
    counterBadgeText = `${atkLabel} ▶ ${defLabel} 상성 유리 (+${pct}%)`;
  } else if (counterMultiplier < 1.0) {
    counterRelation = "DISADVANTAGE";
    const pct = Math.round((1 - counterMultiplier) * 100);
    counterBadgeText = `${atkLabel} ◁ ${defLabel} 상성 열세 (-${pct}%)`;
  }

  const atkLoss = Math.max(0, telemetry.attacker.losses);
  const defLoss = Math.max(0, telemetry.defender.losses);

  let exchangeRatio = 0;
  let exchangeGrade: BattleExchangeGrade = "UNFAVORABLE";
  let exchangeBadgeText = "교환비 0.0:1";

  if (atkLoss === 0 && defLoss > 0) {
    exchangeRatio = Number.POSITIVE_INFINITY;
    exchangeGrade = "PERFECT";
    exchangeBadgeText = "무손실 완승";
  } else if (atkLoss === 0 && defLoss === 0) {
    exchangeRatio = 1.0;
    exchangeGrade = "FAVORABLE";
    exchangeBadgeText = "교환비 1.0:1";
  } else {
    exchangeRatio = Math.round((defLoss / atkLoss) * 10) / 10;
    if (exchangeRatio >= 1.5) {
      exchangeGrade = "DOMINANT";
    } else if (exchangeRatio >= 1.0) {
      exchangeGrade = "FAVORABLE";
    } else {
      exchangeGrade = "UNFAVORABLE";
    }
    exchangeBadgeText = `교환비 ${exchangeRatio.toFixed(1)}:1`;
  }

  const recommendedCounterTroop =
    counterRelation === "DISADVANTAGE" || counterRelation === "SIEGE_MISMATCH"
      ? getRecommendedCounterTroop(defenderTroop)
      : null;

  let actionHint: string | null = null;
  if (counterRelation === "SIEGE_MISMATCH" && siegeDamage === 0) {
    actionHint = `야전 교전은 ${TROOP_LABELS[getRecommendedCounterTroop(defenderTroop)]} 편성 후 공성 마무리 때 공성기를 투입하세요.`;
  } else if (counterRelation === "DISADVANTAGE" && recommendedCounterTroop) {
    actionHint = `적 ${defLabel} 상대로 상성 열세 — ${TROOP_LABELS[recommendedCounterTroop]} 부대 교체 시 피해 효율이 크게 상승합니다.`;
  } else if (telemetry.attacker.morale < 70 && outcome !== "VICTORY") {
    actionHint = `출진 사기 저하(${telemetry.attacker.morale}) — 요새·주성에서 사기 회복 후 재교전을 권장합니다.`;
  } else if (outcome === "DEFEAT" && exchangeGrade === "UNFAVORABLE") {
    actionHint = `전력 열세(교환비 ${exchangeRatio.toFixed(1)}:1) — 병력 보충 또는 동맹 집결 협공을 추천합니다.`;
  }

  return {
    attackerTroop,
    defenderTroop,
    counterMultiplier,
    counterRelation,
    counterBadgeText,
    exchangeRatio,
    exchangeGrade,
    exchangeBadgeText,
    recommendedCounterTroop,
    actionHint,
  };
}
