"use client";

import type { GeneralEntity } from "@/domain/entities/game-models";
import type { TroopType } from "@/domain/value-objects/troop-type";

export const FACTION_BANNER: Record<
  GeneralEntity["faction"],
  { readonly label: string; readonly ribbonBg: string; readonly fallbackBg: string }
> = {
  WEI: {
    label: "위",
    ribbonBg: "bg-[#385273]/95 border-[#82A7D6]/60 text-[#E5F0FF]",
    fallbackBg: "from-[#27384F] via-[#1C2736] to-[#121821]",
  },
  SHU: {
    label: "촉",
    ribbonBg: "bg-[#2C644E]/95 border-[#6EC49F]/60 text-[#E6FFF4]",
    fallbackBg: "from-[#214738] via-[#173026] to-[#111B18]",
  },
  WU: {
    label: "오",
    ribbonBg: "bg-[#7D3A2B]/95 border-[#DF8B72]/60 text-[#FFEBE5]",
    fallbackBg: "from-[#522820] via-[#351B16] to-[#1C1211]",
  },
  QUN: {
    label: "군",
    ribbonBg: "bg-[#554769]/95 border-[#B59FD6]/60 text-[#F2EBFF]",
    fallbackBg: "from-[#3D334C] via-[#282133] to-[#16131D]",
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

interface TacticsHeroCardProps {
  readonly general: GeneralEntity;
  readonly level?: number;
  readonly stars?: number;
  readonly preferredTroop?: TroopType;
  readonly owned?: boolean;
  readonly selected?: boolean;
  readonly compact?: boolean;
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
  preferredTroop,
  owned = true,
  selected = false,
  compact = false,
  onClick,
}: TacticsHeroCardProps) {
  const fStyle = FACTION_BANNER[general.faction];
  const troopChar = getPrimaryTroopSymbol(general, preferredTroop);
  const gradeLabel = general.rarity >= 5 ? (general.might >= 94 || general.intellect >= 94 ? "Ex" : "S") : general.rarity === 4 ? "A" : "B";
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
      {/* 배경 초상화 */}
      {general.portraitUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={general.portraitUrl}
          alt={general.name}
          className={`h-full w-full object-cover object-top transition duration-300 ${
            owned ? "group-hover:scale-[1.03]" : "brightness-[0.42] saturate-[0.45]"
          }`}
        />
      ) : (
        <div
          className={`flex h-full w-full items-center justify-center bg-gradient-to-b ${fStyle.fallbackBg} ${
            owned ? "" : "opacity-55"
          }`}
        >
          <span className="font-serif text-3xl font-bold text-[#DFC186]/50">
            {general.name.slice(0, 1)}
          </span>
        </div>
      )}

      {/* 좌상단 세력 깃발 리본 + 병종 원형 마크 */}
      <div className="pointer-events-none absolute left-0 top-0 flex flex-col items-center">
        <div
          className={`flex h-6 w-5 items-center justify-center border-b border-r text-[11px] font-bold shadow-md ${fStyle.ribbonBg}`}
        >
          {fStyle.label}
        </div>
        <div className="mt-1 flex h-4 w-4 items-center justify-center rounded-full border border-[#DFC186]/55 bg-[#161C24]/85 text-[8px] font-bold text-[#EFE7D6]">
          {troopChar}
        </div>
      </div>

      {/* 우상단 S / Ex 세리프 이탤릭 골드 휘장 */}
      <div className="pointer-events-none absolute right-1.5 top-1">
        <span
          className={`font-serif italic font-bold leading-none drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)] ${
            compact ? "text-xs" : "text-sm"
          } ${
            general.rarity >= 5
              ? "text-[#F2D59B]"
              : general.rarity === 4
                ? "text-[#C5B3DF]"
                : "text-slate-300"
          }`}
        >
          {gradeLabel}
        </span>
      </div>

      {/* 미획득 가로 띠 */}
      {!owned && (
        <div className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 bg-black/68 py-1 text-center text-[11px] font-medium tracking-wide text-stone-200">
          미획득
        </div>
      )}

      {/* 하단 각성 보석 + 황금 그라데이션 이름 띠 */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#241709]/95 via-[#74511E]/72 to-transparent px-1.5 pb-1 pt-6">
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
            <span className="font-mono text-[10px] font-semibold text-[#F4D89C]">{level}</span>
          )}
          <span
            className={`truncate font-bold tracking-tight text-[#FFF7E2] drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] ${
              compact ? "text-[11px]" : "text-xs"
            }`}
          >
            {general.name}
          </span>
        </div>
      </div>
    </Tag>
  );
}
