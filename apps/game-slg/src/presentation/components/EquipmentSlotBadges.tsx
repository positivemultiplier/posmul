"use client";

import { BookOpen, Sword, Wind } from "lucide-react";
import type { EquipmentSlot, PlayerGeneralEntity } from "@/domain/entities/game-models";
import { getEquipmentByCode, type EquipmentSpec } from "@/domain/services/equipment-catalog";

/** 보물 스탯 보너스 문자열 요약 (예: "무+12 통+5 속+2") */
export function formatEquipmentStats(spec: EquipmentSpec): string {
  const parts: string[] = [];
  if (spec.mightBonus > 0) parts.push(`무+${spec.mightBonus}`);
  if (spec.intellectBonus > 0) parts.push(`지+${spec.intellectBonus}`);
  if (spec.leadershipBonus > 0) parts.push(`통+${spec.leadershipBonus}`);
  if (spec.speedBonus > 0) parts.push(`속+${spec.speedBonus}`);
  return parts.join(" ");
}

export const EQUIPMENT_SLOT_META: ReadonlyArray<{
  readonly slot: EquipmentSlot;
  readonly label: string;
  readonly activeTone: string;
  readonly badgeTone: string;
}> = [
  {
    slot: "WEAPON",
    label: "무기",
    activeTone: "from-[#8C6A2E] to-[#4E3814] border-[#DFC186] text-[#FFF4D6] shadow-[0_0_8px_rgba(223,193,134,0.35)]",
    badgeTone: "border-[#DFC186]/70 bg-[#2E2617] text-[#F0D395]",
  },
  {
    slot: "MOUNT",
    label: "명마",
    activeTone: "from-[#6A3E7D] to-[#3A1F47] border-[#C59AE0] text-[#F4E6FF] shadow-[0_0_8px_rgba(197,154,224,0.32)]",
    badgeTone: "border-[#C59AE0]/70 bg-[#2A1D32] text-[#E4C9F7]",
  },
  {
    slot: "BOOK",
    label: "병서",
    activeTone: "from-[#2F6A73] to-[#1A3D42] border-[#7FD1DC] text-[#DFF9FD] shadow-[0_0_8px_rgba(127,209,220,0.32)]",
    badgeTone: "border-[#7FD1DC]/70 bg-[#172B30] text-[#AEEAF2]",
  },
];

interface EquipmentSlotBadgesProps {
  readonly pg: PlayerGeneralEntity | null;
  readonly onOpenTraining?: () => void;
}

/** 부대 편성 3인 무장 카드 하단 보물 3슬롯(무기·명마·병서) 미니 인디케이터 */
export function EquipmentSlotBadges({ pg, onOpenTraining }: EquipmentSlotBadgesProps) {
  const codes: Record<EquipmentSlot, string | null | undefined> = {
    WEAPON: pg?.weaponCode,
    MOUNT: pg?.mountCode,
    BOOK: pg?.bookCode,
  };

  return (
    <div className="mt-2 grid grid-cols-3 gap-1">
      {EQUIPMENT_SLOT_META.map((meta) => {
        const spec = getEquipmentByCode(codes[meta.slot]);
        const stats = spec ? formatEquipmentStats(spec) : "";
        const tooltip = spec
          ? `${meta.label}: ${spec.name} (${spec.rarity}★ · ${stats})`
          : `${meta.label}: 미장착`;

        const Icon =
          meta.slot === "WEAPON" ? Sword : meta.slot === "MOUNT" ? Wind : BookOpen;

        return (
          <button
            key={meta.slot}
            type="button"
            title={tooltip}
            onClick={() => onOpenTraining?.()}
            className={`flex h-6 items-center justify-center gap-0.5 rounded-[2px] border bg-gradient-to-b transition ${
              spec
                ? meta.activeTone
                : "border-[#3C4A59] from-[#1E2630] to-[#151B22] text-[#6E7F91] opacity-55 hover:opacity-85"
            }`}
          >
            <Icon className="h-3 w-3 shrink-0" />
            {spec && <span className="font-mono text-[9px] font-bold">{spec.rarity}★</span>}
          </button>
        );
      })}
    </div>
  );
}
