"use client";

import { useEffect, useMemo, useState } from "react";
import {
  BarChart3,
  Crown,
  Flame,
  HeartHandshake,
  Lightbulb,
  ScrollText,
  Shield,
  Sparkles,
  X,
} from "lucide-react";
import type {
  BattleReportEntity,
  CityEntity,
  GeneralEntity,
} from "@/domain/entities/game-models";
import { analyzeBattleReport, type BattleComboSummary } from "@/domain/services/battle-analytics.service";
import { soundEngine } from "../assets/sound-engine";
import { BattleReplayStage, STATUS_BADGE_STYLES } from "./BattleReplayStage";

interface BattleReportModalProps {
  readonly reports: ReadonlyArray<BattleReportEntity>;
  readonly generals?: ReadonlyArray<GeneralEntity>;
  readonly cities?: ReadonlyArray<CityEntity>;
  readonly onClose: () => void;
}

const COMBO_TONE_STYLE: Readonly<Record<BattleComboSummary["tone"], string>> = {
  FIRE: "border-orange-400/70 bg-orange-950/75 text-orange-200",
  CONTROL: "border-purple-400/70 bg-purple-950/75 text-purple-200",
  SHIELD: "border-emerald-400/70 bg-emerald-950/75 text-emerald-200",
  KEY: "border-amber-300/80 bg-amber-950/75 text-amber-200",
};

