"use client";

import { useEffect, useMemo, useState } from "react";
import { CheckCheck, Flame, MapPin, ScrollText, Search, Share2, Star, X } from "lucide-react";
import type {
  BattleReportEntity,
  CityEntity,
  GeneralEntity,
} from "@/domain/entities/game-models";
import {
  computeBattleInboxMetrics,
  diagnoseBattleReport,
} from "@/domain/services/cheongyeol-qol-depth";
import { soundEngine } from "../assets/sound-engine";
import { BattleWarReportView } from "./BattleWarReportView";
import { CombatGlossaryDrawer } from "./CombatGlossaryDrawer";

interface BattleReportModalProps {
  readonly reports: ReadonlyArray<BattleReportEntity>;
  readonly initialReportId?: string | null;
  readonly generals?: ReadonlyArray<GeneralEntity>;
  readonly cities?: ReadonlyArray<CityEntity>;
  readonly onShareReportToAllianceChat?: (report: BattleReportEntity) => void;
  readonly onOpenSquadTraining?: () => void;
  readonly onJumpToCoord?: (q: number, r: number) => void;
  readonly onClose: () => void;
}

type ReportFilterTab = "ALL" | "VICTORY" | "NON_WIN" | "STARRED";

const STARRED_STORAGE_KEY = "posmul_slg_starred_reports_v1";
const READ_STORAGE_KEY = "posmul_slg_read_reports_v1";

function loadIdSet(key: string): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.filter((v) => typeof v === "string")) : new Set();
  } catch {
    return new Set();
  }
}

function saveIdSet(key: string, set: Set<string>): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(Array.from(set).slice(-200)));
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Sprint 51: 《삼국지: 천하결전》 정통 전보함 & 4탭 전황 모달
 * - 연승(연참)·승률·총 격파 요약 배너 + [일괄 읽음(一键阅读)]
 * - 4종 전보 필터 탭 ([전체] / [승리] / [패배·무] / [★ 즐겨찾기])
 * - 좌측 전보 카드별 교환비·미열람 점·★ 즐겨찾기 토글 + 우측 4탭 전황 뷰어
 */
