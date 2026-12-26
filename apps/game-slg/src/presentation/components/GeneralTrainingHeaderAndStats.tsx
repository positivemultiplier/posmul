"use client";

import { useState } from "react";
import { ArrowLeftRight, Minus, Plus, Shield, Sparkles, Swords, Wind, Zap } from "lucide-react";
import type { GeneralEntity, PlayerGeneralEntity } from "@/domain/entities/game-models";
import { soundEngine } from "../assets/sound-engine";

interface EquipBonusSummary {
  readonly mightBonus: number;
  readonly intellectBonus: number;
  readonly leadershipBonus: number;
  readonly speedBonus: number;
}

interface GeneralTrainingHeaderAndStatsProps {
  readonly current: PlayerGeneralEntity;
  readonly generals: ReadonlyArray<PlayerGeneralEntity>;
  readonly equipBonus: EquipBonusSummary;
  readonly availPts: number;
  readonly addMight: number;
  readonly addIntellect: number;
  readonly addLeadership: number;
  readonly addSpeed: number;
  readonly isPending: boolean;
  readonly onChangeAddMight: (updater: (prev: number) => number) => void;
  readonly onChangeAddIntellect: (updater: (prev: number) => number) => void;
  readonly onChangeAddLeadership: (updater: (prev: number) => number) => void;
  readonly onChangeAddSpeed: (updater: (prev: number) => number) => void;
  readonly onAutoAllocate?: () => void;
  readonly onSwapGeneralLevels?: (sourcePgId: string, targetPgId: string) => void;
}

const FACTION_SEAL: Readonly<
  Record<GeneralEntity["faction"], { readonly label: string; readonly cls: string }>
> = {
  SHU: { label: "촉", cls: "border-emerald-400/70 bg-emerald-950/80 text-emerald-200" },
  WEI: { label: "위", cls: "border-sky-400/70 bg-sky-950/80 text-sky-200" },
  WU: { label: "오", cls: "border-rose-400/70 bg-rose-950/80 text-rose-200" },
  QUN: { label: "군", cls: "border-violet-400/70 bg-violet-950/80 text-violet-200" },
};

/**
 * 《삼국지: 천하결전》 무장 상세(武将详情) 우측 상단 1초 요약 헤더 + 2×2 기본 속성·배점 그리드
 * - Lv · 체력 · EXP 바 · 1클릭 무손실 레벨 치환 토글
 * - 무력/지력/통솔/선공 2×2 그리드 + 녹색 성장률(+X.XX) + 장비 보너스 + 즉시 [+] / [-] 배점
 */
