import {
  Phase1DonationStubAdapter,
  Phase1EconomyStubAdapter,
  Phase1PredictionStubAdapter,
  SupabaseAuthAdapter,
} from "@/infrastructure/adapters/phase1-bridges";
import { SupabaseDeepGameplayRepository } from "@/infrastructure/repositories/supabase-deep-gameplay.repository";
import { SupabaseGameWorldRepository } from "@/infrastructure/repositories/supabase-game-world.repository";
import { SupabaseMarchRepository } from "@/infrastructure/repositories/supabase-march.repository";
import { SupabasePlayerRepository } from "@/infrastructure/repositories/supabase-player.repository";
import { SupabaseSocialBossRepository } from "@/infrastructure/repositories/supabase-social-boss.repository";
import { SupabaseSprint6Repository } from "@/infrastructure/repositories/supabase-sprint6.repository";
import {
  ConfigureSquadUseCase,
  DispatchMarchUseCase,
  RecruitTroopsUseCase,
  UpgradeBuildingUseCase,
} from "./use-cases/command.use-cases";
import {
  EquipItemUseCase,
  HealWoundedUseCase,
  MarketTradeUseCase,
  RecallSquadUseCase,
  RunExpeditionUseCase,
  SetPolicyUseCase,
  TileActionUseCase,
  UpdateQolSettingsUseCase,
  UpgradeGeneralUseCase,
} from "./use-cases/deep-gameplay.use-cases";
import {
  AbandonTileUseCase,
  ClaimQuestRewardUseCase,
  FreeDailyGachaUseCase,
  GachaRecruitUseCase,
  ManageAllianceUseCase,
} from "./use-cases/progression.use-cases";
import {
  AttackWorldBossUseCase,
  ClaimChronicleUseCase,
  CreateRallyUseCase,
  JoinRallyUseCase,
  PostChatMessageUseCase,
} from "./use-cases/social-boss.use-cases";
import {
  AssignOfficerUseCase,
  AwakenOrUpgradeTacticUseCase,
  CollectTaxUseCase,
  DonateAllianceTechUseCase,
  SaveBookmarksUseCase,
  ScoutTileUseCase,
  UpdateAllianceNoticeUseCase,
} from "./use-cases/sprint5-depth.use-cases";
import { Sprint6MegaUseCases } from "./use-cases/sprint6-mega.use-cases";
import {
  GetWorldSnapshotUseCase,
  JoinSeasonUseCase,
  ResolvePendingEventsUseCase,
} from "./use-cases/world-session.use-cases";

/**
 * Clean Architecture Composition Root (의존성 주입 조립처)
 * - Phase 2 결합 시 Phase1*StubAdapter만 PosMul SDK 실어댑터로 교체하면 완료
 */
export function createGameContainer() {
  const worldRepo = new SupabaseGameWorldRepository();
  const playerRepo = new SupabasePlayerRepository();
  const marchRepo = new SupabaseMarchRepository();
  const deepRepo = new SupabaseDeepGameplayRepository();
  const socialBossRepo = new SupabaseSocialBossRepository();
  const sprint6Repo = new SupabaseSprint6Repository();
  const authPort = new SupabaseAuthAdapter();
  const economyPort = new Phase1EconomyStubAdapter();
  const predictionBridge = new Phase1PredictionStubAdapter();
  const donationBridge = new Phase1DonationStubAdapter();

  const resolvePendingEvents = new ResolvePendingEventsUseCase(
    worldRepo,
    playerRepo,
    marchRepo,
    marchRepo,
    socialBossRepo,
    deepRepo,
    donationBridge,
    predictionBridge
  );

  return {
    authPort,
    economyPort,
    getWorldSnapshot: new GetWorldSnapshotUseCase(
      worldRepo,
      playerRepo,
      marchRepo,
      deepRepo,
      socialBossRepo,
      resolvePendingEvents
    ),
    joinSeason: new JoinSeasonUseCase(worldRepo, playerRepo),
    upgradeBuilding: new UpgradeBuildingUseCase(worldRepo, playerRepo),
    recruitTroops: new RecruitTroopsUseCase(worldRepo, playerRepo),
    configureSquad: new ConfigureSquadUseCase(worldRepo, playerRepo),
    dispatchMarch: new DispatchMarchUseCase(worldRepo, playerRepo, marchRepo, deepRepo),
    gachaRecruit: new GachaRecruitUseCase(worldRepo, playerRepo),
    freeDailyGacha: new FreeDailyGachaUseCase(worldRepo, playerRepo),
    claimQuestReward: new ClaimQuestRewardUseCase(worldRepo, playerRepo),
    abandonTile: new AbandonTileUseCase(worldRepo, playerRepo),
    manageAlliance: new ManageAllianceUseCase(worldRepo, playerRepo),
    tileAction: new TileActionUseCase(worldRepo, playerRepo, deepRepo),
    upgradeGeneral: new UpgradeGeneralUseCase(worldRepo, playerRepo, deepRepo),
    marketTrade: new MarketTradeUseCase(worldRepo, playerRepo, deepRepo),
    runExpedition: new RunExpeditionUseCase(worldRepo, playerRepo, deepRepo),
    setPolicy: new SetPolicyUseCase(worldRepo, playerRepo, deepRepo),
    healWounded: new HealWoundedUseCase(worldRepo, playerRepo, deepRepo),
    equipItem: new EquipItemUseCase(worldRepo, playerRepo, deepRepo),
    recallSquad: new RecallSquadUseCase(worldRepo, playerRepo, deepRepo),
    updateQolSettings: new UpdateQolSettingsUseCase(worldRepo, playerRepo, deepRepo),
    postChatMessage: new PostChatMessageUseCase(worldRepo, playerRepo, socialBossRepo),
    attackWorldBoss: new AttackWorldBossUseCase(worldRepo, playerRepo, socialBossRepo),
    claimChronicle: new ClaimChronicleUseCase(worldRepo, playerRepo, socialBossRepo),
    createRally: new CreateRallyUseCase(worldRepo, playerRepo, socialBossRepo),
    joinRally: new JoinRallyUseCase(worldRepo, playerRepo, socialBossRepo),
    scoutTile: new ScoutTileUseCase(worldRepo, playerRepo, deepRepo),
    collectTax: new CollectTaxUseCase(worldRepo, playerRepo, deepRepo),
    assignOfficer: new AssignOfficerUseCase(worldRepo, playerRepo, deepRepo),
    awakenOrUpgradeTactic: new AwakenOrUpgradeTacticUseCase(worldRepo, playerRepo, deepRepo),
    donateAllianceTech: new DonateAllianceTechUseCase(worldRepo, playerRepo, deepRepo),
    updateAllianceNotice: new UpdateAllianceNoticeUseCase(worldRepo, playerRepo, deepRepo),
    saveBookmarks: new SaveBookmarksUseCase(worldRepo, playerRepo, deepRepo),
    sprint6: new Sprint6MegaUseCases(worldRepo, playerRepo, sprint6Repo),
    resolvePendingEvents,
  };
}
