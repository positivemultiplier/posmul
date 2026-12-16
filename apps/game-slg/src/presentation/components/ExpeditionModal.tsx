"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Clock, Compass, Eye, ShieldCheck, Sparkles, X } from "lucide-react";
import type {
  MarchEntity,
  PlayerEntity,
  PlayerGeneralEntity,
  SquadEntity,
} from "@/domain/entities/game-models";
import {
  classifySquadDeployments,
  EXPEDITION_DAILY_LIMITS,
  EXPEDITION_SITES,
  getExpeditionRemainingCount,
  previewExpeditionChoiceOutcomes,
  type ActiveExpeditionRun,
  type ExpeditionChoiceMode,
  type ExpeditionDayUsageState,
  type ExpeditionSiteId,
} from "@/domain/services/operations-and-events-policy";
import { soundEngine } from "../assets/sound-engine";

interface ExpeditionModalProps {
  readonly player: PlayerEntity | null;
  readonly squads: ReadonlyArray<SquadEntity>;
  readonly myGenerals: ReadonlyArray<PlayerGeneralEntity>;
  readonly activeMarches: ReadonlyArray<MarchEntity>;
  readonly currentDay: 1 | 2 | 3;
  readonly nextDayCountdownLabel: string;
  readonly usage: ExpeditionDayUsageState;
  readonly activeExpedition: ActiveExpeditionRun | null;
  readonly onStartExpedition: (siteId: ExpeditionSiteId, squadId: string, currentDay: 1 | 2 | 3) => void;
  readonly onResolveChoice: (choice: ExpeditionChoiceMode) => void;
  readonly onClose: () => void;
}

/**
 * B-5 · B-6 · B-7: 탐방 (부대 체력을 쓰는 짧은 원정)
 * - 탐방지 3종: 폐촌(30초) · 고전장(60초) · 봉화대(90초), 부대 체력 10 소비, 행군 중 부대 불가
 * - 탐방 중 선택 1회: 안전 귀환(보상 확정) vs 깊이 탐사(보상 2배 · 부상병 최대 병력 5% 발생 가능)
 * - 횟수 제한: Day 1·2 각 3회, Day 3 2회 (과금 추가 불가 · PMP 훅만 연결 · PMC 지급 금지)
 */
