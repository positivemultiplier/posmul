"use client";

import { Crown, Flame, HeartPulse, ShieldAlert, TrendingDown, Zap } from "lucide-react";
import type {
  GeneralBattleStat,
  TurnBattleSnapshot,
} from "@/domain/services/combat-v2-engine";

interface BattleStatsTabProps {
  readonly attackerName: string;
  readonly defenderName: string;
  readonly generalStats: readonly GeneralBattleStat[];
}

interface BattleChartTabProps {
  readonly attackerName: string;
  readonly defenderName: string;
  readonly turnSnapshots: readonly TurnBattleSnapshot[];
}

/** '통계' 탭: 아군 3인 vs 적군 3인 무장별 딜량·회복·폭발·반응 기여도 가로 막대 차트 */
export function BattleStatsTab({
  attackerName,
  defenderName,
  generalStats,
}: BattleStatsTabProps) {
  const atkStats = generalStats.filter((g) => g.side === "ATTACKER");
  const defStats = generalStats.filter((g) => g.side === "DEFENDER");
  const maxDamage = Math.max(1, ...generalStats.map((g) => g.totalDamageDealt));
  const maxHeal = Math.max(1, ...generalStats.map((g) => g.totalHealed));

  const renderColumn = (
    title: string,
    sideStats: readonly GeneralBattleStat[],
    tone: "blue" | "red"
  ) => {
    const topDealer = [...sideStats].sort((a, b) => b.totalDamageDealt - a.totalDamageDealt)[0];
    const barDmgCls = tone === "blue" ? "bg-sky-400" : "bg-rose-400";
    const headerCls =
      tone === "blue"
        ? "border-sky-500/40 bg-sky-950/40 text-sky-200"
        : "border-rose-500/40 bg-rose-950/40 text-rose-200";

    return (
      <div className="space-y-2.5 rounded-xl border border-white/10 bg-black/40 p-3.5">
        <div className={`rounded-lg border px-3 py-1.5 text-xs font-black ${headerCls}`}>
          {title}
        </div>
        {sideStats.map((g) => {
          const dmgPct = Math.round((g.totalDamageDealt / maxDamage) * 100);
          const healPct = Math.round((g.totalHealed / maxHeal) * 100);
          const hpPct = Math.round((g.remainingTroops / Math.max(1, g.maxTroops)) * 100);
          const isMvp = topDealer && topDealer.slotIndex === g.slotIndex && g.totalDamageDealt > 0;

          return (
            <div
              key={`${g.side}-${g.slotIndex}`}
              className="space-y-2 rounded-lg border border-white/10 bg-slate-950/75 p-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-black text-white">{g.generalName}</span>
                  <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold text-slate-300">
                    {g.cost}코
                  </span>
                  {isMvp && (
                    <span className="inline-flex items-center gap-0.5 rounded-full border border-amber-400/70 bg-amber-500/20 px-2 py-0.5 text-[10px] font-black text-amber-200">
                      <Crown className="h-3 w-3" /> 최다 딜
                    </span>
                  )}
                </div>
                <span className="font-mono text-[11px] text-slate-300">
                  잔여 {g.remainingTroops.toLocaleString()} ({hpPct}%)
                </span>
              </div>

              {/* 총 피해 가로 막대 */}
              <div className="space-y-0.5">
                <div className="flex justify-between text-[11px]">
                  <span className="text-slate-400">총 가한 피해</span>
                  <span className="font-mono font-bold text-white">
                    {g.totalDamageDealt.toLocaleString()}
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-slate-800">
                  <div className={`h-full ${barDmgCls}`} style={{ width: `${dmgPct}%` }} />
                </div>
              </div>

              {/* 총 회복 가로 막대 */}
              <div className="space-y-0.5">
                <div className="flex justify-between text-[11px]">
                  <span className="inline-flex items-center gap-1 text-slate-400">
                    <HeartPulse className="h-3 w-3 text-emerald-400" /> 누적 회복
                  </span>
                  <span className="font-mono font-bold text-emerald-300">
                    +{g.totalHealed.toLocaleString()}
                  </span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-slate-800">
                  <div className="h-full bg-emerald-400" style={{ width: `${healPct}%` }} />
                </div>
              </div>

              {/* 기여 배지 */}
              <div className="flex flex-wrap gap-1.5 pt-0.5 text-[10.5px]">
                <span className="inline-flex items-center gap-1 rounded border border-orange-400/50 bg-orange-950/60 px-2 py-0.5 font-bold text-orange-200">
                  <Flame className="h-3 w-3" /> 원소폭발 {g.explosionCount}회
                </span>
                <span className="inline-flex items-center gap-1 rounded border border-fuchsia-400/50 bg-fuchsia-950/60 px-2 py-0.5 font-bold text-fuchsia-200">
                  <Zap className="h-3 w-3" /> 반응 {g.reactionCount}회
                </span>
                <span className="rounded border border-slate-600/70 bg-slate-900 px-2 py-0.5 font-bold text-slate-300">
                  디버프 부여 {g.debuffsApplied}회
                </span>
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {renderColumn(`아군 · ${attackerName}`, atkStats, "blue")}
      {renderColumn(`적군 · ${defenderName}`, defStats, "red")}
    </div>
  );
}

/** '도표' 탭: 0~8턴 잔여 병력 추이 순수 SVG 라인 그래프 + 원소폭발·무쌍저지 마커 */
export function BattleChartTab({
  attackerName,
  defenderName,
  turnSnapshots,
}: BattleChartTabProps) {
  if (turnSnapshots.length === 0) {
    return <p className="text-xs text-slate-400">표시할 턴별 병력 추이 데이터가 없습니다.</p>;
  }

  const maxTroops = Math.max(
    100,
    ...turnSnapshots.flatMap((s) => [s.attackerTroops, s.defenderTroops])
  );
  const width = 680;
  const height = 250;
  const padL = 54;
  const padR = 24;
  const padT = 28;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const count = Math.max(1, turnSnapshots.length - 1);

  const xAt = (idx: number) => padL + (idx / count) * plotW;
  const yAt = (val: number) => padT + plotH - (Math.max(0, val) / maxTroops) * plotH;

  const atkPoints = turnSnapshots.map((s, i) => `${xAt(i)},${yAt(s.attackerTroops)}`).join(" ");
  const defPoints = turnSnapshots.map((s, i) => `${xAt(i)},${yAt(s.defenderTroops)}`).join(" ");

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-white/10 bg-black/45 p-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 font-black text-amber-200">
            <TrendingDown className="h-4 w-4" />
            턴별 잔여 병력 추이 (0턴 포진 ~ {turnSnapshots[turnSnapshots.length - 1]?.turn ?? 0}턴)
          </span>
          <div className="flex items-center gap-3 text-[11px] font-bold">
            <span className="inline-flex items-center gap-1 text-sky-300">
              <span className="h-2.5 w-2.5 rounded-full bg-sky-400" /> 아군 ({attackerName})
            </span>
            <span className="inline-flex items-center gap-1 text-rose-300">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-400" /> 적군 ({defenderName})
            </span>
          </div>
        </div>

        <svg viewBox={`0 0 ${width} ${height}`} className="w-full overflow-visible">
          {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
            const y = padT + plotH * (1 - ratio);
            const labelVal = Math.round(maxTroops * ratio);
            return (
              <g key={ratio}>
                <line
                  x1={padL}
                  y1={y}
                  x2={width - padR}
                  y2={y}
                  stroke="rgba(148,163,184,0.18)"
                  strokeDasharray="3 3"
                />
                <text
                  x={padL - 8}
                  y={y + 3}
                  textAnchor="end"
                  fill="#94a3b8"
                  fontSize="10"
                  fontFamily="monospace"
                >
                  {labelVal.toLocaleString()}
                </text>
              </g>
            );
          })}

          <polyline
            fill="none"
            stroke="#38bdf8"
            strokeWidth="3"
            strokeLinejoin="round"
            points={atkPoints}
          />
          <polyline
            fill="none"
            stroke="#fb7185"
            strokeWidth="3"
            strokeLinejoin="round"
            points={defPoints}
          />

          {turnSnapshots.map((s, idx) => {
            const cx = xAt(idx);
            const hasEvents = s.events.length > 0;
            return (
              <g key={s.turn}>
                <circle cx={cx} cy={yAt(s.attackerTroops)} r="4" fill="#38bdf8" stroke="#0f172a" strokeWidth="1.5" />
                <circle cx={cx} cy={yAt(s.defenderTroops)} r="4" fill="#fb7185" stroke="#0f172a" strokeWidth="1.5" />
                {hasEvents && (
                  <text x={cx} y={padT - 10} textAnchor="middle" fontSize="11">
                    {s.events.some((ev) => ev.includes("무쌍 저지")) ? "⚡" : "🔥"}
                  </text>
                )}
                <text
                  x={cx}
                  y={height - 10}
                  textAnchor="middle"
                  fill="#cbd5e1"
                  fontSize="10.5"
                  fontWeight="700"
                >
                  {s.turn === 0 ? "포진" : `${s.turn}턴`}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* 턴별 병력 & 주요 폭발·무쌍저지 마커 표 */}
      <div className="overflow-x-auto rounded-xl border border-white/10 bg-black/40">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-white/10 bg-slate-900/80 text-[11px] text-slate-300">
            <tr>
              <th className="px-3 py-2">턴</th>
              <th className="px-3 py-2 text-sky-300">아군 잔여 병력</th>
              <th className="px-3 py-2 text-rose-300">적군 잔여 병력</th>
              <th className="px-3 py-2">주요 발동 이벤트 (폭발 · 무쌍 저지)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {turnSnapshots.map((s) => (
              <tr key={s.turn} className="hover:bg-white/[0.03]">
                <td className="px-3 py-1.5 font-bold text-amber-200">
                  {s.turn === 0 ? "포진 (0턴)" : `${s.turn}턴`}
                </td>
                <td className="px-3 py-1.5 font-mono font-bold text-sky-200">
                  {s.attackerTroops.toLocaleString()}
                </td>
                <td className="px-3 py-1.5 font-mono font-bold text-rose-200">
                  {s.defenderTroops.toLocaleString()}
                </td>
                <td className="px-3 py-1.5">
                  {s.events.length > 0 ? (
                    <div className="flex flex-wrap gap-1">
                      {s.events.map((ev, i) => (
                        <span
                          key={`${s.turn}-${i}`}
                          className={`inline-flex items-center gap-0.5 rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                            ev.includes("무쌍 저지")
                              ? "border-amber-400 bg-amber-500/25 text-amber-100"
                              : "border-orange-400/60 bg-orange-950/75 text-orange-200"
                          }`}
                        >
                          {ev.includes("무쌍 저지") && <ShieldAlert className="h-3 w-3" />}
                          {ev}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <span className="text-[11px] text-slate-500">-</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
