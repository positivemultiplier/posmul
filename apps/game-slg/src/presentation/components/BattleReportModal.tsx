"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CheckCheck, Clock, Flame, ScrollText, Search, Share2, Users, X } from "lucide-react";
import type {
  BattleReportEntity,
  CityEntity,
  GeneralEntity,
} from "@/domain/entities/game-models";
import {
  classifyBattleReportCategory,
  extractUniqueReportCoords,
  filterBattleReports,
  formatBattleReportTime,
  groupConsecutiveBattleReports,
  sortBattleReportsChronologically,
  STAR_THROTTLE_TOAST_MESSAGE,
  STAR_TOGGLE_THROTTLE_MS,
  type BattleReportCategoryFilter,
  type BattleReportScope,
  type ReportCoordFilter,
} from "@/domain/services/battle-report-inbox-policy";
import {
  computeBattleInboxMetrics,
  diagnoseBattleReport,
} from "@/domain/services/cheongyeol-qol-depth";
import { soundEngine } from "../assets/sound-engine";
import { BattleReportInboxList } from "./BattleReportInboxList";
import { BattleWarReportView } from "./BattleWarReportView";
import { CombatGlossaryDrawer } from "./CombatGlossaryDrawer";

interface BattleReportModalProps {
  readonly reports: ReadonlyArray<BattleReportEntity>;
  readonly allianceReports?: ReadonlyArray<BattleReportEntity>;
  readonly initialReportId?: string | null;
  readonly initialCoordFilter?: ReportCoordFilter | null;
  readonly generals?: ReadonlyArray<GeneralEntity>;
  readonly cities?: ReadonlyArray<CityEntity>;
  readonly onShareReportToAllianceChat?: (report: BattleReportEntity) => void;
  readonly onOpenSquadTraining?: () => void;
  readonly onJumpToCoord?: (q: number, r: number) => void;
  readonly onClose: () => void;
}

const STARRED_STORAGE_KEY = "posmul_slg_starred_reports_v1";
const READ_STORAGE_KEY = "posmul_slg_read_reports_v1";

function loadIdSet(key: string): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? new Set(parsed.filter((v) => typeof v === "string"))
      : new Set();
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
 * MOD-04: 《삼국지: 천하결전》 정통 [전황] 전보함 & 4탭 전투 분석 모달
 * - 2축 필터: [개인 | 동맹(확장 준비)] × [전체 | 개척 | 교전 | ★ 즐겨찾기] + 좌표 드롭다운
 * - 동일 좌표 연속 교전 아코디언 + 즐겨찾기 500ms 쓰로틀 + 하단 고정 4탭 뷰어
 */
