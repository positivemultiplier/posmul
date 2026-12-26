"use client";

import { Crown, Lock, Unlock } from "lucide-react";
import type { ChronicleEvaluation } from "@/domain/services/chronicle-and-boss";
import {
  isGachaBannerUnlocked,
  type GachaBannerConfig,
  type GachaBannerId,
} from "@/domain/services/gacha-policy";

interface GachaBannerSidebarProps {
  readonly permanentBanners: ReadonlyArray<GachaBannerConfig>;
  readonly hegemonyBanners: ReadonlyArray<GachaBannerConfig>;
  readonly selectedBannerId: GachaBannerId;
  readonly completedChronicleIds: ReadonlySet<string>;
  readonly chronicleById: ReadonlyMap<string, ChronicleEvaluation>;
  readonly unlockedHegemonyCount: number;
  readonly freeCooldownSec?: number;
  readonly onSelectBanner: (id: GachaBannerId) => void;
}

function formatShortCooldown(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (hrs > 0) return `${hrs}시간 ${String(mins).padStart(2, "0")}분 후 무료`;
  return `${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")} 후 무료`;
}

/** 주점 좌측 8대 뽑기팩 선택 사이드바 (상시 3종 + 패업 1~5장 단계별 해금팩 5종) */
export function GachaBannerSidebar({
  permanentBanners,
  hegemonyBanners,
  selectedBannerId,
  completedChronicleIds,
  chronicleById,
  unlockedHegemonyCount,
  freeCooldownSec,
  onSelectBanner,
}: GachaBannerSidebarProps) {
  return (
    <div className="max-h-[52vh] space-y-2 overflow-y-auto pr-1 lg:col-span-4">
      <p className="px-1 text-[10px] font-bold uppercase tracking-widest text-[#9EB0C4]">
        상시 등용팩 ({permanentBanners.length})
      </p>
      <div className="space-y-1.5">
        {permanentBanners.map((b) => (
          <BannerListItem
            key={b.id}
            banner={b}
            selected={selectedBannerId === b.id}
            unlocked
            chronicle={null}
            freeCooldownSec={freeCooldownSec}
            onSelect={() => onSelectBanner(b.id)}
          />
        ))}
      </div>

      <div className="flex items-center justify-between px-1 pt-2">
        <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-widest text-amber-300">
          <Crown className="h-3 w-3" />
          패업(覇業) 단계별 해금팩 ({unlockedHegemonyCount}/{hegemonyBanners.length})
        </p>
      </div>
      <div className="space-y-1.5">
        {hegemonyBanners.map((b) => {
          const unlocked = isGachaBannerUnlocked(b.id, completedChronicleIds);
          const ch = b.requiredChronicleId ? chronicleById.get(b.requiredChronicleId) ?? null : null;
          return (
            <BannerListItem
              key={b.id}
              banner={b}
              selected={selectedBannerId === b.id}
              unlocked={unlocked}
              chronicle={ch}
              onSelect={() => onSelectBanner(b.id)}
            />
          );
        })}
      </div>
    </div>
  );
}

function BannerListItem({
  banner,
  selected,
  unlocked,
  chronicle,
  freeCooldownSec,
  onSelect,
}: {
  readonly banner: GachaBannerConfig;
  readonly selected: boolean;
  readonly unlocked: boolean;
  readonly chronicle: ChronicleEvaluation | null;
  readonly freeCooldownSec?: number;
  readonly onSelect: () => void;
}) {
  const pct =
    chronicle && chronicle.target > 0
      ? Math.min(100, Math.round((chronicle.current / chronicle.target) * 100))
      : 0;

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={`w-full rounded-[2px] border p-2.5 text-left transition focus:outline-none ${
        selected
          ? "border-amber-300/90 border-l-[3px] border-l-amber-300 bg-gradient-to-r from-[#3D311B] via-[#282218] to-[#1A212C] ring-1 ring-amber-300/45 shadow-[0_0_16px_rgba(251,191,36,0.22)]"
          : unlocked
            ? "border-[#3A4859]/70 bg-[#151B24] hover:border-[#8C7A56]/70 hover:bg-[#1A222D]"
            : "border-slate-700/60 bg-[#11161D]/85 opacity-80 hover:border-slate-500"
      }`}
    >
      <div className="flex items-center justify-between gap-1.5">
        <span
          className={`border px-1.5 py-0.5 text-[9px] font-bold ${
            banner.kind === "HEGEMONY"
              ? unlocked
                ? "border-amber-400/70 bg-amber-950/70 text-amber-200"
                : "border-slate-600 bg-slate-900 text-slate-400"
              : "border-[#DFC186]/45 bg-[#2A251B] text-[#F0D395]"
          }`}
        >
          {banner.badge}
        </span>
        {banner.kind === "PERMANENT" && typeof freeCooldownSec === "number" && (
          <span
            className={`rounded-[2px] border px-1.5 py-0.5 font-mono text-[9.5px] font-bold ${
              freeCooldownSec <= 0
                ? "border-emerald-400/75 bg-emerald-950/75 text-emerald-200"
                : "border-[#536478]/70 bg-[#111720] text-[#9EB0C4]"
            }`}
          >
            {freeCooldownSec <= 0 ? "무료 가능" : formatShortCooldown(freeCooldownSec)}
          </span>
        )}
        {banner.kind === "HEGEMONY" && (
          <span
            className={`inline-flex items-center gap-0.5 text-[10px] font-bold ${
              unlocked ? "text-emerald-300" : "text-slate-400"
            }`}
          >
            {unlocked ? (
              <>
                <Unlock className="h-3 w-3" /> OPEN
              </>
            ) : (
              <>
                <Lock className="h-3 w-3" /> {chronicle ? chronicle.progressText : "잠김"}
              </>
            )}
          </span>
        )}
      </div>
      <p className="mt-1 text-xs font-bold text-[#FFF7E2]">{banner.title}</p>
      <p className="mt-0.5 line-clamp-1 text-[10px] text-[#AEB9C6]">{banner.subtitle}</p>
      {banner.kind === "HEGEMONY" && !unlocked && chronicle && (
        <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-slate-800">
          <div className="h-full bg-amber-400/80" style={{ width: `${pct}%` }} />
        </div>
      )}
    </button>
  );
}
