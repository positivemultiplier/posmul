"use client";

import type { PlayerGeneralEntity } from "@/domain/entities/game-models";
import { FORMATION_SPECS, type FormationType } from "@/domain/services/synergy-and-formation";
import { resolveGeneralPortraitUrl } from "../assets/portrait-resolver";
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

      {/* 전열·후열 전장 포지션 보드 위에 3인 장수 얼굴 원형 배치 */}
      <div className="relative mx-auto mt-2.5 h-32 max-w-[340px] rounded-[2px] border border-[#435263]/45 bg-[#121820]/70">
        <div className="pointer-events-none absolute inset-x-3 top-1/2 border-t border-dashed border-[#6E8096]/35" />
        <span className="pointer-events-none absolute left-2 top-1.5 font-mono text-[9px] font-bold tracking-wider text-[#8EA2B8]/70">
          전열
        </span>
        <span className="pointer-events-none absolute bottom-1.5 left-2 font-mono text-[9px] font-bold tracking-wider text-[#8EA2B8]/70">
          후열
        </span>

        {positions.map((pos, idx) => {
          const pg = slotGenerals[idx];
          const portraitUrl = pg ? resolveGeneralPortraitUrl(pg.general) : null;
          return (
            <button
              key={idx}
              type="button"
              onClick={() => onSelectSlot(idx as 0 | 1 | 2)}
              style={{ left: `${pos.xPct}%`, top: `${pos.yPct}%` }}
              className="group absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center transition-all duration-300"
            >
              <div
                className={`relative h-11 w-11 overflow-hidden rounded-full border-2 shadow-[0_4px_12px_rgba(0,0,0,0.7)] transition group-hover:scale-105 ${
                  idx === 0 ? "border-[#E8CFA0] ring-2 ring-[#DFC186]/35" : "border-[#9CB0C4]"
                } bg-[#18202A]`}
              >
                {portraitUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={portraitUrl}
                    alt={pg?.general.name ?? "무장"}
                    className="h-full w-full object-cover object-[50%_18%]"
                  />
                ) : (
                  <span className="flex h-full w-full items-center justify-center text-[10px] font-bold text-[#9EB0C4]">
                    {pg ? pg.general.name.slice(0, 1) : "+"}
                  </span>
                )}
              </div>
              <span
                className={`mt-0.5 whitespace-nowrap rounded-full border px-1.5 py-px text-[9px] font-bold leading-tight shadow ${
                  idx === 0
                    ? "border-[#DFC186]/70 bg-[#2A2215]/95 text-[#FFF2CF]"
                    : "border-[#536478]/70 bg-[#161E28]/95 text-[#D7E2EE]"
                }`}
              >
                {pg ? `${idx === 0 ? "주장 " : ""}${pg.general.name}` : idx === 0 ? "주장 미배치" : `부장 ${idx}`}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
