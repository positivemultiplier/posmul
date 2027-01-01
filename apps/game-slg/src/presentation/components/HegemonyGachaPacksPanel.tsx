"use client";

import { useState, useTransition } from "react";
import { Crown, Gift, Loader2, Sparkles } from "lucide-react";
import { rollHegemonyPackAction } from "@/app/actions/cheonha-mod21.actions";
import type { PlayerEntity } from "@/domain/entities/game-models";
import {
  OFFICIAL_FIVE_STAR_PITY,
  OFFICIAL_HALF_PRICE_GOLD_COST,
  S1_HEGEMONY_CARD_PACKS,
  type PityRollOutcome,
} from "@/domain/services/cheongyeol-gacha-packs";
import {
  hydrateHegemonyPackState,
  resolveHegemonyPullCost,
  type HegemonyPackServerState,
} from "@/domain/services/cheonha-hegemony-packs-policy";
import { soundEngine } from "../assets/sound-engine";

interface HegemonyGachaPacksPanelProps {
  readonly player?: PlayerEntity | null;
}

/**
 * MOD-21: 《삼국지: 천하결전》 공식 S1 패업 한정 카드팩 6종 · 20회 5★ 천장 · 일일 무료/반값/단차/5연차 실서버 DB 영속 패널
 */
export function HegemonyGachaPacksPanel({ player }: HegemonyGachaPacksPanelProps) {
  const [selectedPackId, setSelectedPackId] = useState<string>(S1_HEGEMONY_CARD_PACKS[0]!.id);
  const [serverState, setServerState] = useState<HegemonyPackServerState>(() =>
    hydrateHegemonyPackState(player?.hegemonyPacks ?? null)
  );
  const [goldBalance, setGoldBalance] = useState<number>(player?.resources.gold ?? 0);
  const [excludedGeneral, setExcludedGeneral] = useState<string | null>(null);
  const [excludedTactic, setExcludedTactic] = useState<string | null>(null);
  const [lastResults, setLastResults] = useState<ReadonlyArray<PityRollOutcome>>([]);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  const selectedPack =
    S1_HEGEMONY_CARD_PACKS.find((p) => p.id === selectedPackId) ?? S1_HEGEMONY_CARD_PACKS[0]!;
  const rollsUntilPity = Math.max(1, OFFICIAL_FIVE_STAR_PITY - serverState.pityCounter);
  const singleCost = resolveHegemonyPullCost(serverState, 1);
  const fiveCost = resolveHegemonyPullCost(serverState, 5);

  const handleSelectPack = (packId: string) => {
    setSelectedPackId(packId);
    setExcludedGeneral(null);
    setExcludedTactic(null);
  };

  const handleRoll = (count: 1 | 5) => {
    soundEngine.playClick();
    setFeedback(null);
    startTransition(async () => {
      const res = await rollHegemonyPackAction({
        packId: selectedPack.id,
        rollCount: count,
        excludedGeneral,
        excludedTactic,
      });
      if (!res.ok) {
        setFeedback({ ok: false, text: res.error });
        return;
      }
      setServerState(res.data.state);
      setGoldBalance(res.data.snapshot.myPlayer?.resources.gold ?? Math.max(0, goldBalance - res.data.goldCost));
      setLastResults(res.data.outcomes);
      setFeedback({ ok: true, text: res.data.note });
      if (res.data.outcomes.some((r) => r.rarity === 5)) {
        soundEngine.playFanfare(false);
      }
    });
  };

  return (
    <div className="space-y-3 rounded-[3px] border border-[#BDA06E]/45 bg-[#121923] p-3 text-[11px]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#465567]/50 pb-2">
        <span className="flex items-center gap-1.5 font-black text-[#F0D395]">
          <Crown className="h-4 w-4" />
          천하결전 S1 패업 한정 카드팩 6종 · 20회 5★ 천장 (무료 · 반값 {OFFICIAL_HALF_PRICE_GOLD_COST}금 · 실서버 DB)
        </span>
        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
          <span className="rounded border border-emerald-400/40 bg-emerald-950/60 px-2 py-0.5 font-bold text-emerald-200">
            보유 황금 {goldBalance.toLocaleString()}
          </span>
          <span className="rounded border border-amber-400/50 bg-amber-950/60 px-2 py-0.5 font-bold text-amber-200">
            천장 {serverState.pityCounter}/{OFFICIAL_FIVE_STAR_PITY} (5★ 확정까지 {rollsUntilPity}회)
          </span>
          <span className="rounded border border-slate-600 bg-slate-900/70 px-2 py-0.5 text-slate-300">
            누적 {serverState.totalRolls}회 · 5★ {serverState.totalFiveStars}건
          </span>
        </div>
      </div>

      {/* 패업 카드팩 6종 선택 */}
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
        {S1_HEGEMONY_CARD_PACKS.map((pack) => {
          const active = pack.id === selectedPack.id;
          return (
            <button
              key={pack.id}
              type="button"
              onClick={() => handleSelectPack(pack.id)}
              className={`rounded border p-2 text-left transition ${
                active
                  ? "border-[#F0D395] bg-[#222B38] text-[#FFF7E2]"
                  : "border-[#465567]/60 bg-[#151D27] text-slate-300 hover:border-[#BDA06E]/60"
              }`}
            >
              <div className="text-[10.5px] font-black">
                {pack.order}. {pack.name}
              </div>
              <p className="mt-0.5 text-[9.5px] text-amber-300">{pack.unlockStage}</p>
              <p className="mt-0.5 truncate text-[9.5px] text-slate-400">
                픽업: {pack.featuredGenerals.join(" · ")}
              </p>
            </button>
          );
        })}
      </div>

      {/* 선택된 카드팩 상세 및 실서버 1/5연차 모집 */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#465567]/50 bg-[#151D27] p-2.5">
        <div className="space-y-1.5">
          <div className="font-bold text-[#FFF7E2]">
            {selectedPack.name} ({selectedPack.durationHours}시간 한정)
          </div>
          <div className="flex flex-wrap items-center gap-1 text-[10px]">
            <span className="font-bold text-rose-300">W2 제외(밴) 장수 1명:</span>
            {selectedPack.featuredGenerals.map((g) => {
              const banned = excludedGeneral === g;
              return (
                <button
                  key={g}
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setExcludedGeneral(banned ? null : g);
                  }}
                  className={`rounded border px-1.5 py-0.5 font-bold transition ${
                    banned
                      ? "border-rose-400 bg-rose-950/85 text-rose-200 line-through"
                      : "border-slate-600/80 bg-slate-900/70 text-sky-200 hover:border-rose-400/60"
                  }`}
                >
                  {g}{banned ? " (제외)" : ""}
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center gap-1 text-[10px]">
            <span className="font-bold text-rose-300">W2 제외(밴) 전법 1개:</span>
            {selectedPack.featuredTactics.map((t) => {
              const banned = excludedTactic === t;
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setExcludedTactic(banned ? null : t);
                  }}
                  className={`rounded border px-1.5 py-0.5 font-bold transition ${
                    banned
                      ? "border-rose-400 bg-rose-950/85 text-rose-200 line-through"
                      : "border-slate-600/80 bg-slate-900/70 text-amber-200 hover:border-rose-400/60"
                  }`}
                >
                  {t}{banned ? " (제외)" : ""}
                </button>
              );
            })}
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={isPending || goldBalance < singleCost.goldCost}
            onClick={() => handleRoll(1)}
            className="inline-flex items-center gap-1 rounded-[2px] border border-emerald-400/50 bg-emerald-950/60 px-2.5 py-1.5 text-[10px] font-bold text-emerald-200 hover:bg-emerald-900/60 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Gift className="h-3.5 w-3.5" />}
            {singleCost.label}
          </button>
          <button
            type="button"
            disabled={isPending || goldBalance < fiveCost.goldCost}
            onClick={() => handleRoll(5)}
            className="tactics-btn-gold inline-flex items-center gap-1 rounded-[2px] px-3 py-1.5 text-[10px] font-black disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
            {fiveCost.label}
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded border px-2.5 py-1.5 text-[10.5px] font-bold ${
            feedback.ok
              ? "border-emerald-400/50 bg-emerald-950/60 text-emerald-200"
              : "border-rose-400/50 bg-rose-950/60 text-rose-200"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {lastResults.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {lastResults.map((r, i) => (
            <span
              key={`${r.pulledName}-${i}`}
              className={`rounded border px-2 py-1 text-[10px] font-bold ${
                r.rarity === 5
                  ? "border-amber-400 bg-amber-950/80 text-amber-200"
                  : r.rarity === 4
                    ? "border-purple-400/50 bg-purple-950/50 text-purple-200"
                    : "border-slate-600 bg-slate-900/70 text-slate-300"
              }`}
            >
              {r.rarity}★ {r.pulledName}
              {r.isTactic ? " (전법)" : ""}
              {r.wasPityTriggered ? " [천장확정!]" : ""}
            </span>
          ))}
        </div>
      )}

      {serverState.recentFiveStars.length > 0 && (
        <div className="flex flex-wrap items-center gap-1 border-t border-[#465567]/40 pt-2 text-[9.5px] text-amber-200/90">
          <span className="font-bold text-amber-300">최근 5★ 기록:</span>
          {serverState.recentFiveStars.slice(0, 6).map((name, idx) => (
            <span
              key={`${name}-${idx}`}
              className="rounded border border-amber-400/40 bg-amber-950/50 px-1.5 py-0.5 font-semibold"
            >
              {name}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
