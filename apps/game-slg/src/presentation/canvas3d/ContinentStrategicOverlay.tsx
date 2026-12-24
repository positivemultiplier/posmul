"use client";

import { useState } from "react";
import type { AllianceRallyEntity } from "@/domain/entities/game-models";
import {
  GRAPHICS_QUALITY_PRESETS,
  type GraphicsQualityLevel,
} from "./pbr-detail-textures";
import type { SeasonGateState, UnlockedZoneSummary } from "./season-gate-unlock";

export interface ProjectedGateOverlay {
  readonly gate: SeasonGateState;
  readonly x: number;
  readonly y: number;
}

export interface ProjectedRallyOverlay {
  readonly rally: AllianceRallyEntity;
  readonly x: number;
  readonly y: number;
}

export interface ContinentStrategicOverlayProps {
  readonly zoomStage: number;
  readonly borderPolyline: string;
  readonly projectedGates: ReadonlyArray<ProjectedGateOverlay>;
  readonly projectedRallies: ReadonlyArray<ProjectedRallyOverlay>;
  readonly zoneSummary: UnlockedZoneSummary;
  readonly coreDurabilityPct: number;
  readonly coreCapturedBySide: "BLUE" | "RED" | null;
  readonly graphicsQuality?: GraphicsQualityLevel;
  readonly onCycleGraphicsQuality?: () => void;
  readonly onSiegeGate?: (gateId: string, damage: number) => void;
  readonly onDeclareGateRally?: (gate: SeasonGateState) => void;
  readonly onSelectRally?: (rally: AllianceRallyEntity) => void;
  readonly onOpenSeason3DayWar?: (tab: "TIMELINE" | "DONATION") => void;
}

