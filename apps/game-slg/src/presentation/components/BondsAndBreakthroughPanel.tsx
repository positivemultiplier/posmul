"use client";

import { useState } from "react";
import { Flame, Link2, Zap } from "lucide-react";
import {
  evaluateGeneralBreakthroughAndAwakening,
  evaluateInitiativeOrderChance,
  OFFICIAL_HISTORICAL_BONDS,
} from "@/domain/services/cheongyeol-bonds-and-breakthrough";

/**
 * 《삼국지: 천하결전》 공식 역사 인연(연분) 12종 · 무장 1~5홍성 돌파/Lv.20 각성 · 선공 70초과 확정선행 계산기
 */
export function BondsAndBreakthroughPanel() {
  const [redStars, setRedStars] = useState<number>(3);
  const [level, setLevel] = useState<number>(20);
  const [myInit, setMyInit] = useState<number>(175);
  const [enemyInit, setEnemyInit] = useState<number>(100);

  const bt = evaluateGeneralBreakthroughAndAwakening({
    level,
    redStars,
    isAwakened: level >= 20,
  });
  const initEval = evaluateInitiativeOrderChance(myInit, enemyInit);

  return (
    <div className="space-y-3 rounded-[3px] border border-[#BDA06E]/45 bg-[#121923] p-3 text-[11px]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#465567]/50 pb-2">
        <span className="flex items-center gap-1.5 font-black text-[#F0D395]">
          <Link2 className="h-4 w-4" />
          천하결전 공식 역사 인연(연분) 12종 · 1~5홍성 돌파 · Lv.20 각성 · 선공 70초과 확정선행
        </span>
      </div>

      {/* 돌파/각성 + 선공 70초과 계산 바 */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <div className="rounded border border-amber-400/35 bg-amber-950/20 p-2.5">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1 font-bold text-amber-200">
              <Flame className="h-3.5 w-3.5" /> 홍성 돌파 · Lv.20 각성
            </span>
            <div className="flex items-center gap-1.5 text-[10px]">
              <select
                value={redStars}
                onChange={(e) => setRedStars(Number(e.target.value))}
                className="rounded border border-[#465567] bg-[#161F2A] px-1.5 py-0.5 text-white"
              >
                {[0, 1, 2, 3, 4, 5].map((s) => (
                  <option key={s} value={s}>
                    {s}홍성
                  </option>
                ))}
              </select>
              <select
                value={level}
                onChange={(e) => setLevel(Number(e.target.value))}
                className="rounded border border-[#465567] bg-[#161F2A] px-1.5 py-0.5 text-white"
              >
                {[10, 15, 20, 30, 40].map((lv) => (
                  <option key={lv} value={lv}>
                    Lv.{lv}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <p className="mt-1.5 text-[10px] text-slate-200">
            자유 스탯 <strong>+{bt.extraFreeStatPoints}pt</strong> · 피해 증감{" "}
            <strong>±{bt.damageDealtBonusPct}%</strong> · 전법 슬롯{" "}
            <strong className="text-emerald-300">{bt.tacticSlotsUnlocked}칸</strong>{" "}
            {bt.canAwaken ? "(각성 해금)" : "(Lv.20 각성 필요)"}
          </p>
        </div>

        <div className="rounded border border-sky-400/35 bg-sky-950/20 p-2.5">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1 font-bold text-sky-200">
              <Zap className="h-3.5 w-3.5" /> 선공 행동 순서 (차이 &gt;70 확정)
            </span>
            <div className="flex items-center gap-1 text-[10px]">
              <input
                type="number"
                value={myInit}
                onChange={(e) => setMyInit(Number(e.target.value))}
                className="w-12 rounded border border-[#465567] bg-[#161F2A] px-1 py-0.5 font-mono text-white"
              />
              <span>vs</span>
              <input
                type="number"
                value={enemyInit}
                onChange={(e) => setEnemyInit(Number(e.target.value))}
                className="w-12 rounded border border-[#465567] bg-[#161F2A] px-1 py-0.5 font-mono text-white"
              />
            </div>
          </div>
          <p className="mt-1.5 font-mono text-[10px] text-emerald-300">{initEval.ruleLabel}</p>
        </div>
      </div>

      {/* 공식 역사 인연 12종 그리드 */}
      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
        {OFFICIAL_HISTORICAL_BONDS.map((b) => (
          <div key={b.id} className="rounded border border-[#465567]/60 bg-[#151D27] p-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-[#FFF7E2]">{b.name}</span>
              <span className="text-[9.5px] text-amber-300">{b.minRequired}인 발동</span>
            </div>
            <p className="mt-0.5 text-[9.5px] text-sky-200">{b.members.join(" · ")}</p>
            <p className="mt-0.5 text-[9.5px] text-emerald-300">{b.bonusSummary}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
