import type {
  CityEntity,
  HexTileEntity,
  PlayerEntity,
} from "@/domain/entities/game-models";
import type { BuffCityState, FactionSide } from "@/domain/services/arena-tournament.service";
import { BUFF_CITY_SPECS, LANE_LABELS } from "@/domain/services/faction-lane-buff.service";
import {
  DEFAULT_3LANE_CONFIG,
  getAoiChunkCoord,
  resolveMountain3LaneTile,
  type Mountain3LaneCityNode,
  type Mountain3LaneMapConfig,
} from "@/domain/services/mountain-3lane-map.service";
import { DEFAULT_TILE_DEFENDER_POWER_BY_LEVEL } from "@/domain/services/player-loop-config";

export const THREE_LANE_BLUE_LORD_ID = "three-lane-blue-lord";
export const THREE_LANE_RED_LORD_ID = "three-lane-red-lord";
/** 내 주성 전용 좌표 (청진영 핵심성 10,108과 겹치지 않는 본진 평야 회랑 — 2×2 주성 상시 렌더링 보장) */
export const THREE_LANE_MY_HOME_COORD = { q: 16, r: 102 } as const;
/** 첫 접속 시 내 주성(16,102) 정중앙 즉시 포커스 */
export const THREE_LANE_INITIAL_FOCUS = { q: THREE_LANE_MY_HOME_COORD.q, r: THREE_LANE_MY_HOME_COORD.r, zoom: 1.08 } as const;

/** 청/홍 진영 대표 군주를 플레이어 목록에 병합 (성채·영토 색상 자동 매핑) */
export function buildThreeLaneWorldPlayers(params: {
  readonly basePlayers: ReadonlyArray<PlayerEntity>;
  readonly myPlayer: PlayerEntity | null;
  readonly seasonId: string;
  readonly myHomeCoord?: { readonly q: number; readonly r: number };
}): ReadonlyArray<PlayerEntity> {
  const zeroRes = { food: 0, wood: 0, iron: 0, stone: 0, gold: 0 };
  const baseBuildings = {
    hall: 5,
    barracks: 5,
    wall: 5,
    farm: 5,
    lumber: 5,
    iron_mine: 5,
    quarry: 5,
    warehouse: 5,
  };
  const nowIso = new Date().toISOString();

  const blueCore = { q: 10, r: 108 };
  const redCore = { q: 108, r: 10 };

  const blueLord: PlayerEntity = {
    id: THREE_LANE_BLUE_LORD_ID,
    seasonId: params.seasonId,
    userId: null,
    nickname: "청진영 연합군",
    factionType: "USER",
    allianceId: params.myPlayer?.allianceId ?? "blue-coalition",
    colorHex: "#38BDF8",
    homeQ: blueCore.q,
    homeR: blueCore.r,
    resources: zeroRes,
    hourlyRates: zeroRes,
    storageCap: 50000,
    reserveTroops: 3000,
    maxReserveTroops: 5000,
    woundedTroops: 0,
    fameMaxTiles: 100,
    buildings: baseBuildings,
    gachaPityCount: 0,
    claimedQuests: [],
    lastFreeSummonAt: null,
    policyCode: "STRONG_ARMY",
    lastExpeditionAt: null,
    tacticPoints: 0,
    lastSyncedAt: nowIso,
    newbieShieldUntil: nowIso,
  };

  const redLord: PlayerEntity = {
    ...blueLord,
    id: THREE_LANE_RED_LORD_ID,
    nickname: "홍진영 연합군",
    factionType: "USER",
    allianceId: "red-coalition",
    colorHex: "#F87171",
    homeQ: redCore.q,
    homeR: redCore.r,
  };

  // 내 주성은 이전/재기 동적 좌표(기본 16,102)에 배치해 core-blue와 겹쳐 숨겨지는 문제 원천 차단
  const targetHome = params.myHomeCoord ?? THREE_LANE_MY_HOME_COORD;
  const normalizedBase = params.basePlayers.map((p) =>
    params.myPlayer && p.id === params.myPlayer.id
      ? { ...p, homeQ: targetHome.q, homeR: targetHome.r }
      : p
  );

  return [...normalizedBase, blueLord, redLord];
}

