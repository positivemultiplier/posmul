"use client";

import React from "react";
import Image from "next/image";
import { Flame, Radio, TrendingDown, TrendingUp, Trophy, Zap } from "lucide-react";

import {
  analyzeBroadcastTelemetry,
  type BroadcastOptionSnapshot,
  type BroadcastStatusTone,
} from "../../utils/broadcast-chart-telemetry";

interface ElectionBroadcastBarProps {
  readonly mode: "binary" | "wdl" | "ranking";
  readonly options: readonly BroadcastOptionSnapshot[];
  readonly timeline?: ReadonlyArray<Record<string, string | number>>;
  readonly compact?: boolean;
}

const TONE_BADGE_MAP: Record<BroadcastStatusTone, string> = {
  rose: "bg-rose-500/20 text-rose-200 border-rose-400/45",
  amber: "bg-amber-500/20 text-amber-200 border-amber-400/45",
  sky: "bg-sky-500/20 text-sky-200 border-sky-400/45",
  emerald: "bg-emerald-500/20 text-emerald-200 border-emerald-400/45",
  slate: "bg-slate-700/40 text-slate-200 border-white/15",
};

const RUNNER_SPRITES = [
  "/images/characters/sprites/ollie/expr-2.png", // 1위 선두 별눈 프레디
  "/images/characters/sprites/beomi/expr-1.png", // 2위 불꽃 추격 챔피
  "/images/characters/sprites/wavy/expr-1.png", // 3위 웨이비
  "/images/characters/sprites/moa/expr-1.png", // 4위 모아
];

function cleanShortLabel(label: string): string {
  return label.replace(/\([^)]*\)/g, "").trim();
}

/**
 * 한국 선거 개표방송(SBS/MBC/KBS) 스타일 실시간 경합·레이스 시각화 컴포넌트
 * - BINARY: 양측 에너지 줄다리기 충돌 게이지 + 경합선 스파크 + 프렌즈 응원
 * - WDL / RANKING: 출발선→결승선 마라톤 레이스 트랙 + 포스멀 프렌즈 러너 + 등락 칩
 */
