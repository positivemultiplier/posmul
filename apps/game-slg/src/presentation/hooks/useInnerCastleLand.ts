"use client";

import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { syncInnerCastleLandAction } from "@/app/actions/multiplayer.actions";
import {
  convertInnerCastleLandResource,
  EMPTY_INNER_LAND_LEDGER,
  executeInnerCastleLandTuntian,
  resolveInnerCastleLandBattle,
  type InnerLandOverlayLedger,
} from "@/application/castle-inner-land-engine";
import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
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
import { soundEngine } from "../assets/sound-engine";

export interface UseInnerCastleLandParams {
  readonly initialSnapshot: WorldSnapshotDto;
  readonly snapshot: WorldSnapshotDto;
  readonly isGuestPreview: boolean;
  readonly isAuth: boolean;
  readonly getSeason1Snapshot: () => WorldSnapshotDto;
  readonly mergeOverlayIntoSnapshot: (fresh: WorldSnapshotDto) => WorldSnapshotDto;
  readonly setSnapshot: Dispatch<SetStateAction<WorldSnapshotDto>>;
  readonly showToast: (kind: "ok" | "err", text: string) => void;
}

export function useInnerCastleLand(params: UseInnerCastleLandParams) {
  const {
    initialSnapshot,
    snapshot,
    isGuestPreview,
    isAuth,
    getSeason1Snapshot,
    mergeOverlayIntoSnapshot,
    setSnapshot,
    showToast,
  } = params;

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

  const persistInnerLandState = useCallback(
    (persistParams: {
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
            levels: persistParams.levels,
            types: persistParams.types,
            tuntianUsed: persistParams.tuntianUsed,
            tuntianDayKey: todayKey,
            ledger: persistParams.ledger,
          })
        );
      } catch {
        // ignore storage errors
      }
      if (isGuestPreview || !isAuth || !persistParams.nextSnapshot?.myPlayer) return;
      const nextPlayer = persistParams.nextSnapshot.myPlayer;
      const generalUpdates = (persistParams.touchedGeneralIds ?? [])
        .map((pgId) => persistParams.nextSnapshot?.myGenerals.find((g) => g.id === pgId))
        .filter((g): g is NonNullable<typeof g> => Boolean(g))
        .map((g) => ({ pgId: g.id, level: g.level, exp: g.exp, stamina: g.stamina }));
      const touchedSquad = persistParams.touchedSquadId
        ? persistParams.nextSnapshot.mySquads.find((s) => s.id === persistParams.touchedSquadId) ?? null
        : null;
      innerLandSyncInFlightRef.current = true;
      void syncInnerCastleLandAction({
        levels: { ...persistParams.levels },
        types: { ...persistParams.types },
        tuntianUsed: persistParams.tuntianUsed,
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
              battleReports: persistParams.ledger.battleReports,
            };
            const preserved = mergeOverlayIntoSnapshot(syncRes.data);
            setSnapshot(preserved);
            setInnerLandLedger(clearedLedger);
            try {
              window.localStorage.setItem(
                innerLandStorageKey,
                JSON.stringify({
                  levels: persistParams.levels,
                  types: persistParams.types,
                  tuntianUsed: persistParams.tuntianUsed,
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
    [innerLandStorageKey, isAuth, isGuestPreview, mergeOverlayIntoSnapshot, setSnapshot]
  );

  const handleBattleInnerLand = useCallback(
    (plotId: InnerLandPlotId, squadId: string) => {
      const res = resolveInnerCastleLandBattle({
        snapshot: getSeason1Snapshot(),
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
    [
      getSeason1Snapshot,
      innerLandLedger,
      innerLandLevels,
      innerLandTuntianUsed,
      innerLandTypes,
      persistInnerLandState,
      showToast,
    ]
  );

  const handleExecuteInnerLandTuntian = useCallback(
    (plotId: InnerLandPlotId, squadId: string) => {
      const res = executeInnerCastleLandTuntian({
        snapshot: getSeason1Snapshot(),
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
    [
      getSeason1Snapshot,
      innerLandLedger,
      innerLandLevels,
      innerLandTuntianUsed,
      innerLandTypes,
      persistInnerLandState,
      showToast,
    ]
  );

  const handleConvertInnerLand = useCallback(
    (plotId: InnerLandPlotId, targetResourceType: InnerLandResourceType) => {
      const res = convertInnerCastleLandResource({
        snapshot: getSeason1Snapshot(),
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
    [
      getSeason1Snapshot,
      innerLandLedger,
      innerLandLevels,
      innerLandTuntianUsed,
      innerLandTypes,
      persistInnerLandState,
      showToast,
    ]
  );

  return {
    innerLandLevels,
    innerLandTypes,
    innerLandTuntianUsed,
    innerLandLedger,
    handleBattleInnerLand,
    handleExecuteInnerLandTuntian,
    handleConvertInnerLand,
  };
}
