import type { CityEntity, HexTileEntity, PlayerEntity, SquadEntity } from "../entities/game-models";
import { HexCoord } from "../value-objects/hex-coord";

/** 자동 도로 개척 최대 허용 칸 수 (목표 직전 도로 타일 기준) */
export const MAX_AUTO_ROAD_STEPS = 7;

export interface AutoRoadPathResult {
  /** 바로 인접해 도로가 필요 없는지 여부 */
  readonly isAdjacent: boolean;
  /** 자동 개척으로 도로(isRoad)를 깔아야 할 중간 좌표 목록 (출발 영토 다음 ~ 목표 직전) */
  readonly roadSteps: ReadonlyArray<{ readonly q: number; readonly r: number }>;
  /** 경로 탐색 가능 여부 */
  readonly reachable: boolean;
}

/**
 * 지형지물(진령산맥 q=14 · 황하 r=14 · 장강 q+r=56)로 구획된 5대 권역 소속 성채 코드 반환
 * - 줌아웃 전략 뷰에서 성채 점령 시 해당 권역 전체를 세력 색상으로 물들이는 데 사용
 */
export function getRegionCodeForCoord(q: number, r: number): "CHANGAN" | "YE" | "JIANYE" | "XUCHANG" | "LUOYANG" {
  if (q < 14) return "CHANGAN"; // 진령산맥 서쪽: 관중·장안
  if (r < 14) return "YE"; // 황하 북쪽: 기주·업성
  if (q + r > 56) return "JIANYE"; // 장강 남동쪽: 양주·건업
  if (q >= 23 && r >= 22) return "XUCHANG"; // 중남부: 예주·허창
  return "LUOYANG"; // 천하 중앙: 사예·낙양
}

/** 특정 좌표의 소속 성채 엔티티 반환 */
export function getRegionCityForCoord(
  q: number,
  r: number,
  citiesByCode: ReadonlyMap<string, CityEntity>
): CityEntity | null {
  return citiesByCode.get(getRegionCodeForCoord(q, r)) ?? null;
}

/**
 * 내 영토/도로(및 연맹 영토)에서 목표 타일까지의 최단 자동 도로 경로(BFS) 계산
 * - 산맥(MOUNTAIN), 강(RIVER), 타인 점령 타일, 타 성채를 우회하고 관문(PASS)을 통과
 * - 이미 인접(거리 1)하면 roadSteps = [] 반환
 */
