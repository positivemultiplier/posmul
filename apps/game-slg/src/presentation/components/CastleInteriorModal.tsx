"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRightLeft, ArrowUp, Building2, Clock, Compass, Crown, Hammer, HeartPulse, Info, RefreshCw, Swords, Users, Zap } from "lucide-react";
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
  evaluateCastleUpgradeResourceNeeds,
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
import { planCastleAffairsDelegation } from "@/domain/services/cheongyeol-qol-depth";
import { getHealWoundedFoodCost } from "@/domain/services/morale-and-wounded";
import { getExpeditionCooldownSeconds, POLICY_SPECS } from "@/domain/services/policy-and-tactics";
import {
  CASTLE_INNER_LAND_PLOTS,
  DEFAULT_INNER_LAND_LEVELS,
  DEFAULT_INNER_LAND_TYPES,
  INNER_LAND_CONVERT_GOLD_COST,
  INNER_LAND_RESOURCE_META,
  MAX_DAILY_INNER_LAND_TUNTIAN,
  MAX_INNER_LAND_LEVEL,
  getInnerLandGarrisonSpec,
  getInnerLandHourlyProduction,
  getInnerLandPlotSpec,
  normalizeInnerLandLevels,
  normalizeInnerLandTypes,
  type CastleInnerLandLevels,
  type CastleInnerLandTypes,
  type InnerLandPlotId,
  type InnerLandResourceType,
} from "@/domain/services/castle-inner-land-policy";
import type {
  InnerLandBattleResult,
  InnerLandConvertResult,
  InnerLandTuntianResult,
} from "@/application/castle-inner-land-engine";
import {
  getBuildingUpgradeCost,
  getRecruitTroopsCost,
  type BuildingKey,
} from "@/domain/value-objects/resource-bundle";
import { rankSquadsForTarget } from "@/domain/services/supply-and-counter-policy";
import { getTroopCounterMultiplier, TROOP_LABELS } from "@/domain/value-objects/troop-type";
import { soundEngine } from "../assets/sound-engine";
import { AcademyTechPanel, BlacksmithForgePanel } from "./AcademyAndForgePanel";
import { CastleInnerLandPanel } from "./CastleInnerLandPanel";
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
  readonly defaultTab?: "CASTLE" | "INNER_LAND" | "OFFICERS" | "ACADEMY" | "FORGE" | "MARKET" | "POLICY";
  readonly lastExpedition?: { readonly title: string; readonly description: string } | null;
  readonly castleExtraLevels?: CastleExtraLevels;
  readonly activeCastleUpgrade?: ActiveCastleUpgrade | null;
  readonly innerLandLevels?: CastleInnerLandLevels;
  readonly innerLandTypes?: CastleInnerLandTypes;
  readonly tuntianUsed?: number;
  readonly onBattleInnerLand?: (plotId: InnerLandPlotId, squadId: string) => InnerLandBattleResult;
  readonly onExecuteInnerLandTuntian?: (plotId: InnerLandPlotId, squadId: string) => InnerLandTuntianResult;
  readonly onConvertInnerLand?: (plotId: InnerLandPlotId, targetResourceType: InnerLandResourceType) => InnerLandConvertResult;
  readonly onUpgradeBuilding: (key: BuildingKey) => void;
  readonly onStartCastleSixUpgrade?: (key: CastleSixBuildingKey) => void;
  readonly onInstantFinishCastleUpgrade?: () => void;
  readonly onRecruitTroops: (amount: number) => void;
  readonly onEmergencyDraft?: () => void;
  readonly onRefillAllSquads?: () => void;
  readonly onHealWounded: (amount: number) => void;
  readonly onMarketTrade: (params: { sellType: "FOOD" | "WOOD" | "IRON" | "STONE"; buyType: "FOOD" | "WOOD" | "IRON" | "STONE"; sellAmount: number }) => void;
  readonly onRunExpedition: () => void;
  readonly onSetPolicy: (policyCode: PolicyCode) => void;
  readonly onCollectTax?: () => void;
  readonly onAssignOfficer?: (role: OfficerRole, pgId: string | null) => void;
  readonly onResearchAcademy?: (techKey: AcademyTechKey) => void;
  readonly onForgeOrEnhance?: (params: { mode: "FORGE" | "ENHANCE" | "DISMANTLE"; equipmentId?: string | null; slot?: EquipmentSlot | null }) => void;
  readonly onOpenRelocation?: (tab: "RELOCATE" | "RESURGENCE") => void;
  readonly onOpenSquadBarracks?: () => void;
  readonly onOpenBattleReports?: () => void;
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

/** 신규 AAA 16:9 풀스크린 내성 파노라마(castle-interior.jpg?v=5) 위 전각 6종 실측 좌표(%) */
const PANORAMA_BUILDING_POS: Readonly<Record<CastleSixBuildingKey, { readonly x: number; readonly y: number }>> = {
  hall: { x: 62, y: 19 },
  barracks: { x: 20, y: 50 },
  academy: { x: 78, y: 23 },
  warehouse: { x: 78, y: 52 },
  market: { x: 85, y: 71 },
  wall: { x: 24, y: 77 },
};

