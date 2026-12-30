"use client";

import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import type { PlayerGeneralEntity } from "@/domain/entities/game-models";
import {
  OFFICIAL_FORMATIONS_8,
  resolveOfficialFormation,
  type OfficialFormationId,
} from "@/domain/services/cheongyeol-rules";
import {
  evaluateOfficialFormationCombatMult,
  LEGACY_TO_OFFICIAL_FORMATION,
  OFFICIAL_TO_LEGACY_FORMATION,
  type FormationType,
} from "@/domain/services/synergy-and-formation";
import { resolveGeneralPortraitUrl } from "../assets/portrait-resolver";
import { soundEngine } from "../assets/sound-engine";

interface FormationStagePanelProps {
  readonly formation: FormationType;
  readonly slotGenerals: ReadonlyArray<PlayerGeneralEntity | null>;
  readonly onChangeFormation: (f: FormationType) => void;
  readonly onSelectSlot: (slotIdx: 0 | 1 | 2) => void;
}

/**
 * 《삼국지: 천하결전》 공식 8대 진형 3×2 격자 배치도
 * - 좌측: 일자진·기형진·안형진·방원진·추행진·어린진·구행진·언월진 8종 리스트
 * - 중앙: 전열/후열 3×2 격자 + 장수별 실시간 피격률(%) 표시
 * - 우측: 진형 특성(전열/후열 버프) + 즉시 적용 버튼
 */
