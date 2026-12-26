"use client";

import { useState } from "react";
import { Shield } from "lucide-react";
import type { PlayerGeneralEntity } from "@/domain/entities/game-models";
import {
  ADVANCED_TROOP_UNLOCK,
  evaluateFactionTacticEligibility,
  OFFICIAL_ADVANCED_TROOPS,
} from "@/domain/services/cheongyeol-advanced-troops";
import { TROOP_LABELS, type TroopType } from "@/domain/value-objects/troop-type";
import { soundEngine } from "../assets/sound-engine";

interface SquadAdvancedTroopBarProps {
  readonly troopType: TroopType;
  readonly slotGenerals: ReadonlyArray<PlayerGeneralEntity | null>;
  readonly activeSynergyCount: number;
  readonly activeSynergyTitle: string | null;
  readonly onChangeTroopType: (t: TroopType) => void;
}

const TROOP_OPTIONS: ReadonlyArray<TroopType> = ["SHIELD", "SPEAR", "CAVALRY", "ARCHER", "SIEGE"];

const FACTION_KR: Record<string, string> = {
  SHU: "촉",
  WEI: "위",
  WU: "오",
  QUN: "군",
};

/**
 * Sprint 49~50: 《삼국지: 천하결전》 실제 부대 편성 인터페이스 래핑
 * - 공급 ⓘ 100/100 그라데이션 게이지
 * - 정통 (진) 진영 시너지(촉/위/오/군) · (인) 역사 인연 원형 황금 엠블럼
 * - 5병종 슬림 전환 바 + 선택 병종의 고급 병종 진급 2종 원클릭 칩 (#3669)
 */
