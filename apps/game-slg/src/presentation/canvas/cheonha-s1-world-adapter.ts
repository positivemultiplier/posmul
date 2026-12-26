import type {
  CityEntity,
  HexTileEntity,
  PlayerEntity,
  TileBuildingType,
} from "@/domain/entities/game-models";
import type { TacticalStructureEntity } from "@/domain/services/battlefield-structures";
import {
  CHEONHA_DEFAULT_HOME_COORD,
  CHEONHA_FACTION_SPAWN_COORDS,
  CHEONHA_MAP_SIZE,
  getCheonhaS1Capitals,
  resolveCheonhaS1Tile,
} from "@/domain/services/cheonha-s1-world.service";
import { DEFAULT_TILE_DEFENDER_POWER_BY_LEVEL } from "@/domain/services/player-loop-config";

export { CHEONHA_FACTION_SPAWN_COORDS };

/** 천하결전 S1 기본 내 주성 좌표 (익주 성도 평원 명당) */
export const CHEONHA_MY_HOME_COORD = CHEONHA_DEFAULT_HOME_COORD;

/** 첫 접속 시 내 주성(24,84) 정중앙 즉시 포커스 */
export const CHEONHA_INITIAL_FOCUS = {
  q: CHEONHA_MY_HOME_COORD.q,
  r: CHEONHA_MY_HOME_COORD.r,
  zoom: 1.08,
} as const;

export const CHEONHA_AI_WARLORD_IDS = {
  DONG_ZHUO: "cheonha-ai-dongzhuo",
  CAO_CAO: "cheonha-ai-caocao",
  SUN_QUAN: "cheonha-ai-sunquan",
} as const;

function mapStructureKindToTileBuilding(
  kind: TacticalStructureEntity["kind"]
): TileBuildingType {
  if (kind === "KEYPOINT" || kind === "PLAYER_FORT" || kind === "VANGUARD_BANNER") {
    return "FORT";
  }
  if (kind === "ARROW_TOWER" || kind === "CATAPULT") {
    return "WATCHTOWER";
  }
  if (kind === "CHEVAUX" || kind === "FIRE_ZONE" || kind === "AMBUSH_TRAP") {
    return "BARRICADE";
  }
  return "TUNTIAN";
}

/** 10대 주부(낙양 Lv.20 황성 + 자원 3주 Lv.15 + 출생 6주 Lv.10)를 메인 2D 캔버스 CityEntity[]로 변환 */
export function buildCheonhaS1CityEntities(params: {
  readonly seasonId: string;
  readonly dbCities?: ReadonlyArray<CityEntity>;
}): ReadonlyArray<CityEntity> {
  const capitals = getCheonhaS1Capitals(CHEONHA_MAP_SIZE);
  const dbCities = params.dbCities ?? [];
  const nowIso = new Date().toISOString();

  return capitals.map((cap) => {
    const matchedDb = dbCities.find(
      (c) =>
        c.name.includes(cap.capitalName) ||
        c.code.toUpperCase().includes(cap.regionId.toUpperCase())
    );

    const maxDurability =
      cap.tier === 1 ? 20000 : cap.tier === 2 ? 10000 : 5000;
    const maxGarrison =
      cap.tier === 1 ? 9000 : cap.tier === 2 ? 4500 : 2400;

    const cityId = matchedDb?.id ?? cap.id;
    const defaultBounty =
      cap.tier === 1
        ? {
            id: `bounty-${cap.id}`,
            cityId,
            bountyTitle: "낙양 황성 공익 기부 약정 (K-물품기부 · ₩2,000,000 상당)",
            bountyDescription: "사예 중앙 낙양 황성을 점령·수성 확정 시 지역 아동센터에 물품을 기부합니다.",
            sponsorName: "초록우산·지역 아동센터 연합",
            estimatedValueKrw: 2_000_000,
            status: "OPEN" as const,
            winnerLabel: null,
            predictionGameId: null,
            confirmedAt: null,
          }
        : cap.tier === 2
          ? {
              id: `bounty-${cap.id}`,
              cityId,
              bountyTitle: `${cap.regionName}·${cap.capitalName} 자원주부 기부 약정 (₩600,000 상당)`,
              bountyDescription: `${cap.regionName} 주부 ${cap.capitalName} 점령·수성 확정 시 지역 사회복지기관에 물품을 기부합니다.`,
              sponsorName: "PosMul 지역 사회복지기관",
              estimatedValueKrw: 600_000,
              status: "OPEN" as const,
              winnerLabel: null,
              predictionGameId: null,
              confirmedAt: null,
            }
          : null;

    return {
      id: cityId,
      seasonId: params.seasonId,
      code: cap.code,
      name: cap.capitalName,
      tier: cap.tier,
      centerQ: cap.q,
      centerR: cap.r,
      regionName: `${cap.regionName} 주부 · 패업 +${cap.hegemonyPoints}`,
      maxDurability: matchedDb?.maxDurability ?? maxDurability,
      currentDurability: matchedDb?.currentDurability ?? maxDurability,
      garrisonPower: matchedDb?.garrisonPower ?? maxGarrison,
      maxGarrisonPower: matchedDb?.maxGarrisonPower ?? maxGarrison,
      ownerPlayerId: matchedDb?.ownerPlayerId ?? null,
      ownerAllianceId: matchedDb?.ownerAllianceId ?? null,
      status: matchedDb?.status ?? "OPEN",
      siegeOpensAt: matchedDb?.siegeOpensAt ?? nowIso,
      occupiedAt: matchedDb?.occupiedAt ?? null,
      holdConfirmedAt: matchedDb?.holdConfirmedAt ?? null,
      convoyProgress: matchedDb?.convoyProgress ?? 0,
      convoyTarget: matchedDb?.convoyTarget ?? 100,
      bounty: matchedDb?.bounty ?? defaultBounty,
    };
  });
}

