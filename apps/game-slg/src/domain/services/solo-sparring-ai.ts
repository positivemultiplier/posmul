/**
 * 0원(API 비용 ZERO) 순수 룰 기반 실전형 AI 라이벌 & 솔로 모의전 엔진
 * - LLM API 호출 0회, 서버 추가 과금 0원
 * - 결정론적 FSM/상성 룰로 영토 확장·적군 침공·요격·방어전을 실시간 시뮬레이션
 */

import type { TroopType } from "@/domain/value-objects/troop-type";

export interface AiRivalProfile {
  readonly id: string;
  readonly factionName: string;
  readonly commanderName: string;
  readonly troopType: TroopType;
  readonly baseTroops: number;
}

export const AI_RIVAL_PROFILES: ReadonlyArray<AiRivalProfile> = [
  {
    id: "ai-rival-cao",
    factionName: "조조 선봉군",
    commanderName: "하후돈",
    troopType: "CAVALRY",
    baseTroops: 2400,
  },
  {
    id: "ai-rival-dong",
    factionName: "동탁 서량군",
    commanderName: "화웅",
    troopType: "SPEAR",
    baseTroops: 2200,
  },
  {
    id: "ai-rival-yuan",
    factionName: "하북 원소군",
    commanderName: "안량",
    troopType: "ARCHER",
    baseTroops: 2100,
  },
];

export interface SoloAiRaidMarch {
  readonly id: string;
  readonly rivalId: string;
  readonly factionName: string;
  readonly commanderName: string;
  readonly troopType: TroopType;
  readonly troopsCount: number;
  readonly originQ: number;
  readonly originR: number;
  readonly targetQ: number;
  readonly targetR: number;
  readonly targetLabel: string;
  readonly targetStructureId?: string;
  readonly startedAtMs: number;
  readonly arrivesAtMs: number;
  readonly resolved: boolean;
}

export interface SoloAiBattleOutcome {
  readonly defenderWon: boolean;
  readonly defenderLoss: number;
  readonly attackerLoss: number;
  readonly counterNote: string;
  readonly heatGain: number;
  readonly summary: string;
}

/**
 * 병종 상성 배율 (창 > 기 > 궁 > 방 > 창, 공성 보정)
 */
export function getSoloTroopCounterMultiplier(
  attacker: TroopType,
  defender: TroopType
): { readonly mult: number; readonly label: string } {
  if (
    (attacker === "SPEAR" && defender === "CAVALRY") ||
    (attacker === "CAVALRY" && defender === "ARCHER") ||
    (attacker === "ARCHER" && defender === "SHIELD") ||
    (attacker === "SHIELD" && defender === "SPEAR")
  ) {
    return { mult: 1.22, label: "상성 유리(+22%)" };
  }
  if (
    (defender === "SPEAR" && attacker === "CAVALRY") ||
    (defender === "CAVALRY" && attacker === "ARCHER") ||
    (defender === "ARCHER" && attacker === "SHIELD") ||
    (defender === "SHIELD" && attacker === "SPEAR")
  ) {
    return { mult: 0.82, label: "상성 불리(-18%)" };
  }
  return { mult: 1.0, label: "상성 대등" };
}

/**
 * 플레이어 주성 주변(3~8칸 거리)에 적군 AI 영토를 결정론적으로 확장할 다음 타일 선택
 */
export function pickNextAiExpansionTiles(params: {
  readonly homeQ: number;
  readonly homeR: number;
  readonly existingEnemyKeys: ReadonlySet<string>;
  readonly playerOwnedKeys: ReadonlySet<string>;
  readonly count: number;
  readonly mapSize?: number;
}): ReadonlyArray<{ readonly q: number; readonly r: number }> {
  const { homeQ, homeR, existingEnemyKeys, playerOwnedKeys, count, mapSize = 120 } = params;
  const maxIdx = Math.max(1, mapSize - 1);
  const clamp = (v: number) => Math.max(0, Math.min(maxIdx, v));

  // 주성 동북쪽·동쪽·남동쪽 전선을 따라 자연스럽게 이어지는 후보 링
  const ringOffsets: ReadonlyArray<readonly [number, number]> = [
    [5, -2], [5, -1], [5, 0], [4, -2], [6, -1], [6, 0],
    [4, 2], [5, 1], [5, 2], [4, 3], [6, 1], [6, 2],
    [-4, -3], [-5, -2], [-5, -1], [-4, -2], [-6, -2], [-6, -1],
    [3, -4], [4, -3], [4, -4], [2, -5], [3, -5], [5, -3],
    [-3, 5], [-4, 4], [-4, 5], [-2, 5], [-5, 4], [-5, 5],
  ];

  const picked: Array<{ readonly q: number; readonly r: number }> = [];
  const used = new Set<string>(existingEnemyKeys);

  for (const [dq, dr] of ringOffsets) {
    if (picked.length >= count) break;
    const q = clamp(homeQ + dq);
    const r = clamp(homeR + dr);
    const key = `${q},${r}`;
    if (used.has(key) || playerOwnedKeys.has(key)) continue;
    // 주성 2x2 직접 겹침 방지
    if (Math.abs(q - homeQ) <= 2 && Math.abs(r - homeR) <= 2) continue;
    used.add(key);
    picked.push({ q, r });
  }

  return picked;
}

