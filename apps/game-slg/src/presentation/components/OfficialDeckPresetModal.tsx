"use client";

import { useMemo } from "react";
import { Check, Sparkles, X } from "lucide-react";
import type { PlayerGeneralEntity } from "@/domain/entities/game-models";
import {
  matchOfficialRecommendedDecks,
  type MatchedOfficialDeck,
} from "@/domain/services/cheonha-official-guide-policy";
import { TROOP_LABELS, type TroopType } from "@/domain/value-objects/troop-type";
import { soundEngine } from "../assets/sound-engine";

interface OfficialDeckPresetModalProps {
  readonly open: boolean;
  readonly generals: ReadonlyArray<PlayerGeneralEntity>;
  readonly isLocked: boolean;
  readonly onApplyDeck: (params: {
    readonly slots: readonly [string | null, string | null, string | null];
    readonly troopType: TroopType;
  }) => void;
  readonly onClose: () => void;
}

/**
 * 《삼국지: 천하결전》 공식 게임가이드 S1 인기 추천 조합 7선 도감 모달
 * - 보유 무장 자동 매칭(3/3 완성 · 2/3 추천) 및 1클릭 편성 적용
 */
export function OfficialDeckPresetModal({
  open,
  generals,
  isLocked,
  onApplyDeck,
  onClose,
}: OfficialDeckPresetModalProps) {
  const matchedDecks = useMemo(
    () => matchOfficialRecommendedDecks(generals),
    [generals]
  );

  if (!open) return null;

  const handleSelect = (item: MatchedOfficialDeck) => {
    if (isLocked || item.ownedCount === 0) return;
    soundEngine.playClick();
    onApplyDeck({
      slots: item.matchedPgIds,
      troopType: item.deck.recommendedTroop,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex max-h-[84vh] w-full max-w-2xl flex-col overflow-hidden rounded-[4px] border border-[#DFC186]/70 bg-[#121822] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#BDA06E]/40 bg-gradient-to-r from-[#1D2532] via-[#262F3F] to-[#1D2532] px-4 py-2.5">
          <div>
            <h3 className="flex items-center gap-1.5 text-sm font-black text-[#FFF1C9]">
              <Sparkles className="h-4 w-4 text-amber-300" />
              천하결전 S1 공식 인기 부대 조합 (7선)
            </h3>
            <p className="text-[10.5px] text-slate-300">
              보유 무장이 자동 매칭됩니다 · 전법 탈착/초기화 시 동전 100% 반환
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="rounded p-1 text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-2 overflow-y-auto p-3">
          {matchedDecks.map((item) => {
            const { deck, matchedPgIds, ownedCount } = item;
            const fullOwned = ownedCount === 3;
            return (
              <div
                key={deck.id}
                className={`rounded-[3px] border p-2.5 transition ${
                  fullOwned
                    ? "border-emerald-400/65 bg-emerald-950/25"
                    : ownedCount >= 2
                      ? "border-amber-400/50 bg-[#18202D]"
                      : "border-slate-700/70 bg-[#141A24]"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-black text-[#FFF3D1]">{deck.title}</span>
                    <span className="rounded bg-amber-950/80 px-1.5 py-0.5 text-[10px] font-bold text-amber-200">
                      {deck.archetype}
                    </span>
                    <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold text-sky-200">
                      추천 {TROOP_LABELS[deck.recommendedTroop]}
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-black ${
                        fullOwned
                          ? "bg-emerald-500/25 text-emerald-200"
                          : ownedCount > 0
                            ? "bg-amber-500/20 text-amber-200"
                            : "bg-slate-800 text-slate-400"
                      }`}
                    >
                      보유 {ownedCount}/3
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled={isLocked || ownedCount === 0}
                    onClick={() => handleSelect(item)}
                    className="inline-flex items-center gap-1 rounded-[2px] border border-[#DFC186]/75 bg-[#2F2514] px-2.5 py-1 text-[10.5px] font-black text-[#FFF2CF] transition hover:bg-[#43351D] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Check className="h-3 w-3 text-emerald-300" />
                    {fullOwned ? "즉시 편성" : "보유 무장 적용"}
                  </button>
                </div>

                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  {deck.generalNames.map((name, idx) => {
                    const owned = Boolean(matchedPgIds[idx]);
                    return (
                      <span
                        key={name}
                        className={`rounded border px-2 py-0.5 text-[10.5px] font-bold ${
                          owned
                            ? "border-emerald-400/60 bg-emerald-950/60 text-emerald-100"
                            : "border-slate-700 bg-slate-900/80 text-slate-400"
                        }`}
                      >
                        {owned ? "✓ " : ""}
                        {name}
                      </span>
                    );
                  })}
                </div>
                <p className="mt-1.5 text-[10.5px] leading-relaxed text-slate-300">
                  {deck.summary}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
