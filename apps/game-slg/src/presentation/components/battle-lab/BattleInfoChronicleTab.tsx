"use client";

import { useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Flame,
  ListOrdered,
  Sparkles,
  Zap,
} from "lucide-react";
import type { CombatTraceEntry } from "@/domain/services/combat-v2-engine";

interface BattleInfoChronicleTabProps {
  readonly attackerName: string;
  readonly defenderName: string;
  readonly roundsPlayed: number;
  readonly traceEntries: readonly CombatTraceEntry[];
}

const CATEGORY_BADGE_CLS: Readonly<Record<CombatTraceEntry["category"], string>> = {
  "진형/라인": "border-slate-500/60 bg-slate-800/80 text-slate-200",
  "인연/공명": "border-amber-400/60 bg-amber-950/75 text-amber-200",
  "아이템/키스톤": "border-purple-400/60 bg-purple-950/75 text-purple-200",
  행동순서: "border-cyan-400/60 bg-cyan-950/75 text-cyan-200",
  스킬: "border-sky-400/50 bg-sky-950/65 text-sky-200",
  폭발: "border-orange-400/80 bg-orange-950/85 text-orange-100",
  반응: "border-fuchsia-400/80 bg-fuchsia-950/85 text-fuchsia-100",
  "피해/회복": "border-emerald-400/50 bg-emerald-950/65 text-emerald-200",
};

/**
 * 삼국지: 천하결전식 좌/우 2컬럼 상세 전황판 ('정보' 탭)
 * - 좌측 타임라인 레일(포진 · 1~N턴 · 하이라이트 점프)
 * - 중앙 아군(파랑) | 적군(빨강) 2컬럼 배치 + 행동 순서 [판단 결과] 펼치기
 * - 우측 하단 [✓] 모두 접기 토글 (핵심 요약 vs 소수점 2자리 풀 트레이스)
 */
