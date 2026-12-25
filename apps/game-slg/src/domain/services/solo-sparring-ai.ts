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
  readonly title: string;
  readonly troopType: TroopType;
  readonly baseTroops: number;
  readonly spawnOffsetQ: number;
  readonly spawnOffsetR: number;
}

export const AI_RIVAL_PROFILES: ReadonlyArray<AiRivalProfile> = [
  {
    id: "ai-dong-lubu",
    factionName: "동탁 진영",
    commanderName: "여포",
    title: "비장군",
    troopType: "CAVALRY",
    baseTroops: 2200,
    spawnOffsetQ: 7,
    spawnOffsetR: -5,
  },
  {
    id: "ai-dong-huaxiong",
    factionName: "동탁 진영",
    commanderName: "화웅",
    title: "서량 선봉",
    troopType: "SPEAR",
    baseTroops: 2000,
    spawnOffsetQ: 7,
    spawnOffsetR: 4,
  },
  {
    id: "ai-dong-lijue",
    factionName: "동탁 진영",
    commanderName: "이각",
    title: "서량 철기",
    troopType: "CAVALRY",
    baseTroops: 1900,
    spawnOffsetQ: -7,
    spawnOffsetR: -4,
  },
  {
    id: "ai-dong-guosi",
    factionName: "동탁 진영",
    commanderName: "곽사",
    title: "서량 약탈대",
    troopType: "ARCHER",
    baseTroops: 1850,
    spawnOffsetQ: -7,
    spawnOffsetR: 5,
  },
  {
    id: "ai-dong-xurong",
    factionName: "동탁 진영",
    commanderName: "서영",
    title: "중랑장",
    troopType: "SHIELD",
    baseTroops: 1950,
    spawnOffsetQ: 1,
    spawnOffsetR: -8,
  },
  {
    id: "ai-dong-zhangji",
    factionName: "동탁 진영",
    commanderName: "장제",
    title: "표기장군",
    troopType: "SPEAR",
    baseTroops: 1800,
    spawnOffsetQ: -1,
    spawnOffsetR: 8,
  },
];

export interface DongZhuoAiLordState {
  readonly id: string;
  readonly factionName: string;
  readonly commanderName: string;
  readonly title: string;
  readonly troopType: TroopType;
  readonly baseQ: number;
  readonly baseR: number;
  readonly level: number;
  readonly troopsCount: number;
  readonly powerScore: number;
  readonly ownedTiles: ReadonlyArray<{ readonly q: number; readonly r: number }>;
  readonly expansionCount: number;
}

export interface DongZhuoExpansionMarch {
  readonly id: string;
  readonly lordId: string;
  readonly factionName: string;
  readonly commanderName: string;
  readonly title: string;
  readonly troopType: TroopType;
  readonly troopsCount: number;
  readonly originQ: number;
  readonly originR: number;
  readonly targetQ: number;
  readonly targetR: number;
  readonly startedAtMs: number;
  readonly arrivesAtMs: number;
}

export interface DongZhuoGrowthEvent {
  readonly lordId: string;
  readonly commanderName: string;
  readonly title: string;
  readonly q: number;
  readonly r: number;
  readonly newLevel: number;
  readonly leveledUp: boolean;
  readonly newTroops: number;
  readonly tileCount: number;
}

/**
 * 주성 외곽 6개 방위에 동탁 진영 독립 AI 군주 6인 초기 배치
 */
export function createInitialDongZhuoLords(
  homeQ: number,
  homeR: number,
  mapSize = 120
): ReadonlyArray<DongZhuoAiLordState> {
  const maxIdx = Math.max(1, mapSize - 1);
  const clamp = (v: number) => Math.max(0, Math.min(maxIdx, v));
  return AI_RIVAL_PROFILES.map((profile) => {
    const baseQ = clamp(homeQ + profile.spawnOffsetQ);
    const baseR = clamp(homeR + profile.spawnOffsetR);
    return {
      id: profile.id,
      factionName: profile.factionName,
      commanderName: profile.commanderName,
      title: profile.title,
      troopType: profile.troopType,
      baseQ,
      baseR,
      level: 1,
      troopsCount: profile.baseTroops,
      powerScore: 150 + profile.baseTroops,
      ownedTiles: [{ q: baseQ, r: baseR }],
      expansionCount: 0,
    };
  });
}

/**
 * 플레이어와 동일한 규칙: 동탁군 AI도 거점에서 목표 빈 땅까지 실제 거리 비례 행군 시간을 거쳐 이동한 뒤 도착 시 점령!
 */
