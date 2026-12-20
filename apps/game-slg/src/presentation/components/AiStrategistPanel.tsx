"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, Brain, Shield, Sparkles, Swords, Target } from "lucide-react";
import type { GeneralEntity, PlayerGeneralEntity } from "@/domain/entities/game-models";
import {
  recommendStrategistDecks,
  SEASON_META_COUNTER_CATALOG,
  SERVER_META_DECK_SHARES,
  STRATEGIST_STYLE_SPECS,
  type StrategistRecommendation,
  type StrategistStyle,
} from "@/domain/services/ai-strategist.service";
import { FORMATION_SPECS } from "@/domain/services/synergy-and-formation";
import { TROOP_LABELS } from "@/domain/value-objects/troop-type";
import { soundEngine } from "../assets/sound-engine";

interface AiStrategistPanelProps {
  readonly allGenerals: ReadonlyArray<GeneralEntity>;
  readonly myGenerals: ReadonlyArray<PlayerGeneralEntity>;
  readonly onApplyDeckToArena: (rec: StrategistRecommendation) => void;
}

const STYLES: ReadonlyArray<StrategistStyle> = ["BLITZ", "ENDURANCE", "SIEGE"];

/**
 * 명세서 7장: AI 군사 3안 추천(정석/개성/실험 카운터) · 약점/카운터 명시 · 인기 덱 0티어 복붙 억제 현황
 */
