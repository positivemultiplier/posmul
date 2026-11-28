"use client";

import { useEffect, useState } from "react";
import { Navigation, RotateCcw, Swords } from "lucide-react";
import type { MarchEntity } from "@/domain/entities/game-models";

interface ActiveMarchesHudProps {
  readonly marches: ReadonlyArray<MarchEntity>;
  readonly myPlayerId: string | null;
  readonly onFocusCoord: (q: number, r: number) => void;
}

/** 좌측 실시간 행군 HUD (출진 · 타일 교전 중 · 2배속 고속 귀환 3단계 표시) */
export function ActiveMarchesHud({ marches, myPlayerId, onFocusCoord }: ActiveMarchesHudProps) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    if (marches.length === 0) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 300);
    return () => window.clearInterval(id);
  }, [marches.length]);

  const myMarches = marches.filter((m) => m.playerId === myPlayerId);
  if (myMarches.length === 0) return null;

  return (
    <div className="slg-frame pointer-events-auto w-64 space-y-1.5 rounded-[3px] border border-[#BDA06E]/45 p-2.5">
      <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#DFC186]">
        <Navigation className="h-3.5 w-3.5" />
        작전 중인 부대 ({myMarches.length})
      </div>
      {myMarches.map((m) => {
        const start = new Date(m.departedAt).getTime();
        const battleEnd = m.battleEndsAt ? new Date(m.battleEndsAt).getTime() : start;
        const end = new Date(m.arrivesAt).getTime();
        const isReturn = m.actionType === "RETURN";
        const isClashing = isReturn && nowMs < battleEnd;

        const segStart = isClashing ? start : isReturn ? battleEnd : start;
        const segEnd = isClashing ? battleEnd : end;
        const pct = Math.max(0, Math.min(100, ((nowMs - segStart) / Math.max(1, segEnd - segStart)) * 100));
        const remainSec = Math.max(0, Math.ceil((segEnd - nowMs) / 1000));

        const statusLabel = isClashing
          ? "교전 중"
          : isReturn
            ? "2x 고속 귀환"
            : m.actionType === "SIEGE"
              ? "공성 출진"
              : "개척 출진";

        const barClass = isClashing
          ? "from-red-500 to-amber-400"
          : isReturn
            ? "from-emerald-400 to-teal-300"
            : "from-sky-400 to-[#DFC186]";

        return (
          <button
            key={m.id}
            type="button"
            onClick={() => onFocusCoord(isClashing ? m.originQ : m.targetQ, isClashing ? m.originR : m.targetR)}
            className={`flex w-full items-center gap-2 rounded-[2px] border p-2 text-left transition ${
              isClashing
                ? "border-red-400/70 bg-red-950/50"
                : isReturn
                  ? "border-emerald-400/50 bg-emerald-950/35"
                  : "border-[#4A5B6E]/60 bg-[#141A22]/90 hover:border-[#DFC186]"
            }`}
          >
            <div className="h-9 w-9 shrink-0 overflow-hidden rounded-full border-2 border-[#DFC186] bg-[#1D2631]">
              {m.commanderPortraitUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={m.commanderPortraitUrl}
                  alt={m.commanderName ?? "장수"}
                  className="h-full w-full object-cover object-top"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-xs font-bold text-[#DFC186]">
                  {(m.commanderName ?? "군").slice(0, 1)}
                </div>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="flex items-center gap-1 truncate font-bold text-[#FFF7E2]">
                  {isClashing ? (
                    <Swords className="h-3 w-3 shrink-0 text-red-400" />
                  ) : isReturn ? (
                    <RotateCcw className="h-3 w-3 shrink-0 text-emerald-300" />
                  ) : null}
                  {m.commanderName ?? "부대"} · {statusLabel}
                </span>
                <span className="ml-1 font-mono font-bold text-[#F0D395]">{remainSec}초</span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#1E2631]">
                <div
                  className={`h-full bg-gradient-to-r transition-all ${barClass}`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );
}
