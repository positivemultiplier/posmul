"use client";

import { useState } from "react";
import { Compass, Crown, Hammer, Sparkles } from "lucide-react";
import {
  CASTLE_UPGRADE_PRIORITY,
  recommendCoexistingS1Decks,
  S1_PIONEERING_TIMELINE,
  S1_TOP_GENERALS_USAGE,
  S1_TOP_TACTICS_USAGE,
} from "@/domain/services/cheongyeol-s1-meta-and-pioneering";

interface S1MetaAndPioneeringPanelProps {
  readonly ownedGeneralNames?: ReadonlyArray<string>;
}

/**
 * 《삼국지: 천하결전》 공식 S1 0~1티어 공존덱 추천 · 1~4일차 개척 로드맵 · 내정 전각 업그레이드 우선순위 패널
 */
export function S1MetaAndPioneeringPanel({
  ownedGeneralNames = ["유비", "관우", "장비", "조조", "주유"],
}: S1MetaAndPioneeringPanelProps) {
  const [subTab, setSubTab] = useState<"PIONEER" | "TIER" | "CASTLE">("PIONEER");
  const recommended = recommendCoexistingS1Decks(ownedGeneralNames);

  return (
    <div className="space-y-3 rounded-[3px] border border-[#BDA06E]/45 bg-[#121923] p-3 text-[11px]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#465567]/50 pb-2">
        <span className="flex items-center gap-1.5 font-black text-[#F0D395]">
          <Sparkles className="h-4 w-4" />
          천하결전 S1 개척 1~4일차 · 0~1티어 공존덱 · 내정 우선순위
        </span>
        <div className="flex gap-1">
          {(
            [
              { id: "PIONEER", label: "1~4일차 개척", icon: Compass },
              { id: "TIER", label: "S1 티어/공존덱", icon: Crown },
              { id: "CASTLE", label: "내정 업그레이드", icon: Hammer },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`inline-flex items-center gap-1 rounded-[2px] px-2 py-1 text-[10px] font-bold ${
                  subTab === t.id ? "tactics-btn-gold" : "border border-[#465567] text-slate-300"
                }`}
              >
                <Icon className="h-3 w-3" /> {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {subTab === "PIONEER" && (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {S1_PIONEERING_TIMELINE.map((step) => (
            <div key={step.day} className="rounded border border-[#465567]/60 bg-[#151D27] p-2.5">
              <div className="flex items-center justify-between gap-1">
                <span className="font-black text-[#FFF7E2]">{step.title}</span>
                <span className="rounded bg-amber-950/70 px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-amber-200">
                  {step.targetLandLevel}
                </span>
              </div>
              <p className="mt-1 font-mono text-[10px] text-emerald-300">권장 병력: {step.recommendedTroops}</p>
              <ul className="mt-1.5 space-y-0.5 text-[10px] text-slate-300">
                {step.keyChecklist.map((line) => (
                  <li key={line}>• {line}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}

      {subTab === "TIER" && (
        <div className="space-y-2.5">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {recommended.map(({ deck, ownedCount, missingGenerals }) => (
              <div key={deck.id} className="rounded border border-[#465567]/60 bg-[#151D27] p-2.5">
                <div className="flex items-center justify-between gap-1">
                  <span className="font-black text-[#FFF7E2]">
                    <span className="mr-1 rounded bg-amber-900/70 px-1 py-0.5 text-[9px] text-amber-200">
                      {deck.tier}
                    </span>
                    {deck.name}
                  </span>
                  <span className="font-mono text-[10px] text-emerald-300">보유 {ownedCount}/3</span>
                </div>
                <p className="mt-1 text-[10.5px] font-bold text-sky-200">
                  무장: {deck.generals.join(" · ")} ({deck.formationName})
                </p>
                <p className="mt-0.5 text-[10px] text-amber-200">핵심 전법: {deck.coreTactics.join(" · ")}</p>
                <p className="mt-0.5 text-[9.5px] text-slate-300">{deck.roleSummary}</p>
                {missingGenerals.length > 0 && (
                  <p className="mt-0.5 text-[9.5px] text-rose-300">미보유: {missingGenerals.join(", ")}</p>
                )}
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-3 rounded border border-[#465567]/40 bg-[#141B24] px-2.5 py-1.5 text-[10px] text-slate-300">
            <span>
              <strong className="text-[#F0D395]">S1 장수 출현 TOP:</strong>{" "}
              {S1_TOP_GENERALS_USAGE.slice(0, 6)
                .map((g) => `${g.name}(${g.usagePct}%)`)
                .join(" · ")}
            </span>
            <span>
              <strong className="text-[#F0D395]">필수 전법 TOP:</strong>{" "}
              {S1_TOP_TACTICS_USAGE.slice(0, 5)
                .map((t) => `${t.name}(${t.usagePct}%)`)
                .join(" · ")}
            </span>
          </div>
        </div>
      )}

      {subTab === "CASTLE" && (
        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
          {CASTLE_UPGRADE_PRIORITY.map((b) => (
            <div key={b.order} className="rounded border border-[#465567]/60 bg-[#151D27] p-2">
              <div className="flex items-center justify-between gap-1">
                <span className="font-bold text-[#FFF7E2]">
                  {b.order}. {b.name}
                </span>
                <span className="text-[9.5px] text-amber-300">{b.unlockNote}</span>
              </div>
              <p className="mt-0.5 text-[9.5px] leading-snug text-slate-300">{b.reason}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
