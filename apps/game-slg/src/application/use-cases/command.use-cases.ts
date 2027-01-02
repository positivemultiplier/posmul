import type { MarchEntity, SquadEntity } from "@/domain/entities/game-models";
import { getGameAdminClient } from "@/infrastructure/supabase/admin";
import type {
  IDeepGameplayRepository,
  IGameWorldRepository,
  IMarchRepository,
  IPlayerRepository,
} from "@/domain/ports/repositories";
import { HexCoord } from "@/domain/value-objects/hex-coord";
import {
  BUILDING_METADATA,
  getBuildingUpgradeCost,
  getRecruitTroopsCost,
  type BuildingKey,
} from "@/domain/value-objects/resource-bundle";
import type { TroopType } from "@/domain/value-objects/troop-type";
import {
  estimateBattleOdds,
  type FormationType,
} from "@/domain/services/synergy-and-formation";
import { canAttackCity } from "@/domain/services/city-siege-policy";
import { evaluateOfficialTileStaminaCost } from "@/domain/services/cheonha-official-guide-policy";
import { resolveLiveScenarioModifiers } from "@/domain/services/cheonha-live-scenario-modifiers";
import { resolveSiegeGateForFoundationCoord } from "@/domain/services/npc-city-siege-camp.service";
import {
  findEnemyHomeCastleAtCoord,
  validateEnemyCastleAssaultAdjacency,
} from "@/domain/services/castle-assault-policy";
import { resolveEffectiveServerSpeedMultiplier } from "@/domain/services/runtime-mode-policy";
import {
  buildProceduralHexTileSeed,
  CHEONHA_MAP_SIZE,
} from "@/domain/services/cheonha-s1-world.service";
import {
  findOccupyingCity,
  getMainCastleFootprintCoords,
  isFriendlyAdjacentToCityFootprint,
} from "@/domain/services/map-footprint-policy";
import {
  calculateLoopStaminaCost,
  calculateUnifiedMarchDurationSeconds,
  predictMarchRoutePlans,
  resolveEffectiveDefenderPower,
} from "@/domain/services/player-loop-config";
import { getSquadDispatchOrigin } from "@/domain/services/qol-and-rematch";
import {
  findAutoRoadPath,
  findLowestAbandonableTile,
} from "@/domain/services/road-and-region-policy";
import {
  calculateOfficerBonusPct,
  getAllianceTechBonuses,
  getRecruitDiscountMultiplier,
} from "@/domain/services/slg-depth-systems";
import {
  validateMarchTarget,
} from "@/domain/services/territory-policy";

/** 주성 건물 증축 유스케이스 */
export class UpgradeBuildingUseCase {
  constructor(
    private readonly worldRepo: IGameWorldRepository,
    private readonly playerRepo: IPlayerRepository
  ) {}

  async execute(params: { readonly userId: string; readonly buildingKey: BuildingKey }): Promise<void> {
    const season = await this.worldRepo.getActiveSeason();
    if (!season) throw new Error("활성 시즌이 없습니다.");

    const player = await this.playerRepo.findByUserInSeason(season.id, params.userId);
    if (!player) throw new Error("먼저 시즌에 군주를 생성해 주세요.");

    const curLevel = player.buildings[params.buildingKey] ?? 1;
    const maxLevel = BUILDING_METADATA[params.buildingKey].maxLevel;
    if (curLevel >= maxLevel) {
      throw new Error(`이미 최대 레벨(Lv.${maxLevel})입니다.`);
    }

    const cost = getBuildingUpgradeCost(params.buildingKey, curLevel);
    await this.playerRepo.syncAndSpendResourcesAtomic({
      playerId: player.id,
      cost,
      buildingKey: params.buildingKey,
    });
  }
}

/** 예비병 징병 유스케이스 */
export class RecruitTroopsUseCase {
  constructor(
    private readonly worldRepo: IGameWorldRepository,
    private readonly playerRepo: IPlayerRepository
  ) {}

