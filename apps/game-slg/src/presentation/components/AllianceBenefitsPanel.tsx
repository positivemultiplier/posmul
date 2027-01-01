"use client";

import { Coins, Gift, Trophy } from "lucide-react";
import type { CityEntity, PlayerAllianceBenefitsState } from "@/domain/entities/game-models";
import { evaluateAllianceDailyStipend } from "@/domain/services/cheonha-alliance-benefits-policy";
import { soundEngine } from "../assets/sound-engine";

interface AllianceBenefitsPanelProps {
  readonly allianceCities: ReadonlyArray<CityEntity>;
  readonly benefitsState: PlayerAllianceBenefitsState | null;
  readonly isPending?: boolean;
  readonly onClaimDailyStipend?: () => void;
  readonly onClaimCityReward?: (cityId: string) => void;
}

/**
 * MOD-11: 《삼국지: 천하결전》 동맹 혜택 (일일 봉록 · 성지 점령 보상) 실서버 패널
 */
export function AllianceBenefitsPanel({
  allianceCities,
  benefitsState,
  isPending = false,
  onClaimDailyStipend,
  onClaimCityReward,
}: AllianceBenefitsPanelProps) {
  const todayKey = new Date().toISOString().slice(0, 10);
  const stipend = evaluateAllianceDailyStipend({
    inAlliance: true,
    allianceCities,
    lastStipendDayKey: benefitsState?.lastStipendDayKey,
    todayKey,
  });
  const claimedSet = new Set(benefitsState?.claimedCityRewardIds ?? []);

  return (
    <div className="space-y-2.5 rounded-xl border border-amber-400/45 bg-[#171510]/95 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-black text-amber-200">
          <Coins className="h-4 w-4 text-amber-300" />
          동맹 혜택 · 일일 봉록 & 성지 점령 보상
        </div>
        <button
          type="button"
          disabled={isPending || !onClaimDailyStipend || !stipend.canClaim}
          onClick={() => {
            soundEngine.playFanfare(false);
            onClaimDailyStipend?.();
          }}
          className="inline-flex items-center gap-1 rounded-[2px] border border-amber-300/70 bg-amber-500/25 px-3 py-1 text-[11px] font-black text-amber-100 hover:bg-amber-500/40 disabled:opacity-40"
        >
          <Gift className="h-3.5 w-3.5" />
          {stipend.alreadyClaimedToday ? "오늘 봉록 수령 완료" : "일일 봉록 수령"}
        </button>
      </div>

      <p className="text-[11px] text-[#D8DEE9]">{stipend.summaryLabel}</p>

      {allianceCities.length > 0 && (
        <div className="space-y-1 border-t border-amber-400/20 pt-2">
          <div className="flex items-center gap-1 text-[10.5px] font-bold text-emerald-300">
            <Trophy className="h-3.5 w-3.5" />
            동맹 점령 성지 기념 보상 (성지별 1회)
          </div>
          <div className="grid gap-1.5 sm:grid-cols-2">
            {allianceCities.slice(0, 6).map((city) => {
              const claimed = claimedSet.has(city.id);
              return (
                <div
                  key={city.id}
                  className="flex items-center justify-between rounded-[2px] border border-emerald-400/30 bg-emerald-950/35 px-2.5 py-1.5 text-[11px]"
                >
                  <span className="font-bold text-emerald-100">
                    {city.name} (T{city.tier})
                  </span>
                  <button
                    type="button"
                    disabled={isPending || !onClaimCityReward || claimed}
                    onClick={() => {
                      soundEngine.playFanfare(false);
                      onClaimCityReward?.(city.id);
                    }}
                    className="rounded-[2px] border border-amber-400/60 bg-amber-950/60 px-2 py-0.5 text-[10px] font-black text-amber-100 hover:bg-amber-900/75 disabled:opacity-40"
                  >
                    {claimed ? "수령 완료" : "보상 수령"}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
