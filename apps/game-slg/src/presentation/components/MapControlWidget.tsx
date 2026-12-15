"use client";

import { Compass, Minus, Moon, Plus, Sun, Sunset } from "lucide-react";
import type { AtmosphereMode, MapZoomTier } from "../canvas/HexMapCanvas";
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

/** 우측 하단 4단계 줌(확대/기본/축소/천하지도) · 천하지도 전체화면 · 낮/황혼/야전 컨트롤 바 */
export function MapControlWidget({
  atmosphere,
  zoomTier = "DEFAULT",
  onZoomIn,
  onZoomOut,
  onSelectZoomTier,
  onOpenWorldAtlas,
  onCycleAtmosphere,
}: MapControlWidgetProps) {
  const atmo = ATMOSPHERE_META[atmosphere];

  return (
    <div className="pointer-events-auto flex flex-wrap items-center gap-0.5 rounded-[4px] border border-[#BDA06E]/55 bg-[#141A22]/94 p-1 shadow-[0_6px_20px_rgba(0,0,0,0.72)] backdrop-blur-md">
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

      {/* G-15~19: 4단계 줌 프리셋 버튼 (확대 / 기본 / 축소 / 천하지도) */}
      <div className="hidden items-center gap-0.5 sm:flex">
        {MAP_ZOOM_TIER_SPECS.map((spec) => {
          const active = zoomTier === spec.tier;
          const shortName =
            spec.tier === "CLOSE"
              ? "확대"
              : spec.tier === "DEFAULT"
                ? "기본"
                : spec.tier === "STRATEGIC"
                  ? "축소"
                  : "천하";
          return (
            <button
              key={spec.tier}
              type="button"
              title={`${spec.label} (${spec.zoomRangeLabel}): ${spec.visibleSummary}`}
              onClick={() => {
                soundEngine.playClick();
                onSelectZoomTier?.(spec.presetZoom);
              }}
              className={`flex h-7 items-center rounded-[2px] border px-1.5 text-[10px] font-black transition ${
                active
                  ? "tactics-btn-gold border-[#F0D395]"
                  : "border-[#435263]/65 bg-[#1B232D] text-[#C4D0DC] hover:border-[#DFC186] hover:text-white"
              }`}
            >
              {shortName}
            </button>
          );
        })}
      </div>

      {/* F-11: 천하지도 전체 모달 바로가기 */}
      {onOpenWorldAtlas && (
        <button
          type="button"
          title="천하지도 전체 화면 (성지·전투·동맹·개인 탭 · 9종 필터 · 좌표 이동)"
          onClick={() => {
            soundEngine.playClick();
            onOpenWorldAtlas();
          }}
          className="flex h-7 items-center gap-1 rounded-[2px] border border-amber-400/60 bg-amber-950/65 px-2 text-[10px] font-black text-amber-200 transition hover:bg-amber-900/75"
        >
          <Compass className="h-3 w-3" />
          <span>천하지도</span>
        </button>
      )}

      <button
        type="button"
        title={`현재 ${atmo.label} 모드 · 클릭 시 ${atmo.nextLabel}`}
        onClick={() => {
          soundEngine.playClick();
          onCycleAtmosphere();
        }}
        className="flex h-7 items-center gap-1 rounded-[2px] border border-[#BDA06E]/55 bg-[#1D2530] px-1.5 text-[10px] font-bold text-[#EFE7D6] transition hover:border-[#F0D395]"
      >
        {atmosphere === "DAY" ? (
          <Sun className={`h-3.5 w-3.5 ${atmo.cls}`} />
        ) : atmosphere === "DUSK" ? (
          <Sunset className={`h-3.5 w-3.5 ${atmo.cls}`} />
        ) : (
          <Moon className={`h-3.5 w-3.5 ${atmo.cls}`} />
        )}
        <span className={`hidden md:inline ${atmo.cls}`}>{atmo.label}</span>
      </button>
    </div>
  );
}
