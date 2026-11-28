"use client";

import { useState } from "react";
import { ArrowRightLeft, Building2, Compass, Crown, HeartPulse, Users, X } from "lucide-react";
import type { AcademyTechKey, EquipmentSlot, OfficerRole, PlayerEntity, PlayerEquipmentEntity, PlayerGeneralEntity, PolicyCode, SeasonConfig } from "@/domain/entities/game-models";
import { getHealWoundedFoodCost } from "@/domain/services/morale-and-wounded";
import { getExpeditionCooldownSeconds, POLICY_SPECS } from "@/domain/services/policy-and-tactics";
import {
  BUILDING_METADATA,
  getBuildingUpgradeCost,
  getRecruitTroopsCost,
  type BuildingKey,
} from "@/domain/value-objects/resource-bundle";
import { soundEngine } from "../assets/sound-engine";
import { AcademyTechPanel, BlacksmithForgePanel } from "./AcademyAndForgePanel";
import { OfficersAndTaxPanel } from "./OfficersAndTaxPanel";

interface CastleInteriorModalProps {
  readonly season: SeasonConfig;
  readonly player: PlayerEntity;
  readonly generals?: ReadonlyArray<PlayerGeneralEntity>;
  readonly equipments?: ReadonlyArray<PlayerEquipmentEntity>;
  readonly isPending: boolean;
  readonly defaultTab?: "CASTLE" | "OFFICERS" | "ACADEMY" | "FORGE" | "MARKET" | "POLICY";
  readonly lastExpedition?: { readonly title: string; readonly description: string } | null;
  readonly onUpgradeBuilding: (key: BuildingKey) => void;
  readonly onRecruitTroops: (amount: number) => void;
  readonly onEmergencyDraft?: () => void;
  readonly onHealWounded: (amount: number) => void;
  readonly onMarketTrade: (params: { sellType: "FOOD" | "WOOD" | "IRON" | "STONE"; buyType: "FOOD" | "WOOD" | "IRON" | "STONE"; sellAmount: number }) => void;
  readonly onRunExpedition: () => void;
  readonly onSetPolicy: (policyCode: PolicyCode) => void;
  readonly onCollectTax?: () => void;
  readonly onAssignOfficer?: (role: OfficerRole, pgId: string | null) => void;
  readonly onResearchAcademy?: (techKey: AcademyTechKey) => void;
  readonly onForgeOrEnhance?: (params: { mode: "FORGE" | "ENHANCE" | "DISMANTLE"; equipmentId?: string | null; slot?: EquipmentSlot | null }) => void;
  readonly onClose: () => void;
}

const CASTLE_PLOT_POSITIONS: ReadonlyArray<{
  readonly key: BuildingKey;
  readonly x: number;
  readonly y: number;
  readonly shortName: string;
}> = [
  { key: "hall", x: 300, y: 74, shortName: "군왕전" },
  { key: "barracks", x: 145, y: 125, shortName: "병영" },
  { key: "warehouse", x: 455, y: 125, shortName: "창고" },
  { key: "farm", x: 110, y: 205, shortName: "농장" },
  { key: "lumber", x: 235, y: 215, shortName: "벌목장" },
  { key: "iron_mine", x: 365, y: 215, shortName: "철광산" },
  { key: "quarry", x: 490, y: 205, shortName: "채석장" },
  { key: "wall", x: 300, y: 268, shortName: "성벽·성문" },
];

const TRADE_RESOURCES: ReadonlyArray<{
  readonly key: "FOOD" | "WOOD" | "IRON" | "STONE";
  readonly label: string;
}> = [
  { key: "FOOD", label: "식량" },
  { key: "WOOD", label: "목재" },
  { key: "IRON", label: "철광" },
  { key: "STONE", label: "석재" },
];

