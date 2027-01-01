"use client";

import { Building2, Gift, MapPin } from "lucide-react";
import type { CityEntity, PlayerFiefRelocationState } from "@/domain/entities/game-models";
import {
  ALLIANCE_CITY_RELOCATION_RADIUS,
  GREEN_TILE_DAILY_MAX,
  GREEN_TILE_GOLD_COST,
  GREEN_TILE_MERIT_REWARD,
} from "@/domain/services/cheonha-siege-and-fief-policy";
import { soundEngine } from "../assets/sound-engine";

interface AllianceFiefRelocationSectionProps {
  readonly allianceCities: ReadonlyArray<CityEntity>;
  readonly fiefState: PlayerFiefRelocationState | null;
  readonly goldBalance: number;
  readonly isPending?: boolean;
  readonly onRelocateToAllianceCity?: (cityId: string) => void;
  readonly onDonateGreenTile?: () => void;
}

/**
 * MOD-09: 《삼국지: 천하결전》 동맹 성지 6칸 내 천도 · 봉읍(封邑) 해금 · 녹와(綠瓦) 기부 섹션
 */
export function AllianceFiefRelocationSection({
  allianceCities,
  fiefState,
  goldBalance,
  isPending = false,
  onRelocateToAllianceCity,
  onDonateGreenTile,
}: AllianceFiefRelocationSectionProps) {
  const todayKey = new Date().toISOString().slice(0, 10);
  const dailyUsed =
    fiefState?.greenTileDaily?.dayKey === todayKey ? Number(fiefState.greenTileDaily.used ?? 0) : 0;
  const remainingDonations = Math.max(0, GREEN_TILE_DAILY_MAX - dailyUsed);

  return (
    <div className="space-y-2.5 rounded-[3px] border border-emerald-400/45 bg-[#111D1B]/90 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-black text-emerald-200">
          <Building2 className="h-4 w-4 text-emerald-300" />
          동맹 성지 {ALLIANCE_CITY_RELOCATION_RADIUS}칸 내 천도 · 봉읍(封邑) & 녹와 기부
        </div>
        <span className="rounded bg-emerald-950/80 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
          {fiefState?.fiefUnlocked
            ? `봉읍 활성 (${fiefState.cityName ?? "동맹 성지"})`
            : "동맹 성지 점령 후 천도 가능"}
        </span>
      </div>

      {allianceCities.length > 0 ? (
        <div className="grid gap-1.5 sm:grid-cols-2">
          {allianceCities.slice(0, 4).map((city) => (
            <button
              key={city.id}
              type="button"
              disabled={isPending || !onRelocateToAllianceCity}
              onClick={() => {
                soundEngine.playClick();
                onRelocateToAllianceCity?.(city.id);
              }}
              className="flex items-center justify-between rounded-[2px] border border-emerald-400/40 bg-emerald-950/50 px-2.5 py-1.5 text-left text-[11px] text-emerald-100 transition hover:bg-emerald-900/70 disabled:opacity-40"
            >
              <span className="flex items-center gap-1.5 font-bold">
                <MapPin className="h-3.5 w-3.5 text-emerald-300" />
                {city.name} ({city.centerQ}, {city.centerR})
              </span>
              <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-black text-emerald-200">
                봉읍 천도
              </span>
            </button>
          ))}
        </div>
      ) : (
        <p className="text-[11px] text-[#9EB0C4]">
          소속 동맹이 점령한 성지가 아직 없습니다. 성지 점령 후 6칸 이내로 천도하면 봉읍과 녹와 기부가 해금됩니다.
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-emerald-500/25 pt-2">
        <div className="text-[11px] text-[#C4D0DC]">
          <strong className="text-amber-200">녹와(綠瓦) 기부</strong>: 동전 {GREEN_TILE_GOLD_COST} → 전공 +
          {GREEN_TILE_MERIT_REWARD} · 동맹 기여 +200 (오늘 남은{" "}
          <strong className="text-emerald-300">{remainingDonations}/{GREEN_TILE_DAILY_MAX}회</strong>)
        </div>
        <button
          type="button"
          disabled={
            isPending ||
            !onDonateGreenTile ||
            !fiefState?.fiefUnlocked ||
            remainingDonations <= 0 ||
            goldBalance < GREEN_TILE_GOLD_COST
          }
          onClick={() => {
            soundEngine.playFanfare(false);
            onDonateGreenTile?.();
          }}
          className="inline-flex items-center gap-1 rounded-[2px] border border-amber-400/60 bg-amber-950/60 px-3 py-1 text-[11px] font-black text-amber-100 hover:bg-amber-900/75 disabled:opacity-40"
        >
          <Gift className="h-3.5 w-3.5 text-amber-300" />
          녹와 기부 ({GREEN_TILE_GOLD_COST})
        </button>
      </div>
    </div>
  );
}
