"use client";

import { useState } from "react";
import { Flame, Swords } from "lucide-react";
import type { PlayerBanditSubjugationState, SquadEntity } from "@/domain/entities/game-models";
import {
  BANDIT_MAX_ACCUMULATED_CHARGES,
  BANDIT_STAMINA_COST,
  BANDIT_TIERS,
  computeBanditAvailableCharges,
} from "@/domain/services/cheonha-bandit-and-profession-policy";
import { soundEngine } from "../assets/sound-engine";

interface BanditSubjugationPanelProps {
  readonly squads: ReadonlyArray<SquadEntity>;
  readonly banditState: PlayerBanditSubjugationState | null;
  readonly isPending?: boolean;
  readonly onExecuteBandit?: (squadId: string, tier: 1 | 2 | 3 | 4 | 5) => void;
}

/**
 * MOD-10: 《삼국지: 천하결전》 도적 토벌 (일 +2회 충전 · 최대 6회 누적) 실서버 패널
 */
export function BanditSubjugationPanel({
  squads,
  banditState,
  isPending = false,
  onExecuteBandit,
}: BanditSubjugationPanelProps) {
  const [selectedTier, setSelectedTier] = useState<1 | 2 | 3 | 4 | 5>(2);
  const readySquad = squads.find((s) => s.troopsCount > 0) ?? squads[0] ?? null;
  const todayKey = new Date().toISOString().slice(0, 10);
  const available = computeBanditAvailableCharges({
    storedCharges: banditState?.storedCharges,
    lastRechargeDayKey: banditState?.lastRechargeDayKey,
    todayKey,
  });
  const activeSpec = BANDIT_TIERS.find((t) => t.tier === selectedTier) ?? BANDIT_TIERS[0]!;

  return (
    <div className="space-y-2.5 rounded-[3px] border border-rose-400/45 bg-[#1B1214]/90 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-xs font-black text-rose-200">
          <Flame className="h-4 w-4 text-rose-400" />
          도적 토벌 (일 +2 충전 · 최대 {BANDIT_MAX_ACCUMULATED_CHARGES}회 누적)
        </span>
        <span className="rounded bg-rose-950/80 px-2 py-0.5 font-mono text-[10.5px] font-bold text-amber-200">
          잔여 {available}/{BANDIT_MAX_ACCUMULATED_CHARGES}회 · 누적 {banditState?.totalClears ?? 0}승
        </span>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {BANDIT_TIERS.map((tier) => (
          <button
            key={tier.tier}
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setSelectedTier(tier.tier);
            }}
            className={`rounded-[2px] border px-2 py-1 text-[10.5px] font-bold transition ${
              selectedTier === tier.tier
                ? "border-rose-300 bg-rose-500/25 text-rose-100"
                : "border-[#BDA06E]/30 bg-[#11151E] text-[#B8C4D4] hover:border-rose-400/50"
            }`}
          >
            {tier.name} (권장 Lv.{tier.recommendedLevel})
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-rose-400/20 pt-2 text-[11px]">
        <div className="text-[#D5DCE6]">
          보상: 4대 자원 <strong className="text-emerald-300">+{activeSpec.resourceEach.toLocaleString()}</strong> · 동전{" "}
          <strong className="text-amber-300">+{activeSpec.goldReward.toLocaleString()}</strong> · EXP{" "}
          <strong className="text-sky-300">+{activeSpec.generalExpReward.toLocaleString()}</strong> · 체력 -{BANDIT_STAMINA_COST}
        </div>
        <button
          type="button"
          disabled={isPending || !onExecuteBandit || !readySquad || available <= 0}
          onClick={() => {
            if (!readySquad) return;
            soundEngine.playFanfare(false);
            onExecuteBandit?.(readySquad.id, selectedTier);
          }}
          className="inline-flex items-center gap-1 rounded-[2px] border border-rose-300/70 bg-rose-600/30 px-3 py-1 text-[11px] font-black text-rose-100 hover:bg-rose-500/45 disabled:opacity-40"
        >
          <Swords className="h-3.5 w-3.5" />
          실서버 토벌 출진 ({readySquad?.name ?? "부대 없음"})
        </button>
      </div>
    </div>
  );
}
