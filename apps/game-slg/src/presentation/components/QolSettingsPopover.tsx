"use client";

import { useEffect, useRef, useState } from "react";
import { SlidersHorizontal, X } from "lucide-react";
import type { PlayerEntity, SquadEntity } from "@/domain/entities/game-models";
import { soundEngine } from "../assets/sound-engine";

export interface QolUpdatePayload {
  readonly autoRecruit?: boolean;
  readonly autoHeal?: boolean;
  readonly autoAbandonLowest?: boolean;
  readonly squadId?: string;
  readonly autoReturn?: boolean;
  readonly autoRefill?: boolean;
}

interface QolSettingsPopoverProps {
  readonly player: PlayerEntity;
  readonly squads: ReadonlyArray<SquadEntity>;
  readonly showTileLevels: boolean;
  readonly showSupplyRange: boolean;
  readonly isPending: boolean;
  readonly onToggleTileLevels: () => void;
  readonly onToggleSupplyRange: () => void;
  readonly onUpdateQol: (input: QolUpdatePayload) => void;
}

/** 상단바 우측 편의 설정(QoL) 자동화 · 지도 표시 · 부대 전술 팝오버 */
export function QolSettingsPopover({
  player,
  squads,
  showTileLevels,
  showSupplyRange,
  isPending,
  onToggleTileLevels,
  onToggleSupplyRange,
  onUpdateQol,
}: QolSettingsPopoverProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const autoHeal = player.autoHeal ?? false;
  const autoRecruit = player.autoRecruit ?? false;
  const autoAbandonLowest = player.autoAbandonLowest ?? true;

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => {
          soundEngine.playClick();
          setOpen((v) => !v);
        }}
        title="군주 자동화 · 부대 전술 · 지도 표시 편의 설정"
        className={`flex h-7 items-center gap-1 rounded-[2px] border px-2 text-[11px] font-bold transition ${
          open
            ? "tactics-btn-gold border-[#F0D395]"
            : "border-[#BDA06E]/55 bg-[#1B232D] text-[#EFE7D6] hover:border-[#F0D395] hover:bg-[#26313E]"
        }`}
      >
        <SlidersHorizontal className="h-3.5 w-3.5" />
        <span className="hidden md:inline">편의 설정</span>
      </button>

      {open && (
        <div className="slg-frame absolute right-0 top-9 z-50 w-80 max-w-[calc(100vw-24px)] rounded-[3px] border border-[#BDA06E]/60 p-3 shadow-2xl">
          <div className="flex items-center justify-between border-b border-[#BDA06E]/35 pb-2">
            <span className="flex items-center gap-1.5 text-xs font-bold text-[#F0D395]">
              <SlidersHorizontal className="h-3.5 w-3.5" />
              편의 설정 · 전술 자동화
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded p-0.5 text-[#C4A874] hover:bg-[#2B3746] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-2.5 space-y-3 text-xs">
            {/* 군주 자동화 */}
            <div className="space-y-1.5">
              <p className="text-[10px] font-bold tracking-wide text-[#DFC186]">군주 내정 자동화</p>
              <label className="flex cursor-pointer items-start gap-2 rounded-[2px] border border-[#3E4C5C]/70 bg-[#151C24] px-2.5 py-2 hover:border-[#BDA06E]/60">
                <input
                  type="checkbox"
                  disabled={isPending}
                  checked={autoHeal}
                  onChange={(e) => {
                    soundEngine.playClick();
                    onUpdateQol({ autoHeal: e.target.checked });
                  }}
                  className="mt-0.5 h-3.5 w-3.5 accent-[#DFC186]"
                />
                <div>
                  <span className="font-semibold text-[#FFF7E2]">자동 의관 치료</span>
                  <p className="text-[10px] text-[#9EB0C4]">본성 복귀 시 부상병을 식량 1:1로 자동 복귀</p>
                </div>
              </label>

              <label className="flex cursor-pointer items-start gap-2 rounded-[2px] border border-[#3E4C5C]/70 bg-[#151C24] px-2.5 py-2 hover:border-[#BDA06E]/60">
                <input
                  type="checkbox"
                  disabled={isPending}
                  checked={autoRecruit}
                  onChange={(e) => {
                    soundEngine.playClick();
                    onUpdateQol({ autoRecruit: e.target.checked });
                  }}
                  className="mt-0.5 h-3.5 w-3.5 accent-[#DFC186]"
                />
                <div>
                  <span className="font-semibold text-[#FFF7E2]">자동 예비병 징병</span>
                  <p className="text-[10px] text-[#9EB0C4]">자원 여유 시 최대 +500명씩 자동 징병</p>
                </div>
              </label>

              <label className="flex cursor-pointer items-start gap-2 rounded-[2px] border border-[#3E4C5C]/70 bg-[#151C24] px-2.5 py-2 hover:border-[#BDA06E]/60">
                <input
                  type="checkbox"
                  disabled={isPending}
                  checked={autoAbandonLowest}
                  onChange={(e) => {
                    soundEngine.playClick();
                    onUpdateQol({ autoAbandonLowest: e.target.checked });
                  }}
                  className="mt-0.5 h-3.5 w-3.5 accent-[#DFC186]"
                />
                <div>
                  <span className="font-semibold text-[#FFF7E2]">영지 만석 시 저레벨 토지 자동 교체</span>
                  <p className="text-[10px] text-[#9EB0C4]">영지가 꽉 찼을 때 가장 낮은 Lv 토지를 자동 포기</p>
                </div>
              </label>
            </div>

            {/* 지도 표시 */}
            <div className="space-y-1.5 border-t border-[#435263]/55 pt-2.5">
              <p className="text-[10px] font-bold tracking-wide text-[#DFC186]">지도 표시</p>
              <div className="grid grid-cols-1 gap-1.5">
                <label className="flex cursor-pointer items-center gap-2 rounded-[2px] border border-[#3E4C5C]/70 bg-[#151C24] px-2.5 py-1.5 hover:border-[#BDA06E]/60">
                  <input
                    type="checkbox"
                    checked={showTileLevels}
                    onChange={() => {
                      soundEngine.playClick();
                      onToggleTileLevels();
                    }}
                    className="h-3.5 w-3.5 accent-[#DFC186]"
                  />
                  <span className="text-[11px] font-medium text-[#EFE7D6]">항상 토지 레벨 표시</span>
                </label>
                <label className="flex cursor-pointer items-center gap-2 rounded-[2px] border border-[#3E4C5C]/70 bg-[#151C24] px-2.5 py-1.5 hover:border-[#BDA06E]/60">
                  <input
                    type="checkbox"
                    checked={showSupplyRange}
                    onChange={() => {
                      soundEngine.playClick();
                      onToggleSupplyRange();
                    }}
                    className="h-3.5 w-3.5 accent-[#DFC186]"
                  />
                  <span className="text-[11px] font-medium text-[#EFE7D6]">항상 공급(연지) 범위 표시</span>
                </label>
              </div>
            </div>

            {/* 부대별 전술 체크박스 */}
            {squads.length > 0 && (
              <div className="space-y-1.5 border-t border-[#435263]/55 pt-2.5">
                <p className="text-[10px] font-bold tracking-wide text-[#DFC186]">
                  부대별 전술 (귀환 해제 시 현지 주둔)
                </p>
                <div className="space-y-1.5">
                  {squads.map((sq) => {
                    const sqAutoReturn = sq.autoReturn ?? true;
                    const sqAutoRefill = sq.autoRefill ?? true;
                    return (
                      <div
                        key={sq.id}
                        className="flex items-center justify-between gap-2 rounded-[2px] border border-[#3E4C5C]/70 bg-[#151C24] px-2.5 py-1.5"
                      >
                        <span className="truncate text-[11px] font-bold text-[#FFF7E2]">
                          {sq.name}
                        </span>
                        <div className="flex shrink-0 items-center gap-2.5 text-[10px]">
                          <label className="flex cursor-pointer items-center gap-1 text-[#C8D4E0]">
                            <input
                              type="checkbox"
                              disabled={isPending}
                              checked={sqAutoReturn}
                              onChange={(e) => {
                                soundEngine.playClick();
                                onUpdateQol({ squadId: sq.id, autoReturn: e.target.checked });
                              }}
                              className="h-3 w-3 accent-[#DFC186]"
                            />
                            자동 귀환
                          </label>
                          <label className="flex cursor-pointer items-center gap-1 text-[#C8D4E0]">
                            <input
                              type="checkbox"
                              disabled={isPending}
                              checked={sqAutoRefill}
                              onChange={(e) => {
                                soundEngine.playClick();
                                onUpdateQol({ squadId: sq.id, autoRefill: e.target.checked });
                              }}
                              className="h-3 w-3 accent-[#DFC186]"
                            />
                            자동 보충
                          </label>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