export function BattleReportModal({
  reports,
  allianceReports = [],
  initialReportId = null,
  initialCoordFilter = null,
  generals = [],
  cities = [],
  onShareReportToAllianceChat,
  onOpenSquadTraining,
  onJumpToCoord,
  onClose,
}: BattleReportModalProps) {
  const sortedPersonalReports = useMemo(
    () => sortBattleReportsChronologically(reports),
    [reports]
  );
  const sortedAllianceReports = useMemo(
    () => sortBattleReportsChronologically(allianceReports),
    [allianceReports]
  );
  const resolvedInitialId =
    initialReportId && sortedPersonalReports.some((r) => r.id === initialReportId)
      ? initialReportId
      : (sortedPersonalReports[0]?.id ?? "");

  const [scope, setScope] = useState<BattleReportScope>("PERSONAL");
  const [category, setCategory] = useState<BattleReportCategoryFilter>("ALL");
  const [coordFilter, setCoordFilter] = useState<ReportCoordFilter | null>(
    initialCoordFilter
  );
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [selectedId, setSelectedId] = useState<string>(resolvedInitialId);
  const [starredIds, setStarredIds] = useState<Set<string>>(() =>
    loadIdSet(STARRED_STORAGE_KEY)
  );
  const [readIds, setReadIds] = useState<Set<string>>(() => {
    const saved = loadIdSet(READ_STORAGE_KEY);
    if (resolvedInitialId) saved.add(resolvedInitialId);
    return saved;
  });
  const [glossaryOpen, setGlossaryOpen] = useState(false);
  const [throttleToast, setThrottleToast] = useState<string | null>(null);

  const lastStarToggleAtRef = useRef<number>(0);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (initialCoordFilter) {
      setScope("PERSONAL");
      setCategory("ALL");
      setCoordFilter(initialCoordFilter);
    }
  }, [initialCoordFilter]);

  useEffect(() => {
    if (initialReportId && reports.some((r) => r.id === initialReportId)) {
      setScope("PERSONAL");
      setSelectedId(initialReportId);
      setCategory("ALL");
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

  const activeReports =
    scope === "ALLIANCE" ? sortedAllianceReports : sortedPersonalReports;
  const inboxMetrics = useMemo(
    () => computeBattleInboxMetrics(activeReports),
    [activeReports]
  );

  const categoryCounts = useMemo(() => {
    let pioneer = 0;
    let pvp = 0;
    let starred = 0;
    for (const rep of activeReports) {
      if (classifyBattleReportCategory(rep) === "PVP") pvp += 1;
      else pioneer += 1;
      if (starredIds.has(rep.id)) starred += 1;
    }
    return { all: activeReports.length, pioneer, pvp, starred };
  }, [activeReports, starredIds]);

  const coordOptions = useMemo(
    () => extractUniqueReportCoords(activeReports),
    [activeReports]
  );

  const filteredReports = useMemo(
    () =>
      filterBattleReports({
        reports: activeReports,
        category,
        coordFilter,
        searchQuery,
        starredIds,
      }),
    [activeReports, category, coordFilter, searchQuery, starredIds]
  );

  const chainGroups = useMemo(
    () => groupConsecutiveBattleReports(filteredReports),
    [filteredReports]
  );

  const selected =
    filteredReports.find((r) => r.id === selectedId) ??
    filteredReports[0] ??
    activeReports.find((r) => r.id === selectedId) ??
    activeReports[0] ??
    null;

  const unreadCount = useMemo(
    () => activeReports.filter((r) => !readIds.has(r.id)).length,
    [activeReports, readIds]
  );

  const toggleStar = (id: string) => {
    const now = Date.now();
    if (now - lastStarToggleAtRef.current < STAR_TOGGLE_THROTTLE_MS) {
      setThrottleToast(STAR_THROTTLE_TOAST_MESSAGE);
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      toastTimerRef.current = window.setTimeout(() => {
        setThrottleToast(null);
      }, 2200);
      return;
    }
    lastStarToggleAtRef.current = now;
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
    for (const r of activeReports) next.add(r.id);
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
      cities.find(
        (c) => c.centerQ === selected.targetQ && c.centerR === selected.targetR
      ) ?? null
    );
  }, [selected, cities]);

  const categoryChips: ReadonlyArray<{
    readonly id: BattleReportCategoryFilter;
    readonly label: string;
    readonly count: number;
  }> = [
    { id: "ALL", label: "전체", count: categoryCounts.all },
    { id: "PIONEER", label: "개척", count: categoryCounts.pioneer },
    { id: "PVP", label: "교전", count: categoryCounts.pvp },
    { id: "STARRED", label: "★ 즐겨찾기", count: categoryCounts.starred },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-2.5 backdrop-blur-sm">
      <div className="slg-frame slg-modal-shell relative flex flex-col overflow-hidden rounded-[3px] border border-[#BDA06E]/55">
        {/* 즐겨찾기 연타 쓰로틀 토스트 */}
        {throttleToast && (
          <div
            role="status"
            className="pointer-events-none fixed left-1/2 top-6 z-[80] -translate-x-1/2 rounded border border-amber-300/80 bg-[#1B1710]/95 px-4 py-2 text-xs font-black text-amber-200 shadow-2xl"
          >
            {throttleToast}
          </div>
        )}

        {/* 상단 전장 배너 헤더 + 2축 필터 ([개인/동맹] × [전체/개척/교전/즐겨찾기]) */}
        <div
          className="relative border-b border-[#BDA06E]/45 bg-cover bg-center"
          style={{ backgroundImage: "url('/assets/scenes/battle-report-bg.jpg')" }}
        >
          <div className="bg-gradient-to-r from-[#0C1119]/78 via-[#131A26]/48 to-[#1A1314]/72 px-4 py-3">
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
                    {activeReports.length > 0 && (
                      <span className="rounded border border-amber-400/40 bg-black/45 px-1.5 py-0.2 font-mono text-[10px] font-bold text-amber-200">
                        총 {activeReports.length}전 · 승률{" "}
                        {Math.round(
                          (inboxMetrics.wins / Math.max(1, activeReports.length)) * 100
                        )}
                        %
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* 1축: [개인 | 동맹] 스코프 스위처 */}
                <div className="inline-flex overflow-hidden rounded-[2px] border border-[#BDA06E]/55 bg-[#0F151E]/90 p-0.5 text-[10.5px] font-black">
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setScope("PERSONAL");
                      setCoordFilter(null);
                    }}
                    className={`rounded-[2px] px-2.5 py-0.5 transition ${
                      scope === "PERSONAL"
                        ? "bg-[#D9AE57] text-[#11161F]"
                        : "text-[#B8C7D9] hover:text-white"
                    }`}
                  >
                    개인 <span className="font-mono text-[9.5px] opacity-85">{reports.length}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setScope("ALLIANCE");
                      setCoordFilter(null);
                    }}
                    className={`inline-flex items-center gap-1 rounded-[2px] px-2.5 py-0.5 transition ${
                      scope === "ALLIANCE"
                        ? "bg-[#D9AE57] text-[#11161F]"
                        : "text-[#B8C7D9] hover:text-white"
                    }`}
                  >
                    <Users className="h-3 w-3" />
                    동맹{" "}
                    <span className="font-mono text-[9.5px] opacity-85">
                      {allianceReports.length}
                    </span>
                  </button>
                </div>

                {activeReports.length > 0 && (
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

            {activeReports.length > 0 && (
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[#BDA06E]/25 pt-2">
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="inline-flex items-center gap-1 rounded border border-amber-400/70 bg-amber-900/75 px-2 py-0.5 font-black text-[#FFF2C2]">
                    <Flame className="h-3.5 w-3.5 text-amber-300" />
                    {inboxMetrics.streakBannerLabel}
                  </span>
                  <span className="font-mono text-[#E2EBF5]">
                    누적 격파{" "}
                    <strong className="text-sky-200">
                      {inboxMetrics.totalKills.toLocaleString()}
                    </strong>{" "}
                    · 손실{" "}
                    <strong className="text-rose-200">
                      {inboxMetrics.totalLosses.toLocaleString()}
                    </strong>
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
                  {categoryChips.map((chip) => {
                    const active = category === chip.id;
                    return (
                      <button
                        key={chip.id}
                        type="button"
                        onClick={() => {
                          soundEngine.playClick();
                          setCategory(chip.id);
                        }}
                        className={`rounded-[2px] border px-2.5 py-0.5 text-[10.5px] font-black transition ${
                          active
                            ? "border-[#F5D68E] bg-[#D9AE57] text-[#11161F] shadow-sm"
                            : "border-[#546477]/80 bg-[#101620]/80 text-[#C3D1E0] hover:border-[#BDA06E]/70 hover:text-white"
                        }`}
                      >
                        {chip.label}{" "}
                        <span className="font-mono text-[9.5px] opacity-85">{chip.count}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
        <CombatGlossaryDrawer open={glossaryOpen} onClose={() => setGlossaryOpen(false)} />

        {activeReports.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 p-10 text-center text-sm text-[#9EB0C4]">
            {scope === "ALLIANCE" ? (
              <>
                <Users className="h-7 w-7 text-[#DFC186]/75" />
                <p className="font-bold text-[#E6EEF7]">동맹 전보함 (연맹원 전보 연동 준비됨)</p>
                <p className="max-w-md text-xs text-[#9EB0C4]">
                  아직 공유된 동맹 전보가 없습니다. 동맹 전보 공유 파이프라인이 열리면 연맹원들의
                  개척·교전 기록이 이곳에 실시간 집계됩니다.
                </p>
              </>
            ) : (
              <p>아직 전투 기록이 없습니다. 인접 타일을 선택해 첫 출진을 시작해 보세요.</p>
            )}
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-hidden p-3.5 lg:grid-cols-12">
              <BattleReportInboxList
                chainGroups={chainGroups}
                coordOptions={coordOptions}
                coordFilter={coordFilter}
                selectedId={selected?.id ?? null}
                starredIds={starredIds}
                readIds={readIds}
                onChangeCoordFilter={setCoordFilter}
                onSelectReport={(id) => {
                  setSelectedId(id);
                  markRead(id);
                }}
                onToggleStar={toggleStar}
              />

              {selected && (() => {
                const totalCasualties = Math.max(
                  1,
                  selected.attackerLosses + selected.defenderLosses
                );
                const dealSharePct = Math.round(
                  (selected.defenderLosses / totalCasualties) * 100
                );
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
                    {/* 1초 판독 아군 vs 적군 교환비 비교 스트립 + 전투 시각 */}
                    <div className="rounded-[2px] border border-[#BDA06E]/55 bg-[#141C27] px-3 py-2 text-[12px]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-black text-sky-200">
                          ⚔️ 아군 격파(적 손실) {selected.defenderLosses.toLocaleString()}명
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="inline-flex items-center gap-1 rounded border border-[#4A5B6E]/80 bg-[#0F151E] px-2 py-0.5 font-mono text-[10.5px] font-bold text-[#C7D4E2]">
                            <Clock className="h-3 w-3 text-[#DFC186]" />
                            {formatBattleReportTime(selected.createdAt)}
                          </span>
                          <span className="rounded border border-amber-400/55 bg-amber-950/60 px-2 py-0.5 font-mono text-[11px] font-black text-amber-100">
                            교환비 {exchangeRatio}:1 · 처치 비중 {dealSharePct}%
                          </span>
                        </div>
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
                          style={{
                            width: `${Math.max(4, 100 - Math.max(4, Math.min(96, dealSharePct)))}%`,
                          }}
                        />
                      </div>
                    </div>

                    {/* 전보 자동 진단 + 채팅 공유 버튼 */}
                    <div
                      className={`flex flex-wrap items-center justify-between gap-2 rounded-[2px] border px-3 py-2 text-[11px] ${diagBorder}`}
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-black text-[#FFF1C9]">🧠 전보 자동 진단</span>
                          <span
                            className={`rounded border px-1.5 py-0.5 text-[10px] font-black ${diagBadge}`}
                          >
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
                      <div className="flex shrink-0 items-center gap-1.5">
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
                            채팅 공유
                          </button>
                        )}
                        {onOpenSquadTraining && (
                          <button
                            type="button"
                            onClick={() => {
                              soundEngine.playClick();
                              onOpenSquadTraining();
                            }}
                            className="rounded border border-amber-300/65 bg-amber-900/75 px-2.5 py-1 text-[10.5px] font-black text-amber-100 transition hover:bg-amber-800/90"
                          >
                            ⚔️ {diagnosis.actionLabel}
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
                      isStarred={isSelectedStarred}
                      onToggleStar={() => toggleStar(selected.id)}
                      onJumpToCoord={
                        onJumpToCoord
                          ? (q, r) => {
                              onJumpToCoord(q, r);
                              onClose();
                            }
                          : undefined
                      }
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
