import type { CityEntity, HexTileEntity, PlayerEntity } from "../entities/game-models";
import { HexCoord } from "../value-objects/hex-coord";

/**
 * 실제 영토 연결 BFS 보급선 & 보급선 차단(Cut Supply) 엔진
 * - youxiandechilun/sanguo-slg `internal/sandtable/supply.go` (`SupplyReachable` + `CutUntil`) 패턴을
 *   PosMul SLG의 2×2 주성 + 연맹 영토 그리드에 맞게 이식.
 */
export interface SupplyNetworkResult {
  /** 주성 또는 아군 거점으로부터 아군/연맹 영토로 끊김 없이 연결된 타일 키 집합 */
  readonly connectedKeys: ReadonlySet<string>;
  /** 내 소유이지만 중간 연결 타일이 적에게 끊겨 고립(보급선 차단)된 타일 키 집합 */
  readonly isolatedKeys: ReadonlySet<string>;
  /** 연결된 내 타일 수 */
  readonly connectedOwnedCount: number;
  /** 고립된 내 타일 수 */
  readonly isolatedOwnedCount: number;
}

export interface TileSupplyAssessment {
  readonly connected: boolean;
  readonly attackMultiplier: number;
  readonly moralePenalty: number;
  readonly badgeLabel: string;
  readonly detail: string;
}

export const SUPPLY_CUT_ATTACK_MULTIPLIER = 0.8;
export const SUPPLY_CUT_MORALE_PENALTY = 20;

/**
 * 플레이어의 2×2 주성(및 아군/연맹 점령 성채)에서 출발해
 * 본인 또는 동맹 소유 타일만으로 도달 가능한 모든 보급선 연결 타일을 BFS로 계산한다.
 */
export function computeSupplyNetwork(params: {
  readonly tiles: ReadonlyArray<Pick<HexTileEntity, "q" | "r" | "ownerPlayerId" | "ownerAllianceId">>;
  readonly player: Pick<PlayerEntity, "id" | "allianceId" | "homeQ" | "homeR"> | null | undefined;
  readonly cities?: ReadonlyArray<Pick<CityEntity, "centerQ" | "centerR" | "ownerPlayerId" | "ownerAllianceId">>;
}): SupplyNetworkResult {
  const { tiles, player, cities = [] } = params;
  const connectedKeys = new Set<string>();
  const isolatedKeys = new Set<string>();

  if (!player) {
    return {
      connectedKeys,
      isolatedKeys,
      connectedOwnedCount: 0,
      isolatedOwnedCount: 0,
    };
  }

  const isFriendlyTile = (
    tile: Pick<HexTileEntity, "ownerPlayerId" | "ownerAllianceId">
  ): boolean => {
    if (tile.ownerPlayerId === player.id) return true;
    if (player.allianceId && tile.ownerAllianceId === player.allianceId) return true;
    return false;
  };

  // 아군/연맹 소유 타일 빠른 조회 맵
  const friendlyMap = new Map<string, Pick<HexTileEntity, "q" | "r" | "ownerPlayerId" | "ownerAllianceId">>();
  const myOwnedKeys: string[] = [];
  for (const tile of tiles) {
    if (!isFriendlyTile(tile)) continue;
    const key = `${tile.q},${tile.r}`;
    friendlyMap.set(key, tile);
    if (tile.ownerPlayerId === player.id) {
      myOwnedKeys.push(key);
    }
  }

  // BFS 시드: 2×2 주성 4칸 + 아군/연맹 점령 성채 중심 좌표
  const queue: Array<{ q: number; r: number }> = [];
  const enqueueSeed = (q: number, r: number) => {
    const key = `${q},${r}`;
    if (connectedKeys.has(key)) return;
    connectedKeys.add(key);
    queue.push({ q, r });
  };

  for (let dq = 0; dq <= 1; dq++) {
    for (let dr = 0; dr <= 1; dr++) {
      enqueueSeed(player.homeQ + dq, player.homeR + dr);
    }
  }

  for (const city of cities) {
    const ownedByMe = city.ownerPlayerId === player.id;
    const ownedByAlly = Boolean(player.allianceId && city.ownerAllianceId === player.allianceId);
    if (ownedByMe || ownedByAlly) {
      enqueueSeed(city.centerQ, city.centerR);
    }
  }

  // BFS 탐색 (인접 아군/연맹 타일로만 보급선 전파)
  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++]!;
    const neighbors = new HexCoord(cur.q, cur.r).neighbors();
    for (const nb of neighbors) {
      const nKey = nb.key();
      if (connectedKeys.has(nKey)) continue;
      if (!friendlyMap.has(nKey)) continue;
      connectedKeys.add(nKey);
      queue.push({ q: nb.q, r: nb.r });
    }
  }

  let connectedOwnedCount = 0;
  let isolatedOwnedCount = 0;
  for (const key of myOwnedKeys) {
    if (connectedKeys.has(key)) {
      connectedOwnedCount++;
    } else {
      isolatedKeys.add(key);
      isolatedOwnedCount++;
    }
  }

  return {
    connectedKeys,
    isolatedKeys,
    connectedOwnedCount,
    isolatedOwnedCount,
  };
}

/**
 * 특정 타일의 보급선 연결 여부 및 전투/사기 보정 평가
 */
export function evaluateTileSupplyStatus(
  q: number,
  r: number,
  network: SupplyNetworkResult
): TileSupplyAssessment {
  const key = `${q},${r}`;
  if (network.isolatedKeys.has(key)) {
    return {
      connected: false,
      attackMultiplier: SUPPLY_CUT_ATTACK_MULTIPLIER,
      moralePenalty: SUPPLY_CUT_MORALE_PENALTY,
      badgeLabel: "보급선 차단 (고립)",
      detail: "주성과의 영토 연결이 끊겨 전투력 -20% · 사기 -20 페널티가 적용됩니다. 끊긴 중간 타일을 재점령하세요.",
    };
  }
  return {
    connected: true,
    attackMultiplier: 1.0,
    moralePenalty: 0,
    badgeLabel: "보급선 연결",
    detail: "주성에서 영토가 끊김 없이 이어져 정상 보급(전투력 100%)을 받습니다.",
  };
}
