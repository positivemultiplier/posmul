import { recalculateSquadsMaxTroops } from "@/domain/services/troop-capacity-policy";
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
  PrivateRoomEntity,
  SeasonConfig,
  SeasonSettlementEntity,
  SharedRoadProjectEntity,
  SquadEntity,
  WorldBossEntity,
  WorldKillStreakEntity,
} from "@/domain/entities/game-models";
import type { SquadActiveCommandQueue, SquadQueueCommandItem } from "@/domain/services/command-queue-policy";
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
import {
  buildEnemyCastleDefenseOrder,
  buildServerCastleFallMutationPlan,
  executeEnemyCastleAssaultSequence,
  findEnemyHomeCastleAtCoord,
} from "@/domain/services/castle-assault-policy";
import { getCityDefenseForceSpec } from "@/domain/services/city-siege-policy";
import {
  evaluateSevereInjuryAndRestStacks,
  hydrateRestFatigueState,
} from "@/domain/services/cheongyeol-combat-depth";
import {
  evaluateBeiguyizhanPolicy,
  evaluateOfficialTileStaminaCost,
} from "@/domain/services/cheonha-official-guide-policy";
import { resolveProvinceZoneAtCoord } from "@/domain/services/s1-province-map";
import { isNewbiePeriodActive } from "@/domain/services/squad-member-troops-policy";
import { resolveEffectiveServerSpeedMultiplier } from "@/domain/services/runtime-mode-policy";
import { addResourceRespectingCap } from "@/domain/services/resource-sync.service";
import { selectNewPlayerSpawnCoord } from "@/domain/services/new-player-spawn-policy";
import { getSeasonRoleCombatBonuses } from "@/domain/services/season-macro-policy";
import { resolveSquadProgressionCombatBonus } from "@/domain/services/cheonha-progression-combat-bonus";
import {
  computeRecoveredWoundedTroops,
  resolveLiveScenarioModifiers,
} from "@/domain/services/cheonha-live-scenario-modifiers";
import { simulateBattleWithV3 } from "@/domain/services/combat-v3-battle-adapter";
import { calculateMarchMorale } from "@/domain/services/morale-and-wounded";
import {
  calculateLoopStaminaCost,
  calculateUnifiedMarchDurationSeconds,
  resolveEffectiveDefenderPower,
} from "@/domain/services/player-loop-config";
import { getGameAdminClient } from "@/infrastructure/supabase/admin";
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
  readonly roadProjects?: SharedRoadProjectEntity[];
  readonly seasonSettlement?: SeasonSettlementEntity | null;
  readonly serverCommandQueues?: Record<string, SquadActiveCommandQueue>;
  readonly worldKillStreaks?: WorldKillStreakEntity[];
  readonly currentPrivateRoom?: PrivateRoomEntity | null;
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
    let cachedPlayers: PlayerEntity[] | null = null;

    for (const march of arrived) {
      // 고속 귀환 행군 본성 도착 완료 처리
      if (march.actionType === "RETURN") {
        const retRes = await this.marchRepo.completeReturnMarchAtomic(march.id);
        if (!retRes.alreadyResolved) resolvedMarches += 1;
        continue;
      }

      // 순수 행군(MARCH) / 주둔(GARRISON): 교전·점령 없이 목표 좌표에 도착해 대기(GARRISONED)
      if (
        march.actionType === "REINFORCE" ||
        march.commandType === "MARCH" ||
        march.commandType === "GARRISON"
      ) {
        const db = getGameAdminClient();
        const { data: updatedMarch } = await db
          .schema("vertical_game")
          .from("marches")
          .update({ status: "RESOLVED" })
          .eq("id", march.id)
          .eq("status", "MARCHING")
          .select("id")
          .maybeSingle();
        if (updatedMarch) {
          await db
            .schema("vertical_game")
            .from("squads")
            .update({
              status: "GARRISONED",
              current_q: march.targetQ,
              current_r: march.targetR,
              updated_at: nowIso,
            })
            .eq("id", march.squadId);
          resolvedMarches += 1;
        }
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
      if (!cachedPlayers) {
        cachedPlayers = await this.worldRepo.getAllPlayersInSeason(seasonId);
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
      const rawSquadPlayerGenerals = [squad.commanderPgId, squad.vice1PgId, squad.vice2PgId]
        .map((id) => (id ? pgMap.get(id) : undefined))
        .filter((pg): pg is PlayerGeneralEntity => Boolean(pg));
      const progressionBonus = resolveSquadProgressionCombatBonus({
        player: atkPlayer ?? null,
        squadId: squad.id,
        generals: rawSquadPlayerGenerals,
      });
      const squadGenerals = progressionBonus.enrichedGenerals.map((pg) => ({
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
      let allianceSiegeMult = progressionBonus.siegeMult;
      let diplomacyAtkMult = 1.0;
      if (atkPlayer?.allianceId) {
        const allAlliances = await this.worldRepo.getAlliancesBySeason(seasonId);
        const atkAlliance = allAlliances.find((a) => a.id === atkPlayer.allianceId);
        if (tile.cityId) {
          allianceSiegeMult = Number(
            (
              getAllianceTechBonuses(atkAlliance?.techLevels).siegeDamageMultiplier *
              progressionBonus.siegeMult
            ).toFixed(4)
          );
        }
        if (tile.ownerAllianceId && atkAlliance?.diplomacy) {
          diplomacyAtkMult = getDiplomacyAttackMultiplier(atkAlliance.diplomacy[tile.ownerAllianceId]);
        }
      }
      const academyBonus = getAcademyCombatBonuses(atkPlayer?.academyTech);

      const targetCity = tile.cityId
        ? await this.worldRepo.getCityById(tile.cityId)
        : null;
      // 성을 지키는 플레이어/연맹 부대가 성벽(반경 내)에 주둔(GARRISONED) 중이면 성벽 방어전 병력에 합류!
      let wallGarrisonedPlayerSquadCount = 0;
      let wallGarrisonedPlayerTroops = 0;
      if (targetCity && targetCity.ownerPlayerId && targetCity.ownerPlayerId !== march.playerId) {
        const cityOwnerSquads = await this.playerRepo.getPlayerSquads(targetCity.ownerPlayerId);
        const wallRadius = targetCity.tier <= 1 ? 3 : 2;
        const wallSquads = cityOwnerSquads.filter(
          (sq) =>
            sq.status === "GARRISONED" &&
            sq.troopsCount > 0 &&
            Math.max(Math.abs(sq.currentQ - targetCity.centerQ), Math.abs(sq.currentR - targetCity.centerR)) <= wallRadius
        );
        wallGarrisonedPlayerSquadCount = wallSquads.length;
        wallGarrisonedPlayerTroops = wallSquads.reduce((acc, sq) => acc + sq.troopsCount, 0);
      }
      const baseCityDefenderTroops = resolveEffectiveDefenderPower(tile, targetCity);
      const cityDefenseSpec = targetCity ? getCityDefenseForceSpec(targetCity.tier) : null;
      // 정통 2중 방어선:
      // ① 1차 성지 주둔부대(驻守部队) 생존 시: 한 번에 최대 2개 수비 편대(troopsPerWave×2)가 성벽에서 순차 교전!
      // ② 주둔부대 0부대 전멸 시: 2차 성방군(城防军, 1,000~3,000명)이 성벽에서 자동 방어 출격(100병력 꼼수 철거 차단)!
      const isWallDefenseCorpsPhase = Boolean(targetCity && baseCityDefenderTroops <= 0);
      const engagedCityGarrisonWaveTroops =
        targetCity && cityDefenseSpec
          ? isWallDefenseCorpsPhase
            ? cityDefenseSpec.wallDefenseCorpsTroops
            : Math.min(baseCityDefenderTroops, cityDefenseSpec.troopsPerWave * 2)
          : baseCityDefenderTroops;
      const cityDefenderTroops = engagedCityGarrisonWaveTroops + wallGarrisonedPlayerTroops;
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
      // 전체 시즌 군주 목록에서 2×2 주성 좌표 기준으로 적 주성 판정 (AI 군주 타일 owner_player_id가 null이거나 선점된 경우 포함)
      const enemyHomeCastle: PlayerEntity | null = !targetCity
        ? findEnemyHomeCastleAtCoord({
            q: tile.q,
            r: tile.r,
            players: cachedPlayers,
            attackerPlayerId: march.playerId,
            attackerAllianceId: atkPlayer?.allianceId ?? null,
          })
        : null;

      const atkRoleBonuses = getSeasonRoleCombatBonuses(atkPlayer?.loungeRole);
      const scenarioMods = resolveLiveScenarioModifiers({
        player: atkPlayer ?? null,
        nowMs: now.getTime(),
        isCitySiege: Boolean(tile.cityId || enemyHomeCastle),
      });

      let battle: ReturnType<typeof simulateBattleWithV3>;
      if (enemyHomeCastle) {
        // 정통 SLG 상대 성 3단계 공성: ① 주둔·동맹군 → ② 내성 수비병 → ③ 상대 1~5부대
        const defenderSquads = await this.playerRepo.getPlayerSquads(enemyHomeCastle.id);
        const castleKeySet = new Set([
          `${enemyHomeCastle.homeQ},${enemyHomeCastle.homeR}`,
          `${enemyHomeCastle.homeQ + 1},${enemyHomeCastle.homeR}`,
          `${enemyHomeCastle.homeQ},${enemyHomeCastle.homeR + 1}`,
          `${enemyHomeCastle.homeQ + 1},${enemyHomeCastle.homeR + 1}`,
        ]);
        const garrisonedDefenderSquads = defenderSquads.filter(
          (sq) => sq.status === "GARRISONED" && castleKeySet.has(`${sq.currentQ},${sq.currentR}`)
        );
        const defenderHomeSquads = defenderSquads.filter(
          (sq) => sq.status === "IDLE" && sq.slotIndex >= 1 && sq.slotIndex <= 5
        );
        const waves = buildEnemyCastleDefenseOrder({
          defenderPlayer: enemyHomeCastle,
          garrisonedDefenderSquads,
          defenderHomeSquads: defenderSquads.length > 0 ? defenderHomeSquads : undefined,
        });
        battle = executeEnemyCastleAssaultSequence({
          seed,
          attackerName: squad.name,
          attackerTroopType: squad.troopType,
          attackerFormation: squad.formation,
          attackerPolicyCode: atkPlayer?.policyCode ?? "FARM_ARMY",
          attackerMorale: morale,
          attackerOffenseMult:
            scoutMult *
            structMods.attackerWatchtowerMult *
            academyBonus.offenseMult *
            diplomacyAtkMult *
            atkRoleBonuses.offenseMult *
            progressionBonus.offenseMult,
          attackerDefenseMult:
            academyBonus.defenseMult *
            atkRoleBonuses.defenseMult *
            progressionBonus.defenseMult *
            scenarioMods.defenseMult,
          attackerSiegeMult:
            allianceSiegeMult * atkRoleBonuses.siegeMult * scenarioMods.siegeDamageMult,
          attackerInitialTroops: Math.max(100, squad.troopsCount),
          attackerGenerals: squadGenerals,
          defenderDefenseMult: structMods.defenderBarricadeMult,
          waves,
        }).battle;
      } else {
        battle = simulateBattleWithV3({
          seed,
          attacker: {
            name: squad.name,
            troopType: squad.troopType,
            formation: squad.formation,
            policyCode: atkPlayer?.policyCode ?? "FARM_ARMY",
            morale,
            externalOffenseMult:
              scoutMult *
              structMods.attackerWatchtowerMult *
              academyBonus.offenseMult *
              diplomacyAtkMult *
              atkRoleBonuses.offenseMult *
              progressionBonus.offenseMult,
            externalDefenseMult:
              academyBonus.defenseMult *
              atkRoleBonuses.defenseMult *
              progressionBonus.defenseMult *
              scenarioMods.defenseMult,
            externalSiegeMult:
              allianceSiegeMult * atkRoleBonuses.siegeMult * scenarioMods.siegeDamageMult,
            troops: Math.max(100, squad.troopsCount),
            generals: squadGenerals,
          },
          defender: {
            name: targetCity
              ? isWallDefenseCorpsPhase
                ? `${targetCity.name} 성방군(城防军)`
                : wallGarrisonedPlayerSquadCount > 0
                  ? `${targetCity.name} 성벽 주둔부대(수성 ${wallGarrisonedPlayerSquadCount}부대 합류)`
                  : `${targetCity.name} 성벽 주둔부대`
              : garrisonInfo.defenderName,
            troopType: targetCity ? "SHIELD" : garrisonInfo.troopType,
            externalDefenseMult: structMods.defenderBarricadeMult,
            troops: cityDefenderTroops,
            generals: cityDefenderGenerals,
          },
          isCitySiege: Boolean(tile.cityId),
        });
      }

      // 웨이브 교전 잔여 성채 수비 병력 계산: 1차 주둔부대는 남은 후속 편대 합산, 2차 성방군 단계는 0 유지
      const remainingCityGarrisonAfterBattle = targetCity
        ? isWallDefenseCorpsPhase
          ? 0
          : Math.max(0, baseCityDefenderTroops - engagedCityGarrisonWaveTroops) +
            Math.min(engagedCityGarrisonWaveTroops, battle.remainingDefenderTroops)
        : battle.remainingDefenderTroops;

      const pred = march.predictedJson;
      const siegeGateCoord = (pred?.siegeGateCoord ?? null) as { readonly gateLabel?: string } | null;
      const gateName = siegeGateCoord?.gateLabel ?? "성벽";
      const siegeWallStageSuffix = targetCity
        ? !isWallDefenseCorpsPhase
          ? remainingCityGarrisonAfterBattle === 0
            ? ` | 🛡️ [${targetCity.name} ${gateName} 주둔부대 전멸! 이제 2차 성방군(${cityDefenseSpec?.wallDefenseCorpsTroops.toLocaleString() ?? "1,000"}명) 격파 및 성벽 내구도 파괴 개시!]`
            : ` | 🛡️ [${targetCity.name} ${gateName} 주둔부대 교전 · 잔여 주둔군 ${remainingCityGarrisonAfterBattle.toLocaleString()}명]`
          : battle.outcome === "VICTORY"
            ? ` | 🔨 [${targetCity.name} ${gateName} 성방군(${cityDefenseSpec?.wallDefenseCorpsTroops.toLocaleString() ?? "1,000"}명) 격파 → 성벽 내구도 파괴!]`
            : ` | 🏰 [${targetCity.name} ${gateName} 성방군(${cityDefenseSpec?.wallDefenseCorpsTroops.toLocaleString() ?? "1,000"}명) 방어 성공! 철거대 병력을 보강하세요]`
        : "";
      const predictionCompareSuffix =
        pred && typeof pred.winChancePct === "number"
          ? ` | [예측 vs 실제] 승률 ${pred.winChancePct}%(${pred.verdictLabel ?? "-"}) · 예상 손실 ${pred.expectedLossMin ?? 0}~${pred.expectedLossMax ?? 0}명 → 실제 ${battle.outcome === "VICTORY" ? "승리" : battle.outcome === "DEFEAT" ? "패배" : "무승부"}(손실 ${battle.attackerLosses}명)`
          : "";
      const recoveredWounded = computeRecoveredWoundedTroops({
        attackerLosses: battle.attackerLosses,
        woundedRecoveryRatio: scenarioMods.woundedRecoveryRatio,
      });
      const woundedText = recoveredWounded > 0 ? ` · 부상병 +${recoveredWounded.toLocaleString()}명 회수` : "";
      const scenarioBuffSuffix =
        scenarioMods.activeBadges.length > 0
          ? ` | ⚡ [시나리오 버프: ${scenarioMods.activeBadges.join(" · ")}${woundedText}]`
          : "";
      const battleWithCompare = {
        ...battle,
        summary: `${battle.summary}${siegeWallStageSuffix}${predictionCompareSuffix}${scenarioBuffSuffix}`,
      };

      const res = await this.marchRepo.applyBattleAndCaptureAtomic({
        marchId: march.id,
        battle: battleWithCompare,
        newGarrisonPower: remainingCityGarrisonAfterBattle,
      });

      if (!res.alreadyResolved) {
        resolvedMarches += 1;

        // MOD-38: 시나리오 계책(절대 반격)·부흥의 시작·연의 전법(인덕 구휼) 부상병 예비병 실서버 DB 즉시 회수
        if (recoveredWounded > 0 && atkPlayer) {
          const db = getGameAdminClient();
          const { data: rRow } = await db
            .schema("vertical_game")
            .from("players")
            .select("reserve_troops")
            .eq("id", atkPlayer.id)
            .maybeSingle();
          const curReserve = Math.max(0, Number(rRow?.reserve_troops ?? atkPlayer.reserveTroops ?? 0));
          await db
            .schema("vertical_game")
            .from("players")
            .update({ reserve_troops: curReserve + recoveredWounded })
            .eq("id", atkPlayer.id);
        }

        // ★ 실서버 PvP 공식 규칙: 열세 동맹 [배구일전](손실 50% 군량 반환) & PvP 패배 휴군 스택 DB 영속화
        const isRealPvpBattle = Boolean(
          (enemyHomeCastle || (tile.ownerPlayerId && tile.ownerPlayerId !== march.playerId)) && atkPlayer
        );
        if (isRealPvpBattle && atkPlayer) {
          const db = getGameAdminClient();
          const extraSummaryNotes: string[] = [];

          // 1) 열세 동맹 보호 계책 [배구일전]: 동맹 패업 < 150 & 시작주 교전 시 손실 병력 50% 군량 DB 반환
          if (battle.attackerLosses > 0 && atkPlayer.allianceId) {
            const [allCities, allAlliances, activeSeason] = await Promise.all([
              this.worldRepo.getCitiesBySeason(seasonId),
              this.worldRepo.getAlliancesBySeason(seasonId),
              this.worldRepo.getActiveSeason(),
            ]);
            const myAlly = allAlliances.find((a) => a.id === atkPlayer.allianceId);
            const ownedCities = allCities.filter((c) => c.ownerAllianceId === atkPlayer.allianceId);
            const hegemonyScore =
              ownedCities.reduce((sum, c) => sum + (c.tier === 1 ? 200 : c.tier === 2 ? 100 : 50), 0) +
              Math.max(0, myAlly?.memberCount ?? 0) * 10;
            const provLookup = resolveProvinceZoneAtCoord(tile.q, tile.r, activeSeason?.mapSize ?? 120);
            const beigu = evaluateBeiguyizhanPolicy({
              allianceHegemonyScore: hegemonyScore,
              isInStartingProvince: provLookup.region.tier === "STARTING",
              lostTroops: battle.attackerLosses,
            });
            if (beigu.isActive && beigu.refundedFood > 0) {
              const nextFood = addResourceRespectingCap(
                atkPlayer.resources.food,
                beigu.refundedFood,
                atkPlayer.storageCap
              ).next;
              await db
                .schema("vertical_game")
                .from("players")
                .update({ food: Math.floor(nextFood) })
                .eq("id", atkPlayer.id);
              extraSummaryNotes.push(
                `🔥 [배구일전] 시작주 교전 손실 50% 군량 +${beigu.refundedFood.toLocaleString()} 반환`
              );
            }
          }

          // 2) PvP 패배 시 휴군 스택(+3스택, 최대 20스택) & 중상 회복 시각 DB 영속화
          if (battle.outcome === "DEFEAT") {
            const { data: pRow } = await db
              .schema("vertical_game")
              .from("players")
              .select("buildings_json")
              .eq("id", atkPlayer.id)
              .maybeSingle();
            const prevBuildings =
              pRow?.buildings_json && typeof pRow.buildings_json === "object"
                ? (pRow.buildings_json as Record<string, unknown>)
                : {};
            const hydratedRest = hydrateRestFatigueState(prevBuildings.pvp_rest_fatigue, now.getTime());
            const prof = String(atkPlayer.professionId ?? "").toUpperCase();
            const isJinJunRole = prof === "ZHENJUN" || prof === "JINJUN" || prof === "VANGUARD";
            const hasJinJunXuanWei = isJinJunRole || hydratedRest.xuanweiActive;
            const hasQishengBuff = Boolean(
              hydratedRest.qishengBuffUntilMs && hydratedRest.qishengBuffUntilMs > now.getTime()
            );
            const injury = evaluateSevereInjuryAndRestStacks({
              isNewbiePeriod: isNewbiePeriodActive(atkPlayer.newbieShieldUntil),
              isLuoyangSiegePhase: true,
              isPvpBattle: true,
              currentRestStacks: hydratedRest.stacks,
              hasJinJunXuanWei,
              hasQishengBuff,
            });
            await db
              .schema("vertical_game")
              .from("players")
              .update({
                buildings_json: {
                  ...prevBuildings,
                  pvp_rest_fatigue: {
                    ...hydratedRest,
                    stacks: injury.nextRestStacks,
                    updatedAtMs: now.getTime(),
                    injuredUntil: new Date(now.getTime() + injury.totalDurationMinutes * 60000).toISOString(),
                  },
                },
              })
              .eq("id", atkPlayer.id);
            extraSummaryNotes.push(injury.badgeLabel);
          }

          if (extraSummaryNotes.length > 0 && res.reportId) {
            await db
              .schema("vertical_game")
              .from("battle_reports")
              .update({ summary: `${battleWithCompare.summary} | ${extraSummaryNotes.join(" · ")}` })
              .eq("id", res.reportId);
          }
        }

        // 정통 SLG 서버 권위 상대 주성(2×2) 함락 · 낙함(포로) · 외곽 안전지대 유배 · 전리품 DB 영속화
        if (enemyHomeCastle && battle.outcome === "VICTORY") {
          const db = getGameAdminClient();
          const [allTiles, allCities, allPlayers] = await Promise.all([
            this.worldRepo.getTilesBySeason(seasonId),
            this.worldRepo.getCitiesBySeason(seasonId),
            this.worldRepo.getAllPlayersInSeason(seasonId),
          ]);
          const plan = buildServerCastleFallMutationPlan({
            defender: enemyHomeCastle,
            attackerPlayerId: march.playerId,
            attackerAllianceId: atkPlayer?.allianceId ?? null,
            tiles: allTiles,
            cities: allCities,
            players: allPlayers,
            nowMs: now.getTime(),
          });

          // 1) 함락된 상대 주성 2×2 풋프린트 타일 소유권 공격자 이전
          for (const pt of plan.fallenFootprintCoords) {
            await db
              .schema("vertical_game")
              .from("hex_tiles")
              .update({
                owner_player_id: march.playerId,
                owner_alliance_id: atkPlayer?.allianceId ?? null,
                captured_at: now.toISOString(),
                updated_at: now.toISOString(),
              })
              .eq("season_id", seasonId)
              .eq("q", pt.q)
              .eq("r", pt.r)
              .is("city_id", null);
          }

          // 1-B) 함락 주성 반경 3칸 내 패배자 영토 중립화 (원거리 자원지는 보존)
          for (const pt of plan.neutralizedSurroundingCoords) {
            await db
              .schema("vertical_game")
              .from("hex_tiles")
              .update({
                owner_player_id: null,
                owner_alliance_id: null,
                updated_at: now.toISOString(),
              })
              .eq("season_id", seasonId)
              .eq("q", pt.q)
              .eq("r", pt.r)
              .eq("owner_player_id", enemyHomeCastle.id)
              .is("city_id", null);
          }

          // 2) 패배 군주 외곽 안전지대 유배 좌표 + 60분 재기 보호막 + 예비병 50% 복구 반영 및 유배 2×2 부지 귀속
          if (plan.exilePlan.status === "CAPTIVE_AND_EXILED" && plan.exilePlan.exileCoord) {
            const exiledCoord = plan.exilePlan.exileCoord;
            cachedPlayers = cachedPlayers.map((p): PlayerEntity =>
              p.id === enemyHomeCastle.id
                ? {
                    ...p,
                    homeQ: exiledCoord.q,
                    homeR: exiledCoord.r,
                    newbieShieldUntil: plan.exilePlan.exileShieldUntilIso,
                    reserveTroops: plan.defenderRestoredReserveTroops,
                  }
                : p
            );
            await db
              .schema("vertical_game")
              .from("players")
              .update({
                home_q: exiledCoord.q,
                home_r: exiledCoord.r,
                newbie_shield_until: plan.exilePlan.exileShieldUntilIso,
                reserve_troops: plan.defenderRestoredReserveTroops,
              })
              .eq("id", enemyHomeCastle.id);

            for (const pt of plan.exileFootprintCoords) {
              await db
                .schema("vertical_game")
                .from("hex_tiles")
                .update({
                  owner_player_id: enemyHomeCastle.id,
                  owner_alliance_id: enemyHomeCastle.allianceId,
                  captured_at: now.toISOString(),
                  updated_at: now.toISOString(),
                })
                .eq("season_id", seasonId)
                .eq("q", pt.q)
                .eq("r", pt.r)
                .is("owner_player_id", null)
                .is("city_id", null);
            }
          } else {
            await db
              .schema("vertical_game")
              .from("players")
              .update({
                newbie_shield_until: plan.exilePlan.exileShieldUntilIso,
                reserve_troops: plan.defenderRestoredReserveTroops,
              })
              .eq("id", enemyHomeCastle.id);
          }

          // 3) 공격자 약탈 전리품(창고 상한 내) + 보너스 전공 영속화
          if (atkPlayer) {
            const cap = atkPlayer.storageCap;
            await db
              .schema("vertical_game")
              .from("players")
              .update({
                food: addResourceRespectingCap(atkPlayer.resources.food, plan.fallRewards.food, cap).next,
                wood: addResourceRespectingCap(atkPlayer.resources.wood, plan.fallRewards.wood, cap).next,
                iron: addResourceRespectingCap(atkPlayer.resources.iron, plan.fallRewards.iron, cap).next,
                stone: addResourceRespectingCap(atkPlayer.resources.stone, plan.fallRewards.stone, cap).next,
                merit_points: (atkPlayer.meritPoints ?? 0) + plan.fallRewards.merit,
              })
              .eq("id", atkPlayer.id);
          }

          // 4) 전투 리포트 요약에 함락·유배·전리품 결과 기록
          if (res.reportId) {
            await db
              .schema("vertical_game")
              .from("battle_reports")
              .update({
                summary: `${battleWithCompare.summary}${plan.reportSummarySuffix}`,
              })
              .eq("id", res.reportId);
          }
        }

        // ★ 연속 점령(autoChain) 파싱
        const rawAutoChain = (pred?.autoChain ?? null) as {
          readonly remaining?: ReadonlyArray<{ readonly q?: unknown; readonly r?: unknown }>;
          readonly finalAutoReturn?: unknown;
          readonly finalTargetIsCity?: unknown;
          readonly devTiming?: {
            readonly marchSpeedMultiplier?: number;
            readonly battleDurationSec?: number;
            readonly minOutboundSec?: number;
            readonly syncReturnSpeed?: boolean;
            readonly infiniteStamina?: boolean;
          };
        } | null;
        const remainingChainSteps = Array.isArray(rawAutoChain?.remaining)
          ? rawAutoChain.remaining
              .filter((s) => typeof s?.q === "number" && typeof s?.r === "number")
              .map((s) => ({ q: s.q as number, r: s.r as number }))
          : [];
        const hasNextAutoChain = remainingChainSteps.length > 0;
        const finalAutoReturn = rawAutoChain?.finalAutoReturn !== false;

        // 일반 토지 점령 시: 토지 꽉 참(fameMaxTiles 초과)이면 포기 대신 도로(is_road=true)로 자동 변환!
        if (res.captured && !tile.cityId && !enemyHomeCastle) {
          const db = getGameAdminClient();
          if (tile.isRoad) {
            await db
              .schema("vertical_game")
              .from("hex_tiles")
              .update({ is_road: false })
              .eq("season_id", seasonId)
              .eq("q", tile.q)
              .eq("r", tile.r);
          }

          const latestTiles = await this.worldRepo.getTilesBySeason(seasonId);
          const myOwnedNonRoad = latestTiles.filter(
            (t) => t.ownerPlayerId === march.playerId && !t.isRoad && !t.cityId
          );
          const myRoadCount = latestTiles.filter(
            (t) => t.ownerPlayerId === march.playerId && t.isRoad
          ).length;
          const fameMax = atkPlayer?.fameMaxTiles ?? 15;
          const maxRoads = atkPlayer?.maxRoads ?? 16;

          if (myOwnedNonRoad.length > fameMax) {
            if (hasNextAutoChain && myRoadCount < maxRoads) {
              // 연속 전진 중간 경유 타일은 토지가 꽉 찼을 때 즉시 도로(is_road=true)로 변환해 연지 유지!
              await db
                .schema("vertical_game")
                .from("hex_tiles")
                .update({ is_road: true })
                .eq("season_id", seasonId)
                .eq("q", tile.q)
                .eq("r", tile.r);
            } else if (myRoadCount < maxRoads) {
              // 최종 타일 점령으로 토지가 꽉 차면 가장 낮은 레벨 비본성 타일 1칸을 도로(is_road=true)로 자동 변환
              const homeFootprint = new Set(
                atkPlayer
                  ? [
                      `${atkPlayer.homeQ},${atkPlayer.homeR}`,
                      `${atkPlayer.homeQ + 1},${atkPlayer.homeR}`,
                      `${atkPlayer.homeQ},${atkPlayer.homeR + 1}`,
                      `${atkPlayer.homeQ + 1},${atkPlayer.homeR + 1}`,
                    ]
                  : []
              );
              const convertible = myOwnedNonRoad
                .filter(
                  (t) =>
                    !(t.q === tile.q && t.r === tile.r) &&
                    !homeFootprint.has(`${t.q},${t.r}`)
                )
                .sort((a, b) => a.resourceLevel - b.resourceLevel)[0];
              if (convertible) {
                await db
                  .schema("vertical_game")
                  .from("hex_tiles")
                  .update({ is_road: true })
                  .eq("season_id", seasonId)
                  .eq("q", convertible.q)
                  .eq("r", convertible.r);
              } else {
                await this.deepRepo.autoAbandonLowestTileIfFullAtomic({
                  playerId: march.playerId,
                  excludeQ: tile.q,
                  excludeR: tile.r,
                });
              }
            } else {
              await this.deepRepo.autoAbandonLowestTileIfFullAtomic({
                playerId: march.playerId,
                excludeQ: tile.q,
                excludeR: tile.r,
              });
            }
          }
        }

        // ★ 연속 순차 점령 자동 전진 (autoChain): 앞 타일 점령 성공 시 즉시 다음 타일로 자동 출진!
        let dispatchedNextChain = false;
        if (hasNextAutoChain) {
          const db = getGameAdminClient();
          if (res.captured) {
            // ★ 레드팀 안전장치: 연속 전진 중 잔여 병력이 30% 미만이면 강제 자살 돌격 방지(자동 중단 + auto_return 원복)
            const { data: freshSquad } = await db
              .schema("vertical_game")
              .from("squads")
              .select("troops_count, max_troops")
              .eq("id", march.squadId)
              .maybeSingle();
            const remainTroops = Number(freshSquad?.troops_count ?? 0);
            const squadMaxTroops = Math.max(1, Number(freshSquad?.max_troops ?? 1));
            const lowTroopSafetyStop = remainTroops <= 0 || remainTroops / squadMaxTroops < 0.3;

            if (lowTroopSafetyStop) {
              await db
                .schema("vertical_game")
                .from("squads")
                .update({ auto_return: finalAutoReturn })
                .eq("id", march.squadId);
            } else {
              const nextPt = remainingChainSteps[0]!;
              const restSteps = remainingChainSteps.slice(1);
              const isFinalStep = restSteps.length === 0;
              const chainTiming = rawAutoChain?.devTiming;
              const devSpeed =
                typeof chainTiming?.marchSpeedMultiplier === "number" && chainTiming.marchSpeedMultiplier > 1
                  ? Math.min(100, chainTiming.marchSpeedMultiplier)
                  : 1;
              const minOutboundSec =
                typeof chainTiming?.minOutboundSec === "number"
                  ? Math.max(0, Math.min(10, chainTiming.minOutboundSec))
                  : 3;
              const currentSeason = await this.worldRepo.getActiveSeason();
              const seasonSpeed = resolveEffectiveServerSpeedMultiplier(currentSeason);
              const stepDist = Math.max(1, Math.abs(nextPt.q - tile.q) + Math.abs(nextPt.r - tile.r));
              const rawStepSec = calculateUnifiedMarchDurationSeconds({
                distanceTiles: stepDist,
                onRoad: false,
                speedMultiplier: seasonSpeed * devSpeed,
              });
              const stepDurationSec = Math.max(minOutboundSec > 0 ? minOutboundSec : 0.8, rawStepSec);
              const nextTilePreview = await this.worldRepo.getTile(seasonId, nextPt.q, nextPt.r);
              const chainMinLv =
                squadGenerals.length > 0 ? Math.min(...squadGenerals.map((pg) => pg.level)) : 1;
              const isChainFreeRoadPave =
                !nextTilePreview?.ownerPlayerId &&
                !nextTilePreview?.cityId &&
                evaluateOfficialTileStaminaCost({
                  minGeneralLevel: chainMinLv,
                  targetTileLevel: nextTilePreview?.resourceLevel ?? 1,
                  isPvp: false,
                }).isFreeRoadPave;
              const stepStaminaCost =
                chainTiming?.infiniteStamina || isChainFreeRoadPave
                  ? 0
                  : calculateLoopStaminaCost({ distanceTiles: stepDist, includeBattle: true });

              try {
                // 다음 목표 타일 실체화 + 마지막 단계면 원래 auto_return 복원
                await this.worldRepo.getTile(seasonId, nextPt.q, nextPt.r);
                await db
                  .schema("vertical_game")
                  .from("squads")
                  .update({ auto_return: isFinalStep ? finalAutoReturn : false })
                  .eq("id", march.squadId);

                const nextActionType =
                  isFinalStep && rawAutoChain?.finalTargetIsCity ? "SIEGE" : "OCCUPY";
                await this.marchRepo.createMarch({
                  seasonId,
                  playerId: march.playerId,
                  squadId: march.squadId,
                  actionType: nextActionType,
                  commandType: nextActionType,
                  originQ: tile.q,
                  originR: tile.r,
                  targetQ: nextPt.q,
                  targetR: nextPt.r,
                  arrivesAt: new Date(Date.now() + stepDurationSec * 1000).toISOString(),
                  staminaCost: stepStaminaCost,
                  durationSec: stepDurationSec,
                  predictedJson: {
                    devTiming: chainTiming,
                    autoChain: !isFinalStep
                      ? {
                          remaining: restSteps,
                          finalAutoReturn,
                          finalTargetIsCity: Boolean(rawAutoChain?.finalTargetIsCity),
                          devTiming: chainTiming,
                        }
                      : undefined,
                  },
                });
                dispatchedNextChain = true;
              } catch {
                // 병력 부족/체력 부족 등으로 다음 전진 불가 시 auto_return 원복
                await db
                  .schema("vertical_game")
                  .from("squads")
                  .update({ auto_return: finalAutoReturn })
                  .eq("id", march.squadId);
              }
            }
          } else {
            // 중간 단계 패배/무승부 시 auto_return 원복
            await db
              .schema("vertical_game")
              .from("squads")
              .update({ auto_return: finalAutoReturn })
              .eq("id", march.squadId);
          }
        }

        // ★ 출진·교전·귀환 시간축 단일화: DB 고정 20~30초 교전 및 1배속 귀환을 DEV/기본 타이밍 설정과 동기화
        if (!dispatchedNextChain) {
          const rawTiming = (pred?.devTiming ?? null) as {
            readonly marchSpeedMultiplier?: unknown;
            readonly battleDurationSec?: unknown;
            readonly syncReturnSpeed?: unknown;
          } | null;
          const devSpeed =
            typeof rawTiming?.marchSpeedMultiplier === "number" && rawTiming.marchSpeedMultiplier > 1
              ? Math.min(100, rawTiming.marchSpeedMultiplier)
              : 1;
          const battleSec =
            typeof rawTiming?.battleDurationSec === "number" && rawTiming.battleDurationSec >= 1
              ? Math.min(30, Math.round(rawTiming.battleDurationSec))
              : 4;
          const syncReturnSpeed = rawTiming?.syncReturnSpeed !== false;
          const db = getGameAdminClient();
          const { data: followMarches } = await db
            .schema("vertical_game")
            .from("marches")
            .select("id, action_type, origin_q, origin_r, target_q, target_r")
            .eq("squad_id", march.squadId)
            .eq("status", "MARCHING")
            .in("action_type", ["RETURN", "REMATCH"])
            .order("departed_at", { ascending: false })
            .limit(1);
          const follow = (followMarches ?? [])[0] as
            | {
                id: string;
                action_type: string;
                origin_q: number;
                origin_r: number;
                target_q: number;
                target_r: number;
              }
            | undefined;
          if (follow) {
            const nowMs = Date.now();
            const battleEndsMs = nowMs + battleSec * 1000;
            let nextArrivesMs = battleEndsMs + 5000;
            if (follow.action_type === "RETURN") {
              const retDist = Math.max(
                1,
                Math.abs(follow.target_q - follow.origin_q) + Math.abs(follow.target_r - follow.origin_r)
              );
              const basePerTile = battle.outcome === "DEFEAT" ? 6 : 5;
              const currentSeason = await this.worldRepo.getActiveSeason();
              const seasonSpeed = resolveEffectiveServerSpeedMultiplier(currentSeason);
              const speedDiv = syncReturnSpeed ? Math.max(1, seasonSpeed * devSpeed) : Math.max(1, seasonSpeed);
              const retSec = Math.max(1.5, Number(((retDist * basePerTile) / speedDiv).toFixed(1)));
              nextArrivesMs = battleEndsMs + Math.round(retSec * 1000);
            }
            await db
              .schema("vertical_game")
              .from("marches")
              .update({
                battle_ends_at: new Date(battleEndsMs).toISOString(),
                arrives_at: new Date(nextArrivesMs).toISOString(),
              })
              .eq("id", follow.id);
          }
        }
        // #14: 승리 전투 누적 시 3연참 이상 / 천하무쌍을 타 플레이어 화면 인월드 배너로 자동 브로드캐스트!
        if (battle.outcome === "VICTORY") {
          const db = getGameAdminClient();
          const sinceIso = new Date(now.getTime() - 180_000).toISOString();
          const { count } = await db
            .schema("vertical_game")
            .from("battle_reports")
            .select("id", { count: "exact", head: true })
            .eq("attacker_player_id", march.playerId)
            .eq("outcome", "VICTORY")
            .gte("created_at", sinceIso);
          const streak = Number(count ?? 0);
          if (streak >= 3) {
            await db.schema("vertical_game").rpc("rpc_broadcast_kill_streak_atomic", {
              p_player_id: march.playerId,
              p_streak_count: streak,
              p_is_musou: streak >= 10,
              p_q: tile.q,
              p_r: tile.r,
            });
          }
        }
      }
    }

    // #17: 재접속 시 부재 중 완료된 서버 지령대열 다음 단계 자동 따라잡기
    await this.advanceServerCommandQueues(seasonId);

    // #15 가드레일: 시즌 중 성채 수성 만료 시 자동 기부 확정 금지!
    // 기부 확정은 오직 시즌 종료 정산(rpc_finalize_season_settlement_atomic)에서만 실행된다.
    const confirmedCities = 0;

    // 만료된 연맹 공성·토벌 집결 일제 정산
    await this.socialBossRepo.resolveDueRallies(seasonId);

    // 살아있는 중원: 90초 쿨다운으로 인간 인원 비례 AI 영토 확장 틱 실행 (#16)
    await this.worldRepo.runAiFactionTick(seasonId);

    return { resolvedMarches, confirmedCities };
  }

  /** #17: 서버 지령대열(squad_command_queues) 자동 진행 — 재접속 시 부재 중 명령 이어받기 */
  private async advanceServerCommandQueues(seasonId: string): Promise<void> {
    const db = getGameAdminClient();
    const { data: queues } = await db
      .schema("vertical_game")
      .from("squad_command_queues")
      .select("*")
      .eq("season_id", seasonId)
      .eq("status", "RUNNING");
    if (!queues || queues.length === 0) return;

    const activeSeason = await this.worldRepo.getActiveSeason();
    const queueSpeedMult = resolveEffectiveServerSpeedMultiplier(activeSeason);
    for (const qRow of queues as Array<{
      squad_id: string;
      player_id: string;
      commands_json: SquadQueueCommandItem[];
      current_index: number;
    }>) {
      const squads = await this.playerRepo.getPlayerSquads(qRow.player_id);
      const squad = squads.find((s) => s.id === qRow.squad_id);
      if (!squad || squad.status === "MARCHING") continue;

      const commands = Array.isArray(qRow.commands_json) ? qRow.commands_json : [];
      const nextIdx = Number(qRow.current_index ?? 0) + 1;
      if (nextIdx >= commands.length) {
        await db
          .schema("vertical_game")
          .from("squad_command_queues")
          .delete()
          .eq("squad_id", qRow.squad_id);
        continue;
      }

      const nextCmd = commands[nextIdx] as SquadQueueCommandItem & {
        readonly finalAutoReturn?: boolean;
        readonly devTiming?: {
          readonly marchSpeedMultiplier?: number;
          readonly battleDurationSec?: number;
          readonly minOutboundSec?: number;
          readonly syncReturnSpeed?: boolean;
          readonly infiniteStamina?: boolean;
        };
      };
      const dist = Math.max(
        1,
        Math.abs(squad.currentQ - nextCmd.targetQ) + Math.abs(squad.currentR - nextCmd.targetR)
      );
      if (squad.currentQ === nextCmd.targetQ && squad.currentR === nextCmd.targetR) {
        await db
          .schema("vertical_game")
          .from("squad_command_queues")
          .delete()
          .eq("squad_id", qRow.squad_id);
        continue;
      }

      const isLastStep = nextIdx >= commands.length - 1;
      const cmdTiming = nextCmd.devTiming;
      const devSpeed =
        typeof cmdTiming?.marchSpeedMultiplier === "number" && cmdTiming.marchSpeedMultiplier > 1
          ? Math.min(100, cmdTiming.marchSpeedMultiplier)
          : 1;
      const minOutboundSec =
        typeof cmdTiming?.minOutboundSec === "number"
          ? Math.max(0, Math.min(10, cmdTiming.minOutboundSec))
          : 3;
      const isBattleStep = nextCmd.type === "OCCUPY" || nextCmd.type === "SIEGE";
      const staminaCost = cmdTiming?.infiniteStamina
        ? 0
        : calculateLoopStaminaCost({ distanceTiles: dist, includeBattle: isBattleStep });
      const rawDurationSec = calculateUnifiedMarchDurationSeconds({
        distanceTiles: dist,
        onRoad: Boolean(nextCmd.onRoad),
        speedMultiplier: queueSpeedMult * devSpeed,
      });
      const durationSec = Math.max(minOutboundSec > 0 ? minOutboundSec : 0.8, rawDurationSec);

      try {
        // 다음 목표 타일 지연 실체화 + 마지막 단계면 원래 auto_return 복원
        await this.worldRepo.getTile(seasonId, nextCmd.targetQ, nextCmd.targetR);
        if (isLastStep) {
          await db
            .schema("vertical_game")
            .from("squads")
            .update({ auto_return: nextCmd.finalAutoReturn ?? true })
            .eq("id", squad.id);
        }

        await this.marchRepo.createMarch({
          seasonId,
          playerId: qRow.player_id,
          squadId: squad.id,
          actionType: nextCmd.type === "SIEGE" ? "SIEGE" : "OCCUPY",
          commandType: nextCmd.type,
          originQ: squad.currentQ,
          originR: squad.currentR,
          targetQ: nextCmd.targetQ,
          targetR: nextCmd.targetR,
          arrivesAt: new Date(Date.now() + durationSec * 1000).toISOString(),
          staminaCost,
          durationSec,
          predictedJson: cmdTiming ? { devTiming: cmdTiming } : {},
        });

        // 마지막 명령이 시작되면 대열 상태 종료 (E-15), 아니면 인덱스 전진
        if (isLastStep) {
          await db
            .schema("vertical_game")
            .from("squad_command_queues")
            .delete()
            .eq("squad_id", qRow.squad_id);
        } else {
          await db
            .schema("vertical_game")
            .from("squad_command_queues")
            .update({ current_index: nextIdx, updated_at: new Date().toISOString() })
            .eq("squad_id", qRow.squad_id);
        }
      } catch (err) {
        const reason = err instanceof Error ? err.message : "조건 미충족";
        await db
          .schema("vertical_game")
          .from("squad_command_queues")
          .delete()
          .eq("squad_id", qRow.squad_id);
        await db.schema("vertical_game").from("battle_reports").insert({
          season_id: seasonId,
          attacker_player_id: qRow.player_id,
          defender_player_id: null,
          target_q: nextCmd.targetQ,
          target_r: nextCmd.targetR,
          outcome: "DRAW",
          attacker_losses: 0,
          defender_losses: 0,
          siege_damage: 0,
          rounds_json: [],
          summary: `[지령대열 자동 중단] ${squad.name} ${nextIdx + 1}단계(${nextCmd.targetLabel}) 실행 실패 — ${reason}`,
        });
      }
    }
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

    const [tiles, cities, alliances, players, allGenerals, activeMarches, worldBosses, activeRallies, roadProjects, seasonSettlement, worldKillStreaks] =
      await Promise.all([
        this.worldRepo.getTilesBySeason(season.id),
        this.worldRepo.getCitiesBySeason(season.id),
        this.worldRepo.getAlliancesBySeason(season.id),
        this.worldRepo.getAllPlayersInSeason(season.id),
        this.worldRepo.getAllGenerals(),
        this.marchRepo.getActiveMarches(season.id),
        this.socialBossRepo.getWorldBosses(season.id),
        this.socialBossRepo.getActiveRallies(season.id),
        this.worldRepo.getRoadProjectsBySeason(season.id),
        this.worldRepo.getSeasonSettlement(season.id),
        this.worldRepo.getActiveWorldKillStreaks(season.id),
      ]);

    const myPlayer = userId ? players.find((p) => p.userId === userId) ?? null : null;
    // #5: 로그인 플레이어 온라인 접속 시각(last_seen_at) 자동 갱신
    if (myPlayer) {
      const db = getGameAdminClient();
      void db
        .schema("vertical_game")
        .rpc("rpc_touch_player_presence_atomic", { p_player_id: myPlayer.id });
    }
    const [chatMessages, myGenerals, mySquads, myEquipments, myBattleReports, serverCommandQueues, currentPrivateRoom] = await Promise.all([
      this.socialBossRepo.getRecentChatMessages(season.id, myPlayer?.allianceId ?? null, 40),
      myPlayer ? this.playerRepo.getPlayerGenerals(myPlayer.id) : Promise.resolve([]),
      myPlayer ? this.playerRepo.getPlayerSquads(myPlayer.id) : Promise.resolve([]),
      myPlayer ? this.deepRepo.getPlayerEquipments(myPlayer.id) : Promise.resolve([]),
      myPlayer ? this.marchRepo.getRecentBattleReports(myPlayer.id, 15) : Promise.resolve([]),
      myPlayer ? this.playerRepo.getSquadCommandQueues(myPlayer.id) : Promise.resolve({}),
      myPlayer?.roomCode ? this.worldRepo.getPrivateRoomByCode(myPlayer.roomCode) : Promise.resolve(null),
    ]);

    const syncedMySquads = myPlayer
      ? recalculateSquadsMaxTroops({
          squads: mySquads,
          generals: myGenerals,
          barracksLevel: myPlayer.buildings.barracks ?? 1,
        })
      : mySquads;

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
      mySquads: syncedMySquads,
      myEquipments,
      myBattleReports,
      roadProjects,
      seasonSettlement,
      serverCommandQueues,
      worldKillStreaks,
      currentPrivateRoom,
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

  async execute(params: {
    readonly userId: string;
    readonly nickname: string;
    readonly loungeFaction?: "WEI" | "SHU" | "WU" | null;
    readonly loungeRole?: "VANGUARD" | "ENGINEER" | "LOGISTICS" | "DEFENDER" | null;
    readonly starterGeneralCode?: string | null;
  }): Promise<PlayerEntity> {
    const season = await this.worldRepo.getActiveSeason();
    if (!season) throw new Error("활성 시즌을 찾을 수 없습니다.");

    const existing = await this.playerRepo.findByUserInSeason(season.id, params.userId);
    if (existing) return existing;

    const [tiles, players, cities] = await Promise.all([
      this.worldRepo.getTilesBySeason(season.id),
      this.worldRepo.getAllPlayersInSeason(season.id),
      this.worldRepo.getCitiesBySeason(season.id),
    ]);

    const chosen = selectNewPlayerSpawnCoord({
      tiles,
      players,
      cities,
      mapSize: season.mapSize,
      loungeFaction: params.loungeFaction ?? null,
      seedKey: `${params.userId}:${players.length}`,
    });

    if (!chosen) throw new Error("배정 가능한 2×2 빈 영토가 없습니다.");

    const colorHex =
      params.loungeFaction === "WEI"
        ? "#2563EB"
        : params.loungeFaction === "SHU"
          ? "#16A34A"
          : params.loungeFaction === "WU"
            ? "#DC2626"
            : FACTION_PALETTE[players.length % FACTION_PALETTE.length] ?? "#2E8B75";
    return this.playerRepo.createPlayerWithStarterPack({
      seasonId: season.id,
      userId: params.userId,
      nickname: params.nickname.trim(),
      colorHex,
      homeQ: chosen.q,
      homeR: chosen.r,
      mapSize: season.mapSize,
      loungeFaction: params.loungeFaction ?? null,
      loungeRole: params.loungeRole ?? null,
      starterGeneralCode: params.starterGeneralCode ?? null,
    });
  }
}
