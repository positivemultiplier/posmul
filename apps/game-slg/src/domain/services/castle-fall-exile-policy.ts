import type { CityEntity, HexTileEntity, PlayerEntity } from "../entities/game-models";
import { isPassableTerrain } from "./territory-policy";

/**
 * 주성 함락 → 포로(낙함 · 沦陷) & 외곽 안전지대 자동 유배 재기(Exile) 정책
 * - llr104/slgserver 포로/낙함(parentId) + 속죄 해방 메커니즘
 * - youxiandechilun/sanguo-slg `sandtable/supply.go` (`loseBase` / `exileBase`) 이식
 */
export interface CastleFallExilePlan {
  readonly status: "CAPTIVE_AND_EXILED" | "CAPTIVE_IN_PLACE";
  readonly captorAllianceId: string | null;
  readonly captorPlayerId: string;
  readonly exileCoord: { readonly q: number; readonly r: number } | null;
  readonly exileShieldUntilIso: string;
  readonly restoredTroopRatio: number;
  readonly liberationRansom: {
    readonly food: number;
    readonly wood: number;
    readonly iron: number;
    readonly stone: number;
  };
  readonly summary: string;
}

export const EXILE_SHIELD_DURATION_MS = 60 * 60 * 1000; // 60분 재기 보호막
export const EXILE_RESTORE_TROOP_RATIO = 0.5; // 재기 시 병력 50% 복구
export const MAX_EXILE_COUNT = 3;

/**
 * 포로(낙함) 상태에서 스스로 해방되기 위한 속죄 자원 계산 (llr104 낙함 해방 규칙)
 * - 주성 군왕전 레벨과 보유 영지 규모에 비례
 */
export function calculateLiberationRansomCost(params: {
  readonly castleLevel: number;
  readonly ownedTileCount: number;
}): { readonly food: number; readonly wood: number; readonly iron: number; readonly stone: number } {
  const base = Math.max(1, params.castleLevel) * 1200 + Math.max(0, params.ownedTileCount) * 350;
  return {
    food: Math.round(base * 1.0),
    wood: Math.round(base * 1.0),
    iron: Math.round(base * 0.85),
    stone: Math.round(base * 1.15),
  };
}

/**
 * 주성 함락 시 외곽 안전지대(2×2 통행 가능 평지, 성채/적 주성과 거리 확보) 자동 유배 좌표 탐색
 * (sanguo-slg `exileBase()` 알고리즘 이식)
 */
export function findSafeExileCoord(params: {
  readonly oldHomeQ: number;
  readonly oldHomeR: number;
  readonly tiles: ReadonlyArray<Pick<HexTileEntity, "q" | "r" | "terrain" | "ownerPlayerId" | "cityId">>;
  readonly cities: ReadonlyArray<Pick<CityEntity, "centerQ" | "centerR">>;
  readonly players: ReadonlyArray<Pick<PlayerEntity, "id" | "homeQ" | "homeR">>;
  readonly defenderId: string;
  readonly mapSize?: number;
}): { readonly q: number; readonly r: number } | null {
  const { oldHomeQ, oldHomeR, tiles, cities, players, defenderId } = params;
  const tileMap = new Map(tiles.map((t) => [`${t.q},${t.r}`, t]));

  let best: { q: number; r: number } | null = null;
  let bestScore = -Infinity;

  for (const tile of tiles) {
    if (tile.q === oldHomeQ && tile.r === oldHomeR) continue;
    if (tile.cityId || tile.ownerPlayerId) continue;
    if (!isPassableTerrain(tile.terrain)) continue;

    // 2×2 부지 전체가 통행 가능하고 비어 있는지 검증
    let footprintOk = true;
    for (let dq = 0; dq <= 1 && footprintOk; dq++) {
      for (let dr = 0; dr <= 1; dr++) {
        const sub = tileMap.get(`${tile.q + dq},${tile.r + dr}`);
        if (!sub || sub.cityId || sub.ownerPlayerId || !isPassableTerrain(sub.terrain)) {
          footprintOk = false;
          break;
        }
      }
    }
    if (!footprintOk) continue;

    // 기존 주성에서 멀수록, 타 플레이어 주성·NPC 성채에서 안전 거리를 둘수록 높은 점수
    const distFromOld = Math.hypot(tile.q - oldHomeQ, tile.r - oldHomeR);
    let minOtherDist = Infinity;
    for (const pl of players) {
      if (pl.id === defenderId) continue;
      minOtherDist = Math.min(minOtherDist, Math.hypot(tile.q - pl.homeQ, tile.r - pl.homeR));
    }
    for (const c of cities) {
      minOtherDist = Math.min(minOtherDist, Math.hypot(tile.q - c.centerQ, tile.r - c.centerR));
    }

    if (minOtherDist < 4) continue;
    const score = distFromOld * 1.4 + Math.min(minOtherDist, 14) * 2.0;
    if (score > bestScore) {
      bestScore = score;
      best = { q: tile.q, r: tile.r };
    }
  }

  return best;
}

