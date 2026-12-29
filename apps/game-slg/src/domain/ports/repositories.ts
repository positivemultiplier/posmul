import type {
  AcademyTechKey,
  AllianceEntity,
  AllianceRallyEntity,
  AllianceTechKey,
  BattleReportEntity,
  ChatMessageEntity,
  CityEntity,
  DiplomacyStance,
  EquipmentSlot,
  GeneralEntity,
  HexTileEntity,
  MapBookmark,
  MarchActionType,
  MarchEntity,
  OfficerRole,
  PlayerEntity,
  PlayerEquipmentEntity,
  PlayerGeneralEntity,
  PolicyCode,
  PrivateRoomEntity,
  ScoutReportEntry,
  SeasonConfig,
  SeasonSettlementEntity,
  SharedRoadProjectEntity,
  SquadEntity,
  WorldBossEntity,
  WorldKillStreakEntity,
} from "../entities/game-models";
import type { SquadActiveCommandQueue } from "../services/command-queue-policy";
import type { BuildingKey, ResourceValues } from "../value-objects/resource-bundle";
import type { TroopType } from "../value-objects/troop-type";
import type { BattleSimulationResult } from "../services/battle-simulator.service";
import type { QuestRewardSpec } from "../services/quest-policy";
import type { FormationType } from "../services/synergy-and-formation";

export interface IGameWorldRepository {
  getActiveSeason(): Promise<SeasonConfig | null>;
  getTilesBySeason(seasonId: string): Promise<HexTileEntity[]>;
  getTile(seasonId: string, q: number, r: number): Promise<HexTileEntity | null>;
  getCitiesBySeason(seasonId: string): Promise<CityEntity[]>;
  getCityById(cityId: string): Promise<CityEntity | null>;
  getAllGenerals(): Promise<GeneralEntity[]>;
  getAllPlayersInSeason(seasonId: string): Promise<PlayerEntity[]>;
  getAlliancesBySeason(seasonId: string): Promise<AllianceEntity[]>;
  getRoadProjectsBySeason(seasonId: string): Promise<SharedRoadProjectEntity[]>;
  getSeasonSettlement(seasonId: string): Promise<SeasonSettlementEntity | null>;
  getActiveWorldKillStreaks(seasonId: string): Promise<WorldKillStreakEntity[]>;
  getPrivateRoomByCode(code: string): Promise<PrivateRoomEntity | null>;
  runAiFactionTick(seasonId: string): Promise<{ readonly expandedTiles: number }>;
}

export interface IPlayerRepository {
  findByUserInSeason(seasonId: string, userId: string): Promise<PlayerEntity | null>;
  findById(playerId: string): Promise<PlayerEntity | null>;
  createPlayerWithStarterPack(params: {
    readonly seasonId: string;
    readonly userId: string;
    readonly nickname: string;
    readonly colorHex: string;
    readonly homeQ: number;
    readonly homeR: number;
    readonly mapSize?: number;
    readonly loungeFaction?: "WEI" | "SHU" | "WU" | null;
    readonly loungeRole?: "VANGUARD" | "ENGINEER" | "LOGISTICS" | "DEFENDER" | null;
    readonly starterGeneralCode?: string | null;
  }): Promise<PlayerEntity>;
  getPlayerGenerals(playerId: string): Promise<PlayerGeneralEntity[]>;
  getPlayerSquads(playerId: string): Promise<SquadEntity[]>;
  getSquadCommandQueues(playerId: string): Promise<Record<string, SquadActiveCommandQueue>>;
  updateSquadConfig(params: {
    readonly squadId: string;
    readonly playerId: string;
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
  }): Promise<SquadEntity>;
  syncAndSpendResourcesAtomic(params: {
    readonly playerId: string;
    readonly cost: ResourceValues;
    readonly buildingKey?: BuildingKey;
    readonly recruitTroops?: number;
  }): Promise<void>;
  abandonTileAtomic(params: {
    readonly playerId: string;
    readonly q: number;
    readonly r: number;
  }): Promise<void>;
  gachaRecruitAtomic(params: {
    readonly playerId: string;
    readonly goldCost: number;
    readonly pickedGeneralIds: ReadonlyArray<string>;
    readonly newPityCount: number;
  }): Promise<Array<{ readonly generalId: string; readonly isDuplicate: boolean }>>;
  manageAllianceAtomic(params: {
    readonly playerId: string;
    readonly action: "CREATE" | "JOIN" | "LEAVE";
    readonly name?: string;
    readonly tag?: string;
    readonly bannerColor?: string;
    readonly allianceId?: string;
  }): Promise<void>;
  claimQuestRewardAtomic(params: {
    readonly playerId: string;
    readonly questId: string;
    readonly reward: QuestRewardSpec;
  }): Promise<void>;
  freeDailyGachaAtomic(params: {
    readonly playerId: string;
    readonly pickedGeneralId: string;
    readonly newPityCount: number;
  }): Promise<{ readonly generalId: string; readonly isDuplicate: boolean }>;
}

