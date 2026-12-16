"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Clock, MapPin, Navigation, RotateCcw, Shield, Swords, X } from "lucide-react";
import type {
  MarchEntity,
  PlayerEntity,
  SquadEntity,
} from "@/domain/entities/game-models";
import {
  ALLIANCE_STRATAGEMS,
  classifySquadDeployments,
  ENEMY_MARCH_WARNING_LEAD_SEC,
  getMarchCancelRefundInfo,
  type ActiveExpeditionRun,
  type ActiveStratagemEffect,
  type EnemyResponseMode,
  type IncomingEnemyMarch,
} from "@/domain/services/operations-and-events-policy";
import {
  estimateCommandQueuePlan,
  MAX_COMMAND_QUEUE_LENGTH,
  SQUAD_QUEUE_COMMAND_SPECS,
  type SquadActiveCommandQueue,
  type SquadQueueCommandItem,
} from "@/domain/services/command-queue-policy";
import {
  formatMarchSecondsLabel,
  PLAYER_LOOP_NUMBERS,
} from "@/domain/services/player-loop-config";
import { HexCoord } from "@/domain/value-objects/hex-coord";
import { soundEngine } from "../assets/sound-engine";

interface MarchFormationModalProps {
  readonly player: PlayerEntity | null;
  readonly squads: ReadonlyArray<SquadEntity>;
  readonly activeMarches: ReadonlyArray<MarchEntity>;
  readonly activeExpedition: ActiveExpeditionRun | null;
  readonly incomingEnemyMarches: ReadonlyArray<IncomingEnemyMarch>;
  readonly activeStratagems: ReadonlyArray<ActiveStratagemEffect>;
  readonly speedMultiplier?: number;
  readonly commandQueues?: Readonly<Record<string, SquadActiveCommandQueue>>;
  readonly commandQueueDrafts?: Readonly<Record<string, ReadonlyArray<SquadQueueCommandItem>>>;
  readonly onAbortCommandQueue?: (squadId: string) => void;
  readonly onClearCommandQueueDrafts?: () => void;
  readonly onStartCommandQueue?: (squadId: string) => void;
  readonly onFocusCoord: (q: number, r: number) => void;
  readonly onCancelOrRecallMarch: (squadId: string) => void;
  readonly onSpawnIncomingEnemy: () => void;
  readonly onRespondIncomingEnemy: (
    marchId: string,
    mode: EnemyResponseMode,
    interceptSquadId?: string | null
  ) => void;
  readonly onOpenSquadFormation: () => void;
  readonly onClose: () => void;
}

/**
 * D-11 · D-12 · D-13 & A-1: 행군포진 화면
 * - 부대 상태 단일 출처(본성 대기 / 주둔 중 / 행군 중 / 교전 중 / 탐방 중)
 * - 내 행군 목록: 지도 경로선·도착 타이머와 동일 수치 · 출발 10초 이내 취소 체력 50% 환급 · 실제 거리 귀환
 * - 적 행군 예고(도착 60초 전): 수비 배치 / 막사 후퇴 / 요격 출진 3종 실제 작동
 */
