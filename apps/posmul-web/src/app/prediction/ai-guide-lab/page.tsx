"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Sparkles,
  Bot,
  Users,
  Trophy,
  ShieldCheck,
  Scale,
  ListOrdered,
  Split,
} from "lucide-react";
import {
  AI_SPARRING_LEAGUE,
  PROTOTYPE_MARKETS,
  type PrototypeGameType,
} from "./data/ai-guide-samples";
import { AiGuideOverlayChart } from "./components/AiGuideOverlayChart";

const TYPE_TABS: Array<{
  key: PrototypeGameType;
  label: string;
  desc: string;
  icon: React.ReactNode;
}> = [
  {
    key: "BINARY",
    label: "1. BINARY (양자택일)",
    desc: "2단 배틀 바 + 흐린 AI 점선",
    icon: <Split className="w-4 h-4" />,
  },
  {
    key: "WDL",
    label: "2. WDL (3지선다)",
    desc: "3색 2단 밸런스 바 + AI 1픽 점선",
    icon: <Scale className="w-4 h-4" />,
  },
  {
    key: "RANKING",
    label: "3. RANKING (5파전 순위)",
    desc: "후보 막대 위 AI 유령 눈금(Ghost Tick)",
    icon: <ListOrdered className="w-4 h-4" />,
  },
];

