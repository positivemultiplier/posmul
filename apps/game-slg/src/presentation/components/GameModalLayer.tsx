"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { CloudMistTransition } from "./CloudMistTransition";
import type {
  InnerLandBattleResult,
  InnerLandConvertResult,
  InnerLandTuntianResult,
} from "@/application/castle-inner-land-engine";
import type {
  CastleInnerLandLevels,
  CastleInnerLandTypes,
  InnerLandPlotId,
  InnerLandResourceType,
} from "@/domain/services/castle-inner-land-policy";
import type { GachaPullResponseDto } from "@/application/use-cases/progression.use-cases";
import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
import type {
  SquadActiveCommandQueue,
  SquadQueueCommandItem,
} from "@/domain/services/command-queue-policy";
import type { AllianceTechKey, BattleReportEntity, OfficerRole, PlayerEntity, PolicyCode } from "@/domain/entities/game-models";
import type {
  ActiveCastleUpgrade,
  CastleExtraLevels,
  CastleSixBuildingKey,
} from "@/domain/services/castle-buildings-policy";
import { evaluateChronicles } from "@/domain/services/chronicle-and-boss";
import type { GachaBannerId } from "@/domain/services/gacha-policy";
import type { AllianceCityBuildingId } from "@/domain/services/cheongyeol-alliance-buildings";
import type { AllianceLoopCallbacks } from "./AllianceCityBuildingsPanel";
import type {
  ActiveExpeditionRun,
  ActiveStratagemEffect,
  AllianceStratagemId,
  EnemyResponseMode,
  EventActionLedger,
  EventActionLedgerByDay,
  ExpeditionChoiceMode,
  ExpeditionDayUsageState,
  ExpeditionSiteId,
  IncomingEnemyMarch,
  SeasonEventId,
} from "@/domain/services/operations-and-events-policy";
import type { ProfessionTierLevels } from "@/domain/services/profession-tree-policy";
import type { SeasonLoungeSelection, SeasonRoleId } from "@/domain/services/season-macro-policy";
import type { DefeatBrandSkinId, KillStreakSkinId } from "@/domain/services/siege-convoy-and-limit.service";
import type { FormationType } from "@/domain/services/synergy-and-formation";
import type { BuildingKey } from "@/domain/value-objects/resource-bundle";
import type { TroopType } from "@/domain/value-objects/troop-type";
import type { PlayerCosmeticsLoadout } from "@/domain/services/cosmetics-catalog";
import type { AppearanceModalTab } from "./AppearanceModal";
import type { JoinSeasonFormPayload } from "./AuthOnboardingModal";
import type { ChronicleModalTab, CreateRallyInput } from "./ChronicleAndBossModal";
import type { QolUpdatePayload } from "./QolSettingsPopover";
import type { Sprint6ActionHandlers } from "../hooks/useSprint6Actions";

function ModalLoadingOverlay() {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 backdrop-blur-[2px]">
      <div className="flex items-center gap-2 rounded-[4px] border border-[#BDA06E]/60 bg-[#141B26]/95 px-4 py-2.5 text-xs font-bold text-[#F0D395] shadow-2xl">
        <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-[#F0D395]/30 border-t-[#F0D395]" />
        화면을 불러오는 중...
      </div>
    </div>
  );
}

