"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
import {
  applyGuestPlayStateToSnapshot,
  clearGuestPlayStorage,
  guestAbandonTile,
  guestApplyLoungeSelection,
  guestApplyResourceDelta,
  guestConfigureSquad,
  guestDispatchMarch,
  guestFieldSupply,
  guestHealWounded,
  guestMarketTrade,
  guestMarkRoadTilesNearHome,
  guestRecallSquad,
  guestRecruitTroops,
  guestResolveArrivedMarches,
  guestSaveBookmarks,
  guestSetPolicy,
  guestSimplePlayerMutation,
  guestTileAction,
  guestUpgradeBuilding,
  guestUpgradeGeneral,
  loadGuestPlayState,
  saveGuestPlayState,
  GUEST_PLAY_STORAGE_VERSION,
  type GuestBattleResolvedEvent,
  type GuestCityPatch,
  type GuestLoopPersistedState,
  type GuestSquadStreakState,
  type GuestTilePatch,
} from "@/application/guest-local-engine";
import type {
  BookmarkKind,
  MapBookmark,
  PolicyCode,
} from "@/domain/entities/game-models";
import type { StarterGeneralChoice } from "@/domain/services/player-loop-config";
import type { SeasonLoungeSelection } from "@/domain/services/season-macro-policy";
import { generateDeterministicGarrisonInfo } from "@/domain/services/slg-depth-systems";
import type { FormationType } from "@/domain/services/synergy-and-formation";
import type { BuildingKey } from "@/domain/value-objects/resource-bundle";
import { TROOP_LABELS, type TroopType } from "@/domain/value-objects/troop-type";
import { soundEngine } from "../assets/sound-engine";
import type { QolUpdatePayload } from "../components/QolSettingsPopover";

interface UseGuestPlayModeParams {
  readonly isGuestPreview: boolean;
  readonly initialSnapshot: WorldSnapshotDto;
  readonly snapshot: WorldSnapshotDto;
  readonly setSnapshot: React.Dispatch<React.SetStateAction<WorldSnapshotDto>>;
  readonly loungeSelection: SeasonLoungeSelection | null;
  readonly loopPersistedState: GuestLoopPersistedState;
  readonly onHydrateGuestExtras: (extras: {
    readonly loungeSelection: SeasonLoungeSelection | null;
    readonly loopState: GuestLoopPersistedState | null;
  }) => void;
  readonly onResetExtras: () => void;
  readonly onBattleResolvedEvents: (events: ReadonlyArray<GuestBattleResolvedEvent>) => void;
  readonly showToast: (type: "ok" | "err", text: string) => void;
}

/**
 * 게스트 플레이 모드(로컬 영속화 · 서버 DB 완전 격리 · 실시간 행군/전투/막사/도로/공성/연참 직접 플레이) 전담 훅
 * - 로그인 상태(isGuestPreview === false)에서는 어떤 로컬 쓰기·가로채기도 수행하지 않습니다.
 */
