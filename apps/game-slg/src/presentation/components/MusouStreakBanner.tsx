"use client";

import { Crown, Flame, Home, ScrollText, Swords } from "lucide-react";

export interface MusouBannerState {
  readonly id: string;
  readonly streakCount: number;
  readonly title: string;
  readonly subtitle: string;
  readonly commanderName: string;
  readonly portraitUrl: string | null;
  readonly isMusou: boolean;
  readonly isComplete: boolean;
}

interface MusouStreakBannerProps {
  readonly banner: MusouBannerState;
  readonly onOpenReport: () => void;
}

/**
 * 연참 돌파 · 천하무쌍(天下無雙) 실시간 전장 액션 캘리그래피 배너
 * - 지도 위 행군·쌍검 충돌·패배 적군 본성 귀환 연출을 가리지 않도록 상단-중앙 오버레이로 폭발!
 */
export function MusouStreakBanner({ banner, onOpenReport }: MusouStreakBannerProps) {
  const isGrand = banner.isMusou || banner.streakCount >= 3;

  return (
    <div className="pointer-events-none fixed inset-x-0 top-24 z-40 flex flex-col items-center px-3 sm:top-20">
      <div
        key={banner.id}
        className={`animate-cutin pointer-events-auto relative flex max-w-xl items-center gap-3 overflow-hidden rounded-[3px] border-2 px-4 py-2.5 shadow-[0_12px_48px_rgba(0,0,0,0.88)] backdrop-blur-md ${
          banner.isMusou
            ? "border-[#FEF08A] bg-gradient-to-r from-[#3B0D08]/95 via-[#7C2D12]/95 to-[#3B0D08]/95 shadow-[0_0_40px_rgba(250,204,21,0.55)]"
            : isGrand
              ? "border-orange-300/90 bg-gradient-to-r from-[#2D100C]/95 via-[#5C1D11]/95 to-[#2D100C]/95 shadow-[0_0_28px_rgba(249,115,22,0.45)]"
              : "border-[#E8CFA0]/85 bg-gradient-to-r from-[#1A1F2A]/95 via-[#302516]/95 to-[#1A1F2A]/95"
        }`}
      >
        {/* 좌측 주장 초상화 + 황금 광휘 */}
        <div
          className={`relative h-12 w-12 shrink-0 overflow-hidden rounded-full border-2 shadow-lg ${
            banner.isMusou ? "border-[#FEF08A]" : "border-orange-300"
          }`}
        >
          {banner.portraitUrl ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={banner.portraitUrl}
              alt={banner.commanderName}
              className="h-full w-full object-cover object-[50%_18%]"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-amber-900 font-black text-amber-100">
              {banner.commanderName.slice(0, 1)}
            </div>
          )}
        </div>

        {/* 중앙 연참 · 천하무쌍 캘리그래피 */}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            {banner.isMusou ? (
              <Crown className="h-4 w-4 animate-bounce text-[#FEF08A]" />
            ) : isGrand ? (
              <Flame className="h-4 w-4 animate-pulse text-orange-300" />
            ) : (
              <Swords className="h-4 w-4 text-amber-300" />
            )}
            <span
              className={`font-serif font-black tracking-[0.12em] drop-shadow ${
                banner.isMusou
                  ? "text-base text-[#FEF9C3] sm:text-lg"
                  : isGrand
                    ? "text-sm text-[#FFEDD5] sm:text-base"
                    : "text-sm text-[#FFF3D1]"
              }`}
            >
              {banner.title}
            </span>
          </div>
          <p className="mt-0.5 flex items-center gap-1 text-[11px] font-bold text-amber-100/95">
            <Home className="h-3 w-3 shrink-0 text-emerald-300" />
            <span className="truncate">{banner.subtitle}</span>
          </p>
        </div>

        {/* 우측 상세 리플레이 바로가기 버튼 */}
        <button
          type="button"
          onClick={onOpenReport}
          className="tactics-btn-gold flex shrink-0 items-center gap-1 rounded-[2px] px-2.5 py-1.5 text-[11px] font-black shadow"
        >
          <ScrollText className="h-3.5 w-3.5" />
          {banner.isComplete ? "전과 보기" : "스킵·전과"}
        </button>
      </div>
    </div>
  );
}
