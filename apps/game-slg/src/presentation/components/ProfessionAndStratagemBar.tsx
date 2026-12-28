"use client";

import { useState } from "react";
import { X } from "lucide-react";
import {
  getProfessionById,
  PERSONAL_STRATAGEMS,
  SLG_PROFESSIONS,
  type PersonalStratagemId,
  type SlgProfessionId,
} from "@/domain/services/pioneering-rules";
import {
  getFieldSkillsForProfession,
  type ProfessionFieldSkillId,
} from "@/domain/services/profession-field-skills";
import { summarizeProfessionFieldSkillHud } from "@/domain/services/profession-skill-hud-policy";
import type { SmartResourcePreference } from "@/domain/services/cheongyeol-qol-depth";
import { soundEngine } from "../assets/sound-engine";
import { useSharedNowMs } from "../hooks/useSharedClock";

interface ProfessionAndStratagemBarProps {
  readonly professionId: SlgProfessionId | null;
  readonly stratagemCharges: Readonly<Record<PersonalStratagemId, number>>;
  readonly chargeBoostActive: boolean;
  readonly targetCoord: { readonly q: number; readonly r: number };
  readonly fieldSkillCooldowns: Readonly<Record<string, number>>;
  readonly replenishDeficitCount?: number;
  readonly onSelectProfession: (id: SlgProfessionId) => void;
  readonly onUseStratagem: (id: PersonalStratagemId) => void;
  readonly onCastFieldSkill: (id: ProfessionFieldSkillId) => void;
  readonly onAutoReplenishAll?: () => void;
  readonly onFindResourceTile?: (preferred: SmartResourcePreference) => void;
}

/**
 * 《삼국지: 천하결전》 6대 직업 선택 + 난세의 봉화 개인 계책 5종 퀵바
 */