export function AiStrategistPanel({
  allGenerals,
  myGenerals,
  onApplyDeckToArena,
}: AiStrategistPanelProps) {
  const [style, setStyle] = useState<StrategistStyle>("BLITZ");
  const [showMetaDetails, setShowMetaDetails] = useState(false);

  const recommendations = useMemo(
    () =>
      recommendStrategistDecks({
        allGenerals,
        myGenerals,
        style,
      }),
    [allGenerals, myGenerals, style]
  );

  return (
    <div className="space-y-4">
      {/* 취향 선택 바 */}
      <div className="rounded border border-[#BDA06E]/45 bg-[#141B25] p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Brain className="h-4 w-4 text-[#F0D395]" />
            <span className="text-xs font-black text-[#EFE7D6]">
              AI 군사 취향 선택 — 보유 무장 {myGenerals.length}명 기반 3안 자동 편성
            </span>
          </div>
          <span className="rounded border border-emerald-400/45 bg-emerald-950/50 px-2 py-0.5 text-[10.5px] font-bold tracking-normal text-emerald-200">
            0티어 복붙 억제: 점유율 ≥20% 시 받는 피해 +3~5%
          </span>
        </div>

        <div className="mt-2.5 grid grid-cols-3 gap-2">
          {STYLES.map((st) => {
            const spec = STRATEGIST_STYLE_SPECS[st];
            const active = style === st;
            return (
              <button
                key={st}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  soundEngine.playClick();
                  setStyle(st);
                }}
                className={`rounded border px-2.5 py-2 text-left focus:outline-none ${
                  active
                    ? "border-[#FACC15] bg-amber-950/65 text-[#FEF08A] ring-1 ring-[#FACC15]/50"
                    : "border-slate-700 bg-[#0F151E] text-slate-300 hover:border-[#BDA06E]/60"
                }`}
              >
                <div className="text-xs font-black">{spec.label}</div>
                <div className="mt-0.5 text-[10px] opacity-80">{spec.shortDesc}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3안 추천 카드 (① 정석 · ② 개성 · ③ 실험·카운터) */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        {recommendations.map((rec) => (
          <div
            key={rec.kind}
            className={`flex flex-col justify-between rounded border p-3 ${
              rec.kind === "COUNTER"
                ? "border-sky-400/60 bg-gradient-to-b from-[#132234] to-[#0E1520]"
                : rec.kind === "SIGNATURE"
                  ? "border-purple-400/55 bg-gradient-to-b from-[#1E1630] to-[#0E1520]"
                  : "border-[#BDA06E]/65 bg-gradient-to-b from-[#251E14] to-[#0E1520]"
            }`}
          >
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-1">
                <span className="rounded border border-amber-400/60 bg-amber-950/60 px-2 py-0.5 text-[10px] font-black text-amber-200">
                  {rec.badge}
                </span>
                <span className="font-mono text-[11px] font-black text-sky-200">
                  전력 {rec.estimatedPower.toLocaleString()}
                </span>
              </div>

              <div className="min-h-[64px] pb-0.5">
                <h4 className="truncate text-sm font-black leading-snug text-white">{rec.title}</h4>
                <p className="mt-1 line-clamp-2 overflow-hidden text-[11px] leading-[1.45] text-slate-300">
                  {rec.rationale}
                </p>
              </div>

              {/* 3인 편성 */}
              <div className="grid grid-cols-3 gap-1.5">
                {rec.members.map((m, idx) => (
                  <div
                    key={`${rec.kind}-${m.general.code}-${idx}`}
                    className="rounded border border-slate-700/80 bg-[#0B1018] p-1.5 text-center"
                  >
                    <div className="text-[9px] text-slate-400">
                      {idx === 0 ? "주장" : `부장${idx}`}
                    </div>
                    <div className="truncate text-xs font-black text-[#FFF4D1]">
                      {m.general.name}
                    </div>
                    <div className="mt-0.5 text-[9.5px] text-amber-300">
                      {m.roleLabel} · Lv.{m.level}
                    </div>
                    {m.isTrialFallback && (
                      <span className="mt-0.5 inline-block rounded bg-slate-800 px-1 text-[8.5px] text-slate-300">
                        체험슬롯
                      </span>
                    )}
                  </div>
                ))}
              </div>

              {/* 병종 · 진형 · 시너지 */}
              <div className="flex flex-wrap gap-1 text-[10px]">
                <span className="rounded border border-sky-400/50 bg-sky-950/55 px-1.5 py-0.5 font-bold text-sky-200">
                  병종: {TROOP_LABELS[rec.troopType]}
                </span>
                <span className="rounded border border-slate-600 bg-slate-900 px-1.5 py-0.5 font-bold text-slate-200">
                  진형: {FORMATION_SPECS[rec.formation].name}
                </span>
                {rec.synergyTitles.slice(0, 2).map((syn) => (
                  <span
                    key={syn}
                    className="rounded border border-emerald-400/45 bg-emerald-950/45 px-1.5 py-0.5 font-bold text-emerald-200"
                  >
                    ✦ {syn}
                  </span>
                ))}
              </div>

              {/* 약점 & 카운터 명시 */}
              <div className="space-y-1 rounded border border-slate-700/70 bg-black/35 p-2 text-[10.5px]">
                <div className="flex items-center gap-1 text-rose-300">
                  <AlertTriangle className="h-3 w-3 shrink-0" />
                  <span>
                    취약: {TROOP_LABELS[rec.weakTroop]} · {rec.weakStatusLabel}
                  </span>
                </div>
                <div className="flex items-center gap-1 text-sky-200">
                  <Target className="h-3 w-3 shrink-0" />
                  <span>대응 덱: {rec.recommendedCounterDeck}</span>
                </div>
                <div
                  className={`flex items-center gap-1 font-bold ${
                    rec.metaPenalty.isOverrepresented
                      ? "text-amber-300"
                      : rec.metaPenalty.counterAttackBonusRate > 0
                        ? "text-emerald-300"
                        : "text-slate-300"
                  }`}
                >
                  <Shield className="h-3 w-3 shrink-0" />
                  <span>{rec.metaPenalty.reason}</span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                soundEngine.playWarDrum();
                onApplyDeckToArena(rec);
              }}
              className="tactics-btn-gold mt-3 flex w-full items-center justify-center gap-1.5 rounded py-2 text-xs font-black"
            >
              <Swords className="h-3.5 w-3.5" />
              이 덱으로 1일 연무전 출전
            </button>
          </div>
        ))}
      </div>

      {/* 서버 인기 조합 점유율 & 시즌 핵심 무장 카운터 4종 */}
      <div className="rounded border border-slate-700/80 bg-[#111722] p-3">
        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            setShowMetaDetails((v) => !v);
          }}
          className="flex w-full items-center justify-between text-left text-xs font-black text-[#DFC186]"
        >
          <span className="flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-amber-300" />
            서버 인기 덱 점유율 보정표 & 시즌 1 핵심 무장(여포) 카운터 4종
          </span>
          <span className="text-[11px] text-slate-400">{showMetaDetails ? "접기 ▲" : "펼치기 ▼"}</span>
        </button>

        {showMetaDetails && (
          <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2">
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold text-slate-300">
                현재 서버 3인 조합 점유율 (≥20% 보정 대상)
              </div>
              {SERVER_META_DECK_SHARES.map((m) => {
                const penalized = m.sharePercent >= 20;
                return (
                  <div
                    key={m.comboKey}
                    className="rounded border border-slate-700/80 bg-[#0B1018] px-2.5 py-2 text-[11px]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-white">{m.title}</span>
                      <span
                        className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-black ${
                          penalized
                            ? "bg-rose-950 text-rose-300"
                            : "bg-slate-800 text-slate-300"
                        }`}
                      >
                        {m.sharePercent.toFixed(1)}% {penalized ? "· 피해 보정" : ""}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[10px] text-sky-300">
                      추천 카운터: {m.counterDeckHint}
                    </p>
                  </div>
                );
              })}
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] font-bold text-slate-300">
                시즌 1 핵심 무장(여포) 사전 설계 카운터 덱 4종
              </div>
              {SEASON_META_COUNTER_CATALOG.map((preset) => (
                <div
                  key={preset.id}
                  className="rounded border border-slate-700/80 bg-[#0B1018] px-2.5 py-2 text-[11px]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-amber-200">{preset.title}</span>
                    <span className="rounded bg-sky-950 px-1.5 py-0.5 text-[10px] font-bold text-sky-200">
                      {TROOP_LABELS[preset.troopType]}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[10px] text-slate-300">{preset.keyMechanism}</p>
                  <p className="mt-0.5 text-[10px] text-emerald-300">{preset.counterAdvantage}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
