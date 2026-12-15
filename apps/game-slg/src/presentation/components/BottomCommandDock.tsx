"use client";

import { useState } from "react";
import {
  Backpack,
  BookOpen,
  Building2,
  ChevronDown,
  ChevronUp,
  Crown,
  Flag,
  Gift,
  Home,
  Palette,
  ScrollText,
  Settings,
  Sparkles,
  Swords,
  Users,
} from "lucide-react";
import { soundEngine } from "../assets/sound-engine";

interface BottomCommandDockProps {
  readonly hasPlayer: boolean;
  readonly reportCount: number;
  readonly chronicleBadgeCount?: number;
  readonly hideGachaInFirstSession?: boolean;
  readonly onOpenCastle: () => void;
  readonly onOpenSquad: () => void;
  readonly onOpenGenerals?: () => void;
  readonly onOpenTactics?: () => void;
  readonly onOpenTavern: () => void;
  readonly onOpenDonation: () => void;
  readonly onOpenChronicle?: () => void;
  readonly onOpenAlliance: () => void;
  readonly onOpenReports: () => void;
  readonly onOpenBackpack?: () => void;
  readonly onOpenAppearance?: () => void;
  readonly onOpenSettings?: () => void;
  readonly onFocusHome: () => void;
}

/**
 * 정통 삼국지 SLG 깔끔한 하단 Dock + ▲ 올려보기 확장 서랍
 * - 메인 5탭: 무장(카드 창고) · 전법 · 편성 · 동맹 · 내정 + ▲ 올려보기
 * - 올려보기 서랍: 패업 · 배낭 · 외형 · 설정 · 등용(주점) · 기부성채 · 전보 · 본성
 */
