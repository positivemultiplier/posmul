"use client";

import React from "react";
import type { FmHexAxis } from "../lib/fm-decision-dna";

interface HexRadarChartProps {
  axes: FmHexAxis[];
  size?: number;
}

/**
 * FM(풋볼매니저) 감성 순수 SVG 6각형 의사결정 레이더 차트
 */
export function HexRadarChart({ axes, size = 250 }: HexRadarChartProps) {
  const cx = size / 2;
  const cy = size / 2;
  const maxR = size * 0.34;
  const levels = [0.25, 0.5, 0.75, 1.0];

  const getPoint = (index: number, ratio: number) => {
    const angle = (-90 + index * 60) * (Math.PI / 180);
    return {
      x: cx + Math.cos(angle) * maxR * ratio,
      y: cy + Math.sin(angle) * maxR * ratio,
    };
  };

  const dataPoints = axes.map((ax, idx) =>
    getPoint(idx, Math.max(0.12, Math.min(1, ax.score / 100)))
  );
  const polygonStr = dataPoints.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");

  return (
    <div className="relative flex items-center justify-center">
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="overflow-visible select-none"
      >
        <defs>
          <radialGradient id="fmRadarFill" cx="50%" cy="50%" r="55%">
            <stop offset="0%" stopColor="#34d399" stopOpacity="0.48" />
            <stop offset="100%" stopColor="#0ea5e9" stopOpacity="0.18" />
          </radialGradient>
        </defs>

        {/* 배경 육각형 격자 4겹 */}
        {levels.map((lv) => {
          const pts = axes
            .map((_, idx) => {
              const p = getPoint(idx, lv);
              return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
            })
            .join(" ");
          return (
            <polygon
              key={lv}
              points={pts}
              fill="none"
              stroke="rgba(148, 163, 184, 0.16)"
              strokeWidth={lv === 1 ? 1.4 : 1}
            />
          );
        })}

        {/* 중심→꼭짓점 축선 */}
        {axes.map((ax, idx) => {
          const end = getPoint(idx, 1);
          return (
            <line
              key={ax.key}
              x1={cx}
              y1={cy}
              x2={end.x}
              y2={end.y}
              stroke="rgba(148, 163, 184, 0.18)"
              strokeWidth={1}
            />
          );
        })}

        {/* 실제 능력치 폴리곤 */}
        <polygon
          points={polygonStr}
          fill="url(#fmRadarFill)"
          stroke="#34d399"
          strokeWidth={2.2}
          strokeLinejoin="round"
        />

        {/* 꼭짓점 도트 */}
        {dataPoints.map((p, idx) => (
          <circle
            key={axes[idx].key}
            cx={p.x}
            cy={p.y}
            r={3.5}
            fill="#10b981"
            stroke="#ecfdf5"
            strokeWidth={1.5}
          />
        ))}

        {/* 축 라벨 + 점수 */}
        {axes.map((ax, idx) => {
          const labelPt = getPoint(idx, 1.28);
          return (
            <g key={`label-${ax.key}`}>
              <text
                x={labelPt.x}
                y={labelPt.y - 4}
                textAnchor="middle"
                fill="#cbd5e1"
                fontSize="11"
                fontWeight="800"
              >
                {ax.label}
              </text>
              <text
                x={labelPt.x}
                y={labelPt.y + 11}
                textAnchor="middle"
                fill={ax.score >= 80 ? "#34d399" : ax.score >= 60 ? "#38bdf8" : "#94a3b8"}
                fontSize="11"
                fontWeight="900"
                fontFamily="monospace"
              >
                {ax.score}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
