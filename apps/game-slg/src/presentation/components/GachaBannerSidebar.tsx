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
  readonly onSelectBanner: (id: GachaBannerId) => void;
}

/** 주점 좌측 8대 뽑기팩 선택 사이드바 (상시 3종 + 패업 1~5장 단계별 해금팩 5종) */
export function GachaBannerSidebar({
  permanentBanners,
  hegemonyBanners,
  selectedBannerId,
  completedChronicleIds,
  chronicleById,
  unlockedHegemonyCount,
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
  onSelect,
}: {
  readonly banner: GachaBannerConfig;
  readonly selected: boolean;
  readonly unlocked: boolean;
  readonly chronicle: ChronicleEvaluation | null;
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
      className={`w-full rounded-[2px] border p-2.5 text-left transition ${
        selected
          ? "border-[#E8CFA0] bg-gradient-to-r from-[#342C1F] to-[#1D2530] shadow-[0_0_16px_rgba(232,207,160,0.18)]"
          : unlocked
            ? "border-[#465567]/60 bg-[#171E27] hover:border-[#BDA06E]/55"
            : "border-slate-700/60 bg-[#12171E]/85 opacity-85 hover:border-slate-500"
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