/** 천하결전 120×120 대륙 플레이어 목록 구성 (내 주성 좌표 정규화 + 대표 역사 AI 군벌 배치) */
export function buildCheonhaS1WorldPlayers(params: {
  readonly basePlayers: ReadonlyArray<PlayerEntity>;
  readonly myPlayer: PlayerEntity | null;
  readonly seasonId: string;
  readonly myHomeCoord?: { readonly q: number; readonly r: number };
}): ReadonlyArray<PlayerEntity> {
  const zeroRes = { food: 0, wood: 0, iron: 0, stone: 0, gold: 0 };
  const baseBuildings = {
    hall: 6,
    barracks: 6,
    wall: 6,
    farm: 5,
    lumber: 5,
    iron_mine: 5,
    quarry: 5,
    warehouse: 5,
  };
  const nowIso = new Date().toISOString();
  const targetHome = params.myHomeCoord ?? CHEONHA_MY_HOME_COORD;

  const normalizedBase = params.basePlayers.map((p) =>
    params.myPlayer && p.id === params.myPlayer.id
      ? { ...p, homeQ: targetHome.q, homeR: targetHome.r }
      : p
  );

  const warlordSeeds: ReadonlyArray<{
    readonly id: string;
    readonly nickname: string;
    readonly colorHex: string;
    readonly allianceId: string;
    readonly homeQ: number;
    readonly homeR: number;
  }> = [
    {
      id: CHEONHA_AI_WARLORD_IDS.DONG_ZHUO,
      nickname: "동탁 서량군",
      colorHex: "#EF4444",
      allianceId: "ai-alliance-dongzhuo",
      homeQ: 54,
      homeR: 56,
    },
    {
      id: CHEONHA_AI_WARLORD_IDS.CAO_CAO,
      nickname: "조조 위군",
      colorHex: "#6366F1",
      allianceId: "ai-alliance-wei",
      homeQ: 82,
      homeR: 35,
    },
    {
      id: CHEONHA_AI_WARLORD_IDS.SUN_QUAN,
      nickname: "손권 강동군",
      colorHex: "#F59E0B",
      allianceId: "ai-alliance-wu",
      homeQ: 66,
      homeR: 101,
    },
  ];

  const existingIds = new Set(normalizedBase.map((p) => p.id));
  const extraWarlords: PlayerEntity[] = warlordSeeds
    .filter((w) => !existingIds.has(w.id))
    .map((w) => ({
      id: w.id,
      seasonId: params.seasonId,
      userId: null,
      nickname: w.nickname,
      factionType: "AI",
      aiTier: "L1_EMPIRE",
      allianceId: w.allianceId,
      colorHex: w.colorHex,
      homeQ: w.homeQ,
      homeR: w.homeR,
      resources: zeroRes,
      hourlyRates: zeroRes,
      storageCap: 50000,
      reserveTroops: 4000,
      maxReserveTroops: 6000,
      woundedTroops: 0,
      fameMaxTiles: 80,
      buildings: baseBuildings,
      gachaPityCount: 0,
      claimedQuests: [],
      lastFreeSummonAt: null,
      policyCode: "STRONG_ARMY",
      lastExpeditionAt: null,
      tacticPoints: 0,
      lastSyncedAt: nowIso,
      newbieShieldUntil: nowIso,
    }));

  return [...normalizedBase, ...extraWarlords];
}