export interface IMarchRepository {
  getActiveMarches(seasonId: string): Promise<MarchEntity[]>;
  getArrivedMarches(seasonId: string, nowIso: string): Promise<MarchEntity[]>;
  createMarch(params: {
    readonly seasonId: string;
    readonly playerId: string;
    readonly squadId: string;
    readonly actionType: MarchActionType;
    readonly originQ: number;
    readonly originR: number;
    readonly targetQ: number;
    readonly targetR: number;
    readonly arrivesAt: string;
    readonly staminaCost?: number;
    readonly durationSec?: number;
    readonly commandType?: string;
    readonly predictedJson?: MarchEntity["predictedJson"];
  }): Promise<MarchEntity>;
  applyBattleAndCaptureAtomic(params: {
    readonly marchId: string;
    readonly battle: BattleSimulationResult;
    readonly newGarrisonPower: number;
  }): Promise<{
    readonly alreadyResolved: boolean;
    readonly reportId?: string;
    readonly captured?: boolean;
    readonly cityCaptured?: boolean;
  }>;
  completeReturnMarchAtomic(marchId: string): Promise<{ readonly alreadyResolved: boolean }>;
  getRecentBattleReports(playerId: string, limit: number): Promise<BattleReportEntity[]>;
}

export interface ICitySiegeRepository {
  confirmCityDonationHoldAtomic(cityId: string): Promise<{
    readonly confirmed: boolean;
    readonly cityName?: string;
    readonly winnerLabel?: string;
    readonly bountyTitle?: string;
  }>;
}

export interface IDeepGameplayRepository {
  runTileActionAtomic(params: {
    readonly playerId: string;
    readonly q: number;
    readonly r: number;
    readonly action: "SWEEP" | "TUNTIAN" | "BUILD_FORT" | "BUILD_WATCHTOWER" | "BUILD_BARRICADE";
    readonly squadId?: string | null;
  }): Promise<{ readonly summary: string }>;
  upgradeGeneralAtomic(params: {
    readonly playerId: string;
    readonly pgId: string;
    readonly tactic1: string | null;
    readonly tactic2: string | null;
    readonly addMight: number;
    readonly addIntellect: number;
    readonly addLeadership: number;
    readonly addSpeed: number;
  }): Promise<{ readonly tacticPointsSpent: number; readonly pointsAdded: number }>;
  marketTradeAtomic(params: {
    readonly playerId: string;
    readonly sellType: "FOOD" | "WOOD" | "IRON" | "STONE";
    readonly buyType: "FOOD" | "WOOD" | "IRON" | "STONE";
    readonly sellAmount: number;
  }): Promise<{ readonly sold: number; readonly bought: number }>;
  runExpeditionAtomic(params: {
    readonly playerId: string;
    readonly seed: number;
  }): Promise<{ readonly title: string; readonly description: string }>;
  setPlayerPolicyAtomic(params: {
    readonly playerId: string;
    readonly policyCode: PolicyCode;
  }): Promise<void>;
  getPlayerEquipments(playerId: string): Promise<PlayerEquipmentEntity[]>;
  healWoundedAtomic(params: {
    readonly playerId: string;
    readonly amount: number;
  }): Promise<{ readonly healed: number; readonly foodSpent: number }>;
  equipItemAtomic(params: {
    readonly playerId: string;
    readonly equipmentId: string;
    readonly pgId: string | null;
  }): Promise<{ readonly action: string }>;
  recallSquadAtomic(params: {
    readonly playerId: string;
    readonly squadId: string;
  }): Promise<{ readonly action: string }>;
  updateQolSettingsAtomic(params: {
    readonly playerId: string;
    readonly autoRecruit?: boolean;
    readonly autoHeal?: boolean;
    readonly autoAbandonLowest?: boolean;
    readonly squadId?: string | null;
    readonly autoReturn?: boolean;
    readonly autoRefill?: boolean;
  }): Promise<void>;
  paveRoadPathAtomic(params: {
    readonly playerId: string;
    readonly coords: ReadonlyArray<{ readonly q: number; readonly r: number }>;
  }): Promise<{ readonly pavedCount: number; readonly foodSpent: number }>;
  autoAbandonLowestTileIfFullAtomic(params: {
    readonly playerId: string;
    readonly excludeQ: number;
    readonly excludeR: number;
  }): Promise<{ readonly abandoned: boolean }>;
  scoutTileAtomic(params: {
    readonly playerId: string;
    readonly q: number;
    readonly r: number;
    readonly scoutEntry: ScoutReportEntry;
  }): Promise<void>;
  collectTaxAtomic(params: {
    readonly playerId: string;
    readonly goldReward: number;
    readonly todayStr: string;
  }): Promise<{ readonly goldGained: number; readonly dailyTaxCount: number }>;
  assignOfficerAtomic(params: {
    readonly playerId: string;
    readonly role: OfficerRole;
    readonly pgId: string | null;
  }): Promise<void>;
  awakenOrUpgradeTacticAtomic(params: {
    readonly playerId: string;
    readonly pgId: string;
    readonly mode: "AWAKEN" | "UPGRADE_TACTIC";
  }): Promise<{ readonly summary: string }>;
  donateAllianceTechAtomic(params: {
    readonly playerId: string;
    readonly techKey: AllianceTechKey;
    readonly resourceType: "FOOD" | "WOOD" | "IRON" | "STONE";
    readonly amount: number;
  }): Promise<{ readonly summary: string; readonly leveledUp: boolean }>;
  updateAllianceNoticeAtomic(params: {
    readonly playerId: string;
    readonly notice: string;
  }): Promise<void>;
  saveBookmarksAtomic(params: {
    readonly playerId: string;
    readonly bookmarks: ReadonlyArray<MapBookmark>;
  }): Promise<void>;
}