export function findAutoRoadPath(params: {
  readonly allTiles: ReadonlyArray<HexTileEntity>;
  readonly friendlyTileKeys: ReadonlySet<string>;
  readonly targetQ: number;
  readonly targetR: number;
  readonly maxRoadSteps?: number;
  readonly resolveTileFallback?: (q: number, r: number) => HexTileEntity | null;
}): AutoRoadPathResult {
  const {
    allTiles,
    friendlyTileKeys,
    targetQ,
    targetR,
    maxRoadSteps = MAX_AUTO_ROAD_STEPS,
    resolveTileFallback,
  } = params;

  const targetKey = `${targetQ},${targetR}`;
  const targetCoord = new HexCoord(targetQ, targetR);

  // 1. 이미 인접(연지)이면 도로 불필요
  if (targetCoord.neighbors().some((n) => friendlyTileKeys.has(n.key()))) {
    return { isAdjacent: true, roadSteps: [], reachable: true };
  }

  const tileByKey = new Map(allTiles.map((t) => [`${t.q},${t.r}`, t]));
  const lookupTile = (q: number, r: number): HexTileEntity | null => {
    const existing = tileByKey.get(`${q},${r}`);
    if (existing) return existing;
    return resolveTileFallback ? resolveTileFallback(q, r) : null;
  };

  const targetTile = lookupTile(targetQ, targetR);
  if (!targetTile || targetTile.terrain === "MOUNTAIN" || targetTile.terrain === "RIVER") {
    return { isAdjacent: false, roadSteps: [], reachable: false };
  }

  // 2. 멀티-소스 BFS (모든 아군/연맹 영토·도로·주성 2×2에서 동시 출발)
  const visited = new Set<string>(friendlyTileKeys);
  const parent = new Map<string, string>();
  const queue: Array<{ q: number; r: number; depth: number }> = [];

  for (const fk of friendlyTileKeys) {
    const t = tileByKey.get(fk);
    if (t) {
      queue.push({ q: t.q, r: t.r, depth: 0 });
    } else if (resolveTileFallback) {
      const [fq, fr] = fk.split(",").map(Number);
      if (Number.isInteger(fq) && Number.isInteger(fr)) {
        queue.push({ q: fq, r: fr, depth: 0 });
      }
    }
  }

  let head = 0;
  let foundTarget = false;

  while (head < queue.length) {
    const cur = queue[head++]!;
    if (cur.depth > maxRoadSteps) continue;

    const curCoord = new HexCoord(cur.q, cur.r);
    for (const n of curCoord.neighbors()) {
      const nk = n.key();
      if (nk === targetKey) {
        parent.set(nk, `${cur.q},${cur.r}`);
        foundTarget = true;
        break;
      }
      if (visited.has(nk)) continue;
      if (cur.depth >= maxRoadSteps) continue;

      const nt = lookupTile(n.q, n.r);
      if (!nt) continue;
      // 중간 도로로 깔 수 있는 타일 조건: 통행 가능 & 무주지 & 비성채
      if (nt.terrain === "MOUNTAIN" || nt.terrain === "RIVER") continue;
      if (nt.ownerPlayerId !== null || nt.cityId !== null) continue;

      visited.add(nk);
      parent.set(nk, `${cur.q},${cur.r}`);
      queue.push({ q: nt.q, r: nt.r, depth: cur.depth + 1 });
    }
    if (foundTarget) break;
  }

  if (!foundTarget) {
    return { isAdjacent: false, roadSteps: [], reachable: false };
  }

  // 목표 직전부터 역추적해 출발 아군 영토까지 도로 좌표 복원
  const steps: Array<{ q: number; r: number }> = [];
  let cursor = parent.get(targetKey);
  while (cursor && !friendlyTileKeys.has(cursor)) {
    const [sq, sr] = cursor.split(",").map(Number);
    if (Number.isFinite(sq) && Number.isFinite(sr)) {
      steps.push({ q: sq!, r: sr! });
    }
    cursor = parent.get(cursor);
  }
  steps.reverse();

  return { isAdjacent: false, roadSteps: steps, reachable: true };
}

/** 영지 만석 시 자동 포기(교체)될 가장 낮은 레벨의 일반 토지 1칸 예측 */
export function findLowestAbandonableTile(params: {
  readonly allTiles: ReadonlyArray<HexTileEntity>;
  readonly player: PlayerEntity;
  readonly squads?: ReadonlyArray<SquadEntity>;
}): HexTileEntity | null {
  const { allTiles, player, squads = [] } = params;
  const garrisonedKeys = new Set(
    squads.filter((s) => s.status === "GARRISONED").map((s) => `${s.currentQ},${s.currentR}`)
  );

  const candidates = allTiles.filter((t) => {
    if (t.ownerPlayerId !== player.id) return false;
    if (t.isRoad) return false;
    if (t.cityId) return false;
    if (t.q === player.homeQ && t.r === player.homeR) return false;
    if (t.buildingType && t.buildingType !== "NONE" && t.buildingType !== "TUNTIAN") return false;
    if (garrisonedKeys.has(`${t.q},${t.r}`)) return false;
    return true;
  });

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => a.resourceLevel - b.resourceLevel || a.q - b.q || a.r - b.r);
  return candidates[0] ?? null;
}

/** 플레이어 보유 영지(일반) vs 도로 카운트 분리 집계 */
export function countOwnedTilesAndRoads(
  allTiles: ReadonlyArray<HexTileEntity>,
  playerId: string | null | undefined
): { readonly territoryCount: number; readonly roadCount: number } {
  if (!playerId) return { territoryCount: 0, roadCount: 0 };
  let territoryCount = 0;
  let roadCount = 0;
  for (const t of allTiles) {
    if (t.ownerPlayerId !== playerId) continue;
    if (t.isRoad) roadCount += 1;
    else territoryCount += 1;
  }
  return { territoryCount, roadCount };
}
