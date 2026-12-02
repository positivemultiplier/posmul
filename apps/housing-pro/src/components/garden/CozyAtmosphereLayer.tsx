"use client";

import { motion } from "framer-motion";

export type AtmosphereMode = "morning" | "golden" | "night" | "rain" | "campfire";

interface CozyAtmosphereLayerProps {
  mode: AtmosphereMode;
}

const PETALS = [
  { left: "12%", delay: 0, duration: 6.5, drift: 26 },
  { left: "34%", delay: 1.6, duration: 7.4, drift: -22 },
  { left: "58%", delay: 0.8, duration: 6.8, drift: 30 },
  { left: "78%", delay: 2.3, duration: 7.2, drift: -18 },
  { left: "89%", delay: 3.1, duration: 6.2, drift: -28 },
];

const SPARKLES = [
  { left: "24%", top: "28%", delay: 0, size: 5 },
  { left: "44%", top: "18%", delay: 0.7, size: 6 },
  { left: "58%", top: "30%", delay: 1.4, size: 4 },
  { left: "36%", top: "48%", delay: 2.1, size: 5 },
  { left: "66%", top: "44%", delay: 1.1, size: 5 },
  { left: "49%", top: "62%", delay: 2.6, size: 4 },
];

const FIREFLIES = [
  { left: "18%", top: "38%", delay: 0, dx: 14, dy: -16 },
  { left: "46%", top: "28%", delay: 0.8, dx: -16, dy: -12 },
  { left: "64%", top: "44%", delay: 1.5, dx: 12, dy: -18 },
  { left: "32%", top: "62%", delay: 2.1, dx: -10, dy: -14 },
  { left: "76%", top: "54%", delay: 1.2, dx: -14, dy: -16 },
  { left: "54%", top: "70%", delay: 2.8, dx: 16, dy: -12 },
];

const RAINDROPS = [
  { left: "8%", delay: 0.1, dur: 1.15 },
  { left: "18%", delay: 0.45, dur: 1.05 },
  { left: "29%", delay: 0.25, dur: 1.2 },
  { left: "41%", delay: 0.65, dur: 1.1 },
  { left: "53%", delay: 0.15, dur: 1.25 },
  { left: "66%", delay: 0.5, dur: 1.08 },
  { left: "78%", delay: 0.35, dur: 1.18 },
  { left: "88%", delay: 0.75, dur: 1.12 },
  { left: "94%", delay: 0.2, dur: 1.06 },
];

const EMBERS = [
  { left: "42%", delay: 0, dur: 3.1, dx: -14 },
  { left: "47%", delay: 0.6, dur: 2.7, dx: 12 },
  { left: "51%", delay: 1.1, dur: 3.4, dx: -8 },
  { left: "54%", delay: 1.7, dur: 2.9, dx: 16 },
  { left: "45%", delay: 2.2, dur: 3.2, dx: 10 },
  { left: "49%", delay: 0.3, dur: 2.8, dx: -12 },
];

/**
 * 2.5D 지브리·수채화 일러스트 위에 살아 숨 쉬는 환경 파티클과 빛을 얹는 경량 레이어
 */
export function CozyAtmosphereLayer({ mode }: CozyAtmosphereLayerProps) {
  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none">
      {/* 1. 아침 / 황금빛 사선 햇살 (God-rays) */}
      {(mode === "morning" || mode === "golden") && (
        <motion.div
          animate={{ opacity: [0.16, 0.34, 0.16] }}
          transition={{ duration: 5.5, repeat: Infinity, ease: "easeInOut" }}
          className="absolute -top-12 -left-10 w-[75%] h-[140%] rotate-[22deg]"
          style={{
            background:
              mode === "golden"
                ? "linear-gradient(90deg, transparent 0%, rgba(253,224,71,0.34) 35%, rgba(251,146,60,0.18) 65%, transparent 100%)"
                : "linear-gradient(90deg, transparent 0%, rgba(254,249,195,0.28) 40%, rgba(187,247,208,0.12) 70%, transparent 100%)",
          }}
        />
      )}

      {/* 2. 아침: 흩날리는 꽃잎/새싹 잎 */}
      {mode === "morning" &&
        PETALS.map((p, idx) => (
          <motion.span
            key={idx}
            style={{ left: p.left, top: "-6%" }}
            className="absolute w-2 h-1.5 rounded-full bg-amber-100/85 shadow-[0_0_6px_rgba(255,255,255,0.7)]"
            animate={{
              y: ["0%", "1150%"],
              x: [0, p.drift, -p.drift * 0.5],
              rotate: [0, 180, 360],
              opacity: [0, 0.9, 0.8, 0],
            }}
            transition={{
              duration: p.duration,
              delay: p.delay,
              repeat: Infinity,
              ease: "linear",
            }}
          />
        ))}

      {/* 3. 노을·풍년·세계수: 반짝이는 황금 스파클 */}
      {mode === "golden" &&
        SPARKLES.map((s, idx) => (
          <motion.span
            key={idx}
            style={{ left: s.left, top: s.top, width: s.size, height: s.size }}
            className="absolute rounded-full bg-amber-200 shadow-[0_0_12px_#FDE047]"
            animate={{
              opacity: [0.1, 1, 0.1],
              scale: [0.6, 1.35, 0.6],
              y: [0, -12, 0],
            }}
            transition={{
              duration: 2.8 + idx * 0.35,
              delay: s.delay,
              repeat: Infinity,
              ease: "easeInOut",
            }}
          />
        ))}

      {/* 4. 심야: 유기적으로 부유하는 반딧불이 */}
      {mode === "night" &&
        FIREFLIES.map((f, idx) => (
          <motion.span
            key={idx}
            style={{ left: f.left, top: f.top }}
            className="absolute w-1.5 h-1.5 rounded-full bg-amber-200 shadow-[0_0_10px_#FDE047]"
            animate={{
              opacity: [0.15, 0.95, 0.25, 0.85, 0.15],
              x: [0, f.dx, f.dx * 0.4, 0],
              y: [0, f.dy, f.dy * 0.5, 0],
            }}
            transition={{
              duration: 4.2 + idx * 0.4,
              delay: f.delay,
              repeat: Infinity,
              ease: "easeInOut",
            }}
          />
        ))}

      {/* 5. 온실 서재: 창밖 사선 빗줄기 */}
      {mode === "rain" &&
        RAINDROPS.map((r, idx) => (
          <motion.span
            key={idx}
            style={{ left: r.left, top: "-12%" }}
            className="absolute w-[1.2px] h-7 bg-gradient-to-b from-transparent via-sky-100/55 to-sky-200/75 rotate-[11deg]"
            animate={{ y: ["0%", "520%"], x: [0, -18], opacity: [0, 0.7, 0] }}
            transition={{
              duration: r.dur,
              delay: r.delay,
              repeat: Infinity,
              ease: "linear",
            }}
          />
        ))}

      {/* 6. 캠프파이어: 모닥불에서 피어오르는 주황 불티 */}
      {mode === "campfire" &&
        EMBERS.map((e, idx) => (
          <motion.span
            key={idx}
            style={{ left: e.left, bottom: "16%" }}
            className="absolute w-1.5 h-1.5 rounded-full bg-orange-300 shadow-[0_0_10px_#FB923C]"
            animate={{
              y: [0, -110],
              x: [0, e.dx, e.dx * 1.4],
              opacity: [0, 0.95, 0.7, 0],
              scale: [1, 0.6],
            }}
            transition={{
              duration: e.dur,
              delay: e.delay,
              repeat: Infinity,
              ease: "easeOut",
            }}
          />
        ))}
    </div>
  );
}
