"use client";

import { useState } from "react";
import { Bot, ChevronDown, ChevronUp, Flame, ShieldAlert, Swords, Zap } from "lucide-react";
import type { SoloAiRaidMarch } from "@/domain/services/solo-sparring-ai";
import { TROOP_LABELS } from "@/domain/value-objects/troop-type";
import { soundEngine } from "../assets/sound-engine";

interface SoloSparringDirectorPanelProps {
  readonly autoActive: boolean;
  readonly speedMultiplier: 1 | 3 | 5;
  readonly enemyTileCount: number;
  readonly activeRaids: ReadonlyArray<SoloAiRaidMarch>;
  readonly logs: ReadonlyArray<string>;
  readonly nowMs: number;
  readonly onToggleAuto: () => void;
  readonly onChangeSpeed: (speed: 1 | 3 | 5) => void;
  readonly onTriggerRaid: () => void;
  readonly onExpandEnemyTerritory: () => void;
  readonly onInterceptRaid: (raidId: string) => void;
}

/**
 * 「🧪 모의전 디렉터 · 0원 룰 AI」
 * - LLM API 비용 0원, 순수 로컬 규칙 엔진으로 혼자서도 PvP 공방전·영토 쟁탈·요격 테스트 가능
 */
export function SoloSparringDirectorPanel({
  autoActive,
  speedMultiplier,
  enemyTileCount,
  activeRaids,
  logs,
  nowMs,
  onToggleAuto,
  onChangeSpeed,
  onTriggerRaid,
  onExpandEnemyTerritory,
  onInterceptRaid,
}: SoloSparringDirectorPanelProps) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="pointer-events-auto fixed bottom-20 left-3 z-[28] flex flex-col items-start gap-2">
      {/* 실시간 침공 경보 배너 (패널이 접혀 있어도 적군 침공 시 즉시 표시) */}
      {activeRaids.map((raid) => {
        const leftSec = Math.max(0, Math.ceil((raid.arrivesAtMs - nowMs) / 1000));
        return (
          <div
            key={raid.id}
            className="flex w-[290px] items-center justify-between gap-2 rounded-lg border border-rose-400/80 bg-rose-950/95 px-3 py-2 text-xs text-rose-50 shadow-2xl backdrop-blur-md"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1 font-black text-rose-200">
                <ShieldAlert className="h-3.5 w-3.5 shrink-0 animate-pulse text-rose-400" />
                <span className="truncate">
                  {raid.commanderName}({TROOP_LABELS[raid.troopType]}) 침공 중!
                </span>
              </div>
              <div className="mt-0.5 text-[10.5px] text-rose-100/90">
                목표: {raid.targetLabel} ({raid.targetQ},{raid.targetR}) ·{" "}
                <strong className="text-amber-300">{leftSec}초 후 도착</strong>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                soundEngine.playWarDrum();
                onInterceptRaid(raid.id);
              }}
              className="shrink-0 rounded border border-amber-300/80 bg-amber-600 px-2 py-1 text-[10.5px] font-black text-white hover:bg-amber-500"
            >
              🛡️ 요격
            </button>
          </div>
        );
      })}

      {/* 메인 디렉터 토글 버튼 */}
      <button
        type="button"
        onClick={() => {
          soundEngine.playClick();
          setExpanded((prev) => !prev);
        }}
        className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-black shadow-lg backdrop-blur-sm transition ${
          autoActive
            ? "border-rose-400/80 bg-rose-950/90 text-rose-100"
            : "border-cyan-400/70 bg-stone-950/90 text-cyan-100 hover:bg-cyan-950/85"
        }`}
      >
        <Bot className="h-3.5 w-3.5 text-cyan-300" />
        <span>모의전 디렉터 · 0원 AI</span>
        {autoActive && (
          <span className="rounded bg-rose-600 px-1.5 py-0.5 text-[9px] text-white">난전 ON</span>
        )}
        {expanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
      </button>

      {/* 확장된 컨트롤 카드 */}
      {expanded && (
        <div className="w-[300px] rounded-lg border border-cyan-400/55 bg-[#101822]/96 p-3 text-xs text-slate-100 shadow-2xl backdrop-blur-md">
          <div className="flex items-center justify-between border-b border-white/10 pb-2">
            <div>
              <div className="font-black text-cyan-200">🧪 솔로 테스트 · 실전형 AI 라이벌</div>
              <div className="text-[10px] text-emerald-300">
                API 비용 0원 · 순수 룰 엔진 · 적 영토 {enemyTileCount}칸
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onToggleAuto();
              }}
              className={`rounded-full px-2.5 py-1 text-[10.5px] font-black transition ${
                autoActive
                  ? "bg-rose-600 text-white hover:bg-rose-500"
                  : "bg-slate-800 text-slate-200 hover:bg-slate-700"
              }`}
            >
              {autoActive ? "🤖 자동 난전 ON" : "🤖 자동 난전 OFF"}
            </button>
          </div>

          {/* 배속 선택 */}
          <div className="mt-2.5 flex items-center justify-between">
            <span className="flex items-center gap-1 text-[11px] font-bold text-slate-300">
              <Zap className="h-3.5 w-3.5 text-amber-400" />
              모의전 속도
            </span>
            <div className="flex gap-1">
              {([1, 3, 5] as const).map((sp) => (
                <button
                  key={sp}
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    onChangeSpeed(sp);
                  }}
                  className={`rounded px-2 py-0.5 text-[10.5px] font-black ${
                    speedMultiplier === sp
                      ? "bg-amber-500 text-stone-950"
                      : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                  }`}
                >
                  {sp}x
                </button>
              ))}
            </div>
          </div>

          {/* 원클릭 전술 액션 */}
          <div className="mt-2.5 grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => {
                soundEngine.playWarDrum();
                onTriggerRaid();
              }}
              className="flex items-center justify-center gap-1 rounded border border-rose-400/70 bg-rose-900/70 px-2 py-2 text-[11px] font-black text-rose-100 hover:bg-rose-800"
            >
              <Swords className="h-3.5 w-3.5" />
              적군 침공 호출
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onExpandEnemyTerritory();
              }}
              className="flex items-center justify-center gap-1 rounded border border-orange-400/70 bg-orange-900/65 px-2 py-2 text-[11px] font-black text-orange-100 hover:bg-orange-800"
            >
              <Flame className="h-3.5 w-3.5" />
              적 영토 +3칸
            </button>
          </div>

          {/* 최근 모의전 로그 */}
          <div className="mt-2.5 rounded border border-white/10 bg-black/35 p-2">
            <div className="text-[10px] font-bold text-slate-400">최근 AI 전황 로그</div>
            {logs.length === 0 ? (
              <div className="mt-1 text-[10.5px] text-slate-400">
                버튼을 누르거나 자동 난전을 켜면 조조·동탁·원소 AI가 영토를 넓히고 침공합니다.
              </div>
            ) : (
              <ul className="mt-1 space-y-1 text-[10.5px] leading-snug text-slate-200">
                {logs.slice(0, 4).map((entry, idx) => (
                  <li key={idx} className="truncate" title={entry}>
                    • {entry}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
