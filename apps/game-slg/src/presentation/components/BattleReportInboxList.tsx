"use client";

import { useState } from "react";
import { ChevronDown, ChevronRight, Clock, MapPin, Star } from "lucide-react";
import type { BattleReportEntity } from "@/domain/entities/game-models";
import {
  classifyBattleReportCategory,
  formatBattleReportTime,
  type BattleReportChainGroup,
  type ReportCoordFilter,
  type ReportCoordOption,
} from "@/domain/services/battle-report-inbox-policy";
import { soundEngine } from "../assets/sound-engine";

interface BattleReportInboxListProps {
  readonly chainGroups: ReadonlyArray<BattleReportChainGroup>;
  readonly coordOptions: ReadonlyArray<ReportCoordOption>;
  readonly coordFilter: ReportCoordFilter | null;
  readonly selectedId: string | null;
  readonly starredIds: ReadonlySet<string>;
  readonly readIds: ReadonlySet<string>;
  readonly onChangeCoordFilter: (next: ReportCoordFilter | null) => void;
  readonly onSelectReport: (reportId: string) => void;
  readonly onToggleStar: (reportId: string) => void;
}

function getOutcomeBadge(outcome: BattleReportEntity["outcome"]): {
  readonly label: string;
  readonly cls: string;
} {
  if (outcome === "VICTORY") {
    return {
      label: "승리",
      cls: "border-emerald-400/50 bg-emerald-950/60 text-emerald-300",
    };
  }
  if (outcome === "DRAW") {
    return {
      label: "무승부",
      cls: "border-amber-400/50 bg-amber-950/60 text-amber-300",
    };
  }
  return {
    label: "패배",
    cls: "border-rose-400/50 bg-rose-950/60 text-rose-300",
  };
}

/**
 * MOD-04: 좌측 전보함 리스트
 * - 좌표 드롭다운 필터 + 개척/교전 배지 + 연전(동일 좌표 연속 교전) 아코디언(제2경기/제1경기)
 */