export function dispatchDongZhuoExpansionMarches(params: {
  readonly lords: ReadonlyArray<DongZhuoAiLordState>;
  readonly homeQ: number;
  readonly homeR: number;
  readonly playerOwnedKeys: ReadonlySet<string>;
  readonly activeExpansionMarches: ReadonlyArray<DongZhuoExpansionMarch>;
  readonly lordsToDispatchCount: number;
  readonly tickSeq: number;
  readonly nowMs: number;
  readonly speedMultiplier: 1 | 3 | 5;
  readonly mapSize?: number;
}): ReadonlyArray<DongZhuoExpansionMarch> {
  const {
    lords,
    homeQ,
    homeR,
    playerOwnedKeys,
    activeExpansionMarches,
    lordsToDispatchCount,
    tickSeq,
    nowMs,
    speedMultiplier,
    mapSize = 120,
  } = params;
  if (lords.length === 0 || lordsToDispatchCount <= 0) return [];

  const maxIdx = Math.max(1, mapSize - 1);
  const occupiedKeys = new Set<string>(playerOwnedKeys);
  const busyLordIds = new Set<string>();
  for (const lord of lords) {
    for (const pt of lord.ownedTiles) {
      occupiedKeys.add(`${pt.q},${pt.r}`);
    }
  }
  for (const march of activeExpansionMarches) {
    busyLordIds.add(march.lordId);
    occupiedKeys.add(`${march.targetQ},${march.targetR}`);
  }

  const neighborOffsets: ReadonlyArray<readonly [number, number]> = [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
    [-1, -1],
  ];

  const created: DongZhuoExpansionMarch[] = [];
  const startIdx = Math.abs(tickSeq) % lords.length;

  for (let offset = 0; offset < lords.length && created.length < lordsToDispatchCount; offset += 1) {
    const idx = (startIdx + offset) % lords.length;
    const lord = lords[idx]!;
    // 이미 행군 중인 군주는 동시 중복 출진하지 않음 (플레이어 부대와 동일 규칙)
    if (busyLordIds.has(lord.id)) continue;

    let picked: { readonly q: number; readonly r: number } | null = null;
    const frontier = [...lord.ownedTiles].reverse();
    const dirStart = Math.abs(tickSeq + idx) % neighborOffsets.length;

    outer: for (const originTile of frontier) {
      for (let d = 0; d < neighborOffsets.length; d += 1) {
        const [dq, dr] = neighborOffsets[(dirStart + d) % neighborOffsets.length]!;
        const nq = originTile.q + dq;
        const nr = originTile.r + dr;
        if (nq < 0 || nq > maxIdx || nr < 0 || nr > maxIdx) continue;
        if (Math.abs(nq - homeQ) <= 2 && Math.abs(nr - homeR) <= 2) continue;
        const key = `${nq},${nr}`;
        if (occupiedKeys.has(key)) continue;
        picked = { q: nq, r: nr };
        occupiedKeys.add(key);
        break outer;
      }
    }

    if (!picked) continue;

    // 거리 비례 실제 행군 시간 계산 (기본 6초 + 칸당 2.5초, 배속 반영)
    const dist = Math.max(1, Math.abs(picked.q - lord.baseQ) + Math.abs(picked.r - lord.baseR));
    const baseDurationMs = 6_000 + Math.min(8, dist) * 2_500;
    const durationMs = Math.max(2_500, Math.round(baseDurationMs / speedMultiplier));

    busyLordIds.add(lord.id);
    created.push({
      id: `dong-exp-${nowMs}-${lord.id}-${picked.q}-${picked.r}`,
      lordId: lord.id,
      factionName: lord.factionName,
      commanderName: lord.commanderName,
      title: lord.title,
      troopType: lord.troopType,
      troopsCount: lord.troopsCount,
      originQ: lord.baseQ,
      originR: lord.baseR,
      targetQ: picked.q,
      targetR: picked.r,
      startedAtMs: nowMs,
      arrivesAtMs: nowMs + durationMs,
    });
  }

  return created;
}

/**
 * 동탁군 확장 행군이 목표 타일에 도착했을 때 비로소 점령 완료 + 병력/레벨 성장 적용
 */
