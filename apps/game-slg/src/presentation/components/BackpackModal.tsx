"use client";

import { useMemo, useState } from "react";
import { Backpack, BookOpen, Hammer, Package, Shield, Sparkles, X } from "lucide-react";
import type { PlayerEntity, PlayerEquipmentEntity, PlayerGeneralEntity } from "@/domain/entities/game-models";
import { getEquipmentByCode } from "@/domain/services/equipment-catalog";
import { soundEngine } from "../assets/sound-engine";
import { EquipmentForgeAndHorsesPanel } from "./EquipmentForgeAndHorsesPanel";

interface BackpackModalProps {
  readonly player: PlayerEntity;
  readonly equipments: ReadonlyArray<PlayerEquipmentEntity>;
  readonly myGenerals: ReadonlyArray<PlayerGeneralEntity>;
  readonly onOpenForge: () => void;
  readonly onOpenTactics: () => void;
  readonly onOpenHeroEquip: () => void;
  readonly onClose: () => void;
}

type EquipFilter = "ALL" | "EQUIPPED" | "UNEQUIPPED";

/**
 * Sprint 63: 정통 삼국지 SLG 배낭(인벤토리)
 * - 무기고·보물함 전용 수묵 아트 헤더 + 장비 필터(전체/장착중/미장착) + 자원 창고 충만도 바
 */
