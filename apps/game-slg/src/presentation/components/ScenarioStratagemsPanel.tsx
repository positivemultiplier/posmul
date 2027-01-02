"use client";

import { useMemo, useState } from "react";
import { Flame, Shield, Sparkles, Zap } from "lucide-react";
import {
  activateScenarioAllianceStratagemAction,
  useScenarioPersonalAbilityAction,
} from "@/app/actions/cheonha-mod34.actions";
import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
import type { PlayerEntity } from "@/domain/entities/game-models";
import {
  hydrateScenarioStratagemsState,
  SCENARIO_ALLIANCE_STRATAGEMS,
  SCENARIO_PERSONAL_ABILITIES,
  type ScenarioAllianceStratagemId,
  type ScenarioPersonalAbilityId,
} from "@/domain/services/cheonha-scenario-stratagems-policy";
import { soundEngine } from "../assets/sound-engine";

interface ScenarioStratagemsPanelProps {
  readonly player: PlayerEntity | null;
  readonly onNotify?: (kind: "ok" | "err", message: string) => void;
  readonly onSnapshotUpdated?: (snapshot: WorldSnapshotDto) => void;
}

/**
 * MOD-34: 시나리오 경기 동맹 계책 5종 & 난세의 봉화 개인 능력 4종 실서버 발동 패널
 */
export function ScenarioStratagemsPanel({
  player,
  onNotify,
  onSnapshotUpdated,
}: ScenarioStratagemsPanelProps) {
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const state = useMemo(
    () => hydrateScenarioStratagemsState(player?.scenarioStratagems ?? null),
    [player?.scenarioStratagems]
  );

  const handleAllianceStratagem = async (stratagemId: ScenarioAllianceStratagemId) => {
    if (busyKey) return;
    soundEngine.playClick();
    setBusyKey(`ally:${stratagemId}`);
    try {
      const res = await activateScenarioAllianceStratagemAction({ stratagemId });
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

  const handlePersonalAbility = async (abilityId: ScenarioPersonalAbilityId) => {
    if (busyKey) return;
    soundEngine.playClick();
    setBusyKey(`pers:${abilityId}`);
    try {
      const res = await useScenarioPersonalAbilityAction({ abilityId });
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

  const activeSpec = state.activeAllianceStratagemId
    ? SCENARIO_ALLIANCE_STRATAGEMS.find((s) => s.id === state.activeAllianceStratagemId) ?? null
    : null;
  const totalRemainCharges = SCENARIO_PERSONAL_ABILITIES.reduce(
    (acc, ab) => acc + (state.abilityCharges[ab.id] ?? 0),
    0
  );

  return (
    <div className="space-y-3 rounded-xl border border-[#BDA06E]/45 bg-[#111822]/95 p-3.5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700/70 pb-2">
        <div className="flex items-center gap-1.5 font-black text-[#F0D395]">
          <Flame className="h-4 w-4 text-amber-300" />
          <span>시나리오 확장 계책 · 난세의 봉화 능력 (실서버 영속)</span>
        </div>
        <span className="rounded border border-emerald-400/50 bg-emerald-950/50 px-2 py-0.5 font-mono text-[10.5px] font-bold text-emerald-200">
          전공 {Number(player?.meritPoints ?? 0).toLocaleString()} · 오늘 잔여 개인능력 {totalRemainCharges}/8회{state.sprintBoostActive ? " · 질주 활성" : ""}
        </span>
      </div>

      {/* A. 경기 전용 동맹 계책 5종 */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-1 text-[11px]">
          <span className="flex items-center gap-1 font-black text-amber-200">
            <Shield className="h-3.5 w-3.5" />
            경기 동맹 계책 5종 (동시 1개 · 전공 200 · 30분 쿨타임)
          </span>
          {activeSpec && (
            <span className="rounded border border-amber-400/60 bg-amber-950/60 px-2 py-0.5 text-[10px] font-bold text-amber-200">
              활성 중: {activeSpec.name}
            </span>
          )}
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {SCENARIO_ALLIANCE_STRATAGEMS.map((spec) => {
            const isBusy = busyKey === `ally:${spec.id}`;
            return (
              <div
                key={spec.id}
                className="flex flex-col justify-between rounded border border-slate-700/80 bg-[#0B1018] p-2.5"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-black text-white">{spec.name}</span>
                    <span className="font-mono text-[10px] text-amber-300">전공 {spec.meritCost}</span>
                  </div>
                  <p className="mt-1 text-[10.5px] leading-relaxed text-slate-300">{spec.summary}</p>
                </div>
                <button
                  type="button"
                  disabled={Boolean(busyKey)}
                  onClick={() => handleAllianceStratagem(spec.id)}
                  className="tactics-btn-gold mt-2 flex w-full items-center justify-center gap-1 rounded py-1 text-[11px] font-black disabled:opacity-50"
                >
                  <Zap className="h-3 w-3" />
                  {isBusy ? "발동 중..." : "계책 발동"}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* B. 난세의 봉화 개인 능력 4종 */}
      <div className="space-y-2 border-t border-slate-800 pt-2.5">
        <div className="flex items-center gap-1 text-[11px] font-black text-sky-200">
          <Sparkles className="h-3.5 w-3.5" />
          <span>난세의 봉화 개인 능력 4종 (일일 각 2회 실서버 충전)</span>
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {SCENARIO_PERSONAL_ABILITIES.map((ab) => {
            const remain = Math.max(0, state.abilityCharges[ab.id] ?? 0);
            const isBusy = busyKey === `pers:${ab.id}`;
            return (
              <div
                key={ab.id}
                className="flex flex-col justify-between rounded border border-sky-500/35 bg-sky-950/20 p-2.5"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-black text-sky-100">{ab.name}</span>
                    <span className="font-mono text-[10px] font-bold text-sky-300">
                      잔여 {remain}/{ab.maxDailyCharges}회
                    </span>
                  </div>
                  <p className="mt-1 text-[10.5px] leading-relaxed text-slate-300">{ab.summary}</p>
                </div>
                <button
                  type="button"
                  disabled={Boolean(busyKey) || remain <= 0}
                  onClick={() => handlePersonalAbility(ab.id)}
                  className="mt-2 w-full rounded border border-sky-400/60 bg-sky-900/70 py-1 text-[11px] font-black text-sky-100 hover:bg-sky-800 disabled:opacity-45"
                >
                  {isBusy ? "시전 중..." : remain <= 0 ? "오늘 소진 완료" : `${ab.name} 사용`}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