const AllianceModal = dynamic(() => import("./AllianceModal").then((m) => m.AllianceModal), { ssr: false, loading: () => <ModalLoadingOverlay /> });
const AppearanceModal = dynamic(() => import("./AppearanceModal").then((m) => m.AppearanceModal), { ssr: false, loading: () => <ModalLoadingOverlay /> });
const AuthOnboardingModal = dynamic(() => import("./AuthOnboardingModal").then((m) => m.AuthOnboardingModal), { ssr: false, loading: () => <ModalLoadingOverlay /> });
const BackpackModal = dynamic(() => import("./BackpackModal").then((m) => m.BackpackModal), { ssr: false, loading: () => <ModalLoadingOverlay /> });
const BattleReportModal = dynamic(() => import("./BattleReportModal").then((m) => m.BattleReportModal), { ssr: false, loading: () => <ModalLoadingOverlay /> });
const CastleInteriorModal = dynamic(() => import("./CastleInteriorModal").then((m) => m.CastleInteriorModal), { ssr: false, loading: () => <ModalLoadingOverlay /> });
const ChronicleAndBossModal = dynamic(() => import("./ChronicleAndBossModal").then((m) => m.ChronicleAndBossModal), { ssr: false, loading: () => <ModalLoadingOverlay /> });
const DonationSiegeModal = dynamic(() => import("./DonationSiegeModal").then((m) => m.DonationSiegeModal), { ssr: false, loading: () => <ModalLoadingOverlay /> });
const ExpeditionModal = dynamic(() => import("./ExpeditionModal").then((m) => m.ExpeditionModal), { ssr: false, loading: () => <ModalLoadingOverlay /> });
const GameSettingsModal = dynamic(() => import("./GameSettingsModal").then((m) => m.GameSettingsModal), { ssr: false, loading: () => <ModalLoadingOverlay /> });
const MailCheckinMeritModal = dynamic(() => import("./MailCheckinMeritModal").then((m) => m.MailCheckinMeritModal), { ssr: false, loading: () => <ModalLoadingOverlay /> });
const MarchFormationModal = dynamic(() => import("./MarchFormationModal").then((m) => m.MarchFormationModal), { ssr: false, loading: () => <ModalLoadingOverlay /> });
const ProfessionTreeModal = dynamic(() => import("./ProfessionTreeModal").then((m) => m.ProfessionTreeModal), { ssr: false, loading: () => <ModalLoadingOverlay /> });
const RecruitTavernModal = dynamic(() => import("./RecruitTavernModal").then((m) => m.RecruitTavernModal), { ssr: false, loading: () => <ModalLoadingOverlay /> });
const SeasonEventsModal = dynamic(() => import("./SeasonEventsModal").then((m) => m.SeasonEventsModal), { ssr: false, loading: () => <ModalLoadingOverlay /> });
const SeasonRankingModal = dynamic(() => import("./SeasonRankingModal").then((m) => m.SeasonRankingModal), { ssr: false, loading: () => <ModalLoadingOverlay /> });
const SquadBarracksModal = dynamic(() => import("./SquadBarracksModal").then((m) => m.SquadBarracksModal), { ssr: false, loading: () => <ModalLoadingOverlay /> });
const TacticsCodexModal = dynamic(() => import("./TacticsCodexModal").then((m) => m.TacticsCodexModal), { ssr: false, loading: () => <ModalLoadingOverlay /> });

export type ActiveModal =
  | "NONE"
  | "CASTLE"
  | "SQUAD"
  | "TACTICS"
  | "TAVERN"
  | "ALLIANCE"
  | "PROFESSION"
  | "EXPEDITION"
  | "EVENTS"
  | "MARCH_FORMATION"
  | "DONATION"
  | "CHRONICLE"
  | "RANKING"
  | "REPORTS"
  | "WELFARE"
  | "BACKPACK"
  | "APPEARANCE"
  | "SETTINGS"
  | "AUTH";