export function ExpeditionModal({
  player,
  squads,
  myGenerals,
  activeMarches,
  currentDay,
  nextDayCountdownLabel,
  usage,
  activeExpedition,
  onStartExpedition,
  onResolveChoice,
  onClose,
}: ExpeditionModalProps) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const activeExpSet = activeExpedition ? new Set([activeExpedition.squadId]) : new Set<string>();
  const deployment = classifySquadDeployments({
    squads,
    activeMarches,
    activeExpeditionSquadIds: activeExpSet,
    nowMs,
  });
  const eligibleRows = deployment.rows.filter(
    (r) => r.state === "IDLE" || r.state === "GARRISONED"
  );
  const [selectedSquadId, setSelectedSquadId] = useState<string>(
    eligibleRows[0]?.squad.id ?? squads[0]?.id ?? ""
  );

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 500);
    return () => window.clearInterval(id);
  }, []);

  const pgById = new Map(myGenerals.map((pg) => [pg.id, pg]));
  const effectiveUsed = usage.day === currentDay ? usage.usedCount : 0;
  const dayLimit = EXPEDITION_DAILY_LIMITS[currentDay] ?? 2;
  const remainingCount = getExpeditionRemainingCount(currentDay, effectiveUsed);
  const activeSite = activeExpedition
    ? EXPEDITION_SITES.find((s) => s.id === activeExpedition.siteId) ?? null
    : null;
  const activeRemSec = activeExpedition
    ? Math.max(0, Math.ceil((activeExpedition.endsAtMs - nowMs) / 1000))
    : 0;
  const reconRemSec = Math.max(0, Math.ceil((usage.enemyReconUntilMs - nowMs) / 1000));
  const pickedSquad =
    eligibleRows.find((r) => r.squad.id === selectedSquadId)?.squad ?? eligibleRows[0]?.squad ?? null;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-2 backdrop-blur-sm">
      <div className="slg-frame slg-modal-shell flex flex-col overflow-hidden rounded-[3px] border border-[#BDA06E]/55">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#BDA06E]/35 bg-[#18202A]/95 px-4 py-2.5">
          <div className="flex items-center gap-2">
            <Compass className="h-4 w-4 text-[#F0D395]" />
            <div>
              <h2 className="text-sm font-black text-[#FFF7E2]">
                탐방 원정 · 부대 체력을 쓰는 짧은 원정 (30 / 60 / 90초)
              </h2>
              <p className="text-[11px] text-[#AEB9C6]">
                자원·전공·적 행군 정보 획득 + PMP 활동 훅 연결 · 과금 횟수 추가 및 PMC 직접 지급 없음
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-[#C4A874] hover:bg-[#2B3746] hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-3.5 overflow-y-auto p-4 text-xs">
          {/* B-7: 남은 탐방 횟수 + 다음 Day 충전 시점 + 봉화대 정찰 상태 */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#DFC186]/45 bg-[#141A24] px-3.5 py-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded bg-[#DFC186] px-2 py-0.5 text-[10.5px] font-black text-ink-950">
                Day {currentDay} 탐방 잔여 {remainingCount} / {dayLimit}회
              </span>
              <span className="text-[11px] text-slate-300">
                Day 1·2 각 3회 · Day 3 2회 (과금 추가 불가)
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
              <span className="text-sky-200">
                다음 Day 충전까지: <strong>{nextDayCountdownLabel}</strong>
              </span>
              {reconRemSec > 0 && (
                <span className="inline-flex items-center gap-1 rounded border border-emerald-400/50 bg-emerald-950/60 px-2 py-0.5 text-[10px] font-bold text-emerald-200">
                  <Eye className="h-3 w-3" /> 봉화대 적 행군 공개 {reconRemSec}초
                </span>
              )}
            </div>
          </div>

          {/* B-6: 진행 중인 탐방 원정 + 선택 1회(안전 귀환 vs 깊이 탐사) */}
          {activeExpedition && activeSite && (() => {
            const preview = previewExpeditionChoiceOutcomes(activeSite, activeExpedition.squadTroops);
            return (
              <div className="space-y-3 rounded border-2 border-[#FACC15]/70 bg-[#1B2230] p-4 shadow-lg">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-black text-[#FEF08A]">
                      🧭 [{activeSite.name}] 원정 진행 중 · {activeExpedition.squadName} ({activeExpedition.squadTroops.toLocaleString()}명)
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-300">
                      탐방 중 1회 선택: 안전 귀환(보상 확정) vs 깊이 탐사(보상 2배 · 부상병 발생 가능)
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded border border-amber-400/60 bg-amber-950/70 px-2.5 py-1 font-mono text-xs font-black text-amber-200">
                    <Clock className="h-3.5 w-3.5" />
                    {activeRemSec > 0 ? `남은 시간 ${activeRemSec}초` : "원정 도착 · 선택 대기"}
                  </span>
                </div>

                {/* 선택 전 양쪽 결과 숫자 비교 */}
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div className="flex flex-col justify-between rounded border border-emerald-400/55 bg-emerald-950/30 p-3">
                    <div>
                      <p className="font-black text-emerald-200">🛡️ 안전 귀환 (보상 1배 확정)</p>
                      <p className="mt-1 text-[11px] text-emerald-100">
                        {activeSite.safeRewardLabel}
                      </p>
                      <p className="mt-1 font-mono text-[10.5px] text-emerald-300">
                        예상 부상병: 0명 (병력 손실 0%)
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        onResolveChoice("SAFE_RETURN");
                      }}
                      className="mt-3 w-full rounded border border-emerald-400/70 bg-emerald-700/80 py-2 text-xs font-black text-white hover:bg-emerald-600"
                    >
                      안전 귀환 선택 (확정 보상 수령)
                    </button>
                  </div>

                  <div className="flex flex-col justify-between rounded border border-amber-400/65 bg-amber-950/35 p-3">
                    <div>
                      <p className="flex items-center gap-1 font-black text-[#FEF08A]">
                        <Sparkles className="h-3.5 w-3.5" /> 깊이 탐사 (보상 2배 · 리스크)
                      </p>
                      <p className="mt-1 text-[11px] text-amber-100">
                        {activeSite.deepRewardLabel}
                      </p>
                      <p className="mt-1 flex items-center gap-1 font-mono text-[10.5px] text-rose-300">
                        <AlertTriangle className="h-3 w-3" />
                        예상 부상병: 최대 {preview.deep.maxWounded}명 (병력의 5% 상한)
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        onResolveChoice("DEEP_EXPLORE");
                      }}
                      className="tactics-btn-gold mt-3 w-full rounded py-2 text-xs font-black"
                    >
                      깊이 탐사 선택 (보상 2배 도전)
                    </button>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* 출진 부대 선택 (행군 중 부대 탐방 불가 표시) */}
          <div className="rounded border border-slate-700/80 bg-[#131922] p-3">
            <p className="mb-2 text-[11px] font-bold text-[#DFC186]">
              1. 탐방 출진 부대 선택 (체력 10 소비 · 행군/교전 중 부대 불가)
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {deployment.rows.map((row) => {
                const cmd = row.squad.commanderPgId ? pgById.get(row.squad.commanderPgId) : null;
                const stam = cmd?.stamina ?? 0;
                const blocked =
                  row.state !== "IDLE" && row.state !== "GARRISONED";
                const lowStam = stam < 10;
                const selected = pickedSquad?.id === row.squad.id && !blocked;
                return (
                  <button
                    key={row.squad.id}
                    type="button"
                    disabled={blocked || lowStam}
                    onClick={() => {
                      soundEngine.playClick();
                      setSelectedSquadId(row.squad.id);
                    }}
                    className={`flex items-center justify-between rounded border px-3 py-2 text-left transition disabled:opacity-45 ${
                      selected
                        ? "border-[#FACC15] bg-amber-950/40 text-white"
                        : "border-slate-700 bg-slate-900/70 text-slate-300 hover:border-slate-500"
                    }`}
                  >
                    <div>
                      <p className="font-bold">{row.squad.name}</p>
                      <p className="font-mono text-[10.5px] text-slate-400">
                        병력 {row.squad.troopsCount.toLocaleString()} · 체력{" "}
                        <strong className="text-emerald-300">{stam}</strong>/100
                        {!blocked && !lowStam && (
                          <span className="ml-1 text-amber-300">
                            (출발 시 → {Math.max(0, stam - 10)})
                          </span>
                        )}
                      </p>
                    </div>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-black ${
                        blocked
                          ? "bg-rose-950 text-rose-200"
                          : "bg-emerald-950 text-emerald-200"
                      }`}
                    >
                      {blocked ? `${row.stateLabel} (불가)` : row.stateLabel}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* B-5: 탐방지 3종 (폐촌 · 고전장 · 봉화대) */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {EXPEDITION_SITES.map((site) => {
              const disabled =
                Boolean(activeExpedition) || remainingCount <= 0 || !pickedSquad || !player;
              return (
                <div
                  key={site.id}
                  className="flex flex-col justify-between rounded border border-[#BDA06E]/45 bg-[#151C26] p-3.5"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-black text-[#FFF7E2]">{site.name}</h3>
                      <span className="rounded border border-sky-400/50 bg-sky-950/60 px-2 py-0.5 font-mono text-[10.5px] font-black text-sky-200">
                        {site.durationSec}초
                      </span>
                    </div>
                    <p className="font-mono text-[10.5px] text-amber-200">
                      체력 소비: -{site.staminaCost} · PMP 훅 연결
                    </p>
                    <div className="rounded bg-[#10161F] p-2 text-[10.5px] leading-relaxed text-slate-200">
                      <p>
                        <strong className="text-emerald-300">안전 귀환:</strong> {site.safeRewardLabel}
                      </p>
                      <p className="mt-1">
                        <strong className="text-amber-300">깊이 탐사:</strong> {site.deepRewardLabel}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => {
                      if (!pickedSquad) return;
                      onStartExpedition(site.id, pickedSquad.id, currentDay);
                    }}
                    className="tactics-btn-gold mt-3 w-full rounded py-2 text-xs font-black disabled:opacity-40"
                  >
                    {activeExpedition
                      ? "원정 진행 중"
                      : remainingCount <= 0
                        ? `Day ${currentDay} 횟수 소진`
                        : `${site.name} 원정 출발 (${site.durationSec}초)`}
                  </button>
                </div>
              );
            })}
          </div>

          <div className="flex items-center gap-2 rounded border border-emerald-400/35 bg-emerald-950/20 px-3 py-2 text-[10.5px] text-emerald-200">
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-300" />
            <span>
              PosMul 경제 가드레일: 탐방 보상은 자원·전공·정찰 정보와 <strong>PMP 활동 훅(EXPEDITION_COMPLETE)</strong>만 연결되며, PMC 직접 지급 및 과금 횟수 추가는 전면 금지됩니다.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
