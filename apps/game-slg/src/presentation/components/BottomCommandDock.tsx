"use client";

import { useState } from "react";
import {
  Backpack,
  BookOpen,
  Briefcase,
  ChevronDown,
  ChevronUp,
  Compass,
  Flag,
  Gift,
  Palette,
  ScrollText,
  Sparkles,
  Swords,
  Trophy,
  Users,
} from "lucide-react";
import { soundEngine } from "../assets/sound-engine";

interface BottomCommandDockProps {
  readonly hasPlayer: boolean;
  readonly reportCount: number;
  readonly chronicleBadgeCount?: number;
  readonly generalBadgeCount?: number;
  readonly hideGachaInFirstSession?: boolean;
  readonly onOpenCastle: () => void;
  readonly onOpenSquad: () => void;
  readonly onOpenGenerals?: () => void;
  readonly onOpenTactics?: () => void;
  readonly onOpenTavern: () => void;
  readonly onOpenExpedition?: () => void;
  readonly onOpenDonation: () => void;
  readonly onOpenChronicle?: () => void;
  readonly onOpenAlliance: () => void;
  readonly onOpenReports: () => void;
  readonly onOpenBackpack?: () => void;
  readonly onOpenAppearance?: () => void;
  readonly onOpenRanking?: () => void;
  readonly onOpenRoleProfession?: () => void;
  readonly onOpenSettings?: () => void;
  readonly onFocusHome: () => void;
}

/**
 * 삼국지: 천하결전 기준 하단 중앙 대형 5대 메뉴바 (D-8 · D-9)
 * - 메인 5버튼: 무장 · 동맹 · 직업 · 출전 · 탐방 + 빨간 점/숫자 알림 배지
 * - 보조 메뉴는 우측 최소 [▲] 확장 서랍에 모아 중복 버튼 제거
 */
export function BottomCommandDock({
  hasPlayer,
  reportCount,
  chronicleBadgeCount = 0,
  generalBadgeCount = 0,
  hideGachaInFirstSession = false,
  onOpenCastle,
  onOpenSquad,
  onOpenGenerals,
  onOpenTactics,
  onOpenTavern,
  onOpenExpedition,
  onOpenDonation,
  onOpenChronicle,
  onOpenAlliance,
  onOpenReports,
  onOpenBackpack,
  onOpenAppearance,
  onOpenRanking,
  onOpenRoleProfession,
}: BottomCommandDockProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  const runAndClose = (fn?: () => void) => {
    soundEngine.playClick();
    setDrawerOpen(false);
    fn?.();
  };

  const extraBadgeCount = reportCount + chronicleBadgeCount;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex flex-col items-center pb-1.5">
      {drawerOpen && (
        <>
          <button
            type="button"
            aria-label="확장 메뉴 닫기"
            onClick={() => setDrawerOpen(false)}
            className="pointer-events-auto fixed inset-0 z-[32] bg-black/45 backdrop-blur-[1px]"
          />
          <div className="slg-frame pointer-events-auto relative z-[35] mb-1.5 w-[calc(100%-24px)] max-w-lg rounded-lg border border-[#BDA06E]/60 bg-[#121822]/98 p-2.5 shadow-[0_-12px_40px_rgba(0,0,0,0.88)]">
            <div className="mb-2 flex items-center justify-between border-b border-[#BDA06E]/25 pb-1">
              <span className="text-[11px] font-black text-[#DFC186]">보조 메뉴</span>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="text-[10px] text-slate-400 hover:text-white"
              >
                닫기 ▼
              </button>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {onOpenTactics && (
                <MiniDrawerBtn
                  icon={<BookOpen className="h-4 w-4 text-sky-300" />}
                  label="전법"
                  onClick={() => runAndClose(onOpenTactics)}
                />
              )}
              <MiniDrawerBtn
                icon={<Gift className="h-4 w-4 text-emerald-300" />}
                label="기부성채"
                onClick={() => runAndClose(onOpenDonation)}
              />
              {onOpenRanking && (
                <MiniDrawerBtn
                  icon={<Trophy className="h-4 w-4 text-amber-300" />}
                  label="명예전당"
                  onClick={() => runAndClose(onOpenRanking)}
                />
              )}
              <MiniDrawerBtn
                icon={<ScrollText className="h-4 w-4 text-sky-200" />}
                label="전보"
                badge={reportCount}
                onClick={() => runAndClose(onOpenReports)}
              />
              {onOpenBackpack && (
                <MiniDrawerBtn
                  icon={<Backpack className="h-4 w-4 text-amber-200" />}
                  label="배낭"
                  disabled={!hasPlayer}
                  onClick={() => runAndClose(onOpenBackpack)}
                />
              )}
              {onOpenChronicle && (
                <MiniDrawerBtn
                  icon={<Sparkles className="h-4 w-4 text-yellow-300" />}
                  label="패업"
                  badge={chronicleBadgeCount}
                  onClick={() => runAndClose(onOpenChronicle)}
                />
              )}
              {onOpenAppearance && (
                <MiniDrawerBtn
                  icon={<Palette className="h-4 w-4 text-purple-300" />}
                  label="구독·치장"
                  onClick={() => runAndClose(onOpenAppearance)}
                />
              )}
              <MiniDrawerBtn
                icon={<Compass className="h-4 w-4 text-[#DFC186]" />}
                label="내성"
                disabled={!hasPlayer}
                onClick={() => runAndClose(onOpenCastle)}
              />
              {!hideGachaInFirstSession && (
                <MiniDrawerBtn
                  icon={<Gift className="h-4 w-4 text-amber-300" />}
                  label="등용 주점"
                  disabled={!hasPlayer}
                  onClick={() => runAndClose(onOpenTavern)}
                />
              )}
            </div>
          </div>
        </>
      )}

      {/* D-8 & D-9: 하단 중앙 대형 5대 버튼 (무장 · 동맹 · 직업 · 출전 · 탐방) + 알림 배지 */}
      <nav
        aria-label="하단 주 메뉴"
        className="pointer-events-auto relative z-[34] flex items-center gap-1 rounded-xl border-2 border-[#BDA06E]/65 bg-gradient-to-b from-[#1D2532]/96 to-[#0E131B]/98 px-2 py-1.5 shadow-[0_-6px_28px_rgba(0,0,0,0.85)] backdrop-blur-md sm:gap-1.5 sm:px-3"
      >
        <MainDockButton
          icon={<Users className="h-4 w-4 sm:h-5 sm:w-5" />}
          label="무장"
          badgeCount={generalBadgeCount}
          disabled={!hasPlayer}
          onClick={() => runAndClose(onOpenGenerals ?? onOpenSquad)}
        />
        <MainDockButton
          icon={<Flag className="h-4 w-4 sm:h-5 sm:w-5" />}
          label="동맹"
          badgeCount={0}
          disabled={!hasPlayer}
          onClick={() => runAndClose(onOpenAlliance)}
        />
        <MainDockButton
          icon={<Briefcase className="h-4 w-4 sm:h-5 sm:w-5" />}
          label="직업"
          badgeCount={chronicleBadgeCount > 0 ? chronicleBadgeCount : 0}
          onClick={() => runAndClose(onOpenRoleProfession ?? onOpenCastle)}
        />
        <MainDockButton
          icon={<Swords className="h-4 w-4 sm:h-5 sm:w-5" />}
          label="출전"
          highlight
          badgeCount={0}
          disabled={!hasPlayer}
          onClick={() => runAndClose(onOpenSquad)}
        />
        <MainDockButton
          icon={<Compass className="h-4 w-4 sm:h-5 sm:w-5" />}
          label="탐방"
          badgeCount={0}
          disabled={!hasPlayer}
          onClick={() => runAndClose(onOpenExpedition ?? onOpenTavern)}
        />

        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            setDrawerOpen((v) => !v);
          }}
          title="더보기 메뉴"
          className="relative flex h-11 w-9 flex-col items-center justify-center rounded-lg border border-slate-600/70 bg-[#141B25] text-[#DFC186] transition hover:border-[#F0D395] sm:h-12 sm:w-10"
        >
          {drawerOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
          <span className="text-[9px] font-bold">더보기</span>
          {extraBadgeCount > 0 && (
            <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full border border-white/60 bg-[#DC2626] px-1 font-mono text-[8.5px] font-black text-white">
              {extraBadgeCount > 9 ? "9+" : extraBadgeCount}
            </span>
          )}
        </button>
      </nav>
    </div>
  );
}

