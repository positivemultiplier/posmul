"use client";

import { useMemo, useState } from "react";
import { ScrollText, Share2, X } from "lucide-react";
import type {
  BattleReportEntity,
  CityEntity,
  GeneralEntity,
} from "@/domain/entities/game-models";
import { diagnoseBattleReport } from "@/domain/services/cheongyeol-qol-depth";
import { soundEngine } from "../assets/sound-engine";
import { BattleWarReportView } from "./BattleWarReportView";
import { CombatGlossaryDrawer } from "./CombatGlossaryDrawer";

interface BattleReportModalProps {
  readonly reports: ReadonlyArray<BattleReportEntity>;
  readonly generals?: ReadonlyArray<GeneralEntity>;
  readonly cities?: ReadonlyArray<CityEntity>;
  readonly onShareReportToAllianceChat?: (report: BattleReportEntity) => void;
  readonly onOpenSquadTraining?: () => void;
  readonly onClose: () => void;
}

/**
 * 정통 AAA 삼국지 SLG [전황] 모달
 * - 좌측 전보 리스트 + 우측 4탭 전황 뷰어([전투 결과] · [통계] · [정보] · [도표] · [다시 보기])
 */
export function BattleReportModal({
  reports,
  generals = [],
  cities = [],
  onShareReportToAllianceChat,
  onOpenSquadTraining,
  onClose,
}: BattleReportModalProps) {
  const [selectedId, setSelectedId] = useState<string>(reports[0]?.id ?? "");
  const [glossaryOpen, setGlossaryOpen] = useState(false);
  const selected = reports.find((r) => r.id === selectedId) ?? reports[0] ?? null;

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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-2.5 backdrop-blur-sm">
      <div className="slg-frame slg-modal-shell flex flex-col overflow-hidden rounded-[3px] border border-[#BDA06E]/55">
        {/* 상단 헤더 */}
        <div className="flex items-center justify-between border-b border-[#BDA06E]/35 bg-[#18202A]/95 px-4 py-2.5">
          <div className="flex items-center gap-2">
            <ScrollText className="h-4 w-4 text-[#DFC186]" />
            <h2 className="text-sm font-bold tracking-wide text-[#EFE7D6]">
              전황 · 정통 4탭 전투 분석 (전투 결과 · 통계 · 정보 · 도표)
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setGlossaryOpen(true);
              }}
              className="rounded border border-amber-400/60 bg-amber-950/65 px-2.5 py-1 text-[11px] font-black text-amber-200 transition hover:bg-amber-900/80"
            >
              📖 전투 사전
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded p-1 text-[#C4A874] hover:bg-[#2B3746] hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
        <CombatGlossaryDrawer open={glossaryOpen} onClose={() => setGlossaryOpen(false)} />

        {reports.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#9EB0C4]">
            아직 전투 기록이 없습니다. 인접 타일을 선택해 첫 출진을 시작해 보세요.
          </div>
        ) : (
          <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-hidden p-3.5 lg:grid-cols-12">
            {/* 좌측 전보 목록 */}
            <div className="max-h-44 space-y-1.5 overflow-y-auto pr-1 lg:col-span-3 lg:max-h-[76vh]">
              {reports.map((rep) => {
                const isActive = selected?.id === rep.id;
                const badgeCls =
                  rep.outcome === "VICTORY"
                    ? "border-emerald-400/50 bg-emerald-950/60 text-emerald-300"
                    : rep.outcome === "DRAW"
                      ? "border-amber-400/50 bg-amber-950/60 text-amber-300"
                      : "border-rose-400/50 bg-rose-950/60 text-rose-300";
                const outcomeText =
                  rep.outcome === "VICTORY" ? "승리" : rep.outcome === "DRAW" ? "무승부" : "패배";

                return (
                  <button
                    key={rep.id}
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setSelectedId(rep.id);
                    }}
                    className={`w-full rounded-[2px] border p-2 text-left transition ${
                      isActive
                        ? "border-[#E8CFA0] bg-[#26313E]"
                        : "border-[#435263]/65 bg-[#151C24] hover:border-[#BDA06E]/70"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 text-xs">
                      <span className={`rounded-[2px] border px-1.5 py-0.5 text-[11px] font-bold ${badgeCls}`}>
                        {outcomeText}
                      </span>
                      <span className="font-mono text-[11px] text-[#B8C7D9]">
                        ({rep.targetQ}, {rep.targetR})
                      </span>
                    </div>
                    <p className="mt-1.5 line-clamp-2 text-[12px] font-medium leading-snug text-[#F3F6FA]">
                      {rep.summary}
                    </p>
                    <div className="mt-1.5 flex items-center justify-between font-mono text-[10.5px] text-[#B8C7D9]">
                      <span>아군 -{rep.attackerLosses.toLocaleString()}</span>
                      <span>적군 -{rep.defenderLosses.toLocaleString()}</span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* 우측 정통 4탭 전황 뷰어 + 한눈 피해 비교 바 + #15 동맹 채팅 좌표 링크 공유 버튼 */}
            {selected && (() => {
              const totalCasualties = Math.max(1, selected.attackerLosses + selected.defenderLosses);
              // 적에게 입힌 피해(아군 처치량) 비중
              const dealSharePct = Math.round((selected.defenderLosses / totalCasualties) * 100);
              const exchangeRatio = (
                selected.defenderLosses / Math.max(1, selected.attackerLosses)
              ).toFixed(2);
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
                <div className="min-h-0 space-y-2 overflow-y-auto pr-1 lg:col-span-9 lg:max-h-[76vh]">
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

                  {/* Sprint 33: 전보 자동 진단 & 편성 최적화 제안 (战报自动分析) */}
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

                  {onShareReportToAllianceChat && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-sky-400/45 bg-sky-950/35 px-3 py-1.5 text-[11px]">
                      <span className="font-mono text-sky-200">
                        좌표 ({selected.targetQ}, {selected.targetR}) 전보 — 채팅창에 클릭 가능한 좌표 링크로 공유
                      </span>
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
                    </div>
                  )}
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
        )}
      </div>
    </div>
  );
}
