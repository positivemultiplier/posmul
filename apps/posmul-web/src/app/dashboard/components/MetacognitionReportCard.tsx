"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Brain,
  Check,
  Copy,
  Swords,
  Trophy,
  TrendingUp,
  BookOpen,
  Compass,
  Sparkles,
} from "lucide-react";

export interface MetacognitionBrierPoint {
  gameId: string;
  brierScore: number;
  isCorrect: boolean;
  confidence: number;
  settledAt: string;
}

export interface DashboardMetacognitionSummary {
  settledCount: number;
  winCount: number;
  winRate: number; // 0~1
  averageConfidence: number; // 0~1
  averageBrierScore: number; // 0~1 (낮을수록 정확)
  calibrationGap: number; // averageConfidence - winRate (+면 과신, -면 과소)
  skillWeight: number;
  calibrationStatus: string;
  recentTrend: string;
  brierHistory: MetacognitionBrierPoint[];
  telemetryCount: number;
  briefingViewRate: number; // 0~1
  avgDeliberationSec: number;
}

interface MetacognitionReportCardProps {
  data: DashboardMetacognitionSummary;
  displayName: string;
}

function resolvePersona(data: DashboardMetacognitionSummary): {
  title: string;
  subtitle: string;
  badgeClass: string;
} {
  if (data.settledCount < 1) {
    return {
      title: "메타인지 측정 대기 중",
      subtitle: "예측 게임이 정산되면 나만의 판단력 기준과 편향 패턴이 자동으로 분석됩니다.",
      badgeClass: "bg-zinc-800 text-zinc-300 border-zinc-700",
    };
  }
  if (data.settledCount >= 3 && data.skillWeight >= 1.2 && data.averageBrierScore <= 0.18) {
    return {
      title: "냉철한 초정밀 예측가",
      subtitle: "확신도와 실제 적중률이 정교하게 일치하는 상위권 메타인지 보유자입니다.",
      badgeClass: "bg-emerald-500/20 text-emerald-300 border-emerald-500/40",
    };
  }
  if (data.calibrationStatus === "WELL_CALIBRATED") {
    return {
      title: "균형 잡힌 메타인지 분석가",
      subtitle: "과신과 위축 없이 근거 수준에 맞춰 확률을 안정적으로 조율하고 있습니다.",
      badgeClass: "bg-sky-500/20 text-sky-300 border-sky-500/40",
    };
  }
  if (data.calibrationStatus === "OVERCONFIDENT" || data.calibrationGap >= 0.08) {
    return {
      title: "확신 과잉 승부사",
      subtitle: "실제 적중률보다 확신이 높은 편입니다. 반대 근거 브리핑을 한 번 더 점검해 보세요.",
      badgeClass: "bg-amber-500/20 text-amber-300 border-amber-500/40",
    };
  }
  if (data.calibrationStatus === "UNDERCONFIDENT" || data.calibrationGap <= -0.08) {
    return {
      title: "신중한 과소평가형 분석가",
      subtitle: "본인의 판단력을 과소평가하는 경향이 있습니다. 적중 실력만큼 확신을 가져도 좋습니다.",
      badgeClass: "bg-indigo-500/20 text-indigo-300 border-indigo-500/40",
    };
  }
  return {
    title: "성장하는 메타인지 탐구자",
    subtitle: "정산 기록이 쌓일수록 분야별 강점과 나만의 판단 기준이 선명해집니다.",
    badgeClass: "bg-purple-500/20 text-purple-300 border-purple-500/40",
  };
}

function formatTrendLabel(trend: string): { label: string; color: string } {
  if (trend === "IMPROVING") {
    return { label: "정밀도 상승세", color: "text-emerald-400" };
  }
  if (trend === "DECLINING") {
    return { label: "편향 점검 필요", color: "text-amber-400" };
  }
  return { label: "안정적 유지", color: "text-sky-400" };
}

