"use client";

import { useState } from "react";
import { Bot, ChevronDown, ChevronUp, Crosshair, Flame, MapPin, ScrollText, ShieldAlert, Swords, Zap } from "lucide-react";
import type { DongZhuoAiLordState, DongZhuoExpansionMarch, SoloAiRaidMarch } from "@/domain/services/solo-sparring-ai";
import { TROOP_LABELS } from "@/domain/value-objects/troop-type";
import { soundEngine } from "../assets/sound-engine";

export interface SoloAiLogEntry {
  readonly id: string;
  readonly text: string;
  readonly q: number;
  readonly r: number;
}

const COORD_TOKEN_REGEX = /\((\d{1,3})\s*,\s*(\d{1,3})\)/g;

/**
 * 문자열 안의 (q,r) 좌표를 클릭 가능한 📍(q,r) 점프 버튼으로 자동 변환
 */
export function ClickableCoordText({
  text,
  onJumpToCoord,
}: {
  readonly text: string;
  readonly onJumpToCoord: (q: number, r: number) => void;
}) {
  const parts: Array<
    | { readonly kind: "text"; readonly value: string }
    | { readonly kind: "coord"; readonly q: number; readonly r: number; readonly raw: string }
  > = [];
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  const regex = new RegExp(COORD_TOKEN_REGEX.source, "g");
  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIdx) {
      parts.push({ kind: "text", value: text.slice(lastIdx, match.index) });
    }
    const q = Number(match[1]);
    const r = Number(match[2]);
    if (Number.isFinite(q) && Number.isFinite(r) && q >= 0 && q <= 119 && r >= 0 && r <= 119) {
      parts.push({ kind: "coord", q, r, raw: match[0] });
    } else {
      parts.push({ kind: "text", value: match[0] });
    }
    lastIdx = match.index + match[0].length;
  }
  if (lastIdx < text.length) {
    parts.push({ kind: "text", value: text.slice(lastIdx) });
  }

  return (
    <>
      {parts.map((part, idx) =>
        part.kind === "coord" ? (
          <button
            key={`${part.q}-${part.r}-${idx}`}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              soundEngine.playClick();
              onJumpToCoord(part.q, part.r);
            }}
            className="mx-0.5 inline-flex items-center gap-0.5 rounded bg-amber-400/25 px-1.5 py-0.5 font-mono text-[11px] font-black text-amber-200 underline decoration-amber-300/80 underline-offset-2 transition hover:bg-amber-400/45 hover:text-white"
            title={`(${part.q}, ${part.r}) 현장으로 카메라 즉시 이동`}
          >
            📍{part.raw}
          </button>
        ) : (
          <span key={idx}>{part.value}</span>
        )
      )}
    </>
  );
}

interface SoloSparringDirectorPanelProps {
  readonly autoActive: boolean;
  readonly speedMultiplier: 1 | 3 | 5;
  readonly enemyTileCount: number;
  readonly dongZhuoLords: ReadonlyArray<DongZhuoAiLordState>;
  readonly activeExpansionMarches: ReadonlyArray<DongZhuoExpansionMarch>;
  readonly activeRaids: ReadonlyArray<SoloAiRaidMarch>;
  readonly logs: ReadonlyArray<SoloAiLogEntry>;
  readonly nowMs: number;
  readonly reportCount: number;
  readonly onToggleAuto: () => void;
  readonly onChangeSpeed: (speed: 1 | 3 | 5) => void;
  readonly onTriggerRaid: () => void;
  readonly onExpandEnemyTerritory: () => void;
  readonly onInterceptRaid: (raidId: string) => void;
  readonly onJumpToCoord: (q: number, r: number) => void;
  readonly onOpenReports: () => void;
}

/**
 * 「🧪 모의전 디렉터 · 0원 룰 AI」
 * - LLM API 비용 0원, 순수 로컬 규칙 엔진으로 혼자서도 PvP 공방전·영토 쟁탈·요격 테스트 가능
 * - 모든 침공 경보·전황 로그의 좌표를 클릭하면 해당 전투 현장으로 카메라가 즉시 이동 + 하이라이트
 */
