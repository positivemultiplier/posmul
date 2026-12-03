"use client";

import React, { useState } from "react";
import { Bot, Eye, EyeOff, Newspaper } from "lucide-react";
import {
  AI_PROVIDER_META,
  type AiProviderKey,
  type PrototypeMarketSample,
} from "../data/ai-guide-samples";

interface AiGuideOverlayChartProps {
  market: PrototypeMarketSample;
}

/**
 * IDEA-003 핵심 시계열 차트:
 * - 인간 시민 그래프: 진한 실선 (opacity 1.0, 2.6px)
 * - AI 가이드라인: 배경에 흐린 점선 (opacity 0.35, 1.5px), AI 모델 칩 호버/클릭 시 선명 강조!
 */
export function AiGuideOverlayChart({ market }: AiGuideOverlayChartProps) {
  const [showAiGuide, setShowAiGuide] = useState(true);
  const [selectedAi, setSelectedAi] = useState<AiProviderKey>("consensus");
  const [hoveredAi, setHoveredAi] = useState<AiProviderKey | null>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const activeAiKey = hoveredAi ?? selectedAi;
  const isAiEmphasized = hoveredAi !== null || selectedAi !== "consensus";

  // SVG 좌표계
  const W = 720;
  const H = 250;
  const PAD_L = 16;
  const PAD_R = 92;
  const PAD_T = 22;
  const PAD_B = 34;
  const plotW = W - PAD_L - PAD_R;
  const plotH = H - PAD_T - PAD_B;
  const n = market.timeLabels.length;

  const getX = (idx: number) => PAD_L + (n > 1 ? (idx / (n - 1)) * plotW : plotW / 2);
  const getY = (pct: number) => PAD_T + ((100 - Math.max(0, Math.min(100, pct))) / 100) * plotH;

  // 차트에 그릴 인간 실선 대상 (Binary=2개, WDL=3개, Ranking=상위 3개)
  const visibleHumanOptions = market.options.slice(0, market.type === "BINARY" ? 2 : 3);
  const primaryAiOption =
    market.options.find((o) => o.id === market.primaryAiOptionId) ?? market.options[0];
  const activeAiSeries =
    market.aiModels.find((m) => m.key === activeAiKey) ?? market.aiModels[0];

  const activePointIdx = hoverIdx ?? n - 1;
  const latestAiPt = activeAiSeries.points[activeAiSeries.points.length - 1];
  const newsX = getX(market.newsEventIdx);

  return (
    <div className="rounded-3xl bg-[#111520] border border-white/[0.09] p-5 space-y-4 shadow-2xl">
      {/* 상단 레전드 & AI 가이드 칩 바 */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-white/[0.06]">
        {/* 좌측: 인간 시민(진한 실선) 범례 */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
          {visibleHumanOptions.map((opt) => {
            const val = market.humanSeries[activePointIdx]?.[opt.id] ?? opt.humanPct;
            return (
              <div key={opt.id} className="flex items-center gap-1.5 text-xs">
                <span
                  className="w-3 h-1 rounded-full shrink-0"
                  style={{ backgroundColor: opt.color }}
                />
                <span className="text-slate-300 font-semibold">{opt.label}</span>
                <span className="font-mono font-black text-white">{val}%</span>
              </div>
            );
          })}
          {hoverIdx !== null && (
            <span className="text-[11px] font-mono text-sky-400">
              ({market.timeLabels[hoverIdx]})
            </span>
          )}
        </div>

        {/* 우측: AI 가이드 토글 & 모델 선택 칩 */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowAiGuide((v) => !v)}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border inline-flex items-center gap-1 transition ${
              showAiGuide
                ? "bg-slate-800 text-slate-200 border-white/15"
                : "bg-slate-950 text-slate-500 border-white/[0.06]"
            }`}
          >
            {showAiGuide ? <Eye className="w-3 h-3 text-sky-400" /> : <EyeOff className="w-3 h-3" />}
            <span>AI 가이드 {showAiGuide ? "ON" : "OFF"}</span>
          </button>

          {showAiGuide &&
            AI_PROVIDER_META.map((ai) => {
              const isSelected = selectedAi === ai.key;
              return (
                <button
                  key={ai.key}
                  type="button"
                  onClick={() => setSelectedAi(ai.key)}
                  onMouseEnter={() => setHoveredAi(ai.key)}
                  onMouseLeave={() => setHoveredAi(null)}
                  className={`px-2 py-1 rounded-lg text-[11px] font-bold border transition ${
                    isSelected
                      ? "bg-white/10 text-white border-white/30"
                      : "bg-slate-950/70 text-slate-400 border-white/[0.06] hover:text-white"
                  }`}
                >
                  <span
                    className="inline-block w-1.5 h-1.5 rounded-full mr-1"
                    style={{ backgroundColor: ai.color }}
                  />
                  {ai.label}
                </button>
              );
            })}
        </div>
      </div>

      {/* 메인 SVG 시계열 차트 */}
      <div className="relative w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="w-full h-auto min-w-[520px] select-none"
          onMouseLeave={() => setHoverIdx(null)}
        >
          {/* 수평 퍼센트 가이드선 (0, 25, 50, 75, 100%) */}
          {[0, 25, 50, 75, 100].map((tick) => {
            const y = getY(tick);
            return (
              <g key={tick}>
                <line
                  x1={PAD_L}
                  y1={y}
                  x2={W - PAD_R}
                  y2={y}
                  stroke={tick === 50 ? "rgba(148,163,184,0.22)" : "rgba(148,163,184,0.09)"}
                  strokeDasharray={tick === 50 ? "3 3" : undefined}
                />
                <text
                  x={W - PAD_R + 8}
                  y={y + 3.5}
                  fill="#475569"
                  fontSize="10"
                  fontFamily="monospace"
                >
                  {tick}%
                </text>
              </g>
            );
          })}

          {/* 중간 뉴스 이벤트 세로 가이드 */}
          <line
            x1={newsX}
            y1={PAD_T}
            x2={newsX}
            y2={H - PAD_B}
            stroke="rgba(251, 191, 36, 0.35)"
            strokeWidth="1.2"
            strokeDasharray="3 3"
          />
          <text
            x={newsX}
            y={13}
            textAnchor="middle"
            fill="#fbbf24"
            fontSize="10"
            fontWeight="800"
          >
            ⚡ {market.newsEventLabel}
          </text>

          {/* 1층 (배경 조연): AI 가이드라인 — 흐린 점선! (호버/선택 시 선명하게) */}
          {showAiGuide && (() => {
            const aiCoords = activeAiSeries.points.map((pt) => {
              const pct = pt.probs[primaryAiOption.id] ?? 50;
              return {
                x: getX(pt.timeIdx),
                y: getY(pct),
                pct,
                stage: pt.stageLabel,
              };
            });
            const aiPath = aiCoords
              .map((c, i) => `${i === 0 ? "M" : "L"}${c.x.toFixed(1)},${c.y.toFixed(1)}`)
              .join(" ");
            const lineColor =
              activeAiKey === "consensus" ? primaryAiOption.color : activeAiSeries.badgeColor;
            const lastAi = aiCoords[aiCoords.length - 1];

            return (
              <g
                className="transition-opacity duration-200"
                style={{ opacity: isAiEmphasized ? 0.88 : 0.38 }}
              >
                <path
                  d={aiPath}
                  fill="none"
                  stroke={lineColor}
                  strokeWidth={isAiEmphasized ? 2.2 : 1.6}
                  strokeDasharray="6 4"
                  strokeLinecap="round"
                />
                {aiCoords.map((c, i) => (
                  <circle
                    key={i}
                    cx={c.x}
                    cy={c.y}
                    r={isAiEmphasized ? 4 : 3}
                    fill="#0b101c"
                    stroke={lineColor}
                    strokeWidth={1.8}
                  />
                ))}
                {/* 우측 끝 흐린 AI 꼬리표 */}
                <text
                  x={lastAi.x + 8}
                  y={lastAi.y + 3.5}
                  fill={lineColor}
                  fontSize="10"
                  fontWeight="800"
                  fontFamily="monospace"
                >
                  AI {lastAi.pct}%
                </text>
              </g>
            );
          })()}

          {/* 2층 (주인공 주연): 인간 시민 실선 — 진하게! */}
          {visibleHumanOptions.map((opt) => {
            const coords = market.humanSeries.map((pt, i) => {
              const pct = pt[opt.id] ?? 0;
              return { x: getX(i), y: getY(pct), pct };
            });
            const d = coords
              .map((c, i) => `${i === 0 ? "M" : "L"}${c.x.toFixed(1)},${c.y.toFixed(1)}`)
              .join(" ");
            const last = coords[coords.length - 1];

            return (
              <g key={opt.id}>
                <path
                  d={d}
                  fill="none"
                  stroke={opt.color}
                  strokeWidth={2.7}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle
                  cx={last.x}
                  cy={last.y}
                  r={4.2}
                  fill={opt.color}
                  stroke="#090d16"
                  strokeWidth={1.6}
                />
                <text
                  x={last.x + 8}
                  y={last.y + 3.5}
                  fill="#ffffff"
                  fontSize="10.5"
                  fontWeight="900"
                  fontFamily="monospace"
                >
                  시민 {last.pct}%
                </text>
              </g>
            );
          })}

          {/* 호버 세로 크로스헤어 */}
          {hoverIdx !== null && (
            <line
              x1={getX(hoverIdx)}
              y1={PAD_T}
              x2={getX(hoverIdx)}
              y2={H - PAD_B}
              stroke="rgba(56, 189, 248, 0.45)"
              strokeWidth={1.2}
            />
          )}

          {/* X축 시간 라벨 + 마우스 감지 히트존 */}
          {market.timeLabels.map((lbl, idx) => {
            const x = getX(idx);
            const sliceW = plotW / Math.max(1, n - 1);
            return (
              <g key={lbl}>
                <text
                  x={x}
                  y={H - 10}
                  textAnchor="middle"
                  fill={hoverIdx === idx ? "#38bdf8" : "#64748b"}
                  fontSize="10"
                  fontWeight={hoverIdx === idx ? "800" : "600"}
                >
                  {lbl}
                </text>
                <rect
                  x={x - sliceW / 2}
                  y={PAD_T}
                  width={sliceW}
                  height={plotH}
                  fill="transparent"
                  className="cursor-crosshair"
                  onMouseEnter={() => setHoverIdx(idx)}
                />
              </g>
            );
          })}
        </svg>
      </div>

      {/* 하단: 선택된 AI 가이드 3-체크포인트 근거 요약 스트립 */}
      {showAiGuide && (
        <div className="rounded-2xl bg-slate-950/75 border border-white/[0.06] p-3.5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-slate-200 inline-flex items-center gap-1.5">
              <Bot className="w-3.5 h-3.5 text-sky-400" />
              <span>
                [{activeAiSeries.label}] 가이드 기준: <strong className="text-white">{primaryAiOption.label}</strong>{" "}
                <span className="font-mono text-sky-300">
                  {latestAiPt.probs[primaryAiOption.id]}%
                </span>
              </span>
            </span>
            <span className="text-[11px] text-slate-500">
              AI 칩에 마우스를 올리면 모델별 점선 가이드와 근거가 선명해집니다
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-[11px]">
            {activeAiSeries.points.map((pt) => (
              <div
                key={pt.stageLabel}
                className="p-2.5 rounded-xl bg-slate-900/70 border border-white/[0.05] space-y-0.5"
              >
                <div className="flex items-center justify-between font-bold">
                  <span className="text-amber-300 inline-flex items-center gap-1">
                    {pt.stageLabel === "중간 뉴스" && <Newspaper className="w-3 h-3" />}
                    {pt.stageLabel}
                  </span>
                  <span className="font-mono text-slate-200">
                    {primaryAiOption.label} {pt.probs[primaryAiOption.id]}%
                  </span>
                </div>
                <p className="text-slate-400 leading-relaxed">{pt.note}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
