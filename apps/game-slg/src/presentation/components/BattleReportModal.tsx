"use client";

import { useEffect, useMemo, useState } from "react";
import { ScrollText, Shield, X } from "lucide-react";
import type { BattleReportEntity } from "@/domain/entities/game-models";
import { soundEngine } from "../assets/sound-engine";
import { BattleReplayStage, STATUS_BADGE_STYLES } from "./BattleReplayStage";

interface BattleReportModalProps {
  readonly reports: ReadonlyArray<BattleReportEntity>;
  readonly onClose: () => void;
}

export function BattleReportModal({ reports, onClose }: BattleReportModalProps) {
  const [selectedId, setSelectedId] = useState<string>(reports[0]?.id ?? "");
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<1 | 2>(1);
  const [stepIdx, setStepIdx] = useState<number>(-1);

  const selected = reports.find((r) => r.id === selectedId) ?? reports[0] ?? null;
  const rounds = useMemo(() => selected?.rounds ?? [], [selected]);

  const effectiveIdx = useMemo(() => {
    if (rounds.length === 0) return -1;
    if (stepIdx < 0) return rounds.length - 1;
    return Math.min(stepIdx, rounds.length - 1);
  }, [rounds.length, stepIdx]);

  const activeStep = effectiveIdx >= 0 ? rounds[effectiveIdx] ?? null : null;
  const isFinalStep = rounds.length === 0 || effectiveIdx >= rounds.length - 1;

  useEffect(() => {
    if (!playing || !selected || rounds.length === 0) return;
    if (effectiveIdx >= rounds.length - 1) {
      setPlaying(false);
      return;
    }
    const delayMs = speed === 2 ? 360 : 760;
    const timer = window.setTimeout(() => {
      setStepIdx((prev) => {
        const next = prev < 0 ? 0 : prev + 1;
        return Math.min(next, rounds.length - 1);
      });
      soundEngine.playSwordClash();
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [playing, effectiveIdx, selected, rounds.length, speed]);

  const togglePlay = () => {
    if (!selected || rounds.length === 0) return;
    if (playing) {
      setPlaying(false);
      soundEngine.playClick();
      return;
    }
    if (stepIdx < 0 || stepIdx >= rounds.length - 1) {
      setStepIdx(0);
    }
    setPlaying(true);
    soundEngine.playWarDrum();
  };

  const handleStepDelta = (delta: -1 | 1) => {
    if (rounds.length === 0) return;
    setPlaying(false);
    soundEngine.playClick();
    setStepIdx((prev) => {
      const base = prev < 0 ? rounds.length - 1 : prev;
      return Math.max(0, Math.min(rounds.length - 1, base + delta));
    });
  };

  const handleResetReplay = () => {
    if (rounds.length === 0) return;
    setPlaying(false);
    setStepIdx(0);
    soundEngine.playClick();
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-2.5 backdrop-blur-sm">
      <div className="slg-frame flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-[3px] border border-[#BDA06E]/55">
        {/* 상단 헤더 */}
        <div className="flex items-center justify-between border-b border-[#BDA06E]/35 bg-[#18202A]/95 px-4 py-2.5">
          <div className="flex items-center gap-2">
            <ScrollText className="h-4 w-4 text-[#DFC186]" />
            <h2 className="text-sm font-bold tracking-wide text-[#EFE7D6]">
              전투 전보 · 3vs3 시네마틱 전술 리플레이
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-[#C4A874] hover:bg-[#2B3746] hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {reports.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#9EB0C4]">
            아직 전투 기록이 없습니다. 인접 타일을 선택해 첫 출진을 시작해 보세요.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 overflow-y-auto p-3.5 lg:grid-cols-12">
            {/* 좌측 전보 목록 */}
            <div className="max-h-44 space-y-1.5 overflow-y-auto pr-1 lg:col-span-4 lg:max-h-[76vh]">
              {reports.map((rep) => {
                const isActive = selected?.id === rep.id;
                const badgeCls =
                  rep.outcome === "VICTORY"
                    ? "border-emerald-400/50 bg-emerald-950/60 text-emerald-300"
                    : rep.outcome === "DRAW"
                      ? "border-amber-400/50 bg-amber-950/60 text-amber-300"
                      : "border-rose-400/50 bg-rose-950/60 text-rose-300";
                const outcomeText =
                  rep.outcome === "VICTORY" ? "대승" : rep.outcome === "DRAW" ? "무승부" : "패퇴";

                return (
                  <button
                    key={rep.id}
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setSelectedId(rep.id);
                      setPlaying(false);
                      setStepIdx(-1);
                    }}
                    className={`w-full rounded-[2px] border p-2.5 text-left transition ${
                      isActive
                        ? "border-[#E8CFA0] bg-[#26313E]"
                        : "border-[#435263]/65 bg-[#151C24] hover:border-[#BDA06E]/70"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className={`rounded-[2px] border px-1.5 py-0.5 text-[10px] font-bold ${badgeCls}`}>
                        {outcomeText}
                      </span>
                      <span className="font-mono text-[10px] text-[#9EB0C4]">
                        좌표 ({rep.targetQ}, {rep.targetR})
                      </span>
                    </div>
                    <p className="mt-1.5 line-clamp-2 text-[11px] leading-relaxed text-[#E4EBF3]">
                      {rep.summary}
                    </p>
                    <div className="mt-1.5 flex items-center justify-between font-mono text-[10px] text-[#9EB0C4]">
                      <span>아군 손실 -{rep.attackerLosses.toLocaleString()}</span>
                      <span>적군 손실 -{rep.defenderLosses.toLocaleString()}</span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* 우측 시네마틱 전투 리플레이 스테이지 + 로그 */}
            {selected && (
              <div className="space-y-3 lg:col-span-8">
                <BattleReplayStage
                  report={selected}
                  rounds={rounds}
                  effectiveIdx={effectiveIdx}
                  activeStep={activeStep}
                  isFinalStep={isFinalStep}
                  playing={playing}
                  speed={speed}
                  onTogglePlay={togglePlay}
                  onToggleSpeed={() => {
                    soundEngine.playClick();
                    setSpeed((s) => (s === 1 ? 2 : 1));
                  }}
                  onStepDelta={handleStepDelta}
                  onReset={handleResetReplay}
                  onJumpToStep={(idx) => {
                    setPlaying(false);
                    setStepIdx(idx);
                  }}
                />

                {/* 라운드별 전술 로그 */}
                <div className="rounded-[2px] border border-[#435263]/65 bg-[#141A22] p-2.5">
                  <div className="mb-1.5 flex items-center justify-between text-[11px] text-[#9EB0C4]">
                    <span className="flex items-center gap-1 font-semibold text-[#DFC186]">
                      <Shield className="h-3.5 w-3.5" />
                      전투 상세 기록 (행 클릭 시 해당 시점으로 이동)
                    </span>
                    <span>{selected.summary}</span>
                  </div>
                  <div className="max-h-48 space-y-1 overflow-y-auto pr-1 text-xs">
                    {rounds.map((log, idx) => {
                      const isCur = idx === effectiveIdx;
                      return (
                        <button
                          key={`${log.round}-${idx}`}
                          type="button"
                          onClick={() => {
                            setPlaying(false);
                            setStepIdx(idx);
                            soundEngine.playClick();
                          }}
                          className={`flex w-full items-center justify-between gap-2 rounded-[2px] border px-2.5 py-1.5 text-left transition ${
                            isCur
                              ? "border-[#E8CFA0] bg-[#26313E] text-[#FFF7E2]"
                              : log.actor === "ATTACKER"
                                ? "border-[#324152]/60 bg-[#18212C] text-[#D7E2EE] hover:border-[#BDA06E]/60"
                                : "border-[#543238]/60 bg-[#21181C] text-[#E9D5D8] hover:border-rose-400/60"
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-1.5">
                            <span className="shrink-0 font-mono text-[10px] font-bold text-[#DFC186]">
                              R{log.round}
                            </span>
                            <span className="truncate text-[11px]">{log.note}</span>
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            {log.statusApplied && (
                              <span
                                className={`rounded-[2px] border px-1 py-0.5 text-[9px] font-bold ${STATUS_BADGE_STYLES[log.statusApplied].className}`}
                              >
                                {log.statusLabel ?? STATUS_BADGE_STYLES[log.statusApplied].label}
                              </span>
                            )}
                            {log.damage > 0 && (
                              <span className="font-mono text-[10px] font-bold text-rose-300">
                                -{log.damage}
                              </span>
                            )}
                            {log.healed > 0 && (
                              <span className="font-mono text-[10px] font-bold text-emerald-300">
                                +{log.healed}
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
