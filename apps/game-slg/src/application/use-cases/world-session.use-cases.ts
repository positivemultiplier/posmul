import type {
  AllianceEntity,
  AllianceRallyEntity,
  BattleReportEntity,
  ChatMessageEntity,
  CityEntity,
  GeneralEntity,
  HexTileEntity,
  MarchEntity,
  PlayerEntity,
  PlayerEquipmentEntity,
  PlayerGeneralEntity,
  SeasonConfig,
  SquadEntity,
  WorldBossEntity,
} from "@/domain/entities/game-models";
import type {
  ICitySiegeRepository,
  IDeepGameplayRepository,
  IGameWorldRepository,
  IMarchRepository,
  IPlayerRepository,
  ISocialAndBossRepository,
} from "@/domain/ports/repositories";
import type { IDonationBridgePort, IPredictionBridgePort } from "@/domain/ports/posmul-bridges";
import { HexCoord } from "@/domain/value-objects/hex-coord";
import { simulateBattle } from "@/domain/services/battle-simulator.service";
import { isCityHoldReadyToConfirm } from "@/domain/services/city-siege-policy";
import { calculateMarchMorale } from "@/domain/services/morale-and-wounded";
import {
  evaluateFieldStructureCombatModifiers,
  generateDeterministicGarrisonInfo,
  getAllianceTechBonuses,
  getScoutAdvantageMultiplier,
} from "@/domain/services/slg-depth-systems";
import {
  getAcademyCombatBonuses,
  getDiplomacyAttackMultiplier,
} from "@/domain/services/slg-mega-systems";

export interface WorldSnapshotDto {
  readonly season: SeasonConfig;
  readonly tiles: HexTileEntity[];
  readonly cities: CityEntity[];
  readonly alliances: AllianceEntity[];
  readonly players: PlayerEntity[];
  readonly allGenerals: GeneralEntity[];
  readonly activeMarches: MarchEntity[];
  readonly worldBosses: WorldBossEntity[];
  readonly chatMessages: ChatMessageEntity[];
  readonly activeRallies: AllianceRallyEntity[];
  readonly myPlayer: PlayerEntity | null;
  readonly myGenerals: PlayerGeneralEntity[];
  readonly mySquads: SquadEntity[];
  readonly myEquipments: PlayerEquipmentEntity[];
  readonly myBattleReports: BattleReportEntity[];
  readonly serverNowIso: string;
}

const FACTION_PALETTE = ["#2E8B75", "#D97706", "#7C3AED", "#0EA5E9", "#EC4899", "#84CC16"];

/** 도착한 행군과 수성 완료 성채, 만료 연맹 집결을 서버 권위로 일괄 정산하는 유스케이스 */
export class ResolvePendingEventsUseCase {
  constructor(
    private readonly worldRepo: IGameWorldRepository,
    private readonly playerRepo: IPlayerRepository,
    private readonly marchRepo: IMarchRepository,
    private readonly citySiegeRepo: ICitySiegeRepository,
    private readonly socialBossRepo: ISocialAndBossRepository,
    private readonly deepRepo: IDeepGameplayRepository,
    private readonly donationBridge: IDonationBridgePort,
    private readonly predictionBridge: IPredictionBridgePort
  ) {}

