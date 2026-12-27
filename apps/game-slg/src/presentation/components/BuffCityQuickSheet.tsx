"use client";

import { Crown, X } from "lucide-react";
import type { BuffCityOption, BuffCityState, FactionSide } from "@/domain/services/arena-tournament.service";
import { BUFF_CITY_SPECS } from "@/domain/services/faction-lane-buff.service";
import type { Mountain3LaneCityNode } from "@/domain/services/mountain-3lane-map.service";

interface BuffCityQuickSheetProps {
  readonly city: Mountain3LaneCityNode;
  readonly state: BuffCityState;
  readonly mySide?: FactionSide;
  readonly allowSimulationCapture?: boolean;
  readonly onCapture: (cityId: string, side: FactionSide) => void;
  readonly onSelectBuff: (cityId: string, option: BuffCityOption) => void;
  readonly onOpenCommandModal: () => void;
  readonly onClose: () => void;
}

const BUFF_OPTIONS: ReadonlyArray<BuffCityOption> = [
  "ATTACK",
  "DEFENSE",
  "RESOURCE",
  "MARCH_SPEED",
];

/**
 * 메인 맵에서 3번째 버프성(호로·낙양·적벽) 직접 클릭 시 열리는 즉시 점령 · 4종 버프 선택 패널
 */
export function BuffCityQuickSheet({
  city,
  state,
  mySide = "BLUE",
  allowSimulationCapture = false,
  onCapture,
  onSelectBuff,
  onOpenCommandModal,
  onClose,
}: BuffCityQuickSheetProps) {
  const isMine = state.ownerSide === mySide;
  const ownerLabel =
    state.ownerSide === "BLUE"
      ? "청진영 점령 중"
      : state.ownerSide === "RED"
        ? "홍진영 점령 중"
        : "중립 쟁탈 중";

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[68px] z-[31] flex justify-center px-3">
      <div className="slg-frame pointer-events-auto w-full max-w-md rounded-[4px] border border-amber-400/75 bg-[#121926]/96 p-3.5 text-xs shadow-[0_12px_36px_rgba(0,0,0,0.86)] backdrop-blur-md">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-1.5">
              <Crown className="h-4 w-4 text-amber-300" />
              <h3 className="text-sm font-black text-[#FEF08A]">★ {city.name}</h3>
              <span
                className={`rounded px-1.5 py-0.5 text-[10px] font-black ${
                  state.ownerSide === "BLUE"
                    ? "bg-sky-900 text-sky-200"
                    : state.ownerSide === "RED"
                      ? "bg-rose-900 text-rose-200"
                      : "bg-slate-800 text-slate-300"
                }`}
              >
                {ownerLabel}
              </span>
            </div>
            <p className="mt-0.5 font-mono text-[10.5px] text-slate-300">
              좌표 ({city.q}, {city.r}) · 청크 {city.aoiChunk.key} · 선택 후 4시간 고정 · 상실 시 즉시 해제
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-[#C4A874] hover:bg-[#2B3746] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 점령 / 상대 탈취(버프 즉시 OFF) 시뮬레이션 액션 (게스트·DEV 전용) */}
        {allowSimulationCapture ? (
          <div className="mt-2.5 grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => onCapture(city.id, "BLUE")}
              className="rounded border border-sky-400/65 bg-sky-950/65 py-1.5 text-[11px] font-black text-sky-200 hover:bg-sky-900/75"
            >
              🔵 청진영 점령 (시뮬)
            </button>
            <button
              type="button"
              onClick={() => onCapture(city.id, "RED")}
              className="rounded border border-rose-400/65 bg-rose-950/65 py-1.5 text-[11px] font-black text-rose-200 hover:bg-rose-900/75"
            >
              🔴 홍진영 탈취 (시뮬)
            </button>
          </div>
        ) : (
          <p className="mt-2.5 rounded border border-slate-700/80 bg-[#0B1018] px-2.5 py-1.5 text-[10.5px] text-slate-300">
            {isMine
              ? "아군 진영 점령 완료 — 아래 4종 버프 중 1종을 선택해 활성화할 수 있습니다."
              : "인접 영토에서 부대를 출진해 공성 점령 시 4종 진영 버프 중 1종을 활성화할 수 있습니다."}
          </p>
        )}

        {/* 4종 진영 버프 선택 */}
        <div className="mt-2 grid grid-cols-2 gap-1.5">
          {BUFF_OPTIONS.map((opt) => {
            const spec = BUFF_CITY_SPECS[opt];
            const active = state.activeBuff === opt;
            return (
              <button
                key={opt}
                type="button"
                disabled={!isMine}
                onClick={() => onSelectBuff(city.id, opt)}
                className={`rounded border px-2 py-1.5 text-left transition disabled:opacity-40 ${
                  active
                    ? "border-[#FACC15] bg-amber-950/75 text-[#FEF08A]"
                    : "border-slate-700 bg-[#0B1018] text-slate-200 hover:border-amber-400/65"
                }`}
              >
                <div className="text-[11px] font-black">{spec.label}</div>
                <div className="text-[9.5px] opacity-80">{spec.description}</div>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onOpenCommandModal}
          className="mt-2.5 w-full rounded border border-amber-400/45 bg-amber-950/35 py-1.5 text-[11px] font-bold text-amber-200 hover:bg-amber-900/50"
        >
          3라인 지휘본부에서 전체 17성 · 5연맹 배치 보기 ▸
        </button>
      </div>
    </div>
  );
}
