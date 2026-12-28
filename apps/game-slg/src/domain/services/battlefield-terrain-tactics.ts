import type { HexTileEntity } from "../entities/game-models";
import { HexCoord } from "../value-objects/hex-coord";

/**
 * 전장 지형 계략 엔진: 화공(火攻 · 동남풍 연쇄 확산) · 수공(水攻) · 매복(埋伏)
 * - youxiandechilun/sanguo-slg `internal/sandtable/tactics.go` 규칙 이식
 */
export type BattlefieldTerrainTactic = "FIRE" | "FLOOD" | "AMBUSH";

export type BattlefieldWeatherKind = "CLEAR" | "RAIN" | "WIND" | "SOUTHEAST_WIND" | "FOG" | "SNOW";

export interface ActiveTerrainTacticState {
  readonly key: string; // `${q},${r}`
  readonly q: number;
  readonly r: number;
  readonly tactic: BattlefieldTerrainTactic;
  readonly casterPlayerId: string;
  readonly expiresAtMs: number;
}

export interface TerrainTacticCastResult {
  readonly ok: boolean;
  readonly reason?: string;
  readonly affectedKeys: ReadonlyArray<string>;
  readonly highlightMessage: string;
  readonly durationMs: number;
  readonly combatEffect: {
    readonly damageBonusPct: number;
    readonly defenderSpeedPenaltyPct: number;
    readonly dotPctPerTurn: number;
  };
}

export function isTileFlammable(
  tile: Pick<HexTileEntity, "terrain" | "buildingType">
): boolean {
  return tile.terrain === "FOREST" || tile.buildingType === "FORT" || tile.terrain === "CITY";
}

export function isAdjacentToRiver(
  tile: Pick<HexTileEntity, "q" | "r">,
  tilesByKey: ReadonlyMap<string, Pick<HexTileEntity, "q" | "r" | "terrain">>
): boolean {
  const neighbors = new HexCoord(tile.q, tile.r).neighbors();
  return neighbors.some((nb) => tilesByKey.get(nb.key())?.terrain === "RIVER");
}

/**
 * 화공(火攻) 동남풍 연쇄 확산 계산 (sanguo-slg `fire()` downwind spread 이식)
 * - 기본 1타일, 동남풍(SOUTHEAST_WIND) 또는 강풍(WIND) 시 풍향(+q, -r 방향 우선) 인접 가연성 타일 최대 3칸까지 연쇄 확산
 */
export function resolveFireSpreadTiles(params: {
  readonly originTile: Pick<HexTileEntity, "q" | "r" | "terrain" | "buildingType">;
  readonly tilesByKey: ReadonlyMap<string, Pick<HexTileEntity, "q" | "r" | "terrain" | "buildingType">>;
  readonly weather: BattlefieldWeatherKind;
  readonly floodedKeys?: ReadonlySet<string>;
  readonly maxWindChain?: number;
}): ReadonlyArray<string> {
  const { originTile, tilesByKey, weather, floodedKeys = new Set(), maxWindChain = 3 } = params;
  const originKey = `${originTile.q},${originTile.r}`;
  if (floodedKeys.has(originKey) || !isTileFlammable(originTile)) return [];

  const result: string[] = [originKey];
  if (weather !== "SOUTHEAST_WIND" && weather !== "WIND") {
    return result;
  }

  const visited = new Set<string>([originKey]);
  let curQ = originTile.q;
  let curR = originTile.r;

  for (let depth = 1; depth < maxWindChain; depth++) {
    // 동남풍: 북서쪽(-q 또는 -r) 또는 인접 가연성 타일 우선 탐색
    const candidates = new HexCoord(curQ, curR).neighbors();
    const next = candidates.find((nb) => {
      const k = nb.key();
      if (visited.has(k) || floodedKeys.has(k)) return false;
      const t = tilesByKey.get(k);
      return Boolean(t && isTileFlammable(t));
    });
    if (!next) break;
    const nextKey = next.key();
    visited.add(nextKey);
    result.push(nextKey);
    curQ = next.q;
    curR = next.r;
  }

  return result;
}

