"use client";

import { X } from "lucide-react";
import type { PlayerGeneralEntity } from "@/domain/entities/game-models";
import type { FormationType } from "@/domain/services/synergy-and-formation";
import { soundEngine } from "../assets/sound-engine";
import { FormationStagePanel } from "./FormationStagePanel";

interface SquadFormationModalProps {
  readonly formation: FormationType;
  readonly slotGenerals: ReadonlyArray<PlayerGeneralEntity | null>;
  readonly onChangeFormation: (f: FormationType) => void;
  readonly onSelectSlot: (slotIdx: 0 | 1 | 2) => void;
  readonly onClose: () => void;
}

/**
 * MOD-02: 우측 진형 미니맵 클릭 시 열리는 8대 진형 선택 팝업
 * - 기존 FormationStagePanel(3×2 격자 · 피격률 · 8대 진형 특성)을 팝업 모달로 분리해
 *   메인 편성실의 1스크린 0스크롤 시인성을 확보한다.
 */
export function SquadFormationModal({
  formation,
  slotGenerals,
  onChangeFormation,
  onSelectSlot,
  onClose,
}: SquadFormationModalProps) {
  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl overflow-hidden rounded-[6px] border border-[#C9A86A]/75 bg-gradient-to-b from-[#1E2530] to-[#12161E] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#C9A86A]/35 bg-[#161B24] px-4 py-2.5">
          <div className="flex items-center gap-2">
            <span className="text-sm font-black tracking-wide text-[#F3DFA8]">진형 선택</span>
            <span className="text-[11px] text-[#9EB0C4]">
              전열의 병력 감소 시 피격률이 감소합니다 · 8대 공식 진형
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onClose();
            }}
            className="rounded p-1 text-[#B7C4D4] transition hover:bg-white/10 hover:text-white"
            aria-label="진형 선택 닫기"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-3">
          <FormationStagePanel
            formation={formation}
            slotGenerals={slotGenerals}
            onChangeFormation={(f) => {
              onChangeFormation(f);
            }}
            onSelectSlot={(idx) => {
              onSelectSlot(idx);
              onClose();
            }}
          />
          <div className="mt-3 flex justify-end">
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onClose();
              }}
              className="rounded-[3px] border border-[#E6C47E] bg-gradient-to-b from-[#B9924A] to-[#8C692B] px-6 py-1.5 text-xs font-black text-[#1B1408] shadow transition hover:brightness-110"
            >
              사용
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