export function BattleReportInboxList({
  chainGroups,
  coordOptions,
  coordFilter,
  selectedId,
  starredIds,
  readIds,
  onChangeCoordFilter,
  onSelectReport,
  onToggleStar,
}: BattleReportInboxListProps) {
  const [expandedGroups, setExpandedGroups] = useState<ReadonlySet<string>>(() => new Set());

  const toggleGroupExpand = (groupId: string) => {
    soundEngine.playClick();
    setExpandedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(groupId)) next.delete(groupId);
      else next.add(groupId);
      return next;
    });
  };

  const selectedCoordKey = coordFilter ? `${coordFilter.q},${coordFilter.r}` : "";

  return (
    <div className="flex max-h-56 flex-col gap-1.5 overflow-hidden lg:col-span-3 lg:max-h-[70vh]">
      {/* 좌표별 필터 드롭다운 */}
      {coordOptions.length > 0 && (
        <div className="flex items-center gap-1.5 rounded-[2px] border border-[#435263]/75 bg-[#111720] px-2 py-1">
          <MapPin className="h-3.5 w-3.5 shrink-0 text-[#DFC186]" />
          <select
            aria-label="좌표 필터"
            value={selectedCoordKey}
            onChange={(e) => {
              soundEngine.playClick();
              const val = e.target.value;
              if (!val) {
                onChangeCoordFilter(null);
                return;
              }
              const matched = coordOptions.find((o) => o.key === val);
              if (matched) onChangeCoordFilter({ q: matched.q, r: matched.r });
            }}
            className="w-full bg-transparent text-[11px] font-bold text-[#E6EEF7] focus:outline-none"
          >
            <option value="" className="bg-[#151C24] text-[#E6EEF7]">
              전체 좌표 ({coordOptions.length}곳)
            </option>
            {coordOptions.map((opt) => (
              <option
                key={opt.key}
                value={opt.key}
                className="bg-[#151C24] text-[#E6EEF7]"
              >
                ({opt.q}, {opt.r}) · {opt.count}건
              </option>
            ))}
          </select>
        </div>
      )}

      {/* 전보 카드 & 연전 아코디언 목록 */}
      <div className="flex-1 space-y-1.5 overflow-y-auto pr-1">
        {chainGroups.length === 0 ? (
          <div className="rounded border border-slate-700/70 bg-[#151C24] p-4 text-center text-[11px] text-slate-400">
            선택한 필터 조건에 해당하는 전보가 없습니다.
          </div>
        ) : (
          chainGroups.map((group) => {
            const rep = group.primary;
            const isActive = selectedId === rep.id;
            const isStarred = starredIds.has(rep.id);
            const isUnread = !readIds.has(rep.id);
            const ratio = (rep.defenderLosses / Math.max(1, rep.attackerLosses)).toFixed(1);
            const badge = getOutcomeBadge(rep.outcome);
            const category = classifyBattleReportCategory(rep);
            const hasSelectedChild =
              group.isChain && group.reports.some((child) => child.id === selectedId);
            const isExpanded = expandedGroups.has(group.groupId) || hasSelectedChild;

            return (
              <div key={group.groupId} className="space-y-1">
                <div
                  className={`relative rounded-[2px] border p-2 transition ${
                    isActive
                      ? "border-[#E8CFA0] bg-[#26313E]"
                      : "border-[#435263]/65 bg-[#151C24] hover:border-[#BDA06E]/70"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      onSelectReport(rep.id);
                    }}
                    className="w-full text-left"
                  >
                    <div className="flex items-center justify-between gap-1 pr-6 text-xs">
                      <div className="flex flex-wrap items-center gap-1">
                        {isUnread && (
                          <span
                            className="h-1.5 w-1.5 rounded-full bg-amber-400"
                            title="읽지 않은 전보"
                          />
                        )}
                        <span className={`rounded-[2px] border px-1.5 py-0.5 text-[10px] font-black ${badge.cls}`}>
                          {badge.label}
                        </span>
                        <span
                          className={`rounded-[2px] border px-1 py-0.5 text-[9px] font-black ${
                            category === "PVP"
                              ? "border-rose-400/50 bg-rose-950/60 text-rose-200"
                              : "border-sky-400/45 bg-sky-950/60 text-sky-200"
                          }`}
                        >
                          {category === "PVP" ? "교전" : "개척"}
                        </span>
                        <span className="rounded bg-black/35 px-1 py-0.5 font-mono text-[9.5px] font-bold text-amber-200">
                          {ratio}:1
                        </span>
                      </div>
                      <span className="font-mono text-[10px] text-[#B8C7D9]">
                        ({rep.targetQ},{rep.targetR})
                      </span>
                    </div>
                    <p className="mt-1.5 line-clamp-2 text-[11.5px] font-medium leading-snug text-[#F3F6FA]">
                      {rep.summary}
                    </p>
                    <div className="mt-1.5 flex items-center justify-between font-mono text-[10px] text-[#B8C7D9]">
                      <span className="text-sky-200">격파 {rep.defenderLosses.toLocaleString()}</span>
                      <span className="text-rose-200">손실 -{rep.attackerLosses.toLocaleString()}</span>
                    </div>
                    <div className="mt-1 flex items-center gap-1 font-mono text-[9.5px] text-[#8EA2B8]">
                      <Clock className="h-2.5 w-2.5 shrink-0 text-[#BDA06E]/80" />
                      <span>{formatBattleReportTime(rep.createdAt)}</span>
                    </div>
                  </button>

                  <button
                    type="button"
                    aria-label={isStarred ? "즐겨찾기 해제" : "즐겨찾기 추가"}
                    onClick={() => onToggleStar(rep.id)}
                    className={`absolute right-1.5 top-2 rounded p-0.5 transition ${
                      isStarred ? "text-amber-300" : "text-slate-500 hover:text-amber-200"
                    }`}
                  >
                    <Star className={`h-3.5 w-3.5 ${isStarred ? "fill-amber-300" : ""}`} />
                  </button>

                  {group.isChain && (
                    <button
                      type="button"
                      onClick={() => toggleGroupExpand(group.groupId)}
                      className="mt-1.5 flex w-full items-center justify-between rounded-[2px] border border-amber-400/45 bg-amber-950/40 px-2 py-0.5 text-[10px] font-black text-amber-200 transition hover:bg-amber-950/70"
                    >
                      <span>연속 교전 {group.reports.length}경기</span>
                      {isExpanded ? (
                        <ChevronDown className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5" />
                      )}
                    </button>
                  )}
                </div>

                {/* 연전 아코디언 하위 경기 (제N경기 ~ 제1경기) */}
                {group.isChain && isExpanded && (
                  <div className="ml-2.5 space-y-1 border-l-2 border-amber-400/40 pl-2">
                    {group.reports.map((child, idx) => {
                      const matchNo = group.reports.length - idx;
                      const childActive = selectedId === child.id;
                      const childStarred = starredIds.has(child.id);
                      const childBadge = getOutcomeBadge(child.outcome);
                      return (
                        <div
                          key={child.id}
                          className={`relative rounded-[2px] border px-2 py-1.5 transition ${
                            childActive
                              ? "border-[#E8CFA0] bg-[#24303F]"
                              : "border-[#3B4A5B]/70 bg-[#121821] hover:border-[#BDA06E]/60"
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              soundEngine.playClick();
                              onSelectReport(child.id);
                            }}
                            className="w-full pr-5 text-left"
                          >
                            <div className="flex items-center justify-between text-[10.5px]">
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono font-black text-amber-200">
                                  제{matchNo}경기
                                </span>
                                <span
                                  className={`rounded-[2px] border px-1 py-0.2 text-[9px] font-black ${childBadge.cls}`}
                                >
                                  {childBadge.label}
                                </span>
                              </div>
                              <span className="font-mono text-[9.5px] text-[#9EB0C4]">
                                +{child.defenderLosses.toLocaleString()} / -{child.attackerLosses.toLocaleString()}
                              </span>
                            </div>
                            <div className="mt-0.5 flex items-center gap-1 font-mono text-[9px] text-[#8EA2B8]">
                              <Clock className="h-2.5 w-2.5 shrink-0 text-[#BDA06E]/75" />
                              <span>{formatBattleReportTime(child.createdAt)}</span>
                            </div>
                          </button>
                          <button
                            type="button"
                            aria-label={childStarred ? "즐겨찾기 해제" : "즐겨찾기 추가"}
                            onClick={() => onToggleStar(child.id)}
                            className={`absolute right-1.5 top-1.5 rounded p-0.5 transition ${
                              childStarred ? "text-amber-300" : "text-slate-500 hover:text-amber-200"
                            }`}
                          >
                            <Star className={`h-3 w-3 ${childStarred ? "fill-amber-300" : ""}`} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
