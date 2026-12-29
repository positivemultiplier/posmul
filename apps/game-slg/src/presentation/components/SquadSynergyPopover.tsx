"use client";

import { Flame, Swords, X } from "lucide-react";
import type { PlayerGeneralEntity } from "@/domain/entities/game-models";
import type { ActiveSynergyBonus } from "@/domain/services/synergy-and-formation";
import { TROOP_LABELS, type TroopType } from "@/domain/value-objects/troop-type";
import { soundEngine } from "../assets/sound-engine";

interface SquadSynergyPopoverProps {
  readonly troopType: TroopType;
  readonly slotGenerals: ReadonlyArray<PlayerGeneralEntity | null>;
  readonly activeSynergies: ReadonlyArray<ActiveSynergyBonus>;
  readonly aptitudeLabel: string;
  readonly onClose: () => void;
}

const FACTION_KR: Record<"WEI" | "SHU" | "WU" | "QUN", string> = {
  WEI: "위",
  SHU: "촉",
  WU: "오",
  QUN: "군",
};

/**
 * MOD-02: 우측 원형 시너지 엠블럼 클릭 시 열리는 조합 보너스 팝업
 */
export function SquadSynergyPopover({
  troopType,
  slotGenerals,
  activeSynergies,
  aptitudeLabel,
  onClose,
}: SquadSynergyPopoverProps) {
  const filled = slotGenerals.filter((pg): pg is PlayerGeneralEntity => Boolean(pg));
  const factionCounts = new Map<"WEI" | "SHU" | "WU" | "QUN", number>();
  for (const pg of filled) {
    factionCounts.set(pg.general.faction, (factionCounts.get(pg.general.faction) ?? 0) + 1);
  }
  const topFaction = Array.from(factionCounts.entries()).sort((a, b) => b[1] - a[1])[0] ?? null;
  const hasFactionBonus = Boolean(topFaction && topFaction[1] >= 2);

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md overflow-hidden rounded-[6px] border border-[#C9A86A]/75 bg-gradient-to-b from-[#202733] to-[#13171F] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#C9A86A]/35 bg-[#161C26] px-4 py-2.5">
          <span className="text-sm font-black text-[#F3DFA8]">조합 보너스</span>
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onClose();
            }}
            className="rounded p-1 text-[#B7C4D4] transition hover:bg-white/10 hover:text-white"
            aria-label="조합 보너스 닫기"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-2.5 p-4 text-xs">
          {/* 진영 보너스 */}
          <div className="rounded-[4px] border border-[#C9A86A]/35 bg-[#171E28] p-3">
            <div className="flex items-center gap-2 font-black text-[#F5E0A6]">
              <Flame className={`h-4 w-4 ${hasFactionBonus ? "text-amber-300" : "text-slate-500"}`} />
              <span>
                진영 보너스
                {topFaction ? ` · [${FACTION_KR[topFaction[0]]}](${topFaction[1]})` : ""}
              </span>
              <span
                className={`ml-auto rounded px-1.5 py-0.5 text-[10px] font-bold ${
                  hasFactionBonus
                    ? "bg-emerald-950/80 text-emerald-300"
                    : "bg-slate-800 text-slate-400"
                }`}
              >
                {hasFactionBonus ? "활성화" : "미활성화"}
              </span>
            </div>
            <p className="mt-1.5 text-[11px] text-[#C8D4E3]">
              {topFaction && topFaction[1] >= 3
                ? "동일 진영 3인 편성: 모든 속성 +10% 보너스 (전투 중 적용)"
                : topFaction && topFaction[1] >= 2
                  ? "동일 진영 2인 편성: 모든 속성 +5% 보너스 (전투 중 적용)"
                  : "동일 진영 장수 2명 이상 편성 시 모든 속성 보너스가 활성화됩니다."}
            </p>
          </div>

          {/* 병종 보너스 */}
          <div className="rounded-[4px] border border-[#C9A86A]/35 bg-[#171E28] p-3">
            <div className="flex items-center gap-2 font-black text-[#F5E0A6]">
              <Swords className={`h-4 w-4 ${filled.length >= 3 ? "text-amber-300" : "text-slate-500"}`} />
              <span>
                병종 보너스 · {TROOP_LABELS[troopType]}({filled.length})
              </span>
              <span
                className={`ml-auto rounded px-1.5 py-0.5 text-[10px] font-bold ${
                  filled.length >= 3
                    ? "bg-emerald-950/80 text-emerald-300"
                    : "bg-slate-800 text-slate-400"
                }`}
              >
                {filled.length >= 3 ? "활성화" : "미활성화"}
              </span>
            </div>
            <p className="mt-1.5 text-[11px] text-[#C8D4E3]">
              {filled.length >= 3
                ? `${TROOP_LABELS[troopType]} 3인 편성 완료 · 주는 피해 +5% 증가 (${aptitudeLabel})`
                : `장수 3인 편성 시 ${TROOP_LABELS[troopType]} 병종 보너스가 활성화됩니다.`}
            </p>
          </div>

          {/* 추가 역사 인연/전술 시너지 */}
          {activeSynergies.length > 0 && (
            <div className="rounded-[4px] border border-amber-400/35 bg-amber-950/20 p-3">
              <div className="text-[11px] font-black text-amber-200">활성 역사 인연 · 전술 시너지</div>
              <ul className="mt-1.5 space-y-1 text-[11px] text-[#E6DFC8]">
                {activeSynergies.map((syn) => (
                  <li key={syn.id} className="space-y-0.5">
                    <div className="font-bold text-amber-100">{syn.title}</div>
                    <div className="text-[10.5px] text-emerald-300">{syn.description}</div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