/** 8타일 양자화 AOI 청크 스트리밍 윈도우 계산 */
export function computeCheonhaStreamWindow(params: {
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
} {
  const mapSize = params.mapSize ?? CHEONHA_MAP_SIZE;
  const half = params.halfSpan ?? 24;
  const snapQ = Math.max(0, Math.min(mapSize - 1, Math.round(params.centerQ / 8) * 8));
  const snapR = Math.max(0, Math.min(mapSize - 1, Math.round(params.centerR / 8) * 8));
  const minQ = Math.max(0, snapQ - half);
  const maxQ = Math.min(mapSize - 1, snapQ + half);
  const minR = Math.max(0, snapR - half);
  const maxR = Math.min(mapSize - 1, snapR + half);
  return {
    key: `${minQ}:${maxQ}:${minR}:${maxR}`,
    minQ,
    maxQ,
    minR,
    maxR,
  };
}

/** 단일 좌표 (q, r)에 대한 천하결전 S1 HexTileEntity 산출 (클릭 인스펙터·출진 단일 출처) */
export function resolveSingleCheonhaS1HexTile(params: {
  readonly q: number;
  readonly r: number;
  readonly seasonId: string;
  readonly cities: ReadonlyArray<CityEntity>;
  readonly myPlayerId: string | null;
  readonly myAllianceId: string | null;
  readonly snapshotTileByKey?: ReadonlyMap<string, HexTileEntity>;
  readonly tacticalStructureByKey?: ReadonlyMap<string, TacticalStructureEntity>;
  readonly myHomeCoord?: { readonly q: number; readonly r: number } | null;
  readonly activePlotCoord?: { readonly q: number; readonly r: number } | null;
  readonly mapSize?: number;
}): HexTileEntity {
  const mapSize = params.mapSize ?? CHEONHA_MAP_SIZE;
  const key = `${params.q},${params.r}`;
  const spec = resolveCheonhaS1Tile(params.q, params.r, mapSize);
  const matchedCity =
    params.cities.find((c) => c.centerQ === params.q && c.centerR === params.r) ?? null;

  // 1) 내 주성 2×2 내부 타일: 하부 자원지 소거 및 내 영토 고정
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

  // 2) 건설 중인 2×2 주성 이전 부지 하부 자원지 소거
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

  const structure = params.tacticalStructureByKey?.get(key) ?? null;
  const structureBuilding = structure ? mapStructureKindToTileBuilding(structure.kind) : undefined;
  const liveTile = !matchedCity ? params.snapshotTileByKey?.get(key) : undefined;

  if (liveTile && !liveTile.cityId && liveTile.ownerPlayerId) {
    return {
      ...liveTile,
      terrain: spec.terrain === "PASS" ? "PASS" : liveTile.terrain,
      isRoad: Boolean(liveTile.isRoad || spec.isRoad),
      buildingType: structureBuilding ?? liveTile.buildingType,
    };
  }

  const terrain = matchedCity ? "CITY" : spec.terrain;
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

  const lv = matchedCity
    ? Math.min(10, Math.max(5, Math.round((spec.capital?.level ?? 10) / 2)))
    : spec.resourceLevel;
  const garrisonPower = !spec.passable
    ? 0
    : matchedCity
      ? matchedCity.garrisonPower
      : spec.gate
        ? spec.gate.level >= 16
          ? 6500
          : 3600
        : (DEFAULT_TILE_DEFENDER_POWER_BY_LEVEL[Math.max(1, Math.min(10, lv))] ?? 700);

  return {
    seasonId: params.seasonId,
    q: params.q,
    r: params.r,
    terrain,
    resourceType,
    resourceLevel: lv,
    ownerPlayerId:
      matchedCity?.ownerPlayerId ??
      (structure?.owner === "MINE"
        ? params.myPlayerId
        : structure?.owner === "ENEMY"
          ? CHEONHA_AI_WARLORD_IDS.DONG_ZHUO
          : null),
    ownerAllianceId:
      matchedCity?.ownerAllianceId ??
      (structure?.owner === "MINE"
        ? params.myAllianceId
        : structure?.owner === "ENEMY"
          ? "ai-alliance-dongzhuo"
          : null),
    cityId: matchedCity?.id ?? null,
    garrisonPower,
    isRoad: spec.isRoad,
    buildingType: structureBuilding,
  };
}

/** 현재 AOI 스트리밍 윈도우 내 천하결전 S1 타일 배치 생성 */
export function buildCheonhaS1StreamedTiles(params: {
  readonly window: { readonly minQ: number; readonly maxQ: number; readonly minR: number; readonly maxR: number };
  readonly seasonId: string;
  readonly cities: ReadonlyArray<CityEntity>;
  readonly myPlayerId: string | null;
  readonly myAllianceId: string | null;
  readonly snapshotTileByKey?: ReadonlyMap<string, HexTileEntity>;
  readonly tacticalStructureByKey?: ReadonlyMap<string, TacticalStructureEntity>;
  readonly myHomeCoord?: { readonly q: number; readonly r: number } | null;
  readonly activePlotCoord?: { readonly q: number; readonly r: number } | null;
  readonly mapSize?: number;
}): ReadonlyArray<HexTileEntity> {
  const out: HexTileEntity[] = [];
  for (let r = params.window.minR; r <= params.window.maxR; r++) {
    for (let q = params.window.minQ; q <= params.window.maxQ; q++) {
      out.push(
        resolveSingleCheonhaS1HexTile({
          q,
          r,
          seasonId: params.seasonId,
          cities: params.cities,
          myPlayerId: params.myPlayerId,
          myAllianceId: params.myAllianceId,
          snapshotTileByKey: params.snapshotTileByKey,
          tacticalStructureByKey: params.tacticalStructureByKey,
          myHomeCoord: params.myHomeCoord,
          activePlotCoord: params.activePlotCoord,
          mapSize: params.mapSize,
        })
      );
    }
  }
  return out;
}
