import type { BattleReportEntity } from "@/domain/entities/game-models";
import type { TroopType } from "@/domain/value-objects/troop-type";
import { simulateBattleWithV3 } from "@/domain/services/combat-v3-battle-adapter";

/**
 * 《삼국지: 천하결전》 공식 전투 · 공급(보급) · 토지 개발 · 8대 진형 SSOT
 */

export const OFFICIAL_SUPPLY_MAX = 100;
export const OFFICIAL_HOME_SUPPLY_RADIUS = 5;
export const OFFICIAL_KEYPOINT_SUPPLY_RADIUS = 12;
export const BASE_DEVELOPED_LAND_LIMIT = 15;
export const LOGISTICS_DEVELOPED_LAND_BONUS = 8;

export interface OfficialSupplyPenalty {
  readonly supplyPoints: number;
  readonly tier: "FULL" | "LOW" | "CRITICAL";
  readonly damageMultiplier: number;
  readonly penaltyPct: number;
  readonly badgeLabel: string;
}

export function evaluateOfficialSupplyPenalty(supplyPoints: number): OfficialSupplyPenalty {
  const clamped = Math.max(0, Math.min(OFFICIAL_SUPPLY_MAX, Math.round(supplyPoints)));
  if (clamped < 40) {
    return {
      supplyPoints: clamped,
      tier: "CRITICAL",
      damageMultiplier: 0.5,
      penaltyPct: -50,
      badgeLabel: `🚨 공급 ${clamped} (피해 -50%)`,
    };
  }
  if (clamped < 80) {
    return {
      supplyPoints: clamped,
      tier: "LOW",
      damageMultiplier: 0.75,
      penaltyPct: -25,
      badgeLabel: `⚠️ 공급 ${clamped} (피해 -25%)`,
    };
  }
  return {
    supplyPoints: clamped,
    tier: "FULL",
    damageMultiplier: 1.0,
    penaltyPct: 0,
    badgeLabel: `공급 ${clamped} (정상)`,
  };
}

export function estimateArrivalSupply(params: {
  readonly distanceFromSupplyOrigin: number | null | undefined;
  readonly hasForwardDepot?: boolean;
}): number {
  const { distanceFromSupplyOrigin, hasForwardDepot = false } = params;
  if (distanceFromSupplyOrigin == null || !Number.isFinite(distanceFromSupplyOrigin)) {
    return OFFICIAL_SUPPLY_MAX;
  }
  const safeRadius = hasForwardDepot ? OFFICIAL_KEYPOINT_SUPPLY_RADIUS : OFFICIAL_HOME_SUPPLY_RADIUS;
  const extraTiles = Math.max(0, Math.round(distanceFromSupplyOrigin) - safeRadius);
  if (extraTiles <= 0) return OFFICIAL_SUPPLY_MAX;
  return Math.max(10, OFFICIAL_SUPPLY_MAX - extraTiles * 4);
}

export interface LowTroopsPenalty {
  readonly ratioPct: number;
  readonly isPenalized: boolean;
  readonly damageMultiplier: number;
  readonly penaltyPct: number;
  readonly badgeLabel: string;
}

export function evaluateLowTroopsPenalty(
  currentTroops: number,
  maxTroops: number
): LowTroopsPenalty {
  const safeMax = Math.max(1, maxTroops);
  const ratioPct = Math.max(0, Math.min(100, Math.round((Math.max(0, currentTroops) / safeMax) * 100)));
  if (ratioPct < 50) {
    return {
      ratioPct,
      isPenalized: true,
      damageMultiplier: 0.8,
      penaltyPct: -20,
      badgeLabel: `⚠️ 병력 ${ratioPct}% (피해 -20%)`,
    };
  }
  return {
    ratioPct,
    isPenalized: false,
    damageMultiplier: 1.0,
    penaltyPct: 0,
    badgeLabel: `병력 ${ratioPct}%`,
  };
}

export interface SquadSynergyBonus {
  readonly factionStatBonusPct: number;
  readonly troopDamageDealtBonusPct: number;
  readonly troopDamageTakenReductionPct: number;
  readonly summaryLabel: string;
}

