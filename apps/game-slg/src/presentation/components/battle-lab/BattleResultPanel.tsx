"use client";

import { useState } from "react";
import {
  BarChart3,
  Castle,
  Dices,
  Flame,
  HeartPulse,
  Play,
  ShieldAlert,
  Sparkles,
  Trophy,
  Zap,
} from "lucide-react";
import type {
  CombatV3Result,
  ElementalExplosionCode,
} from "@/domain/services/combat-v2-engine";
import {
  EXPLOSION_BADGE_META,
  REACTION_EVENT_LABELS,
  type BatchSeriesSummary,
} from "./battle-lab-types";

interface BattleResultPanelProps {
  readonly attackerName: string;
  readonly defenderName: string;
  readonly attackerMaxTroops: number;
  readonly defenderMaxTroops: number;
  readonly seed: number;
  readonly isCitySiege: boolean;
  readonly singleResult: CombatV3Result | null;
  readonly batchSummary: BatchSeriesSummary | null;
  readonly onChangeSeed: (seed: number) => void;
  readonly onToggleSiege: () => void;
  readonly onRunSingle: () => void;
  readonly onRunBatch20: () => void;
}

export function BattleResultPanel({
  attackerName,
  defenderName,
  attackerMaxTroops,
  defenderMaxTroops,
  seed,
  isCitySiege,
  singleResult,
  batchSummary,
  onChangeSeed,
  onToggleSiege,
  onRunSingle,
  onRunBatch20,
}: BattleResultPanelProps) {
  const [highlightsOnly, setHighlightsOnly] = useState(false);

  const visibleLogs = (singleResult?.rounds ?? []).filter((log) => {
    if (!highlightsOnly) return true;
    return Boolean(log.explosion || log.reaction || log.streakEvent);
  });

  const atkWinPct = batchSummary
    ? Math.round((batchSummary.attackerWins / Math.max(1, batchSummary.trials)) * 100)
    : 0;
  const defWinPct = batchSummary
    ? Math.round((batchSummary.defenderWins / Math.max(1, batchSummary.trials)) * 100)
    : 0;

  return (
    <section className="rounded-2xl border border-amber-400/35 bg-slate-950/90 p-5 shadow-2xl">
      {/* 실행 컨트롤 바 */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onRunSingle}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 px-4 py-2 text-xs font-black text-stone-950 shadow-lg transition hover:brightness-110"
          >
            <Play className="h-4 w-4 fill-current" />
            단판 상세 전투 실행
          </button>

          <button
            type="button"
            onClick={onRunBatch20}
            className="inline-flex items-center gap-1.5 rounded-xl border border-sky-400/70 bg-sky-950/80 px-4 py-2 text-xs font-black text-sky-100 transition hover:bg-sky-900/80"
          >
            <BarChart3 className="h-4 w-4" />
            20시드 자동 승률 테스트
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-slate-300">
            <span className="font-bold">시드</span>
            <input
              type="number"
              value={seed}
              onChange={(e) => onChangeSeed(Number(e.target.value) || 1)}
              className="w-24 bg-transparent text-right font-mono font-bold text-amber-200 outline-none"
            />
          </label>
          <button
            type="button"
            onClick={() => onChangeSeed(Math.floor(Math.random() * 90000000) + 10000000)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-bold text-slate-200 hover:border-amber-400/60"
          >
            <Dices className="h-3.5 w-3.5" /> 랜덤 시드
          </button>
          <button
            type="button"
            onClick={onToggleSiege}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 font-bold transition ${
              isCitySiege
                ? "border-orange-400 bg-orange-950/75 text-orange-200"
                : "border-slate-700 bg-slate-900 text-slate-400"
            }`}
          >
            <Castle className="h-3.5 w-3.5" />
            공성전 {isCitySiege ? "ON" : "OFF"}
          </button>
        </div>
      </div>

      {/* 20시드 자동 승률 요약 카드 */}
      {batchSummary && (
        <div className="mt-4 rounded-xl border border-sky-400/35 bg-sky-950/25 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="inline-flex items-center gap-1.5 text-sm font-black text-sky-200">
              <BarChart3 className="h-4 w-4" />
              20시드 몬테카를로 승률 검증 결과
            </h3>
            <span className="rounded-full border border-emerald-400/50 bg-emerald-950/70 px-2.5 py-0.5 text-[11px] font-bold text-emerald-200">
              연쇄 깊이 상한 ≤ {batchSummary.maxChainDepthObserved} (무한재귀 차단 정상)
            </span>
          </div>

          <div className="mt-3 grid gap-3 sm:grid-cols-4">
            <div className="rounded-lg border border-white/10 bg-black/40 p-3">
              <div className="text-[11px] text-slate-400">아군 승률 ({attackerName})</div>
              <div className="mt-1 text-2xl font-black text-sky-300">
                {atkWinPct}%{" "}
                <span className="text-xs font-bold text-slate-400">
                  ({batchSummary.attackerWins}승 {batchSummary.draws}무 {batchSummary.defenderWins}패)
                </span>
              </div>
            </div>
            <div className="rounded-lg border border-white/10 bg-black/40 p-3">
              <div className="text-[11px] text-slate-400">총 6대 원소폭발</div>
              <div className="mt-1 text-2xl font-black text-orange-300">
                {batchSummary.totalExplosions}회
              </div>
              <div className="text-[10px] text-slate-400">평균 {batchSummary.avgRounds}라운드</div>
            </div>
            <div className="rounded-lg border border-white/10 bg-black/40 p-3">
              <div className="text-[11px] text-slate-400">총 REACTION 인터럽트</div>
              <div className="mt-1 text-2xl font-black text-fuchsia-300">
                {batchSummary.totalReactions}회
              </div>
              <div className="text-[10px] text-slate-400">평균 잔여 아군 {batchSummary.avgAttackerRemaining.toLocaleString()}</div>
            </div>
            <div className="rounded-lg border border-white/10 bg-black/40 p-3">
              <div className="text-[11px] text-slate-400">무쌍 저지!! 발동</div>
              <div className="mt-1 text-2xl font-black text-amber-300">
                {batchSummary.shutdownCount} / {batchSummary.trials}판
              </div>
              <div className="text-[10px] text-slate-400">평균 잔여 적군 {batchSummary.avgDefenderRemaining.toLocaleString()}</div>
            </div>
          </div>

          {/* 승률 게이지 바 */}
          <div className="mt-3 h-3 overflow-hidden rounded-full bg-slate-800">
            <div className="flex h-full">
              <div className="bg-sky-400 transition-all" style={{ width: `${atkWinPct}%` }} />
              <div className="bg-slate-500 transition-all" style={{ width: `${Math.max(0, 100 - atkWinPct - defWinPct)}%` }} />
              <div className="bg-rose-500 transition-all" style={{ width: `${defWinPct}%` }} />
            </div>
          </div>

          {/* 6대 폭발 세부 카운트 */}
          {Object.keys(batchSummary.explosionsByCode).length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {(Object.entries(batchSummary.explosionsByCode) as Array<[ElementalExplosionCode, number]>).map(
                ([code, count]) => {
                  const meta = EXPLOSION_BADGE_META[code];
                  return (
                    <span key={code} className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${meta.cls}`}>
                      {meta.emoji} {meta.label} ×{count}
                    </span>
                  );
                }
              )}
            </div>
          )}
        </div>
      )}

      {/* 단판 상세 전투 요약 & 라운드별 로그 */}
      {singleResult && (
        <div className="mt-4 space-y-4">
          <div className="grid gap-3 rounded-xl border border-white/10 bg-black/45 p-4 md:grid-cols-3">
            {/* 아군 잔여/회수 */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="text-sky-300">{attackerName}</span>
                <span className="font-mono text-white">
                  {singleResult.remainingAttackerTroops.toLocaleString()} / {attackerMaxTroops.toLocaleString()}
                </span>
              </div>
              <div className="h-2.5 overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full bg-sky-400"
                  style={{
                    width: `${Math.min(100, Math.round((singleResult.remainingAttackerTroops / Math.max(1, attackerMaxTroops)) * 100))}%`,
                  }}
                />
              </div>
              <div className="flex flex-wrap gap-2 text-[11px] text-slate-300">
                <span title="초기 병력 대비 전투 종료 시점 순손실">
                  순손실 -{singleResult.attackerLosses.toLocaleString()}
                </span>
                <span
                  title="1~8라운드 동안 스킬·아이템·연참 보상으로 회복된 총 누적 병력"
                  className="inline-flex items-center gap-0.5 font-bold text-emerald-300"
                >
                  <HeartPulse className="h-3 w-3" /> 누적 회복 +{singleResult.attackerHealed.toLocaleString()}
                </span>
                <span className="text-amber-200">연참 {singleResult.attackerStreakAfter}</span>
              </div>
            </div>

            {/* 중앙 승패 배너 */}
            <div className="flex flex-col items-center justify-center rounded-xl border border-white/10 bg-slate-900/70 p-3 text-center">
              <div
                className={`inline-flex items-center gap-1.5 text-lg font-black ${
                  singleResult.outcome === "VICTORY"
                    ? "text-sky-300"
                    : singleResult.outcome === "DEFEAT"
                      ? "text-rose-300"
                      : "text-amber-200"
                }`}
              >
                <Trophy className="h-5 w-5" />
                {singleResult.outcome === "VICTORY"
                  ? "아군 승리"
                  : singleResult.outcome === "DEFEAT"
                    ? "적군 승리"
                    : "무승부"}
              </div>
              <p className="mt-0.5 text-[11px] text-slate-400">
                {singleResult.roundsPlayed}라운드 종료 · 폭발 {singleResult.totalExplosions}회 · REACTION{" "}
                {singleResult.reactionsTriggered}회
              </p>
              {singleResult.shutdownTriggered && (
                <span className="mt-1.5 inline-flex items-center gap-1 rounded-full border border-amber-400 bg-amber-500/25 px-2.5 py-0.5 text-[11px] font-black text-amber-200">
                  <ShieldAlert className="h-3.5 w-3.5" /> 무쌍 저지!! 발동
                </span>
              )}
            </div>

            {/* 적군 잔여/회수 */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="text-rose-300">{defenderName}</span>
                <span className="font-mono text-white">
                  {singleResult.remainingDefenderTroops.toLocaleString()} / {defenderMaxTroops.toLocaleString()}
                </span>
              </div>
              <div className="h-2.5 overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full bg-rose-400"
                  style={{
                    width: `${Math.min(100, Math.round((singleResult.remainingDefenderTroops / Math.max(1, defenderMaxTroops)) * 100))}%`,
                  }}
                />
              </div>
              <div className="flex flex-wrap gap-2 text-[11px] text-slate-300">
                <span title="초기 병력 대비 전투 종료 시점 순손실">
                  순손실 -{singleResult.defenderLosses.toLocaleString()}
                </span>
                <span
                  title="1~8라운드 동안 스킬·아이템·연참 보상으로 회복된 총 누적 병력"
                  className="inline-flex items-center gap-0.5 font-bold text-emerald-300"
                >
                  <HeartPulse className="h-3 w-3" /> 누적 회복 +{singleResult.defenderHealed.toLocaleString()}
                </span>
                <span className="text-amber-200">연참 {singleResult.defenderStreakAfter}</span>
              </div>
            </div>
          </div>

          {/* 라운드별 하이라이트 로그 */}
          <div className="rounded-xl border border-white/10 bg-black/40 p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="inline-flex items-center gap-1.5 text-sm font-black text-amber-200">
                <Sparkles className="h-4 w-4" />
                라운드별 하이라이트 전투 로그 ({visibleLogs.length}건)
              </h3>
              <button
                type="button"
                onClick={() => setHighlightsOnly((v) => !v)}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                  highlightsOnly
                    ? "border-amber-400 bg-amber-500/25 text-amber-100"
                    : "border-slate-700 bg-slate-900 text-slate-300"
                }`}
              >
                {highlightsOnly ? "★ 폭발·REACTION·무쌍만 보기 ON" : "전체 로그 보기"}
              </button>
            </div>

            {visibleLogs.length === 0 ? (
              <p className="text-xs text-slate-500">표시할 하이라이트 로그가 없습니다.</p>
            ) : (
              <div className="max-h-96 space-y-1.5 overflow-y-auto pr-1">
                {visibleLogs.map((log, idx) => {
                  const expMeta = log.explosion ? EXPLOSION_BADGE_META[log.explosion] : null;
                  const sideCls =
                    log.actorSide === "ATTACKER"
                      ? "border-l-sky-400 bg-sky-950/20"
                      : "border-l-rose-400 bg-rose-950/20";

                  return (
                    <div
                      key={`${log.round}-${idx}`}
                      className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/5 border-l-4 px-3 py-2 text-xs ${sideCls}`}
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-300">
                          R{log.round}
                        </span>
                        <span
                          className={`font-black ${
                            log.actorSide === "ATTACKER" ? "text-sky-200" : "text-rose-200"
                          }`}
                        >
                          {log.actorName}
                        </span>

                        {expMeta && (
                          <span className={`inline-flex items-center gap-0.5 rounded-full border px-2 py-0.5 text-[10px] font-black ${expMeta.cls}`}>
                            {expMeta.emoji} {expMeta.label}
                          </span>
                        )}
                        {log.reaction && (
                          <span className="inline-flex items-center gap-0.5 rounded-full border border-fuchsia-400/70 bg-fuchsia-950/80 px-2 py-0.5 text-[10px] font-black text-fuchsia-200">
                            <Zap className="h-3 w-3" /> REACTION · {REACTION_EVENT_LABELS[log.reaction]}
                          </span>
                        )}
                        {log.streakEvent === "STREAK_SHUTDOWN" && (
                          <span className="inline-flex items-center gap-0.5 rounded-full border border-amber-400 bg-amber-500/30 px-2 py-0.5 text-[10px] font-black text-amber-100">
                            <ShieldAlert className="h-3 w-3" /> 무쌍 저지!!
                          </span>
                        )}
                        {log.streakEvent === "STREAK_UNRIVALED" && (
                          <span className="inline-flex items-center gap-0.5 rounded-full border border-red-400 bg-red-950/80 px-2 py-0.5 text-[10px] font-black text-red-200">
                            <Flame className="h-3 w-3" /> 천하무쌍
                          </span>
                        )}
                        {log.streakEvent === "STREAK_CHAIN" && (
                          <span className="inline-flex items-center gap-0.5 rounded-full border border-amber-400/60 bg-amber-950/70 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                            연전
                          </span>
                        )}

                        <span className="text-slate-200">{log.action}</span>
                      </div>

                      <div className="flex items-center gap-2 font-mono text-[11px]">
                        {log.damage > 0 && (
                          <span className="font-bold text-rose-300">-{log.damage.toLocaleString()}</span>
                        )}
                        {log.healed > 0 && (
                          <span className="font-bold text-emerald-300">+{log.healed.toLocaleString()}</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
