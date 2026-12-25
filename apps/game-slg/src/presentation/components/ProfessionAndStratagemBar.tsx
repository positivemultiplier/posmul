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
import { soundEngine } from "../assets/sound-engine";

interface ProfessionAndStratagemBarProps {
  readonly professionId: SlgProfessionId | null;
  readonly stratagemCharges: Readonly<Record<PersonalStratagemId, number>>;
  readonly chargeBoostActive: boolean;
  readonly onSelectProfession: (id: SlgProfessionId) => void;
  readonly onUseStratagem: (id: PersonalStratagemId) => void;
}

/**
 * 《삼국지: 천하결전》 6대 직업 선택 + 난세의 봉화 개인 계책 5종 퀵바
 */
export function ProfessionAndStratagemBar({
  professionId,
  stratagemCharges,
  chargeBoostActive,
  onSelectProfession,
  onUseStratagem,
}: ProfessionAndStratagemBarProps) {
  const [openProfessionModal, setOpenProfessionModal] = useState(false);
  const [openStratagemMenu, setOpenStratagemMenu] = useState(false);
  const activeProf = getProfessionById(professionId);
  const totalChargesLeft = PERSONAL_STRATAGEMS.reduce(
    (sum, st) => sum + (stratagemCharges[st.id] ?? st.maxDailyCharges),
    0
  );

  return (
    <>
      <div className="pointer-events-auto fixed left-3 top-[54px] z-[24] flex flex-col items-start gap-1.5">
        <div className="flex items-center gap-1.5">
          {/* 6대 직업 선택 버튼 (초슬림 알약) */}
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setOpenProfessionModal(true);
            }}
            className={`flex items-center gap-1 rounded-full border px-2.5 py-1 text-[10.5px] font-black shadow-lg backdrop-blur-sm transition ${
              activeProf
                ? "border-amber-300/80 bg-amber-950/88 text-amber-100 hover:bg-amber-900/90"
                : "border-emerald-400/85 bg-emerald-950/90 text-emerald-100 hover:bg-emerald-900/90"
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
              setOpenStratagemMenu((prev) => !prev);
            }}
            className={`flex items-center gap-1 rounded-full border px-2.5 py-1 text-[10.5px] font-black shadow-lg backdrop-blur-sm transition ${
              chargeBoostActive
                ? "border-cyan-300 bg-cyan-900/90 text-cyan-100"
                : openStratagemMenu
                  ? "border-amber-300 bg-amber-950/92 text-amber-100"
                  : "border-amber-300/45 bg-stone-950/86 text-amber-100 hover:border-amber-300/80"
            }`}
            title="난세의 봉화 개인 계책 5종 열기/닫기"
          >
            <span>⚡</span>
            <span>계책</span>
            <span className="rounded bg-amber-500/25 px-1 font-mono text-[9.5px] text-amber-200">
              {totalChargesLeft}
            </span>
          </button>
        </div>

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