export function evaluateSquadFactionAndTroopBonus(params: {
  readonly sameFactionCount: number;
  readonly troopType: TroopType;
  readonly sameTroopCount: number;
}): SquadSynergyBonus {
  const { sameFactionCount, troopType, sameTroopCount } = params;
  const factionStatBonusPct = sameFactionCount >= 3 ? 10 : sameFactionCount === 2 ? 5 : 0;

  let troopDamageDealtBonusPct = 0;
  let troopDamageTakenReductionPct = 0;
  if (sameTroopCount >= 2) {
    const isFull = sameTroopCount >= 3;
    switch (troopType) {
      case "SHIELD":
        troopDamageTakenReductionPct = isFull ? 5 : 3.5;
        break;
      case "SPEAR":
        troopDamageDealtBonusPct = isFull ? 3 : 2.1;
        troopDamageTakenReductionPct = isFull ? 2 : 1.4;
        break;
      case "ARCHER":
        troopDamageDealtBonusPct = isFull ? 5 : 3.5;
        break;
      case "CAVALRY":
        troopDamageDealtBonusPct = isFull ? 2 : 1.4;
        troopDamageTakenReductionPct = isFull ? 3 : 2.1;
        break;
      default:
        break;
    }
  }

  const parts: string[] = [];
  if (factionStatBonusPct > 0) parts.push(`진영 +${factionStatBonusPct}%`);
  if (troopDamageDealtBonusPct > 0) parts.push(`공격 +${troopDamageDealtBonusPct}%`);
  if (troopDamageTakenReductionPct > 0) parts.push(`피감 -${troopDamageTakenReductionPct}%`);

  return {
    factionStatBonusPct,
    troopDamageDealtBonusPct,
    troopDamageTakenReductionPct,
    summaryLabel: parts.length > 0 ? parts.join(" · ") : "시너지 없음",
  };
}

export interface LandDevelopmentPlan {
  readonly canDevelop: boolean;
  readonly reason: string | null;
  readonly sourceLevel: number;
  readonly targetLevel: 7 | 8 | null;
  readonly defenderLevel: 7 | 8 | null;
  readonly defenderPower: number;
  readonly durationSeconds: number;
  readonly currentCount: number;
  readonly maxLimit: number;
}

export function resolveLandDevelopmentPlan(params: {
  readonly resourceLevel: number;
  readonly isInnerCity?: boolean;
  readonly currentDevelopedCount: number;
  readonly isLogisticsProfession?: boolean;
}): LandDevelopmentPlan {
  const {
    resourceLevel,
    isInnerCity = false,
    currentDevelopedCount,
    isLogisticsProfession = false,
  } = params;
  const maxLimit =
    BASE_DEVELOPED_LAND_LIMIT + (isLogisticsProfession ? LOGISTICS_DEVELOPED_LAND_BONUS : 0);

  if (isInnerCity) {
    return {
      canDevelop: false,
      reason: "내성 개간지는 토지 개발을 할 수 없습니다.",
      sourceLevel: resourceLevel,
      targetLevel: null,
      defenderLevel: null,
      defenderPower: 0,
      durationSeconds: 300,
      currentCount: currentDevelopedCount,
      maxLimit,
    };
  }

  if (resourceLevel < 2 || resourceLevel > 5) {
    return {
      canDevelop: false,
      reason: "성 밖 Lv.2~5 점령 자원지만 개발할 수 있습니다.",
      sourceLevel: resourceLevel,
      targetLevel: null,
      defenderLevel: null,
      defenderPower: 0,
      durationSeconds: 300,
      currentCount: currentDevelopedCount,
      maxLimit,
    };
  }

  const targetLevel: 7 | 8 = resourceLevel <= 3 ? 7 : 8;
  const defenderPower = targetLevel === 7 ? 3800 : 6200;

  if (currentDevelopedCount >= maxLimit) {
    return {
      canDevelop: false,
      reason: `토지 개발 한도(${currentDevelopedCount}/${maxLimit})에 도달했습니다.`,
      sourceLevel: resourceLevel,
      targetLevel,
      defenderLevel: targetLevel,
      defenderPower,
      durationSeconds: 300,
      currentCount: currentDevelopedCount,
      maxLimit,
    };
  }

  return {
    canDevelop: true,
    reason: null,
    sourceLevel: resourceLevel,
    targetLevel,
    defenderLevel: targetLevel,
    defenderPower,
    durationSeconds: 300,
    currentCount: currentDevelopedCount,
    maxLimit,
  };
}

