"use client";

import { useState } from "react";
import { ArrowLeftRight, Lock, X } from "lucide-react";
import type { PlayerGeneralEntity, SquadEntity } from "@/domain/entities/game-models";
import {
  planCrossSquadGeneralSwap,
  resolveSquadMemberTroops,
  type CrossSquadSwapMutation,
  type CrossSquadSwapTarget,
} from "@/domain/services/squad-member-troops-policy";
import { resolveOfficialFormation } from "@/domain/services/cheongyeol-rules";
import { LEGACY_TO_OFFICIAL_FORMATION } from "@/domain/services/synergy-and-formation";
import { calculateSquadMaxTroopsBreakdown } from "@/domain/services/troop-capacity-policy";
import { TROOP_LABELS } from "@/domain/value-objects/troop-type";
import { resolveGeneralPortraitUrl } from "../assets/portrait-resolver";
import { soundEngine } from "../assets/sound-engine";

interface SquadOverviewSwapModalProps {
  readonly squads: ReadonlyArray<SquadEntity>;
  readonly generalsById: ReadonlyMap<string, PlayerGeneralEntity>;
  readonly barracksLevel: number;
  readonly isPending: boolean;
  readonly onExecuteSwap: (mutations: ReadonlyArray<CrossSquadSwapMutation>) => void;
  readonly onClose: () => void;
}

/**
 * MOD-02: [전체보기 / 변경] 5×3 부대 일괄 스왑 보드
 * - 부대 1~5의 15명 장수·개별 병력·체력·진형을 한눈에 조망
 * - 드래그 앤 드롭 또는 클릭-투-스왑으로 부대 내·부대 간 장수 즉시 맞교환
 * - 출정/주둔 중인 부대(status !== "IDLE")는 잠금 처리하여 악용/오류 원천 차단
 */
