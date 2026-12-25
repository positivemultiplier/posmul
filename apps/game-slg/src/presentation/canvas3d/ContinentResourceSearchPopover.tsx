"use client";

import React, { useState } from "react";
import type { HybridResourceKind } from "./hybrid-sprite-policy";

export interface ContinentResourceSearchPopoverProps {
  readonly activeKinds: ReadonlyArray<HybridResourceKind>;
  readonly activeLevels: ReadonlyArray<number>;
  readonly showResourceLevels: boolean;
  readonly showSupplyRange: boolean;
  readonly onToggleKind: (kind: HybridResourceKind) => void;
  readonly onToggleLevel: (level: number) => void;
  readonly onClearFilters: () => void;
  readonly onToggleResourceLevels: (next: boolean) => void;
  readonly onToggleSupplyRange: (next: boolean) => void;
  readonly onJumpNearestFiltered: () => string | null;
}

const RESOURCE_TABS: ReadonlyArray<{
  readonly kind: HybridResourceKind;
  readonly label: string;
  readonly icon: string;
}> = [
  { kind: "TIMBER", label: "목재", icon: "🪵" },
  { kind: "IRON", label: "철광", icon: "⛏️" },
  { kind: "STONE", label: "석재", icon: "🪨" },
  { kind: "GRAIN", label: "식량", icon: "🌾" },
];

const LEVELS: ReadonlyArray<number> = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

export function ContinentResourceSearchPopover({
  activeKinds,
  activeLevels,
  showResourceLevels,
  showSupplyRange,
  onToggleKind,
  onToggleLevel,
  onClearFilters,
  onToggleResourceLevels,
  onToggleSupplyRange,
  onJumpNearestFiltered,
}: ContinentResourceSearchPopoverProps) {
  const [open, setOpen] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const hasFilter = activeKinds.length > 0 || activeLevels.length > 0;

  return (
    <div className="pointer-events-auto absolute right-[4.6rem] top-14 z-30 flex flex-col items-end">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        title="자원지 필터 하이라이트 및 가까운 토지 검색"
        aria-label="자원지 필터 및 검색"
        className={`relative flex h-9 w-9 items-center justify-center rounded-full border shadow-lg backdrop-blur-md transition ${
          open || hasFilter
            ? "border-amber-300 bg-amber-950/90 text-amber-200"
            : "border-amber-500/50 bg-stone-950/80 text-amber-100 hover:border-amber-300 hover:bg-stone-900/90"
        }`}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-4 w-4"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
        {hasFilter && (
          <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-amber-400 ring-2 ring-stone-950" />
        )}
      </button>

      {open && (
        <div className="mt-2 w-[244px] rounded-xl border border-amber-500/40 bg-stone-950/92 p-3 text-amber-50 shadow-2xl backdrop-blur-md">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-xs font-bold tracking-wide text-amber-200">
              유형 (다중 선택)
            </span>
            <div className="flex items-center gap-2">
              {hasFilter && (
                <button
                  type="button"
                  onClick={() => {
                    onClearFilters();
                    setStatusMessage(null);
                  }}
                  className="text-[11px] font-semibold text-amber-300/90 hover:text-amber-200"
                >
                  초기화
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="text-[11px] text-stone-400 hover:text-amber-200"
              >
                닫기
              </button>
            </div>
          </div>

          <div className="mb-3 grid grid-cols-4 gap-1.5">
            {RESOURCE_TABS.map((tab) => {
              const active = activeKinds.includes(tab.kind);
              return (
                <button
                  key={tab.kind}
                  type="button"
                  onClick={() => {
                    onToggleKind(tab.kind);
                    setStatusMessage(null);
                  }}
                  className={`flex flex-col items-center justify-center rounded-md border py-1.5 text-[11px] font-semibold transition ${
                    active
                      ? "border-amber-300 bg-amber-500/30 text-amber-100 shadow-inner"
                      : "border-stone-700/80 bg-stone-900/80 text-stone-300 hover:border-amber-500/50"
                  }`}
                >
                  <span className="text-sm leading-none">{tab.icon}</span>
                  <span className="mt-1 text-[10px]">{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-xs font-bold tracking-wide text-amber-200">
              레벨 (맵 하이라이트)
            </span>
            <span className="text-[10px] text-stone-400">
              {hasFilter ? "일치 토지 강조 중" : "켜면 맵에 표시"}
            </span>
          </div>
          <div className="mb-2.5 grid grid-cols-3 gap-1.5">
            {LEVELS.map((lv) => {
              const active = activeLevels.includes(lv);
              return (
                <button
                  key={lv}
                  type="button"
                  onClick={() => {
                    onToggleLevel(lv);
                    setStatusMessage(null);
                  }}
                  className={`rounded-md border py-1.5 text-[11px] font-semibold transition ${
                    active
                      ? "border-amber-300 bg-amber-500/30 text-amber-100"
                      : "border-stone-700/80 bg-stone-900/75 text-stone-200 hover:border-amber-400/70 hover:bg-stone-800/90"
                  }`}
                >
                  {lv}레벨
                </button>
              );
            })}
          </div>

          <button
            type="button"
            disabled={!hasFilter}
            onClick={() => {
              const msg = onJumpNearestFiltered();
              setStatusMessage(msg);
            }}
            className={`mb-2.5 w-full rounded-lg border py-1.5 text-xs font-bold transition ${
              hasFilter
                ? "border-amber-400/80 bg-amber-600/30 text-amber-100 hover:bg-amber-500/40"
                : "cursor-not-allowed border-stone-800 bg-stone-900/60 text-stone-500"
            }`}
          >
            🎯 가장 가까운 일치 토지 이동 (연속 클릭 순환)
          </button>

          {statusMessage && (
            <div className="mb-2.5 rounded-md border border-amber-500/30 bg-amber-950/40 px-2 py-1 text-[11px] text-amber-200">
              {statusMessage}
            </div>
          )}

          <div className="space-y-1.5 border-t border-stone-800 pt-2.5 text-xs">
            <label className="flex cursor-pointer items-center gap-2 text-stone-200">
              <input
                type="checkbox"
                checked={showResourceLevels}
                onChange={(e) => onToggleResourceLevels(e.target.checked)}
                className="h-3.5 w-3.5 accent-emerald-500"
              />
              <span>항상 토지 레벨 표시</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-stone-200">
              <input
                type="checkbox"
                checked={showSupplyRange}
                onChange={(e) => onToggleSupplyRange(e.target.checked)}
                className="h-3.5 w-3.5 accent-emerald-500"
              />
              <span>항상 공급 범위 표시</span>
            </label>
          </div>
        </div>
      )}
    </div>
  );
}