export function BattleReportModal({
  reports,
  initialReportId = null,
  generals = [],
  cities = [],
  onShareReportToAllianceChat,
  onOpenSquadTraining,
  onJumpToCoord,
  onClose,
}: BattleReportModalProps) {
  const resolvedInitialId =
    initialReportId && reports.some((r) => r.id === initialReportId)
      ? initialReportId
      : (reports[0]?.id ?? "");
  const [selectedId, setSelectedId] = useState<string>(resolvedInitialId);
  const [filterTab, setFilterTab] = useState<ReportFilterTab>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [starredIds, setStarredIds] = useState<Set<string>>(() => loadIdSet(STARRED_STORAGE_KEY));
  const [readIds, setReadIds] = useState<Set<string>>(() => {
    const saved = loadIdSet(READ_STORAGE_KEY);
    if (resolvedInitialId) saved.add(resolvedInitialId);
    return saved;
  });
  const [glossaryOpen, setGlossaryOpen] = useState(false);

  useEffect(() => {
    if (initialReportId && reports.some((r) => r.id === initialReportId)) {
      setSelectedId(initialReportId);
      setFilterTab("ALL");
      setSearchQuery("");
      setReadIds((prev) => {
        if (prev.has(initialReportId)) return prev;
        const next = new Set(prev);
        next.add(initialReportId);
        saveIdSet(READ_STORAGE_KEY, next);
        return next;
      });
    }
  }, [initialReportId, reports]);

  const inboxMetrics = useMemo(() => computeBattleInboxMetrics(reports), [reports]);

  const filteredReports = useMemo(() => {
    let list = reports;
    if (filterTab === "VICTORY") list = list.filter((r) => r.outcome === "VICTORY");
    else if (filterTab === "NON_WIN") list = list.filter((r) => r.outcome !== "VICTORY");
    else if (filterTab === "STARRED") list = list.filter((r) => starredIds.has(r.id));
    const q = searchQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter((r) => {
      const coord = `${r.targetQ},${r.targetR}`;
      return (
        r.summary.toLowerCase().includes(q) ||
        coord.includes(q)
      );
    });
  }, [reports, filterTab, starredIds, searchQuery]);

  const selected =
    filteredReports.find((r) => r.id === selectedId) ??
    filteredReports[0] ??
    reports.find((r) => r.id === selectedId) ??
    reports[0] ??
    null;

  const unreadCount = useMemo(
    () => reports.filter((r) => !readIds.has(r.id)).length,
    [reports, readIds]
  );

  const toggleStar = (id: string) => {
    soundEngine.playClick();
    setStarredIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      saveIdSet(STARRED_STORAGE_KEY, next);
      return next;
    });
  };

  const markRead = (id: string) => {
    setReadIds((prev) => {
      if (prev.has(id)) return prev;
      const next = new Set(prev);
      next.add(id);
      saveIdSet(READ_STORAGE_KEY, next);
      return next;
    });
  };

  const markAllRead = () => {
    soundEngine.playClick();
    const next = new Set(readIds);
    for (const r of reports) next.add(r.id);
    saveIdSet(READ_STORAGE_KEY, next);
    setReadIds(next);
  };

  const relatedCity = useMemo(() => {
    if (!selected) return null;
    if (selected.cityId) {
      const byId = cities.find((c) => c.id === selected.cityId);
      if (byId) return byId;
    }
    return (
      cities.find((c) => c.centerQ === selected.targetQ && c.centerR === selected.targetR) ?? null
    );
  }, [selected, cities]);

  const filterChips: ReadonlyArray<{
    readonly id: ReportFilterTab;
    readonly label: string;
    readonly count: number;
  }> = [
    { id: "ALL", label: "전체", count: reports.length },
    { id: "VICTORY", label: "승리", count: inboxMetrics.wins },
    { id: "NON_WIN", label: "패배·무", count: inboxMetrics.lossesOrDraws },
    { id: "STARRED", label: "★ 즐겨찾기", count: reports.filter((r) => starredIds.has(r.id)).length },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-2.5 backdrop-blur-sm">
      <div className="slg-frame slg-modal-shell flex flex-col overflow-hidden rounded-[3px] border border-[#BDA06E]/55">
        {/* 상단 전장 수묵·황금 배너 헤더 + 연승/전적 요약 + 4종 필터 바 */}
        <div
          className="relative border-b border-[#BDA06E]/45 bg-cover bg-center"
          style={{ backgroundImage: "url('/assets/scenes/battle-report-bg.jpg')" }}
        >
          <div className="bg-gradient-to-r from-[#0C1119]/76 via-[#131A26]/42 to-[#1A1314]/68 px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded border border-[#DFC186]/55 bg-[#1B1612]/80 text-[#F2D492]">
                  <ScrollText className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="text-sm font-black tracking-wide text-[#FFF4DC] drop-shadow">
                    전황 · 정통 4탭 전투 분석
                  </h2>
                  <div className="flex flex-wrap items-center gap-2 text-[10.5px] text-[#D7C7A8]">
                    <span>전투 결과 · 통계 · 정보 · 도표</span>
                    {reports.length > 0 && (
                      <span className="rounded border border-amber-400/40 bg-black/45 px-1.5 py-0.2 font-mono text-[10px] font-bold text-amber-200">
                        총 {reports.length}전 · 승률 {Math.round((inboxMetrics.wins / Math.max(1, reports.length)) * 100)}%
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {reports.length > 0 && (
                  <button
                    type="button"
                    onClick={markAllRead}
                    disabled={unreadCount === 0}
                    className="inline-flex items-center gap-1 rounded border border-emerald-400/50 bg-emerald-950/75 px-2 py-1 text-[10.5px] font-bold text-emerald-200 transition hover:bg-emerald-900/85 disabled:opacity-45"
                  >
                    <CheckCheck className="h-3.5 w-3.5" />
                    일괄 읽음{unreadCount > 0 ? ` (${unreadCount})` : ""}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setGlossaryOpen(true);
                  }}
                  className="rounded border border-amber-400/60 bg-amber-950/75 px-2.5 py-1 text-[11px] font-black text-amber-200 transition hover:bg-amber-900/90"
                >
                  📖 전투 사전
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="닫기"
                  className="rounded border border-[#BDA06E]/35 bg-black/45 p-1 text-[#E5CFA0] hover:bg-[#2B3746] hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {reports.length > 0 && (
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[#BDA06E]/25 pt-2">
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="inline-flex items-center gap-1 rounded border border-amber-400/70 bg-amber-900/75 px-2 py-0.5 font-black text-[#FFF2C2]">
                    <Flame className="h-3.5 w-3.5 text-amber-300" />
                    {inboxMetrics.streakBannerLabel}
                  </span>
                  <span className="font-mono text-[#E2EBF5]">
                    누적 격파 <strong className="text-sky-200">{inboxMetrics.totalKills.toLocaleString()}</strong> · 손실{" "}
                    <strong className="text-rose-200">{inboxMetrics.totalLosses.toLocaleString()}</strong>
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-[#9EB0C4]" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="전보·좌표 검색"
                      aria-label="전보 검색"
                      className="w-28 rounded-[2px] border border-[#546477]/80 bg-[#0E141D]/85 py-0.5 pl-6 pr-2 text-[10.5px] text-[#F2F6FA] placeholder-[#8A9DB2] focus:border-[#E8CFA0] focus:outline-none sm:w-36"
                    />
                  </div>
                  {filterChips.map((chip) => {
                    const active = filterTab === chip.id;
                    return (
                      <button
                        key={chip.id}
                        type="button"
                        onClick={() => {
                          soundEngine.playClick();
                          setFilterTab(chip.id);
                        }}
                        className={`rounded-[2px] border px-2.5 py-0.5 text-[10.5px] font-black transition ${
                          active
                            ? "border-[#F5D68E] bg-[#D9AE57] text-[#11161F] shadow-sm"
                            : "border-[#546477]/80 bg-[#101620]/80 text-[#C3D1E0] hover:border-[#BDA06E]/70 hover:text-white"
                        }`}
                      >
                        {chip.label} <span className="font-mono text-[9.5px] opacity-85">{chip.count}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
        <CombatGlossaryDrawer open={glossaryOpen} onClose={() => setGlossaryOpen(false)} />

        {reports.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#9EB0C4]">
            아직 전투 기록이 없습니다. 인접 타일을 선택해 첫 출진을 시작해 보세요.
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">

            <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-hidden p-3.5 lg:grid-cols-12">
              {/* 좌측 전보 목록 */}
              <div className="max-h-44 space-y-1.5 overflow-y-auto pr-1 lg:col-span-3 lg:max-h-[70vh]">
                {filteredReports.length === 0 ? (
                  <div className="rounded border border-slate-700/70 bg-[#151C24] p-4 text-center text-[11px] text-slate-400">
                    선택한 필터 조건에 해당하는 전보가 없습니다.
                  </div>
                ) : (
                  filteredReports.map((rep) => {
                    const isActive = selected?.id === rep.id;
                    const isStarred = starredIds.has(rep.id);
                    const isUnread = !readIds.has(rep.id);
                    const ratio = (rep.defenderLosses / Math.max(1, rep.attackerLosses)).toFixed(1);
                    const badgeCls =
                      rep.outcome === "VICTORY"
                        ? "border-emerald-400/50 bg-emerald-950/60 text-emerald-300"
                        : rep.outcome === "DRAW"
                          ? "border-amber-400/50 bg-amber-950/60 text-amber-300"
                          : "border-rose-400/50 bg-rose-950/60 text-rose-300";
                    const outcomeText =
                      rep.outcome === "VICTORY" ? "승리" : rep.outcome === "DRAW" ? "무승부" : "패배";

                    return (
                      <div
                        key={rep.id}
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
                            setSelectedId(rep.id);
                            markRead(rep.id);
                          }}
                          className="w-full text-left"
                        >
                          <div className="flex items-center justify-between gap-1 pr-6 text-xs">
                            <div className="flex items-center gap-1">
                              {isUnread && (
                                <span
                                  className="h-1.5 w-1.5 rounded-full bg-amber-400"
                                  title="읽지 않은 전보"
                                />
                              )}
                              <span className={`rounded-[2px] border px-1.5 py-0.5 text-[10.5px] font-black ${badgeCls}`}>
                                {outcomeText}
                              </span>
                              <span className="rounded bg-black/35 px-1 py-0.5 font-mono text-[9.5px] font-bold text-amber-200">
                                {ratio}:1
                              </span>
                            </div>
                            <span className="font-mono text-[10.5px] text-[#B8C7D9]">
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
                        </button>
                        <button
                          type="button"
                          aria-label={isStarred ? "즐겨찾기 해제" : "즐겨찾기 추가"}
                          onClick={() => toggleStar(rep.id)}
                          className={`absolute right-1.5 top-2 rounded p-0.5 transition ${
                            isStarred ? "text-amber-300" : "text-slate-500 hover:text-amber-200"
                          }`}
                        >
                          <Star className={`h-3.5 w-3.5 ${isStarred ? "fill-amber-300" : ""}`} />
                        </button>
                      </div>
                    );
                  })
                )}
              </div>

              {/* 우측 정통 4탭 전황 뷰어 + 한눈 피해 비교 바 + 자동 진단 + 즐겨찾기/공유 */}
              {selected && (() => {
                const totalCasualties = Math.max(1, selected.attackerLosses + selected.defenderLosses);
                const dealSharePct = Math.round((selected.defenderLosses / totalCasualties) * 100);
                const exchangeRatio = (
                  selected.defenderLosses / Math.max(1, selected.attackerLosses)
                ).toFixed(2);
                const isSelectedStarred = starredIds.has(selected.id);
                const diagnosis = diagnoseBattleReport({
                  outcome: selected.outcome,
                  attackerLosses: selected.attackerLosses,
                  defenderLosses: selected.defenderLosses,
                  summary: selected.summary,
                });
                const diagBorder =
                  diagnosis.tone === "emerald"
                    ? "border-emerald-400/45 bg-emerald-950/30"
                    : diagnosis.tone === "sky"
                      ? "border-sky-400/45 bg-sky-950/30"
                      : diagnosis.tone === "amber"
                        ? "border-amber-400/45 bg-amber-950/30"
                        : "border-rose-400/50 bg-rose-950/35";
                const diagBadge =
                  diagnosis.tone === "emerald"
                    ? "bg-emerald-500/25 text-emerald-200 border-emerald-400/50"
                    : diagnosis.tone === "sky"
                      ? "bg-sky-500/25 text-sky-200 border-sky-400/50"
                      : diagnosis.tone === "amber"
                        ? "bg-amber-500/25 text-amber-200 border-amber-400/50"
                        : "bg-rose-500/25 text-rose-200 border-rose-400/50";

                return (
                  <div className="min-h-0 space-y-2 overflow-y-auto pr-1 lg:col-span-9 lg:max-h-[70vh]">
                    {/* 삼국지: 천하결전 스타일 1초 판독 아군 vs 적군 교환비 비교 스트립 */}
                    <div className="rounded-[2px] border border-[#BDA06E]/55 bg-[#141C27] px-3 py-2.5 text-[12px]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-black text-sky-200">
                          ⚔️ 아군 격파(적 손실) {selected.defenderLosses.toLocaleString()}명
                        </span>
                        <span className="rounded border border-amber-400/55 bg-amber-950/60 px-2 py-0.5 font-mono text-[11px] font-black text-amber-100">
                          교환비 {exchangeRatio}:1 · 처치 비중 {dealSharePct}%
                        </span>
                        <span className="font-black text-rose-200">
                          아군 손실 {selected.attackerLosses.toLocaleString()}명 🛡️
                        </span>
                      </div>
                      <div className="mt-1.5 flex h-2 w-full overflow-hidden rounded-full bg-slate-800">
                        <div
                          className="h-full bg-gradient-to-r from-sky-500 to-emerald-400 transition-all"
                          style={{ width: `${Math.max(4, Math.min(96, dealSharePct))}%` }}
                        />
                        <div
                          className="h-full bg-gradient-to-r from-rose-600 to-rose-400 transition-all"
                          style={{ width: `${Math.max(4, 100 - Math.max(4, Math.min(96, dealSharePct)))}%` }}
                        />
                      </div>
                    </div>

                    {/* 전보 자동 진단 & 편성 최적화 제안 */}
                    <div className={`flex flex-wrap items-center justify-between gap-2 rounded-[2px] border px-3 py-2 text-[11px] ${diagBorder}`}>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-black text-[#FFF1C9]">🧠 전보 자동 진단</span>
                          <span className={`rounded border px-1.5 py-0.5 text-[10px] font-black ${diagBadge}`}>
                            {diagnosis.grade}
                          </span>
                          <span className="text-[10.5px] font-bold text-[#DCE6F2]">
                            원인: {diagnosis.causeLabel}
                          </span>
                        </div>
                        <p className="text-[10.5px] leading-snug text-[#CBD7E6]">
                          💡 {diagnosis.recommendation}
                        </p>
                      </div>
                      {onOpenSquadTraining && (
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playClick();
                            onOpenSquadTraining();
                          }}
                          className="shrink-0 rounded border border-amber-300/65 bg-amber-900/75 px-2.5 py-1 text-[10.5px] font-black text-amber-100 transition hover:bg-amber-800/90"
                        >
                          ⚔️ {diagnosis.actionLabel}
                        </button>
                      )}
                    </div>

                    {/* 즐겨찾기 + 좌표 이동 + 채팅 전보 공유 액션 바 */}
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-sky-400/45 bg-sky-950/35 px-3 py-1.5 text-[11px]">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sky-200">
                          좌표 ({selected.targetQ}, {selected.targetR}) 전보
                        </span>
                        {onJumpToCoord && (
                          <button
                            type="button"
                            onClick={() => {
                              soundEngine.playClick();
                              onJumpToCoord(selected.targetQ, selected.targetR);
                              onClose();
                            }}
                            className="inline-flex items-center gap-1 rounded border border-emerald-400/60 bg-emerald-950/75 px-2 py-0.5 text-[10px] font-black text-emerald-200 transition hover:bg-emerald-900"
                          >
                            <MapPin className="h-3 w-3" />
                            위치 보기
                          </button>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => toggleStar(selected.id)}
                          className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[10.5px] font-black transition ${
                            isSelectedStarred
                              ? "border-amber-300 bg-amber-900/75 text-amber-100"
                              : "border-slate-500/70 bg-slate-900/70 text-slate-200 hover:border-amber-300/60"
                          }`}
                        >
                          <Star className={`h-3 w-3 ${isSelectedStarred ? "fill-amber-300 text-amber-300" : ""}`} />
                          {isSelectedStarred ? "즐겨찾기됨" : "즐겨찾기"}
                        </button>
                        {onShareReportToAllianceChat && (
                          <button
                            type="button"
                            onClick={() => {
                              soundEngine.playClick();
                              onShareReportToAllianceChat(selected);
                            }}
                            className="flex items-center gap-1 rounded border border-sky-300/70 bg-sky-800/80 px-2.5 py-1 text-[10.5px] font-black text-white hover:bg-sky-700"
                          >
                            <Share2 className="h-3 w-3" />
                            📢 채팅에 전보 공유
                          </button>
                        )}
                      </div>
                    </div>

                    <BattleWarReportView
                      key={selected.id}
                      report={selected}
                      generals={generals}
                      cityBountyTitle={relatedCity?.bounty?.bountyTitle ?? null}
                      defaultTab="RESULT"
                    />
                  </div>
                );
              })()}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
