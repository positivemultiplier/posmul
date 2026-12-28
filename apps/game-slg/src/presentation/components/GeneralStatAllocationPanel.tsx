"use client";

import { useState } from "react";
import { Moon, RotateCcw, Sliders, Sparkles } from "lucide-react";
import type { PlayerGeneralEntity } from "@/domain/entities/game-models";
import {
  calculateAvailableStatPoints,
  evaluateAllocatedStatsBonus,
  evaluateNightBattleProtection,
  ZERO_ALLOCATED_STATS,
  type AllocatedGeneralStats,
  type OfficialStatKey,
} from "@/domain/services/cheongyeol-combat-depth";
import { recommendGeneralStatAllocation } from "@/domain/services/general-stat-allocation-policy";
import { soundEngine } from "../assets/sound-engine";

const STORAGE_KEY = "posmul_slg_general_stat_alloc_v1";

function loadAllStats(): Record<string, AllocatedGeneralStats> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, AllocatedGeneralStats>) : {};
  } catch {
    return {};
  }
}

const STAT_META: ReadonlyArray<{
  readonly key: OfficialStatKey;
  readonly label: string;
  readonly tip: string;
}> = [
  { key: "FORCE", label: "무력", tip: "병기 피해 증가" },
  { key: "INTELLIGENCE", label: "지력", tip: "책략·치유·책략방어" },
  { key: "COMMAND", label: "통솔", tip: "받는 피해 감소" },
  { key: "INITIATIVE", label: "선공", tip: "턴 행동 순서 우선" },
];

interface GeneralStatAllocationPanelProps {
  readonly commander: PlayerGeneralEntity | null;
}

/**
 * 《삼국지: 천하결전》 무장 10레벨 자유 속성 분배(+1/+5/+10 + 원클릭 추천 자동 배분) + 야간/심야 전투 보호 상태 바
 */
