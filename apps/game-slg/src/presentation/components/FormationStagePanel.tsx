"use client";

import type { PlayerGeneralEntity } from "@/domain/entities/game-models";
import { FORMATION_SPECS, type FormationType } from "@/domain/services/synergy-and-formation";
import { soundEngine } from "../assets/sound-engine";

const FORMATION_OPTIONS: FormationType[] = [
  "CRANE_WING",
  "FISH_SCALE",
  "SQUARE_SHIELD",
  "BALANCED",
  "SIEGE_RAM",
];

/** 5대 진형별 전열/후열 배치 좌표 */
const FORMATION_SLOTS: Record<FormationType, ReadonlyArray<{ readonly xPct: number; readonly yPct: number }>> = {
  CRANE_WING: [
    { xPct: 50, yPct: 26 },
    { xPct: 26, yPct: 72 },
    { xPct: 74, yPct: 72 },
  ],
  FISH_SCALE: [
    { xPct: 50, yPct: 72 },
    { xPct: 34, yPct: 30 },
    { xPct: 66, yPct: 30 },
  ],
  SQUARE_SHIELD: [
    { xPct: 50, yPct: 50 },
    { xPct: 28, yPct: 50 },
    { xPct: 72, yPct: 50 },
  ],
  BALANCED: [
    { xPct: 38, yPct: 30 },
    { xPct: 64, yPct: 30 },
    { xPct: 50, yPct: 74 },
  ],
  SIEGE_RAM: [
    { xPct: 50, yPct: 24 },
    { xPct: 50, yPct: 72 },
    { xPct: 74, yPct: 52 },
  ],
};

interface FormationStagePanelProps {
  readonly formation: FormationType;
  readonly slotGenerals: ReadonlyArray<PlayerGeneralEntity | null>;
  readonly onChangeFormation: (f: FormationType) => void;
  readonly onSelectSlot: (slotIdx: 0 | 1 | 2) => void;
}

/** 3D 원근 전술 진형 배치도 (선택 진형에 따라 3명 장수 얼굴이 전열·후열로 실시간 이동) */
export function FormationStagePanel({
  formation,
  slotGenerals,
  onChangeFormation,
  onSelectSlot,
}: FormationStagePanelProps) {
  const positions = FORMATION_SLOTS[formation];

  return (
    <div className="rounded-[2px] border border-[#516275]/55 bg-gradient-to-b from-[#2A3542]/90 via-[#222C38]/95 to-[#1A222C] p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] text-[#9EB0C4]">{FORMATION_SPECS[formation].summary}</span>
        <div className="flex items-center gap-1">
          {FORMATION_OPTIONS.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onChangeFormation(f);
              }}
              className={`rounded-[2px] border px-2 py-0.5 text-[11px] font-semibold transition ${
                formation === f
                  ? "border-[#E8CFA0] bg-[#DFC186]/20 text-[#FFF3D1]"
                  : "border-[#4A5A6D]/60 bg-[#171F28] text-[#9EB0C4] hover:border-[#BDA06E]/50"
              }`}
            >
              {FORMATION_SPECS[f].name}
            </button>
          ))}
        </div>
      </div>

      {/* 사다리꼴 전장 포지션 패드 위에 3인 장수 얼굴 원형 배치 */}
      <div className="relative mx-auto mt-2.5 h-28 max-w-[340px]">
        <div className="pointer-events-none absolute inset-0 flex flex-col justify-between px-4 py-2 opacity-40">
          <div className="flex justify-around">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-6 w-12 rounded-sm border border-[#7D91A8]/50 bg-[#131920]/70" />
            ))}
          </div>
          <div className="flex justify-around px-2">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-6 w-14 rounded-sm border border-[#7D91A8]/50 bg-[#131920]/70" />
            ))}
          </div>
        </div>

        {positions.map((pos, idx) => {
          const pg = slotGenerals[idx];
          return (
            <button
              key={idx}
              type="button"
              onClick={() => onSelectSlot(idx as 0 | 1 | 2)}
              style={{ left: `${pos.xPct}%`, top: `${pos.yPct}%` }}
              className="absolute -translate-x-1/2 -translate-y-1/2 transition-all duration-300"
            >
              <div
                className={`relative h-11 w-11 overflow-hidden rounded-full border-2 shadow-[0_4px_12px_rgba(0,0,0,0.7)] ${
                  idx === 0 ? "border-[#E8CFA0] ring-2 ring-[#DFC186]/35" : "border-[#9CB0C4]"
                } bg-[#18202A]`}
              >
                {pg?.general.portraitUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={pg.general.portraitUrl}
                    alt={pg.general.name}
                    className="h-full w-full object-cover object-top"
                  />
                ) : (
                  <span className="flex h-full w-full items-center justify-center text-[10px] font-bold text-[#9EB0C4]">
                    {pg ? pg.general.name.slice(0, 1) : "+"}
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
