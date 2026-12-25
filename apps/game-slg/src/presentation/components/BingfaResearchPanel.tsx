"use client";

import { useEffect, useState } from "react";
import { BookOpen, RefreshCw, Sparkles } from "lucide-react";
import type { PlayerGeneralEntity } from "@/domain/entities/game-models";
import {
  BINGFA_EXCLUSIVE_PITY_FIRST,
  BINGFA_REROLL_BOOK_COST,
  BINGFA_SLOT_REQUIREMENTS,
  canUnlockBingfaSlot,
  evaluateNewbieSwapAndReset,
  rollBingfaChoices,
  type BingfaEntry,
} from "@/domain/services/cheongyeol-bingfa";
import { soundEngine } from "../assets/sound-engine";

interface StoredGeneralBingfaState {
  readonly slots: ReadonlyArray<BingfaEntry | null>;
  readonly researchCount: number;
}

const STORAGE_KEY = "posmul_slg_bingfa_state_v1";

function loadBingfaMap(): Record<string, StoredGeneralBingfaState> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, StoredGeneralBingfaState>) : {};
  } catch {
    return {};
  }
}

interface BingfaResearchPanelProps {
  readonly commander: PlayerGeneralEntity | null;
}

/**
 * 《삼국지: 천하결전》 무장 병법 3슬롯 (Lv.25 1만 / Lv.30 3만 / Lv.35 5만 동전) + 책자 4개 재연구 패널
 */