export function GeneralStatAllocationPanel({ commander }: GeneralStatAllocationPanelProps) {
  const [expanded, setExpanded] = useState(false);
  const [allocMap, setAllocMap] = useState<Record<string, AllocatedGeneralStats>>(() => loadAllStats());

  if (!commander) return null;

  const totalPoints = calculateAvailableStatPoints({ level: commander.level, promotionTier: 1 });
  const current: AllocatedGeneralStats = allocMap[commander.id] ?? ZERO_ALLOCATED_STATS;
  const usedPoints = current.FORCE + current.INTELLIGENCE + current.COMMAND + current.INITIATIVE;
  const remainingPoints = Math.max(0, totalPoints - usedPoints);
  const bonus = evaluateAllocatedStatsBonus(current);
  const recommendation = recommendGeneralStatAllocation(commander.general, totalPoints);
  const nightState = evaluateNightBattleProtection(new Date().getHours());

  const saveStats = (next: AllocatedGeneralStats) => {
    const updated = { ...allocMap, [commander.id]: next };
    setAllocMap(updated);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      } catch {
        // ignore storage errors
      }
    }
  };

  const addPoint = (key: OfficialStatKey, delta: number) => {
    if (delta > 0 && remainingPoints < delta) return;
    soundEngine.playClick();
    saveStats({ ...current, [key]: Math.max(0, current[key] + delta) });
  };

  const applyRecommended = () => {
    if (totalPoints <= 0) return;
    soundEngine.playClick();
    saveStats(recommendation.recommendedAllocation);
  };

  return (
    <div className="rounded-[3px] border border-[#4A5B6E]/65 bg-[#141B24]/95 p-2.5 text-[11px]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            setExpanded((v) => !v);
          }}
          className="flex flex-wrap items-center gap-1.5 font-black text-[#E8CFA0] hover:text-white"
        >
          <Sliders className="h-3.5 w-3.5 text-sky-300" />
          <span>
            무장 속성 분배 ({commander.general.name} · 잔여 {remainingPoints}/{totalPoints}pt)
          </span>
          <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[9.5px] font-bold text-amber-200">
            추천: {recommendation.primaryLabel}
          </span>
          {remainingPoints > 0 && (
            <span className="rounded bg-emerald-500/25 px-1.5 py-0.5 text-[9.5px] font-bold text-emerald-200">
              +{remainingPoints}pt 미배분
            </span>
          )}
        </button>
        <div className="flex items-center gap-1.5 text-[9.5px]">
          <span
            className={`rounded px-1.5 py-0.5 font-bold ${
              nightState.phase === "DEEP_NIGHT"
                ? "bg-indigo-950/90 text-indigo-200"
                : nightState.phase === "NIGHT_WATCH"
                  ? "bg-amber-950/90 text-amber-200"
                  : "bg-slate-800/80 text-slate-300"
            }`}
          >
            <Moon className="mr-0.5 inline h-2.5 w-2.5" />
            {nightState.phase === "DAYTIME" ? "주간 정상" : nightState.phase === "NIGHT_WATCH" ? "야간 경계" : "심야 보호"}
          </span>
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setExpanded((v) => !v);
            }}
            className="rounded border border-white/15 bg-white/5 px-1.5 py-0.5 text-[10px] font-bold text-slate-300 hover:text-white"
          >
            {expanded ? "접기 ▲" : "스탯 배분 ▼"}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="mt-2 space-y-2 border-t border-white/10 pt-2">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-amber-400/25 bg-amber-500/10 px-2 py-1 text-[10px] text-amber-100">
            <span>
              <Sparkles className="mr-1 inline h-3 w-3 text-amber-300" />
              정석 가이드: <strong>{recommendation.rationale}</strong>
            </span>
            <button
              type="button"
              disabled={totalPoints <= 0}
              onClick={applyRecommended}
              className="flex items-center gap-1 rounded bg-amber-400 px-2 py-0.5 text-[10px] font-black text-stone-950 hover:bg-amber-300 disabled:opacity-40"
            >
              <Sparkles className="h-2.5 w-2.5" />
              추천 자동 배분
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            {STAT_META.map((s) => {
              const isPrimary = recommendation.primaryStat === s.key;
              const isSecondary = recommendation.secondaryStat === s.key;
              return (
                <div
                  key={s.key}
                  className={`flex flex-col justify-between rounded border p-1.5 ${
                    isPrimary
                      ? "border-amber-400/70 bg-amber-950/25"
                      : isSecondary
                        ? "border-sky-400/45 bg-[#101824]"
                        : "border-white/10 bg-[#10161E]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <div className="flex items-center gap-1">
                      <span className="font-bold text-[#F3E2BA]">{s.label}</span>
                      {isPrimary && (
                        <span className="rounded bg-amber-400/25 px-1 text-[8.5px] font-black text-amber-200">
                          추천
                        </span>
                      )}
                      {isSecondary && (
                        <span className="rounded bg-sky-400/20 px-1 text-[8.5px] font-bold text-sky-200">
                          보조
                        </span>
                      )}
                    </div>
                    <span className="font-mono text-xs font-black text-amber-300">+{current[s.key]}</span>
                  </div>
                  <span className="text-[9px] text-slate-400">{s.tip}</span>
                  <div className="mt-1.5 flex gap-1">
                    <button
                      type="button"
                      disabled={remainingPoints < 1}
                      onClick={() => addPoint(s.key, 1)}
                      className="flex-1 rounded bg-slate-700/85 py-0.5 text-[9.5px] font-bold text-slate-100 hover:bg-slate-600 disabled:opacity-35"
                    >
                      +1
                    </button>
                    <button
                      type="button"
                      disabled={remainingPoints < 5}
                      onClick={() => addPoint(s.key, 5)}
                      className="flex-1 rounded bg-sky-900/75 py-0.5 text-[9.5px] font-bold text-sky-100 hover:bg-sky-800 disabled:opacity-35"
                    >
                      +5
                    </button>
                    <button
                      type="button"
                      disabled={remainingPoints < 10}
                      onClick={() => addPoint(s.key, 10)}
                      className="flex-1 rounded bg-amber-700/80 py-0.5 text-[9.5px] font-bold text-stone-950 hover:bg-amber-600 disabled:opacity-35"
                    >
                      +10
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[9.5px] text-emerald-300">
            <span>
              적용 효과: 병기 +{bonus.physicalDamageBonusPct}% · 책략/치유 +{bonus.strategyAndHealBonusPct}% ·
              피감 -{bonus.damageTakenReductionPct}% · 선공 +{bonus.initiativeSpeedBonus}
            </span>
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                saveStats(ZERO_ALLOCATED_STATS);
              }}
              className="flex items-center gap-1 rounded border border-white/15 bg-white/5 px-2 py-0.5 text-[9.5px] font-bold text-slate-300 hover:text-white"
            >
              <RotateCcw className="h-2.5 w-2.5" />
              무료 초기화
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