export interface ISocialAndBossRepository {
  getRecentChatMessages(
    seasonId: string,
    allianceId: string | null,
    limit: number
  ): Promise<ChatMessageEntity[]>;
  postChatMessage(params: {
    readonly playerId: string;
    readonly channel: "WORLD" | "ALLIANCE";
    readonly message: string;
  }): Promise<void>;
  getWorldBosses(seasonId: string): Promise<WorldBossEntity[]>;
  attackWorldBossAtomic(params: {
    readonly playerId: string;
    readonly bossId: string;
    readonly squadId: string;
  }): Promise<{
    readonly damage: number;
    readonly defeated: boolean;
    readonly rewardItemCode: string | null;
    readonly summary: string;
  }>;
  claimChronicleAtomic(params: {
    readonly playerId: string;
    readonly chapterId: string;
    readonly gold: number;
    readonly tacticPoints: number;
    readonly troops: number;
  }): Promise<void>;
  getActiveRallies(seasonId: string): Promise<AllianceRallyEntity[]>;
  createRallyAtomic(params: {
    readonly playerId: string;
    readonly squadId: string;
    readonly targetQ: number;
    readonly targetR: number;
    readonly targetName: string;
    readonly targetBossId?: string | null;
    readonly targetCityId?: string | null;
  }): Promise<{ readonly rallyId: string }>;
  joinRallyAtomic(params: {
    readonly playerId: string;
    readonly rallyId: string;
    readonly squadId: string;
  }): Promise<void>;
  resolveDueRallies(seasonId: string): Promise<{ readonly resolvedCount: number }>;
}

/** Sprint 6 10대 정통 SLG 심화 시스템 전용 리포지토리 포트 */
export interface ISprint6MegaRepository {
  relocateCapitalAtomic(params: { readonly playerId: string; readonly targetQ: number; readonly targetR: number }): Promise<{ readonly summary: string }>;
  activatePeaceShieldAtomic(params: { readonly playerId: string; readonly hours: number; readonly goldCost: number }): Promise<{ readonly summary: string }>;
  claimMailAtomic(params: { readonly playerId: string; readonly mailId: string }): Promise<{ readonly summary: string }>;
  dailyCheckinAtomic(params: {
    readonly playerId: string;
    readonly todayStr: string;
    readonly gold: number;
    readonly food: number;
    readonly wood: number;
    readonly iron: number;
    readonly stone: number;
    readonly tp: number;
    readonly troops: number;
    readonly rewardItemCode?: string | null;
    readonly rewardItemSlot?: EquipmentSlot | null;
    readonly rewardItemRarity?: number;
  }): Promise<{ readonly summary: string }>;
  forgeOrEnhanceEquipmentAtomic(params: {
    readonly playerId: string;
    readonly mode: "FORGE" | "ENHANCE" | "DISMANTLE";
    readonly equipmentId?: string | null;
    readonly itemCode?: string | null;
    readonly slot?: EquipmentSlot | null;
    readonly rarity?: number;
  }): Promise<{ readonly summary: string }>;
  setAllianceDiplomacyAtomic(params: {
    readonly playerId: string;
    readonly targetAllianceId: string;
    readonly stance: DiplomacyStance;
  }): Promise<{ readonly summary: string }>;
  trainGeneralExpAtomic(params: { readonly playerId: string; readonly pgId: string }): Promise<{ readonly summary: string }>;
  researchAcademyTechAtomic(params: { readonly playerId: string; readonly techKey: AcademyTechKey }): Promise<{ readonly summary: string }>;
  emergencyDraftOrFieldSupplyAtomic(params: {
    readonly playerId: string;
    readonly mode: "EMERGENCY_DRAFT" | "FIELD_SUPPLY";
    readonly todayStr: string;
    readonly squadId?: string | null;
  }): Promise<{ readonly summary: string }>;
  buyMeritShopAtomic(params: {
    readonly playerId: string;
    readonly itemId: string;
    readonly meritCost: number;
    readonly rewardItemCode?: string | null;
    readonly rewardItemSlot?: EquipmentSlot | null;
  }): Promise<{ readonly summary: string }>;
}
