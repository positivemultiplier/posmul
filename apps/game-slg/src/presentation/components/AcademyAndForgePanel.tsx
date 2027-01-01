"use client";

import { useState } from "react";
import { BookOpen, FlaskConical, Hammer, Sparkles, Sword, Trash2, Wind } from "lucide-react";
import type {
  AcademyTechKey,
  EquipmentSlot,
  PlayerEntity,
  PlayerEquipmentEntity,
} from "@/domain/entities/game-models";
import { getEquipmentByCode } from "@/domain/services/equipment-catalog";
import {
  ACADEMY_TECH_SPECS,
  getAcademyResearchCost,
} from "@/domain/services/slg-mega-systems";
import { soundEngine } from "../assets/sound-engine";
import { EquipmentForgeAndHorsesPanel } from "./EquipmentForgeAndHorsesPanel";
import { formatEquipmentStats } from "./EquipmentSlotBadges";

interface AcademyTechPanelProps {
  readonly player: PlayerEntity;
  readonly isPending: boolean;
  readonly onResearchAcademy: (techKey: AcademyTechKey) => void;
}

/** 성내 [태학 연구] 6종 기술 연구 트리 패널 */
export function AcademyTechPanel({ player, isPending, onResearchAcademy }: AcademyTechPanelProps) {
  const tech = player.academyTech ?? { farming: 0, warehouse: 0, command: 0, offense: 0, defense: 0, medicine: 0 };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[2px] border border-[#DFC186]/45 bg-[#1B232E] p-3">
        <div className="flex items-center gap-2">
          <FlaskConical className="h-4 w-4 text-[#F0D395]" />
          <div>
            <p className="text-xs font-bold text-[#FFF7E2]">군주 태학 · 내정/군사 6대 기술 연구</p>
            <p className="text-[10px] text-[#AEB9C6]">연구 완료 즉시 자원 생산·창고·부대 최대 병력·실전 공방에 영구 반영</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {ACADEMY_TECH_SPECS.map((spec) => {
          const lv = tech[spec.key] ?? 0;
          const isMax = lv >= spec.maxLevel;
          const cost = getAcademyResearchCost(lv);
          return (
            <div key={spec.key} className="flex flex-col justify-between rounded-[2px] border border-[#4A5B6E]/65 bg-[#141A22] p-3">
              <div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <span className={`rounded-[2px] px-1.5 py-0.5 text-[9px] font-bold ${spec.category === "군사" ? "bg-red-950/70 text-red-200" : "bg-emerald-950/70 text-emerald-200"}`}>
                      {spec.category}
                    </span>
                    <span className="text-xs font-bold text-[#FFF7E2]">{spec.name}</span>
                  </div>
                  <span className="font-mono text-xs font-bold text-[#F0D395]">Lv.{lv}/{spec.maxLevel}</span>
                </div>
                <p className="mt-1 text-[11px] text-emerald-300">{spec.effectPerLevel}</p>
                {!isMax && (
                  <p className="mt-1 font-mono text-[10px] text-[#9EB0C4]">
                    비용: 목·석·철 각 {cost.resourceEach.toLocaleString()} · 금화 {cost.gold}
                  </p>
                )}
              </div>
              <button
                type="button"
                disabled={isPending || isMax}
                onClick={() => { soundEngine.playClick(); onResearchAcademy(spec.key); }}
                className="tactics-btn-gold mt-2.5 w-full rounded-[2px] py-1.5 text-[11px] font-bold disabled:opacity-40"
              >
                {isMax ? "연구 마스터" : `Lv.${lv + 1} 연구 실행`}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

interface BlacksmithForgePanelProps {
  readonly player?: PlayerEntity;
  readonly equipments: ReadonlyArray<PlayerEquipmentEntity>;
  readonly isPending: boolean;
  readonly onForgeOrEnhance: (params: {
    mode: "FORGE" | "ENHANCE" | "DISMANTLE";
    equipmentId?: string | null;
    slot?: EquipmentSlot | null;
  }) => void;
}

/** 성내 [대장간] 보물 슬롯 지정 단조 · +1~+5 제련 강화 · 분해 패널 */
export function BlacksmithForgePanel({ player, equipments, isPending, onForgeOrEnhance }: BlacksmithForgePanelProps) {
  const [forgeSlot, setForgeSlot] = useState<EquipmentSlot>("WEAPON");

  return (
    <div className="space-y-3">
      {/* 슬롯 지정 단조 */}
      <div className="rounded-[2px] border border-[#DFC186]/55 bg-gradient-to-r from-[#2A2218] to-[#171E27] p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-1.5 text-sm font-bold text-[#F0D395]">
              <Hammer className="h-4 w-4" />
              명장 대장간 · 보물 단조 (5★ 18% · 4★ 47% · 3★ 35%)
            </div>
            <p className="mt-0.5 text-[11px] text-[#C4D0DC]">
              단조 비용: 철광 1,200 · 목재 800 · 금화 350 (원하는 부위 지정 주조)
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {(
              [
                { slot: "WEAPON", label: "무기", icon: Sword },
                { slot: "MOUNT", label: "명마", icon: Wind },
                { slot: "BOOK", label: "병서", icon: BookOpen },
              ] as const
            ).map(({ slot, label, icon: Icon }) => (
              <button
                key={slot}
                type="button"
                onClick={() => { soundEngine.playClick(); setForgeSlot(slot); }}
                className={`flex items-center gap-1 rounded-[2px] border px-2.5 py-1.5 text-xs font-bold ${
                  forgeSlot === slot
                    ? "tactics-btn-gold border-[#F0D395]"
                    : "border-[#4A5B6E] bg-[#161E27] text-[#C4D0DC]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            ))}
            <button
              type="button"
              disabled={isPending}
              onClick={() => onForgeOrEnhance({ mode: "FORGE", slot: forgeSlot })}
              className="tactics-btn-gold flex items-center gap-1 rounded-[2px] px-4 py-1.5 text-xs font-bold disabled:opacity-45"
            >
              <Sparkles className="h-3.5 w-3.5" />
              단조 실행
            </button>
          </div>
        </div>
      </div>

      {/* 보유 보물 제련(+1~+5) & 분해 */}
      <div className="space-y-1.5">
        <p className="text-xs font-bold text-[#DFC186]">보유 보물 제련 강화 (+1강당 스탯 +15%) · 잉여 분해 ({equipments.length}점)</p>
        {equipments.length === 0 ? (
          <p className="rounded-[2px] border border-[#3E4C5C] bg-[#141A22] py-6 text-center text-xs text-[#9EB0C4]">
            보유 중인 보물이 없습니다. 위에서 대장간 단조를 실행하거나 7일 출석·중원 보스로 획득하세요!
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {equipments.map((eq) => {
              const spec = getEquipmentByCode(eq.itemCode);
              const enh = eq.enhanceLevel ?? 0;
              const isMax = enh >= 5;
              const ironCost = (enh + 1) * 500;
              const goldCost = (enh + 1) * 180;
              return (
                <div key={eq.id} className="flex items-center justify-between gap-2 rounded-[2px] border border-[#4A5B6E]/65 bg-[#151C24] p-2.5">
                  <div className="flex min-w-0 items-center gap-2.5">
                    {spec?.iconUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={spec.iconUrl}
                        alt={spec.name}
                        className="h-10 w-10 shrink-0 rounded-[2px] border border-[#DFC186]/55 bg-[#0F141B] object-cover"
                      />
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-[10px] font-bold text-[#F0D395]">{eq.rarity}★</span>
                        <span className="truncate text-xs font-bold text-[#FFF7E2]">
                          {spec?.name ?? eq.itemCode} {enh > 0 ? `+${enh}` : ""}
                        </span>
                        {eq.equippedPgId && (
                          <span className="rounded bg-emerald-950/70 px-1 py-0.5 text-[9px] font-bold text-emerald-300">장착중</span>
                        )}
                      </div>
                      <p className="mt-0.5 truncate font-mono text-[10px] text-[#AEB9C6]">
                        {spec ? formatEquipmentStats(spec) : eq.slot}
                        {enh > 0 && ` (제련 +${enh * 15}%)`}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      disabled={isPending || isMax}
                      title={`제련 비용: 철 ${ironCost} · 금 ${goldCost}`}
                      onClick={() => onForgeOrEnhance({ mode: "ENHANCE", equipmentId: eq.id })}
                      className="rounded-[2px] border border-[#DFC186]/60 bg-[#2C2518] px-2 py-1 text-[10px] font-bold text-[#F0D395] hover:bg-[#3B3220] disabled:opacity-40"
                    >
                      {isMax ? "MAX" : `+${enh + 1} 제련`}
                    </button>
                    {!eq.equippedPgId && (
                      <button
                        type="button"
                        disabled={isPending}
                        title={`분해 시 철광 +${eq.rarity * 350} · 전법점 +${eq.rarity * 60}`}
                        onClick={() => onForgeOrEnhance({ mode: "DISMANTLE", equipmentId: eq.id })}
                        className="rounded-[2px] border border-red-400/40 bg-red-950/40 p-1 text-red-300 hover:bg-red-900/50 disabled:opacity-40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* MOD-15: 천하결전 공식 대장간(연속 제련·연마) · 말 시장(상마·번식) 실서버 DB 영속 패널 */}
      <EquipmentForgeAndHorsesPanel initialForgeState={player?.forgeAndStable} />
    </div>
  );
}
