"use client";

import { useState } from "react";
import { AlertTriangle, Clock, Compass, Eye, ShieldCheck, Sparkles, X } from "lucide-react";
import { useSharedNowMs } from "../hooks/useSharedClock";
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
import { BanditSubjugationPanel } from "./BanditSubjugationPanel";
import { BattleDrillAndStrategyPanel } from "./BattleDrillAndStrategyPanel";

interface ExpeditionModalProps {
  readonly player: PlayerEntity | null;
  readonly squads: ReadonlyArray<SquadEntity>;
  readonly myGenerals: ReadonlyArray<PlayerGeneralEntity>;
  readonly activeMarches: ReadonlyArray<MarchEntity>;
  readonly currentDay: 1 | 2 | 3;
  readonly nextDayCountdownLabel: string;
  readonly usage: ExpeditionDayUsageState;
  readonly activeExpedition: ActiveExpeditionRun | null;
  readonly isPending?: boolean;
  readonly onExecuteBandit?: (squadId: string, tier: 1 | 2 | 3 | 4 | 5) => void;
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
  isPending = false,
  onExecuteBandit,
  onStartExpedition,
  onResolveChoice,
  onClose,
}: ExpeditionModalProps) {
  const nowMs = useSharedNowMs(500);
  const activeExpSet = activeExpedition ? new Set([activeExpedition.squadId]) : new Set<string>();
  const deployment = classifySquadDeployments({
    squads,
    activeMarches,
    activeExpeditionSquadIds: activeExpSet,
    nowMs,
  });
  const eligibleRows = deployment.rows.filter(
    (r) =>
      (r.state === "IDLE" || r.state === "GARRISONED") &&
      Boolean(r.squad.commanderPgId) &&
      r.squad.troopsCount > 0
  );
  const [selectedSquadId, setSelectedSquadId] = useState<string>(
    eligibleRows[0]?.squad.id ?? squads[0]?.id ?? ""
  );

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
        {/* 수묵 변방 원정 키아트 헤더 */}
        <div
          className="relative overflow-hidden border-b border-[#BDA06E]/45 bg-[#121822] px-4 py-3"
          style={{
            backgroundImage: "url('/assets/scenes/expedition-frontier-bg.jpg')",
            backgroundSize: "cover",
            backgroundPosition: "center 38%",
          }}
        >
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0B101A]/76 via-[#121926]/38 to-[#1B1510]/68" />
          <div className="relative z-10 flex items-center justify-between gap-2">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2.5">
              <Compass className="h-4 w-4 shrink-0 text-[#F0D395] drop-shadow" />
              <div>
                <h2 className="text-sm font-black tracking-wide text-[#FFF7E2] drop-shadow">
                  변방 탐방 · 단기 원정
                </h2>
                <p className="text-[11px] text-[#D8E2EC]">체력 -10 · 30 / 60 / 90초 원정 · 안전 ×1 vs 심층 ×2</p>
              </div>
              <div className="flex items-center gap-1.5 rounded-[2px] border border-[#DFC186]/55 bg-[#1B1710]/85 px-2.5 py-1">
                <span className="text-[10.5px] font-black text-[#F0D395]">
                  Day {currentDay} 잔여 {remainingCount}/{dayLimit}
                </span>
                <span className="flex items-center gap-1">
                  {Array.from({ length: dayLimit }).map((_, idx) => (
                    <span
                      key={idx}
                      className={`h-2 w-2 rounded-full ${
                        idx < remainingCount
                          ? "bg-[#FACC15] shadow-[0_0_6px_rgba(250,204,21,0.75)]"
                          : "bg-slate-600/70"
                      }`}
                    />
                  ))}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="shrink-0 rounded border border-[#BDA06E]/40 bg-black/45 p-1 text-[#E6CFA0] backdrop-blur-sm hover:bg-[#2B3746] hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 space-y-3.5 overflow-y-auto p-4 text-xs">
          {/* 핵심 요약 바: 충전 시점 · 정찰 상태 */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#DFC186]/45 bg-[#141A24] px-3.5 py-2">
            <span className="text-[11px] font-bold text-[#DCE6F0]">
              출진 가능 부대 <strong className="font-mono text-[#F0D395]">{eligibleRows.length}</strong>/{squads.length}
            </span>
            <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
              <span className="text-sky-200">⏱ 다음 날 충전 {nextDayCountdownLabel}</span>
              {reconRemSec > 0 && (
                <span className="inline-flex items-center gap-1 rounded border border-emerald-400/50 bg-emerald-950/60 px-2 py-0.5 text-[10px] font-bold text-emerald-200">
                  <Eye className="h-3 w-3" /> 정찰 활성 {reconRemSec}초
                </span>
              )}
            </div>
          </div>

          {/* MOD-10: 실서버 도적 토벌 (일 +2 · 최대 6회 누적 충전) */}
          {player && (
            <BanditSubjugationPanel
              squads={squads}
              banditState={player.banditSubjugation ?? null}
              isPending={isPending}
              onExecuteBandit={onExecuteBandit}
            />
          )}

          {/* 진행 중인 탐방 선택 */}
          {activeExpedition && activeSite && (() => {
            const preview = previewExpeditionChoiceOutcomes(activeSite, activeExpedition.squadTroops);
            const totalDurationSec = Math.max(1, activeSite.durationSec);
            const progressPct = Math.min(
              100,
              Math.max(0, Math.round(((totalDurationSec - activeRemSec) / totalDurationSec) * 100))
            );
            return (
              <div className="space-y-2.5 rounded border-2 border-[#FACC15]/70 bg-[#1B2230] p-3.5 shadow-lg">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-black text-[#FEF08A]">
                    🧭 {activeSite.name} · {activeExpedition.squadName} ({activeExpedition.squadTroops.toLocaleString()})
                  </p>
                  <span className="inline-flex items-center gap-1 rounded border border-amber-400/60 bg-amber-950/70 px-2 py-0.5 font-mono text-xs font-black text-amber-200">
                    <Clock className="h-3.5 w-3.5" />
                    {activeRemSec > 0 ? `${activeRemSec}초` : "선택 가능"}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#DFC186] to-[#FACC15] transition-all duration-500"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div className="flex flex-col justify-between rounded border border-emerald-400/55 bg-emerald-950/30 p-3">
                    <div>
                      <p className="font-black text-emerald-200">🛡️ 안전 · ×1</p>
                      <p className="mt-1 text-[11px] text-emerald-100">{activeSite.safeRewardLabel}</p>
                      <p className="mt-0.5 font-mono text-[10.5px] text-emerald-300">부상 0명</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        onResolveChoice("SAFE_RETURN");
                      }}
                      className="mt-2.5 w-full rounded border border-emerald-400/70 bg-emerald-700/80 py-1.5 text-xs font-black text-white hover:bg-emerald-600"
                    >
                      귀환
                    </button>
                  </div>

                  <div className="flex flex-col justify-between rounded border border-amber-400/65 bg-amber-950/35 p-3">
                    <div>
                      <p className="flex items-center gap-1 font-black text-[#FEF08A]">
                        <Sparkles className="h-3.5 w-3.5" /> 심층 · ×2
                      </p>
                      <p className="mt-1 text-[11px] text-amber-100">{activeSite.deepRewardLabel}</p>
                      <p className="mt-0.5 flex items-center gap-1 font-mono text-[10.5px] text-rose-300">
                        <AlertTriangle className="h-3 w-3" /> 부상 ≤{preview.deep.maxWounded}명 (5%)
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        onResolveChoice("DEEP_EXPLORE");
                      }}
                      className="tactics-btn-gold mt-2.5 w-full rounded py-1.5 text-xs font-black"
                    >
                      탐사
                    </button>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* 출진 부대 선택 */}
          <div className="rounded border border-slate-700/80 bg-[#131922] p-3">
            <p className="mb-2 text-[11px] font-bold text-[#DFC186]">부대 선택 (체력 -10)</p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {deployment.rows.map((row) => {
                const cmd = row.squad.commanderPgId ? pgById.get(row.squad.commanderPgId) : null;
                const stam = cmd?.stamina ?? 0;
                const noCommanderOrTroops = !row.squad.commanderPgId || row.squad.troopsCount <= 0;
                const blocked =
                  (row.state !== "IDLE" && row.state !== "GARRISONED") || noCommanderOrTroops;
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
                        ⚔️ {row.squad.troopsCount.toLocaleString()} · ⚡
                        <strong className="text-emerald-300">{stam}</strong>
                        {!blocked && !lowStam && (
                          <span className="ml-1 text-amber-300">→{Math.max(0, stam - 10)}</span>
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
                      {row.stateLabel}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 탐방지 3종 */}
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
            {EXPEDITION_SITES.map((site) => {
              const disabled =
                Boolean(activeExpedition) || remainingCount <= 0 || !pickedSquad || !player;
              return (
                <div
                  key={site.id}
                  className="flex flex-col justify-between rounded border border-[#BDA06E]/45 bg-[#151C26] p-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-black text-[#FFF7E2]">{site.name}</h3>
                      <span className="rounded border border-sky-400/50 bg-sky-950/60 px-1.5 py-0.5 font-mono text-[10px] font-black text-sky-200">
                        ⏱ {site.durationSec}초 · ⚡-{site.staminaCost}
                      </span>
                    </div>
                    <div className="rounded bg-[#10161F] p-2 text-[10.5px] text-slate-200">
                      <p>🛡️ {site.safeRewardLabel}</p>
                      <p className="mt-0.5 text-amber-200">✨ ×2: {site.deepRewardLabel}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => {
                      if (!pickedSquad) return;
                      onStartExpedition(site.id, pickedSquad.id, currentDay);
                    }}
                    className="tactics-btn-gold mt-2.5 w-full rounded py-1.5 text-xs font-black disabled:opacity-40"
                  >
                    {activeExpedition ? "진행 중" : remainingCount <= 0 ? "소진" : "출발"}
                  </button>
                </div>
              );
            })}
          </div>

          <details className="rounded border border-emerald-400/30 bg-emerald-950/15 px-3 py-1.5 text-[10.5px] text-emerald-200">
            <summary className="flex cursor-pointer items-center gap-1.5 font-bold">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" /> 탐방 규칙 (도움말)
            </summary>
            <p className="mt-1.5 text-emerald-100/90">
              Day 1·2 각 3회, Day 3 2회(과금 추가 불가). 행군·교전 중 부대는 불가. 보상은 자원·전공·정찰 및 PMP 활동 훅(EXPEDITION_COMPLETE)만 기록되며 PMC 직접 지급은 없습니다.
            </p>
          </details>

          {/* MOD-19: 천하결전 공식 사창점병(1~10장) · 군략대(전략 카드 6종) · 연의(역사 사건 4종) 실서버 DB */}
          <BattleDrillAndStrategyPanel player={player} />
        </div>
      </div>
    </div>
  );
}
