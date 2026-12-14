"use client";

import { useState } from "react";
import type { GeneralEntity } from "@/domain/entities/game-models";
import { resolveGeneralPortraitUrl } from "../assets/portrait-resolver";
import { FACTION_BANNER } from "./TacticsHeroCard";

interface GeneralPortraitProps {
  readonly general: GeneralEntity;
  readonly className?: string;
}

/** 삼국지 정통 샴페인 골드 초상화 프레임 (AAA v2 키아트 자동 우선 + v1/실루엣 안전 폴백) */
export function GeneralPortrait({ general, className = "h-14 w-14" }: GeneralPortraitProps) {
  const style = FACTION_BANNER[general.faction];
  const primarySrc = resolveGeneralPortraitUrl(general);
  const fallbackSrc =
    general.portraitUrl && general.portraitUrl !== primarySrc ? general.portraitUrl : null;
  const [imgStage, setImgStage] = useState<0 | 1 | 2>(0);
  const portraitSrc =
    imgStage === 0 ? primarySrc : imgStage === 1 ? fallbackSrc : null;

  if (portraitSrc) {
    return (
      <div className={`tactics-card-frame relative overflow-hidden rounded-[2px] bg-[#182028] ${className}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={portraitSrc}
          alt={general.name}
          loading="lazy"
          decoding="async"
          onError={() => setImgStage((prev) => (prev === 0 && fallbackSrc ? 1 : 2))}
          className="h-full w-full object-cover object-top"
        />
        <span className={`absolute left-0 top-0 border-b border-r px-1 py-0.5 text-[9px] font-bold ${style.ribbonBg}`}>
          {style.label}
        </span>
      </div>
    );
  }

  return (
    <div
      className={`tactics-card-frame relative flex items-center justify-center overflow-hidden rounded-[2px] bg-gradient-to-b ${style.fallbackBg} ${className}`}
    >
      <div className="relative z-10 text-center">
        <div className="font-serif text-lg font-bold leading-none text-[#EFE7D6] drop-shadow">
          {general.name.slice(0, 1)}
        </div>
        <div className="mt-0.5 text-[9px] font-semibold text-[#DFC186]">
          {style.label} · {general.name}
        </div>
      </div>
    </div>
  );
}
