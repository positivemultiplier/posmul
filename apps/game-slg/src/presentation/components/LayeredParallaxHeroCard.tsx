"use client";

import { useEffect, useRef, useState } from "react";
import type { HeroParallaxLayerSpec } from "../assets/hero-layer-resolver";

interface LayeredParallaxHeroCardProps {
  readonly spec: HeroParallaxLayerSpec;
  readonly alt: string;
  readonly fallbackPosterUrl: string | null;
  readonly interactive?: boolean;
  readonly onLayerError?: () => void;
}

const FX_TONE_STYLES: Readonly<
  Record<
    HeroParallaxLayerSpec["fxTone"],
    {
      readonly glow: string;
      readonly emberColor: string;
      readonly rimColor: string;
    }
  >
> = {
  FIRE: {
    glow: "radial-gradient(circle at 62% 48%, rgba(251, 146, 60, 0.34), rgba(220, 38, 38, 0.12) 48%, rgba(0,0,0,0) 74%)",
    emberColor: "#FDBA74",
    rimColor: "rgba(251, 146, 60, 0.45)",
  },
  GOLD: {
    glow: "radial-gradient(circle at 50% 42%, rgba(250, 204, 21, 0.30), rgba(180, 83, 9, 0.10) 52%, rgba(0,0,0,0) 76%)",
    emberColor: "#FEF08A",
    rimColor: "rgba(250, 204, 21, 0.42)",
  },
  THUNDER: {
    glow: "radial-gradient(circle at 52% 38%, rgba(168, 85, 247, 0.32), rgba(59, 130, 246, 0.12) 52%, rgba(0,0,0,0) 76%)",
    emberColor: "#DDD6FE",
    rimColor: "rgba(192, 132, 252, 0.45)",
  },
  JADE: {
    glow: "radial-gradient(circle at 50% 45%, rgba(52, 211, 153, 0.28), rgba(16, 185, 129, 0.10) 52%, rgba(0,0,0,0) 76%)",
    emberColor: "#A7F3D0",
    rimColor: "rgba(52, 211, 153, 0.42)",
  },
};

const EMBER_SEEDS = [
  { x: 14, y: 78, size: 3.5, depth: 1.35, phase: 0.2 },
  { x: 26, y: 62, size: 2.5, depth: 1.05, phase: 1.1 },
  { x: 38, y: 84, size: 4.0, depth: 1.5, phase: 2.0 },
  { x: 54, y: 70, size: 3.0, depth: 1.2, phase: 2.9 },
  { x: 68, y: 54, size: 4.2, depth: 1.6, phase: 0.7 },
  { x: 76, y: 76, size: 2.8, depth: 1.15, phase: 1.7 },
  { x: 84, y: 46, size: 3.6, depth: 1.4, phase: 3.4 },
  { x: 91, y: 66, size: 2.4, depth: 1.1, phase: 2.4 },
] as const;

/**
 * Google Flow Nano Banana 3 네이티브 레이어 분리 기반 4층 2.5D Live 패럴랙스 동태 무장 카드
 * - L1 배경(스마트 인페인팅 복원) · L2 실루엣 깊이 그림자 · L3 무장 본체(RGBA 추출) · L4 전경 불티/오라 FX
 * - GPU transform3d 전용(60fps 보급형 폰 최적화) + 레이어 로드 실패 시 기존 포스터로 100% 무중단 폴백
 */
