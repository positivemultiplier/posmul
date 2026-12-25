"use client";

import { useState } from "react";
import { BookOpen, CheckCircle2, Shield, Swords } from "lucide-react";
import type { TroopType } from "@/domain/value-objects/troop-type";
import {
  evaluateBattleDrillAttempt,
  OFFICIAL_BATTLE_DRILL_STAGES,
  OFFICIAL_ROMANCE_EVENTS,
  OFFICIAL_STRATEGY_BOARD_CARDS,
} from "@/domain/services/cheongyeol-battle-drill-and-strategy";
import { soundEngine } from "../assets/sound-engine";

const TROOP_CHOICES: ReadonlyArray<{ readonly id: TroopType; readonly label: string }> = [
  { id: "CAVALRY", label: "기병" },
  { id: "SPEAR", label: "창병" },
  { id: "SHIELD", label: "방패병" },
  { id: "ARCHER", label: "궁병" },
];

const FORMATION_CHOICES = ["일자진", "기형진", "안형진", "방원진", "추행진", "어린진", "구행진", "언월진"];

/**
 * 《삼국지: 천하결전》 공식 사창점병(병력 지휘 1~10장) · 군략대(전략 카드 6종) · 연의(역사 사건 4종) 패널
 */
export function BattleDrillAndStrategyPanel() {
  const [subTab, setSubTab] = useState<"DRILL" | "STRATEGY" | "ROMANCE">("DRILL");
  const [selectedChapter, setSelectedChapter] = useState<number>(1);
  const [playerTroop, setPlayerTroop] = useState<TroopType>("CAVALRY");
  const [playerFormation, setPlayerFormation] = useState<string>("추행진");
  const [clearedChapters, setClearedChapters] = useState<number[]>([]);
  const [drillMsg, setDrillMsg] = useState<string | null>(null);
  const [activeStratId, setActiveStratId] = useState<string>(OFFICIAL_STRATEGY_BOARD_CARDS[0]!.id);

  const stage =
    OFFICIAL_BATTLE_DRILL_STAGES.find((s) => s.chapter === selectedChapter) ??
    OFFICIAL_BATTLE_DRILL_STAGES[0]!;

  const handleAttempt = () => {
    const res = evaluateBattleDrillAttempt({
      chapter: stage.chapter,
      playerTroop,
      playerFormation,
    });
    setDrillMsg(res.feedback);
    if (res.cleared) {
      soundEngine.playFanfare(false);
      setClearedChapters((prev) => (prev.includes(stage.chapter) ? prev : [...prev, stage.chapter]));
    } else {
      soundEngine.playClick();
    }
  };

  return (
    <div className="space-y-3 rounded-[3px] border border-[#BDA06E]/45 bg-[#121923] p-3 text-[11px]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#465567]/50 pb-2">
        <span className="flex items-center gap-1.5 font-black text-[#F0D395]">
          <Swords className="h-4 w-4" />
          천하결전 공식 사창점병(1~10장) · 군략대(전략 카드) · 연의 사건
        </span>
        <div className="flex gap-1">
          {(
            [
              { id: "DRILL", label: `사창점병 (${clearedChapters.length}/10)` },
              { id: "STRATEGY", label: "군략대 6종" },
              { id: "ROMANCE", label: "연의 사건 4종" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`rounded-[2px] px-2.5 py-1 text-[10px] font-bold ${
                subTab === t.id ? "tactics-btn-gold" : "border border-[#465567] text-slate-300"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {subTab === "DRILL" && (
        <div className="space-y-2.5">
          <div className="flex flex-wrap gap-1">
            {OFFICIAL_BATTLE_DRILL_STAGES.map((st) => {
              const cleared = clearedChapters.includes(st.chapter);
              const active = st.chapter === stage.chapter;
              return (
                <button
                  key={st.chapter}
                  type="button"
                  onClick={() => setSelectedChapter(st.chapter)}
                  className={`inline-flex items-center gap-0.5 rounded border px-2 py-1 text-[10px] font-bold ${
                    active
                      ? "border-[#F0D395] bg-[#242E3D] text-[#FFF7E2]"
                      : cleared
                        ? "border-emerald-400/50 bg-emerald-950/40 text-emerald-200"
                        : "border-[#465567]/60 bg-[#151D27] text-slate-300"
                  }`}
                >
                  {cleared && <CheckCircle2 className="h-3 w-3 text-emerald-300" />}
                  {st.chapter}장
                </button>
              );
            })}
          </div>

          <div className="rounded border border-[#465567]/60 bg-[#151D27] p-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-black text-[#FFF7E2]">
                {stage.title} — 적장 {stage.enemyCommander} ({stage.enemyTroop} · {stage.enemyFormation})
              </span>
              <span className="font-mono text-[10px] text-amber-300">
                보상: 황금 +{stage.rewardGold} · 동전 +{stage.rewardCopper.toLocaleString()} · {stage.rewardBookLabel}
              </span>
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-2">
              <select
                value={playerTroop}
                onChange={(e) => setPlayerTroop(e.target.value as TroopType)}
                className="rounded border border-[#465567] bg-[#1A2330] px-2 py-1 text-[10.5px] text-white"
              >
                {TROOP_CHOICES.map((c) => (
                  <option key={c.id} value={c.id}>
                    아군 병종: {c.label}
                  </option>
                ))}
              </select>
              <select
                value={playerFormation}
                onChange={(e) => setPlayerFormation(e.target.value)}
                className="rounded border border-[#465567] bg-[#1A2330] px-2 py-1 text-[10.5px] text-white"
              >
                {FORMATION_CHOICES.map((f) => (
                  <option key={f} value={f}>
                    아군 진형: {f}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleAttempt}
                className="tactics-btn-gold rounded-[2px] px-3 py-1 text-[10.5px] font-black"
              >
                전술 돌파 도전
              </button>
            </div>
            {drillMsg && <p className="mt-2 text-[10.5px] font-semibold text-emerald-300">{drillMsg}</p>}
          </div>
        </div>
      )}

      {subTab === "STRATEGY" && (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {OFFICIAL_STRATEGY_BOARD_CARDS.map((card) => {
            const on = activeStratId === card.id;
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setActiveStratId(card.id);
                }}
                className={`rounded border p-2.5 text-left transition ${
                  on
                    ? "border-[#F0D395] bg-[#222B38] text-[#FFF7E2]"
                    : "border-[#465567]/60 bg-[#151D27] text-slate-300"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1 font-bold">
                    <Shield className="h-3.5 w-3.5 text-amber-300" /> {card.name}
                  </span>
                  <span className="font-mono text-[9.5px] text-slate-400">쿨 {card.cooldownHours}h</span>
                </div>
                <p className="mt-1 text-[10px] leading-snug">{card.effectText}</p>
              </button>
            );
          })}
        </div>
      )}

      {subTab === "ROMANCE" && (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {OFFICIAL_ROMANCE_EVENTS.map((ev) => (
            <div key={ev.id} className="rounded border border-[#465567]/60 bg-[#151D27] p-2.5">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1 font-black text-[#FFF7E2]">
                  <BookOpen className="h-3.5 w-3.5 text-[#F0D395]" /> [{ev.eraLabel}] {ev.title}
                </span>
                <span className="font-mono text-[10px] text-amber-300">+{ev.rewardGold} 황금</span>
              </div>
              <p className="mt-1 text-[10px] text-emerald-300">{ev.buffSummary}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
