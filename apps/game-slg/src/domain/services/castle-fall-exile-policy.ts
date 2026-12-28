import type { CityEntity, HexTileEntity, PlayerEntity } from "../entities/game-models";
import { getMainCastleFootprintCoords } from "./map-footprint-policy";
import { isPassableTerrain } from "./territory-policy";

/**
 * 주성 함락 → 외곽 안전지대 자동 유배 재기(Exile) · 반경 3칸 중립화 · 15분 폐허 · 24시간 어뷰징 방어 정책
 * - 공격자 쾌감(2×2 전진 발판 + 15분 불탄 폐허/승리 깃발 + 반경 3칸 전선 개방 + 전리품/전공)
 * - 패배자 보호(내성·장수·장비 100% 보존 + 외곽 안전지대 자동 천도 + 60분 보호막 + 예비병 50% 복구 + 원거리 자원지 보존)
 * - 레드팀 어뷰징 방어(동일 대상 주성 함락 약탈·전공 24시간 1회 제한)
 */
export interface CastleFallExilePlan {
  readonly status: "CAPTIVE_AND_EXILED" | "CAPTIVE_IN_PLACE";
  readonly captorAllianceId: string | null;
  readonly captorPlayerId: string;
  readonly exileCoord: { readonly q: number; readonly r: number } | null;
  readonly exileShieldUntilIso: string;
  /** 원래 2×2 주성 자리에 불탄 폐허 + 승리 깃발을 표시할 만료 시각 ISO (15분) */
  readonly ruinUntilIso: string;
  readonly restoredTroopRatio: number;
  readonly liberationRansom: {
    readonly food: number;
    readonly wood: number;
    readonly iron: number;
    readonly stone: number;
  };
  readonly summary: string;
}

export interface CastleFallRewardBundle {
  readonly food: number;
  readonly wood: number;
  readonly iron: number;
  readonly stone: number;
  readonly merit: number;
}

export const EXILE_SHIELD_DURATION_MS = 60 * 60 * 1000; // 60분 재기 보호막
export const EXILE_RESTORE_TROOP_RATIO = 0.5; // 재기 시 예비병 50% 복구 하한
export const CASTLE_RUIN_DURATION_MS = 15 * 60 * 1000; // 15분 불탄 폐허 + 승리 깃발
export const CASTLE_FALL_NEUTRALIZE_RADIUS = 3; // 함락 주성 반경 3칸 내 패배자 영토 중립화
export const CASTLE_FALL_LOOT_COOLDOWN_MS = 24 * 60 * 60 * 1000; // 동일 대상 24시간 약탈/전공 쿨타임
export const MAX_EXILE_COUNT = 3;

/**
 * 포로(낙함) 상태에서 스스로 해방되기 위한 속죄 자원 계산 (하위 호환 유지)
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
 * 함락된 주성(2×2) 반경 3칸 이내의 패배자 영토를 추려 중립화 대상으로 반환한다.
 * - 2×2 주성 본체(공격자 귀속 대상)와 NPC 성채 타일(cityId)은 제외.
 * - 반경 3칸 밖 원거리 고레벨 자원지는 보존해 완전 초기화 이탈을 방지.
 */
export function findSurroundingTilesToNeutralize(params: {
  readonly oldHomeQ: number;
  readonly oldHomeR: number;
  readonly defenderId: string;
  readonly tiles: ReadonlyArray<Pick<HexTileEntity, "q" | "r" | "ownerPlayerId" | "cityId">>;
  readonly radius?: number;
}): ReadonlyArray<{ readonly q: number; readonly r: number }> {
  const {
    oldHomeQ,
    oldHomeR,
    defenderId,
    tiles,
    radius = CASTLE_FALL_NEUTRALIZE_RADIUS,
  } = params;
  const footprint = getMainCastleFootprintCoords(oldHomeQ, oldHomeR);
  const footprintKeys = new Set(footprint.map((pt) => `${pt.q},${pt.r}`));

  const result: Array<{ readonly q: number; readonly r: number }> = [];
  for (const tile of tiles) {
    if (tile.ownerPlayerId !== defenderId) continue;
    if (tile.cityId) continue;
    const key = `${tile.q},${tile.r}`;
    if (footprintKeys.has(key)) continue;

    let minDist = Infinity;
    for (const pt of footprint) {
      const dist = Math.abs(tile.q - pt.q) + Math.abs(tile.r - pt.r);
      if (dist < minDist) minDist = dist;
    }
    if (minDist <= radius) {
      result.push({ q: tile.q, r: tile.r });
    }
  }
  return result;
}

/**
 * 레드팀 어뷰징 방어: 동일 대상 주성 함락 약탈·전공 24시간 1회 제한
 */
export function applyCastleFallLootCooldown(params: {
  readonly baseRewards: CastleFallRewardBundle;
  readonly lastLootedAtMs?: number | null;
  readonly nowMs: number;
}): {
  readonly rewards: CastleFallRewardBundle;
  readonly lootBlockedByCooldown: boolean;
} {
  const { baseRewards, lastLootedAtMs, nowMs } = params;
  if (
    typeof lastLootedAtMs === "number" &&
    Number.isFinite(lastLootedAtMs) &&
    nowMs - lastLootedAtMs < CASTLE_FALL_LOOT_COOLDOWN_MS
  ) {
    return {
      rewards: { food: 0, wood: 0, iron: 0, stone: 0, merit: 0 },
      lootBlockedByCooldown: true,
    };
  }
  return {
    rewards: baseRewards,
    lootBlockedByCooldown: false,
  };
}

/**
 * 패배자 외곽 천도 시 최소 예비병 50% 복구 하한 산출 (기존 예비병이 더 많으면 유지)
 */
export function calculateExileRestoredReserveTroops(params: {
  readonly currentReserveTroops?: number;
  readonly baselineReserveCap?: number;
}): number {
  const current = Math.max(0, Math.round(params.currentReserveTroops ?? 0));
  const baseline = Math.max(2000, Math.round(params.baselineReserveCap ?? 5000));
  const restoreFloor = Math.round(baseline * EXILE_RESTORE_TROOP_RATIO);
  return Math.max(current, restoreFloor);
}

/**
 * 주성 함락 시 외곽 안전지대(2×2 통행 가능 평지, 성채/적 주성과 거리 확보) 자동 유배 좌표 탐색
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
 * 주성 내구도 0 도달 시 함락·15분 폐허·외곽 자동 천도(60분 보호막·병력 50% 복구) 통합 판정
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
  const ruinUntilIso = new Date(nowMs + CASTLE_RUIN_DURATION_MS).toISOString();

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
      ruinUntilIso,
      restoredTroopRatio: EXILE_RESTORE_TROOP_RATIO,
      liberationRansom,
      summary: `${defender.nickname}의 주성이 함락되어 외곽 안전지대(${exileCoord.q}, ${exileCoord.r})로 자동 천도(재기 보호막 60분 · 예비병 50% 복구 · 내성·장수 100% 보존)되었습니다.`,
    };
  }

  return {
    status: "CAPTIVE_IN_PLACE",
    captorAllianceId: attackerAllianceId,
    captorPlayerId: attackerPlayerId,
    exileCoord: null,
    exileShieldUntilIso,
    ruinUntilIso,
    restoredTroopRatio: EXILE_RESTORE_TROOP_RATIO,
    liberationRansom,
    summary: `${defender.nickname}의 주성이 함락되었습니다(재기 보호막 60분 · 예비병 50% 복구 · 내성·장수 100% 보존).`,
  };
}
