import type {
  CityEntity,
  HexTileEntity,
  MarchEntity,
  PlayerEntity,
  SquadEntity,
} from "@/domain/entities/game-models";
import {
  SIEGE_CAMP_IRON_COST,
  type GateDirection,
  type SiegeRallyRole,
} from "./cheongyeol-siege-camp";
import { evaluateCityNightTruce } from "./city-siege-policy";

export type WorldSiegeCampPhase =
  | "FOUNDATION_NEUTRAL"
  | "FOUNDATION_OCCUPIED"
  | "CAMP_BUILT"
  | "DECLARED_COUNTDOWN"
  | "CAPTURED";

export interface WorldDelegatedSiegeSquad {
  readonly squadId: string;
  readonly playerId: string;
  readonly commanderName: string;
  readonly role: SiegeRallyRole;
  readonly power: number;
  readonly siegeValue: number;
  readonly troops: number;
}

export type WorldSiegeEngineKind = "CATAPULT" | "BATTERING_RAM";

export interface WorldSiegeEngineEntry {
  readonly id: string;
  readonly kind: WorldSiegeEngineKind;
  readonly label: string;
  readonly deployedByPlayerId: string;
  readonly deployedAtMs: number;
}

export const MAX_SIEGE_ENGINES_PER_CAMP = 2;

export const SIEGE_ENGINE_SPECS: Readonly<Record<WorldSiegeEngineKind, {
  readonly label: string;
  readonly ironCost: number;
  readonly wallDamageBonusRatio: number;
  readonly wallDefenseCorpsReductionRatio: number;
  readonly description: string;
}>> = {
  CATAPULT: {
    label: "투석차(벽력차)",
    ironCost: 2500,
    wallDamageBonusRatio: 0.4,
    wallDefenseCorpsReductionRatio: 0.25,
    description: "성벽 내구 피해 +40% · 성방군 사전 포격 -25%",
  },
  BATTERING_RAM: {
    label: "충차(공성추)",
    ironCost: 2000,
    wallDamageBonusRatio: 0.55,
    wallDefenseCorpsReductionRatio: 0,
    description: "주둔부대 전멸 후 성벽 내구 피해 +55%",
  },
};

export interface WorldSiegeCampState {
  readonly id: string;
  readonly cityId: string;
  readonly cityName: string;
  readonly cityTier: number;
  readonly direction: GateDirection;
  readonly gateLabel: string;
  readonly gateQ: number;
  readonly gateR: number;
  readonly q: number;
  readonly r: number;
  readonly phase: WorldSiegeCampPhase;
  readonly ownerPlayerId: string | null;
  readonly ownerNickname: string | null;
  readonly ownerAllianceId: string | null;
  readonly occupiedAtMs: number | null;
  readonly declaredAtMs: number | null;
  readonly launchAtMs: number | null;
  readonly cancelCooldownUntilMs: number;
  readonly maxSquadSlots: number;
  readonly delegatedSquads: ReadonlyArray<WorldDelegatedSiegeSquad>;
  readonly deployedEngines?: ReadonlyArray<WorldSiegeEngineEntry>;
  readonly gateMaxDurability: number;
  readonly gateCurrentDurability: number;
  readonly gateMaxGarrisonTroops: number;
  readonly gateGarrisonTroops: number;
}

export const WORLD_SIEGE_FOUNDATION_EXPIRE_MS = 60 * 60 * 1000; // 1시간 내 대영 미건설 시 자동 중립화
export const WORLD_SIEGE_CANCEL_COOLDOWN_MS = 5 * 60 * 1000; // 선전포고 취소 시 5분 재선포 쿨다운
export const WORLD_SIEGE_COUNTDOWN_PRESETS_SEC = [10, 300, 900, 1800] as const;

const GATE_SPECS: ReadonlyArray<{
  readonly direction: GateDirection;
  readonly label: string;
  readonly dq: number;
  readonly dr: number;
}> = [
  { direction: "NORTH", label: "북성문", dq: 0, dr: -1 },
  { direction: "SOUTH", label: "남성문", dq: 0, dr: 1 },
  { direction: "WEST", label: "서성문", dq: -1, dr: 0 },
  { direction: "EAST", label: "동성문", dq: 1, dr: 0 },
];

export function resolveCityGateAndFoundationOffsets(tier: number): {
  readonly gateDist: number;
  readonly foundationDist: number;
  readonly gateMaxDurability: number;
  readonly gateMaxGarrisonTroops: number;
} {
  if (tier <= 1) {
    return {
      gateDist: 3,
      foundationDist: 5,
      gateMaxDurability: 12000,
      gateMaxGarrisonTroops: 36000,
    };
  }
  if (tier === 2) {
    return {
      gateDist: 2,
      foundationDist: 4,
      gateMaxDurability: 6000,
      gateMaxGarrisonTroops: 18000,
    };
  }
  return {
    gateDist: 2,
    foundationDist: 4,
    gateMaxDurability: 3000,
    gateMaxGarrisonTroops: 8000,
  };
}

