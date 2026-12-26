"use client";

import { CheckCircle2, Flame, Shield, Swords, Timer } from "lucide-react";
import type { SiegeCampEntity } from "@/domain/services/cheongyeol-siege-camp";

interface SiegeOperationPhaseBarProps {
  readonly camp: SiegeCampEntity | null;
  readonly currentTick: number;
}

const STEPS = [
  { key: "BUILD", num: 1, label: "대영 건설" },
  { key: "DECLARE", num: 2, label: "예약 선전포고" },
  { key: "DELEGATE", num: 3, label: "주력·철거 위탁" },
  { key: "ASSAULT", num: 4, label: "일제 출진·함락" },
] as const;

function resolveActiveStepIndex(camp: SiegeCampEntity | null): number {
  if (!camp) return 0;
  if (camp.phase === "CAPTURED") return 4;
  if (camp.phase === "CAMP_BUILT") return 1;
  if (camp.delegatedSquads.length === 0) return 2;
  return 3;
}

/**
 * Sprint 61: 《삼국지: 천하결전》 공성 대영 4단계 작전 스테퍼 & 2-Phase(주력/철거) 집결 현황 바
 */
export function SiegeOperationPhaseBar({
  camp,
  currentTick,
}: SiegeOperationPhaseBarProps) {
  const activeStep = resolveActiveStepIndex(camp);
  const assaultSquads = camp?.delegatedSquads.filter((d) => d.role === "ASSAULT_MAIN") ?? [];
  const demoSquads = camp?.delegatedSquads.filter((d) => d.role === "SIEGE_DEMOLITION") ?? [];
  const totalPower = assaultSquads.reduce((sum, s) => sum + s.power, 0);
  const totalSiegeVal = demoSquads.reduce((sum, s) => sum + s.siegeValue, 0);
  const totalCount = assaultSquads.length + demoSquads.length;
  const assaultPct = totalCount > 0 ? Math.round((assaultSquads.length / totalCount) * 100) : 50;

  const remainingTicks =
    camp?.phase === "DECLARED_COUNTDOWN" && camp.launchTick !== null
      ? Math.max(0, camp.launchTick - currentTick)
      : null;

  return (
    <div className="space-y-2 rounded-xl border border-amber-400/25 bg-[#0C121D]/90 p-3">
      {/* 4단계 공성 작전 스테퍼 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="grid flex-1 grid-cols-2 gap-1.5 sm:grid-cols-4">
          {STEPS.map((step, idx) => {
            const done = activeStep > idx;
            const current = activeStep === idx;
            return (
              <div
                key={step.key}
                className={`flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-[11px] font-bold transition ${
                  done
                    ? "border-emerald-500/45 bg-emerald-950/35 text-emerald-200"
                    : current
                      ? "border-amber-400/75 bg-amber-500/15 text-amber-100 shadow-sm"
                      : "border-stone-800 bg-stone-950/60 text-stone-500"
                }`}
              >
                {done ? (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                ) : (
                  <span
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-black ${
                      current ? "bg-amber-400 text-stone-950" : "bg-stone-800 text-stone-400"
                    }`}
                  >
                    {step.num}
                  </span>
                )}
                <span className="truncate">{step.label}</span>
              </div>
            );
          })}
        </div>

        {remainingTicks !== null && (
          <div className="inline-flex items-center gap-1 rounded-lg border border-rose-400/55 bg-rose-950/60 px-2.5 py-1.5 text-[11px] font-black text-rose-200">
            <Timer className="h-3.5 w-3.5 text-rose-300" />
            자동 출진 {remainingTicks === 0 ? "즉시 가능" : `T${camp?.launchTick} (${remainingTicks}틱 후)`}
          </div>
        )}
        {camp?.phase === "SIEGE_ACTIVE" && (
          <div className="inline-flex items-center gap-1 rounded-lg border border-amber-400/60 bg-amber-950/60 px-2.5 py-1.5 text-[11px] font-black text-amber-200">
            <Flame className="h-3.5 w-3.5 text-amber-300" />
            공성 교전 진행중
          </div>
        )}
      </div>

      {/* 2-Phase 주력 공견대 vs 공성 철거대 집결 밸런스 */}
      {camp && camp.phase !== "CAMP_BUILT" && (
        <div className="rounded-lg border border-stone-800/90 bg-stone-950/75 px-2.5 py-2 text-[11px]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 font-bold text-rose-200">
              <Swords className="h-3.5 w-3.5 text-rose-400" />
              1단계 주력 공견대 <strong className="font-mono text-white">{assaultSquads.length}군단</strong>
              <span className="text-[10px] font-normal text-stone-400">
                (전투력 {totalPower.toLocaleString()})
              </span>
            </span>
            <span className="inline-flex items-center gap-1 font-bold text-amber-200">
              <Shield className="h-3.5 w-3.5 text-amber-400" />
              2단계 공성 철거대 <strong className="font-mono text-white">{demoSquads.length}군단</strong>
              <span className="text-[10px] font-normal text-stone-400">
                (공성치 {totalSiegeVal.toLocaleString()})
              </span>
            </span>
          </div>
          <div className="mt-1.5 flex h-1.5 w-full overflow-hidden rounded-full bg-stone-800">
            {totalCount === 0 ? (
              <div className="h-full w-full bg-stone-700/60" />
            ) : (
              <>
                <div
                  className="h-full bg-gradient-to-r from-rose-600 to-rose-400 transition-all"
                  style={{ width: `${Math.max(6, Math.min(94, assaultPct))}%` }}
                />
                <div
                  className="h-full bg-gradient-to-r from-amber-500 to-yellow-300 transition-all"
                  style={{ width: `${Math.max(6, 100 - Math.max(6, Math.min(94, assaultPct)))}%` }}
                />
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
