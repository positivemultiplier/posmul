"use client";

import { useState } from "react";
import {
  Backpack,
  BookOpen,
  Briefcase,
  Castle,
  ChevronDown,
  ChevronUp,
  Clock,
  Compass,
  Flag,
  Gift,
  Mail,
  Map as MapIcon,
  Palette,
  ScrollText,
  Shield,
  Sparkles,
  Swords,
  Trophy,
  Users,
} from "lucide-react";
import { SHORTCUT_LEGEND_ITEMS } from "@/domain/services/cheongyeol-endgame-polish";
import { SLG_FEATURE_FLAGS } from "@/domain/services/slg-feature-flags";
import { soundEngine } from "../assets/sound-engine";

interface BottomCommandDockProps {
  readonly hasPlayer: boolean;
  readonly reportCount: number;
  readonly chronicleBadgeCount?: number;
  readonly welfareBadgeCount?: number;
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
  readonly onOpenCommunityLounge?: () => void;
  readonly onOpenArenaStrategist?: () => void;
  readonly onOpenEvents?: () => void;
  readonly onOpenWelfare?: () => void;
  readonly onOpenThreeLaneCommand?: () => void;
  readonly onOpenSeason3DayWar?: () => void;
  readonly onOpenSettings?: () => void;
  readonly onFocusHome: () => void;
}

/**
 * 삼국지: 천하결전 기준 하단 중앙 핵심 5대 메뉴바 (무장 · 등용 · 출전 · 동맹 · 전보) + [▲ 더보기]
 * - 지도 시야를 극대화하고, 좌측에서 옮긴 공식라운지·구독치장 및 직업·탐방·보조 기능을 확장 서랍에 정돈
 */
