"use client";

import React, { useMemo, useState } from "react";
import { BookMarked, CheckCircle2, Search, Swords } from "lucide-react";
import type { GeneralEntity, PlayerGeneralEntity } from "@/domain/entities/game-models";
import {
  filterOfficialFormationDecks,
  type OfficialFormationDeckSpec,
  type OfficialGuideSeasonTag,
} from "@/domain/services/cheonha-official-formations-catalog";
import { FORMATION_SPECS } from "@/domain/services/synergy-and-formation";
import { TROOP_LABELS } from "@/domain/value-objects/troop-type";

interface OfficialFormationCodexPanelProps {
  readonly allGenerals: ReadonlyArray<GeneralEntity>;
  readonly myGenerals: ReadonlyArray<PlayerGeneralEntity>;
  readonly onApplyDeck?: (deck: OfficialFormationDeckSpec) => void;
}

const SEASON_TABS: ReadonlyArray<{ readonly id: "ALL" | OfficialGuideSeasonTag; readonly label: string }> = [
  { id: "ALL", label: "전체 (15)" },
  { id: "S1", label: "S1" },
  { id: "S2", label: "S2" },
  { id: "W1", label: "W1 천하의 패업" },
  { id: "W2", label: "W2 남군의 봉화" },
  { id: "W3", label: "W3 한실의 융성" },
];

export function OfficialFormationCodexPanel({
  allGenerals,
  myGenerals,
  onApplyDeck,
}: OfficialFormationCodexPanelProps) {
  const [season, setSeason] = useState<"ALL" | OfficialGuideSeasonTag>("ALL");
  const [query, setQuery] = useState("");
  const [prioritizeOwned, setPrioritizeOwned] = useState(true);

  const ownedGeneralNames = useMemo(
    () => myGenerals.map((pg) => pg.general.name),
    [myGenerals]
  );

  const decks = useMemo(
    () =>
      filterOfficialFormationDecks({
        season,
        query,
        ownedGeneralNames,
        prioritizeOwned,
      }),
    [season, query, ownedGeneralNames, prioritizeOwned]
  );

  const allGeneralNameSet = useMemo(() => new Set(allGenerals.map((g) => g.name)), [allGenerals]);

  return (
    <div className="space-y-3 rounded-lg border border-amber-500/35 bg-[#101724]/95 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/20 pb-2">
        <div className="flex items-center gap-2">
          <BookMarked className="h-4 w-4 text-amber-400" />
          <div>
            <h4 className="text-xs font-extrabold tracking-wide text-amber-200">
              공식 가이드 시즌별 부대 조합 도감 (S1 · S2 · W1 · W2 · W3)
            </h4>
            <p className="text-[10px] text-slate-400">
              무장 이름·키워드 검색 및 보유 무장 매칭으로 정석 조합을 즉시 확인·적용합니다.
            </p>
          </div>
        </div>
        <label className="flex cursor-pointer items-center gap-1.5 text-[10px] font-semibold text-slate-300">
          <input
            type="checkbox"
            checked={prioritizeOwned}
            onChange={(e) => setPrioritizeOwned(e.target.checked)}
            className="accent-amber-400"
          />
          보유 무장 우선 정렬
        </label>
      </div>

      {/* 시즌 탭 + 검색 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1">
          {SEASON_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSeason(t.id)}
              className={`rounded border px-2 py-0.5 text-[10px] font-bold transition-colors ${
                season === t.id
                  ? "border-amber-400 bg-amber-950/60 text-amber-200"
                  : "border-slate-700 bg-[#0B111B] text-slate-400 hover:text-slate-200"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="relative min-w-[160px] flex-1 sm:max-w-[220px]">
          <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="무장·태그·전법 검색..."
            className="w-full rounded border border-slate-700 bg-[#0B111B] py-1 pl-7 pr-2 text-[11px] text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
          />
        </div>
      </div>

      {/* 조합 카드 리스트 */}
      <div className="grid max-h-[320px] grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
        {decks.map((deck) => {
          const canApply = Boolean(onApplyDeck) && deck.generals.some((n) => allGeneralNameSet.has(n));
          return (
            <div
              key={deck.id}
              className="flex flex-col justify-between rounded-md border border-slate-700/80 bg-[#0D1420]/90 p-2.5"
            >
              <div className="space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-1">
                      <span className="rounded border border-amber-500/40 bg-amber-950/50 px-1.5 py-0.5 text-[9px] font-bold text-amber-300">
                        {deck.seasonLabel}
                      </span>
                      <span className="text-xs font-bold text-slate-100">{deck.title}</span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1 text-[10px]">
                      {deck.generals.map((gName, idx) => (
                        <span
                          key={`${deck.id}-${gName}`}
                          className={`inline-flex items-center gap-0.5 rounded border px-1.5 py-0.5 font-semibold ${
                            deck.ownedFlags[idx]
                              ? "border-emerald-500/50 bg-emerald-950/45 text-emerald-200"
                              : "border-slate-700 bg-slate-900/70 text-slate-300"
                          }`}
                        >
                          {deck.ownedFlags[idx] && <CheckCircle2 className="h-2.5 w-2.5 text-emerald-400" />}
                          {gName}
                        </span>
                      ))}
                      <span className="ml-1 text-[9px] font-bold text-slate-400">
                        보유 {deck.ownedCount}/3
                      </span>
                    </div>
                  </div>
                  {canApply && (
                    <button
                      type="button"
                      onClick={() => onApplyDeck?.(deck)}
                      className="inline-flex shrink-0 items-center gap-1 rounded border border-amber-400/60 bg-amber-900/45 px-2 py-1 text-[10px] font-bold text-amber-200 hover:bg-amber-800/60"
                    >
                      <Swords className="h-3 w-3" />
                      덱 적용
                    </button>
                  )}
                </div>

                <p className="text-[10px] leading-snug text-slate-400">{deck.summary}</p>
              </div>

              <div className="mt-2 flex flex-wrap items-center justify-between gap-1 border-t border-slate-800/80 pt-1.5 text-[9.5px]">
                <span className="text-sky-300">
                  {TROOP_LABELS[deck.troopType]} · {FORMATION_SPECS[deck.formation].name}
                </span>
                <span className="text-amber-200/85">
                  추천전법: {deck.recommendedTactics.join(" / ")}
                </span>
              </div>
            </div>
          );
        })}
        {decks.length === 0 && (
          <div className="col-span-full py-6 text-center text-xs text-slate-500">
            검색 조건에 일치하는 공식 추천 조합이 없습니다.
          </div>
        )}
      </div>
    </div>
  );
}