/** 17개 3라인 성채를 메인 캔버스 CityEntity[]로 변환 */
export function buildThreeLaneCityEntities(params: {
  readonly cities: ReadonlyArray<Mountain3LaneCityNode>;
  readonly cityOwners: Readonly<Record<string, FactionSide | null>>;
  readonly buffCities: ReadonlyArray<BuffCityState>;
  readonly myPlayerId: string | null;
  readonly myAllianceId: string | null;
  readonly seasonId: string;
}): ReadonlyArray<CityEntity> {
  const buffByCityId = new Map(params.buffCities.map((b) => [b.cityId, b]));

  const nowIso = new Date().toISOString();
  return params.cities.map((c) => {
    const ownerSide = params.cityOwners[c.id] ?? c.initialOwnerSide;
    const ownerPlayerId =
      ownerSide === "BLUE"
        ? params.myPlayerId ?? THREE_LANE_BLUE_LORD_ID
        : ownerSide === "RED"
          ? THREE_LANE_RED_LORD_ID
          : null;
    const ownerAllianceId =
      ownerSide === "BLUE"
        ? params.myAllianceId ?? "blue-coalition"
        : ownerSide === "RED"
          ? "red-coalition"
          : null;
    const buffState = c.isBuffCity ? buffByCityId.get(c.id) : null;
    const activeBuffText = buffState?.activeBuff
      ? `★ ${BUFF_CITY_SPECS[buffState.activeBuff].shortLabel}`
      : c.isBuffCity
        ? "★ 버프성"
        : c.kind === "CORE"
          ? "핵심성 (본진)"
          : c.lane !== "CORE"
            ? `${LANE_LABELS[c.lane]} 라인`
            : "핵심성";

    const tier = c.kind === "CORE" ? 1 : c.isBuffCity ? 2 : 3;
    const maxDurability = c.kind === "CORE" ? 10000 : c.isBuffCity ? 4500 : 2500;
    const garrison = c.kind === "CORE" ? 3200 : c.isBuffCity ? 1800 : 1200;

    return {
      id: c.id,
      seasonId: params.seasonId,
      code: c.id.toUpperCase(),
      name: c.isBuffCity ? `★ ${c.name}` : c.name,
      tier,
      centerQ: c.q,
      centerR: c.r,
      regionName: activeBuffText,
      maxDurability,
      currentDurability: maxDurability,
      garrisonPower: garrison,
      maxGarrisonPower: garrison,
      ownerPlayerId,
      ownerAllianceId,
      status: ownerSide ? "HOLDING" : "OPEN",
      siegeOpensAt: nowIso,
      occupiedAt: null,
      holdEndsAt: null,
      holdConfirmedAt: null,
      convoyProgress: 0,
      convoyTarget: 100,
      bounty: null,
    };
  });
}

/** 단일 좌표 (q, r)에 대한 3라인 산맥 HexTileEntity 즉시 산출 (클릭 인스펙터용) */
export function resolveSingleThreeLaneHexTile(params: {
  readonly q: number;
  readonly r: number;
  readonly seasonId: string;
  readonly cities: ReadonlyArray<Mountain3LaneCityNode>;
  readonly cityOwners: Readonly<Record<string, FactionSide | null>>;
  readonly myPlayerId: string | null;
  readonly myAllianceId: string | null;
  readonly config?: Mountain3LaneMapConfig;
  readonly snapshotTileByKey?: ReadonlyMap<string, HexTileEntity>;
  readonly myHomeCoord?: { readonly q: number; readonly r: number } | null;
  readonly activePlotCoord?: { readonly q: number; readonly r: number } | null;
}): HexTileEntity {
  const cfg = params.config ?? DEFAULT_3LANE_CONFIG;
  const sparse = resolveMountain3LaneTile(params.q, params.r, cfg);
  const matchedCity = params.cities.find((c) => c.q === params.q && c.r === params.r) ?? null;

  // 내 주성 2×2 풋프린트 내부 타일: 하부 자원지·레벨 배지 완전 소거 & 내 영토로 고정
  const home = params.myHomeCoord;
  if (
    home &&
    params.q >= home.q &&
    params.q < home.q + 2 &&
    params.r >= home.r &&
    params.r < home.r + 2
  ) {
    return {
      seasonId: params.seasonId,
      q: params.q,
      r: params.r,
      terrain: "PLAIN",
      resourceType: null,
      resourceLevel: 1,
      ownerPlayerId: params.myPlayerId,
      ownerAllianceId: params.myAllianceId,
      cityId: null,
      garrisonPower: 0,
      isRoad: false,
      buildingType: undefined,
    };
  }

  // 건설 중인 2×2 이전 부지 내부 타일: 하부 자원지·레벨 배지 완전 소거
  const plot = params.activePlotCoord;
  if (
    plot &&
    params.q >= plot.q &&
    params.q < plot.q + 2 &&
    params.r >= plot.r &&
    params.r < plot.r + 2
  ) {
    return {
      seasonId: params.seasonId,
      q: params.q,
      r: params.r,
      terrain: "PLAIN",
      resourceType: null,
      resourceLevel: 1,
      ownerPlayerId: params.myPlayerId,
      ownerAllianceId: params.myAllianceId,
      cityId: null,
      garrisonPower: 0,
      isRoad: false,
      buildingType: undefined,
    };
  }

  // 회랑 내 성채 반경 2타일은 해당 성채 진영의 전선 영토로 자연 표시
  let ownerSide: FactionSide | null = null;
  if (matchedCity) {
    ownerSide = params.cityOwners[matchedCity.id] ?? matchedCity.initialOwnerSide;
  } else if (sparse.passable) {
    let bestDist = 999;
    for (const c of params.cities) {
      const d = Math.abs(c.q - params.q) + Math.abs(c.r - params.r);
      const radius = c.kind === "CORE" ? 5 : c.isBuffCity ? 3 : 2;
      if (d <= radius && d < bestDist) {
        bestDist = d;
        ownerSide = params.cityOwners[c.id] ?? c.initialOwnerSide;
      }
    }
  }

  const ownerPlayerId =
    ownerSide === "BLUE"
      ? params.myPlayerId ?? THREE_LANE_BLUE_LORD_ID
      : ownerSide === "RED"
        ? THREE_LANE_RED_LORD_ID
        : null;
  const ownerAllianceId =
    ownerSide === "BLUE"
      ? params.myAllianceId ?? "blue-coalition"
      : ownerSide === "RED"
        ? "red-coalition"
        : null;

  const terrain = matchedCity ? "CITY" : sparse.terrain;
  const resourceType =
    terrain === "FARM"
      ? "FOOD"
      : terrain === "FOREST"
        ? "WOOD"
        : terrain === "IRON"
          ? "IRON"
          : terrain === "QUARRY"
            ? "STONE"
            : null;

  const liveTile = !matchedCity
    ? params.snapshotTileByKey?.get(`${params.q},${params.r}`)
    : undefined;
  if (liveTile && !liveTile.cityId) {
    return {
      ...liveTile,
      isRoad: Boolean(liveTile.isRoad || sparse.lane === "ROAM_PASS"),
    };
  }

  return {
    seasonId: params.seasonId,
    q: params.q,
    r: params.r,
    terrain,
    resourceType,
    resourceLevel: matchedCity ? (matchedCity.kind === "CORE" ? 10 : 7) : sparse.resourceLevel,
    ownerPlayerId,
    ownerAllianceId,
    cityId: matchedCity?.id ?? null,
    garrisonPower: !sparse.passable
      ? 0
      : matchedCity
        ? matchedCity.kind === "CORE"
          ? 3200
          : 1500
        : (DEFAULT_TILE_DEFENDER_POWER_BY_LEVEL[Math.max(1, Math.min(10, Math.round(sparse.resourceLevel || 1)))] ?? 700),
    isRoad: sparse.lane === "ROAM_PASS",
    buildingType: undefined,
  };
}