export function ElectionBroadcastBar({
  mode,
  options,
  timeline,
  compact = false,
}: ElectionBroadcastBarProps) {
  const telemetry = analyzeBroadcastTelemetry(options, timeline);
  const sorted = [...options].sort((a, b) => b.pct - a.pct);

  return (
    <div
      className={`rounded-2xl border border-white/[0.09] bg-[#0a0f1c]/85 backdrop-blur-md ${
        compact ? "p-3 space-y-2.5" : "p-4 space-y-3.5"
      }`}
    >
      {/* 상단 개표방송 ON AIR 중계 자막 바 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[10.5px] font-black shrink-0 ${
              TONE_BADGE_MAP[telemetry.tone]
            }`}
          >
            {telemetry.tone === "amber" ? (
              <Zap className="w-3 h-3 fill-amber-300 text-amber-300" />
            ) : telemetry.tone === "rose" ? (
              <Flame className="w-3 h-3 fill-rose-400 text-rose-400 animate-pulse" />
            ) : telemetry.tone === "emerald" ? (
              <Trophy className="w-3 h-3 text-emerald-300" />
            ) : (
              <Radio className="w-3 h-3 animate-pulse" />
            )}
            <span>{telemetry.badge}</span>
          </span>
          <span className="text-xs sm:text-[13px] font-black text-white truncate">
            {telemetry.headline}
          </span>
        </div>

        <span className="text-[11px] font-semibold text-slate-400 truncate">
          {telemetry.subtext}
        </span>
      </div>

      {/* 1. BINARY 양자택일: 개표방송 에너지 줄다리기 충돌 게이지 */}
      {mode === "binary" && options.length >= 2 ? (
        (() => {
          const left = options[0];
          const right = options[1];
          const leftPct = Math.max(5, Math.min(95, Math.round(left.pct)));
          const rightPct = Math.max(5, 100 - leftPct);
          const leftLeading = leftPct >= rightPct;
          const leftDelta = telemetry.deltasByOptionId[left.id] ?? 0;
          const rightDelta = telemetry.deltasByOptionId[right.id] ?? 0;

          return (
            <div className="space-y-2">
              <div className="flex items-end justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Image
                    src={
                      leftLeading
                        ? "/images/characters/sprites/ollie/expr-2.png"
                        : "/images/characters/sprites/beomi/expr-1.png"
                    }
                    alt="좌측 진영 러너"
                    width={30}
                    height={30}
                    unoptimized
                    className="w-7 h-7 object-contain shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-extrabold text-emerald-300 truncate max-w-[130px]">
                        {cleanShortLabel(left.label)}
                      </span>
                      {leftDelta !== 0 && (
                        <span
                          className={`text-[10px] font-mono font-black inline-flex items-center ${
                            leftDelta > 0 ? "text-emerald-400" : "text-rose-400"
                          }`}
                        >
                          {leftDelta > 0 ? (
                            <TrendingUp className="w-2.5 h-2.5 mr-0.5" />
                          ) : (
                            <TrendingDown className="w-2.5 h-2.5 mr-0.5" />
                          )}
                          {leftDelta > 0 ? `+${leftDelta}` : leftDelta}%p
                        </span>
                      )}
                    </div>
                    <div className="text-lg font-black font-mono text-white leading-none mt-0.5">
                      {leftPct}%
                    </div>
                  </div>
                </div>

                <div className="text-center px-2 shrink-0">
                  <span className="text-[10px] font-black tracking-widest text-slate-500 uppercase block">
                    격차
                  </span>
                  <span className="text-xs font-black font-mono text-amber-300">
                    {telemetry.gapPct}%p
                  </span>
                </div>

                <div className="flex items-center gap-2 min-w-0 text-right">
                  <div className="min-w-0">
                    <div className="flex items-center justify-end gap-1.5">
                      {rightDelta !== 0 && (
                        <span
                          className={`text-[10px] font-mono font-black inline-flex items-center ${
                            rightDelta > 0 ? "text-emerald-400" : "text-rose-400"
                          }`}
                        >
                          {rightDelta > 0 ? `+${rightDelta}` : rightDelta}%p
                        </span>
                      )}
                      <span className="text-xs font-extrabold text-rose-300 truncate max-w-[130px]">
                        {cleanShortLabel(right.label)}
                      </span>
                    </div>
                    <div className="text-lg font-black font-mono text-white leading-none mt-0.5">
                      {rightPct}%
                    </div>
                  </div>
                  <Image
                    src={
                      !leftLeading
                        ? "/images/characters/sprites/ollie/expr-2.png"
                        : "/images/characters/sprites/beomi/expr-1.png"
                    }
                    alt="우측 진영 러너"
                    width={30}
                    height={30}
                    unoptimized
                    className="w-7 h-7 object-contain shrink-0"
                  />
                </div>
              </div>

              {/* 줄다리기 에너지 충돌 바 + 중앙 경합선 VS 마커 */}
              <div className="relative h-4 rounded-full bg-slate-900 border border-white/10 overflow-visible flex items-center">
                <div className="w-full h-full rounded-full overflow-hidden flex">
                  <div
                    className="h-full bg-gradient-to-r from-emerald-600 via-emerald-500 to-teal-400 transition-all duration-700"
                    style={{ width: `${leftPct}%` }}
                  />
                  <div
                    className="h-full bg-gradient-to-l from-rose-600 via-rose-500 to-pink-400 transition-all duration-700"
                    style={{ width: `${rightPct}%` }}
                  />
                </div>
                {/* 50% 중앙 기준 눈금 */}
                <div
                  aria-hidden="true"
                  className="absolute left-1/2 -top-1 -bottom-1 w-[1.5px] bg-white/30 pointer-events-none"
                />
                {/* 실시간 경합 충돌 스파크 핀 */}
                <div
                  style={{ left: `${leftPct}%` }}
                  className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 z-10 w-6 h-6 rounded-full bg-slate-950 border-2 border-amber-300 shadow-[0_0_14px_rgba(251,191,36,0.75)] flex items-center justify-center transition-all duration-700"
                >
                  <Zap className="w-3 h-3 text-amber-300 fill-amber-300" />
                </div>
              </div>
            </div>
          );
        })()
      ) : (
        /* 2. WDL / RANKING: 개표방송 마라톤 레이스 트랙 + 포스멀 프렌즈 러너 */
        <div className="space-y-2.5">
          {sorted.slice(0, compact ? 3 : 4).map((opt, idx) => {
            const pct = Math.max(4, Math.min(96, Math.round(opt.pct)));
            const delta = telemetry.deltasByOptionId[opt.id] ?? 0;
            const runnerSrc = RUNNER_SPRITES[idx % RUNNER_SPRITES.length];
            const rankBadge =
              idx === 0
                ? "bg-amber-400 text-slate-950"
                : idx === 1
                ? "bg-slate-200 text-slate-950"
                : idx === 2
                ? "bg-orange-400/90 text-slate-950"
                : "bg-slate-700 text-slate-200";

            return (
              <div key={opt.id} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-black shrink-0 ${rankBadge}`}
                    >
                      {idx + 1}위
                    </span>
                    <span className="font-bold text-slate-100 truncate">
                      {cleanShortLabel(opt.label)}
                    </span>
                    {delta !== 0 && (
                      <span
                        className={`text-[10px] font-mono font-bold shrink-0 ${
                          delta > 0 ? "text-emerald-400" : "text-rose-400"
                        }`}
                      >
                        {delta > 0 ? `+${delta}%p` : `${delta}%p`}
                      </span>
                    )}
                  </div>
                  <span className="font-mono font-black text-white shrink-0">
                    {Math.round(opt.pct)}%
                  </span>
                </div>

                {/* 레이스 트랙 + 선두 끝점 포스멀 프렌즈 러너 */}
                <div className="relative h-3 rounded-full bg-slate-900/90 border border-white/[0.07] overflow-visible flex items-center">
                  <div
                    className="h-full rounded-full transition-all duration-700"
                    style={{
                      width: `${pct}%`,
                      background: `linear-gradient(90deg, ${opt.color}55, ${opt.color})`,
                    }}
                  />
                  <div
                    style={{ left: `calc(${pct}% - 12px)` }}
                    className="absolute top-1/2 -translate-y-1/2 z-10 w-6 h-6 transition-all duration-700"
                  >
                    <Image
                      src={runnerSrc}
                      alt={`${idx + 1}위 러너`}
                      width={26}
                      height={26}
                      unoptimized
                      className="w-6 h-6 object-contain"
                      style={{ filter: `drop-shadow(0 2px 6px ${opt.color}aa)` }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