export function useGuestPlayMode({
  isGuestPreview,
  initialSnapshot,
  snapshot,
  setSnapshot,
  loungeSelection,
  loopPersistedState,
  onHydrateGuestExtras,
  onResetExtras,
  onBattleResolvedEvents,
  showToast,
}: UseGuestPlayModeParams) {
  const [tilePatches, setTilePatches] = useState<Record<string, GuestTilePatch>>({});
  const [cityPatches, setCityPatches] = useState<Record<string, GuestCityPatch>>({});
  const [squadStreaks, setSquadStreaks] = useState<Record<string, GuestSquadStreakState>>({});
  const [lastBattleEvent, setLastBattleEvent] = useState<GuestBattleResolvedEvent | null>(null);
  const [hydrated, setHydrated] = useState<boolean>(!isGuestPreview);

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

  // 1) 마운트 시 게스트 전용 localStorage에서 상태 복원 (새로고침해도 진행 상태 100% 유지)
  useEffect(() => {
    if (!isGuestPreview) return;
    const saved = loadGuestPlayState(initialSnapshot.season.id);
    if (saved) {
      const merged = applyGuestPlayStateToSnapshot(initialSnapshot, saved);
      setTilePatches(saved.tilePatches);
      setCityPatches(saved.cityPatches);
      setSquadStreaks(saved.squadStreaks);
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
      speedMultiplier: snapshot.season.speedMultiplier ?? 1,
      myPlayer: snapshot.myPlayer,
      myGenerals: snapshot.myGenerals,
      mySquads: snapshot.mySquads,
      activeMarches: snapshot.activeMarches.filter((m) => m.playerId === snapshot.myPlayer?.id),
      myBattleReports: snapshot.myBattleReports,
      chatMessages: snapshot.chatMessages.slice(-40),
      tilePatches,
      cityPatches,
      squadStreaks,
      loungeSelection,
      loopState: loopPersistedState,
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
  ]);

  // 3) 게스트 실시간 행군 도착 → 실제 simulateBattle 전투 정산 틱 (800ms)
  useEffect(() => {
    if (!isGuestPreview || !hydrated) return;
    const id = window.setInterval(() => {
      const cur = snapshotRef.current;
      const myId = cur.myPlayer?.id;
      if (!myId) return;
      const hasMyMarch = cur.activeMarches.some((m) => m.playerId === myId && m.status === "MARCHING");
      if (!hasMyMarch) return;

      const resolved = guestResolveArrivedMarches({
        snapshot: cur,
        tilePatches: tilePatchesRef.current,
        cityPatches: cityPatchesRef.current,
        squadStreaks: squadStreaksRef.current,
        loungeSelection: loungeRef.current,
        nowMs: Date.now(),
      });
      if (!resolved.changed) return;

      setSnapshot(resolved.snapshot);
      setTilePatches(resolved.tilePatches);
      setCityPatches(resolved.cityPatches);
      setSquadStreaks(resolved.squadStreaks);
      if (resolved.events.length > 0) {
        setLastBattleEvent(resolved.events[resolved.events.length - 1] ?? null);
        onBattleResolvedEvents(resolved.events);
      }
    }, 800);
    return () => window.clearInterval(id);
  }, [isGuestPreview, hydrated, setSnapshot, onBattleResolvedEvents]);

  // 4) C-10: 게스트 기록 초기화 (처음부터 다시 플레이 가능)
  const resetGuestData = useCallback(() => {
    if (!isGuestPreview) return;
    clearGuestPlayStorage();
    setTilePatches({});
    setCityPatches({});
    setSquadStreaks({});
    setLastBattleEvent(null);
    setSnapshot(initialSnapshot);
    onResetExtras();
    soundEngine.playClick();
    showToast("ok", "↺ 게스트 기록이 초기화되었습니다. 처음부터 새로 플레이할 수 있습니다!");
  }, [isGuestPreview, initialSnapshot, setSnapshot, onResetExtras, showToast]);

  const applyLoungeSelection = useCallback(
    (selection: SeasonLoungeSelection, starterChoice: StarterGeneralChoice) => {
      if (!isGuestPreview) return;
      const res = guestApplyLoungeSelection({
        snapshot: snapshotRef.current,
        selection,
        starterChoice,
      });
      setSnapshot(res.snapshot);
    },
    [isGuestPreview, setSnapshot]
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
    },
    [isGuestPreview, setSnapshot]
  );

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
    (squadId: string, q: number, r: number, autoReturn?: boolean, onSuccess?: () => void) => {
      const res = guestDispatchMarch(snapshotRef.current, {
        squadId,
        targetQ: q,
        targetR: r,
        autoReturn,
        loungeSelection: loungeRef.current,
      });
      if (res.ok) {
        setSnapshot(res.snapshot);
        soundEngine.playWarDrum();
        onSuccess?.();
        showToast(
          "ok",
          `⚔️ (${q}, ${r}) 출진 개시! 도착까지 약 ${res.durationSec}초 (도착 시 실제 전투 자동 진행)`
        );
      } else {
        showToast("err", res.error);
      }
    },
    [setSnapshot, showToast]
  );

  const handleRecallSquad = useCallback(
    (squadId: string) => {
      const res = guestRecallSquad(snapshotRef.current, squadId);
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
      const res = guestAbandonTile(snapshotRef.current, tilePatchesRef.current, q, r);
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
      const res = guestMarketTrade(snapshotRef.current, params);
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

  const handleScoutTile = useCallback(
    (q: number, r: number) => {
      const tile = snapshotRef.current.tiles.find((t) => t.q === q && t.r === r);
      if (!tile) return;
      const info = generateDeterministicGarrisonInfo({
        seasonId: snapshotRef.current.season.id,
        tile,
      });
      setSnapshot((prev) =>
        guestSimplePlayerMutation(prev, (p) => ({
          ...p,
          scoutedTiles: {
            ...(p.scoutedTiles ?? {}),
            [`${q},${r}`]: {
              ...info,
              scoutedAt: new Date().toISOString(),
            },
          },
        }))
      );
      soundEngine.playClick();
      showToast(
        "ok",
        `정찰 완료! [${info.defenderName}] ${TROOP_LABELS[info.troopType]} 확인 → 추천 상성: ${TROOP_LABELS[info.counterTroop]}`
      );
    },
    [setSnapshot, showToast]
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

  const handleChangeSpeed = useCallback(
    (spd: 1 | 5 | 10 | 30) => {
      setSnapshot((prev) => ({
        ...prev,
        season: { ...prev.season, speedMultiplier: spd },
      }));
      soundEngine.playClick();
      showToast("ok", `게스트 로컬 시계 배속을 ${spd}x로 전환했습니다.`);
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

  return {
    hydrated,
    squadStreaks,
    lastBattleEvent,
    clearLastBattleEvent,
    resetGuestData,
    applyLoungeSelection,
    syncLoopResourceDelta,
    syncLoopRoadBuild,
    handleSaveSquad,
    handleDispatchMarch,
    handleRecallSquad,
    handleTileAction,
    handleAbandonTile,
    handleRecruitTroops,
    handleHealWounded,
    handleUpgradeBuilding,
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