interface GameModalLayerProps {
  readonly modal: ActiveModal;
  readonly snapshot: WorldSnapshotDto;
  readonly playersById: ReadonlyMap<string, PlayerEntity>;
  readonly isAuth: boolean;
  readonly actorEmail: string | null;
  readonly isPending: boolean;
  readonly castleDefaultTab: "CASTLE" | "INNER_LAND" | "OFFICERS" | "ACADEMY" | "FORGE" | "MARKET" | "POLICY";
  readonly squadDefaultViewMode?: "SQUAD" | "WAREHOUSE" | "TRAINING";
  readonly onSwitchModal?: (
    next: ActiveModal,
    squadMode?: "SQUAD" | "WAREHOUSE" | "TRAINING",
    castleTab?: "CASTLE" | "INNER_LAND" | "OFFICERS" | "ACADEMY" | "FORGE" | "MARKET" | "POLICY"
  ) => void;
  readonly sprint6: Sprint6ActionHandlers;
  readonly chronicleDefaultTab: ChronicleModalTab;
  readonly lastExpedition: { readonly title: string; readonly description: string } | null;
  readonly lastPull: GachaPullResponseDto | null;
  readonly onUpgradeBuilding: (buildingKey: BuildingKey) => void;
  readonly castleExtraLevels?: CastleExtraLevels;
  readonly activeCastleUpgrade?: ActiveCastleUpgrade | null;
  readonly innerLandLevels?: CastleInnerLandLevels;
  readonly innerLandTypes?: CastleInnerLandTypes;
  readonly tuntianUsed?: number;
  readonly onBattleInnerLand?: (plotId: InnerLandPlotId, squadId: string) => InnerLandBattleResult;
  readonly onExecuteInnerLandTuntian?: (plotId: InnerLandPlotId, squadId: string) => InnerLandTuntianResult;
  readonly onConvertInnerLand?: (plotId: InnerLandPlotId, targetResourceType: InnerLandResourceType) => InnerLandConvertResult;
  readonly onStartCastleSixUpgrade?: (key: CastleSixBuildingKey) => void;
  readonly onInstantFinishCastleUpgrade?: () => void;
  readonly loungeSelection?: SeasonLoungeSelection | null;
  readonly professionTiers?: ProfessionTierLevels;
  readonly roleLastChangedAtMs?: number | null;
  readonly onChangeProfessionRole?: (roleId: SeasonRoleId) => void;
  readonly onUpgradeProfessionTier?: (roleId: SeasonRoleId) => void;
  readonly onOpenLoungeFromProfession?: () => void;
  readonly onGoSelectTarget?: () => void;
  readonly currentSeasonDay?: 1 | 2 | 3;
  readonly seasonCountdownLabel?: string;
  readonly nextDayCountdownLabel?: string;
  readonly isSeasonEnded?: boolean;
  readonly expeditionUsage?: ExpeditionDayUsageState;
  readonly activeExpedition?: ActiveExpeditionRun | null;
  readonly onStartExpedition?: (siteId: ExpeditionSiteId, squadId: string, currentDay: 1 | 2 | 3) => void;
  readonly onResolveExpeditionChoice?: (choice: ExpeditionChoiceMode) => void;
  readonly eventLedger?: EventActionLedger;
  readonly eventLedgerByDay?: EventActionLedgerByDay;
  readonly claimedEventIds?: ReadonlyArray<SeasonEventId>;
  readonly unlockedCosmetics?: ReadonlyArray<string>;
  readonly onClaimSeasonEvent?: (eventId: SeasonEventId) => void;
  readonly onAutoClaimSeasonEnd?: () => void;
  readonly incomingEnemyMarches?: ReadonlyArray<IncomingEnemyMarch>;
  readonly onSpawnIncomingEnemy?: () => void;
  readonly onRespondIncomingEnemy?: (
    marchId: string,
    mode: EnemyResponseMode,
    interceptSquadId?: string | null
  ) => void;
  readonly onRecallSquad?: (squadId: string) => void;
  readonly allianceContributionPoints?: number;
  readonly stratagemLastUsedAtMs?: number | null;
  readonly activeStratagems?: ReadonlyArray<ActiveStratagemEffect>;
  readonly onUseStratagem?: (
    stratagemId: AllianceStratagemId,
    targetKey: string,
    targetLabel: string
  ) => void;
  readonly commandQueues?: Readonly<Record<string, SquadActiveCommandQueue>>;
  readonly commandQueueDrafts?: Readonly<Record<string, ReadonlyArray<SquadQueueCommandItem>>>;
  readonly onAbortCommandQueue?: (squadId: string) => void;
  readonly onClearCommandQueueDrafts?: () => void;
  readonly onStartCommandQueue?: (squadId: string) => void;
  readonly onRecruitTroops: (amount: number) => void;
  readonly onRefillAllSquads?: () => void;
  readonly onHealWounded: (amount: number) => void;
  readonly onMarketTrade: (params: {
    sellType: "FOOD" | "WOOD" | "IRON" | "STONE";
    buyType: "FOOD" | "WOOD" | "IRON" | "STONE";
    sellAmount: number;
  }) => void;
  readonly onRunExpedition: () => void;
  readonly onSetPolicy: (policyCode: PolicyCode) => void;
  readonly onCollectTax: () => void;
  readonly onAssignOfficer: (role: OfficerRole, pgId: string | null) => void;
  readonly onAwakenOrUpgradeTactic: (pgId: string, mode: "AWAKEN" | "UPGRADE_TACTIC") => void;
  readonly onDonateAllianceTech: (params: {
    techKey: AllianceTechKey;
    resourceType: "FOOD" | "WOOD" | "IRON" | "STONE";
    amount: number;
  }) => void;
  readonly onUpdateAllianceNotice: (notice: string) => void;
  readonly onSaveSquad: (params: {
    squadId: string;
    troopType: TroopType;
    formation: FormationType;
    commanderPgId: string | null;
    vice1PgId: string | null;
    vice2PgId: string | null;
    assignTroops: number;
    commanderTroops?: number;
    vice1Troops?: number;
    vice2Troops?: number;
    autoRefill?: boolean;
  }) => void;
  readonly onExecuteMultiSwap?: (mutations: ReadonlyArray<{
    squadId: string;
    troopType: TroopType;
    formation: FormationType;
    commanderPgId: string | null;
    vice1PgId: string | null;
    vice2PgId: string | null;
    commanderTroops: number;
    vice1Troops: number;
    vice2Troops: number;
    assignTroops: number;
  }>) => void;
  readonly onUpgradeGeneral: (params: {
    pgId: string;
    tactic1: string | null;
    tactic2: string | null;
    addMight: number;
    addIntellect: number;
    addLeadership: number;
    addSpeed: number;
  }) => void;
  readonly onSwapGeneralLevels?: (sourcePgId: string, targetPgId: string) => void;
  readonly onResetGeneralTactics?: (pgId: string) => void;
  readonly onResearchBingfa?: (params: {
    readonly pgId: string;
    readonly slotIndex: 0 | 1 | 2;
    readonly mode: "ROLL" | "EQUIP";
    readonly bingfaId?: string;
  }) => void;
  readonly onUseStaminaItem?: (
    squadId: string,
    itemKind: "ROAST_CHICKEN" | "OMIZA_NORMAL" | "OMIZA_FINE"
  ) => void;
  readonly onSaveSiegeDelegation?: (input: {
    readonly cityId: string;
    readonly delayMinutes: number;
    readonly squadIds: ReadonlyArray<string>;
    readonly garrisonDelegated: boolean;
    readonly recruitDelegated: boolean;
  }) => void;
  readonly onCancelSiegeDelegation?: () => void;
  readonly onExecuteBandit?: (squadId: string, tier: 1 | 2 | 3 | 4 | 5) => void;
  readonly onClaimAllianceDailyStipend?: () => void;
  readonly onClaimAllianceCityReward?: (cityId: string) => void;
  readonly onConstructCityBuilding?: (cityId: string, buildingId: AllianceCityBuildingId) => void;
  readonly allianceLoopActions?: AllianceLoopCallbacks;
  readonly onEquipItem: (equipmentId: string, pgId: string | null) => void;
  readonly onGachaPull: (rolls: 1 | 5 | 20, bannerId: GachaBannerId) => void;
  readonly onFreeGachaPull: (bannerId: GachaBannerId) => void;
  readonly onCreateAlliance: (params: { name: string; tag: string; bannerColor: string }) => void;
  readonly onJoinAlliance: (allianceId: string) => void;
  readonly onLeaveAlliance: () => void;
  readonly onClaimChronicle: (chapterId: string) => void;
  readonly onAttackBoss: (bossId: string, squadId: string) => void;
  readonly onCreateRally: (input: CreateRallyInput) => void;
  readonly onJoinRally: (rallyId: string, squadId: string) => void;
  readonly onFocusCoord: (q: number, r: number) => void;
  readonly onJoinSeason: (payload: JoinSeasonFormPayload) => void;
  readonly onShareReportToAllianceChat?: (report: BattleReportEntity) => void;
  readonly onAuthSuccess: () => void;
  readonly onAuthSnapshotReady?: (snapshot: WorldSnapshotDto, email: string | null) => void;
  readonly showTileLevels?: boolean;
  readonly showSupplyRange?: boolean;
  readonly mySelectedRole?: SeasonRoleId | null;
  readonly myLoopRoadBuiltCount?: number;
  readonly myLoopConvoyCompleted?: boolean;
  readonly appearanceDefaultTab?: AppearanceModalTab;
  readonly cosmeticsLoadout?: PlayerCosmeticsLoadout;
  readonly onSaveCosmeticsLoadout?: (next: PlayerCosmeticsLoadout) => void;
  readonly activeKillStreakSkin?: KillStreakSkinId;
  readonly activeDefeatBrandSkin?: DefeatBrandSkinId;
  readonly onSelectKillStreakSkin?: (id: KillStreakSkinId) => void;
  readonly onSelectDefeatBrandSkin?: (id: DefeatBrandSkinId) => void;
  readonly onLaunchBrandPreviewOnMap?: () => void;
  readonly onToggleTileLevels?: () => void;
  readonly onToggleSupplyRange?: () => void;
  readonly onUpdateQol?: (input: QolUpdatePayload) => void;
  readonly onOpenRelocation?: (tab: "RELOCATE" | "RESURGENCE") => void;
  readonly onOpenSquadBarracks?: () => void;
  readonly onOpenBattleReports?: () => void;
  readonly initialReportId?: string | null;
  readonly initialCoordFilter?: { readonly q: number; readonly r: number } | null;
  readonly onCloseCastle: () => void;
  readonly onCloseModal: () => void;
}