function activeUpgradeUpgradeLabel(u: ActiveCastleUpgrade): string {
  return `${u.fromLevel} → Lv.${u.targetLevel}`;
}

export function CastleInteriorModal({
  season, player, squads = [], activeMarches = [], activeExpedition = null, generals = [], equipments = [], isPending, defaultTab = "CASTLE", lastExpedition,
  castleExtraLevels = { academy: 1, market: 1 }, activeCastleUpgrade = null,
  innerLandLevels = DEFAULT_INNER_LAND_LEVELS, innerLandTypes = DEFAULT_INNER_LAND_TYPES, tuntianUsed = 0, onBattleInnerLand, onExecuteInnerLandTuntian, onConvertInnerLand,
  onUpgradeBuilding, onStartCastleSixUpgrade, onInstantFinishCastleUpgrade, onRecruitTroops, onEmergencyDraft, onRefillAllSquads, onHealWounded, onMarketTrade, onRunExpedition,
  onSetPolicy, onCollectTax, onAssignOfficer, onResearchAcademy, onForgeOrEnhance, onOpenRelocation, onOpenSquadBarracks, onOpenBattleReports, onClose: _onClose,
}: CastleInteriorModalProps) {
  const [tab, setTab] = useState<"CASTLE" | "INNER_LAND" | "OFFICERS" | "ACADEMY" | "FORGE" | "MARKET" | "POLICY">(defaultTab);
  const [selectedKey, setSelectedKey] = useState<CastleSixBuildingKey>("hall");
  const [selectedPanoramaPlotId, setSelectedPanoramaPlotId] = useState<InnerLandPlotId | null>(null);
  const [showInnerGarrisonInfo, setShowInnerGarrisonInfo] = useState<boolean>(false);
  const [focusInnerPlotId, setFocusInnerPlotId] = useState<InnerLandPlotId | null>(null);
  const [selectedSquadId, setSelectedSquadId] = useState<string | null>(null);
  const [skipMarchAnim, setSkipMarchAnim] = useState<boolean>(false);
  const [activeInnerMarch, setActiveInnerMarch] = useState<{
    readonly plotId: InnerLandPlotId;
    readonly squadName: string;
    readonly fromX: number;
    readonly fromY: number;
    readonly toX: number;
    readonly toY: number;
    readonly startedAtMs: number;
    readonly durationMs: number;
    readonly kind: "BATTLE" | "TUNTIAN";
  } | null>(null);
  const [marchProgress, setMarchProgress] = useState<number>(0);
  const [innerClashFx, setInnerClashFx] = useState<{
    readonly plotId: InnerLandPlotId;
    readonly x: number;
    readonly y: number;
    readonly outcome?: "VICTORY" | "DEFEAT";
    readonly title: string;
    readonly subtitle: string;
    readonly hasReport?: boolean;
  } | null>(null);
  const marchTimerRef = useRef<number | null>(null);
  const clashTimerRef = useRef<number | null>(null);
  const nowMs = useSharedNowMs(500);
  const [sellType, setSellType] = useState<"FOOD" | "WOOD" | "IRON" | "STONE">("WOOD");
  const [buyType, setBuyType] = useState<"FOOD" | "WOOD" | "IRON" | "STONE">("IRON");
  const [sellAmount, setSellAmount] = useState<number>(1000);
  const normalizedInnerLevels = normalizeInnerLandLevels(innerLandLevels);
  const normalizedInnerTypes = normalizeInnerLandTypes(innerLandTypes);
  const selectedPanoramaPlot = selectedPanoramaPlotId ? getInnerLandPlotSpec(selectedPanoramaPlotId, normalizedInnerTypes) : null;
  const selectedPlotNextStage = selectedPanoramaPlot
    ? getInnerLandGarrisonSpec(
        selectedPanoramaPlot,
        Math.min(MAX_INNER_LAND_LEVEL, (normalizedInnerLevels[selectedPanoramaPlot.id] ?? 0) + 1)
      )
    : null;
  const idleReadySquads = squads.filter((s) => s.status === "IDLE" && s.troopsCount > 0);
  const recommendedInnerSquad =
    selectedPlotNextStage && idleReadySquads.length > 0
      ? rankSquadsForTarget(idleReadySquads, selectedPlotNextStage.troopType)[0]?.squad ?? null
      : null;
  const quickIdleSquad =
    (selectedSquadId ? squads.find((s) => s.id === selectedSquadId) : null) ??
    recommendedInnerSquad ??
    idleReadySquads[0] ??
    squads[0] ??
    null;

  useEffect(() => {
    if (!activeInnerMarch) {
      setMarchProgress(0);
      return;
    }
    let rafId = 0;
    const step = () => {
      const elapsed = Date.now() - activeInnerMarch.startedAtMs;
      const p = Math.max(0, Math.min(1, elapsed / activeInnerMarch.durationMs));
      setMarchProgress(p);
      if (p < 1) rafId = window.requestAnimationFrame(step);
    };
    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [activeInnerMarch]);

  useEffect(() => {
    return () => {
      if (marchTimerRef.current !== null) window.clearTimeout(marchTimerRef.current);
      if (clashTimerRef.current !== null) window.clearTimeout(clashTimerRef.current);
    };
  }, []);

  const executeInnerPlotAction = (
    plot: ReturnType<typeof getInnerLandPlotSpec>,
    squad: SquadEntity,
    kind: "BATTLE" | "TUNTIAN"
  ) => {
    const runNow = () => {
      if (kind === "BATTLE" && onBattleInnerLand) {
        soundEngine.playSwordClash();
        const res = onBattleInnerLand(plot.id, squad.id);
        if (res.ok) {
          setInnerClashFx({
            plotId: plot.id,
            x: plot.panoramaX,
            y: plot.panoramaY,
            outcome: res.outcome === "VICTORY" ? "VICTORY" : "DEFEAT",
            title: res.outcome === "VICTORY" ? `⚔️ Lv.${res.innerLandLevels?.[plot.id] ?? 1} 개간 승리!` : "⚔️ 개간 패배",
            subtitle: res.message ?? "",
            hasReport: Boolean(res.battleReport),
          });
          if (clashTimerRef.current !== null) window.clearTimeout(clashTimerRef.current);
          clashTimerRef.current = window.setTimeout(() => setInnerClashFx(null), 3500);
        }
      } else if (kind === "TUNTIAN" && onExecuteInnerLandTuntian) {
        const res = onExecuteInnerLandTuntian(plot.id, squad.id);
        if (res.ok) {
          setInnerClashFx({
            plotId: plot.id,
            x: plot.panoramaX,
            y: plot.panoramaY,
            outcome: "VICTORY",
            title: `🌾 ${plot.shortName} 둔전 완료!`,
            subtitle: res.message ?? "",
            hasReport: false,
          });
          if (clashTimerRef.current !== null) window.clearTimeout(clashTimerRef.current);
          clashTimerRef.current = window.setTimeout(() => setInnerClashFx(null), 3000);
        }
      }
    };

    if (skipMarchAnim) {
      runNow();
      return;
    }

    soundEngine.playClick();
    const durationMs = 1350;
    setActiveInnerMarch({
      plotId: plot.id,
      squadName: `${squad.slotIndex}부대`,
      fromX: PANORAMA_BUILDING_POS.barracks.x,
      fromY: PANORAMA_BUILDING_POS.barracks.y,
      toX: plot.panoramaX,
      toY: plot.panoramaY,
      startedAtMs: Date.now(),
      durationMs,
      kind,
    });
    if (marchTimerRef.current !== null) window.clearTimeout(marchTimerRef.current);
    marchTimerRef.current = window.setTimeout(() => {
      setActiveInnerMarch(null);
      runNow();
    }, durationMs);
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

  const totalReclaimedCount = Object.values(normalizedInnerLevels).filter((v) => v > 0).length;
  const upgradeResourceAssessment = evaluateCastleUpgradeResourceNeeds(
    player.resources,
    effectiveCost,
    marketRatio
  );
  const canAffordSelectedBuilding = !isMax && upgradeResourceAssessment.canAfford;
  const wounded = Math.max(0, player.woundedTroops ?? 0);
  const affairsPlan = planCastleAffairsDelegation({
    woundedTroops: wounded,
    hasActiveUpgrade: Boolean(activeCastleUpgrade),
    buildings: CASTLE_SIX_BUILDINGS.map((b) => {
      const lv = getCastleBuildingLevel(player, b.key, castleExtraLevels);
      const bPlan = getCastleBuildingUpgradePlan(b.key, lv);
      const bCost = onStartCastleSixUpgrade
        ? { food: bPlan.food, wood: bPlan.wood, iron: bPlan.iron, stone: bPlan.stone }
        : getBuildingUpgradeCost(b.dbBuildingKey, lv);
      const affordable =
        lv < b.maxLevel &&
        player.resources.food >= bCost.food &&
        player.resources.wood >= bCost.wood &&
        player.resources.iron >= bCost.iron &&
        player.resources.stone >= bCost.stone;
      return { key: b.key, name: b.name, level: lv, maxLevel: b.maxLevel, affordable };
    }),
    reserveTroops: player.reserveTroops,
    canRecruit: player.resources.food >= 1000 && player.resources.wood >= 500,
  });
  const handleExecuteAffairsDelegation = () => {
    soundEngine.playClick();
    if (affairsPlan.actionKind === "HEAL_WOUNDED") {
      onHealWounded(wounded);
      return;
    }
    if (affairsPlan.actionKind === "UPGRADE_BUILDING" && affairsPlan.targetBuildingKey) {
      const targetSpec = CASTLE_SIX_BUILDINGS.find((b) => b.key === affairsPlan.targetBuildingKey);
      if (targetSpec) {
        soundEngine.playBuildingGrandComplete();
        setSelectedKey(targetSpec.key);
        if (onStartCastleSixUpgrade) {
          onStartCastleSixUpgrade(targetSpec.key);
        } else {
          onUpgradeBuilding(targetSpec.dbBuildingKey);
        }
      }
      return;
    }
    if (affairsPlan.actionKind === "RECRUIT_TROOPS") {
      onRecruitTroops(500);
      return;
    }
    onCollectTax?.();
  };

  return (
    <div className="fixed inset-0 z-40 flex flex-col overflow-hidden bg-[#0E131B] select-none">
      {/* 풀스크린 내성 파노라마 배경 (100vw × 100vh) */}
      <div
        className="absolute inset-0 bg-[#1B222C]"
        style={{
          backgroundImage:
            "radial-gradient(circle at 50% 35%, rgba(212,175,55,0.16), rgba(14,19,27,0.95) 75%)",
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/assets/scenes/castle-interior.jpg?v=5"
          alt="주성 내성 전경"
          loading="eager"
          decoding="sync"
          fetchPriority="high"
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
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setTab("INNER_LAND");
            }}
            className="hidden rounded border border-emerald-400/45 bg-emerald-950/65 px-2 py-0.5 font-mono text-[10.5px] font-bold text-emerald-200 hover:bg-emerald-900/75 md:inline-block"
          >
            내성 토지 {totalReclaimedCount}/{CASTLE_INNER_LAND_PLOTS.length}
          </button>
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
                { id: "CASTLE", label: "전각" },
                { id: "INNER_LAND", label: "내성 토지" },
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
            const isSelected = selectedPanoramaPlotId === null && selectedKey === b.key;
            const isUpgradingThis = activeCastleUpgrade?.buildingKey === b.key;
            const pos = PANORAMA_BUILDING_POS[b.key];
            return (
              <button
                key={b.key}
                type="button"
                style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
                onClick={() => {
                  soundEngine.playClick();
                  setSelectedPanoramaPlotId(null);
                  setSelectedKey(b.key);
                }}
                className={`group absolute -translate-x-1/2 -translate-y-1/2 rounded-[3px] border-2 px-3 py-1.5 text-xs font-black transition-all ${
                  isSelected
                    ? "scale-110 border-[#FFEBBA] bg-gradient-to-b from-[#4A2B12] via-[#2B170A] to-[#1A0D06] shadow-[0_0_22px_rgba(250,204,21,0.55)] ring-2 ring-[#FACC15]/75"
                    : isUpgradingThis
                      ? "border-amber-400 bg-gradient-to-b from-[#3B230B]/95 to-[#1D1105]/95 shadow-[0_6px_20px_rgba(0,0,0,0.82)]"
                      : "border-[#B9853B]/90 bg-gradient-to-b from-[#2F1C0E]/95 via-[#1C1008]/95 to-[#120A05]/95 shadow-[0_8px_22px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,235,186,0.28)] hover:scale-105 hover:border-[#FFEBBA]"
                } ${canUp && !isSelected ? "animate-castle-hotspot-pulse" : ""}`}
              >
                {/* 주금(鑄金) 현판 사방 황동 리벳 장식 (sanguo-slg MainCityPlaqueLabels 스타일) */}
                <span className="pointer-events-none absolute left-1 top-1 h-1 w-1 rounded-full bg-[#E5B869]/85" />
                <span className="pointer-events-none absolute right-1 top-1 h-1 w-1 rounded-full bg-[#E5B869]/85" />
                <span className="pointer-events-none absolute bottom-1 left-1 h-1 w-1 rounded-full bg-[#A8712A]/85" />
                <span className="pointer-events-none absolute bottom-1 right-1 h-1 w-1 rounded-full bg-[#A8712A]/85" />
                <span className="flex items-center gap-1.5 whitespace-nowrap">
                  <span
                    className="bg-gradient-to-b from-[#FFEBBA] via-[#E8BE6E] to-[#BE8232] bg-clip-text font-serif tracking-wide text-transparent drop-shadow-[0_1.5px_1.5px_rgba(18,9,3,0.98)]"
                  >
                    {b.shortName}
                  </span>
                  <span className="rounded border border-[#B9853B]/60 bg-[#120A05]/85 px-1.5 py-px font-mono text-[10px] font-bold text-[#F5D692]">
                    Lv.{lv}
                  </span>
                  {canUp && (
                    <ArrowUp className="h-3.5 w-3.5 text-emerald-300 drop-shadow-[0_0_6px_rgba(52,211,153,0.75)]" />
                  )}
                  {isUpgradingThis && (
                    <span className="font-mono text-[10px] text-amber-300">{activeUpgradeRemSec}s</span>
                  )}
                </span>
              </button>
            );
          })}

          {/* 천하결전식 내성 개간 토지 8필지 직접 클릭 에셋 마커 */}
          {CASTLE_INNER_LAND_PLOTS.map((basePlot) => {
            const plot = getInnerLandPlotSpec(basePlot.id, normalizedInnerTypes);
            const lv = normalizedInnerLevels[plot.id] ?? 0;
            const isReclaimed = lv > 0;
            const isSelectedPlot = selectedPanoramaPlotId === plot.id;
            return (
              <button
                key={plot.id}
                type="button"
                style={{
                  left: `${Math.min(89, Math.max(11, plot.panoramaX))}%`,
                  top: `${Math.min(88, Math.max(12, plot.panoramaY))}%`,
                }}
                onClick={() => {
                  soundEngine.playClick();
                  setSelectedPanoramaPlotId(plot.id);
                  setFocusInnerPlotId(plot.id);
                  setSelectedSquadId(null);
                  setShowInnerGarrisonInfo(false);
                }}
                className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-[4px] border px-2 py-1 text-[10.5px] font-black shadow-[0_6px_18px_rgba(0,0,0,0.68)] backdrop-blur-md transition-all ${
                  isSelectedPlot
                    ? "tactics-btn-gold scale-110 border-[#FFF3C4] ring-2 ring-[#FACC15]/80"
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
                      <span className={`rounded px-1 py-px font-mono text-[9.5px] ${isSelectedPlot ? "bg-black/25 text-slate-950" : "bg-emerald-950 text-emerald-300"}`}>
                        Lv.{lv}
                      </span>
                    </>
                  ) : (
                    <>
                      <Hammer className={`h-3 w-3 ${isSelectedPlot ? "text-slate-950" : "text-[#FACC15]"}`} />
                      <span>{plot.shortName}</span>
                    </>
                  )}
                </span>
              </button>
            );
          })}

          {/* 내성 파노라마 부대 행군 경로 SVG & 이동 마커 + 쌍검 교전 충돌 이펙트 */}
          {activeInnerMarch && (
            <>
              <svg
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                className="pointer-events-none absolute inset-0 z-10 h-full w-full"
              >
                <line
                  x1={activeInnerMarch.fromX}
                  y1={activeInnerMarch.fromY}
                  x2={activeInnerMarch.toX}
                  y2={activeInnerMarch.toY}
                  stroke={activeInnerMarch.kind === "BATTLE" ? "#FACC15" : "#34D399"}
                  strokeWidth="0.45"
                  strokeDasharray="1.4 0.9"
                  strokeOpacity="0.9"
                />
              </svg>
              <div
                style={{
                  left: `${activeInnerMarch.fromX + (activeInnerMarch.toX - activeInnerMarch.fromX) * marchProgress}%`,
                  top: `${activeInnerMarch.fromY + (activeInnerMarch.toY - activeInnerMarch.fromY) * marchProgress}%`,
                }}
                className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#FEF08A] bg-[#1D1508]/95 px-2.5 py-1 text-[11px] font-black text-[#FEF08A] shadow-[0_0_20px_rgba(250,204,21,0.85)]"
              >
                <span className="flex items-center gap-1 whitespace-nowrap">
                  <span>{activeInnerMarch.kind === "BATTLE" ? "🐎⚔️" : "🌾"}</span>
                  <span>{activeInnerMarch.squadName}</span>
                </span>
              </div>
            </>
          )}
          {innerClashFx && (
            <div
              style={{ left: `${innerClashFx.x}%`, top: `${Math.max(12, innerClashFx.y - 7)}%` }}
              className={`pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-1/2 rounded-md border px-3 py-1.5 text-center shadow-[0_0_28px_rgba(0,0,0,0.9)] backdrop-blur-md ${
                innerClashFx.outcome === "DEFEAT"
                  ? "border-rose-400/85 bg-rose-950/92 text-rose-100"
                  : "border-[#FACC15] bg-[#1B160B]/95 text-[#FEF08A]"
              }`}
            >
              <div className="text-xs font-black whitespace-nowrap">{innerClashFx.title}</div>
              {innerClashFx.subtitle && (
                <div className="text-[10px] font-bold text-white/90 whitespace-nowrap">{innerClashFx.subtitle}</div>
              )}
            </div>
          )}

          {/* 하단 플로팅 전각 전용 기능·증축 / 내성 토지 수비군 정찰·행군 출정 독 (파노라마 시야 보존) */}
          <div className="absolute inset-x-3 bottom-3 z-20 mx-auto max-w-5xl rounded-[6px] border border-[#D4AF37]/60 bg-[#101620]/92 px-4 py-3 shadow-[0_14px_40px_rgba(0,0,0,0.85)] backdrop-blur-md">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              {selectedPanoramaPlot ? (
                (() => {
                  const plotLv = normalizedInnerLevels[selectedPanoramaPlot.id] ?? 0;
                  const isPlotMax = plotLv >= MAX_INNER_LAND_LEVEL;
                  const nextLv = Math.min(MAX_INNER_LAND_LEVEL, plotLv + 1);
                  const nextStage = getInnerLandGarrisonSpec(selectedPanoramaPlot, nextLv);
                  const curProd = getInnerLandHourlyProduction(plotLv);
                  const nextProd = getInnerLandHourlyProduction(nextLv);
                  const tuntianRemaining = Math.max(0, MAX_DAILY_INNER_LAND_TUNTIAN - tuntianUsed);
                  const otherResources = (["FOOD", "WOOD", "STONE", "IRON"] as const).filter(
                    (r) => r !== selectedPanoramaPlot.resourceType
                  );
                  const counterMult = quickIdleSquad
                    ? getTroopCounterMultiplier(quickIdleSquad.troopType, nextStage.troopType)
                    : 1.0;
                  const counterBadge =
                    counterMult > 1.05
                      ? { label: "상성 유리 ▲", cls: "border-emerald-400/60 bg-emerald-950/75 text-emerald-200" }
                      : counterMult < 0.95
                        ? { label: "상성 불리 ▼", cls: "border-rose-400/60 bg-rose-950/75 text-rose-200" }
                        : { label: "상성 호각", cls: "border-slate-500/60 bg-slate-900/75 text-slate-200" };
                  const isMarchingThis = activeInnerMarch !== null;
                  return (
                    <div className="flex flex-1 flex-wrap items-center justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-base">{selectedPanoramaPlot.icon}</span>
                          <span className="text-sm font-black text-[#FFF7E2]">{selectedPanoramaPlot.name}</span>
                          <span className="rounded border border-emerald-400/55 bg-emerald-950/70 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-200">
                            {plotLv > 0 ? `Lv.${plotLv}/${MAX_INNER_LAND_LEVEL}` : "미개간 황무지"}
                          </span>
                          {plotLv > 0 && (
                            <span className="font-mono text-[11px] font-bold text-amber-200">
                              +{curProd.toLocaleString()}/h
                            </span>
                          )}
                          {!isPlotMax && (
                            <button
                              type="button"
                              aria-label="내성 토지 수비군 정보 보기"
                              onClick={() => {
                                soundEngine.playClick();
                                setShowInnerGarrisonInfo((v) => !v);
                              }}
                              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-black transition ${
                                showInnerGarrisonInfo
                                  ? "border-amber-300 bg-amber-500/25 text-amber-100"
                                  : "border-amber-400/60 bg-amber-950/60 text-amber-200 hover:bg-amber-900/80"
                              }`}
                            >
                              <Info className="h-3.5 w-3.5" />
                              <span>{showInnerGarrisonInfo ? "수비군 숨기기" : "수비군 정보"}</span>
                            </button>
                          )}
                        </div>
                        <p className="text-[11.5px] text-[#D8E2ED]">
                          {isPlotMax
                            ? "최고 레벨 달성 · 둔전 및 자원 변환으로 맞춤 자원 생산 가능"
                            : `다음 Lv.${nextLv} 개간 보상: +${nextProd.toLocaleString()}/h · 무장 EXP +${nextStage.winExp} (수비군 편제는 ⓘ 클릭 확인)`}
                        </p>
                        {!isPlotMax && showInnerGarrisonInfo && (
                          <div className="space-y-1 rounded border border-amber-400/50 bg-[#121923]/95 px-2.5 py-2 text-[11px]">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`rounded border px-1.5 py-0.5 text-[10px] font-black ${
                                  nextStage.difficulty === "EASY"
                                    ? "border-emerald-400/70 bg-emerald-950/75 text-emerald-200"
                                    : nextStage.difficulty === "HARD"
                                      ? "border-rose-400/70 bg-rose-950/75 text-rose-200"
                                      : "border-amber-400/70 bg-amber-950/75 text-amber-200"
                                }`}
                              >
                                난이도: {nextStage.difficultyLabel} ({Math.round(nextStage.powerModifier * 100)}%)
                              </span>
                              <span className={`rounded border px-1.5 py-0.5 text-[10px] font-black ${counterBadge.cls}`}>
                                {counterBadge.label}
                              </span>
                            </div>
                            <div className="font-bold text-[#FFF3D1]">
                              {nextStage.defenderName} · {TROOP_LABELS[nextStage.troopType]} {nextStage.troops.toLocaleString()}명
                            </div>
                            <div className="text-[10.5px] font-semibold text-emerald-300">
                              약점 병종: {TROOP_LABELS[nextStage.counterTroop]} 유리 (+20%) · {nextStage.tacticalTip}
                            </div>
                          </div>
                        )}
                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                          {squads.length > 0 && (
                            <div className="flex items-center gap-1">
                              {squads.slice(0, 3).map((sq) => {
                                const isActiveSq = quickIdleSquad?.id === sq.id;
                                const sqMult = getTroopCounterMultiplier(sq.troopType, nextStage.troopType);
                                const sqTag = sqMult > 1.05 ? "▲" : sqMult < 0.95 ? "▼" : "";
                                return (
                                  <button
                                    key={sq.id}
                                    type="button"
                                    onClick={() => setSelectedSquadId(sq.id)}
                                    className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${
                                      isActiveSq
                                        ? "border-[#FACC15] bg-[#2D2410] text-[#FEF08A]"
                                        : "border-[#4A5B6E]/70 bg-[#17202C] text-[#B8C4D0] hover:text-white"
                                    }`}
                                  >
                                    {sq.slotIndex}부대({TROOP_LABELS[sq.troopType]} {sq.troopsCount})
                                    {sqTag && (
                                      <span className={sqTag === "▲" ? "ml-0.5 text-emerald-300" : "ml-0.5 text-rose-300"}>
                                        {sqTag}
                                      </span>
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                          <label className="inline-flex cursor-pointer items-center gap-1 text-[10.5px] font-bold text-[#B8C4D0] hover:text-white">
                            <input
                              type="checkbox"
                              checked={skipMarchAnim}
                              onChange={(e) => setSkipMarchAnim(e.target.checked)}
                              className="h-3 w-3 accent-[#FACC15]"
                            />
                            ⚡ 모션 생략
                          </label>
                          {plotLv > 0 && onConvertInnerLand && (
                            <div className="flex flex-wrap items-center gap-1">
                              <span className="inline-flex items-center gap-1 text-[10.5px] font-bold text-[#DFC186]">
                                <RefreshCw className="h-3 w-3" />
                                변환(금화 {INNER_LAND_CONVERT_GOLD_COST}):
                              </span>
                              {otherResources.map((resKey) => {
                                const meta = INNER_LAND_RESOURCE_META[resKey];
                                return (
                                  <button
                                    key={resKey}
                                    type="button"
                                    disabled={isPending || isMarchingThis || player.resources.gold < INNER_LAND_CONVERT_GOLD_COST}
                                    onClick={() => onConvertInnerLand(selectedPanoramaPlot.id, resKey)}
                                    className="rounded border border-sky-400/45 bg-sky-950/65 px-2 py-0.5 text-[10.5px] font-bold text-sky-100 hover:bg-sky-900/80 disabled:opacity-40"
                                  >
                                    {meta.icon}{meta.label}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {!isPlotMax && onBattleInnerLand && (
                          <button
                            type="button"
                            disabled={isPending || isMarchingThis || !quickIdleSquad}
                            onClick={() => {
                              if (quickIdleSquad) executeInnerPlotAction(selectedPanoramaPlot, quickIdleSquad, "BATTLE");
                            }}
                            className="tactics-btn-gold inline-flex items-center gap-1 rounded-[3px] px-3 py-2 text-xs font-black disabled:opacity-40"
                          >
                            <Swords className="h-3.5 w-3.5" />
                            {isMarchingThis ? "출정 중..." : `Lv.${nextLv} 개간 출정`}
                          </button>
                        )}
                        {plotLv > 0 && onExecuteInnerLandTuntian && (
                          <button
                            type="button"
                            disabled={isPending || isMarchingThis || !quickIdleSquad || tuntianRemaining <= 0}
                            onClick={() => {
                              if (quickIdleSquad) executeInnerPlotAction(selectedPanoramaPlot, quickIdleSquad, "TUNTIAN");
                            }}
                            className="rounded-[3px] border border-emerald-400/60 bg-emerald-950/75 px-3 py-2 text-xs font-black text-emerald-100 hover:bg-emerald-900/80 disabled:opacity-40"
                          >
                            둔전 ({tuntianRemaining}/{MAX_DAILY_INNER_LAND_TUNTIAN})
                          </button>
                        )}
                        {innerClashFx?.hasReport && onOpenBattleReports && (
                          <button
                            type="button"
                            onClick={() => {
                              soundEngine.playClick();
                              onOpenBattleReports();
                            }}
                            className="rounded-[3px] border border-amber-400/70 bg-amber-950/80 px-2.5 py-2 text-xs font-black text-amber-200 hover:bg-amber-900/80"
                          >
                            ▶ v3 리플레이
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playClick();
                            setFocusInnerPlotId(selectedPanoramaPlot.id);
                            setTab("INNER_LAND");
                          }}
                          className="rounded-[3px] border border-[#DFC186]/55 bg-[#1B2432] px-3 py-2 text-xs font-bold text-[#FEF08A] hover:bg-[#253143]"
                        >
                          전체 관리
                        </button>
                      </div>
                    </div>
                  );
                })()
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
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 font-mono text-[11px]">
                        {upgradeResourceAssessment.entries.map((entry) => (
                          <span
                            key={entry.key}
                            className={entry.isSufficient ? "text-[#D8E2ED]" : "font-bold text-rose-300"}
                            title={`${entry.label} 보유 ${entry.owned.toLocaleString()} / 필요 ${entry.required.toLocaleString()}`}
                          >
                            {entry.icon}{entry.required.toLocaleString()}
                            {!entry.isSufficient && (
                              <span className="ml-0.5 text-[10px] text-rose-400">(-{entry.deficit.toLocaleString()})</span>
                            )}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {/* Sprint 34: 내성 원클릭 정무 위임 (政务委任) */}
                    <button
                      type="button"
                      disabled={isPending || !affairsPlan.canExecute}
                      onClick={handleExecuteAffairsDelegation}
                      title={affairsPlan.reason}
                      className="rounded border border-cyan-300/85 bg-cyan-950/90 px-3 py-2 text-[12px] font-black text-cyan-50 shadow transition hover:bg-cyan-900/95 disabled:opacity-40"
                    >
                      📜 {affairsPlan.buttonLabel}
                    </button>
                    {selectedKey === "hall" && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playClick();
                            setTab("OFFICERS");
                          }}
                          className="rounded border border-emerald-400/70 bg-emerald-950/80 px-3 py-2 text-[12px] font-black text-emerald-50 hover:bg-emerald-900/90"
                        >
                          관직·징세
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playClick();
                            setTab("POLICY");
                          }}
                          className="rounded border border-sky-400/70 bg-sky-950/80 px-3 py-2 text-[12px] font-black text-sky-50 hover:bg-sky-900/90"
                        >
                          정책 수립
                        </button>
                      </>
                    )}
                    {selectedKey === "barracks" && onOpenSquadBarracks && (
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playClick();
                          onOpenSquadBarracks();
                        }}
                        className="rounded border border-emerald-400/55 bg-emerald-950/70 px-3 py-2 text-[11px] font-black text-emerald-100 hover:bg-emerald-900/80"
                      >
                        부대 편성·징병
                      </button>
                    )}
                    {selectedKey === "academy" && (
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playClick();
                          setTab("ACADEMY");
                        }}
                        className="rounded border border-sky-400/55 bg-sky-950/70 px-3 py-2 text-[11px] font-black text-sky-100 hover:bg-sky-900/80"
                      >
                        태학 연구
                      </button>
                    )}
                    {selectedKey === "market" && (
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playClick();
                          setTab("MARKET");
                        }}
                        className="rounded border border-emerald-400/55 bg-emerald-950/70 px-3 py-2 text-[11px] font-black text-emerald-100 hover:bg-emerald-900/80"
                      >
                        자원 교역 ({Math.round(marketRatio * 100)}%)
                      </button>
                    )}
                    {selectedKey === "warehouse" && (
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playClick();
                          setTab("FORGE");
                        }}
                        className="rounded border border-amber-400/55 bg-amber-950/70 px-3 py-2 text-[11px] font-black text-amber-100 hover:bg-amber-900/80"
                      >
                        대장간·장비
                      </button>
                    )}
                    {selectedKey === "wall" && onOpenRelocation && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playClick();
                            onOpenRelocation("RELOCATE");
                          }}
                          className="rounded border border-emerald-400/55 bg-emerald-950/70 px-3 py-2 text-[11px] font-black text-emerald-100 hover:bg-emerald-900/80"
                        >
                          주성 이전
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playClick();
                            onOpenRelocation("RESURGENCE");
                          }}
                          className="rounded border border-amber-400/55 bg-amber-950/70 px-3 py-2 text-[11px] font-black text-amber-100 hover:bg-amber-900/80"
                        >
                          재기
                        </button>
                      </>
                    )}
                    {!isMax &&
                      !activeCastleUpgrade &&
                      !canAffordSelectedBuilding &&
                      upgradeResourceAssessment.primaryDeficit &&
                      upgradeResourceAssessment.bestSurplus && (
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playClick();
                            setSellType(upgradeResourceAssessment.bestSurplus!.marketCode);
                            setBuyType(upgradeResourceAssessment.primaryDeficit!.marketCode);
                            setSellAmount(upgradeResourceAssessment.suggestedMarketSellAmount);
                            setTab("MARKET");
                          }}
                          className="rounded-[3px] border border-sky-400/75 bg-sky-950/85 px-2.5 py-2 text-[11px] font-black text-sky-100 transition hover:bg-sky-900/90"
                          title={`${upgradeResourceAssessment.bestSurplus.label} → ${upgradeResourceAssessment.primaryDeficit.label} 시장 교환으로 부족 자원 즉시 보충`}
                        >
                          ⚖️ 시장 보충
                        </button>
                      )}
                    <button
                      type="button"
                      disabled={isPending || isMax || Boolean(activeCastleUpgrade) || !canAffordSelectedBuilding}
                      onClick={() => {
                        soundEngine.playBuildingGrandComplete();
                        if (onStartCastleSixUpgrade) {
                          onStartCastleSixUpgrade(selectedKey);
                        } else {
                          onUpgradeBuilding(spec.dbBuildingKey);
                        }
                      }}
                      className={`tactics-btn-gold rounded-[3px] px-4 py-2 text-xs font-black disabled:opacity-40 ${canAffordSelectedBuilding ? "ring-1 ring-[#FEF08A]" : ""}`}
                    >
                      {isMax
                        ? "MAX"
                        : activeCastleUpgrade
                          ? "증축 중"
                          : isPending
                            ? "진행 중..."
                            : !canAffordSelectedBuilding
                              ? "자원 부족"
                              : "증축"}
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
                  {onRefillAllSquads && squads.some((s) => s.status === "IDLE" && s.troopsCount < s.maxTroops) && (
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => {
                        soundEngine.playClick();
                        onRefillAllSquads();
                      }}
                      title="대기 중인 모든 부대를 예비병·치료·즉시징병으로 한 번에 만충"
                      className="rounded border border-amber-300/80 bg-amber-950/80 px-2.5 py-1 text-[11px] font-black text-amber-100 hover:bg-amber-900/90 disabled:opacity-45"
                    >
                      ⚡ 전 부대 만충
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
          <div className="mx-auto max-w-5xl space-y-3 rounded-[6px] border border-[#D4AF37]/55 bg-[#121822]/92 p-4 shadow-2xl backdrop-blur-md">

          {tab === "INNER_LAND" && onBattleInnerLand && onExecuteInnerLandTuntian && (
            <CastleInnerLandPanel
              innerLandLevels={normalizedInnerLevels}
              innerLandTypes={normalizedInnerTypes}
              playerGold={player.resources.gold}
              tuntianUsed={tuntianUsed}
              squads={squads}
              activeMarches={activeMarches}
              generals={generals}
              initialSelectedPlotId={focusInnerPlotId}
              onBattleInnerLand={onBattleInnerLand}
              onExecuteTuntian={onExecuteInnerLandTuntian}
              onConvertInnerLand={onConvertInnerLand}
            />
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
            <BlacksmithForgePanel player={player} equipments={equipments} isPending={isPending} onForgeOrEnhance={onForgeOrEnhance} />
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
