"use client";

import { useEffect, useRef } from "react";

export type GachaCanvasMode =
  | "CHARGE"
  | "METEOR"
  | "FAKEOUT_SHATTER"
  | "AMBIENT_GOLD"
  | "AMBIENT_PURPLE"
  | "AMBIENT_BLUE";

interface GachaParticleCanvasProps {
  readonly mode: GachaCanvasMode;
  /** CHARGE 모드에서 0~100 진행도 */
  readonly intensity?: number;
  /** METEOR / CHARGE 색상 테마 */
  readonly tierColor?: "GOLD" | "PURPLE" | "BLUE";
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  life: number;
  maxLife: number;
  color: string;
  kind: "SPARK" | "SHARD" | "EMBER";
  rotation: number;
  vRot: number;
}

const PALETTES = {
  GOLD: ["#FEF08A", "#FACC15", "#F59E0B", "#FFFBEB"],
  PURPLE: ["#E9D5FF", "#C084FC", "#A855F7", "#F3E8FF"],
  BLUE: ["#BAE6FD", "#38BDF8", "#0284C7", "#E0F2FE"],
} as const;

/**
 * 60fps HTML5 Canvas 시네마틱 가챠 이펙트 렌더러
 * - CHARGE: 에너지 소용돌이 흡수
 * - METEOR: 유성 빛기둥 강타 + 충격파 링 폭발
 * - FAKEOUT_SHATTER: 보라 유리 파편 산산조각 + 황금 번개 폭발
 * - AMBIENT_*: 강림/결과 배경 부유 불티·금가루
 */