export function SoloSparringDirectorPanel({
  autoActive,
  speedMultiplier,
  enemyTileCount,
  dongZhuoLords,
  activeExpansionMarches,
  activeRaids,
  logs,
  nowMs,
  reportCount,
  onToggleAuto,
  onChangeSpeed,
  onTriggerRaid,
  onExpandEnemyTerritory,
  onInterceptRaid,
  onJumpToCoord,
  onOpenReports,
}: SoloSparringDirectorPanelProps) {
  const [expanded, setExpanded] = useState(false);
  const latestLog = logs[0] ?? null;

  return (
    <div className="pointer-events-auto fixed left-3 top-[148px] z-[28] flex flex-col items-start gap-2 xl:top-[100px]">
      {/* 실시간 침공 경보 배너 (좌표 클릭 시 즉시 전투 현장으로 이동) */}
      {activeRaids.map((raid) => {
        const leftSec = Math.max(0, Math.ceil((raid.arrivesAtMs - nowMs) / 1000));
        return (
          <div
            key={raid.id}
            onClick={() => {
              soundEngine.playClick();
              onJumpToCoord(raid.targetQ, raid.targetR);
            }}
            className="flex w-[315px] cursor-pointer items-center justify-between gap-2 rounded-lg border border-rose-400/85 bg-rose-950/95 px-3 py-2 text-xs text-rose-50 shadow-2xl backdrop-blur-md transition hover:border-amber-300"
            title="클릭하면 침공 목표 좌표로 즉시 이동합니다"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1 font-black text-rose-200">
                <ShieldAlert className="h-3.5 w-3.5 shrink-0 animate-pulse text-rose-400" />
                <span className="truncate">
                  {raid.commanderName}({TROOP_LABELS[raid.troopType]}) 침공 중!
                </span>
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[10.5px] text-rose-100/90">
                <span>목표: {raid.targetLabel}</span>
                <span className="rounded bg-amber-400/25 px-1 font-mono font-bold text-amber-200 underline">
                  📍({raid.targetQ},{raid.targetR})
                </span>
                <strong className="text-amber-300">{leftSec}초</strong>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  soundEngine.playClick();
                  onJumpToCoord(raid.targetQ, raid.targetR);
                }}
                className="rounded border border-cyan-300/70 bg-cyan-900/80 p-1.5 text-cyan-100 hover:bg-cyan-700"
                title="전투 현장 카메라 이동"
              >
                <Crosshair className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  soundEngine.playWarDrum();
                  onJumpToCoord(raid.targetQ, raid.targetR);
                  onInterceptRaid(raid.id);
                }}
                className="rounded border border-amber-300/80 bg-amber-600 px-2 py-1 text-[10.5px] font-black text-white hover:bg-amber-500"
              >
                🛡️ 요격
              </button>
            </div>
          </div>
        );
      })}

      {/* 메인 디렉터 토글 + 최근 전투 현장 바로가기 칩 */}
      <div className="flex flex-wrap items-center gap-1.5">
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
          <span>동탁 진영 AI ({dongZhuoLords.length}군단)</span>
          {autoActive && (
            <span className="rounded bg-emerald-600 px-1.5 py-0.5 text-[9px] text-white">자율 성장 ON</span>
          )}
          {expanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
        </button>

        {latestLog && (
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onJumpToCoord(latestLog.q, latestLog.r);
            }}
            className="flex items-center gap-1 rounded-full border border-amber-400/75 bg-stone-950/90 px-2.5 py-1.5 text-[10.5px] font-black text-amber-200 shadow-lg backdrop-blur-sm transition hover:bg-amber-950/85"
            title={`최근 전황 현장 (${latestLog.q}, ${latestLog.r})으로 즉시 이동`}
          >
            <MapPin className="h-3 w-3 text-amber-400" />
            <span>최근 현장 ({latestLog.q},{latestLog.r})</span>
          </button>
        )}

        {reportCount > 0 && (
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onOpenReports();
            }}
            className="flex items-center gap-1 rounded-full border border-rose-400/80 bg-rose-950/92 px-2.5 py-1.5 text-[10.5px] font-black text-rose-100 shadow-lg backdrop-blur-sm transition hover:bg-rose-800/90"
            title="피습·방어 상세 전보 열기"
          >
            <ScrollText className="h-3 w-3 text-rose-300" />
            <span>전보 {reportCount}</span>
          </button>
        )}
      </div>

      {/* 확장된 컨트롤 카드 */}
      {expanded && (
        <div className="w-[335px] rounded-lg border border-cyan-400/55 bg-[#101822]/96 p-3 text-xs text-slate-100 shadow-2xl backdrop-blur-md">
          <div className="flex items-center justify-between border-b border-white/10 pb-2">
            <div>
              <div className="font-black text-cyan-200">🏯 동탁 진영 {dongZhuoLords.length}군단 · 자율 성장 AI</div>
              <div className="text-[10px] text-emerald-300">
                동일 행군·점령 규칙 · 총 영토 {enemyTileCount}칸 · 행군 중 {activeExpansionMarches.length}부대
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
                  ? "bg-emerald-600 text-white hover:bg-emerald-500"
                  : "bg-slate-800 text-slate-200 hover:bg-slate-700"
              }`}
            >
              {autoActive ? "🤖 자율 성장 ON" : "🤖 자율 성장 OFF"}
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
                soundEngine.playClick();
                onExpandEnemyTerritory();
              }}
              className="flex items-center justify-center gap-1 rounded border border-orange-400/70 bg-orange-900/70 px-2 py-2 text-[11px] font-black text-orange-100 hover:bg-orange-800"
            >
              <Flame className="h-3.5 w-3.5" />
              동탁군 확장 출진
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playWarDrum();
                onTriggerRaid();
              }}
              className="flex items-center justify-center gap-1 rounded border border-rose-400/70 bg-rose-900/65 px-2 py-2 text-[11px] font-black text-rose-100 hover:bg-rose-800"
            >
              <Swords className="h-3.5 w-3.5" />
              국지 침공 호출
            </button>
          </div>

          {/* 동탁 진영 6군단 성장 현황 */}
          {dongZhuoLords.length > 0 && (
            <div className="mt-2.5 rounded border border-white/10 bg-black/35 p-2">
              <div className="flex items-center justify-between text-[10px] font-bold text-slate-400">
                <span>동탁 진영 군단 성장 현황</span>
                <span className="text-amber-300/90">클릭 → 거점 이동</span>
              </div>
              <div className="mt-1.5 grid grid-cols-2 gap-1">
                {dongZhuoLords.map((lord) => {
                  const marching = activeExpansionMarches.find((m) => m.lordId === lord.id);
                  const secLeft = marching ? Math.max(0, Math.ceil((marching.arrivesAtMs - nowMs) / 1000)) : 0;
                  return (
                    <button
                      key={lord.id}
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        onJumpToCoord(marching ? marching.targetQ : lord.baseQ, marching ? marching.targetR : lord.baseR);
                      }}
                      className="flex flex-col rounded border border-white/10 bg-slate-900/80 px-2 py-1 text-left transition hover:border-amber-400/60 hover:bg-slate-800"
                      title={`${lord.factionName} ${lord.commanderName} 거점 (${lord.baseQ},${lord.baseR}) 이동`}
                    >
                      <div className="flex items-center justify-between text-[10.5px] font-black text-amber-200">
                        <span>{lord.commanderName}</span>
                        <span className="text-[9.5px] text-emerald-300">Lv.{lord.level}</span>
                      </div>
                      <div className="text-[9.5px] text-slate-300">
                        영토 {lord.ownedTiles.length}칸 · {lord.troopsCount.toLocaleString()}명
                      </div>
                      {marching ? (
                        <div className="text-[9px] font-bold text-cyan-300">
                          🚩 ({marching.targetQ},{marching.targetR}) 행군 {secLeft}초
                        </div>
                      ) : (
                        <div className="font-mono text-[9px] text-slate-400">
                          📍({lord.baseQ},{lord.baseR})
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 최근 모의전 로그 (각 항목 클릭 시 해당 좌표로 즉시 이동!) */}
          <div className="mt-2.5 rounded border border-white/10 bg-black/35 p-2">
            <div className="flex items-center justify-between text-[10px] font-bold text-slate-400">
              <span>최근 AI 전황 로그</span>
              <span className="text-amber-300/90">좌표 클릭 → 현장 이동</span>
            </div>
            {logs.length === 0 ? (
              <div className="mt-1 text-[10.5px] text-slate-400">
                버튼을 누르거나 자동 난전을 켜면 조조·동탁·원소 AI가 영토를 넓히고 침공합니다.
              </div>
            ) : (
              <ul className="mt-1.5 space-y-1">
                {logs.slice(0, 5).map((entry) => (
                  <li key={entry.id}>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        onJumpToCoord(entry.q, entry.r);
                      }}
                      className="flex w-full items-center justify-between gap-1.5 rounded px-1.5 py-1 text-left text-[10.5px] leading-snug text-slate-200 transition hover:bg-amber-500/20 hover:text-white"
                      title={`(${entry.q}, ${entry.r}) 현장으로 카메라 이동`}
                    >
                      <span className="truncate">{entry.text}</span>
                      <span className="shrink-0 rounded bg-amber-400/20 px-1 py-0.5 font-mono text-[9.5px] font-bold text-amber-200">
                        📍({entry.q},{entry.r})
                      </span>
                    </button>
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
