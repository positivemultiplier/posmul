"use client";

import React, { useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  Compass,
  Flame,
  SlidersHorizontal,
  Sparkles,
  Target,
} from "lucide-react";

import {
  resolveConvictionAmounts,
  type ConvictionPresetId,
  type MicroMirrorFeedback,
} from "../../domain/value-objects/decision-telemetry.types";

interface ConvictionStakeSelectorProps {
  readonly stakeAmount: number;
  readonly onChangeStake: (amount: number) => void;
  readonly balancePmp: number;
  readonly minimumStake: number;
  readonly maximumStake: number;
  readonly mirrorFeedback: MicroMirrorFeedback | null;
  readonly feedbackMsg: string | null;
}

const PRESET_STYLE_MAP: Record<
  ConvictionPresetId,
  { active: string; inactive: string; icon: React.ReactNode }
> = {
  explore: {
    active:
      "border-sky-400 bg-sky-500/18 text-white ring-1 ring-sky-400/40 shadow-[0_0_14px_rgba(56,189,248,0.18)]",
    inactive:
      "border-white/[0.08] bg-slate-950/75 text-slate-300 hover:border-sky-400/40",
    icon: <Compass className="w-3.5 h-3.5 text-sky-400 shrink-0" />,
  },
  confident: {
    active:
      "border-emerald-400 bg-emerald-500/18 text-white ring-1 ring-emerald-400/40 shadow-[0_0_14px_rgba(16,185,129,0.18)]",
    inactive:
      "border-white/[0.08] bg-slate-950/75 text-slate-300 hover:border-emerald-400/40",
    icon: <Target className="w-3.5 h-3.5 text-emerald-400 shrink-0" />,
  },
  all_in_focus: {
    active:
      "border-amber-400 bg-amber-500/18 text-white ring-1 ring-amber-400/40 shadow-[0_0_14px_rgba(245,158,11,0.18)]",
    inactive:
      "border-white/[0.08] bg-slate-950/75 text-slate-300 hover:border-amber-400/40",
    icon: <Flame className="w-3.5 h-3.5 text-amber-400 shrink-0" />,
  },
};

const MIRROR_CARD_TONE: Record<MicroMirrorFeedback["tone"], string> = {
  emerald: "border-emerald-400/40 bg-emerald-950/55 text-emerald-200",
  sky: "border-sky-400/40 bg-sky-950/55 text-sky-200",
  amber: "border-amber-400/40 bg-amber-950/55 text-amber-200",
  purple: "border-purple-400/40 bg-purple-950/55 text-purple-200",
};

/**
 * 상세페이지 우측 예측 참여 패널용 3단 확신 칩 선택기 + 직접 입력 토글 + DNA 마이크로 거울 피드백
 */
export function ConvictionStakeSelector({
  stakeAmount,
  onChangeStake,
  balancePmp,
  minimumStake,
  maximumStake,
  mirrorFeedback,
  feedbackMsg,
}: ConvictionStakeSelectorProps) {
  const [showCustomInput, setShowCustomInput] = useState(false);

  const presets = useMemo(
    () => resolveConvictionAmounts(minimumStake, maximumStake),
    [minimumStake, maximumStake]
  );

  return (
    <div className="space-y-3 pt-1">
      <div className="flex items-center justify-between text-xs font-bold gap-2">
        <span className="text-slate-200">확신 강도 · 참여 PMP</span>
        <div className="flex items-center gap-2">
          <span className="text-amber-300 font-mono text-[11.5px]">
            보유 {balancePmp.toLocaleString()} PMP
          </span>
          <button
            type="button"
            onClick={() => setShowCustomInput((prev) => !prev)}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10.5px] font-bold transition ${
              showCustomInput
                ? "border-sky-400/50 bg-sky-500/15 text-sky-300"
                : "border-white/[0.1] bg-slate-900/80 text-slate-400 hover:text-white"
            }`}
          >
            <SlidersHorizontal className="w-3 h-3" />
            <span>직접 입력</span>
          </button>
        </div>
      </div>

      {/* 3단 확신 칩 */}
      <div className="grid grid-cols-3 gap-2">
        {presets.map((preset) => {
          const isSelected = stakeAmount === preset.amount;
          const style = PRESET_STYLE_MAP[preset.id];
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => onChangeStake(preset.amount)}
              className={`p-2.5 rounded-xl border text-left transition-all flex flex-col justify-between gap-1 ${
                isSelected ? style.active : style.inactive
              }`}
            >
              <div className="flex items-center gap-1">
                {style.icon}
                <span className="text-[11px] font-extrabold truncate">
                  {preset.label}
                </span>
              </div>
              <div>
                <div className="text-xs font-black font-mono text-white">
                  {preset.amount.toLocaleString()}
                  <span className="text-[9.5px] font-bold text-slate-400 ml-0.5">
                    PMP
                  </span>
                </div>
                <div className="text-[9.5px] text-slate-400 leading-tight mt-0.5">
                  {preset.subLabel}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* 선택적 직접 입력 토글 */}
      {showCustomInput && (
        <div className="space-y-1.5 pt-0.5">
          <input
            type="number"
            value={stakeAmount}
            onChange={(e) => onChangeStake(Number(e.target.value))}
            min={minimumStake}
            max={maximumStake}
            className="w-full bg-slate-950 border border-white/[0.14] rounded-xl px-3.5 py-2 text-sm text-white font-bold font-mono focus:outline-none focus:border-cyan-400"
          />
          <div className="flex justify-between text-[10px] text-slate-400 px-0.5">
            <span>최소 {minimumStake.toLocaleString()} PMP</span>
            <span>최대 {maximumStake.toLocaleString()} PMP</span>
          </div>
        </div>
      )}

      {/* 투표 성공 직후: 별눈 프레디 축하 + 의사결정 DNA 마이크로 거울 피드백 배너 */}
      {mirrorFeedback && (
        <div
          className={`rounded-2xl border p-3.5 flex items-center gap-3 ${MIRROR_CARD_TONE[mirrorFeedback.tone]}`}
        >
          <Image
            src="/images/characters/sprites/ollie/expr-2.png"
            alt="별눈 프레디 축하"
            width={46}
            height={46}
            unoptimized
            className="w-11 h-11 object-contain shrink-0"
            style={{ filter: "drop-shadow(0 3px 10px rgba(250,204,21,0.5))" }}
          />
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 text-xs font-black">
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>{mirrorFeedback.badge} 시그널 포착!</span>
              </span>
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-1 text-[10.5px] font-extrabold text-white/95 hover:text-white underline-offset-2 hover:underline shrink-0"
              >
                <span>내 DNA</span>
                <ArrowRight className="w-3 h-3" />
              </Link>
            </div>
            <p className="text-[11.5px] text-slate-100 leading-relaxed">
              {mirrorFeedback.message}
            </p>
          </div>
        </div>
      )}

      {/* 일반 에러/안내 메시지 (DNA 카드 미표시 시) */}
      {feedbackMsg && !mirrorFeedback && (
        <div
          className={`p-3 rounded-xl text-xs font-bold ${
            feedbackMsg.includes("성공")
              ? "bg-emerald-950/60 border border-emerald-800 text-emerald-300"
              : "bg-rose-950/60 border border-rose-800 text-rose-300"
          }`}
        >
          {feedbackMsg}
        </div>
      )}
    </div>
  );
}