  async execute(params: { readonly userId: string; readonly amount: number }): Promise<void> {
    const season = await this.worldRepo.getActiveSeason();
    if (!season) throw new Error("활성 시즌이 없습니다.");

    const player = await this.playerRepo.findByUserInSeason(season.id, params.userId);
    if (!player) throw new Error("먼저 시즌에 군주를 생성해 주세요.");

    const safeAmount = Math.max(1, Math.min(10000, Math.floor(params.amount)));
    const baseCost = getRecruitTroopsCost(safeAmount);
    let discountMult = 1.0;
    const recruitOfficerPgId = player.officers?.RECRUIT;
    if (recruitOfficerPgId) {
      const pGenerals = await this.playerRepo.getPlayerGenerals(player.id);
      const pg = pGenerals.find((g) => g.id === recruitOfficerPgId);
      discountMult = getRecruitDiscountMultiplier(calculateOfficerBonusPct(pg));
    }
    const cost = {
      food: Math.round(baseCost.food * discountMult),
      wood: Math.round(baseCost.wood * discountMult),
      iron: Math.round(baseCost.iron * discountMult),
      stone: Math.round(baseCost.stone * discountMult),
      gold: Math.round(baseCost.gold * discountMult),
    };
    await this.playerRepo.syncAndSpendResourcesAtomic({
      playerId: player.id,
      cost,
      recruitTroops: safeAmount,
    });
  }
}

/** 3장수 부대 편성 및 병력 배치 유스케이스 */
export class ConfigureSquadUseCase {
  constructor(
    private readonly worldRepo: IGameWorldRepository,
    private readonly playerRepo: IPlayerRepository
  ) {}

  async execute(params: {
    readonly userId: string;
    readonly squadId: string;
    readonly troopType: TroopType;
    readonly formation: FormationType;
    readonly commanderPgId: string | null;
    readonly vice1PgId: string | null;
    readonly vice2PgId: string | null;
    readonly assignTroops: number;
    readonly commanderTroops?: number;
    readonly vice1Troops?: number;
    readonly vice2Troops?: number;
    readonly autoRefill?: boolean;
  }): Promise<SquadEntity> {
    const season = await this.worldRepo.getActiveSeason();
    if (!season) throw new Error("활성 시즌이 없습니다.");

    const player = await this.playerRepo.findByUserInSeason(season.id, params.userId);
    if (!player) throw new Error("먼저 시즌에 군주를 생성해 주세요.");

    const selectedIds = [params.commanderPgId, params.vice1PgId, params.vice2PgId].filter(
      (id): id is string => Boolean(id)
    );
    if (new Set(selectedIds).size !== selectedIds.length) {
      throw new Error("동일한 장수를 한 부대에 중복 배치할 수 없습니다.");
    }

    return this.playerRepo.updateSquadConfig({
      squadId: params.squadId,
      playerId: player.id,
      troopType: params.troopType,
      formation: params.formation,
      commanderPgId: params.commanderPgId,
      vice1PgId: params.vice1PgId,
      vice2PgId: params.vice2PgId,
      assignTroops: params.assignTroops,
      commanderTroops: params.commanderTroops,
      vice1Troops: params.vice1Troops,
      vice2Troops: params.vice2Troops,
      autoRefill: params.autoRefill,
    });
  }
}

/** 타일 개척 / 기부 성채 공성 출진 유스케이스 (현지 주둔 연쇄 출진 및 자동 귀환 토글 지원) */
export class DispatchMarchUseCase {
  constructor(
    private readonly worldRepo: IGameWorldRepository,
    private readonly playerRepo: IPlayerRepository,
    private readonly marchRepo: IMarchRepository,
    private readonly deepRepo: IDeepGameplayRepository
  ) {}