export default function AiGuideLabPage() {
  const [gameType, setGameType] = useState<PrototypeGameType>("BINARY");
  const market = PROTOTYPE_MARKETS[gameType];

  return (
    <div className="min-h-screen bg-[#07090e] text-slate-100 py-6 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* 상단 헤더 & 3대 타입 전환기 */}
        <div className="rounded-3xl bg-gradient-to-r from-[#0f1628] via-[#121a2e] to-[#0d1624] border border-sky-500/25 p-5 sm:p-6 shadow-2xl space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Link
              href="/prediction"
              className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white transition"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>예측 마켓으로</span>
            </Link>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-500/15 border border-sky-400/35 text-sky-300 text-[11px] font-black">
              <Sparkles className="w-3.5 h-3.5" />
              <span>IDEA-003 프로토타입 · 진한 인간 실선 vs 흐린 AI 가이드</span>
            </span>
          </div>

          <div className="space-y-1">
            <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight">
              인간(주연 · 진하게) vs AI 가이드(조연 · 흐리게) 시각화 비교실
            </h1>
            <p className="text-xs sm:text-sm text-slate-400">
              Binary · WDL(3지선다) · Ranking(다자순위) 각 게임 타입에서 시각적 복잡함 없이 인간과 AI의 판단 괴리를 어떻게 보여주는지 비교해 보세요.
            </p>
          </div>

          {/* 3대 게임 타입 전환 탭 */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
            {TYPE_TABS.map((t) => {
              const active = gameType === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setGameType(t.key)}
                  className={`p-3.5 rounded-2xl border text-left transition flex items-start gap-3 ${
                    active
                      ? "bg-sky-500/15 border-sky-400 shadow-lg shadow-sky-500/10"
                      : "bg-slate-950/60 border-white/[0.08] hover:border-white/25"
                  }`}
                >
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      active ? "bg-sky-400 text-slate-950" : "bg-slate-800 text-slate-400"
                    }`}
                  >
                    {t.icon}
                  </div>
                  <div>
                    <div className="text-xs sm:text-sm font-black text-white">{t.label}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">{t.desc}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* 1. 타입별 상단 비교 바 (2단 배틀 바 / 3색 밸런스 바 / 유령 눈금 리스트) */}
        <div className="rounded-3xl bg-[#111520] border border-white/[0.09] p-5 sm:p-6 space-y-5 shadow-xl">
          <div className="space-y-1">
            <span className="px-2.5 py-0.5 rounded-full bg-slate-800 text-sky-300 text-[11px] font-black">
              {market.typeBadge}
            </span>
            <h2 className="text-lg sm:text-xl font-black text-white pt-1">{market.title}</h2>
            <p className="text-xs text-slate-400">{market.subtitle}</p>
          </div>

          {/* BINARY & WDL: 2단 비교 바 (위: 진하고 굵은 시민 / 아래: 얇고 흐린 AI 가이드) */}
          {(market.type === "BINARY" || market.type === "WDL") && (
            <div className="space-y-3 rounded-2xl bg-slate-950/75 border border-white/[0.06] p-4">
              {/* 1단: 주인공(인간 시민) — 진하고 굵게 */}
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-black text-white inline-flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-emerald-400" />
                    <span>인간 시민 선택 (진하게 · 주인공)</span>
                  </span>
                  <div className="flex flex-wrap items-center gap-3 font-mono font-black">
                    {market.options.map((opt) => (
                      <span key={opt.id} style={{ color: opt.color }}>
                        {opt.label} {opt.humanPct}%
                      </span>
                    ))}
                  </div>
                </div>
                <div className="h-4 w-full bg-slate-900 rounded-full overflow-hidden flex gap-0.5 p-0.5 border border-white/10">
                  {market.options.map((opt) => (
                    <div
                      key={opt.id}
                      style={{ width: `${opt.humanPct}%`, backgroundColor: opt.color }}
                      className="h-full first:rounded-l-full last:rounded-r-full transition-all duration-300"
                    />
                  ))}
                </div>
              </div>

              {/* 2단: 조연(AI 가이드) — 바로 아래 얇고 흐리게 */}
              <div className="space-y-1.5 pt-1 opacity-75">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="font-bold text-slate-400 inline-flex items-center gap-1.5">
                    <Bot className="w-3.5 h-3.5 text-slate-400" />
                    <span>4대 AI 평균 가이드 (흐리게 · 참고용)</span>
                  </span>
                  <div className="flex flex-wrap items-center gap-3 font-mono text-slate-400">
                    {market.options.map((opt) => (
                      <span key={opt.id}>
                        {opt.label} {opt.aiConsensusPct}%
                      </span>
                    ))}
                  </div>
                </div>
                <div className="h-1.5 w-full bg-slate-900 rounded-full overflow-hidden flex gap-0.5 opacity-45">
                  {market.options.map((opt) => (
                    <div
                      key={opt.id}
                      style={{ width: `${opt.aiConsensusPct}%`, backgroundColor: opt.color }}
                      className="h-full first:rounded-l-full last:rounded-r-full"
                    />
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* RANKING: 후보별 진한 시민 바 + AI 유령 눈금(Ghost Tick) */}
          {market.type === "RANKING" && (
            <div className="space-y-2.5 rounded-2xl bg-slate-950/75 border border-white/[0.06] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs pb-1">
                <span className="font-black text-white inline-flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-sky-400" />
                  <span>후보별 시민 점유율 (진한 막대) + AI 유령 눈금 (흐린 세로선)</span>
                </span>
                <span className="text-[11px] text-amber-300 font-bold">
                  ▏ 세로선 = AI 평균 예측 위치
                </span>
              </div>

              {market.options.map((opt, idx) => {
                const isAiTop = opt.id === market.primaryAiOptionId;
                return (
                  <div key={opt.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-5 h-5 rounded-md bg-slate-800 text-slate-300 font-mono text-[10px] font-black flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <span className="font-bold text-slate-100 truncate">{opt.label}</span>
                        {isAiTop && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-300 text-[10px] font-black shrink-0 inline-flex items-center gap-1">
                            <Bot className="w-3 h-3" />
                            <span>AI 1픽!</span>
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-3 font-mono text-xs shrink-0">
                        <span className="font-black text-white">시민 {opt.humanPct}%</span>
                        <span className="text-slate-400 text-[11px]">
                          (AI {opt.aiConsensusPct}%)
                        </span>
                      </div>
                    </div>

                    {/* 시민 진한 바 + AI 위치 유령 눈금(Ghost Tick) */}
                    <div className="relative h-3 w-full bg-slate-900 rounded-full overflow-visible border border-white/[0.06]">
                      <div
                        style={{
                          width: `${opt.humanPct}%`,
                          backgroundColor: opt.color,
                        }}
                        className="h-full rounded-full transition-all"
                      />
                      {/* AI 유령 눈금선 */}
                      <div
                        style={{ left: `${opt.aiConsensusPct}%` }}
                        title={`AI 평균 예측: ${opt.aiConsensusPct}%`}
                        className="absolute -top-1 -bottom-1 w-0.5 bg-white/75 shadow-[0_0_6px_rgba(255,255,255,0.8)] rounded-full pointer-events-none"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* 2. 메인 시계열 차트 (진한 시민 실선 + 흐린 AI 점선 가이드) */}
        <AiGuideOverlayChart market={market} />

        {/* 3. 하단: 4대 AI vs 상위 10% 시민 스파링 리그 순위표 (Shadow PMP) */}
        <div className="rounded-3xl bg-[#111520] border border-white/[0.09] p-5 sm:p-6 space-y-4 shadow-xl">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Trophy className="w-5 h-5 text-amber-400" />
              <div>
                <h3 className="text-base font-black text-white">
                  AI vs 인간 예측 스파링 리그 (시즌 순위표 프리뷰)
                </h3>
                <p className="text-xs text-slate-400">
                  4대 AI는 독립 가상 지갑(100,000 AI-PMP)으로만 경쟁하며, 인간 시민의 MoneyWave PMC 풀에는 0% 간섭합니다.
                </p>
              </div>
            </div>
            <span className="text-[11px] text-emerald-300 font-semibold inline-flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Shadow PMP 격리 · 경제 헌법 준수</span>
            </span>
          </div>

          <div className="space-y-2">
            {AI_SPARRING_LEAGUE.map((row) => (
              <div
                key={row.name}
                className={`p-3.5 rounded-2xl border flex flex-wrap items-center justify-between gap-3 text-xs ${
                  row.isHuman
                    ? "bg-amber-500/15 border-amber-400/45 shadow-md"
                    : "bg-slate-950/70 border-white/[0.06]"
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-7 h-7 rounded-lg font-mono font-black flex items-center justify-center shrink-0 ${
                      row.rank === 1
                        ? "bg-amber-400 text-slate-950"
                        : "bg-slate-800 text-slate-300"
                    }`}
                  >
                    #{row.rank}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: row.color }}
                      />
                      <span className="font-black text-white truncate">{row.name}</span>
                      <span className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 text-[10px] font-bold">
                        {row.badge}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-4 font-mono text-xs shrink-0">
                  <div>
                    <span className="text-slate-500 mr-1">승률</span>
                    <strong className="text-emerald-300">{row.winRatePct}%</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 mr-1">Brier</span>
                    <strong className="text-sky-300">{row.brierScore.toFixed(2)}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 mr-1">가상 PMP</span>
                    <strong className="text-amber-300">{row.virtualPmp.toLocaleString()}</strong>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
