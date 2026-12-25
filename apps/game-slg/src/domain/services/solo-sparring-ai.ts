/**
 * 0원(API 비용 ZERO) 순수 룰 기반 실전형 AI 라이벌 & 솔로 모의전 엔진
 * - LLM API 호출 0회, 서버 추가 과금 0원
 * - 결정론적 FSM/상성 룰로 영토 확장·적군 침공·요격·방어전을 실시간 시뮬레이션
 */

import type { BattleReportEntity, BattleRoundLog } from "@/domain/entities/game-models";
import { TROOP_LABELS, type TroopType } from "@/domain/value-objects/troop-type";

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

export interface SoloAiRaidCandidate {
  readonly q: number;
  readonly r: number;
  readonly label: string;
  readonly structureId?: string;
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
 * 적군 AI 침공 목표·출발지 분산 선택 (매번 같은 좌표만 공격하지 않도록 최근/진행 중 타겟 제외 + 다방위 로테이션)
 */
export function pickNextAiRaidTargetAndOrigin(params: {
  readonly homeQ: number;
  readonly homeR: number;
  readonly ownedKeypoints: ReadonlyArray<{ readonly id: string; readonly name: string; readonly q: number; readonly r: number }>;
  readonly ownedTiles: ReadonlyArray<{ readonly q: number; readonly r: number; readonly label?: string }>;
  readonly enemyCoords: ReadonlyArray<{ readonly q: number; readonly r: number }>;
  readonly activeTargetKeys: ReadonlySet<string>;
  readonly recentTargetKeys: ReadonlyArray<string>;
  readonly raidSeq: number;
  readonly mapSize?: number;
}): {
  readonly target: SoloAiRaidCandidate;
  readonly origin: { readonly q: number; readonly r: number };
} {
  const {
    homeQ,
    homeR,
    ownedKeypoints,
    ownedTiles,
    enemyCoords,
    activeTargetKeys,
    recentTargetKeys,
    raidSeq,
    mapSize = 120,
  } = params;
  const maxIdx = Math.max(1, mapSize - 1);
  const clamp = (v: number) => Math.max(0, Math.min(maxIdx, v));

  // 1) 후보군 수집 (요충지 + 내 전선 영토 + 주성 외곽 8방위 보강)
  const pool: SoloAiRaidCandidate[] = [];
  const seen = new Set<string>();
  const pushUnique = (cand: SoloAiRaidCandidate) => {
    const key = `${cand.q},${cand.r}`;
    if (seen.has(key)) return;
    seen.add(key);
    pool.push(cand);
  };

  for (const kp of ownedKeypoints) {
    pushUnique({ q: kp.q, r: kp.r, label: kp.name, structureId: kp.id });
  }
  for (const tile of ownedTiles) {
    if (tile.q === homeQ && tile.r === homeR) continue;
    pushUnique({ q: tile.q, r: tile.r, label: tile.label ?? "내 전선 영토" });
  }

  // 보유 영토가 적을 때도 동·서·남·북 다방위로 분산 공격되도록 주성 외곽 방위 추가
  const perimeterDirs: ReadonlyArray<{ readonly dq: number; readonly dr: number; readonly label: string }> = [
    { dq: 2, dr: 0, label: "주성 동측 외곽" },
    { dq: 0, dr: 2, label: "주성 남측 외곽" },
    { dq: -2, dr: 0, label: "주성 서측 외곽" },
    { dq: 0, dr: -2, label: "주성 북측 외곽" },
    { dq: 2, dr: -2, label: "주성 동북 방면" },
    { dq: -2, dr: 2, label: "주성 서남 방면" },
  ];
  if (pool.length < 4) {
    for (const dir of perimeterDirs) {
      pushUnique({
        q: clamp(homeQ + dir.dq),
        r: clamp(homeR + dir.dr),
        label: dir.label,
      });
    }
  }

  // 2) 현재 침공 중이거나 직전 최근 3회 공격한 좌표는 우선 제외
  const recentSet = new Set<string>(recentTargetKeys.slice(0, 3));
  const freshCandidates = pool.filter((c) => {
    const k = `${c.q},${c.r}`;
    return !activeTargetKeys.has(k) && !recentSet.has(k);
  });
  const nonActiveCandidates = pool.filter((c) => !activeTargetKeys.has(`${c.q},${c.r}`));
  const effectivePool =
    freshCandidates.length > 0
      ? freshCandidates
      : nonActiveCandidates.length > 0
        ? nonActiveCandidates
        : pool;

  const idx = Math.abs(raidSeq) % effectivePool.length;
  const target = effectivePool[idx] ?? {
    q: clamp(homeQ + 1),
    r: homeR,
    label: "주성 외곽",
  };

  // 3) 적군 출발지도 매번 같은 한 곳이 아니라 raidSeq 기반으로 분산 선택
  let origin: { readonly q: number; readonly r: number };
  if (enemyCoords.length > 0) {
    const originIdx = Math.abs(raidSeq * 2 + 1) % enemyCoords.length;
    origin = enemyCoords[originIdx]!;
  } else {
    const spawnOffsets: ReadonlyArray<readonly [number, number]> = [
      [6, -2],
      [5, 4],
      [-6, -2],
      [-5, 5],
      [2, -6],
      [-2, 6],
    ];
    const [oq, or] = spawnOffsets[Math.abs(raidSeq) % spawnOffsets.length]!;
    origin = { q: clamp(homeQ + oq), r: clamp(homeR + or) };
  }

  return { target, origin };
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

/**
 * 솔로 AI 피습/방어 전투 결과를 전보(BattleReportEntity)로 변환
 * - 하단 독 📜 전보 패널과 재접속 요약에 즉시 기록되도록 3회합 로그 + 텔레메트리 완비
 */
export function buildSoloRaidBattleReport(params: {
  readonly raid: SoloAiRaidMarch;
  readonly outcome: SoloAiBattleOutcome;
  readonly myPlayerId: string;
  readonly myPlayerName: string;
  readonly defenderSquadName: string;
  readonly defenderTroopsBefore: number;
  readonly defenderTroopType: TroopType;
  readonly isInterceptAmbush: boolean;
  readonly nowMs: number;
}): BattleReportEntity {
  const {
    raid,
    outcome,
    myPlayerId,
    myPlayerName,
    defenderSquadName,
    defenderTroopsBefore,
    defenderTroopType,
    isInterceptAmbush,
    nowMs,
  } = params;

  const defenderRemaining = Math.max(0, defenderTroopsBefore - outcome.defenderLoss);
  const attackerRemaining = Math.max(0, raid.troopsCount - outcome.attackerLoss);

  const atkDmg1 = Math.max(20, Math.round(outcome.defenderLoss * 0.45));
  const defDmg1 = Math.max(20, Math.round(outcome.attackerLoss * 0.4));
  const atkDmg2 = Math.max(20, outcome.defenderLoss - atkDmg1);
  const defDmg2 = Math.max(20, outcome.attackerLoss - defDmg1);

  const atkAfterR1 = Math.max(attackerRemaining, raid.troopsCount - defDmg1);
  const defAfterR1 = Math.max(defenderRemaining, defenderTroopsBefore - atkDmg1);

  const rounds: BattleRoundLog[] = [
    {
      round: 1,
      actor: "ATTACKER",
      generalName: `${raid.factionName} ${raid.commanderName}`,
      targetName: defenderSquadName,
      skillTriggered: isInterceptAmbush ? "행군 선봉 강행" : "전선 기습 돌격",
      damage: atkDmg1,
      healed: 0,
      attackerTroopsAfter: raid.troopsCount,
      defenderTroopsAfter: defAfterR1,
      note: `${raid.targetLabel} (${raid.targetQ},${raid.targetR}) 방면으로 ${TROOP_LABELS[raid.troopType]} 부대 기습!`,
    },
    {
      round: 2,
      actor: "DEFENDER",
      generalName: defenderSquadName,
      targetName: `${raid.commanderName} 선봉대`,
      skillTriggered: isInterceptAmbush ? "중도 요격 매복" : "수비 진형 반격",
      damage: defDmg1,
      healed: 0,
      attackerTroopsAfter: atkAfterR1,
      defenderTroopsAfter: defAfterR1,
      note: `${TROOP_LABELS[defenderTroopType]} 반격 (${outcome.counterNote})`,
    },
    {
      round: 3,
      actor: outcome.defenderWon ? "DEFENDER" : "ATTACKER",
      generalName: outcome.defenderWon ? defenderSquadName : `${raid.factionName} ${raid.commanderName}`,
      targetName: outcome.defenderWon ? `${raid.commanderName} 선봉대` : defenderSquadName,
      skillTriggered: outcome.defenderWon ? "전선 격퇴 추격" : "방어선 돌파 점령",
      damage: outcome.defenderWon ? defDmg2 : atkDmg2,
      healed: 0,
      attackerTroopsAfter: attackerRemaining,
      defenderTroopsAfter: defenderRemaining,
      note: outcome.defenderWon
        ? `${raid.targetLabel} 방어 성공! 적군 ${raid.commanderName} 부대를 격퇴했습니다.`
        : `${raid.targetLabel} 피습 함락! 적군 ${raid.commanderName} 부대가 전선을 돌파했습니다.`,
    },
  ];

  const modeTag = isInterceptAmbush ? "[요격전]" : "[영토 피습]";
  return {
    id: `solo-report-${nowMs}-${raid.id}`,
    attackerPlayerId: raid.rivalId,
    defenderPlayerId: myPlayerId,
    targetQ: raid.targetQ,
    targetR: raid.targetR,
    cityId: null,
    outcome: outcome.defenderWon ? "VICTORY" : "DEFEAT",
    attackerLosses: outcome.attackerLoss,
    defenderLosses: outcome.defenderLoss,
    siegeDamage: outcome.defenderWon ? 0 : 120,
    rounds,
    summary: `${modeTag} ${raid.targetLabel} (${raid.targetQ},${raid.targetR}) · ${raid.factionName} ${raid.commanderName}전 — ${outcome.summary}`,
    telemetry: {
      totalRounds: rounds.length,
      meritEarned: outcome.defenderWon ? 320 : 90,
      attacker: {
        name: `${raid.factionName} ${raid.commanderName}`,
        allianceTag: "적군 AI",
        formationCode: "SOLO_RAID",
        formationName: `${TROOP_LABELS[raid.troopType]} 침공진`,
        morale: 100,
        initialTroops: raid.troopsCount,
        remainingTroops: attackerRemaining,
        losses: outcome.attackerLoss,
        synergyNames: [raid.factionName],
      },
      defender: {
        name: `${myPlayerName} · ${defenderSquadName}`,
        allianceTag: "아군 방어",
        formationCode: isInterceptAmbush ? "AMBUSH" : "GARRISON",
        formationName: isInterceptAmbush
          ? `${TROOP_LABELS[defenderTroopType]} 요격진`
          : `${TROOP_LABELS[defenderTroopType]} 수비진`,
        morale: 100,
        initialTroops: defenderTroopsBefore,
        remainingTroops: defenderRemaining,
        losses: outcome.defenderLoss,
        synergyNames: outcome.counterNote ? outcome.counterNote.split(" · ") : [],
      },
      units: [],
      turns: [],
    },
    createdAt: new Date(nowMs).toISOString(),
  };
}
