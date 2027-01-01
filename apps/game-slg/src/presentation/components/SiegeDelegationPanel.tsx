"use client";

import { useState } from "react";
import { CalendarClock, ShieldCheck, Trash2, Users } from "lucide-react";
import type {
  CityEntity,
  PlayerSiegeDelegationState,
  SquadEntity,
} from "@/domain/entities/game-models";
import { SIEGE_AUTO_MARCH_LEAD_MINUTES } from "@/domain/services/cheonha-siege-and-fief-policy";
import { soundEngine } from "../assets/sound-engine";

interface SiegeDelegationPanelProps {
  readonly cities: ReadonlyArray<CityEntity>;
  readonly squads: ReadonlyArray<SquadEntity>;
  readonly activeDelegation: PlayerSiegeDelegationState | null;
  readonly isPending?: boolean;
  readonly onSaveSiegeDelegation?: (input: {
    readonly cityId: string;
    readonly delayMinutes: number;
    readonly squadIds: ReadonlyArray<string>;
    readonly garrisonDelegated: boolean;
    readonly recruitDelegated: boolean;
  }) => void;
  readonly onCancelSiegeDelegation?: () => void;
}

const DELAY_PRESETS = [
  { minutes: 60, label: "+1시간" },
  { minutes: 120, label: "+2시간" },
  { minutes: 180, label: "+3시간" },
] as const;

/**
 * MOD-09: 《삼국지: 천하결전》 예약 공성(60분 전 자동 출진·자동 공성) & 부대/징병 위탁 실서버 패널
 */
export function SiegeDelegationPanel({
  cities,
  squads,
  activeDelegation,
  isPending = false,
  onSaveSiegeDelegation,
  onCancelSiegeDelegation,
}: SiegeDelegationPanelProps) {
  const [cityId, setCityId] = useState<string>(activeDelegation?.cityId ?? cities[0]?.id ?? "");
  const [delayMinutes, setDelayMinutes] = useState<number>(60);
  const [garrisonDelegated, setGarrisonDelegated] = useState<boolean>(
    activeDelegation?.garrisonDelegated ?? true
  );
  const [recruitDelegated, setRecruitDelegated] = useState<boolean>(
    activeDelegation?.recruitDelegated ?? true
  );

  const selectedSquadIds = squads.slice(0, 2).map((s) => s.id);

  return (
    <div className="space-y-2.5 rounded-[3px] border border-amber-400/50 bg-[#181511]/95 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-black text-amber-200">
          <CalendarClock className="h-4 w-4 text-amber-300" />
          예약 공성 ({SIEGE_AUTO_MARCH_LEAD_MINUTES}분 전 자동 출진) · 부대/징병 위탁
        </div>
        {activeDelegation && (
          <span className="inline-flex items-center gap-1 rounded bg-emerald-950/80 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
            <ShieldCheck className="h-3 w-3" />
            {activeDelegation.cityName} 예약 활성
          </span>
        )}
      </div>

      {activeDelegation ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[2px] border border-emerald-400/40 bg-emerald-950/35 px-3 py-2 text-[11px] text-emerald-100">
          <div className="space-y-0.5">
            <div className="font-bold">
              🎯 {activeDelegation.cityName} ({activeDelegation.cityQ}, {activeDelegation.cityR}) · 부대{" "}
              {activeDelegation.squadIds.length}개 예약
            </div>
            <div className="text-[10.5px] text-emerald-200/85">
              {activeDelegation.garrisonDelegated ? "✔ 부대 위탁(자동 참전)" : "부대 위탁 꺼짐"} ·{" "}
              {activeDelegation.recruitDelegated ? "✔ 징병 위탁(예비군 자동 충원)" : "징병 위탁 꺼짐"}
            </div>
          </div>
          <button
            type="button"
            disabled={isPending || !onCancelSiegeDelegation}
            onClick={() => {
              soundEngine.playClick();
              onCancelSiegeDelegation?.();
            }}
            className="inline-flex items-center gap-1 rounded-[2px] border border-rose-400/60 bg-rose-950/70 px-2.5 py-1 text-[10.5px] font-bold text-rose-200 hover:bg-rose-900/80 disabled:opacity-40"
          >
            <Trash2 className="h-3 w-3" />
            예약 해제
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <select
              value={cityId}
              onChange={(e) => setCityId(e.target.value)}
              className="rounded-[2px] border border-[#BDA06E]/50 bg-[#0E131B] px-2 py-1 text-xs font-bold text-[#FFF7E2]"
            >
              {cities.slice(0, 12).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} (T{c.tier} · {c.centerQ},{c.centerR})
                </option>
              ))}
            </select>
            <div className="flex items-center gap-1">
              {DELAY_PRESETS.map((p) => (
                <button
                  key={p.minutes}
                  type="button"
                  onClick={() => setDelayMinutes(p.minutes)}
                  className={`rounded-[2px] border px-2 py-1 text-[10.5px] font-bold ${
                    delayMinutes === p.minutes
                      ? "border-amber-300 bg-amber-500/25 text-amber-100"
                      : "border-[#BDA06E]/35 bg-[#0E131B] text-[#B8C4D4]"
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="flex flex-wrap items-center gap-3 text-[#D6DEE8]">
              <label className="flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={garrisonDelegated}
                  onChange={(e) => setGarrisonDelegated(e.target.checked)}
                />
                <span>부대 위탁 (자동 공성)</span>
              </label>
              <label className="flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={recruitDelegated}
                  onChange={(e) => setRecruitDelegated(e.target.checked)}
                />
                <span>징병 위탁 (자동 보충)</span>
              </label>
            </div>
            <button
              type="button"
              disabled={isPending || !onSaveSiegeDelegation || !cityId || selectedSquadIds.length === 0}
              onClick={() => {
                soundEngine.playFanfare(false);
                onSaveSiegeDelegation?.({
                  cityId,
                  delayMinutes,
                  squadIds: selectedSquadIds,
                  garrisonDelegated,
                  recruitDelegated,
                });
              }}
              className="inline-flex items-center gap-1 rounded-[2px] border border-amber-300/70 bg-amber-500/25 px-3 py-1 text-[11px] font-black text-amber-100 hover:bg-amber-500/40 disabled:opacity-40"
            >
              <Users className="h-3.5 w-3.5" />
              실서버 예약 공성 등록 ({selectedSquadIds.length}부대)
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
