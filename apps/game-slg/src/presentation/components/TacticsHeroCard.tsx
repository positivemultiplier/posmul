"use client";

import { useState } from "react";
import type { GeneralEntity } from "@/domain/entities/game-models";
import type { TroopType } from "@/domain/value-objects/troop-type";
import { resolveGeneralPortraitUrl } from "../assets/portrait-resolver";

export const FACTION_BANNER: Record<
  GeneralEntity["faction"],
  {
    readonly label: string;
    readonly ribbonBg: string;
    readonly fallbackBg: string;
    readonly silkStroke: string;
    readonly glowHex: string;
  }
> = {
  WEI: {
    label: "위",
    ribbonBg: "bg-[#385273]/95 border-[#82A7D6]/60 text-[#E5F0FF]",
    fallbackBg: "from-[#27384F] via-[#1C2736] to-[#121821]",
    silkStroke: "#7BA4D9",
    glowHex: "#4E78B5",
  },
  SHU: {
    label: "촉",
    ribbonBg: "bg-[#2C644E]/95 border-[#6EC49F]/60 text-[#E6FFF4]",
    fallbackBg: "from-[#214738] via-[#173026] to-[#111B18]",
    silkStroke: "#6EC49F",
    glowHex: "#3E8C6B",
  },
  WU: {
    label: "오",
    ribbonBg: "bg-[#7D3A2B]/95 border-[#DF8B72]/60 text-[#FFEBE5]",
    fallbackBg: "from-[#522820] via-[#351B16] to-[#1C1211]",
    silkStroke: "#DF8B72",
    glowHex: "#A64A37",
  },
  QUN: {
    label: "군",
    ribbonBg: "bg-[#554769]/95 border-[#B59FD6]/60 text-[#F2EBFF]",
    fallbackBg: "from-[#3D334C] via-[#282133] to-[#16131D]",
    silkStroke: "#B59FD6",
    glowHex: "#776399",
  },
};

function getPrimaryTroopSymbol(general: GeneralEntity, preferred?: TroopType): string {
  const best: TroopType =
    preferred ??
    ((["CAVALRY", "SHIELD", "ARCHER", "SPEAR", "SIEGE"] as TroopType[]).find(
      (t) => general.aptitudes[t] === "S"
    ) ?? "SPEAR");
  if (best === "CAVALRY") return "기";
  if (best === "SHIELD") return "방";
  if (best === "ARCHER") return "궁";
  if (best === "SIEGE") return "병";
  return "창";
}

