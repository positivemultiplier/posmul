"use client";

import { useMemo, useState } from "react";
import { Sparkles, CheckCircle2 } from "lucide-react";
import type { PlayerGeneralEntity } from "@/domain/entities/game-models";
import {
  CAFE_RECOMMENDED_DECKS,
  matchCafeDecksForRoster,
  type CafeDeckCategory,
  type MatchedCafeDeck,
} from "@/domain/services/cheongyeol-cafe-decks";
import type { FormationType } from "@/domain/services/synergy-and-formation";
import { TROOP_LABELS, type TroopType } from "@/domain/value-objects/troop-type";
import { soundEngine } from "../assets/sound-engine";

interface CafeDeckMatcherBarProps {
  readonly generals: ReadonlyArray<PlayerGeneralEntity>;
  readonly onApplyDeck: (params: {
    readonly commanderPgId: string;
    readonly vice1PgId: string;
    readonly vice2PgId: string;
    readonly troopType: TroopType;
    readonly formation: FormationType;
  }) => void;
}

/**
 * Sprint 42: 공식 카페 #3433 / #5012 보유 장수 기반 덱 매칭 · 3단계 신뢰도 배지 · 대체 후보 원클릭 적용 패널
 */
export function CafeDeckMatcherBar({ generals, onApplyDeck }: CafeDeckMatcherBarProps) {
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<"ALL" | CafeDeckCategory>("ALL");
  const [appliedId, setAppliedId] = useState<string | null>(null);

  const matchedDecks = useMemo(
    () => matchCafeDecksForRoster(generals, filter),
    [generals, filter]
  );

  const handleApply = (item: MatchedCafeDeck) => {
    const [c, v1, v2] = item.resolvedPgIds;
    if (!c) return;
    soundEngine.playClick();
    onApplyDeck({
      commanderPgId: c,
      vice1PgId: v1 ?? "",
      vice2PgId: v2 ?? "",
      troopType: item.blueprint.troopType,
      formation: item.blueprint.formation,
    });
    setAppliedId(item.blueprint.id);
  };

  return (
    <div className="mb-2.5 rounded-[3px] border border-amber-400/45 bg-[#121924]/92 px-3 py-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-3.5 w-3.5 text-amber-300" />
          <span className="text-[12px] font-black text-[#F6E2B3]">
            카페 추천 덱 매칭 · 부족 장수 자동 대체
          </span>
          <span className="hidden text-[10.5px] text-slate-400 sm:inline">
            (#1235 5부대 공존 · #1352 · #4556 · #5012 실전 조합)
          </span>
        </div>
        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            setOpen((v) => !v);
          }}
          className={`rounded border px-2.5 py-0.5 text-[11px] font-black transition ${
            open
              ? "border-amber-300 bg-amber-500/25 text-amber-100"
              : "border-amber-400/60 bg-amber-950/60 text-amber-200 hover:bg-amber-900/80"
          }`}
        >
          {open ? "추천 덱 닫기 ▲" : "추천 덱 열기 ▼"}
        </button>
      </div>

      {open && (
        <div className="mt-2 space-y-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ["ALL", `전체 ${CAFE_RECOMMENDED_DECKS.length}종`],
                ["PIONEER", "개척덱"],
                ["SEASON", "시즌덱"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setFilter(key);
                }}
                className={`rounded border px-2 py-0.5 text-[11px] font-bold transition ${
                  filter === key
                    ? "border-amber-300 bg-amber-500/25 text-amber-100"
                    : "border-slate-600/70 bg-slate-900/70 text-slate-300 hover:text-white"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-2 md:grid-cols-2 lg:grid-cols-3">
            {matchedDecks.map((item) => {
              const badgeCls =
                item.confidence === "CONFIRMED"
                  ? "border-amber-300 bg-amber-500/25 text-amber-100"
                  : item.confidence === "REFERENCE"
                    ? "border-dashed border-sky-300/75 bg-sky-950/60 text-sky-100"
                    : "border-slate-500/70 bg-slate-800/70 text-slate-200";
              const isApplied = appliedId === item.blueprint.id;
              return (
                <div
                  key={item.blueprint.id}
                  className="flex flex-col justify-between gap-1.5 rounded-[3px] border border-slate-700/80 bg-[#0D131C]/95 p-2.5 text-[11px]"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <span className={`rounded border px-1.5 py-0.5 text-[10px] font-black ${badgeCls}`}>
                        {item.confidenceLabel} · {item.matchedCount}/3
                      </span>
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold text-emerald-200">
                        {item.blueprint.categoryLabel} · {TROOP_LABELS[item.blueprint.troopType]}
                      </span>
                    </div>
                    <div className="font-black text-[#FFF3D1]">{item.blueprint.title}</div>
                    <div className="text-[10.5px] text-slate-300">
                      정석: {item.blueprint.coreNames.join(" · ")} ({item.blueprint.targetStage})
                    </div>
                    {item.substituteNames.length > 0 && (
                      <div className="text-[10.5px] text-sky-200">
                        대체 배치: <strong className="text-sky-100">{item.substituteNames.join(" · ")}</strong>
                      </div>
                    )}
                    <p className="text-[10px] leading-snug text-slate-400">{item.blueprint.summary}</p>
                  </div>
                  <button
                    type="button"
                    disabled={!item.canApply}
                    onClick={() => handleApply(item)}
                    className={`mt-1 inline-flex w-full items-center justify-center gap-1 rounded border py-1 text-[11px] font-black transition disabled:opacity-40 ${
                      isApplied
                        ? "border-emerald-400 bg-emerald-950/80 text-emerald-200"
                        : "border-amber-400/70 bg-amber-950/70 text-amber-100 hover:bg-amber-800/80"
                    }`}
                  >
                    {isApplied ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>편성 적용됨 (저장 버튼으로 확정)</span>
                      </>
                    ) : (
                      <span>✨ 원클릭 편성 적용</span>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
