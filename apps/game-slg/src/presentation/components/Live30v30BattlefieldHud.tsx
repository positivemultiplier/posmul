"use client";

import { Activity, AlertTriangle, CheckCircle2, ChevronDown, ChevronUp, Copy, Swords } from "lucide-react";
import { useState } from "react";
import type { LiveWorldAuditReport } from "@/domain/services/live-30v30-world-ai";

interface LiveFeedEntry {
  readonly id: string;
  readonly text: string;
  readonly q: number;
  readonly r: number;
}

interface Live30v30BattlefieldHudProps {
  readonly audit: LiveWorldAuditReport;
  readonly recentLogs: ReadonlyArray<LiveFeedEntry>;
  readonly onFocusCoord: (q: number, r: number) => void;
  readonly onTriggerWave?: () => void;
}

export function Live30v30BattlefieldHud({
  audit,
  recentLogs,
  onFocusCoord,
  onTriggerWave,
}: Live30v30BattlefieldHudProps) {
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);

  const totalMarches = audit.activeBlueMarches + audit.activeRedMarches;

  const handleCopyAudit = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(audit, null, 2));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="pointer-events-auto fixed left-3 top-[132px] z-30 xl:left-[57%] xl:top-[56px] xl:-translate-x-1/2 2xl:left-1/2">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="flex items-center gap-2 rounded-xl border border-sky-400/35 bg-stone-950/88 px-2.5 py-1.5 text-[11px] font-bold text-stone-100 shadow-lg backdrop-blur-md transition hover:border-amber-400/60"
      >
        <Activity className="h-3.5 w-3.5 text-emerald-400" />
        <span className="text-amber-200">
          실시간 {audit.blueLords}v{audit.redLords}
        </span>
        <span className="text-sky-300">청 {audit.blueTiles}</span>
        <span className="text-stone-500">vs</span>
        <span className="text-rose-300">적 {audit.redTiles}</span>
        <span className="rounded bg-stone-800 px-1.5 py-0.5 text-[10px] text-amber-300">
          행군 {totalMarches}
        </span>
        {audit.anomalies.length === 0 ? (
          <span className="flex items-center gap-0.5 text-[10px] text-emerald-400">
            <CheckCircle2 className="h-3 w-3" />
            오류 0
          </span>
        ) : (
          <span className="flex items-center gap-0.5 text-[10px] text-rose-400">
            <AlertTriangle className="h-3 w-3" />
            오류 {audit.anomalies.length}
          </span>
        )}
        {expanded ? <ChevronUp className="h-3.5 w-3.5 text-stone-400" /> : <ChevronDown className="h-3.5 w-3.5 text-stone-400" />}
      </button>

      {expanded && (
        <div className="mt-1.5 w-[310px] rounded-2xl border border-amber-400/30 bg-stone-950/95 p-3 text-xs text-stone-100 shadow-2xl backdrop-blur-md sm:w-[340px]">
          <div className="flex items-center justify-between border-b border-stone-800 pb-2">
            <div>
              <div className="font-black text-amber-200">2.5D 월드맵 실시간 30v30 AI 전장</div>
              <div className="text-[10px] text-stone-400">
                연합군 {audit.blueLords}명 (행군 {audit.activeBlueMarches}) · 동탁군 {audit.redLords}명 (행군 {audit.activeRedMarches})
              </div>
            </div>
            <div className="flex items-center gap-1">
              {onTriggerWave && (
                <button
                  type="button"
                  onClick={onTriggerWave}
                  className="flex items-center gap-1 rounded-lg border border-amber-400/40 bg-amber-500/15 px-2 py-1 text-[10px] font-bold text-amber-200 hover:bg-amber-500/25"
                >
                  <Swords className="h-3 w-3" />
                  즉시 출진
                </button>
              )}
              <button
                type="button"
                onClick={handleCopyAudit}
                className="flex items-center gap-1 rounded-lg border border-stone-700 bg-stone-800 px-2 py-1 text-[10px] font-bold text-stone-200 hover:bg-stone-700"
              >
                <Copy className="h-3 w-3" />
                {copied ? "복사됨" : "QA JSON"}
              </button>
            </div>
          </div>

          <div className="mt-2">
            <div className="text-[10px] font-bold text-stone-400">실엔진 실시간 버그 감시기</div>
            {audit.anomalies.length === 0 ? (
              <div className="mt-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] text-emerald-200">
                본게임 자원·부대·좌표·행군 정산 이상 없음 (오류 0건 · 경고 0건)
              </div>
            ) : (
              <ul className="mt-1 max-h-28 space-y-1 overflow-y-auto text-[11px]">
                {audit.anomalies.map((item) => (
                  <li
                    key={item.id}
                    className={`rounded-lg border px-2 py-1 ${
                      item.severity === "CRITICAL"
                        ? "border-rose-500/40 bg-rose-950/45 text-rose-200"
                        : "border-amber-500/40 bg-amber-950/40 text-amber-200"
                    }`}
                  >
                    <span className="font-black">[{item.severity}/{item.code}]</span> {item.message}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="mt-2.5">
            <div className="text-[10px] font-bold text-stone-400">실시간 60 AI 전장 피드 (클릭 시 이동)</div>
            {recentLogs.length === 0 ? (
              <p className="mt-1 text-[11px] text-stone-500">AI 군단 진군 대기 중...</p>
            ) : (
              <ul className="mt-1 max-h-36 space-y-1 overflow-y-auto pr-0.5 text-[11px]">
                {recentLogs.slice(0, 6).map((log) => {
                  const isBlue = log.text.includes("[연합군");
                  const isRed = log.text.includes("[동탁군");
                  return (
                    <li key={log.id}>
                      <button
                        type="button"
                        onClick={() => onFocusCoord(log.q, log.r)}
                        className={`w-full rounded-lg border px-2 py-1 text-left transition hover:border-amber-400/60 ${
                          isBlue
                            ? "border-sky-500/40 bg-sky-950/45 text-sky-100 hover:bg-sky-900/55"
                            : isRed
                              ? "border-rose-500/40 bg-rose-950/40 text-rose-100 hover:bg-rose-900/50"
                              : "border-stone-800 bg-stone-900/80 text-stone-200 hover:bg-stone-800"
                        }`}
                      >
                        {log.text}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