export function BottomCommandDock({
  hasPlayer,
  reportCount,
  chronicleBadgeCount = 0,
  welfareBadgeCount = 0,
  generalBadgeCount = 0,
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
  onOpenCommunityLounge,
  onOpenArenaStrategist,
  onOpenEvents,
  onOpenWelfare,
  onOpenThreeLaneCommand,
  onOpenSeason3DayWar,
}: BottomCommandDockProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  const runAndClose = (fn?: () => void) => {
    soundEngine.playClick();
    setDrawerOpen(false);
    fn?.();
  };

  const showPhase2 = SLG_FEATURE_FLAGS.ENABLE_PHASE2_PANELS;
  const extraBadgeCount = showPhase2 ? chronicleBadgeCount + welfareBadgeCount : 0;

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
            <div className={`grid gap-1.5 ${showPhase2 ? "grid-cols-4" : "grid-cols-3"}`}>
              {onOpenTactics && (
                <MiniDrawerBtn
                  icon={<BookOpen className="h-4 w-4 text-sky-300" />}
                  label="전법"
                  onClick={() => runAndClose(onOpenTactics)}
                />
              )}
              {onOpenBackpack && (
                <MiniDrawerBtn
                  icon={<Backpack className="h-4 w-4 text-amber-200" />}
                  label="배낭"
                  disabled={!hasPlayer}
                  onClick={() => runAndClose(onOpenBackpack)}
                />
              )}
              {onOpenRanking && (
                <MiniDrawerBtn
                  icon={<Trophy className="h-4 w-4 text-amber-300" />}
                  label="명예전당"
                  onClick={() => runAndClose(onOpenRanking)}
                />
              )}
              {showPhase2 && onOpenArenaStrategist && (
                <MiniDrawerBtn
                  icon={<Shield className="h-4 w-4 text-yellow-300" />}
                  label="연무·군사"
                  onClick={() => runAndClose(onOpenArenaStrategist)}
                />
              )}
              {showPhase2 && onOpenEvents && (
                <MiniDrawerBtn
                  icon={<Gift className="h-4 w-4 text-amber-300" />}
                  label="이벤트"
                  onClick={() => runAndClose(onOpenEvents)}
                />
              )}
              {showPhase2 && hasPlayer && onOpenWelfare && (
                <MiniDrawerBtn
                  icon={<Mail className="h-4 w-4 text-emerald-300" />}
                  label="서신·복지"
                  badge={welfareBadgeCount}
                  onClick={() => runAndClose(onOpenWelfare)}
                />
              )}
              {showPhase2 && onOpenThreeLaneCommand && (
                <MiniDrawerBtn
                  icon={<MapIcon className="h-4 w-4 text-emerald-300" />}
                  label="3라인 전장"
                  onClick={() => runAndClose(onOpenThreeLaneCommand)}
                />
              )}
              {showPhase2 && onOpenSeason3DayWar && (
                <MiniDrawerBtn
                  icon={<Clock className="h-4 w-4 text-amber-300" />}
                  label="3일천하"
                  onClick={() => runAndClose(onOpenSeason3DayWar)}
                />
              )}
              {showPhase2 && (
                <MiniDrawerBtn
                  icon={<Briefcase className="h-4 w-4 text-sky-300" />}
                  label="직업"
                  onClick={() => runAndClose(onOpenRoleProfession ?? onOpenCastle)}
                />
              )}
              {showPhase2 && (
                <MiniDrawerBtn
                  icon={<Compass className="h-4 w-4 text-emerald-300" />}
                  label="탐방"
                  disabled={!hasPlayer}
                  onClick={() => runAndClose(onOpenExpedition ?? onOpenTavern)}
                />
              )}
              {showPhase2 && (
                <MiniDrawerBtn
                  icon={<Gift className="h-4 w-4 text-emerald-300" />}
                  label="기부성채"
                  onClick={() => runAndClose(onOpenDonation)}
                />
              )}
              {showPhase2 && onOpenCommunityLounge && (
                <MiniDrawerBtn
                  icon={<ScrollText className="h-4 w-4 text-purple-300" />}
                  label="공식라운지"
                  badge={chronicleBadgeCount}
                  onClick={() => runAndClose(onOpenCommunityLounge)}
                />
              )}
              {showPhase2 && onOpenChronicle && (
                <MiniDrawerBtn
                  icon={<Sparkles className="h-4 w-4 text-yellow-300" />}
                  label="패업"
                  badge={chronicleBadgeCount}
                  onClick={() => runAndClose(onOpenChronicle)}
                />
              )}
              {showPhase2 && onOpenAppearance && (
                <MiniDrawerBtn
                  icon={<Palette className="h-4 w-4 text-rose-300" />}
                  label="구독·치장"
                  onClick={() => runAndClose(onOpenAppearance)}
                />
              )}
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-[#BDA06E]/25 pt-2 text-[10.5px] text-slate-300">
              <span className="font-bold text-[#DFC186]">⌨️ 단축키</span>
              {SHORTCUT_LEGEND_ITEMS.map((item) => (
                <span
                  key={item.keyLabel}
                  className="inline-flex items-center gap-1 rounded border border-slate-600/70 bg-slate-900/90 px-1.5 py-0.5 text-[10px]"
                >
                  <kbd className="font-mono font-black text-amber-200">{item.keyLabel}</kbd>
                  <span className="text-slate-200">{item.label}</span>
                </span>
              ))}
            </div>
          </div>
        </>
      )}

      {/* 삼국지: 천하결전 핵심 6대 1탭 메뉴바 (내성 · 무장 · 등용 · 부대 · 동맹 · 전보) + 더보기 */}
      <nav
        aria-label="하단 주 메뉴"
        className="pointer-events-auto relative z-[34] flex items-center gap-1 rounded-xl border border-[#BDA06E]/60 bg-gradient-to-b from-[#1A222E]/92 to-[#0D121A]/95 px-2 py-1 shadow-[0_-6px_26px_rgba(0,0,0,0.82)] backdrop-blur-md sm:gap-1.5 sm:px-2.5"
      >
        <MainDockButton
          icon={<Castle className="h-4 w-4 text-[#DFC186] sm:h-[18px] sm:w-[18px]" />}
          label="내성"
          shortcutHint="C"
          badgeCount={0}
          disabled={!hasPlayer}
          onClick={() => runAndClose(onOpenCastle)}
        />
        <MainDockButton
          icon={<Users className="h-4 w-4 sm:h-[18px] sm:w-[18px]" />}
          label="무장"
          badgeCount={generalBadgeCount}
          disabled={!hasPlayer}
          onClick={() => runAndClose(onOpenGenerals ?? onOpenSquad)}
        />
        <MainDockButton
          icon={<Sparkles className="h-4 w-4 text-amber-300 sm:h-[18px] sm:w-[18px]" />}
          label="등용"
          badgeCount={0}
          disabled={!hasPlayer}
          onClick={() => runAndClose(onOpenTavern)}
        />
        <MainDockButton
          icon={<Swords className="h-4 w-4 sm:h-[18px] sm:w-[18px]" />}
          label="부대"
          shortcutHint="B"
          highlight
          badgeCount={0}
          disabled={!hasPlayer}
          onClick={() => runAndClose(onOpenSquad)}
        />
        <MainDockButton
          icon={<Flag className="h-4 w-4 sm:h-[18px] sm:w-[18px]" />}
          label="동맹"
          badgeCount={0}
          disabled={!hasPlayer}
          onClick={() => runAndClose(onOpenAlliance)}
        />
        <MainDockButton
          icon={<ScrollText className="h-4 w-4 sm:h-[18px] sm:w-[18px]" />}
          label="전보"
          shortcutHint="R"
          badgeCount={reportCount}
          disabled={!hasPlayer}
          onClick={() => runAndClose(onOpenReports)}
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
  shortcutHint,
  badgeCount = 0,
  highlight = false,
  disabled = false,
  onClick,
}: {
  readonly icon: React.ReactNode;
  readonly label: string;
  readonly shortcutHint?: string;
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
      title={shortcutHint ? `${label} (단축키 ${shortcutHint})` : label}
      className={`relative flex h-12 min-w-[56px] flex-col items-center justify-center gap-0.5 rounded-lg border px-2.5 transition disabled:opacity-40 sm:h-[52px] sm:min-w-[72px] sm:px-3.5 ${
        highlight
          ? "border-[#FACC15] bg-gradient-to-b from-[#6B4E19] to-[#3B2A0B] text-[#FFF7CC] shadow-[0_0_14px_rgba(250,204,21,0.35)] hover:brightness-110"
          : "border-[#6B7D94]/75 bg-gradient-to-b from-[#253040] to-[#151C26] text-[#F5EFE0] hover:border-[#E8C56E] hover:text-[#FEF08A]"
      }`}
    >
      {shortcutHint && (
        <kbd className="pointer-events-none absolute left-1 top-0.5 hidden rounded bg-black/55 px-1 font-mono text-[8.5px] font-black text-amber-200/85 sm:inline">
          {shortcutHint}
        </kbd>
      )}
      {icon}
      <span className="text-[11.5px] font-black tracking-wide sm:text-xs">{label}</span>
      {badgeCount > 0 && (
        <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full border border-white/70 bg-[#DC2626] px-1 font-mono text-[9px] font-black text-white shadow">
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
