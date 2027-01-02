"use client";

import { useEffect, useMemo, useState } from "react";
import { Castle, Clock, Compass, Flame, Flag, RotateCcw, ShieldAlert, Swords, X } from "lucide-react";
import {
  cancelScheduledTileSiegeAction,
  saveScheduledTileSiegeAction,
} from "@/app/actions/cheonha-mod24.actions";
import { hydrateScheduledTileSieges } from "@/domain/services/cheonha-qol-persistence-policy";
import type {
  BattleReportEntity,
  BookmarkKind,
  CityEntity,
  HexTileEntity,
  MapBookmark,
  PlayerEntity,
  PlayerGeneralEntity,
  SeasonConfig,
  SharedRoadProjectEntity,
  SquadEntity,
  TileCaptureProgressEntity,
  WorldBossEntity,
} from "@/domain/entities/game-models";
import { useSharedNowMs } from "../hooks/useSharedClock";
import { HexCoord } from "@/domain/value-objects/hex-coord";
import { TROOP_LABELS, type TroopType } from "@/domain/value-objects/troop-type";
import {
  evaluateFieldStructureCombatModifiers,
  generateDeterministicGarrisonInfo,
  isScoutReportValid,
} from "@/domain/services/slg-depth-systems";
import {
  estimateCommandQueuePlan,
  isTerminalQueueCommand,
  MAX_COMMAND_QUEUE_LENGTH,
  SQUAD_QUEUE_COMMAND_SPECS,
  type SquadActiveCommandQueue,
  type SquadQueueCommandItem,
  type SquadQueueCommandType,
} from "@/domain/services/command-queue-policy";
import {
  calculateInnerCastleGarrisonTroops,
  getEnemyCastleAssaultBriefing,
  getSiegeDamageMultiplierForTroopType,
  isFriendlyAdjacentToMainCastleFootprint,
} from "@/domain/services/castle-assault-policy";
import { evaluateNightBattleProtection } from "@/domain/services/cheongyeol-combat-depth";
import { getSeasonRoleCombatBonuses } from "@/domain/services/season-macro-policy";
import {
  evaluateMainCastleEligibility,
  getMainCastleFootprintCoords,
} from "@/domain/services/map-footprint-policy";
import type { TileGarrisonStack } from "@/domain/services/garrison-stack-breakthrough.service";
import {
  calculateLoopStaminaCost,
  calculateUnifiedMarchDurationSeconds,
  formatMarchSecondsLabel,
  predictMarchRoutePlans,
  resolveEffectiveDefenderPower,
  SIEGE_DAY2_SINK_COSTS,
  type MarchRouteMode,
} from "@/domain/services/player-loop-config";
import {
  compareChokepointVsDetour,
  evaluateSupplyLinePenalty,
} from "@/domain/services/strategic-terrain-policy";
import {
  calculateMarchMorale,
  getMoraleCombatMultiplier,
} from "@/domain/services/morale-and-wounded";

import { getSquadDispatchOrigin } from "@/domain/services/qol-and-rematch";
import { rankSquadsForTarget } from "@/domain/services/supply-and-counter-policy";
import { estimateBattleOdds, FORMATION_SPECS } from "@/domain/services/synergy-and-formation";
import {
  createScheduledSiegeReservation,
  formatScheduledSiegeCountdown,
  getScheduledSiegeRemainingSec,
  isScheduledSiegeDue,
  resolveScoutDifficultyBadge,
  SCHEDULED_SIEGE_DELAY_PRESETS,
  type ScheduledSiegeReservation,
} from "@/domain/services/scheduled-siege-policy";
import {
  evaluateReserveTroopRisk,
  getTileProsperityBonus,
  resolveAnyTileGarrisonProfile,
} from "@/domain/services/tile-defender-tiers";
import { soundEngine } from "../assets/sound-engine";
import { getTerritoryStyle } from "../canvas/territory-palette";
import type { CreateRallyInput } from "./ChronicleAndBossModal";
import { TileBossCard } from "./TileBossCard";
import { evaluateCombinedBattlefieldModifiers } from "@/domain/services/battlefield-modifiers-bridge";
import {
  isAdjacentToRiver,
  isTileFlammable,
  type ActiveTerrainTacticState,
  type BattlefieldTerrainTactic,
} from "@/domain/services/battlefield-terrain-tactics";
import { TileOwnedActionsPanel } from "./TileOwnedActionsPanel";
import { TileBookmarkButton, TileRoadAndReplaceNotice, TileScoutCard } from "./TileScoutAndBookmarkBar";

interface TileInspectorSheetProps {
  readonly tile: HexTileEntity;
  readonly allTiles?: ReadonlyArray<HexTileEntity>;
  readonly city: CityEntity | null;
  /** 클릭한 타일이 7타일(반경 1) 유저/AI 주성 영지 내부일 때 해당 주성 군주 */
  readonly occupyingHomeOwner?: PlayerEntity | null;
  /** 타일 위 적 주둔 방어선(다부대 스택) */
  readonly enemyGarrisonStack?: TileGarrisonStack | null;
  readonly boss?: WorldBossEntity | null;
  readonly owner: PlayerEntity | null;
  readonly myPlayer: PlayerEntity | null;
  readonly mySquads: ReadonlyArray<SquadEntity>;
  readonly myGenerals: ReadonlyArray<PlayerGeneralEntity>;
  readonly season: SeasonConfig;
  readonly isPending: boolean;
  readonly overrideHomeCoord?: { readonly q: number; readonly r: number } | null;
  readonly roadStepCount?: number;
  readonly autoReplaceVictim?: HexTileEntity | null;
  readonly onDispatchMarch: (
    squadId: string,
    q: number,
    r: number,
    autoReturn?: boolean,
    onRoadOverride?: boolean,
    routeMeta?: { readonly distanceTiles: number; readonly routeLabel: string; readonly requiredStamina: number }
  ) => void;
  /** #5: 체력 부족 시 선택 경로 실제 필요/현재 체력과 회복 안내 토스트 발송 (무반응 0건) */
  readonly onStaminaShortToast?: (message: string) => void;
  readonly commandQueues?: Readonly<Record<string, SquadActiveCommandQueue>>;
  readonly commandQueueDrafts?: Readonly<Record<string, ReadonlyArray<SquadQueueCommandItem>>>;
  readonly onAppendQueueDraft?: (squadId: string, item: Omit<SquadQueueCommandItem, "id">) => void;
  readonly onRemoveQueueDraft?: (squadId: string, index: number) => void;
  readonly onStartCommandQueue?: (squadId: string) => void;
  readonly onAbortCommandQueue?: (squadId: string) => void;
  readonly onRecallSquad?: (squadId: string) => void;
  readonly onFieldSupply?: (squadId: string) => void;
  readonly onRelocateCapital?: (q: number, r: number) => void;
  readonly onStartRelocationPlot?: (q: number, r: number) => void;
  readonly onOpenRelocationModal?: (tab: "RELOCATE" | "RESURGENCE") => void;
  readonly activeRelocationPlot?: { readonly q: number; readonly r: number; readonly ready: boolean } | null;
  readonly onScoutTile?: (q: number, r: number) => void;
  readonly onToggleBookmark?: (
    current: ReadonlyArray<MapBookmark>,
    target: { q: number; r: number; label: string; kind: BookmarkKind }
  ) => void;
  readonly onAttackBoss?: (bossId: string, squadId: string) => void;
  readonly onBreakthroughStack?: (squadId: string, q: number, r: number) => void;
  readonly onSpawnAiStackAtTile?: (q: number, r: number) => void;
  readonly onCreateRally?: (input: CreateRallyInput) => void;
  readonly developedLandCount?: number;
  readonly isLogisticsProfession?: boolean;
  readonly onDevelopLand?: (squadId: string, q: number, r: number) => void;
  readonly onTileAction: (params: {
    q: number;
    r: number;
    action: "SWEEP" | "TUNTIAN" | "BUILD_FORT" | "BUILD_WATCHTOWER" | "BUILD_BARRICADE";
    squadId?: string | null;
  }) => void;
  readonly onAbandonTile: (q: number, r: number) => void;
  readonly onConvertTileToRoad?: (q: number, r: number) => void;
  readonly onCancelTileRoad?: (q: number, r: number) => void;
  readonly tileBattleReports?: ReadonlyArray<BattleReportEntity>;
  readonly onOpenTileBattleReport?: (reportId?: string | null) => void;
  readonly roadProject?: SharedRoadProjectEntity | null;
  readonly onContributeRoad?: (q: number, r: number) => void;
  readonly onContributeCityConvoy?: (cityId: string) => void;
  readonly onCraftSiegeRam?: () => void;
  readonly capturingTile?: TileCaptureProgressEntity | null;
  readonly onAbortTileCapture?: (tileKey: string) => void;
  /** Cycle 2-2 & 천하결전 QoL: 출진 창 원클릭 병종 전환 · 스마트 만충 · 출진 시 자동 만충 토글 · 부상 치료 */
  readonly autoRefillOnDispatch?: boolean;
  readonly onToggleAutoRefillOnDispatch?: () => void;
  readonly onQuickChangeSquadTroop?: (squadId: string, troopType: TroopType) => void;
  readonly onQuickRefillSquad?: (squadId: string) => void;
  readonly onQuickRecruit300?: () => void;
  readonly onQuickHealWounded?: () => void;
  readonly onOpenMyCastle?: () => void;
  readonly onOpenMySquad?: () => void;
  readonly onMarchMoveOnly?: (squadId: string, q: number, r: number, mode: "MARCH" | "GARRISON") => void;
  readonly activeTerrainTactics?: ReadonlyArray<ActiveTerrainTacticState>;
  readonly onCastTerrainTactic?: (tactic: BattlefieldTerrainTactic, tile: HexTileEntity) => void;
  readonly onClose: () => void;
}

const TERRAIN_KR: Record<string, string> = {
  PLAIN: "중원 평야",
  FARM: "비옥한 농장",
  FOREST: "벌목림",
  IRON: "철광맥",
  QUARRY: "채석장",
  MOUNTAIN: "험준한 산맥",
  RIVER: "대하(강)",
  PASS: "전략 관문",
  CITY: "성채",
};

function formatTileHourlyYield(tile: HexTileEntity): string | null {
  if (tile.terrain === "MOUNTAIN" || tile.terrain === "RIVER" || tile.cityId) return null;
  const lv = Math.max(0, tile.resourceLevel || 0);
  if (lv <= 0) return null;
  switch (tile.resourceType) {
    case "FOOD":
      return `🌾 식량 +${(lv * 60).toLocaleString()}/h`;
    case "WOOD":
      return `🪵 목재 +${(lv * 60).toLocaleString()}/h`;
    case "IRON":
      return `⛏️ 철광 +${(lv * 50).toLocaleString()}/h`;
    case "STONE":
      return `🪨 석재 +${(lv * 50).toLocaleString()}/h`;
    default:
      return "🌾 식량 +20/h · 🪵 목재 +20/h";
  }
}