export function BattleInfoChronicleTab({
  attackerName,
  defenderName,
  roundsPlayed,
  traceEntries,
}: BattleInfoChronicleTabProps) {
  const [collapseDetails, setCollapseDetails] = useState(true);
  const [expandedOrderIds, setExpandedOrderIds] = useState<ReadonlySet<string>>(() => new Set());
  const [highlightCursor, setHighlightCursor] = useState(0);
  const [focusedEntryId, setFocusedEntryId] = useState<string | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  const visibleEntries = useMemo(
    () => (collapseDetails ? traceEntries.filter((e) => !e.isDetail) : traceEntries),
    [traceEntries, collapseDetails]
  );

  const highlightIds = useMemo(
    () => visibleEntries.filter((e) => e.isHighlight).map((e) => e.id),
    [visibleEntries]
  );

  const turnsList = useMemo(() => {
    const arr: number[] = [0];
    for (let t = 1; t <= roundsPlayed; t++) arr.push(t);
    return arr;
  }, [roundsPlayed]);

  const groupedByTurn = useMemo(() => {
    const map = new Map<number, CombatTraceEntry[]>();
    for (const t of turnsList) map.set(t, []);
    for (const entry of visibleEntries) {
      const bucket = map.get(entry.turn) ?? [];
      bucket.push(entry);
      map.set(entry.turn, bucket);
    }
    return map;
  }, [turnsList, visibleEntries]);

  const jumpToElement = (domId: string, entryId?: string) => {
    const container = scrollContainerRef.current;
    const el = container?.querySelector(`[data-trace-anchor="${domId}"]`) as HTMLElement | null;
    if (container && el) {
      container.scrollTo({
        top: Math.max(0, el.offsetTop - 8),
        behavior: "smooth",
      });
    }
    if (entryId) setFocusedEntryId(entryId);
  };

  const jumpNextHighlight = () => {
    if (highlightIds.length === 0) return;
    const nextIdx = highlightCursor % highlightIds.length;
    const targetId = highlightIds[nextIdx]!;
    setHighlightCursor((nextIdx + 1) % highlightIds.length);
    jumpToElement(`entry-${targetId}`, targetId);
  };

  const toggleOrderSnapshot = (id: string) => {
    setExpandedOrderIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const coreCount = useMemo(() => traceEntries.filter((e) => !e.isDetail).length, [traceEntries]);

  return (
    <div className="space-y-2.5">
      <div className="flex flex-col gap-3 md:flex-row">
        {/* 좌측 타임라인 레일 */}
        <aside className="flex shrink-0 flex-row gap-1 overflow-x-auto rounded-xl border border-white/10 bg-black/45 p-2 md:w-36 md:flex-col md:overflow-x-visible">
          <button
            type="button"
            onClick={() => jumpToElement("turn-0")}
            className="shrink-0 whitespace-nowrap rounded-lg border border-amber-400/50 bg-amber-950/60 px-2.5 py-1.5 text-left text-[11px] font-black text-amber-200 transition hover:bg-amber-900/70"
          >
            포진 (0턴)
          </button>

          <button
            type="button"
            disabled={highlightIds.length === 0}
            onClick={jumpNextHighlight}
            className="inline-flex shrink-0 items-center justify-between gap-1 whitespace-nowrap rounded-lg border border-orange-400/60 bg-orange-950/70 px-2.5 py-1.5 text-[11px] font-black text-orange-200 transition hover:bg-orange-900/70 disabled:opacity-40"
          >
            <span className="inline-flex items-center gap-1 whitespace-nowrap">
              <Flame className="h-3 w-3 shrink-0" />
              하이라이트
            </span>
            <span className="inline-flex shrink-0 items-center font-mono text-[10px]">
              {highlightIds.length > 0 ? `${(highlightCursor % highlightIds.length) + 1}/${highlightIds.length}` : "0/0"}
              <ChevronRight className="h-3 w-3" />
            </span>
          </button>

          <div className="my-0.5 hidden border-t border-white/10 md:block" />

          {turnsList
            .filter((t) => t > 0)
            .map((t) => {
              const turnHighlights = (groupedByTurn.get(t) ?? []).filter((e) => e.isHighlight).length;
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => jumpToElement(`turn-${t}`)}
                  className="inline-flex shrink-0 items-center justify-between rounded-lg border border-slate-700/80 bg-slate-900/75 px-2.5 py-1 text-[11px] font-bold text-slate-200 transition hover:border-amber-400/60 hover:text-amber-200"
                >
                  <span>{t}번째 턴</span>
                  {turnHighlights > 0 && (
                    <span className="rounded bg-orange-500/30 px-1 font-mono text-[9.5px] font-black text-orange-200">
                      ★{turnHighlights}
                    </span>
                  )}
                </button>
              );
            })}
        </aside>

        {/* 중앙 좌(아군)/우(적군) 2컬럼 전황판 */}
        <div className="min-w-0 flex-1 overflow-hidden rounded-xl border border-[#BDA06E]/35 bg-[#0A0F17]">
          {/* 고정 2컬럼 헤더 */}
          <div className="grid grid-cols-2 border-b border-white/15 text-xs font-black">
            <div className="bg-gradient-to-r from-sky-950/90 to-sky-900/60 px-3 py-2 text-sky-200">
              아군 · {attackerName}
            </div>
            <div className="border-l border-white/10 bg-gradient-to-r from-rose-900/60 to-rose-950/90 px-3 py-2 text-right text-rose-200">
              적군 · {defenderName}
            </div>
          </div>

          <div
            ref={scrollContainerRef}
            className="relative max-h-[470px] space-y-2 overflow-y-auto p-3"
          >
            {turnsList.map((turn) => {
              const entries = groupedByTurn.get(turn) ?? [];
              return (
                <div key={turn} data-trace-anchor={`turn-${turn}`} className="space-y-1.5">
                  {/* 턴 구분선 */}
                  <div className="flex items-center gap-2 py-1">
                    <div className="h-px flex-1 bg-gradient-to-r from-transparent via-amber-400/45 to-transparent" />
                    <span className="rounded-full border border-amber-400/45 bg-amber-950/75 px-3 py-0.5 text-[11px] font-black text-amber-200">
                      {turn === 0 ? "✦ 포진 (전투 개시 전) ✦" : `✦ ${turn}번째 턴 ✦`}
                    </span>
                    <div className="h-px flex-1 bg-gradient-to-r from-transparent via-amber-400/45 to-transparent" />
                  </div>

                  {entries.map((entry) => {
                    const isFocused = focusedEntryId === entry.id;
                    // 행동 순서 판단 완료 행 (중앙 전체폭 + 펼치기 토글)
                    if (entry.phase === "ACTION_ORDER" && entry.orderSnapshot) {
                      const isExpanded = expandedOrderIds.has(entry.id);
                      return (
                        <div
                          key={entry.id}
                          data-trace-anchor={`entry-${entry.id}`}
                          className="rounded-lg border border-cyan-500/35 bg-cyan-950/25 px-3 py-1.5 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 font-bold text-cyan-200">
                              <ListOrdered className="h-3.5 w-3.5" />
                              {entry.message}
                            </span>
                            <button
                              type="button"
                              onClick={() => toggleOrderSnapshot(entry.id)}
                              className="inline-flex items-center gap-0.5 rounded border border-cyan-400/50 bg-cyan-950/70 px-2 py-0.5 text-[10.5px] font-black text-cyan-100 hover:bg-cyan-900/70"
                            >
                              [판단 결과]
                              {isExpanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                            </button>
                          </div>
                          {isExpanded && (
                            <div className="mt-2 flex flex-wrap gap-1.5 border-t border-cyan-400/20 pt-2">
                              {entry.orderSnapshot.map((o, i) => (
                                <span
                                  key={`${entry.id}-${o.side}-${o.generalName}`}
                                  className={`rounded-md border px-2 py-0.5 text-[10.5px] font-bold ${
                                    o.side === "ATTACKER"
                                      ? "border-sky-400/50 bg-sky-950/70 text-sky-200"
                                      : "border-rose-400/50 bg-rose-950/70 text-rose-200"
                                  }`}
                                >
                                  {i + 1}위 {o.generalName} (선공 {o.speed.toFixed(0)}
                                  {o.decayed ? "·노화" : ""})
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    }

                    const cardCls = entry.isHighlight
                      ? entry.phase === "EXPLOSION"
                        ? "border-orange-400/80 bg-orange-950/45 text-orange-100"
                        : entry.phase === "REACTION"
                          ? "border-fuchsia-400/80 bg-fuchsia-950/40 text-fuchsia-100"
                          : "border-amber-400/85 bg-amber-950/45 text-amber-100"
                      : entry.isDetail
                        ? "border-dashed border-slate-700/80 bg-slate-900/45 text-slate-300"
                        : entry.side === "ATTACKER"
                          ? "border-sky-500/35 bg-sky-950/25 text-slate-100"
                          : "border-rose-500/35 bg-rose-950/25 text-slate-100";

                    const cardNode = (
                      <div
                        data-trace-anchor={`entry-${entry.id}`}
                        className={`rounded-lg border px-2.5 py-1.5 text-[11.5px] leading-relaxed transition ${cardCls} ${
                          isFocused ? "ring-2 ring-amber-300" : ""
                        }`}
                      >
                        <div className="mb-0.5 flex flex-wrap items-center gap-1">
                          <span
                            className={`rounded border px-1.5 py-px text-[9.5px] font-black ${
                              CATEGORY_BADGE_CLS[entry.category]
                            }`}
                          >
                            {entry.category}
                          </span>
                          {entry.isHighlight && (
                            <span className="inline-flex items-center gap-0.5 rounded bg-amber-400/20 px-1 py-px text-[9.5px] font-black text-amber-200">
                              {entry.phase === "REACTION" ? (
                                <Zap className="h-2.5 w-2.5" />
                              ) : (
                                <Sparkles className="h-2.5 w-2.5" />
                              )}
                              하이라이트
                            </span>
                          )}
                          {entry.isDetail && (
                            <span className="text-[9.5px] font-mono text-slate-400">세부 수치</span>
                          )}
                        </div>
                        <p className={entry.isDetail ? "font-mono text-[10.5px]" : "font-medium"}>
                          {entry.message}
                        </p>
                      </div>
                    );

                    if (entry.side === "SYSTEM") {
                      return <div key={entry.id}>{cardNode}</div>;
                    }

                    return (
                      <div key={entry.id} className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <div>{entry.side === "ATTACKER" ? cardNode : null}</div>
                        <div>{entry.side === "DEFENDER" ? cardNode : null}</div>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 우측 하단 [✓] 모두 접기 컨트롤 바 */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/45 px-3.5 py-2 text-xs">
        <span className="text-[11px] text-slate-400">
          표시 중 <strong className="text-amber-200">{visibleEntries.length}건</strong> (핵심 요약{" "}
          {coreCount}건 / 풀 트레이스 {traceEntries.length}건)
        </span>
        <label className="inline-flex cursor-pointer items-center gap-2 font-bold text-amber-200 select-none">
          <input
            type="checkbox"
            checked={collapseDetails}
            onChange={(e) => setCollapseDetails(e.target.checked)}
            className="h-4 w-4 accent-amber-400"
          />
          <span>모두 접기 (체크 해제 시 소수점 2자리 세부 수치 전부 전개)</span>
        </label>
      </div>
    </div>
  );
}