export function ContinentStrategicOverlay({
  zoomStage,
  borderPolyline,
  projectedGates,
  projectedRallies,
  zoneSummary,
  coreDurabilityPct,
  coreCapturedBySide,
  graphicsQuality = "HIGH",
  onCycleGraphicsQuality,
  onSiegeGate,
  onDeclareGateRally,
  onSelectRally,
  onOpenSeason3DayWar,
}: ContinentStrategicOverlayProps) {
  const [selectedGateId, setSelectedGateId] = useState<string | null>(null);
  const activeGateItem = projectedGates.find((item) => item.gate.id === selectedGateId) ?? null;

  return (
    <>
      {/* Season 1 256x256 Active Battleground Perimeter (SVG) */}
      {zoomStage < 6 && borderPolyline && (
        <svg className="pointer-events-none absolute inset-0 h-full w-full overflow-hidden">
          <polyline
            points={borderPolyline}
            fill="none"
            stroke="rgba(15, 23, 42, 0.55)"
            strokeWidth="4.5"
            strokeLinejoin="round"
          />
          <polyline
            points={borderPolyline}
            fill="none"
            stroke="rgba(251, 191, 36, 0.85)"
            strokeWidth="2"
            strokeDasharray="10 6"
            strokeLinejoin="round"
          />
        </svg>
      )}

      {/* Interactive Gate/Bridge Siege Badges & Alliance Rally Rings */}
      {zoomStage < 6 && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          {projectedGates.map(({ gate, x, y }) => {
            const durPct = Math.round((gate.currentDurability / Math.max(1, gate.maxDurability)) * 100);
            const isUnlocked = gate.status === "UNLOCKED";
            const isContested = gate.status === "CONTESTED";
            return (
              <div
                key={gate.id}
                style={{ transform: `translate3d(${x}px, ${y}px, 0) translate(-50%, -100%)` }}
                className="pointer-events-auto absolute left-0 top-0 will-change-transform"
              >
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedGateId((prev) => (prev === gate.id ? null : gate.id));
                  }}
                  className={`flex flex-col items-center rounded-lg border px-2 py-1 text-left shadow-xl backdrop-blur-sm transition hover:scale-105 ${
                    isUnlocked
                      ? "border-emerald-400/85 bg-emerald-950/90 text-emerald-100"
                      : isContested
                        ? "border-rose-400/90 bg-rose-950/90 text-rose-100"
                        : "border-amber-400/80 bg-stone-950/90 text-amber-100"
                  }`}
                >
                  <div className="flex items-center gap-1 text-[10px] font-black whitespace-nowrap">
                    <span>{isUnlocked ? "🔓" : isContested ? "⚔️" : "🔒"}</span>
                    <span>{gate.name}</span>
                  </div>
                  <div className="mt-0.5 flex w-full items-center gap-1">
                    <div className="h-1 flex-1 overflow-hidden rounded-full bg-stone-800">
                      <div
                        className={
                          isUnlocked
                            ? "h-full bg-emerald-400"
                            : isContested
                              ? "h-full bg-rose-400"
                              : "h-full bg-amber-400"
                        }
                        style={{ width: `${isUnlocked ? 100 : durPct}%` }}
                      />
                    </div>
                    <span className="font-mono text-[8.5px] opacity-85">
                      {isUnlocked ? "해금" : `${durPct}%`}
                    </span>
                  </div>
                </button>
              </div>
            );
          })}

          {/* Selected Gate Siege Action Popover */}
          {activeGateItem && (
            <div
              style={{
                transform: `translate3d(${activeGateItem.x}px, ${Math.max(110, activeGateItem.y - 46)}px, 0) translate(-50%, -100%)`,
              }}
              className="pointer-events-auto absolute left-0 top-0 z-20 w-56 rounded-xl border border-amber-400/80 bg-stone-950/95 p-2.5 text-xs text-stone-100 shadow-2xl backdrop-blur-md"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-black text-amber-200">{activeGateItem.gate.name}</span>
                <button
                  type="button"
                  onClick={() => setSelectedGateId(null)}
                  className="rounded px-1.5 py-0.5 text-[10px] text-stone-400 hover:bg-stone-800 hover:text-white"
                >
                  ✕
                </button>
              </div>
              <p className="mt-1 text-[10px] text-stone-300">
                해금 구역: <strong className="text-emerald-300">{activeGateItem.gate.unlockZoneName}</strong> (
                {activeGateItem.gate.unlockBuffLabel})
              </p>
              <p className="mt-0.5 text-[10px] text-stone-400">
                내구도 {activeGateItem.gate.currentDurability.toLocaleString()} /{" "}
                {activeGateItem.gate.maxDurability.toLocaleString()} · 반경 3칸 주성 이전 금지
              </p>
              <div className="mt-2 flex gap-1.5">
                {activeGateItem.gate.status !== "UNLOCKED" && onSiegeGate && (
                  <button
                    type="button"
                    onClick={() => onSiegeGate(activeGateItem.gate.id, 2000)}
                    className="flex-1 rounded-lg bg-rose-600 px-2 py-1 text-[10px] font-bold text-white hover:bg-rose-500"
                  >
                    ⚔️ 공성 타격
                  </button>
                )}
                {onDeclareGateRally && (
                  <button
                    type="button"
                    onClick={() => {
                      onDeclareGateRally(activeGateItem.gate);
                      setSelectedGateId(null);
                    }}
                    className="flex-1 rounded-lg border border-amber-400/70 bg-amber-500/20 px-2 py-1 text-[10px] font-bold text-amber-200 hover:bg-amber-500/30"
                  >
                    🚩 동맹 집결
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Active Alliance Rally Markers */}
          {projectedRallies.map(({ rally, x, y }) => (
            <div
              key={`rally-${rally.id}`}
              style={{ transform: `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)` }}
              className="pointer-events-auto absolute left-0 top-0 will-change-transform"
            >
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectRally?.(rally);
                }}
                className="flex items-center gap-1.5 rounded-full border-2 border-amber-300 bg-amber-950/90 px-2.5 py-1 text-[10px] font-black text-amber-100 shadow-xl ring-4 ring-amber-400/30 transition hover:scale-105"
              >
                <span className="animate-pulse">🚩</span>
                <span>[{rally.allianceTag}] {rally.targetName}</span>
                <span className="rounded bg-amber-400/20 px-1 text-[9px] text-amber-200">
                  {rally.memberCount}명 · {rally.totalTroops.toLocaleString()}
                </span>
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Season 1 Gate Unlock, 3-Day Core Siege -> PosMul Donation Banner & Graphics Quality Toggle */}
      <div className="pointer-events-none absolute left-1/2 top-16 z-10 flex -translate-x-1/2 items-center gap-1.5">
        {coreCapturedBySide ? (
          <button
            type="button"
            onClick={() => onOpenSeason3DayWar?.("DONATION")}
            className="pointer-events-auto flex items-center gap-2 rounded-full border border-amber-300 bg-gradient-to-r from-amber-900/95 via-emerald-900/95 to-amber-900/95 px-3.5 py-1.5 text-[11px] font-black text-amber-100 shadow-2xl backdrop-blur-md transition hover:brightness-110"
          >
            <span>🏆 3일천하 핵심성 함락 · PosMul 공익 기부 확정!</span>
            <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] text-stone-950">
              기부 원장 보기
            </span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onOpenSeason3DayWar?.("TIMELINE")}
            className="pointer-events-auto flex items-center gap-2 rounded-full border border-amber-400/50 bg-stone-950/80 px-3 py-1 text-[10px] font-bold text-amber-100 shadow-lg backdrop-blur-md transition hover:border-amber-300 hover:bg-stone-900/90"
          >
            <span className="text-amber-300">시즌 1 (256×256)</span>
            <span>관문 해금 {zoneSummary.unlockedCount}/{zoneSummary.totalCount}</span>
            {zoneSummary.marchSpeedBonusPct > 0 && (
              <span className="text-emerald-300">행군 +{zoneSummary.marchSpeedBonusPct}%</span>
            )}
            {zoneSummary.siegeDamageBonusPct > 0 && (
              <span className="text-rose-300">공성 +{zoneSummary.siegeDamageBonusPct}%</span>
            )}
            <span className="text-stone-300">핵심성 {coreDurabilityPct}%</span>
          </button>
        )}
        {onCycleGraphicsQuality && (
          <button
            type="button"
            onClick={onCycleGraphicsQuality}
            title="그래픽 품질 전환 (하/중/상 — PBR 512px 질감·그림자·해상도)"
            className="pointer-events-auto rounded-full border border-stone-600/80 bg-stone-950/80 px-2.5 py-1 text-[10px] font-bold text-stone-200 shadow-lg backdrop-blur-md transition hover:border-amber-400 hover:text-amber-200"
          >
            그래픽 {GRAPHICS_QUALITY_PRESETS[graphicsQuality].shortLabel}
          </button>
        )}
      </div>
    </>
  );
}
