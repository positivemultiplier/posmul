"use client";

import { useState } from "react";
import { ShieldAlert, Sparkles } from "lucide-react";
import {
  getTileProsperityBonus,
  TILE_GARRISON_PRESETS,
} from "@/domain/services/tile-defender-tiers";
import { TROOP_LABELS } from "@/domain/value-objects/troop-type";
import { soundEngine } from "../assets/sound-engine";

type TierFilter = "ALL" | "MID" | "HIGH" | "ELITE";

const TIER_FILTERS: ReadonlyArray<{ readonly id: TierFilter; readonly label: string }> = [
  { id: "ALL", label: "전체 (Lv.4~12)" },
  { id: "MID", label: "Lv.4~6 중급" },
  { id: "HIGH", label: "Lv.7~8 고급" },
  { id: "ELITE", label: "Lv.9~12 최상급" },
];

/**
 * 《삼국지: 천하결전》 공식 카페 #4556 · #4578 기반 토지 개척 난이도표
 * - 쉬움(첫 개척 추천) / 보통 / 어려움(우회 권장) 수비군 조합 · 권장 덱 · 상성 · 개척 팁
 */
export function PioneeringDifficultyTableTab() {
  const [tier, setTier] = useState<TierFilter>("ALL");

  const filtered = TILE_GARRISON_PRESETS.filter((p) => {
    if (tier === "MID") return p.minLevel === 4;
    if (tier === "HIGH") return p.minLevel === 7;
    if (tier === "ELITE") return p.minLevel === 9;
    return true;
  });

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-emerald-400/45 bg-[#121F22] px-3 py-2">
        <div>
          <div className="flex items-center gap-1.5 font-black text-emerald-200">
            <Sparkles className="h-3.5 w-3.5 text-amber-300" />
            <span>공식 토지 개척 난이도표 (#4556 · #4578)</span>
          </div>
          <p className="mt-0.5 text-[10.5px] text-slate-300">
            초반 개척은 <strong>전멸 방지 &amp; 저손실 레벨업</strong>이 핵심! 정찰 후{" "}
            <span className="font-bold text-emerald-300">쉬움(0.90x)</span> 수비군부터 우선 공략하세요.
          </p>
        </div>
        <div className="flex flex-wrap gap-1">
          {TIER_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setTier(f.id);
              }}
              className={`rounded border px-2 py-0.5 text-[10px] font-black transition ${
                tier === f.id
                  ? "border-emerald-300 bg-emerald-500/25 text-emerald-100"
                  : "border-slate-600/70 bg-slate-900/70 text-slate-300 hover:text-white"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {filtered.map((preset) => {
          const isEasy = preset.difficulty === "EASY";
          const isHard = preset.difficulty === "HARD";
          const cardCls = isEasy
            ? "border-emerald-400/50 bg-[#101E1C]"
            : isHard
              ? "border-rose-400/50 bg-[#201318]"
              : "border-amber-400/45 bg-[#1D1A12]";
          const badgeCls = isEasy
            ? "border-emerald-400/60 bg-emerald-950/85 text-emerald-200"
            : isHard
              ? "border-rose-400/60 bg-rose-950/85 text-rose-200"
              : "border-amber-400/60 bg-amber-950/85 text-amber-200";
          const prosperity = getTileProsperityBonus(preset.minLevel);

          return (
            <div key={preset.id} className={`flex flex-col justify-between rounded border p-2.5 ${cardCls}`}>
              <div>
                <div className="flex items-center justify-between gap-1">
                  <span className="rounded bg-black/45 px-1.5 py-0.5 font-mono text-[10px] font-black text-[#F5D68E]">
                    Lv.{preset.minLevel}~{preset.maxLevel}
                  </span>
                  <span className={`rounded border px-1.5 py-0.5 text-[9.5px] font-black ${badgeCls}`}>
                    {preset.difficultyLabel}
                  </span>
                </div>
                <div className="mt-1.5 text-[11.5px] font-black text-[#FFF7E2]">
                  {preset.defenderLineup}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-1 text-[10px]">
                  <span className="rounded bg-slate-800/90 px-1.5 py-0.5 text-slate-200">
                    수비: {TROOP_LABELS[preset.troopType]}
                  </span>
                  <span className="rounded bg-sky-950/85 px-1.5 py-0.5 font-bold text-sky-200">
                    추천 상성: {TROOP_LABELS[preset.counterTroop]}
                  </span>
                  <span className="rounded bg-black/35 px-1.5 py-0.5 font-mono text-amber-200">
                    ×{preset.powerModifier.toFixed(2)}
                  </span>
                </div>
                <p className="mt-1.5 text-[10.5px] leading-snug text-slate-300">
                  {preset.tacticalTip}
                </p>
              </div>
              <div className="mt-2 space-y-0.5 border-t border-white/10 pt-1.5 text-[10px]">
                <div className="flex items-center justify-between text-slate-300">
                  <span>권장 레벨</span>
                  <strong className="font-mono text-[#FEF08A]">{preset.recommendedLevel}</strong>
                </div>
                <div className="flex items-center justify-between gap-1 text-slate-300">
                  <span className="shrink-0">추천 덱</span>
                  <strong className="truncate text-emerald-200">{preset.recommendedDeck}</strong>
                </div>
                <div className="flex items-center justify-between text-slate-400">
                  <span>번영도(Lv.{preset.minLevel} 기준)</span>
                  <span className="font-mono text-amber-200">+{prosperity}</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex items-center gap-2 rounded border border-amber-400/35 bg-[#171B24] px-3 py-2 text-[10.5px] text-slate-300">
        <ShieldAlert className="h-4 w-4 shrink-0 text-amber-300" />
        <span>
          <strong>개척 실전 팁:</strong> Lv.4~6 구간은 내성 토지(무손실 둔전)를 먼저 확보한 뒤 외부 토지에 도전하면 예비병 소모를 절반 이하로 줄일 수 있습니다.
        </span>
      </div>
    </div>
  );
}