/** 미일러스트 무장 전용 고품격 동양 갑주·관모 실루엣 + 세력 비단 패턴 + 금박 이중 훈장 링 */
function NobleGeneralSilhouette({
  general,
  silkStroke,
  glowHex,
}: {
  readonly general: GeneralEntity;
  readonly silkStroke: string;
  readonly glowHex: string;
}) {
  const isStrategist = general.intellect > general.might + 4;
  const patternId = `silk-${general.code}`;
  const glowId = `glow-${general.code}`;

  return (
    <svg
      viewBox="0 0 160 240"
      className="h-full w-full"
      aria-label={`${general.name} 무장 실루엣`}
    >
      <defs>
        <pattern id={patternId} width="24" height="24" patternUnits="userSpaceOnUse">
          <path
            d="M12 1 L23 12 L12 23 L1 12 Z"
            fill="none"
            stroke={silkStroke}
            strokeOpacity="0.16"
            strokeWidth="0.9"
          />
          <circle cx="12" cy="12" r="2.2" fill="none" stroke="#DFC186" strokeOpacity="0.14" strokeWidth="0.7" />
        </pattern>
        <radialGradient id={glowId} cx="50%" cy="42%" r="48%">
          <stop offset="0%" stopColor={glowHex} stopOpacity="0.48" />
          <stop offset="65%" stopColor="#141A22" stopOpacity="0.15" />
          <stop offset="100%" stopColor="#0E1319" stopOpacity="0.6" />
        </radialGradient>
        <linearGradient id={`gold-${general.code}`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#F5DDA6" />
          <stop offset="55%" stopColor="#C9A45E" />
          <stop offset="100%" stopColor="#7C5E2B" />
        </linearGradient>
      </defs>

      {/* 세력 비단 격자 패턴 & 후광 */}
      <rect width="160" height="240" fill={`url(#${patternId})`} />
      <rect width="160" height="240" fill={`url(#${glowId})`} />

      {/* 금박 이중 훈장 링 */}
      <circle
        cx="80"
        cy="98"
        r="54"
        fill="none"
        stroke={`url(#gold-${general.code})`}
        strokeWidth="1.5"
        strokeOpacity="0.78"
      />
      <circle
        cx="80"
        cy="98"
        r="48"
        fill="none"
        stroke="#DFC186"
        strokeWidth="0.8"
        strokeDasharray="3 3"
        strokeOpacity="0.52"
      />
      {/* 4방위 금박 다이아 장식 */}
      {[
        { x: 80, y: 44 },
        { x: 134, y: 98 },
        { x: 80, y: 152 },
        { x: 26, y: 98 },
      ].map((pt, i) => (
        <polygon
          key={i}
          points={`${pt.x},${pt.y - 3} ${pt.x + 3},${pt.y} ${pt.x},${pt.y + 3} ${pt.x - 3},${pt.y}`}
          fill="#F0D395"
          fillOpacity="0.82"
        />
      ))}

      {/* 동양 무장 투구·갑주 또는 책사 관모·도포 실루엣 */}
      {isStrategist ? (
        <g>
          {/* 책사 관모(윤건) + 깃장식 */}
          <path
            d="M66 64 C66 50, 94 50, 94 64 L96 76 C88 73, 72 73, 64 76 Z"
            fill="#151C25"
            stroke="#DFC186"
            strokeWidth="1.3"
          />
          <path d="M80 45 L80 54" stroke="#F0D395" strokeWidth="2" strokeLinecap="round" />
          {/* 두상 및 턱선 */}
          <path
            d="M67 76 C66 93, 71 104, 80 107 C89 104, 94 93, 93 76 Z"
            fill="#10161D"
            stroke="#BDA06E"
            strokeWidth="1.1"
          />
          {/* 학창의 어깨 및 금박 옷깃 */}
          <path
            d="M36 176 C40 132, 56 116, 70 112 L80 128 L90 112 C104 116, 120 132, 124 176 Z"
            fill="#131922"
            stroke="#DFC186"
            strokeWidth="1.3"
          />
          <path
            d="M67 113 L80 144 L93 113"
            fill="none"
            stroke="#F0D395"
            strokeWidth="1.6"
          />
          {/* 허리 옥대 */}
          <rect x="54" y="152" width="52" height="5" rx="1" fill="#C9A45E" fillOpacity="0.75" />
        </g>
      ) : (
        <g>
          {/* 장수 봉황 투구 + 깃털 장식 */}
          <path
            d="M80 39 C75 47, 74 52, 80 56 C86 52, 85 47, 80 39 Z"
            fill="#DFC186"
            fillOpacity="0.88"
          />
          <path
            d="M60 76 C60 57, 70 50, 80 50 C90 50, 100 57, 100 76 L104 88 L95 85 L95 75 C87 72, 73 72, 65 75 L65 85 L56 88 Z"
            fill="#151C25"
            stroke="#DFC186"
            strokeWidth="1.3"
          />
          {/* 얼굴 실루엣 */}
          <path
            d="M67 76 C67 93, 72 103, 80 106 C88 103, 93 93, 93 76 Z"
            fill="#10161D"
            stroke="#BDA06E"
            strokeWidth="1"
          />
          {/* 웅장한 좌우 견갑(어깨 갑옷) + 흉갑 */}
          <path
            d="M28 156 C32 124, 48 112, 66 111 L80 120 L94 111 C112 112, 128 124, 132 156 L122 178 L38 178 Z"
            fill="#131922"
            stroke="#DFC186"
            strokeWidth="1.4"
          />
          <path
            d="M36 128 Q50 136 62 124 M124 128 Q110 136 98 124"
            fill="none"
            stroke="#F0D395"
            strokeWidth="1.3"
            strokeOpacity="0.85"
          />
          {/* 흉갑 중앙 호심경 훈장 */}
          <circle cx="80" cy="138" r="10" fill="#1D2530" stroke="#F0D395" strokeWidth="1.4" />
          <circle cx="80" cy="138" r="4.5" fill="#DFC186" fillOpacity="0.8" />
        </g>
      )}
    </svg>
  );
}

interface TacticsHeroCardProps {
  readonly general: GeneralEntity;
  readonly level?: number;
  readonly stars?: number;
  readonly stamina?: number;
  readonly showFairCapMeta?: boolean;
  readonly preferredTroop?: TroopType;
  readonly owned?: boolean;
  readonly selected?: boolean;
  readonly compact?: boolean;
  readonly eager?: boolean;
  readonly onClick?: () => void;
}

/**
 * AAA 삼국지 SLG 정통 2:3 세로 무장 카드
 * - 좌상단 세력 깃발 리본(위/촉/오/군) + 병종 원형 마크
 * - 우상단 S / Ex 세리프 이탤릭 골드 휘장
 * - 하단 주황 각성 다이아몬드 + 앰버 그라데이션 이름띠 ([레벨] [이름])
 */
export function TacticsHeroCard({
  general,
  level,
  stars = 0,
  stamina,
  showFairCapMeta = false,
  preferredTroop,
  owned = true,
  selected = false,
  compact = false,
  eager = false,
  onClick,
}: TacticsHeroCardProps) {
  const fStyle = FACTION_BANNER[general.faction];
  const primarySrc = resolveGeneralPortraitUrl(general);
  const fallbackSrc =
    general.portraitUrl && general.portraitUrl !== primarySrc ? general.portraitUrl : null;
  const [imgStage, setImgStage] = useState<0 | 1 | 2>(0);
  const portraitSrc =
    imgStage === 0 ? primarySrc : imgStage === 1 ? fallbackSrc : null;
  const troopChar = getPrimaryTroopSymbol(general, preferredTroop);
  const gradeLabel =
    general.rarity >= 5
      ? general.might >= 94 || general.intellect >= 94
        ? "Ex"
        : "S"
      : general.rarity === 4
        ? "A"
        : "B";
  const awakeningCount = Math.min(5, Math.max(0, stars));

  const Tag = onClick ? "button" : "div";

  return (
    <Tag
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={`tactics-card-frame group relative block aspect-[2/3] w-full overflow-hidden rounded-[2px] bg-[#182028] text-left transition ${
        selected
          ? "ring-2 ring-[#E8CFA0] ring-offset-1 ring-offset-[#141A22]"
          : onClick
            ? "hover:brightness-110"
            : ""
      }`}
    >
      {/* 로딩 중에도 빈 배경 없이 실루엣이 먼저 받쳐주는 초상화 레이어 */}
      <div
        className={`absolute inset-0 bg-gradient-to-b ${fStyle.fallbackBg} ${
          owned ? "" : "brightness-[0.48] saturate-[0.5]"
        }`}
      >
        <NobleGeneralSilhouette
          general={general}
          silkStroke={fStyle.silkStroke}
          glowHex={fStyle.glowHex}
        />
      </div>
      {portraitSrc && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={portraitSrc}
          alt={general.name}
          loading={eager ? "eager" : "lazy"}
          decoding={eager ? "sync" : "async"}
          onError={() => setImgStage((prev) => (prev === 0 && fallbackSrc ? 1 : 2))}
          className={`relative z-[1] h-full w-full object-cover object-top transition duration-300 ${
            owned ? "group-hover:scale-[1.03]" : "brightness-[0.42] saturate-[0.45]"
          }`}
        />
      )}

      {/* 좌상단 세력 깃발 리본 + 병종 원형 마크 */}
      <div className="pointer-events-none absolute left-0 top-0 z-[2] flex flex-col items-center">
        <div
          className={`flex h-6 w-5 items-center justify-center border-b border-r text-[11px] font-bold shadow-md ${fStyle.ribbonBg}`}
        >
          {fStyle.label}
        </div>
        <div className="mt-1 flex h-4 w-4 items-center justify-center rounded-full border border-[#DFC186]/55 bg-[#161C24]/85 text-[8px] font-bold text-[#EFE7D6]">
          {troopChar}
        </div>
      </div>

      {/* 우상단 S / Ex 세리프 이탤릭 골드 휘장 (밝은 초상화 배경 대비용 다크 배지 적용) */}
      <div className="pointer-events-none absolute right-1 top-1 z-[2]">
        <span
          className={`inline-block rounded-[2px] border border-white/15 bg-black/70 px-1 py-px font-serif italic font-bold leading-none drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)] ${
            compact ? "text-[11px]" : "text-xs"
          } ${
            general.rarity >= 5
              ? "text-[#F4D89C]"
              : general.rarity === 4
                ? "text-[#D4C2F0]"
                : "text-slate-200"
          }`}
        >
          {gradeLabel}
        </span>
      </div>

      {/* 미획득 가로 띠 */}
      {!owned && (
        <div className="pointer-events-none absolute inset-x-0 top-1/2 z-[2] -translate-y-1/2 bg-black/68 py-1 text-center text-[11px] font-medium tracking-wide text-stone-200">
          미획득
        </div>
      )}

      {/* 하단 각성 보석 + 다크 그라데이션 이름 띠 (밝은 갑옷·화염 일러스트 대비 강화) */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[2] bg-gradient-to-t from-black/98 via-[#140E08]/88 to-transparent px-1.5 pb-1 pt-7">
        {awakeningCount > 0 && (
          <div className="mb-0.5 flex items-center justify-center gap-0.5">
            {Array.from({ length: awakeningCount }).map((_, idx) => (
              <span
                key={idx}
                className="inline-block h-2 w-2 rotate-45 border border-[#FFE5A8]/80 bg-gradient-to-b from-[#FF9233] to-[#C84B14] shadow"
              />
            ))}
          </div>
        )}
        <div className="flex items-baseline justify-center gap-1 truncate text-center leading-tight">
          {typeof level === "number" && (
            <span className="font-mono text-[10px] font-bold text-[#F6DC9F] drop-shadow-[0_1px_3px_rgba(0,0,0,1)]">
              Lv.{Math.min(30, level)}
            </span>
          )}
          <span
            className={`truncate font-bold tracking-tight text-[#FFF8E6] drop-shadow-[0_1px_3px_rgba(0,0,0,1)] ${
              compact ? "text-[11px]" : "text-xs"
            }`}
          >
            {general.name}
          </span>
        </div>
        {showFairCapMeta && (
          <div className="mt-0.5 space-y-0.5 text-center drop-shadow-[0_1px_2px_rgba(0,0,0,1)]">
            <p className="truncate text-[9px] font-semibold text-[#FDE68A]">
              전법: {general.skillName}
            </p>
            <div className="flex items-center justify-center gap-1 font-mono text-[9px] font-semibold text-sky-200">
              {typeof stamina === "number" && <span>체력 {stamina}/100</span>}
              <span className="text-emerald-200">공정 Lv.30</span>
            </div>
          </div>
        )}
      </div>
    </Tag>
  );
}
