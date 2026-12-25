"use client";

import { useState } from "react";
import { ShieldAlert, Sparkles } from "lucide-react";
import {
  evaluateStatusCombatModifiers,
  OFFICIAL_BUFF_CATALOG,
  OFFICIAL_DEBUFF_CATALOG,
  OFFICIAL_TACTIC_EXECUTION_ORDER,
  type CheongyeolBuffId,
  type CheongyeolDebuffId,
} from "@/domain/services/cheongyeol-status-effects";

/**
 * 《삼국지: 천하결전》 공식 전법 발동 순서 5단계 · 제어/디버프 11종 · 버프 9종 인터랙티브 도감
 */
export function StatusEffectsCodexPanel() {
  const [activeDebuffs, setActiveDebuffs] = useState<CheongyeolDebuffId[]>(["WEAKEN"]);
  const [activeBuffs, setActiveBuffs] = useState<CheongyeolBuffId[]>(["CRIT_WEAPON", "DOUBLE_STRIKE"]);

  const toggleDebuff = (id: CheongyeolDebuffId) => {
    setActiveDebuffs((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };
  const toggleBuff = (id: CheongyeolBuffId) => {
    setActiveBuffs((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const sim = evaluateStatusCombatModifiers({
    debuffs: activeDebuffs,
    buffs: activeBuffs,
    damageType: "WEAPON",
  });

  return (
    <div className="space-y-3 rounded-[3px] border border-[#BDA06E]/45 bg-[#121923] p-3 text-[11px]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#465567]/50 pb-2">
        <span className="flex items-center gap-1.5 font-black text-[#FFF7E2]">
          <Sparkles className="h-4 w-4 text-[#F0D395]" />
          천하결전 공식 전투 명사 백과 (디버프 11종 · 버프 9종 · 발동 우선순위)
        </span>
        <span className="font-mono text-[10px] text-emerald-300">
          출력배율 ×{sim.outgoingDamageMult} · 피격 ×{sim.incomingDamageMult} · 평타 {sim.normalAttackCount}회 · 회복 ×{sim.healingMult}
        </span>
      </div>

      {/* 공식 전법 발동 순서 5단계 */}
      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-5">
        {OFFICIAL_TACTIC_EXECUTION_ORDER.map((o) => (
          <div key={o.step} className="rounded border border-[#465567]/60 bg-[#161F2A] p-2">
            <div className="text-[10px] font-black text-[#F0D395]">
              {o.step}. {o.phase}
            </div>
            <p className="mt-0.5 text-[9.5px] leading-snug text-slate-300">{o.detail}</p>
          </div>
        ))}
      </div>

      {/* 제어·디버프 11종 */}
      <div>
        <div className="mb-1.5 flex items-center gap-1 text-[10.5px] font-bold text-rose-300">
          <ShieldAlert className="h-3.5 w-3.5" /> 제어 · 디버프 11종 (클릭하여 전투 배율 시뮬레이션)
        </div>
        <div className="flex flex-wrap gap-1.5">
          {OFFICIAL_DEBUFF_CATALOG.map((d) => {
            const on = activeDebuffs.includes(d.id as CheongyeolDebuffId);
            return (
              <button
                key={d.id}
                type="button"
                onClick={() => toggleDebuff(d.id as CheongyeolDebuffId)}
                title={d.shortRule}
                className={`rounded border px-2 py-1 text-[10px] transition ${
                  on
                    ? "border-rose-400 bg-rose-950/70 font-bold text-rose-100"
                    : "border-[#465567]/60 bg-[#161E29] text-slate-300 hover:border-rose-400/50"
                }`}
              >
                {d.name} <span className="text-[9px] opacity-80">({d.numericEffect})</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 버프 9종 */}
      <div>
        <div className="mb-1.5 text-[10.5px] font-bold text-emerald-300">
          전투 버프 9종 (클릭하여 시뮬레이션 조합)
        </div>
        <div className="flex flex-wrap gap-1.5">
          {OFFICIAL_BUFF_CATALOG.map((b) => {
            const on = activeBuffs.includes(b.id as CheongyeolBuffId);
            return (
              <button
                key={b.id}
                type="button"
                onClick={() => toggleBuff(b.id as CheongyeolBuffId)}
                title={b.shortRule}
                className={`rounded border px-2 py-1 text-[10px] transition ${
                  on
                    ? "border-emerald-400 bg-emerald-950/70 font-bold text-emerald-100"
                    : "border-[#465567]/60 bg-[#161E29] text-slate-300 hover:border-emerald-400/50"
                }`}
              >
                {b.name} <span className="text-[9px] opacity-80">({b.numericEffect})</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