export function SquadAdvancedTroopBar({
  troopType,
  slotGenerals,
  activeSynergyCount,
  activeSynergyTitle,
  onChangeTroopType,
}: SquadAdvancedTroopBarProps) {
  const [selectedAdvId, setSelectedAdvId] = useState<string | null>(null);

  const [transferPreview, setTransferPreview] = useState(false);
  const validGenerals = slotGenerals.filter((g): g is PlayerGeneralEntity => Boolean(g));
  const factionList = validGenerals.map((g) => g.general.faction);
  const factionTacticInfo = evaluateFactionTacticEligibility(factionList);
  const factionActive = factionTacticInfo.status === "ACTIVE" || (transferPreview && factionTacticInfo.transferCandidate);
  const rawFaction = factionActive ? factionTacticInfo.faction : null;
  const factionName = rawFaction ? (FACTION_KR[rawFaction] ?? rawFaction) : null;
  const bondActive = activeSynergyCount > 0;

  const advancedChoices = OFFICIAL_ADVANCED_TROOPS.filter((t) => t.baseTroop === troopType);
  const effectiveAdvId =
    advancedChoices.some((c) => c.id === selectedAdvId)
      ? selectedAdvId
      : (advancedChoices[0]?.id ?? null);

  return (
    <div className="space-y-2">
      {/* 공급 ⓘ 그라데이션 바 + (진) / (인) 정통 원형 엠블럼 */}
      <div className="grid grid-cols-1 gap-2 rounded-[3px] border border-[#4A5B6E]/55 bg-[#121822]/90 px-2.5 py-2 sm:grid-cols-12">
        <div className="flex flex-col justify-center gap-1 sm:col-span-6">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-bold text-[#C7D4E2]" title="공급(사기) 100 유지 시 전투력 100% 발휘">
              공급 <span className="text-[10px] text-amber-300">ⓘ</span>
            </span>
            <span className="font-mono text-[11px] font-black text-[#F5D68E]">100/100</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-[#1C2532]">
            <div className="h-full w-full rounded-full bg-gradient-to-r from-[#D96B27] via-[#E5A336] to-[#F5DC8B]" />
          </div>
        </div>

        <div className="flex items-center justify-around gap-2 border-t border-[#4A5B6E]/40 pt-1.5 sm:col-span-6 sm:border-l sm:border-t-0 sm:pl-2 sm:pt-0">
          {/* (진) 진영 시너지 엠블럼 */}
          <div
            className="flex items-center gap-1.5"
            title={
              factionActive
                ? `동일 진영(${factionName}) 3인 편성으로 진영 보너스 활성화`
                : "동일 진영 무장 3명 편성 시 (진) 진영 보너스 활성화"
            }
          >
            <div
              className={`flex h-8 w-8 items-center justify-center rounded-full border-2 text-[13px] font-black shadow transition ${
                factionActive
                  ? "border-[#F3D185] bg-gradient-to-b from-[#6B4A1B] to-[#2E200C] text-[#FFF3C8] shadow-[0_0_10px_rgba(243,209,133,0.4)]"
                  : "border-[#4A5B6E] bg-[#18202B] text-[#6E7F91]"
              }`}
            >
              진
            </div>
            <div className="leading-tight">
              <p className={`text-[11px] font-black ${factionActive ? "text-[#FFF3D1]" : "text-slate-400"}`}>
                {factionActive ? `${factionName} 진영` : "진영 대기"}
              </p>
              <p className={`text-[10px] font-bold ${factionActive ? "text-amber-300" : "text-slate-500"}`}>
                {factionActive ? "활성화" : "미발동"}
              </p>
            </div>
          </div>

          {/* (인) 역사 인연 엠블럼 */}
          <div
            className="flex items-center gap-1.5"
            title={
              bondActive
                ? `역사 인연 [${activeSynergyTitle}] 외 ${activeSynergyCount}종 활성화`
                : "인연 관계 무장 동시 편성 시 (인) 인연 보너스 활성화"
            }
          >
            <div
              className={`flex h-8 w-8 items-center justify-center rounded-full border-2 text-[13px] font-black shadow transition ${
                bondActive
                  ? "border-[#F3D185] bg-gradient-to-b from-[#6B4A1B] to-[#2E200C] text-[#FFF3C8] shadow-[0_0_10px_rgba(243,209,133,0.4)]"
                  : "border-[#4A5B6E] bg-[#18202B] text-[#6E7F91]"
              }`}
            >
              인
            </div>
            <div className="leading-tight">
              <p className={`text-[11px] font-black ${bondActive ? "text-[#FFF3D1]" : "text-slate-400"}`}>
                {activeSynergyTitle ? activeSynergyTitle.slice(0, 6) : "인연 대기"}
              </p>
              <p className={`text-[10px] font-bold ${bondActive ? "text-amber-300" : "text-slate-500"}`}>
                {bondActive ? `${activeSynergyCount}종 활성화` : "미발동"}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* #5413 4대 진영 전법 & 이적령(진영 변환) 상태 바 */}
      {factionTacticInfo.tactic && (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 rounded-[3px] border px-2.5 py-1.5 text-[10.5px] ${
            factionActive
              ? "border-amber-400/65 bg-amber-950/30 text-[#FFF4D2]"
              : "border-sky-400/50 bg-sky-950/25 text-sky-100"
          }`}
        >
          <div className="min-w-0 flex-1">
            <span className="font-black text-amber-200">
              ⚡ 진영 전법 · {factionTacticInfo.tactic.name}
            </span>{" "}
            <span className="font-mono text-[9.5px] text-amber-300/90">
              ({factionTacticInfo.tactic.kind} {factionTacticInfo.tactic.triggerRatePct}%)
            </span>
            <p className="mt-0.5 text-[10px] leading-snug text-slate-200">
              {factionTacticInfo.tactic.summary}
            </p>
          </div>
          {factionTacticInfo.transferCandidate && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setTransferPreview((v) => !v);
              }}
              className={`shrink-0 rounded border px-2 py-1 text-[10px] font-black transition ${
                transferPreview
                  ? "border-amber-300 bg-amber-500 text-slate-950"
                  : "border-sky-300/70 bg-sky-900/75 text-sky-100 hover:bg-sky-800"
              }`}
            >
              {transferPreview ? "이적령 적용 중 ✓" : "이적령 1장 미리보기"}
            </button>
          )}
        </div>
      )}

      {/* 기본 병종 5종 슬림 전환 바 */}
      <div className="grid grid-cols-5 gap-1">
        {TROOP_OPTIONS.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onChangeTroopType(t);
            }}
            className={`rounded-[2px] border py-1 text-[11px] font-bold transition ${
              troopType === t
                ? "border-[#E8CFA0] bg-[#DFC186]/25 text-[#FFF7E2]"
                : "border-[#465567]/60 bg-[#182029] text-[#A2B1C2] hover:border-[#BDA06E]/50"
            }`}
          >
            {TROOP_LABELS[t]}
          </button>
        ))}
      </div>

      {/* #3669 선택 병종의 고급 병종 진급 2종 원클릭 칩 */}
      {advancedChoices.length > 0 && (
        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          {advancedChoices.map((adv) => {
            const active = adv.id === effectiveAdvId;
            return (
              <button
                key={adv.id}
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setSelectedAdvId(adv.id);
                }}
                className={`flex items-center justify-between gap-2 rounded-[3px] border px-2.5 py-1.5 text-left transition ${
                  active
                    ? "border-amber-400/75 bg-amber-950/30 text-[#FFF5D6]"
                    : "border-[#465567]/55 bg-[#131A24] text-slate-300 hover:border-amber-400/40"
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <Shield className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                    <span className="text-[11px] font-black">{adv.name}</span>
                    <span className="rounded bg-emerald-950/80 px-1 py-0.5 text-[9.5px] font-bold text-emerald-200">
                      특성: {adv.passiveTrait}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-[10px] text-slate-300">
                    전용 정통: {adv.exclusiveMastery} · {adv.combatBonusSummary}
                  </p>
                </div>
                <span className="shrink-0 font-mono text-[9.5px] text-amber-200">
                  Lv.{ADVANCED_TROOP_UNLOCK.promotionMinLevel}+
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
