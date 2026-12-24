"use client";

import { useState } from "react";
import { ArrowRightLeft, Building2, Clock, Compass, Crown, HeartPulse, Users, X, Zap } from "lucide-react";
import { useSharedNowMs } from "../hooks/useSharedClock";
import type {
  AcademyTechKey,
  EquipmentSlot,
  MarchEntity,
  OfficerRole,
  PlayerEntity,
  PlayerEquipmentEntity,
  PlayerGeneralEntity,
  PolicyCode,
  SeasonConfig,
  SquadEntity,
} from "@/domain/entities/game-models";
import {
  CASTLE_SIX_BUILDINGS,
  formatCastleBuildingEffect,
  getCastleBuildingLevel,
  getCastleBuildingUpgradePlan,
  getEffectiveCastleUpgradeDurationSeconds,
  getMarketExchangeRatio,
  type ActiveCastleUpgrade,
  type CastleExtraLevels,
  type CastleSixBuildingKey,
} from "@/domain/services/castle-buildings-policy";
import {
  classifySquadDeployments,
  type ActiveExpeditionRun,
} from "@/domain/services/operations-and-events-policy";
import { getHealWoundedFoodCost } from "@/domain/services/morale-and-wounded";
import { getExpeditionCooldownSeconds, POLICY_SPECS } from "@/domain/services/policy-and-tactics";
import {
  getRecruitTroopsCost,
  type BuildingKey,
} from "@/domain/value-objects/resource-bundle";
import { soundEngine } from "../assets/sound-engine";
import { AcademyTechPanel, BlacksmithForgePanel } from "./AcademyAndForgePanel";
import { OfficersAndTaxPanel } from "./OfficersAndTaxPanel";