export function completeDongZhuoExpansionMarch(params: {
  readonly lords: ReadonlyArray<DongZhuoAiLordState>;
  readonly march: DongZhuoExpansionMarch;
}): {
  readonly nextLords: ReadonlyArray<DongZhuoAiLordState>;
  readonly event: DongZhuoGrowthEvent | null;
} {
  const { lords, march } = params;
  let event: DongZhuoGrowthEvent | null = null;
  const nextLords = lords.map((lord) => {
    if (lord.id !== march.lordId) return lord;
    const alreadyOwned = lord.ownedTiles.some((t) => t.q === march.targetQ && t.r === march.targetR);
    const updatedTiles = alreadyOwned
      ? lord.ownedTiles
      : [...lord.ownedTiles, { q: march.targetQ, r: march.targetR }];
    const nextTroops = Math.min(6500, lord.troopsCount + 200);
    const nextLevel = Math.min(10, 1 + Math.floor((updatedTiles.length - 1) / 2));
    const leveledUp = nextLevel > lord.level;
    const updated: DongZhuoAiLordState = {
      ...lord,
      level: nextLevel,
      troopsCount: nextTroops,
      powerScore: updatedTiles.length * 150 + nextTroops,
      ownedTiles: updatedTiles,
      expansionCount: lord.expansionCount + 1,
    };
    event = {
      lordId: updated.id,
      commanderName: updated.commanderName,
      title: updated.title,
      q: march.targetQ,
      r: march.targetR,
      newLevel: updated.level,
      leveledUp,
      newTroops: updated.troopsCount,
      tileCount: updatedTiles.length,
    };
    return updated;
  });

  return { nextLords, event };
}

/**
 * 플레이어가 동탁군 영토를 직접 공격·점령(탈환)했을 때 해당 군주의 영토·병력·세력치를 즉시 차감
 */
export function reclaimDongZhuoTiles(params: {
  readonly lords: ReadonlyArray<DongZhuoAiLordState>;
  readonly capturedKeys: ReadonlySet<string>;
}): {
  readonly nextLords: ReadonlyArray<DongZhuoAiLordState>;
  readonly reclaimedEvents: ReadonlyArray<{
    readonly lordId: string;
    readonly commanderName: string;
    readonly q: number;
    readonly r: number;
  }>;
} {
  if (params.capturedKeys.size === 0) {
    return { nextLords: params.lords, reclaimedEvents: [] };
  }
  const reclaimedEvents: Array<{
    readonly lordId: string;
    readonly commanderName: string;
    readonly q: number;
    readonly r: number;
  }> = [];
  const nextLords = params.lords.map((lord) => {
    const lost = lord.ownedTiles.filter((t) => params.capturedKeys.has(`${t.q},${t.r}`));
    if (lost.length === 0) return lord;
    for (const pt of lost) {
      reclaimedEvents.push({
        lordId: lord.id,
        commanderName: lord.commanderName,
        q: pt.q,
        r: pt.r,
      });
    }
    const remaining = lord.ownedTiles.filter((t) => !params.capturedKeys.has(`${t.q},${t.r}`));
    const nextTroops = Math.max(800, lord.troopsCount - lost.length * 350);
    const nextLevel = Math.max(1, 1 + Math.floor(Math.max(0, remaining.length - 1) / 2));
    return {
      ...lord,
      level: nextLevel,
      troopsCount: nextTroops,
      powerScore: remaining.length * 150 + nextTroops,
      ownedTiles: remaining,
    };
  });
  return { nextLords, reclaimedEvents };
}

/**
 * (테스트/일괄 시뮬레이션용) 동탁군 확장 행군 출진→도착 1스텝 헬퍼
 */
export function stepDongZhuoLordsGrowth(params: {
  readonly lords: ReadonlyArray<DongZhuoAiLordState>;
  readonly homeQ: number;
  readonly homeR: number;
  readonly playerOwnedKeys: ReadonlySet<string>;
  readonly lordsToGrowCount: number;
  readonly tickSeq: number;
  readonly mapSize?: number;
}): {
  readonly nextLords: ReadonlyArray<DongZhuoAiLordState>;
  readonly events: ReadonlyArray<DongZhuoGrowthEvent>;
} {
  const marches = dispatchDongZhuoExpansionMarches({
    lords: params.lords,
    homeQ: params.homeQ,
    homeR: params.homeR,
    playerOwnedKeys: params.playerOwnedKeys,
    activeExpansionMarches: [],
    lordsToDispatchCount: params.lordsToGrowCount,
    tickSeq: params.tickSeq,
    nowMs: 1_700_000_000_000 + params.tickSeq * 1000,
    speedMultiplier: 1,
    mapSize: params.mapSize,
  });
  let currentLords = params.lords;
  const events: DongZhuoGrowthEvent[] = [];
  for (const m of marches) {
    const completed = completeDongZhuoExpansionMarch({ lords: currentLords, march: m });
    currentLords = completed.nextLords;
    if (completed.event) events.push(completed.event);
  }
  return { nextLords: currentLords, events };
}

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
 * 동탁 진영 6군단 중 플레이어 전선과 국경이 맞닿은(또는 가장 인접한) 군주와 출발 거점을 탐색
 * - requireBorderProximity=true(자동 모드): 국경 거리가 maxBorderDistance(기본 5칸) 이내일 때만 충돌 발생!
 */
