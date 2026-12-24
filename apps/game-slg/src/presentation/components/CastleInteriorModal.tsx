"use client";

import { useEffect, useState } from "react";
import { ArrowRightLeft, ArrowUp, Building2, Clock, Compass, Crown, Hammer, HeartPulse, Sparkles, Users, Zap } from "lucide-react";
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
  readonly onOpenRelocation?: (tab: "RELOCATE" | "RESURGENCE") => void;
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

/** 신규 16:9 풀스크린 내성 파노라마(castle-interior.jpg?v=3) 위 전각 6종 실좌표(%) */
const PANORAMA_BUILDING_POS: Readonly<Record<CastleSixBuildingKey, { readonly x: number; readonly y: number }>> = {
  hall: { x: 46, y: 22 },
  barracks: { x: 21, y: 43 },
  academy: { x: 79, y: 44 },
  warehouse: { x: 20, y: 73 },
  market: { x: 40, y: 78 },
  wall: { x: 76, y: 74 },
};

type ReclaimPlotKey = "reclaim_farm" | "reclaim_wood" | "reclaim_stone" | "reclaim_iron";

interface ReclaimPlotSpec {
  readonly key: ReclaimPlotKey;
  readonly name: string;
  readonly shortName: string;
  readonly icon: string;
  readonly resourceLabel: string;
  readonly bonusPerLv: number;
  readonly x: number;
  readonly y: number;
  readonly maxLevel: number;
}

/** 내성 안뜰 공터 4곳(개간 슬롯) — 천하결전식 성내 개간 및 증축 */
const RECLAIM_PLOTS: ReadonlyArray<ReclaimPlotSpec> = [
  { key: "reclaim_farm", name: "성내 둔전", shortName: "둔전", icon: "🌾", resourceLabel: "식량", bonusPerLv: 140, x: 63, y: 17, maxLevel: 5 },
  { key: "reclaim_wood", name: "성내 목공소", shortName: "목공소", icon: "🪵", resourceLabel: "목재", bonusPerLv: 140, x: 71, y: 26, maxLevel: 5 },
  { key: "reclaim_stone", name: "성내 석공소", shortName: "석공소", icon: "🪨", resourceLabel: "석재", bonusPerLv: 120, x: 54, y: 57, maxLevel: 5 },
  { key: "reclaim_iron", name: "성내 제련소", shortName: "제련소", icon: "⛏", resourceLabel: "철광", bonusPerLv: 120, x: 62, y: 69, maxLevel: 5 },
];

function activeUpgradeUpgradeLabel(u: ActiveCastleUpgrade): string {
  return `${u.fromLevel} → Lv.${u.targetLevel}`;
}

