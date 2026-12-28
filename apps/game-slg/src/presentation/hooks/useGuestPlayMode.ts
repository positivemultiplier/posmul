"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { subscribeSharedClock } from "./useSharedClock";
import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
import {
  applyGuestPlayStateToSnapshot,
  clearGuestPlayStorage,
  createGuestPlayStateFromPreset,
  GUEST_START_PRESETS,
  type GuestStartPresetId,
  guestAbandonTile,
  guestAbortCommandQueue,
  guestAbortTileCapture,
  guestCancelTileRoad,
  guestConvertTileToRoad,
  convertLowestLevelTileToRoad,
  guestAdvanceCommandQueues,
  guestApplyLoungeSelection,
  guestApplyResourceDelta,
  guestAutoClaimUnclaimedSeasonEvents,
  guestChangeProfessionRole,
  guestClaimSeasonEvent,
  guestCompleteCastleUpgrade,
  guestConfigureSquad,
  guestCreateAlliance,
  guestCreateRally,
  guestDispatchMarch,
  guestDonateAllianceTech,
  guestExecuteDay2SiegePrepAction,
  guestFieldSupply,
  type Day2SiegePrepAction,
  guestHealWounded,
  guestInstantFinishCastleUpgrade,
  guestJoinAlliance,
  guestJoinRally,
  guestLeaveAlliance,
  guestMarketTrade,
  guestMarkRoadTilesNearHome,
  guestQuickChangeSquadTroop,
  guestRefillAllIdleSquads,
  guestSmartRefillSquad,
  guestRecallSquad,
  guestRecruitTroops,
  guestRescaleTimersForSpeedChange,
  guestResolveArrivedMarches,
  guestResolveDueRallies,
  guestResolveExpeditionChoice,
  guestResolveIncomingBorderInvasion,
  guestRespondIncomingEnemyMarch,
  guestSaveBookmarks,
  guestSendAiDiplomacyCard,
  guestSetPolicy,
  guestSimplePlayerMutation,
  guestSpawnIncomingEnemyMarch,
  guestStartCastleUpgrade,
  guestStartCommandQueue,
  guestStartExpedition,
  guestTickAiFrontlineWar,
  guestTickCapturingTiles,
  guestTickStaminaRecovery,
  guestInstantRestoreAllStamina,
  guestGrantDevResources,
  guestTileAction,
  guestUpgradeBuilding,
  guestUpgradeGeneral,
  guestUpgradeProfessionTier,
  guestUseAllianceStratagem,
  loadGuestPlayState,
  planSequentialAutoRoadSteps,
  saveGuestPlayState,
  syncGuestPlayerResources,
  GUEST_PLAY_STORAGE_VERSION,
  type GuestAiWarlordTrustState,
  type GuestBattleResolvedEvent,
  type GuestCityPatch,
  type GuestLoopPersistedState,
  type GuestMarchQueueMeta,
  type GuestSquadStreakState,
  type GuestTilePatch,
} from "@/application/guest-local-engine";
import {
  validateAppendQueueCommand,
  validateRemoveQueueCommand,
  type SquadActiveCommandQueue,
  type SquadQueueCommandItem,
} from "@/domain/services/command-queue-policy";
import type {
  AllianceTechKey,
  BookmarkKind,
  HexTileEntity,
  MapBookmark,
  PolicyCode,
  TileCaptureProgressEntity,
  WorldFloatingTextEvent,
} from "@/domain/entities/game-models";
import type {
  ActiveCastleUpgrade,
  CastleExtraLevels,
  CastleSixBuildingKey,
} from "@/domain/services/castle-buildings-policy";
import {
  EMPTY_EVENT_LEDGER,
  EMPTY_EVENT_LEDGER_BY_DAY,
  recordEventActionForDay,
  type ActiveExpeditionRun,
  type ActiveStratagemEffect,
  type AllianceStratagemId,
  type EnemyResponseMode,
  type EventActionLedger,
  type EventActionLedgerByDay,
  type ExpeditionChoiceMode,
  type ExpeditionDayUsageState,
  type ExpeditionSiteId,
  type IncomingEnemyMarch,
  type SeasonEventId,
} from "@/domain/services/operations-and-events-policy";
import type { StarterGeneralChoice } from "@/domain/services/player-loop-config";
import {
  DEFAULT_DEV_TEST_OPTIONS,
  type SlgDevTestOptions,
} from "@/domain/services/dev-test-options";
import {
  DEFAULT_PROFESSION_TIERS,
  type ProfessionTierLevels,
} from "@/domain/services/profession-tree-policy";
import type { SeasonLoungeSelection, SeasonRoleId } from "@/domain/services/season-macro-policy";
import { generateDeterministicGarrisonInfo } from "@/domain/services/slg-depth-systems";
import type { FormationType } from "@/domain/services/synergy-and-formation";
import type { BuildingKey } from "@/domain/value-objects/resource-bundle";
import { TROOP_LABELS, type TroopType } from "@/domain/value-objects/troop-type";
import { soundEngine } from "../assets/sound-engine";
import type { QolUpdatePayload } from "../components/QolSettingsPopover";

interface UseGuestPlayModeParams {
  readonly isGuestPreview: boolean;
  readonly currentSeasonDay?: 1 | 2 | 3;
  readonly initialSnapshot: WorldSnapshotDto;
  readonly snapshot: WorldSnapshotDto;
  readonly setSnapshot: React.Dispatch<React.SetStateAction<WorldSnapshotDto>>;
  readonly loungeSelection: SeasonLoungeSelection | null;
  readonly onUpdateLoungeSelection?: (next: SeasonLoungeSelection) => void;
  readonly loopPersistedState: GuestLoopPersistedState;
  readonly onHydrateGuestExtras: (extras: {
    readonly loungeSelection: SeasonLoungeSelection | null;
    readonly loopState: GuestLoopPersistedState | null;
  }) => void;
  readonly onResetExtras: () => void;
  readonly onBattleResolvedEvents: (events: ReadonlyArray<GuestBattleResolvedEvent>) => void;
  readonly showToast: (type: "ok" | "err", text: string) => void;
  /** 3라인 확장 월드(120×120) 동적 주성 좌표 */
  readonly overrideHomeCoord?: { readonly q: number; readonly r: number } | null;
  /** DEV / QA 테스트 옵션 (기본값: 100% 실제 규칙 1x) */
  readonly devTestOptions?: SlgDevTestOptions;
}

/**
 * 게스트 플레이 모드(로컬 영속화 · 서버 DB 완전 격리 · 실시간 행군/전투/막사/도로/공성/연참 직접 플레이) 전담 훅
 * - 로그인 상태(isGuestPreview === false)에서는 어떤 로컬 쓰기·가로채기도 수행하지 않습니다.
 */