  async execute(seasonId: string): Promise<{ readonly resolvedMarches: number; readonly confirmedCities: number }> {
    const now = new Date();
    const nowIso = now.toISOString();
    const arrived = await this.marchRepo.getArrivedMarches(seasonId, nowIso);
    let resolvedMarches = 0;
    let cachedTiles: HexTileEntity[] | null = null;

    for (const march of arrived) {
      // 고속 귀환 행군 본성 도착 완료 처리
      if (march.actionType === "RETURN") {
        const retRes = await this.marchRepo.completeReturnMarchAtomic(march.id);
        if (!retRes.alreadyResolved) resolvedMarches += 1;
        continue;
      }

      const [tile, squads, pGenerals, atkPlayer] = await Promise.all([
        this.worldRepo.getTile(seasonId, march.targetQ, march.targetR),
        this.playerRepo.getPlayerSquads(march.playerId),
        this.playerRepo.getPlayerGenerals(march.playerId),
        this.playerRepo.findById(march.playerId),
      ]);
      const squad = squads.find((s) => s.id === march.squadId);
      if (!tile || !squad) continue;

      if (!cachedTiles) {
        cachedTiles = await this.worldRepo.getTilesBySeason(seasonId);
      }

      const targetCoord = new HexCoord(march.targetQ, march.targetR);
      const dist = new HexCoord(march.originQ, march.originR).distanceTo(targetCoord);
      const hasNearbyFort = cachedTiles.some(
        (t) =>
          t.buildingType === "FORT" &&
          (t.ownerPlayerId === march.playerId ||
            (Boolean(atkPlayer?.allianceId) && t.ownerAllianceId === atkPlayer?.allianceId)) &&
          new HexCoord(t.q, t.r).distanceTo(targetCoord) <= 3
      );
      const morale = calculateMarchMorale(dist, hasNearbyFort);

      const pgMap = new Map(pGenerals.map((pg) => [pg.id, pg]));
      const squadGenerals = [squad.commanderPgId, squad.vice1PgId, squad.vice2PgId]
        .map((id) => (id ? pgMap.get(id) : undefined))
        .filter((pg): pg is PlayerGeneralEntity => Boolean(pg))
        .map((pg) => ({
          level: pg.level,
          bonusMight: pg.bonusMight ?? 0,
          bonusIntellect: pg.bonusIntellect ?? 0,
          bonusLeadership: pg.bonusLeadership ?? 0,
          bonusSpeed: pg.bonusSpeed ?? 0,
          isAwakened: pg.isAwakened ?? false,
          tacticLevel: pg.tacticLevel ?? 1,
          equippedTactics: [pg.equippedTactic1, pg.equippedTactic2].filter((t): t is string => Boolean(t)),
          equipmentCodes: [pg.weaponCode, pg.mountCode, pg.bookCode].filter((c): c is string => Boolean(c)),
          general: pg.general,
        }));

      const garrisonInfo = generateDeterministicGarrisonInfo({ seasonId, tile });
      const scoutEntry = atkPlayer?.scoutedTiles?.[`${tile.q},${tile.r}`] ?? null;
      const scoutMult = getScoutAdvantageMultiplier({
        scoutEntry,
        attackerTroop: squad.troopType,
        nowMs: now.getTime(),
      });
      const structMods = evaluateFieldStructureCombatModifiers({
        allTiles: cachedTiles,
        targetTile: tile,
        attackerPlayerId: march.playerId,
        attackerAllianceId: atkPlayer?.allianceId ?? null,
      });
      let allianceSiegeMult = 1.0;
      let diplomacyAtkMult = 1.0;
      if (atkPlayer?.allianceId) {
        const allAlliances = await this.worldRepo.getAlliancesBySeason(seasonId);
        const atkAlliance = allAlliances.find((a) => a.id === atkPlayer.allianceId);
        if (tile.cityId) {
          allianceSiegeMult = getAllianceTechBonuses(atkAlliance?.techLevels).siegeDamageMultiplier;
        }
        if (tile.ownerAllianceId && atkAlliance?.diplomacy) {
          diplomacyAtkMult = getDiplomacyAttackMultiplier(atkAlliance.diplomacy[tile.ownerAllianceId]);
        }
      }
      const academyBonus = getAcademyCombatBonuses(atkPlayer?.academyTech);

      const targetCity = tile.cityId
        ? await this.worldRepo.getCityById(tile.cityId)
        : null;
      const cityDefenderTroops = targetCity
        ? Math.max(800, tile.garrisonPower, Math.round(targetCity.garrisonPower * 0.45))
        : Math.max(80, tile.garrisonPower);
      const cityDefenderGenerals = targetCity
        ? [
            {
              level: targetCity.tier <= 1 ? 28 : targetCity.tier === 2 ? 22 : 16,
              equippedTactics: ["난공불락"],
              general: {
                id: `city-guard-${targetCity.id}`,
                code: "CITY_GARRISON",
                name: targetCity.tier <= 1 ? `${targetCity.name} 금군 도위` : `${targetCity.name} 수성 도위`,
                faction: "QUN" as const,
                rarity: targetCity.tier <= 1 ? 5 : 4,
                might: targetCity.tier <= 1 ? 84 : 74,
                intellect: 68,
                leadership: targetCity.tier <= 1 ? 88 : 78,
                speed: 62,
                skillName: "철벽 수성진",
                skillType: "PASSIVE" as const,
                skillRate: 0.42,
                skillPower: 1.25,
                skillDesc: "성채 방어선을 굳건히 지켜 적 공성대의 피해를 경감합니다.",
                portraitUrl: null,
                aptitudes: { CAVALRY: "B" as const, SHIELD: "S" as const, ARCHER: "A" as const, SPEAR: "A" as const, SIEGE: "B" as const },
              },
            },
          ]
        : [];

      const seed = Array.from(march.id).reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) | 0, 17);
      const battle = simulateBattle({
        seed,
        attacker: {
          name: squad.name,
          troopType: squad.troopType,
          formation: squad.formation,
          policyCode: atkPlayer?.policyCode ?? "FARM_ARMY",
          morale,
          externalOffenseMult: scoutMult * structMods.attackerWatchtowerMult * academyBonus.offenseMult * diplomacyAtkMult,
          externalDefenseMult: academyBonus.defenseMult,
          externalSiegeMult: allianceSiegeMult,
          troops: Math.max(100, squad.troopsCount),
          generals: squadGenerals,
        },
        defender: {
          name: targetCity ? `${targetCity.name} 수비군` : garrisonInfo.defenderName,
          troopType: targetCity ? "SHIELD" : garrisonInfo.troopType,
          externalDefenseMult: structMods.defenderBarricadeMult,
          troops: cityDefenderTroops,
          generals: cityDefenderGenerals,
        },
        isCitySiege: Boolean(tile.cityId),
      });