export interface LandDevelopmentBattleResult {
  readonly won: boolean;
  readonly targetLevel: 7 | 8;
  readonly attackerLoss: number;
  readonly battleReport: BattleReportEntity;
}

export function resolveLandDevelopmentBattle(params: {
  readonly q: number;
  readonly r: number;
  readonly plan: LandDevelopmentPlan;
  readonly myPlayerId: string;
  readonly myPlayerName: string;
  readonly squadName: string;
  readonly squadTroops: number;
  readonly squadMaxTroops: number;
  readonly squadTroopType: TroopType;
  readonly supplyPoints?: number;
  readonly nowMs: number;
}): LandDevelopmentBattleResult {
  const {
    q,
    r,
    plan,
    myPlayerId,
    myPlayerName,
    squadName,
    squadTroops,
    squadMaxTroops,
    squadTroopType,
    supplyPoints = 100,
    nowMs,
  } = params;

  const targetLevel: 7 | 8 = plan.targetLevel ?? 7;
  const supplyEval = evaluateOfficialSupplyPenalty(supplyPoints);
  const troopEval = evaluateLowTroopsPenalty(squadTroops, squadMaxTroops);
  const offenseMult = Number((supplyEval.damageMultiplier * troopEval.damageMultiplier).toFixed(2));

  const v3Sim = simulateBattleWithV3({
    seed: Math.abs((nowMs + q * 97 + r * 31 + targetLevel * 13) % 1_000_000),
    attacker: {
      name: `${myPlayerName} · ${squadName}`,
      troopType: squadTroopType,
      troops: Math.max(100, squadTroops),
      generals: [],
      formation: "BALANCED",
      morale: supplyEval.supplyPoints,
      externalOffenseMult: offenseMult,
    },
    defender: {
      name: `토지 개발 수비군 Lv.${targetLevel}`,
      troopType: targetLevel === 7 ? "SPEAR" : "SHIELD",
      troops: Math.max(500, plan.defenderPower),
      generals: [],
      formation: "BALANCED",
      morale: 100,
    },
    isCitySiege: false,
  });

  const won = v3Sim.outcome === "VICTORY";
  const attackerLoss = Math.min(squadTroops, Math.max(50, v3Sim.attackerLosses));
  const penaltyNote =
    offenseMult < 1
      ? ` · 보정 ×${offenseMult} (${[supplyEval.penaltyPct < 0 ? supplyEval.badgeLabel : "", troopEval.isPenalized ? troopEval.badgeLabel : ""].filter(Boolean).join(", ")})`
      : "";

  const battleReport: BattleReportEntity = {
    id: `dev-report-${nowMs}-${q}-${r}`,
    attackerPlayerId: myPlayerId,
    defenderPlayerId: "npc-land-dev-garrison",
    targetQ: q,
    targetR: r,
    cityId: null,
    outcome: won ? "VICTORY" : "DEFEAT",
    attackerLosses: attackerLoss,
    defenderLosses: v3Sim.defenderLosses,
    siegeDamage: 0,
    rounds: v3Sim.rounds,
    summary: won
      ? `[토지 개발 · v3] (${q},${r}) Lv.${plan.sourceLevel} → Lv.${targetLevel} 수비군 격파 성공! (손실 ${attackerLoss.toLocaleString()}명${penaltyNote})`
      : `[토지 개발 · v3] (${q},${r}) Lv.${targetLevel} 수비군 격파 실패 (손실 ${attackerLoss.toLocaleString()}명${penaltyNote})`,
    telemetry: v3Sim.telemetry,
    createdAt: new Date(nowMs).toISOString(),
  };

  return {
    won,
    targetLevel,
    attackerLoss,
    battleReport,
  };
}

