"use client";

import { BookOpen, Building2, Crown, Flag, Gift, Home, ScrollText, Sparkles, Swords, Users } from "lucide-react";

interface BottomCommandDockProps {
  readonly hasPlayer: boolean;
  readonly reportCount: number;
  readonly chronicleBadgeCount?: number;
  readonly onOpenCastle: () => void;
  readonly onOpenSquad: () => void;
  readonly onOpenGenerals?: () => void;
  readonly onOpenTactics?: () => void;
  readonly onOpenTavern: () => void;
  readonly onOpenDonation: () => void;
  readonly onOpenChronicle?: () => void;
  readonly onOpenAlliance: () => void;
  readonly onOpenReports: () => void;
  readonly onFocusHome: () => void;
}

/** 하단 고대비 칠기 슬레이트 명령 Dock */
export function BottomCommandDock({
  hasPlayer,
  reportCount,
  chronicleBadgeCount = 0,
  onOpenCastle,
  onOpenSquad,
  onOpenGenerals,
  onOpenTactics,
  onOpenTavern,
  onOpenDonation,
  onOpenChronicle,
  onOpenAlliance,
  onOpenReports,
  onFocusHome,
}: BottomCommandDockProps) {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-20 flex items-center justify-center border-t border-[#BDA06E]/50 bg-[#121820]/96 px-1.5 py-2 shadow-[0_-6px_24px_rgba(0,0,0,0.72)] backdrop-blur-md">
      <div className="flex w-full max-w-3xl items-center justify-around gap-1">
        <DockButton icon={<Building2 className="h-4 w-4" />} label="내성" disabled={!hasPlayer} onClick={onOpenCastle} />
        <DockButton icon={<Swords className="h-4 w-4" />} label="군영" disabled={!hasPlayer} onClick={onOpenSquad} />
        {onOpenGenerals && <DockButton icon={<Users className="h-4 w-4 text-[#DFC186]" />} label="무장" disabled={!hasPlayer} onClick={onOpenGenerals} />}
        {onOpenTactics && <DockButton icon={<BookOpen className="h-4 w-4 text-sky-300" />} label="전법" disabled={!hasPlayer} onClick={onOpenTactics} />}
        <DockButton icon={<Sparkles className="h-4 w-4 text-[#F0D395]" />} label="주점" disabled={!hasPlayer} onClick={onOpenTavern} />
        <DockButton icon={<Gift className="h-4 w-4 text-[#1E1910]" />} label="기부성채" highlight onClick={onOpenDonation} />
        {onOpenChronicle && (
          <DockButton
            icon={<Crown className="h-4 w-4 text-[#F0D395]" />}
            label="천하·보스"
            badgeCount={chronicleBadgeCount}
            onClick={onOpenChronicle}
          />
        )}
        <DockButton icon={<Flag className="h-4 w-4" />} label="연맹" disabled={!hasPlayer} onClick={onOpenAlliance} />
        <DockButton icon={<ScrollText className="h-4 w-4" />} label={`전보(${reportCount})`} disabled={!hasPlayer} onClick={onOpenReports} />
        <DockButton icon={<Home className="h-4 w-4" />} label="본성" disabled={!hasPlayer} onClick={onFocusHome} />
      </div>
    </nav>
  );
}

function DockButton({
  icon,
  label,
  disabled,
  highlight,
  badgeCount = 0,
  onClick,
}: {
  readonly icon: React.ReactNode;
  readonly label: string;
  readonly disabled?: boolean;
  readonly highlight?: boolean;
  readonly badgeCount?: number;
  readonly onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`relative flex flex-1 flex-col items-center justify-center gap-0.5 rounded-[3px] px-1.5 py-1.5 text-[10px] font-bold transition sm:text-[11px] ${
        highlight
          ? "tactics-btn-gold border border-[#F0D395]"
          : "border border-transparent text-[#EFE7D6] hover:border-[#BDA06E]/45 hover:bg-[#1E2733] disabled:text-[#7E8FA3] disabled:opacity-70"
      }`}
    >
      {icon}
      <span className="truncate">{label}</span>
      {badgeCount > 0 && (
        <span className="absolute right-1 top-1 flex h-3.5 min-w-[14px] items-center justify-center rounded-full bg-[#C93B32] px-1 font-mono text-[9px] font-black text-white shadow">
          {badgeCount}
        </span>
      )}
    </button>
  );
}