/**
 * 모의전 적군 침공 행군 생성 (배속에 따라 도착 시간 단축)
 */
export function createAiRaidMarch(params: {
  readonly rivalIndex: number;
  readonly originQ: number;
  readonly originR: number;
  readonly targetQ: number;
  readonly targetR: number;
  readonly targetLabel: string;
  readonly targetStructureId?: string;
  readonly nowMs: number;
  readonly speedMultiplier: 1 | 3 | 5;
}): SoloAiRaidMarch {
  const rival = AI_RIVAL_PROFILES[Math.abs(params.rivalIndex) % AI_RIVAL_PROFILES.length]!;
  const baseDurationMs = 15_000;
  const durationMs = Math.max(3_000, Math.round(baseDurationMs / params.speedMultiplier));
  return {
    id: `solo-raid-${params.nowMs}-${params.rivalIndex}`,
    rivalId: rival.id,
    factionName: rival.factionName,
    commanderName: rival.commanderName,
    troopType: rival.troopType,
    troopsCount: rival.baseTroops,
    originQ: params.originQ,
    originR: params.originR,
    targetQ: params.targetQ,
    targetR: params.targetR,
    targetLabel: params.targetLabel,
    targetStructureId: params.targetStructureId,
    startedAtMs: params.nowMs,
    arrivesAtMs: params.nowMs + durationMs,
    resolved: false,
  };
}

/**
 * 적군 침공 도착 또는 플레이어 중도 요격 시 전투 판정 (0원 순수 도메인 계산)
 */
export function resolveAiRaidBattle(params: {
  readonly defenderTroops: number;
  readonly defenderTroopType: TroopType;
  readonly attackerTroops: number;
  readonly attackerTroopType: TroopType;
  readonly inSupplyRange: boolean;
  readonly isKeypoint: boolean;
  readonly isInterceptAmbush?: boolean;
}): SoloAiBattleOutcome {
  const {
    defenderTroops,
    defenderTroopType,
    attackerTroops,
    attackerTroopType,
    inSupplyRange,
    isKeypoint,
    isInterceptAmbush = false,
  } = params;

  const counter = getSoloTroopCounterMultiplier(defenderTroopType, attackerTroopType);
  const supplyBonus = inSupplyRange ? 1.15 : 1.0;
  const keypointBonus = isKeypoint ? 1.12 : 1.0;
  const ambushBonus = isInterceptAmbush ? 1.12 : 1.0;

  const effectiveDefender = Math.max(100, defenderTroops) * counter.mult * supplyBonus * keypointBonus * ambushBonus;
  const effectiveAttacker = Math.max(100, attackerTroops);
  const defenderWon = effectiveDefender >= effectiveAttacker;

  const ratio = defenderWon
    ? effectiveAttacker / Math.max(1, effectiveDefender)
    : effectiveDefender / Math.max(1, effectiveAttacker);

  const defenderLoss = defenderWon
    ? Math.max(60, Math.round(defenderTroops * Math.min(0.42, ratio * 0.38)))
    : Math.max(180, Math.round(defenderTroops * Math.min(0.72, 0.45 + ratio * 0.25)));

  const attackerLoss = defenderWon
    ? Math.round(attackerTroops * 0.85)
    : Math.max(120, Math.round(attackerTroops * Math.min(0.55, ratio * 0.48)));

  const heatGain = defenderWon ? 800_000 : 400_000;
  const bonusTags = [
    counter.label,
    inSupplyRange ? "보급권+15%" : null,
    isKeypoint ? "요충지+12%" : null,
    isInterceptAmbush ? "요격매복+12%" : null,
  ].filter(Boolean);

  const summary = defenderWon
    ? `방어 대승 (${bonusTags.join(" · ")}) · 아군 손실 -${defenderLoss.toLocaleString()} · 적군 격파 -${attackerLoss.toLocaleString()}`
    : `방어 실패 (${bonusTags.join(" · ")}) · 아군 손실 -${defenderLoss.toLocaleString()} · 적군 점령 허용`;

  return {
    defenderWon,
    defenderLoss,
    attackerLoss,
    counterNote: bonusTags.join(" · "),
    heatGain,
    summary,
  };
}
