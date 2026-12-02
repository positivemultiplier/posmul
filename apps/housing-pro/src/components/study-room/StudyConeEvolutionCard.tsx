"use client";

import { motion } from "framer-motion";
import { Sparkles, Store } from "lucide-react";
import {
  STUDY_CONE_STAGES,
  type StudyConeProgressSnapshot,
  type StudyConeStageLevel,
} from "@/domain/study-room/study-cone-evolution";

interface StudyConeEvolutionCardProps {
  progress: StudyConeProgressSnapshot;
  isFocusing: boolean;
  previewLevel: StudyConeStageLevel | null;
  onSelectPreview: (level: StudyConeStageLevel | null) => void;
  onOpenStore?: () => void;
}

function formatRemaining(sec: number): string {
  if (sec <= 0) return "최종 진화 달성";
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  if (m >= 60) {
    const h = Math.floor(m / 60);
    return `다음 진화까지 ${h}시간 ${m % 60}분`;
  }
  return m > 0 ? `다음 진화까지 ${m}분 ${s}초` : `다음 진화까지 ${s}초`;
}

export function StudyConeEvolutionCard({
  progress,
  isFocusing,
  previewLevel,
  onSelectPreview,
  onOpenStore,
}: StudyConeEvolutionCardProps) {
  const { current, next, progressPct, remainingSeconds, isMaxLevel } = progress;
  const radius = 32;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progressPct / 100);

  return (
    <section className="rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-3.5 space-y-3">
      <div className="flex items-center gap-3.5">
        {/* 원형 진화 유리구슬 아바타 + SVG 프로그레스 링 */}
        <div className="relative w-[74px] h-[74px] shrink-0 flex items-center justify-center">
          {(isFocusing || current.level >= 3) && (
            <motion.div
              animate={{ opacity: [0.35, 0.85, 0.35], scale: [0.94, 1.07, 0.94] }}
              transition={{ duration: 2.6, repeat: Infinity, ease: "easeInOut" }}
              className="absolute inset-0 rounded-full blur-md pointer-events-none"
              style={{ backgroundColor: current.glowColor }}
            />
          )}

          {current.level === 4 && (
            <motion.div
              animate={{ rotate: 360 }}
              transition={{ duration: 18, repeat: Infinity, ease: "linear" }}
              className="absolute -inset-1 rounded-full border border-dashed border-amber-300/75 pointer-events-none"
            />
          )}

          <svg className="absolute inset-0 w-full h-full -rotate-90" viewBox="0 0 74 74">
            <circle
              cx={37}
              cy={37}
              r={radius}
              fill="none"
              stroke="rgba(255,255,255,0.12)"
              strokeWidth={3.5}
            />
            <circle
              cx={37}
              cy={37}
              r={radius}
              fill="none"
              stroke={current.ringColor}
              strokeWidth={3.5}
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              className="transition-all duration-500"
            />
          </svg>

          <motion.img
            key={current.artSrc}
            src={current.artSrc}
            alt={current.title}
            initial={{ scale: 0.85, opacity: 0.4 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: "spring", stiffness: 260, damping: 20 }}
            className="w-[58px] h-[58px] rounded-full object-cover shadow-md border border-white/25 relative z-10 select-none"
          />

          <span
            className="absolute -bottom-1 px-1.5 py-0.2 rounded-full text-[9.5px] font-bold bg-slate-950 text-amber-200 border border-amber-300/60 z-20 shadow"
          >
            Lv.{current.level}
          </span>
        </div>

        {/* 스터디콘 상태 & 다음 진화 카운트다운 */}
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold border inline-flex items-center gap-1 ${current.badgeClass}`}
            >
              <Sparkles className="w-2.5 h-2.5" />
              <span>{current.title}</span>
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              {previewLevel && (
                <button
                  type="button"
                  onClick={() => onSelectPreview(null)}
                  className="text-[10px] text-amber-300 underline shrink-0"
                >
                  실시간 복귀
                </button>
              )}
              {onOpenStore && (
                <button
                  type="button"
                  onClick={onOpenStore}
                  className="px-2 py-0.5 rounded-lg bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/40 text-amber-300 text-[10px] font-bold inline-flex items-center gap-1 transition"
                >
                  <Store className="w-2.5 h-2.5" />
                  <span>무료 상점</span>
                </button>
              )}
            </div>
          </div>

          <p className="text-[11px] text-[var(--hp-text-2)] truncate">{current.subtitle}</p>

          <div className="flex items-center justify-between text-[10.5px] pt-0.5">
            <span className="text-emerald-300 font-medium truncate">
              {isMaxLevel ? "전설의 황금 세계수 마스터 달성!" : formatRemaining(remainingSeconds)}
            </span>
            {next && (
              <span className="text-[var(--hp-text-3)] hp-tabular shrink-0">{progressPct}%</span>
            )}
          </div>
          <p className="text-[10px] text-[var(--hp-text-3)] truncate">
            특전: {current.deskPerk}
          </p>
        </div>
      </div>

      {/* 4단계 진화 로드맵 (탭하여 진화 모습 즉시 미리보기 가능) */}
      <div className="pt-2 border-t border-[var(--hp-border)] flex items-center justify-between gap-1.5">
        {STUDY_CONE_STAGES.map((stage) => {
          const isCurrent = current.level === stage.level;
          const isUnlocked = progress.current.level >= stage.level;
          return (
            <button
              key={stage.level}
              type="button"
              onClick={() =>
                onSelectPreview(previewLevel === stage.level ? null : stage.level)
              }
              className={`flex-1 p-1.5 rounded-xl border flex flex-col items-center gap-1 transition ${
                isCurrent
                  ? "bg-amber-400/15 border-amber-300/60"
                  : "bg-[var(--hp-bg)] border-[var(--hp-border)] hover:border-[var(--hp-border-strong)]"
              }`}
              title={`${stage.title} 미리보기`}
            >
              <img
                src={stage.artSrc}
                alt={stage.title}
                className={`w-8 h-8 rounded-full object-cover border ${
                  isCurrent
                    ? "border-amber-300 shadow-[0_0_8px_rgba(253,224,71,0.5)]"
                    : isUnlocked
                      ? "border-emerald-400/50"
                      : "border-white/15 opacity-60 grayscale-[35%]"
                }`}
              />
              <span
                className={`text-[9.5px] font-semibold hp-tabular ${
                  isCurrent ? "text-amber-200" : "text-[var(--hp-text-3)]"
                }`}
              >
                Lv.{stage.level} · {Math.round(stage.requiredSeconds / 60)}분
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