export function CastleInteriorModal({
  season, player, squads = [], activeMarches = [], activeExpedition = null, generals = [], equipments = [], isPending, defaultTab = "CASTLE", lastExpedition,
  castleExtraLevels = { academy: 1, market: 1 }, activeCastleUpgrade = null,
  onUpgradeBuilding, onStartCastleSixUpgrade, onInstantFinishCastleUpgrade, onRecruitTroops, onEmergencyDraft, onHealWounded, onMarketTrade, onRunExpedition,
  onSetPolicy, onCollectTax, onAssignOfficer, onResearchAcademy, onForgeOrEnhance, onOpenRelocation, onClose: _onClose,
}: CastleInteriorModalProps) {
  const [tab, setTab] = useState<"CASTLE" | "OFFICERS" | "ACADEMY" | "FORGE" | "MARKET" | "POLICY">(defaultTab);
  const [selectedKey, setSelectedKey] = useState<CastleSixBuildingKey>("hall");
  const [selectedPlotKey, setSelectedPlotKey] = useState<ReclaimPlotKey | null>(null);
  const [reclaimLevels, setReclaimLevels] = useState<Record<ReclaimPlotKey, number>>({
    reclaim_farm: 0,
    reclaim_wood: 0,
    reclaim_stone: 0,
    reclaim_iron: 0,
  });
  const [reclaimToast, setReclaimToast] = useState<string | null>(null);
  const nowMs = useSharedNowMs(500);
  const [sellType, setSellType] = useState<"FOOD" | "WOOD" | "IRON" | "STONE">("WOOD");
  const [buyType, setBuyType] = useState<"FOOD" | "WOOD" | "IRON" | "STONE">("IRON");
  const [sellAmount, setSellAmount] = useState<number>(1000);

  const storageKey = `slg_castle_reclaim_${season.id}_${player.id}`;
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<Record<ReclaimPlotKey, number>>;
        setReclaimLevels({
          reclaim_farm: parsed.reclaim_farm ?? 0,
          reclaim_wood: parsed.reclaim_wood ?? 0,
          reclaim_stone: parsed.reclaim_stone ?? 0,
          reclaim_iron: parsed.reclaim_iron ?? 0,
        });
      }
    } catch {
      // ignore storage errors
    }
  }, [storageKey]);

  const handleReclaimOrUpgradePlot = (plot: ReclaimPlotSpec) => {
    const cur = reclaimLevels[plot.key] ?? 0;
    if (cur >= plot.maxLevel) return;
    const nextLv = cur + 1;
    const nextState = { ...reclaimLevels, [plot.key]: nextLv };
    setReclaimLevels(nextState);
    soundEngine.playClick();
    setReclaimToast(
      cur === 0
        ? `${plot.icon} ${plot.name} 개간 완료! (${plot.resourceLabel} +${plot.bonusPerLv}/h)`
        : `${plot.icon} ${plot.name} Lv.${nextLv} 증축 완료! (${plot.resourceLabel} +${plot.bonusPerLv * nextLv}/h)`
    );
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(nextState));
    } catch {
      // ignore
    }
    window.setTimeout(() => setReclaimToast(null), 2600);
  };

  const spec = CASTLE_SIX_BUILDINGS.find((b) => b.key === selectedKey) ?? CASTLE_SIX_BUILDINGS[0]!;
  const level = getCastleBuildingLevel(player, selectedKey, castleExtraLevels);
  const plan = getCastleBuildingUpgradePlan(selectedKey, level);
  const effectiveCost = onStartCastleSixUpgrade
    ? { food: plan.food, wood: plan.wood, iron: plan.iron, stone: plan.stone }
    : getBuildingUpgradeCost(spec.dbBuildingKey, level);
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

  const selectedPlot = selectedPlotKey ? RECLAIM_PLOTS.find((p) => p.key === selectedPlotKey) ?? null : null;
  const selectedPlotLv = selectedPlot ? reclaimLevels[selectedPlot.key] ?? 0 : 0;
  const totalReclaimedCount = Object.values(reclaimLevels).filter((v) => v > 0).length;
  const canAffordSelectedBuilding =
    !isMax &&
    player.resources.food >= effectiveCost.food &&
    player.resources.wood >= effectiveCost.wood &&
    player.resources.iron >= effectiveCost.iron &&
    player.resources.stone >= effectiveCost.stone;
  const wounded = Math.max(0, player.woundedTroops ?? 0);

  return (
    <div className="fixed inset-0 z-40 flex flex-col overflow-hidden bg-[#0E131B] select-none">
      {/* 풀스크린 내성 파노라마 배경 (100vw × 100vh) */}
      <div className="absolute inset-0">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/assets/scenes/castle-interior.jpg?v=3"
          alt="주성 내성 전경"
          className={`h-full w-full object-cover transition duration-300 ${tab === "CASTLE" ? "brightness-100" : "scale-[1.02] brightness-[0.38] blur-[2px]"}`}
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#0C121A]/75 via-transparent to-[#0C121A]/85" />
      </div>

      {/* 상단 천하결전식 투명 HUD 바 */}
      <header className="relative z-20 flex flex-wrap items-center justify-between gap-2 border-b border-[#D4AF37]/35 bg-[#101620]/82 px-3 py-2 backdrop-blur-md sm:px-5">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1 rounded bg-gradient-to-r from-[#FACC15] to-[#D4AF37] px-2.5 py-0.5 text-[11px] font-black tracking-wider text-slate-950 shadow">
            <Building2 className="h-3.5 w-3.5" />
            내성
          </span>
          <h2 className="text-sm font-black text-[#FEF08A]">
            {player.nickname} 주성 <span className="font-mono text-xs text-[#DFC186]">Lv.{player.buildings.hall ?? 1}</span>
          </h2>
          <span className="hidden rounded border border-emerald-400/40 bg-emerald-950/60 px-2 py-0.5 font-mono text-[10.5px] font-bold text-emerald-200 md:inline-block">
            개간 {totalReclaimedCount}/{RECLAIM_PLOTS.length}
          </span>
          <div className="hidden items-center gap-2 rounded border border-[#BDA06E]/35 bg-[#141C28]/80 px-2.5 py-0.5 font-mono text-[11px] text-[#EFE7D6] lg:flex">
            <span>🪵{Math.floor(player.resources.wood).toLocaleString()}</span>
            <span>⛏{Math.floor(player.resources.iron).toLocaleString()}</span>
            <span>🪨{Math.floor(player.resources.stone).toLocaleString()}</span>
            <span>🌾{Math.floor(player.resources.food).toLocaleString()}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex overflow-hidden rounded-[3px] border border-[#BDA06E]/45 bg-[#121923]/90 text-[11px]">
            {(
              [
                { id: "CASTLE", label: "전각·개간" },
                { id: "OFFICERS", label: "관직·징세" },
                { id: "ACADEMY", label: "태학" },
                { id: "FORGE", label: "대장간" },
                { id: "MARKET", label: "시장" },
                { id: "POLICY", label: "정책" },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setTab(t.id);
                }}
                className={`px-2.5 py-1 font-bold transition sm:px-3 ${
                  tab === t.id ? "tactics-btn-gold" : "text-[#C4D0DC] hover:bg-[#1E2938] hover:text-white"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          {onOpenRelocation && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  onOpenRelocation("RELOCATE");
                }}
                className="rounded-[3px] border border-emerald-400/55 bg-emerald-950/75 px-2.5 py-1.5 text-[11px] font-black text-emerald-200 transition hover:bg-emerald-900/80"
              >
                이전
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  onOpenRelocation("RESURGENCE");
                }}
                className="rounded-[3px] border border-amber-400/60 bg-amber-950/75 px-2.5 py-1.5 text-[11px] font-black text-amber-200 transition hover:bg-amber-900/80"
              >
                재기
              </button>
            </div>
          )}
        </div>
      </header>

      {/* 개간 토스트 알림 */}
      {reclaimToast && (
        <div className="pointer-events-none fixed left-1/2 top-16 z-50 -translate-x-1/2 rounded-full border border-[#FACC15]/80 bg-[#141C28]/95 px-4 py-1.5 text-xs font-black text-[#FEF08A] shadow-2xl backdrop-blur-md">
          {reclaimToast}
        </div>
      )}

      {/* 진행 중 증축 플로팅 배너 */}
      {tab === "CASTLE" && activeCastleUpgrade && activeUpgradeSpec && activeUpgradePlan && (
        <div className="relative z-20 mx-auto mt-2 flex items-center gap-3 rounded-full border border-amber-400/70 bg-[#1A160D]/90 px-4 py-1.5 text-xs shadow-xl backdrop-blur-md">
          <span className="flex items-center gap-1.5 font-black text-[#FEF08A]">
            <Clock className="h-3.5 w-3.5 text-amber-300" />
            {activeUpgradeSpec.name} Lv.{activeUpgradeUpgradeLabel(activeCastleUpgrade)} ·{" "}
            <span className="font-mono text-white">{activeUpgradeRemSec}초</span>
          </span>
          {onInstantFinishCastleUpgrade && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onInstantFinishCastleUpgrade();
              }}
              className="inline-flex items-center gap-1 rounded-full border border-emerald-400/70 bg-emerald-950/85 px-2.5 py-0.5 text-[10.5px] font-black text-emerald-100 hover:bg-emerald-900"
            >
              <Zap className="h-3 w-3 text-emerald-300" />
              즉시완료
            </button>
          )}
        </div>
      )}

      {/* 메인 풀스크린 인터랙티브 내성 전각 + 개간 슬롯 레이어 */}
      {tab === "CASTLE" ? (
        <div className="relative z-10 flex-1">
          {/* 6대 핵심 전각 직접 클릭 핫스팟 */}
          {CASTLE_SIX_BUILDINGS.map((b) => {
            const lv = getCastleBuildingLevel(player, b.key, castleExtraLevels);
            const bPlan = getCastleBuildingUpgradePlan(b.key, lv);
            const canUp =
              lv < b.maxLevel &&
              !activeCastleUpgrade &&
              player.resources.food >= bPlan.food &&
              player.resources.wood >= bPlan.wood &&
              player.resources.iron >= bPlan.iron &&
              player.resources.stone >= bPlan.stone;
            const isSelected = selectedPlotKey === null && selectedKey === b.key;
            const isUpgradingThis = activeCastleUpgrade?.buildingKey === b.key;
            const pos = PANORAMA_BUILDING_POS[b.key];
            return (
              <button
                key={b.key}
                type="button"
                style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
                onClick={() => {
                  soundEngine.playClick();
                  setSelectedPlotKey(null);
                  setSelectedKey(b.key);
                }}
                className={`group absolute -translate-x-1/2 -translate-y-1/2 rounded-[4px] border px-3 py-1.5 text-xs font-black shadow-[0_6px_20px_rgba(0,0,0,0.72)] backdrop-blur-md transition-all ${
                  isSelected
                    ? "tactics-btn-gold scale-110 border-[#FFF3C4] ring-2 ring-[#FACC15]/70"
                    : isUpgradingThis
                      ? "border-amber-400 bg-amber-950/92 text-amber-100"
                      : "border-[#DFC186]/75 bg-[#121822]/88 text-[#FFF7E2] hover:scale-105 hover:border-[#FACC15]"
                } ${canUp && !isSelected ? "animate-castle-hotspot-pulse" : ""}`}
              >
                <span className="flex items-center gap-1.5 whitespace-nowrap">
                  <span>{b.shortName}</span>
                  <span className={`rounded px-1.5 py-px font-mono text-[10.5px] ${isSelected ? "bg-black/25 text-slate-950" : "bg-[#2B2418] text-[#F0D395]"}`}>
                    Lv.{lv}
                  </span>
                  {canUp && (
                    <ArrowUp className={`h-3.5 w-3.5 ${isSelected ? "text-slate-950" : "text-emerald-300"}`} />
                  )}
                  {isUpgradingThis && (
                    <span className="font-mono text-[10px] text-amber-300">{activeUpgradeRemSec}s</span>
                  )}
                </span>
              </button>
            );
          })}

          {/* 4대 안뜰 공터 개간 슬롯 (천하결전식 성내 개간) */}
          {RECLAIM_PLOTS.map((plot) => {
            const lv = reclaimLevels[plot.key] ?? 0;
            const isSelected = selectedPlotKey === plot.key;
            const isReclaimed = lv > 0;
            return (
              <button
                key={plot.key}
                type="button"
                style={{ left: `${plot.x}%`, top: `${plot.y}%` }}
                onClick={() => {
                  soundEngine.playClick();
                  setSelectedPlotKey(plot.key);
                }}
                className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-[4px] border px-2.5 py-1.5 text-[11px] font-black shadow-[0_6px_18px_rgba(0,0,0,0.68)] backdrop-blur-md transition-all ${
                  isSelected
                    ? "scale-110 border-emerald-300 bg-emerald-900/95 text-white ring-2 ring-emerald-400/70"
                    : isReclaimed
                      ? "border-emerald-400/75 bg-[#0F241D]/90 text-emerald-100 hover:scale-105"
                      : "animate-castle-hotspot-pulse border-dashed border-[#FACC15]/85 bg-[#1D1910]/85 text-[#FEF08A] hover:scale-105 hover:bg-[#2A2315]/95"
                }`}
              >
                <span className="flex items-center gap-1 whitespace-nowrap">
                  {isReclaimed ? (
                    <>
                      <span>{plot.icon}</span>
                      <span>{plot.shortName}</span>
                      <span className="rounded bg-emerald-950 px-1 py-px font-mono text-[10px] text-emerald-300">
                        Lv.{lv}
                      </span>
                    </>
                  ) : (
                    <>
                      <Hammer className="h-3 w-3 text-[#FACC15]" />
                      <span>{plot.shortName} 개간</span>
                    </>
                  )}
                </span>
              </button>
            );
          })}

          {/* 하단 플로팅 전각 증축 / 개간 / 빠른 징병 독 (파노라마 시야 보존) */}
          <div className="absolute inset-x-3 bottom-3 z-20 mx-auto max-w-5xl rounded-[6px] border border-[#D4AF37]/60 bg-[#101620]/90 px-4 py-3 shadow-[0_14px_40px_rgba(0,0,0,0.85)] backdrop-blur-md">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              {selectedPlot ? (
                <div className="flex flex-1 flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="text-base">{selectedPlot.icon}</span>
                      <span className="text-sm font-black text-[#FFF7E2]">{selectedPlot.name}</span>
                      <span className="rounded border border-emerald-400/50 bg-emerald-950/60 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-200">
                        {selectedPlotLv === 0 ? "미개간 공터" : `Lv.${selectedPlotLv}/${selectedPlot.maxLevel}`}
                      </span>
                    </div>
                    <p className="text-xs text-emerald-300">
                      {selectedPlotLv === 0
                        ? `개간 시 성내 ${selectedPlot.resourceLabel} 산출 +${selectedPlot.bonusPerLv}/h 즉시 가동`
                        : `현재 ${selectedPlot.resourceLabel} +${selectedPlot.bonusPerLv * selectedPlotLv}/h${selectedPlotLv < selectedPlot.maxLevel ? ` → 다음 +${selectedPlot.bonusPerLv * (selectedPlotLv + 1)}/h` : " (최고 등급)"}`}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={selectedPlotLv >= selectedPlot.maxLevel}
                    onClick={() => handleReclaimOrUpgradePlot(selectedPlot)}
                    className="tactics-btn-gold inline-flex items-center gap-1.5 rounded-[3px] px-5 py-2 text-xs font-black disabled:opacity-40"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    {selectedPlotLv === 0 ? "개간하기" : selectedPlotLv >= selectedPlot.maxLevel ? "MAX" : `Lv.${selectedPlotLv + 1} 증축`}
                  </button>
                </div>
              ) : (
                <div className="flex flex-1 flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Crown className="h-4 w-4 text-[#FACC15]" />
                      <span className="text-sm font-black text-[#FFF7E2]">{spec.name}</span>
                      <span className="rounded border border-[#DFC186]/55 bg-[#2A2316] px-2 py-0.5 font-mono text-[11px] font-bold text-[#F0D395]">
                        Lv.{level}/{spec.maxLevel}
                      </span>
                      {!isMax && (
                        <span className="rounded border border-sky-400/45 bg-sky-950/60 px-2 py-0.5 font-mono text-[10.5px] font-bold text-sky-200">
                          {onStartCastleSixUpgrade ? `⏱ ${upgradeTiming.effectiveSec}초` : "⚡ 즉시 증축"}
                        </span>
                      )}
                    </div>
                    <p className="text-[11.5px] text-emerald-300">
                      <strong>{formatCastleBuildingEffect(selectedKey, level)}</strong>
                      {!isMax && <span className="text-amber-200"> → {formatCastleBuildingEffect(selectedKey, level + 1)}</span>}
                    </p>
                    {!isMax && (
                      <p className="font-mono text-[11px] text-[#C8D1DC]">
                        🪵{effectiveCost.wood.toLocaleString()} · ⛏{effectiveCost.iron.toLocaleString()} · 🪨{effectiveCost.stone.toLocaleString()} · 🌾{effectiveCost.food.toLocaleString()}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {selectedKey === "market" && (
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playClick();
                          setTab("MARKET");
                        }}
                        className="rounded border border-emerald-400/50 bg-emerald-950/60 px-3 py-2 text-[11px] font-bold text-emerald-200 hover:bg-emerald-900/70"
                      >
                        교역 ({Math.round(marketRatio * 100)}%)
                      </button>
                    )}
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
                      className={`tactics-btn-gold rounded-[3px] px-5 py-2 text-xs font-black disabled:opacity-40 ${canAffordSelectedBuilding ? "ring-1 ring-[#FEF08A]" : ""}`}
                    >
                      {isMax ? "MAX" : activeCastleUpgrade ? "증축 중" : isPending ? "진행 중..." : "증축"}
                    </button>
                  </div>
                </div>
              )}

              {/* 빠른 예비병 징병 · 부상병 치료 바 */}
              <div className="flex flex-wrap items-center gap-2 border-t border-[#4A5B6E]/45 pt-2 lg:border-l lg:border-t-0 lg:pl-3 lg:pt-0">
                <div className="flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5 text-emerald-300" />
                  <span className="text-[11px] font-bold text-emerald-200/90">예비병</span>
                  <span className="font-mono text-[11px] font-bold text-emerald-100">
                    {player.reserveTroops.toLocaleString()}/{player.maxReserveTroops.toLocaleString()}
                  </span>
                  {[200, 1000].map((amt) => {
                    const rCost = getRecruitTroopsCost(amt);
                    return (
                      <button
                        key={amt}
                        type="button"
                        disabled={isPending}
                        onClick={() => onRecruitTroops(amt)}
                        title={`식량 ${rCost.food} · 목재 ${rCost.wood} · 철 ${rCost.iron}`}
                        className="rounded border border-emerald-400/50 bg-emerald-950/65 px-2 py-1 text-[11px] font-bold text-emerald-200 hover:bg-emerald-900/75 disabled:opacity-45"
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
                      className="tactics-btn-gold rounded px-2 py-1 text-[11px] font-black disabled:opacity-45"
                    >
                      동원
                    </button>
                  )}
                </div>
                {wounded > 0 && (
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => {
                      soundEngine.playClick();
                      onHealWounded(Math.min(20000, wounded));
                    }}
                    title={`식량 ${getHealWoundedFoodCost(Math.min(20000, wounded)).toLocaleString()} 소모`}
                    className="inline-flex items-center gap-1 rounded border border-amber-400/60 bg-amber-950/75 px-2.5 py-1 text-[11px] font-black text-amber-100 hover:bg-amber-900/80"
                  >
                    <HeartPulse className="h-3.5 w-3.5 text-amber-300" />
                    치료 {wounded}
                  </button>
                )}
                <span className="hidden font-mono text-[10.5px] font-semibold text-[#CBD8E6] xl:inline">
                  대기 {squadSummary.idleCount} · 행군 {squadSummary.marchingCount}
                </span>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="relative z-10 flex-1 overflow-y-auto p-4">
          <div className="mx-auto max-w-4xl space-y-3 rounded-[6px] border border-[#D4AF37]/55 bg-[#121822]/92 p-4 shadow-2xl backdrop-blur-md">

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
      )}
    </div>
  );
}