export interface ResolvedSiegeGateInfo {
  readonly direction: GateDirection;
  readonly gateLabel: string;
  readonly gateQ: number;
  readonly gateR: number;
}

/**
 * 공성 부지/공성 대영 좌표 (q, r)에 대응하는 성벽(성문) 좌표와 방향을 반환한다.
 */
export function resolveSiegeGateForFoundationCoord(
  q: number,
  r: number,
  city: Pick<CityEntity, "tier" | "centerQ" | "centerR">,
  mapSize = 120
): ResolvedSiegeGateInfo | null {
  const spec = resolveCityGateAndFoundationOffsets(city.tier);
  for (const dir of GATE_SPECS) {
    const fq = Math.max(0, Math.min(mapSize - 1, city.centerQ + dir.dq * spec.foundationDist));
    const fr = Math.max(0, Math.min(mapSize - 1, city.centerR + dir.dr * spec.foundationDist));
    if (fq === q && fr === r) {
      return {
        direction: dir.direction,
        gateLabel: dir.label,
        gateQ: Math.max(0, Math.min(mapSize - 1, city.centerQ + dir.dq * spec.gateDist)),
        gateR: Math.max(0, Math.min(mapSize - 1, city.centerR + dir.dr * spec.gateDist)),
      };
    }
  }
  return null;
}

/**
 * 주어진 좌표 (q, r)가 특정 NPC 성채의 4방위 [공성 부지 중심] 좌표 중 하나인지 판정
 * - 서버 행군 검증(command.use-cases.ts)에서 공성 대영 주둔 부대의 성채 직접 공성 출진을 허용하는 데 사용
 */
export function isCoordCitySiegeFoundation(
  q: number,
  r: number,
  city: Pick<CityEntity, "tier" | "centerQ" | "centerR">,
  mapSize = 120
): boolean {
  return resolveSiegeGateForFoundationCoord(q, r, city, mapSize) !== null;
}

export type CityWallDefenseStage =
  | "WALL_GARRISON_ACTIVE"
  | "WALL_GARRISON_CLEARED"
  | "WALL_BREACHED";

export interface CityWallGarrisonUnit {
  readonly id: string;
  readonly label: string;
  readonly troops: number;
  readonly isPlayerSquad: boolean;
}

export interface CityWallGarrisonState {
  readonly stage: CityWallDefenseStage;
  readonly gateQ: number;
  readonly gateR: number;
  readonly gateLabel: string;
  readonly totalWallTroops: number;
  readonly wallSquadCount: number;
  readonly units: ReadonlyArray<CityWallGarrisonUnit>;
}

/**
 * 공성 시작/선전포고 시 성을 지키는 수비부대(NPC 수성 도위 + 성벽 주둔 유저/연맹 부대)의
 * 성벽 주둔 전개 상태를 계산한다.
 * - 1단계(WALL_GARRISON_ACTIVE): 성벽 수비군 생존 -> 주력 공견대로 먼저 격파 필요
 * - 2단계(WALL_GARRISON_CLEARED): 성벽 수비군 전멸 -> 공성 철거대(충차)로 성벽 내구도 집중 파괴
 * - 3단계(WALL_BREACHED): 성벽 내구도 0 -> 성채 함락
 */
export function buildCityWallGarrisonState(params: {
  readonly camp: Pick<
    WorldSiegeCampState,
    "cityId" | "cityName" | "cityTier" | "gateQ" | "gateR" | "gateLabel" | "gateGarrisonTroops" | "gateCurrentDurability"
  >;
  readonly playerWallSquads?: ReadonlyArray<Pick<SquadEntity, "id" | "name" | "troopsCount">>;
}): CityWallGarrisonState {
  const { camp, playerWallSquads = [] } = params;
  const units: CityWallGarrisonUnit[] = [];

  for (const sq of playerWallSquads) {
    if (sq.troopsCount <= 0) continue;
    units.push({
      id: sq.id,
      label: `${sq.name} (성벽 주둔)`,
      troops: sq.troopsCount,
      isPlayerSquad: true,
    });
  }

  if (camp.gateGarrisonTroops > 0) {
    const npcWaveCount = camp.cityTier <= 1 ? 3 : camp.cityTier === 2 ? 2 : 1;
    const perWave = Math.floor(camp.gateGarrisonTroops / npcWaveCount);
    const remainder = camp.gateGarrisonTroops - perWave * npcWaveCount;
    const titles =
      camp.cityTier <= 1
        ? [`${camp.cityName} 금군 제1수비대`, `${camp.cityName} 성벽 궁노수대`, `${camp.cityName} 황성 근위대`]
        : [`${camp.cityName} ${camp.gateLabel} 수성 도위`, `${camp.cityName} 성벽 수비대`];
    for (let i = 0; i < npcWaveCount; i += 1) {
      const troops = perWave + (i === 0 ? remainder : 0);
      if (troops <= 0) continue;
      units.push({
        id: `npc-wall-${camp.cityId}-${i + 1}`,
        label: titles[i] ?? `${camp.cityName} 성벽 수비 제${i + 1}대`,
        troops,
        isPlayerSquad: false,
      });
    }
  }

  const totalWallTroops = units.reduce((acc, u) => acc + u.troops, 0);
  const stage: CityWallDefenseStage =
    camp.gateCurrentDurability <= 0
      ? "WALL_BREACHED"
      : totalWallTroops > 0
        ? "WALL_GARRISON_ACTIVE"
        : "WALL_GARRISON_CLEARED";

  return {
    stage,
    gateQ: camp.gateQ,
    gateR: camp.gateR,
    gateLabel: camp.gateLabel,
    totalWallTroops,
    wallSquadCount: units.length,
    units,
  };
}