      const res = await this.marchRepo.applyBattleAndCaptureAtomic({
        marchId: march.id,
        battle,
        newGarrisonPower: battle.remainingDefenderTroops,
      });

      if (!res.alreadyResolved) {
        resolvedMarches += 1;
        // 일반 토지 점령 시 영지 상한을 넘겼다면 낮은 레벨 토지 1칸 자동 교체
        if (res.captured && !tile.cityId) {
          await this.deepRepo.autoAbandonLowestTileIfFullAtomic({
            playerId: march.playerId,
            excludeQ: tile.q,
            excludeR: tile.r,
          });
        }
      }
    }

    // 수성 카운트다운 만료 성채 확정 처리
    const cities = await this.worldRepo.getCitiesBySeason(seasonId);
    let confirmedCities = 0;

    for (const city of cities) {
      if (isCityHoldReadyToConfirm(city, now.getTime())) {
        const confirmed = await this.citySiegeRepo.confirmCityDonationHoldAtomic(city.id);
        if (confirmed.confirmed && confirmed.winnerLabel && city.bounty) {
          confirmedCities += 1;
          await this.donationBridge.recordCityDonationVictory({
            cityId: city.id,
            cityName: city.name,
            bountyTitle: city.bounty.bountyTitle,
            winnerLabel: confirmed.winnerLabel,
            estimatedValueKrw: city.bounty.estimatedValueKrw,
          });
          if (city.bounty.predictionGameId) {
            await this.predictionBridge.settleCitySiegePrediction({
              predictionGameId: city.bounty.predictionGameId,
              winnerLabel: confirmed.winnerLabel,
            });
          }
        }
      }
    }

    // 만료된 연맹 공성·토벌 집결 일제 정산
    await this.socialBossRepo.resolveDueRallies(seasonId);

    // 살아있는 중원: 90초 쿨다운으로 AI 군웅 3세력 능동 영토 확장 틱 실행
    await this.worldRepo.runAiFactionTick(seasonId);

    return { resolvedMarches, confirmedCities };
  }
}

/** 현재 시즌 월드 스냅샷 로드 유스케이스 */
export class GetWorldSnapshotUseCase {
  constructor(
    private readonly worldRepo: IGameWorldRepository,
    private readonly playerRepo: IPlayerRepository,
    private readonly marchRepo: IMarchRepository,
    private readonly deepRepo: IDeepGameplayRepository,
    private readonly socialBossRepo: ISocialAndBossRepository,
    private readonly resolver: ResolvePendingEventsUseCase
  ) {}