interface CastleInteriorModalProps {
  readonly season: SeasonConfig;
  readonly player: PlayerEntity;
  readonly squads?: ReadonlyArray<SquadEntity>;
  readonly activeMarches?: ReadonlyArray<MarchEntity>;
  readonly activeExpedition?: ActiveExpeditionRun | null;
  readonly generals?: ReadonlyArray<PlayerGeneralEntity>;
  readonly equipments?: ReadonlyArray<PlayerEquipmentEntity>;
  readonly isPending: boolean;
  readonly defaultTab?: "CASTLE" | "OFFICERS" | "ACADEMY" | "FORGE" | "MARKET" | "POLICY";
  readonly lastExpedition?: { readonly title: string; readonly description: string } | null;
  readonly castleExtraLevels?: CastleExtraLevels;
  readonly activeCastleUpgrade?: ActiveCastleUpgrade | null;
  readonly onUpgradeBuilding: (key: BuildingKey) => void;
  readonly onStartCastleSixUpgrade?: (key: CastleSixBuildingKey) => void;
  readonly onInstantFinishCastleUpgrade?: () => void;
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

const TRADE_RESOURCES: ReadonlyArray<{
  readonly key: "FOOD" | "WOOD" | "IRON" | "STONE";
  readonly label: string;
}> = [
  { key: "FOOD", label: "식량" },
  { key: "WOOD", label: "목재" },
  { key: "IRON", label: "철광" },
  { key: "STONE", label: "석재" },
];

function activeUpgradeUpgradeLabel(u: ActiveCastleUpgrade): string {
  return `${u.fromLevel} → Lv.${u.targetLevel}`;
}

export function CastleInteriorModal({
  season, player, squads = [], activeMarches = [], activeExpedition = null, generals = [], equipments = [], isPending, defaultTab = "CASTLE", lastExpedition,
  castleExtraLevels = { academy: 1, market: 1 }, activeCastleUpgrade = null,
  onUpgradeBuilding, onStartCastleSixUpgrade, onInstantFinishCastleUpgrade, onRecruitTroops, onEmergencyDraft, onHealWounded, onMarketTrade, onRunExpedition,
  onSetPolicy, onCollectTax, onAssignOfficer, onResearchAcademy, onForgeOrEnhance, onClose,
}: CastleInteriorModalProps) {
  const [tab, setTab] = useState<"CASTLE" | "OFFICERS" | "ACADEMY" | "FORGE" | "MARKET" | "POLICY">(defaultTab);
  const [selectedKey, setSelectedKey] = useState<CastleSixBuildingKey>("hall");
  const nowMs = useSharedNowMs(500);
  const [sellType, setSellType] = useState<"FOOD" | "WOOD" | "IRON" | "STONE">("WOOD");
  const [buyType, setBuyType] = useState<"FOOD" | "WOOD" | "IRON" | "STONE">("IRON");
  const [sellAmount, setSellAmount] = useState<number>(1000);

  const spec = CASTLE_SIX_BUILDINGS.find((b) => b.key === selectedKey) ?? CASTLE_SIX_BUILDINGS[0]!;
  const level = getCastleBuildingLevel(player, selectedKey, castleExtraLevels);
  const plan = getCastleBuildingUpgradePlan(selectedKey, level);
  // A-2 단일 출처: 소요 시간과 실제 완료 카운트다운이 배속 배율 포함 동일 함수 사용
  const upgradeTiming = getEffectiveCastleUpgradeDurationSeconds(
    plan.durationSec,
    season.speedMultiplier ?? 1
  );
  const activeExpSet = activeExpedition ? new Set([activeExpedition.squadId]) : new Set<string>();
  const squadSummary = classifySquadDeployments({
    squads,
    activeMarches,
    activeExpeditionSquadIds: activeExpSet,
    nowMs,
  });
  const isMax = level >= spec.maxLevel;
  const expCdSec = getExpeditionCooldownSeconds(player.lastExpeditionAt, season.speedMultiplier);
  const marketLv = getCastleBuildingLevel(player, "market", castleExtraLevels);
  const marketRatio = getMarketExchangeRatio(marketLv);
  const activeUpgradeRemSec = activeCastleUpgrade
    ? Math.max(0, Math.ceil((activeCastleUpgrade.endsAtMs - nowMs) / 1000))
    : 0;
  const activeUpgradeSpec = activeCastleUpgrade
    ? CASTLE_SIX_BUILDINGS.find((b) => b.key === activeCastleUpgrade.buildingKey) ?? null
    : null;
  const activeUpgradePlan = activeCastleUpgrade
    ? getCastleBuildingUpgradePlan(activeCastleUpgrade.buildingKey, activeCastleUpgrade.fromLevel)
    : null;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-gradient-to-b from-[#17120A]/94 via-[#0E131D]/95 to-[#090D14]/96 p-2 pb-20 sm:p-4 sm:pl-24">
      <div className="slg-frame slg-modal-shell flex flex-col overflow-hidden rounded-[4px] border-2 border-[#D4AF37]/75 shadow-[0_18px_64px_rgba(0,0,0,0.92)]">
        {/* #4 내성 진입 장면 헤더 배너 (기존 6종 건물·업그레이드 로직 그대로 유지) */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D4AF37]/40 bg-gradient-to-r from-[#261B0D]/98 via-[#192230]/98 to-[#171E2A]/98 px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <span className="rounded bg-[#FACC15] px-2 py-0.5 text-[10px] font-black tracking-wider text-slate-950">
                🏰 내성 장면
              </span>
              <Building2 className="h-4 w-4 text-[#DFC186]" />
              <h2 className="text-sm font-black text-[#FEF08A]">
                {player.nickname} 주성 내성 (군왕전 Lv.{player.buildings.hall ?? 1})
              </h2>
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
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onClose();
              }}
              className="rounded border border-sky-400/55 bg-sky-950/65 px-3 py-1 text-[11px] font-black text-sky-100 hover:bg-sky-900/75"
            >
              출성
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded p-1 text-[#C4A874] hover:bg-[#2B3746] hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          {tab === "CASTLE" && (
            <>
              {/* 부대 현황 요약 */}
              <div className="flex flex-wrap items-center gap-1.5 rounded-[3px] border border-[#4A5B6E]/60 bg-[#141A24] px-3 py-1.5 font-mono text-[11px]">
                <span className="rounded bg-slate-800 px-2 py-0.5 text-slate-200">
                  대기 {squadSummary.idleCount}
                </span>
                <span className="rounded bg-emerald-950/70 px-2 py-0.5 text-emerald-200">
                  주둔 {squadSummary.garrisonedCount}
                </span>
                <span className="rounded bg-sky-950/70 px-2 py-0.5 text-sky-200">
                  행군 {squadSummary.marchingCount}
                </span>
                <span className="rounded bg-rose-950/70 px-2 py-0.5 text-rose-200">
                  교전 {squadSummary.clashingCount}
                </span>
                {squadSummary.expeditionCount > 0 && (
                  <span className="rounded bg-amber-950/70 px-2 py-0.5 text-amber-200">
                    탐방 {squadSummary.expeditionCount}
                  </span>
                )}
              </div>

              {/* 진행 중인 증축 */}
              {activeCastleUpgrade && activeUpgradeSpec && activeUpgradePlan && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-[3px] border border-amber-400/60 bg-amber-950/45 px-3 py-2 text-xs">
                  <p className="flex items-center gap-1.5 font-black text-[#FEF08A]">
                    <Clock className="h-4 w-4 text-amber-300" />
                    {activeUpgradeSpec.name} Lv.{activeUpgradeUpgradeLabel(activeCastleUpgrade)} ·{" "}
                    <span className="font-mono text-white">{activeUpgradeRemSec}초</span>
                    {upgradeTiming.effectiveSpeed > 1 && (
                      <span className="rounded bg-amber-400/20 px-1.5 py-px font-mono text-[10px] text-amber-200">
                        {upgradeTiming.effectiveSpeed}x
                      </span>
                    )}
                  </p>
                  {onInstantFinishCastleUpgrade && (
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        onInstantFinishCastleUpgrade();
                      }}
                      className="inline-flex items-center gap-1 rounded border border-emerald-400/60 bg-emerald-950/75 px-3 py-1 text-[11px] font-black text-emerald-100 hover:bg-emerald-900/80"
                    >
                      <Zap className="h-3.5 w-3.5 text-emerald-300" />
                      완료 (🪵{activeUpgradePlan.instantFinishWood} 🪨{activeUpgradePlan.instantFinishStone})
                    </button>
                  )}
                </div>
              )}

              {/* B-5 · B-6: 내성 6종 건물 배치도 (군왕전 · 병영 · 연구소 · 성벽 · 창고 · 시장) */}
              <div className="relative overflow-hidden rounded-[2px] border border-[#BDA06E]/45 bg-[#12171E]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/assets/scenes/castle-interior.jpg?v=2"
                  alt="주성 내성 6종 건물 배치도"
                  className="block aspect-video w-full object-cover brightness-100"
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#12171E]/80 via-transparent to-[#12171E]/30" />
                <div className="absolute inset-0">
                  {CASTLE_SIX_BUILDINGS.map((b) => {
                    const lv = getCastleBuildingLevel(player, b.key, castleExtraLevels);
                    const isSelected = selectedKey === b.key;
                    const isUpgradingThis = activeCastleUpgrade?.buildingKey === b.key;
                    return (
                      <button
                        key={b.key}
                        type="button"
                        style={{ left: `${(b.mapX / 600) * 100}%`, top: `${(b.mapY / 300) * 100}%` }}
                        onClick={() => {
                          soundEngine.playClick();
                          setSelectedKey(b.key);
                        }}
                        className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-[3px] border px-3 py-1.5 text-[11px] font-bold shadow-lg backdrop-blur-md transition ${
                          isSelected
                            ? "tactics-btn-gold scale-110 border-[#F0D395]"
                            : isUpgradingThis
                              ? "border-amber-400 bg-amber-950/90 text-amber-100"
                              : "border-[#DFC186]/55 bg-[#141A22]/90 text-[#EFE7D6] hover:scale-105"
                        }`}
                      >
                        {b.shortName} <span className="font-mono">Lv.{lv}</span>
                        {isUpgradingThis && (
                          <span className="ml-1 font-mono text-[9.5px] text-amber-300">
                            ({activeUpgradeRemSec}초)
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 선택 건물 핵심 3지표: 레벨/시간 · 효과 · 비용 */}
              <div className="flex flex-col justify-between gap-3 rounded-[2px] border border-[#BDA06E]/40 bg-[#141A22] p-3 sm:flex-row sm:items-center">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-black text-[#FFF7E2]">{spec.name}</span>
                    <span className="rounded-[2px] border border-[#DFC186]/50 bg-[#2C261B] px-2 py-0.5 font-mono text-xs font-bold text-[#F0D395]">
                      Lv.{level}/{spec.maxLevel}
                    </span>
                    {!isMax && (
                      onStartCastleSixUpgrade ? (
                        <span className="rounded border border-sky-400/45 bg-sky-950/55 px-2 py-0.5 font-mono text-[10.5px] font-bold text-sky-200">
                          ⏱ {upgradeTiming.effectiveSec}초
                          {upgradeTiming.effectiveSpeed > 1 ? ` (${upgradeTiming.effectiveSpeed}x)` : ""}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded border border-emerald-400/60 bg-emerald-950/70 px-2 py-0.5 text-[10.5px] font-black text-emerald-200">
                          <Zap className="h-3 w-3 text-emerald-300" />
                          즉시 완료
                        </span>
                      )
                    )}
                  </div>
                  <p className="text-[11px] text-emerald-300">
                    <strong>{formatCastleBuildingEffect(selectedKey, level)}</strong>
                    {!isMax && (
                      <span className="text-amber-200">
                        {" "}→ {formatCastleBuildingEffect(selectedKey, level + 1)}
                      </span>
                    )}
                  </p>
                  {!isMax && (
                    <p className="font-mono text-[11px] text-[#C8D1DC]">
                      🌾{plan.food} · 🪵{plan.wood} · ⛏{plan.iron} · 🪨{plan.stone}
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 flex-col gap-1.5">
                  <button
                    type="button"
                    disabled={isPending || isMax || Boolean(activeCastleUpgrade)}
                    onClick={() => {
                      if (onStartCastleSixUpgrade) {
                        onStartCastleSixUpgrade(selectedKey);
                      } else {
                        onUpgradeBuilding(spec.dbBuildingKey);
                      }
                    }}
                    className="tactics-btn-gold rounded-[2px] px-5 py-2 text-xs font-black disabled:opacity-40"
                  >
                    {isMax ? "MAX" : activeCastleUpgrade ? "대기" : isPending ? "증축 중..." : "증축"}
                  </button>
                  {selectedKey === "market" && (
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setTab("MARKET");
                      }}
                      className="rounded border border-emerald-400/50 bg-emerald-950/50 px-3 py-1 text-[10.5px] font-bold text-emerald-200 hover:bg-emerald-900/60"
                    >
                      교환 ({Math.round(marketRatio * 100)}%)
                    </button>
                  )}
                </div>
              </div>

              {/* 군왕전 레벨별 핵심 해금 로드맵 (《삼국지: 천하결전》식 직관 마일스톤) */}
              {(() => {
                const hallLv = player.buildings.hall ?? 1;
                const milestones = [
                  { lv: 2, label: "영지 상한 확장", sub: "자원지 개척 가속" },
                  { lv: 4, label: "제2군 편성 강화", sub: "예비병·보급 확대" },
                  { lv: 6, label: "중급 공성 준비", sub: "성채 공략 본대" },
                  { lv: 8, label: "제3군 완편 해금", sub: "3부대 동시 운용" },
                ] as const;
                const nextTarget = milestones.find((m) => hallLv < m.lv)?.lv ?? null;
                return (
                  <div className="rounded-[2px] border border-[#BDA06E]/35 bg-[#121822] px-3 py-2">
                    <div className="mb-1.5 flex items-center justify-between text-[10.5px]">
                      <span className="flex items-center gap-1 font-black text-[#F0D395]">
                        <Crown className="h-3.5 w-3.5 text-amber-300" />
                        군왕전 해금 로드맵
                      </span>
                      <span className="font-mono text-[10px] text-[#9EB0C4]">
                        현재 Lv.{hallLv} {nextTarget ? `· 다음 목표 Lv.${nextTarget}` : "· 전 구간 달성"}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                      {milestones.map((m) => {
                        const unlocked = hallLv >= m.lv;
                        const isNext = nextTarget === m.lv;
                        return (
                          <div
                            key={m.lv}
                            className={`rounded-[2px] border px-2 py-1 text-[10px] ${
                              unlocked
                                ? "border-emerald-400/50 bg-emerald-950/35 text-emerald-100"
                                : isNext
                                  ? "border-amber-400/65 bg-amber-950/30 text-amber-100"
                                  : "border-slate-700/60 bg-slate-900/50 text-slate-400"
                            }`}
                          >
                            <div className="flex items-center justify-between font-mono font-black">
                              <span>Lv.{m.lv}</span>
                              <span>{unlocked ? "✓ 달성" : isNext ? "★ 목표" : "잠금"}</span>
                            </div>
                            <p className="mt-0.5 truncate font-bold text-white/95">{m.label}</p>
                            <p className="truncate text-[9px] opacity-80">{m.sub}</p>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              <section className="rounded-[2px] border border-emerald-500/35 bg-emerald-950/25 p-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-emerald-300" />
                    <span className="font-mono text-xs font-bold text-white">
                      예비병 {player.reserveTroops.toLocaleString()}/{player.maxReserveTroops.toLocaleString()}
                    </span>
                  </div>
                  <div className="flex gap-1.5">
                    {[200, 500, 1000].map((amt) => {
                      const rCost = getRecruitTroopsCost(amt);
                      return (
                        <button
                          key={amt}
                          type="button"
                          disabled={isPending}
                          onClick={() => onRecruitTroops(amt)}
                          title={`식량 ${rCost.food} · 목재 ${rCost.wood} · 철 ${rCost.iron}`}
                          className="rounded-[2px] border border-emerald-400/45 bg-emerald-900/45 px-2.5 py-1 text-xs font-bold text-emerald-200 hover:bg-emerald-800/55 disabled:opacity-50"
                        >
                          +{amt}
                        </button>
                      );
                    })}
                    {onEmergencyDraft && (
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={onEmergencyDraft}
                        title="금화 150 · 예비병 +600"
                        className="tactics-btn-gold rounded-[2px] px-2.5 py-1 text-xs font-bold disabled:opacity-45"
                      >
                        동원 +600
                      </button>
                    )}
                  </div>
                </div>
              </section>

              {/* 부상병 치료 */}
              {(() => {
                const wounded = Math.max(0, player.woundedTroops ?? 0);
                return (
                  <section
                    className={`rounded-[2px] border p-2.5 transition ${
                      wounded > 0
                        ? "border-[#DFC186]/55 bg-gradient-to-r from-[#1E2733] via-[#1B252E] to-[#162028]"
                        : "border-[#4A5B6E]/45 bg-[#151C24]"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <HeartPulse
                          className={`h-4 w-4 ${wounded > 0 ? "text-[#F0D395]" : "text-[#7D8E9E]"}`}
                        />
                        <span className="text-xs font-bold text-[#EFE7D6]">치료</span>
                        <span
                          className={`rounded-[2px] border px-2 py-0.5 font-mono text-[11px] font-bold ${
                            wounded > 0
                              ? "border-[#DFC186]/60 bg-[#2D2618] text-[#F0D395]"
                              : "border-[#4A5B6E]/60 bg-[#1A222C] text-[#9EB0C4]"
                          }`}
                        >
                          {wounded.toLocaleString()}명 (🌾1:1)
                        </span>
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
                              className="rounded-[2px] border border-[#BDA06E]/55 bg-[#202935] px-2.5 py-1 text-xs font-bold text-[#EFE7D6] hover:border-[#F0D395] hover:bg-[#293444] disabled:opacity-40"
                            >
                              +{amt}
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
                          className="tactics-btn-gold rounded-[2px] px-3 py-1 text-xs font-bold disabled:opacity-40"
                        >
                          전체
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
                  교환 ({sellAmount.toLocaleString()}→{Math.round(sellAmount * 0.8).toLocaleString()})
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
                      사신 탐방
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={isPending || expCdSec > 0}
                    onClick={onRunExpedition}
                    className="tactics-btn-gold rounded-[2px] px-4 py-1.5 text-xs font-bold disabled:opacity-45"
                  >
                    {expCdSec > 0 ? `${expCdSec}초` : "파견"}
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