export function ProfessionAndStratagemBar({
  professionId,
  stratagemCharges,
  chargeBoostActive,
  targetCoord,
  fieldSkillCooldowns,
  replenishDeficitCount = 0,
  onSelectProfession,
  onUseStratagem,
  onCastFieldSkill,
  onAutoReplenishAll,
  onFindResourceTile,
}: ProfessionAndStratagemBarProps) {
  const [openProfessionModal, setOpenProfessionModal] = useState(false);
  const [openStratagemMenu, setOpenStratagemMenu] = useState(false);
  const [openFieldSkillMenu, setOpenFieldSkillMenu] = useState(false);
  const [openResourceFinder, setOpenResourceFinder] = useState(false);
  const activeProf = getProfessionById(professionId);
  const fieldSkills = getFieldSkillsForProfession(professionId);
  const hasAnyRecordedCooldown = fieldSkills.some((sk) => (fieldSkillCooldowns[sk.id] ?? 0) > 0);
  const nowMs = useSharedNowMs(1000, hasAnyRecordedCooldown || openFieldSkillMenu);
  const fieldSkillHud = summarizeProfessionFieldSkillHud({
    fieldSkills,
    cooldowns: fieldSkillCooldowns,
    nowMs,
  });
  const totalChargesLeft = PERSONAL_STRATAGEMS.reduce(
    (sum, st) => sum + (stratagemCharges[st.id] ?? st.maxDailyCharges),
    0
  );

  const anyPopoverOpen = openStratagemMenu || openFieldSkillMenu || openResourceFinder;

  return (
    <>
      <div className={`pointer-events-auto fixed left-3 top-[102px] 2xl:top-[56px] ${anyPopoverOpen ? "z-[42]" : "z-[35]"} flex max-w-[calc(100vw-24px)] flex-col items-start gap-1.5`}>
        <div className="flex flex-wrap items-center gap-1 rounded-2xl border border-stone-700/55 bg-stone-950/78 px-1 py-0.5 shadow-xl backdrop-blur-md">
          {/* 6대 직업 선택 버튼 (초슬림 알약) */}
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setOpenProfessionModal(true);
            }}
            className={`flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11.5px] font-black shadow-lg backdrop-blur-md transition ${
              activeProf
                ? "border-amber-300/90 bg-amber-950/94 text-amber-50 hover:bg-amber-900/95"
                : "border-emerald-400/90 bg-emerald-950/94 text-emerald-50 hover:bg-emerald-900/95"
            }`}
            title={activeProf ? `${activeProf.name} (${activeProf.roleTag})` : "6대 직업 선택하기"}
          >
            <span>{activeProf ? activeProf.icon : "🧭"}</span>
            <span>{activeProf ? activeProf.name : "직업 선택"}</span>
          </button>

          {/* 개인 계책 5종 접이식 알약 (지도 시야 확보용 HUD 다이어트) */}
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setOpenFieldSkillMenu(false);
              setOpenResourceFinder(false);
              setOpenStratagemMenu((prev) => !prev);
            }}
            className={`flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11.5px] font-black shadow-lg backdrop-blur-md transition ${
              chargeBoostActive
                ? "border-cyan-300 bg-cyan-900/95 text-cyan-50"
                : openStratagemMenu
                  ? "border-amber-300 bg-amber-950/95 text-amber-50"
                  : "border-amber-300/60 bg-stone-950/92 text-amber-50 hover:border-amber-300/90"
            }`}
            title="난세의 봉화 개인 계책 5종 열기/닫기"
          >
            <span>⚡</span>
            <span>계책</span>
            <span className="rounded bg-amber-500/25 px-1 font-mono text-[9.5px] text-amber-200">
              {totalChargesLeft}
            </span>
          </button>

          {/* 6대 직업 2.5D 전장 직접 시전 알약 */}
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setOpenStratagemMenu(false);
              setOpenResourceFinder(false);
              if (!activeProf) {
                setOpenProfessionModal(true);
                return;
              }
              setOpenFieldSkillMenu((prev) => !prev);
            }}
            className={`flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11.5px] font-black shadow-lg backdrop-blur-md transition ${
              openFieldSkillMenu
                ? "border-sky-300 bg-sky-950/95 text-sky-50"
                : "border-sky-400/70 bg-stone-950/92 text-sky-50 hover:border-sky-300/90"
            }`}
            title="선택한 직업의 2.5D 전장 스킬·구조물 직접 시전"
          >
            <span>🎯</span>
            <span>직업 시전</span>
            {activeProf && fieldSkillHud.pillBadgeText && (
              <span
                className={`rounded px-1 font-mono text-[9.5px] ${
                  fieldSkillHud.readyCount > 0
                    ? "bg-emerald-500/25 text-emerald-200"
                    : "bg-amber-500/25 text-amber-200"
                }`}
              >
                {fieldSkillHud.pillBadgeText}
              </span>
            )}
          </button>

          {/* 《삼국지: 천하결전》 감부 편의성: 원클릭 전 부대 일괄 보충 (一键补兵) */}
          {onAutoReplenishAll && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onAutoReplenishAll();
              }}
              className={`flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11.5px] font-black shadow-lg backdrop-blur-md transition ${
                replenishDeficitCount > 0
                  ? "border-emerald-300/90 bg-emerald-950/94 text-emerald-50 hover:bg-emerald-900/95"
                  : "border-stone-500/65 bg-stone-950/92 text-stone-200 hover:border-emerald-400/75 hover:text-emerald-100"
              }`}
              title="예비병으로 대기 중인 모든 부대를 원클릭 일괄 보충 (一键补兵)"
            >
              <span>⚡</span>
              <span>일괄 보충</span>
              {replenishDeficitCount > 0 && (
                <span className="rounded bg-emerald-500/30 px-1 font-mono text-[9px] text-emerald-200">
                  -{replenishDeficitCount.toLocaleString()}
                </span>
              )}
            </button>
          )}

          {/* Sprint 36: 《삼국지: 천하결전》 스마트 자원지 탐색기 (土地搜索) */}
          {onFindResourceTile && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setOpenStratagemMenu(false);
                setOpenFieldSkillMenu(false);
                setOpenResourceFinder((prev) => !prev);
              }}
              className={`flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11.5px] font-black shadow-lg backdrop-blur-md transition ${
                openResourceFinder
                  ? "border-amber-300 bg-amber-950/95 text-amber-50"
                  : "border-amber-400/70 bg-stone-950/92 text-amber-50 hover:border-amber-300/95"
              }`}
              title="부족 자원 또는 지정 자원지 최단 안전 타일 자동 탐색 (土地搜索 · 단축키 F)"
            >
              <span>🔍</span>
              <span>탐색</span>
              <kbd className="hidden rounded bg-amber-500/25 px-1 font-mono text-[9.5px] text-amber-200 sm:inline">F</kbd>
            </button>
          )}
        </div>

        {/* Sprint 36: 스마트 자원지 탐색기 팝오버 */}
        {openResourceFinder && onFindResourceTile && (
          <div className="flex w-[240px] flex-col gap-1 rounded-xl border border-amber-400/45 bg-stone-950/95 p-2 shadow-2xl backdrop-blur-md">
            <div className="border-b border-white/10 pb-1 text-[10px] font-black text-amber-200">
              🔍 스마트 자원지 탐색 (안전 레벨 자동 필터)
            </div>
            {([
              { id: "AUTO", label: "⚡ 부족 자원 자동 탐색 (추천)", tone: "border-emerald-400/50 bg-emerald-950/50 text-emerald-100 hover:bg-emerald-900/65" },
              { id: "WOOD", label: "🪵 목재 · 가장 가까운 벌목림", tone: "border-white/10 bg-stone-900/70 text-stone-100 hover:border-amber-300/60" },
              { id: "IRON", label: "⛏ 철광 · 가장 가까운 철광맥", tone: "border-white/10 bg-stone-900/70 text-stone-100 hover:border-amber-300/60" },
              { id: "STONE", label: "🪨 석재 · 가장 가까운 채석장", tone: "border-white/10 bg-stone-900/70 text-stone-100 hover:border-amber-300/60" },
              { id: "FOOD", label: "🌾 식량 · 가장 가까운 농장", tone: "border-white/10 bg-stone-900/70 text-stone-100 hover:border-amber-300/60" },
            ] as const).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  onFindResourceTile(item.id);
                  setOpenResourceFinder(false);
                }}
                className={`rounded-lg border px-2 py-1.5 text-left text-[10.5px] font-bold transition ${item.tone}`}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}

        {/* 6대 직업 2.5D 전장 직접 시전 팝오버 */}
        {openFieldSkillMenu && activeProf && (
          <div className="flex w-[270px] flex-col gap-1.5 rounded-xl border border-sky-400/45 bg-stone-950/95 p-2 shadow-2xl backdrop-blur-md">
            <div className="flex items-center justify-between border-b border-white/10 pb-1 text-[10px]">
              <span className="font-black text-sky-200">
                {activeProf.icon} {activeProf.name} 전장 시전
              </span>
              <span className="font-mono text-amber-300">
                목표 ({targetCoord.q},{targetCoord.r})
              </span>
            </div>
            {fieldSkills.map((sk) => {
              const remainSec = fieldSkillHud.remainSecById[sk.id] ?? 0;
              const costParts = [
                sk.cost.food > 0 ? `식량 ${sk.cost.food}` : null,
                sk.cost.wood > 0 ? `목재 ${sk.cost.wood}` : null,
                sk.cost.iron > 0 ? `철광 ${sk.cost.iron}` : null,
                sk.cost.stone > 0 ? `석재 ${sk.cost.stone}` : null,
              ].filter(Boolean).join(" · ");
              return (
                <button
                  key={sk.id}
                  type="button"
                  disabled={remainSec > 0}
                  onClick={() => {
                    soundEngine.playClick();
                    onCastFieldSkill(sk.id);
                    setOpenFieldSkillMenu(false);
                  }}
                  className={`flex flex-col rounded-lg border px-2 py-1.5 text-left transition ${
                    remainSec > 0
                      ? "cursor-not-allowed border-white/10 bg-stone-900/50 text-stone-500"
                      : "border-sky-400/35 bg-sky-950/35 text-stone-100 hover:border-amber-300/70 hover:bg-sky-900/50"
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px] font-black">
                    <span>
                      {sk.icon} {sk.name}
                    </span>
                    <span className="font-mono text-[9.5px] text-amber-300">
                      {remainSec > 0 ? `${remainSec}초 대기` : `${sk.cooldownSec}초 쿨`}
                    </span>
                  </div>
                  <span className="mt-0.5 text-[10px] text-stone-300">{sk.shortDesc}</span>
                  <span className="mt-0.5 text-[9.5px] text-sky-300">{costParts}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* 펼쳤을 때만 표시되는 5종 개인 계책 팝오버 */}
        {openStratagemMenu && (
          <div className="flex flex-wrap items-center gap-1 rounded-lg border border-amber-300/45 bg-stone-950/94 p-1.5 shadow-2xl backdrop-blur-md">
            {PERSONAL_STRATAGEMS.map((st) => {
              const left = stratagemCharges[st.id] ?? st.maxDailyCharges;
              const disabled = left <= 0;
              const isChargeLit = st.id === "CHARGE" && chargeBoostActive;
              return (
                <button
                  key={st.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    soundEngine.playClick();
                    onUseStratagem(st.id);
                    setOpenStratagemMenu(false);
                  }}
                  title={`${st.name}: ${st.shortDesc}`}
                  className={`flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold transition ${
                    isChargeLit
                      ? "border-cyan-300 bg-cyan-900/85 text-cyan-100 shadow-sm"
                      : disabled
                        ? "cursor-not-allowed border-white/10 bg-stone-900/50 text-stone-500"
                        : "border-white/15 bg-stone-900/85 text-amber-100 hover:border-amber-300/70 hover:bg-amber-950/70"
                  }`}
                >
                  <span>{st.icon}</span>
                  <span>{st.name}</span>
                  <span className="font-mono text-[9px] text-amber-300">{left}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* 6대 직업 선택 모달 */}
      {openProfessionModal && (
        <div className="pointer-events-auto fixed inset-0 z-[70] flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm">
          <div className="w-full max-w-2xl rounded-lg border border-[#BDA06E]/70 bg-[#141B24]/98 p-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
              <div>
                <h2 className="text-base font-black text-[#F5E6C4]">
                  천하결전 6대 직업 선택
                </h2>
                <p className="text-[11px] text-slate-300">
                  시즌 개척·교전·보급 성향에 맞는 직업을 고르면 즉시 패시브와 개인 계책 보너스가 적용됩니다.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpenProfessionModal(false)}
                className="rounded p-1 text-slate-300 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {SLG_PROFESSIONS.map((prof) => {
                const isSelected = prof.id === professionId;
                return (
                  <button
                    key={prof.id}
                    type="button"
                    onClick={() => {
                      soundEngine.playFanfare(false);
                      onSelectProfession(prof.id);
                      setOpenProfessionModal(false);
                    }}
                    className={`flex flex-col items-start rounded-md border p-3 text-left transition ${
                      isSelected
                        ? "border-amber-300 bg-amber-950/45 shadow-md"
                        : "border-white/15 bg-[#1B2430]/90 hover:border-amber-300/60 hover:bg-[#222D3D]"
                    }`}
                  >
                    <div className="flex w-full items-center justify-between">
                      <span className="flex items-center gap-1.5 text-sm font-black text-[#FFF3D1]">
                        <span>{prof.icon}</span>
                        <span>{prof.name}</span>
                        <span className="rounded bg-amber-900/75 px-1.5 py-0.5 text-[9.5px] font-bold text-amber-200">
                          {prof.signatureSkill}
                        </span>
                      </span>
                      <span className="rounded bg-slate-800/90 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                        {isSelected ? "선택됨" : prof.roleTag}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-300">{prof.summary}</p>
                    <ul className="mt-2 space-y-0.5 text-[10.5px] font-semibold text-emerald-300">
                      {prof.bonuses.map((b) => (
                        <li key={b}>• {b}</li>
                      ))}
                    </ul>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