  async execute(userId: string | null): Promise<WorldSnapshotDto> {
    const season = await this.worldRepo.getActiveSeason();
    if (!season) {
      throw new Error("활성화된 시즌이 없습니다.");
    }

    // 도착한 행군과 수성 완료 성채, 만료 연맹 집결을 최신 상태로 동기화
    await this.resolver.execute(season.id);

    const [tiles, cities, alliances, players, allGenerals, activeMarches, worldBosses, activeRallies] =
      await Promise.all([
        this.worldRepo.getTilesBySeason(season.id),
        this.worldRepo.getCitiesBySeason(season.id),
        this.worldRepo.getAlliancesBySeason(season.id),
        this.worldRepo.getAllPlayersInSeason(season.id),
        this.worldRepo.getAllGenerals(),
        this.marchRepo.getActiveMarches(season.id),
        this.socialBossRepo.getWorldBosses(season.id),
        this.socialBossRepo.getActiveRallies(season.id),
      ]);

    const myPlayer = userId ? players.find((p) => p.userId === userId) ?? null : null;
    const [chatMessages, myGenerals, mySquads, myEquipments, myBattleReports] = await Promise.all([
      this.socialBossRepo.getRecentChatMessages(season.id, myPlayer?.allianceId ?? null, 40),
      myPlayer ? this.playerRepo.getPlayerGenerals(myPlayer.id) : Promise.resolve([]),
      myPlayer ? this.playerRepo.getPlayerSquads(myPlayer.id) : Promise.resolve([]),
      myPlayer ? this.deepRepo.getPlayerEquipments(myPlayer.id) : Promise.resolve([]),
      myPlayer ? this.marchRepo.getRecentBattleReports(myPlayer.id, 15) : Promise.resolve([]),
    ]);

    return {
      season,
      tiles,
      cities,
      alliances,
      players,
      allGenerals,
      activeMarches,
      worldBosses,
      chatMessages,
      activeRallies,
      myPlayer,
      myGenerals,
      mySquads,
      myEquipments,
      myBattleReports,
      serverNowIso: new Date().toISOString(),
    };
  }
}

/** 신규 군주 시즌 진입 유스케이스 (외곽 빈 평야 주성 자동 배정) */
export class JoinSeasonUseCase {
  constructor(
    private readonly worldRepo: IGameWorldRepository,
    private readonly playerRepo: IPlayerRepository
  ) {}

  async execute(params: { readonly userId: string; readonly nickname: string }): Promise<PlayerEntity> {
    const season = await this.worldRepo.getActiveSeason();
    if (!season) throw new Error("활성 시즌을 찾을 수 없습니다.");

    const existing = await this.playerRepo.findByUserInSeason(season.id, params.userId);
    if (existing) return existing;

    const [tiles, players] = await Promise.all([
      this.worldRepo.getTilesBySeason(season.id),
      this.worldRepo.getAllPlayersInSeason(season.id),
    ]);

    const occupiedHomes = players.map((p) => new HexCoord(p.homeQ, p.homeR));
    const candidates = tiles.filter(
      (t) =>
        t.ownerPlayerId === null &&
        t.cityId === null &&
        t.terrain !== "MOUNTAIN" &&
        t.terrain !== "RIVER" &&
        t.q >= 4 &&
        t.q <= season.mapSize - 5 &&
        t.r >= 4 &&
        t.r <= season.mapSize - 5 &&
        occupiedHomes.every((h) => h.distanceTo(new HexCoord(t.q, t.r)) >= 6)
    );

    const chosen =
      candidates[Math.floor((params.userId.charCodeAt(0) + players.length * 17) % Math.max(1, candidates.length))] ??
      tiles.find((t) => t.ownerPlayerId === null && t.terrain === "PLAIN");

    if (!chosen) throw new Error("배정 가능한 빈 영토가 없습니다.");

    const colorHex = FACTION_PALETTE[players.length % FACTION_PALETTE.length] ?? "#2E8B75";
    return this.playerRepo.createPlayerWithStarterPack({
      seasonId: season.id,
      userId: params.userId,
      nickname: params.nickname.trim(),
      colorHex,
      homeQ: chosen.q,
      homeR: chosen.r,
    });
  }
}