export function LayeredParallaxHeroCard({
  spec,
  alt,
  fallbackPosterUrl,
  interactive = true,
  onLayerError,
}: LayeredParallaxHeroCardProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const pointerRef = useRef<{ tx: number; ty: number; active: boolean }>({
    tx: 0,
    ty: 0,
    active: false,
  });
  const [pose, setPose] = useState<{ x: number; y: number; breath: number }>({
    x: 0,
    y: 0,
    breath: 0,
  });
  const [layerBroken, setLayerBroken] = useState(false);

  useEffect(() => {
    setLayerBroken(false);
  }, [spec.bgUrl, spec.subjectUrl]);

  useEffect(() => {
    if (layerBroken) return;
    let rafId = 0;
    let curX = 0;
    let curY = 0;

    const tick = (now: number) => {
      const t = now / 1000;
      const autoX = Math.sin(t * 0.85) * 0.42;
      const autoY = Math.cos(t * 0.65) * 0.28;
      const targetX = pointerRef.current.active ? pointerRef.current.tx : autoX;
      const targetY = pointerRef.current.active ? pointerRef.current.ty : autoY;

      curX += (targetX - curX) * 0.08;
      curY += (targetY - curY) * 0.08;
      const breath = Math.sin(t * 1.65) * 0.5 + 0.5;

      setPose({ x: curX, y: curY, breath });
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [layerBroken]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactive || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
    const ny = ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;
    pointerRef.current = {
      tx: Math.max(-1, Math.min(1, nx)),
      ty: Math.max(-1, Math.min(1, ny)),
      active: true,
    };
  };

  const handlePointerLeave = () => {
    pointerRef.current.active = false;
  };

  const handleAssetError = () => {
    setLayerBroken(true);
    onLayerError?.();
  };

  // 무중단 안전 폴백: 분리 레이어 로드 실패 시 기존 포스터 즉시 표시
  if (layerBroken) {
    return fallbackPosterUrl ? (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src={fallbackPosterUrl}
        alt={alt}
        className="absolute inset-0 h-full w-full object-cover object-[50%_18%]"
      />
    ) : null;
  }

  const tone = FX_TONE_STYLES[spec.fxTone];
  const breathScale = 1.02 + pose.breath * 0.018;
  const shadowShiftX = 10 - pose.x * 8;
  const shadowShiftY = 12 - pose.y * 5;

  return (
    <div
      ref={containerRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className="relative h-full w-full overflow-hidden bg-[#0D1016] select-none"
    >
      {/* L1. 배경 레이어 (Google Flow 스마트 인페인팅 복원 — 반대 방향 느린 패럴랙스) */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={spec.bgUrl}
        alt={`${alt} 배경`}
        onError={handleAssetError}
        draggable={false}
        style={{
          transform: `translate3d(${(-pose.x * 11).toFixed(2)}px, ${(-pose.y * 7).toFixed(2)}px, 0) scale(1.12)`,
        }}
        className="pointer-events-none absolute inset-0 h-full w-full object-cover object-[50%_18%] will-change-transform"
      />

      {/* L1.5 대기 광원 & 림 라이트 */}
      <div
        className="pointer-events-none absolute inset-0 mix-blend-screen"
        style={{
          background: tone.glow,
          opacity: 0.72 + pose.breath * 0.24,
          transform: `translate3d(${(-pose.x * 5).toFixed(2)}px, ${(-pose.y * 4).toFixed(2)}px, 0)`,
        }}
      />

      {/* L2. 전경 무장 실루엣 깊이 그림자 (배경 위로 3D 입체 분리!) */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={spec.subjectUrl}
        alt=""
        aria-hidden="true"
        draggable={false}
        style={{
          transform: `translate3d(${shadowShiftX.toFixed(2)}px, ${shadowShiftY.toFixed(2)}px, 0) scale(${(breathScale * 1.015).toFixed(4)})`,
          filter: "brightness(0) blur(7px)",
          opacity: 0.56,
        }}
        className="pointer-events-none absolute inset-0 h-full w-full object-cover object-[50%_18%] will-change-transform"
      />

      {/* L3. 전경 무장 본체 레이어 (Flow 네이티브 투명 추출 RGBA + 미세 호흡 + 정방향 패럴랙스) */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={spec.subjectUrl}
        alt={alt}
        onError={handleAssetError}
        draggable={false}
        style={{
          transform: `translate3d(${(pose.x * 12).toFixed(2)}px, ${(pose.y * 6 - pose.breath * 3.5).toFixed(2)}px, 0) scale(${breathScale.toFixed(4)})`,
          filter: `drop-shadow(0 0 12px ${tone.rimColor})`,
        }}
        className="pointer-events-none absolute inset-0 h-full w-full object-cover object-[50%_18%] will-change-transform"
      />

      {/* L4. 전경 불티/오라 FX 파티클 (가장 빠른 전경 패럴랙스) */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {EMBER_SEEDS.map((e, i) => {
          const driftY = ((pose.breath * 26 + e.phase * 14) % 34) - 17;
          const driftX = Math.sin(pose.breath * Math.PI * 2 + e.phase) * 6;
          return (
            <span
              key={i}
              style={{
                left: `${e.x}%`,
                top: `${e.y}%`,
                width: `${e.size}px`,
                height: `${e.size}px`,
                backgroundColor: tone.emberColor,
                boxShadow: `0 0 ${e.size * 2.5}px ${tone.emberColor}`,
                opacity: 0.45 + Math.sin(pose.breath * Math.PI + e.phase) * 0.45,
                transform: `translate3d(${(pose.x * 20 * e.depth + driftX).toFixed(2)}px, ${(pose.y * 12 * e.depth - driftY).toFixed(2)}px, 0)`,
              }}
              className="absolute rounded-full will-change-transform"
            />
          );
        })}
      </div>

      {/* 하단 2.5D Live 레이어 인증 미니 칩 */}
      <div className="pointer-events-none absolute bottom-2.5 right-3 z-10 flex items-center gap-1 rounded-full border border-amber-300/45 bg-black/65 px-2.5 py-0.5 text-[9.5px] font-bold text-amber-200/95 backdrop-blur-sm">
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-300" />
        {spec.label}
      </div>
    </div>
  );
}
