"use client";

import { ShieldAlert, X } from "lucide-react";
import type { ReplayFrameV3, ReplayUnitSnapshot } from "@/domain/services/combat-v2-engine";
import { resolveGeneralPortraitUrl } from "@/presentation/assets/portrait-resolver";

interface ReplayTopHudProps {
  readonly attackerName: string;
  readonly defenderName: string;
  readonly attackerInitialTroops: number;
  readonly defenderInitialTroops: number;
  readonly frame: ReplayFrameV3;
  readonly shutdownTriggered: boolean;
  readonly onClose: () => void;
}

function MiniUnitAvatar({
  unit,
  tone,
}: {
  readonly unit: ReplayUnitSnapshot;
  readonly tone: "blue" | "red";
}) {
  const url = resolveGeneralPortraitUrl({ code: unit.generalCode, portraitUrl: null });
  const ringCls = tone === "blue" ? "border-sky-400/80" : "border-rose-400/80";

  return (
    <div className="flex flex-col items-center gap-0.5">
      <div
        className={`relative h-9 w-9 overflow-hidden rounded-full border-2 bg-slate-900 ${ringCls} ${
          unit.isDefeated ? "opacity-45 grayscale" : ""
        }`}
      >
        {url ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img src={url} alt={unit.generalName} className="h-full w-full object-cover object-top" />
        ) : (
          <span className="flex h-full w-full items-center justify-center text-xs font-black text-amber-200">
            {unit.generalName.slice(0, 1)}
          </span>
        )}
        {unit.isDefeated && (
          <span className="absolute inset-0 flex items-center justify-center bg-black/65 text-[9px] font-black text-rose-300">
            격파
          </span>
        )}
      </div>
      <span className="max-w-[54px] truncate text-[10px] font-bold text-slate-200">
        {unit.generalName}
      </span>
      <span className="font-mono text-[9.5px] font-bold text-amber-200">
        {unit.troops.toLocaleString()}
      </span>
    </div>
  );
}

/**
 * 천하결전식 리플레이 상단 HUD
 * - 좌(아군 3인 초상화 + 파란 총 병력 바 + 순손실) | 중앙(턴 원형 엠블럼 0~8) | 우(적군 3인 + 빨간 총 병력 바)
 */
export function ReplayTopHud({
  attackerName,
  defenderName,
  attackerInitialTroops,
  defenderInitialTroops,
  frame,
  shutdownTriggered,
  onClose,
}: ReplayTopHudProps) {
  const atkUnits = frame.units.filter((u) => u.side === "ATTACKER");
  const defUnits = frame.units.filter((u) => u.side === "DEFENDER");
  const atkPct =
    frame.attackerTotalTroops <= 0
      ? 0
      : Math.min(100, Math.round((frame.attackerTotalTroops / Math.max(1, attackerInitialTroops)) * 100));
  const defPct =
    frame.defenderTotalTroops <= 0
      ? 0
      : Math.min(100, Math.round((frame.defenderTotalTroops / Math.max(1, defenderInitialTroops)) * 100));
  const atkLoss = Math.max(0, attackerInitialTroops - frame.attackerTotalTroops);
  const defLoss = Math.max(0, defenderInitialTroops - frame.defenderTotalTroops);

  return (
    <header className="relative flex flex-wrap items-center justify-between gap-2 border-b border-[#BDA06E]/45 bg-gradient-to-b from-[#17202D] to-[#0E141E] px-3 py-2 sm:flex-nowrap sm:px-5">
      {/* 좌측: 아군 3인 초상화 + 파란 총 병력 게이지 */}
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <div className="flex shrink-0 items-center gap-2">
          {atkUnits.map((u) => (
            <MiniUnitAvatar key={`atk-${u.slotIndex}`} unit={u} tone="blue" />
          ))}
        </div>
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="truncate font-black text-sky-200">아군 · {attackerName}</span>
            <span className="shrink-0 font-mono text-[11px] font-black text-white">
              {frame.attackerTotalTroops.toLocaleString()}
              <span className="ml-1 text-[10px] font-bold text-rose-300">
                (-{atkLoss.toLocaleString()})
              </span>
            </span>
          </div>
          <div className="h-3 overflow-hidden rounded-full border border-sky-400/40 bg-slate-900">
            <div
              className={`h-full bg-gradient-to-r from-sky-500 to-cyan-300 transition-all ${atkPct === 0 ? "duration-75" : "duration-200"}`}
              style={{ width: `${atkPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* 중앙: 현재 턴 원형 엠블럼 */}
      <div className="mx-2 flex shrink-0 flex-col items-center">
        <div className="flex h-12 w-12 flex-col items-center justify-center rounded-full border-2 border-[#E8C56E] bg-gradient-to-b from-[#2B2314] to-[#12100C] shadow-[0_0_18px_rgba(232,197,110,0.45)]">
          <span className="text-[9px] font-bold text-amber-300/80">
            {frame.turn === 0 ? "포진" : "TURN"}
          </span>
          <span className="font-mono text-lg font-black leading-none text-[#FEF08A]">
            {frame.turn}
          </span>
        </div>
        {shutdownTriggered && (
          <span className="mt-0.5 inline-flex items-center gap-0.5 rounded bg-amber-500/25 px-1.5 text-[9px] font-black text-amber-200">
            <ShieldAlert className="h-2.5 w-2.5" /> 무쌍저지
          </span>
        )}
      </div>

      {/* 우측: 빨간 총 병력 게이지 + 적군 3인 초상화 + 닫기 */}
      <div className="flex min-w-0 flex-1 items-center justify-end gap-3">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="shrink-0 font-mono text-[11px] font-black text-white">
              {frame.defenderTotalTroops.toLocaleString()}
              <span className="ml-1 text-[10px] font-bold text-sky-300">
                (-{defLoss.toLocaleString()})
              </span>
            </span>
            <span className="truncate font-black text-rose-200">{defenderName} · 적군</span>
          </div>
          <div className="h-3 overflow-hidden rounded-full border border-rose-400/40 bg-slate-900">
            <div
              className={`ml-auto h-full bg-gradient-to-l from-rose-500 to-orange-300 transition-all ${defPct === 0 ? "duration-75" : "duration-200"}`}
              style={{ width: `${defPct}%` }}
            />
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {defUnits.map((u) => (
            <MiniUnitAvatar key={`def-${u.slotIndex}`} unit={u} tone="red" />
          ))}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="리플레이 닫기"
          className="ml-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-600/80 bg-slate-900/90 text-slate-300 hover:border-amber-400 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </header>
  );
}