/** 게임 뷰포트 모달 레이어 (내성 · 군영 · 등용 · 연맹 · 기부공성 · 천하대세/보스 · 전보 · 인증) */
export function GameModalLayer({
  modal,
  initialReportId = null,
  initialCoordFilter = null,
  snapshot,
  playersById,
  isAuth,
  actorEmail,
  isPending,
  castleDefaultTab,
  squadDefaultViewMode = "SQUAD",
  onSwitchModal,
  sprint6,
  chronicleDefaultTab,
  lastExpedition,
  lastPull,
  onUpgradeBuilding,
  castleExtraLevels,
  activeCastleUpgrade,
  innerLandLevels,
  innerLandTypes,
  tuntianUsed,
  onBattleInnerLand,
  onExecuteInnerLandTuntian,
  onConvertInnerLand,
  onStartCastleSixUpgrade,
  onInstantFinishCastleUpgrade,
  loungeSelection = null,
  professionTiers,
  roleLastChangedAtMs = null,
  onChangeProfessionRole,
  onUpgradeProfessionTier,
  onOpenLoungeFromProfession,
  onGoSelectTarget,
  currentSeasonDay = 1,
  seasonCountdownLabel = "72:00:00",
  nextDayCountdownLabel = "24:00:00",
  isSeasonEnded = false,
  expeditionUsage,
  activeExpedition = null,
  onStartExpedition,
  onResolveExpeditionChoice,
  eventLedger,
  eventLedgerByDay,
  claimedEventIds = [],
  unlockedCosmetics = [],
  onClaimSeasonEvent,
  onAutoClaimSeasonEnd,
  incomingEnemyMarches = [],
  onSpawnIncomingEnemy,
  onRespondIncomingEnemy,
  onRecallSquad,
  allianceContributionPoints = 600,
  stratagemLastUsedAtMs = null,
  activeStratagems = [],
  onUseStratagem,
  commandQueues,
  commandQueueDrafts,
  onAbortCommandQueue,
  onClearCommandQueueDrafts,
  onStartCommandQueue,
  onRecruitTroops,
  onRefillAllSquads,
  onHealWounded,
  onMarketTrade,
  onRunExpedition,
  onSetPolicy,
  onCollectTax,
  onAssignOfficer,
  onAwakenOrUpgradeTactic,
  onDonateAllianceTech,
  onUpdateAllianceNotice,
  onSaveSquad,
  onExecuteMultiSwap,
  onUpgradeGeneral,
  onSwapGeneralLevels,
  onResetGeneralTactics,
  onResearchBingfa,
  onUseStaminaItem,
  onSaveSiegeDelegation,
  onCancelSiegeDelegation,
  onExecuteBandit,
  onClaimAllianceDailyStipend,
  onClaimAllianceCityReward,
  onConstructCityBuilding,
  allianceLoopActions,
  onEquipItem,
  onGachaPull,
  onFreeGachaPull,
  onCreateAlliance,
  onJoinAlliance,
  onLeaveAlliance,
  onClaimChronicle,
  onAttackBoss,
  onCreateRally,
  onJoinRally,
  onFocusCoord,
  onJoinSeason,
  onShareReportToAllianceChat,
  onAuthSuccess,
  onAuthSnapshotReady,
  showTileLevels = true,
  showSupplyRange = true,
  mySelectedRole = null,
  myLoopRoadBuiltCount = 0,
  myLoopConvoyCompleted = false,
  appearanceDefaultTab = "SUBSCRIPTION",
  cosmeticsLoadout,
  onSaveCosmeticsLoadout,
  activeKillStreakSkin = "DEFAULT_FLAME",
  activeDefeatBrandSkin = "FLAME_BRAND",
  onSelectKillStreakSkin,
  onSelectDefeatBrandSkin,
  onLaunchBrandPreviewOnMap,
  onToggleTileLevels,
  onToggleSupplyRange,
  onUpdateQol,
  onOpenRelocation,
  onOpenSquadBarracks,
  onOpenBattleReports,
  onCloseCastle,
  onCloseModal,
}: GameModalLayerProps) {
  // 천하결전식 운무(연기) 내성 입장·출성 전환 상태
  const [renderedCastleOpen, setRenderedCastleOpen] = useState(false);
  const [mistNonce, setMistNonce] = useState(0);
  const [mistLabel, setMistLabel] = useState<string>("내성 입장");
  const pendingMistActionRef = useRef<"OPEN" | "CLOSE" | null>(null);

  useEffect(() => {
    if (modal === "CASTLE" && !renderedCastleOpen && pendingMistActionRef.current !== "OPEN") {
      pendingMistActionRef.current = "OPEN";
      setMistLabel("내성 입장");
      setMistNonce((n) => n + 1);
    } else if (modal !== "CASTLE" && renderedCastleOpen && pendingMistActionRef.current !== "CLOSE") {
      setRenderedCastleOpen(false);
    }
  }, [modal, renderedCastleOpen]);

  const handleExitCastleWithMist = useCallback(() => {
    if (pendingMistActionRef.current === "CLOSE") return;
    pendingMistActionRef.current = "CLOSE";
    setMistLabel("천하 출성");
    setMistNonce((n) => n + 1);
  }, []);

  const handleMistMidpoint = useCallback(() => {
    const act = pendingMistActionRef.current;
    if (act === "OPEN") {
      setRenderedCastleOpen(true);
    } else if (act === "CLOSE") {
      setRenderedCastleOpen(false);
      onCloseCastle();
    }
  }, [onCloseCastle]);

  const handleMistComplete = useCallback(() => {
    pendingMistActionRef.current = null;
    setMistNonce(0);
  }, []);

  // 4대 핵심 모달(내성·부대·등용·동맹) + 직업 모달 백그라운드 프리페치 → 클릭 시 0ms 즉각 오픈
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void import("./CastleInteriorModal");
      void import("./SquadBarracksModal");
      void import("./RecruitTavernModal");
      void import("./AllianceModal");
      void import("./ProfessionTreeModal");
    }, 1000);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <>
      <CloudMistTransition
        triggerNonce={mistNonce}
        label={mistLabel}
        onMidpoint={handleMistMidpoint}
        onComplete={handleMistComplete}
      />

      {renderedCastleOpen && snapshot.myPlayer && (
        <CastleInteriorModal
          season={snapshot.season}
          player={snapshot.myPlayer}
          squads={snapshot.mySquads}
          activeMarches={snapshot.activeMarches}
          activeExpedition={activeExpedition}
          generals={snapshot.myGenerals}
          equipments={snapshot.myEquipments}
          isPending={isPending}
          defaultTab={castleDefaultTab}
          lastExpedition={lastExpedition}
          castleExtraLevels={castleExtraLevels}
          activeCastleUpgrade={activeCastleUpgrade}
          innerLandLevels={innerLandLevels}
          innerLandTypes={innerLandTypes}
          tuntianUsed={tuntianUsed}
          onBattleInnerLand={onBattleInnerLand}
          onExecuteInnerLandTuntian={onExecuteInnerLandTuntian}
          onConvertInnerLand={onConvertInnerLand}
          onUpgradeBuilding={onUpgradeBuilding}
          onStartCastleSixUpgrade={onStartCastleSixUpgrade}
          onInstantFinishCastleUpgrade={onInstantFinishCastleUpgrade}
          onRecruitTroops={onRecruitTroops}
          onEmergencyDraft={sprint6.handleEmergencyDraft}
          onRefillAllSquads={onRefillAllSquads}
          onHealWounded={onHealWounded}
          onMarketTrade={onMarketTrade}
          onRunExpedition={onRunExpedition}
          onSetPolicy={onSetPolicy}
          onCollectTax={onCollectTax}
          onAssignOfficer={onAssignOfficer}
          onResearchAcademy={sprint6.handleResearchAcademy}
          onForgeOrEnhance={sprint6.handleForgeOrEnhance}
          onOpenRelocation={onOpenRelocation}
          onOpenSquadBarracks={onOpenSquadBarracks}
          onOpenBattleReports={onOpenBattleReports}
          onClose={handleExitCastleWithMist}
        />
      )}

      {modal === "SQUAD" && snapshot.myPlayer && (
        <SquadBarracksModal
          key={squadDefaultViewMode}
          player={snapshot.myPlayer}
          squads={snapshot.mySquads}
          generals={snapshot.myGenerals}
          allGenerals={snapshot.allGenerals}
          equipments={snapshot.myEquipments}
          defaultViewMode={squadDefaultViewMode}
          isPending={isPending}
          onSaveSquad={onSaveSquad}
          onExecuteMultiSwap={onExecuteMultiSwap}
          onUpgradeGeneral={onUpgradeGeneral}
          onEquipItem={onEquipItem}
          onAwakenOrUpgradeTactic={onAwakenOrUpgradeTactic}
          onTrainGeneralExp={sprint6.handleTrainGeneralExp}
          onSwapGeneralLevels={onSwapGeneralLevels}
          onResetGeneralTactics={onResetGeneralTactics}
          onResearchBingfa={onResearchBingfa}
          onUseStaminaItem={onUseStaminaItem}
          onOpenTacticsCodex={() => onSwitchModal?.("TACTICS")}
          onGoSelectTarget={onGoSelectTarget}
          onClose={onCloseModal}
        />
      )}

      {modal === "TACTICS" && snapshot.myPlayer && (
        <TacticsCodexModal
          myGenerals={snapshot.myGenerals}
          tacticPoints={snapshot.myPlayer.tacticPoints}
          onGoEquipOnGenerals={() => onSwitchModal?.("SQUAD", "TRAINING")}
          onClose={onCloseModal}
        />
      )}

      {modal === "TAVERN" && snapshot.myPlayer && (
        <RecruitTavernModal
          season={snapshot.season}
          player={snapshot.myPlayer}
          allGenerals={snapshot.allGenerals}
          myGenerals={snapshot.myGenerals}
          chronicles={evaluateChronicles({
            tiles: snapshot.tiles,
            cities: snapshot.cities,
            alliances: snapshot.alliances,
            bosses: snapshot.worldBosses,
            claimedChronicles: snapshot.myPlayer.claimedChronicles ?? [],
          })}
          isPending={isPending}
          lastPull={lastPull}
          onPull={onGachaPull}
          onFreePull={onFreeGachaPull}
          onOpenChronicle={() => onSwitchModal?.("CHRONICLE")}
          onClose={onCloseModal}
        />
      )}

      {modal === "ALLIANCE" && snapshot.myPlayer && (
        <AllianceModal
          player={snapshot.myPlayer}
          alliances={snapshot.alliances}
          activeRallies={snapshot.activeRallies}
          mySquads={snapshot.mySquads}
          cities={snapshot.cities}
          loungeSelection={loungeSelection}
          loopBuiltRoadCount={myLoopRoadBuiltCount}
          loopConvoyCompleted={myLoopConvoyCompleted}
          speedMultiplier={snapshot.season.speedMultiplier}
          allianceContributionPoints={allianceContributionPoints}
          stratagemLastUsedAtMs={stratagemLastUsedAtMs}
          activeStratagems={activeStratagems}
          onUseStratagem={onUseStratagem}
          isPending={isPending}
          onCreate={onCreateAlliance}
          onJoin={onJoinAlliance}
          onLeave={onLeaveAlliance}
          onCreateRally={onCreateRally}
          onJoinRally={onJoinRally}
          onFocusCoord={onFocusCoord}
          onDonateTech={onDonateAllianceTech}
          onUpdateNotice={onUpdateAllianceNotice}
          onSetDiplomacy={sprint6.handleSetDiplomacy}
          onClaimDailyStipend={onClaimAllianceDailyStipend}
          onClaimCityReward={onClaimAllianceCityReward}
          onConstructCityBuilding={onConstructCityBuilding}
          allianceLoopActions={allianceLoopActions}
          onClose={onCloseModal}
        />
      )}

      {modal === "PROFESSION" && (
        <ProfessionTreeModal
          player={snapshot.myPlayer}
          loungeSelection={loungeSelection}
          professionTiers={
            professionTiers ?? { VANGUARD: 1, ENGINEER: 1, LOGISTICS: 1, DEFENDER: 1 }
          }
          roleLastChangedAtMs={roleLastChangedAtMs}
          onChangeRole={(roleId) => onChangeProfessionRole?.(roleId)}
          onUpgradeTier={(roleId) => onUpgradeProfessionTier?.(roleId)}
          onOpenLounge={onOpenLoungeFromProfession}
          onOpenRanking={() => onSwitchModal?.("RANKING")}
          onClose={onCloseModal}
        />
      )}

      {modal === "EXPEDITION" && (
        <ExpeditionModal
          player={snapshot.myPlayer}
          squads={snapshot.mySquads}
          myGenerals={snapshot.myGenerals}
          activeMarches={snapshot.activeMarches}
          currentDay={currentSeasonDay}
          nextDayCountdownLabel={nextDayCountdownLabel}
          usage={
            expeditionUsage ?? {
              day: currentSeasonDay,
              usedCount: 0,
              totalCompleted: 0,
              enemyReconUntilMs: 0,
            }
          }
          activeExpedition={activeExpedition}
          isPending={isPending}
          onExecuteBandit={onExecuteBandit}
          onStartExpedition={(siteId, squadId, day) =>
            onStartExpedition?.(siteId, squadId, day)
          }
          onResolveChoice={(choice) => onResolveExpeditionChoice?.(choice)}
          onClose={onCloseModal}
        />
      )}

      {modal === "EVENTS" && (
        <SeasonEventsModal
          currentDay={currentSeasonDay}
          seasonCountdownLabel={seasonCountdownLabel}
          isSeasonEnded={isSeasonEnded}
          ledger={
            eventLedger ?? {
              tilesCaptured: 0,
              fortsBuilt: 0,
              roadsBuilt: 0,
              convoysEscorted: 0,
              ralliesJoined: 0,
              siegeBattlesFought: 0,
            }
          }
          ledgerByDay={eventLedgerByDay}
          claimedEventIds={claimedEventIds}
          unlockedCosmetics={unlockedCosmetics}
          onClaimEvent={(eventId) => onClaimSeasonEvent?.(eventId)}
          onAutoClaimSeasonEnd={() => onAutoClaimSeasonEnd?.()}
          onClose={onCloseModal}
        />
      )}

      {modal === "MARCH_FORMATION" && (
        <MarchFormationModal
          player={snapshot.myPlayer}
          squads={snapshot.mySquads}
          activeMarches={snapshot.activeMarches}
          activeExpedition={activeExpedition}
          incomingEnemyMarches={incomingEnemyMarches}
          activeStratagems={activeStratagems}
          speedMultiplier={snapshot.season.speedMultiplier}
          commandQueues={commandQueues}
          commandQueueDrafts={commandQueueDrafts}
          onAbortCommandQueue={onAbortCommandQueue}
          onClearCommandQueueDrafts={onClearCommandQueueDrafts}
          onStartCommandQueue={onStartCommandQueue}
          onFocusCoord={onFocusCoord}
          onCancelOrRecallMarch={(squadId) => onRecallSquad?.(squadId)}
          onSpawnIncomingEnemy={() => onSpawnIncomingEnemy?.()}
          onRespondIncomingEnemy={(marchId, mode, squadId) =>
            onRespondIncomingEnemy?.(marchId, mode, squadId)
          }
          onOpenSquadFormation={() => onSwitchModal?.("SQUAD", "SQUAD")}
          onClose={onCloseModal}
        />
      )}

      {modal === "WELFARE" && snapshot.myPlayer && (
        <MailCheckinMeritModal
          player={snapshot.myPlayer}
          isPending={isPending}
          onClaimMail={sprint6.handleClaimMail}
          onDailyCheckin={sprint6.handleDailyCheckin}
          onBuyMeritShop={sprint6.handleBuyMeritShop}
          onActivatePeaceShield={sprint6.handleActivatePeaceShield}
          onClose={onCloseModal}
        />
      )}

      {modal === "DONATION" && (
        <DonationSiegeModal
          cities={snapshot.cities}
          playersById={playersById}
          myPlayer={snapshot.myPlayer}
          mySquads={snapshot.mySquads}
          isPending={isPending}
          onSaveSiegeDelegation={onSaveSiegeDelegation}
          onCancelSiegeDelegation={onCancelSiegeDelegation}
          onFocusCity={onFocusCoord}
          onClose={onCloseModal}
        />
      )}

      {modal === "CHRONICLE" && (
        <ChronicleAndBossModal
          tiles={snapshot.tiles}
          cities={snapshot.cities}
          alliances={snapshot.alliances}
          bosses={snapshot.worldBosses}
          rallies={snapshot.activeRallies}
          serverNowIso={snapshot.serverNowIso}
          myPlayer={snapshot.myPlayer}
          mySquads={snapshot.mySquads}
          defaultTab={chronicleDefaultTab}
          isPending={isPending}
          onClaimChronicle={onClaimChronicle}
          onAttackBoss={onAttackBoss}
          onCreateRally={onCreateRally}
          onJoinRally={onJoinRally}
          onFocusCoord={onFocusCoord}
          onClose={onCloseModal}
        />
      )}

      {modal === "RANKING" && (
        <SeasonRankingModal
          season={snapshot.season}
          players={snapshot.players}
          alliances={snapshot.alliances}
          tiles={snapshot.tiles}
          cities={snapshot.cities}
          bosses={snapshot.worldBosses}
          myPlayerId={snapshot.myPlayer?.id ?? null}
          mySelectedRole={mySelectedRole}
          myLoopRoadBuiltCount={myLoopRoadBuiltCount}
          myLoopConvoyCompleted={myLoopConvoyCompleted}
          onFocusCoord={onFocusCoord}
          onClose={onCloseModal}
        />
      )}

      {modal === "REPORTS" && (
        <BattleReportModal
          reports={snapshot.myBattleReports}
          initialReportId={initialReportId}
          initialCoordFilter={initialCoordFilter}
          generals={snapshot.allGenerals}
          cities={snapshot.cities}
          onShareReportToAllianceChat={onShareReportToAllianceChat}
          onOpenSquadTraining={() => onSwitchModal?.("SQUAD", "TRAINING")}
          onJumpToCoord={onFocusCoord}
          onClose={onCloseModal}
        />
      )}

      {modal === "BACKPACK" && snapshot.myPlayer && (
        <BackpackModal
          player={snapshot.myPlayer}
          equipments={snapshot.myEquipments}
          myGenerals={snapshot.myGenerals}
          onOpenForge={() => onSwitchModal?.("CASTLE", undefined, "FORGE")}
          onOpenTactics={() => onSwitchModal?.("TACTICS")}
          onOpenHeroEquip={() => onSwitchModal?.("SQUAD", "TRAINING")}
          onClose={onCloseModal}
        />
      )}

      {modal === "APPEARANCE" && (
        <AppearanceModal
          nickname={snapshot.myPlayer?.nickname ?? "중원 군주"}
          initialTab={appearanceDefaultTab}
          initialCosmeticsLoadout={cosmeticsLoadout}
          onSaveCosmeticsLoadout={onSaveCosmeticsLoadout}
          activeKillStreakSkin={activeKillStreakSkin}
          activeDefeatBrandSkin={activeDefeatBrandSkin}
          onSelectKillStreakSkin={onSelectKillStreakSkin}
          onSelectDefeatBrandSkin={onSelectDefeatBrandSkin}
          onLaunchBrandPreviewOnMap={onLaunchBrandPreviewOnMap}
          onClose={onCloseModal}
        />
      )}

      {modal === "SETTINGS" && (
        <GameSettingsModal
          player={snapshot.myPlayer}
          showTileLevels={showTileLevels}
          showSupplyRange={showSupplyRange}
          isPending={isPending}
          onToggleTileLevels={() => onToggleTileLevels?.()}
          onToggleSupplyRange={() => onToggleSupplyRange?.()}
          onUpdateQol={onUpdateQol}
          onClose={onCloseModal}
        />
      )}

      {(modal === "AUTH" || !isAuth || !snapshot.myPlayer) && (
        <AuthOnboardingModal
          isAuthenticated={isAuth}
          actorEmail={actorEmail}
          hasPlayer={Boolean(snapshot.myPlayer)}
          playerNickname={snapshot.myPlayer?.nickname ?? null}
          isPending={isPending}
          onJoinSeason={onJoinSeason}
          onAuthSuccess={onAuthSuccess}
          onAuthSnapshotReady={onAuthSnapshotReady}
          onClose={isAuth && Boolean(snapshot.myPlayer) ? onCloseModal : undefined}
        />
      )}
    </>
  );
}