export function SquadOverviewSwapModal({
  squads,
  generalsById,
  barracksLevel,
  isPending,
  onExecuteSwap,
  onClose,
}: SquadOverviewSwapModalProps) {
  const [selected, setSelected] = useState<CrossSquadSwapTarget | null>(null);
  const [dragging, setDragging] = useState<CrossSquadSwapTarget | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const runSwap = (from: CrossSquadSwapTarget, to: CrossSquadSwapTarget) => {
    const plan = planCrossSquadGeneralSwap({
      squads,
      generalsById,
      barracksLevel,
      from,
      to,
    });
    if (!plan.ok) {
      setErrorMsg(plan.error ?? "장수를 교환할 수 없습니다.");
      return;
    }
    setErrorMsg(null);
    setSelected(null);
    setDragging(null);
    soundEngine.playClick();
    onExecuteSwap(plan.mutations);
  };

  const handleSlotClick = (sq: SquadEntity, slotIndex: 0 | 1 | 2) => {
    if (isPending || sq.status !== "IDLE") {
      setErrorMsg("출정 중이거나 주둔 중인 부대는 변경할 수 없습니다.");
      return;
    }
    const target: CrossSquadSwapTarget = { squadId: sq.id, slotIndex };
    if (!selected) {
      soundEngine.playClick();
      setErrorMsg(null);
      setSelected(target);
      return;
    }
    if (selected.squadId === target.squadId && selected.slotIndex === target.slotIndex) {
      setSelected(null);
      return;
    }
    runSwap(selected, target);
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-[6px] border border-[#C9A86A]/75 bg-gradient-to-b from-[#1E242E] to-[#11151C] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#C9A86A]/35 bg-[#151A22] px-4 py-2.5">
          <div className="flex items-center gap-2">
            <ArrowLeftRight className="h-4 w-4 text-[#E6C47E]" />
            <span className="text-sm font-black text-[#F3DFA8]">전체 부대 편성 · 장수 일괄 변경</span>
            <span className="hidden text-[11px] text-[#9EB0C4] sm:inline">
              장수를 드래그하거나 두 슬롯을 차례로 클릭해 즉시 맞교환하세요
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onClose();
            }}
            className="rounded p-1 text-[#B7C4D4] transition hover:bg-white/10 hover:text-white"
            aria-label="전체보기 닫기"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {errorMsg && (
          <div className="border-b border-rose-500/40 bg-rose-950/60 px-4 py-1.5 text-[11px] font-bold text-rose-200">
            {errorMsg}
          </div>
        )}

        <div className="space-y-2 overflow-y-auto p-3">
          {squads.map((sq, idx) => {
            const isLocked = sq.status !== "IDLE";
            const slots = [sq.commanderPgId, sq.vice1PgId, sq.vice2PgId] as const;
            const capBd = calculateSquadMaxTroopsBreakdown({
              commanderPgId: sq.commanderPgId,
              vice1PgId: sq.vice1PgId,
              vice2PgId: sq.vice2PgId,
              generalsById,
              barracksLevel,
            });
            const mt = resolveSquadMemberTroops({
              squad: sq,
              caps: { commander: capBd.commanderMax, vice1: capBd.vice1Max, vice2: capBd.vice2Max },
            });
            const memberTroops = [mt.commander, mt.vice1, mt.vice2];
            const formationName = resolveOfficialFormation(
              LEGACY_TO_OFFICIAL_FORMATION[sq.formation] ?? "LINE"
            ).name;

            return (
              <div
                key={sq.id}
                className={`grid grid-cols-[72px_1fr_54px] items-stretch gap-2 rounded-[4px] border p-2 ${
                  isLocked
                    ? "border-slate-700/60 bg-[#141820]/70 opacity-65"
                    : "border-[#C9A86A]/35 bg-[#19202B]/90"
                }`}
              >
                {/* 좌측 부대명 */}
                <div className="flex flex-col items-center justify-center rounded bg-[#11161F] px-1.5 py-2 text-center">
                  <span className="text-xs font-black text-[#F3DFA8]">부대 {idx + 1}</span>
                  <span className="mt-0.5 text-[10px] font-bold text-sky-300">
                    {TROOP_LABELS[sq.troopType]}
                  </span>
                  {isLocked && (
                    <span className="mt-1 inline-flex items-center gap-0.5 rounded bg-rose-950/90 px-1 py-0.5 text-[9px] font-bold text-rose-300">
                      <Lock className="h-2.5 w-2.5" />
                      출정 중
                    </span>
                  )}
                </div>

                {/* 중앙 3슬롯 */}
                <div className="grid grid-cols-3 gap-2">
                  {([0, 1, 2] as const).map((slotIdx) => {
                    const pgId = slots[slotIdx];
                    const pg = pgId ? generalsById.get(pgId) ?? null : null;
                    const portrait = pg ? resolveGeneralPortraitUrl(pg.general) : null;
                    const isSelected =
                      selected?.squadId === sq.id && selected?.slotIndex === slotIdx;
                    const isDragSource =
                      dragging?.squadId === sq.id && dragging?.slotIndex === slotIdx;

                    return (
                      <button
                        key={slotIdx}
                        type="button"
                        disabled={isPending}
                        draggable={!isLocked && !isPending}
                        onDragStart={() => setDragging({ squadId: sq.id, slotIndex: slotIdx })}
                        onDragOver={(e) => {
                          if (!isLocked) e.preventDefault();
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          if (dragging && !isLocked) {
                            runSwap(dragging, { squadId: sq.id, slotIndex: slotIdx });
                          }
                        }}
                        onClick={() => handleSlotClick(sq, slotIdx)}
                        className={`flex items-center gap-2 rounded-[4px] border px-2 py-1.5 text-left transition ${
                          isSelected
                            ? "border-[#F7D788] bg-[#2D2414] ring-1 ring-[#F7D788]"
                            : isDragSource
                              ? "border-sky-400 bg-sky-950/40 opacity-75"
                              : "border-[#3D4B5D]/70 bg-[#121720] hover:border-[#C9A86A]/70"
                        }`}
                      >
                        <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-[3px] border border-[#C9A86A]/60 bg-[#1D2633]">
                          {portrait ? (
                            <div
                              role="img"
                              aria-label={pg?.general.name ?? "빈 슬롯"}
                              className="h-full w-full bg-cover bg-top"
                              style={{ backgroundImage: `url("${portrait}")` }}
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-sm font-black text-slate-500">
                              +
                            </div>
                          )}
                          {pg && (
                            <span className="absolute left-0.5 top-0.5 rounded bg-black/80 px-1 text-[9px] font-black text-[#F5DFA4]">
                              {pg.level}
                            </span>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[11.5px] font-black text-[#F4E9CE]">
                            {pg ? pg.general.name : slotIdx === 0 ? "주장 빈칸" : `부장${slotIdx} 빈칸`}
                          </div>
                          <div className="mt-0.5 font-mono text-[10px] text-[#C6D2E0]">
                            병력 {memberTroops[slotIdx]!.toLocaleString()}
                          </div>
                          <div className="font-mono text-[9.5px] text-amber-300/90">
                            {pg ? `체력 ${pg.stamina}/100` : "미출전"}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* 우측 진형 세로 표기 */}
                <div className="flex flex-col items-center justify-center rounded bg-[#11161F] px-1 text-center">
                  <span className="text-[10.5px] font-black leading-tight text-[#D7C39A]">
                    {formationName}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