export function GachaParticleCanvas({
  mode,
  intensity = 50,
  tierColor = "GOLD",
}: GachaParticleCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const intensityRef = useRef(intensity);
  intensityRef.current = intensity;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let width = 0;
    let height = 0;
    const particles: Particle[] = [];
    let shockRadius = 0;
    let shockAlpha = 0;
    let meteorProgress = 0;

    const resize = () => {
      const parent = canvas.parentElement;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      width = parent ? parent.clientWidth : window.innerWidth;
      height = parent ? parent.clientHeight : window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const pickColor = (paletteKey: "GOLD" | "PURPLE" | "BLUE") => {
      const arr = PALETTES[paletteKey];
      return arr[Math.floor(Math.random() * arr.length)]!;
    };

    // 초기 폭발 시드 (METEOR / FAKEOUT_SHATTER)
    if (mode === "FAKEOUT_SHATTER") {
      shockRadius = 10;
      shockAlpha = 1;
      for (let i = 0; i < 95; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 3.5 + Math.random() * 14;
        const isPurpleShard = i < 42;
        particles.push({
          x: width * 0.5,
          y: height * 0.48,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: isPurpleShard ? 5 + Math.random() * 11 : 2 + Math.random() * 5,
          alpha: 1,
          life: 0,
          maxLife: 45 + Math.random() * 45,
          color: isPurpleShard ? pickColor("PURPLE") : pickColor("GOLD"),
          kind: isPurpleShard ? "SHARD" : "SPARK",
          rotation: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 0.35,
        });
      }
    }

    const render = () => {
      ctx.clearRect(0, 0, width, height);
      const cx = width * 0.5;
      const cy = height * 0.48;

      if (mode === "CHARGE") {
        const level = Math.max(0.15, intensityRef.current / 100);
        const spawnCount = Math.ceil(2 + level * 6);
        for (let i = 0; i < spawnCount; i++) {
          const angle = Math.random() * Math.PI * 2;
          const dist = Math.max(width, height) * (0.28 + Math.random() * 0.32);
          const x = cx + Math.cos(angle) * dist;
          const y = cy + Math.sin(angle) * dist;
          const speed = 3.2 + level * 8;
          particles.push({
            x,
            y,
            vx: -Math.cos(angle) * speed + Math.sin(angle) * 2.2,
            vy: -Math.sin(angle) * speed - Math.cos(angle) * 2.2,
            size: 1.8 + Math.random() * 3.2,
            alpha: 0.9,
            life: 0,
            maxLife: 42,
            color: pickColor(tierColor),
            kind: "SPARK",
            rotation: 0,
            vRot: 0,
          });
        }
      } else if (mode === "METEOR") {
        meteorProgress = Math.min(1, meteorProgress + 0.055);
        const mx = cx + (1 - meteorProgress) * 180;
        const my = -80 + meteorProgress * (cy + 80);

        // 유성 빛기둥 꼬리
        const grad = ctx.createLinearGradient(mx, my, mx + 120, my - 260);
        grad.addColorStop(0, pickColor(tierColor));
        grad.addColorStop(1, "rgba(0,0,0,0)");
        ctx.strokeStyle = grad;
        ctx.lineWidth = 10 + meteorProgress * 18;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(mx, my);
        ctx.lineTo(mx + 130, my - 280);
        ctx.stroke();

        // 유성 핵
        ctx.fillStyle = "#FFFFFF";
        ctx.beginPath();
        ctx.arc(mx, my, 12 + meteorProgress * 14, 0, Math.PI * 2);
        ctx.fill();

        if (meteorProgress >= 0.95 && shockAlpha === 0) {
          shockRadius = 15;
          shockAlpha = 1;
          for (let i = 0; i < 80; i++) {
            const a = Math.random() * Math.PI * 2;
            const sp = 2.5 + Math.random() * 13;
            particles.push({
              x: cx,
              y: cy,
              vx: Math.cos(a) * sp,
              vy: Math.sin(a) * sp,
              size: 2 + Math.random() * 5,
              alpha: 1,
              life: 0,
              maxLife: 40 + Math.random() * 35,
              color: pickColor(tierColor),
              kind: "SPARK",
              rotation: 0,
              vRot: 0,
            });
          }
        }
      } else {
        // AMBIENT_*
        const ambPalette =
          mode === "AMBIENT_GOLD" ? "GOLD" : mode === "AMBIENT_PURPLE" ? "PURPLE" : "BLUE";
        if (particles.length < 75 && Math.random() < 0.65) {
          particles.push({
            x: Math.random() * width,
            y: height + 10,
            vx: (Math.random() - 0.5) * 0.9,
            vy: -(0.7 + Math.random() * 1.9),
            size: 1.5 + Math.random() * 3.5,
            alpha: 0.75,
            life: 0,
            maxLife: 130 + Math.random() * 80,
            color: pickColor(ambPalette),
            kind: "EMBER",
            rotation: 0,
            vRot: 0,
          });
        }
      }

      // 충격파 링 렌더링
      if (shockAlpha > 0.01) {
        shockRadius += 18;
        shockAlpha *= 0.9;
        ctx.save();
        ctx.strokeStyle =
          mode === "FAKEOUT_SHATTER" ? `rgba(250, 204, 21, ${shockAlpha})` : `rgba(255, 248, 220, ${shockAlpha})`;
        ctx.lineWidth = 6 * shockAlpha;
        ctx.beginPath();
        ctx.arc(cx, cy, shockRadius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // 파티클 업데이트 및 그리기
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i]!;
        p.life += 1;
        p.x += p.vx;
        p.y += p.vy;
        if (p.kind === "SHARD") {
          p.vy += 0.24;
          p.rotation += p.vRot;
        } else if (mode === "CHARGE") {
          const dx = cx - p.x;
          const dy = cy - p.y;
          if (dx * dx + dy * dy < 320) p.life = p.maxLife;
        } else {
          p.vx *= 0.985;
          p.vy *= 0.985;
        }

        const ratio = 1 - p.life / p.maxLife;
        if (ratio <= 0) {
          particles.splice(i, 1);
          continue;
        }

        ctx.save();
        ctx.globalAlpha = Math.max(0, ratio * p.alpha);
        ctx.fillStyle = p.color;
        if (p.kind === "SHARD") {
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rotation);
          ctx.beginPath();
          ctx.moveTo(0, -p.size);
          ctx.lineTo(p.size * 0.7, p.size * 0.5);
          ctx.lineTo(-p.size * 0.6, p.size * 0.8);
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.shadowBlur = 10;
          ctx.shadowColor = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
    };
  }, [mode, tierColor]);

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none absolute inset-0 h-full w-full"
      aria-hidden="true"
    />
  );
}