export function useGuestPlayMode({
  isGuestPreview,
  currentSeasonDay = 1,
  initialSnapshot,
  snapshot,
  setSnapshot,
  loungeSelection,
  onUpdateLoungeSelection,
  loopPersistedState,
  onHydrateGuestExtras,
  onResetExtras,
  onBattleResolvedEvents,
  showToast,
  overrideHomeCoord = null,
  devTestOptions = DEFAULT_DEV_TEST_OPTIONS,
}: UseGuestPlayModeParams) {
  const overrideHomeCoordRef = useRef(overrideHomeCoord);
  overrideHomeCoordRef.current = overrideHomeCoord;
  const devTestOptionsRef = useRef<SlgDevTestOptions>(devTestOptions);
  devTestOptionsRef.current = devTestOptions;
  const lastStaminaTickMsRef = useRef<number>(Date.now());
  const staminaCarryRef = useRef<Record<string, number>>({});
  const [tilePatches, setTilePatches] = useState<Record<string, GuestTilePatch>>({});
  const [cityPatches, setCityPatches] = useState<Record<string, GuestCityPatch>>({});
  const [squadStreaks, setSquadStreaks] = useState<Record<string, GuestSquadStreakState>>({});
  const [castleExtraLevels, setCastleExtraLevels] = useState<CastleExtraLevels>({
    academy: 1,
    market: 1,
  });
  const [activeCastleUpgrade, setActiveCastleUpgrade] = useState<ActiveCastleUpgrade | null>(null);
  const [professionTiers, setProfessionTiers] = useState<ProfessionTierLevels>({
    ...DEFAULT_PROFESSION_TIERS,
  });
  const [roleLastChangedAtMs, setRoleLastChangedAtMs] = useState<number | null>(null);
  const [expeditionUsage, setExpeditionUsage] = useState<ExpeditionDayUsageState>({
    day: 1,
    usedCount: 0,
    totalCompleted: 0,
    enemyReconUntilMs: 0,
  });
  const [activeExpedition, setActiveExpedition] = useState<ActiveExpeditionRun | null>(null);
  const [eventLedger, setEventLedger] = useState<EventActionLedger>({ ...EMPTY_EVENT_LEDGER });
  const [eventLedgerByDay, setEventLedgerByDay] = useState<EventActionLedgerByDay>(() => ({
    1: { ...EMPTY_EVENT_LEDGER_BY_DAY[1] },
    2: { ...EMPTY_EVENT_LEDGER_BY_DAY[2] },
    3: { ...EMPTY_EVENT_LEDGER_BY_DAY[3] },
  }));
  const [claimedEventIds, setClaimedEventIds] = useState<SeasonEventId[]>([]);
  const [unlockedCosmetics, setUnlockedCosmetics] = useState<string[]>([]);
  const [incomingEnemyMarches, setIncomingEnemyMarches] = useState<IncomingEnemyMarch[]>([]);
  const [allianceContributionPoints, setAllianceContributionPoints] = useState<number>(600);
  const [stratagemLastUsedAtMs, setStratagemLastUsedAtMs] = useState<number | null>(null);
  const [activeStratagems, setActiveStratagems] = useState<ActiveStratagemEffect[]>([]);
  const [aiDiplomacyState, setAiDiplomacyState] = useState<GuestAiWarlordTrustState>({
    trustByFactionId: {},
    pactByFactionId: {},
  });
  const [commandQueues, setCommandQueues] = useState<Record<string, SquadActiveCommandQueue>>({});
  const [commandQueueDrafts, setCommandQueueDrafts] = useState<Record<string, SquadQueueCommandItem[]>>({});
  const [marchQueueMeta, setMarchQueueMeta] = useState<Record<string, GuestMarchQueueMeta>>({});
  const [capturingTiles, setCapturingTiles] = useState<Record<string, TileCaptureProgressEntity>>({});
  const [floatingTexts, setFloatingTexts] = useState<WorldFloatingTextEvent[]>([]);
  const [speedExplicitlySetByUser, setSpeedExplicitlySetByUser] = useState<boolean>(false);
  const [lastBattleEvent, setLastBattleEvent] = useState<GuestBattleResolvedEvent | null>(null);
  const [hydrated, setHydrated] = useState<boolean>(!isGuestPreview);

  const currentDayRef = useRef<1 | 2 | 3>(currentSeasonDay);
  currentDayRef.current = currentSeasonDay;
  const snapshotRef = useRef(snapshot);
  snapshotRef.current = snapshot;
  const tilePatchesRef = useRef(tilePatches);
  tilePatchesRef.current = tilePatches;
  const cityPatchesRef = useRef(cityPatches);
  cityPatchesRef.current = cityPatches;
  const squadStreaksRef = useRef(squadStreaks);
  squadStreaksRef.current = squadStreaks;
  const loungeRef = useRef(loungeSelection);
  loungeRef.current = loungeSelection;
  const castleExtraRef = useRef(castleExtraLevels);
  castleExtraRef.current = castleExtraLevels;
  const activeUpgradeRef = useRef(activeCastleUpgrade);
  activeUpgradeRef.current = activeCastleUpgrade;
  const professionTiersRef = useRef(professionTiers);
  professionTiersRef.current = professionTiers;
  const roleLastChangedRef = useRef(roleLastChangedAtMs);
  roleLastChangedRef.current = roleLastChangedAtMs;
  const expeditionUsageRef = useRef(expeditionUsage);
  expeditionUsageRef.current = expeditionUsage;
  const activeExpeditionRef = useRef(activeExpedition);
  activeExpeditionRef.current = activeExpedition;
  const eventLedgerRef = useRef(eventLedger);
  eventLedgerRef.current = eventLedger;
  const eventLedgerByDayRef = useRef(eventLedgerByDay);
  eventLedgerByDayRef.current = eventLedgerByDay;
  const claimedEventIdsRef = useRef(claimedEventIds);
  claimedEventIdsRef.current = claimedEventIds;
  const unlockedCosmeticsRef = useRef(unlockedCosmetics);
  unlockedCosmeticsRef.current = unlockedCosmetics;
  const incomingEnemyRef = useRef(incomingEnemyMarches);
  incomingEnemyRef.current = incomingEnemyMarches;
  const contributionRef = useRef(allianceContributionPoints);
  contributionRef.current = allianceContributionPoints;
  const stratagemLastUsedRef = useRef(stratagemLastUsedAtMs);
  stratagemLastUsedRef.current = stratagemLastUsedAtMs;
  const activeStratagemsRef = useRef(activeStratagems);
  activeStratagemsRef.current = activeStratagems;
  const aiDiplomacyRef = useRef(aiDiplomacyState);
  aiDiplomacyRef.current = aiDiplomacyState;
  const commandQueuesRef = useRef(commandQueues);
  commandQueuesRef.current = commandQueues;
  const commandQueueDraftsRef = useRef(commandQueueDrafts);
  commandQueueDraftsRef.current = commandQueueDrafts;
  const marchQueueMetaRef = useRef(marchQueueMeta);
  marchQueueMetaRef.current = marchQueueMeta;
  const capturingTilesRef = useRef(capturingTiles);
  capturingTilesRef.current = capturingTiles;
  const guestAutoRoadChainsRef = useRef<
    Record<
      string,
      {
        remainingSteps: Array<{ readonly q: number; readonly r: number }>;
        finalAutoReturn: boolean;
        finalTarget: { readonly q: number; readonly r: number };
        totalSteps: number;
        completedSteps: number;
        extraAllTiles?: ReadonlyArray<HexTileEntity>;
      }
    >
  >({});
  const lastAiFrontlineStepMsRef = useRef<number>(Date.now());

  const pushFloatingTexts = useCallback((items: ReadonlyArray<WorldFloatingTextEvent>) => {
    if (items.length === 0) return;
    const now = Date.now();
    setFloatingTexts((prev) => [
      ...prev.filter((ft) => ft.endMs > now).slice(-18),
      ...items,
    ]);
  }, []);

  // 1) 마운트 시 게스트 전용 localStorage에서 상태 복원 (새로고침해도 내성·직업·동맹·전투 진행 상태 100% 유지)
  useEffect(() => {
    if (!isGuestPreview) return;
    const saved = loadGuestPlayState(initialSnapshot.season.id);
    if (saved) {
      let merged = applyGuestPlayStateToSnapshot(initialSnapshot, saved);
      let restoredExtra = saved.castleExtraLevels ?? { academy: 1, market: 1 };
      let restoredUpgrade = saved.activeCastleUpgrade ?? null;
      // 새로고침 동안 이미 만료된 내성 증축은 자동 완료 반영!
      if (restoredUpgrade && restoredUpgrade.endsAtMs <= Date.now()) {
        const comp = guestCompleteCastleUpgrade({
          snapshot: merged,
          extraLevels: restoredExtra,
          upgrade: restoredUpgrade,
        });
        merged = comp.snapshot;
        restoredExtra = comp.extraLevels;
        restoredUpgrade = null;
      }
      setTilePatches(saved.tilePatches);
      setCityPatches(saved.cityPatches);
      setSquadStreaks(saved.squadStreaks);
      setCastleExtraLevels(restoredExtra);
      setActiveCastleUpgrade(restoredUpgrade);
      setProfessionTiers(saved.professionTiers ?? { ...DEFAULT_PROFESSION_TIERS });
      setRoleLastChangedAtMs(saved.roleLastChangedAtMs ?? null);
      setExpeditionUsage(
        saved.expeditionUsage ?? { day: 1, usedCount: 0, totalCompleted: 0, enemyReconUntilMs: 0 }
      );
      setActiveExpedition(saved.activeExpedition ?? null);
      setEventLedger(saved.eventLedger ?? { ...EMPTY_EVENT_LEDGER });
      setEventLedgerByDay(
        saved.eventLedgerByDay ?? {
          1: { ...(saved.eventLedger ?? EMPTY_EVENT_LEDGER) },
          2: { ...EMPTY_EVENT_LEDGER },
          3: { ...EMPTY_EVENT_LEDGER },
        }
      );
      setClaimedEventIds(saved.claimedEventIds ?? []);
      setUnlockedCosmetics(saved.unlockedCosmetics ?? []);
      setIncomingEnemyMarches(saved.incomingEnemyMarches ?? []);
      setAllianceContributionPoints(saved.allianceContributionPoints ?? 600);
      setStratagemLastUsedAtMs(saved.stratagemLastUsedAtMs ?? null);
      setActiveStratagems(saved.activeStratagems ?? []);
      setAiDiplomacyState(
        saved.aiDiplomacyState ?? { trustByFactionId: {}, pactByFactionId: {} }
      );
      setCommandQueues(saved.commandQueues ?? {});
      setCommandQueueDrafts(saved.commandQueueDrafts ?? {});
      setMarchQueueMeta(saved.marchQueueMeta ?? {});
      setCapturingTiles(saved.capturingTiles ?? {});
      setSpeedExplicitlySetByUser(saved.speedExplicitlySetByUser === true);
      setSnapshot(merged);
      onHydrateGuestExtras({
        loungeSelection: saved.loungeSelection,
        loopState: saved.loopState,
      });
    }
    setHydrated(true);
    // 초기 1회만 복원
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isGuestPreview, initialSnapshot.season.id]);

  // 2) 게스트 상태가 바뀔 때마다 즉시 브라우저 로컬 저장 (로그인 상태와 키 네임스페이스 완전 분리)
  useEffect(() => {
    if (!isGuestPreview || !hydrated || !snapshot.myPlayer) return;
    saveGuestPlayState({
      version: GUEST_PLAY_STORAGE_VERSION,
      seasonId: snapshot.season.id,
      savedAtIso: new Date().toISOString(),
      seasonAccumulatedGameSeconds: snapshot.season.accumulatedGameSeconds ?? 0,
      seasonSpeedChangedAtIso: snapshot.season.speedChangedAt ?? new Date().toISOString(),
      speedMultiplier: snapshot.season.speedMultiplier ?? 1,
      speedExplicitlySetByUser,
      myPlayer: snapshot.myPlayer,
      myGenerals: snapshot.myGenerals,
      mySquads: snapshot.mySquads,
      activeMarches: snapshot.activeMarches.filter((m) => m.playerId === snapshot.myPlayer?.id),
      myBattleReports: snapshot.myBattleReports,
      chatMessages: snapshot.chatMessages.slice(-40),
      alliances: snapshot.alliances,
      activeRallies: snapshot.activeRallies,
      tilePatches,
      cityPatches,
      squadStreaks,
      loungeSelection,
      loopState: loopPersistedState,
      castleExtraLevels,
      activeCastleUpgrade,
      professionTiers,
      roleLastChangedAtMs,
      expeditionUsage,
      activeExpedition,
      eventLedger,
      eventLedgerByDay,
      claimedEventIds,
      unlockedCosmetics,
      incomingEnemyMarches,
      allianceContributionPoints,
      stratagemLastUsedAtMs,
      activeStratagems,
      aiDiplomacyState,
      commandQueues,
      commandQueueDrafts,
      marchQueueMeta,
      capturingTiles,
    });
  }, [
    isGuestPreview,
    hydrated,
    snapshot,
    tilePatches,
    cityPatches,
    squadStreaks,
    loungeSelection,
    loopPersistedState,
    castleExtraLevels,
    activeCastleUpgrade,
    professionTiers,
    roleLastChangedAtMs,
    expeditionUsage,
    activeExpedition,
    eventLedger,
    eventLedgerByDay,
    claimedEventIds,
    unlockedCosmetics,
    incomingEnemyMarches,
    allianceContributionPoints,
    stratagemLastUsedAtMs,
    activeStratagems,
    aiDiplomacyState,
    commandQueues,
    commandQueueDrafts,
    marchQueueMeta,
    capturingTiles,
    speedExplicitlySetByUser,
  ]);

  // 3) 게스트 실시간 행군 도착 정산 + 내성 건물 업그레이드 자동 완료 틱 (공유 타이머 500ms)
  useEffect(() => {
    if (!isGuestPreview || !hydrated) return;
    return subscribeSharedClock((nowMs) => {
      const cur = snapshotRef.current;

      // B-8: 진행 중인 내성 업그레이드 만료 시 자동 완료 (모달 닫고 다른 결정 중에도 자동 완료!)
      const pendingUpgrade = activeUpgradeRef.current;
      if (pendingUpgrade && pendingUpgrade.endsAtMs <= nowMs) {
        const comp = guestCompleteCastleUpgrade({
          snapshot: cur,
          extraLevels: castleExtraRef.current,
          upgrade: pendingUpgrade,
        });
        setActiveCastleUpgrade(null);
        setCastleExtraLevels(comp.extraLevels);
        setSnapshot(comp.snapshot);
        soundEngine.playFanfare(false);
        showToast("ok", comp.message);
        return;
      }

      const myId = cur.myPlayer?.id;
      if (!myId) return;

      let workingSnapshot = cur;
      let workingTilePatches = tilePatchesRef.current;
      let workingCityPatches = cityPatchesRef.current;
      let workingSquadStreaks = squadStreaksRef.current;
      let workingCapturing = capturingTilesRef.current;
      let workingIncoming = incomingEnemyRef.current;
      let incomingMutated = false;
      let anyMutated = false;

      // ★ 실제 기본 체력 자동 회복 틱 (본성/막사 분당 +30, 야외 주둔 분당 +10 · 시즌/DEV 배속 연동)
      const elapsedStaminaSec = Math.max(0, (nowMs - lastStaminaTickMsRef.current) / 1000);
      if (elapsedStaminaSec >= 0.8) {
        lastStaminaTickMsRef.current = nowMs;
        const effectiveStaminaMult = Math.max(
          1,
          (workingSnapshot.season.speedMultiplier ?? 1) * devTestOptionsRef.current.staminaRecoveryMultiplier
        );
        const stamRes = guestTickStaminaRecovery({
          snapshot: workingSnapshot,
          elapsedSec: elapsedStaminaSec,
          carryByGeneralId: staminaCarryRef.current,
          staminaRecoveryMultiplier: effectiveStaminaMult,
          overrideHomeCoord: overrideHomeCoordRef.current,
        });
        staminaCarryRef.current = stamRes.carryByGeneralId;
        if (stamRes.changed) {
          workingSnapshot = stamRes.snapshot;
          anyMutated = true;
        }
      }

      // Cycle 3-1: 도착한 국경 침공군 실제 방어 판정(주둔 부대 · 거마책 · 막사 · 화살탑 vs 무방비 피탈!)
      if (workingIncoming.some((m) => m.status === "INCOMING" && m.arrivesAtMs <= nowMs)) {
        const invRes = guestResolveIncomingBorderInvasion({
          snapshot: workingSnapshot,
          tilePatches: workingTilePatches,
          incomingEnemyMarches: workingIncoming,
          nowMs,
        });
        if (invRes.changed) {
          anyMutated = true;
          incomingMutated = true;
          workingSnapshot = invRes.snapshot;
          workingTilePatches = invRes.tilePatches;
          workingIncoming = invRes.incomingEnemyMarches;
          if (invRes.defendedCount > 0) soundEngine.playFanfare(false);
          if (invRes.lostTileCount > 0) soundEngine.playSwordClash();
          if (invRes.floatingTexts.length > 0) pushFloatingTexts(invRes.floatingTexts);
          for (const n of invRes.notifications) showToast(n.type, n.text);
        }
      }

      // Cycle 3-1: 살아 움직이는 AI 세력 영토 확장 + 외곽 국경 침공 경보 틱 (1x 60초, 배속 연동 최소 10초)
      const aiIntervalMs = Math.max(
        10_000,
        Math.round(60_000 / Math.max(1, workingSnapshot.season.speedMultiplier ?? 1))
      );
      if (nowMs - lastAiFrontlineStepMsRef.current >= aiIntervalMs) {
        lastAiFrontlineStepMsRef.current = nowMs;
        const aiTick = guestTickAiFrontlineWar({
          snapshot: workingSnapshot,
          tilePatches: workingTilePatches,
          incomingEnemyMarches: workingIncoming,
          nowMs,
        });
        if (aiTick.changed) {
          anyMutated = true;
          workingSnapshot = aiTick.snapshot;
          workingTilePatches = aiTick.tilePatches;
          if (aiTick.incomingEnemyMarches.length !== workingIncoming.length) {
            incomingMutated = true;
            workingIncoming = aiTick.incomingEnemyMarches;
            soundEngine.playWarDrum();
          }
          if (aiTick.floatingTexts.length > 0) pushFloatingTexts(aiTick.floatingTexts);
          for (const n of aiTick.notifications) showToast(n.type, n.text);
        }
      }

      const hasMyMarch = workingSnapshot.activeMarches.some(
        (m) => m.playerId === myId && m.status === "MARCHING"
      );
      if (hasMyMarch) {
        const resolved = guestResolveArrivedMarches({
          snapshot: workingSnapshot,
          tilePatches: workingTilePatches,
          cityPatches: workingCityPatches,
          squadStreaks: workingSquadStreaks,
          capturingTiles: workingCapturing,
          marchQueueMeta: marchQueueMetaRef.current,
          loungeSelection: loungeRef.current,
          enableClashAndCapturePhases: true,
          overrideHomeCoord: overrideHomeCoordRef.current,
          instantCapture: devTestOptionsRef.current.instantCapture,
          nowMs,
        });
        if (resolved.changed) {
          anyMutated = true;
          workingTilePatches = resolved.tilePatches;
          workingCityPatches = resolved.cityPatches;
          workingSquadStreaks = resolved.squadStreaks;
          workingCapturing = resolved.capturingTiles;

          // 교전 모션 개시 시 칼 부딪힘 + 전고 사운드 및 토스트!
          if (resolved.battleStartedAlerts.length > 0) {
            soundEngine.playSwordClash();
            soundEngine.playWarDrum();
            for (const al of resolved.battleStartedAlerts) {
              showToast("ok", al.text);
            }
          }
          if (resolved.floatingTexts.length > 0) {
            pushFloatingTexts(resolved.floatingTexts);
          }

          // E-15 · E-18: 경유지 도착 직후 지령대열 다음 명령 자동 실행 (실패 시 대열 중단 + 전보 기록!)
          const advanced = guestAdvanceCommandQueues({
            snapshot: resolved.snapshot,
            arrivedSquadIds: resolved.arrivedSquadIds,
            resolvedMarchIds: resolved.resolvedMarchIds,
            commandQueues: commandQueuesRef.current,
            marchQueueMeta: marchQueueMetaRef.current,
            activeStratagems: activeStratagemsRef.current,
            nowMs,
          });
          workingSnapshot = advanced.snapshot;
          if (advanced.changed) {
            setCommandQueues(advanced.commandQueues);
            setMarchQueueMeta(advanced.marchQueueMeta);
          }
          for (const note of [...resolved.queueNotifications, ...advanced.messages]) {
            showToast(note.startsWith("⚠️") ? "err" : "ok", note);
          }
          if (resolved.events.length > 0) {
            // C-8: 실제 전투 행동만 시즌 이벤트 진행도에 자동 반영!
            let siegeAdd = 0;
            for (const ev of resolved.events) {
              if (ev.report.cityId) siegeAdd += 1;
              if (ev.outcome === "DEFEAT") {
                delete guestAutoRoadChainsRef.current[ev.squadId];
              }
            }
            if (siegeAdd > 0) {
              setEventLedger((prev) => ({
                ...prev,
                siegeBattlesFought: prev.siegeBattlesFought + siegeAdd,
              }));
              setEventLedgerByDay((prev) =>
                recordEventActionForDay(prev, currentDayRef.current, {
                  siegeBattlesFought: siegeAdd,
                })
              );
              setAllianceContributionPoints((prev) => prev + siegeAdd * 40);
            }
            setLastBattleEvent(resolved.events[resolved.events.length - 1] ?? null);
            onBattleResolvedEvents(resolved.events);
          }
        }
      }

      // ★ 전장 손맛 핵심 2-B: 진행 중인 3분 토지 점령 카운트다운 + 적 AI 난입 방해 전투 틱!
      if (Object.keys(workingCapturing).length > 0) {
        const prevCapturingBySquad = new Map<string, string>();
        for (const [tk, cap] of Object.entries(workingCapturing)) {
          prevCapturingBySquad.set(cap.squadId, tk);
        }
        const capTick = guestTickCapturingTiles({
          snapshot: workingSnapshot,
          tilePatches: workingTilePatches,
          squadStreaks: workingSquadStreaks,
          capturingTiles: workingCapturing,
          overrideHomeCoord: overrideHomeCoordRef.current,
          nowMs,
        });
        if (capTick.changed) {
          anyMutated = true;
          workingSnapshot = capTick.snapshot;
          workingTilePatches = capTick.tilePatches;
          workingSquadStreaks = capTick.squadStreaks;
          workingCapturing = capTick.capturingTiles;
          if (capTick.clashStarted) {
            soundEngine.playSwordClash();
            soundEngine.playWarDrum();
          }
          if (capTick.captureCompletedCount > 0) {
            soundEngine.playFanfare(false);
            setEventLedger((prev) => ({
              ...prev,
              tilesCaptured: prev.tilesCaptured + capTick.captureCompletedCount,
            }));
            setEventLedgerByDay((prev) =>
              recordEventActionForDay(prev, currentDayRef.current, {
                tilesCaptured: capTick.captureCompletedCount,
              })
            );
            setAllianceContributionPoints((prev) => prev + capTick.captureCompletedCount * 40);
          }
          if (capTick.floatingTexts.length > 0) {
            pushFloatingTexts(capTick.floatingTexts);
          }
          for (const n of capTick.notifications) {
            showToast(n.type, n.text);
          }
          if (capTick.captureCompletedCount > 0) {
            const stillCapturingSquadIds = new Set(
              Object.values(workingCapturing).map((c) => c.squadId)
            );
            let roadsConvertedCount = 0;
            for (const [sqId, completedKey] of prevCapturingBySquad.entries()) {
              if (stillCapturingSquadIds.has(sqId)) continue;
              const chain = guestAutoRoadChainsRef.current[sqId];
              if (!chain) continue;
              const sq = workingSnapshot.mySquads.find((s) => s.id === sqId);
              if (!sq || sq.status !== "GARRISONED") {
                delete guestAutoRoadChainsRef.current[sqId];
                continue;
              }
              chain.completedSteps += 1;
              const excludeKeys = new Set<string>(Object.keys(workingCapturing));
              excludeKeys.add(`${chain.finalTarget.q},${chain.finalTarget.r}`);
              const finalTargetTile =
                chain.extraAllTiles?.find(
                  (t) => t.q === chain.finalTarget.q && t.r === chain.finalTarget.r
                ) ??
                workingSnapshot.tiles.find(
                  (t) => t.q === chain.finalTarget.q && t.r === chain.finalTarget.r
                ) ??
                null;
              const conv = convertLowestLevelTileToRoad({
                snapshot: workingSnapshot,
                tilePatches: workingTilePatches,
                excludeKeys,
                preferredKey: completedKey,
                overrideHomeCoord: overrideHomeCoordRef.current,
                onlyWhenCapFullOrLowerThanLevel: finalTargetTile?.resourceLevel ?? 0,
              });
              if (conv.converted) {
                workingSnapshot = conv.snapshot;
                workingTilePatches = conv.tilePatches;
                roadsConvertedCount += 1;
                showToast("ok", conv.message);
              }
              if (chain.remainingSteps.length > 0) {
                const nextStep = chain.remainingSteps[0]!;
                const isLastStep = chain.remainingSteps.length === 1;
                const fallbackTile =
                  chain.extraAllTiles?.find((t) => t.q === nextStep.q && t.r === nextStep.r) ?? null;
                const nextRes = guestDispatchMarch(workingSnapshot, {
                  squadId: sqId,
                  targetQ: nextStep.q,
                  targetR: nextStep.r,
                  autoReturn: isLastStep ? chain.finalAutoReturn : false,
                  enforceAdjacencyRule: true,
                  allowAutoSteppingRoad: false,
                  capturingTiles: workingCapturing,
                  tilePatches: workingTilePatches,
                  loungeSelection: loungeRef.current,
                  castleExtraLevels: castleExtraRef.current,
                  professionTiers: professionTiersRef.current,
                  activeStratagems: activeStratagemsRef.current,
                  overrideHomeCoord: overrideHomeCoordRef.current,
                  routeLabel: `자동도로 ${chain.completedSteps + 1}/${chain.totalSteps} → (${chain.finalTarget.q},${chain.finalTarget.r})`,
                  fallbackTile,
                  extraAllTiles: chain.extraAllTiles,
                  ignoreStaminaCost: devTestOptionsRef.current.infiniteStamina,
                  marchSpeedMultiplierOverride: devTestOptionsRef.current.marchSpeedMultiplier,
                  nowMs,
                });
                if (nextRes.ok) {
                  workingSnapshot = nextRes.snapshot;
                  chain.remainingSteps = chain.remainingSteps.slice(1);
                  if (chain.remainingSteps.length === 0) {
                    delete guestAutoRoadChainsRef.current[sqId];
                  }
                  soundEngine.playWarDrum();
                  showToast(
                    "ok",
                    `🛣️ 자동 도로 연결 ${chain.completedSteps + 1}/${chain.totalSteps}: (${nextStep.q}, ${nextStep.r}) 출진! (도착 ${nextRes.durationSec}초)`
                  );
                } else {
                  delete guestAutoRoadChainsRef.current[sqId];
                  showToast(
                    "err",
                    `🛣️ 자동 도로 연결 중단 (${nextStep.q}, ${nextStep.r}): ${nextRes.error}`
                  );
                }
              } else {
                delete guestAutoRoadChainsRef.current[sqId];
              }
            }
            if (roadsConvertedCount > 0) {
              setEventLedger((prev) => ({
                ...prev,
                roadsBuilt: prev.roadsBuilt + roadsConvertedCount,
              }));
              setEventLedgerByDay((prev) =>
                recordEventActionForDay(prev, currentDayRef.current, {
                  roadsBuilt: roadsConvertedCount,
                })
              );
            }
          }
        }
      }

      if (workingSnapshot.activeRallies.length > 0) {
        const rallyTick = guestResolveDueRallies({
          snapshot: workingSnapshot,
          cityPatches: workingCityPatches,
          loungeSelection: loungeRef.current,
          nowMs,
        });
        if (rallyTick.changed) {
          anyMutated = true;
          workingSnapshot = rallyTick.snapshot;
          workingCityPatches = rallyTick.cityPatches;
          if (rallyTick.resolvedCount > 0) {
            soundEngine.playFanfare(false);
            setAllianceContributionPoints((prev) => prev + rallyTick.resolvedCount * 100);
          }
          if (rallyTick.floatingTexts.length > 0) {
            pushFloatingTexts(rallyTick.floatingTexts);
          }
          for (const n of rallyTick.notifications) {
            showToast(n.type, n.text);
          }
        }
      }

      if (anyMutated) {
        setSnapshot(workingSnapshot);
        setTilePatches(workingTilePatches);
        setCityPatches(workingCityPatches);
        setSquadStreaks(workingSquadStreaks);
        setCapturingTiles(workingCapturing);
      }
      if (incomingMutated) {
        setIncomingEnemyMarches(workingIncoming);
      }
    }, 500);
  }, [isGuestPreview, hydrated, setSnapshot, onBattleResolvedEvents, showToast, pushFloatingTexts]);

  // 4) A-3 · C-10: 게스트 기록 초기화 (라운지부터 재시작)
  const resetGuestData = useCallback(() => {
    if (!isGuestPreview) return;
    clearGuestPlayStorage();
    setTilePatches({});
    setCityPatches({});
    setSquadStreaks({});
    setCastleExtraLevels({ academy: 1, market: 1 });
    setActiveCastleUpgrade(null);
    setProfessionTiers({ ...DEFAULT_PROFESSION_TIERS });
    setRoleLastChangedAtMs(null);
    setExpeditionUsage({ day: 1, usedCount: 0, totalCompleted: 0, enemyReconUntilMs: 0 });
    setActiveExpedition(null);
    setEventLedger({ ...EMPTY_EVENT_LEDGER });
    setEventLedgerByDay({
      1: { ...EMPTY_EVENT_LEDGER_BY_DAY[1] },
      2: { ...EMPTY_EVENT_LEDGER_BY_DAY[2] },
      3: { ...EMPTY_EVENT_LEDGER_BY_DAY[3] },
    });
    setClaimedEventIds([]);
    setUnlockedCosmetics([]);
    setIncomingEnemyMarches([]);
    setAllianceContributionPoints(600);
    setStratagemLastUsedAtMs(null);
    setActiveStratagems([]);
    setAiDiplomacyState({ trustByFactionId: {}, pactByFactionId: {} });
    setCommandQueues({});
    setCommandQueueDrafts({});
    setMarchQueueMeta({});
    setSpeedExplicitlySetByUser(false);
    setLastBattleEvent(null);
    setSnapshot(initialSnapshot);
    onResetExtras();
    soundEngine.playClick();
    showToast("ok", "↺ 게스트 기록이 초기화되었습니다. 라운지 선택부터 다시 시작하세요!");
  }, [isGuestPreview, initialSnapshot, setSnapshot, onResetExtras, showToast]);

  const applyStartPreset = useCallback(
    (
      presetId: GuestStartPresetId,
      opts?: {
        readonly loungeSelection?: SeasonLoungeSelection;
        readonly starterChoice?: StarterGeneralChoice;
        readonly silent?: boolean;
      }
    ) => {
      if (!isGuestPreview) return;
      clearGuestPlayStorage();
      const presetState = createGuestPlayStateFromPreset(initialSnapshot, presetId, Date.now());
      let nextSnap = applyGuestPlayStateToSnapshot(initialSnapshot, presetState);
      if (opts?.loungeSelection && opts?.starterChoice) {
        const applied = guestApplyLoungeSelection({
          snapshot: nextSnap,
          selection: opts.loungeSelection,
          starterChoice: opts.starterChoice,
        });
        nextSnap = applied.snapshot;
      }
      setTilePatches(presetState.tilePatches);
      setCityPatches(presetState.cityPatches);
      setSquadStreaks({});
      setCastleExtraLevels(presetState.castleExtraLevels ?? { academy: 1, market: 1 });
      setActiveCastleUpgrade(null);
      setProfessionTiers({ ...DEFAULT_PROFESSION_TIERS });
      setRoleLastChangedAtMs(null);
      setExpeditionUsage({
        day: presetId === "DAY3_FINAL_SIEGE" ? 3 : presetId === "DAY2_SIEGE_PREP" ? 2 : 1,
        usedCount: 0,
        totalCompleted: 0,
        enemyReconUntilMs: 0,
      });
      setActiveExpedition(null);
      setEventLedger({ ...EMPTY_EVENT_LEDGER });
      setEventLedgerByDay({
        1: { ...EMPTY_EVENT_LEDGER_BY_DAY[1] },
        2: { ...EMPTY_EVENT_LEDGER_BY_DAY[2] },
        3: { ...EMPTY_EVENT_LEDGER_BY_DAY[3] },
      });
      setClaimedEventIds([]);
      setUnlockedCosmetics([]);
      setIncomingEnemyMarches([]);
      setAllianceContributionPoints(presetState.allianceContributionPoints ?? 600);
      setStratagemLastUsedAtMs(null);
      setActiveStratagems([]);
      setAiDiplomacyState({ trustByFactionId: {}, pactByFactionId: {} });
      setCommandQueues({});
      setCommandQueueDrafts({});
      setMarchQueueMeta({});
      setCapturingTiles({});
      setFloatingTexts([]);
      setSpeedExplicitlySetByUser(false);
      setLastBattleEvent(null);
      setSnapshot(nextSnap);
      if (presetState.loopState) {
        onHydrateGuestExtras({
          loungeSelection: presetState.loungeSelection ?? null,
          loopState: presetState.loopState,
        });
      } else {
        onResetExtras();
      }
      if (!opts?.silent) {
        const spec = GUEST_START_PRESETS.find((p) => p.id === presetId);
        soundEngine.playFanfare(false);
        showToast("ok", `🎯 [${spec?.title ?? presetId}] 시작 지점으로 세팅했습니다!`);
      }
    },
    [
      isGuestPreview,
      initialSnapshot,
      setSnapshot,
      onResetExtras,
      onHydrateGuestExtras,
      showToast,
    ]
  );

  const applyLoungeSelection = useCallback(
    (
      selection: SeasonLoungeSelection,
      starterChoice: StarterGeneralChoice,
      presetId?: GuestStartPresetId
    ) => {
      if (!isGuestPreview) return;
      if (presetId && presetId !== "DAY1_START") {
        applyStartPreset(presetId, { loungeSelection: selection, starterChoice, silent: false });
        return;
      }
      const res = guestApplyLoungeSelection({
        snapshot: snapshotRef.current,
        selection,
        starterChoice,
      });
      setSnapshot(res.snapshot);
    },
    [isGuestPreview, setSnapshot, applyStartPreset]
  );

  const syncLoopResourceDelta = useCallback(
    (delta: Partial<{ food: number; wood: number; iron: number; stone: number; gold: number }>) => {
      if (!isGuestPreview) return;
      setSnapshot((prev) => guestApplyResourceDelta(prev, delta));
    },
    [isGuestPreview, setSnapshot]
  );

  const syncLoopRoadBuild = useCallback(
    (roadTileCount: number) => {
      if (!isGuestPreview || roadTileCount <= 0) return;
      const res = guestMarkRoadTilesNearHome(
        snapshotRef.current,
        tilePatchesRef.current,
        roadTileCount
      );
      setSnapshot(res.snapshot);
      setTilePatches(res.tilePatches);
      setEventLedger((prev) => ({ ...prev, roadsBuilt: prev.roadsBuilt + roadTileCount }));
      setEventLedgerByDay((prev) =>
        recordEventActionForDay(prev, currentDayRef.current, { roadsBuilt: roadTileCount })
      );
      setAllianceContributionPoints((prev) => prev + roadTileCount * 20);
    },
    [isGuestPreview, setSnapshot]
  );

  const recordConvoyEscort = useCallback(() => {
    if (!isGuestPreview) return;
    setEventLedger((prev) => ({ ...prev, convoysEscorted: prev.convoysEscorted + 1 }));
    setEventLedgerByDay((prev) =>
      recordEventActionForDay(prev, currentDayRef.current, { convoysEscorted: 1 })
    );
    setAllianceContributionPoints((prev) => prev + 60);
  }, [isGuestPreview]);

  // 직접 플레이 액션 핸들러 모음
  const handleSaveSquad = useCallback(
    (params: {
      squadId: string;
      troopType: TroopType;
      formation: FormationType;
      commanderPgId: string | null;
      vice1PgId: string | null;
      vice2PgId: string | null;
      assignTroops: number;
    }) => {
      const res = guestConfigureSquad(snapshotRef.current, params);
      if (res.ok) {
        setSnapshot(res.snapshot);
        soundEngine.playClick();
        showToast("ok", res.message);
      } else {
        showToast("err", res.error);
      }
    },
    [setSnapshot, showToast]
  );

  const handleDispatchMarch = useCallback(
    (
      squadId: string,
      q: number,
      r: number,
      autoReturn?: boolean,
      onSuccess?: () => void,
      onRoadOverride?: boolean,
      routeMeta?: { readonly distanceTiles: number; readonly routeLabel: string; readonly requiredStamina: number },
      worldContext?: {
        readonly fallbackTile?: HexTileEntity | null;
        readonly extraAllTiles?: ReadonlyArray<HexTileEntity>;
      },
      autoRefillOnDispatch = true
    ) => {
      // E-14: 다른 단독 명령을 내리면 해당 부대의 기존 지령대열 및 자동 도로 체인 자동 중단!
      const hadRunningQueue = Boolean(commandQueuesRef.current[squadId]);
      delete guestAutoRoadChainsRef.current[squadId];

      // 천하결전식 출진 시 자동 만충: 본성·막사 대기 부대가 만충 미만이면 출진 직전 자동 보충(예비병→치료→즉시징병)
      let workingSnapshot = snapshotRef.current;
      let autoRefilledCount = 0;
      if (autoRefillOnDispatch) {
        const refillRes = guestSmartRefillSquad(workingSnapshot, squadId);
        if (refillRes.ok && refillRes.preview.totalAdded > 0) {
          workingSnapshot = refillRes.snapshot;
          autoRefilledCount = refillRes.preview.totalAdded;
        }
      }

      const roadPlan = planSequentialAutoRoadSteps({
        snapshot: workingSnapshot,
        targetQ: q,
        targetR: r,
        extraAllTiles: worldContext?.extraAllTiles,
        capturingTiles: capturingTilesRef.current,
        overrideHomeCoord: overrideHomeCoordRef.current,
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
      const firstFallbackTile = isMultiStep
        ? worldContext?.extraAllTiles?.find((t) => t.q === firstStep.q && t.r === firstStep.r) ?? null
        : worldContext?.fallbackTile ?? null;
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
        capturingTiles: capturingTilesRef.current,
        tilePatches: tilePatchesRef.current,
        loungeSelection: loungeRef.current,
        castleExtraLevels: castleExtraRef.current,
        professionTiers: professionTiersRef.current,
        activeStratagems: activeStratagemsRef.current,
        overrideHomeCoord: overrideHomeCoordRef.current,
        fallbackTile: firstFallbackTile,
        extraAllTiles: worldContext?.extraAllTiles,
        ignoreStaminaCost: devTestOptionsRef.current.infiniteStamina,
        marchSpeedMultiplierOverride: devTestOptionsRef.current.marchSpeedMultiplier,
      });
      if (res.ok) {
        if (hadRunningQueue) {
          setCommandQueues((prev) => {
            const next = { ...prev };
            delete next[squadId];
            return next;
          });
        }
        if (isMultiStep) {
          guestAutoRoadChainsRef.current[squadId] = {
            remainingSteps: roadPlan.steps.slice(1),
            finalAutoReturn: Boolean(autoReturn),
            finalTarget: { q, r },
            totalSteps: roadPlan.steps.length,
            completedSteps: 0,
            extraAllTiles: worldContext?.extraAllTiles,
          };
        }
        if (res.steppingRoadPatches && (res.steppingRoadCount ?? 0) > 0) {
          setTilePatches((prev) => ({ ...prev, ...res.steppingRoadPatches }));
        }
        setSnapshot(res.snapshot);
        soundEngine.playWarDrum();
        onSuccess?.();
        const refillTag = autoRefilledCount > 0 ? `⚡ 자동 만충 +${autoRefilledCount.toLocaleString()}명 · ` : "";
        if (isMultiStep) {
          showToast(
            "ok",
            `${refillTag}🛣️ (${q}, ${r}) 자동 도로 개척 개시! 총 ${roadPlan.steps.length}칸 중 1/${roadPlan.steps.length} (${firstStep.q}, ${firstStep.r}) 출진 · 도착 ${res.durationSec}초 (점령 후 저레벨 토지부터 도로 자동 전환${hadRunningQueue ? " · 기존 지령대열 중단" : ""})`
          );
        } else {
          showToast(
            "ok",
            `${refillTag}⚔️ (${q}, ${r}) 출진 개시! 도착까지 ${res.durationSec}초 (체력 -${res.staminaSpent}${hadRunningQueue ? " · 기존 지령대열 중단" : ""})`
          );
        }
      } else {
        showToast("err", res.error);
      }
    },
    [setSnapshot, showToast]
  );

  const handleRecallSquad = useCallback(
    (squadId: string) => {
      const hadRunningQueue = Boolean(commandQueuesRef.current[squadId]);
      delete guestAutoRoadChainsRef.current[squadId];
      const res = guestRecallSquad(snapshotRef.current, squadId, Date.now(), overrideHomeCoordRef.current);
      if (res.ok) {
        if (hadRunningQueue) {
          setCommandQueues((prev) => {
            const next = { ...prev };
            delete next[squadId];
            return next;
          });
        }
        setSnapshot(res.snapshot);
        soundEngine.playClick();
        showToast("ok", hadRunningQueue ? `${res.message} (기존 지령대열 중단)` : res.message);
      } else {
        showToast("err", res.error);
      }
    },
    [setSnapshot, showToast]
  );

  const handleRecallAllSquads = useCallback(
    (squadIds: ReadonlyArray<string>) => {
      const uniqueIds = Array.from(new Set(squadIds.filter(Boolean)));
      if (uniqueIds.length === 0) return;
      let workingSnapshot = snapshotRef.current;
      const recalledIds: string[] = [];
      let lastError: string | null = null;
      const nowMs = Date.now();
      for (const squadId of uniqueIds) {
        delete guestAutoRoadChainsRef.current[squadId];
        const res = guestRecallSquad(workingSnapshot, squadId, nowMs, overrideHomeCoordRef.current);
        if (res.ok) {
          workingSnapshot = res.snapshot;
          recalledIds.push(squadId);
        } else {
          lastError = res.error;
        }
      }
      if (recalledIds.length > 0) {
        const recalledSet = new Set(recalledIds);
        setCommandQueues((prev) => {
          let changed = false;
          const next = { ...prev };
          for (const id of recalledSet) {
            if (next[id]) {
              delete next[id];
              changed = true;
            }
          }
          return changed ? next : prev;
        });
        snapshotRef.current = workingSnapshot;
        setSnapshot(workingSnapshot);
        soundEngine.playClick();
        showToast("ok", `출진 중인 ${recalledIds.length}개 부대가 2배속으로 본성으로 일괄 귀환합니다!`);
      } else if (lastError) {
        showToast("err", lastError);
      }
    },
    [setSnapshot, showToast]
  );

  const handleTileAction = useCallback(
    (params: {
      q: number;
      r: number;
      action: "SWEEP" | "TUNTIAN" | "BUILD_FORT" | "BUILD_WATCHTOWER" | "BUILD_BARRICADE";
      squadId?: string | null;
    }) => {
      const res = guestTileAction(snapshotRef.current, tilePatchesRef.current, {
        ...params,
        loungeSelection: loungeRef.current,
      });
      if (res.ok) {
        setSnapshot(res.snapshot);
        setTilePatches(res.tilePatches);
        if (params.action === "BUILD_FORT") {
          setEventLedger((prev) => ({ ...prev, fortsBuilt: prev.fortsBuilt + 1 }));
          setEventLedgerByDay((prev) =>
            recordEventActionForDay(prev, currentDayRef.current, { fortsBuilt: 1 })
          );
          setAllianceContributionPoints((prev) => prev + 40);
        }
        if (params.action === "SWEEP") soundEngine.playSwordClash();
        else soundEngine.playFanfare(false);
        showToast("ok", res.summary);
      } else {
        showToast("err", res.error);
      }
    },
    [setSnapshot, showToast]
  );

  const handleAbandonTile = useCallback(
    (q: number, r: number, onSuccess?: () => void) => {
      const res = guestAbandonTile(snapshotRef.current, tilePatchesRef.current, q, r, {
        overrideHomeCoord: overrideHomeCoordRef.current,
      });
      if (res.ok) {
        setSnapshot(res.snapshot);
        setTilePatches(res.tilePatches);
        onSuccess?.();
        showToast("ok", `(${q}, ${r}) 영토를 포기했습니다.`);
      } else {
        showToast("err", res.error);
      }
    },
    [setSnapshot, showToast]
  );

  const handleConvertTileToRoad = useCallback(
    (q: number, r: number, onSuccess?: () => void) => {
      const res = guestConvertTileToRoad(snapshotRef.current, tilePatchesRef.current, q, r, {
        overrideHomeCoord: overrideHomeCoordRef.current,
      });
      if (res.ok) {
        setSnapshot(res.snapshot);
        setTilePatches(res.tilePatches);
        soundEngine.playClick();
        onSuccess?.();
        showToast("ok", res.message);
      } else {
        showToast("err", res.error);
      }
    },
    [setSnapshot, showToast]
  );

  const handleCancelTileRoad = useCallback(
    (q: number, r: number, onSuccess?: () => void) => {
      const res = guestCancelTileRoad(snapshotRef.current, tilePatchesRef.current, q, r);
      if (res.ok) {
        setSnapshot(res.snapshot);
        setTilePatches(res.tilePatches);
        soundEngine.playClick();
        onSuccess?.();
        showToast("ok", res.message);
      } else {
        showToast("err", res.error);
      }
    },
    [setSnapshot, showToast]
  );

  const handleRecruitTroops = useCallback(
    (amount: number) => {
      const res = guestRecruitTroops(snapshotRef.current, amount);
      if (res.ok) {
        setSnapshot(res.snapshot);
        soundEngine.playWarDrum();
        showToast("ok", res.message);
      } else {
        showToast("err", res.error);
      }
    },
    [setSnapshot, showToast]
  );

  const handleHealWounded = useCallback(
    (amount: number) => {
      const res = guestHealWounded(snapshotRef.current, amount);
      if (res.ok) {
        setSnapshot(res.snapshot);
        soundEngine.playHealChime();
        showToast("ok", res.message);
      } else {
        showToast("err", res.error);
      }
    },
    [setSnapshot, showToast]
  );

  const handleUpgradeBuilding = useCallback(
    (buildingKey: BuildingKey) => {
      const res = guestUpgradeBuilding(snapshotRef.current, buildingKey);
      if (res.ok) {
        setSnapshot(res.snapshot);
        soundEngine.playFanfare(false);
        showToast("ok", res.message);
      } else {
        showToast("err", res.error);
      }
    },
    [setSnapshot, showToast]
  );

  const handleMarketTrade = useCallback(
    (params: {
      sellType: "FOOD" | "WOOD" | "IRON" | "STONE";
      buyType: "FOOD" | "WOOD" | "IRON" | "STONE";
      sellAmount: number;
    }) => {
      const res = guestMarketTrade(snapshotRef.current, {
        ...params,
        castleExtraLevels: castleExtraRef.current,
      });
      if (res.ok) {
        setSnapshot(res.snapshot);
        showToast("ok", res.message);
      } else {
        showToast("err", res.error);
      }
    },
    [setSnapshot, showToast]
  );

  const handleUpgradeGeneral = useCallback(
    (params: {
      pgId: string;
      tactic1: string | null;
      tactic2: string | null;
      addMight: number;
      addIntellect: number;
      addLeadership: number;
      addSpeed: number;
    }) => {
      const res = guestUpgradeGeneral(snapshotRef.current, params);
      setSnapshot(res.snapshot);
      soundEngine.playClick();
      showToast("ok", "장수 전법 장착 및 능력치 배분이 로컬에 저장되었습니다.");
    },
    [setSnapshot, showToast]
  );

  const handleSetPolicy = useCallback(
    (policyCode: PolicyCode) => {
      setSnapshot(guestSetPolicy(snapshotRef.current, policyCode));
      soundEngine.playClick();
      showToast("ok", "군주 치세 정책이 변경되었습니다.");
    },
    [setSnapshot, showToast]
  );

  const handleCollectTax = useCallback(() => {
    setSnapshot((prev) =>
      guestSimplePlayerMutation(prev, (p) => ({
        ...p,
        dailyTaxCount: Math.min(3, (p.dailyTaxCount ?? 0) + 1),
        resources: { ...p.resources, gold: p.resources.gold + 600 },
      }))
    );
    soundEngine.playFanfare(false);
    showToast("ok", "징세 완료! 금화 +600 (이 기기 로컬 저장)");
  }, [setSnapshot, showToast]);

  const handleQuickChangeSquadTroop = useCallback(
    (squadId: string, troopType: TroopType) => {
      const res = guestQuickChangeSquadTroop(snapshotRef.current, squadId, troopType);
      if (res.ok) {
        setSnapshot(res.snapshot);
        soundEngine.playClick();
        showToast("ok", res.message);
      } else {
        showToast("err", res.error);
      }
    },
    [setSnapshot, showToast]
  );

  const handleQuickRefillSquad = useCallback(
    (squadId: string) => {
      const res = guestSmartRefillSquad(snapshotRef.current, squadId);
      if (res.ok) {
        setSnapshot(res.snapshot);
        soundEngine.playConscriptDone();
        showToast("ok", res.message);
      } else {
        showToast("err", res.error);
      }
    },
    [setSnapshot, showToast]
  );

  const handleRefillAllSquads = useCallback(() => {
    const res = guestRefillAllIdleSquads(snapshotRef.current);
    if (res.ok) {
      setSnapshot(res.snapshot);
      soundEngine.playConscriptDone();
      showToast("ok", res.message);
    } else {
      showToast("err", res.error);
    }
  }, [setSnapshot, showToast]);

  const handleDevRestoreAllStamina = useCallback(() => {
    const res = guestInstantRestoreAllStamina(snapshotRef.current);
    staminaCarryRef.current = {};
    setSnapshot(res.snapshot);
    soundEngine.playConscriptDone();
    showToast("ok", res.message);
  }, [setSnapshot, showToast]);

  const handleDevGrantResources = useCallback(
    (amount = 50000, reserveTroopsAdd = 5000) => {
      const res = guestGrantDevResources(snapshotRef.current, amount, reserveTroopsAdd);
      if (res.ok) {
        setSnapshot(res.snapshot);
        soundEngine.playFanfare(false);
        showToast("ok", res.message);
      } else {
        showToast("err", res.error);
      }
    },
    [setSnapshot, showToast]
  );

  const handleClaimMilestoneReward = useCallback(
    (reward: {
      readonly title: string;
      readonly food?: number;
      readonly wood?: number;
      readonly iron?: number;
      readonly stone?: number;
      readonly gold?: number;
      readonly reserveTroops?: number;
      readonly tacticPoints?: number;
    }) => {
      setSnapshot((prev) =>
        guestSimplePlayerMutation(prev, (p) => ({
          ...p,
          reserveTroops: Math.min(p.maxReserveTroops, p.reserveTroops + (reward.reserveTroops ?? 0)),
          tacticPoints: p.tacticPoints + (reward.tacticPoints ?? 0),
          resources: {
            food: Math.min(p.storageCap, p.resources.food + (reward.food ?? 0)),
            wood: Math.min(p.storageCap, p.resources.wood + (reward.wood ?? 0)),
            iron: Math.min(p.storageCap, p.resources.iron + (reward.iron ?? 0)),
            stone: Math.min(p.storageCap, p.resources.stone + (reward.stone ?? 0)),
            gold: p.resources.gold + (reward.gold ?? 0),
          },
        }))
      );
      soundEngine.playFanfare(false);
      showToast("ok", `🏆 [${reward.title}] 마일스톤 보상 수령 완료!`);
    },
    [setSnapshot, showToast]
  );

  const handleScoutTile = useCallback(
    (q: number, r: number) => {
      const cur = snapshotRef.current;
      const tile = cur.tiles.find((t) => t.q === q && t.r === r);
      const player = cur.myPlayer;
      if (!tile || !player) return;
      if (player.resources.food < 50) {
        showToast("err", "척후 정찰 식량이 부족합니다 (필요: 식량 50).");
        return;
      }
      const info = generateDeterministicGarrisonInfo({
        seasonId: cur.season.id,
        tile,
      });
      const nowMs = Date.now();
      setSnapshot((prev) =>
        guestSimplePlayerMutation(prev, (p) => ({
          ...p,
          resources: {
            ...p.resources,
            food: Math.max(0, p.resources.food - 50),
          },
          scoutedTiles: {
            ...(p.scoutedTiles ?? {}),
            [`${q},${r}`]: {
              ...info,
              scoutedAt: new Date(nowMs).toISOString(),
            },
          },
        }))
      );
      pushFloatingTexts([
        {
          id: `ft-scout-${q}-${r}-${nowMs}`,
          q,
          r,
          text: `🦅 정찰: ${TROOP_LABELS[info.troopType]} (추천 ${TROOP_LABELS[info.counterTroop]})`,
          color: "#38BDF8",
          startMs: nowMs,
          endMs: nowMs + 2400,
        },
      ]);
      soundEngine.playClick();
      showToast(
        "ok",
        `🦅 척후 정찰 완료(식량 -50)! [${info.defenderName}] ${TROOP_LABELS[info.troopType]} 확인 → 추천 상성: ${TROOP_LABELS[info.counterTroop]} (+14% 기습)`
      );
    },
    [setSnapshot, showToast, pushFloatingTexts]
  );

  const handleToggleBookmark = useCallback(
    (
      current: ReadonlyArray<MapBookmark>,
      target: { q: number; r: number; label: string; kind: BookmarkKind }
    ) => {
      const exists = current.find((b) => b.q === target.q && b.r === target.r);
      const next = exists
        ? current.filter((b) => b.id !== exists.id)
        : [
            ...current.slice(0, 11),
            {
              id: `${target.q}_${target.r}_${Date.now()}`,
              q: target.q,
              r: target.r,
              label: target.label.slice(0, 22),
              kind: target.kind,
            },
          ];
      setSnapshot((prev) => guestSaveBookmarks(prev, next));
      soundEngine.playClick();
      showToast(
        "ok",
        exists
          ? `(${target.q}, ${target.r}) 북마크를 삭제했습니다.`
          : `(${target.q}, ${target.r}) 전략 좌표 북마크 저장!`
      );
    },
    [setSnapshot, showToast]
  );

  const handleFieldSupply = useCallback(
    (squadId: string) => {
      const res = guestFieldSupply(snapshotRef.current, squadId);
      if (res.ok) {
        setSnapshot(res.snapshot);
        soundEngine.playHealChime();
        showToast("ok", res.message);
      } else {
        showToast("err", res.error);
      }
    },
    [setSnapshot, showToast]
  );

  const handleEmergencyDraft = useCallback(() => {
    setSnapshot((prev) =>
      guestSimplePlayerMutation(prev, (p) => ({
        ...p,
        reserveTroops: Math.min(p.maxReserveTroops, p.reserveTroops + 400),
      }))
    );
    soundEngine.playWarDrum();
    showToast("ok", "긴급 동원 완료! 예비병 +400명 보충되었습니다.");
  }, [setSnapshot, showToast]);

  const handleAbortTileCapture = useCallback(
    (tileKey: string) => {
      const abortedCap = capturingTilesRef.current[tileKey];
      if (abortedCap) {
        delete guestAutoRoadChainsRef.current[abortedCap.squadId];
      }
      const res = guestAbortTileCapture({
        snapshot: snapshotRef.current,
        capturingTiles: capturingTilesRef.current,
        tileKey,
        overrideHomeCoord: overrideHomeCoordRef.current,
      });
      if (!res.ok) {
        showToast("err", res.message);
        return;
      }
      setSnapshot(res.snapshot);
      setCapturingTiles(res.capturingTiles);
      soundEngine.playClick();
      showToast("ok", res.message);
    },
    [setSnapshot, showToast]
  );

  const handleChangeSpeed = useCallback(
    (spd: 1 | 3 | 5 | 10 | 30) => {
      const nowMs = Date.now();
      setSpeedExplicitlySetByUser(true);
      const prevSpeed = Math.max(1, snapshotRef.current.season.speedMultiplier ?? 1);
      const rescaled = guestRescaleTimersForSpeedChange({
        activeMarches: snapshotRef.current.activeMarches,
        capturingTiles: capturingTilesRef.current,
        incomingEnemyMarches: incomingEnemyRef.current,
        prevSpeed,
        nextSpeed: spd,
        nowMs,
      });
      setCapturingTiles(rescaled.capturingTiles);
      setIncomingEnemyMarches(rescaled.incomingEnemyMarches);
      setSnapshot((prev) => {
        // 19차 #13 + 22차 #9 + 전장 손맛 #4: 배속 변경 시 자원·시즌 시계뿐 아니라 진행 중인 행군·교전·점령·난입 타이머까지 즉시 비례 가속!
        const curPrevSpeed = Math.max(1, prev.season.speedMultiplier ?? 1);
        const syncedPlayer = prev.myPlayer
          ? syncGuestPlayerResources(prev.myPlayer, nowMs, curPrevSpeed)
          : prev.myPlayer;
        const prevChangedMs = prev.season.speedChangedAt
          ? Date.parse(prev.season.speedChangedAt)
          : nowMs;
        const deltaGameSec = Math.max(0, (nowMs - prevChangedMs) / 1000) * curPrevSpeed;
        const nextAccumulatedGameSeconds = Math.floor(
          (prev.season.accumulatedGameSeconds ?? 0) + deltaGameSec
        );
        return {
          ...prev,
          activeMarches: rescaled.activeMarches,
          myPlayer: syncedPlayer,
          players: syncedPlayer
            ? [...prev.players.filter((p) => p.id !== syncedPlayer.id), syncedPlayer]
            : prev.players,
          season: {
            ...prev.season,
            speedMultiplier: spd,
            accumulatedGameSeconds: nextAccumulatedGameSeconds,
            speedChangedAt: new Date(nowMs).toISOString(),
          },
        };
      });
      soundEngine.playClick();
      showToast(
        "ok",
        `⚡ 체험 배속 ${spd}x 적용 — 진행 중인 행군·교전·점령·생산 속도가 즉시 ${spd}배 반영됩니다.`
      );
    },
    [setSnapshot, showToast]
  );

  const handleSendChat = useCallback(
    (channel: "WORLD" | "ALLIANCE", message: string) => {
      const trimmed = message.trim();
      if (!trimmed) return;
      const p = snapshotRef.current.myPlayer;
      setSnapshot((prev) => ({
        ...prev,
        chatMessages: [
          ...prev.chatMessages,
          {
            id: `guest-chat-${Date.now()}`,
            seasonId: prev.season.id,
            channel,
            allianceId: p?.allianceId ?? null,
            senderPlayerId: p?.id ?? null,
            senderNickname: p?.nickname ?? "게스트 군주",
            senderTag: "게스트",
            message: trimmed,
            createdAt: new Date().toISOString(),
          },
        ],
      }));
      soundEngine.playClick();
    },
    [setSnapshot]
  );

  const handleUpdateQol = useCallback(
    (input: QolUpdatePayload) => {
      setSnapshot((prev) =>
        guestSimplePlayerMutation(prev, (p) => ({
          ...p,
          autoRecruit: input.autoRecruit ?? p.autoRecruit,
          autoHeal: input.autoHeal ?? p.autoHeal,
          autoAbandonLowest: input.autoAbandonLowest ?? p.autoAbandonLowest,
        }))
      );
      soundEngine.playClick();
      showToast("ok", "게스트 자동화 편의 설정이 이 기기에 저장되었습니다.");
    },
    [setSnapshot, showToast]
  );

  const handleRunExpedition = useCallback(
    (setLastExpedition: (exp: { readonly title: string; readonly description: string }) => void) => {
      setSnapshot((prev) =>
        guestSimplePlayerMutation(prev, (p) => ({
          ...p,
          resources: {
            ...p.resources,
            food: Math.min(p.storageCap, p.resources.food + 900),
            gold: p.resources.gold + 120,
          },
        }))
      );
      const exp = {
        title: "중원 유랑 명사 조우",
        description: "군량 +900 · 금화 +120을 군자금으로 헌납받았습니다.",
      };
      setLastExpedition(exp);
      soundEngine.playFanfare(true);
      showToast("ok", `탐방: ${exp.title}`);
    },
    [setSnapshot, showToast]
  );

  const clearLastBattleEvent = useCallback(() => setLastBattleEvent(null), []);

  // B-6~8: 내성 6종 건물 업그레이드 개시 & 자원 소비 즉시완료
  const handleStartCastleUpgrade = useCallback(
    (buildingKey: CastleSixBuildingKey) => {
      const res = guestStartCastleUpgrade({
        snapshot: snapshotRef.current,
        extraLevels: castleExtraRef.current,
        activeUpgrade: activeUpgradeRef.current,
        buildingKey,
      });
      if (res.ok) {
        setSnapshot(res.snapshot);
        setActiveCastleUpgrade(res.activeUpgrade);
        soundEngine.playClick();
        showToast("ok", res.message);
      } else {
        showToast("err", res.error);
      }
    },
    [setSnapshot, showToast]
  );

  const handleInstantFinishCastleUpgrade = useCallback(() => {
    const res = guestInstantFinishCastleUpgrade({
      snapshot: snapshotRef.current,
      extraLevels: castleExtraRef.current,
      activeUpgrade: activeUpgradeRef.current,
    });
    if (res.ok) {
      setSnapshot(res.snapshot);
      setCastleExtraLevels(res.extraLevels);
      setActiveCastleUpgrade(null);
      soundEngine.playFanfare(false);
      showToast("ok", res.message);
    } else {
      showToast("err", res.error);
    }
  }, [setSnapshot, showToast]);

  // C-9~11: 직업 역할 변경 (쿨다운 포함) & 전문화 단계 승급
  const handleChangeProfessionRole = useCallback(
    (nextRoleId: SeasonRoleId) => {
      const res = guestChangeProfessionRole({
        snapshot: snapshotRef.current,
        currentLounge: loungeRef.current,
        nextRoleId,
        lastChangedAtMs: roleLastChangedRef.current,
        professionTiers: professionTiersRef.current,
      });
      if (res.ok) {
        setSnapshot(res.snapshot);
        setRoleLastChangedAtMs(res.changedAtMs);
        onUpdateLoungeSelection?.(res.loungeSelection);
        soundEngine.playFanfare(false);
        showToast("ok", res.message);
      } else {
        showToast("err", res.error);
      }
    },
    [setSnapshot, onUpdateLoungeSelection, showToast]
  );

  const handleUpgradeProfessionTier = useCallback(
    (roleId: SeasonRoleId) => {
      const activeRoleId: SeasonRoleId = loungeRef.current?.roleId ?? "VANGUARD";
      const res = guestUpgradeProfessionTier({
        snapshot: snapshotRef.current,
        roleId,
        activeRoleId,
        professionTiers: professionTiersRef.current,
      });
      if (res.ok) {
        setSnapshot(res.snapshot);
        setProfessionTiers(res.professionTiers);
        soundEngine.playFanfare(false);
        showToast("ok", res.message);
      } else {
        showToast("err", res.error);
      }
    },
    [setSnapshot, showToast]
  );

  // D-12~15: 게스트 로컬 동맹 창설·가입·탈퇴·집결 생성·집결 참가(실제 부대 이동!)
  const handleCreateAlliance = useCallback(
    (params: { name: string; tag: string; bannerColor: string }) => {
      const res = guestCreateAlliance(snapshotRef.current, params);
      if (res.ok) {
        setSnapshot(res.snapshot);
        soundEngine.playFanfare(false);
        showToast("ok", res.message);
      } else {
        showToast("err", res.error);
      }
    },
    [setSnapshot, showToast]
  );

  const handleJoinAlliance = useCallback(
    (allianceId: string) => {
      const res = guestJoinAlliance(snapshotRef.current, allianceId);
      if (res.ok) {
        setSnapshot(res.snapshot);
        soundEngine.playFanfare(false);
        showToast("ok", res.message);
      } else {
        showToast("err", res.error);
      }
    },
    [setSnapshot, showToast]
  );

  const handleLeaveAlliance = useCallback(() => {
    const res = guestLeaveAlliance(snapshotRef.current);
    if (res.ok) {
      setSnapshot(res.snapshot);
      soundEngine.playClick();
      showToast("ok", res.message);
    } else {
      showToast("err", res.error);
    }
  }, [setSnapshot, showToast]);

  const handleCreateRally = useCallback(
    (input: {
      squadId: string;
      targetQ: number;
      targetR: number;
      targetName: string;
      targetCityId?: string | null;
    }) => {
      const res = guestCreateRally(snapshotRef.current, {
        ...input,
        loungeSelection: loungeRef.current,
        castleExtraLevels: castleExtraRef.current,
        professionTiers: professionTiersRef.current,
      });
      if (res.ok) {
        setSnapshot(res.snapshot);
        soundEngine.playRallyHorn();
        showToast("ok", res.message);
      } else {
        showToast("err", res.error);
      }
    },
    [setSnapshot, showToast]
  );

  const handleJoinRally = useCallback(
    (rallyId: string, squadId: string) => {
      const res = guestJoinRally(snapshotRef.current, {
        rallyId,
        squadId,
        loungeSelection: loungeRef.current,
        castleExtraLevels: castleExtraRef.current,
        professionTiers: professionTiersRef.current,
      });
      if (res.ok) {
        setSnapshot(res.snapshot);
        setEventLedger((prev) => ({ ...prev, ralliesJoined: prev.ralliesJoined + 1 }));
        setEventLedgerByDay((prev) =>
          recordEventActionForDay(prev, currentDayRef.current, { ralliesJoined: 1 })
        );
        setAllianceContributionPoints((prev) => prev + 50);
        soundEngine.playRallyHorn();
        showToast("ok", res.message);
      } else {
        showToast("err", res.error);
      }
    },
    [setSnapshot, showToast]
  );

  // B-5~7: 탐방 짧은 원정 출발 및 안전 귀환 vs 깊이 탐사 선택 정산
  const handleStartExpedition = useCallback(
    (siteId: ExpeditionSiteId, squadId: string, currentDay: 1 | 2 | 3) => {
      const res = guestStartExpedition({
        snapshot: snapshotRef.current,
        siteId,
        squadId,
        currentDay,
        usage: expeditionUsageRef.current,
        activeExpedition: activeExpeditionRef.current,
      });
      if (res.ok) {
        setSnapshot(res.snapshot);
        setActiveExpedition(res.activeExpedition);
        setExpeditionUsage(res.usage);
        soundEngine.playMarchCavalry();
        showToast("ok", res.message);
      } else {
        showToast("err", res.error);
      }
    },
    [setSnapshot, showToast]
  );

  const handleResolveExpeditionChoice = useCallback(
    (choice: ExpeditionChoiceMode) => {
      const res = guestResolveExpeditionChoice({
        snapshot: snapshotRef.current,
        activeExpedition: activeExpeditionRef.current,
        choice,
        usage: expeditionUsageRef.current,
      });
      if (res.ok) {
        setSnapshot(res.snapshot);
        setActiveExpedition(null);
        setExpeditionUsage(res.usage);
        soundEngine.playFanfare(choice === "DEEP_EXPLORE");
        showToast("ok", res.message);
      } else {
        showToast("err", res.error);
      }
    },
    [setSnapshot, showToast]
  );

  // C-8~10 · E-17: 시즌 이벤트 보상 수령 & 시즌 종료 자동 수령 (Day별 동결 장부 사용!)
  const handleClaimSeasonEvent = useCallback(
    (eventId: SeasonEventId, currentDay: 1 | 2 | 3, isSeasonEnded: boolean) => {
      const res = guestClaimSeasonEvent({
        snapshot: snapshotRef.current,
        eventId,
        ledger: eventLedgerRef.current,
        ledgerByDay: eventLedgerByDayRef.current,
        claimedEventIds: claimedEventIdsRef.current,
        unlockedCosmetics: unlockedCosmeticsRef.current,
        currentDay,
        isSeasonEnded,
      });
      if (res.ok) {
        setSnapshot(res.snapshot);
        setClaimedEventIds(res.claimedEventIds);
        setUnlockedCosmetics(res.unlockedCosmetics);
        soundEngine.playFanfare(true);
        showToast("ok", res.message);
      } else {
        showToast("err", res.error);
      }
    },
    [setSnapshot, showToast]
  );

  const handleAutoClaimSeasonEndEvents = useCallback(() => {
    const res = guestAutoClaimUnclaimedSeasonEvents({
      snapshot: snapshotRef.current,
      ledger: eventLedgerRef.current,
      ledgerByDay: eventLedgerByDayRef.current,
      claimedEventIds: claimedEventIdsRef.current,
      unlockedCosmetics: unlockedCosmeticsRef.current,
    });
    if (res.autoClaimedCount > 0) {
      setSnapshot(res.snapshot);
      setClaimedEventIds(res.claimedEventIds);
      setUnlockedCosmetics(res.unlockedCosmetics);
      showToast("ok", `🎁 시즌 종료 미수령 이벤트 보상 ${res.autoClaimedCount}건이 자동 수령되었습니다!`);
    }
  }, [setSnapshot, showToast]);

  // D-12: 적 행군 예고 생성 & 3종 대응(수비 배치 / 막사 후퇴 / 요격 출진)
  const handleSpawnIncomingEnemy = useCallback(() => {
    const inc = guestSpawnIncomingEnemyMarch(snapshotRef.current);
    if (!inc) return;
    setIncomingEnemyMarches((prev) => [inc, ...prev.slice(0, 5)]);
    soundEngine.playWarDrum();
    showToast("ok", `⚠️ 적 행군 감지! ${inc.attackerName} → ${inc.targetLabel} (55초 후 도착 · 대응 선택 가능)`);
  }, [showToast]);

  const handleRespondIncomingEnemy = useCallback(
    (marchId: string, mode: EnemyResponseMode, interceptSquadId?: string | null) => {
      const res = guestRespondIncomingEnemyMarch({
        snapshot: snapshotRef.current,
        tilePatches: tilePatchesRef.current,
        incomingList: incomingEnemyRef.current,
        marchId,
        mode,
        interceptSquadId,
        activeStratagems: activeStratagemsRef.current,
      });
      if (res.ok) {
        setSnapshot(res.snapshot);
        setTilePatches(res.tilePatches);
        setIncomingEnemyMarches(res.incomingList);
        soundEngine.playSwordClash();
        showToast("ok", res.message);
      } else {
        showToast("err", res.error);
      }
    },
    [setSnapshot, showToast]
  );

  // E-14~15: 동맹 계책 4종 발동
  const handleUseAllianceStratagem = useCallback(
    (stratagemId: AllianceStratagemId, targetKey: string, targetLabel: string) => {
      const res = guestUseAllianceStratagem({
        snapshot: snapshotRef.current,
        stratagemId,
        targetKey,
        targetLabel,
        contributionPoints: contributionRef.current,
        lastUsedAtMs: stratagemLastUsedRef.current,
        activeStratagems: activeStratagemsRef.current,
        incomingEnemyMarches: incomingEnemyRef.current,
      });
      if (res.ok) {
        setSnapshot(res.snapshot);
        setAllianceContributionPoints(res.contributionPoints);
        setStratagemLastUsedAtMs(res.lastUsedAtMs);
        setActiveStratagems(res.activeStratagems);
        setIncomingEnemyMarches(res.incomingEnemyMarches);
        soundEngine.playWarDrum();
        showToast("ok", res.message);
      } else {
        showToast("err", res.error);
      }
    },
    [setSnapshot, showToast]
  );

  // D-13 · D-15: 게스트 동맹 기술 헌납 & AI 중립 군벌 외교(군량 헌납 → 자원 차감 · 신뢰도 +20 · 기여도 +150)
  const handleDonateAllianceTech = useCallback(
    (params: {
      techKey: AllianceTechKey;
      resourceType: "FOOD" | "WOOD" | "IRON" | "STONE";
      amount: number;
    }) => {
      const res = guestDonateAllianceTech({
        snapshot: snapshotRef.current,
        techCode: params.techKey,
        food: params.resourceType === "FOOD" ? params.amount : 0,
        wood: params.resourceType === "WOOD" ? params.amount : 0,
        iron: params.resourceType === "IRON" ? params.amount : 0,
        stone: params.resourceType === "STONE" ? params.amount : 0,
        contributionPoints: contributionRef.current,
      });
      if (res.ok) {
        setSnapshot(res.snapshot);
        setAllianceContributionPoints(res.contributionPoints);
        soundEngine.playFanfare(false);
        showToast("ok", res.message);
      } else {
        showToast("err", res.error);
      }
    },
    [setSnapshot, showToast]
  );

  const handleSendAiDiplomacyCard = useCallback(
    (
      aiFactionId: string,
      card: "GIFT_GRAIN" | "PROPOSE_NAP" | "REQUEST_JOINT_RALLY" | "SOW_DISCORD"
    ) => {
      const res = guestSendAiDiplomacyCard({
        snapshot: snapshotRef.current,
        aiDiplomacyState: aiDiplomacyRef.current,
        aiFactionId,
        card,
        contributionPoints: contributionRef.current,
      });
      if (res.ok) {
        setSnapshot(res.snapshot);
        setAiDiplomacyState(res.aiDiplomacyState);
        setAllianceContributionPoints(res.contributionPoints);
        soundEngine.playFanfare(res.accepted);
        showToast("ok", res.message);
        return {
          ok: true as const,
          accepted: res.accepted,
          nextTrust: res.nextTrust,
          letter: res.letter,
        };
      }
      showToast("err", res.error);
      return { ok: false as const, error: res.error };
    },
    [setSnapshot, showToast]
  );

  // E-12 ~ E-18: 부대 지령대열 초안 편성(초안 유지 · 1번 삭제 불가 · 실행 중 편집 불가) & 실행 & 중단
  const handleAppendQueueDraft = useCallback(
    (squadId: string, item: Omit<SquadQueueCommandItem, "id">) => {
      if (commandQueuesRef.current[squadId]?.status === "RUNNING") {
        showToast("err", "실행 중인 지령대열은 편집할 수 없습니다. 다른 단독 명령 시 기존 대열이 중단됩니다.");
        return;
      }
      const curDraft = commandQueueDraftsRef.current[squadId] ?? [];
      const check = validateAppendQueueCommand(curDraft, item.type, {
        targetQ: item.targetQ,
        targetR: item.targetR,
      });
      if (!check.ok) {
        showToast("err", check.reason);
        return;
      }
      const nextItem: SquadQueueCommandItem = {
        ...item,
        id: `qcmd-${Date.now()}-${curDraft.length + 1}`,
      };
      setCommandQueueDrafts((prev) => ({
        ...prev,
        [squadId]: [...(prev[squadId] ?? []), nextItem],
      }));
      soundEngine.playClick();
      showToast("ok", `🧭 지령대열 ${curDraft.length + 1}단계 추가: (${item.targetQ}, ${item.targetR})`);
    },
    [showToast]
  );

  const handleRemoveQueueDraft = useCallback(
    (squadId: string, index: number) => {
      const isRunning = commandQueuesRef.current[squadId]?.status === "RUNNING";
      const curDraft = commandQueueDraftsRef.current[squadId] ?? [];
      const check = validateRemoveQueueCommand(curDraft, index, isRunning);
      if (!check.ok) {
        showToast("err", check.reason);
        return;
      }
      setCommandQueueDrafts((prev) => ({
        ...prev,
        [squadId]: (prev[squadId] ?? []).filter((_, i) => i !== index),
      }));
      soundEngine.playClick();
    },
    [showToast]
  );

  const handleStartCommandQueue = useCallback(
    (squadId: string, onSuccess?: () => void) => {
      const draft = commandQueueDraftsRef.current[squadId] ?? [];
      const res = guestStartCommandQueue({
        snapshot: snapshotRef.current,
        squadId,
        commands: draft,
        commandQueues: commandQueuesRef.current,
        marchQueueMeta: marchQueueMetaRef.current,
        activeStratagems: activeStratagemsRef.current,
      });
      if (res.ok) {
        setSnapshot(res.snapshot);
        setCommandQueues(res.commandQueues);
        setMarchQueueMeta(res.marchQueueMeta);
        setCommandQueueDrafts((prev) => {
          const next = { ...prev };
          delete next[squadId];
          return next;
        });
        soundEngine.playWarDrum();
        onSuccess?.();
        showToast("ok", res.message);
      } else {
        showToast("err", res.error);
      }
    },
    [setSnapshot, showToast]
  );

  const handleAbortCommandQueue = useCallback(
    (squadId: string) => {
      const res = guestAbortCommandQueue({
        snapshot: snapshotRef.current,
        squadId,
        commandQueues: commandQueuesRef.current,
      });
      if (res.ok) {
        setSnapshot(res.snapshot);
        setCommandQueues(res.commandQueues);
        soundEngine.playClick();
        showToast("ok", res.message);
      } else {
        showToast("err", res.error);
      }
    },
    [setSnapshot, showToast]
  );

  const handleExecuteDay2SiegePrep = useCallback(
    (action: Day2SiegePrepAction) => {
      const res = guestExecuteDay2SiegePrepAction({
        snapshot: snapshotRef.current,
        tilePatches: tilePatchesRef.current,
        cityPatches: cityPatchesRef.current,
        action,
      });
      if (!res.ok) {
        showToast("err", res.error);
        return false;
      }
      setSnapshot(res.snapshot);
      setTilePatches(res.tilePatches);
      setCityPatches(res.cityPatches);
      if (res.roadsAdded > 0) {
        setEventLedger((prev) => ({ ...prev, roadsBuilt: prev.roadsBuilt + res.roadsAdded }));
        setEventLedgerByDay((prev) =>
          recordEventActionForDay(prev, currentDayRef.current, { roadsBuilt: res.roadsAdded })
        );
        setAllianceContributionPoints((prev) => prev + res.roadsAdded * 20);
      }
      if (res.convoysAdded > 0) {
        setEventLedger((prev) => ({ ...prev, convoysEscorted: prev.convoysEscorted + res.convoysAdded }));
        setEventLedgerByDay((prev) =>
          recordEventActionForDay(prev, currentDayRef.current, { convoysEscorted: res.convoysAdded })
        );
        setAllianceContributionPoints((prev) => prev + 60);
      }
      soundEngine.playConscriptDone();
      showToast("ok", res.message);
      return true;
    },
    [setSnapshot, showToast]
  );

  const handleClearCommandQueueDrafts = useCallback(() => {
    setCommandQueueDrafts({});
    soundEngine.playClick();
    showToast("ok", "🗑️ 대기 중인 지령대열 초안을 모두 삭제했습니다.");
  }, [showToast]);

  return {
    hydrated,
    squadStreaks,
    castleExtraLevels,
    activeCastleUpgrade,
    professionTiers,
    roleLastChangedAtMs,
    expeditionUsage,
    activeExpedition,
    eventLedger,
    eventLedgerByDay,
    claimedEventIds,
    unlockedCosmetics,
    incomingEnemyMarches,
    allianceContributionPoints,
    stratagemLastUsedAtMs,
    activeStratagems,
    aiDiplomacyState,
    commandQueues,
    commandQueueDrafts,
    marchQueueMeta,
    capturingTiles,
    floatingTexts,
    handleAbortTileCapture,
    lastBattleEvent,
    clearLastBattleEvent,
    resetGuestData,
    applyStartPreset,
    applyLoungeSelection,
    syncLoopResourceDelta,
    syncLoopRoadBuild,
    recordConvoyEscort,
    handleExecuteDay2SiegePrep,
    handleStartExpedition,
    handleResolveExpeditionChoice,
    handleClaimSeasonEvent,
    handleAutoClaimSeasonEndEvents,
    handleSpawnIncomingEnemy,
    handleRespondIncomingEnemy,
    handleUseAllianceStratagem,
    handleDonateAllianceTech,
    handleSendAiDiplomacyCard,
    handleAppendQueueDraft,
    handleRemoveQueueDraft,
    handleStartCommandQueue,
    handleAbortCommandQueue,
    handleClearCommandQueueDrafts,
    handleSaveSquad,
    handleQuickChangeSquadTroop,
    handleQuickRefillSquad,
    handleRefillAllSquads,
    handleDevRestoreAllStamina,
    handleDevGrantResources,
    handleClaimMilestoneReward,
    handleDispatchMarch,
    handleRecallSquad,
    handleRecallAllSquads,
    handleTileAction,
    handleAbandonTile,
    handleConvertTileToRoad,
    handleCancelTileRoad,
    handleRecruitTroops,
    handleHealWounded,
    handleUpgradeBuilding,
    handleStartCastleUpgrade,
    handleInstantFinishCastleUpgrade,
    handleChangeProfessionRole,
    handleUpgradeProfessionTier,
    handleCreateAlliance,
    handleJoinAlliance,
    handleLeaveAlliance,
    handleCreateRally,
    handleJoinRally,
    handleMarketTrade,
    handleUpgradeGeneral,
    handleSetPolicy,
    handleCollectTax,
    handleScoutTile,
    handleToggleBookmark,
    handleFieldSupply,
    handleEmergencyDraft,
    handleChangeSpeed,
    handleSendChat,
    handleUpdateQol,
    handleRunExpedition,
  };
}