  async execute(params: {
    readonly userId: string;
    readonly squadId: string;
    readonly targetQ: number;
    readonly targetR: number;
    readonly autoReturn?: boolean;
    readonly commandType?: "OCCUPY" | "MARCH" | "GARRISON";
    readonly devInfiniteStamina?: boolean;
    readonly devMarchSpeedMultiplier?: number;
    readonly devBattleDurationSec?: number;
    readonly devMinOutboundSec?: number;
    readonly devSyncReturnSpeed?: boolean;
  }): Promise<MarchEntity> {
    const season = await this.worldRepo.getActiveSeason();
    if (!season) throw new Error("활성 시즌이 없습니다.");

    const player = await this.playerRepo.findByUserInSeason(season.id, params.userId);
    if (!player) throw new Error("먼저 시즌에 군주를 생성해 주세요.");

    const [squads, tiles, cities] = await Promise.all([
      this.playerRepo.getPlayerSquads(player.id),
      this.worldRepo.getTilesBySeason(season.id),
      this.worldRepo.getCitiesBySeason(season.id),
    ]);

    const requestedCommand = params.commandType ?? "OCCUPY";
    const isMoveOnly = requestedCommand === "MARCH" || requestedCommand === "GARRISON";

    // 19타일 황성 / 7타일 주부 어느 칸을 클릭해 공성(OCCUPY)해도 해당 성채 중심 타일로 정규화 (성벽 주둔 GARRISON/MARCH는 선택한 성벽 좌표 유지!)
    const occupyingCity = findOccupyingCity(params.targetQ, params.targetR, cities);
    const resolvedQ = occupyingCity && !isMoveOnly ? occupyingCity.centerQ : params.targetQ;
    const resolvedR = occupyingCity && !isMoveOnly ? occupyingCity.centerR : params.targetR;
    // 방금 포기/자동교체된 타일 상태 오판 방지를 위해 목표 타일은 항상 최신 DB 행을 우선 조회
    const targetTile =
      (await this.worldRepo.getTile(season.id, resolvedQ, resolvedR)) ??
      tiles.find((t) => t.q === resolvedQ && t.r === resolvedR);

    const squad = squads.find((s) => s.id === params.squadId);
    if (!squad) throw new Error("부대를 찾을 수 없습니다.");
    if (squad.status !== "IDLE" && squad.status !== "GARRISONED") {
      throw new Error("이미 행군 중인 부대입니다.");
    }
    if (!squad.commanderPgId) throw new Error("부대 주장을 먼저 배치해야 출진할 수 있습니다.");
    if (squad.troopsCount < 100) throw new Error("최소 100명 이상의 병력이 배치되어야 출진합니다.");
    if (!targetTile) throw new Error("유효하지 않은 목표 좌표입니다.");

    if (params.autoReturn !== undefined && params.autoReturn !== (squad.autoReturn ?? true)) {
      await this.deepRepo.updateQolSettingsAtomic({
        playerId: player.id,
        squadId: squad.id,
        autoReturn: params.autoReturn,
      });
    }

    const friendlyKeys = new Set<string>();
    let ownedCount = 0;
    for (const t of tiles) {
      const isMine = t.ownerPlayerId === player.id;
      const isAlly = Boolean(player.allianceId && t.ownerAllianceId === player.allianceId);
      if (isMine && !t.isRoad) ownedCount += 1;
      if (isMine || isAlly) friendlyKeys.add(`${t.q},${t.r}`);
    }
    // MOD-03: Sparse Delta 환경에서 기존 계정의 2×2 주성 좌표도 항상 아군 연지 기점으로 보장
    for (const pt of getMainCastleFootprintCoords(player.homeQ, player.homeR)) {
      friendlyKeys.add(`${pt.q},${pt.r}`);
    }

    const dispatchOrigin = getSquadDispatchOrigin(squad, player);
    const effectiveMapSize = Math.max(CHEONHA_MAP_SIZE, season.mapSize ?? CHEONHA_MAP_SIZE);

    // 멀티타일 성채(19/7타일) 외곽에 이미 아군 영토가 맞닿아 있거나,
    // MOD-07: 해당 성채의 4방위 [공성 대영]에 주둔(GARRISONED) 중인 부대라면 직접 공성 출진 인정!
    const adjacentToCityPerimeter = occupyingCity
      ? isFriendlyAdjacentToCityFootprint(occupyingCity, friendlyKeys)
      : false;
    const siegeCampGate =
      occupyingCity && squad.status === "GARRISONED"
        ? resolveSiegeGateForFoundationCoord(dispatchOrigin.q, dispatchOrigin.r, occupyingCity, effectiveMapSize)
        : null;
    const isOriginAtCitySiegeCamp = Boolean(siegeCampGate);
    if ((adjacentToCityPerimeter || isOriginAtCitySiegeCamp) && occupyingCity) {
      // validateMarchTarget의 중심 인접 검사를 자연스럽게 통과하도록 인접 1칸 가상 연결
      const centerNeighbors = new HexCoord(targetTile.q, targetTile.r).neighbors();
      if (centerNeighbors[0]) friendlyKeys.add(centerNeighbors[0].key());
    }

    // 전체 시즌 군주 목록에서 2×2 주성 좌표 기준으로 적 주성 판정 (타일 owner_player_id가 null이거나 기존 점령 상태여도 정확히 감지)
    const allPlayers = await this.worldRepo.getAllPlayersInSeason(season.id);
    const enemyHomeCastle = !occupyingCity
      ? findEnemyHomeCastleAtCoord({
          q: targetTile.q,
          r: targetTile.r,
          players: allPlayers,
          attackerPlayerId: player.id,
          attackerAllianceId: player.allianceId,
        })
      : null;
    const defenderPlayer =
      enemyHomeCastle ??
      (targetTile.ownerPlayerId
        ? allPlayers.find((p) => p.id === targetTile.ownerPlayerId) ??
          (await this.playerRepo.findById(targetTile.ownerPlayerId))
        : null);

    // 정통 SLG 상대 성 공격 규칙 #1: 타일 직접 연결(연지) 필수 (자동 도로 점프 불가)
    if (enemyHomeCastle) {
      const castleAdjCheck = validateEnemyCastleAssaultAdjacency({
        defenderPlayer: enemyHomeCastle,
        friendlyTileKeys: friendlyKeys,
      });
      if (!castleAdjCheck.ok) {
        throw new Error(castleAdjCheck.reason);
      }
      const castleNeighbors = new HexCoord(targetTile.q, targetTile.r).neighbors();
      if (castleNeighbors[0]) friendlyKeys.add(castleNeighbors[0].key());
    }

    const origin = new HexCoord(dispatchOrigin.q, dispatchOrigin.r);
    const target = new HexCoord(targetTile.q, targetTile.r);
    // #3: 현재 부대가 위치한 타일로 행군 금지
    if (origin.q === target.q && origin.r === target.r) {
      throw new Error("현재 부대가 위치한 타일로는 행군할 수 없습니다.");
    }
    const distanceTiles = Math.max(1, origin.distanceTo(target));
    const now = new Date();

    const roadPath =
      isMoveOnly || adjacentToCityPerimeter || isOriginAtCitySiegeCamp || Boolean(enemyHomeCastle)
        ? { reachable: true, roadSteps: [] }
        : findAutoRoadPath({
            allTiles: tiles,
            friendlyTileKeys: friendlyKeys,
            targetQ: targetTile.q,
            targetR: targetTile.r,
            resolveTileFallback: (q, r) => buildProceduralHexTileSeed(season.id, q, r, effectiveMapSize),
          });

    if (isMoveOnly) {
      if (!targetTile.ownerPlayerId && (targetTile.terrain === "MOUNTAIN" || targetTile.terrain === "RIVER")) {
        throw new Error("산맥이나 강은 행군할 수 없습니다. 관문을 통해 우회하세요.");
      }
    } else {
      const autoReplaceVictim =
        (player.autoAbandonLowest ?? true)
          ? findLowestAbandonableTile({ allTiles: tiles, player, squads })
          : null;
      const validation = validateMarchTarget({
        player,
        targetTile,
        friendlyTileKeys: friendlyKeys,
        ownedTileCount: ownedCount,
        allowAutoRoad: !enemyHomeCastle && roadPath.reachable && roadPath.roadSteps.length > 0,
        canAutoReplaceLowest: Boolean(autoReplaceVictim),
        isEnemyHomeCastle: Boolean(enemyHomeCastle),
        defenderPlayer,
        distanceTiles,
        season,
        now,
      });
      if (!validation.ok) {
        throw new Error(validation.reason);
      }

      if (targetTile.cityId) {
        const city = await this.worldRepo.getCityById(targetTile.cityId);
        if (city) {
          const cityCheck = canAttackCity(city, now.getTime());
          if (!cityCheck.ok) throw new Error(cityCheck.reason);
        }
      }
    }

    // ★ 앞 타일 건너뛰기 방지 (정통 연지 순차 점령):
    // 원거리 점령(roadSteps.length > 0) 시 미점령 앞 타일을 뛰어넘지 않고,
    // 1단계로 가장 앞 타일(roadSteps[0])부터 출진·점령하고 나머지는 서버 지령대열로 자동 순차 전진!
    const isSequentialAdvance = !isMoveOnly && roadPath.roadSteps.length > 0;
    const firstStepCoord = isSequentialAdvance ? roadPath.roadSteps[0]! : { q: target.q, r: target.r };
    const effectiveTargetTile = isSequentialAdvance
      ? (await this.worldRepo.getTile(season.id, firstStepCoord.q, firstStepCoord.r)) ?? targetTile
      : targetTile;
    const effectiveTarget = new HexCoord(effectiveTargetTile.q, effectiveTargetTile.r);
    const effectiveDistanceTiles = Math.max(1, origin.distanceTo(effectiveTarget));

    const chainRemaining =
      isSequentialAdvance &&
      !(effectiveTargetTile.q === targetTile.q && effectiveTargetTile.r === targetTile.r)
        ? [...roadPath.roadSteps.slice(1), { q: target.q, r: target.r }]
        : [];

    const db = getGameAdminClient();
    const desiredFinalAutoReturn = params.autoReturn ?? true;
    if (!isMoveOnly) {
      // 중간 앞 타일 점령 후 귀환하지 않고 그 자리에 주둔(GARRISONED) → 즉시 다음 타일로 연속 전진
      await db
        .schema("vertical_game")
        .from("squads")
        .update({ auto_return: chainRemaining.length > 0 ? false : desiredFinalAutoReturn })
        .eq("id", squad.id);
    }

    const onRoad = Boolean(effectiveTargetTile.isRoad);
    const policySpeedMult = player.policyCode === "EXPEDITION" ? 1.2 : 1.0;
    let allianceSpeedMult = 1.0;
    if (player.allianceId) {
      const alliances = await this.worldRepo.getAlliancesBySeason(season.id);
      const myAlliance = alliances.find((a) => a.id === player.allianceId);
      allianceSpeedMult = getAllianceTechBonuses(myAlliance?.techLevels).marchSpeedMultiplier;
    }
    // 실서버 단일 엔진 배속 SSOT + DEV 모드 배속/최소 표시 시간/교전 시간 오버라이드 반영
    const devSpeed = params.devMarchSpeedMultiplier && params.devMarchSpeedMultiplier > 1
      ? Math.min(100, params.devMarchSpeedMultiplier)
      : 1;
    const minOutboundSec = Math.max(0, Math.min(10, params.devMinOutboundSec ?? 3));
    const battleDurationSec = Math.max(1, Math.min(30, Math.round(params.devBattleDurationSec ?? 4)));
    const syncReturnSpeed = params.devSyncReturnSpeed !== false;
    const effectiveSpeedMult = resolveEffectiveServerSpeedMultiplier(season) * devSpeed;
    const rawDurationSec = calculateUnifiedMarchDurationSeconds({
      distanceTiles: effectiveDistanceTiles,
      onRoad,
      speedMultiplier: effectiveSpeedMult,
    });
    const scenarioMods = resolveLiveScenarioModifiers({
      player,
      nowMs: now.getTime(),
      isCitySiege: Boolean(effectiveTargetTile.cityId),
    });
    const floorSec = minOutboundSec > 0 ? minOutboundSec : 0.8;
    const durationSec = Math.max(
      floorSec,
      Number((rawDurationSec / (policySpeedMult * allianceSpeedMult * scenarioMods.marchSpeedMult)).toFixed(1))
    );
    const arrivesAt = new Date(now.getTime() + durationSec * 1000).toISOString();

    // #11: 출진 전 단일 출처 승률·예상 손실을 서버 행군 레코드에 기록해 전보에서 비교 가능하게!
    const pGenerals = await this.playerRepo.getPlayerGenerals(player.id);
    const pgMap = new Map(pGenerals.map((pg) => [pg.id, pg]));
    const squadGenerals = [squad.commanderPgId, squad.vice1PgId, squad.vice2PgId]
      .map((id) => (id ? pgMap.get(id) : undefined))
      .filter((pg): pg is NonNullable<typeof pg> => Boolean(pg));
    const minSquadLevel =
      squadGenerals.length > 0 ? Math.min(...squadGenerals.map((pg) => pg.level)) : 1;
    const isLowLevelFreeRoadPave =
      !isMoveOnly &&
      !effectiveTargetTile.ownerPlayerId &&
      !effectiveTargetTile.cityId &&
      evaluateOfficialTileStaminaCost({
        minGeneralLevel: minSquadLevel,
        targetTileLevel: effectiveTargetTile.resourceLevel || 1,
        isPvp: false,
      }).isFreeRoadPave;
    const staminaCost =
      params.devInfiniteStamina || isLowLevelFreeRoadPave
        ? 0
        : calculateLoopStaminaCost({ distanceTiles: effectiveDistanceTiles, includeBattle: !isMoveOnly });
    const targetCity = effectiveTargetTile.cityId
      ? await this.worldRepo.getCityById(effectiveTargetTile.cityId)
      : null;
    const defenderPower = resolveEffectiveDefenderPower(effectiveTargetTile, targetCity);
    const odds = estimateBattleOdds({
      squad,
      squadGenerals,
      targetTile: effectiveTargetTile,
      targetCity,
      morale: 100,
    });
    const routePlans = predictMarchRoutePlans({
      distanceTiles: effectiveDistanceTiles,
      attackerTroops: squad.troopsCount,
      effectiveAttackPower: odds.effectiveAttackPower,
      defenderPower,
      onRoad,
      speedMultiplier: effectiveSpeedMult,
    });

    const devTiming = {
      marchSpeedMultiplier: devSpeed,
      battleDurationSec,
      minOutboundSec,
      syncReturnSpeed,
      infiniteStamina: Boolean(params.devInfiniteStamina),
    };

    const createdMarch = await this.marchRepo.createMarch({
      seasonId: season.id,
      playerId: player.id,
      squadId: squad.id,
      actionType: isMoveOnly ? "REINFORCE" : effectiveTargetTile.cityId ? "SIEGE" : "OCCUPY",
      commandType: isMoveOnly ? requestedCommand : effectiveTargetTile.cityId ? "SIEGE" : "OCCUPY",
      originQ: origin.q,
      originR: origin.r,
      targetQ: effectiveTarget.q,
      targetR: effectiveTarget.r,
      arrivesAt,
      staminaCost,
      durationSec,
      predictedJson: {
        winChancePct: odds.winRatePercent,
        verdictLabel: odds.verdictTierLabel,
        expectedLossMin: routePlans.direct.expectedLossMin,
        expectedLossMax: routePlans.direct.expectedLossMax,
        attackerPower: odds.effectiveAttackPower,
        defenderPower: odds.effectiveDefenderPower,
        devTiming,
        siegeGateCoord: siegeCampGate
          ? { q: siegeCampGate.gateQ, r: siegeCampGate.gateR, gateLabel: siegeCampGate.gateLabel }
          : undefined,
        autoChain:
          chainRemaining.length > 0
            ? {
                remaining: chainRemaining,
                finalAutoReturn: desiredFinalAutoReturn,
                finalTargetIsCity: Boolean(targetTile.cityId),
                devTiming,
              }
            : undefined,
      },
    });

    return createdMarch;
  }
}
