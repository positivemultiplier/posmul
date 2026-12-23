"use client";

import { useState } from "react";
import {
  BarChart3,
  BookOpenText,
  Castle,
  Dices,
  HeartPulse,
  LineChart,
  Play,
  ShieldAlert,
  Trophy,
} from "lucide-react";
import type {
  CombatV3Result,
  ElementalExplosionCode,
} from "@/domain/services/combat-v2-engine";
import type { TroopType } from "@/domain/value-objects/troop-type";
import {
  EXPLOSION_BADGE_META,
  type BatchSeriesSummary,
} from "./battle-lab-types";
import { BattleInfoChronicleTab } from "./BattleInfoChronicleTab";
import { BattleChartTab, BattleStatsTab } from "./BattleStatsChartTabs";
import { BattleReplayTheaterModal } from "./replay/BattleReplayTheaterModal";

type BattleReportTab = "RESULT" | "STATS" | "INFO" | "CHART";

interface BattleResultPanelProps {
  readonly attackerName: string;
  readonly defenderName: string;
  readonly attackerTroopType: TroopType;
  readonly defenderTroopType: TroopType;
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

const REPORT_TABS: ReadonlyArray<{
  readonly id: BattleReportTab;
  readonly label: string;
  readonly hint: string;
}> = [
  { id: "RESULT", label: "전투 결과", hint: "승패 · 20시드 승률" },
  { id: "STATS", label: "통계", hint: "무장별 딜·회복·기여" },
  { id: "INFO", label: "정보", hint: "천하결전식 2컬럼 전황판" },
  { id: "CHART", label: "도표", hint: "턴별 병력 추이" },
];

export function BattleResultPanel({
  attackerName,
  defenderName,
  attackerTroopType,
  defenderTroopType,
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
  // 천하결전식 '정보' 탭을 기본 강조 탭으로 설정
  const [activeTab, setActiveTab] = useState<BattleReportTab>("INFO");
  const [replayOpen, setReplayOpen] = useState(false);

  // '도표' 0턴과 동일한 실제 시작 최대 병력 합계 (질풍의 깃털 -8% 등 반영)
  const effectiveStartAtkTroops = singleResult?.turnSnapshots[0]?.attackerTroops ?? attackerMaxTroops;
  const effectiveStartDefTroops = singleResult?.turnSnapshots[0]?.defenderTroops ?? defenderMaxTroops;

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
            onClick={() => {
              onRunBatch20();
              setActiveTab("RESULT");
            }}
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

      {/* 상단 콤팩트 승패 요약 스트립 (어느 탭에서나 핵심 결과 유지) */}
      {singleResult && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/45 px-4 py-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 font-black ${
                singleResult.outcome === "VICTORY"
                  ? "text-sky-300"
                  : singleResult.outcome === "DEFEAT"
                    ? "text-rose-300"
                    : "text-amber-200"
              }`}
            >
              <Trophy className="h-4 w-4" />
              {singleResult.outcome === "VICTORY"
                ? "아군 승리"
                : singleResult.outcome === "DEFEAT"
                  ? "적군 승리"
                  : "무승부"}
            </span>
            <span className="text-slate-400">
              ({singleResult.roundsPlayed}턴 · 폭발 {singleResult.totalExplosions}회 · 반응{" "}
              {singleResult.reactionsTriggered}회)
            </span>
            {singleResult.shutdownTriggered && (
              <span className="inline-flex items-center gap-0.5 rounded-full border border-amber-400 bg-amber-500/25 px-2 py-0.5 text-[10.5px] font-black text-amber-100">
                <ShieldAlert className="h-3 w-3" /> 무쌍 저지!!
              </span>
            )}
          </div>
          <div className="flex items-center gap-3 font-mono text-[11px]">
            <span className="text-sky-200">
              아군 잔여 {singleResult.remainingAttackerTroops.toLocaleString()}
            </span>
            <span className="text-slate-600">vs</span>
            <span className="text-rose-200">
              적군 잔여 {singleResult.remainingDefenderTroops.toLocaleString()}
            </span>
          </div>
        </div>
      )}

      {/* 4탭 네비게이션 (전투 결과 | 통계 | 정보 | 도표) + 우측 ▶ 다시 보기 버튼 */}
      <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="grid flex-1 grid-cols-2 gap-1.5 rounded-xl border border-[#BDA06E]/35 bg-[#0D131D] p-1.5 sm:grid-cols-4">
          {REPORT_TABS.map((t) => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-black transition ${
                  active
                    ? "bg-gradient-to-r from-amber-400 to-amber-500 text-stone-950 shadow-md"
                    : "text-slate-300 hover:bg-slate-800/80 hover:text-white"
                }`}
              >
                {t.id === "RESULT" && <Trophy className="h-3.5 w-3.5" />}
                {t.id === "STATS" && <BarChart3 className="h-3.5 w-3.5" />}
                {t.id === "INFO" && <BookOpenText className="h-3.5 w-3.5" />}
                {t.id === "CHART" && <LineChart className="h-3.5 w-3.5" />}
                <span>{t.label}</span>
                <span className={`hidden text-[10px] xl:inline ${active ? "text-stone-900/80" : "text-slate-500"}`}>
                  ({t.hint})
                </span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          disabled={!singleResult}
          onClick={() => setReplayOpen(true)}
          className="inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border-2 border-amber-300/85 bg-gradient-to-r from-amber-600 via-orange-500 to-amber-500 px-4 py-2.5 text-xs font-black text-stone-950 shadow-[0_0_20px_rgba(245,158,11,0.4)] transition hover:brightness-110 disabled:opacity-40"
        >
          <Play className="h-4 w-4 fill-current" />
          다시 보기
        </button>
      </div>

      {/* 풀스크린 천하결전식 3vs3 전투 리플레이 극장 모달 */}
      {singleResult && (
        <BattleReplayTheaterModal
          open={replayOpen}
          attackerName={attackerName}
          defenderName={defenderName}
          attackerTroopType={attackerTroopType}
          defenderTroopType={defenderTroopType}
          result={singleResult}
          onClose={() => setReplayOpen(false)}
          onSwitchToInfoTab={() => {
            setReplayOpen(false);
            setActiveTab("INFO");
          }}
        />
      )}

      {/* 탭 본문 */}
      <div className="mt-4">
        {activeTab === "INFO" && singleResult && (
          <BattleInfoChronicleTab
            attackerName={attackerName}
            defenderName={defenderName}
            roundsPlayed={singleResult.roundsPlayed}
            traceEntries={singleResult.traceEntries}
          />
        )}

        {activeTab === "STATS" && singleResult && (
          <BattleStatsTab
            attackerName={attackerName}
            defenderName={defenderName}
            generalStats={singleResult.generalStats}
          />
        )}

        {activeTab === "CHART" && singleResult && (
          <BattleChartTab
            attackerName={attackerName}
            defenderName={defenderName}
            turnSnapshots={singleResult.turnSnapshots}
          />
        )}

        {activeTab === "RESULT" && (
          <div className="space-y-4">
            {singleResult && (
              <div className="grid gap-3 rounded-xl border border-white/10 bg-black/45 p-4 md:grid-cols-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-sky-300">{attackerName}</span>
                    <span className="font-mono text-white">
                      {singleResult.remainingAttackerTroops.toLocaleString()} / {effectiveStartAtkTroops.toLocaleString()}
                    </span>
                  </div>
                  <div className="h-2.5 overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full bg-sky-400"
                      style={{
                        width: `${Math.min(100, Math.round((singleResult.remainingAttackerTroops / Math.max(1, effectiveStartAtkTroops)) * 100))}%`,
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
                    {singleResult.roundsPlayed}라운드 종료 · 폭발 {singleResult.totalExplosions}회 · 반응{" "}
                    {singleResult.reactionsTriggered}회
                  </p>
                  {singleResult.shutdownTriggered && (
                    <span className="mt-1.5 inline-flex items-center gap-1 rounded-full border border-amber-400 bg-amber-500/25 px-2.5 py-0.5 text-[11px] font-black text-amber-200">
                      <ShieldAlert className="h-3.5 w-3.5" /> 무쌍 저지!! 발동
                    </span>
                  )}
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-rose-300">{defenderName}</span>
                    <span className="font-mono text-white">
                      {singleResult.remainingDefenderTroops.toLocaleString()} / {effectiveStartDefTroops.toLocaleString()}
                    </span>
                  </div>
                  <div className="h-2.5 overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full bg-rose-400"
                      style={{
                        width: `${Math.min(100, Math.round((singleResult.remainingDefenderTroops / Math.max(1, effectiveStartDefTroops)) * 100))}%`,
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
            )}

            {batchSummary && (
              <div className="rounded-xl border border-sky-400/35 bg-sky-950/25 p-4">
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
                    <div className="text-[11px] text-slate-400">총 반응(REACTION)</div>
                    <div className="mt-1 text-2xl font-black text-fuchsia-300">
                      {batchSummary.totalReactions}회
                    </div>
                    <div className="text-[10px] text-slate-400">
                      평균 잔여 아군 {batchSummary.avgAttackerRemaining.toLocaleString()}
                    </div>
                  </div>
                  <div className="rounded-lg border border-white/10 bg-black/40 p-3">
                    <div className="text-[11px] text-slate-400">무쌍 저지!! 발동</div>
                    <div className="mt-1 text-2xl font-black text-amber-300">
                      {batchSummary.shutdownCount} / {batchSummary.trials}판
                    </div>
                    <div className="text-[10px] text-slate-400">
                      평균 잔여 적군 {batchSummary.avgDefenderRemaining.toLocaleString()}
                    </div>
                  </div>
                </div>

                <div className="mt-3 h-3 overflow-hidden rounded-full bg-slate-800">
                  <div className="flex h-full">
                    <div className="bg-sky-400 transition-all" style={{ width: `${atkWinPct}%` }} />
                    <div
                      className="bg-slate-500 transition-all"
                      style={{ width: `${Math.max(0, 100 - atkWinPct - defWinPct)}%` }}
                    />
                    <div className="bg-rose-500 transition-all" style={{ width: `${defWinPct}%` }} />
                  </div>
                </div>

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
          </div>
        )}
      </div>
    </section>
  );
}
