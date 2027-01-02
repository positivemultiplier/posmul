"use client";

import { BookOpenCheck, Lock, RefreshCw, Sparkles } from "lucide-react";
import type { PlayerGeneralBingfaRecord, PlayerGeneralEntity } from "@/domain/entities/game-models";
import {
  BINGFA_EXCLUSIVE_PITY_FIRST,
  BINGFA_POOL,
  BINGFA_SLOT_REQUIREMENTS,
} from "@/domain/services/cheongyeol-bingfa";
import { soundEngine } from "../assets/sound-engine";

interface GeneralBingfaSectionProps {
  readonly current: PlayerGeneralEntity;
  readonly record: PlayerGeneralBingfaRecord | null;
  readonly goldBalance: number;
  readonly isPending: boolean;
  readonly onResearchBingfa?: (params: {
    readonly pgId: string;
    readonly slotIndex: 0 | 1 | 2;
    readonly mode: "ROLL" | "EQUIP";
    readonly bingfaId?: string;
  }) => void;
}

const GRADE_STYLE: Readonly<Record<string, string>> = {
  FRAGMENT: "border-slate-500/50 bg-slate-900/70 text-slate-200",
  MANUSCRIPT: "border-sky-400/50 bg-sky-950/60 text-sky-200",
  MASTERPIECE: "border-violet-400/60 bg-violet-950/60 text-violet-200",
  EXCLUSIVE: "border-amber-400/80 bg-amber-950/70 text-amber-200",
};

/**
 * 《삼국지: 천하결전》 공식 병법(兵法) 3슬롯 실서버 연구 · 재연구 천장 섹션
 * - 슬롯1 Lv.25(10,000) · 슬롯2 Lv.30(30,000) · 슬롯3 Lv.35(50,000)
 * - 10회차 전용 병법 확정(이후 3회마다 보장) · 3지선다 선택 후 즉시 DB 저장
 */
