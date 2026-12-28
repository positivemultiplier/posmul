"use client";

import { useState } from "react";
import { Compass, Minus, Moon, Plus, Sun, Sunset } from "lucide-react";
import type { AtmosphereMode, MapZoomTier } from "../canvas/SquareWorldCanvas";
import { MAP_ZOOM_TIER_SPECS } from "../canvas/map-zoom-lod";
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
  readonly zoomTier?: MapZoomTier;
  readonly mapEngineMode?: "2.5D" | "2D";
  readonly onToggleMapEngineMode?: () => void;
  readonly onZoomIn: () => void;
  readonly onZoomOut: () => void;
  readonly onSelectZoomTier?: (targetZoom: number) => void;
  readonly onToggleStrategicZoom: () => void;
  readonly onOpenWorldAtlas?: () => void;
  readonly onCycleAtmosphere: () => void;
}

const ATMOSPHERE_META: Readonly<
  Record<AtmosphereMode, { readonly label: string; readonly nextLabel: string; readonly cls: string }>
> = {
  DAY: { label: "낮", nextLabel: "황혼으로 전환", cls: "text-[#F0D395]" },
  DUSK: { label: "황혼", nextLabel: "야전으로 전환", cls: "text-amber-300" },
  NIGHT: { label: "야전", nextLabel: "주간으로 전환", cls: "text-sky-300" },
};

const ZOOM_TIER_LABEL: Readonly<Record<MapZoomTier, string>> = {
  CLOSE: "근접",
  DEFAULT: "기본",
  STRATEGIC: "전략",
  WORLD_ATLAS: "광역",
};

/** 우측 하단 컴팩트 줌(+/-) · 4단 원클릭 줌 프리셋 · 천하지도 · 낮/황혼/야전 컨트롤 바 */
export function MapControlWidget({
  atmosphere,
  isStrategicZoom,
  zoomTier = "DEFAULT",
  onZoomIn,
  onZoomOut,
  onSelectZoomTier,
  onToggleStrategicZoom,
  onOpenWorldAtlas,
  onCycleAtmosphere,
}: MapControlWidgetProps) {
  const [tierMenuOpen, setTierMenuOpen] = useState(false);
  const atmo = ATMOSPHERE_META[atmosphere];

  return (
    <div className="pointer-events-auto relative flex items-center gap-1 rounded-[4px] border border-[#BDA06E]/55 bg-[#141A22]/94 p-1 shadow-[0_6px_20px_rgba(0,0,0,0.72)] backdrop-blur-md">
      {tierMenuOpen && onSelectZoomTier && (
        <div className="absolute bottom-full left-0 z-40 mb-1.5 flex items-center gap-1 rounded-[4px] border border-[#BDA06E]/65 bg-[#0F151E]/96 p-1 shadow-xl backdrop-blur-md">
          {MAP_ZOOM_TIER_SPECS.map((spec) => {
            const active = spec.tier === zoomTier;
            return (
              <button
                key={spec.tier}
                type="button"
                title={`${spec.label} (${spec.zoomRangeLabel})`}
                onClick={() => {
                  soundEngine.playClick();
                  onSelectZoomTier(spec.presetZoom);
                  setTierMenuOpen(false);
                }}
                className={`rounded-[2px] px-2 py-1 text-[10px] font-black transition ${
                  active
                    ? "bg-amber-400 text-stone-950"
                    : "bg-[#1B232D] text-[#D8CDB8] hover:bg-[#25303F] hover:text-[#FEF08A]"
                }`}
              >
                {ZOOM_TIER_LABEL[spec.tier]}
              </button>
            );
          })}
        </div>
      )}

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
        title={
          onSelectZoomTier
            ? "4단계 줌 프리셋 선택 (근접/기본/전략/광역)"
            : isStrategicZoom
              ? "기본 전장 줌으로 복귀"
              : "전략 줌아웃으로 전환"
        }
        onClick={() => {
          soundEngine.playClick();
          if (onSelectZoomTier) {
            setTierMenuOpen((prev) => !prev);
          } else {
            onToggleStrategicZoom();
          }
        }}
        className={`flex h-7 items-center justify-center rounded-[2px] border px-1.5 text-[10px] font-black transition ${
          isStrategicZoom || tierMenuOpen
            ? "border-sky-400/70 bg-sky-950/75 text-sky-200 hover:bg-sky-900/75"
            : "border-[#435263]/65 bg-[#1B232D] text-[#D8CDB8] hover:border-[#DFC186] hover:text-[#F0D395]"
        }`}
      >
        {ZOOM_TIER_LABEL[zoomTier]}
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

      {/* 천하지도 전체 모달 바로가기 */}
      {onOpenWorldAtlas && (
        <button
          type="button"
          title="천하지도 전체 화면"
          onClick={() => {
            soundEngine.playClick();
            setTierMenuOpen(false);
            onOpenWorldAtlas();
          }}
          className="flex h-7 items-center gap-1 rounded-[2px] border border-amber-400/60 bg-amber-950/65 px-2 text-[10px] font-black text-amber-200 transition hover:bg-amber-900/75"
        >
          <Compass className="h-3.5 w-3.5" />
          <span>천하</span>
        </button>
      )}

      <button
        type="button"
        title={`현재 ${atmo.label} 모드 · 클릭 시 ${atmo.nextLabel}`}
        onClick={() => {
          soundEngine.playClick();
          onCycleAtmosphere();
        }}
        className="flex h-7 w-7 items-center justify-center rounded-[2px] border border-[#BDA06E]/55 bg-[#1D2530] text-[#EFE7D6] transition hover:border-[#F0D395]"
      >
        {atmosphere === "DAY" ? (
          <Sun className={`h-3.5 w-3.5 ${atmo.cls}`} />
        ) : atmosphere === "DUSK" ? (
          <Sunset className={`h-3.5 w-3.5 ${atmo.cls}`} />
        ) : (
          <Moon className={`h-3.5 w-3.5 ${atmo.cls}`} />
        )}
      </button>
    </div>
  );
}