/**
 * 《삼국지: 천하결전》 공식 8대 진형 (인게임 3×2 격자 배치 · 피격률 · 전열/후열 버프 SSOT)
 * 공통 규칙: 전열의 병력 감소 시 피격률이 감소합니다.
 */
export type OfficialFormationId =
  | "LINE"
  | "WINNOW"
  | "GOOSE"
  | "SQUARE"
  | "AWL"
  | "FISH_SCALE"
  | "HOOK"
  | "CRESCENT";

export interface FormationSlotSpec {
  readonly row: "FRONT" | "BACK";
  readonly col: 0 | 1 | 2;
  readonly hitRatePct: number;
}

export interface OfficialFormationSpec {
  readonly id: OfficialFormationId;
  readonly name: string;
  readonly frontCount: number;
  readonly backCount: number;
  readonly slots: ReadonlyArray<FormationSlotSpec>;
  readonly frontDamageTakenReductionPct: number;
  readonly frontDamageDealtBonusPct: number;
  readonly frontCommandBonus: number;
  readonly frontDodgeBonusPct: number;
  readonly backDamageDealtBonusPct: number;
  readonly backDamageTakenReductionPct: number;
  readonly backComboRateBonusPct: number;
  readonly backCritAndStrategyBonusPct: number;
  readonly description: string;
}