export interface BuildWorldSiegeFoundationsOptions {
  readonly tilesByKey?: ReadonlyMap<string, Pick<HexTileEntity, "ownerPlayerId" | "ownerAllianceId">>;
  readonly playersById?: ReadonlyMap<string, Pick<PlayerEntity, "id" | "nickname" | "allianceId">>;
}

/**
 * 월드맵 모든 NPC 성채에 대해 4방위(북/남/서/동성문) 공성 부지 중심(攻城大营地基) 생성
 * - 실제 월드맵 타일 소유권(tilesByKey)과 성채 실서버 수비군/내구도(city)를 SSOT로 동기화한다.
 */
export function buildWorldSiegeFoundations(
  cities: ReadonlyArray<
    Pick<
      CityEntity,
      | "id"
      | "name"
      | "tier"
      | "centerQ"
      | "centerR"
      | "status"
      | "ownerPlayerId"
      | "ownerAllianceId"
    > & {
      readonly garrisonPower?: number;
      readonly currentDurability?: number;
      readonly maxDurability?: number;
    }
  >,
  overridesById: Readonly<Record<string, WorldSiegeCampState>> = {},
  mapSize = 120,
  options?: BuildWorldSiegeFoundationsOptions
): ReadonlyArray<WorldSiegeCampState> {
  const result: WorldSiegeCampState[] = [];
  const tilesByKey = options?.tilesByKey;
  const playersById = options?.playersById;

  for (const city of cities) {
    const spec = resolveCityGateAndFoundationOffsets(city.tier);
    const liveMaxDurability = city.maxDurability ?? spec.gateMaxDurability;
    const liveCurDurability =
      city.status === "DONATED"
        ? 0
        : city.currentDurability !== undefined
          ? city.currentDurability
          : spec.gateMaxDurability;
    const liveGarrison =
      city.status === "DONATED"
        ? 0
        : city.garrisonPower !== undefined
          ? city.garrisonPower
          : spec.gateMaxGarrisonTroops;

    for (const dir of GATE_SPECS) {
      const gateQ = Math.max(0, Math.min(mapSize - 1, city.centerQ + dir.dq * spec.gateDist));
      const gateR = Math.max(0, Math.min(mapSize - 1, city.centerR + dir.dr * spec.gateDist));
      const q = Math.max(0, Math.min(mapSize - 1, city.centerQ + dir.dq * spec.foundationDist));
      const r = Math.max(0, Math.min(mapSize - 1, city.centerR + dir.dr * spec.foundationDist));
      const id = `${city.id}:${dir.direction}`;
      const existing = overridesById[id];

      if (city.status === "DONATED") {
        result.push({
          id,
          cityId: city.id,
          cityName: city.name,
          cityTier: city.tier,
          direction: dir.direction,
          gateLabel: dir.label,
          gateQ,
          gateR,
          q,
          r,
          phase: "CAPTURED",
          ownerPlayerId: city.ownerPlayerId,
          ownerNickname: city.ownerPlayerId ? (playersById?.get(city.ownerPlayerId)?.nickname ?? null) : null,
          ownerAllianceId: city.ownerAllianceId,
          occupiedAtMs: existing?.occupiedAtMs ?? null,
          declaredAtMs: null,
          launchAtMs: null,
          cancelCooldownUntilMs: 0,
          maxSquadSlots: 30,
          delegatedSquads: [],
          gateMaxDurability: liveMaxDurability,
          gateCurrentDurability: 0,
          gateMaxGarrisonTroops: Math.max(spec.gateMaxGarrisonTroops, liveGarrison),
          gateGarrisonTroops: 0,
        });
        continue;
      }

      // 실타일 소유권 동기화: tilesByKey가 주어지면 실제 타일 점령 여부로 부지 소유권 판정!
      if (tilesByKey) {
        const liveTile = tilesByKey.get(`${q},${r}`);
        const liveOwnerId = liveTile?.ownerPlayerId ?? null;
        const liveAllianceId = liveTile?.ownerAllianceId ?? null;
        if (!liveOwnerId) {
          // 타일이 중립이면 공성 부지도 반드시 중립 (월드 리셋/토지 포기 시 자동 초기화)
          result.push({
            id,
            cityId: city.id,
            cityName: city.name,
            cityTier: city.tier,
            direction: dir.direction,
            gateLabel: dir.label,
            gateQ,
            gateR,
            q,
            r,
            phase: "FOUNDATION_NEUTRAL",
            ownerPlayerId: null,
            ownerNickname: null,
            ownerAllianceId: null,
            occupiedAtMs: null,
            declaredAtMs: null,
            launchAtMs: null,
            cancelCooldownUntilMs: 0,
            maxSquadSlots: 30,
            delegatedSquads: [],
            gateMaxDurability: liveMaxDurability,
            gateCurrentDurability: liveCurDurability,
            gateMaxGarrisonTroops: Math.max(spec.gateMaxGarrisonTroops, liveGarrison),
            gateGarrisonTroops: liveGarrison,
          });
          continue;
        }

        const sameOwnerAsExisting =
          Boolean(existing) &&
          (existing!.ownerPlayerId === liveOwnerId ||
            (Boolean(liveAllianceId) && existing!.ownerAllianceId === liveAllianceId));
        const liveOwnerNickname =
          playersById?.get(liveOwnerId)?.nickname ??
          (sameOwnerAsExisting ? existing?.ownerNickname : null) ??
          "군주";

        if (
          sameOwnerAsExisting &&
          existing &&
          (existing.phase === "CAMP_BUILT" || existing.phase === "DECLARED_COUNTDOWN")
        ) {
          result.push({
            ...existing,
            cityName: city.name,
            cityTier: city.tier,
            gateQ,
            gateR,
            q,
            r,
            ownerPlayerId: liveOwnerId,
            ownerNickname: liveOwnerNickname,
            ownerAllianceId: liveAllianceId,
            gateMaxDurability: liveMaxDurability,
            gateCurrentDurability: liveCurDurability,
            gateMaxGarrisonTroops: Math.max(spec.gateMaxGarrisonTroops, liveGarrison),
            gateGarrisonTroops: liveGarrison,
          });
        } else {
          // 실타일을 방금 점령했거나(또는 적군이 빼앗음) -> FOUNDATION_OCCUPIED 상태!
          result.push({
            id,
            cityId: city.id,
            cityName: city.name,
            cityTier: city.tier,
            direction: dir.direction,
            gateLabel: dir.label,
            gateQ,
            gateR,
            q,
            r,
            phase: "FOUNDATION_OCCUPIED",
            ownerPlayerId: liveOwnerId,
            ownerNickname: liveOwnerNickname,
            ownerAllianceId: liveAllianceId,
            occupiedAtMs: sameOwnerAsExisting ? existing?.occupiedAtMs ?? null : null,
            declaredAtMs: null,
            launchAtMs: null,
            cancelCooldownUntilMs: sameOwnerAsExisting ? existing?.cancelCooldownUntilMs ?? 0 : 0,
            maxSquadSlots: 30,
            delegatedSquads: [],
            gateMaxDurability: liveMaxDurability,
            gateCurrentDurability: liveCurDurability,
            gateMaxGarrisonTroops: Math.max(spec.gateMaxGarrisonTroops, liveGarrison),
            gateGarrisonTroops: liveGarrison,
          });
        }
        continue;
      }

      if (existing) {
        result.push({
          ...existing,
          cityName: city.name,
          cityTier: city.tier,
          gateQ,
          gateR,
          q,
          r,
          gateMaxDurability: liveMaxDurability,
          gateCurrentDurability: liveCurDurability,
          gateMaxGarrisonTroops: Math.max(spec.gateMaxGarrisonTroops, liveGarrison),
          gateGarrisonTroops: liveGarrison,
        });
      } else {
        result.push({
          id,
          cityId: city.id,
          cityName: city.name,
          cityTier: city.tier,
          direction: dir.direction,
          gateLabel: dir.label,
          gateQ,
          gateR,
          q,
          r,
          phase: "FOUNDATION_NEUTRAL",
          ownerPlayerId: null,
          ownerNickname: null,
          ownerAllianceId: null,
          occupiedAtMs: null,
          declaredAtMs: null,
          launchAtMs: null,
          cancelCooldownUntilMs: 0,
          maxSquadSlots: 30,
          delegatedSquads: [],
          gateMaxDurability: liveMaxDurability,
          gateCurrentDurability: liveCurDurability,
          gateMaxGarrisonTroops: Math.max(spec.gateMaxGarrisonTroops, liveGarrison),
          gateGarrisonTroops: liveGarrison,
        });
      }
    }
  }
  return result;
}