export function BattleReportModal({
  reports,
  generals = [],
  cities = [],
  onClose,
}: BattleReportModalProps) {
  const [selectedId, setSelectedId] = useState<string>(reports[0]?.id ?? "");
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<1 | 2>(1);
  const [stepIdx, setStepIdx] = useState<number>(-1);
  const [detailTab, setDetailTab] = useState<"ANALYTICS" | "LOGS">("ANALYTICS");
  const [logFilter, setLogFilter] = useState<"ALL" | "SKILLS">("ALL");

  const selected = reports.find((r) => r.id === selectedId) ?? reports[0] ?? null;
  const rounds = useMemo(() => selected?.rounds ?? [], [selected]);
  const analytics = useMemo(
    () => (selected ? analyzeBattleReport(selected) : null),
    [selected]
  );

  const relatedCity = useMemo(() => {
    if (!selected) return null;
    if (selected.cityId) {
      const byId = cities.find((c) => c.id === selected.cityId);
      if (byId) return byId;
    }
    return (
      cities.find((c) => c.centerQ === selected.targetQ && c.centerR === selected.targetR) ?? null
    );
  }, [selected, cities]);

  const effectiveIdx = useMemo(() => {
    if (rounds.length === 0) return -1;
    if (stepIdx < 0) return rounds.length - 1;
    return Math.min(stepIdx, rounds.length - 1);
  }, [rounds.length, stepIdx]);

  const activeStep = effectiveIdx >= 0 ? rounds[effectiveIdx] ?? null : null;
  const isFinalStep = rounds.length === 0 || effectiveIdx >= rounds.length - 1;

  const filteredRounds = useMemo(() => {
    const indexed = rounds.map((log, idx) => ({ log, idx }));
    if (logFilter === "SKILLS") {
      return indexed.filter(
        ({ log }) => Boolean(log.skillTriggered || log.comboLabel || log.statusApplied)
      );
    }
    return indexed;
  }, [rounds, logFilter]);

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
      <div className="slg-frame slg-modal-shell flex flex-col overflow-hidden rounded-[3px] border border-[#BDA06E]/55">
        {/* 상단 헤더 */}
        <div className="flex items-center justify-between border-b border-[#BDA06E]/35 bg-[#18202A]/95 px-4 py-2.5">
          <div className="flex items-center gap-2">
            <ScrollText className="h-4 w-4 text-[#DFC186]" />
            <h2 className="text-sm font-bold tracking-wide text-[#EFE7D6]">
              전투 전보 · 전법 콤보 분석 &amp; 3vs3 리플레이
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
          <div className="grid flex-1 grid-cols-1 gap-3 overflow-y-auto p-3.5 lg:grid-cols-12">
            {/* 좌측 전보 목록 */}
            <div className="max-h-44 space-y-1.5 overflow-y-auto pr-1 lg:col-span-4 lg:max-h-[76vh]">
              {reports.map((rep) => {
                const isActive = selected?.id === rep.id;
                const repComboCount = rep.rounds.filter(
                  (r) => r.actor === "ATTACKER" && Boolean(r.comboLabel || r.isKeyTacticCombo)
                ).length;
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
                      <div className="flex items-center gap-1.5">
                        <span className={`rounded-[2px] border px-1.5 py-0.5 text-[10px] font-bold ${badgeCls}`}>
                          {outcomeText}
                        </span>
                        {rep.siegeDamage > 0 && (
                          <span className="rounded-[2px] border border-emerald-400/50 bg-emerald-950/70 px-1.5 py-0.5 text-[9px] font-bold text-emerald-200">
                            기부공성
                          </span>
                        )}
                        {repComboCount > 0 && (
                          <span className="rounded-[2px] border border-orange-400/60 bg-orange-950/70 px-1.5 py-0.5 text-[9px] font-bold text-orange-200">
                            콤보×{repComboCount}
                          </span>
                        )}
                      </div>
                      <span className="font-mono text-[10px] text-[#9EB0C4]">
                        ({rep.targetQ}, {rep.targetR})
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

            {/* 우측 시네마틱 전투 리플레이 스테이지 + 2탭 (전술 분석·MVP / 상세 로그) */}
            {selected && analytics && (
              <div className="space-y-3 lg:col-span-8">
                <BattleReplayStage
                  report={selected}
                  rounds={rounds}
                  generals={generals}
                  effectiveIdx={effectiveIdx}
                  activeStep={activeStep}
                  highlightStepIdx={analytics.highlightStepIdx}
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

                {/* PosMul 사회공헌(기부 성채 공성 기여) 배너 — 공성전일 때만 우아하게 표시 */}
                {(selected.siegeDamage > 0 || relatedCity?.bounty) && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-[2px] border border-emerald-400/50 bg-gradient-to-r from-emerald-950/70 via-[#122620] to-amber-950/40 px-3 py-2 text-[11px]">
                    <div className="flex items-center gap-2 text-emerald-100">
                      <HeartHandshake className="h-4 w-4 shrink-0 text-emerald-300" />
                      <span>
                        <strong className="text-emerald-300">PosMul 선한 영향력 기여</strong>
                        {relatedCity ? ` · ${relatedCity.name}` : ""}
                        {relatedCity?.bounty ? ` [${relatedCity.bounty.bountyTitle}]` : " 기부 성채"} 공성에{" "}
                        <strong className="font-mono text-amber-200">
                          성벽 피해 -{selected.siegeDamage.toLocaleString()}
                        </strong>{" "}
                        기록! 수성 확정 시 실제 사회공헌 물품 전달에 반영됩니다.
                      </span>
                    </div>
                  </div>
                )}

                {/* 하단 2탭 헤더: [전술 분석 · MVP] / [라운드 상세 로그] */}
                <div className="rounded-[2px] border border-[#435263]/65 bg-[#141A22] p-2.5">
                  <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-[#324050]/70 pb-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playClick();
                          setDetailTab("ANALYTICS");
                        }}
                        className={`flex items-center gap-1 rounded-[2px] border px-2.5 py-1 text-[11px] font-bold transition ${
                          detailTab === "ANALYTICS"
                            ? "border-[#E8CFA0] bg-[#2D2518] text-[#FFF3D1]"
                            : "border-[#3B4A5B] bg-[#18202B] text-[#9EB0C4] hover:text-white"
                        }`}
                      >
                        <BarChart3 className="h-3.5 w-3.5" />
                        전술 분석 · MVP
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playClick();
                          setDetailTab("LOGS");
                        }}
                        className={`flex items-center gap-1 rounded-[2px] border px-2.5 py-1 text-[11px] font-bold transition ${
                          detailTab === "LOGS"
                            ? "border-[#E8CFA0] bg-[#2D2518] text-[#FFF3D1]"
                            : "border-[#3B4A5B] bg-[#18202B] text-[#9EB0C4] hover:text-white"
                        }`}
                      >
                        <Shield className="h-3.5 w-3.5" />
                        라운드 상세 로그 ({rounds.length})
                      </button>
                    </div>

                    {detailTab === "ANALYTICS" ? (
                      <span className="font-mono text-[11px] font-bold text-[#F0D395]">
                        {analytics.efficiencyLabel}
                      </span>
                    ) : (
                      <div className="flex items-center gap-1 text-[10px]">
                        <button
                          type="button"
                          onClick={() => setLogFilter("ALL")}
                          className={`rounded-[2px] border px-2 py-0.5 font-bold ${
                            logFilter === "ALL"
                              ? "border-[#DFC186] bg-[#2A2418] text-[#F0D395]"
                              : "border-[#3C4B5C] bg-[#171E27] text-[#9EB0C4]"
                          }`}
                        >
                          전체
                        </button>
                        <button
                          type="button"
                          onClick={() => setLogFilter("SKILLS")}
                          className={`rounded-[2px] border px-2 py-0.5 font-bold ${
                            logFilter === "SKILLS"
                              ? "border-orange-400/80 bg-orange-950/75 text-orange-200"
                              : "border-[#3C4B5C] bg-[#171E27] text-[#9EB0C4]"
                          }`}
                        >
                          전법·콤보만
                        </button>
                      </div>
                    )}
                  </div>

                  {detailTab === "ANALYTICS" ? (
                    <div className="space-y-2.5">
                      {/* 핵심 시너지 & 콤보 칩 */}
                      <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                        <span className="inline-flex items-center gap-1 rounded-[2px] border border-[#BDA06E]/55 bg-[#222834] px-2 py-0.5 font-bold text-[#E8CFA0]">
                          <Sparkles className="h-3 w-3 text-[#F0D395]" />
                          아군 전법 발동 {analytics.totalSkillTriggers}회
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-[2px] border border-orange-400/60 bg-orange-950/60 px-2 py-0.5 font-bold text-orange-200">
                          <Flame className="h-3 w-3 text-orange-300" />
                          콤보 폭발 {analytics.totalComboTriggers}회
                        </span>
                        {analytics.combos.map((c) => (
                          <span
                            key={c.key}
                            className={`rounded-[2px] border px-2 py-0.5 font-bold ${COMBO_TONE_STYLE[c.tone]}`}
                          >
                            {c.label} ×{c.count}
                          </span>
                        ))}
                      </div>

                      {/* 무장별 활약 막대 그래프 (좌: 아군 / 우: 적군) */}
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <div className="space-y-1.5 rounded-[2px] border border-[#BDA06E]/35 bg-[#18202B] p-2">
                          <div className="flex items-center justify-between text-[10px] font-bold text-[#F0D395]">
                            <span>아군 무장별 기여도</span>
                            <span className="font-mono text-[#AEB9C6]">
                              총 피해 {analytics.totalAttackerDamage.toLocaleString()}
                              {analytics.totalAttackerHealed > 0
                                ? ` · 치유 +${analytics.totalAttackerHealed.toLocaleString()}`
                                : ""}
                            </span>
                          </div>
                          {analytics.attackerStats.length === 0 ? (
                            <p className="text-[10px] text-[#8E9EAD]">기록된 행동이 없습니다.</p>
                          ) : (
                            analytics.attackerStats.map((u) => (
                              <div key={`stat-atk-${u.generalName}`} className="space-y-0.5">
                                <div className="flex items-center justify-between text-[10.5px]">
                                  <span className="flex items-center gap-1 font-bold text-[#EFE7D6]">
                                    {u.isMvp && (
                                      <Crown className="h-3 w-3 text-amber-300" />
                                    )}
                                    {u.generalName}
                                    {u.isMvp && (
                                      <span className="rounded-[2px] bg-amber-400/20 px-1 text-[9px] font-black text-amber-300">
                                        MVP
                                      </span>
                                    )}
                                  </span>
                                  <span className="font-mono text-[10px] text-amber-200">
                                    피해 {u.totalDamage.toLocaleString()}
                                    {u.totalHealed > 0 ? ` · +${u.totalHealed.toLocaleString()}` : ""} ({u.sharePct}%)
                                  </span>
                                </div>
                                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#0E131B]">
                                  <div
                                    className="h-full bg-gradient-to-r from-[#B8924C] via-[#E8CFA0] to-[#FEF08A]"
                                    style={{ width: `${Math.min(100, u.sharePct)}%` }}
                                  />
                                </div>
                                {u.skillsUsed.length > 0 && (
                                  <div className="flex flex-wrap gap-1 pt-0.5">
                                    {u.skillsUsed.map((sk) => (
                                      <span
                                        key={`${u.generalName}-${sk}`}
                                        className="rounded-[2px] border border-[#435263] bg-[#121821] px-1.5 py-0.2 text-[9px] text-[#CBD6E2]"
                                      >
                                        {sk}
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>
                            ))
                          )}
                        </div>

                        <div className="space-y-1.5 rounded-[2px] border border-[#A3362C]/40 bg-[#1E171C] p-2">
                          <div className="flex items-center justify-between text-[10px] font-bold text-rose-300">
                            <span>적군 · 수비대 피해 분석</span>
                            <span className="font-mono text-[#C4AEB2]">
                              총 피해 {analytics.totalDefenderDamage.toLocaleString()}
                            </span>
                          </div>
                          {analytics.defenderStats.length === 0 ? (
                            <p className="text-[10px] text-[#A99296]">적군 행동 기록 없음</p>
                          ) : (
                            analytics.defenderStats.map((u) => (
                              <div key={`stat-def-${u.generalName}`} className="space-y-0.5">
                                <div className="flex items-center justify-between text-[10.5px]">
                                  <span className="font-bold text-rose-100">{u.generalName}</span>
                                  <span className="font-mono text-[10px] text-rose-200">
                                    피해 {u.totalDamage.toLocaleString()} ({u.sharePct}%)
                                  </span>
                                </div>
                                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#120D10]">
                                  <div
                                    className="h-full bg-gradient-to-r from-[#8E2822] to-[#F43F5E]"
                                    style={{ width: `${Math.min(100, u.sharePct)}%` }}
                                  />
                                </div>
                              </div>
                            ))
                          )}
                        </div>
                      </div>

                      {/* 1줄 전술 코칭 카드 */}
                      <div className="flex items-start gap-2 rounded-[2px] border border-sky-400/40 bg-sky-950/35 px-2.5 py-2 text-[11px] text-sky-100">
                        <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
                        <span>
                          <strong className="text-sky-200">전술 코칭:</strong> {analytics.coachingTip}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="max-h-52 space-y-1 overflow-y-auto pr-1 text-xs">
                      {filteredRounds.length === 0 ? (
                        <p className="py-4 text-center text-[11px] text-[#8E9EAD]">
                          해당 조건에 맞는 전법·콤보 로그가 없습니다.
                        </p>
                      ) : (
                        filteredRounds.map(({ log, idx }) => {
                          const isCur = idx === effectiveIdx;
                          const isCombo = Boolean(log.comboLabel || log.isKeyTacticCombo);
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
                                  : isCombo
                                    ? "border-orange-400/60 bg-orange-950/35 text-amber-100 hover:border-orange-300"
                                    : log.actor === "ATTACKER"
                                      ? "border-[#324152]/60 bg-[#18212C] text-[#D7E2EE] hover:border-[#BDA06E]/60"
                                      : "border-[#543238]/60 bg-[#21181C] text-[#E9D5D8] hover:border-rose-400/60"
                              }`}
                            >
                              <div className="flex min-w-0 items-center gap-1.5">
                                <span className="shrink-0 font-mono text-[10px] font-bold text-[#DFC186]">
                                  R{log.round}
                                </span>
                                {isCombo && (
                                  <span className="shrink-0 rounded-[2px] bg-orange-500/25 px-1 py-0.2 text-[9px] font-black text-orange-200">
                                    ★콤보
                                  </span>
                                )}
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
                        })
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