export function CastleInteriorModal({
  season, player, generals = [], equipments = [], isPending, defaultTab = "CASTLE", lastExpedition,
  onUpgradeBuilding, onRecruitTroops, onEmergencyDraft, onHealWounded, onMarketTrade, onRunExpedition,
  onSetPolicy, onCollectTax, onAssignOfficer, onResearchAcademy, onForgeOrEnhance, onClose,
}: CastleInteriorModalProps) {
  const [tab, setTab] = useState<"CASTLE" | "OFFICERS" | "ACADEMY" | "FORGE" | "MARKET" | "POLICY">(defaultTab);
  const [selectedKey, setSelectedKey] = useState<BuildingKey>("hall");
  const [sellType, setSellType] = useState<"FOOD" | "WOOD" | "IRON" | "STONE">("WOOD");
  const [buyType, setBuyType] = useState<"FOOD" | "WOOD" | "IRON" | "STONE">("IRON");
  const [sellAmount, setSellAmount] = useState<number>(1000);

  const meta = BUILDING_METADATA[selectedKey];
  const level = player.buildings[selectedKey] ?? 1;
  const cost = getBuildingUpgradeCost(selectedKey, level);
  const isMax = level >= meta.maxLevel;
  const expCdSec = getExpeditionCooldownSeconds(player.lastExpeditionAt, season.speedMultiplier);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/78 p-2 backdrop-blur-sm">
      <div className="slg-frame flex max-h-[93vh] w-full max-w-3xl flex-col overflow-hidden rounded-[3px] border border-[#BDA06E]/50">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#BDA06E]/30 bg-[#18202A]/95 px-4 py-2.5">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5">
              <Building2 className="h-4 w-4 text-[#DFC186]" />
              <h2 className="text-sm font-bold text-[#EFE7D6]">{player.nickname} 주성 내정</h2>
            </div>
            <div className="flex border border-[#4A5B6E]/60 bg-[#141A22] text-xs">
              {(
                [
                  { id: "CASTLE", label: "증축·징병" },
                  { id: "OFFICERS", label: "관직·징세" },
                  { id: "ACADEMY", label: "태학연구" },
                  { id: "FORGE", label: "대장간" },
                  { id: "MARKET", label: "시장" },
                  { id: "POLICY", label: "탐방·정책" },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setTab(t.id);
                  }}
                  className={`px-3 py-1 font-bold transition ${
                    tab === t.id ? "tactics-btn-gold" : "text-[#AEBBC9] hover:text-white"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-[#C4A874] hover:bg-[#2B3746] hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-3 overflow-y-auto p-4">
          {tab === "CASTLE" && (
            <>
              <div className="relative overflow-hidden rounded-[2px] border border-[#BDA06E]/45 bg-[#12171E]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/assets/scenes/castle-interior.jpg?v=2"
                  alt="주성 내성 조감도"
                  className="block aspect-video w-full object-cover brightness-100"
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#12171E]/75 via-transparent to-[#12171E]/30" />
                <div className="absolute inset-0">
                  {CASTLE_PLOT_POSITIONS.map((b) => {
                    const lv = player.buildings[b.key] ?? 1;
                    const isSelected = selectedKey === b.key;
                    return (
                      <button
                        key={b.key}
                        type="button"
                        style={{ left: `${(b.x / 600) * 100}%`, top: `${(b.y / 300) * 100}%` }}
                        onClick={() => {
                          soundEngine.playClick();
                          setSelectedKey(b.key);
                        }}
                        className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-[2px] border px-2.5 py-1 text-[11px] font-bold shadow-lg backdrop-blur-md transition ${
                          isSelected
                            ? "tactics-btn-gold scale-110 border-[#F0D395]"
                            : "border-[#DFC186]/55 bg-[#141A22]/85 text-[#EFE7D6] hover:scale-105"
                        }`}
                      >
                        {b.shortName} <span className="font-mono">Lv.{lv}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col justify-between gap-3 rounded-[2px] border border-[#BDA06E]/40 bg-[#141A22] p-3.5 sm:flex-row sm:items-center">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-[#FFF7E2]">{meta.label}</span>
                    <span className="rounded-[2px] border border-[#DFC186]/50 bg-[#2C261B] px-2 py-0.5 font-mono text-xs font-bold text-[#F0D395]">
                      Lv.{level} / {meta.maxLevel}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-[#AEB9C6]">{meta.description}</p>
                  {!isMax && (
                    <p className="mt-1.5 font-mono text-[11px] text-[#C8D1DC]">
                      증축 비용: 식 {cost.food} · 목 {cost.wood} · 철 {cost.iron} · 석 {cost.stone} · 금 {cost.gold}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  disabled={isPending || isMax}
                  onClick={() => onUpgradeBuilding(selectedKey)}
                  className="tactics-btn-gold shrink-0 rounded-[2px] px-5 py-2.5 text-xs font-bold disabled:opacity-40"
                >
                  {isMax ? "최대 레벨 달성" : `Lv.${level + 1} 증축 실행`}
                </button>
              </div>

              <section className="rounded-[2px] border border-emerald-500/35 bg-emerald-950/25 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-emerald-300" />
                    <span className="text-sm font-bold text-white">
                      예비병 징병 ({player.reserveTroops.toLocaleString()} / {player.maxReserveTroops.toLocaleString()})
                    </span>
                  </div>
                  <div className="flex gap-2">
                    {[200, 500, 1000].map((amt) => {
                      const rCost = getRecruitTroopsCost(amt);
                      return (
                        <button
                          key={amt}
                          type="button"
                          disabled={isPending}
                          onClick={() => onRecruitTroops(amt)}
                          title={`식량 ${rCost.food} · 목재 ${rCost.wood} · 철 ${rCost.iron}`}
                          className="rounded-[2px] border border-emerald-400/45 bg-emerald-900/45 px-3 py-1.5 text-xs font-bold text-emerald-200 hover:bg-emerald-800/55 disabled:opacity-50"
                        >
                          +{amt}명 징병
                        </button>
                      );
                    })}
                    {onEmergencyDraft && (
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={onEmergencyDraft}
                        title="하루 3회 · 금화 150으로 예비병 +600 즉시 소집"
                        className="tactics-btn-gold rounded-[2px] px-3 py-1.5 text-xs font-bold disabled:opacity-45"
                      >
                        긴급동원 +600
                      </button>
                    )}
                  </div>
                </div>
              </section>

              {/* 의관 · 부상병 치료 */}
              {(() => {
                const wounded = Math.max(0, player.woundedTroops ?? 0);
                return (
                  <section
                    className={`rounded-[2px] border p-3 transition ${
                      wounded > 0
                        ? "border-[#DFC186]/55 bg-gradient-to-r from-[#1E2733] via-[#1B252E] to-[#162028]"
                        : "border-[#4A5B6E]/45 bg-[#151C24]"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <HeartPulse
                            className={`h-4 w-4 ${wounded > 0 ? "text-[#F0D395]" : "text-[#7D8E9E]"}`}
                          />
                          <span className="text-sm font-bold text-[#EFE7D6]">
                            의관 · 부상병 치료
                          </span>
                          <span
                            className={`rounded-[2px] border px-2 py-0.5 font-mono text-[11px] font-bold ${
                              wounded > 0
                                ? "border-[#DFC186]/60 bg-[#2D2618] text-[#F0D395]"
                                : "border-[#4A5B6E]/60 bg-[#1A222C] text-[#9EB0C4]"
                            }`}
                          >
                            {wounded.toLocaleString()}명 대기
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-[#B6C3D1]">
                          부상병 {wounded.toLocaleString()}명 대기 중 (식량 1당 1명 즉시 복귀 · 징병 대비 자원 대폭 절약)
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {[200, 500].map((amt) => {
                          const targetAmt = Math.min(amt, wounded);
                          return (
                            <button
                              key={amt}
                              type="button"
                              disabled={isPending || wounded <= 0}
                              onClick={() => {
                                soundEngine.playClick();
                                onHealWounded(targetAmt);
                              }}
                              title={`식량 ${getHealWoundedFoodCost(targetAmt).toLocaleString()} 소모`}
                              className="rounded-[2px] border border-[#BDA06E]/55 bg-[#202935] px-3 py-1.5 text-xs font-bold text-[#EFE7D6] hover:border-[#F0D395] hover:bg-[#293444] disabled:opacity-40"
                            >
                              +{amt}명 치료
                            </button>
                          );
                        })}
                        <button
                          type="button"
                          disabled={isPending || wounded <= 0}
                          onClick={() => {
                            soundEngine.playClick();
                            onHealWounded(Math.min(20000, wounded));
                          }}
                          title={`식량 ${getHealWoundedFoodCost(Math.min(20000, wounded)).toLocaleString()} 소모`}
                          className="tactics-btn-gold rounded-[2px] px-3.5 py-1.5 text-xs font-bold disabled:opacity-40"
                        >
                          전원 치료
                        </button>
                      </div>
                    </div>
                  </section>
                );
              })()}
            </>
          )}

          {tab === "OFFICERS" && onCollectTax && onAssignOfficer && (
            <OfficersAndTaxPanel
              player={player}
              generals={generals}
              isPending={isPending}
              onCollectTax={onCollectTax}
              onAssignOfficer={onAssignOfficer}
            />
          )}
          {tab === "ACADEMY" && onResearchAcademy && (
            <AcademyTechPanel player={player} isPending={isPending} onResearchAcademy={onResearchAcademy} />
          )}
          {tab === "FORGE" && onForgeOrEnhance && (
            <BlacksmithForgePanel equipments={equipments} isPending={isPending} onForgeOrEnhance={onForgeOrEnhance} />
          )}

          {tab === "MARKET" && (
            <div className="space-y-4 rounded-[2px] border border-[#BDA06E]/40 bg-[#151C24] p-4">
              <div className="flex items-center gap-2">
                <ArrowRightLeft className="h-4 w-4 text-[#DFC186]" />
                <h3 className="text-sm font-bold text-[#FFF7E2]">중원 상단 자원 교역 (80% 환율 즉시 교환)</h3>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs text-[#AEB9C6]">판매 자원 (내 보유 자원)</label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {TRADE_RESOURCES.map((r) => (
                      <button
                        key={r.key}
                        type="button"
                        onClick={() => setSellType(r.key)}
                        className={`rounded-[2px] border py-2 text-xs font-bold ${
                          sellType === r.key
                            ? "tactics-btn-gold border-[#E8CFA0]"
                            : "border-[#4A5B6E] bg-[#1A222C] text-[#C4D0DC]"
                        }`}
                      >
                        {r.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs text-[#AEB9C6]">구매 자원 (80% 수령)</label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {TRADE_RESOURCES.map((r) => (
                      <button
                        key={r.key}
                        type="button"
                        onClick={() => setBuyType(r.key)}
                        className={`rounded-[2px] border py-2 text-xs font-bold ${
                          buyType === r.key
                            ? "border-emerald-400 bg-emerald-950/70 text-emerald-200"
                            : "border-[#4A5B6E] bg-[#1A222C] text-[#C4D0DC]"
                        }`}
                      >
                        {r.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#4A5B6E]/45 pt-3">
                <div className="flex gap-1.5">
                  {[500, 1000, 2500, 5000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setSellAmount(amt)}
                      className={`rounded-[2px] border px-3 py-1.5 font-mono text-xs font-bold ${
                        sellAmount === amt
                          ? "border-[#E8CFA0] bg-[#312A1F] text-[#FFF3D1]"
                          : "border-[#4A5B6E] bg-[#1A222C] text-[#AEB9C6]"
                      }`}
                    >
                      {amt.toLocaleString()}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  disabled={isPending || sellType === buyType}
                  onClick={() => onMarketTrade({ sellType, buyType, sellAmount })}
                  className="tactics-btn-gold rounded-[2px] px-5 py-2 text-xs font-bold disabled:opacity-40"
                >
                  {sellAmount.toLocaleString()} 판매 → {Math.round(sellAmount * 0.8).toLocaleString()} 교환
                </button>
              </div>
            </div>
          )}

          {tab === "POLICY" && (
            <div className="space-y-4">
              {/* 천하 탐방 */}
              <div className="rounded-[2px] border border-[#DFC186]/45 bg-gradient-to-r from-[#242D39] to-[#171E27] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5 text-sm font-bold text-[#F0D395]">
                      <Compass className="h-4 w-4" />
                      천하 탐방 (사신 파견 이벤트)
                    </div>
                    <p className="mt-0.5 text-xs text-[#C4D0DC]">
                      고대 병법서(전법점), 의용군, 대상단 황금, 숨은 광맥 등 랜덤 역사 이벤트를 탐색합니다.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={isPending || expCdSec > 0}
                    onClick={onRunExpedition}
                    className="tactics-btn-gold rounded-[2px] px-4 py-2 text-xs font-bold disabled:opacity-45"
                  >
                    {expCdSec > 0 ? `복귀 중 (${expCdSec}초)` : "사신 탐방 파견"}
                  </button>
                </div>
                {lastExpedition && (
                  <div className="mt-3 rounded-[2px] border border-emerald-400/45 bg-emerald-950/40 p-2.5 text-xs">
                    <p className="font-bold text-emerald-200">[{lastExpedition.title}]</p>
                    <p className="mt-0.5 text-[#DCE4EE]">{lastExpedition.description}</p>
                  </div>
                )}
              </div>

              {/* 군주 치세 정책 4종 */}
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#DFC186]">
                  <Crown className="h-4 w-4" />
                  군주 치세 정책 (즉시 실전 반영)
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {(Object.keys(POLICY_SPECS) as PolicyCode[]).map((code) => {
                    const spec = POLICY_SPECS[code];
                    const active = player.policyCode === code;
                    return (
                      <button
                        key={code}
                        type="button"
                        disabled={isPending || active}
                        onClick={() => onSetPolicy(code)}
                        className={`rounded-[2px] border p-3 text-left transition ${
                          active
                            ? "border-[#E8CFA0] bg-[#30291D]"
                            : "border-[#4A5B6E]/65 bg-[#151C24] hover:border-[#BDA06E]"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-[#FFF7E2]">{spec.name}</span>
                          <span className="rounded-[2px] border border-[#DFC186]/45 bg-[#1D2530] px-1.5 py-0.5 text-[9px] text-[#F0D395]">
                            {active ? "시행 중" : spec.badge}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-[#C4D0DC]">{spec.summary}</p>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
