"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { Flame, Link2, Sparkles, Zap } from "lucide-react";
import type { PlayerGeneralEntity } from "@/domain/entities/game-models";
import { breakthroughGeneralAction } from "@/app/actions/cheonha-mod16.actions";
import {
  evaluateGeneralBreakthroughAndAwakening,
  evaluateInitiativeOrderChance,
  findHistoricalBondsForGeneral,
  getBreakthroughCost,
  MAX_BREAKTHROUGH_RED_STARS,
} from "@/domain/services/cheonha-general-growth-policy";
import { soundEngine } from "../assets/sound-engine";

interface GeneralBreakthroughAndBondsSectionProps {
  readonly current: PlayerGeneralEntity;
  readonly allGenerals: ReadonlyArray<PlayerGeneralEntity>;
  readonly equipSpeedBonus: number;
  readonly goldBalance: number;
  readonly tacticPointsBalance: number;
  readonly isPending?: boolean;
}

/**
 * MOD-16: 《삼국지: 천하결전》 무장 1~5홍성 돌파(실서버 DB) · 역사 인연 12종 보유 판정 · 공식 선공(70차 확정선행) 섹션
 */
export function GeneralBreakthroughAndBondsSection({
  current,
  allGenerals,
  equipSpeedBonus,
  goldBalance,
  tacticPointsBalance,
  isPending: parentPending = false,
}: GeneralBreakthroughAndBondsSectionProps) {
  const [localStars, setLocalStars] = useState<number>(current.stars);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [isActionPending, startTransition] = useTransition();

  useEffect(() => {
    setLocalStars(current.stars);
    setStatusMsg(null);
  }, [current.id, current.stars]);

  const busy = parentPending || isActionPending;

  const summary = useMemo(
    () =>
      evaluateGeneralBreakthroughAndAwakening({
        level: current.level,
        redStars: localStars,
        isAwakened: Boolean(current.isAwakened),
      }),
    [current.level, localStars, current.isAwakened]
  );

  const nextCost = useMemo(() => getBreakthroughCost(localStars), [localStars]);

  const ownedNames = useMemo(
    () => allGenerals.map((g) => g.general.name),
    [allGenerals]
  );
  const matchingBonds = useMemo(
    () => findHistoricalBondsForGeneral(current.general.name, ownedNames),
    [current.general.name, ownedNames]
  );

  const effectiveSpeed =
    current.general.speed + (current.bonusSpeed ?? 0) + equipSpeedBonus;
  const initiativeInfo = useMemo(
    () => evaluateInitiativeOrderChance(effectiveSpeed, 100),
    [effectiveSpeed]
  );

  const canAfford =
    nextCost !== null &&
    goldBalance >= nextCost.goldCost &&
    tacticPointsBalance >= nextCost.tacticPointsCost;

  const handleBreakthrough = () => {
    if (!nextCost) return;
    startTransition(async () => {
      const res = await breakthroughGeneralAction({ pgId: current.id });
      if (!res.ok) {
        setStatusMsg(res.error);
        return;
      }
      soundEngine.playClick();
      setLocalStars(res.data.nextStars);
      setStatusMsg(res.data.note);
    });
  };

  return (
    <div className="space-y-2.5 rounded-[2px] border border-rose-400/40 bg-[#151C24] p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-bold text-rose-200">
          <Flame className="h-3.5 w-3.5 text-rose-400" />
          <span>무장 홍성 돌파 (1~{MAX_BREAKTHROUGH_RED_STARS}성) & 역사 인연 · 선공</span>
        </div>
        <span className="font-mono text-[10.5px] font-bold text-amber-200">
          {"★".repeat(summary.clampedRedStars)}
          {"☆".repeat(MAX_BREAKTHROUGH_RED_STARS - summary.clampedRedStars)} ({summary.clampedRedStars}/{MAX_BREAKTHROUGH_RED_STARS}홍성)
        </span>
      </div>

      {statusMsg && (
        <div className="rounded border border-amber-400/45 bg-amber-950/35 px-2.5 py-1 text-[10.5px] font-semibold text-amber-200">
          {statusMsg}
        </div>
      )}

      {/* 홍성 돌파 요약 + 실서버 돌파 실행 버튼 */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[2px] border border-[#3E4C5C] bg-[#1A222C] px-2.5 py-2 text-[10.5px]">
        <div className="space-y-0.5 text-slate-200">
          <p>
            현재 돌파 효과:{" "}
            <strong className="text-emerald-300">자유스탯 +{summary.extraFreeStatPoints}</strong> ·{" "}
            <strong className="text-rose-300">피해 +{summary.damageDealtBonusPct}%</strong> ·{" "}
            <strong className="text-sky-300">피감 -{summary.damageTakenReductionPct}%</strong>
          </p>
          <p className="flex items-center gap-1 text-[10px] text-slate-300">
            <Zap className="h-3 w-3 text-amber-300" />
            <span>
              선공 <strong className="text-amber-200">{effectiveSpeed}</strong> (기준 100 대비:{" "}
              {initiativeInfo.ruleLabel}) · 전법 슬롯 {summary.tacticSlotsUnlocked}/3
            </span>
          </p>
        </div>

        <button
          type="button"
          disabled={busy || !nextCost || !canAfford}
          onClick={handleBreakthrough}
          className="inline-flex items-center gap-1 rounded-[2px] border border-rose-400/70 bg-rose-950/75 px-2.5 py-1.5 text-[10.5px] font-black text-rose-100 hover:bg-rose-900/80 disabled:opacity-45"
        >
          <Sparkles className="h-3 w-3" />
          {!nextCost
            ? "5홍성 풀돌파 달성"
            : busy
              ? "돌파 저장 중..."
              : `${nextCost.targetStars}홍성 돌파 (금 ${nextCost.goldCost.toLocaleString()} · 전법 ${nextCost.tacticPointsCost})`}
        </button>
      </div>

      {/* 공식 역사 인연(연분) 12종 보유 현황 */}
      <div className="space-y-1.5">
        <div className="flex items-center gap-1.5 text-[10.5px] font-bold text-[#F0D395]">
          <Link2 className="h-3 w-3 text-[#DFC186]" />
          <span>역사 인연(연분) 매칭 ({matchingBonds.length}종)</span>
        </div>
        {matchingBonds.length === 0 ? (
          <p className="text-[10px] text-slate-400">
            이 무장이 포함된 공식 역사 인연(12종)이 없습니다.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {matchingBonds.map(({ bond, ownedMembers, missingMembers, isUnlocked }) => (
              <div
                key={bond.id}
                className={`rounded-[2px] border px-2 py-1.5 text-[10px] ${
                  isUnlocked
                    ? "border-emerald-400/60 bg-emerald-950/30"
                    : "border-[#3E4C5C] bg-[#121821]"
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-black text-[#FFF7E2]">{bond.name}</span>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${
                      isUnlocked
                        ? "bg-emerald-900/80 text-emerald-200"
                        : "bg-slate-800 text-slate-300"
                    }`}
                  >
                    {isUnlocked
                      ? `활성 가능 (${ownedMembers.length}/${bond.minRequired}+)`
                      : `보유 ${ownedMembers.length}/${bond.minRequired}`}
                  </span>
                </div>
                <p className="mt-0.5 text-amber-200">{bond.bonusSummary}</p>
                <p className="mt-0.5 text-[9.5px] text-slate-300">
                  보유: <span className="text-emerald-300">{ownedMembers.join(" · ") || "-"}</span>
                  {missingMembers.length > 0 && (
                    <>
                      {" "}
                      / 미보유: <span className="text-slate-400">{missingMembers.join(" · ")}</span>
                    </>
                  )}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
