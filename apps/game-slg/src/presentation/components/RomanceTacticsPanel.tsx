"use client";

import React, { useMemo, useState } from "react";
import { BookOpen, Flame, Minus, Plus, RotateCcw, Shield, Swords } from "lucide-react";
import { updateRomanceTacticsAction } from "@/app/actions/cheonha-mod37.actions";
import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
import type { PlayerEntity } from "@/domain/entities/game-models";
import {
  computeAvailableRomanceTraitPoints,
  computeSpentRomanceTraitPoints,
  evaluateRomanceTacticsCombatBonus,
  hydrateRomanceTacticsState,
  MAX_EQUIPPED_ROMANCE_TACTICS,
  MAX_ROMANCE_TRAIT_LEVEL,
  ROMANCE_TACTICS_CATALOG,
  type RomanceTacticId,
} from "@/domain/services/cheonha-romance-tactics-policy";

interface RomanceTacticsPanelProps {
  readonly player: PlayerEntity | null;
  readonly onNotify?: (kind: "ok" | "err", message: string) => void;
  readonly onSnapshotUpdated?: (snapshot: WorldSnapshotDto) => void;
}

export function RomanceTacticsPanel({
  player,
  onNotify,
  onSnapshotUpdated,
}: RomanceTacticsPanelProps) {
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const state = useMemo(
    () => hydrateRomanceTacticsState(player?.romanceTactics),
    [player?.romanceTactics]
  );

  const maxTraitPoints = useMemo(() => {
    const clearedCount = player?.drillStrategyRomance?.claimedRomanceIds?.length ?? 0;
    return computeAvailableRomanceTraitPoints({
      clearedRomanceEventsCount: clearedCount,
      meritPoints: player?.meritPoints ?? 0,
    });
  }, [player?.drillStrategyRomance?.claimedRomanceIds?.length, player?.meritPoints]);

  const spentPoints = useMemo(() => computeSpentRomanceTraitPoints(state), [state]);
  const combatBonus = useMemo(() => evaluateRomanceTacticsCombatBonus(state), [state]);

  const runAction = async (
    key: string,
    payload:
      | { readonly op: "TOGGLE_EQUIP"; readonly tacticId: RomanceTacticId }
      | { readonly op: "UPGRADE"; readonly tacticId: RomanceTacticId }
      | { readonly op: "DOWNGRADE"; readonly tacticId: RomanceTacticId }
      | { readonly op: "RESET" }
  ) => {
    if (!player || busyKey) return;
    setBusyKey(key);
    try {
      const res = await updateRomanceTacticsAction(payload);
      if (!res.ok) {
        onNotify?.("err", res.error);
        return;
      }
      onSnapshotUpdated?.(res.data.snapshot);
      onNotify?.("ok", res.data.note);
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-3 rounded-lg border border-amber-500/35 bg-[#101724]/95 p-3">
      {/* 헤더 */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/20 pb-2">
        <div className="flex items-center gap-2">
          <BookOpen className="h-4 w-4 text-amber-400" />
          <div>
            <h4 className="text-xs font-extrabold tracking-wide text-amber-200">
              「한실의 융성」 연의 전법 (6종 중 4종 장착 · 특성 포인트)
            </h4>
            <p className="text-[10px] text-slate-400">
              장착·강화한 보너스는 실서버 야전 및 공성 전투 엔진에 즉시 합산됩니다.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded border border-amber-400/40 bg-amber-950/50 px-2 py-0.5 text-[10px] font-bold text-amber-200">
            장착 {state.equippedIds.length}/{MAX_EQUIPPED_ROMANCE_TACTICS}
          </span>
          <span className="rounded border border-sky-400/40 bg-sky-950/50 px-2 py-0.5 text-[10px] font-bold text-sky-200">
            특성 {spentPoints}/{maxTraitPoints}pt
          </span>
          <button
            type="button"
            disabled={!player || state.equippedIds.length === 0 || busyKey !== null}
            onClick={() => void runAction("RESET", { op: "RESET" })}
            className="inline-flex items-center gap-1 rounded border border-slate-600/70 bg-slate-800/80 px-2 py-0.5 text-[10px] font-bold text-slate-200 hover:bg-slate-700 disabled:opacity-40"
          >
            <RotateCcw className="h-3 w-3" />
            무료 초기화
          </button>
        </div>
      </div>

      {/* 합산 전투 보너스 바 */}
      <div className="grid grid-cols-2 gap-1.5 rounded border border-slate-700/70 bg-[#0B111B] p-2 text-[10px] sm:grid-cols-4">
        <div className="flex items-center gap-1.5 text-orange-300">
          <Swords className="h-3.5 w-3.5 shrink-0" />
          <span>공격력 +{combatBonus.offenseBonusPct}%</span>
        </div>
        <div className="flex items-center gap-1.5 text-sky-300">
          <Shield className="h-3.5 w-3.5 shrink-0" />
          <span>방어력 +{combatBonus.defenseBonusPct}%</span>
        </div>
        <div className="flex items-center gap-1.5 text-rose-300">
          <Flame className="h-3.5 w-3.5 shrink-0" />
          <span>공성 피해 +{combatBonus.siegeDamageBonusPct}%</span>
        </div>
        <div className="flex items-center gap-1.5 text-emerald-300">
          <BookOpen className="h-3.5 w-3.5 shrink-0" />
          <span>부상병 회수 +{combatBonus.woundedRecoveryBonusPct}%</span>
        </div>
      </div>

      {/* 6종 연의 전법 카드 그리드 */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {ROMANCE_TACTICS_CATALOG.map((spec) => {
          const isEquipped = state.equippedIds.includes(spec.id);
          const curLv = isEquipped ? (state.levelsById[spec.id] ?? 1) : 0;
          const displayEff = spec.levels[Math.max(0, (curLv || 1) - 1)];

          const effectParts: string[] = [];
          if (displayEff.offenseBonusPct > 0) effectParts.push(`공격 +${displayEff.offenseBonusPct}%`);
          if (displayEff.defenseBonusPct > 0) effectParts.push(`방어 +${displayEff.defenseBonusPct}%`);
          if (displayEff.siegeDamageBonusPct > 0) effectParts.push(`공성 +${displayEff.siegeDamageBonusPct}%`);
          if (displayEff.woundedRecoveryBonusPct > 0) effectParts.push(`회수 +${displayEff.woundedRecoveryBonusPct}%`);

          return (
            <div
              key={spec.id}
              className={`rounded-md border p-2.5 transition-colors ${
                isEquipped
                  ? "border-amber-400/70 bg-amber-950/25"
                  : "border-slate-700/70 bg-[#0D1420]/90"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className={`rounded border px-1.5 py-0.5 text-[9px] font-bold ${spec.badgeColor}`}>
                      {spec.category}
                    </span>
                    <span className="text-xs font-bold text-slate-100">{spec.name}</span>
                    {isEquipped && (
                      <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-extrabold text-amber-300">
                        Lv.{curLv}/{MAX_ROMANCE_TRAIT_LEVEL}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-[10px] leading-snug text-slate-400">{spec.flavor}</p>
                </div>

                <button
                  type="button"
                  disabled={!player || busyKey !== null}
                  onClick={() => void runAction(`TOGGLE_${spec.id}`, { op: "TOGGLE_EQUIP", tacticId: spec.id })}
                  className={`shrink-0 rounded border px-2 py-1 text-[10px] font-bold transition-colors disabled:opacity-40 ${
                    isEquipped
                      ? "border-rose-500/50 bg-rose-950/50 text-rose-200 hover:bg-rose-900/60"
                      : "border-amber-400/50 bg-amber-900/40 text-amber-200 hover:bg-amber-800/50"
                  }`}
                >
                  {isEquipped ? "해제" : "장착"}
                </button>
              </div>

              <div className="mt-2 flex items-center justify-between gap-2 border-t border-slate-800/80 pt-1.5">
                <span className="text-[10px] font-semibold text-amber-200/90">
                  {isEquipped ? `적용 중: ${effectParts.join(" · ")}` : `Lv.1 기준: ${effectParts.join(" · ")}`}
                </span>

                {isEquipped && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={curLv <= 1 || busyKey !== null}
                      onClick={() => void runAction(`DOWN_${spec.id}`, { op: "DOWNGRADE", tacticId: spec.id })}
                      className="rounded border border-slate-600/70 bg-slate-800 p-0.5 text-slate-200 hover:bg-slate-700 disabled:opacity-35"
                      title="특성 포인트 회수"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      disabled={
                        curLv >= MAX_ROMANCE_TRAIT_LEVEL ||
                        spentPoints >= maxTraitPoints ||
                        busyKey !== null
                      }
                      onClick={() => void runAction(`UP_${spec.id}`, { op: "UPGRADE", tacticId: spec.id })}
                      className="rounded border border-amber-500/60 bg-amber-900/50 p-0.5 text-amber-200 hover:bg-amber-800/60 disabled:opacity-35"
                      title="특성 포인트 투자 (+1)"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