function MainDockButton({
  icon,
  label,
  badgeCount = 0,
  highlight = false,
  disabled = false,
  onClick,
}: {
  readonly icon: React.ReactNode;
  readonly label: string;
  readonly badgeCount?: number;
  readonly highlight?: boolean;
  readonly disabled?: boolean;
  readonly onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`relative flex h-11 min-w-[54px] flex-col items-center justify-center gap-0.5 rounded-lg border px-2.5 transition disabled:opacity-40 sm:h-12 sm:min-w-[68px] sm:px-3.5 ${
        highlight
          ? "border-[#FACC15] bg-gradient-to-b from-[#6B4E19] to-[#3B2A0B] text-[#FEF08A] shadow-[0_0_14px_rgba(250,204,21,0.32)] hover:brightness-110"
          : "border-[#5E6E82]/65 bg-gradient-to-b from-[#232D3B] to-[#151C26] text-[#EFE7D6] hover:border-[#E8C56E] hover:text-[#FEF08A]"
      }`}
    >
      {icon}
      <span className="text-[10.5px] font-black tracking-wide sm:text-[11px]">{label}</span>
      {badgeCount > 0 && (
        <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full border border-white/70 bg-[#DC2626] px-1 font-mono text-[8.5px] font-black text-white shadow">
          {badgeCount > 9 ? "9+" : badgeCount}
        </span>
      )}
    </button>
  );
}

function MiniDrawerBtn({
  icon,
  label,
  badge = 0,
  disabled = false,
  onClick,
}: {
  readonly icon: React.ReactNode;
  readonly label: string;
  readonly badge?: number;
  readonly disabled?: boolean;
  readonly onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="relative flex flex-col items-center justify-center gap-1 rounded border border-slate-700/80 bg-[#18212E] py-2 text-[10px] font-bold text-slate-100 hover:border-[#E8C56E] disabled:opacity-40"
    >
      {icon}
      <span>{label}</span>
      {badge > 0 && (
        <span className="absolute right-1 top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#DC2626] px-1 font-mono text-[8.5px] font-black text-white">
          {badge}
        </span>
      )}
    </button>
  );
}