export const OFFICIAL_FORMATIONS_8: ReadonlyArray<OfficialFormationSpec> = [
  {
    id: "LINE",
    name: "일자진",
    frontCount: 3,
    backCount: 0,
    slots: [
      { row: "FRONT", col: 0, hitRatePct: 33 },
      { row: "FRONT", col: 1, hitRatePct: 34 },
      { row: "FRONT", col: 2, hitRatePct: 33 },
    ],
    frontDamageTakenReductionPct: 8,
    frontDamageDealtBonusPct: 0,
    frontCommandBonus: 0,
    frontDodgeBonusPct: 0,
    backDamageDealtBonusPct: 0,
    backDamageTakenReductionPct: 0,
    backComboRateBonusPct: 0,
    backCritAndStrategyBonusPct: 0,
    description: "전열이 받는 피해 8% 감소",
  },
  {
    id: "WINNOW",
    name: "기형진",
    frontCount: 1,
    backCount: 2,
    slots: [
      { row: "FRONT", col: 1, hitRatePct: 60 },
      { row: "BACK", col: 1, hitRatePct: 20 },
      { row: "BACK", col: 2, hitRatePct: 20 },
    ],
    frontDamageTakenReductionPct: 6,
    frontDamageDealtBonusPct: 0,
    frontCommandBonus: 0,
    frontDodgeBonusPct: 0,
    backDamageDealtBonusPct: 12,
    backDamageTakenReductionPct: 0,
    backComboRateBonusPct: 0,
    backCritAndStrategyBonusPct: 0,
    description: "전열이 받는 피해 6% 감소 · 후열이 주는 피해 12% 증가",
  },
  {
    id: "GOOSE",
    name: "안형진",
    frontCount: 2,
    backCount: 1,
    slots: [
      { row: "FRONT", col: 1, hitRatePct: 40 },
      { row: "FRONT", col: 2, hitRatePct: 40 },
      { row: "BACK", col: 0, hitRatePct: 20 },
    ],
    frontDamageTakenReductionPct: 0,
    frontDamageDealtBonusPct: 0,
    frontCommandBonus: 20,
    frontDodgeBonusPct: 0,
    backDamageDealtBonusPct: 15,
    backDamageTakenReductionPct: 0,
    backComboRateBonusPct: 0,
    backCritAndStrategyBonusPct: 0,
    description: "전열 통솔 20포인트 증가 · 후열이 주는 피해 15% 증가",
  },
  {
    id: "SQUARE",
    name: "방원진",
    frontCount: 2,
    backCount: 1,
    slots: [
      { row: "FRONT", col: 0, hitRatePct: 40 },
      { row: "FRONT", col: 1, hitRatePct: 40 },
      { row: "BACK", col: 2, hitRatePct: 20 },
    ],
    frontDamageTakenReductionPct: 5,
    frontDamageDealtBonusPct: 0,
    frontCommandBonus: 0,
    frontDodgeBonusPct: 0,
    backDamageDealtBonusPct: 0,
    backDamageTakenReductionPct: 0,
    backComboRateBonusPct: 40,
    backCritAndStrategyBonusPct: 0,
    description: "전열이 받는 피해 5% 감소 · 후열의 연타율 40% 증가",
  },
  {
    id: "AWL",
    name: "추행진",
    frontCount: 1,
    backCount: 2,
    slots: [
      { row: "FRONT", col: 1, hitRatePct: 60 },
      { row: "BACK", col: 0, hitRatePct: 20 },
      { row: "BACK", col: 2, hitRatePct: 20 },
    ],
    frontDamageTakenReductionPct: 0,
    frontDamageDealtBonusPct: 16,
    frontCommandBonus: 0,
    frontDodgeBonusPct: 0,
    backDamageDealtBonusPct: 0,
    backDamageTakenReductionPct: 5,
    backComboRateBonusPct: 0,
    backCritAndStrategyBonusPct: 0,
    description: "전열이 주는 피해 16% 증가 · 후열이 받는 피해 5% 감소",
  },
  {
    id: "FISH_SCALE",
    name: "어린진",
    frontCount: 1,
    backCount: 2,
    slots: [
      { row: "FRONT", col: 0, hitRatePct: 60 },
      { row: "BACK", col: 1, hitRatePct: 20 },
      { row: "BACK", col: 2, hitRatePct: 20 },
    ],
    frontDamageTakenReductionPct: 0,
    frontDamageDealtBonusPct: 0,
    frontCommandBonus: 0,
    frontDodgeBonusPct: 12,
    backDamageDealtBonusPct: 0,
    backDamageTakenReductionPct: 0,
    backComboRateBonusPct: 0,
    backCritAndStrategyBonusPct: 8,
    description: "전열 피신 12% 증가 · 후열 회심과 묘격 확률 8% 증가",
  },
  {
    id: "HOOK",
    name: "구행진",
    frontCount: 1,
    backCount: 2,
    slots: [
      { row: "FRONT", col: 2, hitRatePct: 60 },
      { row: "BACK", col: 0, hitRatePct: 20 },
      { row: "BACK", col: 1, hitRatePct: 20 },
    ],
    frontDamageTakenReductionPct: 8,
    frontDamageDealtBonusPct: 0,
    frontCommandBonus: 0,
    frontDodgeBonusPct: 0,
    backDamageDealtBonusPct: 0,
    backDamageTakenReductionPct: 0,
    backComboRateBonusPct: 25,
    backCritAndStrategyBonusPct: 0,
    description: "전열이 받는 피해 8% 감소 · 후열의 연타율 25% 증가",
  },
  {
    id: "CRESCENT",
    name: "언월진",
    frontCount: 2,
    backCount: 1,
    slots: [
      { row: "FRONT", col: 0, hitRatePct: 40 },
      { row: "FRONT", col: 2, hitRatePct: 40 },
      { row: "BACK", col: 1, hitRatePct: 20 },
    ],
    frontDamageTakenReductionPct: 0,
    frontDamageDealtBonusPct: 14,
    frontCommandBonus: 0,
    frontDodgeBonusPct: 0,
    backDamageDealtBonusPct: 0,
    backDamageTakenReductionPct: 5,
    backComboRateBonusPct: 0,
    backCritAndStrategyBonusPct: 0,
    description: "전열이 주는 피해 14% 증가 · 후열이 받는 피해 5% 감소",
  },
];

export function resolveOfficialFormation(id: OfficialFormationId): OfficialFormationSpec {
  return OFFICIAL_FORMATIONS_8.find((f) => f.id === id) ?? OFFICIAL_FORMATIONS_8[0];
}