export type DelegatedSquadLiveStatus = "ARRIVED" | "EN_ROUTE" | "ATTACKING" | "AWAY";

export interface ResolvedDelegatedSquadStatus {
  readonly entry: WorldDelegatedSiegeSquad;
  readonly status: DelegatedSquadLiveStatus;
  readonly arrivesAtIso: string | null;
}

export interface WorldSiegeRallyLiveSummary {
  readonly items: ReadonlyArray<ResolvedDelegatedSquadStatus>;
  readonly arrivedCount: number;
  readonly enRouteCount: number;
  readonly attackingCount: number;
  readonly arrivedMainSquadIds: ReadonlyArray<string>;
  readonly arrivedDemoSquadIds: ReadonlyArray<string>;
}

/**
 * 공성 대영에 위탁된 부대들의 실제 물리적 집결 상태(이동 중 / 대영 도착·주둔 완료 / 공성 출진 중) 판정
 */
export function resolveDelegatedSquadStatuses(
  camp: Pick<WorldSiegeCampState, "q" | "r" | "delegatedSquads">,
  squads: ReadonlyArray<Pick<SquadEntity, "id" | "status" | "currentQ" | "currentR">>,
  activeMarches: ReadonlyArray<
    Pick<MarchEntity, "squadId" | "status" | "targetQ" | "targetR" | "arrivesAt" | "actionType">
  >
): WorldSiegeRallyLiveSummary {
  const squadById = new Map(squads.map((s) => [s.id, s]));
  const activeMarchBySquadId = new Map(
    activeMarches
      .filter((m) => m.status === "MARCHING")
      .map((m) => [m.squadId, m])
  );

  const items: ResolvedDelegatedSquadStatus[] = [];
  let arrivedCount = 0;
  let enRouteCount = 0;
  let attackingCount = 0;
  const arrivedMainSquadIds: string[] = [];
  const arrivedDemoSquadIds: string[] = [];

  for (const entry of camp.delegatedSquads) {
    const sq = squadById.get(entry.squadId);
    const march = activeMarchBySquadId.get(entry.squadId);

    if (march && march.targetQ === camp.q && march.targetR === camp.r) {
      enRouteCount += 1;
      items.push({ entry, status: "EN_ROUTE", arrivesAtIso: march.arrivesAt });
    } else if (march && march.actionType === "SIEGE") {
      attackingCount += 1;
      items.push({ entry, status: "ATTACKING", arrivesAtIso: march.arrivesAt });
    } else if (sq && sq.status === "GARRISONED" && sq.currentQ === camp.q && sq.currentR === camp.r) {
      arrivedCount += 1;
      if (entry.role === "ASSAULT_MAIN") arrivedMainSquadIds.push(entry.squadId);
      else arrivedDemoSquadIds.push(entry.squadId);
      items.push({ entry, status: "ARRIVED", arrivesAtIso: null });
    } else {
      items.push({ entry, status: "AWAY", arrivesAtIso: null });
    }
  }

  return {
    items,
    arrivedCount,
    enRouteCount,
    attackingCount,
    arrivedMainSquadIds,
    arrivedDemoSquadIds,
  };
}

