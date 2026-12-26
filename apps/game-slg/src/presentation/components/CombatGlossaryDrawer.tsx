"use client";

import { useEffect, useState } from "react";
import { BookOpen, Moon, Shield, Swords, X } from "lucide-react";
import {
  COMBAT_STATUS_GLOSSARY,
  evaluateTwoStageNightPhase,
  RECOMMENDED_GENERAL_LEVEL_BY_TILE,
  TACTIC_TRIGGER_ORDER,
} from "@/domain/services/cheongyeol-combat-glossary";
import {
  ADVANCED_TROOP_UNLOCK,
  doesZeroTurnDebuffTriggerForAttacker,
  FIELD_MOVEMENT_AND_RECRUIT_TIPS,
  OFFICIAL_ADVANCED_TROOPS,
  OFFICIAL_COMMON_MASTERIES,
  OFFICIAL_FACTION_TACTICS,
  W2_ENGAGEMENT_TIMELINE,
} from "@/domain/services/cheongyeol-advanced-troops";
import { soundEngine } from "../assets/sound-engine";
import { PioneeringDifficultyTableTab } from "./PioneeringDifficultyTableTab";

export type CombatGlossaryTabId = "ORDER" | "STATUS" | "NIGHT" | "TROOPS" | "PIONEER";

interface CombatGlossaryDrawerProps {
  readonly open: boolean;
  readonly defaultTab?: CombatGlossaryTabId;
  readonly onClose: () => void;
}

/**
 * Sprint 44 · 71 · 72: 공식 카페 #1269 · #1430 · #4556 전투 규칙·상태이상·야간보호·개척 난이도표 사전
 */