export function MarchFormationModal({
  player,
  squads,
  activeMarches,
  activeExpedition,
  incomingEnemyMarches,
  activeStratagems,
  speedMultiplier = 1,
  commandQueues = {},
  commandQueueDrafts = {},
  onAbortCommandQueue,
  onClearCommandQueueDrafts,
  onStartCommandQueue,
  onFocusCoord,
  onCancelOrRecallMarch,
  onSpawnIncomingEnemy,
  onRespondIncomingEnemy,
  onOpenSquadFormation,
  onClose,
}: MarchFormationModalProps) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 400);
    return () => window.clearInterval(id);
  }, []);

  const activeExpSet = activeExpedition ? new Set([activeExpedition.squadId]) : new Set<string>();
  const deployment = classifySquadDeployments({
    squads,
    activeMarches,
    activeExpeditionSquadIds: activeExpSet,
    nowMs,
  });

  const myMarches = activeMarches.filter(
    (m) => m.playerId === player?.id && m.status === "MARCHING"
  );
  const readyForIntercept = deployment.rows.filter(
    (r) => (r.state === "IDLE" || r.state === "GARRISONED") && r.squad.troopsCount >= 100
  );
  const [interceptSquadId, setInterceptSquadId] = useState<string>(
    readyForIntercept[0]?.squad.id ?? ""
  );

  // 도착 60초 전부터 예고되는 활성 적 행군
  const liveEnemyWarnings = incomingEnemyMarches.filter((inc) => {
    const remSec = Math.ceil((inc.arrivesAtMs - nowMs) / 1000);
    return inc.status === "INCOMING" && remSec > 0 && remSec <= ENEMY_MARCH_WARNING_LEAD_SEC + 15;
  });
  const liveStratagems = activeStratagems.filter((s) => s.expiresAtMs > nowMs);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-2 backdrop-blur-sm">
      <div className="slg-frame slg-modal-shell flex flex-col overflow-hidden rounded-[3px] border border-[#BDA06E]/55">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#BDA06E]/35 bg-[#18202A]/95 px-4 py-2.5">
          <div className="flex items-center gap-2">
            <Navigation className="h-4 w-4 text-sky-300" />
            <div>
              <h2 className="text-sm font-black text-[#FFF7E2]">
                행군포진 · 내 행군 통제 &amp; 적 행군 60초 예고 대응
              </h2>
              <p className="text-[11px] text-[#AEB9C6]">
                지도 경로선·도착 타이머와 동일 수치 · 창을 닫아도 행군은 백그라운드에서 계속 진행됩니다
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onOpenSquadFormation();
              }}
              className="rounded border border-[#DFC186]/55 bg-[#2A2418] px-2.5 py-1 text-[11px] font-bold text-[#F0D395] hover:bg-[#383020]"
            >
              부대 편성 열기
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded p-1 text-[#C4A874] hover:bg-[#2B3746] hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4 text-xs">
          {/* A-1: 부대 배치 단일 출처 요약 */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#DFC186]/45 bg-[#141A24] px-3.5 py-2">
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <span className="font-bold text-[#F0D395]">부대 현황 (단일 출처):</span>
              <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-slate-200">
                본성 대기 {deployment.idleCount}
              </span>
              <span className="rounded bg-emerald-950/70 px-2 py-0.5 font-mono text-emerald-200">
                주둔 중 {deployment.garrisonedCount}
              </span>
              <span className="rounded bg-sky-950/70 px-2 py-0.5 font-mono text-sky-200">
                행군 중 {deployment.marchingCount}
              </span>
              <span className="rounded bg-rose-950/70 px-2 py-0.5 font-mono text-rose-200">
                교전 중 {deployment.clashingCount}
              </span>
              {deployment.expeditionCount > 0 && (
                <span className="rounded bg-amber-950/70 px-2 py-0.5 font-mono text-amber-200">
                  탐방 중 {deployment.expeditionCount}
                </span>
              )}
            </div>
            {liveStratagems.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {liveStratagems.map((st) => {
                  const spec = ALLIANCE_STRATAGEMS.find((s) => s.id === st.stratagemId);
                  const rem = Math.max(0, Math.ceil((st.expiresAtMs - nowMs) / 1000));
                  return (
                    <span
                      key={st.id}
                      className="rounded border border-amber-400/55 bg-amber-950/60 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-200"
                    >
                      계책 [{spec?.name}] {rem}초
                    </span>
                  );
                })}
              </div>
            )}
          </div>

          {/* D-11: 내 행군 목록 */}
          <section className="space-y-2 rounded border border-sky-400/35 bg-[#121822] p-3.5">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 font-black text-sky-200">
                <Swords className="h-4 w-4" /> 내 행군 목록 ({myMarches.length})
              </h3>
              <span className="text-[10.5px] text-slate-400">
                취소 규칙: 출발 10초 이내 체력 50% 환급 · 이후 환급 없음 · 실제 거리 귀환
              </span>
            </div>

            {myMarches.length === 0 ? (
              <p className="rounded border border-slate-700/60 bg-slate-900/50 p-3 text-center text-[11px] text-slate-400">
                현재 이동 중인 내 부대가 없습니다. 지도에서 타일을 선택해 출진하거나 동맹 집결에 참가하세요.
              </p>
            ) : (
              <div className="space-y-2">
                {myMarches.map((m) => {
                  const remSec = Math.max(
                    0,
                    Math.round(((Date.parse(m.arrivesAt) - nowMs) / 1000) * 10) / 10
                  );
                  const dist = Math.max(
                    1,
                    new HexCoord(m.originQ, m.originR).distanceTo(new HexCoord(m.targetQ, m.targetR))
                  );
                  const estStam =
                    typeof m.staminaSpent === "number" && m.staminaSpent > 0
                      ? m.staminaSpent
                      : Math.min(
                          35,
                          dist * PLAYER_LOOP_NUMBERS.STAMINA_COST_PER_TILE +
                            PLAYER_LOOP_NUMBERS.STAMINA_COST_PER_BATTLE
                        );
                  const refund = getMarchCancelRefundInfo(m.departedAt, estStam, nowMs);
                  const isReturn = m.actionType === "RETURN";
                  return (
                    <div
                      key={m.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded border border-sky-400/35 bg-sky-950/20 px-3 py-2"
                    >
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-bold text-white">
                            {m.commanderName ?? "부대"} ({isReturn ? "귀환 중" : m.actionType === "SIEGE" ? "공성 행군" : "개척 행군"})
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              soundEngine.playClick();
                              onFocusCoord(m.targetQ, m.targetR);
                              onClose();
                            }}
                            className="inline-flex items-center gap-0.5 rounded bg-sky-500/20 px-1.5 py-px font-mono text-[10.5px] font-bold text-sky-200 hover:bg-sky-500/35"
                          >
                            <MapPin className="h-3 w-3" />({m.originQ},{m.originR}) → ({m.targetQ},{m.targetR})
                          </button>
                        </div>
                        <p className="flex flex-wrap items-center gap-2 font-mono text-[10.5px] text-slate-300">
                          <span className="text-[#FEF08A]">도착까지 {formatMarchSecondsLabel(remSec)}</span>
                          {!isReturn && (
                            <span className={refund.withinWindow ? "text-emerald-300" : "text-slate-400"}>
                              {refund.withinWindow
                                ? `취소 시 체력 +${refund.refundStamina} 환급 (${refund.remainingWindowSec}초 남음)`
                                : "10초 경과 · 취소 시 체력 환급 없음"}
                            </span>
                          )}
                        </p>
                      </div>
                      {!isReturn && (
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playClick();
                            onCancelOrRecallMarch(m.squadId);
                          }}
                          className="inline-flex items-center gap-1 rounded border border-amber-400/60 bg-amber-950/70 px-3 py-1.5 text-[11px] font-black text-amber-100 hover:bg-amber-900/80"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          행군 취소 · 귀환
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* E-12 ~ E-18 · #7: 부대 지령대열(실행 중 vs 초안 건수 명확 구분 · 실행 중 대열 존재 시 즉시 활성화) */}
          {(() => {
            const runningIds = Object.keys(commandQueues);
            const runningCount = runningIds.length;
            const draftEntries = Object.entries(commandQueueDrafts).filter(([, d]) => d.length > 0);
            const draftCount = draftEntries.length;
            return (
          <section className="space-y-2 rounded border border-amber-400/40 bg-[#141A24] p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="flex items-center gap-1.5 font-black text-[#F0D395]">
                  <Navigation className="h-4 w-4 text-amber-300" />
                  부대 지령대열 (실행 중 {runningCount}건 · 초안 {draftCount}건)
                </h3>
                <span className="text-[10px] text-slate-400">
                  1번 삭제 불가 · 실행 중 편집 불가 · 다른 명령 시 중단 · 실패 시 전보 기록
                </span>
              </div>
              {(onAbortCommandQueue || onClearCommandQueueDrafts) && (
                <button
                  type="button"
                  disabled={runningCount === 0 && draftCount === 0}
                  onClick={() => {
                    if (runningCount > 0 && onAbortCommandQueue) {
                      for (const sqId of runningIds) {
                        onAbortCommandQueue(sqId);
                      }
                    } else if (draftCount > 0 && onClearCommandQueueDrafts) {
                      onClearCommandQueueDrafts();
                    }
                  }}
                  className={`rounded border px-3 py-1 text-[10.5px] font-black transition ${
                    runningCount > 0
                      ? "border-rose-300 bg-rose-700 text-white shadow-[0_0_12px_rgba(244,63,94,0.45)] hover:bg-rose-600"
                      : draftCount > 0
                        ? "border-amber-300/75 bg-amber-900/80 text-amber-100 hover:bg-amber-800"
                        : "border-slate-700 bg-slate-900/70 text-slate-400 opacity-60"
                  }`}
                >
                  {runningCount > 0
                    ? `🛑 실행 중 중단 (${runningCount}건)`
                    : draftCount > 0
                      ? `🗑️ 초안 삭제 (${draftCount}건)`
                      : "지령대열 없음 (0건)"}
                </button>
              )}
            </div>
            {Object.values(commandQueues).length === 0 &&
            Object.values(commandQueueDrafts).every((d) => d.length === 0) ? (
              <p className="rounded border border-slate-700/60 bg-slate-900/50 p-2.5 text-center text-[11px] text-slate-400">
                실행 중이거나 편성된 지령대열이 없습니다. 지도에서 타일을 눌러 [지령대열 추가]로 최대 3개 명령을 순서대로 예약하세요.
              </p>
            ) : (
              <div className="space-y-2">
                {Object.values(commandQueues).map((q) => {
                  const sq = squads.find((s) => s.id === q.squadId);
                  const activeMarch = myMarches.find((m) => m.squadId === q.squadId);
                  const originQ = activeMarch?.originQ ?? sq?.currentQ ?? player?.homeQ ?? 0;
                  const originR = activeMarch?.originR ?? sq?.currentR ?? player?.homeR ?? 0;
                  const plan = estimateCommandQueuePlan({
                    originQ,
                    originR,
                    commands: q.commands,
                    speedMultiplier,
                    nowMs,
                    startStepIndex: q.currentIndex,
                    activeStepEndsAtMs: activeMarch ? Date.parse(activeMarch.arrivesAt) : null,
                  });
                  const remainingStepsCount = Math.max(0, q.commands.length - q.currentIndex - 1);
                  const formatClock = (ms: number) =>
                    new Date(ms).toLocaleTimeString("ko-KR", {
                      hour: "2-digit",
                      minute: "2-digit",
                      second: "2-digit",
                      hour12: false,
                    });
                  return (
                    <div
                      key={q.squadId}
                      className="space-y-1.5 rounded border border-amber-400/50 bg-amber-950/25 px-3 py-2 text-[11px]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-bold text-[#FEF08A]">
                          {sq?.name ?? q.squadId} · 현재 {q.currentIndex + 1}/{q.commands.length}단계 실행 중 · 남은 단계 {remainingStepsCount}개 (총 체력 -{plan.totalStaminaCost})
                        </p>
                        {onAbortCommandQueue && (
                          <button
                            type="button"
                            onClick={() => onAbortCommandQueue(q.squadId)}
                            className="rounded border border-rose-400/60 bg-rose-950/60 px-2.5 py-1 text-[10.5px] font-bold text-rose-200 hover:bg-rose-900/70"
                          >
                            지령대열 중단 (전보 기록)
                          </button>
                        )}
                      </div>
                      <div className="space-y-1">
                        {plan.steps.map((st) => {
                          const isCurrent = st.stepIndex === q.currentIndex;
                          const isDone = st.stepIndex < q.currentIndex;
                          return (
                            <div
                              key={st.command.id}
                              className={`flex flex-wrap items-center justify-between gap-2 rounded px-2 py-1 font-mono text-[10px] ${
                                isCurrent
                                  ? "border border-amber-400/70 bg-amber-400/20 text-[#FEF08A]"
                                  : isDone
                                    ? "bg-slate-900/50 text-slate-500 line-through"
                                    : "bg-slate-900/70 text-slate-200"
                              }`}
                            >
                              <span>
                                {st.stepIndex + 1}단계 [{SQUAD_QUEUE_COMMAND_SPECS[st.command.type].label}] (
                                {st.command.targetQ},{st.command.targetR}) · {st.distanceTiles}칸 ·{" "}
                                {formatMarchSecondsLabel(st.durationSec)} · 체력 -{st.staminaCost}
                              </span>
                              <span className="text-sky-300">
                                {isDone
                                  ? "완료"
                                  : isCurrent
                                    ? `진행 중 · 도착 예정 ${formatClock(st.estimatedArrivalAtMs)}`
                                    : `대기 · 예상 도착 ${formatClock(st.estimatedArrivalAtMs)}`}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
                {Object.entries(commandQueueDrafts)
                  .filter(([, draft]) => draft.length > 0)
                  .map(([squadId, draft]) => {
                    const sq = squads.find((s) => s.id === squadId);
                    return (
                      <div
                        key={`draft-${squadId}`}
                        className="flex flex-wrap items-center justify-between gap-2 rounded border border-sky-400/40 bg-sky-950/20 px-3 py-2 text-[11px]"
                      >
                        <div className="space-y-0.5">
                          <p className="font-bold text-sky-200">
                            [초안 유지] {sq?.name ?? squadId} ({draft.length}/{MAX_COMMAND_QUEUE_LENGTH})
                          </p>
                          <p className="font-mono text-[10px] text-slate-300">
                            {draft
                              .map(
                                (c, i) =>
                                  `${i + 1}.${SQUAD_QUEUE_COMMAND_SPECS[c.type].label}(${c.targetQ},${c.targetR})`
                              )
                              .join(" → ")}
                          </p>
                        </div>
                        {onStartCommandQueue && (
                          <button
                            type="button"
                            onClick={() => onStartCommandQueue(squadId)}
                            className="tactics-btn-gold rounded px-2.5 py-1 text-[10.5px] font-black"
                          >
                            지령대열 실행
                          </button>
                        )}
                      </div>
                    );
                  })}
              </div>
            )}
          </section>
            );
          })()}

          {/* D-12: 적 행군 예고 (도착 60초 전부터 표시 + 대응 선택지 3종 실제 작동) */}
          <section className="space-y-2.5 rounded border border-rose-400/45 bg-rose-950/20 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 font-black text-rose-200">
                <AlertTriangle className="h-4 w-4 text-rose-400" />
                적 행군 예고 (도착 60초 전 경보 · {liveEnemyWarnings.length}건)
              </h3>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  onSpawnIncomingEnemy();
                }}
                className="rounded border border-rose-400/60 bg-rose-900/70 px-2.5 py-1 text-[10.5px] font-black text-rose-100 hover:bg-rose-800/80"
              >
                + 전선 적 접근 감지 (55초 예고)
              </button>
            </div>

            {readyForIntercept.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <span className="text-slate-300">요격 출진 부대:</span>
                <select
                  value={interceptSquadId || readyForIntercept[0]?.squad.id || ""}
                  onChange={(e) => setInterceptSquadId(e.target.value)}
                  className="rounded border border-slate-600 bg-slate-900 px-2 py-1 text-xs text-white"
                >
                  {readyForIntercept.map((r) => (
                    <option key={r.squad.id} value={r.squad.id}>
                      {r.squad.name} ({r.squad.troopsCount.toLocaleString()}명 · {r.stateLabel})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {liveEnemyWarnings.length === 0 ? (
              <p className="rounded border border-rose-400/20 bg-black/25 p-3 text-center text-[11px] text-slate-300">
                현재 도착 60초 이내 접근 중인 적 행군이 없습니다. 상단 [+ 전선 적 접근 감지]로 적 행군 대응 3종을 바로 테스트할 수 있습니다.
              </p>
            ) : (
              <div className="space-y-2.5">
                {liveEnemyWarnings.map((inc) => {
                  const remSec = Math.max(0, Math.ceil((inc.arrivesAtMs - nowMs) / 1000));
                  const midQ = Math.round((inc.originQ + inc.targetQ) / 2);
                  const midR = Math.round((inc.originR + inc.targetR) / 2);
                  return (
                    <div
                      key={inc.id}
                      className="space-y-2 rounded border border-rose-400/60 bg-[#1B1218] p-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="font-black text-rose-100">
                            🚨 {inc.attackerName} ({inc.attackerTroops.toLocaleString()}명) → {inc.targetLabel}
                          </p>
                          <p className="font-mono text-[10.5px] text-rose-200/85">
                            경로 ({inc.originQ},{inc.originR}) → ({inc.targetQ},{inc.targetR}) · 중간 요격 지점 ({midQ},{midR})
                          </p>
                        </div>
                        <span className="inline-flex items-center gap-1 rounded bg-rose-600 px-2 py-0.5 font-mono text-xs font-black text-white">
                          <Clock className="h-3.5 w-3.5" /> 도착 {remSec}초 전
                        </span>
                      </div>

                      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                        <button
                          type="button"
                          onClick={() => onRespondIncomingEnemy(inc.id, "DEFEND")}
                          className="flex flex-col items-center rounded border border-emerald-400/60 bg-emerald-950/60 px-2.5 py-2 text-center hover:bg-emerald-900/70"
                        >
                          <span className="inline-flex items-center gap-1 font-black text-emerald-200">
                            <Shield className="h-3.5 w-3.5" /> 수비 배치
                          </span>
                          <span className="text-[10px] text-emerald-100/85">예비병 250명 투입 방어</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onRespondIncomingEnemy(inc.id, "RETREAT")}
                          className="flex flex-col items-center rounded border border-amber-400/60 bg-amber-950/60 px-2.5 py-2 text-center hover:bg-amber-900/70"
                        >
                          <span className="inline-flex items-center gap-1 font-black text-amber-200">
                            <RotateCcw className="h-3.5 w-3.5" /> 막사 후퇴
                          </span>
                          <span className="text-[10px] text-amber-100/85">영지 포기 · 병력 100% 보존</span>
                        </button>
                        <button
                          type="button"
                          disabled={readyForIntercept.length === 0}
                          onClick={() =>
                            onRespondIncomingEnemy(
                              inc.id,
                              "INTERCEPT",
                              interceptSquadId || readyForIntercept[0]?.squad.id
                            )
                          }
                          className="flex flex-col items-center rounded border border-sky-400/60 bg-sky-950/60 px-2.5 py-2 text-center hover:bg-sky-900/70 disabled:opacity-40"
                        >
                          <span className="inline-flex items-center gap-1 font-black text-sky-200">
                            <Swords className="h-3.5 w-3.5" /> 요격 출진
                          </span>
                          <span className="text-[10px] text-sky-100/85">중간 ({midQ},{midR}) 실제 교전</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
