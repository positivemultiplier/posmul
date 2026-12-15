"use client";

import {
  Castle,
  Compass,
  Flag,
  Gift,
  Palette,
  ScrollText,
  Swords,
} from "lucide-react";
import { soundEngine } from "../assets/sound-engine";

interface LeftRailIconsHudProps {
  readonly hasPlayer: boolean;
  readonly welfareBadgeCount: number;
  readonly chronicleBadgeCount: number;
  readonly isCastleOpen: boolean;
  readonly onOpenFormation: () => void;
  readonly onOpenEvents: () => void;
  readonly onOpenAlliancePolicy: () => void;
  readonly onOpenCommunityLounge: () => void;
  readonly onOpenCosmetics: () => void;
  readonly onToggleReturnOrExitCastle: () => void;
}

/**
 * 삼국지: 천하결전 기준 좌측 세로 원형 아이콘 열(B-4) + 좌하단 큰 원형 [귀환/출성] 버튼(B-5)
 * - 모바일 가로 화면에서도 여백을 유지하며 동일 구조 유지
 */
export function LeftRailIconsHud({
  hasPlayer,
  welfareBadgeCount,
  chronicleBadgeCount,
  isCastleOpen,
  onOpenFormation,
  onOpenEvents,
  onOpenAlliancePolicy,
  onOpenCommunityLounge,
  onOpenCosmetics,
  onToggleReturnOrExitCastle,
}: LeftRailIconsHudProps) {
  const railButtons = [
    {
      id: "formation",
      label: "행군포진",
      icon: Swords,
      badge: 0,
      accent: "border-sky-400/60 text-sky-200",
      onClick: onOpenFormation,
    },
    {
      id: "events",
      label: "이벤트",
      icon: Gift,
      badge: welfareBadgeCount,
      accent: "border-amber-400/65 text-amber-200",
      onClick: onOpenEvents,
    },
    {
      id: "alliance-policy",
      label: "동맹계책",
      icon: Flag,
      badge: 0,
      accent: "border-emerald-400/60 text-emerald-200",
      onClick: onOpenAlliancePolicy,
    },
    {
      id: "lounge",
      label: "공식라운지",
      icon: ScrollText,
      badge: chronicleBadgeCount,
      accent: "border-purple-400/60 text-purple-200",
      onClick: onOpenCommunityLounge,
    },
    {
      id: "cosmetics",
      label: "구독치장",
      icon: Palette,
      badge: 0,
      accent: "border-rose-400/55 text-rose-200",
      onClick: onOpenCosmetics,
    },
  ] as const;

  return (
    <>
      {/* B-4. 좌측 세로 원형 아이콘 열 */}
      <div className="pointer-events-none fixed left-2 top-[84px] z-20 flex flex-col gap-1.5 sm:left-3 sm:top-[88px]">
        {railButtons.map((btn) => {
          const Icon = btn.icon;
          return (
            <button
              key={btn.id}
              type="button"
              onClick={() => {
                soundEngine.playClick();
                btn.onClick();
              }}
              title={btn.label}
              className="pointer-events-auto group relative flex flex-col items-center"
            >
              <span
                className={`flex h-9 w-9 items-center justify-center rounded-full border-2 bg-[#111824]/92 shadow-[0_4px_14px_rgba(0,0,0,0.72)] backdrop-blur-sm transition group-hover:scale-105 group-hover:bg-[#1B2638] sm:h-10 sm:w-10 ${btn.accent}`}
              >
                <Icon className="h-4 w-4" />
              </span>
              <span className="-mt-1.5 rounded bg-[#0C111A]/92 px-1 py-px text-[8.5px] font-black tracking-tight text-[#EFE7D6] shadow">
                {btn.label}
              </span>
              {btn.badge > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full border border-white/60 bg-[#DC2626] px-1 font-mono text-[8.5px] font-black text-white shadow">
                  {btn.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* B-5. 좌하단 큰 원형 [귀환 / 출성] 버튼 */}
      {hasPlayer && (
        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            onToggleReturnOrExitCastle();
          }}
          title={isCastleOpen ? "전장 지도로 출성" : "본성 내성 귀환 · 본성 중심 이동"}
          className="pointer-events-auto fixed bottom-[64px] left-2 z-20 flex h-14 w-14 flex-col items-center justify-center rounded-full border-2 border-[#F0D395] bg-gradient-to-b from-[#3A2B14]/95 to-[#18120B]/95 text-[#FEF08A] shadow-[0_6px_22px_rgba(0,0,0,0.85)] transition hover:scale-105 hover:brightness-110 sm:bottom-[68px] sm:left-3 sm:h-16 sm:w-16"
        >
          {isCastleOpen ? (
            <Compass className="h-5 w-5 text-emerald-300" />
          ) : (
            <Castle className="h-5 w-5 text-[#FACC15]" />
          )}
          <span className="mt-0.5 text-[10px] font-black tracking-wider">
            {isCastleOpen ? "출성" : "귀환"}
          </span>
        </button>
      )}
    </>
  );
}