export function MetacognitionReportCard({
  data,
  displayName,
}: MetacognitionReportCardProps) {
  const [copied, setCopied] = useState(false);

  const precisionScore =
    data.settledCount > 0
      ? Math.max(0, Math.min(100, Math.round((1 - data.averageBrierScore) * 100)))
      : 0;
  const avgConfPct = Math.round(data.averageConfidence * 100);
  const winRatePct = Math.round(data.winRate * 100);
  const gapPct = Math.round(data.calibrationGap * 100);
  const briefingPct = Math.round(data.briefingViewRate * 100);

  const persona = resolvePersona(data);
  const trendInfo = formatTrendLabel(data.recentTrend);
  const recentPoints = data.brierHistory.slice(-8);

  const handleCopyReport = () => {
    const gapText =
      gapPct > 0
        ? `과신 편향 +${gapPct}%p`
        : gapPct < 0
        ? `신중 편향 ${gapPct}%p`
        : "완벽 보정 0%p";
    const text = [
      `[PosMul 메타인지 성적표 — ${displayName}]`,
      `유형: ${persona.title}`,
      `메타인지 정밀도: ${precisionScore}점/100점 (정산 ${data.settledCount}건 · 적중률 ${winRatePct}%)`,
      `확신 vs 현실: 평균 ${avgConfPct}% 확신 → 실제 ${winRatePct}% 적중 (${gapText})`,
      `나와 예측 판단력 한판 겨뤄보기 → https://posmul.com/challenge`,
    ].join("\n");
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <section className="rounded-3xl bg-gradient-to-br from-[#101625] via-[#0c111d] to-[#090c14] border border-sky-500/25 p-5 sm:p-6 shadow-2xl space-y-5">
      {/* 상단 헤더 */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-white/[0.07]">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-sky-500/15 text-sky-300 border border-sky-500/30 text-[11px] font-black">
              <Brain className="w-3.5 h-3.5" />
              <span>메타인지 성적표</span>
            </span>
            <span
              className={`px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${persona.badgeClass}`}
            >
              {persona.title}
            </span>
            {data.settledCount > 0 && (
              <span className={`text-[11px] font-bold flex items-center gap-1 ${trendInfo.color}`}>
                <TrendingUp className="w-3 h-3" />
                {trendInfo.label}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">{persona.subtitle}</p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {data.settledCount > 0 && (
            <button
              type="button"
              onClick={handleCopyReport}
              className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-slate-200 text-xs font-bold inline-flex items-center gap-1.5 transition"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? "복사됨" : "성적표 공유"}</span>
            </button>
          )}
          <Link
            href="/ranking?category=expect"
            className="px-3 py-1.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/30 text-sky-300 text-xs font-bold inline-flex items-center gap-1.5 transition"
          >
            <Trophy className="w-3.5 h-3.5" />
            <span>예측 랭킹</span>
          </Link>
        </div>
      </div>

      {/* 본문: 정산 기록 유무 분기 */}
      {data.settledCount === 0 ? (
        <div className="rounded-2xl bg-slate-950/60 border border-white/[0.06] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-sm font-bold text-slate-200 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-400" />
              <span>예측 게임을 즐기다 보면 자연스럽게 채워집니다</span>
            </div>
            <p className="text-xs text-slate-400">
              참여한 예측 마켓이 정산되면 Brier 정밀도 점수, 확신도 vs 실제 적중 오차, 브리핑 숙의 습관이 자동으로 기록됩니다.
              {data.telemetryCount > 0 && (
                <span className="text-sky-300 font-semibold ml-1">
                  (현재 참여 텔레메트리 {data.telemetryCount}건 수집됨)
                </span>
              )}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/prediction"
              className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-black inline-flex items-center gap-1.5 transition"
            >
              <Compass className="w-3.5 h-3.5" />
              <span>예측 마켓 가기</span>
            </Link>
            <Link
              href="/challenge"
              className="px-3.5 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-xs font-bold inline-flex items-center gap-1.5 transition"
            >
              <Swords className="w-3.5 h-3.5" />
              <span>챌린지</span>
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {/* 3대 핵심 메타인지 지표 */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {/* 지표 1: 메타인지 정밀도 */}
            <div className="rounded-2xl bg-slate-950/70 border border-white/[0.07] p-4 space-y-1.5">
              <div className="text-[11px] font-bold text-slate-400">메타인지 정밀도 (Brier 기반)</div>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-black text-white font-mono">{precisionScore}</span>
                <span className="text-xs text-slate-500 font-semibold">/ 100점</span>
              </div>
              <div className="text-[11px] text-slate-400">
                정산 {data.settledCount}건 · 적중 {data.winCount}건 ({winRatePct}%) · 가중치{" "}
                <span className="text-sky-300 font-mono">x{data.skillWeight.toFixed(2)}</span>
              </div>
            </div>

            {/* 지표 2: 확신 vs 현실 오차 */}
            <div className="rounded-2xl bg-slate-950/70 border border-white/[0.07] p-4 space-y-1.5">
              <div className="text-[11px] font-bold text-slate-400">확신 vs 실제 적중 오차</div>
              <div className="flex items-baseline gap-2">
                <span
                  className={`text-2xl font-black font-mono ${
                    Math.abs(gapPct) <= 7
                      ? "text-emerald-400"
                      : gapPct > 0
                      ? "text-amber-400"
                      : "text-indigo-400"
                  }`}
                >
                  {gapPct > 0 ? `+${gapPct}%p` : `${gapPct}%p`}
                </span>
                <span className="text-xs text-slate-400 font-semibold">
                  {Math.abs(gapPct) <= 7 ? "정교한 보정" : gapPct > 0 ? "과신 경향" : "신중 경향"}
                </span>
              </div>
              <div className="text-[11px] text-slate-400">
                평균 <strong className="text-slate-200">{avgConfPct}%</strong> 확신 → 실제{" "}
                <strong className="text-slate-200">{winRatePct}%</strong> 적중
              </div>
            </div>

            {/* 지표 3: 숙의 습관 (Decision Telemetry) */}
            <div className="rounded-2xl bg-slate-950/70 border border-white/[0.07] p-4 space-y-1.5">
              <div className="text-[11px] font-bold text-slate-400 flex items-center gap-1">
                <BookOpen className="w-3.5 h-3.5 text-emerald-400" />
                <span>균형 브리핑 숙의 습관</span>
              </div>
              {data.telemetryCount > 0 ? (
                <>
                  <div className="flex items-baseline gap-2">
                    <span className="text-2xl font-black text-emerald-400 font-mono">
                      {briefingPct}%
                    </span>
                    <span className="text-xs text-slate-400 font-semibold">브리핑 열람률</span>
                  </div>
                  <div className="text-[11px] text-slate-400">
                    평균 숙고 <strong className="text-slate-200">{data.avgDeliberationSec}초</strong>{" "}
                    (최근 {data.telemetryCount}건 측정)
                  </div>
                </>
              ) : (
                <>
                  <div className="text-sm font-bold text-slate-300 pt-1">측정 수집 중</div>
                  <div className="text-[11px] text-slate-500">
                    예측 참여 시 브리핑 열람·숙고 시간이 자동 집계됩니다.
                  </div>
                </>
              )}
            </div>
          </div>

          {/* 최근 정산 정밀도 추이 + 챌린지 액션 */}
          {recentPoints.length > 0 && (
            <div className="rounded-2xl bg-slate-950/50 border border-white/[0.06] p-4 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="flex-1 space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-bold text-slate-300">
                    최근 {recentPoints.length}게임 정밀도 추이
                  </span>
                  <span className="text-slate-500">초록: 적중 · 로즈: 미적중</span>
                </div>
                <div className="flex items-end gap-2 h-14">
                  {recentPoints.map((pt, idx) => {
                    const pct = Math.max(
                      12,
                      Math.min(100, Math.round((1 - Number(pt.brierScore || 0)) * 100))
                    );
                    return (
                      <div
                        key={`${pt.gameId}-${idx}`}
                        className="flex-1 flex flex-col items-center gap-1"
                        title={`정밀도 ${pct}점 · 확신 ${Math.round((pt.confidence || 0.5) * 100)}% · ${
                          pt.isCorrect ? "적중" : "미적중"
                        }`}
                      >
                        <div className="w-full bg-slate-900 rounded-md h-10 flex items-end overflow-hidden">
                          <div
                            style={{ height: `${pct}%` }}
                            className={`w-full rounded-t-md transition-all ${
                              pt.isCorrect
                                ? "bg-gradient-to-t from-emerald-600 to-emerald-400"
                                : "bg-gradient-to-t from-rose-700 to-rose-400"
                            }`}
                          />
                        </div>
                        <span className="text-[10px] font-mono text-slate-500">{pct}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <Link
                href="/challenge/create"
                className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 text-xs font-black inline-flex items-center justify-center gap-1.5 shrink-0 shadow-lg shadow-amber-500/20 transition"
              >
                <Swords className="w-3.5 h-3.5" />
                <span>이 실력으로 친구와 챌린지</span>
              </Link>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