export function BackpackModal({
  player,
  equipments,
  myGenerals,
  onOpenForge,
  onOpenTactics,
  onOpenHeroEquip,
  onClose,
}: BackpackModalProps) {
  const [tab, setTab] = useState<"EQUIP" | "RESOURCES" | "SPECIAL">("EQUIP");
  const [equipFilter, setEquipFilter] = useState<EquipFilter>("ALL");

  const pgById = useMemo(() => new Map(myGenerals.map((pg) => [pg.id, pg])), [myGenerals]);
  const equippedCount = useMemo(
    () => equipments.filter((eq) => Boolean(eq.equippedPgId)).length,
    [equipments]
  );

  const filteredEquipments = useMemo(() => {
    if (equipFilter === "EQUIPPED") return equipments.filter((eq) => Boolean(eq.equippedPgId));
    if (equipFilter === "UNEQUIPPED") return equipments.filter((eq) => !eq.equippedPgId);
    return equipments;
  }, [equipments, equipFilter]);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-2 backdrop-blur-md">
      <div className="slg-frame slg-modal-shell flex flex-col overflow-hidden rounded-[3px] border border-[#BDA06E]/55">
        {/* 무기고·보물함 전용 수묵 아트 헤더 */}
        <div
          className="relative border-b border-[#BDA06E]/45 bg-cover bg-center"
          style={{ backgroundImage: "url('/assets/scenes/armory-treasury-bg.jpg')" }}
        >
          <div className="flex items-center justify-between gap-2 bg-gradient-to-r from-[#0C1018]/78 via-[#141A24]/40 to-[#1D1410]/68 px-4 py-3">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2.5">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-[#DFC186]/55 bg-[#1B1510]/80 text-[#F0D395]">
                <Backpack className="h-4 w-4" />
              </span>
              <h2 className="text-sm font-black tracking-wider text-[#FFF7E2] drop-shadow">
                군주 배낭 (창고)
              </h2>
              <span className="rounded border border-amber-300/50 bg-black/50 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-200">
                장비 {equippedCount}/{equipments.length} 장착중
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="닫기"
              className="shrink-0 rounded border border-[#BDA06E]/35 bg-black/50 p-1 text-[#E5CFA0] hover:bg-[#2B3746] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#465567]/50 bg-[#141A22] px-4 py-2 text-xs">
          <div className="flex gap-1">
            {(
              [
                { key: "EQUIP", label: `보물 · 장비 (${equipments.length})` },
                { key: "RESOURCES", label: "군량 · 자원" },
                { key: "SPECIAL", label: "전법 · 패업 자산" },
              ] as const
            ).map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setTab(t.key);
                }}
                className={`rounded-[2px] px-3 py-1 font-bold transition ${
                  tab === t.key ? "tactics-btn-gold" : "text-[#C6D2DF] hover:text-white"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {tab === "EQUIP" && equipments.length > 0 && (
            <div className="flex gap-1 text-[10.5px]">
              {(
                [
                  { id: "ALL", label: "전체" },
                  { id: "EQUIPPED", label: `장착중 (${equippedCount})` },
                  { id: "UNEQUIPPED", label: `미장착 (${equipments.length - equippedCount})` },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setEquipFilter(f.id);
                  }}
                  className={`rounded border px-2 py-0.5 font-bold transition ${
                    equipFilter === f.id
                      ? "border-[#F0D395] bg-[#D9AE57] text-[#11161F]"
                      : "border-slate-700 bg-slate-900/70 text-slate-300 hover:text-white"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {tab === "EQUIP" && (
            <>
              {equipments.length === 0 ? (
                <div className="rounded-lg border border-dashed border-[#465567] bg-[#141A22]/80 p-8 text-center">
                  <Package className="mx-auto h-10 w-10 text-slate-500" />
                  <p className="mt-2 text-sm font-bold text-[#EFE7D6]">보유 중인 명품 보물·장비가 없습니다</p>
                  <p className="mt-1 text-xs text-slate-400">
                    내정 대장간에서 단조하거나 탐방·패업 보상으로 청룡언월도, 적토마 등 명품을 획득하세요!
                  </p>
                  <button
                    type="button"
                    onClick={onOpenForge}
                    className="tactics-btn-gold mt-4 inline-flex items-center gap-1.5 rounded-[2px] px-4 py-2 text-xs font-black"
                  >
                    <Hammer className="h-3.5 w-3.5" />
                    대장간으로 이동
                  </button>
                </div>
              ) : filteredEquipments.length === 0 ? (
                <div className="rounded border border-slate-700/70 bg-[#141A22] p-6 text-center text-xs text-slate-400">
                  선택한 필터 조건에 해당하는 장비가 없습니다.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {filteredEquipments.map((eq) => {
                    const spec = getEquipmentByCode(eq.itemCode);
                    const holder = eq.equippedPgId ? pgById.get(eq.equippedPgId) ?? null : null;
                    return (
                      <div
                        key={eq.id}
                        className="flex items-center gap-3 rounded-[3px] border border-[#BDA06E]/35 bg-[#161D26] p-3"
                      >
                        <div className="h-14 w-14 shrink-0 overflow-hidden rounded border border-amber-400/50 bg-stone-900">
                          {spec?.iconUrl ? (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img src={spec.iconUrl} alt={spec.name} className="h-full w-full object-cover" />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-amber-300">
                              <Shield className="h-6 w-6" />
                            </div>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <p className="truncate text-xs font-bold text-[#FFF7E2]">
                              {spec?.name ?? eq.itemCode}
                              {eq.enhanceLevel ? ` +${eq.enhanceLevel}` : ""}
                            </p>
                            <span className="rounded bg-amber-950/70 px-1.5 py-0.5 text-[9px] font-bold text-amber-200">
                              {eq.rarity}★
                            </span>
                          </div>
                          <p className="mt-0.5 truncate text-[10px] text-slate-300">
                            {spec?.passiveDesc ?? eq.slot}
                          </p>
                          <div className="mt-1.5 flex items-center justify-between">
                            <span
                              className={`text-[10px] font-semibold ${
                                holder ? "text-emerald-300" : "text-slate-400"
                              }`}
                            >
                              {holder ? `장착 중: ${holder.general.name}` : "미장착"}
                            </span>
                            <button
                              type="button"
                              onClick={onOpenHeroEquip}
                              className="text-[10px] font-bold text-[#DFC186] hover:underline"
                            >
                              무장 장착 ▸
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* MOD-15: 천하결전 공식 대장간(제련·연마) & 말 시장(상마·번식) 실서버 DB 영속 패널 */}
              <EquipmentForgeAndHorsesPanel initialForgeState={player.forgeAndStable} />
            </>
          )}

          {tab === "RESOURCES" && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {[
                { name: "식량", icon: "/assets/ui/resources/res-food.svg", val: player.resources.food, rate: player.hourlyRates.food, cap: player.storageCap },
                { name: "목재", icon: "/assets/ui/resources/res-wood.svg", val: player.resources.wood, rate: player.hourlyRates.wood, cap: player.storageCap },
                { name: "철광", icon: "/assets/ui/resources/res-iron.svg", val: player.resources.iron, rate: player.hourlyRates.iron, cap: player.storageCap },
                { name: "석재", icon: "/assets/ui/resources/res-stone.svg", val: player.resources.stone, rate: player.hourlyRates.stone, cap: player.storageCap },
                { name: "금화", icon: "/assets/ui/resources/res-gold.svg", val: player.resources.gold, rate: player.hourlyRates.gold, cap: 0 },
                { name: "예비병", icon: "/assets/ui/system/icon-conscript.svg", val: player.reserveTroops, rate: 0, cap: player.maxReserveTroops },
              ].map((r) => {
                const fillPct = r.cap > 0 ? Math.min(100, Math.round((r.val / Math.max(1, r.cap)) * 100)) : null;
                const nearFull = fillPct !== null && fillPct >= 85;
                return (
                  <div key={r.name} className="rounded border border-[#465567]/60 bg-[#161D26] p-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={r.icon} alt={r.name} className="h-7 w-7 rounded" />
                        <div>
                          <p className="text-xs font-bold text-[#EFE7D6]">{r.name}</p>
                          <p className="font-mono text-sm font-black text-amber-200">{r.val.toLocaleString()}</p>
                        </div>
                      </div>
                      {fillPct !== null && (
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono text-[9.5px] font-black ${
                            nearFull ? "bg-amber-950/80 text-amber-300" : "bg-slate-800 text-slate-300"
                          }`}
                        >
                          {fillPct}%
                        </span>
                      )}
                    </div>
                    {fillPct !== null && (
                      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                        <div
                          className={`h-full transition-all ${
                            nearFull
                              ? "bg-gradient-to-r from-amber-500 to-rose-400"
                              : "bg-gradient-to-r from-emerald-500 to-sky-400"
                          }`}
                          style={{ width: `${fillPct}%` }}
                        />
                      </div>
                    )}
                    {r.rate > 0 && (
                      <p className="mt-1.5 font-mono text-[10px] text-emerald-300">
                        시간당 +{r.rate.toLocaleString()} {r.cap > 0 ? `(상한 ${r.cap.toLocaleString()})` : ""}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {tab === "SPECIAL" && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded border border-[#BDA06E]/40 bg-[#161D26] p-4">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-bold text-[#F0D395]">
                    <BookOpen className="h-4 w-4" /> 전법 포인트
                  </span>
                  <span className="font-mono text-lg font-black text-white">
                    {player.tacticPoints.toLocaleString()} TP
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-300">
                  무장 보조 전법 연구·레벨업에 사용됩니다.
                </p>
                <button
                  type="button"
                  onClick={onOpenTactics}
                  className="tactics-btn-gold mt-3 rounded-[2px] px-3 py-1.5 text-xs font-black"
                >
                  전법 도감 바로가기
                </button>
              </div>
              <div className="rounded border border-[#BDA06E]/40 bg-[#161D26] p-4">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-bold text-[#F0D395]">
                    <Sparkles className="h-4 w-4" /> 누적 전공 · 부상병
                  </span>
                  <span className="font-mono text-sm font-black text-emerald-300">
                    전공 {(player.meritPoints ?? 0).toLocaleString()}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-300">
                  부상병 {player.woundedTroops.toLocaleString()}명 · 완료 임무 {player.claimedQuests.length}건
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