/** 1단계: 공성 부지 중심(수비군 100×1) 점령 */
export function occupySiegeFoundation(
  camp: WorldSiegeCampState,
  player: Pick<PlayerEntity, "id" | "nickname" | "allianceId">,
  nowMs: number
): { readonly ok: boolean; readonly camp: WorldSiegeCampState; readonly reason?: string } {
  if (camp.phase === "CAPTURED") {
    return { ok: false, camp, reason: "이미 함락된 성채의 공성 부지입니다." };
  }
  if (camp.phase === "DECLARED_COUNTDOWN") {
    return { ok: false, camp, reason: "선전포고가 진행 중인 공성 대영은 점령할 수 없습니다." };
  }
  if (camp.ownerPlayerId === player.id && camp.phase !== "FOUNDATION_NEUTRAL") {
    return { ok: false, camp, reason: "이미 점령한 공성 부지입니다." };
  }
  return {
    ok: true,
    camp: {
      ...camp,
      phase: "FOUNDATION_OCCUPIED",
      ownerPlayerId: player.id,
      ownerNickname: player.nickname,
      ownerAllianceId: player.allianceId,
      occupiedAtMs: nowMs,
      declaredAtMs: null,
      launchAtMs: null,
      delegatedSquads: [],
    },
  };
}

/** 2단계: 점령한 공성 부지 위에 [공성 대영] 축성 */
export function buildSiegeCampOnOccupiedFoundation(params: {
  readonly camp: WorldSiegeCampState;
  readonly player: Pick<PlayerEntity, "id" | "allianceId">;
  readonly availableIron: number;
  readonly freeForDev?: boolean;
}): {
  readonly ok: boolean;
  readonly camp: WorldSiegeCampState;
  readonly ironCost: number;
  readonly reason?: string;
} {
  const { camp, player, availableIron, freeForDev = false } = params;
  if (camp.phase !== "FOUNDATION_OCCUPIED") {
    return {
      ok: false,
      camp,
      ironCost: 0,
      reason: "공성 부지를 먼저 점령해야 공성 대영을 건설할 수 있습니다.",
    };
  }
  const sameSide =
    camp.ownerPlayerId === player.id ||
    (Boolean(player.allianceId) && camp.ownerAllianceId === player.allianceId);
  if (!sameSide) {
    return {
      ok: false,
      camp,
      ironCost: 0,
      reason: "본인 또는 소속 연맹이 점령한 공성 부지에서만 대영을 건설할 수 있습니다.",
    };
  }
  const ironCost = freeForDev ? 0 : SIEGE_CAMP_IRON_COST;
  if (availableIron < ironCost) {
    return {
      ok: false,
      camp,
      ironCost,
      reason: `철광이 부족합니다 (필요 ${ironCost.toLocaleString()}, 보유 ${availableIron.toLocaleString()})`,
    };
  }
  return {
    ok: true,
    ironCost,
    camp: {
      ...camp,
      phase: "CAMP_BUILT",
    },
  };
}

