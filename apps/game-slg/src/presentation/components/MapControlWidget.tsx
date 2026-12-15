"use client";

import { Maximize2, Minimize2, Minus, Moon, Plus, Sun, Sunset } from "lucide-react";
import type { AtmosphereMode } from "../canvas/HexMapCanvas";
import { soundEngine } from "../assets/sound-engine";

export interface ZoomCommand {
  readonly targetZoom?: number;
  readonly delta?: number;
  readonly toggleStrategic?: boolean;
  readonly nonce: number;
}

interface MapControlWidgetProps {
  readonly atmosphere: AtmosphereMode;
  readonly isStrategicZoom: boolean;
  readonly onZoomIn: () => void;
  readonly onZoomOut: () => void;
  readonly onToggleStrategicZoom: () => void;
  readonly onCycleAtmosphere: () => void;
}

const ATMOSPHERE_META: Readonly<
  Record<AtmosphereMode, { readonly label: string; readonly nextLabel: string; readonly cls: string }>
> = {
  DAY: {
    label: "낮",
    nextLabel: "황혼으로 전환",
    cls: "text-[#F0D395]",
  },
  DUSK: {
    label: "황혼",
    nextLabel: "야전으로 전환",
    cls: "text-amber-300",
  },
  NIGHT: {
    label: "야전",
    nextLabel: "주간으로 전환",
    cls: "text-sky-300",
  },
};

/** 우측 하단 컴팩트 칠기 슬레이트 전술 맵 컨트롤 바 (줌 · 전략시야 · 낮/황혼/야전) */
export function MapControlWidget({
  atmosphere,
  isStrategicZoom,
  onZoomIn,
  onZoomOut,
  onToggleStrategicZoom,
  onCycleAtmosphere,
}: MapControlWidgetProps) {
  const atmo = ATMOSPHERE_META[atmosphere];

  return (
    <div className="pointer-events-auto flex items-center gap-0.5 rounded-[3px] border border-[#BDA06E]/50 bg-[#141A22]/92 p-1 shadow-[0_6px_20px_rgba(0,0,0,0.68)] backdrop-blur-md">
      <button
        type="button"
        title="지도 확대 (+)"
        onClick={() => {
          soundEngine.playClick();
          onZoomIn();
        }}
        className="flex h-7 w-7 items-center justify-center rounded-[2px] border border-[#435263]/65 bg-[#1B232D] text-[#EFE7D6] transition hover:border-[#DFC186] hover:text-[#F0D395]"
      >
        <Plus className="h-3.5 w-3.5" />
      </button>

      <button
        type="button"
        title="지도 축소 (-)"
        onClick={() => {
          soundEngine.playClick();
          onZoomOut();
        }}
        className="flex h-7 w-7 items-center justify-center rounded-[2px] border border-[#435263]/65 bg-[#1B232D] text-[#EFE7D6] transition hover:border-[#DFC186] hover:text-[#F0D395]"
      >
        <Minus className="h-3.5 w-3.5" />
      </button>

      <button
        type="button"
        title={isStrategicZoom ? "이전 배율로 복귀" : "전략 줌아웃 (0.50x)"}
        onClick={() => {
          soundEngine.playClick();
          onToggleStrategicZoom();
        }}
        className={`flex h-7 items-center gap-1 rounded-[2px] border px-2 text-[10px] font-bold transition ${
          isStrategicZoom
            ? "tactics-btn-gold border-[#F0D395]"
            : "border-[#435263]/65 bg-[#1B232D] text-[#D8E2EC] hover:border-[#DFC186] hover:text-[#F0D395]"
        }`}
      >
        {isStrategicZoom ? <Maximize2 className="h-3 w-3" /> : <Minimize2 className="h-3 w-3" />}
        <span>전략</span>
      </button>

      <button
        type="button"
        title={`현재 ${atmo.label} 모드 · 클릭 시 ${atmo.nextLabel}`}
        onClick={() => {
          soundEngine.playClick();
          onCycleAtmosphere();
        }}
        className="flex h-7 items-center gap-1 rounded-[2px] border border-[#BDA06E]/55 bg-[#1D2530] px-2 text-[10px] font-bold text-[#EFE7D6] transition hover:border-[#F0D395] hover:bg-[#26313E]"
      >
        {atmosphere === "DAY" ? (
          <Sun className={`h-3.5 w-3.5 ${atmo.cls}`} />
        ) : atmosphere === "DUSK" ? (
          <Sunset className={`h-3.5 w-3.5 ${atmo.cls}`} />
        ) : (
          <Moon className={`h-3.5 w-3.5 ${atmo.cls}`} />
        )}
        <span className={atmo.cls}>{atmo.label}</span>
      </button>
    </div>
  );
}