export function BingfaResearchPanel({ commander }: BingfaResearchPanelProps) {
  const [expanded, setExpanded] = useState(false);
  const [bingfaByGeneral, setBingfaByGeneral] = useState<Record<string, StoredGeneralBingfaState>>(
    () => loadBingfaMap()
  );
  const [pendingChoices, setPendingChoices] = useState<{
    readonly slotIndex: 0 | 1 | 2;
    readonly options: ReadonlyArray<BingfaEntry>;
  } | null>(null);

  useEffect(() => {
    setPendingChoices(null);
  }, [commander?.id]);

  if (!commander) return null;

  const generalState: StoredGeneralBingfaState = bingfaByGeneral[commander.id] ?? {
    slots: [null, null, null],
    researchCount: 0,
  };
  const unlockedCount = generalState.slots.filter(Boolean).length;
  const hasExclusive = generalState.slots.some((s) => s?.grade === "EXCLUSIVE");
  const newbiePolicy = evaluateNewbieSwapAndReset(12);

  const persistState = (next: StoredGeneralBingfaState) => {
    const updated = { ...bingfaByGeneral, [commander.id]: next };
    setBingfaByGeneral(updated);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      } catch {
        // ignore storage quota errors
      }
    }
  };

  const handleOpenResearch = (slotIndex: 0 | 1 | 2, isReroll: boolean) => {
    soundEngine.playClick();
    const nextCount = generalState.researchCount + (isReroll ? 1 : 0);
    const equippedIds = generalState.slots
      .filter((s, i): s is BingfaEntry => Boolean(s) && i !== slotIndex)
      .map((s) => s.id);
    const options = rollBingfaChoices({
      seed: Date.now() % 100_000,
      researchCount: nextCount,
      equippedIds,
      hasExclusiveEquipped: hasExclusive && generalState.slots[slotIndex]?.grade !== "EXCLUSIVE",
    });
    if (isReroll) {
      persistState({ ...generalState, researchCount: nextCount });
    }
    setPendingChoices({ slotIndex, options });
  };

  const handlePickChoice = (slotIndex: 0 | 1 | 2, entry: BingfaEntry) => {
    soundEngine.playClick();
    const nextSlots = [...generalState.slots];
    nextSlots[slotIndex] = entry;
    persistState({
      slots: nextSlots,
      researchCount: generalState.researchCount + 1,
    });
    setPendingChoices(null);
  };

  return (
    <div className="rounded-[3px] border border-[#5B4D33]/65 bg-[#151C26]/95 p-2.5 text-[11px]">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            setExpanded((v) => !v);
          }}
          className="flex items-center gap-1.5 font-black text-[#F5DFAD] hover:text-white"
        >
          <BookOpen className="h-3.5 w-3.5 text-amber-300" />
          <span>
            주장 병법 3슬롯 ({commander.general.name} Lv.{commander.level} · {unlockedCount}/3)
          </span>
        </button>
        <div className="flex items-center gap-1.5 text-[9.5px]">
          {newbiePolicy.isNewbiePeriod && (
            <span className="rounded bg-emerald-950/80 px-1.5 py-0.5 font-bold text-emerald-300">
              초보자 48h 전법초기화·교체 무료
            </span>
          )}
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setExpanded((v) => !v);
            }}
            className="rounded border border-white/15 bg-white/5 px-1.5 py-0.5 text-[10px] font-bold text-slate-300 hover:text-white"
          >
            {expanded ? "접기 ▲" : "병법 연구 ▼"}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="mt-2.5 space-y-2 border-t border-white/10 pt-2">
          <div className="grid grid-cols-3 gap-1.5">
            {BINGFA_SLOT_REQUIREMENTS.map((req) => {
              const equipped = generalState.slots[req.slotIndex];
              const check = canUnlockBingfaSlot({
                slotIndex: req.slotIndex,
                generalLevel: commander.level,
                unlockedSlotCount: unlockedCount,
                copperBalance: 999_999,
              });
              return (
                <div
                  key={req.slotIndex}
                  className={`flex flex-col justify-between rounded-[3px] border p-2 ${
                    equipped
                      ? "border-amber-400/65 bg-amber-950/35"
                      : check.canUnlock
                        ? "border-emerald-400/55 bg-emerald-950/25"
                        : "border-white/10 bg-[#111720]/75 opacity-75"
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="font-bold text-amber-200">{req.label}</span>
                      <span className="font-mono text-[9px] text-slate-400">
                        Lv.{req.unlockLevel} · {(req.copperCost / 10_000).toFixed(0)}만
                      </span>
                    </div>
                    {equipped ? (
                      <>
                        <div className="mt-1 text-[11px] font-black text-white">{equipped.name}</div>
                        <div className="text-[9.5px] text-emerald-300">{equipped.effectSummary}</div>
                      </>
                    ) : (
                      <div className="mt-1 text-[10px] text-slate-400">
                        {check.canUnlock ? "연구 가능 (3지선다)" : check.reason}
                      </div>
                    )}
                  </div>
                  <div className="mt-2">
                    {!equipped ? (
                      <button
                        type="button"
                        disabled={!check.canUnlock}
                        onClick={() => handleOpenResearch(req.slotIndex, false)}
                        className="w-full rounded bg-amber-600/85 py-1 text-[10px] font-black text-stone-950 hover:bg-amber-500 disabled:bg-slate-800 disabled:text-slate-500"
                      >
                        연구 해금
                      </button>
                    ) : unlockedCount === 3 ? (
                      <button
                        type="button"
                        onClick={() => handleOpenResearch(req.slotIndex, true)}
                        className="flex w-full items-center justify-center gap-1 rounded border border-amber-300/55 bg-amber-950/60 py-1 text-[9.5px] font-bold text-amber-200 hover:bg-amber-900/70"
                      >
                        <RefreshCw className="h-2.5 w-2.5" />
                        책자 {BINGFA_REROLL_BOOK_COST}개 재연구
                      </button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between text-[9.5px] text-slate-400">
            <span>
              <Sparkles className="mr-1 inline h-3 w-3 text-amber-300" />
              전용 병법 천장: {Math.min(generalState.researchCount, BINGFA_EXCLUSIVE_PITY_FIRST)}/
              {BINGFA_EXCLUSIVE_PITY_FIRST}회 (10회 확정 · 이후 3회마다 보장)
            </span>
            <span>총 9만 동전</span>
          </div>

          {pendingChoices && (
            <div className="rounded border border-amber-300/75 bg-[#1D1810]/95 p-2">
              <div className="mb-1.5 text-[10.5px] font-black text-amber-200">
                병법 {pendingChoices.slotIndex + 1} — 3종 중 1개를 선택하세요
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {pendingChoices.options.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handlePickChoice(pendingChoices.slotIndex, opt)}
                    className="rounded border border-amber-300/45 bg-[#2A2216] p-1.5 text-left hover:border-amber-200 hover:bg-[#3A2F1E]"
                  >
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="font-black text-[#FFF2CF]">{opt.name}</span>
                      <span className="rounded bg-black/45 px-1 text-[8.5px] text-amber-300">
                        {opt.gradeLabel}
                      </span>
                    </div>
                    <div className="mt-1 text-[9.5px] text-emerald-300">{opt.effectSummary}</div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