/** 3단계: 공성 대영 완성 후 [선전포고] + 예약 카운트다운 설정 (야간 휴전 01~09시 보호 지원) */
export function declareWorldCitySiege(params: {
  readonly camp: WorldSiegeCampState;
  readonly player: Pick<PlayerEntity, "id" | "allianceId">;
  readonly countdownSeconds: number;
  readonly nowMs: number;
  readonly enforceNightTruce?: boolean;
  readonly bypassNightTruceForDev?: boolean;
}): { readonly ok: boolean; readonly camp: WorldSiegeCampState; readonly reason?: string } {
  const {
    camp,
    player,
    countdownSeconds,
    nowMs,
    enforceNightTruce = false,
    bypassNightTruceForDev = false,
  } = params;
  if (camp.phase !== "CAMP_BUILT") {
    return { ok: false, camp, reason: "공성 대영이 완성된 상태에서만 선전포고할 수 있습니다." };
  }
  const sameSide =
    camp.ownerPlayerId === player.id ||
    (Boolean(player.allianceId) && camp.ownerAllianceId === player.allianceId);
  if (!sameSide) {
    return { ok: false, camp, reason: "본인 또는 소속 연맹의 공성 대영에서만 선전포고할 수 있습니다." };
  }
  if (enforceNightTruce) {
    const truce = evaluateCityNightTruce(nowMs, { bypassForDev: bypassNightTruceForDev });
    if (truce.isBlocked) {
      return { ok: false, camp, reason: truce.reason };
    }
  }
  if (nowMs < camp.cancelCooldownUntilMs) {
    const remainSec = Math.ceil((camp.cancelCooldownUntilMs - nowMs) / 1000);
    return {
      ok: false,
      camp,
      reason: `선전포고 취소 재선포 쿨다운 중입니다 (${remainSec}초 남음).`,
    };
  }
  const clampedSec = Math.max(5, Math.min(3600, Math.round(countdownSeconds)));
  return {
    ok: true,
    camp: {
      ...camp,
      phase: "DECLARED_COUNTDOWN",
      declaredAtMs: nowMs,
      launchAtMs: nowMs + clampedSec * 1000,
    },
  };
}

/** 레드팀 방어: 선전포고 취소 시 5분 재선포 쿨다운 강제 */
export function cancelWorldCitySiege(params: {
  readonly camp: WorldSiegeCampState;
  readonly player: Pick<PlayerEntity, "id" | "allianceId">;
  readonly nowMs: number;
}): { readonly ok: boolean; readonly camp: WorldSiegeCampState; readonly reason?: string } {
  const { camp, player, nowMs } = params;
  if (camp.phase !== "DECLARED_COUNTDOWN") {
    return { ok: false, camp, reason: "진행 중인 선전포고가 없습니다." };
  }
  const sameSide =
    camp.ownerPlayerId === player.id ||
    (Boolean(player.allianceId) && camp.ownerAllianceId === player.allianceId);
  if (!sameSide) {
    return { ok: false, camp, reason: "선전포고를 취소할 권한이 없습니다." };
  }
  return {
    ok: true,
    camp: {
      ...camp,
      phase: "CAMP_BUILT",
      declaredAtMs: null,
      launchAtMs: null,
      cancelCooldownUntilMs: nowMs + WORLD_SIEGE_CANCEL_COOLDOWN_MS,
      delegatedSquads: [],
    },
  };
}

/** 4단계: 공성 대영 위탁 집결 (주력 공견대 vs 공성 철거대 2역할 분리, 중복 방지) */
export function delegateSquadToWorldSiegeCamp(params: {
  readonly camp: WorldSiegeCampState;
  readonly squad: Pick<SquadEntity, "id" | "playerId" | "name" | "troopsCount" | "troopType">;
  readonly commanderName: string;
  readonly role: SiegeRallyRole;
}): { readonly ok: boolean; readonly camp: WorldSiegeCampState; readonly reason?: string } {
  const { camp, squad, commanderName, role } = params;
  if (camp.phase !== "DECLARED_COUNTDOWN" && camp.phase !== "CAMP_BUILT") {
    return { ok: false, camp, reason: "공성 대영 완성 또는 선전포고 상태에서만 부대를 위탁할 수 있습니다." };
  }
  if (squad.troopsCount < 100) {
    return { ok: false, camp, reason: "병력이 100명 이상인 부대만 위탁 집결할 수 있습니다." };
  }
  const withoutDup = camp.delegatedSquads.filter((s) => s.squadId !== squad.id);
  if (withoutDup.length >= camp.maxSquadSlots) {
    return { ok: false, camp, reason: `공성 대영 위탁 한도(${camp.maxSquadSlots}부대)에 도달했습니다.` };
  }
  const power = Math.max(100, squad.troopsCount);
  const siegeMultiplier = squad.troopType === "SIEGE" ? 1.85 : role === "SIEGE_DEMOLITION" ? 1.25 : 0.7;
  const siegeValue = Math.max(80, Math.round(squad.troopsCount * 0.32 * siegeMultiplier));
  const nextEntry: WorldDelegatedSiegeSquad = {
    squadId: squad.id,
    playerId: squad.playerId,
    commanderName: commanderName || squad.name,
    role,
    power,
    siegeValue,
    troops: squad.troopsCount,
  };
  return {
    ok: true,
    camp: {
      ...camp,
      delegatedSquads: [...withoutDup, nextEntry],
    },
  };
}