export function CombatGlossaryDrawer({ open, defaultTab = "ORDER", onClose }: CombatGlossaryDrawerProps) {
  const [tab, setTab] = useState<CombatGlossaryTabId>(defaultTab);

  useEffect(() => {
    if (open) {
      setTab(defaultTab);
    }
  }, [open, defaultTab]);

  if (!open) return null;

  const debuffs = COMBAT_STATUS_GLOSSARY.filter((t) => t.category === "DEBUFF");
  const buffs = COMBAT_STATUS_GLOSSARY.filter((t) => t.category === "BUFF");
  const kstHour = (new Date().getUTCHours() + 9) % 24;
  const currentNight = evaluateTwoStageNightPhase(kstHour);
  const stage1 = evaluateTwoStageNightPhase(1);
  const stage2 = evaluateTwoStageNightPhase(3);

  return (
    <div className="pointer-events-auto fixed inset-0 z-[140] flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm">
      <div className="slg-frame flex max-h-[86vh] w-full max-w-3xl flex-col overflow-hidden rounded-[4px] border border-[#D4AF37]/70 bg-[#101722] shadow-[0_24px_64px_rgba(0,0,0,0.92)]">
        <div className="flex items-center justify-between border-b border-[#BDA06E]/35 bg-[#18212E] px-4 py-2.5">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-amber-300" />
            <h3 className="text-sm font-black text-[#FFF3D1]">
              전투 규칙 · 상태이상 · 야간보호 사전 (#1269 · #1430)
            </h3>
          </div>
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onClose();
            }}
            className="rounded p-1 text-[#C4A874] hover:bg-slate-800 hover:text-white"
            aria-label="전투 사전 닫기"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* 탭 바 */}
        <div className="flex flex-wrap gap-1.5 border-b border-slate-700/70 bg-[#131B26] px-4 py-2 text-xs">
          {(
            [
              ["ORDER", "⚔️ 발동 순서 · 능력치"],
              ["STATUS", "🌀 이상 상태(11) · 버프(8)"],
              ["NIGHT", "🌙 2단계 야간보호 · 권장 레벨"],
              ["TROOPS", "🛡️ 고급 병종(8) · 전장 팁 · 0턴 공식"],
              ["PIONEER", "📊 토지 개척 난이도표 (#4556)"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setTab(key);
              }}
              className={`rounded border px-2.5 py-1 font-black transition ${
                tab === key
                  ? "border-amber-300 bg-amber-500/25 text-amber-100"
                  : "border-slate-600/70 bg-slate-900/70 text-slate-300 hover:text-white"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-4 text-xs">
          {tab === "ORDER" && (
            <>
              <div className="rounded border border-amber-400/45 bg-[#151E2B] p-3">
                <div className="mb-2 flex items-center gap-1.5 font-black text-amber-200">
                  <Swords className="h-4 w-4" />
                  <span>전법 발동 순서 (1단계 → 5단계)</span>
                </div>
                <div className="space-y-1.5">
                  {TACTIC_TRIGGER_ORDER.map((step) => (
                    <div
                      key={step.order}
                      className="flex flex-wrap items-center gap-2 rounded border border-slate-700/70 bg-[#0E151F] px-2.5 py-1.5"
                    >
                      <span className="rounded bg-amber-500/25 px-1.5 py-0.5 font-mono text-[11px] font-black text-amber-200">
                        {step.order}
                      </span>
                      <span className="font-black text-[#FFF3D1]">{step.type}</span>
                      <span className="rounded bg-sky-950/80 px-1.5 py-0.5 text-[10.5px] font-bold text-sky-200">
                        {step.timing}
                      </span>
                      <span className="text-[11px] text-slate-300">{step.note}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div className="rounded border border-slate-700/80 bg-[#151E2B] p-3">
                  <div className="mb-1.5 font-black text-emerald-200">4대 핵심 능력치 역할</div>
                  <ul className="space-y-1 text-[11.5px] text-slate-200">
                    <li>· <strong>무력</strong>: 주는 병기 피해 증가</li>
                    <li>· <strong>지력</strong>: 치유량 · 책략 피해 · 받는 책략 피해 경감</li>
                    <li>· <strong>통솔</strong>: 받는 병기 피해 및 책략 피해 경감</li>
                    <li>· <strong>선공(속도)</strong>: 매 턴 무장 행동 순서 결정</li>
                  </ul>
                </div>
                <div className="rounded border border-slate-700/80 bg-[#151E2B] p-3">
                  <div className="mb-1.5 flex items-center gap-1 font-black text-sky-200">
                    <Shield className="h-3.5 w-3.5" />
                    <span>4병종 상성 & 전법 슬롯</span>
                  </div>
                  <p className="font-bold text-amber-200">방패병 &gt; 궁병 &gt; 창병 &gt; 기병 &gt; 방패병</p>
                  <p className="mt-1.5 text-[11px] text-slate-300">
                    · 전법 슬롯: 무장 <strong>Lv.10 / Lv.20</strong> 해금 (초보자 48h 초기화 무료, 이후 주 10회 무료)
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-300">
                    · 병법 3슬롯: <strong>Lv.25(1만) / Lv.30(3만) / Lv.35(5만 동전)</strong> · 3회마다 전용 병법 천장
                  </p>
                </div>
              </div>
            </>
          )}

          {tab === "STATUS" && (
            <div className="space-y-3">
              <div>
                <h4 className="mb-1.5 font-black text-rose-300">이상 상태 (디버프 · 제어 11종)</h4>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {debuffs.map((d) => (
                    <div
                      key={d.id}
                      className="rounded border border-rose-500/35 bg-[#18151D] px-2.5 py-1.5"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-black text-rose-100">{d.name}</span>
                        <span className="rounded bg-rose-950/80 px-1.5 py-0.5 font-mono text-[10px] font-black text-rose-200">
                          {d.statBadge}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[10.5px] leading-snug text-slate-300">{d.description}</p>
                    </div>
                  ))}
                </div>
              </div>
              <div>
                <h4 className="mb-1.5 font-black text-emerald-300">전투 버프 · 특수 메커니즘 (8종)</h4>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {buffs.map((b) => (
                    <div
                      key={b.id}
                      className="rounded border border-emerald-500/35 bg-[#121D1A] px-2.5 py-1.5"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-black text-emerald-100">{b.name}</span>
                        <span className="rounded bg-emerald-950/80 px-1.5 py-0.5 font-mono text-[10px] font-black text-emerald-200">
                          {b.statBadge}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[10.5px] leading-snug text-slate-300">{b.description}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === "NIGHT" && (
            <div className="space-y-3">
              <div className="rounded border border-indigo-400/50 bg-indigo-950/40 px-3 py-2 text-indigo-100">
                <div className="flex items-center gap-1.5 font-black">
                  <Moon className="h-4 w-4 text-indigo-300" />
                  <span>
                    현재 KST {String(kstHour).padStart(2, "0")}시 기준: {currentNight.label} ({currentNight.windowLabel})
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-indigo-200">{currentNight.summary}</p>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {[stage1, stage2].map((st) => (
                  <div
                    key={st.stage}
                    className="rounded border border-slate-700/80 bg-[#151E2B] p-3"
                  >
                    <div className="font-black text-amber-200">
                      {st.label} ({st.windowLabel})
                    </div>
                    <ul className="mt-1.5 space-y-1 text-[11px] text-slate-200">
                      {st.rules.map((r) => (
                        <li key={r}>· {r}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>

              <div className="rounded border border-slate-700/80 bg-[#151E2B] p-3">
                <div className="mb-1.5 font-black text-[#FFF3D1]">
                  토지 레벨별 권장 무장 레벨 & 번영도 (#1430)
                </div>
                <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-7">
                  {RECOMMENDED_GENERAL_LEVEL_BY_TILE.map((row) => (
                    <div
                      key={row.tileLevel}
                      className="rounded border border-slate-700 bg-[#0E151F] p-1.5 text-center"
                    >
                      <div className="font-black text-amber-200">Lv.{row.tileLevel}</div>
                      <div className="text-[10.5px] font-bold text-emerald-300">무장 {row.generalLevel}+</div>
                      <div className="font-mono text-[9.5px] text-slate-400">+{row.prosperity}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === "TROOPS" && (
            <div className="space-y-3">
              <div className="rounded border border-amber-400/45 bg-[#151E2B] p-3">
                <div className="flex flex-wrap items-center justify-between gap-1 font-black text-amber-200">
                  <span>🛡️ 8대 고급 병종 진급 & 전용 정통 (#3669)</span>
                  <span className="font-mono text-[10px] text-slate-300">
                    진급 Lv.{ADVANCED_TROOP_UNLOCK.promotionMinLevel}+ ({ADVANCED_TROOP_UNLOCK.promotionCopperCost.toLocaleString()}동전) · 정통 Lv.{ADVANCED_TROOP_UNLOCK.masteryMinLevel}+ ({ADVANCED_TROOP_UNLOCK.masteryCopperCost.toLocaleString()}동전) · 병부 최대 {ADVANCED_TROOP_UNLOCK.maxExtraTroopTalliesPerGeneral}종
                  </span>
                </div>
                <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {OFFICIAL_ADVANCED_TROOPS.map((tr) => (
                    <div key={tr.id} className="rounded border border-slate-700/75 bg-[#0E151F] p-2">
                      <div className="flex items-center justify-between">
                        <span className="font-black text-[#FFF3D1]">{tr.name}</span>
                        <span className="rounded bg-emerald-950/80 px-1.5 py-0.5 text-[10px] font-bold text-emerald-200">
                          특성: {tr.passiveTrait} · 전용: {tr.exclusiveMastery}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[10.5px] text-slate-300">{tr.combatBonusSummary}</p>
                    </div>
                  ))}
                </div>
                <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                  {OFFICIAL_COMMON_MASTERIES.map((cat) => (
                    <div key={cat.baseTroop} className="rounded border border-slate-700/60 bg-[#0E151F] p-1.5 text-[10px]">
                      <div className="font-bold text-sky-200">{cat.troopLabel} 일반 정통 5종</div>
                      <p className="mt-0.5 text-slate-400">{cat.commonMasteries.join(" · ")}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div className="rounded border border-sky-400/40 bg-[#151E2B] p-3">
                  <div className="mb-1.5 font-black text-sky-200">🧭 이동 · 주둔 · 위탁 징병 실전 팁 (#3028)</div>
                  <div className="space-y-1.5">
                    {FIELD_MOVEMENT_AND_RECRUIT_TIPS.map((tip) => (
                      <div key={tip.id} className="rounded border border-slate-700/70 bg-[#0E151F] p-2">
                        <div className="text-[11px] font-black text-[#FFF3D1]">{tip.title}</div>
                        <p className="mt-0.5 text-[10.5px] text-slate-300">{tip.detail}</p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="rounded border border-purple-400/40 bg-[#151E2B] p-3">
                    <div className="mb-1 font-black text-purple-200">⏱️ 0턴 버프·디버프 해제 공식 (#2096)</div>
                    <p className="text-[11px] leading-snug text-slate-200">
                      모든 버프·디버프는 <strong>[대상 본인의 행동 직전]</strong>에 해제됩니다.{" "}
                      {doesZeroTurnDebuffTriggerForAttacker({ attackerInitiative: 190, targetInitiative: 150 }).explanation}
                    </p>
                  </div>
                  <div className="rounded border border-emerald-400/40 bg-[#151E2B] p-3">
                    <div className="mb-1 font-black text-emerald-200">⚔️ 1시드 전장 3대 메타 상성 (유튜브 실전 검증)</div>
                    <ul className="space-y-1 text-[10.5px] text-slate-200">
                      <li>· <strong>추격덱(마운록/하후연·장료·마등)</strong> → 액티브·화공·신화창 제압</li>
                      <li>· <strong>반격덱(조조·전위·조인 인왕창 + 병부 창병)</strong> → 추격덱 확실한 카운터</li>
                      <li>· <strong>신화창(강유·SP제갈량·유비 + 공성계)</strong> → 원소육·액티브덱 상성 우세</li>
                    </ul>
                  </div>
                </div>
              </div>

              {/* #5413 4대 진영 전법 & #5412 W2 교전 타임라인 */}
              <div className="rounded border border-amber-400/45 bg-[#151E2B] p-3">
                <div className="mb-1.5 font-black text-amber-200">
                  ⚡ 4대 진영 전법 &amp; 이적령(진영 변환) (#5413)
                </div>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {Object.values(OFFICIAL_FACTION_TACTICS).map((ft) => (
                    <div key={ft.faction} className="rounded border border-slate-700/75 bg-[#0E151F] p-2">
                      <div className="flex items-center justify-between">
                        <span className="font-black text-[#FFF3D1]">
                          [{ft.factionKr}] {ft.name}
                        </span>
                        <span className="font-mono text-[9.5px] text-amber-300">
                          {ft.kind} {ft.triggerRatePct}%
                        </span>
                      </div>
                      <p className="mt-0.5 text-[10px] leading-snug text-slate-300">{ft.summary}</p>
                      <p className="mt-0.5 text-[9.5px] text-sky-300">핵심 조합: {ft.recommendedCore}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded border border-cyan-400/40 bg-[#151E2B] p-3">
                <div className="mb-1.5 font-black text-cyan-200">
                  📅 W2 교전 단계 타임라인 · 관문·권장 레벨·이적령 해금 (#5412)
                </div>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                  {W2_ENGAGEMENT_TIMELINE.map((step) => (
                    <div key={step.dayLabel} className="rounded border border-slate-700/75 bg-[#0E151F] p-2">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[11px] font-black text-amber-200">{step.dayLabel}</span>
                        <span className="text-[9.5px] font-bold text-emerald-300">{step.recommendedSquadLevels}</span>
                      </div>
                      <p className="mt-1 text-[10px] font-bold text-slate-100">{step.gateStage}</p>
                      <p className="mt-0.5 text-[10px] text-sky-200">해금: {step.unlockState}</p>
                      <p className="mt-0.5 text-[9.5px] text-slate-400">팁: {step.tacticalTip}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === "PIONEER" && <PioneeringDifficultyTableTab />}
        </div>
      </div>
    </div>
  );
}