export function TileInspectorSheet({
  tile, allTiles = [], city, occupyingHomeOwner = null, enemyGarrisonStack = null, boss = null, owner, myPlayer, mySquads, myGenerals, season, isPending,
  overrideHomeCoord = null, roadStepCount = 0, autoReplaceVictim = null,
  developedLandCount = 0, isLogisticsProfession = false, onDevelopLand, onMarchMoveOnly,
  onDispatchMarch, onStaminaShortToast, commandQueues, commandQueueDrafts, onAppendQueueDraft, onRemoveQueueDraft, onStartCommandQueue, onAbortCommandQueue, onRecallSquad, onFieldSupply, onRelocateCapital, onStartRelocationPlot, onOpenRelocationModal, activeRelocationPlot = null, onScoutTile, onToggleBookmark, onAttackBoss, onBreakthroughStack, onSpawnAiStackAtTile: _onSpawnAiStackAtTile, onCreateRally, onTileAction, onAbandonTile, onConvertTileToRoad, onCancelTileRoad, tileBattleReports = [], onOpenTileBattleReport, roadProject = null, onContributeRoad, onContributeCityConvoy, onCraftSiegeRam, capturingTile = null, onAbortTileCapture, autoRefillOnDispatch = true, onToggleAutoRefillOnDispatch, onQuickChangeSquadTroop, onQuickRefillSquad, onQuickRecruit300, onQuickHealWounded, onOpenMyCastle, onOpenMySquad, activeTerrainTactics = [], onCastTerrainTactic, onClose,
}: TileInspectorSheetProps) {
  const captureNowMs = useSharedNowMs(500, Boolean(capturingTile));
  const protectedUntilMs = tile.protectedUntil ? Date.parse(tile.protectedUntil) : 0;
  const hasActiveProtection = Number.isFinite(protectedUntilMs) && protectedUntilMs > Date.now();
  const protectNowMs = useSharedNowMs(1000, hasActiveProtection);
  const tileProtectionRemainSec =
    Number.isFinite(protectedUntilMs) && protectedUntilMs > protectNowMs
      ? Math.max(0, Math.ceil((protectedUntilMs - protectNowMs) / 1000))
      : 0;
  const dispatchableSquads = useMemo(
    () =>
      mySquads.filter(
        (s) => (s.status === "IDLE" || s.status === "GARRISONED") && s.commanderPgId && s.troopsCount >= 100
      ),
    [mySquads]
  );
  const baseDefenderPower = useMemo(
    () => resolveEffectiveDefenderPower(tile, city),
    [tile, city]
  );
  const garrisonPreset = useMemo(
    () =>
      city || occupyingHomeOwner
        ? null
        : resolveAnyTileGarrisonProfile({ q: tile.q, r: tile.r, resourceLevel: tile.resourceLevel }),
    [city, occupyingHomeOwner, tile.q, tile.r, tile.resourceLevel]
  );
  const garrisonInfo = useMemo(
    () =>
      generateDeterministicGarrisonInfo({
        seasonId: season.id,
        tile: city ? tile : { ...tile, garrisonPower: baseDefenderPower },
      }),
    [season.id, tile, city, baseDefenderPower]
  );
  const rankedDispatchableSquads = useMemo(
    () => rankSquadsForTarget(dispatchableSquads, garrisonInfo.troopType),
    [dispatchableSquads, garrisonInfo.troopType]
  );
  const recommendedSquadId = rankedDispatchableSquads[0]?.squad.id ?? dispatchableSquads[0]?.id ?? "";
  const [selectedSquadId, setSelectedSquadId] = useState<string>(recommendedSquadId);
  const [routeMode, setRouteMode] = useState<MarchRouteMode>("DIRECT");
  const [queueCmdType, setQueueCmdType] = useState<SquadQueueCommandType>(
    city ? "SIEGE" : "MOVE"
  );
  const [autoReturnOverride, setAutoReturnOverride] = useState<{
    readonly squadId: string;
    readonly value: boolean;
  } | null>(null);
  // 삼국지: 천하결전 2단계 슬림 퀵메뉴 (기본 QUICK 1줄 버튼 → 출진/도로/축성 클릭 시 상세 패널 펼침)
  const [actionPanel, setActionPanel] = useState<"QUICK" | "DISPATCH" | "ROAD" | "FORTIFY">("QUICK");
  const [showGarrisonInfo, setShowGarrisonInfo] = useState(false);
  // MOD-24: 천하결전식 예약 공성 (실서버 DB 영속화 + 카운트다운 00:00 시 자동 출진)
  const [siegePickerOpen, setSiegePickerOpen] = useState(false);
  const [siegeDelaySec, setSiegeDelaySec] = useState<number>(180);
  const [scheduledSieges, setScheduledSieges] = useState<Record<string, ScheduledSiegeReservation>>(() => ({
    ...hydrateScheduledTileSieges(myPlayer?.scheduledTileSieges ?? null),
  }));

  useEffect(() => {
    setActionPanel("QUICK");
    setShowGarrisonInfo(false);
    setSiegePickerOpen(false);
    setSelectedSquadId(recommendedSquadId);
  }, [tile.q, tile.r, recommendedSquadId]);

  const activeSquad =
    dispatchableSquads.find((s) => s.id === selectedSquadId) ??
    rankedDispatchableSquads[0]?.squad ??
    dispatchableSquads[0] ??
    null;

  const autoReturn =
    activeSquad && autoReturnOverride?.squadId === activeSquad.id
      ? autoReturnOverride.value
      : (activeSquad?.autoReturn ?? true);

  const garrisonedHere = useMemo(
    () =>
      mySquads.filter(
        (s) => s.status === "GARRISONED" && s.currentQ === tile.q && s.currentR === tile.r
      ),
    [mySquads, tile.q, tile.r]
  );

  const dispatchOrigin = useMemo(() => {
    if (!myPlayer) return null;
    if (activeSquad) return getSquadDispatchOrigin(activeSquad, myPlayer);
    return { q: myPlayer.homeQ, r: myPlayer.homeR, isGarrisoned: false };
  }, [activeSquad, myPlayer]);

  const estSeconds =
    myPlayer && activeSquad && dispatchOrigin
      ? calculateUnifiedMarchDurationSeconds({
          distanceTiles: Math.max(
            1,
            new HexCoord(dispatchOrigin.q, dispatchOrigin.r).distanceTo(
              new HexCoord(tile.q, tile.r)
            )
          ),
          onRoad: Boolean(tile.isRoad || roadStepCount > 0),
          speedMultiplier: Math.max(1, season.speedMultiplier ?? 1),
        })
      : null;

  const { marchDistance, expectedMorale } = useMemo(() => {
    if (!myPlayer || !dispatchOrigin) {
      return { marchDistance: 0, expectedMorale: 100, moraleMultiplier: 1 };
    }
    const targetCoord = new HexCoord(tile.q, tile.r);
    const originCoord = new HexCoord(dispatchOrigin.q, dispatchOrigin.r);
    const dist = originCoord.distanceTo(targetCoord);
    const hasNearbyFort = Boolean(
      allTiles?.some(
        (t) =>
          t.ownerPlayerId === myPlayer.id &&
          t.buildingType === "FORT" &&
          targetCoord.distanceTo(new HexCoord(t.q, t.r)) <= 3
      )
    );
    const morale = calculateMarchMorale(dist, hasNearbyFort);
    return {
      marchDistance: dist,
      expectedMorale: morale,
      moraleMultiplier: getMoraleCombatMultiplier(morale),
    };
  }, [myPlayer, dispatchOrigin, allTiles, tile.q, tile.r]);

  const effectiveDefenderPower = city ? baseDefenderPower : Math.max(200, garrisonInfo.garrisonPower);

  const scout = useMemo(() => {
    if (!activeSquad) return null;
    const pgMap = new Map(myGenerals.map((pg) => [pg.id, pg]));
    const squadGenerals = [activeSquad.commanderPgId, activeSquad.vice1PgId, activeSquad.vice2PgId]
      .map((id) => (id ? pgMap.get(id) : undefined))
      .filter((pg): pg is PlayerGeneralEntity => Boolean(pg));
    return estimateBattleOdds({
      squad: activeSquad,
      squadGenerals,
      targetTile: city ? tile : { ...tile, garrisonPower: effectiveDefenderPower },
      targetCity: city,
      morale: expectedMorale,
      defenderTroopType: garrisonInfo.troopType,
    });
  }, [activeSquad, myGenerals, tile, city, expectedMorale, garrisonInfo.troopType, effectiveDefenderPower]);

  // #8 · #11 · #12 · 23차 #2: 병목 우회 추가 칸수를 먼저 산출해 본문·우회 카드·출진 버튼 3곳이 100% 단일 출처 일치!
  const chokepointComparison = useMemo(() => {
    if (!dispatchOrigin) return null;
    return compareChokepointVsDetour({
      originQ: dispatchOrigin.q,
      originR: dispatchOrigin.r,
      targetQ: tile.q,
      targetR: tile.r,
      allTiles,
      onRoad: Boolean(tile.isRoad || roadStepCount > 0),
      speedMultiplier: Math.max(1, season.speedMultiplier ?? 1),
    });
  }, [dispatchOrigin, tile.q, tile.r, tile.isRoad, allTiles, roadStepCount, season.speedMultiplier]);

  const routePlans = useMemo(() => {
    if (!activeSquad) return null;
    return predictMarchRoutePlans({
      distanceTiles: Math.max(1, marchDistance),
      attackerTroops: activeSquad.troopsCount,
      effectiveAttackPower: scout?.effectiveAttackPower ?? activeSquad.troopsCount,
      defenderPower: effectiveDefenderPower,
      onRoad: Boolean(tile.isRoad || roadStepCount > 0),
      speedMultiplier: Math.max(1, season.speedMultiplier ?? 1),
      extraDetourTiles: chokepointComparison?.extraDetourTiles ?? 2,
    });
  }, [
    activeSquad,
    marchDistance,
    scout,
    effectiveDefenderPower,
    tile.isRoad,
    roadStepCount,
    season.speedMultiplier,
    chokepointComparison?.extraDetourTiles,
  ]);

  const activeRoutePlan = routePlans
    ? routeMode === "FLANK_DETOUR"
      ? routePlans.detour
      : routePlans.direct
    : null;

  const activeCommanderPg = useMemo(() => {
    if (!activeSquad?.commanderPgId) return null;
    return myGenerals.find((g) => g.id === activeSquad.commanderPgId) ?? null;
  }, [activeSquad, myGenerals]);

  const requiredDispatchStamina = useMemo(
    () =>
      activeRoutePlan?.staminaCost ??
      calculateLoopStaminaCost({ distanceTiles: Math.max(1, marchDistance), includeBattle: true }),
    [activeRoutePlan?.staminaCost, marchDistance]
  );

  const isStaminaShort = Boolean(
    activeCommanderPg && activeCommanderPg.stamina < requiredDispatchStamina
  );

  const reserveRisk = useMemo(() => {
    if (!myPlayer || !activeSquad || !activeRoutePlan) return null;
    return evaluateReserveTroopRisk({
      expectedLoss: activeRoutePlan.expectedLossMax,
      currentReserveTroops: myPlayer.reserveTroops,
      squadTroops: activeSquad.troopsCount,
    });
  }, [myPlayer, activeSquad, activeRoutePlan]);

  const supplyLine = useMemo(
    () =>
      evaluateSupplyLinePenalty({
        targetQ: tile.q,
        targetR: tile.r,
        myPlayer,
        allTiles,
        squadTroops: activeSquad?.troopsCount ?? 1000,
      }),
    [tile.q, tile.r, myPlayer, allTiles, activeSquad?.troopsCount]
  );

  const arrivalTimeLabel = activeRoutePlan
    ? new Date(activeRoutePlan.arrivalAtIso).toLocaleTimeString("ko-KR", {
        timeZone: "Asia/Seoul",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false,
      })
    : null;

  const isMyHome = Boolean(
    myPlayer &&
      ((myPlayer.homeQ === tile.q && myPlayer.homeR === tile.r) ||
        occupyingHomeOwner?.id === myPlayer.id)
  );
  const isEnemyHomeCluster = Boolean(
    occupyingHomeOwner && myPlayer && occupyingHomeOwner.id !== myPlayer.id
  );
  // 적 군주 주성이 서 있는 2×2 부지는 타일 ownerPlayerId가 우연히 내 소유라도 절대 내 토지 액션(소탕/토전/포기)으로 취급하지 않고 공성 출진을 노출
  const isMyTile = Boolean(
    isMyHome || (!isEnemyHomeCluster && myPlayer && tile.ownerPlayerId === myPlayer.id)
  );
  const castleEligibility = useMemo(() => {
    if (!myPlayer || !isMyTile || isMyHome || allTiles.length === 0) return null;
    const tilesByKey = new Map(allTiles.map((t) => [`${t.q},${t.r}`, t]));
    return evaluateMainCastleEligibility({
      centerQ: tile.q,
      centerR: tile.r,
      playerId: myPlayer.id,
      tilesByKey,
      cities: city ? [city] : [],
    });
  }, [myPlayer, isMyTile, isMyHome, allTiles, tile.q, tile.r, city]);
  const territoryStyle = getTerritoryStyle({
    ownerPlayerId: occupyingHomeOwner?.id ?? tile.ownerPlayerId,
    ownerAllianceId: occupyingHomeOwner?.allianceId ?? tile.ownerAllianceId ?? owner?.allianceId,
    ownerFactionType: occupyingHomeOwner?.factionType ?? owner?.factionType,
    ownerAiTier: occupyingHomeOwner?.aiTier ?? owner?.aiTier,
    myPlayerId: myPlayer?.id,
    myAllianceId: myPlayer?.allianceId,
  });
  const isAllyTile = territoryStyle.relation === "ALLY";
  const effectiveTargetQ = occupyingHomeOwner ? occupyingHomeOwner.homeQ : tile.q;
  const effectiveTargetR = occupyingHomeOwner ? occupyingHomeOwner.homeR : tile.r;

  // Cycle 2-1 & 2-2: 전장의 안개(Lv.4+/성채 미정찰) · 야전 축성물 보정 · 본성/전진 막사 원클릭 정비 가능 여부
  const scoutEntry = myPlayer?.scoutedTiles?.[`${tile.q},${tile.r}`];
  const isScouted = isScoutReportValid(scoutEntry);
  const isFoggedTarget = Boolean(
    !isMyTile && !isAllyTile && (tile.resourceLevel >= 4 || Boolean(city)) && !isScouted
  );
  const recommendedCounterTroop = isScouted && scoutEntry ? scoutEntry.counterTroop : null;
  const fieldStructureMod = useMemo(() => {
    if (!myPlayer || allTiles.length === 0) return null;
    return evaluateFieldStructureCombatModifiers({
      allTiles,
      targetTile: tile,
      attackerPlayerId: myPlayer.id,
      attackerAllianceId: myPlayer.allianceId,
    });
  }, [myPlayer, allTiles, tile]);

  const effectiveHomeQ = overrideHomeCoord?.q ?? myPlayer?.homeQ ?? 0;
  const effectiveHomeR = overrideHomeCoord?.r ?? myPlayer?.homeR ?? 0;

  const canRefitActiveSquad = useMemo(() => {
    if (!myPlayer || !activeSquad || activeSquad.status === "MARCHING") return false;
    if (activeSquad.status === "IDLE") return true;
    const homeKeys = new Set(
      getMainCastleFootprintCoords(effectiveHomeQ, effectiveHomeR).map((pt) => `${pt.q},${pt.r}`)
    );
    if (homeKeys.has(`${activeSquad.currentQ},${activeSquad.currentR}`)) return true;
    const sqTile = allTiles.find(
      (t) => t.q === activeSquad.currentQ && t.r === activeSquad.currentR
    );
    return Boolean(sqTile && sqTile.ownerPlayerId === myPlayer.id && sqTile.buildingType === "FORT");
  }, [myPlayer, activeSquad, allTiles, effectiveHomeQ, effectiveHomeR]);

  const canAttackTile = Boolean(
    myPlayer &&
      (isEnemyHomeCluster || (tile.terrain !== "MOUNTAIN" && tile.terrain !== "RIVER")) &&
      !isMyTile &&
      !isAllyTile
  );
  // 연지(인접 영토) 규칙 사전 판정: 본인·동맹 영토 또는 실제 3라인 주성 2×2(overrideHomeCoord 우선)와 맞닿아 있는지 확인
  const isAdjacentToFriendly = useMemo(() => {
    if (!myPlayer || allTiles.length === 0) return true;
    const friendlyKeys = new Set<string>();
    for (const pt of getMainCastleFootprintCoords(effectiveHomeQ, effectiveHomeR)) {
      friendlyKeys.add(`${pt.q},${pt.r}`);
    }
    if (effectiveHomeQ !== myPlayer.homeQ || effectiveHomeR !== myPlayer.homeR) {
      for (const pt of getMainCastleFootprintCoords(myPlayer.homeQ, myPlayer.homeR)) {
        friendlyKeys.add(`${pt.q},${pt.r}`);
      }
    }
    for (const t of allTiles) {
      if (
        t.ownerPlayerId === myPlayer.id ||
        (myPlayer.allianceId && t.ownerAllianceId === myPlayer.allianceId)
      ) {
        friendlyKeys.add(`${t.q},${t.r}`);
      }
    }
    return new HexCoord(effectiveTargetQ, effectiveTargetR)
      .neighbors()
      .some((nb) => friendlyKeys.has(nb.key()));
  }, [myPlayer, allTiles, effectiveHomeQ, effectiveHomeR, effectiveTargetQ, effectiveTargetR]);
  const canBuildRoadHere = Boolean(
    myPlayer &&
      !tile.isRoad &&
      !city &&
      tile.terrain !== "MOUNTAIN" &&
      tile.terrain !== "RIVER" &&
      onContributeRoad
  );
  const canConvoyHere = Boolean(myPlayer && city && onContributeCityConvoy);

  const scoutDifficultyBadge = useMemo(
    () => resolveScoutDifficultyBadge(scout?.winRatePercent, isFoggedTarget),
    [scout?.winRatePercent, isFoggedTarget]
  );

  const siegeTileKey = `${effectiveTargetQ},${effectiveTargetR}`;
  const activeTileSiege = scheduledSieges[siegeTileKey] ?? null;
  const siegeNowMs = useSharedNowMs(1000, Boolean(activeTileSiege));
  const activeSiegeRemainSec = activeTileSiege
    ? getScheduledSiegeRemainingSec(activeTileSiege, siegeNowMs)
    : 0;

  useEffect(() => {
    if (!activeTileSiege) return;
    if (!isScheduledSiegeDue(activeTileSiege, siegeNowMs)) return;
    const due = activeTileSiege;
    setScheduledSieges((prev) => {
      const next = { ...prev };
      delete next[siegeTileKey];
      return next;
    });
    void cancelScheduledTileSiegeAction({ tileKey: siegeTileKey });
    soundEngine.playRallyHorn();
    onDispatchMarch(due.squadId, due.targetQ, due.targetR, due.autoReturn, due.onRoad, {
      distanceTiles: due.distanceTiles,
      routeLabel: `예약 공성 · ${due.routeLabel}`,
      requiredStamina: due.requiredStamina,
    });
  }, [activeTileSiege, siegeNowMs, siegeTileKey, onDispatchMarch]);

  const handleConfirmScheduledSiege = () => {
    if (!activeSquad) return;
    const chosenLabel = activeRoutePlan?.label ?? (routeMode === "FLANK_DETOUR" ? "도로 우회" : "직행");
    const chosenDist = activeRoutePlan?.distanceTiles ?? Math.max(1, marchDistance);
    const targetName = city
      ? city.name
      : `${TERRAIN_KR[tile.terrain] ?? tile.terrain} Lv.${tile.resourceLevel}`;
    const res = createScheduledSiegeReservation({
      targetQ: effectiveTargetQ,
      targetR: effectiveTargetR,
      targetLabel: targetName,
      squadId: activeSquad.id,
      squadName: activeSquad.name,
      delaySeconds: siegeDelaySec,
      nowMs: Date.now(),
      autoReturn,
      onRoad: routeMode === "FLANK_DETOUR" || Boolean(tile.isRoad || roadStepCount > 0),
      distanceTiles: chosenDist,
      routeLabel: chosenLabel,
      requiredStamina: requiredDispatchStamina,
    });
    soundEngine.playRallyHorn();
    setScheduledSieges((prev) => ({ ...prev, [siegeTileKey]: res }));
    setSiegePickerOpen(false);
    void saveScheduledTileSiegeAction({ tileKey: siegeTileKey, reservation: res });
  };

  const handleCancelScheduledSiege = () => {
    soundEngine.playClick();
    setScheduledSieges((prev) => {
      const next = { ...prev };
      delete next[siegeTileKey];
      return next;
    });
    void cancelScheduledTileSiegeAction({ tileKey: siegeTileKey });
  };

  return (
    <div className="slg-frame pointer-events-auto max-h-[calc(100vh-176px)] w-full max-w-md overflow-y-auto rounded-[4px] border border-[#BDA06E]/60 bg-[#0F151F]/94 p-3 shadow-[0_10px_32px_rgba(0,0,0,0.82)] backdrop-blur-md">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-1.5">
            <h3 className="text-sm font-bold text-[#F0D395]">
              {city
                ? `${city.name} (${city.regionName})`
                : occupyingHomeOwner
                  ? `${occupyingHomeOwner.nickname} 주성 · Lv.${occupyingHomeOwner.buildings.hall ?? 1}`
                  : `${TERRAIN_KR[tile.terrain] ?? tile.terrain} Lv.${tile.resourceLevel}`}
            </h3>
            <span className={`rounded-[2px] border px-1.5 py-0.5 text-[10px] font-bold ${territoryStyle.badgeClass}`}>
              {occupyingHomeOwner ? (isMyHome ? "내 주성" : "군주 주성") : territoryStyle.label}
            </span>
            <span className="rounded-[2px] bg-[#222B36] px-1.5 py-0.5 font-mono text-[10px] text-[#C4D0DC]">
              ({effectiveTargetQ}, {effectiveTargetR})
            </span>
            {tile.isRoad && <span className="rounded-[2px] border border-[#F0D395]/65 bg-[#312816] px-1.5 py-0.5 text-[10px] font-bold text-[#FDE68A]">도로</span>}
            {tileProtectionRemainSec > 0 && (
              <span
                className="rounded-[2px] border border-cyan-400/65 bg-cyan-950/75 px-1.5 py-0.5 font-mono text-[10px] font-bold text-cyan-200"
                title="점령 직후 10분간 적의 공격을 받지 않는 점령 보호(면전) 상태입니다."
              >
                🛡️ 점령 보호 {Math.floor(tileProtectionRemainSec / 60)}:{String(tileProtectionRemainSec % 60).padStart(2, "0")}
              </span>
            )}
            {tile.buildingType === "FORT" && <span className="rounded-[2px] border border-amber-400/50 bg-amber-950/60 px-1.5 py-0.5 text-[10px] font-bold text-amber-200">막사</span>}
            {tile.buildingType === "WATCHTOWER" && <span className="rounded-[2px] border border-amber-400/50 bg-amber-950/60 px-1.5 py-0.5 text-[10px] font-bold text-amber-200">화살탑</span>}
            {tile.buildingType === "BARRICADE" && <span className="rounded-[2px] border border-indigo-400/50 bg-indigo-950/60 px-1.5 py-0.5 text-[10px] font-bold text-indigo-200">거마책</span>}
            {tile.buildingType === "TUNTIAN" && <span className="rounded-[2px] border border-emerald-400/50 bg-emerald-950/60 px-1.5 py-0.5 text-[10px] font-bold text-emerald-200">둔전</span>}
            {garrisonPreset && !isMyTile && !isAllyTile && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setShowGarrisonInfo((v) => !v);
                }}
                className={`rounded-full border px-2 py-0.5 text-[10px] font-black transition ${
                  showGarrisonInfo || isScouted
                    ? "border-amber-300 bg-amber-500/25 text-amber-100"
                    : "border-amber-400/60 bg-amber-950/65 text-amber-200 hover:bg-amber-900/80"
                }`}
              >
                ⓘ {showGarrisonInfo ? "수비군 숨기기" : "수비군 정보"}
              </button>
            )}
          </div>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-[#AEB9C6]">
            <span>
              {occupyingHomeOwner
                ? `${occupyingHomeOwner.nickname} · 예비병 ${occupyingHomeOwner.reserveTroops.toLocaleString()} · 군왕전 Lv.${occupyingHomeOwner.buildings.hall ?? 1}`
                : city
                  ? `${owner ? owner.nickname : "중립 성채"} · 수비군 ${effectiveDefenderPower.toLocaleString()}`
                  : `${owner ? owner.nickname : "무주지"} · 수비 ${effectiveDefenderPower.toLocaleString()}`}
            </span>
            {!occupyingHomeOwner && formatTileHourlyYield(tile) && (
              <span className="rounded-[2px] border border-emerald-400/35 bg-emerald-950/55 px-1.5 py-0.2 font-mono text-[10px] font-bold text-emerald-200">
                {formatTileHourlyYield(tile)}
              </span>
            )}
          </p>
          {city && (() => {
            const nightState = evaluateNightBattleProtection(new Date().getHours());
            const siegeMult = activeSquad ? getSiegeDamageMultiplierForTroopType(activeSquad.troopType) : 1.0;
            return (
              <div className="mt-1.5 space-y-1 rounded-[2px] border border-amber-400/40 bg-[#141A24]/90 px-2.5 py-1.5 text-[10.5px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-amber-200">
                    {city.garrisonPower > 0 ? "⚔️ 1단계: 성채 수비군 격파" : "🧱 2단계: 성벽 내구도 공성"}
                  </span>
                  <span className="font-mono font-bold text-[#F0D395]">
                    내구 {city.currentDurability.toLocaleString()} / {city.maxDurability.toLocaleString()}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full transition-all ${city.garrisonPower > 0 ? "bg-amber-400" : "bg-rose-400"}`}
                    style={{
                      width: `${Math.min(100, Math.max(0, Math.round((city.currentDurability / Math.max(1, city.maxDurability)) * 100)))}%`,
                    }}
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-1 text-[9.5px]">
                  <span className={`font-bold ${activeSquad?.troopType === "SIEGE" ? "text-emerald-300" : "text-amber-200/90"}`}>
                    철거 배율 {siegeMult.toFixed(2)}×{activeSquad && activeSquad.troopType !== "SIEGE" ? " (공성기 2.4× 추천)" : ""}
                  </span>
                  {nightState.phase !== "DAYTIME" && (
                    <span className="rounded border border-indigo-400/55 bg-indigo-950/75 px-1.5 py-0.5 font-bold text-indigo-200">
                      {nightState.phase === "DEEP_NIGHT"
                        ? "🌙 심야 보호 · 체력×2 · 수비+25%"
                        : "🌆 야간 경계 · 체력×1.5 · 수비+10%"}
                    </span>
                  )}
                </div>
              </div>
            );
          })()}
          {garrisonPreset && !isMyTile && !isAllyTile && (showGarrisonInfo || isScouted) && (
            <div className="mt-1.5 space-y-1 rounded-[2px] border border-amber-400/50 bg-[#121822]/95 px-2.5 py-2 text-[11px] text-[#C8D4E0]">
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={`rounded-[2px] border px-1.5 py-0.5 text-[10px] font-black ${
                    garrisonPreset.difficulty === "EASY"
                      ? "border-emerald-400/65 bg-emerald-950/75 text-emerald-200"
                      : garrisonPreset.difficulty === "HARD"
                        ? "border-rose-400/65 bg-rose-950/75 text-rose-200"
                        : "border-amber-400/55 bg-amber-950/65 text-amber-200"
                  }`}
                >
                  {garrisonPreset.difficultyLabel} ({Math.round(garrisonPreset.powerModifier * 100)}%)
                </span>
                <span className="font-semibold text-amber-200">
                  번영도 +{getTileProsperityBonus(tile.resourceLevel)}
                </span>
              </div>
              <p>
                수비 편성: <strong className="text-[#F0D395]">{garrisonPreset.defenderLineup}</strong> · 추천 상성 <strong className="text-emerald-300">{TROOP_LABELS[garrisonPreset.counterTroop]}</strong>
              </p>
              <p className="text-[10.5px] text-sky-200">
                추천 개척: <strong className="text-sky-100">{garrisonPreset.recommendedDeck}</strong> · {garrisonPreset.recommendedLevel}
              </p>
              <p className="text-[10.5px] text-[#AEB9C6]">{garrisonPreset.tacticalTip}</p>
            </div>
          )}
          {/* 주성 이전(부지 건설 / 이전 실행) 및 재기 원클릭 바 */}
          {myPlayer && !city && tile.terrain !== "MOUNTAIN" && tile.terrain !== "RIVER" && (
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              {isMyHome && onOpenRelocationModal ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      onOpenRelocationModal("RELOCATE");
                    }}
                    className="rounded-[2px] border border-emerald-400/60 bg-emerald-950/70 px-2 py-0.5 text-[10.5px] font-black text-emerald-200 hover:bg-emerald-900/80"
                  >
                    주성 이전
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      onOpenRelocationModal("RESURGENCE");
                    }}
                    className="rounded-[2px] border border-amber-400/60 bg-amber-950/70 px-2 py-0.5 text-[10.5px] font-black text-amber-200 hover:bg-amber-900/80"
                  >
                    재기
                  </button>
                </>
              ) : !occupyingHomeOwner && (tile.ownerPlayerId === myPlayer.id || (activeRelocationPlot && activeRelocationPlot.q === tile.q && activeRelocationPlot.r === tile.r)) && onStartRelocationPlot ? (
                activeRelocationPlot && activeRelocationPlot.q === tile.q && activeRelocationPlot.r === tile.r ? (
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      onOpenRelocationModal?.("RELOCATE");
                    }}
                    className="tactics-btn-gold rounded-[2px] px-2.5 py-0.5 text-[10.5px] font-black"
                  >
                    {activeRelocationPlot.ready ? "★ 주성 이전 실행" : "부지 건설 중 · 확인"}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      onStartRelocationPlot(tile.q, tile.r);
                    }}
                    className="rounded-[2px] border border-emerald-400/55 bg-emerald-950/65 px-2.5 py-0.5 text-[10.5px] font-black text-emerald-200 hover:bg-emerald-900/75"
                  >
                    부지 건설 (30분)
                  </button>
                )
              ) : null}
            </div>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          {actionPanel !== "QUICK" && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setActionPanel("QUICK");
              }}
              className="shrink-0 whitespace-nowrap rounded border border-[#BDA06E]/45 bg-[#1B2432] px-2 py-0.5 text-[10px] font-bold text-[#F0D395] hover:bg-[#263347]"
            >
              ← 퀵메뉴
            </button>
          )}
          {myPlayer && onToggleBookmark && (
            <TileBookmarkButton
              q={tile.q}
              r={tile.r}
              defaultLabel={city ? city.name : `${TERRAIN_KR[tile.terrain] ?? tile.terrain} Lv.${tile.resourceLevel}`}
              defaultKind={city ? "RALLY" : isMyTile ? "ALLY" : owner ? "ENEMY" : "RESOURCE"}
              bookmarks={myPlayer.bookmarks ?? []}
              isPending={isPending}
              onToggleBookmark={onToggleBookmark}
            />
          )}
          <button type="button" onClick={onClose} className="rounded p-1 text-[#C4A874] hover:bg-[#2B3746] hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* 상대 군주 본성 클릭 시: 정통 SLG 4단계 공성 공식 + 타일 연결(연지) 상태 카드 */}
      {occupyingHomeOwner && !isMyHome && !(myPlayer?.allianceId && occupyingHomeOwner.allianceId === myPlayer.allianceId) && (() => {
        const friendlyKeys = new Set<string>();
        if (myPlayer) {
          const myHomeQ = overrideHomeCoord?.q ?? myPlayer.homeQ;
          const myHomeR = overrideHomeCoord?.r ?? myPlayer.homeR;
          for (const pt of getMainCastleFootprintCoords(myHomeQ, myHomeR)) {
            friendlyKeys.add(`${pt.q},${pt.r}`);
          }
          for (const t of allTiles ?? []) {
            if (
              t.ownerPlayerId === myPlayer.id ||
              (myPlayer.allianceId && t.ownerAllianceId === myPlayer.allianceId)
            ) {
              friendlyKeys.add(`${t.q},${t.r}`);
            }
          }
        }
        const isConnected = isFriendlyAdjacentToMainCastleFootprint(
          occupyingHomeOwner.homeQ,
          occupyingHomeOwner.homeR,
          friendlyKeys
        );
        const innerGuardTroops = calculateInnerCastleGarrisonTroops(occupyingHomeOwner);
        const roleBonuses = getSeasonRoleCombatBonuses(myPlayer?.loungeRole);
        const castleBriefing = getEnemyCastleAssaultBriefing({
          defenderPlayer: occupyingHomeOwner,
          activeSquadTroopType: activeSquad?.troopType,
          activeSquadTroops: activeSquad?.troopsCount,
          siegeBonusMult: roleBonuses.siegeMult,
        });
        return (
          <div className="mt-2.5 rounded-[3px] border border-amber-500/45 bg-gradient-to-br from-[#231912]/95 to-[#131924]/95 px-3 py-2 text-[11px]">
            <div className="flex items-center justify-between gap-2">
              <span className="font-black text-amber-200">
                ⚔️ 상대 성 공성 브리핑 ({occupyingHomeOwner.nickname})
              </span>
              <span
                className={`rounded px-1.5 py-0.5 text-[10px] font-black ${
                  isConnected
                    ? "border border-emerald-400/50 bg-emerald-950/75 text-emerald-200"
                    : "border border-rose-400/50 bg-rose-950/75 text-rose-200"
                }`}
              >
                {isConnected ? "✓ 타일 연결됨" : "🔒 타일 미연결"}
              </span>
            </div>
            <p className="mt-1 text-[10.5px] leading-snug text-[#D7C4A3]">
              {isConnected
                ? "인접 타일이 연결되어 공성 출진이 가능합니다."
                : "내 영토 또는 동맹 영토 타일을 상대 성 외곽과 먼저 연결해야 공격할 수 있습니다."}
            </p>
            <div className="mt-1.5 grid grid-cols-3 gap-1 text-[10px]">
              <div className="rounded border border-sky-400/35 bg-sky-950/45 px-1.5 py-1 text-center">
                <div className="font-black text-sky-200">① 1순위</div>
                <div className="text-sky-100/85">주둔·동맹군</div>
              </div>
              <div className="rounded border border-amber-400/35 bg-amber-950/45 px-1.5 py-1 text-center">
                <div className="font-black text-amber-200">② 2순위</div>
                <div className="text-amber-100/85">성방군 {innerGuardTroops.toLocaleString()}</div>
              </div>
              <div className="rounded border border-rose-400/35 bg-rose-950/45 px-1.5 py-1 text-center">
                <div className="font-black text-rose-200">③ 3순위</div>
                <div className="text-rose-100/85">대기 {castleBriefing.estimatedStage3SquadCount}부대</div>
              </div>
            </div>
            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1 rounded border border-orange-400/35 bg-black/35 px-2 py-1 text-[10px]">
              <span className="font-bold text-orange-200">
                🧱 내구도 {castleBriefing.maxDurability.toLocaleString()} · 예상 철거 {castleBriefing.estimatedSiegeDamage.toLocaleString()} ({castleBriefing.siegeMultiplier.toFixed(2)}×)
              </span>
              <span
                className={`rounded px-1.5 py-0.5 text-[9.5px] font-black ${
                  castleBriefing.recommendsSiegeUnit
                    ? "bg-amber-900/75 text-amber-200"
                    : "bg-emerald-950/75 text-emerald-200"
                }`}
              >
                {castleBriefing.recommendsSiegeUnit
                  ? `공성기(2.4×) 추천 · 약 ${castleBriefing.estimatedHitsToFall}회`
                  : `단숨 함락 유력`}
              </span>
            </div>
            <div className="mt-1 flex flex-wrap items-center justify-between gap-1 text-[10px] text-[#E6D4B2]">
              <span>👑 함락 시: 낙함(포로) · 외곽 안전지대 유배</span>
              <span className="font-mono text-amber-200">
                전리품 식/목+{castleBriefing.fallRewards.food.toLocaleString()} · 전공+{castleBriefing.fallRewards.merit.toLocaleString()}
              </span>
            </div>
          </div>
        );
      })()}

      {/* 이동 불가 천연 장벽(산맥·대하) 직접 클릭 시 명확한 차단 안내 및 관문/나루터 우회 가이드 */}
      {(tile.terrain === "MOUNTAIN" || tile.terrain === "RIVER") && !occupyingHomeOwner && !city && !isMyTile && (
        <div className="mt-2.5 space-y-2 border-t border-rose-500/40 pt-2.5">
          <div
            className={`rounded-[3px] border px-3 py-2 text-xs ${
              tile.terrain === "RIVER"
                ? "border-sky-400/60 bg-sky-950/50 text-sky-100"
                : "border-rose-400/60 bg-rose-950/50 text-rose-100"
            }`}
          >
            <div className={`font-black ${tile.terrain === "RIVER" ? "text-sky-200" : "text-rose-200"}`}>
              {tile.terrain === "RIVER"
                ? "🌊 이동 불가 대하(황하·장강) 천연 수계"
                : "⛰️ 이동 불가 거대 산맥 (행군·출정 차단)"}
            </div>
            <p className="mt-0.5 text-[11px] opacity-90">
              {tile.terrain === "RIVER"
                ? "거센 물살로 일반 행군이 차단된 천연 하천입니다. 인근 나루터·관문(⛩) 도하 지점을 통해 강을 건너 진출하세요."
                : "주 경계와 전략 요충지를 가르는 험준한 천연 장벽입니다. 인근 전략 관문(⛩)이나 산맥 샛길을 점령해 우회 돌파하세요."}
            </p>
          </div>
          <button
            type="button"
            disabled
            className="flex w-full cursor-not-allowed items-center justify-center gap-1.5 rounded-[3px] border border-slate-600 bg-slate-800/85 py-2 text-xs font-black text-slate-400 opacity-75"
          >
            <Swords className="h-3.5 w-3.5" />
            {tile.terrain === "RIVER" ? "출정 차단 (이동 불가 대하)" : "출정 차단 (이동 불가 산맥)"}
          </button>
        </div>
      )}

      {/* 적군/미점령 타일 핵심 명령: [점령] · [행군] (+ 정찰) */}
      {actionPanel === "QUICK" && canAttackTile && (
        <div className="mt-2.5 grid grid-cols-3 gap-1.5 border-t border-[#4A5B6E]/40 pt-2.5">
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setActionPanel("DISPATCH");
            }}
            className="flex flex-col items-center justify-center gap-0.5 rounded-[3px] border border-[#F0D395]/75 bg-gradient-to-b from-[#8E2A22] to-[#581914] px-2 py-2 text-xs font-black text-[#FFF4D6] shadow hover:brightness-110"
          >
            <Swords className="h-4 w-4 text-amber-200" />
            <span>{city || isEnemyHomeCluster ? "공성 점령" : "점령"}</span>
            <span className="font-mono text-[9.5px] font-normal text-amber-200/90">
              {scout
                ? `${scoutDifficultyBadge.label} ${scout.winRatePercent}%${estSeconds !== null ? ` · ${formatMarchSecondsLabel(estSeconds)}` : ""}`
                : "부대 선택"}
            </span>
          </button>

          {onMarchMoveOnly && (
            <button
              type="button"
              disabled={isPending || !activeSquad}
              onClick={() => {
                if (!activeSquad) return;
                soundEngine.playMarchCavalry();
                onMarchMoveOnly(activeSquad.id, tile.q, tile.r, "MARCH");
              }}
              className="flex flex-col items-center justify-center gap-0.5 rounded-[3px] border border-sky-400/55 bg-[#152030] px-2 py-2 text-xs font-black text-sky-100 hover:bg-[#1C2C42] disabled:opacity-45"
            >
              <Flag className="h-4 w-4 text-sky-300" />
              <span>행군</span>
              <span className="font-mono text-[9.5px] font-normal text-sky-200/85">
                이동 후 대기
              </span>
            </button>
          )}

          {onScoutTile && (
            <button
              type="button"
              disabled={isPending}
              onClick={() => {
                soundEngine.playClick();
                onScoutTile(tile.q, tile.r);
              }}
              className={`flex flex-col items-center justify-center gap-0.5 rounded-[3px] border px-2 py-2 text-xs font-bold transition disabled:opacity-45 ${
                isScouted
                  ? "border-emerald-400/55 bg-emerald-950/50 text-emerald-200"
                  : isFoggedTarget
                    ? "border-amber-400/75 bg-amber-950/60 text-amber-100 hover:bg-amber-900/60"
                    : "border-sky-400/50 bg-[#152030] text-sky-200 hover:bg-[#1C2C42]"
              }`}
            >
              <Compass className="h-4 w-4" />
              <span>{isScouted ? "정찰 완료" : "척후 정찰"}</span>
              <span className="font-mono text-[9.5px] font-normal opacity-85">
                {isScouted && scoutEntry ? `추천 ${TROOP_LABELS[scoutEntry.counterTroop]}` : "🌾50"}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setActionPanel("DISPATCH");
              setSiegePickerOpen(true);
            }}
            className={`flex flex-col items-center justify-center gap-0.5 rounded-[3px] border px-2 py-2 text-xs font-bold transition ${
              activeTileSiege
                ? "border-amber-300/85 bg-amber-950/75 text-amber-100"
                : "border-amber-400/55 bg-[#221A10] text-[#F4D89C] hover:bg-[#312516]"
            }`}
          >
            <Clock className={`h-4 w-4 ${activeTileSiege ? "animate-pulse text-amber-300" : "text-[#DFC186]"}`} />
            <span>{activeTileSiege ? "예약 대기" : city || isEnemyHomeCluster ? "예약 공성" : "예약 출진"}</span>
            <span className="font-mono text-[9.5px] font-normal text-amber-200/90">
              {activeTileSiege ? formatScheduledSiegeCountdown(activeSiegeRemainSec) : "자동 출진"}
            </span>
          </button>
        </div>
      )}

      {actionPanel === "QUICK" && canAttackTile && (canBuildRoadHere || canConvoyHere) && (
        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            setActionPanel("ROAD");
          }}
          className="mt-1.5 flex w-full items-center justify-between rounded-[3px] border border-sky-400/45 bg-[#132234]/90 px-2.5 py-1.5 text-[11px] font-bold text-sky-100 hover:bg-[#1A2F48]"
        >
          <span className="flex items-center gap-1.5">
            <Flag className="h-3.5 w-3.5 text-sky-300" />
            {canConvoyHere ? "충차 호위 · 공성 준비" : "도로 건설"}
          </span>
          <span className="font-mono text-[10px] text-sky-300">
            {canConvoyHere
              ? `${city?.convoyProgress ?? 0}/${city?.convoyTarget ?? 100}`
              : `${roadProject?.currentPoints ?? 0}/${roadProject?.requiredPoints ?? 100}pt`}
          </span>
        </button>
      )}

      {myPlayer && actionPanel === "DISPATCH" && !isMyTile && !isAllyTile && tile.terrain !== "MOUNTAIN" && tile.terrain !== "RIVER" && onScoutTile && (
        <TileScoutCard
          tile={tile}
          scoutEntry={scoutEntry}
          isFoggedHighRisk={isFoggedTarget}
          difficultyBadge={scoutDifficultyBadge}
          activeSquadTroop={activeSquad?.troopType ?? null}
          troopCounterMultiplier={scout?.troopCounterMultiplier ?? null}
          canQuickSwitchTroop={canRefitActiveSquad}
          onQuickSwitchTroop={
            activeSquad && onQuickChangeSquadTroop
              ? (troop) => onQuickChangeSquadTroop(activeSquad.id, troop)
              : undefined
          }
          isPending={isPending}
          onScoutTile={onScoutTile}
        />
      )}

      {actionPanel === "DISPATCH" && canAttackTile && reserveRisk && reserveRisk.level !== "SAFE" && (
        <div
          className={`mt-2 flex items-start gap-1.5 rounded-[2px] border px-2.5 py-1.5 text-[11px] font-semibold ${
            reserveRisk.level === "CRITICAL"
              ? "border-rose-400/70 bg-rose-950/65 text-rose-100"
              : "border-amber-400/60 bg-amber-950/55 text-amber-100"
          }`}
        >
          <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{reserveRisk.warningLabel}</span>
        </div>
      )}

      {/* 현재 타일 현지 주둔 부대 고속 귀환 배너 */}
      {garrisonedHere.length > 0 && onRecallSquad && (
        <div className="mt-3 space-y-1.5 rounded-[2px] border border-emerald-400/50 bg-emerald-950/35 p-2.5">
          {garrisonedHere.map((sq) => (
            <div key={sq.id} className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-emerald-200">
                [현지 주둔] {sq.name} · {sq.troopsCount.toLocaleString()}명
              </span>
              <div className="flex items-center gap-1.5">
                {onFieldSupply && sq.troopsCount < sq.maxTroops && (
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => onFieldSupply(sq.id)}
                    className="rounded-[2px] border border-emerald-400/60 bg-emerald-950/70 px-2 py-1 text-[11px] font-bold text-emerald-200 hover:bg-emerald-900/70 disabled:opacity-45"
                  >
                    현지 보급 (식400)
                  </button>
                )}
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => { soundEngine.playClick(); onRecallSquad(sq.id); }}
                  className="tactics-btn-gold flex items-center gap-1 rounded-[2px] px-2.5 py-1 text-[11px] font-bold disabled:opacity-45"
                >
                  <RotateCcw className="h-3 w-3" />
                  2x 귀환
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 적 주둔 방어선(다부대 스택) 카드 — 연참 돌파 & 집으로 보내기! */}
      {enemyGarrisonStack && (
        <div className="mt-3 space-y-2 rounded-[2px] border border-orange-400/65 bg-gradient-to-b from-[#2B1310] to-[#171820] p-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1 font-black text-orange-200">
              <Flame className="h-3.5 w-3.5 text-orange-400" />
              {enemyGarrisonStack.label}
            </span>
            <span className="font-mono text-[10.5px] font-bold text-amber-200">
              {enemyGarrisonStack.units.filter((u) => u.status === "GARRISONED" && u.currentTroops > 0).length}부대 주둔 · 총{" "}
              {enemyGarrisonStack.units
                .reduce((acc, u) => acc + (u.status === "GARRISONED" ? u.currentTroops : 0), 0)
                .toLocaleString()}
              명
            </span>
          </div>
          <div className="flex flex-wrap gap-1">
            {enemyGarrisonStack.units.map((u, idx) => {
              const alive = u.status === "GARRISONED" && u.currentTroops > 0;
              return (
                <span
                  key={u.id}
                  className={`rounded-[2px] border px-1.5 py-0.5 text-[9.5px] font-bold ${
                    alive
                      ? "border-rose-400/60 bg-rose-950/75 text-rose-100"
                      : "border-emerald-400/40 bg-emerald-950/50 text-emerald-300/80 line-through"
                  }`}
                >
                  {idx + 1}.{u.commanderName} {alive ? `(${u.currentTroops.toLocaleString()})` : "귀환"}
                </span>
              );
            })}
          </div>
          {onBreakthroughStack && activeSquad && (
            <button
              type="button"
              disabled={isPending}
              onClick={() => {
                soundEngine.playWarDrum();
                onBreakthroughStack(activeSquad.id, tile.q, tile.r);
              }}
              className="flex w-full items-center justify-center gap-1.5 rounded-[2px] border border-amber-300/80 bg-gradient-to-r from-[#B83227] via-[#D94A1E] to-[#B83227] px-3 py-2 text-xs font-black text-white shadow-lg transition hover:brightness-115 disabled:opacity-45"
            >
              <Flame className="h-4 w-4 text-amber-200" />
              돌격 (연참)
            </button>
          )}
        </div>
      )}

      {/* 중원 월드 보스 카드 */}
      {boss && (
        <TileBossCard
          boss={boss}
          tile={tile}
          myPlayer={myPlayer}
          activeSquad={activeSquad}
          isPending={isPending}
          onAttackBoss={onAttackBoss}
          onCreateRally={onCreateRally}
        />
      )}

      {/* 아군 동맹 영토 안내 */}
      {isAllyTile && (
        <div className="mt-2 rounded-[2px] border border-emerald-400/50 bg-emerald-950/35 px-3 py-1.5 text-[11px] text-emerald-200">
          동맹 영토 · 연지 공유
        </div>
      )}

      {/* 공유 도로 건설 (2단계 ROAD 펼침 또는 아군 타일에서 바로 표시) */}
      {canBuildRoadHere && (actionPanel === "ROAD" || isMyTile) && onContributeRoad && (
        <div className="mt-2.5 rounded-[2px] border border-sky-400/45 bg-sky-950/35 p-2 text-[11px]">
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-sky-200">🛣️ 도로 건설</span>
            <span className="font-mono text-sky-100">
              {roadProject?.currentPoints ?? 0}/{roadProject?.requiredPoints ?? 100}pt
            </span>
          </div>
          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full bg-sky-400 transition-all"
              style={{
                width: `${Math.min(100, Math.round(((roadProject?.currentPoints ?? 0) / Math.max(1, roadProject?.requiredPoints ?? 100)) * 100))}%`,
              }}
            />
          </div>
          <div className="mt-1.5 flex items-center justify-between gap-2">
            <span className="font-mono text-[9.5px] text-sky-200/90">
              🪵{SIEGE_DAY2_SINK_COSTS.ROAD_PER_TILE_SMALL.wood.toLocaleString()} 🪨
              {SIEGE_DAY2_SINK_COSTS.ROAD_PER_TILE_SMALL.stone.toLocaleString()} ⛏
              {SIEGE_DAY2_SINK_COSTS.ROAD_PER_TILE_SMALL.iron.toLocaleString()}
            </span>
            <button
              type="button"
              disabled={isPending}
              onClick={() => {
                soundEngine.playClick();
                onContributeRoad(tile.q, tile.r);
              }}
              className="rounded-[2px] border border-sky-400/60 bg-sky-900/75 px-3 py-1 text-[11px] font-black text-sky-100 hover:bg-sky-800/80 disabled:opacity-45"
            >
              건설
            </button>
          </div>
        </div>
      )}

      {/* 공유 공성 충차 호위 (2단계 ROAD 펼침 시 표시) */}
      {myPlayer && city && canConvoyHere && actionPanel === "ROAD" && onContributeCityConvoy && (
        <div className="mt-2.5 rounded-[2px] border border-amber-400/55 bg-amber-950/35 p-2 text-[11px]">
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-amber-200">🪵 충차 호위</span>
            <span className="font-mono text-amber-100">
              {city.convoyProgress ?? 0}/{city.convoyTarget ?? 100} · 🧱{city.currentDurability.toLocaleString()}
            </span>
          </div>
          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full bg-amber-400 transition-all"
              style={{
                width: `${Math.min(100, Math.round(((city.convoyProgress ?? 0) / Math.max(1, city.convoyTarget ?? 100)) * 100))}%`,
              }}
            />
          </div>
          <div className="mt-1.5 flex items-center justify-between gap-2">
            <span className="font-mono text-[9.5px] text-amber-200/90">
              🌾{SIEGE_DAY2_SINK_COSTS.ESCORT_SUPPLY.LIGHT_ESCORT.food.toLocaleString()} 🪵
              {SIEGE_DAY2_SINK_COSTS.ESCORT_SUPPLY.LIGHT_ESCORT.wood.toLocaleString()} ⛏
              {SIEGE_DAY2_SINK_COSTS.ESCORT_SUPPLY.LIGHT_ESCORT.iron.toLocaleString()}
            </span>
            <button
              type="button"
              disabled={isPending}
              onClick={() => {
                soundEngine.playWarDrum();
                onContributeCityConvoy(city.id);
              }}
              className="rounded-[2px] border border-amber-400/65 bg-amber-900/75 px-3 py-1 text-[11px] font-black text-amber-100 hover:bg-amber-800/80 disabled:opacity-45"
            >
              호위
            </button>
          </div>
          {onCraftSiegeRam && (
            <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-amber-400/25 pt-1.5">
              <span className="font-mono text-[9.5px] text-sky-200/90">
                충차: 🌾{SIEGE_DAY2_SINK_COSTS.RAM_CRAFT_PER_UNIT.food.toLocaleString()} 🪵
                {SIEGE_DAY2_SINK_COSTS.RAM_CRAFT_PER_UNIT.wood.toLocaleString()} ⛏
                {SIEGE_DAY2_SINK_COSTS.RAM_CRAFT_PER_UNIT.iron.toLocaleString()} 🪨
                {SIEGE_DAY2_SINK_COSTS.RAM_CRAFT_PER_UNIT.stone.toLocaleString()}
              </span>
              <button
                type="button"
                disabled={isPending}
                onClick={() => {
                  soundEngine.playConscriptDone();
                  onCraftSiegeRam();
                }}
                className="rounded-[2px] border border-sky-400/65 bg-sky-900/75 px-3 py-1 text-[11px] font-black text-sky-100 hover:bg-sky-800/80 disabled:opacity-45"
              >
                제작
              </button>
            </div>
          )}
        </div>
      )}

      {/* ★ 전장 손맛 핵심 2: 토지 점령 진행 중(3분 카운트다운 + 적 AI 난입 방해 경고 + 긴급 철수) */}
      {capturingTile && (() => {
        const remSec = Math.max(0, Math.ceil((capturingTile.completesAtMs - captureNowMs) / 1000));
        const remMin = Math.floor(remSec / 60);
        const remRem = remSec % 60;
        const pct = Math.max(
          0,
          Math.min(
            100,
            Math.round(
              ((captureNowMs - capturingTile.startedAtMs) /
                Math.max(1, capturingTile.totalDurationMs)) *
                100
            )
          )
        );
        const ic = capturingTile.interceptor;
        const icActive = Boolean(ic && !ic.resolved);
        const icInBattle = Boolean(icActive && ic?.battleEndsAtMs && ic.battleEndsAtMs > captureNowMs);
        const icRemainSec = icActive && ic
          ? Math.max(0, Math.ceil(((icInBattle ? ic.battleEndsAtMs! : ic.arrivesAtMs) - captureNowMs) / 1000))
          : 0;
        return (
          <div className="mt-2.5 space-y-1.5 rounded-[2px] border border-emerald-400/65 bg-emerald-950/40 p-2 text-[11px]">
            <div className="flex items-center justify-between gap-2">
              <span className="font-black text-emerald-200">
                🚩 점령 진행 중 ({capturingTile.commanderName})
              </span>
              <span className="font-mono font-black text-amber-200">
                {remMin > 0 ? `${remMin}:${String(remRem).padStart(2, "0")}` : `${remRem}s`} ({pct}%)
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full bg-gradient-to-r from-emerald-500 to-amber-300 transition-all"
                style={{ width: `${pct}%` }}
              />
            </div>
            {icActive && ic && (
              <div className="flex items-center justify-between rounded border border-rose-400/70 bg-rose-950/65 px-2 py-1 text-[10px] font-bold text-rose-100">
                <span>
                  {icInBattle
                    ? `⚔️ ${ic.attackerName}과 방어 교전 중!`
                    : `⚠️ ${ic.attackerName}(전력 ${ic.power.toLocaleString()}) 점령 방해 접근 중!`}
                </span>
                <span className="font-mono text-amber-200">{icRemainSec}s</span>
              </div>
            )}
            <div className="flex items-center justify-between gap-2 pt-0.5 text-[10px] text-slate-300">
              <span>완료 후: {capturingTile.autoReturnAfterCapture ? "🏠 본성 귀환" : "⛺ 현지 주둔"}</span>
              {onAbortTileCapture && !icInBattle && (
                <button
                  type="button"
                  onClick={() => onAbortTileCapture(capturingTile.tileKey)}
                  className="rounded border border-rose-400/60 bg-rose-950/70 px-2 py-0.5 text-[10px] font-black text-rose-200 hover:bg-rose-900/80"
                >
                  철수(포기)
                </button>
              )}
            </div>
          </div>
        );
      })()}

      {/* 내 주성 클릭 시 */}
      {isMyHome && myPlayer && (onOpenMyCastle || onOpenMySquad) && (
        <div className="mt-2.5 space-y-2 border-t border-[#4A5B6E]/45 pt-2.5">
          <div className="flex items-center justify-between rounded-[2px] border border-[#BDA06E]/40 bg-[#141B24] px-3 py-1.5 text-[11px]">
            <span className="font-bold text-[#F0D395]">🛡️ 주성</span>
            <span className="font-mono text-[#D8E2EC]">
              예비병 {myPlayer.reserveTroops.toLocaleString()} · 대기 {mySquads.filter((s) => s.status === "IDLE").length}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {onOpenMyCastle && (
              <button
                type="button"
                onClick={() => { soundEngine.playClick(); onOpenMyCastle(); }}
                className="tactics-btn-gold flex items-center justify-center gap-1.5 rounded-[2px] px-3 py-2 text-xs font-bold"
              >
                <Castle className="h-3.5 w-3.5" /> 내성
              </button>
            )}
            {onOpenMySquad && (
              <button
                type="button"
                onClick={() => { soundEngine.playClick(); onOpenMySquad(); }}
                className="flex items-center justify-center gap-1.5 rounded-[2px] border border-sky-400/60 bg-sky-950/65 px-3 py-2 text-xs font-bold text-sky-200 hover:bg-sky-900/70"
              >
                <Swords className="h-3.5 w-3.5" /> 편성
              </button>
            )}
          </div>
        </div>
      )}

      {/* 적/중립 타일 및 적/AI 주성 7타일 출진 (2단계 DISPATCH 펼침 시 표시) */}
      {myPlayer && canAttackTile && actionPanel === "DISPATCH" && (
        <div className="mt-3 space-y-2 border-t border-[#4A5B6E]/45 pt-3">
          {dispatchableSquads.length > 0 ? (
            <>
              <select
                value={activeSquad?.id ?? ""}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setSelectedSquadId(nextId);
                  setAutoReturnOverride(null);
                }}
                className="w-full rounded-[2px] border border-[#536478] bg-[#141A22] px-3 py-2 text-xs text-white"
              >
                {dispatchableSquads.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.status === "GARRISONED" ? "[주둔] " : ""}
                    {s.name} ({TROOP_LABELS[s.troopType]} · {FORMATION_SPECS[s.formation ?? "BALANCED"].name} · {s.troopsCount.toLocaleString()}명)
                  </option>
                ))}
              </select>

              {/* Cycle 2-2: 본성/전진 막사 원클릭 병종 전환 & 병력 만충/징병/부상 치료 바 */}
              {activeSquad && (onQuickChangeSquadTroop || onQuickRefillSquad) && (
                canRefitActiveSquad ? (
                  <div className="space-y-1.5 rounded-[2px] border border-[#4A5B6E]/65 bg-[#101722] p-2">
                    {onQuickChangeSquadTroop && (
                      <div className="grid grid-cols-4 gap-1">
                        {([
                          { key: "CAVALRY", label: "🐎기병" },
                          { key: "SHIELD", label: "🛡️방패" },
                          { key: "ARCHER", label: "🏹궁병" },
                          { key: "SPEAR", label: "🔱창병" },
                        ] as const).map((item) => {
                          const selected = activeSquad.troopType === item.key;
                          const isRec = recommendedCounterTroop === item.key;
                          return (
                            <button
                              key={item.key}
                              type="button"
                              disabled={isPending}
                              onClick={() => onQuickChangeSquadTroop(activeSquad.id, item.key)}
                              className={`relative rounded-[2px] border px-1 py-1 text-[10px] font-black transition ${
                                selected
                                  ? "border-[#FACC15] bg-amber-950/70 text-[#FEF08A]"
                                  : isRec
                                    ? "border-emerald-400/80 bg-emerald-950/55 text-emerald-200 hover:bg-emerald-900/60"
                                    : "border-slate-700 bg-slate-900/80 text-slate-300 hover:border-slate-500"
                              }`}
                            >
                              <span>{item.label}</span>
                              {isRec && (
                                <span className="ml-0.5 text-[8.5px] text-emerald-300">★</span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                    <div className="flex flex-wrap items-center gap-1">
                      {onToggleAutoRefillOnDispatch && (
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playClick();
                            onToggleAutoRefillOnDispatch();
                          }}
                          className={`rounded-[2px] border px-2 py-1 text-[10px] font-black transition ${
                            autoRefillOnDispatch
                              ? "border-emerald-400/80 bg-emerald-950/75 text-emerald-200"
                              : "border-slate-600 bg-slate-900/80 text-slate-300"
                          }`}
                        >
                          {autoRefillOnDispatch ? "⚡ 자동 만충 ON" : "자동 만충 OFF"}
                        </button>
                      )}
                      {activeSquad.troopsCount < activeSquad.maxTroops && onQuickRefillSquad && (
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => onQuickRefillSquad(activeSquad.id)}
                          className="flex-1 rounded-[2px] border border-amber-300/75 bg-amber-950/70 px-2 py-1 text-[10px] font-black text-amber-100 hover:bg-amber-900/80 disabled:opacity-45"
                        >
                          ⚡ 원클릭 만충 (+{(activeSquad.maxTroops - activeSquad.troopsCount).toLocaleString()}명)
                        </button>
                      )}
                      {activeSquad.troopsCount < activeSquad.maxTroops && !onQuickRefillSquad && onQuickRecruit300 && (
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={onQuickRecruit300}
                          className="flex-1 rounded-[2px] border border-amber-400/70 bg-amber-950/65 px-2 py-1 text-[10px] font-black text-amber-200 hover:bg-amber-900/70"
                        >
                          +즉시 징병 300
                        </button>
                      )}
                      {myPlayer.woundedTroops > 0 && onQuickHealWounded && (
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={onQuickHealWounded}
                          className="rounded-[2px] border border-sky-400/70 bg-sky-950/65 px-2 py-1 text-[10px] font-black text-sky-200 hover:bg-sky-900/70"
                        >
                          💊 치료 ({myPlayer.woundedTroops})
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <p className="rounded-[2px] border border-slate-700/80 bg-[#101620] px-2 py-1 text-[10px] text-slate-300">
                    🏕️ 야전 주둔 중 — 병종 전환·무료 충원은 본성 또는 [전진 막사]에서만 가능
                  </p>
                )
              )}

              {scout && (
                <div className="space-y-1.5 rounded-[2px] border border-[#4A5B6E]/60 bg-[#141A22]/90 p-2 text-xs">
                  {/* 핵심 3지표: 승률(미정찰 시 안개 경고) · 상성/축성 배지 · 체력/사기 */}
                  <div className="flex items-center justify-between gap-1">
                    <span className="flex items-center gap-1 font-bold text-[#C4D0DC]">
                      <Compass className="h-3.5 w-3.5 text-[#DFC186]" /> 승률
                    </span>
                    {isFoggedTarget ? (
                      <span className="font-black text-amber-300">
                        🌫️ ??% · 미정찰 (매복 -10% 위험)
                      </span>
                    ) : (
                      <span
                        className={`font-black ${
                          scout.verdict === "OVERWHELMING"
                            ? "text-emerald-300"
                            : scout.verdict === "FAVORABLE"
                              ? "text-sky-300"
                              : scout.verdict === "EVEN"
                                ? "text-amber-300"
                                : "text-red-400"
                        }`}
                      >
                        {scout.winRatePercent}% · {scout.verdictTierLabel}
                      </span>
                    )}
                  </div>
                  {/* 상성 & 야전 축성물 전술 배지 */}
                  {!isFoggedTarget && (
                    <div className="flex flex-wrap items-center gap-1 text-[9.5px] font-black">
                      {recommendedCounterTroop && activeSquad?.troopType === recommendedCounterTroop ? (
                        <span className="rounded border border-emerald-400/70 bg-emerald-950/70 px-1.5 py-0.5 text-emerald-200">
                          🔥 상성 압도 +34% (카운터+정찰 기습)
                        </span>
                      ) : scout.troopCounterMultiplier > 1.01 ? (
                        <span className="rounded border border-emerald-400/60 bg-emerald-950/60 px-1.5 py-0.5 text-emerald-200">
                          🔥 상성 유리 ×{scout.troopCounterMultiplier.toFixed(2)}
                        </span>
                      ) : scout.troopCounterMultiplier < 0.99 ? (
                        <span className="rounded border border-rose-400/70 bg-rose-950/70 px-1.5 py-0.5 text-rose-200">
                          ⚠️ 역상성 열세 ×{scout.troopCounterMultiplier.toFixed(2)} (병종 변경 권장!)
                        </span>
                      ) : null}
                      {fieldStructureMod && fieldStructureMod.attackerWatchtowerMult > 1 && (
                        <span className="rounded border border-amber-400/70 bg-amber-950/65 px-1.5 py-0.5 text-amber-200">
                          🎯 인접 화살탑 +12%
                        </span>
                      )}
                      {fieldStructureMod && fieldStructureMod.defenderBarricadeMult > 1 && (
                        <span className="rounded border border-indigo-400/70 bg-indigo-950/65 px-1.5 py-0.5 text-indigo-200">
                          🛡️ 적 축성 방어 +{Math.round((fieldStructureMod.defenderBarricadeMult - 1) * 100)}%
                        </span>
                      )}
                    </div>
                  )}
                  <div className="h-1.5 w-full overflow-hidden bg-[#222B36]">
                    <div
                      className={`h-full ${
                        scout.verdict === "OVERWHELMING"
                          ? "bg-emerald-400"
                          : scout.verdict === "FAVORABLE"
                            ? "bg-sky-400"
                            : scout.verdict === "EVEN"
                              ? "bg-amber-400"
                              : "bg-red-500"
                      }`}
                      style={{ width: `${scout.winRatePercent}%` }}
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-1 font-mono text-[10.5px]">
                    <span>
                      ⚔️ <strong className="text-sky-300">{scout.effectiveAttackPower.toLocaleString()}</strong> vs{" "}
                      <strong className="text-rose-300">{scout.defenderBreakdown.totalPower.toLocaleString()}</strong>
                    </span>
                    <span className="flex items-center gap-1.5">
                      <Flag className="h-3 w-3 text-[#DFC186]" />
                      <strong className="text-[#FFF7E2]">{expectedMorale}%</strong>
                      {activeCommanderPg && (
                        <span className={activeCommanderPg.stamina >= requiredDispatchStamina ? "text-emerald-300" : "text-rose-300"}>
                          · ⚡체력 {activeCommanderPg.stamina} (소모 -{requiredDispatchStamina})
                        </span>
                      )}
                    </span>
                  </div>

                  {/* 상세 분해 (전력 · 상성 · 보급선 · 병목)는 접기 */}
                  <details className="rounded bg-[#0E131B] px-2 py-1 font-mono text-[9.5px] text-[#C8D4E0]">
                    <summary className="cursor-pointer font-sans text-[10px] font-bold text-[#DFC186]">
                      전력 · 상성 · 보급 상세
                    </summary>
                    <div className="mt-1 space-y-0.5 leading-relaxed">
                      <p>
                        아군 {scout.powerBeforeCounter.toLocaleString()} (병{scout.breakdown.troopsPower.toLocaleString()} 무장{scout.breakdown.generalBonus >= 0 ? "+" : ""}{scout.breakdown.generalBonus} 전법{scout.breakdown.tacticSynergyBonus >= 0 ? "+" : ""}{scout.breakdown.tacticSynergyBonus})
                      </p>
                      <p className="text-amber-200">
                        {isFoggedTarget
                          ? "🌫️ 미정찰 상태 — 척후 정찰 후 적 병종·상성 배율 확인 가능"
                          : `${scout.counterReason} · ${scout.powerBeforeCounter.toLocaleString()}→${scout.powerAfterCounter.toLocaleString()} (사기×${scout.moraleMultiplier.toFixed(2)}→${scout.effectiveAttackPower.toLocaleString()})`}
                      </p>
                      <p>
                        수비 {scout.defenderBreakdown.totalPower.toLocaleString()} (병{scout.defenderBreakdown.baseTroops.toLocaleString()} +{scout.defenderBreakdown.facilityLabel}{scout.defenderBreakdown.facilityBonus} +지형{scout.defenderBreakdown.terrainGeneralBonus})
                      </p>
                      {chokepointComparison && <p className="text-sky-200">🏔️ {chokepointComparison.summaryLabel}</p>}
                      <p className={supplyLine.extraLossPct > 0 ? "text-amber-200" : "text-emerald-300"}>
                        🏕️ {supplyLine.nearestBaseLabel} {supplyLine.nearestBaseDistance}칸 · {supplyLine.tierLabel}
                        {supplyLine.extraLossPct > 0 ? ` (추가손실 +${supplyLine.extraLossPct}%)` : ""}
                      </p>
                      {scout.activeSynergies.length > 0 && (
                        <p className="text-[#F0D395]">인연: {scout.activeSynergies.map((s) => s.title).join(" · ")}</p>
                      )}
                      <p className="text-slate-400">{scout.moraleImpactSummary}</p>
                    </div>
                  </details>
                </div>
              )}

              {/* 직행 vs 우회 선택 + 손실/도착 */}
              {routePlans && activeRoutePlan && (
                <div className="space-y-1.5 rounded-[2px] border border-[#BDA06E]/45 bg-[#121822]/95 p-2 text-[10.5px]">
                  <div className="grid grid-cols-2 gap-1.5">
                    {([routePlans.direct, routePlans.detour] as const).map((plan) => {
                      const active = routeMode === plan.mode;
                      return (
                        <button
                          key={plan.mode}
                          type="button"
                          onClick={() => {
                            soundEngine.playClick();
                            setRouteMode(plan.mode);
                          }}
                          className={`rounded-[2px] border px-2 py-1.5 text-left transition ${
                            active
                              ? "border-[#FACC15] bg-amber-950/55 text-[#FEF08A]"
                              : "border-slate-700 bg-slate-900/75 text-slate-300 hover:border-slate-500"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1 font-black">
                            <span>{plan.label}</span>
                            <span className="font-mono text-[10px]">{formatMarchSecondsLabel(plan.marchSeconds)}</span>
                          </div>
                          <p className="mt-0.5 font-mono text-[9.5px] opacity-90">
                            💀{plan.expectedLossMin}~{plan.expectedLossMax} ({plan.expectedLossPctLabel}) · ⚡-{plan.staminaCost}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex items-center justify-between font-mono text-[10px] text-slate-300">
                    <span>
                      💀 <strong className="text-rose-300">{activeRoutePlan.expectedLossMin}~{activeRoutePlan.expectedLossMax}명</strong> ({activeRoutePlan.expectedLossPctLabel})
                    </span>
                    <span>
                      ⏱ 도착 예정 <strong className="text-sky-300">{arrivalTimeLabel}</strong>
                    </span>
                  </div>
                </div>
              )}

              {/* ★ 전장 손맛 핵심 3: 점령 완료 후 행동 선택 (본성 귀환 vs 현지 잔류 주둔) */}
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    if (!activeSquad) return;
                    soundEngine.playClick();
                    setAutoReturnOverride({ squadId: activeSquad.id, value: true });
                  }}
                  className={`rounded-[2px] border px-2 py-1.5 text-[10.5px] font-black transition ${
                    autoReturn
                      ? "border-[#DFC186] bg-[#2B2416] text-[#FEF08A]"
                      : "border-slate-700 bg-[#141A22] text-slate-400 hover:text-slate-200"
                  }`}
                >
                  🏠 점령 후 귀환
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!activeSquad) return;
                    soundEngine.playClick();
                    setAutoReturnOverride({ squadId: activeSquad.id, value: false });
                  }}
                  className={`rounded-[2px] border px-2 py-1.5 text-[10.5px] font-black transition ${
                    !autoReturn
                      ? "border-emerald-400 bg-emerald-950/65 text-emerald-200"
                      : "border-slate-700 bg-[#141A22] text-slate-400 hover:text-slate-200"
                  }`}
                >
                  ⛺ 현지 잔류(주둔)
                </button>
              </div>

              <TileRoadAndReplaceNotice
                roadStepCount={roadStepCount}
                autoReplaceVictim={autoReplaceVictim}
                currentStamina={activeCommanderPg?.stamina ?? null}
              />

              {!isAdjacentToFriendly && roadStepCount === 0 && !tile.isRoad && (
                <div className="rounded-[2px] border border-amber-500/50 bg-amber-950/45 px-2.5 py-1.5 text-[10.5px] font-semibold text-amber-200">
                  🚫 인접 영토(연지) 필요 — 본인·동맹 영토와 맞닿은 타일에만 출진할 수 있습니다.
                </div>
              )}

              <button
                type="button"
                disabled={isPending || !activeSquad || (!isAdjacentToFriendly && roadStepCount === 0 && !tile.isRoad)}
                onClick={() => {
                  if (!activeSquad) return;
                  const chosenLabel = activeRoutePlan?.label ?? (routeMode === "FLANK_DETOUR" ? "도로 우회" : "직행");
                  const chosenDist = activeRoutePlan?.distanceTiles ?? Math.max(1, marchDistance);
                  if (isStaminaShort && activeCommanderPg) {
                    const msg = `[${chosenLabel}] ${activeCommanderPg.general.name} 체력 부족 (필요 ${requiredDispatchStamina} · 현재 ${activeCommanderPg.stamina}/100). 막사 회복(+30/분) 후 출진하세요.`;
                    if (onStaminaShortToast) {
                      onStaminaShortToast(msg);
                      return;
                    }
                  }
                  onDispatchMarch(
                    activeSquad.id,
                    effectiveTargetQ,
                    effectiveTargetR,
                    autoReturn,
                    routeMode === "FLANK_DETOUR" || Boolean(tile.isRoad || roadStepCount > 0),
                    {
                      distanceTiles: chosenDist,
                      routeLabel: chosenLabel,
                      requiredStamina: requiredDispatchStamina,
                    }
                  );
                }}
                className={`flex w-full items-center justify-center gap-2 rounded-[2px] px-4 py-2 text-xs font-black text-white disabled:opacity-50 ${
                  !isAdjacentToFriendly && roadStepCount === 0 && !tile.isRoad
                    ? "border border-slate-600 bg-slate-800/90 text-slate-300"
                    : isStaminaShort
                      ? "border border-rose-400/70 bg-rose-950/85 text-rose-100 hover:bg-rose-900/90"
                      : "bg-[#A3362C] hover:bg-[#BE3E32]"
                }`}
              >
                <Swords className="h-4 w-4" />
                {isPending
                  ? "출진 처리 중..."
                  : !isAdjacentToFriendly && roadStepCount === 0 && !tile.isRoad
                    ? "🚫 인접 영토 필요 (연지 규칙)"
                    : isStaminaShort && activeCommanderPg
                      ? `⚡ 체력 부족 (${activeCommanderPg.stamina}/${requiredDispatchStamina})`
                      : (
                        <>
                          {city || isEnemyHomeCluster ? "공성" : "출진"}
                          {activeRoutePlan
                            ? ` (${activeRoutePlan.distanceTiles}칸 · ${formatMarchSecondsLabel(activeRoutePlan.marchSeconds)} · ⚡-${activeRoutePlan.staminaCost})`
                            : estSeconds !== null
                              ? ` (${formatMarchSecondsLabel(estSeconds)})`
                              : ""}
                        </>
                      )}
              </button>

              {/* 천하결전식 예약 공성 / 자동 출진 타이머 */}
              {activeTileSiege ? (
                <div className="rounded-[2px] border border-amber-300/80 bg-gradient-to-r from-[#2A1E0E] via-[#1E170D] to-[#141A22] p-2 text-[11px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 font-black text-amber-200">
                      <Clock className="h-3.5 w-3.5 animate-pulse text-amber-300" />
                      예약 공성 · {formatScheduledSiegeCountdown(activeSiegeRemainSec)}
                    </span>
                    <span className="rounded bg-black/50 px-1.5 py-0.5 font-mono text-[10px] text-[#E6EEF8]">
                      {activeTileSiege.squadName}
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const due = activeTileSiege;
                        handleCancelScheduledSiege();
                        onDispatchMarch(due.squadId, due.targetQ, due.targetR, due.autoReturn, due.onRoad, {
                          distanceTiles: due.distanceTiles,
                          routeLabel: due.routeLabel,
                          requiredStamina: due.requiredStamina,
                        });
                      }}
                      className="tactics-btn-gold flex-1 rounded-[2px] py-1 text-[10.5px] font-black"
                    >
                      즉시 출진
                    </button>
                    <button
                      type="button"
                      onClick={handleCancelScheduledSiege}
                      className="rounded-[2px] border border-rose-400/60 bg-rose-950/60 px-2.5 py-1 text-[10.5px] font-bold text-rose-200 hover:bg-rose-900/70"
                    >
                      예약 취소
                    </button>
                  </div>
                </div>
              ) : (
                <div className="rounded-[2px] border border-amber-400/45 bg-[#191610]/95 p-2 text-[11px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 font-bold text-[#F0D395]">
                      <Clock className="h-3.5 w-3.5 text-amber-300" />
                      {city || isEnemyHomeCluster ? "예약 공성" : "예약 출진"}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setSiegePickerOpen((v) => !v);
                      }}
                      className="rounded-[2px] border border-amber-400/60 bg-amber-950/60 px-2 py-0.5 text-[10px] font-black text-amber-200 hover:bg-amber-900/70"
                    >
                      {siegePickerOpen ? "접기" : "시간 설정"}
                    </button>
                  </div>
                  {siegePickerOpen && (
                    <div className="mt-2 space-y-1.5">
                      <div className="grid grid-cols-4 gap-1">
                        {SCHEDULED_SIEGE_DELAY_PRESETS.map((preset) => (
                          <button
                            key={preset.seconds}
                            type="button"
                            onClick={() => {
                              soundEngine.playClick();
                              setSiegeDelaySec(preset.seconds);
                            }}
                            className={`rounded-[2px] border py-1 font-mono text-[10.5px] font-black transition ${
                              siegeDelaySec === preset.seconds
                                ? "border-amber-300 bg-amber-500/25 text-amber-100"
                                : "border-slate-700 bg-slate-900/80 text-slate-300 hover:border-amber-400/50"
                            }`}
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        disabled={isPending || !activeSquad || (!isAdjacentToFriendly && roadStepCount === 0 && !tile.isRoad)}
                        onClick={handleConfirmScheduledSiege}
                        className="tactics-btn-gold flex w-full items-center justify-center gap-1.5 rounded-[2px] py-1.5 text-[11px] font-black disabled:opacity-45"
                      >
                        <Clock className="h-3.5 w-3.5" />
                        {Math.round(siegeDelaySec / 60)}분 후 자동 출진 예약
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* 지령대열 (접기/간결화) */}
              {activeSquad && onAppendQueueDraft && onRemoveQueueDraft && onStartCommandQueue && (() => {
                const runningQ = commandQueues?.[activeSquad.id];
                const draft = commandQueueDrafts?.[activeSquad.id] ?? [];
                const isRunning = runningQ?.status === "RUNNING";
                const lastInDraft = draft[draft.length - 1];
                const draftClosedByTerminal = Boolean(
                  lastInDraft && isTerminalQueueCommand(lastInDraft.type)
                );
                const queueFull = draft.length >= MAX_COMMAND_QUEUE_LENGTH;
                const tileLabel = city
                  ? `${city.name}(${effectiveTargetQ},${effectiveTargetR})`
                  : `${TERRAIN_KR[tile.terrain] ?? tile.terrain}(${effectiveTargetQ},${effectiveTargetR})`;

                return (
                  <div className="space-y-1.5 rounded-[2px] border border-sky-400/45 bg-[#101824] p-2 text-[10.5px]">
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-black text-sky-200">
                        🧭 지령대열 ({draft.length}/{MAX_COMMAND_QUEUE_LENGTH})
                      </span>
                      {isRunning && <span className="text-[9.5px] text-amber-300">실행 중</span>}
                    </div>

                    {isRunning && runningQ ? (
                      <div className="space-y-1 rounded border border-amber-400/45 bg-amber-950/35 px-2 py-1 text-[10px] text-amber-100">
                        <div className="flex flex-wrap items-center justify-between gap-1">
                          <div className="flex flex-wrap gap-1">
                            {runningQ.commands.map((c, idx) => (
                              <span
                                key={c.id}
                                className={`rounded px-1.5 py-px font-mono text-[9.5px] ${
                                  idx === runningQ.currentIndex
                                    ? "bg-amber-400 font-black text-ink-950"
                                    : "bg-slate-800 text-slate-300"
                                }`}
                              >
                                {idx + 1}.{SQUAD_QUEUE_COMMAND_SPECS[c.type].label}({c.targetQ},{c.targetR})
                              </span>
                            ))}
                          </div>
                          {onAbortCommandQueue && (
                            <button
                              type="button"
                              onClick={() => onAbortCommandQueue(activeSquad.id)}
                              className="rounded border border-rose-400/60 bg-rose-950/60 px-2 py-0.5 text-[9.5px] font-bold text-rose-200 hover:bg-rose-900/70"
                            >
                              중단
                            </button>
                          )}
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="flex flex-wrap items-center gap-1">
                          {(["MOVE", "OCCUPY", "GARRISON", "SIEGE", "MINE", "MOBILIZE"] as const).map(
                            (ct) => (
                              <button
                                key={ct}
                                type="button"
                                onClick={() => setQueueCmdType(ct)}
                                title={SQUAD_QUEUE_COMMAND_SPECS[ct].hint}
                                className={`rounded border px-1.5 py-0.5 text-[9.5px] font-bold ${
                                  queueCmdType === ct
                                    ? "border-sky-300 bg-sky-900/70 text-white"
                                    : "border-slate-700 bg-slate-900 text-slate-300"
                                }`}
                              >
                                {SQUAD_QUEUE_COMMAND_SPECS[ct].label}
                              </button>
                            )
                          )}
                          <button
                            type="button"
                            disabled={queueFull || draftClosedByTerminal}
                            onClick={() =>
                              onAppendQueueDraft(activeSquad.id, {
                                type: queueCmdType,
                                targetQ: effectiveTargetQ,
                                targetR: effectiveTargetR,
                                targetLabel: tileLabel,
                                onRoad: Boolean(tile.isRoad || roadStepCount > 0),
                              })
                            }
                            className="ml-auto rounded border border-sky-400/70 bg-sky-700/80 px-2 py-0.5 text-[10px] font-black text-white hover:bg-sky-600 disabled:opacity-40"
                          >
                            + 추가
                          </button>
                        </div>
                        {draft.length > 0 && (() => {
                          const qOriginQ = dispatchOrigin?.q ?? myPlayer.homeQ;
                          const qOriginR = dispatchOrigin?.r ?? myPlayer.homeR;
                          const planPreview = estimateCommandQueuePlan({
                            originQ: qOriginQ,
                            originR: qOriginR,
                            commands: draft,
                            speedMultiplier: Math.max(1, season.speedMultiplier ?? 1),
                          });
                          return (
                            <div className="space-y-1">
                              {planPreview.steps.map((st, idx) => (
                                <div
                                  key={st.command.id}
                                  className="flex items-center justify-between gap-1 rounded border border-slate-700/80 bg-slate-900/80 px-2 py-1 text-[10px]"
                                >
                                  <span className="font-mono text-slate-200">
                                    {idx + 1}. {SQUAD_QUEUE_COMMAND_SPECS[st.command.type].label} {st.command.targetLabel}{" "}
                                    <span className="text-sky-300">
                                      ({st.distanceTiles}칸·{formatMarchSecondsLabel(st.durationSec)}·⚡-{st.staminaCost})
                                    </span>
                                  </span>
                                  {idx > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => onRemoveQueueDraft(activeSquad.id, idx)}
                                      className="shrink-0 rounded border border-rose-400/50 px-1.5 py-px text-[9px] text-rose-300 hover:bg-rose-950/60"
                                    >
                                      삭제
                                    </button>
                                  )}
                                </div>
                              ))}
                              <button
                                type="button"
                                onClick={() => onStartCommandQueue(activeSquad.id)}
                                className="tactics-btn-gold w-full rounded py-1 text-[11px] font-black"
                              >
                                실행 ({draft.length}단계 · ⏱{formatMarchSecondsLabel(planPreview.totalDurationSec)} · ⚡-{planPreview.totalStaminaCost})
                              </button>
                            </div>
                          );
                        })()}
                      </>
                    )}
                  </div>
                );
              })()}

              {city && myPlayer.allianceId && onCreateRally && activeSquad && (
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() =>
                    onCreateRally({
                      squadId: activeSquad.id,
                      targetQ: tile.q,
                      targetR: tile.r,
                      targetName: city.name,
                      targetCityId: city.id,
                    })
                  }
                  className="tactics-btn-gold flex w-full items-center justify-center gap-1.5 rounded-[2px] px-4 py-1.5 text-xs font-bold disabled:opacity-45"
                >
                  <Flag className="h-3.5 w-3.5" /> 집결 (+15%)
                </button>
              )}
            </>
          ) : (
            <div className="flex items-center gap-2 rounded-[2px] bg-[#141A22] p-2 text-xs text-amber-300">
              <ShieldAlert className="h-4 w-4 shrink-0" /> 대기 부대 없음
            </div>
          )}
        </div>
      )}

      {/* 내 점령 영토 명령 (TileOwnedActionsPanel 분리 컴포넌트) */}
      {isMyTile && !tile.cityId && !isMyHome && (
        <TileOwnedActionsPanel
          tile={tile}
          terrainLabel={TERRAIN_KR[tile.terrain] ?? tile.terrain}
          isMyHome={isMyHome}
          isPending={isPending}
          dispatchableSquads={dispatchableSquads}
          activeSquad={activeSquad}
          onSelectSquadId={setSelectedSquadId}
          actionPanel={actionPanel}
          onToggleFortify={() => setActionPanel((v) => (v === "FORTIFY" ? "QUICK" : "FORTIFY"))}
          developedLandCount={developedLandCount}
          isLogisticsProfession={isLogisticsProfession}
          onDevelopLand={onDevelopLand}
          onTileAction={onTileAction}
          castleEligibility={castleEligibility}
          onRelocateCapital={onRelocateCapital}
          commandQueueDrafts={commandQueueDrafts}
          onAppendQueueDraft={onAppendQueueDraft}
          onStartCommandQueue={onStartCommandQueue}
          tileBattleReports={tileBattleReports}
          onOpenTileBattleReport={onOpenTileBattleReport}
          onConvertTileToRoad={onConvertTileToRoad}
          onCancelTileRoad={onCancelTileRoad}
          onAbandonTile={onAbandonTile}
          onMarchToTile={
            onMarchMoveOnly
              ? (squadId, q, r) => onMarchMoveOnly(squadId, q, r, "MARCH")
              : undefined
          }
          onGarrisonTile={
            onMarchMoveOnly
              ? (squadId, q, r) => onMarchMoveOnly(squadId, q, r, "GARRISON")
              : undefined
          }
        />
      )}

      {/* 실시간 보급선 + 전장 계략 전투 보정 배지 (battlefield-modifiers-bridge) */}
      {(() => {
        const mod = evaluateCombinedBattlefieldModifiers({
          targetQ: tile.q,
          targetR: tile.r,
          tiles: allTiles,
          attackerPlayer: myPlayer,
          activeTerrainTactics,
          nowMs: Date.now(),
        });
        if (mod.activeBadges.length === 0) return null;
        return (
          <div className="mt-2 flex flex-wrap items-center gap-1 border-t border-[#4A5B6E]/35 pt-2 text-[10px] font-black">
            {mod.activeBadges.map((b) => (
              <span
                key={b.label}
                className={`rounded border px-1.5 py-0.5 ${
                  b.kind === "BUFF"
                    ? "border-emerald-400/60 bg-emerald-950/75 text-emerald-200"
                    : b.kind === "WARNING"
                      ? "border-amber-400/65 bg-amber-950/75 text-amber-200"
                      : "border-rose-400/65 bg-rose-950/75 text-rose-200"
                }`}
              >
                {b.label}
              </span>
            ))}
          </div>
        );
      })()}

      {/* sanguo-slg 전장 지형 계략 원클릭 시전 바 (화공 · 수공 · 매복) */}
      {onCastTerrainTactic && (() => {
        const tilesMap = new Map(allTiles.map((t) => [`${t.q},${t.r}`, t]));
        const canFire = isTileFlammable(tile);
        const canFlood = isAdjacentToRiver(tile, tilesMap);
        const canAmbush = tile.terrain === "FOREST";
        if (!canFire && !canFlood && !canAmbush) return null;
        return (
          <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-[#4A5B6E]/40 pt-2">
            <span className="text-[10px] font-black text-amber-200/90">전장 계략</span>
            {canFire && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playWarDrum();
                  onCastTerrainTactic("FIRE", tile);
                }}
                className="rounded border border-orange-400/70 bg-orange-950/75 px-2 py-0.5 text-[10.5px] font-black text-orange-100 hover:bg-orange-900/90"
              >
                🔥 화공
              </button>
            )}
            {canFlood && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playWarDrum();
                  onCastTerrainTactic("FLOOD", tile);
                }}
                className="rounded border border-cyan-400/70 bg-cyan-950/75 px-2 py-0.5 text-[10.5px] font-black text-cyan-100 hover:bg-cyan-900/90"
              >
                🌊 수공
              </button>
            )}
            {canAmbush && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  onCastTerrainTactic("AMBUSH", tile);
                }}
                className="rounded border border-emerald-400/70 bg-emerald-950/75 px-2 py-0.5 text-[10.5px] font-black text-emerald-100 hover:bg-emerald-900/90"
              >
                🌿 매복
              </button>
            )}
          </div>
        );
      })()}
    </div>
  );
}