export interface WorldSiegeWaveResult {
  readonly ok: boolean;
  readonly camp: WorldSiegeCampState;
  readonly captured: boolean;
  readonly defendersKilled: number;
  readonly wallDamageDealt: number;
  readonly totalSquadsLaunched: number;
  readonly summary: string;
  readonly reason?: string;
}

/** 5단계: 카운트다운 종료(또는 즉시 개시) 시 위탁 부대 일제 공성 결산 */
export function resolveWorldSiegeCampWave(params: {
  readonly camp: WorldSiegeCampState;
  readonly nowMs: number;
  readonly forceNow?: boolean;
}): WorldSiegeWaveResult {
  const { camp, nowMs, forceNow = false } = params;
  if (camp.phase !== "DECLARED_COUNTDOWN") {
    return {
      ok: false,
      camp,
      captured: false,
      defendersKilled: 0,
      wallDamageDealt: 0,
      totalSquadsLaunched: 0,
      summary: "",
      reason: "선전포고 진행 중인 공성 대영이 아닙니다.",
    };
  }
  if (!forceNow && camp.launchAtMs !== null && nowMs < camp.launchAtMs) {
    return {
      ok: false,
      camp,
      captured: false,
      defendersKilled: 0,
      wallDamageDealt: 0,
      totalSquadsLaunched: 0,
      summary: "",
      reason: "아직 공성 개시 시각이 도래하지 않았습니다.",
    };
  }
  if (camp.delegatedSquads.length === 0) {
    return {
      ok: true,
      camp: {
        ...camp,
        phase: "CAMP_BUILT",
        declaredAtMs: null,
        launchAtMs: null,
      },
      captured: false,
      defendersKilled: 0,
      wallDamageDealt: 0,
      totalSquadsLaunched: 0,
      summary: `${camp.cityName} ${camp.gateLabel} 공성 개시 시각에 위탁된 부대가 없어 공성이 자동 해제되었습니다.`,
    };
  }

  const mainSquads = camp.delegatedSquads.filter((s) => s.role === "ASSAULT_MAIN");
  const demoSquads = camp.delegatedSquads.filter((s) => s.role === "SIEGE_DEMOLITION");

  const mainAttackPower = mainSquads.reduce((acc, s) => acc + s.power, 0);
  const demoAttackPower = demoSquads.reduce((acc, s) => acc + Math.round(s.power * 0.45), 0);
  const totalAntiGarrison = mainAttackPower + demoAttackPower;

  const defendersKilled = Math.min(camp.gateGarrisonTroops, Math.round(totalAntiGarrison * 0.95));
  const nextGarrison = Math.max(0, camp.gateGarrisonTroops - defendersKilled);

  const engineBonuses = getSiegeCampEngineBonuses(camp);
  let wallDamageDealt = 0;
  if (nextGarrison === 0) {
    // 수비군 전멸 시 철거대 100% + 주력대 잔여 화력에 배치된 투석차/충차 배율 반영
    const demoSiege = demoSquads.reduce((acc, s) => acc + s.siegeValue, 0);
    const mainOverflowSiege = mainSquads.reduce((acc, s) => acc + Math.round(s.siegeValue * 0.75), 0);
    const boostedWallDamage = Math.round((demoSiege + mainOverflowSiege) * engineBonuses.wallDamageMultiplier);
    wallDamageDealt = Math.min(camp.gateCurrentDurability, boostedWallDamage);
  }
  const nextDurability = Math.max(0, camp.gateCurrentDurability - wallDamageDealt);
  const captured = nextDurability <= 0;

  const nextCamp: WorldSiegeCampState = {
    ...camp,
    phase: captured ? "CAPTURED" : "CAMP_BUILT",
    declaredAtMs: null,
    launchAtMs: null,
    delegatedSquads: [],
    gateGarrisonTroops: nextGarrison,
    gateCurrentDurability: nextDurability,
  };

  const summary = captured
    ? `👑 ${camp.cityName} ${camp.gateLabel} 함락! (${camp.delegatedSquads.length}부대 일제 공성 · 수비군 -${defendersKilled.toLocaleString()} · 성문 내구도 -${wallDamageDealt.toLocaleString()})`
    : nextGarrison > 0
      ? `⚔️ ${camp.cityName} ${camp.gateLabel} 1차 공성 웨이브! 수비군 -${defendersKilled.toLocaleString()} (잔여 ${nextGarrison.toLocaleString()}명)`
      : `🔨 ${camp.cityName} ${camp.gateLabel} 수비군 격파 완료! 성문 내구도 -${wallDamageDealt.toLocaleString()} (잔여 ${nextDurability.toLocaleString()}/${camp.gateMaxDurability.toLocaleString()})`;

  return {
    ok: true,
    camp: nextCamp,
    captured,
    defendersKilled,
    wallDamageDealt,
    totalSquadsLaunched: camp.delegatedSquads.length,
    summary,
  };
}