export function GeneralBingfaSection({
  current,
  record,
  goldBalance,
  isPending,
  onResearchBingfa,
}: GeneralBingfaSectionProps) {
  const slots = record?.slots ?? [null, null, null];
  const unlockedCount = slots.filter(Boolean).length;
  const rerollCount = record?.rerollCount ?? 0;
  const pendingChoices = (record?.pendingChoices ?? [])
    .map((id) => BINGFA_POOL.find((e) => e.id === id) ?? null)
    .filter((e): e is NonNullable<typeof e> => Boolean(e));
  const pendingSlot = record?.pendingSlotIndex ?? null;

  const pityLeft =
    rerollCount < BINGFA_EXCLUSIVE_PITY_FIRST
      ? BINGFA_EXCLUSIVE_PITY_FIRST - rerollCount
      : 3 - ((rerollCount - BINGFA_EXCLUSIVE_PITY_FIRST) % 3);

  return (
    <div className="space-y-2 rounded-[2px] border border-violet-400/45 bg-[#141724] p-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="flex items-center gap-1.5 font-bold text-violet-200">
          <BookOpenCheck className="h-3.5 w-3.5 text-violet-300" />
          병법(兵法) 3슬롯 연구 · 천장 시스템
        </span>
        <span className="text-[10.5px] text-[#B8C4D4]">
          누적 연구 <strong className="text-amber-300">{rerollCount}회</strong> · 전용 확정까지{" "}
          <strong className="text-violet-300">{pityLeft}회</strong>
        </span>
      </div>

      <div className="grid gap-2 sm:grid-cols-3">
        {BINGFA_SLOT_REQUIREMENTS.map((req) => {
          const equippedId = slots[req.slotIndex];
          const equipped = equippedId ? BINGFA_POOL.find((e) => e.id === equippedId) ?? null : null;
          const levelOk = current.level >= req.unlockLevel;
          const orderOk = req.slotIndex <= unlockedCount;
          const cost = equipped ? 5_000 : req.copperCost;
          const canAfford = goldBalance >= cost;
          const disabled = isPending || !onResearchBingfa || (!equipped && (!levelOk || !orderOk)) || !canAfford;

          return (
            <div
              key={req.slotIndex}
              className={`flex flex-col justify-between rounded-[2px] border p-2 ${
                equipped
                  ? GRADE_STYLE[equipped.grade] ?? "border-violet-400/50 bg-[#1B1F30]"
                  : "border-[#BDA06E]/25 bg-[#0F131D]"
              }`}
            >
              <div>
                <div className="flex items-center justify-between text-[10px]">
                  <span className="font-bold text-[#F0D395]">{req.label}</span>
                  <span className="text-[9.5px] opacity-80">
                    {equipped ? equipped.gradeLabel : `Lv.${req.unlockLevel}`}
                  </span>
                </div>
                {equipped ? (
                  <div className="mt-1">
                    <div className="text-[11.5px] font-black">{equipped.name}</div>
                    <div className="mt-0.5 text-[10px] opacity-90">{equipped.effectSummary}</div>
                  </div>
                ) : (
                  <div className="mt-1.5 flex items-center gap-1 text-[10px] text-slate-400">
                    {!levelOk ? (
                      <>
                        <Lock className="h-3 w-3 shrink-0" />
                        무장 Lv.{req.unlockLevel} 해금
                      </>
                    ) : !orderOk ? (
                      <>
                        <Lock className="h-3 w-3 shrink-0" />
                        이전 슬롯 먼저 해금
                      </>
                    ) : (
                      <span>해금 가능 (동전 {req.copperCost.toLocaleString()})</span>
                    )}
                  </div>
                )}
              </div>

              <button
                type="button"
                disabled={disabled}
                onClick={() => {
                  soundEngine.playClick();
                  onResearchBingfa?.({
                    pgId: current.id,
                    slotIndex: req.slotIndex,
                    mode: "ROLL",
                  });
                }}
                className="mt-2 flex items-center justify-center gap-1 rounded-[2px] border border-violet-400/60 bg-violet-950/60 px-2 py-1 text-[10px] font-bold text-violet-100 hover:bg-violet-900/80 disabled:opacity-40"
              >
                <RefreshCw className="h-3 w-3" />
                {equipped ? "재연구 (책자4 / 5,000)" : `해금 연구 (${req.copperCost.toLocaleString()})`}
              </button>
            </div>
          );
        })}
      </div>

      {pendingChoices.length > 0 && pendingSlot !== null && (
        <div className="space-y-1.5 rounded-[2px] border border-amber-400/60 bg-amber-950/30 p-2.5">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-200">
            <Sparkles className="h-3.5 w-3.5 text-amber-300" />
            병법 {pendingSlot + 1} 슬롯 연구 결과 — 3종 중 1개를 선택해 실서버 장착하세요
          </div>
          <div className="grid gap-1.5 sm:grid-cols-3">
            {pendingChoices.map((choice) => (
              <button
                key={choice.id}
                type="button"
                disabled={isPending}
                onClick={() => {
                  soundEngine.playFanfare(false);
                  onResearchBingfa?.({
                    pgId: current.id,
                    slotIndex: pendingSlot,
                    mode: "EQUIP",
                    bingfaId: choice.id,
                  });
                }}
                className={`rounded-[2px] border p-2 text-left transition hover:brightness-110 disabled:opacity-40 ${
                  GRADE_STYLE[choice.grade] ?? "border-amber-400/50 bg-[#1B1F30]"
                }`}
              >
                <div className="flex items-center justify-between text-[10px]">
                  <span className="font-black">{choice.name}</span>
                  <span className="rounded bg-black/35 px-1 py-0.5 text-[9px]">{choice.gradeLabel}</span>
                </div>
                <div className="mt-1 text-[10px] opacity-90">{choice.effectSummary}</div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