/**
 * 32×32 AOI 청크 스트리밍 윈도우 키 계산 (청크/섹터 이동 시에만 리빌드해 60fps 보장)
 */
export function computeThreeLaneStreamWindow(params: {
  readonly centerQ: number;
  readonly centerR: number;
  readonly halfSpan?: number;
  readonly mapSize?: number;
}): {
  readonly key: string;
  readonly minQ: number;
  readonly maxQ: number;
  readonly minR: number;
  readonly maxR: number;
  readonly chunkKey: string;
} {
  const mapSize = params.mapSize ?? DEFAULT_3LANE_CONFIG.mapSize;
  const half = params.halfSpan ?? 22;
  // 8타일 스텝 양자화로 미세 팬 시 불필요한 재빌드 방지
  const snapQ = Math.max(0, Math.min(mapSize - 1, Math.round(params.centerQ / 8) * 8));
  const snapR = Math.max(0, Math.min(mapSize - 1, Math.round(params.centerR / 8) * 8));
  const minQ = Math.max(0, snapQ - half);
  const maxQ = Math.min(mapSize - 1, snapQ + half);
  const minR = Math.max(0, snapR - half);
  const maxR = Math.min(mapSize - 1, snapR + half);
  const chunk = getAoiChunkCoord(snapQ, snapR, DEFAULT_3LANE_CONFIG.chunkSize);
  return {
    key: `${minQ}:${maxQ}:${minR}:${maxR}`,
    minQ,
    maxQ,
    minR,
    maxR,
    chunkKey: chunk.key,
  };
}

/** 현재 AOI 스트리밍 윈도우 내 120×120 3라인 산맥 타일 배치 생성 */
export function buildThreeLaneStreamedTiles(params: {
  readonly window: { readonly minQ: number; readonly maxQ: number; readonly minR: number; readonly maxR: number };
  readonly seasonId: string;
  readonly cities: ReadonlyArray<Mountain3LaneCityNode>;
  readonly cityOwners: Readonly<Record<string, FactionSide | null>>;
  readonly myPlayerId: string | null;
  readonly myAllianceId: string | null;
  readonly config?: Mountain3LaneMapConfig;
  readonly snapshotTileByKey?: ReadonlyMap<string, HexTileEntity>;
  readonly myHomeCoord?: { readonly q: number; readonly r: number } | null;
  readonly activePlotCoord?: { readonly q: number; readonly r: number } | null;
}): ReadonlyArray<HexTileEntity> {
  const out: HexTileEntity[] = [];
  for (let r = params.window.minR; r <= params.window.maxR; r++) {
    for (let q = params.window.minQ; q <= params.window.maxQ; q++) {
      out.push(
        resolveSingleThreeLaneHexTile({
          q,
          r,
          seasonId: params.seasonId,
          cities: params.cities,
          cityOwners: params.cityOwners,
          myPlayerId: params.myPlayerId,
          myAllianceId: params.myAllianceId,
          config: params.config,
          snapshotTileByKey: params.snapshotTileByKey,
          myHomeCoord: params.myHomeCoord,
          activePlotCoord: params.activePlotCoord,
        })
      );
    }
  }
  return out;
}
