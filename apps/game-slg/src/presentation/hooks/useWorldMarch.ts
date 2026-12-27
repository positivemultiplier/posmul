"use client";

import { useCallback, useEffect, useRef, type Dispatch, type SetStateAction } from "react";
import { getWorldSnapshotAction } from "@/app/actions/game.actions";
import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
import { recalculateSquadsMaxTroops } from "@/domain/services/troop-capacity-policy";
import {
  loadThreeLaneOverlayState,
  mergePersistedOverlayIntoSnapshot,
  saveThreeLaneOverlayState,
} from "./three-lane-overlay-storage";
import { subscribeSharedClock } from "./useSharedClock";
import { useWorldRealtime } from "./useWorldRealtime";

export interface ThreeLaneLocalOverlayState {
  tilesByKey: Record<string, WorldSnapshotDto["tiles"][number]>;
  marches: WorldSnapshotDto["activeMarches"];
  marchingSquadIds: Set<string>;
  capturingSquadCoords: Record<string, { readonly q: number; readonly r: number }>;
  squadAutoReturnById: Record<string, boolean>;
  squadTroopsById: Record<string, number>;
  generalProgressById: Record<string, { readonly level: number; readonly exp: number }>;
  citiesById: Record<
    string,
    {
      readonly currentDurability: number;
      readonly garrisonPower: number;
      readonly ownerPlayerId?: string | null;
      readonly status?: WorldSnapshotDto["cities"][number]["status"];
      readonly occupiedAt?: string | null;
    }
  >;
  battleReports: WorldSnapshotDto["myBattleReports"];
}

export interface LocalAutoRoadChainState {
  remainingSteps: Array<{ readonly q: number; readonly r: number }>;
  finalAutoReturn: boolean;
  finalTarget: { readonly q: number; readonly r: number };
  totalSteps: number;
  completedSteps: number;
}

export interface UseWorldMarchParams {
  readonly snapshot: WorldSnapshotDto;
  readonly isGuestPreview: boolean;
  readonly loopBuiltRoadCount: number;
  readonly setLoopBuiltRoadCount: Dispatch<SetStateAction<number>>;
  readonly setSnapshot: Dispatch<SetStateAction<WorldSnapshotDto>>;
}

/**
 * 기둥 C: 외성 행군·점령·성채 공성·전보 로컬 오버레이 보존 + 3초 폴링/Realtime 동기화 훅
 * (서버 40×40 폴링이 120×120/256×256 로컬 행군·점령·병력·무장 성장 결과를 덮어쓰는 현상 방지)
 */
export function useWorldMarch(params: UseWorldMarchParams) {
  const { snapshot, isGuestPreview, loopBuiltRoadCount, setLoopBuiltRoadCount, setSnapshot } = params;

  const threeLaneLocalOverlayRef = useRef<ThreeLaneLocalOverlayState>({
    tilesByKey: {},
    marches: [],
    marchingSquadIds: new Set(),
    capturingSquadCoords: {},
    squadAutoReturnById: {},
    squadTroopsById: {},
    generalProgressById: {},
    citiesById: {},
    battleReports: [],
  });

  const localAutoRoadChainsRef = useRef<Record<string, LocalAutoRoadChainState>>({});
  const overlayHydratedKeyRef = useRef<string | null>(null);
  const loopBuiltRoadCountRef = useRef<number>(loopBuiltRoadCount);
  loopBuiltRoadCountRef.current = loopBuiltRoadCount;

  const mergeOverlayIntoSnapshot = useCallback((fresh: WorldSnapshotDto) => {
    const overlay = threeLaneLocalOverlayRef.current;
    return mergePersistedOverlayIntoSnapshot(fresh, {
      tilesByKey: overlay.tilesByKey,
      squadTroopsById: overlay.squadTroopsById,
      generalProgressById: overlay.generalProgressById,
      citiesById: overlay.citiesById,
      battleReports: overlay.battleReports,
      loopBuiltRoadCount: loopBuiltRoadCountRef.current,
      updatedAt: Date.now(),
    });
  }, []);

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

  // 새로고침 시 120×120/256×256 점령 타일·도로·병력·무장 경험치·성채 공성·전보 로컬 오버레이 자동 복원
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
  }, [isGuestPreview, setLoopBuiltRoadCount, setSnapshot, snapshot.season.id, snapshot.myPlayer?.id]);

  // 도로 수 증가 시에도 즉시 영속화
  useEffect(() => {
    if (isGuestPreview || loopBuiltRoadCount <= 0) return;
    if (!snapshot.season.id || !snapshot.myPlayer?.id) return;
    persistThreeLaneOverlay(snapshot.season.id, snapshot.myPlayer.id, loopBuiltRoadCount);
  }, [isGuestPreview, loopBuiltRoadCount, persistThreeLaneOverlay, snapshot.season.id, snapshot.myPlayer?.id]);

  const refreshWorld = useCallback(async () => {
    // 게스트 프리뷰에서는 메모리 시드 자원이 서버 빈 스냅샷으로 덮여 줄어드는 현상 원천 차단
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
    if (
      localTileEntries.length === 0 &&
      overlay.marches.length === 0 &&
      overlay.marchingSquadIds.size === 0 &&
      !hasCapturingSquads &&
      !hasLocalTroops &&
      !hasLocalGenerals &&
      !hasLocalCities &&
      !hasLocalReports
    ) {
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
          const useSaved = prog.level > g.level || (prog.level === g.level && prog.exp > g.exp);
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
  }, [isGuestPreview, setSnapshot]);

  // Supabase Realtime 구독 (채팅·보스·연맹집결·행군 변경 시 450ms 디바운스 동기화)
  useWorldRealtime({
    seasonId: snapshot.season.id,
    onWorldEvent: () => {
      void refreshWorld();
    },
  });

  // 로그인 실시즌은 Realtime 구독 + 3초 이내 폴링으로 타 플레이어 행군·소유권 동기화 보장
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

  return {
    threeLaneLocalOverlayRef,
    localAutoRoadChainsRef,
    loopBuiltRoadCountRef,
    mergeOverlayIntoSnapshot,
    persistThreeLaneOverlay,
    refreshWorld,
  };
}