export function pickBorderClashFromDongZhuoLords(params: {
  readonly lords: ReadonlyArray<DongZhuoAiLordState>;
  readonly targetQ: number;
  readonly targetR: number;
  readonly requireBorderProximity: boolean;
  readonly maxBorderDistance?: number;
  readonly fallbackSeq?: number;
}): {
  readonly lord: DongZhuoAiLordState;
  readonly origin: { readonly q: number; readonly r: number };
  readonly distance: number;
} | null {
  const {
    lords,
    targetQ,
    targetR,
    requireBorderProximity,
    maxBorderDistance = 5,
    fallbackSeq = 0,
  } = params;
  if (lords.length === 0) return null;

  let best: {
    readonly lord: DongZhuoAiLordState;
    readonly origin: { readonly q: number; readonly r: number };
    readonly distance: number;
  } | null = null;

  for (let i = 0; i < lords.length; i += 1) {
    const lord = lords[(i + Math.abs(fallbackSeq)) % lords.length]!;
    const tiles = lord.ownedTiles.length > 0 ? lord.ownedTiles : [{ q: lord.baseQ, r: lord.baseR }];
    for (const pt of tiles) {
      const dist = Math.abs(pt.q - targetQ) + Math.abs(pt.r - targetR);
      if (!best || dist < best.distance) {
        best = { lord, origin: pt, distance: dist };
      }
    }
  }

  if (!best) return null;
  if (requireBorderProximity && best.distance > maxBorderDistance) {
    return null;
  }
  return best;
}

/**
 * 모의전 적군 침공 행군 생성 (배속에 따라 도착 시간 단축, 동탁군 실제 성장 병력 연동)
 */
export function createAiRaidMarch(params: {
  readonly rivalIndex: number;
  readonly lord?: DongZhuoAiLordState;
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
  const lord = params.lord;
  const dist = Math.max(1, Math.abs(params.targetQ - params.originQ) + Math.abs(params.targetR - params.originR));
  const baseDurationMs = lord ? 6_000 + Math.min(8, dist) * 2_000 : 15_000;
  const durationMs = Math.max(3_000, Math.round(baseDurationMs / params.speedMultiplier));
  return {
    id: `solo-raid-${params.nowMs}-${params.rivalIndex}`,
    rivalId: lord ? lord.id : rival.id,
    factionName: lord ? lord.factionName : rival.factionName,
    commanderName: lord ? `${lord.commanderName}(Lv.${lord.level})` : rival.commanderName,
    troopType: lord ? lord.troopType : rival.troopType,
    troopsCount: lord ? lord.troopsCount : rival.baseTroops,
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
 * 적군 침공 도착 또는 플레이어 중도 요격 시 전투 판정 (0원 순수 도메인 계산 + 무장 지휘 보너스 반영)
 */
export function resolveAiRaidBattle(params: {
  readonly defenderTroops: number;
  readonly defenderTroopType: TroopType;
  readonly attackerTroops: number;
  readonly attackerTroopType: TroopType;
  readonly inSupplyRange: boolean;
  readonly isKeypoint: boolean;
  readonly isInterceptAmbush?: boolean;
  readonly commanderLevelBonusPct?: number;
}): SoloAiBattleOutcome {
  const {
    defenderTroops,
    defenderTroopType,
    attackerTroops,
    attackerTroopType,
    inSupplyRange,
    isKeypoint,
    isInterceptAmbush = false,
    commanderLevelBonusPct = 0,
  } = params;

  const counter = getSoloTroopCounterMultiplier(defenderTroopType, attackerTroopType);
  const supplyBonus = inSupplyRange ? 1.15 : 1.0;
  const keypointBonus = isKeypoint ? 1.12 : 1.0;
  const ambushBonus = isInterceptAmbush ? 1.12 : 1.0;
  const commanderBonus = 1 + Math.max(0, Math.min(35, commanderLevelBonusPct)) / 100;

  const effectiveDefender =
    Math.max(100, defenderTroops) * counter.mult * supplyBonus * keypointBonus * ambushBonus * commanderBonus;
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
    commanderLevelBonusPct > 0 ? `무장지휘+${Math.round(commanderLevelBonusPct)}%` : null,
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
