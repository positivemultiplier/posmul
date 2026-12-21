"use client";

import { useRef, useState } from "react";
import type { SvgStroke } from "@/domain/desk/desk-types";

interface SvgScratchpadOverlayProps {
  strokes: SvgStroke[];
  drawMode: boolean;
  strokeColor: string;
  onAddStroke: (stroke: SvgStroke) => void;
}

function pointsToSvgPath(points: Array<[number, number]>): string {
  if (points.length === 0) return "";
  if (points.length === 1) {
    const [x, y] = points[0];
    return `M ${x} ${y} L ${x + 0.1} ${y + 0.1}`;
  }
  return points
    .map(([x, y], idx) => `${idx === 0 ? "M" : "L"} ${x.toFixed(2)} ${y.toFixed(2)}`)
    .join(" ");
}

/**
 * 필요할 때만 켜는 초경량 SVG 벡터 낙서 레이어 (0~100 상대 좌표)
 * - drawMode OFF: pointer-events-none으로 스크롤/버튼 터치 100% 통과, 기존 낙서 흔적만 표시
 * - drawMode ON: touch-action: none으로 IM-H031N 손가락/정전식 펜 스크롤 충돌 차단
 */
export function SvgScratchpadOverlay({
  strokes,
  drawMode,
  strokeColor,
  onAddStroke,
}: SvgScratchpadOverlayProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const drawingRef = useRef(false);
  const [draftPoints, setDraftPoints] = useState<Array<[number, number]>>([]);

  const toRelativePoint = (clientX: number, clientY: number): [number, number] | null => {
    const el = svgRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const x = Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100));
    const y = Math.max(0, Math.min(100, ((clientY - rect.top) / rect.height) * 100));
    return [Number(x.toFixed(2)), Number(y.toFixed(2))];
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!drawMode) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = toRelativePoint(e.clientX, e.clientY);
    if (!pt) return;
    drawingRef.current = true;
    setDraftPoints([pt]);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!drawMode || !drawingRef.current) return;
    e.preventDefault();
    const pt = toRelativePoint(e.clientX, e.clientY);
    if (!pt) return;
    setDraftPoints((prev) => {
      if (prev.length === 0) return [pt];
      const [lx, ly] = prev[prev.length - 1];
      const dist = Math.hypot(pt[0] - lx, pt[1] - ly);
      // 0.35% 미만 미세 떨림은 생략해 JSON 용량 초경량 유지
      if (dist < 0.35) return prev;
      return [...prev, pt];
    });
  };

  const finalizeStroke = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    setDraftPoints((current) => {
      if (current.length >= 2) {
        onAddStroke({
          id: `st-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          color: strokeColor,
          width: 0.45,
          points: current,
        });
      }
      return [];
    });
  };

  if (strokes.length === 0 && !drawMode) {
    return null;
  }

  return (
    <svg
      ref={svgRef}
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finalizeStroke}
      onPointerCancel={finalizeStroke}
      className={`absolute inset-0 w-full h-full z-20 ${
        drawMode ? "pointer-events-auto touch-none cursor-crosshair" : "pointer-events-none"
      }`}
      aria-label="문항 SVG 벡터 필기 레이어"
    >
      {strokes.map((st) => (
        <path
          key={st.id}
          d={pointsToSvgPath(st.points)}
          fill="none"
          stroke={st.color}
          strokeWidth={st.width}
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={0.82}
        />
      ))}
      {draftPoints.length > 0 && (
        <path
          d={pointsToSvgPath(draftPoints)}
          fill="none"
          stroke={strokeColor}
          strokeWidth={0.45}
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={0.9}
        />
      )}
    </svg>
  );
}