/**
 * 지형 계략(화공·수공·매복) 시전 가능 판정 및 효과 산출
 */
export function evaluateTerrainTacticCast(params: {
  readonly tactic: BattlefieldTerrainTactic;
  readonly targetTile: Pick<HexTileEntity, "q" | "r" | "terrain" | "buildingType">;
  readonly tilesByKey: ReadonlyMap<string, Pick<HexTileEntity, "q" | "r" | "terrain" | "buildingType">>;
  readonly weather: BattlefieldWeatherKind;
  readonly floodedKeys?: ReadonlySet<string>;
}): TerrainTacticCastResult {
  const { tactic, targetTile, tilesByKey, weather, floodedKeys = new Set() } = params;
  const key = `${targetTile.q},${targetTile.r}`;

  if (tactic === "FIRE") {
    if (floodedKeys.has(key)) {
      return {
        ok: false,
        reason: "침수(수공) 상태인 타일에는 화공을 시전할 수 없습니다.",
        affectedKeys: [],
        highlightMessage: "",
        durationMs: 0,
        combatEffect: { damageBonusPct: 0, defenderSpeedPenaltyPct: 0, dotPctPerTurn: 0 },
      };
    }
    if (!isTileFlammable(targetTile)) {
      return {
        ok: false,
        reason: "화공은 숲(FOREST)·막사(FORT)·성채(CITY) 타일에만 시전할 수 있습니다.",
        affectedKeys: [],
        highlightMessage: "",
        durationMs: 0,
        combatEffect: { damageBonusPct: 0, defenderSpeedPenaltyPct: 0, dotPctPerTurn: 0 },
      };
    }
    const affected = resolveFireSpreadTiles({
      originTile: targetTile,
      tilesByKey,
      weather,
      floodedKeys,
    });
    return {
      ok: true,
      affectedKeys: affected,
      highlightMessage:
        affected.length > 1
          ? `🔥 동남풍이 불길을 몰아 ${affected.length}개 타일로 화공이 연쇄 확산되었습니다!`
          : "🔥 목표 지점에 화공(火攻)을 시전했습니다!",
      durationMs: 180_000,
      combatEffect: {
        damageBonusPct: 12,
        defenderSpeedPenaltyPct: 0,
        dotPctPerTurn: 6,
      },
    };
  }

  if (tactic === "FLOOD") {
    if (!isAdjacentToRiver(targetTile, tilesByKey)) {
      return {
        ok: false,
        reason: "수공(水攻)은 강(RIVER)에 인접한 제방 타일에서만 시전할 수 있습니다.",
        affectedKeys: [],
        highlightMessage: "",
        durationMs: 0,
        combatEffect: { damageBonusPct: 0, defenderSpeedPenaltyPct: 0, dotPctPerTurn: 0 },
      };
    }
    return {
      ok: true,
      affectedKeys: [key],
      highlightMessage: "🌊 상류 제방을 무너뜨려 수공(水攻)을 발동했습니다! (화염 소멸 · 행군 감속)",
      durationMs: 240_000,
      combatEffect: {
        damageBonusPct: 8,
        defenderSpeedPenaltyPct: 35,
        dotPctPerTurn: 0,
      },
    };
  }

  // AMBUSH (매복)
  if (targetTile.terrain !== "FOREST") {
    return {
      ok: false,
      reason: "매복(埋伏)은 숲(FOREST) 지형에만 설치할 수 있습니다.",
      affectedKeys: [],
      highlightMessage: "",
      durationMs: 0,
      combatEffect: { damageBonusPct: 0, defenderSpeedPenaltyPct: 0, dotPctPerTurn: 0 },
    };
  }

  return {
    ok: true,
    affectedKeys: [key],
    highlightMessage: "🌿 숲속에 매복(埋伏)을 완료했습니다! 적 진입 시 선제 기습 +25%",
    durationMs: 300_000,
    combatEffect: {
      damageBonusPct: 25,
      defenderSpeedPenaltyPct: 0,
      dotPctPerTurn: 0,
    },
  };
}