export function GeneralTrainingHeaderAndStats({
  current,
  generals,
  equipBonus,
  availPts,
  addMight,
  addIntellect,
  addLeadership,
  addSpeed,
  isPending,
  onChangeAddMight,
  onChangeAddIntellect,
  onChangeAddLeadership,
  onChangeAddSpeed,
  onAutoAllocate,
  onSwapGeneralLevels,
}: GeneralTrainingHeaderAndStatsProps) {
  const [swapOpen, setSwapOpen] = useState(false);
  const [swapTargetPgId, setSwapTargetPgId] = useState("");

  const fac = FACTION_SEAL[current.general.faction];
  const stamina = Math.max(0, Math.min(100, current.stamina ?? 100));
  const nextExp = Math.max(250, current.level * 250);
  const expPct = Math.min(100, Math.round(((current.exp ?? 0) / nextExp) * 100));

  const mightGrowth = (current.general.might * 0.021).toFixed(2);
  const intGrowth = (current.general.intellect * 0.02).toFixed(2);
  const ldrGrowth = (current.general.leadership * 0.022).toFixed(2);
  const spdGrowth = (current.general.speed * 0.019).toFixed(2);

  const statRows = [
    {
      key: "might",
      label: "무력",
      icon: Swords,
      iconTone: "text-rose-300",
      base: current.general.might,
      bonus: current.bonusMight ?? 0,
      growth: mightGrowth,
      eq: equipBonus.mightBonus,
      add: addMight,
      set: onChangeAddMight,
    },
    {
      key: "intellect",
      label: "지력",
      icon: Sparkles,
      iconTone: "text-sky-300",
      base: current.general.intellect,
      bonus: current.bonusIntellect ?? 0,
      growth: intGrowth,
      eq: equipBonus.intellectBonus,
      add: addIntellect,
      set: onChangeAddIntellect,
    },
    {
      key: "leadership",
      label: "통솔",
      icon: Shield,
      iconTone: "text-amber-300",
      base: current.general.leadership,
      bonus: current.bonusLeadership ?? 0,
      growth: ldrGrowth,
      eq: equipBonus.leadershipBonus,
      add: addLeadership,
      set: onChangeAddLeadership,
    },
    {
      key: "speed",
      label: "선공",
      icon: Wind,
      iconTone: "text-emerald-300",
      base: current.general.speed,
      bonus: current.bonusSpeed ?? 0,
      growth: spdGrowth,
      eq: equipBonus.speedBonus,
      add: addSpeed,
      set: onChangeAddSpeed,
    },
  ] as const;

  const canSwap = Boolean(onSwapGeneralLevels && generals.length >= 2);

  return (
    <div className="space-y-2.5 rounded-[2px] border border-[#BDA06E]/50 bg-[#141B24] p-3">
      {/* 1초 요약 헤더: 진영 인장 · 레벨 · 체력/EXP 바 · 무손실 치환 토글 */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#3E4C5C]/70 pb-2">
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex h-6 w-6 items-center justify-center rounded-full border text-[11px] font-black ${fac.cls}`}
          >
            {fac.label}
          </span>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-sm font-black text-[#FFF7E2]">{current.general.name}</span>
              <span className="rounded-[2px] border border-[#DFC186]/60 bg-[#2B251A] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#F0D395]">
                Lv.{current.level}
              </span>
              {current.isAwakened && (
                <span className="rounded-[2px] border border-amber-300/60 bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-200">
                  각성
                </span>
              )}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-3 text-[10px] text-[#AEB9C6]">
              <div className="flex items-center gap-1.5">
                <span>체력</span>
                <div className="h-1.5 w-16 overflow-hidden rounded-full bg-[#0C1118]">
                  <div
                    className="h-full bg-gradient-to-r from-emerald-500 to-emerald-300"
                    style={{ width: `${stamina}%` }}
                  />
                </div>
                <span className="font-mono font-bold text-emerald-300">{stamina}/100</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span>EXP</span>
                <div className="h-1.5 w-16 overflow-hidden rounded-full bg-[#0C1118]">
                  <div
                    className="h-full bg-gradient-to-r from-[#BDA06E] to-[#F0D395]"
                    style={{ width: `${expPct}%` }}
                  />
                </div>
                <span className="font-mono text-[#DFC186]">{expPct}%</span>
              </div>
            </div>
          </div>
        </div>

        {canSwap && (
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setSwapOpen((prev) => !prev);
            }}
            className={`inline-flex items-center gap-1 rounded-[2px] border px-2 py-1 text-[10.5px] font-bold transition ${
              swapOpen
                ? "border-emerald-300 bg-emerald-500/25 text-emerald-100"
                : "border-emerald-400/50 bg-emerald-950/50 text-emerald-200 hover:bg-emerald-900/60"
            }`}
          >
            <ArrowLeftRight className="h-3 w-3" />
            무손실 치환
          </button>
        )}
      </div>

      {/* 접이식 0손실 레벨 치환 바 */}
      {canSwap && swapOpen && onSwapGeneralLevels && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[2px] border border-emerald-400/40 bg-emerald-950/35 px-2.5 py-1.5 text-[11px]">
          <span className="font-bold text-emerald-200">
            Lv.{current.level} {current.general.name} ↔ 레벨·경험치 0손실 교환
          </span>
          <div className="flex items-center gap-1.5">
            <select
              value={swapTargetPgId}
              onChange={(e) => setSwapTargetPgId(e.target.value)}
              className="rounded-[2px] border border-[#4A5B6E] bg-[#161E27] px-2 py-1 text-[11px] text-[#EFE7D6]"
            >
              <option value="">대상 무장 선택</option>
              {generals
                .filter((pg) => pg.id !== current.id)
                .map((pg) => (
                  <option key={pg.id} value={pg.id}>
                    Lv.{pg.level} {pg.general.name}
                  </option>
                ))}
            </select>
            <button
              type="button"
              disabled={!swapTargetPgId || isPending}
              onClick={() => {
                if (!swapTargetPgId) return;
                soundEngine.playFanfare(false);
                onSwapGeneralLevels(current.id, swapTargetPgId);
                setSwapTargetPgId("");
                setSwapOpen(false);
              }}
              className="rounded-[2px] border border-emerald-400/70 bg-emerald-500/25 px-2.5 py-1 text-[11px] font-black text-emerald-100 hover:bg-emerald-500/40 disabled:opacity-40"
            >
              즉시 치환
            </button>
          </div>
        </div>
      )}

      {/* 기본 속성 2×2 그리드 + 녹색 성장률 + 원클릭 추천 배점 */}
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs">
          <span className="flex items-center gap-1 font-bold text-[#F0D395]">
            <Zap className="h-3.5 w-3.5 text-[#DFC186]" />
            기본 속성 · 배점
          </span>
          <div className="flex items-center gap-1.5">
            <span
              className={`rounded-[2px] border px-1.5 py-0.5 font-mono text-[10.5px] font-bold ${
                availPts > 0
                  ? "border-emerald-400/60 bg-emerald-950/60 text-emerald-200"
                  : "border-[#4A5B6E]/60 bg-[#1B232D] text-[#9EB0C4]"
              }`}
            >
              잔여 {availPts}pt
            </span>
            {onAutoAllocate && availPts > 0 && (
              <button
                type="button"
                disabled={isPending}
                onClick={() => {
                  soundEngine.playClick();
                  onAutoAllocate();
                }}
                className="rounded-[2px] border border-amber-300/70 bg-amber-500/20 px-2 py-0.5 text-[10.5px] font-black text-amber-100 hover:bg-amber-500/35 disabled:opacity-40"
              >
                ⚡ 추천 배점
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1.5 text-xs">
          {statRows.map((s) => {
            const Icon = s.icon;
            return (
              <div
                key={s.key}
                className="flex items-center justify-between rounded-[2px] border border-[#3E4C5C] bg-[#1A222C] px-2 py-1.5"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1">
                    <Icon className={`h-3 w-3 shrink-0 ${s.iconTone}`} />
                    <span className="text-[11px] text-[#C4D0DC]">{s.label}</span>
                    <span className="font-mono text-xs font-black text-[#FFF7E2]">
                      {s.base + s.bonus}
                    </span>
                    <span className="font-mono text-[9.5px] text-emerald-300/90">
                      (+{s.growth})
                    </span>
                  </div>
                  {(s.eq > 0 || s.add > 0) && (
                    <div className="mt-0.5 flex items-center gap-1.5 pl-4 font-mono text-[9.5px]">
                      {s.eq > 0 && <span className="text-[#DFC186]">장비+{s.eq}</span>}
                      {s.add > 0 && <span className="font-bold text-emerald-300">배점+{s.add}</span>}
                    </div>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  {s.add > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        s.set((v) => Math.max(0, v - 1));
                      }}
                      aria-label={`${s.label} 배점 감소`}
                      className="flex h-5 w-5 items-center justify-center rounded-[2px] border border-[#536478] bg-[#131920] text-[#C4D0DC] hover:border-[#DFC186]"
                    >
                      <Minus className="h-2.5 w-2.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={availPts <= 0}
                    onClick={() => {
                      soundEngine.playClick();
                      s.set((v) => v + 1);
                    }}
                    aria-label={`${s.label} 배점 증가`}
                    className="flex h-5 w-5 items-center justify-center rounded-[2px] border border-[#DFC186]/70 bg-[#2D271C] text-[#F0D395] hover:bg-[#3D3526] disabled:opacity-30"
                  >
                    <Plus className="h-3 w-3" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