export function BottomCommandDock({
  hasPlayer,
  reportCount,
  chronicleBadgeCount = 0,
  hideGachaInFirstSession = false,
  onOpenCastle,
  onOpenSquad,
  onOpenGenerals,
  onOpenTactics,
  onOpenTavern,
  onOpenDonation,
  onOpenChronicle,
  onOpenAlliance,
  onOpenReports,
  onOpenBackpack,
  onOpenAppearance,
  onOpenSettings,
  onFocusHome,
}: BottomCommandDockProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  const runAndClose = (fn?: () => void) => {
    soundEngine.playClick();
    setDrawerOpen(false);
    fn?.();
  };

  const drawerBadgeTotal = chronicleBadgeCount + (reportCount > 0 ? 1 : 0);

  return (
    <div className="fixed inset-x-0 bottom-0 z-30 flex flex-col items-center">
      {/* ▲ 올려보기 확장 서랍 (패업 · 배낭 · 외형 · 설정 · 등용 · 기부성채 · 전보 · 본성) */}
      {drawerOpen && (
        <>
          <button
            type="button"
            aria-label="올려보기 닫기"
            onClick={() => setDrawerOpen(false)}
            className="fixed inset-0 z-[32] bg-black/45 backdrop-blur-[1px]"
          />
          <div className="slg-frame relative z-[35] mb-1.5 w-[calc(100%-16px)] max-w-2xl rounded-t-xl border border-[#BDA06E]/55 bg-[#121820]/98 p-3 shadow-[0_-12px_40px_rgba(0,0,0,0.85)]">
            <div className="mb-2 flex items-center justify-between border-b border-[#BDA06E]/25 pb-1.5">
              <span className="text-[11px] font-bold tracking-wider text-[#DFC186]">
                전체 명령 메뉴
              </span>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="text-[10px] text-slate-400 hover:text-white"
              >
                접기 ▼
              </button>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {onOpenChronicle && (
                <DrawerButton
                  icon={<Crown className="h-4 w-4 text-amber-300" />}
                  label="패업"
                  badgeCount={chronicleBadgeCount}
                  onClick={() => runAndClose(onOpenChronicle)}
                />
              )}
              {onOpenBackpack && (
                <DrawerButton
                  icon={<Backpack className="h-4 w-4 text-emerald-300" />}
                  label="배낭"
                  disabled={!hasPlayer}
                  onClick={() => runAndClose(onOpenBackpack)}
                />
              )}
              {onOpenAppearance && (
                <DrawerButton
                  icon={<Palette className="h-4 w-4 text-purple-300" />}
                  label="외형"
                  disabled={!hasPlayer}
                  onClick={() => runAndClose(onOpenAppearance)}
                />
              )}
              {onOpenSettings && (
                <DrawerButton
                  icon={<Settings className="h-4 w-4 text-slate-300" />}
                  label="설정"
                  onClick={() => runAndClose(onOpenSettings)}
                />
              )}
              {!hideGachaInFirstSession && (
                <DrawerButton
                  icon={<Sparkles className="h-4 w-4 text-[#F0D395]" />}
                  label="등용(주점)"
                  disabled={!hasPlayer}
                  onClick={() => runAndClose(onOpenTavern)}
                />
              )}
              <DrawerButton
                icon={<Gift className="h-4 w-4 text-[#1E1910]" />}
                label="기부성채"
                highlight
                onClick={() => runAndClose(onOpenDonation)}
              />
              <DrawerButton
                icon={<ScrollText className="h-4 w-4 text-sky-300" />}
                label={`전보(${reportCount})`}
                disabled={!hasPlayer}
                onClick={() => runAndClose(onOpenReports)}
              />
              <DrawerButton
                icon={<Home className="h-4 w-4 text-[#DFC186]" />}
                label="본성 이동"
                disabled={!hasPlayer}
                onClick={() => runAndClose(onFocusHome)}
              />
            </div>
          </div>
        </>
      )}

      {/* 하단 핵심 5탭 + ▲ 올려보기 바 (지저분함 최소화) */}
      <nav className="relative z-[35] flex w-full items-center justify-center border-t border-[#BDA06E]/55 bg-[#121820]/96 px-2 py-2 shadow-[0_-6px_24px_rgba(0,0,0,0.75)] backdrop-blur-md">
        <div className="flex w-full max-w-2xl items-center justify-around gap-1.5">
          {onOpenGenerals && (
            <DockButton
              icon={<Users className="h-4 w-4 text-[#F0D395]" />}
              label="무장"
              disabled={!hasPlayer}
              onClick={() => runAndClose(onOpenGenerals)}
            />
          )}
          {onOpenTactics && (
            <DockButton
              icon={<BookOpen className="h-4 w-4 text-sky-300" />}
              label="전법"
              disabled={!hasPlayer}
              onClick={() => runAndClose(onOpenTactics)}
            />
          )}
          <DockButton
            icon={<Swords className="h-4 w-4 text-amber-300" />}
            label="편성"
            disabled={!hasPlayer}
            onClick={() => runAndClose(onOpenSquad)}
          />
          <DockButton
            icon={<Flag className="h-4 w-4 text-emerald-300" />}
            label="동맹"
            disabled={!hasPlayer}
            onClick={() => runAndClose(onOpenAlliance)}
          />
          <DockButton
            icon={<Building2 className="h-4 w-4 text-[#DFC186]" />}
            label="내정"
            disabled={!hasPlayer}
            onClick={() => runAndClose(onOpenCastle)}
          />
          <DockButton
            icon={drawerOpen ? <ChevronDown className="h-4 w-4 text-[#1E1910]" /> : <ChevronUp className="h-4 w-4 text-[#F0D395]" />}
            label={drawerOpen ? "접기" : "올려보기"}
            highlight={drawerOpen}
            badgeCount={!drawerOpen ? drawerBadgeTotal : 0}
            onClick={() => {
              soundEngine.playClick();
              setDrawerOpen((v) => !v);
            }}
          />
        </div>
      </nav>
    </div>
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
      className={`relative flex flex-1 flex-col items-center justify-center gap-0.5 rounded-[3px] px-2 py-1.5 text-[11px] font-bold transition ${
        highlight
          ? "tactics-btn-gold border border-[#F0D395]"
          : "border border-[#465567]/40 bg-[#171F2A]/80 text-[#EFE7D6] hover:border-[#BDA06E]/70 hover:bg-[#1E2733] disabled:opacity-45"
      }`}
    >
      {icon}
      <span className="truncate">{label}</span>
      {badgeCount > 0 && (
        <span className="absolute right-1.5 top-1 flex h-3.5 min-w-[14px] items-center justify-center rounded-full bg-[#C93B32] px-1 font-mono text-[9px] font-black text-white shadow">
          {badgeCount}
        </span>
      )}
    </button>
  );
}

function DrawerButton({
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
      className={`relative flex flex-col items-center justify-center gap-1 rounded-md border px-2 py-2.5 text-[11px] font-bold transition ${
        highlight
          ? "tactics-btn-gold border-[#F0D395]"
          : "border-[#465567]/60 bg-[#18212C] text-[#EFE7D6] hover:border-[#E8CFA0]/70 hover:bg-[#222D3B] disabled:opacity-40"
      }`}
    >
      {icon}
      <span className="truncate">{label}</span>
      {badgeCount > 0 && (
        <span className="absolute right-1.5 top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#C93B32] px-1 font-mono text-[9px] font-black text-white">
          {badgeCount}
        </span>
      )}
    </button>
  );
}