export function FormationStagePanel({
  formation,
  slotGenerals,
  onChangeFormation,
  onSelectSlot,
}: FormationStagePanelProps) {
  const [selectedOfficialId, setSelectedOfficialId] = useState<OfficialFormationId>(
    () => LEGACY_TO_OFFICIAL_FORMATION[formation] ?? "LINE"
  );

  useEffect(() => {
    const mapped = LEGACY_TO_OFFICIAL_FORMATION[formation];
    if (mapped && OFFICIAL_TO_LEGACY_FORMATION[selectedOfficialId] !== formation) {
      setSelectedOfficialId(mapped);
    }
  }, [formation, selectedOfficialId]);

  const activeSpec = resolveOfficialFormation(selectedOfficialId);
  const combatMult = evaluateOfficialFormationCombatMult(selectedOfficialId);
  const activeLegacyId = OFFICIAL_TO_LEGACY_FORMATION[selectedOfficialId];
  const isEquipped = activeLegacyId === formation;

  // 천하결전 공식 진영 시너지 (동일 진영 2인 +5% / 3인 +10%) 및 부대 내 선공 행동 순서 산출
  const factionCounts = new Map<string, number>();
  for (const pg of slotGenerals) {
    if (!pg) continue;
    factionCounts.set(pg.general.faction, (factionCounts.get(pg.general.faction) ?? 0) + 1);
  }
  let topFaction: string | null = null;
  let topFactionCount = 0;
  for (const [fac, cnt] of factionCounts.entries()) {
    if (cnt > topFactionCount) {
      topFaction = fac;
      topFactionCount = cnt;
    }
  }
  const factionBonusPct = topFactionCount >= 3 ? 10 : topFactionCount === 2 ? 5 : 0;
  const factionLabelMap: Record<string, string> = {
    WEI: "위(魏)",
    SHU: "촉(蜀)",
    WU: "오(吳)",
    QUN: "군웅",
  };
  const initiativeRankBySlot = new Map<number, number>();
  const initiativeOrder = slotGenerals
    .map((pg, idx) => ({
      idx,
      name: pg?.general.name ?? "",
      speed: pg ? pg.general.speed + (pg.bonusSpeed ?? 0) : -1,
      hasGeneral: Boolean(pg),
    }))
    .filter((item) => item.hasGeneral)
    .sort((a, b) => b.speed - a.speed || a.idx - b.idx);
  initiativeOrder.forEach((item, orderIdx) => {
    initiativeRankBySlot.set(item.idx, orderIdx + 1);
  });

  const renderGridRow = (row: "FRONT" | "BACK") => (
    <div className="grid grid-cols-3 gap-1.5">
      {([0, 1, 2] as const).map((col) => {
        const slotIdx = activeSpec.slots.findIndex((s) => s.row === row && s.col === col);
        if (slotIdx === -1) {
          return (
            <div
              key={`${row}-${col}`}
              className="flex h-[74px] items-center justify-center rounded-[3px] border border-dashed border-[#4A5B6E]/35 bg-[#121820]/45 text-[9px] text-[#607285]"
            >
              빈 칸
            </div>
          );
        }
        const slotSpec = activeSpec.slots[slotIdx];
        const pg = slotGenerals[slotIdx] ?? null;
        const portraitUrl = pg ? resolveGeneralPortraitUrl(pg.general) : null;
        const isFactionLinked = Boolean(pg && factionBonusPct > 0 && pg.general.faction === topFaction);
        const initRank = initiativeRankBySlot.get(slotIdx);
        return (
          <button
            key={`${row}-${col}`}
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onSelectSlot(slotIdx as 0 | 1 | 2);
            }}
            className={`group relative flex h-[86px] flex-col items-center justify-center gap-0.5 rounded-[3px] border px-1 py-1.5 transition ${
              isFactionLinked
                ? "border-emerald-300/90 bg-[#1B2A26]/92 shadow-[0_0_10px_rgba(52,211,153,0.28)] hover:border-emerald-200"
                : slotIdx === 0
                  ? "border-[#E8CFA0]/85 bg-[#262015]/90 hover:border-[#FFF2CF]"
                  : "border-[#5D7086]/75 bg-[#19232F]/90 hover:border-[#DFC186]/80"
            }`}
          >
            {initRank && (
              <span className="absolute left-1 top-0.5 rounded bg-sky-950/90 px-1 py-px font-mono text-[7.5px] font-black leading-none text-sky-200">
                {initRank}선공
              </span>
            )}
            <span className="absolute right-1 top-0.5 rounded bg-black/70 px-1 py-px text-[7.5px] font-bold leading-none text-amber-200">
              {row === "FRONT" ? "전열" : "후열"}
            </span>
            <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-full border border-[#DFC186]/85 bg-[#1E293B] shadow">
              {portraitUrl ? (
                <div
                  role="img"
                  aria-label={pg?.general.name ?? "무장"}
                  className="h-full w-full bg-no-repeat"
                  style={{
                    backgroundImage: `url("${portraitUrl}")`,
                    backgroundPosition: "50% 24%",
                    backgroundSize: "cover",
                  }}
                />
              ) : (
                <span className="flex h-full w-full items-center justify-center text-[10px] font-bold text-[#9EB0C4]">
                  {pg ? pg.general.name.slice(0, 1) : "+"}
                </span>
              )}
            </div>
            <span className="max-w-full truncate text-[9.5px] font-bold leading-tight text-[#F2E7CE]">
              {pg ? pg.general.name : slotIdx === 0 ? "주장" : `부장${slotIdx}`}
            </span>
            <span className="font-mono text-[8.5px] font-bold leading-none text-amber-300">
              피격률 {slotSpec.hitRatePct}%
            </span>
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="rounded-[4px] border border-[#BDA06E]/55 bg-gradient-to-b from-[#232D3A]/95 via-[#1B232E]/98 to-[#131922] p-2.5">
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
        {/* 좌측: 8대 진형 리스트 */}
        <div className="grid grid-cols-4 gap-1 sm:col-span-3 sm:grid-cols-1">
          {OFFICIAL_FORMATIONS_8.map((f) => {
            const selected = f.id === selectedOfficialId;
            const equipped = OFFICIAL_TO_LEGACY_FORMATION[f.id] === formation && selected;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setSelectedOfficialId(f.id);
                  onChangeFormation(OFFICIAL_TO_LEGACY_FORMATION[f.id]);
                }}
                className={`flex items-center justify-between rounded-[2px] border px-2 py-1 text-[11px] font-bold transition ${
                  selected
                    ? "border-[#E8CFA0] bg-gradient-to-r from-[#5B492A]/90 to-[#3A2E1A]/90 text-[#FFF5D6]"
                    : "border-[#425265]/60 bg-[#151C25] text-[#A8B8C9] hover:border-[#BDA06E]/60 hover:text-white"
                }`}
              >
                <span className="truncate">{f.name}</span>
                {equipped && <Check className="h-3 w-3 shrink-0 text-emerald-400" />}
              </button>
            );
          })}
        </div>

        {/* 중앙: 전열/후열 3×2 격자 배치도 */}
        <div className="flex flex-col justify-between rounded-[3px] border border-[#435263]/55 bg-[#111720]/85 p-2 sm:col-span-5">
          <div className="mb-1.5 text-center">
            <div className="text-[11px] font-black tracking-wide text-[#F3E2BA]">전열</div>
            <div className="text-[9px] text-[#9AB0C6]">전열의 병력 감소 시 피격률이 감소합니다</div>
          </div>

          <div className="space-y-1.5">
            {renderGridRow("FRONT")}
            <div className="border-t border-dashed border-[#6E8096]/40" />
            {renderGridRow("BACK")}
          </div>

          <div className="mt-1.5 text-center text-[10.5px] font-black tracking-wide text-[#9AB0C6]">
            후열
          </div>
        </div>

        {/* 우측: 진형 특성 & 전투 배율 */}
        <div className="flex flex-col justify-between rounded-[3px] border border-[#5B4D33]/65 bg-[#171D26]/95 p-2.5 sm:col-span-4">
          <div>
            <div className="flex items-center justify-between border-b border-white/10 pb-1.5">
              <span className="text-xs font-black text-[#F5E0AF]">{activeSpec.name}</span>
              <span className="rounded bg-amber-950/80 px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-amber-200">
                전{activeSpec.frontCount}·후{activeSpec.backCount}
              </span>
            </div>
            <div className="mt-2 text-[10px] font-bold text-[#9AB0C6]">진형 특성</div>
            <p className="mt-1 text-[11px] leading-relaxed font-semibold text-[#F6EBD2]">
              {activeSpec.description}
            </p>
            <div className="mt-2.5 grid grid-cols-2 gap-1 text-center font-mono text-[10px]">
              <div className="rounded bg-rose-950/55 px-1.5 py-1 text-rose-200">
                공격 ×{combatMult.offenseMult.toFixed(2)}
              </div>
              <div className="rounded bg-sky-950/55 px-1.5 py-1 text-sky-200">
                방어 ×{combatMult.defenseMult.toFixed(2)}
              </div>
            </div>
            <div className="mt-2 space-y-1 rounded border border-white/10 bg-black/35 px-2 py-1.5 text-[9.5px]">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">진영 시너지</span>
                <span className={factionBonusPct > 0 ? "font-black text-emerald-300" : "text-slate-500"}>
                  {factionBonusPct > 0 && topFaction
                    ? `✨ ${factionLabelMap[topFaction] ?? topFaction} ${topFactionCount}인 (+${factionBonusPct}%)`
                    : "미발동 (동일 진영 2인+ 필요)"}
                </span>
              </div>
              {initiativeOrder.length > 0 && (
                <div className="truncate text-sky-200">
                  ⚡ 선공: {initiativeOrder.map((o) => `${o.name}(${o.speed})`).join(" → ")}
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onChangeFormation(activeLegacyId);
            }}
            className={`mt-2.5 w-full rounded-[3px] border py-1.5 text-xs font-black transition ${
              isEquipped
                ? "border-emerald-400/70 bg-emerald-950/75 text-emerald-200"
                : "border-[#E8CFA0] bg-gradient-to-r from-[#8E6F36] via-[#B48E48] to-[#8E6F36] text-[#1A1308] hover:brightness-110"
            }`}
          >
            {isEquipped ? "✓ 사용 중" : "사용"}
          </button>
        </div>
      </div>
    </div>
  );
}