/** 레드팀 방어: 공성 부지 점령 후 1시간 내 대영 미건설 시 자동 중립화 */
export function sweepExpiredSiegeFoundations(
  overridesById: Readonly<Record<string, WorldSiegeCampState>>,
  nowMs: number
): {
  readonly next: Record<string, WorldSiegeCampState>;
  readonly expiredCount: number;
} {
  const next: Record<string, WorldSiegeCampState> = {};
  let expiredCount = 0;
  for (const [id, camp] of Object.entries(overridesById)) {
    if (
      camp.phase === "FOUNDATION_OCCUPIED" &&
      camp.occupiedAtMs !== null &&
      nowMs - camp.occupiedAtMs >= WORLD_SIEGE_FOUNDATION_EXPIRE_MS
    ) {
      expiredCount += 1;
      continue;
    }
    next[id] = camp;
  }
  return { next, expiredCount };
}

/** 공성 대영에 배치된 투석차·충차 보너스 집계 (레드팀 방어: 대영당 최대 2기, 성방군 감소 최대 50%) */
export function getSiegeCampEngineBonuses(
  camp: Pick<WorldSiegeCampState, "deployedEngines">
): {
  readonly catapultCount: number;
  readonly ramCount: number;
  readonly totalCount: number;
  readonly maxEngines: number;
  readonly wallDamageMultiplier: number;
  readonly wallDefenseCorpsReductionRatio: number;
} {
  const engines = camp.deployedEngines ?? [];
  let catapultCount = 0;
  let ramCount = 0;
  let wallDamageBonus = 0;
  let corpsReduction = 0;
  for (const eng of engines) {
    const spec = SIEGE_ENGINE_SPECS[eng.kind];
    if (eng.kind === "CATAPULT") catapultCount += 1;
    else ramCount += 1;
    wallDamageBonus += spec.wallDamageBonusRatio;
    corpsReduction += spec.wallDefenseCorpsReductionRatio;
  }
  return {
    catapultCount,
    ramCount,
    totalCount: engines.length,
    maxEngines: MAX_SIEGE_ENGINES_PER_CAMP,
    wallDamageMultiplier: Number((1 + wallDamageBonus).toFixed(2)),
    wallDefenseCorpsReductionRatio: Math.min(0.5, Number(corpsReduction.toFixed(2))),
  };
}

/** 공성 대영에 투석차(벽력차) 또는 충차(공성추) 배치 (대영당 최대 2기 제한) */
export function deploySiegeEngineAtCamp(params: {
  readonly camp: WorldSiegeCampState;
  readonly player: Pick<PlayerEntity, "id" | "allianceId">;
  readonly kind: WorldSiegeEngineKind;
  readonly availableIron: number;
  readonly freeForDev?: boolean;
  readonly nowMs: number;
}): {
  readonly ok: boolean;
  readonly camp: WorldSiegeCampState;
  readonly ironCost: number;
  readonly reason?: string;
} {
  const { camp, player, kind, availableIron, freeForDev = false, nowMs } = params;
  if (camp.phase !== "CAMP_BUILT" && camp.phase !== "DECLARED_COUNTDOWN") {
    return {
      ok: false,
      camp,
      ironCost: 0,
      reason: "공성 대영이 축성된 상태에서만 투석차·충차를 배치할 수 있습니다.",
    };
  }
  const sameSide =
    camp.ownerPlayerId === player.id ||
    (Boolean(player.allianceId) && camp.ownerAllianceId === player.allianceId);
  if (!sameSide) {
    return {
      ok: false,
      camp,
      ironCost: 0,
      reason: "아군 공성 대영에만 공성 병기를 배치할 수 있습니다.",
    };
  }
  const currentEngines = camp.deployedEngines ?? [];
  if (currentEngines.length >= MAX_SIEGE_ENGINES_PER_CAMP) {
    return {
      ok: false,
      camp,
      ironCost: 0,
      reason: `공성 대영당 공성 병기는 최대 ${MAX_SIEGE_ENGINES_PER_CAMP}기까지 배치할 수 있습니다.`,
    };
  }
  const spec = SIEGE_ENGINE_SPECS[kind];
  const ironCost = freeForDev ? 0 : spec.ironCost;
  if (availableIron < ironCost) {
    return {
      ok: false,
      camp,
      ironCost,
      reason: `철광이 부족합니다 (필요 ${ironCost.toLocaleString()}, 보유 ${availableIron.toLocaleString()}).`,
    };
  }
  const nextEngine: WorldSiegeEngineEntry = {
    id: `${camp.id}:${kind}:${currentEngines.length + 1}`,
    kind,
    label: spec.label,
    deployedByPlayerId: player.id,
    deployedAtMs: nowMs,
  };
  return {
    ok: true,
    ironCost,
    camp: {
      ...camp,
      deployedEngines: [...currentEngines, nextEngine],
    },
  };
}
