"use client";

import { AlertTriangle, Crown, Flame, Lightbulb, Shield, Sparkles, Swords } from "lucide-react";
import type { PlayerGeneralEntity } from "@/domain/entities/game-models";
import {
  summarizeSquadSynergyTotals,
  type ActiveSynergyBonus,
  type MissingSynergyHint,
  type SynergyCategory,
} from "@/domain/services/synergy-and-formation";
import { soundEngine } from "../assets/sound-engine";

interface SquadSynergyBoardProps {
  readonly slotGenerals: ReadonlyArray<PlayerGeneralEntity | null>;
  readonly activeSynergies: ReadonlyArray<ActiveSynergyBonus>;
  readonly missingHints: ReadonlyArray<MissingSynergyHint>;
  readonly onApplyHint: (slotIdx: 0 | 1 | 2, pgId: string) => void;
}

const CATEGORY_STYLE: Record<SynergyCategory, { readonly badge: string; readonly label: string }> = {
  FULL_SQUAD: {
    badge: "border-[#F0D395]/80 bg-[#3B2E14]/90 text-[#FFF2CF]",
    label: "완편성",
  },
  FACTION: {
    badge: "border-sky-400/70 bg-sky-950/80 text-sky-200",
    label: "국가",
  },
  BOND: {
    badge: "border-purple-400/70 bg-purple-950/80 text-purple-200",
    label: "역사인연",
  },
  TACTICAL: {
    badge: "border-orange-400/75 bg-orange-950/80 text-orange-200",
    label: "전술콤보",
  },
  ROLE: {
    badge: "border-emerald-400/70 bg-emerald-950/80 text-emerald-200",
    label: "역할분담",
  },
};

/**
 * 3인 1부대(주장 + 부장1 + 부장2) 조합 시너지 & 원클릭 부장 추천 코칭 보드
 */
export function SquadSynergyBoard({
  slotGenerals,
  activeSynergies,
  missingHints,
  onApplyHint,
}: SquadSynergyBoardProps) {
  const filledCount = slotGenerals.filter(Boolean).length;
  const totals = summarizeSquadSynergyTotals(activeSynergies);

  return (
    <div className="rounded-[2px] border border-[#BDA06E]/55 bg-gradient-to-b from-[#1F2733]/95 to-[#141A22]/95 p-2.5">
      {/* 상단: 시너지 개수 + 합산 스탯 보너스 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Sparkles className="h-3.5 w-3.5 text-[#F0D395]" />
          <span className="text-xs font-black text-[#FFF3D1]">
            3인 부대 조합 시너지 ({activeSynergies.length}종 발동)
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
          <span className="inline-flex items-center gap-0.5 rounded-[2px] border border-amber-400/45 bg-amber-950/60 px-1.5 py-0.5 font-bold text-amber-200">
            <Swords className="h-2.5 w-2.5" />공 +{totals.offensePct}%
          </span>
          <span className="inline-flex items-center gap-0.5 rounded-[2px] border border-sky-400/45 bg-sky-950/60 px-1.5 py-0.5 font-bold text-sky-200">
            <Shield className="h-2.5 w-2.5" />방 +{totals.defensePct}%
          </span>
          <span className="inline-flex items-center gap-0.5 rounded-[2px] border border-orange-400/45 bg-orange-950/60 px-1.5 py-0.5 font-bold text-orange-200">
            <Flame className="h-2.5 w-2.5" />전법률 +{totals.skillRatePct}%
          </span>
          {totals.siegePct > 0 && (
            <span className="inline-flex items-center gap-0.5 rounded-[2px] border border-emerald-400/45 bg-emerald-950/60 px-1.5 py-0.5 font-bold text-emerald-200">
              <Crown className="h-2.5 w-2.5" />공성 +{totals.siegePct}%
            </span>
          )}
        </div>
      </div>

      {/* 부장 미배치 경고 */}
      {filledCount < 3 && (
        <div className="mt-2 flex items-center gap-1.5 rounded-[2px] border border-amber-400/60 bg-amber-950/50 px-2 py-1 text-[10.5px] font-semibold text-amber-200">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-300" />
          <span>
            부장 슬롯이 {3 - filledCount}자리 비어 있습니다! 3인 완편성 시 매 라운드{" "}
            <strong className="text-[#FFF3D1]">주장·부장1·부장2 전원 독립 행동 + 교차 콤보 + 시너지</strong>가 폭발합니다.
          </span>
        </div>
      )}

      {/* 발동 중인 시너지 상세 배지 */}
      {activeSynergies.length > 0 ? (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {activeSynergies.map((syn) => {
            const st = CATEGORY_STYLE[syn.category];
            return (
              <div
                key={syn.id}
                title={syn.description}
                className={`flex items-center gap-1 rounded-[2px] border px-2 py-1 text-[10px] font-bold ${st.badge}`}
              >
                <span className="rounded bg-black/40 px-1 py-0.2 text-[9px] opacity-85">
                  {st.label}
                </span>
                <span>{syn.title}</span>
                <span className="font-mono text-[9.5px] opacity-90">
                  (공+{Math.round(syn.offenseBonus * 100)}%/방+{Math.round(syn.defenseBonus * 100)}%)
                </span>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="mt-2 text-[10.5px] text-[#9EB0C4]">
          동일 국가 · 역사 인연 · 화공/제어/철벽 조합으로 부장 2명을 배치하면 강력한 3인 시너지가 개방됩니다.
        </p>
      )}

      {/* 원클릭 부장 조합 추천 힌트 */}
      {missingHints.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-[#435263]/55 pt-2">
          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#DFC186]">
            <Lightbulb className="h-3 w-3 text-amber-300" />
            추천 부장 조합:
          </span>
          {missingHints.map((hint) => (
            <button
              key={`${hint.candidatePgId}-${hint.unlockedTitle}`}
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onApplyHint(hint.targetSlotIdx, hint.candidatePgId);
              }}
              className="rounded-[2px] border border-[#BDA06E]/55 bg-[#232D3B] px-2 py-0.5 text-[10px] font-semibold text-[#EFE7D6] transition hover:border-[#F0D395] hover:bg-[#312A1C] hover:text-[#FFF3D1]"
              title={`${hint.targetSlotIdx === 0 ? "주장" : `부장 ${hint.targetSlotIdx}`}에 ${hint.candidateName} 배치`}
            >
              + <strong className="text-[#F0D395]">{hint.candidateName}</strong> → {hint.unlockedTitle}{" "}
              <span className="font-mono text-[9.5px] text-emerald-300">({hint.bonusSummary})</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
