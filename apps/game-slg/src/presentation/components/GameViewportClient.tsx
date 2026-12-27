"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { CheongyeolSiegeCampModal } from "./CheongyeolSiegeCampModal";
import { Live30v30BattlefieldHud } from "./Live30v30BattlefieldHud";
import { auditLiveWorldEngineState, createLive30v30WorldLords } from "@/domain/services/live-30v30-world-ai";
import {
  loadThreeLaneOverlayState,
  mergePersistedOverlayIntoSnapshot,
  saveThreeLaneOverlayState,
} from "../hooks/three-lane-overlay-storage";
import {
  applyInnerLandOverlayToSnapshot,
  convertInnerCastleLandResource,
  EMPTY_INNER_LAND_LEDGER,
  executeInnerCastleLandTuntian,
  resolveInnerCastleLandBattle,
  type InnerLandOverlayLedger,
} from "@/application/castle-inner-land-engine";
import type { GachaPullResponseDto } from "@/application/use-cases/progression.use-cases";
import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
import {
  DEFAULT_DEV_TEST_OPTIONS,
  formatActiveDevTestBadge,
  loadDevTestOptionsFromStorage,
  saveDevTestOptionsToStorage,
  type SlgDevTestOptions,
} from "@/domain/services/dev-test-options";
import {
  CASTLE_SIX_BUILDINGS,
  getCastleBuildingLevel,
  getCastleBuildingUpgradePlan,
  getEffectiveCastleUpgradeDurationSeconds,
  type ActiveCastleUpgrade,
  type CastleSixBuildingKey,
} from "@/domain/services/castle-buildings-policy";
import {
  DEFAULT_INNER_LAND_LEVELS,
  DEFAULT_INNER_LAND_TYPES,
  normalizeInnerLandLevels,
  normalizeInnerLandTypes,
  type CastleInnerLandLevels,
  type CastleInnerLandTypes,
  type InnerLandPlotId,
  type InnerLandResourceType,
} from "@/domain/services/castle-inner-land-policy";
import {
  abandonTileAction, configureSquadAction, createAllianceAction, dispatchMarchAction, equipItemAction,
  getWorldSnapshotAction, joinAllianceAction, joinSeasonAction, leaveAllianceAction, recruitTroopsAction,
  setPolicyAction, upgradeBuildingAction, upgradeGeneralAction,
} from "@/app/actions/game.actions";
import {
  abortServerCommandQueueAction,
  contributeCitySiegeConvoyAction,
  contributeRoadProjectAction,
  createPrivateRoomAction,
  finalizeSeasonSettlementAction,
  interceptEnemyMarchAction,
  joinPrivateRoomAction,
  leavePrivateRoomAction,
  preregisterNextSeasonAction,
  saveLoungeSelectionAction,
  startServerCommandQueueAction,
  syncInnerCastleLandAction,
} from "@/app/actions/multiplayer.actions";
import { setSeasonSpeedAction } from "@/app/actions/dev-harness.actions";
import type { PolicyCode, TileCaptureProgressEntity } from "@/domain/entities/game-models";
import { buildAmbientAiBattlefield } from "@/domain/services/ai-ambient-battlefield.service";
import {
  aggregateRoleContributions,
  createInitialClubRoster,
  type ClubRoleMember,
  type OfficerLogisticsStatus,
} from "@/domain/services/alliance-role-merc.service";
import type { BuffCityOption, BuffCityState, FactionSide, LaneId } from "@/domain/services/arena-tournament.service";
import {
  assignFlexAllianceLane,
  BUFF_CITY_SPECS,
  captureBuffCity,
  createInitialBuffCityStates,
  createInitialFactionDeployments,
  LANE_LABELS,
  scoutEnemyLaneDeployments,
  selectBuffCityOption,
  summarizeActiveFactionBuffs,
  type ManagedAllianceDeployment,
} from "@/domain/services/faction-lane-buff.service";
import {
  createMountain3LaneCities,
  DEFAULT_3LANE_CONFIG,
} from "@/domain/services/mountain-3lane-map.service";
import { resolveSeason3DayTimeline } from "@/domain/services/season-3day-timeline.service";
import {
  createInitialCoreSiegeState,
  createInitialDonationLedger,
  executeCoreCitySiegeAttack,
  type CoreCitySiegeState,
  type DonationPledgeRecord,
  type PersonalSeasonReward,
} from "@/domain/services/siege-donation-ledger.service";
import { evaluateChronicles } from "@/domain/services/chronicle-and-boss";
import { resolveCityDonationInfo } from "@/domain/services/city-siege-policy";
import {
  estimateArrivalSupply,
  resolveLandDevelopmentBattle,
  resolveLandDevelopmentPlan,
} from "@/domain/services/cheongyeol-rules";
import { resolveBattlefieldShortcut } from "@/domain/services/cheongyeol-endgame-polish";
import {
  buildSurroundingTacticalStructures,
  type TacticalStructureEntity,
} from "@/domain/services/battlefield-structures";
import {
  ServerHeatPill,
  TacticalStructurePopover,
} from "./ServerHeatAndStructureModal";
import {
  buildSoloRaidBattleReport,
  completeDongZhuoExpansionMarch,
  createAiRaidMarch,
  dispatchDongZhuoExpansionMarches,
  pickBorderClashFromDongZhuoLords,
  pickNextAiRaidTargetAndOrigin,
  reclaimDongZhuoTiles,
  resolveAiRaidBattle,
  type DongZhuoAiLordState,
  type DongZhuoExpansionMarch,
  type SoloAiRaidMarch,
} from "@/domain/services/solo-sparring-ai";
import {
  ClickableCoordText,
  SoloSparringDirectorPanel,
  type SoloAiLogEntry,
} from "./SoloSparringDirectorPanel";
import { TacticalBattlefieldMinimap } from "./TacticalBattlefieldMinimap";
import {
  createAiGarrisonDefenseStack,
  findBestFrontlineGarrisonCoord,
  simulateGarrisonBreakthrough,
  type GarrisonBreakthroughResult,
  type TileGarrisonStack,
} from "@/domain/services/garrison-stack-breakthrough.service";
import {
  findOccupyingCity,
  findOccupyingHomeCastle,
  getMainCastleFootprintCoords,
  isFriendlyAdjacentToCityFootprint,
} from "@/domain/services/map-footprint-policy";
import {
  applyEarlyLoopLossCaps,
  calculateDefeatRecoveryPlan,
  calculateLoopMarchDurationSeconds,
  calculateLoopStaminaCost,
  findFirstLoopTargetTile,
  PLAYER_LOOP_NUMBERS,
  SIEGE_DAY2_SINK_COSTS,
  STARTER_GENERAL_CHOICES,
  type ConvoyEscortOption,
  type FirstVictoryInvestmentChoice,
  type MarchRouteMode,
  type RoadEngineerPlanOption,
  type StarterGeneralChoice,
} from "@/domain/services/player-loop-config";
import {
  classifySquadDeployments,
  type EnemyResponseMode,
  type IncomingEnemyMarch,
} from "@/domain/services/operations-and-events-policy";
import { countOwnedTilesAndRoads, findAutoRoadPath, findLowestAbandonableTile } from "@/domain/services/road-and-region-policy";
import {
  computeDisplay72hElapsedSeconds,
  getSeasonPhaseInfo,
} from "@/domain/services/season-clock.service";
import {
  filterSeason1ThreeKingdomsGenerals,
  getSeasonFactionSpec,
  getSeasonRoleSpec,
  type SeasonLoungeSelection,
} from "@/domain/services/season-macro-policy";
import {
  buildScopedStorageKey,
  buildUserPersistenceSummary,
  createPmpHookAuditRecord,
  type PmpHookAuditRecord,
  type PmpHookCode,
} from "@/domain/services/user-persistence-policy";
import { resolveBattleCasualtySummary } from "@/domain/services/morale-and-wounded";
import {
  computeAwayReconnectSummary,
  type AwayReconnectSummary,
} from "@/domain/services/strategic-terrain-policy";
import type { BuildingKey } from "@/domain/value-objects/resource-bundle";
import { resolveGeneralPortraitUrl } from "../assets/portrait-resolver";
import { soundEngine } from "../assets/sound-engine";
import {
  SquareWorldCanvas,
  type AtmosphereMode,
  type GarrisonedSquadMarker,
  type MapZoomTier,
  type ViewportTileBounds,
} from "../canvas/SquareWorldCanvas";
import { describeCheonhaZoneAtCoord } from "../canvas/iso-minimap-projection";
import {
  buildCheonhaS1CityEntities,
  buildCheonhaS1StreamedTiles,
  buildCheonhaS1WorldPlayers,
  CHEONHA_FACTION_SPAWN_COORDS,
  CHEONHA_INITIAL_FOCUS,
  CHEONHA_MY_HOME_COORD,
  computeCheonhaStreamWindow,
  resolveSingleCheonhaS1HexTile,
} from "../canvas/cheonha-s1-world-adapter";
import type { InWorldKillStreakEvent } from "../canvas/inworld-killstreak-vfx";
import type { LiveClashBurstEvent, LiveMarchArrowEvent } from "../canvas/live-battle-march-overlay";
import { recalculateSquadsMaxTroops } from "@/domain/services/troop-capacity-policy";
import {
  convertLowestLevelTileToRoad,
  guestAbandonTile,
  guestAbortTileCapture,
  guestCancelTileRoad,
  guestConvertTileToRoad,
  guestDispatchMarch,
  guestResolveArrivedMarches,
  guestSmartRefillSquad,
  guestTickStaminaRecovery,
  guestInstantRestoreAllStamina,
  guestGrantDevResources,
  guestTickCapturingTiles,
  guestTileAction,
  planSequentialAutoRoadSteps,
  type GuestBattleResolvedEvent,
  type GuestLoopPersistedState,
} from "@/application/guest-local-engine";
import { useCoreGameActions } from "../hooks/useCoreGameActions";
import { useGuestPlayMode } from "../hooks/useGuestPlayMode";
import { subscribeSharedClock, useSharedNowMs } from "../hooks/useSharedClock";
import { useSiegeBowlingArena } from "../hooks/useSiegeBowlingArena";
import { useSocialActions } from "../hooks/useSocialActions";
import { useSprint5Actions } from "../hooks/useSprint5Actions";
import { useSprint6Actions } from "../hooks/useSprint6Actions";
import { useWorldRealtime } from "../hooks/useWorldRealtime";
import { ActiveMarchesHud } from "./ActiveMarchesHud";
import type { AppearanceModalTab } from "./AppearanceModal";
import { BottomCommandDock } from "./BottomCommandDock";
import { BuffCityQuickSheet } from "./BuffCityQuickSheet";
import { ChatDrawerWidget } from "./ChatDrawerWidget";
import type { ChronicleModalTab } from "./ChronicleAndBossModal";
import {
  FirstSessionLoopOverlay,
  type FirstSessionBattleSummary,
  type FirstSessionStep,
} from "./FirstSessionLoopOverlay";
import {
  cancelRelocationPlot,
  completePlotImmediately,
  createInitialCastleRelocationState,
  executeCastleRelocation,
  executeResurgence,
  isPlotReady,
  startRelocationPlot,
  validatePlotSite,
  type CastleRelocationState,
  type ResurgenceMode,
  type StartRegionId,
} from "@/domain/services/castle-relocation-policy";
import { CastleRelocationModal, type RelocationModalTab } from "./CastleRelocationModal";
import { EmptyTileQuickOverlay } from "./EmptyTileQuickOverlay";
import { GameModalLayer, type ActiveModal } from "./GameModalLayer";
import { RelocationPlotInspectorOverlay } from "./RelocationPlotInspectorOverlay";
import { LeftRailIconsHud } from "./LeftRailIconsHud";
import { MapControlWidget, type ZoomCommand } from "./MapControlWidget";
import { NpcCityInspectorOverlay } from "./NpcCityInspectorOverlay";
import { RightSquadsHud } from "./RightSquadsHud";
import type { SeasonThreeDayTab } from "./SeasonThreeDayModal";
import { SiegeVictoryBannerOverlay } from "./SiegeVictoryBannerOverlay";
import { SLG_MILESTONES_STORAGE_KEY, SlgMilestoneHud } from "./SlgMilestoneHud";
import type { Season3DayWarTab } from "./Season3DayWarModal";
import type { ThreeLaneCommandTab } from "./ThreeLaneCommandModal";
import { TileInspectorSheet } from "./TileInspectorSheet";
import { TopResourceBar } from "./TopResourceBar";

const ArenaAndStrategistModal = dynamic(
  () => import("./ArenaAndStrategistModal").then((m) => m.ArenaAndStrategistModal),
  { ssr: false }
);
const Season3DayWarModal = dynamic(
  () => import("./Season3DayWarModal").then((m) => m.Season3DayWarModal),
  { ssr: false }
);
const ThreeLaneCommandModal = dynamic(
  () => import("./ThreeLaneCommandModal").then((m) => m.ThreeLaneCommandModal),
  { ssr: false }
);
const DevTestSuiteDrawer = dynamic(
  () => import("./DevTestSuiteDrawer").then((m) => m.DevTestSuiteDrawer),
  { ssr: false }
);
const GarrisonBreakthroughModal = dynamic(
  () => import("./GarrisonBreakthroughModal").then((m) => m.GarrisonBreakthroughModal),
  { ssr: false }
);
const MultiplayerRoomModal = dynamic(
  () => import("./MultiplayerRoomModal").then((m) => m.MultiplayerRoomModal),
  { ssr: false }
);
const SeasonThreeDayModal = dynamic(
  () => import("./SeasonThreeDayModal").then((m) => m.SeasonThreeDayModal),
  { ssr: false }
);
const WorldAtlasModal = dynamic(
  () => import("./WorldAtlasModal").then((m) => m.WorldAtlasModal),
  { ssr: false }
);
import {
  getProfessionById,
  type PersonalStratagemId,
  type SlgProfessionId,
} from "@/domain/services/pioneering-rules";
import {
  computeAllianceCityBuildingBuffs,
  type AllianceCityBuildingId,
} from "@/domain/services/cheongyeol-alliance-buildings";
import {
  castProfessionFieldSkill,
  type ProfessionFieldSkillId,
} from "@/domain/services/profession-field-skills";
import {
  buildAutoPaveWaypoints,
  findSmartResourceTile,
  planAutoReplenishAllSquads,
  swapGeneralLevelsZeroLoss,
  type SmartResourcePreference,
} from "@/domain/services/cheongyeol-qol-depth";
import { generateDeterministicGarrisonInfo } from "@/domain/services/slg-depth-systems";
import { TROOP_LABELS } from "@/domain/value-objects/troop-type";
import { ProfessionAndStratagemBar } from "./ProfessionAndStratagemBar";

interface GameViewportClientProps {
  readonly initialSnapshot: WorldSnapshotDto;
  readonly initialActorEmail: string | null;
  readonly isAuthenticated: boolean;
  readonly isGuestPreview?: boolean;
}

export function GameViewportClient({
  initialSnapshot,
  initialActorEmail,
  isAuthenticated: initialAuth,
  isGuestPreview = false,
}: GameViewportClientProps) {
  const [snapshot, setSnapshot] = useState<WorldSnapshotDto>(initialSnapshot);
  const [isAuth, setIsAuth] = useState<boolean>(initialAuth);
  const [selectedCoord, setSelectedCoord] = useState<{ q: number; r: number } | null>(null);
  const [focusCoord, setFocusCoord] = useState<{
    q: number;
    r: number;
    centerSpan2x2?: boolean;
    targetZoom?: number;
    nonce: number;
  } | null>(() => ({
    q: CHEONHA_INITIAL_FOCUS.q,
    r: CHEONHA_INITIAL_FOCUS.r,
    centerSpan2x2: true,
    targetZoom: CHEONHA_INITIAL_FOCUS.zoom,
    nonce: 1,
  }));
  const [modal, setModal] = useState<ActiveModal>(
    !initialAuth || !initialSnapshot.myPlayer ? "AUTH" : "NONE"
  );
  const [selectedReportIdForModal, setSelectedReportIdForModal] = useState<string | null>(null);
  const [relocationModalTab, setRelocationModalTab] = useState<RelocationModalTab | null>(null);
  const [returnToCastleAfterRelocation, setReturnToCastleAfterRelocation] = useState(false);
  const [showFullTileDetail, setShowFullTileDetail] = useState<boolean>(false);
  const [relocationState, setRelocationState] = useState<CastleRelocationState>(() =>
    createInitialCastleRelocationState(CHEONHA_MY_HOME_COORD)
  );
  const [siegeCampModalOpen, setSiegeCampModalOpen] = useState(false);
  const [builtCityBuildings, setBuiltCityBuildings] = useState<ReadonlyArray<AllianceCityBuildingId>>([]);
  const [castleDefaultTab, setCastleDefaultTab] = useState<"CASTLE" | "INNER_LAND" | "OFFICERS" | "ACADEMY" | "FORGE" | "MARKET" | "POLICY">("CASTLE");
  const [innerLandLevels, setInnerLandLevels] = useState<CastleInnerLandLevels>(() =>
    !isGuestPreview && initialSnapshot.myPlayer?.innerLand?.levels
      ? normalizeInnerLandLevels(initialSnapshot.myPlayer.innerLand.levels)
      : DEFAULT_INNER_LAND_LEVELS
  );
  const [innerLandTypes, setInnerLandTypes] = useState<CastleInnerLandTypes>(() =>
    !isGuestPreview && initialSnapshot.myPlayer?.innerLand?.types
      ? normalizeInnerLandTypes(initialSnapshot.myPlayer.innerLand.types)
      : DEFAULT_INNER_LAND_TYPES
  );
  const [innerLandTuntianUsed, setInnerLandTuntianUsed] = useState<number>(() => {
    if (isGuestPreview || !initialSnapshot.myPlayer?.innerLand) return 0;
    const todayKey = new Date().toISOString().slice(0, 10);
    return initialSnapshot.myPlayer.innerLand.tuntianDayKey === todayKey
      ? Math.max(0, Number(initialSnapshot.myPlayer.innerLand.tuntianUsed ?? 0))
      : 0;
  });
  const [innerLandLedger, setInnerLandLedger] = useState<InnerLandOverlayLedger>(EMPTY_INNER_LAND_LEDGER);
  const innerLandSyncInFlightRef = useRef<boolean>(false);
  const innerLandStorageKey = `slg_inner_land_v2_${snapshot.season.id}_${snapshot.myPlayer?.id ?? "guest"}`;
  useEffect(() => {
    const todayKey = new Date().toISOString().slice(0, 10);
    const dbInner = !isGuestPreview ? snapshot.myPlayer?.innerLand : undefined;
    try {
      const raw = window.localStorage.getItem(innerLandStorageKey);
      const parsed = raw
        ? (JSON.parse(raw) as {
            levels?: Partial<Record<string, number>>;
            types?: Partial<Record<string, string>>;
            tuntianUsed?: number;
            tuntianDayKey?: string;
            ledger?: Partial<InnerLandOverlayLedger>;
          })
        : null;
      if (dbInner) {
        const dbSameDay = dbInner.tuntianDayKey === todayKey;
        setInnerLandLevels(normalizeInnerLandLevels(dbInner.levels));
        setInnerLandTypes(normalizeInnerLandTypes(dbInner.types));
        setInnerLandTuntianUsed(dbSameDay ? Math.max(0, Number(dbInner.tuntianUsed ?? 0)) : 0);
        setInnerLandLedger({
          ...EMPTY_INNER_LAND_LEDGER,
          battleReports: Array.isArray(parsed?.ledger?.battleReports) ? parsed.ledger.battleReports.slice(0, 15) : [],
        });
        return;
      }
      if (!parsed) {
        setInnerLandLevels(DEFAULT_INNER_LAND_LEVELS);
        setInnerLandTypes(DEFAULT_INNER_LAND_TYPES);
        setInnerLandTuntianUsed(0);
        setInnerLandLedger(EMPTY_INNER_LAND_LEDGER);
        return;
      }
      const isSameDay = parsed.tuntianDayKey === todayKey;
      setInnerLandLevels(normalizeInnerLandLevels(parsed.levels));
      setInnerLandTypes(normalizeInnerLandTypes(parsed.types));
      setInnerLandTuntianUsed(isSameDay ? Math.max(0, Number(parsed.tuntianUsed ?? 0)) : 0);
      if (parsed.ledger) {
        setInnerLandLedger({
          resourceBonus: {
            food: Number(parsed.ledger.resourceBonus?.food ?? 0),
            wood: Number(parsed.ledger.resourceBonus?.wood ?? 0),
            stone: Number(parsed.ledger.resourceBonus?.stone ?? 0),
            iron: Number(parsed.ledger.resourceBonus?.iron ?? 0),
          },
          goldSpent: Number(parsed.ledger.goldSpent ?? 0),
          generalExpBonus: parsed.ledger.generalExpBonus ?? {},
          generalStaminaSpent: isSameDay ? (parsed.ledger.generalStaminaSpent ?? {}) : {},
          squadTroopLoss: parsed.ledger.squadTroopLoss ?? {},
          woundedBonus: Number(parsed.ledger.woundedBonus ?? 0),
          battleReports: Array.isArray(parsed.ledger.battleReports) ? parsed.ledger.battleReports.slice(0, 15) : [],
        });
      } else {
        setInnerLandLedger(EMPTY_INNER_LAND_LEDGER);
      }
    } catch {
      setInnerLandLevels(DEFAULT_INNER_LAND_LEVELS);
      setInnerLandTypes(DEFAULT_INNER_LAND_TYPES);
      setInnerLandTuntianUsed(0);
      setInnerLandLedger(EMPTY_INNER_LAND_LEDGER);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [innerLandStorageKey, isGuestPreview]);


  const [squadDefaultViewMode, setSquadDefaultViewMode] = useState<"SQUAD" | "WAREHOUSE" | "TRAINING">("SQUAD");
  const [appearanceDefaultTab, setAppearanceDefaultTab] = useState<AppearanceModalTab>("SUBSCRIPTION");
  const [chronicleDefaultTab, setChronicleDefaultTab] = useState<ChronicleModalTab>("CHRONICLE");
  const [lastExpedition, setLastExpedition] = useState<{ readonly title: string; readonly description: string } | null>(null);
  const [lastPull, setLastPull] = useState<GachaPullResponseDto | null>(null);
  const [toast, setToast] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [showTileLevels, setShowTileLevels] = useState<boolean>(true);
  const [showSupplyRange, setShowSupplyRange] = useState<boolean>(true);
  const [atmosphere, setAtmosphere] = useState<AtmosphereMode>("DAY");
  const [enemyStacksByKey, setEnemyStacksByKey] = useState<Record<string, TileGarrisonStack>>({});
  const [breakthroughResult, setBreakthroughResult] = useState<GarrisonBreakthroughResult | null>(null);
  const [liveMarchArrows, setLiveMarchArrows] = useState<ReadonlyArray<LiveMarchArrowEvent>>([]);
  const [liveClashBursts, setLiveClashBursts] = useState<ReadonlyArray<LiveClashBurstEvent>>([]);
  const [extraInWorldStreaks, setExtraInWorldStreaks] = useState<ReadonlyArray<InWorldKillStreakEvent>>([]);
  const actionTimersRef = useRef<number[]>([]);
  const [zoomCommand, setZoomCommand] = useState<ZoomCommand | null>(null);
  const [devLabOpen, setDevLabOpen] = useState<boolean>(false);
  const [devTestOptions, setDevTestOptions] = useState<SlgDevTestOptions>(DEFAULT_DEV_TEST_OPTIONS);
  const devTestOptionsRef = useRef<SlgDevTestOptions>(devTestOptions);
  devTestOptionsRef.current = devTestOptions;
  const localStaminaTickMsRef = useRef<number>(Date.now());
  const localStaminaCarryRef = useRef<Record<string, number>>({});
  useEffect(() => {
    setDevTestOptions(loadDevTestOptionsFromStorage());
  }, []);
  const [loopStep, setLoopStep] = useState<FirstSessionStep>(() => {
    const mp = initialSnapshot.myPlayer;
    if (
      !isGuestPreview &&
      ((mp?.loungeFaction && mp?.loungeRole) || initialSnapshot.myBattleReports.length > 0)
    ) {
      return "COMPLETED";
    }
    return "PICK_STARTER";
  });
  const [coreGuideDismissed, setCoreGuideDismissed] = useState<boolean>(false);
  const [starterGeneral, setStarterGeneral] = useState<StarterGeneralChoice | null>(null);
  const [loopStamina, setLoopStamina] = useState<number>(PLAYER_LOOP_NUMBERS.MAX_STAMINA);
  const [loopTroops, setLoopTroops] = useState<number>(PLAYER_LOOP_NUMBERS.MAIN_SQUAD_POWER);
  const [loopBattleSummary, setLoopBattleSummary] = useState<FirstSessionBattleSummary | null>(null);
  const [loopPhaseEndsAtMs, setLoopPhaseEndsAtMs] = useState<number | null>(null);
  const [loopDefeatReturnEndsAtMs, setLoopDefeatReturnEndsAtMs] = useState<number | null>(null);
  const [loopInvestment, setLoopInvestment] = useState<FirstVictoryInvestmentChoice | null>(null);
  const [loopTotalBattles, setLoopTotalBattles] = useState<number>(0);
  const [loopTotalLosses, setLoopTotalLosses] = useState<number>(0);
  const [loopBuiltRoadCount, setLoopBuiltRoadCount] = useState<number>(0);
  const [loopDetourRoadSecured, setLoopDetourRoadSecured] = useState<boolean>(false);
  const [loopResourceDelta, setLoopResourceDelta] = useState<{
    food: number;
    wood: number;
    iron: number;
    stone: number;
  }>({ food: 0, wood: 0, iron: 0, stone: 0 });
  const [loopLastResourceReceipt, setLoopLastResourceReceipt] = useState<string | null>(null);
  const [loopOneTickFeedback, setLoopOneTickFeedback] = useState<string | null>(null);
  const [loopRedeployBannerMode, setLoopRedeployBannerMode] = useState<
    "PATROL_WIN" | "POST_PREP" | "POST_IMMEDIATE"
  >("PATROL_WIN");
  const [loopAmbushCleared, setLoopAmbushCleared] = useState<boolean>(false);
  const [loopPrepCompletedReady, setLoopPrepCompletedReady] = useState<boolean>(false);
  const [loopSelectedRoad, setLoopSelectedRoad] = useState<RoadEngineerPlanOption | null>(null);
  const [loopSelectedEscort, setLoopSelectedEscort] = useState<ConvoyEscortOption | null>(null);
  const [loopActiveBattleKind, setLoopActiveBattleKind] = useState<"FIRST" | "PATROL" | "RIVAL">("FIRST");
  const [loopActiveBattleLabel, setLoopActiveBattleLabel] = useState<string | null>(null);
  const [loopMidDecisionNote, setLoopMidDecisionNote] = useState<string | null>(null);
  const [loopRouteMode, setLoopRouteMode] = useState<MarchRouteMode>("DIRECT");
  const [loopSeenSiege, setLoopSeenSiege] = useState<boolean>(false);
  const [loopSeenStreak, setLoopSeenStreak] = useState<boolean>(false);
  const [loungeSelection, setLoungeSelection] = useState<SeasonLoungeSelection | null>(() => {
    const mp = initialSnapshot.myPlayer;
    if (!isGuestPreview && mp?.loungeFaction && mp?.loungeRole) {
      return {
        factionId: mp.loungeFaction,
        roleId: mp.loungeRole,
        starterGeneralCode: mp.starterGeneralCode ?? STARTER_GENERAL_CHOICES[0]!.code,
        selectedAtIso: mp.lastSyncedAt,
      };
    }
    return null;
  });
  const [seasonModalTab, setSeasonModalTab] = useState<SeasonThreeDayTab | null>(null);
  const [arenaModalTab, setArenaModalTab] = useState<"ARENA" | "STRATEGIST" | null>(null);
  const [threeLaneModalTab, setThreeLaneModalTab] = useState<ThreeLaneCommandTab | null>(null);
  const threeLaneCities = useMemo(() => createMountain3LaneCities(DEFAULT_3LANE_CONFIG), []);
  const [threeLaneCityOwners, setThreeLaneCityOwners] = useState<Record<string, FactionSide | null>>(() => {
    const map: Record<string, FactionSide | null> = {};
    for (const c of createMountain3LaneCities(DEFAULT_3LANE_CONFIG)) {
      map[c.id] = c.initialOwnerSide;
    }
    return map;
  });
  const [buffCityStates, setBuffCityStates] = useState<ReadonlyArray<BuffCityState>>(() =>
    createInitialBuffCityStates(createMountain3LaneCities(DEFAULT_3LANE_CONFIG))
  );
  const [factionDeployments, setFactionDeployments] = useState<ReadonlyArray<ManagedAllianceDeployment>>(() =>
    createInitialFactionDeployments()
  );
  const [scoutedEnemyLanes, setScoutedEnemyLanes] = useState<ReadonlySet<LaneId>>(() => new Set());
  const [selectedBuffCityId, setSelectedBuffCityId] = useState<string | null>(null);
  // Phase C: 72시간 3일천하 타임라인 · 구단/용병 역할 · 관료 보급/공병 · 핵심성 공성 & 기부 원장
  const [season3DayWarTab, setSeason3DayWarTab] = useState<Season3DayWarTab | null>(null);
  const [season3DayWarpHours, setSeason3DayWarpHours] = useState<number | null>(null);
  const [officerLogistics, setOfficerLogistics] = useState<OfficerLogisticsStatus>({
    supplyActive: true,
    engineersDeployed: true,
    scoutIntelFresh: false,
    buffCityMaintained: true,
  });
  const [clubRoster] = useState<ReadonlyArray<ClubRoleMember>>(() =>
    createInitialClubRoster(initialSnapshot.myPlayer?.nickname ?? "주군")
  );
  const [coreSiegeState, setCoreSiegeState] = useState<CoreCitySiegeState>(() =>
    createInitialCoreSiegeState()
  );
  const [donationLedger, setDonationLedger] = useState<ReadonlyArray<DonationPledgeRecord>>(() =>
    createInitialDonationLedger()
  );
  const [lastSeasonReward, setLastSeasonReward] = useState<PersonalSeasonReward | null>(null);
  const blueActiveAttackBuffPct = useMemo(
    () => summarizeActiveFactionBuffs(buffCityStates, "BLUE").attackBonusPct,
    [buffCityStates]
  );
  const [worldAtlasOpen, setWorldAtlasOpen] = useState<boolean>(false);
  const [multiplayerRoomOpen, setMultiplayerRoomOpen] = useState<boolean>(false);
  const [awaySummary, setAwaySummary] = useState<AwayReconnectSummary | null>(null);
  const [resetConfirmOpen, setResetConfirmOpen] = useState<boolean>(false);
  const [milestoneResetNonce, setMilestoneResetNonce] = useState<number>(0);
  const [mapZoomTier, setMapZoomTier] = useState<MapZoomTier>("DEFAULT");
  const [currentZoomPct, setCurrentZoomPct] = useState<number>(100);
  const [atHomeCastleView, setAtHomeCastleView] = useState<boolean>(false);
  const [recentPmpHook, setRecentPmpHook] = useState<PmpHookAuditRecord | null>(null);
  const recordPmpHookSource = useCallback((code: PmpHookCode, sourceDetail: string) => {
    setRecentPmpHook(createPmpHookAuditRecord(code, sourceDetail));
  }, []);
  const [seasonPreviewElapsedSec, setSeasonPreviewElapsedSec] = useState<number | null>(null);
  const [isNextSeasonPreRegistered, setIsNextSeasonPreRegistered] = useState<boolean>(() =>
    !isGuestPreview ? Boolean(initialSnapshot.myPlayer?.nextSeasonPreregistered) : false
  );
  const loopTimerRef = useRef<number | null>(null);
  const ambientNowMs = useSharedNowMs(3500);

  useEffect(() => {
    return () => {
      for (const id of actionTimersRef.current) window.clearTimeout(id);
      actionTimersRef.current = [];
      if (loopTimerRef.current !== null) window.clearTimeout(loopTimerRef.current);
    };
  }, []);

  const myPlayerIdForScope = snapshot.myPlayer?.id ?? null;
  const loungeStorageKey = buildScopedStorageKey({
    baseKey: "posmul_slg_lounge_selection_v1",
    isGuestPreview,
    playerId: myPlayerIdForScope,
  });
  const preRegStorageKey = buildScopedStorageKey({
    baseKey: "posmul_slg_next_season_prereg_v1",
    isGuestPreview,
    playerId: myPlayerIdForScope,
  });

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem("posmul_slg_enemy_garrison_stacks_v1");
      if (raw) setEnemyStacksByKey(JSON.parse(raw) as Record<string, TileGarrisonStack>);
      // #4: 로그인 실시즌은 DB 컬럼(loungeFaction/loungeRole/nextSeasonPreregistered)만 사용, 로컬 스토리지 의존 제거!
      if (isGuestPreview) {
        const rawLounge = window.localStorage.getItem(loungeStorageKey);
        if (rawLounge) setLoungeSelection(JSON.parse(rawLounge) as SeasonLoungeSelection);
        const rawPreReg = window.localStorage.getItem(preRegStorageKey);
        if (rawPreReg === "1") setIsNextSeasonPreRegistered(true);
      }
    } catch {
      // 무시
    }
  }, [isGuestPreview, loungeStorageKey, preRegStorageKey]);

  // #17: 재접속 시 부재 중 일어난 행군 도착·전투·대열 진행 요약 배너 산출 & 마지막 확인 시각 기록
  useEffect(() => {
    if (typeof window === "undefined") return;
    const seenKey = buildScopedStorageKey({
      baseKey: "posmul_slg_last_seen_ms_v1",
      isGuestPreview,
      playerId: snapshot.myPlayer?.id ?? null,
    });
    try {
      const prevRaw = window.localStorage.getItem(seenKey);
      const prevMs = prevRaw ? Number(prevRaw) : null;
      if (prevMs && Number.isFinite(prevMs) && Date.now() - prevMs >= 15_000) {
        const summary = computeAwayReconnectSummary({
          reports: snapshot.myBattleReports,
          serverCommandQueues: isGuestPreview
            ? undefined
            : snapshot.serverCommandQueues,
          lastSeenMs: prevMs,
        });
        if (summary) setAwaySummary(summary);
      }
      window.localStorage.setItem(seenKey, String(Date.now()));
    } catch {
      // 무시
    }
    return subscribeSharedClock(() => {
      try {
        window.localStorage.setItem(seenKey, String(Date.now()));
      } catch {
        // 무시
      }
    }, 10_000);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isGuestPreview, snapshot.myPlayer?.id]);

  // #4 · #6: 로그인 상태에서 서버 스냅샷이 갱신될 때 DB 라운지·사전등록 상태를 동기화
  useEffect(() => {
    if (isGuestPreview) return;
    const mp = snapshot.myPlayer;
    if (!mp) return;
    if (mp.loungeFaction && mp.loungeRole) {
      setLoungeSelection({
        factionId: mp.loungeFaction,
        roleId: mp.loungeRole,
        starterGeneralCode: mp.starterGeneralCode ?? STARTER_GENERAL_CHOICES[0]!.code,
        selectedAtIso: mp.lastSyncedAt,
      });
    }
    if (typeof mp.nextSeasonPreregistered === "boolean") {
      setIsNextSeasonPreRegistered(mp.nextSeasonPreregistered);
    }
  }, [
    isGuestPreview,
    snapshot.myPlayer?.loungeFaction,
    snapshot.myPlayer?.loungeRole,
    snapshot.myPlayer?.starterGeneralCode,
    snapshot.myPlayer?.nextSeasonPreregistered,
    snapshot.myPlayer?.lastSyncedAt,
  ]);

  const persistStacks = useCallback((next: Record<string, TileGarrisonStack>) => {
    setEnemyStacksByKey(next);
    try {
      window.localStorage.setItem("posmul_slg_enemy_garrison_stacks_v1", JSON.stringify(next));
    } catch {
      // 무시
    }
  }, []);
  const [isStrategicZoom, setIsStrategicZoom] = useState<boolean>(false);
  const [highlightedTileKeys] = useState<Set<string>>(() => new Set());
  const [viewportBounds, setViewportBounds] = useState<ViewportTileBounds | null>(null);
  const [isPending, startTransition] = useTransition();
  // 출진 전용 독립 진행 상태 (타 서버 액션의 useTransition isPending에 의한 '출진 처리 중...' 잠금 원천 차단)
  const [isDispatchingMarch, setIsDispatchingMarch] = useState(false);

  const cycleAtmosphere = () => {
    setAtmosphere((prev) => (prev === "DAY" ? "DUSK" : prev === "DUSK" ? "NIGHT" : "DAY"));
  };
  const triggerZoomDelta = (delta: number) => {
    setZoomCommand({ delta, nonce: Date.now() });
  };
  const toggleStrategicZoom = () => {
    setZoomCommand({ toggleStrategic: true, nonce: Date.now() });
  };

  const showToast = useCallback(
    (type: "ok" | "err", text: string) => {
      const normalized =
        isGuestPreview && type === "err" && text.includes("로그인이 필요합니다")
          ? "해당 서버 기능은 로그인 후 이용할 수 있습니다. 게스트 플레이에서는 전투·편성·막사·도로·공성을 로컬에서 플레이하세요."
          : text;
      setToast({ type, text: normalized });
      window.setTimeout(() => setToast((cur) => (cur?.text === normalized ? null : cur)), 3800);
    },
    [isGuestPreview]
  );

  // P3.6 + Sprint 32: 내성 자원지 오버레이를 먼저 적용한 뒤 loopResourceDelta(직업 시전·성지 공건 등 소모)와 동맹 창고 상한을 반영해 상단 자원바 즉시 차감 보장
  const season1Snapshot = useMemo<WorldSnapshotDto>(() => {
    const base: WorldSnapshotDto = {
      ...snapshot,
      season: {
        ...snapshot.season,
        speedMultiplier: isGuestPreview ? Math.max(1, snapshot.season.speedMultiplier ?? 1) : 1,
      },
      allGenerals: [...filterSeason1ThreeKingdomsGenerals(snapshot.allGenerals)],
      myGenerals: snapshot.myGenerals.filter((pg) =>
        filterSeason1ThreeKingdomsGenerals([pg.general]).length > 0
      ),
    };
    const overlaid = applyInnerLandOverlayToSnapshot(base, innerLandLevels, innerLandTypes, innerLandLedger);
    const cityBuffs = computeAllianceCityBuildingBuffs(builtCityBuildings);
    if (!overlaid.myPlayer) return overlaid;
    const effectiveCap = overlaid.myPlayer.storageCap + cityBuffs.storageCapBonus;
    const hasDelta =
      !isGuestPreview &&
      (loopResourceDelta.food !== 0 ||
        loopResourceDelta.wood !== 0 ||
        loopResourceDelta.iron !== 0 ||
        loopResourceDelta.stone !== 0);
    if (!hasDelta && cityBuffs.storageCapBonus === 0) return overlaid;
    const baseFood = Math.min(overlaid.myPlayer.storageCap, overlaid.myPlayer.resources.food);
    const baseWood = Math.min(overlaid.myPlayer.storageCap, overlaid.myPlayer.resources.wood);
    const baseIron = Math.min(overlaid.myPlayer.storageCap, overlaid.myPlayer.resources.iron);
    const baseStone = Math.min(overlaid.myPlayer.storageCap, overlaid.myPlayer.resources.stone);
    return {
      ...overlaid,
      myPlayer: {
        ...overlaid.myPlayer,
        storageCap: effectiveCap,
        resources: {
          ...overlaid.myPlayer.resources,
          food: Math.max(0, Math.min(effectiveCap, Math.round(baseFood + (hasDelta ? loopResourceDelta.food : 0)))),
          wood: Math.max(0, Math.min(effectiveCap, Math.round(baseWood + (hasDelta ? loopResourceDelta.wood : 0)))),
          iron: Math.max(0, Math.min(effectiveCap, Math.round(baseIron + (hasDelta ? loopResourceDelta.iron : 0)))),
          stone: Math.max(0, Math.min(effectiveCap, Math.round(baseStone + (hasDelta ? loopResourceDelta.stone : 0)))),
        },
      },
    };
  }, [snapshot, isGuestPreview, loopResourceDelta, builtCityBuildings, innerLandLevels, innerLandTypes, innerLandLedger]);

  // P3.6: 실제 세션 내성 6종 건물 건설 카운트다운 타이머 (즉시 완료 일색 해소 · 새로고침 유지)
  const liveCastleUpgStorageKey = useMemo(
    () => `posmul_slg_live_castle_upg_v1_${snapshot.season.id}_${snapshot.myPlayer?.id ?? "guest"}`,
    [snapshot.season.id, snapshot.myPlayer?.id]
  );
  const [liveCastleUpgrade, setLiveCastleUpgrade] = useState<ActiveCastleUpgrade | null>(null);
  const liveCastleUpgradeCompletingRef = useRef<boolean>(false);

  useEffect(() => {
    if (isGuestPreview || !snapshot.myPlayer?.id) return;
    try {
      const raw = window.localStorage.getItem(liveCastleUpgStorageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw) as ActiveCastleUpgrade | null;
      if (parsed && typeof parsed.buildingKey === "string" && typeof parsed.endsAtMs === "number") {
        setLiveCastleUpgrade(parsed);
      }
    } catch {
      // ignore
    }
  }, [isGuestPreview, liveCastleUpgStorageKey, snapshot.myPlayer?.id]);

  const persistLiveCastleUpgrade = useCallback(
    (next: ActiveCastleUpgrade | null) => {
      setLiveCastleUpgrade(next);
      try {
        if (next) window.localStorage.setItem(liveCastleUpgStorageKey, JSON.stringify(next));
        else window.localStorage.removeItem(liveCastleUpgStorageKey);
      } catch {
        // ignore
      }
    },
    [liveCastleUpgStorageKey]
  );

  // 건설 카운트다운 만료 시 자동 완공 처리
  useEffect(() => {
    if (isGuestPreview || !liveCastleUpgrade) return;
    return subscribeSharedClock(() => {
      if (liveCastleUpgradeCompletingRef.current) return;
      if (Date.now() < liveCastleUpgrade.endsAtMs) return;
      const spec = CASTLE_SIX_BUILDINGS.find((b) => b.key === liveCastleUpgrade.buildingKey);
      if (!spec) {
        persistLiveCastleUpgrade(null);
        return;
      }
      liveCastleUpgradeCompletingRef.current = true;
      persistLiveCastleUpgrade(null);
      void (async () => {
        try {
          const res = await upgradeBuildingAction({ buildingKey: spec.dbBuildingKey });
          if (res.ok) {
            const fresh = await getWorldSnapshotAction();
            if (fresh.ok) {
              const overlay = threeLaneLocalOverlayRef.current;
              setSnapshot(
                mergePersistedOverlayIntoSnapshot(fresh.data, {
                  tilesByKey: overlay.tilesByKey,
                  squadTroopsById: overlay.squadTroopsById,
                  generalProgressById: overlay.generalProgressById,
                  citiesById: overlay.citiesById,
                  battleReports: overlay.battleReports,
                  loopBuiltRoadCount: loopBuiltRoadCountRef.current,
                  updatedAt: Date.now(),
                })
              );
            }
            soundEngine.playFanfare(false);
            showToast("ok", `🏯 ${spec.name} Lv.${liveCastleUpgrade.targetLevel} 완공되었습니다!`);
          } else {
            showToast("err", res.error);
          }
        } finally {
          liveCastleUpgradeCompletingRef.current = false;
        }
      })();
    }, 1000);
  }, [isGuestPreview, liveCastleUpgrade, persistLiveCastleUpgrade, showToast]);

  const persistInnerLandState = useCallback(
    (params: {
      readonly levels: CastleInnerLandLevels;
      readonly types: CastleInnerLandTypes;
      readonly tuntianUsed: number;
      readonly ledger: InnerLandOverlayLedger;
      readonly nextSnapshot?: WorldSnapshotDto;
      readonly touchedGeneralIds?: ReadonlyArray<string>;
      readonly touchedSquadId?: string | null;
    }) => {
      const todayKey = new Date().toISOString().slice(0, 10);
      try {
        window.localStorage.setItem(
          innerLandStorageKey,
          JSON.stringify({
            levels: params.levels,
            types: params.types,
            tuntianUsed: params.tuntianUsed,
            tuntianDayKey: todayKey,
            ledger: params.ledger,
          })
        );
      } catch {
        // ignore storage errors
      }
      if (isGuestPreview || !isAuth || !params.nextSnapshot?.myPlayer) return;
      const nextPlayer = params.nextSnapshot.myPlayer;
      const generalUpdates = (params.touchedGeneralIds ?? [])
        .map((pgId) => params.nextSnapshot?.myGenerals.find((g) => g.id === pgId))
        .filter((g): g is NonNullable<typeof g> => Boolean(g))
        .map((g) => ({ pgId: g.id, level: g.level, exp: g.exp, stamina: g.stamina }));
      const touchedSquad = params.touchedSquadId
        ? params.nextSnapshot.mySquads.find((s) => s.id === params.touchedSquadId) ?? null
        : null;
      innerLandSyncInFlightRef.current = true;
      void syncInnerCastleLandAction({
        levels: { ...params.levels },
        types: { ...params.types },
        tuntianUsed: params.tuntianUsed,
        tuntianDayKey: todayKey,
        resources: {
          food: Math.floor(nextPlayer.resources.food),
          wood: Math.floor(nextPlayer.resources.wood),
          stone: Math.floor(nextPlayer.resources.stone),
          iron: Math.floor(nextPlayer.resources.iron),
          gold: Math.floor(nextPlayer.resources.gold),
        },
        hourlyRates: {
          food: Math.floor(nextPlayer.hourlyRates.food),
          wood: Math.floor(nextPlayer.hourlyRates.wood),
          stone: Math.floor(nextPlayer.hourlyRates.stone),
          iron: Math.floor(nextPlayer.hourlyRates.iron),
        },
        woundedTroops: Math.max(0, Math.floor(nextPlayer.woundedTroops ?? 0)),
        generalUpdates,
        squadUpdate: touchedSquad ? { squadId: touchedSquad.id, troopsCount: touchedSquad.troopsCount } : null,
      })
        .then((syncRes) => {
          if (syncRes.ok) {
            const clearedLedger: InnerLandOverlayLedger = {
              ...EMPTY_INNER_LAND_LEDGER,
              battleReports: params.ledger.battleReports,
            };
            const overlay = threeLaneLocalOverlayRef.current;
            const preserved = mergePersistedOverlayIntoSnapshot(syncRes.data, {
              tilesByKey: overlay.tilesByKey,
              squadTroopsById: overlay.squadTroopsById,
              generalProgressById: overlay.generalProgressById,
              citiesById: overlay.citiesById,
              battleReports: overlay.battleReports,
              loopBuiltRoadCount: loopBuiltRoadCountRef.current,
              updatedAt: Date.now(),
            });
            setSnapshot(preserved);
            setInnerLandLedger(clearedLedger);
            try {
              window.localStorage.setItem(
                innerLandStorageKey,
                JSON.stringify({
                  levels: params.levels,
                  types: params.types,
                  tuntianUsed: params.tuntianUsed,
                  tuntianDayKey: todayKey,
                  ledger: clearedLedger,
                })
              );
            } catch {
              // ignore
            }
          }
        })
        .finally(() => {
          innerLandSyncInFlightRef.current = false;
        });
    },
    [innerLandStorageKey, isAuth, isGuestPreview]
  );

  const handleBattleInnerLand = useCallback(
    (plotId: InnerLandPlotId, squadId: string) => {
      const res = resolveInnerCastleLandBattle({
        snapshot: season1Snapshot,
        innerLandLevels,
        innerLandTypes,
        plotId,
        squadId,
      });
      if (res.ok && res.innerLandLevels) {
        const nextExpBonus: Record<string, number> = { ...innerLandLedger.generalExpBonus };
        const nextStaminaSpent: Record<string, number> = { ...innerLandLedger.generalStaminaSpent };
        for (const g of res.generalGrowth ?? []) {
          nextExpBonus[g.pgId] = (nextExpBonus[g.pgId] ?? 0) + g.gainedExp;
          nextStaminaSpent[g.pgId] = (nextStaminaSpent[g.pgId] ?? 0) + (res.staminaCost ?? 0);
        }
        const nextLoss: Record<string, number> = { ...innerLandLedger.squadTroopLoss };
        if ((res.attackerLosses ?? 0) > 0) {
          nextLoss[squadId] = (nextLoss[squadId] ?? 0) + (res.attackerLosses ?? 0);
        }
        const nextLedger: InnerLandOverlayLedger = {
          resourceBonus: {
            food: innerLandLedger.resourceBonus.food + (res.resourceType === "FOOD" ? (res.instantLoot ?? 0) : 0),
            wood: innerLandLedger.resourceBonus.wood + (res.resourceType === "WOOD" ? (res.instantLoot ?? 0) : 0),
            stone: innerLandLedger.resourceBonus.stone + (res.resourceType === "STONE" ? (res.instantLoot ?? 0) : 0),
            iron: innerLandLedger.resourceBonus.iron + (res.resourceType === "IRON" ? (res.instantLoot ?? 0) : 0),
          },
          goldSpent: innerLandLedger.goldSpent,
          generalExpBonus: nextExpBonus,
          generalStaminaSpent: nextStaminaSpent,
          squadTroopLoss: nextLoss,
          woundedBonus: innerLandLedger.woundedBonus + (res.woundedRecovered ?? 0),
          battleReports: res.battleReport
            ? [res.battleReport, ...innerLandLedger.battleReports].slice(0, 15)
            : innerLandLedger.battleReports,
        };
        setInnerLandLevels(res.innerLandLevels);
        setInnerLandLedger(nextLedger);
        persistInnerLandState({
          levels: res.innerLandLevels,
          types: innerLandTypes,
          tuntianUsed: innerLandTuntianUsed,
          ledger: nextLedger,
          nextSnapshot: res.snapshot,
          touchedGeneralIds: (res.generalGrowth ?? []).map((g) => g.pgId),
          touchedSquadId: squadId,
        });
        soundEngine.playFanfare(res.outcome === "VICTORY");
        if (res.message) showToast(res.outcome === "VICTORY" ? "ok" : "err", res.message);
      } else if (res.error) {
        showToast("err", res.error);
      }
      return res;
    },
    [innerLandLedger, innerLandLevels, innerLandTuntianUsed, innerLandTypes, persistInnerLandState, season1Snapshot, showToast]
  );

  const handleExecuteInnerLandTuntian = useCallback(
    (plotId: InnerLandPlotId, squadId: string) => {
      const res = executeInnerCastleLandTuntian({
        snapshot: season1Snapshot,
        innerLandLevels,
        innerLandTypes,
        tuntianUsed: innerLandTuntianUsed,
        plotId,
        squadId,
      });
      if (res.ok && typeof res.tuntianUsed === "number") {
        const nextExpBonus: Record<string, number> = { ...innerLandLedger.generalExpBonus };
        for (const g of res.generalGrowth ?? []) {
          nextExpBonus[g.pgId] = (nextExpBonus[g.pgId] ?? 0) + g.gainedExp;
        }
        const nextLedger: InnerLandOverlayLedger = {
          ...innerLandLedger,
          resourceBonus: {
            food: innerLandLedger.resourceBonus.food + (res.resourceType === "FOOD" ? (res.gainedResource ?? 0) : 0),
            wood: innerLandLedger.resourceBonus.wood + (res.resourceType === "WOOD" ? (res.gainedResource ?? 0) : 0),
            stone: innerLandLedger.resourceBonus.stone + (res.resourceType === "STONE" ? (res.gainedResource ?? 0) : 0),
            iron: innerLandLedger.resourceBonus.iron + (res.resourceType === "IRON" ? (res.gainedResource ?? 0) : 0),
          },
          generalExpBonus: nextExpBonus,
        };
        setInnerLandTuntianUsed(res.tuntianUsed);
        setInnerLandLedger(nextLedger);
        persistInnerLandState({
          levels: innerLandLevels,
          types: innerLandTypes,
          tuntianUsed: res.tuntianUsed,
          ledger: nextLedger,
          nextSnapshot: res.snapshot,
          touchedGeneralIds: (res.generalGrowth ?? []).map((g) => g.pgId),
        });
        soundEngine.playFanfare(false);
        if (res.message) showToast("ok", res.message);
      } else if (res.error) {
        showToast("err", res.error);
      }
      return res;
    },
    [innerLandLedger, innerLandLevels, innerLandTuntianUsed, innerLandTypes, persistInnerLandState, season1Snapshot, showToast]
  );

  const handleConvertInnerLand = useCallback(
    (plotId: InnerLandPlotId, targetResourceType: InnerLandResourceType) => {
      const res = convertInnerCastleLandResource({
        snapshot: season1Snapshot,
        innerLandLevels,
        innerLandTypes,
        plotId,
        targetResourceType,
      });
      if (res.ok && res.innerLandTypes) {
        const nextLedger: InnerLandOverlayLedger = {
          ...innerLandLedger,
          goldSpent: innerLandLedger.goldSpent + (res.goldCost ?? 0),
        };
        setInnerLandTypes(res.innerLandTypes);
        setInnerLandLedger(nextLedger);
        persistInnerLandState({
          levels: innerLandLevels,
          types: res.innerLandTypes,
          tuntianUsed: innerLandTuntianUsed,
          ledger: nextLedger,
          nextSnapshot: res.snapshot,
        });
        soundEngine.playClick();
        if (res.message) showToast("ok", res.message);
      } else if (res.error) {
        showToast("err", res.error);
      }
      return res;
    },
    [innerLandLedger, innerLandLevels, innerLandTuntianUsed, innerLandTypes, persistInnerLandState, season1Snapshot, showToast]
  );

  // 120×120 3라인 확장 좌표에서 로그인/익명 세션이 실행한 로컬 행군·교전·점령 타일 보존 (서버 40×40 폴링 덮어쓰기 방지)
  const threeLaneLocalOverlayRef = useRef<{
    tilesByKey: Record<string, WorldSnapshotDto["tiles"][number]>;
    marches: WorldSnapshotDto["activeMarches"];
    marchingSquadIds: Set<string>;
    capturingSquadCoords: Record<string, { readonly q: number; readonly r: number }>;
    squadAutoReturnById: Record<string, boolean>;
    squadTroopsById: Record<string, number>;
    generalProgressById: Record<string, { readonly level: number; readonly exp: number }>;
    citiesById: Record<string, { readonly currentDurability: number; readonly garrisonPower: number; readonly ownerPlayerId?: string | null; readonly status?: WorldSnapshotDto["cities"][number]["status"]; readonly occupiedAt?: string | null }>;
    battleReports: WorldSnapshotDto["myBattleReports"];
  }>({ tilesByKey: {}, marches: [], marchingSquadIds: new Set(), capturingSquadCoords: {}, squadAutoReturnById: {}, squadTroopsById: {}, generalProgressById: {}, citiesById: {}, battleReports: [] });
  const overlayHydratedKeyRef = useRef<string | null>(null);
  const loopBuiltRoadCountRef = useRef<number>(loopBuiltRoadCount);
  loopBuiltRoadCountRef.current = loopBuiltRoadCount;

  const persistThreeLaneOverlay = useCallback(
    (seasonId: string, playerId: string | null | undefined, roadCountOverride?: number) => {
      if (isGuestPreview) return;
      const overlay = threeLaneLocalOverlayRef.current;
      saveThreeLaneOverlayState(seasonId, playerId, {
        tilesByKey: overlay.tilesByKey,
        squadTroopsById: overlay.squadTroopsById,
        generalProgressById: overlay.generalProgressById,
        citiesById: overlay.citiesById,
        battleReports: overlay.battleReports,
        loopBuiltRoadCount: roadCountOverride ?? loopBuiltRoadCountRef.current,
        updatedAt: Date.now(),
      });
    },
    [isGuestPreview]
  );

  // P3.5: 새로고침 시 120×120/256×256 점령 타일·도로·병력·무장 경험치·성채 공성·전보 로컬 오버레이 자동 복원
  useEffect(() => {
    if (isGuestPreview) return;
    const seasonId = snapshot.season.id;
    const playerId = snapshot.myPlayer?.id ?? null;
    if (!seasonId || !playerId) return;
    const hydrateKey = `${seasonId}:${playerId}`;
    if (overlayHydratedKeyRef.current === hydrateKey) return;
    overlayHydratedKeyRef.current = hydrateKey;
    const saved = loadThreeLaneOverlayState(seasonId, playerId);
    if (!saved) return;
    const overlay = threeLaneLocalOverlayRef.current;
    overlay.tilesByKey = { ...saved.tilesByKey, ...overlay.tilesByKey };
    overlay.squadTroopsById = { ...saved.squadTroopsById, ...overlay.squadTroopsById };
    overlay.generalProgressById = { ...(saved.generalProgressById ?? {}), ...overlay.generalProgressById };
    overlay.citiesById = { ...(saved.citiesById ?? {}), ...overlay.citiesById };
    if (saved.battleReports && saved.battleReports.length > 0) {
      const seen = new Set(overlay.battleReports.map((r) => r.id));
      overlay.battleReports = [
        ...overlay.battleReports,
        ...saved.battleReports.filter((r) => !seen.has(r.id)),
      ].slice(0, 60);
    }
    if (saved.loopBuiltRoadCount > 0) {
      setLoopBuiltRoadCount((prev) => Math.max(prev, saved.loopBuiltRoadCount));
    }
    if (
      Object.keys(saved.tilesByKey).length > 0 ||
      Object.keys(saved.squadTroopsById).length > 0 ||
      Object.keys(saved.generalProgressById ?? {}).length > 0 ||
      Object.keys(saved.citiesById ?? {}).length > 0 ||
      (saved.battleReports?.length ?? 0) > 0
    ) {
      setSnapshot((prev) => mergePersistedOverlayIntoSnapshot(prev, saved));
    }
  }, [isGuestPreview, snapshot.season.id, snapshot.myPlayer?.id]);

  // 도로 수 증가 시에도 즉시 영속화
  useEffect(() => {
    if (isGuestPreview || loopBuiltRoadCount <= 0) return;
    if (!snapshot.season.id || !snapshot.myPlayer?.id) return;
    persistThreeLaneOverlay(snapshot.season.id, snapshot.myPlayer.id, loopBuiltRoadCount);
  }, [isGuestPreview, loopBuiltRoadCount, persistThreeLaneOverlay, snapshot.season.id, snapshot.myPlayer?.id]);

  const [localCapturingTiles, setLocalCapturingTiles] = useState<Record<string, TileCaptureProgressEntity>>({});
  const localCapturingTilesRef = useRef(localCapturingTiles);
  localCapturingTilesRef.current = localCapturingTiles;
  const localAutoRoadChainsRef = useRef<
    Record<
      string,
      {
        remainingSteps: Array<{ readonly q: number; readonly r: number }>;
        finalAutoReturn: boolean;
        finalTarget: { readonly q: number; readonly r: number };
        totalSteps: number;
        completedSteps: number;
      }
    >
  >({});
  const [localFloatingTexts, setLocalFloatingTexts] = useState<
    ReadonlyArray<ReturnType<typeof guestTickCapturingTiles>["floatingTexts"][number]>
  >([]);
  const [professionId, setProfessionId] = useState<SlgProfessionId | null>(() => {
    if (typeof window === "undefined") return null;
    const saved = window.localStorage.getItem("slg-profession-v1");
    if (
      saved === "LOGISTICS" ||
      saved === "VANGUARD" ||
      saved === "STRATEGIST" ||
      saved === "ENGINEER" ||
      saved === "HEALER" ||
      saved === "RANGER"
    ) {
      return saved;
    }
    return null;
  });
  const [fieldSkillCooldowns, setFieldSkillCooldowns] = useState<Readonly<Record<string, number>>>({});
  const [stratagemCharges, setStratagemCharges] = useState<Record<PersonalStratagemId, number>>({
    SPY: 3,
    CHARGE: 2,
    RAPID_RECRUIT: 2,
    HARVEST: 2,
    REINFORCE: 2,
  });
  const [chargeBoostActive, setChargeBoostActive] = useState(false);
  const [tacticalStructures, setTacticalStructures] = useState<ReadonlyArray<TacticalStructureEntity>>(() =>
    buildSurroundingTacticalStructures(
      CHEONHA_MY_HOME_COORD.q,
      CHEONHA_MY_HOME_COORD.r,
      0,
      120
    )
  );
  const [selectedStructure, setSelectedStructure] = useState<TacticalStructureEntity | null>(null);
  const [serverHeatScore, setServerHeatScore] = useState<number>(24_500_000);
  const [soloAiAutoActive, setSoloAiAutoActive] = useState<boolean>(true);
  const [soloAiSpeed, setSoloAiSpeed] = useState<1 | 3 | 5>(1);
  const [dongZhuoLords, setDongZhuoLords] = useState<ReadonlyArray<DongZhuoAiLordState>>(() =>
    createLive30v30WorldLords(CHEONHA_INITIAL_FOCUS.q, CHEONHA_INITIAL_FOCUS.r, 120)
  );
  const [soloAiExpansionMarches, setSoloAiExpansionMarches] = useState<ReadonlyArray<DongZhuoExpansionMarch>>([]);
  const [soloEnemyTileKeys, setSoloEnemyTileKeys] = useState<
    Record<string, { readonly q: number; readonly r: number; readonly ownerId?: string; readonly garrisonPower?: number }>
  >(() => {
    const initialLords = createLive30v30WorldLords(CHEONHA_INITIAL_FOCUS.q, CHEONHA_INITIAL_FOCUS.r, 120);
    const initMap: Record<string, { readonly q: number; readonly r: number; readonly ownerId?: string; readonly garrisonPower?: number }> = {};
    for (const lord of initialLords) {
      for (const pt of lord.ownedTiles) {
        initMap[`${pt.q},${pt.r}`] = { q: pt.q, r: pt.r, ownerId: lord.id, garrisonPower: lord.troopsCount };
      }
    }
    return initMap;
  });
  const [soloAiRaids, setSoloAiRaids] = useState<ReadonlyArray<SoloAiRaidMarch>>([]);
  const [soloAiLogs, setSoloAiLogs] = useState<ReadonlyArray<SoloAiLogEntry>>([]);
  const [soloAiNowMs, setSoloAiNowMs] = useState<number>(() => Date.now());
  const [worldCameraCoord, setWorldCameraCoord] = useState<{ readonly q: number; readonly r: number }>(() => ({
    q: CHEONHA_INITIAL_FOCUS.q,
    r: CHEONHA_INITIAL_FOCUS.r,
  }));
  const soloRaidSeqRef = useRef<number>(0);
  const soloGrowthSeqRef = useRef<number>(0);
  const soloRecentRaidTargetsRef = useRef<string[]>([]);
  const soloAutoTickCountRef = useRef<number>(10);
  const soloAiRaidsRef = useRef(soloAiRaids);
  soloAiRaidsRef.current = soloAiRaids;
  const dongZhuoLordsRef = useRef(dongZhuoLords);
  dongZhuoLordsRef.current = dongZhuoLords;
  const soloAiExpansionMarchesRef = useRef(soloAiExpansionMarches);
  soloAiExpansionMarchesRef.current = soloAiExpansionMarches;

  const handleTacticalStructureAction = (structure: TacticalStructureEntity) => {
    if (structure.kind === "KEYPOINT" && structure.owner !== "MINE") {
      setTacticalStructures((prev) =>
        prev.map((st) => (st.id === structure.id ? { ...st, owner: "MINE" } : st))
      );
      setSnapshot((prev) => {
        if (!prev.myPlayer) return prev;
        return {
          ...prev,
          myPlayer: {
            ...prev.myPlayer,
            resources: {
              ...prev.myPlayer.resources,
              food: prev.myPlayer.resources.food + structure.rewardAmount,
              wood: prev.myPlayer.resources.wood + structure.rewardAmount,
              iron: prev.myPlayer.resources.iron + structure.rewardAmount,
              stone: prev.myPlayer.resources.stone + structure.rewardAmount,
            },
          },
        };
      });
      setServerHeatScore((prev) => prev + 1_500_000);
      setSelectedStructure(null);
      soundEngine.playFanfare(false);
      showToast(
        "ok",
        `🏯 ${structure.name} 점령 완료! 보급권 6칸(+15% 사기) 확장 · 4자원 +${structure.rewardAmount.toLocaleString()} · 서버 열기 +150만`
      );
      return;
    }
    if (structure.kind === "ARROW_TOWER" || structure.kind === "CHEVAUX") {
      setTacticalStructures((prev) => prev.filter((st) => st.id !== structure.id));
      setSnapshot((prev) => {
        if (!prev.myPlayer) return prev;
        return {
          ...prev,
          myPlayer: {
            ...prev.myPlayer,
            resources: {
              ...prev.myPlayer.resources,
              wood: prev.myPlayer.resources.wood + structure.rewardAmount,
              iron: prev.myPlayer.resources.iron + structure.rewardAmount,
              stone: prev.myPlayer.resources.stone + structure.rewardAmount,
            },
          },
        };
      });
      setServerHeatScore((prev) => prev + 1_000_000);
      setSelectedStructure(null);
      soundEngine.playWarDrum();
      showToast(
        "ok",
        `💥 ${structure.name} 철거 완료! 전리품 목재·철광·석재 +${structure.rewardAmount.toLocaleString()} · 서버 열기 +100만`
      );
    }
  };

  const handleExpandSoloEnemyTerritory = useCallback(
    (count = 6) => {
      const nowMs = Date.now();
      const homeQ = relocationState.homeCoord.q;
      const homeR = relocationState.homeCoord.r;
      const playerOwnedKeys = new Set<string>(
        snapshot.tiles
          .filter((t) => t.ownerPlayerId && t.ownerPlayerId === snapshot.myPlayer?.id)
          .map((t) => `${t.q},${t.r}`)
      );
      const marches = dispatchDongZhuoExpansionMarches({
        lords: dongZhuoLordsRef.current,
        homeQ,
        homeR,
        playerOwnedKeys,
        activeExpansionMarches: soloAiExpansionMarchesRef.current,
        lordsToDispatchCount: count,
        tickSeq: soloGrowthSeqRef.current++,
        nowMs,
        speedMultiplier: soloAiSpeed,
        mapSize: 120,
      });
      if (marches.length === 0) {
        showToast("ok", "현재 30v30 AI 전 군단이 행군 중이거나 인접 빈 땅이 없습니다.");
        return;
      }
      setSoloAiNowMs(nowMs);
      setSoloAiExpansionMarches((prev) => [...prev, ...marches]);
      const blueMarches = marches.filter((m) => m.side === "BLUE");
      const redMarches = marches.filter((m) => m.side !== "BLUE");
      const dispatchLogs: SoloAiLogEntry[] = [];
      if (blueMarches.length > 0) {
        const b0 = blueMarches[0]!;
        const bNames = blueMarches.slice(0, 3).map((m) => m.commanderName).join(" · ");
        const bSec = Math.max(1, Math.ceil((b0.arrivesAtMs - nowMs) / 1000));
        dispatchLogs.push({
          id: `exp-blue-${nowMs}-${b0.id}`,
          text: `🛡️ [연합군${b0.classRole ? `·${b0.classRole}` : ""}] ${bNames} (${blueMarches.length}군단 출진 · ${bSec}초)`,
          q: b0.targetQ,
          r: b0.targetR,
        });
      }
      if (redMarches.length > 0) {
        const r0 = redMarches[0]!;
        const rNames = redMarches.slice(0, 3).map((m) => m.commanderName).join(" · ");
        const rSec = Math.max(1, Math.ceil((r0.arrivesAtMs - nowMs) / 1000));
        dispatchLogs.push({
          id: `exp-red-${nowMs}-${r0.id}`,
          text: `⚔️ [동탁군${r0.classRole ? `·${r0.classRole}` : ""}] ${rNames} (${redMarches.length}군단 출진 · ${rSec}초)`,
          q: r0.targetQ,
          r: r0.targetR,
        });
      }
      setSoloAiLogs((prev) => [...dispatchLogs, ...prev].slice(0, 14));
    },
    [showToast, relocationState.homeCoord.q, relocationState.homeCoord.r, snapshot.myPlayer?.id, snapshot.tiles, soloAiSpeed]
  );

  const handleTriggerSoloAiRaid = useCallback(
    (requireBorderProximity = false): boolean => {
      const nowMs = Date.now();
      const homeQ = relocationState.homeCoord.q;
      const homeR = relocationState.homeCoord.r;
      const ownedKeypoints = tacticalStructures
        .filter((st) => st.owner === "MINE")
        .map((st) => ({ id: st.id, name: st.name, q: st.q, r: st.r }));
      const ownedTiles = snapshot.tiles
        .filter((t) => t.ownerPlayerId && t.ownerPlayerId === snapshot.myPlayer?.id && (t.q !== homeQ || t.r !== homeR))
        .map((t) => ({ q: t.q, r: t.r, label: `Lv.${t.resourceLevel ?? 1} 내 영토` }));
      const enemyCoords = Object.values(soloEnemyTileKeys);
      const activeTargetKeys = new Set<string>(soloAiRaidsRef.current.map((r) => `${r.targetQ},${r.targetR}`));
      const raidSeq = soloRaidSeqRef.current++;
      const { target, origin: fallbackOrigin } = pickNextAiRaidTargetAndOrigin({
        homeQ,
        homeR,
        ownedKeypoints,
        ownedTiles,
        enemyCoords,
        activeTargetKeys,
        recentTargetKeys: soloRecentRaidTargetsRef.current,
        raidSeq,
        mapSize: 120,
      });

      const borderClash = pickBorderClashFromDongZhuoLords({
        lords: dongZhuoLordsRef.current,
        targetQ: target.q,
        targetR: target.r,
        requireBorderProximity,
        maxBorderDistance: 5,
        fallbackSeq: raidSeq,
      });
      if (requireBorderProximity && !borderClash) {
        return false;
      }

      soloRecentRaidTargetsRef.current = [
        `${target.q},${target.r}`,
        ...soloRecentRaidTargetsRef.current.filter((k) => k !== `${target.q},${target.r}`),
      ].slice(0, 4);

      const origin = borderClash ? borderClash.origin : fallbackOrigin;
      const raid = createAiRaidMarch({
        rivalIndex: raidSeq,
        lord: borderClash?.lord,
        originQ: origin.q,
        originR: origin.r,
        targetQ: target.q,
        targetR: target.r,
        targetLabel: target.label,
        targetStructureId: target.structureId,
        nowMs,
        speedMultiplier: soloAiSpeed,
      });
      setSoloAiNowMs(nowMs);
      setSoloAiRaids((prev) => [...prev, raid]);
      setSoloAiLogs((prev) => [
        {
          id: `raid-log-${raid.id}`,
          text: `⚔️ ${raid.commanderName} → ${target.label} 국지 침공`,
          q: target.q,
          r: target.r,
        },
        ...prev,
      ].slice(0, 12));
      showToast(
        "ok",
        `⚔️ 경보! ${raid.factionName} ${raid.commanderName} 부대(${raid.troopsCount.toLocaleString()}명)가 ${target.label}(${target.q},${target.r})로 침공 중입니다!`
      );
      return true;
    },
    [showToast, relocationState.homeCoord.q, relocationState.homeCoord.r, snapshot.myPlayer?.id, snapshot.tiles, soloAiSpeed, soloEnemyTileKeys, tacticalStructures]
  );

  const resolveSingleSoloRaid = useCallback(
    (raid: SoloAiRaidMarch, isInterceptAmbush: boolean) => {
      const nowMs = Date.now();
      const primarySquad = snapshot.mySquads[0];
      const defenderTroops = primarySquad?.troopsCount ?? 2600;
      const defenderTroopType = primarySquad?.troopType ?? "SPEAR";
      const maxGeneralLevel = snapshot.myGenerals.reduce((mx, g) => Math.max(mx, g.level ?? 1), 1);
      const commanderLevelBonusPct = Math.min(25, Math.max(0, (maxGeneralLevel - 1) * 3));
      const outcome = resolveAiRaidBattle({
        defenderTroops,
        defenderTroopType,
        attackerTroops: raid.troopsCount,
        attackerTroopType: raid.troopType,
        inSupplyRange: true,
        isKeypoint: Boolean(raid.targetStructureId),
        isInterceptAmbush,
        commanderLevelBonusPct,
      });
      const battleReport = buildSoloRaidBattleReport({
        raid,
        outcome,
        myPlayerId: snapshot.myPlayer?.id ?? "local-player",
        myPlayerName: snapshot.myPlayer?.nickname ?? "주공",
        defenderSquadName: primarySquad?.name ?? "주력 수비군",
        defenderTroopsBefore: defenderTroops,
        defenderTroopType,
        isInterceptAmbush,
        nowMs,
      });
      threeLaneLocalOverlayRef.current = {
        ...threeLaneLocalOverlayRef.current,
        battleReports: [
          battleReport,
          ...threeLaneLocalOverlayRef.current.battleReports.filter((r) => r.id !== battleReport.id),
        ].slice(0, 40),
      };
      setSoloAiRaids((prev) => prev.filter((r) => r.id !== raid.id));
      setServerHeatScore((prev) => prev + outcome.heatGain);
      setSnapshot((prev) => ({
        ...prev,
        myBattleReports: [
          battleReport,
          ...prev.myBattleReports.filter((r) => r.id !== battleReport.id),
        ].slice(0, 40),
        mySquads: primarySquad
          ? prev.mySquads.map((sq, idx) =>
              idx === 0 ? { ...sq, troopsCount: Math.max(400, sq.troopsCount - outcome.defenderLoss) } : sq
            )
          : prev.mySquads,
      }));
      if (!outcome.defenderWon) {
        if (raid.targetStructureId) {
          setTacticalStructures((prev) =>
            prev.map((st) => (st.id === raid.targetStructureId ? { ...st, owner: "ENEMY" } : st))
          );
        } else {
          setSoloEnemyTileKeys((prev) => ({
            ...prev,
            [`${raid.targetQ},${raid.targetR}`]: { q: raid.targetQ, r: raid.targetR },
          }));
        }
      }
      setLiveClashBursts((curr) => [
        ...curr.filter((b) => b.endMs > nowMs),
        {
          id: `solo-clash-${nowMs}-${raid.id}`,
          q: raid.targetQ,
          r: raid.targetR,
          startMs: nowMs,
          endMs: nowMs + 2800,
          damageText: `-${outcome.attackerLoss.toLocaleString()}`,
          streakText: outcome.defenderWon ? "🛡️ 방어 대승!" : "🔥 전선 피습!",
          isMusou: outcome.defenderWon,
        },
      ]);
      setLocalFloatingTexts((curr) => [
        ...curr.filter((ft) => ft.endMs > nowMs),
        {
          id: `solo-battle-${nowMs}-${raid.id}`,
          q: raid.targetQ,
          r: raid.targetR,
          text: outcome.defenderWon
            ? `🛡️ ${raid.commanderName} 격퇴! (${outcome.counterNote})`
            : `🔥 ${raid.targetLabel} 피습!`,
          color: outcome.defenderWon ? "#6ee7b7" : "#fda4af",
          startMs: nowMs,
          endMs: nowMs + 3000,
        },
      ]);
      const logLine = `${outcome.defenderWon ? "🛡️" : "🔥"} (${raid.targetQ},${raid.targetR}) ${raid.commanderName}전: ${outcome.summary}`;
      setSoloAiLogs((prev) => [
        {
          id: `battle-${nowMs}-${raid.id}`,
          text: `${outcome.defenderWon ? "🛡️" : "🔥"} ${raid.commanderName}전 ${outcome.defenderWon ? "격퇴" : "피습"}`,
          q: raid.targetQ,
          r: raid.targetR,
        },
        ...prev,
      ].slice(0, 12));
      if (outcome.defenderWon) {
        soundEngine.playFanfare(false);
        showToast("ok", logLine);
      } else {
        soundEngine.playWarDrum();
        showToast("err", logLine);
      }
    },
    [showToast, snapshot.myPlayer?.id, snapshot.myPlayer?.nickname, snapshot.mySquads]
  );

  const resolveSingleSoloRaidRef = useRef(resolveSingleSoloRaid);
  resolveSingleSoloRaidRef.current = resolveSingleSoloRaid;
  const handleExpandSoloEnemyTerritoryRef = useRef(handleExpandSoloEnemyTerritory);
  handleExpandSoloEnemyTerritoryRef.current = handleExpandSoloEnemyTerritory;
  const handleTriggerSoloAiRaidRef = useRef(handleTriggerSoloAiRaid);
  handleTriggerSoloAiRaidRef.current = handleTriggerSoloAiRaid;

  useEffect(() => {
    if (!soloAiAutoActive && soloAiRaids.length === 0 && soloAiExpansionMarches.length === 0) return;
    const timer = window.setInterval(() => {
      const now = Date.now();
      setSoloAiNowMs(now);

      // 1) 동탁 진영 중립 영토 점령 행군 도착 처리 (실제 행군 완료 후 점령 + 성장)
      const arrivedExpansions = soloAiExpansionMarchesRef.current.filter((m) => now >= m.arrivesAtMs);
      if (arrivedExpansions.length > 0) {
        const arrivedIds = new Set(arrivedExpansions.map((m) => m.id));
        setSoloAiExpansionMarches((prev) => prev.filter((m) => !arrivedIds.has(m.id)));
        let nextLords = dongZhuoLordsRef.current;
        const newTileEntries: Record<string, { readonly q: number; readonly r: number; readonly ownerId?: string; readonly garrisonPower?: number }> = {};
        const newFloaters: Array<{ readonly id: string; readonly q: number; readonly r: number; readonly text: string; readonly color: string; readonly startMs: number; readonly endMs: number }> = [];
        const newLogs: SoloAiLogEntry[] = [];
        for (const march of arrivedExpansions) {
          const completed = completeDongZhuoExpansionMarch({ lords: nextLords, march });
          nextLords = completed.nextLords;
          if (completed.event) {
            const ev = completed.event;
            newTileEntries[`${ev.q},${ev.r}`] = {
              q: ev.q,
              r: ev.r,
              ownerId: ev.lordId,
              garrisonPower: ev.newTroops,
            };
            const isBlueSide = march.side === "BLUE";
            const sideLabel = isBlueSide ? "연합군" : "동탁군";
            newFloaters.push({
              id: `dong-grow-${now}-${ev.lordId}-${ev.q}-${ev.r}`,
              q: ev.q,
              r: ev.r,
              text: ev.leveledUp
                ? `${isBlueSide ? "🛡️" : "🔥"} ${sideLabel} ${ev.commanderName} Lv.${ev.newLevel} 성장!`
                : `${isBlueSide ? "🛡️" : "🚩"} ${sideLabel} ${ev.commanderName} 점령 (+200병)`,
              color: isBlueSide ? "#38bdf8" : ev.leveledUp ? "#fde047" : "#fb923c",
              startMs: now,
              endMs: now + 2600,
            });
            newLogs.push({
              id: `dong-log-${now}-${ev.lordId}-${ev.q}-${ev.r}`,
              text: `${isBlueSide ? "🛡️ [연합군]" : "🚩 [동탁군]"} ${ev.commanderName} Lv.${ev.newLevel} 점령 · 영토 ${ev.tileCount}칸`,
              q: ev.q,
              r: ev.r,
            });
          }
        }
        dongZhuoLordsRef.current = nextLords;
        setDongZhuoLords(nextLords);
        setSoloEnemyTileKeys((prev) => ({ ...prev, ...newTileEntries }));
        setServerHeatScore((prev) => prev + arrivedExpansions.length * 150_000);
        if (newFloaters.length > 0) {
          setLocalFloatingTexts((curr) => [...curr.filter((ft) => ft.endMs > now), ...newFloaters]);
        }
        if (newLogs.length > 0) {
          setSoloAiLogs((prev) => [...newLogs, ...prev].slice(0, 12));
        }
      }

      // 2) 적군 국지 침공 도착 처리
      for (const raid of soloAiRaidsRef.current) {
        if (now >= raid.arrivesAtMs) {
          resolveSingleSoloRaidRef.current(raid, false);
        }
      }

      // 3) 자율 성장 루프: 5사이클 중 4사이클은 동탁군 6군단 중립지 확장·성장 행군, 5번째에만 가끔 국지 침공
      if (soloAiAutoActive) {
        soloAutoTickCountRef.current += 1;
        const intervalSec = Math.max(4, Math.round(14 / soloAiSpeed));
        if (soloAutoTickCountRef.current % intervalSec === 0) {
          const cycle = Math.floor(soloAutoTickCountRef.current / intervalSec);
          if (cycle % 5 === 0 && soloAiRaidsRef.current.length < 1) {
            const launched = handleTriggerSoloAiRaidRef.current(true);
            if (!launched) {
              handleExpandSoloEnemyTerritoryRef.current(2);
            }
          } else {
            handleExpandSoloEnemyTerritoryRef.current(2);
          }
        }
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [soloAiAutoActive, soloAiRaids.length, soloAiExpansionMarches.length, soloAiSpeed]);

  // 플레이어가 동탁군 영토를 직접 공격·점령(탈환)하면 적군 영토와 군주 병력에서 즉시 차감
  useEffect(() => {
    const myId = snapshot.myPlayer?.id;
    if (!myId) return;
    const capturedKeys = new Set<string>();
    for (const t of snapshot.tiles) {
      if (t.ownerPlayerId === myId) {
        const key = `${t.q},${t.r}`;
        if (soloEnemyTileKeys[key]) {
          capturedKeys.add(key);
        }
      }
    }
    if (capturedKeys.size === 0) return;
    const now = Date.now();
    const { nextLords, reclaimedEvents } = reclaimDongZhuoTiles({
      lords: dongZhuoLordsRef.current,
      capturedKeys,
    });
    dongZhuoLordsRef.current = nextLords;
    setDongZhuoLords(nextLords);
    setSoloEnemyTileKeys((prev) => {
      const next = { ...prev };
      for (const k of capturedKeys) delete next[k];
      return next;
    });
    if (reclaimedEvents.length > 0) {
      const ev = reclaimedEvents[0]!;
      setLocalFloatingTexts((curr) => [
        ...curr.filter((ft) => ft.endMs > now),
        {
          id: `reclaim-${now}-${ev.q}-${ev.r}`,
          q: ev.q,
          r: ev.r,
          text: `🏆 [동탁군] ${ev.commanderName} 영토 탈환!`,
          color: "#34d399",
          startMs: now,
          endMs: now + 2800,
        },
      ]);
      setSoloAiLogs((prev) => [
        {
          id: `reclaim-log-${now}-${ev.q}-${ev.r}`,
          text: `🏆 [동탁군] ${ev.commanderName} 영토 탈환 성공!`,
          q: ev.q,
          r: ev.r,
        },
        ...prev,
      ].slice(0, 12));
    }
  }, [snapshot.myPlayer?.id, snapshot.tiles, soloEnemyTileKeys]);

  const handleSelectProfession = (nextId: SlgProfessionId) => {
    setProfessionId(nextId);
    if (typeof window !== "undefined") {
      window.localStorage.setItem("slg-profession-v1", nextId);
    }
    const prof = getProfessionById(nextId);
    if (prof) {
      showToast("ok", `${prof.icon} 직업 [${prof.name}] 선택 완료! (${prof.roleTag})`);
    }
  };

  const handleUseStratagem = (id: PersonalStratagemId) => {
    const left = stratagemCharges[id] ?? 0;
    if (left <= 0) {
      showToast("err", "오늘 해당 개인 계책 사용 횟수를 모두 소진했습니다.");
      return;
    }
    const prof = getProfessionById(professionId);
    setStratagemCharges((prev) => ({ ...prev, [id]: Math.max(0, (prev[id] ?? 0) - 1) }));
    setServerHeatScore((prev) => prev + 350_000);

    if (id === "HARVEST") {
      const gain = prof?.id === "LOGISTICS" ? 1500 : 1200;
      setSnapshot((prev) => {
        if (!prev.myPlayer) return prev;
        return {
          ...prev,
          myPlayer: {
            ...prev.myPlayer,
            resources: {
              ...prev.myPlayer.resources,
              food: prev.myPlayer.resources.food + gain,
              wood: prev.myPlayer.resources.wood + gain,
              iron: prev.myPlayer.resources.iron + gain,
              stone: prev.myPlayer.resources.stone + gain,
            },
          },
        };
      });
      soundEngine.playFanfare(false);
      showToast("ok", `🌾 풍작 발동! 4자원 각 +${gain.toLocaleString()} 즉시 획득`);
      return;
    }
    if (id === "RAPID_RECRUIT") {
      const gain = prof?.id === "VANGUARD" ? 1875 : 1500;
      setSnapshot((prev) => {
        if (!prev.myPlayer) return prev;
        return {
          ...prev,
          myPlayer: {
            ...prev.myPlayer,
            reserveTroops: prev.myPlayer.reserveTroops + gain,
          },
        };
      });
      soundEngine.playWarDrum();
      showToast("ok", `🪖 긴급 징병 발동! 예비병 +${gain.toLocaleString()} 즉시 충원`);
      return;
    }
    if (id === "REINFORCE") {
      const gain = prof?.id === "HEALER" ? 650 : 500;
      setSnapshot((prev) => {
        if (prev.mySquads.length === 0) return prev;
        const nextSquads = prev.mySquads.map((sq, idx) =>
          idx === 0 ? { ...sq, troopsCount: Math.min(sq.maxTroops, sq.troopsCount + gain) } : sq
        );
        return { ...prev, mySquads: nextSquads };
      });
      soundEngine.playFanfare(false);
      showToast("ok", `🛡️ 모병 발동! 제1부대 병력 +${gain.toLocaleString()} 즉시 보충`);
      return;
    }
    if (id === "CHARGE") {
      setChargeBoostActive(true);
      soundEngine.playWarDrum();
      showToast("ok", `⚡ 돌진 발동! 다음 출진/점령 행군 속도 +${prof?.id === "RANGER" ? 55 : 40}% 가속`);
      return;
    }
    if (id === "SPY") {
      const homeQ = snapshot.myPlayer?.homeQ ?? 60;
      const homeR = snapshot.myPlayer?.homeR ?? 60;
      const targets = selectedCoord
        ? [selectedCoord]
        : [
            { q: Math.min(119, homeQ + 2), r: homeR },
            { q: homeQ, r: Math.min(119, homeR + 2) },
            { q: Math.max(0, homeQ - 2), r: Math.min(119, homeR + 1) },
          ];
      const nowIso = new Date().toISOString();
      const added: Record<string, ReturnType<typeof generateDeterministicGarrisonInfo> & { scoutedAt: string }> = {};
      const summaries: string[] = [];
      for (const pt of targets) {
        const tile = threeLaneStreamedTiles.find((t) => t.q === pt.q && t.r === pt.r) ?? {
          seasonId: snapshot.season.id,
          q: pt.q,
          r: pt.r,
          terrain: "PLAIN" as const,
          resourceType: null,
          resourceLevel: 2,
          ownerPlayerId: null,
          ownerAllianceId: null,
          cityId: null,
          garrisonPower: 600,
        };
        const info = generateDeterministicGarrisonInfo({ seasonId: snapshot.season.id, tile });
        added[`${pt.q},${pt.r}`] = { ...info, scoutedAt: nowIso };
        summaries.push(`(${pt.q},${pt.r}) ${TROOP_LABELS[info.counterTroop]}유리`);
      }
      setSnapshot((prev) => {
        if (!prev.myPlayer) return prev;
        return {
          ...prev,
          myPlayer: {
            ...prev.myPlayer,
            scoutedTiles: { ...(prev.myPlayer.scoutedTiles ?? {}), ...added },
          },
        };
      });
      soundEngine.playClick();
      showToast("ok", `🕵️ 첩자 무료 정찰 완료! ${summaries.join(" · ")}`);
    }
  };

  /** Sprint 32 감부 편의성: 원클릭 전 부대 일괄 보충 (一键补兵) */
  const replenishDeficitCount = useMemo(
    () =>
      snapshot.mySquads.reduce(
        (sum, sq) => (sq.status === "IDLE" ? sum + Math.max(0, sq.maxTroops - sq.troopsCount) : sum),
        0
      ),
    [snapshot.mySquads]
  );

  const handleAutoReplenishAllSquads = () => {
    if (!snapshot.myPlayer) return;
    const plan = planAutoReplenishAllSquads(snapshot.mySquads, snapshot.myPlayer.reserveTroops);
    if (plan.totalAdded <= 0) {
      showToast("ok", plan.summary);
      return;
    }
    for (const sq of plan.updatedSquads) {
      threeLaneLocalOverlayRef.current.squadTroopsById[sq.id] = sq.troopsCount;
    }
    persistThreeLaneOverlay(snapshot.season.id, snapshot.myPlayer.id);
    setSnapshot((prev) => {
      if (!prev.myPlayer) return prev;
      return {
        ...prev,
        myPlayer: {
          ...prev.myPlayer,
          reserveTroops: plan.remainingReserve,
        },
        mySquads: [...plan.updatedSquads],
      };
    });
    soundEngine.playFanfare(false);
    showToast("ok", `⚡ ${plan.summary}`);
  };

  /** 《삼국지: 천하결전》 S1 10대 주부(낙양 Lv.20 · 자원 3주부 Lv.15 · 출생 6주부 Lv.10) 단일 진실 */
  const threeLaneCityEntities = useMemo(
    () =>
      buildCheonhaS1CityEntities({
        seasonId: snapshot.season.id,
        dbCities: snapshot.cities,
      }),
    [snapshot.season.id, snapshot.cities]
  );

  /** 전술 구조물(요충지·화살탑·거마·요새) 좌표 인덱스 — SquareWorld2DEngine 2D Canvas 프롭 자동 연동 */
  const tacticalStructureByKey = useMemo(
    () => new Map(tacticalStructures.map((st) => [`${st.q},${st.r}`, st] as const)),
    [tacticalStructures]
  );

  /** 내 주성 주변 45×45 천하결전 실제 타일 스냅샷 — 자원 탐색·첫 목표·주변 AI 단일 출처 */
  const threeLaneHomeNeighborhoodTiles = useMemo(() => {
    const homeWindow = computeCheonhaStreamWindow({
      centerQ: relocationState.homeCoord.q,
      centerR: relocationState.homeCoord.r,
      halfSpan: 22,
      mapSize: 120,
    });
    const snapMap = new Map(snapshot.tiles.map((t) => [`${t.q},${t.r}`, t]));
    return buildCheonhaS1StreamedTiles({
      window: homeWindow,
      seasonId: snapshot.season.id,
      cities: threeLaneCityEntities,
      myPlayerId: snapshot.myPlayer?.id ?? null,
      myAllianceId: snapshot.myPlayer?.allianceId ?? null,
      snapshotTileByKey: snapMap,
      tacticalStructureByKey,
      myHomeCoord: relocationState.homeCoord,
      activePlotCoord: relocationState.activePlot,
    });
  }, [
    relocationState.homeCoord,
    relocationState.activePlot,
    snapshot.season.id,
    snapshot.tiles,
    snapshot.myPlayer?.id,
    snapshot.myPlayer?.allianceId,
    threeLaneCityEntities,
    tacticalStructureByKey,
  ]);

  /** Sprint 36 감부 편의성: 스마트 자원지 탐색기 (실제 120×120 내 주성 주변 타일 기준 탐색) */
  const handleFindSmartResourceTile = (preferred: SmartResourcePreference) => {
    const curRes = season1Snapshot.myPlayer?.resources ?? snapshot.myPlayer?.resources;
    if (!curRes) return;
    const bestTroops = snapshot.mySquads.reduce((mx, s) => Math.max(mx, s.troopsCount), 1000);
    const found = findSmartResourceTile({
      tiles: threeLaneHomeNeighborhoodTiles,
      homeQ: relocationState.homeCoord.q,
      homeR: relocationState.homeCoord.r,
      resources: {
        wood: curRes.wood,
        iron: curRes.iron,
        stone: curRes.stone,
        food: curRes.food,
      },
      preferredResource: preferred,
      squadTroops: bestTroops,
    });
    if (!found.found || !found.tile) {
      showToast("err", found.summary);
      return;
    }
    focusMap(found.tile.q, found.tile.r);
    setSelectedBuffCityId(null);
    setSelectedCoord({ q: found.tile.q, r: found.tile.r });
    showToast("ok", `🔍 ${found.summary}`);
  };

  /** Sprint 32 감부 편의성: 무장 레벨·경험치·체력 무손실 치환 (武将无损置换) */
  const handleSwapGeneralLevels = (sourcePgId: string, targetPgId: string) => {
    const result = swapGeneralLevelsZeroLoss(snapshot.myGenerals, sourcePgId, targetPgId);
    if (!result.ok) {
      showToast("err", result.summary);
      return;
    }
    setSnapshot((prev) => ({
      ...prev,
      myGenerals: [...result.nextGenerals],
    }));
    soundEngine.playFanfare(false);
    showToast("ok", `🔄 ${result.summary}`);
  };

  const handleCastProfessionFieldSkill = (skillId: ProfessionFieldSkillId) => {
    const nowMs = Date.now();
    const homeQ = relocationState.homeCoord.q;
    const homeR = relocationState.homeCoord.r;
    const target = selectedCoord ?? { q: Math.min(119, homeQ + 2), r: homeR };
    const curRes = season1Snapshot.myPlayer?.resources ?? snapshot.myPlayer?.resources;
    if (!curRes) return;
    const result = castProfessionFieldSkill({
      professionId,
      skillId,
      targetQ: target.q,
      targetR: target.r,
      resources: {
        food: curRes.food,
        wood: curRes.wood,
        iron: curRes.iron,
        stone: curRes.stone,
      },
      lastCastAtMs: fieldSkillCooldowns[skillId] ?? 0,
      nowMs,
      mapSize: 120,
      occupiedCoords: new Set(tacticalStructures.map((s) => `${s.q},${s.r}`)),
    });
    if (!result.ok) {
      showToast("err", result.toastMessage);
      return;
    }
    setFieldSkillCooldowns((prev) => ({ ...prev, [skillId]: nowMs }));
    setLoopResourceDelta((prev) => ({
      food: prev.food + result.resourceDelta.food,
      wood: prev.wood + result.resourceDelta.wood,
      iron: prev.iron + result.resourceDelta.iron,
      stone: prev.stone + result.resourceDelta.stone,
    }));
    if (result.spawnedStructure) {
      const spawned = result.spawnedStructure;
      setTacticalStructures((prev) => [...prev, spawned]);
      setFocusCoord({ q: spawned.q, r: spawned.r, nonce: nowMs });
    }
    if (result.troopBonus > 0) {
      setSnapshot((prev) => {
        if (prev.mySquads.length === 0) return prev;
        const nextSquads = prev.mySquads.map((sq, idx) =>
          idx === 0 ? { ...sq, troopsCount: Math.min(sq.maxTroops, sq.troopsCount + result.troopBonus) } : sq
        );
        return { ...prev, mySquads: nextSquads };
      });
    }
    if (result.activateChargeBoost) {
      setChargeBoostActive(true);
    }
    setLocalFloatingTexts((curr) => [
      ...curr.filter((ft) => ft.endMs > nowMs),
      {
        id: `prof-skill-${nowMs}-${skillId}`,
        q: target.q,
        r: target.r,
        text: result.floatingText,
        color: result.skill.floatingColor,
        startMs: nowMs,
        endMs: nowMs + 2800,
      },
    ]);
    setServerHeatScore((prev) => prev + 420_000);
    soundEngine.playWarDrum();
    showToast("ok", result.toastMessage);
  };

  const refreshWorld = useCallback(async () => {
    // A-9: 게스트 프리뷰에서는 메모리 시드 자원이 서버 빈 스냅샷으로 덮여 줄어드는 현상 원천 차단!
    if (isGuestPreview) return;
    const res = await getWorldSnapshotAction();
    if (!res.ok) return;
    const overlay = threeLaneLocalOverlayRef.current;
    // 새로고침 직후 refreshWorld가 hydration useEffect보다 먼저 도착해도 localStorage 영지·병력을 먼저 복원
    if (res.data.season.id && res.data.myPlayer?.id) {
      const saved = loadThreeLaneOverlayState(res.data.season.id, res.data.myPlayer.id);
      if (saved) {
        overlay.tilesByKey = { ...saved.tilesByKey, ...overlay.tilesByKey };
        overlay.squadTroopsById = { ...saved.squadTroopsById, ...overlay.squadTroopsById };
        overlay.generalProgressById = { ...(saved.generalProgressById ?? {}), ...overlay.generalProgressById };
        overlay.citiesById = { ...(saved.citiesById ?? {}), ...overlay.citiesById };
        if (saved.battleReports && saved.battleReports.length > 0) {
          const seen = new Set(overlay.battleReports.map((r) => r.id));
          overlay.battleReports = [
            ...overlay.battleReports,
            ...saved.battleReports.filter((r) => !seen.has(r.id)),
          ].slice(0, 60);
        }
      }
    }
    const localTileEntries = Object.entries(overlay.tilesByKey);
    const hasCapturingSquads = Object.keys(overlay.capturingSquadCoords).length > 0;
    const hasLocalTroops = Object.keys(overlay.squadTroopsById).length > 0;
    const hasLocalGenerals = Object.keys(overlay.generalProgressById).length > 0;
    const hasLocalCities = Object.keys(overlay.citiesById).length > 0;
    const hasLocalReports = overlay.battleReports.length > 0;
    if (localTileEntries.length === 0 && overlay.marches.length === 0 && overlay.marchingSquadIds.size === 0 && !hasCapturingSquads && !hasLocalTroops && !hasLocalGenerals && !hasLocalCities && !hasLocalReports) {
      setSnapshot(res.data);
      return;
    }
    const mergedTileMap = new Map(res.data.tiles.map((t) => [`${t.q},${t.r}`, t]));
    for (const [k, t] of localTileEntries) mergedTileMap.set(k, t);
    const existingMarchIds = new Set(res.data.activeMarches.map((m) => m.id));
    const mergedMarches = [
      ...res.data.activeMarches,
      ...overlay.marches.filter((m) => !existingMarchIds.has(m.id)),
    ];
    const mergedGenerals = hasLocalGenerals
      ? res.data.myGenerals.map((g) => {
          const prog = overlay.generalProgressById[g.id];
          if (!prog) return g;
          const useSaved =
            prog.level > g.level || (prog.level === g.level && prog.exp > g.exp);
          return useSaved ? { ...g, level: prog.level, exp: prog.exp } : g;
        })
      : res.data.myGenerals;
    const capSyncedSquads =
      res.data.myPlayer && mergedGenerals.length > 0
        ? recalculateSquadsMaxTroops({
            squads: res.data.mySquads,
            generals: mergedGenerals,
            barracksLevel: res.data.myPlayer.buildings?.barracks ?? 1,
          })
        : res.data.mySquads;
    const syncedMergedSquads = capSyncedSquads.map((sq) => {
      const hasPendingAutoRoad = (localAutoRoadChainsRef.current[sq.id]?.remainingSteps.length ?? 0) > 0;
      const preservedAutoReturn = hasPendingAutoRoad
        ? false
        : (overlay.squadAutoReturnById[sq.id] ?? sq.autoReturn);
      const preservedTroops = Math.min(sq.maxTroops, Math.max(0, overlay.squadTroopsById[sq.id] ?? sq.troopsCount));
      if (overlay.marchingSquadIds.has(sq.id)) {
        return { ...sq, status: "MARCHING" as const, autoReturn: preservedAutoReturn, troopsCount: preservedTroops };
      }
      const capCoord = overlay.capturingSquadCoords[sq.id];
      if (capCoord) {
        return {
          ...sq,
          status: "GARRISONED" as const,
          currentQ: capCoord.q,
          currentR: capCoord.r,
          autoReturn: preservedAutoReturn,
          troopsCount: preservedTroops,
        };
      }
      return { ...sq, troopsCount: preservedTroops };
    });
    const mergedCities = hasLocalCities
      ? res.data.cities.map((c) => {
          const patch = overlay.citiesById[c.id];
          if (!patch) return c;
          return {
            ...c,
            currentDurability: Math.min(c.maxDurability, Math.max(0, patch.currentDurability)),
            garrisonPower: Math.max(0, patch.garrisonPower),
            ...(patch.ownerPlayerId !== undefined ? { ownerPlayerId: patch.ownerPlayerId } : {}),
            ...(patch.status !== undefined ? { status: patch.status } : {}),
            ...(patch.occupiedAt !== undefined ? { occupiedAt: patch.occupiedAt } : {}),
          };
        })
      : res.data.cities;
    const existingReportIds = new Set(res.data.myBattleReports.map((r) => r.id));
    const mergedReports = [
      ...overlay.battleReports.filter((r) => !existingReportIds.has(r.id)),
      ...res.data.myBattleReports,
    ].slice(0, 30);
    setSnapshot({
      ...res.data,
      tiles: Array.from(mergedTileMap.values()),
      cities: mergedCities,
      activeMarches: mergedMarches,
      mySquads: syncedMergedSquads,
      myGenerals: mergedGenerals,
      myBattleReports: mergedReports,
    });
  }, [isGuestPreview]);

  // Supabase Realtime 구독 (채팅·보스·연맹집결·행군 변경 시 450ms 디바운스 동기화)
  useWorldRealtime({
    seasonId: snapshot.season.id,
    onWorldEvent: () => {
      void refreshWorld();
    },
  });

  // #9: 로그인 실시즌은 Realtime 구독 + 3초 이내 폴링으로 타 플레이어 행군·소유권 동기화 보장
  const hasActiveMarches = snapshot.activeMarches.length > 0;
  const hasMyPlayer = Boolean(snapshot.myPlayer);
  useEffect(() => {
    const intervalMs = isGuestPreview
      ? 15000
      : hasActiveMarches
        ? 2000
        : hasMyPlayer
          ? 3000
          : 8000;
    return subscribeSharedClock(() => {
      void refreshWorld();
    }, intervalMs);
  }, [refreshWorld, hasActiveMarches, hasMyPlayer, isGuestPreview]);

  // Sprint 37: 전역 PC/웹 전장 단축키 (ESC 닫기 · C 내성 · B 군영 · R 전보 · S 공성 대영 · F 부족자원 자동탐색 · H 주성복귀)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toUpperCase() ?? "";
      const isEditableTarget =
        tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || Boolean(target?.isContentEditable);
      const isAuthBlocking = modal === "AUTH" && (!isAuth || !snapshot.myPlayer);
      const action = resolveBattlefieldShortcut({
        key: e.key,
        isEditableTarget,
        hasModifier: e.ctrlKey || e.metaKey || e.altKey,
        isAuthBlocking,
      });
      if (action === "NONE") return;
      if (action === "CLOSE_OVERLAY") {
        if (siegeCampModalOpen) {
          setSiegeCampModalOpen(false);
        } else if (threeLaneModalTab !== null) {
          setThreeLaneModalTab(null);
        } else if (season3DayWarTab !== null) {
          setSeason3DayWarTab(null);
        } else if (arenaModalTab !== null) {
          setArenaModalTab(null);
        } else if (devLabOpen) {
          setDevLabOpen(false);
        } else if (modal !== "NONE") {
          setModal("NONE");
        } else if (selectedCoord) {
          setSelectedCoord(null);
        }
        return;
      }
      if (action === "OPEN_CASTLE") {
        setSiegeCampModalOpen(false);
        setModal((cur) => (cur === "CASTLE" ? "NONE" : "CASTLE"));
      } else if (action === "OPEN_SQUAD") {
        setSiegeCampModalOpen(false);
        setModal((cur) => (cur === "SQUAD" ? "NONE" : "SQUAD"));
      } else if (action === "OPEN_REPORTS") {
        setSiegeCampModalOpen(false);
        setModal((cur) => (cur === "REPORTS" ? "NONE" : "REPORTS"));
      } else if (action === "OPEN_SIEGE_CAMP") {
        setModal("NONE");
        setSiegeCampModalOpen((cur) => !cur);
      } else if (action === "FIND_SMART_RESOURCE") {
        setModal("NONE");
        setSiegeCampModalOpen(false);
        handleFindSmartResourceTile("AUTO");
      } else if (action === "FOCUS_HOME") {
        setFocusCoord({
          q: relocationState.homeCoord.q,
          r: relocationState.homeCoord.r,
          targetZoom: 1.45,
          nonce: Date.now(),
        });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    arenaModalTab,
    devLabOpen,
    handleFindSmartResourceTile,
    isAuth,
    modal,
    relocationState.homeCoord.q,
    relocationState.homeCoord.r,
    season3DayWarTab,
    selectedCoord,
    siegeCampModalOpen,
    snapshot.myPlayer,
    threeLaneModalTab,
  ]);

  /** DEV 통합 테스트실 ↔ 연무·군사 등 오버레이 패널 상호 배타적 토글 */
  const handleToggleDevLab = useCallback(() => {
    setDevLabOpen((prev) => {
      const next = !prev;
      if (next) {
        setArenaModalTab(null);
        setThreeLaneModalTab(null);
        setSeason3DayWarTab(null);
        setSeasonModalTab(null);
        setModal("NONE");
      }
      return next;
    });
  }, []);

  const handleUpdateDevTestOptions = useCallback(
    (next: SlgDevTestOptions) => {
      setDevTestOptions(next);
      saveDevTestOptionsToStorage(next);
      const badge = formatActiveDevTestBadge(next);
      showToast(
        "ok",
        badge ? `🛠️ ${badge} 적용됨` : "🎯 모든 DEV 옵션을 실제 서비스 기본값(1×)으로 복원했습니다."
      );
    },
    [showToast]
  );

  const handleOpenArenaStrategist = useCallback((tab: "ARENA" | "STRATEGIST" = "ARENA") => {
    setDevLabOpen(false);
    setThreeLaneModalTab(null);
    setSeason3DayWarTab(null);
    setSeasonModalTab(null);
    setModal("NONE");
    setArenaModalTab(tab);
  }, []);

  const { runAction, handleGachaPull, handleFreeGachaPull, handleHealWounded, handleTileAction, handleMarketTrade, handleRunExpedition } =
    useCoreGameActions({
      startTransition,
      setSnapshot,
      setLastPull,
      setLastExpedition,
      showToast,
      isGuestPreview,
    });

  const { handleSendChat, handleAttackBoss, handleClaimChronicle, handleCreateRally, handleJoinRally, handleRecallSquad, handleUpdateQol } =
    useSocialActions({ startTransition, setSnapshot, showToast });
  const s5 = useSprint5Actions({ startTransition, setSnapshot, showToast });
  const s6 = useSprint6Actions({ startTransition, setSnapshot, showToast });

  const loopPersistedState = useMemo<GuestLoopPersistedState>(
    () => ({
      loopStep,
      starterGeneralCode: starterGeneral?.code ?? null,
      loopStamina,
      loopTroops,
      loopTotalBattles,
      loopTotalLosses,
      loopBuiltRoadCount,
      loopDetourRoadSecured,
      loopInvestment,
      loopSeenSiege,
      loopSeenStreak,
      loopAmbushCleared,
      loopLastResourceReceipt,
    }),
    [
      loopStep,
      starterGeneral?.code,
      loopStamina,
      loopTroops,
      loopTotalBattles,
      loopTotalLosses,
      loopBuiltRoadCount,
      loopDetourRoadSecured,
      loopInvestment,
      loopSeenSiege,
      loopSeenStreak,
      loopAmbushCleared,
      loopLastResourceReceipt,
    ]
  );

  const handleHydrateGuestExtras = useCallback(
    (extras: {
      readonly loungeSelection: SeasonLoungeSelection | null;
      readonly loopState: GuestLoopPersistedState | null;
    }) => {
      if (extras.loungeSelection) {
        setLoungeSelection(extras.loungeSelection);
      }
      const ls = extras.loopState;
      if (ls) {
        // v1 Core 기둥 A: 세력·역할 선택(PICK_STARTER) 이후 다단계 튜토리얼 오버레이 없이 바로 전장 진입
        const safeStep: FirstSessionStep =
          ls.loopStep === "PICK_STARTER" ? "PICK_STARTER" : "COMPLETED";
        setLoopStep(safeStep);
        if (ls.starterGeneralCode) {
          const matched = STARTER_GENERAL_CHOICES.find((c) => c.code === ls.starterGeneralCode) ?? null;
          if (matched) setStarterGeneral(matched);
        }
        setLoopStamina(ls.loopStamina);
        setLoopTroops(ls.loopTroops);
        setLoopTotalBattles(ls.loopTotalBattles);
        setLoopTotalLosses(ls.loopTotalLosses);
        setLoopBuiltRoadCount(ls.loopBuiltRoadCount);
        setLoopDetourRoadSecured(ls.loopDetourRoadSecured);
        setLoopInvestment(ls.loopInvestment);
        setLoopSeenSiege(ls.loopSeenSiege);
        setLoopSeenStreak(ls.loopSeenStreak);
        setLoopAmbushCleared(ls.loopAmbushCleared);
        setLoopLastResourceReceipt(ls.loopLastResourceReceipt);
      }
    },
    []
  );

  const handleResetGuestExtras = useCallback(() => {
    if (loopTimerRef.current !== null) {
      window.clearTimeout(loopTimerRef.current);
      loopTimerRef.current = null;
    }
    setLoungeSelection(null);
    setStarterGeneral(null);
    setLoopStep("PICK_STARTER");
    setLoopStamina(PLAYER_LOOP_NUMBERS.MAX_STAMINA);
    setLoopTroops(PLAYER_LOOP_NUMBERS.MAIN_SQUAD_POWER);
    setLoopBattleSummary(null);
    setLoopPhaseEndsAtMs(null);
    setLoopDefeatReturnEndsAtMs(null);
    setLoopInvestment(null);
    setLoopTotalBattles(0);
    setLoopTotalLosses(0);
    setLoopBuiltRoadCount(0);
    setLoopDetourRoadSecured(false);
    setLoopResourceDelta({ food: 0, wood: 0, iron: 0, stone: 0 });
    setLoopLastResourceReceipt(null);
    setLoopOneTickFeedback(null);
    setLoopAmbushCleared(false);
    setLoopPrepCompletedReady(false);
    setLoopSelectedRoad(null);
    setLoopSelectedEscort(null);
    setLoopSeenSiege(false);
    setLoopSeenStreak(false);
    setIsNextSeasonPreRegistered(false);
    setEnemyStacksByKey({});
    setExtraInWorldStreaks([]);
    setLiveMarchArrows([]);
    setLiveClashBursts([]);
    setSelectedCoord(null);
    try {
      window.localStorage.removeItem(SLG_MILESTONES_STORAGE_KEY);
    } catch {
      // 무시
    }
    setMilestoneResetNonce((n) => n + 1);
  }, []);

  const handleGuestBattleResolvedEvents = useCallback(
    (events: ReadonlyArray<GuestBattleResolvedEvent>) => {
      const now = Date.now();
      for (const ev of events) {
        soundEngine.playSwordClash();
        if (ev.outcome === "VICTORY") {
          soundEngine.playFanfare(ev.isMusou || Boolean(ev.cityCapturedName));
        }

        // 교전 타일 위 실시간 쌍검 불꽃 & 손실/연참 텍스트
        setLiveClashBursts((prev) => [
          ...prev.filter((c) => c.endMs > now),
          {
            id: `guest-clash-${ev.report.id}`,
            q: ev.targetQ,
            r: ev.targetR,
            startMs: now,
            endMs: now + 1500,
            damageText:
              ev.outcome === "VICTORY"
                ? `승리! -${ev.report.attackerLosses}`
                : `패배 -${ev.report.attackerLosses}`,
            streakText: ev.isMusou
              ? "👑 천하무쌍(天下無雙)!!"
              : ev.streakCount >= 3
                ? `🔥 ${ev.streakCount}연참! 일기당천!!`
                : ev.cityCapturedName
                  ? `🏯 ${ev.cityCapturedName} 함락!`
                  : ev.outcome === "VICTORY"
                    ? "⚔️ 점령 승리!"
                    : "↩ 산개 귀환!",
            isMusou: ev.isMusou || ev.streakCount >= 3,
          },
        ]);

        // B-5: 패배 시 산개 귀환 화살표 연출
        if (ev.scatterReturnOrigin && ev.scatterReturnTarget) {
          setLiveMarchArrows((prev) => [
            ...prev.filter((e) => e.endMs > now),
            {
              id: `guest-scatter-${ev.report.id}`,
              kind: "ENEMY_RETREAT",
              originQ: ev.scatterReturnOrigin!.q,
              originR: ev.scatterReturnOrigin!.r,
              targetQ: ev.scatterReturnTarget!.q,
              targetR: ev.scatterReturnTarget!.r,
              startMs: now,
              endMs: now + Math.min(ev.scatterReturnSec * 1000, 6500),
              commanderName: ev.commanderName,
              portraitUrl: ev.commanderPortraitUrl,
              badgeText: `↩ 산개 귀환 (${ev.scatterReturnSec}초)`,
            },
          ]);
        }

        // B-8 + 23차 #9 · #10 · #17 + 24차 #9 PMP 훅 출처 기록 (TILE_OCCUPY / CITY_SIEGE)
        if (ev.report.cityId || ev.cityCapturedName) {
          recordPmpHookSource(
            "CITY_SIEGE",
            `${ev.cityCapturedName ? `${ev.cityCapturedName} 공성 함락` : `성채 (${ev.targetQ},${ev.targetR}) 공성 참여`}`
          );
        } else if (ev.outcome === "VICTORY") {
          recordPmpHookSource("TILE_OCCUPY", `영지 (${ev.targetQ},${ev.targetR}) 점령 승리`);
        }
        if (ev.cityCapturedName || ev.rangedFinalTickBlocked) {
          soundEngine.playSiegeImpact(Boolean(ev.cityCapturedName));
        }
        if (ev.shutdownByName && (ev.shutdownStreakCount ?? 0) >= 3) {
          soundEngine.playShutdownReverse();
          setExtraInWorldStreaks([
            {
              id: `guest-shutdown-${ev.report.id}`,
              q: ev.targetQ,
              r: ev.targetR,
              startMs: now,
              endMs: now + 3400,
              streakCount: ev.shutdownStreakCount ?? 3,
              playerNickname: ev.commanderName,
              portraitUrl: ev.commanderPortraitUrl,
              skinId: siegeArena.killStreakSkin,
              kind: "SHUTDOWN",
              stoppedByNickname: ev.shutdownByName,
              stoppedStreakCount: ev.shutdownStreakCount ?? 3,
            },
          ]);
        } else if (ev.streakCount >= 3 || ev.isMusou) {
          soundEngine.playKillStreak(ev.streakCount, ev.isMusou);
          setExtraInWorldStreaks([
            {
              id: `guest-real-streak-${ev.report.id}`,
              q: ev.targetQ,
              r: ev.targetR,
              startMs: now,
              endMs: now + (ev.isMusou ? 3200 : 2200),
              streakCount: Math.max(3, ev.streakCount),
              meritEarned: ev.streakMerit,
              isMusou: ev.isMusou,
              playerNickname: ev.commanderName,
              portraitUrl: ev.commanderPortraitUrl,
              skinId: "DEFAULT_FLAME",
              tauntMessage:
                ev.streakCount >= 5 ? "연전연승! 내 앞을 막을 자 누구냐!" : undefined,
            },
          ]);
          const cleanupId = window.setTimeout(() => {
            setExtraInWorldStreaks([]);
          }, 3300);
          actionTimersRef.current.push(cleanupId);
        }

        showToast(ev.rangedFinalTickBlocked ? "err" : "ok", ev.summaryToast);
      }
    },
    [showToast]
  );

  const seasonPhaseSummary = useMemo(() => {
    const elapsedSec = computeDisplay72hElapsedSeconds({
      clock: {
        accumulatedGameSeconds: season1Snapshot.season.accumulatedGameSeconds ?? 0,
        speedMultiplier: season1Snapshot.season.speedMultiplier,
        speedChangedAtMs: season1Snapshot.season.speedChangedAt
          ? Date.parse(season1Snapshot.season.speedChangedAt)
          : ambientNowMs,
      },
      nowMs: ambientNowMs,
      previewOverrideSeconds: seasonPreviewElapsedSec,
      wrapCycleIfExceeded: true,
    });
    const info = getSeasonPhaseInfo(elapsedSec);
    const day = (Math.max(1, Math.min(3, info.virtualDay)) as 1 | 2 | 3);
    const nextDayThresholdSec = day * 24 * 3600;
    const remNextDaySec = Math.max(0, nextDayThresholdSec - info.elapsedSeconds);
    const nh = Math.floor(remNextDaySec / 3600);
    const nm = Math.floor((remNextDaySec % 3600) / 60);
    const ns = Math.floor(remNextDaySec % 60);
    const nextDayLabel =
      day >= 3
        ? "최종 Day 3 (시즌 종료까지)"
        : `${String(nh).padStart(2, "0")}:${String(nm).padStart(2, "0")}:${String(ns).padStart(2, "0")}`;
    return {
      currentDay: day,
      elapsedHours: info.elapsedSeconds / 3600,
      countdownLabel: info.countdownLabel,
      nextDayLabel,
      isSeasonEnded: info.isSeasonEnded,
    };
  }, [season1Snapshot.season, ambientNowMs, seasonPreviewElapsedSec]);

  // 상단 TopResourceBar와 우측 하단 미니맵·3일천하 모달의 일차 단일 시계 동기화
  const season3DayElapsedHours = season3DayWarpHours ?? seasonPhaseSummary.elapsedHours;
  const season3DayTimeline = useMemo(
    () =>
      resolveSeason3DayTimeline({
        elapsedHours: season3DayElapsedHours,
        coreCityCaptured: Boolean(coreSiegeState.capturedBySide),
      }),
    [season3DayElapsedHours, coreSiegeState.capturedBySide]
  );

  const guestPlay = useGuestPlayMode({
    isGuestPreview,
    currentSeasonDay: seasonPhaseSummary.currentDay,
    initialSnapshot,
    snapshot,
    setSnapshot,
    loungeSelection,
    onUpdateLoungeSelection: (nextSel) => {
      setLoungeSelection(nextSel);
      try {
        window.localStorage.setItem(loungeStorageKey, JSON.stringify(nextSel));
      } catch {
        // 무시
      }
    },
    loopPersistedState,
    onHydrateGuestExtras: handleHydrateGuestExtras,
    onResetExtras: handleResetGuestExtras,
    onBattleResolvedEvents: handleGuestBattleResolvedEvents,
    showToast,
    overrideHomeCoord: relocationState.homeCoord,
    devTestOptions,
  });

  const playersById = useMemo(() => new Map(snapshot.players.map((p) => [p.id, p])), [snapshot.players]);
  const tileMap = useMemo(() => new Map(snapshot.tiles.map((t) => [`${t.q},${t.r}`, t])), [snapshot.tiles]);
  const bossByCoord = useMemo(() => new Map(snapshot.worldBosses.map((b) => [`${b.q},${b.r}`, b])), [snapshot.worldBosses]);
  const ambientAi = useMemo(
    () =>
      buildAmbientAiBattlefield({
        seasonId: snapshot.season.id,
        centerQ: relocationState.homeCoord.q,
        centerR: relocationState.homeCoord.r,
        tiles: threeLaneHomeNeighborhoodTiles,
        players: snapshot.players,
        cities: snapshot.cities,
        nowMs: ambientNowMs,
        radius: 12,
      }),
    [snapshot.season.id, relocationState.homeCoord.q, relocationState.homeCoord.r, threeLaneHomeNeighborhoodTiles, snapshot.players, snapshot.cities, ambientNowMs]
  );

  const firstLoopTarget = useMemo(
    () =>
      findFirstLoopTargetTile({
        tiles: threeLaneHomeNeighborhoodTiles,
        homeQ: relocationState.homeCoord.q,
        homeR: relocationState.homeCoord.r,
        myPlayerId: snapshot.myPlayer?.id ?? null,
      }),
    [threeLaneHomeNeighborhoodTiles, relocationState.homeCoord.q, relocationState.homeCoord.r, snapshot.myPlayer?.id]
  );

  const isFirstSessionActive = loopStep !== "COMPLETED";

  const resolveCurrentLoopBattle = useCallback(() => {
    if (loopTimerRef.current !== null) {
      window.clearTimeout(loopTimerRef.current);
      loopTimerRef.current = null;
    }
    const target = firstLoopTarget;
    const isDetour = loopRouteMode === "FLANK_DETOUR";
    const baseDist =
      loopActiveBattleKind === "FIRST"
        ? target?.distance ?? PLAYER_LOOP_NUMBERS.FIRST_TARGET_IDEAL_DISTANCE
        : loopInvestment === "FORWARD_BARRACKS"
          ? 2
          : 4;
    const dist = isDetour ? baseDist + 2 : baseDist;
    const marchSec = calculateLoopMarchDurationSeconds({ distanceTiles: dist, onRoad: isDetour });
    const staminaSpent = calculateLoopStaminaCost({ distanceTiles: dist, includeBattle: true });
    const nextStamina = Math.max(0, loopStamina - staminaSpent);

    // 정예 라이벌(1,200)은 아군 전력이 1,050 미만이면 고전 패배(패배→산개 귀환→막사 도착→바로 재출격 흐름 검증!),
    // 증원/징병 보강(>=1,050)이거나 첫 목표(600)·순찰(800)이면 승리!
    const isDefeat = loopActiveBattleKind === "RIVAL" && loopTroops < 1050;
    const outcome: "VICTORY" | "DEFEAT" = isDefeat ? "DEFEAT" : "VICTORY";
    const baseRawLoss =
      loopActiveBattleKind === "FIRST"
        ? 0.12
        : loopActiveBattleKind === "PATROL"
          ? 0.15
          : isDefeat
            ? 0.38
            : 0.18;
    const adjustedRawLoss = isDetour ? baseRawLoss * 0.8 : baseRawLoss;
    const lossRes = applyEarlyLoopLossCaps({
      outcome,
      initialTroops: loopTroops,
      rawLossRatio: adjustedRawLoss,
      isEarlySession: true,
    });

    setLoopStamina(nextStamina);
    setLoopTroops(lossRes.remainingTroops);
    setLoopPhaseEndsAtMs(null);
    setLoopMidDecisionNote(null);
    const nextBattleCount = loopTotalBattles + 1;
    setLoopTotalBattles(nextBattleCount);
    setLoopTotalLosses((prev) => prev + lossRes.losses);

    if (outcome === "VICTORY") {
      if (isGuestPreview) {
        guestPlay.syncLoopResourceDelta({ food: 1200, wood: 1200 });
      } else {
        setLoopResourceDelta((prev) => ({
          ...prev,
          food: prev.food + 1200,
          wood: prev.wood + 1200,
        }));
      }
      setLoopLastResourceReceipt("첫 전투 승리 보상: 식량 +1,200 · 목재 +1,200");
    }

    const targetLabel =
      loopActiveBattleKind === "FIRST"
        ? target?.label ?? "첫 목표 자원지"
        : loopActiveBattleKind === "PATROL"
          ? "순찰 AI (병력 800)"
          : "정예 라이벌 AI (병력 1,200)";

    setLoopBattleSummary({
      targetLabel,
      outcome,
      distance: dist,
      marchSec,
      battleSec: PLAYER_LOOP_NUMBERS.BATTLE_DURATION_DEFAULT_SEC,
      staminaSpent,
      remainingStamina: nextStamina,
      losses: lossRes.losses,
      lossPct: lossRes.lossRatio,
      remainingTroops: lossRes.remainingTroops,
      rewardFood: outcome === "VICTORY" ? 1200 : 0,
      rewardWood: outcome === "VICTORY" ? 1200 : 0,
      rewardMerit: outcome === "VICTORY" ? 350 : 90,
    });

    if (outcome === "DEFEAT") {
      // C-11 & B-4: 패배 시 산개 귀환(6초/타일) → 예비병 보충 비용·정비 시간(≤90초) 표시!
      const now = Date.now();
      const returnSec = calculateLoopMarchDurationSeconds({ distanceTiles: Math.max(2, dist), isDefeatReturn: true });
      setLoopDefeatReturnEndsAtMs(now + returnSec * 1000);
      const fromSpot = ambientAi.garrisons[1] ?? target;
      if (fromSpot && snapshot.myPlayer) {
        setLiveMarchArrows((prev) => [
          ...prev.filter((e) => e.endMs > now),
          {
            id: `defeat-scatter-return-${now}`,
            kind: "ENEMY_RETREAT",
            originQ: fromSpot.q,
            originR: fromSpot.r,
            targetQ: target?.q ?? snapshot.myPlayer!.homeQ,
            targetR: target?.r ?? snapshot.myPlayer!.homeR,
            startMs: now,
            endMs: now + Math.min(returnSec * 1000, 6000),
            commanderName: starterGeneral?.name ?? "선봉",
            portraitUrl: starterGeneral?.portraitUrl ?? null,
            badgeText: `↩ 산개 귀환 (${returnSec}초 · 6초/타일)`,
          },
        ]);
      }
      soundEngine.playSwordClash();
      setLoopStep("DEFEAT_RETURN");
      return;
    }

    soundEngine.playFanfare(false);
    if (loopActiveBattleKind === "FIRST") {
      // A-4: 결정 단계 자동 진행 0건 — 플레이어가 [징병 vs 막사 전진]을 직접 선택할 때까지 유지
      setLoopStep("VICTORY_REWARD");
    } else if (loopActiveBattleKind === "RIVAL" || nextBattleCount >= 3) {
      showToast("ok", `🏆 ${targetLabel} 격파! 두 번째 목표 사슬 [공성 도로 건설]이 열렸습니다!`);
      setLoopStep("SECOND_CHAIN_ROAD");
    } else {
      setLoopRedeployBannerMode("PATROL_WIN");
      showToast("ok", `🏆 순찰 AI(800) 격파! 이제 정예 라이벌(1,200)에 도전해 보세요!`);
      setLoopStep("PATROL_VICTORY_NEXT");
    }
  }, [
    firstLoopTarget,
    loopRouteMode,
    loopActiveBattleKind,
    loopInvestment,
    loopStamina,
    loopTroops,
    loopTotalBattles,
    ambientAi.garrisons,
    snapshot.myPlayer,
    starterGeneral,
    showToast,
  ]);

  const handleDispatchFirstLoopBattle = useCallback(
    (mode: MarchRouteMode) => {
      if (!firstLoopTarget || !snapshot.myPlayer) return;
      const now = Date.now();
      const isDetour = mode === "FLANK_DETOUR";
      const dist = isDetour ? firstLoopTarget.distance + 2 : firstLoopTarget.distance;
      // B-3: 경로 카드(직행/도로 우회)에 표기된 행군 초와 실제 카운트다운 초를 100% 동일 수치로 일치!
      const marchSec = calculateLoopMarchDurationSeconds({ distanceTiles: dist, onRoad: isDetour });
      soundEngine.playMarchCavalry();
      setLoopRouteMode(mode);
      setLoopActiveBattleKind("FIRST");
      setLoopActiveBattleLabel(`${firstLoopTarget.label} (${isDetour ? "도로 우회" : "직행 돌파"} · ${marchSec}초)`);
      setLoopMidDecisionNote(null);
      setFocusCoord({ q: firstLoopTarget.q, r: firstLoopTarget.r, nonce: now });
      setLiveMarchArrows((prev) => [
        ...prev.filter((e) => e.endMs > now),
        {
          id: `first-loop-charge-${now}`,
          kind: "ATTACK_CHARGE",
          originQ: snapshot.myPlayer!.homeQ,
          originR: snapshot.myPlayer!.homeR,
          targetQ: firstLoopTarget.q,
          targetR: firstLoopTarget.r,
          startMs: now,
          endMs: now + 3200,
          commanderName: starterGeneral?.name ?? "선봉",
          portraitUrl: starterGeneral?.portraitUrl ?? null,
          badgeText: `⚔ ${isDetour ? "도로 우회" : "직행"} 출진 (${marchSec}초)`,
        },
      ]);
      setLoopPhaseEndsAtMs(now + marchSec * 1000);
      setLoopStep("MARCHING_AND_BATTLE");
      if (loopTimerRef.current !== null) window.clearTimeout(loopTimerRef.current);
      loopTimerRef.current = window.setTimeout(() => {
        resolveCurrentLoopBattle();
      }, marchSec * 1000);
    },
    [firstLoopTarget, snapshot.myPlayer, starterGeneral, resolveCurrentLoopBattle]
  );

  const handleMidWaitDecision = useCallback(
    (action: "SCOUT" | "DETOUR" | "REINFORCE" | "CANCEL") => {
      if (action === "CANCEL") {
        if (loopTimerRef.current !== null) {
          window.clearTimeout(loopTimerRef.current);
          loopTimerRef.current = null;
        }
        setLoopPhaseEndsAtMs(null);
        setLoopMidDecisionNote(null);
        soundEngine.playClick();
        showToast("ok", "↩ 행군을 취소하고 회군했습니다. 다른 경로 또는 목표로 다시 출진하세요.");
        setLoopStep(loopActiveBattleKind === "FIRST" ? "FIRST_TARGET" : "BARRACKS_REDEPLOY");
        return;
      }
      if (action === "SCOUT") {
        soundEngine.playClick();
        setLoopMidDecisionNote("전방 정찰 완료 (적 진형 파악 · 예상 손실 -10% 경감)");
        showToast("ok", "🔍 전방 정찰 완료! 적 매복과 진형을 파악해 피해를 줄였습니다.");
        return;
      }
      if (action === "DETOUR") {
        soundEngine.playClick();
        setLoopRouteMode("FLANK_DETOUR");
        // B-4: 측면 우회로 확보 시 상단 헤더 도로 수치(+2)에 즉시 반영 (중복 증가 방지)
        if (!loopDetourRoadSecured) {
          setLoopDetourRoadSecured(true);
          setLoopBuiltRoadCount((prev) => prev + 2);
          if (isGuestPreview) guestPlay.syncLoopRoadBuild(2);
          setLoopMidDecisionNote("측면 우회 도로 2칸 사전 확보 완료 (상단 도로 +2 반영 · 예상 손실 -20%)");
          showToast("ok", "🛣️ 측면 우회 도로 2칸 확보 완료! 상단 헤더 도로 수치가 +2 반영되었습니다.");
        } else {
          setLoopMidDecisionNote("도로 측면 우회 유지 중 (상단 도로 반영 완료 · 예상 손실 -20%)");
          showToast("ok", "🛣️ 측면 우회 도로가 이미 확보되어 있습니다 (예상 손실 -20% 유지).");
        }
        return;
      }
      soundEngine.playWarDrum();
      setLoopTroops((prev) => Math.min(1200, prev + 150));
      setLoopMidDecisionNote("후속 예비병 +150 긴급 증원 투입 완료!");
      showToast("ok", "🛡️ 후속 예비병 +150명을 긴급 증원 투입했습니다!");
    },
    [loopActiveBattleKind, loopDetourRoadSecured, showToast]
  );

  const handleSelectVictoryInvestment = useCallback(
    (choice: FirstVictoryInvestmentChoice) => {
      if (loopTimerRef.current !== null) {
        window.clearTimeout(loopTimerRef.current);
        loopTimerRef.current = null;
      }
      setLoopInvestment(choice);
      if (choice === "RECRUIT_BOOST") {
        setLoopTroops((prev) => Math.min(1150, prev + 200));
        if (isGuestPreview) {
          guestPlay.syncLoopResourceDelta({ food: -600, wood: -400 });
        } else {
          setLoopResourceDelta((prev) => ({ ...prev, food: prev.food - 600, wood: prev.wood - 400 }));
        }
        setLoopLastResourceReceipt("즉시 징병 증강 소비: 식량 -600 · 목재 -400");
        showToast("ok", "⚔️ [즉시 징병 증강] 선택! 병력 +200 보충 (식량 -600 · 목재 -400).");
      } else {
        setLoopStamina(PLAYER_LOOP_NUMBERS.MAX_STAMINA);
        setLoopTroops(PLAYER_LOOP_NUMBERS.MAIN_SQUAD_POWER);
        if (isGuestPreview) {
          guestPlay.syncLoopResourceDelta({ wood: -700, stone: -500 });
        } else {
          setLoopResourceDelta((prev) => ({ ...prev, wood: prev.wood - 700, stone: prev.stone - 500 }));
        }
        setLoopLastResourceReceipt("전방 막사 건설 소비: 목재 -700 · 석재 -500");
        showToast("ok", "⛺ [전방 막사 전진 건설] 선택! 전선 거리 6→2타일 단축 (목재 -700 · 석재 -500).");
      }
      setLoopStep("BARRACKS_REDEPLOY");
    },
    [showToast]
  );

  const handleRedeployRealBattle = useCallback(
    (kind: "PATROL" | "RIVAL") => {
      const now = Date.now();
      const targetSpot = ambientAi.garrisons[kind === "PATROL" ? 0 : 1] ?? firstLoopTarget;
      const powerLabel = kind === "PATROL" ? "순찰 AI (800)" : "정예 라이벌 AI (1,200)";
      const totalBattleSec = PLAYER_LOOP_NUMBERS.BATTLE_DURATION_DEFAULT_SEC;
      soundEngine.playWarDrum();
      setLoopActiveBattleKind(kind);
      setLoopActiveBattleLabel(`막사 재출격 · ${powerLabel}`);
      setLoopMidDecisionNote(null);
      if (targetSpot && snapshot.myPlayer) {
        setFocusCoord({ q: targetSpot.q, r: targetSpot.r, nonce: now });
        setLiveMarchArrows((prev) => [
          ...prev.filter((e) => e.endMs > now),
          {
            id: `redeploy-real-${kind}-${now}`,
            kind: "ATTACK_CHARGE",
            originQ: firstLoopTarget?.q ?? snapshot.myPlayer!.homeQ,
            originR: firstLoopTarget?.r ?? snapshot.myPlayer!.homeR,
            targetQ: targetSpot.q,
            targetR: targetSpot.r,
            startMs: now,
            endMs: now + 3200,
            commanderName: starterGeneral?.name ?? "선봉",
            portraitUrl: starterGeneral?.portraitUrl ?? null,
            badgeText: `⚔ 재출격 교전 → ${powerLabel}`,
          },
        ]);
      }
      setLoopPhaseEndsAtMs(now + totalBattleSec * 1000);
      setLoopStep("REDEPLOY_BATTLE");
      if (loopTimerRef.current !== null) window.clearTimeout(loopTimerRef.current);
      loopTimerRef.current = window.setTimeout(() => {
        resolveCurrentLoopBattle();
      }, totalBattleSec * 1000);
    },
    [ambientAi.garrisons, firstLoopTarget, snapshot.myPlayer, starterGeneral, resolveCurrentLoopBattle]
  );

  const handleDefeatRedeployChoice = useCallback(
    (mode: "IMMEDIATE" | "FULL_PREP") => {
      if (loopTimerRef.current !== null) {
        window.clearTimeout(loopTimerRef.current);
        loopTimerRef.current = null;
      }
      const plan = calculateDefeatRecoveryPlan({ remainingTroops: loopTroops, currentStamina: loopStamina });
      setLoopDefeatReturnEndsAtMs(null);
      soundEngine.playWarDrum();
      if (mode === "IMMEDIATE") {
        setLoopRedeployBannerMode("POST_IMMEDIATE");
        showToast(
          "ok",
          `⚡ [바로 재출격] 비용 0 · 대기 0초! 잔여 병력 ${plan.immediateRedeployTroops} 그대로 속공 재도전합니다.`
        );
        setLoopStep("PATROL_VICTORY_NEXT");
        return;
      }

      // B-12: 정비 대기 실제 적용 (즉시 적용 금지! 표시된 시간만큼 실제 카운트다운 대기 + 대기 중 결정 제시)
      const now = Date.now();
      const waitSec = Math.max(5, plan.effectiveFullPrepSeconds);
      if (isGuestPreview) {
        guestPlay.syncLoopResourceDelta({
          food: -plan.refillFoodCost,
          wood: -plan.refillWoodCost,
          iron: -plan.refillIronCost,
        });
      } else {
        setLoopResourceDelta((prev) => ({
          ...prev,
          food: prev.food - plan.refillFoodCost,
          wood: prev.wood - plan.refillWoodCost,
          iron: prev.iron - plan.refillIronCost,
        }));
      }
      setLoopLastResourceReceipt(
        `패배 예비병 보충 소비: 식량 -${plan.refillFoodCost} · 목재 -${plan.refillWoodCost} · 철광 -${plan.refillIronCost}`
      );
      setLoopMidDecisionNote(null);
      setLoopPrepCompletedReady(false);
      setLoopPhaseEndsAtMs(now + waitSec * 1000);
      setLoopStep("DEFEAT_PREP_WAITING");
      showToast(
        "ok",
        `⛺ 막사 정비 개시! 실제 대기 ${waitSec}초 (분당 30 회복 · 상한 90초). 대기 중 정찰·증원·우회 가능!`
      );
      loopTimerRef.current = window.setTimeout(() => {
        setLoopPhaseEndsAtMs(null);
        setLoopPrepCompletedReady(true);
        setLoopTroops(plan.fullPrepTroops + 150);
        setLoopStamina(plan.fullPrepStamina);
        soundEngine.playConscriptDone();
        showToast("ok", "✓ 막사 정비 완료! 병력 1,150 · 체력 100으로 재출격 준비가 끝났습니다.");
      }, waitSec * 1000);
    },
    [loopTroops, loopStamina, showToast]
  );

  const handleCompletePrepAndProceed = useCallback(() => {
    setLoopRedeployBannerMode("POST_PREP");
    setLoopStep("PATROL_VICTORY_NEXT");
  }, []);

  const squadTroopById = useMemo(() => {
    const map = new Map(snapshot.mySquads.map((sq) => [sq.id, sq.troopType]));
    for (const [k, v] of ambientAi.marchTroopById.entries()) {
      map.set(k, v);
    }
    for (const m of soloAiExpansionMarches) {
      map.set(m.id, m.troopType);
    }
    for (const r of soloAiRaids) {
      map.set(r.id, r.troopType);
    }
    return map;
  }, [snapshot.mySquads, ambientAi.marchTroopById, soloAiExpansionMarches, soloAiRaids]);

  const combinedActiveMarches = useMemo(
    () => [
      ...snapshot.activeMarches,
      ...ambientAi.marches,
      ...soloAiExpansionMarches.map((m) => ({
        id: m.id,
        seasonId: snapshot.season.id,
        playerId: m.lordId,
        squadId: m.id,
        originQ: m.originQ,
        originR: m.originR,
        targetQ: m.targetQ,
        targetR: m.targetR,
        departedAt: new Date(m.startedAtMs).toISOString(),
        arrivesAt: new Date(m.arrivesAtMs).toISOString(),
        status: "MARCHING" as const,
        actionType: "OCCUPY" as const,
      })),
      ...soloAiRaids.map((r) => ({
        id: r.id,
        seasonId: snapshot.season.id,
        playerId: r.rivalId,
        squadId: r.id,
        originQ: r.originQ,
        originR: r.originR,
        targetQ: r.targetQ,
        targetR: r.targetR,
        departedAt: new Date(r.startedAtMs).toISOString(),
        arrivesAt: new Date(r.arrivesAtMs).toISOString(),
        status: "MARCHING" as const,
        actionType: "OCCUPY" as const,
      })),
    ],
    [snapshot.activeMarches, snapshot.season.id, ambientAi.marches, soloAiExpansionMarches, soloAiRaids]
  );

  const combinedClashBursts = useMemo<ReadonlyArray<LiveClashBurstEvent>>(
    () => [
      ...liveClashBursts,
      ...ambientAi.clashes.map((c) => ({
        id: c.id,
        q: c.q,
        r: c.r,
        startMs: c.startMs,
        endMs: c.endMs,
        damageText: c.damageText,
        streakText: c.streakText,
        isMusou: false,
      })),
    ],
    [liveClashBursts, ambientAi.clashes]
  );

  const garrisonedSquads = useMemo<ReadonlyArray<GarrisonedSquadMarker>>(() => {
    const pgById = new Map(snapshot.myGenerals.map((pg) => [pg.id, pg]));
    const generalByCode = new Map(snapshot.allGenerals.map((g) => [g.code, g]));
    // A-1 단일 출처: classifySquadDeployments에서 state === "GARRISONED"인 부대만 지도 주둔 표시!
    const expSet = guestPlay.activeExpedition
      ? new Set([guestPlay.activeExpedition.squadId])
      : new Set<string>();
    const deployment = classifySquadDeployments({
      squads: snapshot.mySquads,
      activeMarches: snapshot.activeMarches,
      activeExpeditionSquadIds: expSet,
      nowMs: ambientNowMs,
    });
    const friendlyMarkers: GarrisonedSquadMarker[] = deployment.rows
      .filter((r) => r.state === "GARRISONED" && r.squad.currentQ !== null && r.squad.currentR !== null)
      .map(({ squad: sq }) => {
        const cmd = sq.commanderPgId ? pgById.get(sq.commanderPgId) : null;
        return {
          id: sq.id,
          name: sq.name,
          q: sq.currentQ as number,
          r: sq.currentR as number,
          troopsCount: sq.troopsCount,
          troopType: sq.troopType,
          commanderName: cmd?.general.name ?? null,
          commanderPortraitUrl: cmd?.general ? resolveGeneralPortraitUrl(cmd.general) : null,
          side: "FRIENDLY",
          stackCount: 1,
        };
      });

    const enemyMarkers: GarrisonedSquadMarker[] = Object.values(enemyStacksByKey)
      .map((stk) => {
        const aliveUnits = stk.units.filter((u) => u.status === "GARRISONED" && u.currentTroops > 0);
        if (aliveUnits.length === 0) return null;
        const lead = aliveUnits[0]!;
        const matchedGen = generalByCode.get(lead.commanderCode);
        const totalTroops = aliveUnits.reduce((acc, u) => acc + u.currentTroops, 0);
        return {
          id: `enemy-stack-${stk.q}-${stk.r}`,
          name: stk.label,
          q: stk.q,
          r: stk.r,
          troopsCount: totalTroops,
          commanderName: lead.commanderName,
          commanderPortraitUrl: matchedGen ? resolveGeneralPortraitUrl(matchedGen) : null,
          side: "ENEMY" as const,
          stackCount: aliveUnits.length,
        };
      })
      .filter((m): m is NonNullable<typeof m> => Boolean(m));

    const ambientMarkers: GarrisonedSquadMarker[] = ambientAi.garrisons.map((g) => ({
      id: g.id,
      name: g.factionName,
      q: g.q,
      r: g.r,
      troopsCount: g.troopsCount,
      troopType: g.troopType,
      commanderName: g.commanderName,
      commanderPortraitUrl: null,
      side: "ENEMY",
      stackCount: g.stackCount,
      accentHex: g.aiTier === "L2_WARLORD" ? "#FBBF24" : "#E879F9",
      aiRole: g.aiRole,
    }));

    return [...friendlyMarkers, ...enemyMarkers, ...ambientMarkers];
  }, [snapshot.mySquads, snapshot.activeMarches, snapshot.myGenerals, snapshot.allGenerals, enemyStacksByKey, ambientAi.garrisons, guestPlay.activeExpedition, ambientNowMs]);

  // C-9: 시즌 종료 도달 시 달성했으나 미수령한 이벤트 보상 자동 수령!
  useEffect(() => {
    if (isGuestPreview && seasonPhaseSummary.isSeasonEnded) {
      guestPlay.handleAutoClaimSeasonEndEvents();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isGuestPreview, seasonPhaseSummary.isSeasonEnded]);

  // C-12 단일 출처: 게스트 제1군 주장 체력 변동(행군·전투·탐방·회복)을 loopStamina와 동기화!
  const leadSquadCommanderStamina = useMemo(() => {
    const firstSq = snapshot.mySquads[0];
    if (!firstSq?.commanderPgId) return null;
    const cmd = snapshot.myGenerals.find((pg) => pg.id === firstSq.commanderPgId);
    return cmd ? cmd.stamina : null;
  }, [snapshot.mySquads, snapshot.myGenerals]);

  useEffect(() => {
    if (isGuestPreview && leadSquadCommanderStamina !== null && leadSquadCommanderStamina !== loopStamina) {
      setLoopStamina(leadSquadCommanderStamina);
    }
  }, [isGuestPreview, leadSquadCommanderStamina, loopStamina]);

  const { territoryCount: ownedTileCount, roadCount } = useMemo(
    () => countOwnedTilesAndRoads(snapshot.tiles, snapshot.myPlayer?.id),
    [snapshot.tiles, snapshot.myPlayer?.id]
  );

  const friendlyKeys = useMemo(() => {
    const set = new Set<string>();
    if (!snapshot.myPlayer) return set;
    for (const pt of getMainCastleFootprintCoords(relocationState.homeCoord.q, relocationState.homeCoord.r)) {
      set.add(`${pt.q},${pt.r}`);
    }
    for (const t of snapshot.tiles) {
      if (
        t.ownerPlayerId === snapshot.myPlayer.id ||
        (snapshot.myPlayer.allianceId && t.ownerAllianceId === snapshot.myPlayer.allianceId)
      ) {
        set.add(`${t.q},${t.r}`);
      }
    }
    return set;
  }, [snapshot.myPlayer, snapshot.tiles, relocationState.homeCoord]);

  // 120×120 천하결전 10주·9관문 실시간 AOI 청크 스트리밍 윈도우
  const threeLaneStreamWindow = useMemo(() => {
    const centerQ = viewportBounds
      ? Math.round((viewportBounds.minQ + viewportBounds.maxQ) / 2)
      : CHEONHA_INITIAL_FOCUS.q;
    const centerR = viewportBounds
      ? Math.round((viewportBounds.minR + viewportBounds.maxR) / 2)
      : CHEONHA_INITIAL_FOCUS.r;
    return computeCheonhaStreamWindow({ centerQ, centerR, halfSpan: 22, mapSize: 120 });
  }, [viewportBounds]);

  const relocationStorageKey = useMemo(
    () => `posmul_slg_reloc_v1_${snapshot.season.id}_${snapshot.myPlayer?.id ?? "guest"}`,
    [snapshot.season.id, snapshot.myPlayer?.id]
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = window.localStorage.getItem(relocationStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<CastleRelocationState>;
        if (parsed.homeCoord && typeof parsed.homeCoord.q === "number" && typeof parsed.homeCoord.r === "number") {
          const isLegacy3LaneDefault =
            parsed.homeCoord.q === 16 &&
            parsed.homeCoord.r === 102 &&
            (parsed.lastRelocationAtMs ?? null) === null &&
            (parsed.lastResurgenceAtMs ?? null) === null;

          if (isLegacy3LaneDefault) {
            const factionKey = loungeSelection?.factionId ?? "SHU";
            const migratedHome =
              CHEONHA_FACTION_SPAWN_COORDS[factionKey] ?? CHEONHA_MY_HOME_COORD;
            const migratedState: CastleRelocationState = {
              ...createInitialCastleRelocationState(migratedHome),
              ...parsed,
              homeCoord: migratedHome,
            };
            setRelocationState(migratedState);
            setTacticalStructures(
              buildSurroundingTacticalStructures(migratedHome.q, migratedHome.r, 0, 120)
            );
            setFocusCoord({
              q: migratedHome.q,
              r: migratedHome.r,
              centerSpan2x2: true,
              targetZoom: CHEONHA_INITIAL_FOCUS.zoom,
              nonce: Date.now(),
            });
            setWorldCameraCoord(migratedHome);
            try {
              window.localStorage.setItem(relocationStorageKey, JSON.stringify(migratedState));
            } catch {
              // ignore storage write errors
            }
          } else {
            setRelocationState({
              ...createInitialCastleRelocationState(CHEONHA_MY_HOME_COORD),
              ...parsed,
              homeCoord: { q: parsed.homeCoord.q, r: parsed.homeCoord.r },
            });
          }
        }
      }
    } catch {
      // ignore storage read errors
    }
  }, [relocationStorageKey, loungeSelection?.factionId]);

  const persistRelocationState = useCallback(
    (next: CastleRelocationState) => {
      setRelocationState(next);
      if (typeof window !== "undefined") {
        try {
          window.localStorage.setItem(relocationStorageKey, JSON.stringify(next));
        } catch {
          // ignore storage write errors
        }
      }
    },
    [relocationStorageKey]
  );

  const handleStartRelocationPlot = useCallback(
    (q: number, r: number) => {
      if (!snapshot.myPlayer) return;
      const nowMs = Date.now();
      const foundTile = snapshot.tiles.find((t) => t.q === q && t.r === r) ?? {
        q,
        r,
        terrain: "PLAIN" as const,
        ownerPlayerId: null,
      };
      const neighborTiles = snapshot.tiles.filter((t) => {
        const dq = t.q - q;
        const dr = t.r - r;
        const dist = Math.max(Math.abs(dq), Math.abs(dr), Math.abs(dq + dr));
        return dist === 1;
      });
      const check = validatePlotSite({
        tile: foundTile,
        myPlayerId: snapshot.myPlayer.id,
        state: relocationState,
        nowMs,
        neighborTiles,
      });
      if (!check.ok) {
        showToast("err", check.reason);
        return;
      }
      const next = startRelocationPlot({
        state: relocationState,
        q,
        r,
        nowMs,
        speedMultiplier: snapshot.season.speedMultiplier,
      });
      persistRelocationState(next);
      setSelectedCoord({ q, r });
      setShowFullTileDetail(false);
      showToast("ok", `(${q}, ${r})에 주성 이전 부지 건설을 시작했습니다. (30분 소요)`);
    },
    [snapshot.myPlayer, snapshot.tiles, snapshot.season.id, snapshot.season.speedMultiplier, relocationState, persistRelocationState, showToast]
  );

  const handleInstantFinishPlot = useCallback(() => {
    const next = completePlotImmediately(relocationState, Date.now());
    persistRelocationState(next);
    showToast("ok", "부지 건설이 완료되었습니다! 지금 바로 [이전]을 누를 수 있습니다.");
  }, [relocationState, persistRelocationState, showToast]);

  const handleCancelRelocationPlot = useCallback(() => {
    const next = cancelRelocationPlot(relocationState);
    persistRelocationState(next);
    setSelectedCoord(null);
    showToast("ok", "건설 중인 이전 부지를 철거했습니다.");
  }, [relocationState, persistRelocationState, showToast]);

  const handleExecuteRelocate = useCallback(() => {
    const res = executeCastleRelocation({ state: relocationState, nowMs: Date.now() });
    if (!res.ok) {
      showToast("err", res.reason);
      return;
    }
    persistRelocationState(res.nextState);
    setRelocationModalTab(null);
    setModal("NONE");
    setSelectedCoord(null);
    setFocusCoord({
      q: res.destination.q,
      r: res.destination.r,
      centerSpan2x2: true,
      targetZoom: 1.45,
      nonce: Date.now(),
    });
    setAtHomeCastleView(true);
    showToast("ok", `주성이 (${res.destination.q}, ${res.destination.r})로 이전되었습니다! (이전 쿨타임 24시간)`);
  }, [relocationState, persistRelocationState, showToast]);

  const handleExecuteResurgence = useCallback(
    (mode: ResurgenceMode, targetRegionId?: StartRegionId) => {
      const res = executeResurgence({
        state: relocationState,
        mode,
        hasAlliance: Boolean(snapshot.myPlayer?.allianceId),
        targetRegionId,
        nowMs: Date.now(),
      });
      if (!res.ok) {
        showToast("err", res.reason);
        return;
      }
      persistRelocationState(res.nextState);
      setRelocationModalTab(null);
      setModal("NONE");
      setSelectedCoord(null);
      setFocusCoord({
        q: res.destination.q,
        r: res.destination.r,
        centerSpan2x2: true,
        targetZoom: 1.45,
        nonce: Date.now(),
      });
      setAtHomeCastleView(true);
      showToast(
        "ok",
        res.enteredReorg
          ? `${res.regionName} (${res.destination.q}, ${res.destination.r})로 재기 완료! 36시간 정돈 상태에 진입했습니다.`
          : `${res.regionName} (${res.destination.q}, ${res.destination.r})로 본 지역 재기를 완료했습니다!`
      );
    },
    [relocationState, snapshot.myPlayer?.allianceId, persistRelocationState, showToast]
  );

  const threeLaneWorldPlayers = useMemo(() => {
    const base = buildCheonhaS1WorldPlayers({
      basePlayers: snapshot.players,
      myPlayer: snapshot.myPlayer,
      seasonId: snapshot.season.id,
      myHomeCoord: relocationState.homeCoord,
    });
    const template = base[0];
    if (!template) return base;
    const existingIds = new Set(base.map((p) => p.id));
    const dongPlayers = dongZhuoLords
      .filter((l) => !existingIds.has(l.id))
      .map((l) => {
        const isBlue = l.side === "BLUE";
        const roleTag = l.classRole ? `·${l.classRole}` : "";
        return {
          ...template,
          id: l.id,
          seasonId: snapshot.season.id,
          userId: l.id,
          nickname: `[${isBlue ? "연합군" : "동탁군"}${roleTag}] ${l.commanderName} Lv.${l.level}`,
          allianceId: isBlue ? (snapshot.myPlayer?.allianceId ?? "ai-alliance-han") : "ai-alliance-dongzhuo",
          colorHex: isBlue ? "#38bdf8" : "#ef4444",
          homeQ: l.baseQ,
          homeR: l.baseR,
          powerScore: l.powerScore,
          isBot: true,
        };
      });
    return [...base, ...dongPlayers];
  }, [snapshot.players, snapshot.myPlayer, snapshot.season.id, relocationState.homeCoord, dongZhuoLords]);

  const snapshotTileByKey = useMemo(
    () => new Map(snapshot.tiles.map((t) => [`${t.q},${t.r}`, t])),
    [snapshot.tiles]
  );

  const threeLaneStreamedTiles = useMemo(() => {
    const base = buildCheonhaS1StreamedTiles({
      window: threeLaneStreamWindow,
      seasonId: snapshot.season.id,
      cities: threeLaneCityEntities,
      myPlayerId: snapshot.myPlayer?.id ?? null,
      myAllianceId: snapshot.myPlayer?.allianceId ?? null,
      snapshotTileByKey,
      tacticalStructureByKey,
      myHomeCoord: relocationState.homeCoord,
      activePlotCoord: relocationState.activePlot,
    });
    const enemyEntries = Object.entries(soloEnemyTileKeys);
    if (enemyEntries.length === 0) return base;
    const seen = new Set<string>();
    const mapped = base.map((t) => {
      const key = `${t.q},${t.r}`;
      const enemyPt = soloEnemyTileKeys[key];
      if (enemyPt && t.ownerPlayerId !== snapshot.myPlayer?.id) {
        seen.add(key);
        return {
          ...t,
          ownerPlayerId: enemyPt.ownerId ?? "ai-dong-lubu",
          ownerAllianceId: "ai-alliance-dongzhuo",
          garrisonPower: enemyPt.garrisonPower ?? t.garrisonPower,
        };
      }
      return t;
    });
    for (const [key, pt] of enemyEntries) {
      if (seen.has(key)) continue;
      mapped.push({
        seasonId: snapshot.season.id,
        q: pt.q,
        r: pt.r,
        terrain: "PLAIN",
        resourceType: null,
        resourceLevel: 2,
        ownerPlayerId: pt.ownerId ?? "ai-dong-lubu",
        ownerAllianceId: "ai-alliance-dongzhuo",
        cityId: null,
        garrisonPower: pt.garrisonPower ?? 1800,
      });
    }
    return mapped;
  }, [
    // eslint-disable-next-line react-hooks/exhaustive-deps
    threeLaneStreamWindow.key,
    snapshot.season.id,
    threeLaneCityEntities,
    snapshot.myPlayer?.id,
    snapshot.myPlayer?.allianceId,
    snapshotTileByKey,
    tacticalStructureByKey,
    relocationState.homeCoord,
    relocationState.activePlot,
    soloEnemyTileKeys,
  ]);

  /** 현재 뷰포트 스트리밍 + 내 주성 주변 반경 22칸 + 전체 점령 타일 통합본 (미니맵·천하지도 누락 방지) */
  const mergedKnownThreeLaneTiles = useMemo(() => {
    const byKey = new Map<string, WorldSnapshotDto["tiles"][number]>();
    for (const t of threeLaneHomeNeighborhoodTiles) {
      byKey.set(`${t.q},${t.r}`, t);
    }
    for (const t of threeLaneStreamedTiles) {
      byKey.set(`${t.q},${t.r}`, t);
    }
    for (const t of snapshot.tiles) {
      if (t.ownerPlayerId) {
        byKey.set(`${t.q},${t.r}`, t);
      }
    }
    return Array.from(byKey.values());
  }, [threeLaneHomeNeighborhoodTiles, threeLaneStreamedTiles, snapshot.tiles]);

  const resolveThreeLaneMarchContext = useCallback(
    (q: number, r: number) => ({
      fallbackTile: resolveSingleCheonhaS1HexTile({
        q,
        r,
        seasonId: snapshot.season.id,
        cities: threeLaneCityEntities,
        myPlayerId: snapshot.myPlayer?.id ?? null,
        myAllianceId: snapshot.myPlayer?.allianceId ?? null,
        snapshotTileByKey,
        tacticalStructureByKey,
        myHomeCoord: relocationState.homeCoord,
        activePlotCoord: relocationState.activePlot,
      }),
      extraAllTiles: threeLaneStreamedTiles,
    }),
    [
      snapshot.season.id,
      threeLaneCityEntities,
      snapshot.myPlayer?.id,
      snapshot.myPlayer?.allianceId,
      snapshotTileByKey,
      tacticalStructureByKey,
      relocationState.homeCoord,
      relocationState.activePlot,
      threeLaneStreamedTiles,
    ]
  );
  const resolveThreeLaneMarchContextRef = useRef(resolveThreeLaneMarchContext);
  resolveThreeLaneMarchContextRef.current = resolveThreeLaneMarchContext;

  // 천하결전식 출진 시 자동 만충 토글 (기본 ON · 로컬 저장 유지)
  const [autoRefillOnDispatch, setAutoRefillOnDispatch] = useState<boolean>(() => {
    if (typeof window === "undefined") return true;
    const saved = window.localStorage.getItem("posmul_slg_auto_refill_dispatch");
    return saved === null ? true : saved === "1";
  });
  const toggleAutoRefillOnDispatch = useCallback(() => {
    setAutoRefillOnDispatch((prev) => {
      const next = !prev;
      if (typeof window !== "undefined") {
        window.localStorage.setItem("posmul_slg_auto_refill_dispatch", next ? "1" : "0");
      }
      showToast("ok", next ? "⚡ 출진 시 자동 만충 ON (출병 직전 자동 보충)" : "출진 시 자동 만충 OFF");
      return next;
    });
  }, [showToast]);

  // 게스트·로그인 공통 원클릭 스마트 만충 (예비병 → 부상병 치료 → 부족분 즉시 징병 1회 처리)
  const handleUnifiedSmartRefillSquad = useCallback(
    (squadId: string) => {
      if (isGuestPreview) {
        guestPlay.handleQuickRefillSquad(squadId);
        return;
      }
      const player = snapshot.myPlayer;
      const squad = snapshot.mySquads.find((s) => s.id === squadId);
      if (!player || !squad) return;
      const need = Math.max(0, squad.maxTroops - squad.troopsCount);
      if (need <= 0) {
        showToast("ok", `${squad.name}은(는) 이미 만충 상태입니다.`);
        return;
      }
      const deficit = Math.max(0, need - player.reserveTroops);
      runAction(
        async () => {
          if (deficit > 0) {
            const recRes = await recruitTroopsAction({ amount: deficit });
            if (!recRes.ok && player.reserveTroops <= 0) return recRes;
          }
          return configureSquadAction({
            squadId: squad.id,
            troopType: squad.troopType,
            formation: squad.formation ?? "BALANCED",
            commanderPgId: squad.commanderPgId,
            vice1PgId: squad.vice1PgId,
            vice2PgId: squad.vice2PgId,
            assignTroops: squad.maxTroops,
          });
        },
        `⚡ ${squad.name} 원클릭 만충 완료!`,
        () => soundEngine.playConscriptDone()
      );
    },
    [isGuestPreview, guestPlay, snapshot.myPlayer, snapshot.mySquads, runAction, showToast]
  );

  const handleUnifiedRefillAllSquads = useCallback(() => {
    if (isGuestPreview) {
      guestPlay.handleRefillAllSquads();
      return;
    }
    const player = snapshot.myPlayer;
    if (!player) return;
    const idleNeedSquads = snapshot.mySquads
      .filter((s) => s.status === "IDLE" && s.troopsCount < s.maxTroops)
      .sort((a, b) => a.slotIndex - b.slotIndex);
    if (idleNeedSquads.length === 0) {
      showToast("ok", "모든 대기 부대가 이미 만충 상태입니다.");
      return;
    }
    const totalNeed = idleNeedSquads.reduce((acc, s) => acc + (s.maxTroops - s.troopsCount), 0);
    const deficit = Math.max(0, totalNeed - player.reserveTroops);
    runAction(
      async () => {
        if (deficit > 0) {
          await recruitTroopsAction({ amount: deficit });
        }
        let lastRes: Awaited<ReturnType<typeof configureSquadAction>> = { ok: true, data: snapshot };
        for (const sq of idleNeedSquads) {
          lastRes = await configureSquadAction({
            squadId: sq.id,
            troopType: sq.troopType,
            formation: sq.formation ?? "BALANCED",
            commanderPgId: sq.commanderPgId,
            vice1PgId: sq.vice1PgId,
            vice2PgId: sq.vice2PgId,
            assignTroops: sq.maxTroops,
          });
        }
        return lastRes;
      },
      `⚡ 전 부대(${idleNeedSquads.length}개) 일괄 만충 완료!`,
      () => soundEngine.playConscriptDone()
    );
  }, [isGuestPreview, guestPlay, snapshot.myPlayer, snapshot.mySquads, runAction, showToast]);

  // 게스트·로그인(익명) 공통: 3라인 120×120 좌표(서버 40×40 DB 범위 밖) 포함 모든 점령·행군을 끊김 없이 실행
  const dispatchUnifiedMarch = useCallback(
    (
      squadId: string,
      q: number,
      r: number,
      autoReturn: boolean | undefined,
      successMsg: string,
      onSuccess?: () => void,
      onRoadOverride?: boolean,
      routeMeta?: { readonly distanceTiles: number; readonly routeLabel: string; readonly requiredStamina: number }
    ) => {
      const marchCtx = resolveThreeLaneMarchContext(q, r);
      if (isGuestPreview) {
        guestPlay.handleDispatchMarch(
          squadId,
          q,
          r,
          autoReturn,
          onSuccess,
          onRoadOverride,
          routeMeta,
          marchCtx,
          autoRefillOnDispatch
        );
        return;
      }
      const mapSize = snapshot.season.mapSize || 40;
      const isOutOfDbGrid = q < 0 || q >= mapSize || r < 0 || r >= mapSize || !snapshotTileByKey.has(`${q},${r}`);
      if (isOutOfDbGrid) {
        delete localAutoRoadChainsRef.current[squadId];
        let workingSnapshot = snapshot;
        if (autoRefillOnDispatch) {
          const refillRes = guestSmartRefillSquad(workingSnapshot, squadId);
          if (refillRes.ok && refillRes.preview.totalAdded > 0) {
            workingSnapshot = refillRes.snapshot;
          }
        }
        const roadPlan = planSequentialAutoRoadSteps({
          snapshot: workingSnapshot,
          targetQ: q,
          targetR: r,
          extraAllTiles: marchCtx.extraAllTiles,
          capturingTiles: localCapturingTilesRef.current,
          overrideHomeCoord: relocationState.homeCoord,
          maxRoadSteps: 12,
        });
        if (!roadPlan.reachable || roadPlan.steps.length === 0) {
          showToast(
            "err",
            `(${q}, ${r})까지 연결 가능한 자동 도로 경로가 없습니다. (산맥·강·타인 영지 우회 또는 12칸 이내 확인)`
          );
          return;
        }
        const isMultiStep = roadPlan.steps.length > 1;
        const firstStep = roadPlan.steps[0]!;
        const firstCtx = isMultiStep
          ? resolveThreeLaneMarchContext(firstStep.q, firstStep.r)
          : marchCtx;
        const res = guestDispatchMarch(workingSnapshot, {
          squadId,
          targetQ: firstStep.q,
          targetR: firstStep.r,
          autoReturn: isMultiStep ? false : autoReturn,
          onRoadOverride: isMultiStep ? false : onRoadOverride,
          effectiveDistanceTiles: isMultiStep ? undefined : routeMeta?.distanceTiles,
          routeLabel: isMultiStep
            ? `자동도로 1/${roadPlan.steps.length} → (${q},${r})`
            : routeMeta?.routeLabel,
          enforceAdjacencyRule: true,
          allowAutoSteppingRoad: false,
          capturingTiles: localCapturingTilesRef.current,
          overrideHomeCoord: relocationState.homeCoord,
          fallbackTile: firstCtx.fallbackTile,
          extraAllTiles: firstCtx.extraAllTiles,
          ignoreStaminaCost: devTestOptionsRef.current.infiniteStamina,
          marchSpeedMultiplierOverride: devTestOptionsRef.current.marchSpeedMultiplier,
        });
        if (res.ok) {
          const overlay = threeLaneLocalOverlayRef.current;
          const targetTileAfter = res.snapshot.tiles.find(
            (t) => t.q === firstStep.q && t.r === firstStep.r
          );
          if (targetTileAfter) {
            overlay.tilesByKey[`${firstStep.q},${firstStep.r}`] = targetTileAfter;
            persistThreeLaneOverlay(snapshot.season.id, snapshot.myPlayer?.id);
          }
          overlay.marches = [...overlay.marches.filter((m) => m.id !== res.march.id), res.march];
          overlay.marchingSquadIds.add(squadId);
          overlay.squadAutoReturnById[squadId] = isMultiStep ? false : (autoReturn ?? true);
          if (isMultiStep) {
            localAutoRoadChainsRef.current[squadId] = {
              remainingSteps: roadPlan.steps.slice(1),
              finalAutoReturn: Boolean(autoReturn),
              finalTarget: { q, r },
              totalSteps: roadPlan.steps.length,
              completedSteps: 0,
            };
          }
          setSnapshot(res.snapshot);
          soundEngine.playWarDrum();
          onSuccess?.();
          if (isMultiStep) {
            showToast(
              "ok",
              `🛣️ (${q}, ${r}) 자동 도로 개척 개시! 총 ${roadPlan.steps.length}칸 중 1/${roadPlan.steps.length} (${firstStep.q}, ${firstStep.r}) 출진 · 도착 ${res.durationSec}초 (점령 후 저레벨 토지부터 도로 자동 전환)`
            );
          } else {
            showToast(
              "ok",
              `⚔️ (${q}, ${r}) 출진 개시! 도착까지 ${res.durationSec}초 (체력 -${res.staminaSpent})`
            );
          }
        } else {
          showToast("err", res.error);
        }
        return;
      }
      setIsDispatchingMarch(true);
      void dispatchMarchAction({ squadId, targetQ: q, targetR: r, autoReturn })
        .then((res) => {
          if (res.ok) {
            setSnapshot(res.data);
            soundEngine.playWarDrum();
            onSuccess?.();
            showToast("ok", successMsg);
          } else {
            showToast("err", res.error);
          }
        })
        .catch((err) => {
          showToast("err", err instanceof Error ? err.message : "출진 처리 중 오류가 발생했습니다.");
        })
        .finally(() => {
          setIsDispatchingMarch(false);
        });
    },
    [
      isGuestPreview,
      guestPlay,
      resolveThreeLaneMarchContext,
      snapshot,
      snapshotTileByKey,
      relocationState.homeCoord,
      runAction,
      showToast,
    ]
  );

  const handleAbortLocalTileCapture = useCallback(
    (tileKey: string) => {
      const abortedCap = localCapturingTilesRef.current[tileKey];
      if (abortedCap) {
        delete localAutoRoadChainsRef.current[abortedCap.squadId];
      }
      const res = guestAbortTileCapture({
        snapshot,
        capturingTiles: localCapturingTilesRef.current,
        tileKey,
        overrideHomeCoord: relocationState.homeCoord,
        nowMs: Date.now(),
      });
      if (!res.ok) {
        showToast("err", res.message);
        return;
      }
      const overlay = threeLaneLocalOverlayRef.current;
      const remainingLocalMarches = res.snapshot.activeMarches.filter((m) => m.id.startsWith("guest-"));
      overlay.marches = remainingLocalMarches;
      overlay.marchingSquadIds = new Set(remainingLocalMarches.map((m) => m.squadId));
      const nextCapCoords: Record<string, { readonly q: number; readonly r: number }> = {};
      for (const cap of Object.values(res.capturingTiles)) {
        nextCapCoords[cap.squadId] = { q: cap.q, r: cap.r };
      }
      overlay.capturingSquadCoords = nextCapCoords;
      localCapturingTilesRef.current = res.capturingTiles;
      setLocalCapturingTiles(res.capturingTiles);
      setSnapshot(res.snapshot);
      showToast("ok", res.message);
    },
    [snapshot, relocationState.homeCoord, showToast]
  );

  // 로그인/익명 세션에서 3라인 확장 좌표로 출진한 모든 로컬 행군(출진·쌍검 교전·타일 점령 타이머·귀환) 정통 SLG 실시간 정산
  const hasLocalThreeLaneActivity =
    !isGuestPreview &&
    (snapshot.activeMarches.some((m) => m.id.startsWith("guest-")) ||
      Object.keys(localCapturingTiles).length > 0);
  useEffect(() => {
    if (!hasLocalThreeLaneActivity) return;
    return subscribeSharedClock(() => {
      const nowMs = Date.now();
      setSnapshot((prev) => {
        const hasLocalMarches = prev.activeMarches.some((m) => m.id.startsWith("guest-"));
        let workingCapturing = localCapturingTilesRef.current;
        const hasCapturing = Object.keys(workingCapturing).length > 0;
        if (!hasLocalMarches && !hasCapturing) return prev;

        let workingSnapshot = prev;
        let changed = false;
        const newFloatTexts: Array<ReturnType<typeof guestTickCapturingTiles>["floatingTexts"][number]> = [];
        const mergedTilePatches: Record<string, Partial<WorldSnapshotDto["tiles"][number]>> = {};
        const mergedCityPatches: Record<string, { readonly currentDurability: number; readonly garrisonPower: number; readonly ownerPlayerId?: string | null; readonly status?: WorldSnapshotDto["cities"][number]["status"]; readonly occupiedAt?: string | null }> = {};

        if (hasLocalMarches) {
          const resolved = guestResolveArrivedMarches({
            snapshot: workingSnapshot,
            tilePatches: {},
            cityPatches: {},
            squadStreaks: {},
            capturingTiles: workingCapturing,
            enableClashAndCapturePhases: true,
            overrideHomeCoord: relocationState.homeCoord,
            instantCapture: devTestOptionsRef.current.instantCapture,
            nowMs,
          });
          if (resolved.changed) {
            changed = true;
            workingSnapshot = resolved.snapshot;
            workingCapturing = resolved.capturingTiles;
            Object.assign(mergedTilePatches, resolved.tilePatches);
            for (const [cityId, patch] of Object.entries(resolved.cityPatches)) {
              const updatedCity = workingSnapshot.cities.find((c) => c.id === cityId);
              mergedCityPatches[cityId] = {
                currentDurability: patch.currentDurability ?? updatedCity?.currentDurability ?? 0,
                garrisonPower: patch.garrisonPower ?? updatedCity?.garrisonPower ?? 0,
                ...(patch.ownerPlayerId !== undefined ? { ownerPlayerId: patch.ownerPlayerId } : {}),
                ...(patch.status !== undefined ? { status: patch.status } : {}),
                ...(patch.occupiedAt !== undefined ? { occupiedAt: patch.occupiedAt } : {}),
              };
            }
            if (resolved.floatingTexts.length > 0) newFloatTexts.push(...resolved.floatingTexts);
            for (const alert of resolved.battleStartedAlerts) {
              soundEngine.playSwordClash();
              showToast("ok", alert.text);
            }
            for (const ev of resolved.events) {
              if (ev.outcome === "VICTORY") {
                soundEngine.playFanfare(false);
                showToast("ok", ev.summaryToast || `🚩 (${ev.targetQ}, ${ev.targetR}) 수비군 격파! 점령을 시작합니다.`);
              } else {
                delete localAutoRoadChainsRef.current[ev.squadId];
                soundEngine.playSwordClash();
                showToast("err", ev.summaryToast || `⚔️ (${ev.targetQ}, ${ev.targetR}) 교전 패배 — 부대가 복귀합니다.`);
              }
            }
          }
        }

        if (Object.keys(workingCapturing).length > 0) {
          const prevCapturingBySquad = new Map<string, string>();
          for (const [tk, cap] of Object.entries(workingCapturing)) {
            prevCapturingBySquad.set(cap.squadId, tk);
          }
          const capTick = guestTickCapturingTiles({
            snapshot: workingSnapshot,
            tilePatches: {},
            squadStreaks: {},
            capturingTiles: workingCapturing,
            overrideHomeCoord: relocationState.homeCoord,
            nowMs,
          });
          if (capTick.changed) {
            changed = true;
            workingSnapshot = capTick.snapshot;
            workingCapturing = capTick.capturingTiles;
            Object.assign(mergedTilePatches, capTick.tilePatches);
            if (capTick.floatingTexts.length > 0) newFloatTexts.push(...capTick.floatingTexts);
            if (capTick.clashStarted) {
              soundEngine.playSwordClash();
              soundEngine.playWarDrum();
            }
            if (capTick.captureCompletedCount > 0) {
              soundEngine.playFanfare(false);
            }
            for (const n of capTick.notifications) {
              showToast(n.type, n.text);
            }
            if (capTick.captureCompletedCount > 0) {
              const stillCapturingSquadIds = new Set(
                Object.values(workingCapturing).map((c) => c.squadId)
              );
              for (const [sqId, completedKey] of prevCapturingBySquad.entries()) {
                if (stillCapturingSquadIds.has(sqId)) continue;
                const chain = localAutoRoadChainsRef.current[sqId];
                if (!chain) continue;
                const sq = workingSnapshot.mySquads.find((s) => s.id === sqId);
                if (!sq || sq.status !== "GARRISONED") {
                  delete localAutoRoadChainsRef.current[sqId];
                  continue;
                }
                chain.completedSteps += 1;
                const excludeKeys = new Set<string>(Object.keys(workingCapturing));
                excludeKeys.add(`${chain.finalTarget.q},${chain.finalTarget.r}`);
                const finalTargetCtx = resolveThreeLaneMarchContextRef.current(
                  chain.finalTarget.q,
                  chain.finalTarget.r
                );
                const finalTargetLevel =
                  finalTargetCtx.fallbackTile?.resourceLevel ??
                  workingSnapshot.tiles.find(
                    (t) => t.q === chain.finalTarget.q && t.r === chain.finalTarget.r
                  )?.resourceLevel ??
                  0;
                const conv = convertLowestLevelTileToRoad({
                  snapshot: workingSnapshot,
                  excludeKeys,
                  preferredKey: completedKey,
                  overrideHomeCoord: relocationState.homeCoord,
                  onlyWhenCapFullOrLowerThanLevel: finalTargetLevel,
                });
                if (conv.converted) {
                  workingSnapshot = conv.snapshot;
                  mergedTilePatches[conv.tileKey] = {
                    ...(mergedTilePatches[conv.tileKey] ?? {}),
                    ...conv.patch,
                  };
                  showToast("ok", conv.message);
                }
                if (chain.remainingSteps.length > 0) {
                  const nextStep = chain.remainingSteps[0]!;
                  const isLastStep = chain.remainingSteps.length === 1;
                  const nextCtx = resolveThreeLaneMarchContextRef.current(nextStep.q, nextStep.r);
                  const nextRes = guestDispatchMarch(workingSnapshot, {
                    squadId: sqId,
                    targetQ: nextStep.q,
                    targetR: nextStep.r,
                    autoReturn: isLastStep ? chain.finalAutoReturn : false,
                    enforceAdjacencyRule: true,
                    allowAutoSteppingRoad: false,
                    capturingTiles: workingCapturing,
                    overrideHomeCoord: relocationState.homeCoord,
                    routeLabel: `자동도로 ${chain.completedSteps + 1}/${chain.totalSteps} → (${chain.finalTarget.q},${chain.finalTarget.r})`,
                    fallbackTile: nextCtx.fallbackTile,
                    extraAllTiles: nextCtx.extraAllTiles,
                    ignoreStaminaCost: devTestOptionsRef.current.infiniteStamina,
                    marchSpeedMultiplierOverride: devTestOptionsRef.current.marchSpeedMultiplier,
                    nowMs,
                  });
                  if (nextRes.ok) {
                    workingSnapshot = nextRes.snapshot;
                    const stepTileAfter = nextRes.snapshot.tiles.find(
                      (t) => t.q === nextStep.q && t.r === nextStep.r
                    );
                    if (stepTileAfter) {
                      mergedTilePatches[`${nextStep.q},${nextStep.r}`] = stepTileAfter;
                    }
                    threeLaneLocalOverlayRef.current.squadAutoReturnById[sqId] = isLastStep
                      ? chain.finalAutoReturn
                      : false;
                    chain.remainingSteps = chain.remainingSteps.slice(1);
                    if (chain.remainingSteps.length === 0) {
                      delete localAutoRoadChainsRef.current[sqId];
                    }
                    soundEngine.playWarDrum();
                    showToast(
                      "ok",
                      `🛣️ 자동 도로 연결 ${chain.completedSteps + 1}/${chain.totalSteps}: (${nextStep.q}, ${nextStep.r}) 출진! (도착 ${nextRes.durationSec}초)`
                    );
                  } else {
                    delete localAutoRoadChainsRef.current[sqId];
                    showToast(
                      "err",
                      `🛣️ 자동 도로 연결 중단 (${nextStep.q}, ${nextStep.r}): ${nextRes.error}`
                    );
                  }
                } else {
                  delete localAutoRoadChainsRef.current[sqId];
                }
              }
            }
          }
        }

        if (!changed) return prev;

        const overlay = threeLaneLocalOverlayRef.current;
        const remainingLocalMarches = workingSnapshot.activeMarches.filter((m) =>
          m.id.startsWith("guest-")
        );
        overlay.marches = remainingLocalMarches;
        overlay.marchingSquadIds = new Set(remainingLocalMarches.map((m) => m.squadId));
        for (const sq of workingSnapshot.mySquads) {
          overlay.squadTroopsById[sq.id] = sq.troopsCount;
        }
        for (const g of workingSnapshot.myGenerals) {
          const prevProg = overlay.generalProgressById[g.id];
          if (!prevProg || g.level > prevProg.level || (g.level === prevProg.level && g.exp >= prevProg.exp)) {
            overlay.generalProgressById[g.id] = { level: g.level, exp: g.exp };
          }
        }
        if (workingSnapshot.myBattleReports.length > 0) {
          const seenIds = new Set<string>();
          const mergedLocalReports: WorldSnapshotDto["myBattleReports"] = [];
          for (const rep of [...workingSnapshot.myBattleReports, ...overlay.battleReports]) {
            if (seenIds.has(rep.id)) continue;
            seenIds.add(rep.id);
            mergedLocalReports.push(rep);
            if (mergedLocalReports.length >= 30) break;
          }
          overlay.battleReports = mergedLocalReports;
        }
        const nextCapCoords: Record<string, { readonly q: number; readonly r: number }> = {};
        for (const cap of Object.values(workingCapturing)) {
          nextCapCoords[cap.squadId] = { q: cap.q, r: cap.r };
        }
        overlay.capturingSquadCoords = nextCapCoords;
        for (const [tk, patch] of Object.entries(mergedTilePatches)) {
          const updatedTile = workingSnapshot.tiles.find((t) => `${t.q},${t.r}` === tk);
          if (updatedTile) overlay.tilesByKey[tk] = { ...updatedTile, ...patch };
        }
        for (const [cityId, patch] of Object.entries(mergedCityPatches)) {
          overlay.citiesById[cityId] = patch;
        }
        persistThreeLaneOverlay(workingSnapshot.season.id, workingSnapshot.myPlayer?.id);

        localCapturingTilesRef.current = workingCapturing;
        setLocalCapturingTiles(workingCapturing);
        if (newFloatTexts.length > 0) {
          setLocalFloatingTexts((curr) => [...curr.filter((ft) => ft.endMs > nowMs), ...newFloatTexts]);
        }
        // 로그인 세션의 자원·금화는 서버 DB 스냅샷을 단일 출처로 유지해 로컬 틱 직후 50,000 점프·롤백 현상 방지
        return {
          ...workingSnapshot,
          myPlayer: prev.myPlayer,
        };
      });
    }, 500);
  }, [hasLocalThreeLaneActivity, relocationState.homeCoord, showToast]);

  // 로그인 세션(3라인 월드) 실시간 체력 자동 회복 틱 (본성/막사 분당 +30, 야외 주둔 분당 +10 · DEV 배속 연동)
  const hasRecoverableLoggedInGeneral =
    !isGuestPreview && snapshot.myGenerals.some((g) => (g.stamina ?? 100) < 100);
  useEffect(() => {
    if (!hasRecoverableLoggedInGeneral) return;
    localStaminaTickMsRef.current = Date.now();
    return subscribeSharedClock(() => {
      const nowMs = Date.now();
      const elapsedSec = Math.max(0, (nowMs - localStaminaTickMsRef.current) / 1000);
      if (elapsedSec < 0.8) return;
      localStaminaTickMsRef.current = nowMs;
      setSnapshot((prev) => {
        const effectiveMult = Math.max(
          1,
          (prev.season.speedMultiplier ?? 1) * devTestOptionsRef.current.staminaRecoveryMultiplier
        );
        const stamRes = guestTickStaminaRecovery({
          snapshot: prev,
          elapsedSec,
          carryByGeneralId: localStaminaCarryRef.current,
          staminaRecoveryMultiplier: effectiveMult,
          overrideHomeCoord: relocationState.homeCoord,
        });
        localStaminaCarryRef.current = stamRes.carryByGeneralId;
        return stamRes.changed ? stamRes.snapshot : prev;
      });
    }, 1000);
  }, [hasRecoverableLoggedInGeneral, relocationState.homeCoord]);

  const selectedTile = useMemo(() => {
    if (!selectedCoord) return null;
    return resolveSingleCheonhaS1HexTile({
      q: selectedCoord.q,
      r: selectedCoord.r,
      seasonId: snapshot.season.id,
      cities: threeLaneCityEntities,
      myPlayerId: snapshot.myPlayer?.id ?? null,
      myAllianceId: snapshot.myPlayer?.allianceId ?? null,
      snapshotTileByKey,
      tacticalStructureByKey,
      myHomeCoord: relocationState.homeCoord,
      activePlotCoord: relocationState.activePlot,
    });
  }, [
    selectedCoord,
    snapshot.season.id,
    threeLaneCityEntities,
    snapshot.myPlayer?.id,
    snapshot.myPlayer?.allianceId,
    snapshotTileByKey,
    tacticalStructureByKey,
    relocationState.homeCoord,
    relocationState.activePlot,
  ]);

  const selectedCity = useMemo(() => {
    if (!selectedCoord) return null;
    return findOccupyingCity(selectedCoord.q, selectedCoord.r, threeLaneCityEntities);
  }, [selectedCoord, threeLaneCityEntities]);

  const selectedCityCenterTile = useMemo(() => {
    if (!selectedCity) return null;
    return resolveSingleCheonhaS1HexTile({
      q: selectedCity.centerQ,
      r: selectedCity.centerR,
      seasonId: snapshot.season.id,
      cities: threeLaneCityEntities,
      myPlayerId: snapshot.myPlayer?.id ?? null,
      myAllianceId: snapshot.myPlayer?.allianceId ?? null,
      snapshotTileByKey,
      tacticalStructureByKey,
    });
  }, [
    selectedCity,
    snapshot.season.id,
    threeLaneCityEntities,
    snapshot.myPlayer?.id,
    snapshot.myPlayer?.allianceId,
    snapshotTileByKey,
    tacticalStructureByKey,
  ]);

  // 2×2 유저/AI 주성 어느 칸을 클릭해도 해당 군주 본성 영지로 매핑!
  const selectedHomeOwner = useMemo(() => {
    if (!selectedCoord || selectedCity) return null;
    return findOccupyingHomeCastle(selectedCoord.q, selectedCoord.r, threeLaneWorldPlayers);
  }, [selectedCoord, selectedCity, threeLaneWorldPlayers]);

  const isAdjacentToSelectedCity = useMemo(() => {
    if (!selectedCity) return false;
    return isFriendlyAdjacentToCityFootprint(selectedCity, friendlyKeys);
  }, [selectedCity, friendlyKeys]);

  const previewRoadSteps = useMemo(() => {
    if (!snapshot.myPlayer || !selectedCoord) return [];
    const target = selectedCityCenterTile ?? selectedTile ?? tileMap.get(`${selectedCoord.q},${selectedCoord.r}`);
    if (!target) return [];
    if (selectedCity && isAdjacentToSelectedCity) return [];
    if (!selectedCity && target.ownerPlayerId === snapshot.myPlayer.id) return [];
    const res = findAutoRoadPath({
      allTiles: threeLaneStreamedTiles,
      friendlyTileKeys: friendlyKeys,
      targetQ: target.q,
      targetR: target.r,
      maxRoadSteps: 12,
    });
    return res.reachable ? res.roadSteps : [];
  }, [
    snapshot.myPlayer,
    threeLaneStreamedTiles,
    selectedCoord,
    selectedCity,
    selectedCityCenterTile,
    selectedTile,
    isAdjacentToSelectedCity,
    friendlyKeys,
    tileMap,
  ]);

  const autoReplaceVictim = useMemo(() => {
    if (!snapshot.myPlayer || !(snapshot.myPlayer.autoAbandonLowest ?? true)) return null;
    if (ownedTileCount < snapshot.myPlayer.fameMaxTiles) return null;
    return findLowestAbandonableTile({ allTiles: snapshot.tiles, player: snapshot.myPlayer, squads: snapshot.mySquads });
  }, [snapshot.myPlayer, snapshot.tiles, snapshot.mySquads, ownedTileCount]);

  const { claimableChronicles, aliveBossCount } = useMemo(() => {
    const evaluated = evaluateChronicles({
      tiles: snapshot.tiles,
      cities: snapshot.cities,
      alliances: snapshot.alliances,
      bosses: snapshot.worldBosses,
      claimedChronicles: snapshot.myPlayer?.claimedChronicles ?? [],
    });
    return {
      claimableChronicles: evaluated.filter((c) => c.canClaim).length,
      aliveBossCount: snapshot.worldBosses.filter((b) => b.status === "ALIVE").length,
    };
  }, [snapshot.tiles, snapshot.cities, snapshot.alliances, snapshot.worldBosses, snapshot.myPlayer?.claimedChronicles]);

  const chronicleBadgeCount = claimableChronicles > 0 ? claimableChronicles : aliveBossCount;

  const selectedBoss = selectedTile ? bossByCoord.get(`${selectedTile.q},${selectedTile.r}`) ?? null : null;
  const selectedOwner = selectedHomeOwner
    ? selectedHomeOwner
    : selectedTile?.ownerPlayerId
      ? playersById.get(selectedTile.ownerPlayerId) ?? null
      : null;

  const focusMap = useCallback((q: number, r: number, targetZoom?: number, centerSpan2x2?: boolean) => {
    const isMyHome =
      q === relocationState.homeCoord.q && r === relocationState.homeCoord.r;
    setFocusCoord({
      q,
      r,
      targetZoom,
      centerSpan2x2: centerSpan2x2 ?? isMyHome,
      nonce: Date.now(),
    });
    setSelectedCoord({ q, r });
    if (targetZoom === undefined) {
      setAtHomeCastleView(false);
    }
  }, [relocationState.homeCoord.q, relocationState.homeCoord.r]);

  const siegeArena = useSiegeBowlingArena({
    myPlayer: snapshot.myPlayer,
    myGenerals: snapshot.myGenerals,
    cities: snapshot.cities,
    tiles: snapshot.tiles,
    onFocusCoord: (q, r) => setFocusCoord({ q, r, nonce: Date.now() }),
    onZoomTo: (zoom) => setZoomCommand({ targetZoom: zoom, nonce: Date.now() }),
    onToast: showToast,
  });

  const handleStartRoadConstruction = useCallback(
    (opt: RoadEngineerPlanOption) => {
      const now = Date.now();
      const woodCost = opt.woodCost;
      const stoneCost = opt.stoneCost;
      const ironCost = opt.ironCost;
      setLoopSelectedRoad(opt);
      setLoopMidDecisionNote(null);
      if (isGuestPreview) {
        guestPlay.syncLoopResourceDelta({ wood: -woodCost, stone: -stoneCost, iron: -ironCost });
      } else {
        setLoopResourceDelta((prev) => ({
          ...prev,
          wood: prev.wood - woodCost,
          stone: prev.stone - stoneCost,
          iron: prev.iron - ironCost,
        }));
      }
      setLoopLastResourceReceipt(
        `공성 도로 건설 소비(${opt.label}): 목재 -${woodCost.toLocaleString()} · 석재 -${stoneCost.toLocaleString()} · 철광 -${ironCost.toLocaleString()}`
      );
      siegeArena.visualizeSecondChainStage("ROAD_BUILDING");
      setLoopPhaseEndsAtMs(now + opt.buildDurationSec * 1000);
      setLoopStep("SECOND_CHAIN_ROAD_BUILDING");
      if (loopTimerRef.current !== null) window.clearTimeout(loopTimerRef.current);
      loopTimerRef.current = window.setTimeout(() => {
        setLoopPhaseEndsAtMs(null);
        setLoopBuiltRoadCount((prev) => Math.max(prev, 4));
        if (isGuestPreview) guestPlay.syncLoopRoadBuild(4);
        recordPmpHookSource("ROAD_BUILD", `공성 도로 4칸 개척 완성 (${opt.label})`);
        siegeArena.visualizeSecondChainStage("ROAD_DONE");
        showToast("ok", "✓ 공성 도로 4칸 완성! 상단 헤더 도로 4/16이 갱신되었습니다.");
      }, opt.buildDurationSec * 1000);
    },
    [siegeArena, showToast]
  );

  const handleStartConvoyAndAmbush = useCallback(
    (opt: ConvoyEscortOption) => {
      const now = Date.now();
      const ramCraft = SIEGE_DAY2_SINK_COSTS.RAM_CRAFT_PER_UNIT;
      const totalFood = ramCraft.food + opt.supplyFoodCost;
      const totalWood = ramCraft.wood + opt.supplyWoodCost;
      const totalIron = ramCraft.iron + opt.supplyIronCost;
      const totalStone = ramCraft.stone;
      setLoopSelectedEscort(opt);
      setLoopStamina((prev) => Math.max(0, prev - opt.staminaExtraCost));
      if (isGuestPreview) {
        guestPlay.syncLoopResourceDelta({
          food: -totalFood,
          wood: -totalWood,
          iron: -totalIron,
          stone: -totalStone,
        });
      } else {
        setLoopResourceDelta((prev) => ({
          food: prev.food - totalFood,
          wood: prev.wood - totalWood,
          iron: prev.iron - totalIron,
          stone: prev.stone - totalStone,
        }));
      }
      setLoopLastResourceReceipt(
        `충차 제작+호위 보급(${opt.label}): 식량 -${totalFood.toLocaleString()} · 목재 -${totalWood.toLocaleString()} · 철광 -${totalIron.toLocaleString()} · 석재 -${totalStone.toLocaleString()}`
      );
      setLoopMidDecisionNote(null);
      setLoopAmbushCleared(false);
      siegeArena.visualizeSecondChainStage("CONVOY_AMBUSH");
      const ambushSec = opt.escortSquadCount === 0 ? 22 : opt.escortSquadCount >= 4 ? 14 : 18;
      setLoopPhaseEndsAtMs(now + ambushSec * 1000);
      setLoopStep("SECOND_CHAIN_AMBUSH");
      showToast("ok", `⚠️ 병목 관문 AI 습격 예고(${ambushSec}초)! 대기 중 정찰·증원·우회로 충차를 방어하세요!`);
      if (loopTimerRef.current !== null) window.clearTimeout(loopTimerRef.current);
      loopTimerRef.current = window.setTimeout(() => {
        // A-6 & A-4: 병목 습격 격파 성공 문구 표시 후 플레이어가 다음 버튼 클릭 시 성벽 1틱 공방으로 이동!
        setLoopPhaseEndsAtMs(null);
        setLoopAmbushCleared(true);
        if (isGuestPreview) guestPlay.recordConvoyEscort();
        recordPmpHookSource("CONVOY_ESCORT", `충차 호위 · 관문 병목 AI 습격 격파 (${opt.label})`);
        soundEngine.playFanfare(false);
        showToast("ok", "🏆 관문 병목 AI 습격 격파 성공! [다음: 성벽 1틱 공방 돌입]을 눌러 진행하세요!");
      }, ambushSec * 1000);
    },
    [siegeArena, showToast]
  );

  const handleProceedToOneTick = useCallback(() => {
    setLoopOneTickFeedback(null);
    siegeArena.visualizeSecondChainStage("ONE_TICK_LOCKED");
    setLoopStep("SECOND_CHAIN_ONE_TICK");
  }, [siegeArena]);

  const handleFinishCurrentPhaseNow = useCallback(() => {
    if (loopTimerRef.current !== null) {
      window.clearTimeout(loopTimerRef.current);
      loopTimerRef.current = null;
    }
    if (loopStep === "MARCHING_AND_BATTLE" || loopStep === "REDEPLOY_BATTLE") {
      resolveCurrentLoopBattle();
      return;
    }
    if (loopStep === "SECOND_CHAIN_ROAD_BUILDING") {
      setLoopPhaseEndsAtMs(null);
      setLoopBuiltRoadCount((prev) => Math.max(prev, 4));
      if (isGuestPreview) guestPlay.syncLoopRoadBuild(4);
      recordPmpHookSource("ROAD_BUILD", "공성 도로 4칸 완공 확인");
      siegeArena.visualizeSecondChainStage("ROAD_DONE");
      showToast("ok", "✓ 공성 도로 4칸 완성! 상단 헤더 도로 4/16이 갱신되었습니다.");
      return;
    }
    if (loopStep === "SECOND_CHAIN_AMBUSH") {
      setLoopPhaseEndsAtMs(null);
      setLoopAmbushCleared(true);
      if (isGuestPreview) guestPlay.recordConvoyEscort();
      recordPmpHookSource("CONVOY_ESCORT", "관문 병목 AI 습격 격파 및 충차 호위 완주");
      soundEngine.playFanfare(false);
      showToast("ok", "🏆 관문 병목 AI 습격 격파 성공! [다음: 성벽 1틱 공방 돌입]을 눌러 진행하세요!");
    }
  }, [loopStep, resolveCurrentLoopBattle, siegeArena, showToast]);

  const handleTriggerAiTick = useCallback(
    async (silent = false) => {
      try {
        const res = await fetch("/api/cron/ai-tick", { method: "POST" });
        const data = (await res.json()) as {
          ok?: boolean;
          skipped?: boolean;
          actionsExecuted?: number;
          notes?: string[];
          error?: string;
        };
        if (data.ok && !data.skipped) {
          await refreshWorld();
          if (!silent) {
            const summary =
              data.notes && data.notes.length > 0
                ? data.notes[0]
                : `AI 군벌 ${data.actionsExecuted ?? 0}개 행동 실행 완료!`;
            showToast("ok", `⚔️ [AI 군단 진군] ${summary}`);
          }
        } else if (!silent && data.skipped) {
          showToast("ok", "AI 군단이 방금 행동했습니다. 잠시 후 다시 시도하세요.");
        }
      } catch {
        if (!silent) showToast("err", "AI 틱 실행 중 네트워크 오류가 발생했습니다.");
      }
    },
    [refreshWorld, showToast]
  );

  // 10x/30x 고속 테스트 배속 시 35초마다 살아있는 AI 군벌 자동 진군!
  useEffect(() => {
    if (snapshot.season.isTestSandbox === false) return;
    if ((snapshot.season.speedMultiplier ?? 1) < 10) return;
    return subscribeSharedClock(() => {
      void handleTriggerAiTick(true);
    }, 35_000);
  }, [snapshot.season.isTestSandbox, snapshot.season.speedMultiplier, handleTriggerAiTick]);

  const handleSpawnEnemyGarrisonAt = useCallback(
    (q: number, r: number, difficulty: "STANDARD" | "ELITE" = "STANDARD") => {
      const key = `${q},${r}`;
      const stack = createAiGarrisonDefenseStack({ q, r, difficulty });
      persistStacks({ ...enemyStacksByKey, [key]: stack });
      setFocusCoord({ q, r, nonce: Date.now() });
      setSelectedCoord({ q, r });
      showToast("ok", `🛡️ (${q}, ${r})에 ${stack.label}이 집결했습니다! 부대를 돌격시켜 연참 돌파에 도전하세요!`);
    },
    [enemyStacksByKey, persistStacks, showToast]
  );

  const handleSpawnFrontlineEnemyGarrison = useCallback(() => {
    if (!snapshot.myPlayer) {
      showToast("err", "먼저 군주를 생성해 주세요.");
      return;
    }
    const best = findBestFrontlineGarrisonCoord({
      tiles: threeLaneHomeNeighborhoodTiles,
      myPlayerId: snapshot.myPlayer.id,
      homeQ: relocationState.homeCoord.q,
      homeR: relocationState.homeCoord.r,
    });
    if (!best) {
      showToast("err", "적 주둔 방어선을 배치할 인접 전선 타일을 찾지 못했습니다.");
      return;
    }
    handleSpawnEnemyGarrisonAt(best.q, best.r, "STANDARD");
  }, [snapshot.myPlayer, threeLaneHomeNeighborhoodTiles, relocationState.homeCoord.q, relocationState.homeCoord.r, handleSpawnEnemyGarrisonAt, showToast]);

  const handleBreakthroughStack = useCallback(
    (squadId: string, q: number, r: number) => {
      const key = `${q},${r}`;
      const stack = enemyStacksByKey[key];
      if (!stack || !snapshot.myPlayer) return;
      const squad = snapshot.mySquads.find((s) => s.id === squadId);
      if (!squad) return;
      const pgById = new Map(snapshot.myGenerals.map((pg) => [pg.id, pg]));
      const generalByCode = new Map(snapshot.allGenerals.map((g) => [g.code, g]));
      const myMembers = [squad.commanderPgId, squad.vice1PgId, squad.vice2PgId]
        .map((id) => (id ? pgById.get(id) : undefined))
        .filter((pg): pg is NonNullable<typeof pg> => Boolean(pg));
      if (myMembers.length === 0) {
        showToast("err", "부대에 주장이 배치되어 있지 않습니다.");
        return;
      }

      const leadPg = myMembers[0]!;
      const leadName = leadPg.general.name;
      const leadPortrait = resolveGeneralPortraitUrl(leadPg.general);
      const originQ =
        squad.status === "GARRISONED" && squad.currentQ !== null ? squad.currentQ : relocationState.homeCoord.q;
      const originR =
        squad.status === "GARRISONED" && squad.currentR !== null ? squad.currentR : relocationState.homeCoord.r;

      const res = simulateGarrisonBreakthrough({
        stack,
        squadName: squad.name,
        troopType: squad.troopType,
        formation: squad.formation ?? "BALANCED",
        troops: Math.max(1500, squad.troopsCount),
        myMembers,
      });

      // 이전 연참 연출 타이머 정리 후 지도 위 실시간 돌격 → 연참 충돌 → 패배 적군 집으로 귀환 타임라인 실행!
      for (const id of actionTimersRef.current) window.clearTimeout(id);
      actionTimersRef.current = [];
      setSelectedCoord(null);
      setBreakthroughResult(null);
      setFocusCoord({ q, r, nonce: Date.now() });

      const t0 = Date.now();
      const chargeMs = 1350;
      const boutStepMs = 950;
      const enemyRetreatMs = 3400;
      const myReturnMs = 2000;

      // 1) T=0~1.35s: 아군 황금 돌격 화살표 + 부대 이동! (화면 전체 팝업 없이 인-월드 연출만!)
      soundEngine.playMarchCavalry();
      const chargeArrowId = `charge-${t0}`;
      setLiveMarchArrows((prev) => [
        ...prev.filter((e) => e.endMs > t0),
        {
          id: chargeArrowId,
          kind: "ATTACK_CHARGE",
          originQ,
          originR,
          targetQ: q,
          targetR: r,
          startMs: t0,
          endMs: t0 + chargeMs,
          commanderName: leadName,
          portraitUrl: leadPortrait,
          badgeText: `⚔ ${leadName} 전속 돌격!`,
        },
      ]);

      // 2) T=1.35s + i*0.95s: 각 연전마다 쌍검 불꽃 충돌 + 적 주둔 수 실시간 감소 + 패배 적군 본성으로 귀환 화살표 발사!!
      let runningStack: TileGarrisonStack = stack;
      let runningWins = 0;

      res.bouts.forEach((bout, idx) => {
        const delay = chargeMs + idx * boutStepMs;
        const timerId = window.setTimeout(() => {
          const now = Date.now();
          const unitSpec = stack.units.find((u) => u.id === bout.enemyUnitId);
          const enemyGen = unitSpec ? generalByCode.get(unitSpec.commanderCode) : null;
          const enemyPortrait = enemyGen ? resolveGeneralPortraitUrl(enemyGen) : null;

          if (bout.enemySentHome) {
            runningWins += 1;
          }

          const isGrandMusou =
            (bout.enemySentHome && runningWins >= 3) ||
            (idx === res.bouts.length - 1 && res.fullyCleared);

          const clashText = !bout.enemySentHome
            ? `${bout.boutIndex}차전 교착!`
            : idx === res.bouts.length - 1 && res.fullyCleared
              ? "👑 천하무쌍(天下無雙)!!"
              : runningWins >= 4
                ? `⚡ ${runningWins}연참! 파죽지세!!`
                : runningWins === 3
                  ? "🔥 3연참! 일기당천!!"
                  : runningWins === 2
                    ? "💥 2연참! 연전연승!"
                    : `⚔️ 선봉 [${bout.enemyCommanderName}] 격파!`;

          // 사운드: 3연참+ / 천하무쌍은 북+팡파레, 일반 격파는 칼격돌!
          soundEngine.playSwordClash();
          if (isGrandMusou) {
            soundEngine.playWarDrum();
            soundEngine.playLevelupChime();
          }

          // 타일 위 쌍검 불꽃 + 떠오르는 연참 텍스트
          setLiveClashBursts((prev) => [
            ...prev.filter((c) => c.endMs > now),
            {
              id: `clash-${now}-${idx}`,
              q,
              r,
              startMs: now,
              endMs: now + 920,
              damageText: `-${(bout.enemyTroopsBefore - bout.enemyTroopsAfter).toLocaleString()}`,
              streakText: clashText,
              isMusou: isGrandMusou,
            },
          ]);

          // 맵 위 적 주둔 스택 실시간 1부대씩 차감 + 패배 적군 본성으로 빨간 귀환 화살표 비행!!
          runningStack = {
            ...runningStack,
            units: runningStack.units.map((u) =>
              u.id === bout.enemyUnitId
                ? {
                    ...u,
                    currentTroops: bout.enemyTroopsAfter,
                    status: bout.enemySentHome ? "SENT_HOME" : "GARRISONED",
                  }
                : u
            ),
          };
          const aliveLeft = runningStack.units.filter(
            (u) => u.status === "GARRISONED" && u.currentTroops > 0
          ).length;
          const nextMap = { ...enemyStacksByKey };
          if (aliveLeft > 0) nextMap[key] = runningStack;
          else delete nextMap[key];
          persistStacks(nextMap);

          if (bout.enemySentHome) {
            const destQ = unitSpec?.homeQ ?? 24;
            const destR = unitSpec?.homeR ?? 12;
            setLiveMarchArrows((prev) => [
              ...prev.filter((e) => e.endMs > now),
              {
                id: `retreat-${bout.enemyUnitId}-${now}`,
                kind: "ENEMY_RETREAT",
                originQ: q,
                originR: r,
                targetQ: destQ,
                targetR: destR,
                startMs: now,
                endMs: now + enemyRetreatMs,
                commanderName: bout.enemyCommanderName,
                portraitUrl: enemyPortrait,
                badgeText: `🏠 ${bout.enemyCommanderName} 패퇴 귀환!`,
              },
            ]);
          }

          // 3연참 이상 또는 천하무쌍: 교전 타일 위 인-월드 연출로 표시 (천하무쌍 최소 2.8초 >= 1.5초 보장, 전체 팝업 금지!)
          if (runningWins >= 3 || isGrandMusou) {
            setExtraInWorldStreaks([
              {
                id: `bt-streak-${now}-${idx}`,
                q,
                r,
                startMs: now,
                endMs: now + (isGrandMusou ? 2800 : 1600),
                streakCount: Math.max(3, runningWins),
                meritEarned: res.meritEarned,
                isMusou: isGrandMusou,
                playerNickname: snapshot.myPlayer?.nickname ?? leadName,
                portraitUrl: leadPortrait,
                skinId: siegeArena.killStreakSkin,
                tauntMessage: runningWins >= 5 ? "내 앞을 막는 자, 모두 본성으로 돌아가라!" : undefined,
              },
            ]);
          }
        }, delay);
        actionTimersRef.current.push(timerId);
      });

      // 3) 연전 종료 직후: 아군 본성 개선 귀환 화살표 + 최종 천하무쌍 배너 + 결과 모달 자연 오픈!
      const finishDelay = chargeMs + res.bouts.length * boutStepMs + 250;
      const finishTimer = window.setTimeout(() => {
        const now = Date.now();
        setLiveMarchArrows((prev) => [
          ...prev.filter((e) => e.endMs > now),
          {
            id: `my-return-${now}`,
            kind: "MY_RETURN",
            originQ: q,
            originR: r,
            targetQ: originQ,
            targetR: originR,
            startMs: now,
            endMs: now + myReturnMs,
            commanderName: leadName,
            portraitUrl: leadPortrait,
            badgeText: res.streakCount >= 3 ? `👑 ${leadName} 개선 귀환!` : `🏆 ${leadName} 귀환`,
          },
        ]);

        if (res.fullyCleared || res.streakCount >= 3) {
          setExtraInWorldStreaks([
            {
              id: `bt-final-${now}`,
              q,
              r,
              startMs: now,
              endMs: now + 3200,
              streakCount: Math.max(3, res.streakCount),
              meritEarned: res.meritEarned,
              isMusou: res.fullyCleared || res.meritEarned >= 3000,
              playerNickname: snapshot.myPlayer?.nickname ?? leadName,
              portraitUrl: leadPortrait,
              skinId: siegeArena.killStreakSkin,
              tauntMessage: res.streakCount >= 5 ? "내 앞을 막는 자, 모두 본성으로 돌아가라!" : undefined,
            },
          ]);
        }

        const modalTimer = window.setTimeout(() => {
          setBreakthroughResult(res);
        }, 2400);
        actionTimersRef.current.push(modalTimer);

        // 인-월드 연참 라벨 잔존 방지: 표시 종료(3.25초) 후 상태 확실히 제거
        const streakCleanupTimer = window.setTimeout(() => {
          setExtraInWorldStreaks([]);
        }, 3250);
        actionTimersRef.current.push(streakCleanupTimer);
      }, finishDelay);
      actionTimersRef.current.push(finishTimer);
    },
    [
      enemyStacksByKey,
      snapshot.myPlayer,
      snapshot.mySquads,
      snapshot.myGenerals,
      snapshot.allGenerals,
      siegeArena.killStreakSkin,
      persistStacks,
      showToast,
    ]
  );

  const openChronicleModal = (tab?: ChronicleModalTab) => {
    soundEngine.playClick();
    setChronicleDefaultTab(tab ?? (claimableChronicles > 0 ? "CHRONICLE" : "BOSS"));
    setModal("CHRONICLE");
  };

  // 잔여 #2: 게스트 새로고침 직후 기본값(상한 50,000·체력 100) 깜빡임 방지 — 저장값 로딩 전 로딩 화면 표시!
  if (isGuestPreview && !guestPlay.hydrated) {
    return (
      <div className="flex h-screen w-screen flex-col items-center justify-center gap-3 bg-[#0B1018] text-[#EFE7D6]">
        <div className="h-9 w-9 animate-spin rounded-full border-2 border-[#E8C56E]/30 border-t-[#E8C56E]" />
        <p className="font-serif text-sm font-bold tracking-wider text-[#F0D395]">
          저장된 전장 상태를 불러오는 중...
        </p>
        <p className="text-[11px] text-[#9EB0C4]">
          배속 · 자원 상한 · 부대 체력 · 지령대열 동기화 중
        </p>
      </div>
    );
  }

  const handleWorldTileSelect = (q: number, r: number) => {
    soundEngine.playClick();
    setShowFullTileDetail(false);
    setSelectedBuffCityId(null);
    const hitCity = findOccupyingCity(q, r, threeLaneCityEntities);
    if (!hitCity) {
      const hitStructure = tacticalStructureByKey.get(`${q},${r}`);
      if (hitStructure) {
        setSelectedCoord(null);
        setSelectedStructure(hitStructure);
        return;
      }
    }
    setSelectedStructure(null);
    setSelectedCoord({ q, r });
  };

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-ink-950">
      {snapshot.myPlayer && (
        <>
          <ProfessionAndStratagemBar
            professionId={professionId}
            stratagemCharges={stratagemCharges}
            chargeBoostActive={chargeBoostActive}
            targetCoord={selectedCoord ?? { q: Math.min(119, relocationState.homeCoord.q + 2), r: relocationState.homeCoord.r }}
            fieldSkillCooldowns={fieldSkillCooldowns}
            replenishDeficitCount={replenishDeficitCount}
            onSelectProfession={handleSelectProfession}
            onUseStratagem={handleUseStratagem}
            onCastFieldSkill={handleCastProfessionFieldSkill}
            onAutoReplenishAll={handleAutoReplenishAllSquads}
            onFindResourceTile={handleFindSmartResourceTile}
          />
          <ServerHeatPill heatScore={serverHeatScore} />
          <SoloSparringDirectorPanel
            autoActive={soloAiAutoActive}
            speedMultiplier={soloAiSpeed}
            enemyTileCount={Object.keys(soloEnemyTileKeys).length}
            dongZhuoLords={dongZhuoLords}
            activeExpansionMarches={soloAiExpansionMarches}
            activeRaids={soloAiRaids}
            logs={soloAiLogs}
            nowMs={soloAiNowMs}
            reportCount={snapshot.myBattleReports.length}
            onToggleAuto={() => setSoloAiAutoActive((prev) => !prev)}
            onChangeSpeed={(sp) => setSoloAiSpeed(sp)}
            onTriggerRaid={handleTriggerSoloAiRaid}
            onExpandEnemyTerritory={() => handleExpandSoloEnemyTerritory(3)}
            onInterceptRaid={(raidId) => {
              const found = soloAiRaids.find((r) => r.id === raidId);
              if (found) resolveSingleSoloRaid(found, true);
            }}
            onJumpToCoord={(q, r) => focusMap(q, r)}
            onOpenReports={() => { setSelectedCoord(null); setModal("REPORTS"); }}
          />
          {selectedStructure && (
            <TacticalStructurePopover
              structure={selectedStructure}
              onAction={handleTacticalStructureAction}
              onClose={() => setSelectedStructure(null)}
            />
          )}
        </>
      )}
      <SquareWorldCanvas
        tiles={threeLaneStreamedTiles}
        cities={threeLaneCityEntities}
        players={threeLaneWorldPlayers}
        myPlayerId={snapshot.myPlayer?.id ?? null}
        mapSize={120}
        activeMarches={combinedActiveMarches}
        garrisonedSquads={garrisonedSquads}
        squadTroopById={squadTroopById}
        marchRoleById={ambientAi.marchRoleById}
        liveMarchArrows={liveMarchArrows}
        liveClashBursts={combinedClashBursts}
        extraInWorldStreaks={extraInWorldStreaks}
        worldKillStreaks={snapshot.worldKillStreaks}
        roadProjects={snapshot.roadProjects}
        capturingTiles={isGuestPreview ? guestPlay.capturingTiles : localCapturingTiles}
        floatingTexts={isGuestPreview ? guestPlay.floatingTexts : localFloatingTexts}
        siegeBowlingOverlay={siegeArena.overlay}
        previewRoadSteps={previewRoadSteps}
        worldBosses={snapshot.worldBosses}
        activeRallies={snapshot.activeRallies}
        selectedCoord={selectedCoord}
        focusCoord={focusCoord}
        highlightedTileKeys={highlightedTileKeys}
        showTileLevels={showTileLevels}
        showSupplyRange={showSupplyRange}
        atmosphere={atmosphere}
        seasonDay={seasonPhaseSummary.currentDay}
        castleExtraLevels={guestPlay.castleExtraLevels}
        firstGoalTarget={
          loopStep === "FIRST_TARGET" && firstLoopTarget
            ? {
                q: firstLoopTarget.q,
                r: firstLoopTarget.r,
                label: firstLoopTarget.label,
                subLabel: `거리 ${firstLoopTarget.distance}타일 · 첫 수비 ${firstLoopTarget.defenderPower}`,
              }
            : null
        }
        activeRelocationPlot={
          relocationState.activePlot && snapshot.myPlayer
            ? {
                q: relocationState.activePlot.q,
                r: relocationState.activePlot.r,
                startedAtMs: relocationState.activePlot.startedAtMs,
                completesAtMs: relocationState.activePlot.completesAtMs,
                ownerName: snapshot.myPlayer.nickname,
                allianceTag: null,
              }
            : null
        }
        zoomCommand={zoomCommand}
        onSelectTile={handleWorldTileSelect}
        onCameraCoordChange={(q, r) => setWorldCameraCoord({ q, r })}
        onViewportBoundsChange={setViewportBounds}
        onStrategicZoomChange={setIsStrategicZoom}
        onZoomTierChange={(tier, zoom) => {
          setMapZoomTier(tier);
          setCurrentZoomPct(Math.round(zoom * 100));
        }}
        onHomeProximityChange={setAtHomeCastleView}
      />

      {/* 상단 자원바만 단일 배치 (긴 데모 띠 · 속보 티커 제거 → 레퍼런스처럼 지도 시야 90% 확보!) */}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-30">
        <TopResourceBar
          season={season1Snapshot.season}
          player={
            season1Snapshot.myPlayer && snapshot.myPlayer
              ? {
                  ...season1Snapshot.myPlayer,
                  resources: snapshot.myPlayer.resources,
                }
              : season1Snapshot.myPlayer
          }
          myGenerals={season1Snapshot.myGenerals}
          ownedTileCount={ownedTileCount}
          roadCount={isGuestPreview ? Math.max(roadCount, loopBuiltRoadCount) : roadCount + loopBuiltRoadCount}
          loungeSelection={loungeSelection}
          seasonPreviewElapsedSec={seasonPreviewElapsedSec}
          isGuestPreview={isGuestPreview}
          isAuthenticated={isAuth}
          actorEmail={initialActorEmail}
          onlineUserCount={
            snapshot.players.filter((p) => {
              if (p.factionType !== "USER") return false;
              if (p.id === snapshot.myPlayer?.id) return true;
              const ts = p.lastSeenAt ? Date.parse(p.lastSeenAt) : Date.parse(p.lastSyncedAt);
              return Number.isFinite(ts) && Date.now() - ts <= 90_000;
            }).length
          }
          activeRoomCode={
            isGuestPreview || !isAuth
              ? null
              : (snapshot.myPlayer?.roomCode ?? snapshot.currentPrivateRoom?.code ?? null)
          }
          onChangeGuestSpeed={isGuestPreview ? guestPlay.handleChangeSpeed : undefined}
          onOpenMultiplayerRoom={() => setMultiplayerRoomOpen(true)}
          resourceDelta={isGuestPreview ? undefined : loopResourceDelta}
          onOpenSeasonModal={(tab) => {
            setModal("NONE");
            setDevLabOpen(false);
            setWorldAtlasOpen(false);
            setSeasonModalTab(tab ?? "SCHEDULE");
          }}
          onOpenSubscriptionCosmetics={() => {
            setAppearanceDefaultTab("SUBSCRIPTION");
            setModal("APPEARANCE");
          }}
          onOpenSettings={() => setModal("SETTINGS")}
          onOpenAuth={() => { setSelectedCoord(null); setModal("AUTH"); }}
          onOpenDevLab={handleToggleDevLab}
          onOpenResetGuest={isGuestPreview ? () => setResetConfirmOpen(true) : undefined}
          onFocusHome={() => focusMap(relocationState.homeCoord.q, relocationState.homeCoord.r, 1.15, true)}
        />

        {/* 활성화된 DEV 테스트 옵션 요약 배지 (실제 기본 1× 상태에서는 미노출) */}
        {(() => {
          const devBadge = formatActiveDevTestBadge(devTestOptions);
          if (!devBadge) return null;
          return (
            <button
              type="button"
              data-testid="active-dev-options-badge"
              onClick={handleToggleDevLab}
              className="pointer-events-auto fixed right-3 top-14 z-30 rounded-full border border-amber-400/80 bg-amber-950/90 px-2.5 py-1 text-[10px] font-black text-amber-200 shadow-lg backdrop-blur-sm hover:bg-amber-900"
              title="클릭하여 DEV 통합 테스트실 열기"
            >
              🛠️ {devBadge}
            </button>
          );
        })()}

        {/* 초슬림 목표 알약 칩 (좌상단 소형, 지도 가림 최소화) */}
        {isGuestPreview && snapshot.myPlayer && (
          <SlgMilestoneHud
            player={snapshot.myPlayer}
            tiles={snapshot.tiles}
            cities={snapshot.cities}
            reports={snapshot.myBattleReports}
            ownedTileCount={ownedTileCount}
            resetNonce={milestoneResetNonce}
            onClaimReward={guestPlay.handleClaimMilestoneReward}
          />
        )}

        {/* #17: 재접속 시 부재 중 일어난 행군 도착·전투·대열 진행 요약 배너 */}
        {awaySummary && (
          <div className="pointer-events-auto flex flex-wrap items-center justify-between gap-2 border-b border-sky-400/50 bg-[#0F1F34]/95 px-3 py-1.5 text-[11px] text-sky-100 backdrop-blur-md">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded bg-sky-400 px-1.5 py-0.5 text-[9.5px] font-black text-slate-950">
                재접속 요약
              </span>
              <span>
                부재 중 신규 전보 <strong>{awaySummary.newBattleCount}건</strong>
                (승리 {awaySummary.victoryCount} · 패배 {awaySummary.defeatCount}) · 대열 이벤트{" "}
                <strong>{awaySummary.queueEventCount}건</strong> · 실행 중 대열{" "}
                <strong>{awaySummary.activeRunningQueueCount}건</strong>
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setModal("REPORTS");
                  setAwaySummary(null);
                }}
                className="rounded border border-sky-300/70 bg-sky-800/80 px-2 py-0.5 text-[10px] font-black text-white hover:bg-sky-700"
              >
                전보 확인
              </button>
              <button
                type="button"
                onClick={() => setAwaySummary(null)}
                className="rounded border border-slate-600 bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-slate-300 hover:text-white"
              >
                닫기
              </button>
            </div>
          </div>
        )}
      </div>

      {/* B-4 & B-5 & #3 & #4: 좌측 세로 원형 아이콘 열 + 좌하단 큰 원형 [귀환/내성/출성] 버튼 */}
      {(() => {
        const homeTroops = snapshot.mySquads
          .filter((s) => s.status === "IDLE")
          .reduce((acc, s) => acc + s.troopsCount, 0) + (snapshot.myPlayer?.reserveTroops ?? 0);
        const homeCap =
          snapshot.mySquads.reduce((acc, s) => acc + s.maxTroops, 0) +
          (snapshot.myPlayer?.maxReserveTroops ?? 2000);
        const castleButtonMode: "RETURN" | "INNER_CASTLE" | "EXIT_CASTLE" =
          modal === "CASTLE"
            ? "EXIT_CASTLE"
            : atHomeCastleView
              ? "INNER_CASTLE"
              : "RETURN";
        const dqHome = relocationState.homeCoord.q - worldCameraCoord.q;
        const drHome = relocationState.homeCoord.r - worldCameraCoord.r;
        const panDistTiles = Math.hypot(dqHome, drHome);
        const zoomAltitudeBonus = Math.max(0, (100 - currentZoomPct) * 2.4);
        const homeDistanceTiles =
          castleButtonMode !== "RETURN"
            ? 0
            : Math.max(
                panDistTiles >= 1.2 || zoomAltitudeBonus >= 4 ? 1 : 0,
                Math.round(panDistTiles * 2.2 + zoomAltitudeBonus)
              );
        const isoScreenDx = dqHome - drHome;
        const isoScreenDy = (dqHome + drHome) * 0.5;
        const homeDirectionDeg =
          Math.hypot(isoScreenDx, isoScreenDy) > 0.1
            ? Math.round((Math.atan2(isoScreenDy, isoScreenDx) * 180) / Math.PI) + 90
            : 0;
        return (
          <>
          <LeftRailIconsHud
            hasPlayer={Boolean(snapshot.myPlayer)}
            welfareBadgeCount={
              (snapshot.myPlayer?.mailbox?.filter((m) => !m.claimed).length ?? 0) +
              (snapshot.myPlayer && snapshot.myPlayer.lastCheckinDate !== new Date().toISOString().slice(0, 10) ? 1 : 0)
            }
            chronicleBadgeCount={chronicleBadgeCount}
            isCastleOpen={modal === "CASTLE"}
            castleButtonMode={castleButtonMode}
            zoomPercent={currentZoomPct}
            homeDistanceTiles={homeDistanceTiles}
            homeDirectionDeg={homeDirectionDeg}
            homeGarrisonTroops={homeTroops}
            homeGarrisonCap={Math.max(1, homeCap)}
            selectedRoleId={loungeSelection?.roleId ?? "ENGINEER"}
            onOpenProfessionSkill={() => {
              setSelectedCoord(null);
              setModal("PROFESSION");
            }}
            onOpenSiegeCamp={() => {
              setSelectedCoord(null);
              setSiegeCampModalOpen(true);
            }}
            onOpenQaSim={() => {
              if (typeof window !== "undefined") {
                window.open("/qa-sim", "_blank", "noopener,noreferrer");
              }
            }}
            onOpenFormation={() => setModal("MARCH_FORMATION")}
            onOpenArenaStrategist={() => handleOpenArenaStrategist("ARENA")}
            onOpenWelfare={() => {
              setSelectedCoord(null);
              setModal("WELFARE");
            }}
            onOpenEvents={() => setModal("EVENTS")}
            onOpenAlliancePolicy={() => setModal("ALLIANCE")}
            onOpenCommunityLounge={() => {
              setDevLabOpen(false);
              setSeasonModalTab("SCHEDULE");
            }}
            onOpenCosmetics={() => {
              setAppearanceDefaultTab("COSMETICS");
              setModal("APPEARANCE");
            }}
            onToggleReturnOrExitCastle={() => {
              if (modal === "CASTLE") {
                // #2: 출성 → 지도로 복귀하고 카메라는 주성 근접 줌 유지 → 버튼은 [내성] 유지!
                setModal("NONE");
                setAtHomeCastleView(true);
                return;
              }
              if (atHomeCastleView) {
                // #2: 주성 근접 도착 상태([내성] 표시)에서 클릭 → 내성 장면으로 진입!
                setSelectedCoord(null);
                setCastleDefaultTab("CASTLE");
                setModal("CASTLE");
                return;
              }
              // #2: [귀환] 클릭 → 주성 중심 지도 도착(근접 줌 155%)만 수행, 버튼이 [내성]으로 전환됨 (자동 모달 오픈 금지!)
              if (snapshot.myPlayer) {
                setSelectedCoord(null);
                setFocusCoord({
                  q: relocationState.homeCoord.q,
                  r: relocationState.homeCoord.r,
                  centerSpan2x2: true,
                  targetZoom: 1.45,
                  nonce: Date.now(),
                });
                setCurrentZoomPct(155);
                setMapZoomTier("CLOSE");
                setAtHomeCastleView(true);
              }
            }}
          />
          <CheongyeolSiegeCampModal
            open={siegeCampModalOpen}
            availableIron={season1Snapshot.myPlayer?.resources.iron ?? 12000}
            mySquads={snapshot.mySquads}
            onSpendIron={(amount) => {
              if (isGuestPreview) {
                guestPlay.syncLoopResourceDelta({ iron: -amount });
                return;
              }
              setLoopResourceDelta((prev) => ({ ...prev, iron: prev.iron - amount }));
            }}
            onCityBuildingsChange={setBuiltCityBuildings}
            onJumpToLuoyang={() => focusMap(60, 60)}
            onClose={() => setSiegeCampModalOpen(false)}
          />
          </>
        );
      })()}

      {/* 개발자 전장 진단 HUD (평소 지도 시야 확보를 위해 devLabOpen 시에만 노출) */}
      {devLabOpen && (
        <Live30v30BattlefieldHud
          audit={auditLiveWorldEngineState({
            resources: season1Snapshot.myPlayer?.resources ?? null,
            mySquads: snapshot.mySquads,
            activeMarches: soloAiExpansionMarches.map((m) => ({
              id: m.id,
              targetQ: m.targetQ,
              targetR: m.targetR,
              arrivesAtMs: m.arrivesAtMs,
              side: m.side,
            })),
            liveLords: dongZhuoLords,
            nowMs: soloAiNowMs,
            mapSize: 120,
          })}
          recentLogs={soloAiLogs}
          onFocusCoord={(q, r) => focusMap(q, r)}
          onTriggerWave={() => handleExpandSoloEnemyTerritory(6)}
        />
      )}

      {/* 좌측 상단 여백 내 실시간 출진 행군 HUD (활성 행군·교전·점령 중 슬림 표시) */}
      {(snapshot.activeMarches.length > 0 || Object.keys(isGuestPreview ? guestPlay.capturingTiles : localCapturingTiles).length > 0) && (
        <div className="pointer-events-none fixed left-[76px] top-[126px] z-20 sm:left-[84px] sm:top-[130px]">
          <ActiveMarchesHud
            marches={snapshot.activeMarches}
            capturingTiles={isGuestPreview ? guestPlay.capturingTiles : localCapturingTiles}
            myPlayerId={snapshot.myPlayer?.id ?? null}
            isPending={isPending}
            onFocusCoord={(q, r) => focusMap(q, r)}
            onRecallSquad={isGuestPreview ? guestPlay.handleRecallSquad : handleRecallSquad}
            onAbortTileCapture={isGuestPreview ? guestPlay.handleAbortTileCapture : handleAbortLocalTileCapture}
            onMidMarchAction={(_marchId, _squadId, action) => {
              if (action === "DETOUR") {
                showToast("ok", "🛣️ 행군 중인 부대를 측면 도로 우회 기동으로 전환했습니다 (예상 손실 경감).");
              } else {
                showToast("ok", "🛡️ 후속 예비병 +150명을 행군 부대에 긴급 증원 배치했습니다.");
              }
            }}
          />
        </div>
      )}

      {/* C-6 & C-7: 우측 보유 무장 초상 세로 열 (체력바 · 상태 · 클릭 시 부대 이동) */}
      <div className="pointer-events-none fixed right-2 top-[108px] z-20 flex flex-col items-end sm:right-3 sm:top-[112px]">
        <RightSquadsHud
          myPlayer={snapshot.myPlayer}
          homeCoord={relocationState.homeCoord}
          squads={snapshot.mySquads}
          myGenerals={season1Snapshot.myGenerals}
          activeMarches={snapshot.activeMarches}
          capturingSquadIds={Object.values(localCapturingTiles).map((c) => c.squadId)}
          activeExpedition={guestPlay.activeExpedition}
          isPending={isPending}
          onFocusCoord={(q, r) => {
            const isHome = q === relocationState.homeCoord.q && r === relocationState.homeCoord.r;
            if (isHome) {
              setSelectedCoord(null);
              setFocusCoord({ q, r, centerSpan2x2: true, targetZoom: 1.35, nonce: Date.now() });
              setAtHomeCastleView(true);
            } else {
              focusMap(q, r);
            }
          }}
          onOpenSquadModal={() => setModal("SQUAD")}
          onRecallSquad={isGuestPreview ? guestPlay.handleRecallSquad : handleRecallSquad}
          onReplenishSquad={(squad) => {
            const reserve = Math.max(0, snapshot.myPlayer?.reserveTroops ?? 0);
            if (reserve <= 0 || squad.troopsCount >= squad.maxTroops) return;
            const targetTroops = Math.min(squad.maxTroops, squad.troopsCount + reserve);
            const added = targetTroops - squad.troopsCount;
            const params = {
              squadId: squad.id,
              troopType: squad.troopType,
              formation: squad.formation,
              commanderPgId: squad.commanderPgId ?? null,
              vice1PgId: squad.vice1PgId ?? null,
              vice2PgId: squad.vice2PgId ?? null,
              assignTroops: targetTroops,
            };
            if (isGuestPreview) {
              guestPlay.handleSaveSquad(params);
              showToast("ok", `⚡ ${squad.slotIndex}군 병력 +${added.toLocaleString()}명 즉시 보충 완료 (${targetTroops.toLocaleString()}/${squad.maxTroops.toLocaleString()})`);
              return;
            }
            threeLaneLocalOverlayRef.current.squadTroopsById[params.squadId] = params.assignTroops;
            persistThreeLaneOverlay(snapshot.season.id, snapshot.myPlayer?.id);
            runAction(
              () => configureSquadAction(params),
              `⚡ ${squad.slotIndex}군 병력 +${added.toLocaleString()}명 즉시 보충 완료!`
            );
          }}
        />
      </div>

      {/* 우측 하단: Phase B 3라인 전략 미니맵 + 컴팩트 줌 바 (평시 중복 타이머 제거, 결판·연장전만 긴급 배지 노출) */}
      <div className="pointer-events-none fixed bottom-[68px] right-2 z-30 flex flex-col items-end gap-1.5 sm:right-3">
        {(coreSiegeState.capturedBySide || season3DayTimeline.phase === "OVERTIME_ARENA") && (
          <button
            type="button"
            onClick={() => setSeason3DayWarTab("TIMELINE")}
            title="72시간 3일천하 타임라인 · 핵심성 공성 & 기부 원장 열기"
            className={`pointer-events-auto flex items-center gap-1.5 rounded-[4px] border px-2.5 py-1 text-[10px] font-black shadow-[0_6px_18px_rgba(0,0,0,0.75)] backdrop-blur-md transition hover:brightness-115 ${
              season3DayTimeline.phase === "OVERTIME_ARENA"
                ? "border-rose-400/80 bg-rose-950/92 text-rose-100"
                : "border-[#BDA06E]/70 bg-[#121926]/94 text-[#F4D89C]"
            }`}
          >
            <span>
              {coreSiegeState.capturedBySide ? "🏆 결판" : "🔥 연장전"}
            </span>
            {season3DayTimeline.overtimeBuffAmpPct > 0 && (
              <span className="rounded bg-rose-600/80 px-1 text-[9px] text-white">
                +{season3DayTimeline.overtimeBuffAmpPct}%
              </span>
            )}
          </button>
        )}
        {/* 실시간 현재 카메라 좌표 · 천하결전 10주 행정 구역 · 10주 천하지도/낙양/주성 원클릭 바 */}
        {(() => {
          const z = describeCheonhaZoneAtCoord(worldCameraCoord.q, worldCameraCoord.r, 120);
          return (
            <div className="pointer-events-auto flex flex-wrap items-center gap-1 rounded-[3px] border border-[#D4AF37]/65 bg-[#101824]/92 px-2 py-1 text-[10px] shadow-lg backdrop-blur-sm">
              <span className="font-black text-[#FDE68A]">
                📍 ({worldCameraCoord.q},{worldCameraCoord.r}) · {z.regionName}({z.tierLabel})
              </span>
              <span className="text-slate-300">
                {z.capitalName} Lv.{z.capitalLevel} · ◆{z.nearestGateName}
              </span>
              <button
                type="button"
                onClick={() => setWorldAtlasOpen(true)}
                className="rounded border border-amber-400/60 bg-amber-950/70 px-1.5 py-0.5 font-bold text-amber-200 hover:bg-amber-900/80"
              >
                10주 천하지도
              </button>
              <button
                type="button"
                onClick={() => focusMap(60, 60)}
                className="rounded border border-emerald-400/50 bg-emerald-950/60 px-1.5 py-0.5 font-bold text-emerald-200 hover:bg-emerald-900/70"
              >
                낙양(60,60)
              </button>
              <button
                type="button"
                onClick={() =>
                  focusMap(relocationState.homeCoord.q, relocationState.homeCoord.r, 1.15, true)
                }
                className="rounded border border-sky-400/55 bg-sky-950/65 px-1.5 py-0.5 font-bold text-sky-200 hover:bg-sky-900/75"
              >
                내 주성
              </button>
            </div>
          );
        })()}
        <TacticalBattlefieldMinimap
          mapSize={120}
          tiles={mergedKnownThreeLaneTiles}
          cities={threeLaneCityEntities}
          myPlayerId={snapshot.myPlayer?.id ?? null}
          myAllianceId={snapshot.myPlayer?.allianceId ?? null}
          homeCoord={relocationState.homeCoord}
          cameraCoord={worldCameraCoord}
          viewportBounds={viewportBounds}
          tacticalStructures={tacticalStructures}
          activeMarches={combinedActiveMarches}
          activeRaids={soloAiRaids}
          latestBattleCoord={soloAiLogs[0] ? { q: soloAiLogs[0].q, r: soloAiLogs[0].r } : null}
          onJumpToCoord={(q, r) => focusMap(q, r)}
          onOpenWorldAtlas={() => setWorldAtlasOpen(true)}
        />
        <MapControlWidget
          atmosphere={atmosphere}
          isStrategicZoom={isStrategicZoom}
          zoomTier={mapZoomTier}
          onZoomIn={() => triggerZoomDelta(1.28)}
          onZoomOut={() => triggerZoomDelta(0.76)}
          onSelectZoomTier={(targetZoom) => setZoomCommand({ targetZoom, nonce: Date.now() })}
          onToggleStrategicZoom={toggleStrategicZoom}
          onOpenWorldAtlas={() => setWorldAtlasOpen(true)}
          onCycleAtmosphere={cycleAtmosphere}
        />
      </div>

      {/* E-10 & D-14: 좌하단 동맹 채팅 미리보기 박스 (성지·버프성 팝업 오픈 시 겹침 방지 자동 숨김) */}
      {!(modal === "NONE" && ((selectedCityCenterTile && selectedCity) || selectedBuffCityId)) && (
        <ChatDrawerWidget
          messages={snapshot.chatMessages}
          myPlayer={snapshot.myPlayer}
          isPending={isPending}
          onSendMessage={isGuestPreview ? guestPlay.handleSendChat : handleSendChat}
          onJumpToCoord={(q, r) => {
            setModal("NONE");
            focusMap(q, r);
          }}
        />
      )}

      {/* A-3: 인앱 게스트 기록 초기화 확인 모달 (window.confirm 무반응 차단 방지 · 확인 후 라운지부터 재시작!) */}
      {isGuestPreview && resetConfirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="slg-frame w-full max-w-md rounded-lg border border-rose-400/60 bg-[#141A24] p-5 text-xs shadow-2xl">
            <h3 className="text-base font-black text-rose-200">
              ↺ 게스트 플레이 기록을 초기화할까요?
            </h3>
            <p className="mt-2 leading-relaxed text-slate-300">
              이 기기에 저장된 <strong className="text-white">내성 건물 · 직업 역할 · 동맹 · 부대 편성 · 점령 영지 · 전보 · 라운지 선택</strong>이
              모두 초기 상태로 되돌아가며, <strong className="text-[#F0D395]">시즌 라운지(세력·역할·무장 3택 1)</strong>부터 다시 플레이할 수 있습니다.
            </p>
            <p className="mt-1.5 text-[11px] text-emerald-300">
              * 서버 및 로그인 계정 데이터에는 영향을 주지 않습니다.
            </p>
            <div className="mt-3 space-y-1.5">
              <p className="text-[11px] font-black text-sky-300">🎯 시작 지점 바로 리셋</p>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: "DAY1_START", label: "Day 1", sub: "처음 (72h)" },
                    { id: "DAY2_SIEGE_PREP", label: "Day 2", sub: "공성 준비" },
                    { id: "DAY3_FINAL_SIEGE", label: "Day 3", sub: "최종 공성" },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      if (p.id === "DAY1_START") {
                        guestPlay.resetGuestData();
                      } else {
                        guestPlay.applyStartPreset(p.id);
                      }
                      setResetConfirmOpen(false);
                      setModal("NONE");
                      setSeasonModalTab(null);
                      setDevLabOpen(false);
                      setWorldAtlasOpen(false);
                    }}
                    className="rounded border border-sky-400/55 bg-sky-950/60 px-2 py-2 text-center hover:bg-sky-900/75"
                  >
                    <p className="font-black text-white">{p.label}</p>
                    <p className="text-[9.5px] text-sky-200">{p.sub}</p>
                  </button>
                ))}
              </div>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setResetConfirmOpen(false);
                }}
                className="rounded border border-slate-600 bg-slate-800 px-3.5 py-2 font-bold text-slate-200 hover:bg-slate-700"
              >
                취소
              </button>
              <button
                type="button"
                onClick={() => {
                  guestPlay.resetGuestData();
                  setResetConfirmOpen(false);
                  setModal("NONE");
                  setSeasonModalTab(null);
                  setDevLabOpen(false);
                  setWorldAtlasOpen(false);
                }}
                className="rounded border border-rose-400/70 bg-rose-600 px-4 py-2 font-black text-white hover:bg-rose-500"
              >
                라운지부터 재시작
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 게스트 직접 출진 전투 결과 즉시 확인 바 (#6: 이번 전투 단일 값 라벨 명시!) */}
      {isGuestPreview && guestPlay.lastBattleEvent && (() => {
        const lastCasualty = resolveBattleCasualtySummary(
          guestPlay.lastBattleEvent.report.attackerLosses
        );
        return (
          <div className="fixed left-1/2 top-[154px] z-40 flex max-w-[92vw] -translate-x-1/2 flex-wrap items-center gap-2 rounded-xl border border-[#DFC186]/70 bg-[#141A24]/95 px-3.5 py-2 text-[11px] text-[#FFF7E2] shadow-2xl backdrop-blur-md">
            <span
              className={`rounded px-1.5 py-0.5 text-[10px] font-black ${
                guestPlay.lastBattleEvent.outcome === "VICTORY"
                  ? "bg-emerald-500 text-ink-950"
                  : "bg-rose-600 text-white"
              }`}
            >
              {guestPlay.lastBattleEvent.outcome === "VICTORY" ? "전투 승리" : "전투 패배 · 산개 귀환"}
            </span>
            <span className="font-semibold">
              ({guestPlay.lastBattleEvent.targetQ}, {guestPlay.lastBattleEvent.targetR}) 이번 전투 손실 -
              {lastCasualty.totalLosses.toLocaleString()}명 · 이번 전투 부상 회수 +
              {lastCasualty.woundedRecovered.toLocaleString()}명
              {guestPlay.lastBattleEvent.streakCount >= 2
                ? ` · 🔥 누적 ${guestPlay.lastBattleEvent.streakCount}연승`
                : ""}
            </span>
            <button
              type="button"
              onClick={() => {
                setModal("REPORTS");
                guestPlay.clearLastBattleEvent();
              }}
              className="tactics-btn-gold rounded px-2.5 py-0.5 text-[10.5px] font-black"
            >
              상세 전보 보기
            </button>
            <button
              type="button"
              onClick={guestPlay.clearLastBattleEvent}
              className="rounded border border-slate-600 px-1.5 py-0.5 text-[10px] text-slate-300 hover:text-white"
            >
              닫기
            </button>
          </div>
        );
      })()}

      {/* #9 PMP 훅 5곳 발동 출처 표시 배지 (실제 PMP 미지급 · 플랫폼 배치 연동 예정 · PMC 직접 지급 금지) */}
      {recentPmpHook && (
        <div className="fixed right-2 top-[116px] z-40 flex max-w-[92vw] items-center gap-2 rounded-lg border border-emerald-400/60 bg-[#0A1F1B]/95 px-3 py-1.5 text-[10.5px] text-emerald-100 shadow-xl backdrop-blur-md sm:right-4">
          <span className="rounded bg-emerald-400 px-1.5 py-0.5 font-mono text-[9px] font-black text-slate-950">
            PMP 훅 · {recentPmpHook.code}
          </span>
          <span className="leading-snug">
            출처: <strong className="text-white">{recentPmpHook.actionLabel}</strong> ({recentPmpHook.sourceDetail}) ·{" "}
            <span className="text-amber-200">기록만 완료(실지급은 플랫폼 배치)</span>
          </span>
          <button
            type="button"
            onClick={() => setRecentPmpHook(null)}
            className="rounded border border-emerald-500/40 px-1.5 py-0.5 text-[9.5px] text-emerald-200 hover:text-white"
          >
            닫기
          </button>
        </div>
      )}

      {/* 연참·천하무쌍은 화면 전체 팝업(MusouStreakBanner) 대신 교전 타일 위 인-월드 VFX로만 렌더링! */}

      {/* 토스트 알림 (z-[90] · 상단 30v30 HUD·탐색 알약 아래 배치로 전 해상도 겹침 0%) */}
      {toast && (
        <div
          className={`pointer-events-auto fixed left-1/2 top-[174px] z-[90] max-w-[82vw] -translate-x-1/2 truncate rounded-full border px-3.5 py-1.5 text-[11.5px] font-bold shadow-xl backdrop-blur-md xl:top-[98px] xl:max-w-[46vw] ${
            toast.type === "ok"
              ? "border-emerald-400/50 bg-emerald-950/92 text-emerald-200"
              : "border-red-400/50 bg-red-950/92 text-red-200"
          }`}
        >
          <ClickableCoordText
            text={toast.text}
            onJumpToCoord={(q, r) => focusMap(q, r)}
          />
        </div>
      )}

      {/* 메인 맵 3번째 버프성 직접 클릭 시 즉시 점령·4종 버프 선택 퀵 패널 */}
      {selectedBuffCityId && (() => {
        const buffCityNode = threeLaneCities.find((c) => c.id === selectedBuffCityId);
        const buffState = buffCityStates.find((b) => b.cityId === selectedBuffCityId);
        if (!buffCityNode || !buffState) return null;
        return (
          <BuffCityQuickSheet
            city={buffCityNode}
            state={buffState}
            mySide="BLUE"
            onCapture={(cityId, side) => {
              const res = captureBuffCity({ states: buffCityStates, cityId, newOwnerSide: side });
              if (!res.ok) {
                showToast("err", res.reason ?? "버프성 점령 변경 실패");
                return;
              }
              setBuffCityStates(res.states);
              setThreeLaneCityOwners((prev) => ({ ...prev, [cityId]: side }));
              showToast(
                "ok",
                side === "BLUE"
                  ? `🏰 ${buffCityNode.name} 청진영 점령! 아래에서 4종 버프 중 1종을 활성화하세요.`
                  : `⚠️ ${buffCityNode.name}을 홍진영에 빼앗겨 기존 버프가 즉시 해제(OFF)되었습니다.`
              );
            }}
            onSelectBuff={(cityId, opt) => {
              const res = selectBuffCityOption({
                states: buffCityStates,
                cityId,
                actorSide: "BLUE",
                option: opt,
                nowIso: new Date().toISOString(),
              });
              if (!res.ok) {
                showToast("err", res.reason ?? "버프 선택 불가");
                return;
              }
              setBuffCityStates(res.states);
              showToast(
                "ok",
                `★ ${buffCityNode.name} 버프 [${BUFF_CITY_SPECS[opt].label}] 활성화! (4시간 고정 · 상실 시 즉시 해제)`
              );
            }}
            onOpenCommandModal={() => {
              setSelectedBuffCityId(null);
              setThreeLaneModalTab("CITIES");
            }}
            onClose={() => setSelectedBuffCityId(null)}
          />
        );
      })()}

      {/* 선택 타일 인스펙터 (19/7타일 NPC 성채 어느 칸을 눌러도 전용 3단 전술 오버레이 오픈!) */}
      {modal === "NONE" && selectedCityCenterTile && selectedCity && (
        <NpcCityInspectorOverlay
          tile={selectedCityCenterTile}
          city={selectedCity}
          activeMarches={snapshot.activeMarches}
          isAdjacentToCity={isAdjacentToSelectedCity}
          roadStepCount={previewRoadSteps.length}
          ownerPlayer={
            selectedCity.ownerPlayerId
              ? playersById.get(selectedCity.ownerPlayerId) ?? selectedOwner
              : selectedOwner
          }
          ownerAlliance={
            selectedCity.ownerAllianceId
              ? snapshot.alliances.find((a) => a.id === selectedCity.ownerAllianceId) ?? null
              : null
          }
          allPlayers={snapshot.players}
          battleReports={snapshot.myBattleReports}
          myPlayer={snapshot.myPlayer}
          mySquads={snapshot.mySquads}
          isPending={isDispatchingMarch}
          onDispatchMarch={(squadId, q, r, autoReturn) => {
            dispatchUnifiedMarch(
              squadId,
              q,
              r,
              autoReturn,
              `${selectedCity.name} (${q}, ${r}) 목표로 공성 출진했습니다!`,
              () => setSelectedCoord(null)
            );
          }}
          onCreateRally={(input) => {
            if (isGuestPreview) guestPlay.handleCreateRally(input);
            else handleCreateRally(input);
            setSelectedCoord(null);
          }}
          onCraftSiegeRam={
            isGuestPreview
              ? () => {
                  const ok = guestPlay.handleExecuteDay2SiegePrep({ kind: "CRAFT_RAM", count: 1 });
                  if (ok) recordPmpHookSource("CONVOY_ESCORT", `${selectedCity.name} 보강 충차 제작`);
                }
              : undefined
          }
          onContributeCityConvoy={
            isGuestPreview
              ? (cityId) => {
                  const ok = guestPlay.handleExecuteDay2SiegePrep({
                    kind: "ESCORT_SUPPLY",
                    optionId: "LIGHT_ESCORT",
                    cityId,
                  });
                  if (ok) recordPmpHookSource("CONVOY_ESCORT", `${selectedCity.name} 충차 호위 보급`);
                }
              : (cityId) => {
                  startTransition(async () => {
                    const res = await contributeCitySiegeConvoyAction({ cityId, points: 35 });
                    if (!res.ok) {
                      showToast("err", res.error);
                      return;
                    }
                    setSnapshot(res.data.snapshot);
                    recordPmpHookSource("CONVOY_ESCORT", `${selectedCity.name} 충차 호위 보급`);
                    showToast(
                      "ok",
                      res.data.oneTickReady
                        ? `🪵 충차 호위 완료 (${res.data.convoyProgress}/${res.data.convoyTarget})! 1틱 공방 준비 완료!`
                        : `🪵 충차 운송·호위 +${res.data.addedPoints}pt (${res.data.convoyProgress}/${res.data.convoyTarget})`
                    );
                  });
                }
          }
          onFieldSupply={isGuestPreview ? guestPlay.handleFieldSupply : s6.handleFieldSupply}
          onOpenRecruit={() => {
            setCastleDefaultTab("CASTLE");
            setModal("CASTLE");
            setSelectedCoord(null);
          }}
          onOpenEntrust={() => {
            setCastleDefaultTab("OFFICERS");
            setModal("CASTLE");
            setSelectedCoord(null);
          }}
          onOpenRallyModal={() => {
            openChronicleModal("RALLY");
            setSelectedCoord(null);
          }}
          onOpenCityRelocation={() => {
            setSelectedCoord(null);
            setRelocationModalTab("RELOCATE");
          }}
          onOpenCityBattleReport={(reportId) => {
            setSelectedCoord(null);
            setSelectedReportIdForModal(reportId);
            setModal("REPORTS");
          }}
          onToggleBookmark={isGuestPreview ? guestPlay.handleToggleBookmark : s5.handleToggleBookmark}
          onClose={() => setSelectedCoord(null)}
        />
      )}

      {/* 천하결전 부지 클릭 시 전용 3단 오버레이 */}
      {modal === "NONE" &&
        selectedTile &&
        !selectedCity &&
        snapshot.myPlayer &&
        relocationState.activePlot &&
        selectedTile.q === relocationState.activePlot.q &&
        selectedTile.r === relocationState.activePlot.r && (
          <RelocationPlotInspectorOverlay
            plot={relocationState.activePlot}
            regionName={(() => {
              const z = describeCheonhaZoneAtCoord(selectedTile.q, selectedTile.r, 120);
              return `${z.regionName}(${z.tierLabel}) · ◆${z.nearestGateName}`;
            })()}
            allianceLabel={
              snapshot.myPlayer.allianceId
                ? (() => {
                    const a = snapshot.alliances.find((al) => al.id === snapshot.myPlayer?.allianceId);
                    return a ? `[${a.tag}] ${a.name}` : "소속 동맹";
                  })()
                : "무소속 군주"
            }
            myPlayer={snapshot.myPlayer}
            mySquads={snapshot.mySquads}
            isPending={isPending}
            onExecuteRelocate={handleExecuteRelocate}
            onInstantFinishPlot={handleInstantFinishPlot}
            onCancelPlot={handleCancelRelocationPlot}
            onDispatchMarch={(squadId, q, r, autoReturn) => {
              dispatchUnifiedMarch(
                squadId,
                q,
                r,
                autoReturn,
                `부지 (${q}, ${r})로 출진했습니다.`,
                () => setSelectedCoord(null)
              );
            }}
            onToggleBookmark={isGuestPreview ? guestPlay.handleToggleBookmark : s5.handleToggleBookmark}
            onCopyCoord={(label) => {
              if (typeof navigator !== "undefined" && navigator.clipboard) {
                navigator.clipboard.writeText(label).catch(() => undefined);
              }
              showToast("ok", `좌표 복사됨: ${label}`);
            }}
            onClose={() => setSelectedCoord(null)}
          />
        )}

      {/* 천하결전 공터(무귀속 토지) 클릭 시 3단 퀵 오버레이 (점령 / 행군 / 부지) */}
      {modal === "NONE" &&
        selectedTile &&
        !selectedCity &&
        !selectedBoss &&
        !selectedHomeOwner &&
        !selectedOwner &&
        !showFullTileDetail &&
        !(relocationState.activePlot &&
          selectedTile.q === relocationState.activePlot.q &&
          selectedTile.r === relocationState.activePlot.r) && (
          <EmptyTileQuickOverlay
            tile={selectedTile}
            regionName={(() => {
              const z = describeCheonhaZoneAtCoord(selectedTile.q, selectedTile.r, 120);
              return `${z.regionName}(${z.tierLabel}) · ◆${z.nearestGateName}`;
            })()}
            myPlayer={snapshot.myPlayer}
            mySquads={snapshot.mySquads}
            myGenerals={snapshot.myGenerals}
            isPending={isDispatchingMarch}
            autoRoadStepCount={previewRoadSteps.length}
            hybridSupplyDistance={null}
            autoRefillOnDispatch={autoRefillOnDispatch}
            infiniteStamina={devTestOptions.infiniteStamina}
            onToggleAutoRefillOnDispatch={toggleAutoRefillOnDispatch}
            onQuickRefillSquad={handleUnifiedSmartRefillSquad}
            onQuickChangeSquadTroop={isGuestPreview ? guestPlay.handleQuickChangeSquadTroop : undefined}
            plotCooldownLabel={(() => {
              const last = relocationState.lastPlotBuiltAtMs;
              if (!last) return null;
              const remainMs = last + 4 * 60 * 60 * 1000 - Date.now();
              if (remainMs <= 0) return null;
              const mins = Math.ceil(remainMs / 60_000);
              const h = Math.floor(mins / 60);
              const m = mins % 60;
              return h > 0 ? `${h}시간 ${m}분` : `${m}분`;
            })()}
            onOccupyTile={(squadId, q, r) => {
              dispatchUnifiedMarch(
                squadId,
                q,
                r,
                true,
                `(${q}, ${r}) 점령 출진했습니다.`,
                () => setSelectedCoord(null)
              );
            }}
            onMarchTile={(squadId, q, r) => {
              dispatchUnifiedMarch(
                squadId,
                q,
                r,
                false,
                `(${q}, ${r}) 행군 출진했습니다.`,
                () => setSelectedCoord(null)
              );
            }}
            onStartAutoPave={(squadId, q, r) => {
              const pavePlan = buildAutoPaveWaypoints({
                fromQ: relocationState.homeCoord.q,
                fromR: relocationState.homeCoord.r,
                targetQ: q,
                targetR: r,
                maxSteps: 5,
              });
              const nowMs = Date.now();
              setLocalFloatingTexts((curr) => [
                ...curr.filter((ft) => ft.endMs > nowMs),
                {
                  id: `autopave-${nowMs}`,
                  q,
                  r,
                  text: `🛤️ 자동 길뚫기 ${pavePlan.totalSteps}칸 출진!`,
                  color: "#67E8F9",
                  startMs: nowMs,
                  endMs: nowMs + 2600,
                },
              ]);
              dispatchUnifiedMarch(
                squadId,
                q,
                r,
                true,
                `🛤️ 자동 길뚫기 출진! 경로 ${pavePlan.previewLabel} → (${q}, ${r}) 점령 개시`,
                () => setSelectedCoord(null)
              );
            }}
            onStartPlot={handleStartRelocationPlot}
            onScoutTile={isGuestPreview ? guestPlay.handleScoutTile : s5.handleScoutTile}
            onOpenFullDetail={() => setShowFullTileDetail(true)}
            onToggleBookmark={isGuestPreview ? guestPlay.handleToggleBookmark : s5.handleToggleBookmark}
            onCopyCoord={(label) => {
              if (typeof navigator !== "undefined" && navigator.clipboard) {
                navigator.clipboard.writeText(label).catch(() => undefined);
              }
              showToast("ok", `좌표 복사됨: ${label}`);
            }}
            onClose={() => setSelectedCoord(null)}
          />
        )}

      {modal === "NONE" &&
        selectedTile &&
        !selectedCity &&
        !(relocationState.activePlot &&
          selectedTile.q === relocationState.activePlot.q &&
          selectedTile.r === relocationState.activePlot.r) &&
        (showFullTileDetail || Boolean(selectedBoss) || Boolean(selectedHomeOwner) || Boolean(selectedOwner)) && (
        <div className="pointer-events-none fixed inset-x-0 bottom-[68px] z-[29] flex justify-center px-3">
          <TileInspectorSheet
            tile={selectedTile}
            allTiles={threeLaneStreamedTiles}
            city={null}
            occupyingHomeOwner={selectedHomeOwner}
            enemyGarrisonStack={enemyStacksByKey[`${selectedTile.q},${selectedTile.r}`] ?? null}
            boss={selectedBoss}
            owner={selectedOwner}
            myPlayer={snapshot.myPlayer}
            mySquads={snapshot.mySquads}
            myGenerals={snapshot.myGenerals}
            season={season1Snapshot.season}
            isPending={isDispatchingMarch}
            overrideHomeCoord={relocationState.homeCoord}
            roadStepCount={previewRoadSteps.length}
            autoReplaceVictim={autoReplaceVictim}
            capturingTile={(isGuestPreview ? guestPlay.capturingTiles : localCapturingTiles)[`${selectedTile.q},${selectedTile.r}`] ?? null}
            onAbortTileCapture={isGuestPreview ? guestPlay.handleAbortTileCapture : handleAbortLocalTileCapture}
            autoRefillOnDispatch={autoRefillOnDispatch}
            onToggleAutoRefillOnDispatch={toggleAutoRefillOnDispatch}
            onQuickChangeSquadTroop={isGuestPreview ? guestPlay.handleQuickChangeSquadTroop : undefined}
            onQuickRefillSquad={handleUnifiedSmartRefillSquad}
            onQuickRecruit300={
              isGuestPreview
                ? () => guestPlay.handleRecruitTroops(300)
                : () =>
                    runAction(
                      () => recruitTroopsAction({ amount: 300 }),
                      "예비병 300명을 징병했습니다.",
                      () => soundEngine.playWarDrum()
                    )
            }
            onQuickHealWounded={
              isGuestPreview
                ? () => guestPlay.handleHealWounded(snapshot.myPlayer?.woundedTroops ?? 0)
                : undefined
            }
            onDispatchMarch={(squadId, q, r, autoReturn, onRoadOverride, routeMeta) => {
              dispatchUnifiedMarch(
                squadId,
                q,
                r,
                autoReturn,
                `(${q}, ${r}) 목표로 출진했습니다!`,
                () => setSelectedCoord(null),
                onRoadOverride,
                routeMeta
              );
            }}
            onStaminaShortToast={(msg) => showToast("err", msg)}
            commandQueues={
              isGuestPreview ? guestPlay.commandQueues : (snapshot.serverCommandQueues ?? {})
            }
            commandQueueDrafts={guestPlay.commandQueueDrafts}
            onAppendQueueDraft={guestPlay.handleAppendQueueDraft}
            onRemoveQueueDraft={guestPlay.handleRemoveQueueDraft}
            onStartCommandQueue={(squadId) => {
              if (isGuestPreview) {
                guestPlay.handleStartCommandQueue(squadId, () => setSelectedCoord(null));
                return;
              }
              const draft = guestPlay.commandQueueDrafts[squadId] ?? [];
              if (draft.length === 0) return;
              runAction(
                () => startServerCommandQueueAction({ squadId, commands: draft }),
                `서버 지령대열(${draft.length}단계) 실행을 시작했습니다.`,
                () => setSelectedCoord(null)
              );
            }}
            onAbortCommandQueue={(squadId) => {
              if (isGuestPreview) {
                guestPlay.handleAbortCommandQueue(squadId);
                return;
              }
              runAction(
                () => abortServerCommandQueueAction({ squadId }),
                "서버 지령대열을 중단했습니다."
              );
            }}
            roadProject={
              (snapshot.roadProjects ?? []).find(
                (rp) => rp.q === selectedTile.q && rp.r === selectedTile.r
              ) ?? null
            }
            onContributeRoad={
              isGuestPreview
                ? (q, r) => {
                    const ok = guestPlay.handleExecuteDay2SiegePrep({
                      kind: "ROAD_TILE",
                      tileCount: 1,
                      planId: "SMALL_ENG",
                      targetQ: q,
                      targetR: r,
                    });
                    if (ok) recordPmpHookSource("ROAD_BUILD", `(${q},${r}) 공성 도로 1칸 건설`);
                  }
                : (q, r) => {
                    startTransition(async () => {
                      const res = await contributeRoadProjectAction({ q, r, points: 50 });
                      if (!res.ok) {
                        showToast("err", res.error);
                        return;
                      }
                      setSnapshot(res.data.snapshot);
                      recordPmpHookSource("ROAD_BUILD", `(${q},${r}) 공유 도로 건설 기여`);
                      showToast(
                        "ok",
                        res.data.completed
                          ? `🛣️ (${q},${r}) 공유 도로가 완공되었습니다! 모든 군주가 사용할 수 있습니다.`
                          : `🛣️ (${q},${r}) 도로 건설 +${res.data.addedPoints}pt (${res.data.currentPoints}/${res.data.requiredPoints}pt)`
                      );
                    });
                  }
            }
            onCraftSiegeRam={
              isGuestPreview
                ? () => {
                    const ok = guestPlay.handleExecuteDay2SiegePrep({ kind: "CRAFT_RAM", count: 1 });
                    if (ok) recordPmpHookSource("CONVOY_ESCORT", "보강 충차 1대 제작");
                  }
                : undefined
            }
            onContributeCityConvoy={
              isGuestPreview
                ? (cityId) => {
                    const ok = guestPlay.handleExecuteDay2SiegePrep({
                      kind: "ESCORT_SUPPLY",
                      optionId: "LIGHT_ESCORT",
                      cityId,
                    });
                    if (ok) recordPmpHookSource("CONVOY_ESCORT", "충차 운송·호위 보급");
                  }
                : (cityId) => {
                    startTransition(async () => {
                      const res = await contributeCitySiegeConvoyAction({ cityId, points: 35 });
                      if (!res.ok) {
                        showToast("err", res.error);
                        return;
                      }
                      setSnapshot(res.data.snapshot);
                      recordPmpHookSource("CONVOY_ESCORT", "충차 운송·호위 보급");
                      showToast(
                        "ok",
                        res.data.oneTickReady
                          ? `🪵 충차 호위 완료 (${res.data.convoyProgress}/${res.data.convoyTarget})! 1틱 공방 준비 완료!`
                          : `🪵 충차 운송·호위 +${res.data.addedPoints}pt (${res.data.convoyProgress}/${res.data.convoyTarget})`
                      );
                    });
                  }
            }
            onRecallSquad={isGuestPreview ? guestPlay.handleRecallSquad : handleRecallSquad}
            onFieldSupply={isGuestPreview ? guestPlay.handleFieldSupply : s6.handleFieldSupply}
            onRelocateCapital={(q, r) => { s6.handleRelocateCapital(q, r); setSelectedCoord(null); }}
            onStartRelocationPlot={handleStartRelocationPlot}
            onOpenRelocationModal={(tab) => { setSelectedCoord(null); setRelocationModalTab(tab); }}
            activeRelocationPlot={relocationState.activePlot ? { q: relocationState.activePlot.q, r: relocationState.activePlot.r, ready: isPlotReady(relocationState.activePlot, Date.now()) } : null}
            onScoutTile={isGuestPreview ? guestPlay.handleScoutTile : s5.handleScoutTile}
            onToggleBookmark={isGuestPreview ? guestPlay.handleToggleBookmark : s5.handleToggleBookmark}
            onAttackBoss={(bossId, squadId) => { handleAttackBoss(bossId, squadId); setSelectedCoord(null); }}
            onBreakthroughStack={handleBreakthroughStack}
            onSpawnAiStackAtTile={(q, r) => handleSpawnEnemyGarrisonAt(q, r, "STANDARD")}
            onCreateRally={(input) => {
              if (isGuestPreview) guestPlay.handleCreateRally(input);
              else handleCreateRally(input);
              setSelectedCoord(null);
            }}
            developedLandCount={threeLaneStreamedTiles.filter((t) => snapshot.myPlayer && t.ownerPlayerId === snapshot.myPlayer.id && !t.cityId && t.resourceLevel >= 7).length}
            isLogisticsProfession={professionId === "LOGISTICS"}
            onDevelopLand={(squadId, q, r) => {
              if (!snapshot.myPlayer) return;
              const squad = snapshot.mySquads.find((s) => s.id === squadId);
              const tile = threeLaneStreamedTiles.find((t) => t.q === q && t.r === r);
              if (!squad || !tile) return;
              const devCount = threeLaneStreamedTiles.filter(
                (t) => snapshot.myPlayer && t.ownerPlayerId === snapshot.myPlayer.id && !t.cityId && t.resourceLevel >= 7
              ).length;
              const plan = resolveLandDevelopmentPlan({
                resourceLevel: tile.resourceLevel,
                isInnerCity: false,
                currentDevelopedCount: devCount,
                isLogisticsProfession: professionId === "LOGISTICS",
              });
              if (!plan.canDevelop || !plan.targetLevel) {
                showToast("err", plan.reason ?? "토지 개발 조건을 충족하지 못했습니다.");
                return;
              }
              const distFromHome = Math.abs(q - snapshot.myPlayer.homeQ) + Math.abs(r - snapshot.myPlayer.homeR);
              const supplyPoints = estimateArrivalSupply({ distanceFromSupplyOrigin: distFromHome });
              const result = resolveLandDevelopmentBattle({
                q,
                r,
                plan,
                myPlayerId: snapshot.myPlayer.id,
                myPlayerName: snapshot.myPlayer.nickname ?? "주공",
                squadName: squad.name,
                squadTroops: squad.troopsCount,
                squadMaxTroops: Math.max(squad.troopsCount, squad.maxTroops || 3000),
                squadTroopType: squad.troopType,
                supplyPoints,
                nowMs: Date.now(),
              });
              const upgradedTile = result.won ? { ...tile, resourceLevel: result.targetLevel } : tile;
              const nextSquadTroops = Math.max(200, squad.troopsCount - result.attackerLoss);
              threeLaneLocalOverlayRef.current = {
                ...threeLaneLocalOverlayRef.current,
                tilesByKey: result.won
                  ? {
                      ...threeLaneLocalOverlayRef.current.tilesByKey,
                      [`${q},${r}`]: upgradedTile,
                    }
                  : threeLaneLocalOverlayRef.current.tilesByKey,
                squadTroopsById: {
                  ...threeLaneLocalOverlayRef.current.squadTroopsById,
                  [squadId]: nextSquadTroops,
                },
                battleReports: [
                  result.battleReport,
                  ...threeLaneLocalOverlayRef.current.battleReports.filter((b) => b.id !== result.battleReport.id),
                ].slice(0, 40),
              };
              persistThreeLaneOverlay(snapshot.season.id, snapshot.myPlayer?.id);
              setSnapshot((prev) => ({
                ...prev,
                tiles: result.won
                  ? prev.tiles.map((t) => (t.q === q && t.r === r ? upgradedTile : t))
                  : prev.tiles,
                mySquads: prev.mySquads.map((s) =>
                  s.id === squadId ? { ...s, troopsCount: nextSquadTroops } : s
                ),
                myBattleReports: [
                  result.battleReport,
                  ...prev.myBattleReports.filter((b) => b.id !== result.battleReport.id),
                ].slice(0, 40),
              }));
              if (result.won) {
                soundEngine.playWarDrum();
                showToast("ok", `🌾 (${q},${r}) 토지 개발 성공! Lv.${tile.resourceLevel} → Lv.${result.targetLevel} 승급 (전보 기록)`);
                setSelectedCoord(null);
              } else {
                showToast("err", `⚔️ (${q},${r}) Lv.${result.targetLevel} 수비군 격파 실패 (손실 ${result.attackerLoss.toLocaleString()}명 · 전보 확인)`);
              }
            }}
            onTileAction={(params) => {
              if (isGuestPreview) {
                guestPlay.handleTileAction(params);
                return;
              }
              const mapSize = snapshot.season.mapSize;
              const isLocalTile =
                params.q < 0 ||
                params.q >= mapSize ||
                params.r < 0 ||
                params.r >= mapSize ||
                Boolean(threeLaneLocalOverlayRef.current.tilesByKey[`${params.q},${params.r}`]);
              if (isLocalTile) {
                const res = guestTileAction(snapshot, {}, params);
                if (res.ok) {
                  const overlay = threeLaneLocalOverlayRef.current;
                  const updatedTile = res.snapshot.tiles.find((t) => t.q === params.q && t.r === params.r);
                  if (updatedTile) overlay.tilesByKey[`${params.q},${params.r}`] = updatedTile;
                  for (const g of res.snapshot.myGenerals) {
                    overlay.generalProgressById[g.id] = { level: g.level, exp: g.exp };
                  }
                  persistThreeLaneOverlay(res.snapshot.season.id, res.snapshot.myPlayer?.id);
                  setSnapshot(res.snapshot);
                  soundEngine.playClick();
                  showToast("ok", res.summary);
                } else {
                  showToast("err", res.error);
                }
                return;
              }
              handleTileAction(params);
            }}
            onConvertTileToRoad={(q, r) => {
              if (isGuestPreview) {
                guestPlay.handleConvertTileToRoad(q, r, () => setSelectedCoord(null));
                return;
              }
              const res = guestConvertTileToRoad(snapshot, {}, q, r, {
                fallbackTile: selectedTile,
                overrideHomeCoord: relocationState.homeCoord,
              });
              if (res.ok) {
                const overlay = threeLaneLocalOverlayRef.current;
                const updatedTile = res.snapshot.tiles.find((t) => t.q === q && t.r === r);
                if (updatedTile) overlay.tilesByKey[`${q},${r}`] = updatedTile;
                persistThreeLaneOverlay(res.snapshot.season.id, res.snapshot.myPlayer?.id);
                setSnapshot(res.snapshot);
                soundEngine.playClick();
                setSelectedCoord(null);
                showToast("ok", res.message);
              } else {
                showToast("err", res.error);
              }
            }}
            onCancelTileRoad={(q, r) => {
              if (isGuestPreview) {
                guestPlay.handleCancelTileRoad(q, r, () => setSelectedCoord(null));
                return;
              }
              const res = guestCancelTileRoad(snapshot, {}, q, r, {
                fallbackTile: selectedTile,
              });
              if (res.ok) {
                const overlay = threeLaneLocalOverlayRef.current;
                const updatedTile = res.snapshot.tiles.find((t) => t.q === q && t.r === r);
                if (updatedTile) overlay.tilesByKey[`${q},${r}`] = updatedTile;
                persistThreeLaneOverlay(res.snapshot.season.id, res.snapshot.myPlayer?.id);
                setSnapshot(res.snapshot);
                soundEngine.playClick();
                setSelectedCoord(null);
                showToast("ok", res.message);
              } else {
                showToast("err", res.error);
              }
            }}
            onAbandonTile={(q, r) => {
              if (isGuestPreview) {
                guestPlay.handleAbandonTile(q, r, () => setSelectedCoord(null));
                return;
              }
              const mapSize = snapshot.season.mapSize;
              const isLocalTile =
                q < 0 ||
                q >= mapSize ||
                r < 0 ||
                r >= mapSize ||
                Boolean(threeLaneLocalOverlayRef.current.tilesByKey[`${q},${r}`]);
              if (isLocalTile) {
                const res = guestAbandonTile(snapshot, {}, q, r, {
                  fallbackTile: selectedTile,
                  overrideHomeCoord: relocationState.homeCoord,
                });
                if (res.ok) {
                  const overlay = threeLaneLocalOverlayRef.current;
                  const updatedTile = res.snapshot.tiles.find((t) => t.q === q && t.r === r);
                  if (updatedTile) overlay.tilesByKey[`${q},${r}`] = updatedTile;
                  persistThreeLaneOverlay(res.snapshot.season.id, res.snapshot.myPlayer?.id);
                  setSnapshot(res.snapshot);
                  soundEngine.playClick();
                  setSelectedCoord(null);
                  showToast("ok", `(${q}, ${r}) 영토를 포기했습니다.`);
                } else {
                  showToast("err", res.error);
                }
                return;
              }
              runAction(() => abandonTileAction({ q, r }), `(${q}, ${r}) 영토를 포기했습니다.`, () => setSelectedCoord(null));
            }}
            tileBattleReports={season1Snapshot.myBattleReports.filter(
              (r) => r.targetQ === selectedTile.q && r.targetR === selectedTile.r
            )}
            onOpenTileBattleReport={(reportId) => {
              setSelectedReportIdForModal(reportId ?? null);
              setSelectedCoord(null);
              setModal("REPORTS");
            }}
            onOpenMyCastle={() => { setCastleDefaultTab("CASTLE"); setModal("CASTLE"); setSelectedCoord(null); }}
            onOpenMySquad={() => { setSquadDefaultViewMode("SQUAD"); setModal("SQUAD"); setSelectedCoord(null); }}
            onClose={() => setSelectedCoord(null)}
          />
        </div>
      )}

      {/* #7 공성 배너 겹침 해소: 중앙 전장 부대와 하단 메뉴를 가리지 않게 상단 슬림 영역(top-[116px])으로 분리 배치! */}
      {siegeArena.siegeStage === "ONE_TICK_READY" && loopStep !== "SECOND_CHAIN_ONE_TICK" && (
        <div className="pointer-events-none fixed inset-x-0 top-[116px] z-[30] flex justify-center px-2 sm:top-[122px]">
          <div className="pointer-events-auto flex max-w-[94vw] flex-wrap items-center justify-center gap-1.5 rounded-lg border border-[#FACC15]/85 bg-[#16120B]/95 px-2.5 py-1.5 text-[11px] text-amber-100 shadow-[0_6px_22px_rgba(0,0,0,0.82)] sm:max-w-xl sm:gap-2 sm:px-3">
            <span className="font-black text-[#FEF08A]">
              🛡️ [3/4 1틱 공방] 원거리 마무리 불가 — 근접 투입!
            </span>
            <button
              type="button"
              onClick={() => siegeArena.executeManualFinalTickCapture("RANGED_SQUAD")}
              className="rounded border border-slate-500 bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-slate-200 hover:bg-slate-800"
            >
              🏹 원거리 시도
            </button>
            <button
              type="button"
              onClick={() => {
                const ok = siegeArena.executeManualFinalTickCapture("FINAL_TICK_ASSAULT");
                if (ok) recordPmpHookSource("CITY_SIEGE", "성채 1틱 공방 근접 막타 함락");
              }}
              className="tactics-btn-gold animate-pulse rounded px-2.5 py-0.5 text-[10.5px] font-black"
            >
              ⚔ 근접 막타! (함락)
            </button>
          </div>
        </div>
      )}

      {/* 첫 15분 플레이어 루프 + 두 번째 목표 사슬(7~15분) 통합 가이드 */}
      {modal === "NONE" && !selectedTile && !selectedCity && !devLabOpen && (() => {
        const primaryCity = snapshot.cities[0] ?? null;
        const primaryDon = resolveCityDonationInfo(primaryCity);
        return (
          <FirstSessionLoopOverlay
            step={loopStep}
            starter={starterGeneral}
            firstTarget={firstLoopTarget}
            battleSummary={loopBattleSummary}
            activeBattleLabel={loopActiveBattleLabel}
            activeMidDecisionNote={loopMidDecisionNote}
            lastResourceReceipt={loopLastResourceReceipt}
            oneTickFeedbackText={loopOneTickFeedback}
            redeployBannerMode={loopRedeployBannerMode}
            ambushCleared={loopAmbushCleared}
            prepCompletedReady={loopPrepCompletedReady}
            currentStamina={loopStamina}
            currentTroops={loopTroops}
            totalBattlesFought={Math.max(loopTotalBattles, snapshot.myBattleReports.length)}
            totalLosses={loopTotalLosses}
            phaseEndsAtMs={loopPhaseEndsAtMs}
            defeatReturnEndsAtMs={loopDefeatReturnEndsAtMs}
            investmentChoice={loopInvestment}
            selectedRoadOption={loopSelectedRoad}
            selectedEscortOption={loopSelectedEscort}
            primaryCityName={primaryCity?.name ?? "낙양"}
            primaryDonationItem={primaryDon.itemLabel}
            primaryDonationRecipient={primaryDon.recipientLabel}
            initialLoungeSelection={loungeSelection}
            participantSummary={{
              totalHumans: snapshot.players.filter((p) => p.factionType === "USER").length,
              weiCount: snapshot.players.filter((p) => p.factionType === "USER" && p.loungeFaction === "WEI").length,
              shuCount: snapshot.players.filter((p) => p.factionType === "USER" && p.loungeFaction === "SHU").length,
              wuCount: snapshot.players.filter((p) => p.factionType === "USER" && p.loungeFaction === "WU").length,
            }}
            isGuestPreview={isGuestPreview}
            seenSiegeShowcase={loopSeenSiege}
            seenStreakShowcase={loopSeenStreak}
            onPickStarter={(choice, factionId, roleId, startPresetId) => {
              const nextSel: SeasonLoungeSelection = {
                factionId,
                roleId,
                starterGeneralCode: choice.code,
                selectedAtIso: new Date().toISOString(),
              };
              setLoungeSelection(nextSel);
              if (isGuestPreview) {
                try {
                  window.localStorage.setItem(loungeStorageKey, JSON.stringify(nextSel));
                } catch {
                  // 무시
                }
                guestPlay.applyLoungeSelection(nextSel, choice, startPresetId);
              } else {
                // #4: 로그인 실시즌은 DB 컬럼(vertical_game.players)에 영속 저장!
                runAction(
                  () =>
                    saveLoungeSelectionAction({
                      factionId,
                      roleId,
                      starterGeneralCode: choice.code,
                    }),
                  `[${getSeasonFactionSpec(factionId).shortName} · ${getSeasonRoleSpec(roleId).name}] 세력·역할로 참전 준비를 마쳤습니다.`
                );
              }
              setStarterGeneral(choice);
              setLoopStamina(choice.startingStamina);
              setLoopTroops(choice.startingPower);

              // 세력별 천하결전 출생주 명당으로 주성·전술구조물·카메라 동기화 (이전 이주 이력 없을 때)
              const factionSpawn = CHEONHA_FACTION_SPAWN_COORDS[factionId];
              let relocatedToSpawn = false;
              if (
                factionSpawn &&
                relocationState.lastRelocationAtMs === null &&
                relocationState.lastResurgenceAtMs === null
              ) {
                const startRegionId: StartRegionId =
                  factionId === "WEI"
                    ? "BLUE_TOP_HOME"
                    : factionId === "WU"
                      ? "BLUE_BOT_HOME"
                      : "BLUE_MID_HOME";
                persistRelocationState({
                  ...relocationState,
                  startRegionId,
                  homeCoord: factionSpawn,
                });
                setTacticalStructures(
                  buildSurroundingTacticalStructures(factionSpawn.q, factionSpawn.r, 0, 120)
                );
                setWorldCameraCoord(factionSpawn);
                relocatedToSpawn = true;
              }

              if (isGuestPreview && startPresetId === "DAY2_SIEGE_PREP") {
                setLoopBuiltRoadCount(4);
                if (relocatedToSpawn && factionSpawn) {
                  setFocusCoord({
                    q: factionSpawn.q,
                    r: factionSpawn.r,
                    centerSpan2x2: true,
                    targetZoom: CHEONHA_INITIAL_FOCUS.zoom,
                    nonce: Date.now(),
                  });
                }
              } else if (isGuestPreview && startPresetId === "DAY3_FINAL_SIEGE") {
                setLoopBuiltRoadCount(8);
                const pCity = threeLaneCityEntities.find((c) => c.tier === 1) ?? threeLaneCityEntities[0];
                if (pCity) setFocusCoord({ q: pCity.centerQ, r: pCity.centerR, nonce: Date.now() });
              } else {
                if (relocatedToSpawn && factionSpawn) {
                  setFocusCoord({
                    q: factionSpawn.q,
                    r: factionSpawn.r,
                    centerSpan2x2: true,
                    targetZoom: CHEONHA_INITIAL_FOCUS.zoom,
                    nonce: Date.now(),
                  });
                } else if (firstLoopTarget) {
                  setFocusCoord({ q: firstLoopTarget.q, r: firstLoopTarget.r, nonce: Date.now() });
                }
              }
              // v1 Core 기둥 A: 참전 완료 즉시 다단계 오버레이 대신 1줄 핵심 가이드 바만 표시
              setLoopStep("COMPLETED");
              setCoreGuideDismissed(false);
              const fSpec = getSeasonFactionSpec(factionId);
              const rSpec = getSeasonRoleSpec(roleId);
              showToast(
                "ok",
                `🎖️ [${fSpec.shortName} · ${rSpec.name}${rSpec.f2pBoosted ? " ×1.5" : ""}] ${choice.name}(병력 ${choice.startingPower.toLocaleString()}) 참전 완료! 인접 토지를 점령하거나 내성을 개간하세요.`
              );
            }}
            onOpenSeasonFinale={() => {
              recordPmpHookSource("SEASON_COMPLETE", "72시간 3일천하 시즌 종료 결산 진입");
              setSeasonModalTab("FINALE");
            }}
            onFocusFirstTarget={() => {
              if (firstLoopTarget) {
                setFocusCoord({ q: firstLoopTarget.q, r: firstLoopTarget.r, nonce: Date.now() });
              }
            }}
            onDispatchFirstBattle={handleDispatchFirstLoopBattle}
            onMidWaitDecision={handleMidWaitDecision}
            onFinishPhaseNow={handleFinishCurrentPhaseNow}
            onSelectVictoryInvestment={handleSelectVictoryInvestment}
            onRedeployRealBattle={handleRedeployRealBattle}
            onDefeatRedeployChoice={handleDefeatRedeployChoice}
            onCompletePrepAndProceed={handleCompletePrepAndProceed}
            onStartRoadConstruction={handleStartRoadConstruction}
            onProceedToConvoy={() => setLoopStep("SECOND_CHAIN_CONVOY")}
            onStartConvoyAndAmbush={handleStartConvoyAndAmbush}
            onProceedToOneTick={handleProceedToOneTick}
            onTryOneTickAttack={(kind) => {
              const ok = siegeArena.executeManualFinalTickCapture(kind);
              if (!ok) {
                setLoopOneTickFeedback(
                  "성벽 5% 이하에서는 원거리로 마무리할 수 없습니다. 근접 부대를 투입하세요!"
                );
              } else {
                setLoopOneTickFeedback(null);
                setLoopSeenSiege(true);
                recordPmpHookSource("CITY_SIEGE", "성채 1틱 공방 근접 막타 함락");
                setLoopStep("SECOND_CHAIN_FINALE");
              }
            }}
            onLaunchSiegeOrStreak={(kind) => {
              if (kind === "SIEGE") {
                setLoopSeenSiege(true);
                siegeArena.launchCitySiegeWithNpcRetreatDemo();
              } else {
                setLoopSeenStreak(true);
                siegeArena.launchBowlingStrikeDemo("SIEGE_CONVOY");
              }
            }}
            onDismissLoop={() => setLoopStep("COMPLETED")}
          />
        );
      })()}

      {/* v1 Core 기둥 A: 첫 진입 핵심 가이드 1줄 바 (첫 전투 전까지 표시, 언제든 닫기 가능) */}
      {modal === "NONE" &&
        !selectedTile &&
        !selectedCity &&
        !devLabOpen &&
        loopStep === "COMPLETED" &&
        !coreGuideDismissed &&
        snapshot.myBattleReports.length === 0 && (
          <div className="pointer-events-none fixed inset-x-0 bottom-[74px] z-[24] flex justify-center px-3">
            <div className="pointer-events-auto flex max-w-2xl items-center gap-2 rounded-full border border-[#FACC15]/45 bg-[#12161F]/92 px-3.5 py-1.5 text-[11px] text-[#F4EFE4] shadow-[0_8px_24px_rgba(0,0,0,0.65)] backdrop-blur-md">
              <span className="truncate font-semibold">
                🎯 인접 토지를 클릭해 점령하거나 내성에서 토지를 개간·둔전해 병력을 키우세요.
              </span>
              {firstLoopTarget && (
                <button
                  type="button"
                  onClick={() => {
                    setFocusCoord({ q: firstLoopTarget.q, r: firstLoopTarget.r, nonce: Date.now() });
                    setSelectedCoord({ q: firstLoopTarget.q, r: firstLoopTarget.r });
                  }}
                  className="shrink-0 rounded-full border border-[#FACC15]/60 bg-[#FACC15]/15 px-2.5 py-0.5 text-[10.5px] font-black text-[#FEF08A] transition hover:bg-[#FACC15]/25"
                >
                  인접 토지
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setSelectedCoord(null);
                  setCastleDefaultTab("CASTLE");
                  setModal("CASTLE");
                }}
                className="shrink-0 rounded-full border border-emerald-400/50 bg-emerald-500/15 px-2.5 py-0.5 text-[10.5px] font-black text-emerald-200 transition hover:bg-emerald-500/25"
              >
                내성 개간
              </button>
              <button
                type="button"
                aria-label="핵심 가이드 닫기"
                onClick={() => setCoreGuideDismissed(true)}
                className="shrink-0 rounded-full px-1.5 py-0.5 text-[11px] font-bold text-[#94A3B8] transition hover:bg-white/10 hover:text-white"
              >
                ✕
              </button>
            </div>
          </div>
        )}

      <BottomCommandDock
        hasPlayer={Boolean(snapshot.myPlayer)}
        reportCount={snapshot.myBattleReports.length}
        chronicleBadgeCount={chronicleBadgeCount}
        welfareBadgeCount={
          (snapshot.myPlayer?.mailbox?.filter((m) => !m.claimed).length ?? 0) +
          (snapshot.myPlayer && snapshot.myPlayer.lastCheckinDate !== new Date().toISOString().slice(0, 10) ? 1 : 0)
        }
        generalBadgeCount={season1Snapshot.myGenerals.length > 0 ? 1 : 0}
        hideGachaInFirstSession={isFirstSessionActive}
        onOpenCastle={() => { setSelectedCoord(null); setCastleDefaultTab("CASTLE"); setModal("CASTLE"); }}
        onOpenSquad={() => { setSelectedCoord(null); setSquadDefaultViewMode("SQUAD"); setModal("SQUAD"); }}
        onOpenGenerals={() => { setSelectedCoord(null); setSquadDefaultViewMode("WAREHOUSE"); setModal("SQUAD"); }}
        onOpenTactics={() => { setSelectedCoord(null); setModal("TACTICS"); }}
        onOpenTavern={() => { setSelectedCoord(null); setModal("TAVERN"); }}
        onOpenExpedition={() => { setSelectedCoord(null); setModal("EXPEDITION"); }}
        onOpenDonation={() => { setSelectedCoord(null); setModal("DONATION"); }}
        onOpenChronicle={() => { setSelectedCoord(null); openChronicleModal(); }}
        onOpenAlliance={() => { setSelectedCoord(null); setModal("ALLIANCE"); }}
        onOpenReports={() => { setSelectedCoord(null); setModal("REPORTS"); }}
        onOpenBackpack={() => { setSelectedCoord(null); setModal("BACKPACK"); }}
        onOpenAppearance={() => {
          setSelectedCoord(null);
          setAppearanceDefaultTab("COSMETICS");
          setModal("APPEARANCE");
        }}
        onOpenRanking={() => { setSelectedCoord(null); setModal("RANKING"); }}
        onOpenRoleProfession={() => {
          setSelectedCoord(null);
          setSeasonModalTab(null);
          setModal("PROFESSION");
        }}
        onOpenCommunityLounge={() => {
          setDevLabOpen(false);
          setSeasonModalTab("SCHEDULE");
        }}
        onOpenArenaStrategist={() => handleOpenArenaStrategist("ARENA")}
        onOpenEvents={() => {
          setSelectedCoord(null);
          setModal("EVENTS");
        }}
        onOpenWelfare={() => {
          setSelectedCoord(null);
          setModal("WELFARE");
        }}
        onOpenThreeLaneCommand={() => {
          setDevLabOpen(false);
          setThreeLaneModalTab("CITIES");
        }}
        onOpenSeason3DayWar={() => {
          setDevLabOpen(false);
          setSeason3DayWarTab("TIMELINE");
        }}
        onOpenSettings={() => setModal("SETTINGS")}
        onFocusHome={() => focusMap(relocationState.homeCoord.q, relocationState.homeCoord.r, 1.15, true)}
      />

      {/* Phase C: 72시간 3일천하 · 구단/용병 역할(1·3·9·관료) · 핵심성 공성 & PosMul 기부 약정 원장 */}
      <Season3DayWarModal
        open={season3DayWarTab !== null}
        defaultTab={season3DayWarTab ?? "TIMELINE"}
        elapsedHours={season3DayElapsedHours}
        factionAttackBuffPct={blueActiveAttackBuffPct}
        logistics={officerLogistics}
        roster={clubRoster}
        coreSiege={coreSiegeState}
        donationLedger={donationLedger}
        lastPersonalReward={lastSeasonReward}
        onWarpElapsedHours={(hours) => {
          setSeason3DayWarpHours(hours);
          setSeasonPreviewElapsedSec(Math.min(72 * 3600 - 1, Math.max(0, Math.round(hours * 3600))));
          const nextTl = resolveSeason3DayTimeline({
            elapsedHours: hours,
            coreCityCaptured: Boolean(coreSiegeState.capturedBySide),
          });
          showToast("ok", `⏱️ 시점 전환: ${nextTl.spec.title} (${nextTl.countdownLabel})`);
        }}
        onToggleSupply={() => {
          setOfficerLogistics((prev) => {
            const nextVal = !prev.supplyActive;
            showToast(
              nextVal ? "ok" : "err",
              nextVal
                ? "📦 관료 보급선 정상 복구 — 아군 사기·공격력 100% 회복!"
                : "⚠️ 보급선 차단됨 — 아군 사기·공격력 -20% 페널티 적용!"
            );
            return { ...prev, supplyActive: nextVal };
          });
        }}
        onToggleEngineers={() => {
          setOfficerLogistics((prev) => {
            const nextVal = !prev.engineersDeployed;
            showToast(
              nextVal ? "ok" : "err",
              nextVal
                ? "🛠️ 관료 공병대 투입 완료 — 핵심성 성벽 피해 100% 정상화!"
                : "⚠️ 공병 미투입 — 성벽 파괴 피해 -70% 페널티 적용!"
            );
            return { ...prev, engineersDeployed: nextVal };
          });
        }}
        onExecuteCoreSiege={() => {
          const contrib = aggregateRoleContributions(clubRoster);
          const res = executeCoreCitySiegeAttack({
            siegeState: coreSiegeState,
            elapsedHours: season3DayElapsedHours,
            attackerSide: "BLUE",
            baseSiegePower: 2600,
            logistics: officerLogistics,
            factionAttackBuffPct: blueActiveAttackBuffPct,
            seasonNumber: snapshot.season.seasonNumber ?? 1,
            seasonCode: snapshot.season.code,
            mvpVanguardName: contrib.topVanguard?.nickname ?? "연무용병·천하무쌍",
            mvpOfficerName: contrib.topOfficer?.nickname ?? "목우유마·보급관",
            nowIso: new Date().toISOString(),
          });
          if (!res.ok) {
            showToast("err", res.reason ?? "핵심성 공성 불가");
            return;
          }
          setCoreSiegeState(res.nextSiegeState);
          if (res.capturedNow && res.confirmedPledge) {
            setDonationLedger((prev) => [res.confirmedPledge!, ...prev]);
            setLastSeasonReward(res.personalReward);
            recordPmpHookSource("SEASON_COMPLETE", "3일천하 핵심성 함락 & 기부 약정 확정");
            showToast(
              "ok",
              `🏆 핵심성 함락! 공익 기부 약정 ₩${res.confirmedPledge.pledgeBudgetKrw.toLocaleString()} 확정 (개인 보상 +${res.personalReward?.pmpReward ?? 0} PMP · 0 PMC)`
            );
          } else {
            showToast(
              "ok",
              `⚔️ 적 핵심성 공성 타격 -${res.damageDealt.toLocaleString()} (잔여 내구도 ${res.nextSiegeState.currentDurability.toLocaleString()})`
            );
          }
        }}
        onResetCoreSiege={() => {
          setCoreSiegeState(createInitialCoreSiegeState());
          setLastSeasonReward(null);
          showToast("ok", "🔄 핵심성 공성 시뮬레이션을 초기화했습니다.");
        }}
        onOpenArenaModal={() => handleOpenArenaStrategist("ARENA")}
        onOpenThreeLaneModal={(t) => {
          setDevLabOpen(false);
          setThreeLaneModalTab(t);
        }}
        onClose={() => setSeason3DayWarTab(null)}
      />

      {/* Phase A: 1일 연무전(24시간 Bo3) × AI 군사(3안 추천) 통합 모달 */}
      <ArenaAndStrategistModal
        open={arenaModalTab !== null}
        player={snapshot.myPlayer}
        allGenerals={season1Snapshot.allGenerals}
        myGenerals={season1Snapshot.myGenerals}
        defaultTab={arenaModalTab ?? "ARENA"}
        onNotify={(kind, message) => showToast(kind, message)}
        onClose={() => setArenaModalTab(null)}
      />

      {/* Phase B: 3라인 산맥 전장(120×120) · 3번째 버프성 · 5연맹(3고정+2숨김) 배치 & 관료 정찰 모달 */}
      <ThreeLaneCommandModal
        open={threeLaneModalTab !== null}
        defaultTab={threeLaneModalTab ?? "CITIES"}
        cities={threeLaneCities}
        cityOwners={threeLaneCityOwners}
        buffCities={buffCityStates}
        deployments={factionDeployments}
        scoutedLanes={scoutedEnemyLanes}
        mySide="BLUE"
        onFocusCity={(city) => {
          focusMap(city.q, city.r, 0.86);
          showToast(
            "ok",
            `🗺️ ${city.name} (${city.q}, ${city.r})로 메인 맵 카메라를 이동했습니다.`
          );
        }}
        onCaptureBuffCity={(cityId, newOwnerSide) => {
          const res = captureBuffCity({ states: buffCityStates, cityId, newOwnerSide });
          if (!res.ok) {
            showToast("err", res.reason ?? "버프성 점령 변경 실패");
            return;
          }
          setBuffCityStates(res.states);
          setThreeLaneCityOwners((prev) => ({ ...prev, [cityId]: newOwnerSide }));
          const cityName = threeLaneCities.find((c) => c.id === cityId)?.name ?? cityId;
          showToast(
            "ok",
            newOwnerSide === "BLUE"
              ? `🏰 ${cityName} 청진영 점령! 이제 4종 버프 중 1종을 활성화할 수 있습니다.`
              : `⚠️ ${cityName}을 홍진영에 빼앗겨 기존 진영 버프가 즉시 해제(OFF)되었습니다.`
          );
        }}
        onSelectBuffOption={(cityId, option: BuffCityOption) => {
          const res = selectBuffCityOption({
            states: buffCityStates,
            cityId,
            actorSide: "BLUE",
            option,
            nowIso: new Date().toISOString(),
          });
          if (!res.ok) {
            showToast("err", res.reason ?? "버프 선택 불가");
            return;
          }
          setBuffCityStates(res.states);
          const cityName = threeLaneCities.find((c) => c.id === cityId)?.name ?? cityId;
          showToast(
            "ok",
            `★ ${cityName} 버프 [${BUFF_CITY_SPECS[option].label}] 활성화! (4시간 고정 · 상실 시 즉시 해제)`
          );
        }}
        onAssignFlexLane={(allianceId, lane) => {
          const res = assignFlexAllianceLane({
            deployments: factionDeployments,
            allianceId,
            actorSide: "BLUE",
            targetLane: lane,
          });
          if (!res.ok) {
            showToast("err", res.reason ?? "자유 연맹 배치 실패");
            return;
          }
          setFactionDeployments(res.deployments);
          showToast(
            "ok",
            `🕵️ 아군 자유 전략 연맹을 ${LANE_LABELS[lane]}에 비공개 배치했습니다 (상대에게는 안개 처리).`
          );
        }}
        onScoutEnemyLane={(lane) => {
          const res = scoutEnemyLaneDeployments({
            deployments: factionDeployments,
            scoutSide: "BLUE",
            targetLane: lane,
            actorRole: "OFFICER",
          });
          if (!res.ok) {
            showToast("err", res.reason ?? "정찰 실패");
            return;
          }
          setFactionDeployments(res.deployments);
          setScoutedEnemyLanes((prev) => new Set([...prev, lane]));
          showToast("ok", res.summary);
        }}
        onClose={() => setThreeLaneModalTab(null)}
      />

      {/* F-11~14: 천하지도 전체 화면 모달 (성지·전투·동맹·개인 탭 / 9종 필터 / 동맹·진영 색상 토글 / 좌표 이동) */}
      <WorldAtlasModal
        open={worldAtlasOpen}
        mapSize={120}
        tiles={mergedKnownThreeLaneTiles}
        cities={threeLaneCityEntities}
        players={threeLaneWorldPlayers}
        alliances={snapshot.alliances}
        activeMarches={combinedActiveMarches}
        myPlayer={
          snapshot.myPlayer
            ? { ...snapshot.myPlayer, homeQ: relocationState.homeCoord.q, homeR: relocationState.homeCoord.r }
            : null
        }
        onJumpToCoord={(q, r) => focusMap(q, r)}
        onClose={() => setWorldAtlasOpen(false)}
      />

      {/* #4 · #5 · #20: 비공개 테스트 시즌방(코드 생성/참가) · 참가자 온라인 목록 · 2브라우저 테스트 가이드 */}
      <MultiplayerRoomModal
        open={multiplayerRoomOpen}
        isAuthenticated={isAuth}
        isGuestPreview={isGuestPreview}
        myPlayer={snapshot.myPlayer}
        players={snapshot.players}
        currentRoom={snapshot.currentPrivateRoom ?? null}
        isPending={isPending}
        onCreateRoom={(name) => {
          if (!isAuth || isGuestPreview) {
            showToast("err", "🔒 비공개 전장방 코드 발급은 PosMul 로그인 후 이용할 수 있습니다.");
            setMultiplayerRoomOpen(false);
            setModal("AUTH");
            return;
          }
          startTransition(async () => {
            const res = await createPrivateRoomAction({ name });
            if (!res.ok) {
              showToast("err", res.error);
              return;
            }
            setSnapshot(res.data.snapshot);
            showToast("ok", `🔒 비공개 전장방 [${res.data.name}] 생성! 코드: ${res.data.roomCode}`);
          });
        }}
        onJoinRoom={(code) => {
          if (!isAuth || isGuestPreview) {
            showToast("err", "🔒 비공개 전장방 참가는 PosMul 로그인 후 이용할 수 있습니다.");
            setMultiplayerRoomOpen(false);
            setModal("AUTH");
            return;
          }
          startTransition(async () => {
            const res = await joinPrivateRoomAction({ code });
            if (!res.ok) {
              showToast("err", res.error);
              return;
            }
            setSnapshot(res.data.snapshot);
            showToast("ok", `🔒 비공개 전장방 [${res.data.name}] (${res.data.roomCode})에 합류했습니다!`);
          });
        }}
        onLeaveRoom={() => {
          runAction(
            () => leavePrivateRoomAction(),
            "공개 실시즌 로비로 복귀했습니다."
          );
        }}
        onOpenAuth={() => setModal("AUTH")}
        onFocusCoord={(q, r) => focusMap(q, r)}
        onClose={() => setMultiplayerRoomOpen(false)}
      />

      {breakthroughResult && (
        <GarrisonBreakthroughModal
          result={breakthroughResult}
          currentStack={enemyStacksByKey[`${breakthroughResult.q},${breakthroughResult.r}`] ?? null}
          allGenerals={snapshot.allGenerals}
          mySquads={snapshot.mySquads}
          onFollowUpCharge={(squadId) =>
            handleBreakthroughStack(squadId, breakthroughResult.q, breakthroughResult.r)
          }
          onRespawnStack={(difficulty) => {
            setBreakthroughResult(null);
            handleSpawnEnemyGarrisonAt(breakthroughResult.q, breakthroughResult.r, difficulty);
          }}
          onClose={() => setBreakthroughResult(null)}
        />
      )}

      {siegeArena.victorySummary && (
        <SiegeVictoryBannerOverlay
          summary={siegeArena.victorySummary}
          onOpenSeasonFinale={() => {
            siegeArena.closeVictorySummary();
            setSeasonModalTab("FINALE");
          }}
          onClose={siegeArena.closeVictorySummary}
        />
      )}

      {/* 72시간 3일천하 일정(Day 1/2/3) · 시즌 종료 결산(기부 확정·기부처·랭킹) · 다음 시즌 사전 등록 모달 */}
      <SeasonThreeDayModal
        open={seasonModalTab !== null}
        initialTab={seasonModalTab ?? "SCHEDULE"}
        season={snapshot.season}
        players={snapshot.players}
        alliances={snapshot.alliances}
        tiles={snapshot.tiles}
        cities={snapshot.cities}
        myPlayerId={snapshot.myPlayer?.id ?? null}
        loungeSelection={loungeSelection}
        previewElapsedOverrideSec={seasonPreviewElapsedSec}
        loopBuiltRoadCount={loopBuiltRoadCount}
        loopConvoyCompleted={loopAmbushCleared || loopSeenSiege}
        isNextSeasonPreRegistered={isNextSeasonPreRegistered}
        seasonSettlement={snapshot.seasonSettlement ?? null}
        onFinalizeSeasonSettlement={
          !isGuestPreview
            ? () => {
                startTransition(async () => {
                  const res = await finalizeSeasonSettlementAction();
                  if (!res.ok) {
                    showToast("err", res.error);
                    return;
                  }
                  setSnapshot(res.data.snapshot);
                  showToast("ok", `🏆 ${res.data.summary}`);
                });
              }
            : undefined
        }
        persistenceSummary={buildUserPersistenceSummary({
          isAuthenticated: isAuth,
          isGuestPreview,
          season: snapshot.season,
          player: snapshot.myPlayer,
          myGenerals: season1Snapshot.myGenerals,
          loungeSelection,
        })}
        onExecuteDay2SiegePrep={
          isGuestPreview
            ? (action) => {
                const ok = guestPlay.handleExecuteDay2SiegePrep(action);
                if (!ok) return;
                if (action.kind === "ROAD_TILE") {
                  recordPmpHookSource("ROAD_BUILD", "Day 2 패널 공성 도로 건설");
                } else if (action.kind === "ESCORT_SUPPLY") {
                  recordPmpHookSource("CONVOY_ESCORT", "Day 2 패널 충차 호위 보급");
                }
              }
            : undefined
        }
        onChangePreviewElapsedSec={(sec) => {
          setSeason3DayWarpHours(null);
          setSeasonPreviewElapsedSec(sec);
        }}
        onTogglePreRegister={() => {
          if (!isGuestPreview) {
            runAction(
              () => preregisterNextSeasonAction(),
              "🔔 다음 시즌 사전 등록이 서버 계정에 저장되었습니다!",
              () => setIsNextSeasonPreRegistered(true)
            );
            return;
          }
          setIsNextSeasonPreRegistered((prev) => {
            const next = !prev;
            try {
              window.localStorage.setItem(preRegStorageKey, next ? "1" : "0");
            } catch {
              // 무시
            }
            showToast(
              "ok",
              next
                ? "🔔 시즌 2 · 호로관 72시간 3일천하 사전 등록이 완료되었습니다!"
                : "시즌 2 사전 등록을 취소했습니다."
            );
            return next;
          });
        }}
        onOpenLoungeDraft={() => {
          setSeasonModalTab(null);
          setLoopStep("PICK_STARTER");
        }}
        onClose={() => setSeasonModalTab(null)}
      />

      {/* 개발·테스트 전용 단일 통합 드로어 (실제 게임 HUD와 완벽 격리!) */}
      {snapshot.season.isTestSandbox !== false && (
        <DevTestSuiteDrawer
          open={devLabOpen}
          speedMultiplier={snapshot.season.speedMultiplier}
          isPending={isPending}
          selectedCoord={selectedCoord}
          killStreakSkin={siegeArena.killStreakSkin}
          defeatBrandSkin={siegeArena.defeatBrandSkin}
          activeStatusText={siegeArena.activeStatusText}
          devTestOptions={devTestOptions}
          onUpdateDevTestOptions={handleUpdateDevTestOptions}
          onDevRestoreAllStamina={() => {
            if (isGuestPreview) {
              guestPlay.handleDevRestoreAllStamina();
              return;
            }
            localStaminaCarryRef.current = {};
            let msg = "💚 모든 장수 체력이 이미 100/100입니다.";
            setSnapshot((prev) => {
              const res = guestInstantRestoreAllStamina(prev);
              msg = res.message;
              return res.snapshot;
            });
            soundEngine.playConscriptDone();
            showToast("ok", msg);
          }}
          onDevGrantResources={() => {
            if (isGuestPreview) {
              guestPlay.handleDevGrantResources(50000, 5000);
              return;
            }
            setSnapshot((prev) => {
              const res = guestGrantDevResources(prev, 50000, 5000);
              return res.ok ? res.snapshot : prev;
            });
            soundEngine.playFanfare(false);
            showToast("ok", "💰 [DEV] 전 자원 +50,000 · 예비병 +5,000 지급 완료!");
          }}
          onDevRefillAllSquads={handleUnifiedRefillAllSquads}
          onChangeSpeed={(spd) => {
            if (isGuestPreview) {
              guestPlay.handleChangeSpeed(spd);
              return;
            }
            runAction(
              () => setSeasonSpeedAction({ speedMultiplier: spd }),
              `시즌 가상 시계 배속을 ${spd}x로 전환했습니다.`
            );
          }}
          onTriggerAiTick={() => {
            void handleTriggerAiTick(false);
          }}
          onSpawnFrontlineGarrison={handleSpawnFrontlineEnemyGarrison}
          onSpawnGarrisonAtSelected={(q, r) => handleSpawnEnemyGarrisonAt(q, r, "STANDARD")}
          onChangeKillStreakSkin={siegeArena.setKillStreakSkin}
          onChangeDefeatBrandSkin={siegeArena.setDefeatBrandSkin}
          onLaunchBowling={siegeArena.launchBowlingStrikeDemo}
          onLaunchCitySiege={siegeArena.launchCitySiegeWithNpcRetreatDemo}
          onLaunchStreakMoment={siegeArena.launchStreakMomentPreview}
          onJumpSeasonPreviewDay={(elapsedSec, openFinale) => {
            setSeason3DayWarpHours(null);
            setSeasonPreviewElapsedSec(elapsedSec);
            setSeasonModalTab(openFinale ? "FINALE" : "SCHEDULE");
          }}
          onClearArena={() => {
            siegeArena.clearArena();
            setExtraInWorldStreaks([]);
          }}
          onClose={() => setDevLabOpen(false)}
        />
      )}

      {/* 모달 레이어 */}
      <GameModalLayer
        modal={modal}
        initialReportId={selectedReportIdForModal}
        snapshot={season1Snapshot}
        playersById={playersById}
        isAuth={isAuth}
        actorEmail={initialActorEmail}
        isPending={isPending}
        castleDefaultTab={castleDefaultTab}
        squadDefaultViewMode={squadDefaultViewMode}
        onSwitchModal={(next, mode, cTab) => {
          if (mode) setSquadDefaultViewMode(mode);
          if (cTab) setCastleDefaultTab(cTab);
          setModal(next);
        }}
        sprint6={
          isGuestPreview
            ? {
                ...s6,
                handleFieldSupply: guestPlay.handleFieldSupply,
                handleEmergencyDraft: guestPlay.handleEmergencyDraft,
              }
            : s6
        }
        chronicleDefaultTab={chronicleDefaultTab}
        lastExpedition={lastExpedition}
        lastPull={lastPull}
        onUpgradeBuilding={(buildingKey: BuildingKey) =>
          isGuestPreview
            ? guestPlay.handleUpgradeBuilding(buildingKey)
            : runAction(() => upgradeBuildingAction({ buildingKey }), "건물 증축이 완료되었습니다.", () => soundEngine.playFanfare(false))
        }
        castleExtraLevels={guestPlay.castleExtraLevels}
        activeCastleUpgrade={isGuestPreview ? guestPlay.activeCastleUpgrade : liveCastleUpgrade}
        innerLandLevels={innerLandLevels}
        innerLandTypes={innerLandTypes}
        tuntianUsed={innerLandTuntianUsed}
        onBattleInnerLand={handleBattleInnerLand}
        onExecuteInnerLandTuntian={handleExecuteInnerLandTuntian}
        onConvertInnerLand={handleConvertInnerLand}
        onStartCastleSixUpgrade={
          isGuestPreview
            ? guestPlay.handleStartCastleUpgrade
            : (buildingKey: CastleSixBuildingKey) => {
                const player = season1Snapshot.myPlayer;
                if (!player) return;
                if (liveCastleUpgrade) {
                  showToast("err", "이미 진행 중인 내성 건설이 있습니다. 완료 후 진행하세요.");
                  return;
                }
                const spec = CASTLE_SIX_BUILDINGS.find((b) => b.key === buildingKey);
                if (!spec) return;
                const curLv = getCastleBuildingLevel(player, buildingKey, guestPlay.castleExtraLevels);
                if (curLv >= spec.maxLevel) {
                  showToast("err", `${spec.name}은(는) 이미 최고 레벨(Lv.${spec.maxLevel})입니다.`);
                  return;
                }
                const plan = getCastleBuildingUpgradePlan(buildingKey, curLv);
                const timing = getEffectiveCastleUpgradeDurationSeconds(plan.durationSec, 1);
                const nowMs = Date.now();
                persistLiveCastleUpgrade({
                  buildingKey,
                  fromLevel: curLv,
                  targetLevel: curLv + 1,
                  startedAtMs: nowMs,
                  endsAtMs: nowMs + Math.round(timing.effectiveSec * 1000),
                });
                soundEngine.playClick();
                showToast("ok", `🏗️ ${spec.name} Lv.${curLv + 1} 건설 시작! (${timing.effectiveSec}초 후 완공)`);
              }
        }
        onInstantFinishCastleUpgrade={
          isGuestPreview
            ? guestPlay.handleInstantFinishCastleUpgrade
            : () => {
                if (!liveCastleUpgrade) return;
                const spec = CASTLE_SIX_BUILDINGS.find((b) => b.key === liveCastleUpgrade.buildingKey);
                if (!spec) return;
                persistLiveCastleUpgrade(null);
                runAction(
                  () => upgradeBuildingAction({ buildingKey: spec.dbBuildingKey }),
                  `⚡ ${spec.name} Lv.${liveCastleUpgrade.targetLevel} 가속 완공!`,
                  () => soundEngine.playFanfare(false)
                );
              }
        }
        loungeSelection={loungeSelection}
        professionTiers={guestPlay.professionTiers}
        roleLastChangedAtMs={guestPlay.roleLastChangedAtMs}
        onChangeProfessionRole={(roleId) => {
          if (isGuestPreview) {
            guestPlay.handleChangeProfessionRole(roleId);
            return;
          }
          const nextFaction = loungeSelection?.factionId ?? "SHU";
          const nextStarter = loungeSelection?.starterGeneralCode ?? "ZHAO_YUN";
          runAction(
            () =>
              saveLoungeSelectionAction({
                factionId: nextFaction,
                roleId,
                starterGeneralCode: nextStarter,
              }),
            `역할을 [${getSeasonRoleSpec(roleId).name}]으로 변경해 DB에 저장했습니다.`
          );
        }}
        onUpgradeProfessionTier={
          isGuestPreview ? guestPlay.handleUpgradeProfessionTier : undefined
        }
        onOpenLoungeFromProfession={() => {
          setModal("NONE");
          setLoopStep("PICK_STARTER");
        }}
        onGoSelectTarget={() => {
          setModal("NONE");
          if (firstLoopTarget) {
            focusMap(firstLoopTarget.q, firstLoopTarget.r);
          } else if (snapshot.myPlayer) {
            focusMap(relocationState.homeCoord.q + 2, relocationState.homeCoord.r);
          }
          showToast("ok", "🎯 목표 타일을 선택했습니다! [개척 출진] 버튼을 눌러 실제 전투를 진행하세요.");
        }}
        currentSeasonDay={seasonPhaseSummary.currentDay}
        seasonCountdownLabel={seasonPhaseSummary.countdownLabel}
        nextDayCountdownLabel={seasonPhaseSummary.nextDayLabel}
        isSeasonEnded={seasonPhaseSummary.isSeasonEnded}
        expeditionUsage={guestPlay.expeditionUsage}
        activeExpedition={guestPlay.activeExpedition}
        onStartExpedition={guestPlay.handleStartExpedition}
        onResolveExpeditionChoice={guestPlay.handleResolveExpeditionChoice}
        eventLedger={guestPlay.eventLedger}
        eventLedgerByDay={guestPlay.eventLedgerByDay}
        claimedEventIds={guestPlay.claimedEventIds}
        unlockedCosmetics={guestPlay.unlockedCosmetics}
        onClaimSeasonEvent={(eventId) =>
          guestPlay.handleClaimSeasonEvent(
            eventId,
            seasonPhaseSummary.currentDay,
            seasonPhaseSummary.isSeasonEnded
          )
        }
        onAutoClaimSeasonEnd={guestPlay.handleAutoClaimSeasonEndEvents}
        incomingEnemyMarches={
          isGuestPreview
            ? guestPlay.incomingEnemyMarches
            : snapshot.activeMarches
                .filter((m) => {
                  if (!snapshot.myPlayer) return false;
                  if (m.playerId === snapshot.myPlayer.id) return false;
                  if (m.status !== "MARCHING" || m.actionType === "RETURN") return false;
                  const targetTile = snapshot.tiles.find(
                    (t) => t.q === m.targetQ && t.r === m.targetR
                  );
                  const isTargetingMe =
                    (m.targetQ === relocationState.homeCoord.q && m.targetR === relocationState.homeCoord.r) ||
                    targetTile?.ownerPlayerId === snapshot.myPlayer.id;
                  return isTargetingMe;
                })
                .map<IncomingEnemyMarch>((m) => {
                  const attacker = playersById.get(m.playerId);
                  return {
                    id: m.id,
                    attackerName: attacker?.nickname ?? "적 군주",
                    attackerTroops: Number(m.predictedJson?.attackerPower ?? 1000),
                    originQ: m.originQ,
                    originR: m.originR,
                    targetQ: m.targetQ,
                    targetR: m.targetR,
                    targetLabel: `(${m.targetQ}, ${m.targetR})`,
                    startedAtMs: Date.parse(m.departedAt) || Date.now(),
                    arrivesAtMs: Date.parse(m.arrivesAt),
                    status: "INCOMING",
                    defenseBonusTroops: 0,
                  };
                })
        }
        onSpawnIncomingEnemy={guestPlay.handleSpawnIncomingEnemy}
        onRespondIncomingEnemy={(marchId, mode: EnemyResponseMode) => {
          if (isGuestPreview) {
            guestPlay.handleRespondIncomingEnemy(marchId, mode);
            return;
          }
          if (mode === "INTERCEPT") {
            const readySquad = snapshot.mySquads.find(
              (s) => (s.status === "IDLE" || s.status === "GARRISONED") && s.troopsCount >= 100
            );
            if (!readySquad) {
              showToast("err", "요격 출진 가능한 대기 부대(병력 100+)가 없습니다.");
              return;
            }
            startTransition(async () => {
              const res = await interceptEnemyMarchAction({
                defenderSquadId: readySquad.id,
                enemyMarchId: marchId,
              });
              if (!res.ok) {
                showToast("err", res.error);
                return;
              }
              setSnapshot(res.data.snapshot);
              showToast("ok", res.data.summary);
            });
            return;
          }
          showToast(
            "ok",
            mode === "DEFEND"
              ? "🛡️ 수비 배치 지령: 본성/영지 수비 태세를 유지합니다."
              : "🏃 막사 후퇴 지령: 부대를 본성으로 안전 귀환시킬 수 있습니다."
          );
        }}
        onRecallSquad={isGuestPreview ? guestPlay.handleRecallSquad : handleRecallSquad}
        allianceContributionPoints={guestPlay.allianceContributionPoints}
        stratagemLastUsedAtMs={guestPlay.stratagemLastUsedAtMs}
        activeStratagems={guestPlay.activeStratagems}
        onUseStratagem={guestPlay.handleUseAllianceStratagem}
        aiDiplomacyState={guestPlay.aiDiplomacyState}
        onGuestDiplomacyCard={guestPlay.handleSendAiDiplomacyCard}
        commandQueues={
          isGuestPreview ? guestPlay.commandQueues : (snapshot.serverCommandQueues ?? {})
        }
        commandQueueDrafts={guestPlay.commandQueueDrafts}
        onAbortCommandQueue={(squadId) => {
          if (isGuestPreview) {
            guestPlay.handleAbortCommandQueue(squadId);
            return;
          }
          runAction(
            () => abortServerCommandQueueAction({ squadId }),
            "서버 지령대열을 중단했습니다."
          );
        }}
        onClearCommandQueueDrafts={guestPlay.handleClearCommandQueueDrafts}
        onStartCommandQueue={(squadId) => {
          if (isGuestPreview) {
            guestPlay.handleStartCommandQueue(squadId);
            return;
          }
          const draft = guestPlay.commandQueueDrafts[squadId] ?? [];
          if (draft.length === 0) return;
          runAction(
            () => startServerCommandQueueAction({ squadId, commands: draft }),
            `서버 지령대열(${draft.length}단계) 실행을 시작했습니다.`
          );
        }}
        onRecruitTroops={(amount: number) =>
          isGuestPreview
            ? guestPlay.handleRecruitTroops(amount)
            : runAction(() => recruitTroopsAction({ amount }), `예비병 ${amount.toLocaleString()}명을 징병했습니다.`, () => soundEngine.playWarDrum())
        }
        onRefillAllSquads={handleUnifiedRefillAllSquads}
        onHealWounded={isGuestPreview ? guestPlay.handleHealWounded : handleHealWounded}
        onMarketTrade={isGuestPreview ? guestPlay.handleMarketTrade : handleMarketTrade}
        onRunExpedition={
          isGuestPreview
            ? () => guestPlay.handleRunExpedition(setLastExpedition)
            : handleRunExpedition
        }
        onSetPolicy={(policyCode: PolicyCode) =>
          isGuestPreview
            ? guestPlay.handleSetPolicy(policyCode)
            : runAction(() => setPolicyAction({ policyCode }), "군주 치세 정책이 변경되었습니다.")
        }
        onCollectTax={isGuestPreview ? guestPlay.handleCollectTax : s5.handleCollectTax}
        onAssignOfficer={s5.handleAssignOfficer}
        onAwakenOrUpgradeTactic={s5.handleAwakenOrUpgradeTactic}
        onDonateAllianceTech={
          isGuestPreview ? guestPlay.handleDonateAllianceTech : s5.handleDonateAllianceTech
        }
        onUpdateAllianceNotice={s5.handleUpdateAllianceNotice}
        onSaveSquad={(params) => {
          if (isGuestPreview) {
            guestPlay.handleSaveSquad(params);
            return;
          }
          threeLaneLocalOverlayRef.current.squadTroopsById[params.squadId] = params.assignTroops;
          persistThreeLaneOverlay(snapshot.season.id, snapshot.myPlayer?.id);
          runAction(
            () => configureSquadAction(params),
            "부대 편성 및 전술 진형이 저장되었습니다."
          );
        }}
        onUpgradeGeneral={(params) => {
          if (isGuestPreview) {
            guestPlay.handleUpgradeGeneral(params);
            return;
          }
          // 1) UI 즉시 낙관적 반영 + 토스트 노출 (전법 장착 체감 지연 0ms & 글로벌 isPending 미잠금)
          setSnapshot((prev) => ({
            ...prev,
            myGenerals: prev.myGenerals.map((pg) =>
              pg.id === params.pgId
                ? {
                    ...pg,
                    equippedTactic1: params.tactic1,
                    equippedTactic2: params.tactic2,
                    bonusMight: (pg.bonusMight ?? 0) + params.addMight,
                    bonusIntellect: (pg.bonusIntellect ?? 0) + params.addIntellect,
                    bonusLeadership: (pg.bonusLeadership ?? 0) + params.addLeadership,
                    bonusSpeed: (pg.bonusSpeed ?? 0) + params.addSpeed,
                  }
                : pg
            ),
          }));
          soundEngine.playClick();
          showToast("ok", "장수 전법 장착 및 능력치 배분이 적용되었습니다.");
          // 2) 서버 DB 비동기 동기화
          void upgradeGeneralAction(params)
            .then((res) => {
              if (res.ok) {
                setSnapshot(res.data);
              } else {
                showToast("err", res.error);
              }
            })
            .catch((err) => {
              showToast("err", err instanceof Error ? err.message : "전법 서버 저장 중 오류가 발생했습니다.");
            });
        }}
        onSwapGeneralLevels={handleSwapGeneralLevels}
        onEquipItem={(equipmentId, pgId) => runAction(() => equipItemAction({ equipmentId, pgId }), pgId ? "장수 보물을 장착했습니다." : "장수 보물을 해제했습니다.", () => soundEngine.playFanfare(false))}
        onGachaPull={handleGachaPull}
        onFreeGachaPull={handleFreeGachaPull}
        onCreateAlliance={(p) =>
          isGuestPreview
            ? guestPlay.handleCreateAlliance(p)
            : runAction(() => createAllianceAction(p), `[${p.tag}] ${p.name} 연맹이 창설되었습니다!`)
        }
        onJoinAlliance={(allianceId) =>
          isGuestPreview
            ? guestPlay.handleJoinAlliance(allianceId)
            : runAction(() => joinAllianceAction({ allianceId }), "연맹에 가입했습니다! 연맹원 영토 연지가 공유됩니다.")
        }
        onLeaveAlliance={() =>
          isGuestPreview
            ? guestPlay.handleLeaveAlliance()
            : runAction(() => leaveAllianceAction(), "연맹에서 탈퇴했습니다.")
        }
        onClaimChronicle={handleClaimChronicle}
        onAttackBoss={handleAttackBoss}
        onCreateRally={isGuestPreview ? guestPlay.handleCreateRally : handleCreateRally}
        onJoinRally={isGuestPreview ? guestPlay.handleJoinRally : handleJoinRally}
        onFocusCoord={(q, r) => focusMap(q, r)}
        onJoinSeason={(payload) =>
          runAction(
            () =>
              joinSeasonAction({
                nickname: payload.nickname,
                loungeFaction: payload.loungeFaction,
                loungeRole: payload.loungeRole,
                starterGeneralCode: payload.starterGeneralCode,
              }),
            `${payload.nickname} 군주님, 비중복 스폰 배정 완료! 중원 지도로 진입합니다.`,
            (data) => {
              setModal("NONE");
              setLoopStep("FIRST_TARGET");
              if (data.myPlayer) focusMap(relocationState.homeCoord.q, relocationState.homeCoord.r);
            }
          )
        }
        onShareReportToAllianceChat={(report) => {
          const outcomeKr =
            report.outcome === "VICTORY" ? "승리" : report.outcome === "DRAW" ? "무승부" : "패배";
          const cleanSummary = report.summary.split("| [예측 vs 실제]")[0]?.trim() ?? report.summary;
          const shortSummary = cleanSummary.length > 90 ? `${cleanSummary.slice(0, 89).trimEnd()}…` : cleanSummary;
          const msg = `[전보 공유] (${report.targetQ}, ${report.targetR}) ${outcomeKr} · 아군 -${report.attackerLosses.toLocaleString()}명 / 적군 -${report.defenderLosses.toLocaleString()}명 — ${shortSummary}`;
          if (isGuestPreview) {
            guestPlay.handleSendChat("ALLIANCE", msg);
            showToast("ok", `📢 (${report.targetQ}, ${report.targetR}) 전보를 동맹 채팅에 좌표 링크와 함께 공유했습니다!`);
          } else {
            const channel = snapshot.myPlayer?.allianceId ? "ALLIANCE" : "WORLD";
            handleSendChat(channel, msg);
            showToast(
              "ok",
              `📢 (${report.targetQ}, ${report.targetR}) 전보를 ${channel === "ALLIANCE" ? "동맹" : "세계"} 채팅에 공유했습니다!`
            );
          }
        }}
        onAuthSuccess={() => { setIsAuth(true); window.location.reload(); }}
        showTileLevels={showTileLevels}
        showSupplyRange={showSupplyRange}
        mySelectedRole={loungeSelection?.roleId ?? null}
        myLoopRoadBuiltCount={loopBuiltRoadCount}
        myLoopConvoyCompleted={loopAmbushCleared || loopSeenSiege}
        appearanceDefaultTab={appearanceDefaultTab}
        activeKillStreakSkin={siegeArena.killStreakSkin}
        activeDefeatBrandSkin={siegeArena.defeatBrandSkin}
        onSelectKillStreakSkin={siegeArena.setKillStreakSkin}
        onSelectDefeatBrandSkin={siegeArena.setDefeatBrandSkin}
        onLaunchBrandPreviewOnMap={() => siegeArena.launchBowlingStrikeDemo("ROAD_CONSTRUCTION")}
        onToggleTileLevels={() => setShowTileLevels((v) => !v)}
        onToggleSupplyRange={() => setShowSupplyRange((v) => !v)}
        onUpdateQol={isGuestPreview ? guestPlay.handleUpdateQol : handleUpdateQol}
        isGuestPreview={isGuestPreview}
        onResetGuestData={() => setResetConfirmOpen(true)}
        onOpenRelocation={(tab) => {
          setReturnToCastleAfterRelocation(modal === "CASTLE");
          setModal("NONE");
          setRelocationModalTab(tab);
        }}
        onOpenSquadBarracks={() => {
          setSquadDefaultViewMode("SQUAD");
          setModal("SQUAD");
        }}
        onOpenBattleReports={() => setModal("REPORTS")}
        onCloseCastle={() => { setCastleDefaultTab("CASTLE"); setModal("NONE"); }}
        onCloseModal={() => setModal("NONE")}
      />
      {relocationModalTab && snapshot.myPlayer && (
        <CastleRelocationModal
          defaultTab={relocationModalTab}
          state={relocationState}
          hasAlliance={Boolean(snapshot.myPlayer.allianceId)}
          onExecuteRelocate={handleExecuteRelocate}
          onInstantFinishPlot={handleInstantFinishPlot}
          onFocusPlot={(q, r) => {
            setRelocationModalTab(null);
            setReturnToCastleAfterRelocation(false);
            focusMap(q, r, 1.35, false);
          }}
          onExecuteResurgence={handleExecuteResurgence}
          onClose={() => {
            setRelocationModalTab(null);
            if (returnToCastleAfterRelocation) {
              setReturnToCastleAfterRelocation(false);
              setModal("CASTLE");
            }
          }}
        />
      )}
    </div>
  );
}
