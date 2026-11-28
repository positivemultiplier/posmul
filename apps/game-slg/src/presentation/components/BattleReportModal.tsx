"use client";

import { useEffect, useState } from "react";
import { Play, RotateCcw, ScrollText, Swords, X } from "lucide-react";
import type { BattleReportEntity } from "@/domain/entities/game-models";
import { soundEngine } from "../assets/sound-engine";

interface BattleReportModalProps {
  readonly reports: ReadonlyArray<BattleReportEntity>;
  readonly onClose: () => void;
}

export function BattleReportModal({ reports, onClose }: BattleReportModalProps) {
  const [selectedId, setSelectedId] = useState<string>(reports[0]?.id ?? "");
  const [playing, setPlaying] = useState(false);
  const [stepIdx, setStepIdx] = useState<number>(-1);

  const selected = reports.find((r) => r.id === selectedId) ?? reports[0] ?? null;
  const rounds = selected?.rounds ?? [];
  const activeStep = stepIdx >= 0 ? rounds[stepIdx] ?? null : rounds[rounds.length - 1] ?? null;

  useEffect(() => {
    if (!playing || !selected) return;
    if (stepIdx >= selected.rounds.length - 1) {
      setPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setStepIdx((prev) => prev + 1);
      soundEngine.playSwordClash();
    }, 680);
    return () => window.clearTimeout(timer);
  }, [playing, stepIdx, selected]);

  const startReplay = () => {
    if (!selected || selected.rounds.length === 0) return;
    setStepIdx(0);
    setPlaying(true);
    soundEngine.playWarDrum();
  };

  const maxAtk = Math.max(
    100,
    ...(rounds.map((r) => r.attackerTroopsAfter + r.damage))
  );
  const maxDef = Math.max(
    100,
    ...(rounds.map((r) => r.defenderTroopsAfter + r.damage))
  );

  const curAtk = activeStep ? activeStep.attackerTroopsAfter : maxAtk;
  const curDef = activeStep ? activeStep.defenderTroopsAfter : maxDef;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm">
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-bronze-500/45 bg-ink-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-bronze-500/30 px-4 py-3">
          <div className="flex items-center gap-2">
            <ScrollText className="h-5 w-5 text-imperial-gold" />
            <h2 className="text-base font-bold text-imperial-gold">전투 전보 · 8라운드 전술 리플레이</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-bronze-300 hover:bg-ink-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {reports.length === 0 ? (
          <div className="p-10 text-center text-sm text-bronze-300">
            아직 전투 기록이 없습니다. 인접 타일을 클릭해 첫 출진을 시작해 보세요!
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 overflow-y-auto p-4 md:grid-cols-5">
            {/* 좌측 리포트 목록 */}
            <div className="space-y-2 md:col-span-2">
              {reports.map((rep) => (
                <button
                  key={rep.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(rep.id);
                    setPlaying(false);
                    setStepIdx(-1);
                  }}
                  className={`w-full rounded-xl border p-2.5 text-left transition ${
                    selected?.id === rep.id
                      ? "border-imperial-gold bg-imperial-gold/15"
                      : "border-bronze-500/25 bg-ink-950 hover:border-bronze-400/50"
                  }`}
                >
                  <div className="flex items-center justify-between text-xs">
                    <span
                      className={`font-bold ${
                        rep.outcome === "VICTORY"
                          ? "text-emerald-300"
                          : rep.outcome === "DRAW"
                            ? "text-amber-300"
                            : "text-red-400"
                      }`}
                    >
                      {rep.outcome === "VICTORY" ? "대승" : rep.outcome === "DRAW" ? "무승부" : "패퇴"}
                    </span>
                    <span className="font-mono text-[10px] text-stone-400">
                      ({rep.targetQ}, {rep.targetR})
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-[11px] text-imperial-parchment">{rep.summary}</p>
                </button>
              ))}
            </div>

            {/* 우측 비주얼 전투 스테이지 + 로그 */}
            {selected && (
              <div className="space-y-3 rounded-xl border border-bronze-500/30 bg-ink-950 p-3.5 md:col-span-3">
                {/* 비주얼 스테이지 */}
                <div className="relative overflow-hidden rounded-xl border border-imperial-gold/35 bg-gradient-to-b from-ink-900 via-stone-950 to-ink-950 p-3.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-emerald-300">공격군 (아군)</span>
                    <span className="rounded bg-imperial-gold/20 px-2 py-0.5 font-mono text-[11px] font-bold text-imperial-gold">
                      {activeStep ? `ROUND ${activeStep.round}` : "최종 결과"}
                    </span>
                    <span className="font-bold text-red-300">수비군 / 성채</span>
                  </div>

                  <div className="mt-3 grid grid-cols-3 items-center gap-2">
                    <div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-ink-800">
                        <div
                          className="h-full bg-emerald-400 transition-all duration-300"
                          style={{ width: `${Math.min(100, Math.round((curAtk / maxAtk) * 100))}%` }}
                        />
                      </div>
                      <p className="mt-1 font-mono text-[11px] text-emerald-200">
                        잔여 {curAtk.toLocaleString()}명
                      </p>
                    </div>

                    <div className="flex flex-col items-center">
                      <Swords className={`h-6 w-6 text-imperial-gold ${playing ? "animate-bounce" : ""}`} />
                      {activeStep && (
                        <span className="mt-0.5 font-mono text-xs font-black text-amber-300">
                          -{activeStep.damage}
                        </span>
                      )}
                    </div>

                    <div className="text-right">
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-ink-800">
                        <div
                          className="ml-auto h-full bg-red-500 transition-all duration-300"
                          style={{ width: `${Math.min(100, Math.round((curDef / maxDef) * 100))}%` }}
                        />
                      </div>
                      <p className="mt-1 font-mono text-[11px] text-red-200">
                        잔여 {curDef.toLocaleString()}명
                      </p>
                    </div>
                  </div>

                  {/* 고유 전법 컷인 황금 배너 */}
                  {activeStep?.skillTriggered && (
                    <div className="mt-2.5 rounded-lg border border-imperial-gold/60 bg-gradient-to-r from-amber-950/80 via-yellow-900/60 to-amber-950/80 px-3 py-1.5 text-center text-xs font-bold text-yellow-200">
                      ★ {activeStep.generalName} 고유 전법 [{activeStep.skillTriggered}] 발동!
                    </div>
                  )}

                  <div className="mt-3 flex items-center justify-between gap-2">
                    <p className="text-[11px] text-bronze-300">{selected.summary}</p>
                    <button
                      type="button"
                      onClick={startReplay}
                      className="flex shrink-0 items-center gap-1 rounded-lg bg-imperial-gold px-3 py-1.5 text-xs font-bold text-ink-950 hover:bg-amber-300"
                    >
                      {playing ? <RotateCcw className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                      {playing ? "다시 재생" : "전투 리플레이"}
                    </button>
                  </div>
                </div>

                {/* 라운드별 로그 */}
                <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1 text-xs">
                  {rounds.map((log, idx) => (
                    <div
                      key={`${log.round}-${idx}`}
                      className={`rounded-lg px-2.5 py-1.5 transition ${
                        stepIdx === idx ? "ring-1 ring-imperial-gold" : ""
                      } ${
                        log.actor === "ATTACKER"
                          ? "bg-emerald-950/40 text-emerald-100"
                          : "bg-red-950/40 text-red-100"
                      }`}
                    >
                      <span className="mr-1.5 font-mono text-[10px] text-imperial-gold">
                        R{log.round}
                      </span>
                      {log.note}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