/**
 * 주성 내구도 0 도달 시 함락·포로(낙함)·유배 재기 통합 판정
 */
export function resolveCastleFallAndExile(params: {
  readonly defender: Pick<PlayerEntity, "id" | "nickname" | "homeQ" | "homeR"> & {
    readonly mainHallLevel?: number;
  };
  readonly attackerPlayerId: string;
  readonly attackerAllianceId: string | null;
  readonly tiles: ReadonlyArray<Pick<HexTileEntity, "q" | "r" | "terrain" | "ownerPlayerId" | "cityId">>;
  readonly cities: ReadonlyArray<Pick<CityEntity, "centerQ" | "centerR">>;
  readonly players: ReadonlyArray<Pick<PlayerEntity, "id" | "homeQ" | "homeR">>;
  readonly previousExiles?: number;
  readonly nowMs: number;
}): CastleFallExilePlan {
  const {
    defender,
    attackerPlayerId,
    attackerAllianceId,
    tiles,
    cities,
    players,
    previousExiles = 0,
    nowMs,
  } = params;

  const ownedTileCount = tiles.filter((t) => t.ownerPlayerId === defender.id).length;
  const liberationRansom = calculateLiberationRansomCost({
    castleLevel: defender.mainHallLevel ?? 1,
    ownedTileCount,
  });
  const exileShieldUntilIso = new Date(nowMs + EXILE_SHIELD_DURATION_MS).toISOString();

  const canExile = previousExiles < MAX_EXILE_COUNT;
  const exileCoord = canExile
    ? findSafeExileCoord({
        oldHomeQ: defender.homeQ,
        oldHomeR: defender.homeR,
        tiles,
        cities,
        players,
        defenderId: defender.id,
      })
    : null;

  if (exileCoord) {
    return {
      status: "CAPTIVE_AND_EXILED",
      captorAllianceId: attackerAllianceId,
      captorPlayerId: attackerPlayerId,
      exileCoord,
      exileShieldUntilIso,
      restoredTroopRatio: EXILE_RESTORE_TROOP_RATIO,
      liberationRansom,
      summary: `${defender.nickname}의 주성이 함락되어 낙함(포로) 상태가 되었으며, 외곽 안전지대(${exileCoord.q}, ${exileCoord.r})로 자동 유배(재기 보호막 60분 · 병력 50% 복구)되었습니다.`,
    };
  }

  return {
    status: "CAPTIVE_IN_PLACE",
    captorAllianceId: attackerAllianceId,
    captorPlayerId: attackerPlayerId,
    exileCoord: null,
    exileShieldUntilIso,
    restoredTroopRatio: EXILE_RESTORE_TROOP_RATIO,
    liberationRansom,
    summary: `${defender.nickname}의 주성이 함락되어 현 위치에서 낙함(포로) 상태가 되었습니다. 속죄 자원을 납부해 해방할 수 있습니다.`,
  };
}
