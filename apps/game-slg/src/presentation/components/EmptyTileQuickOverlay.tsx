"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  Eye,
  Hammer,
  Info,
  Share2,
  Shield,
  SlidersHorizontal,
  Swords,
  Wheat,
  X,
} from "lucide-react";
import type {
  BookmarkKind,
  HexTileEntity,
  MapBookmark,
  PlayerEntity,
  PlayerGeneralEntity,
  SquadEntity,
} from "@/domain/entities/game-models";
import {
  estimateArrivalSupply,
  evaluateLowTroopsPenalty,
  evaluateOfficialSupplyPenalty,
} from "@/domain/services/cheongyeol-rules";
import { calculateMarchMorale } from "@/domain/services/morale-and-wounded";
import {
  formatMarchSecondsLabel,
  predictMarchRoutePlans,
  resolveEffectiveDefenderPower,
  resolveTileGarrisonWaveCount,
} from "@/domain/services/player-loop-config";
import {
  evaluateNewbieProtection,
  evaluateTileStaminaAndXp,
} from "@/domain/services/pioneering-rules";
import { buildAutoPaveRouteSummary } from "@/domain/services/cheongyeol-qol-depth";
import { estimateBattleOdds } from "@/domain/services/synergy-and-formation";
import {
  getTileProsperityBonus,
  resolveAnyTileGarrisonProfile,
} from "@/domain/services/tile-defender-tiers";
import { getHealWoundedFoodCost } from "@/domain/services/morale-and-wounded";
import { TROOP_LABELS, TROOP_SPEED_FACTOR, type TroopType } from "@/domain/value-objects/troop-type";
import {
  evaluateSupplyLineEffect,
  rankSquadsForTarget,
} from "@/domain/services/supply-and-counter-policy";
import { resolveGeneralPortraitUrl } from "../assets/portrait-resolver";
import { soundEngine } from "../assets/sound-engine";
import { CombatGlossaryDrawer } from "./CombatGlossaryDrawer";
import { TileBookmarkButton } from "./TileScoutAndBookmarkBar";

const TERRAIN_LABEL: Record<string, string> = {
  PLAIN: "중원 평야",
  FARM: "비옥한 농장",
  FOREST: "벌목림",
  IRON: "철광맥",
  MINE: "철광맥",
  QUARRY: "채석장",
  MOUNTAIN: "험준한 산맥",
  RIVER: "대하(강)",
  PASS: "전략 관문",
  CITY: "성채",
};

interface EmptyTileQuickOverlayProps {
  readonly tile: HexTileEntity;
  readonly regionName: string;
  readonly myPlayer: PlayerEntity | null;
  readonly mySquads: ReadonlyArray<SquadEntity>;
  readonly myGenerals?: ReadonlyArray<PlayerGeneralEntity>;
  readonly isPending: boolean;
  readonly autoRoadStepCount?: number;
  readonly plotCooldownLabel?: string | null;
  readonly hybridSupplyDistance?: number | null;
  readonly autoRefillOnDispatch?: boolean;
  readonly infiniteStamina?: boolean;
  readonly onToggleAutoRefillOnDispatch?: () => void;
  readonly onQuickRefillSquad?: (squadId: string) => void;
  readonly onQuickChangeSquadTroop?: (squadId: string, troopType: TroopType) => void;
  readonly onOccupyTile: (squadId: string, q: number, r: number) => void;
  readonly onMarchTile: (squadId: string, q: number, r: number) => void;
  readonly onStartAutoPave?: (squadId: string, q: number, r: number) => void;
  readonly onStartPlot: (q: number, r: number) => void;
  readonly onScoutTile?: (q: number, r: number) => void;
  readonly onOpenFullDetail: () => void;
  readonly onToggleBookmark?: (
    current: ReadonlyArray<MapBookmark>,
    target: { q: number; r: number; label: string; kind: BookmarkKind }
  ) => void;
  readonly onCopyCoord: (label: string) => void;
  readonly onClose: () => void;
}

/**
 * 《삼국지: 천하결전》 공터(빈 토지) 클릭 시 3단 퀵 오버레이
 * - 중앙 상단: [공터] (또는 자원지 Lv.N) 마름모 배너
 * - 좌측: 수비군 병력 · 시간당 산출량 · 보급권 사기 · 상성 추천 · 점령 전 예상 손실/승패 예측 카드 + ⓘ 상세 보기
 * - 우측: [⚔ 점령] (적색) · [🐴 행군] (네이비) · [🔨 부지] (브라운) 세로 3단 버튼 스택
 * - 하단: 좌표 표시 + 3개 원형 퀵 버튼 (즐겨찾기 · 정찰 · 공유)
 */
export function EmptyTileQuickOverlay({
  tile,
  regionName,
  myPlayer,
  mySquads,
  myGenerals = [],
  isPending,
  autoRoadStepCount = 0,
  plotCooldownLabel = null,
  hybridSupplyDistance = null,
  autoRefillOnDispatch = true,
  infiniteStamina = false,
  onToggleAutoRefillOnDispatch,
  onQuickRefillSquad,
  onQuickChangeSquadTroop,
  onOccupyTile,
  onMarchTile,
  onStartAutoPave,
  onStartPlot,
  onScoutTile,
  onOpenFullDetail,
  onToggleBookmark,
  onCopyCoord,
  onClose,
}: EmptyTileQuickOverlayProps) {
  const dispatchableSquads = useMemo(
    () =>
      mySquads.filter(
        (s) => (s.status === "IDLE" || s.status === "GARRISONED") && s.commanderPgId && s.troopsCount >= 100
      ),
    [mySquads]
  );
  const generalById = useMemo(
    () => new Map(myGenerals.map((pg) => [pg.id, pg])),
    [myGenerals]
  );
  const garrisonProfile = useMemo(
    () =>
      resolveAnyTileGarrisonProfile({
        q: tile.q,
        r: tile.r,
        resourceLevel: tile.resourceLevel,
      }),
    [tile.q, tile.r, tile.resourceLevel]
  );
  const defenderBrief = {
    unitName: garrisonProfile.defenderLineup,
    troopType: garrisonProfile.troopType,
    weakAgainst: garrisonProfile.counterTroop,
    difficulty: garrisonProfile.difficulty,
    difficultyLabel: garrisonProfile.difficultyLabel,
    powerModifier: garrisonProfile.powerModifier,
    tacticalTip: garrisonProfile.tacticalTip,
    recommendedDeck: garrisonProfile.recommendedDeck,
    recommendedLevel: garrisonProfile.recommendedLevel,
  };
  const prosperityBonus = getTileProsperityBonus(tile.resourceLevel);
  const rankedSquads = useMemo(
    () => rankSquadsForTarget(dispatchableSquads, defenderBrief.troopType),
    [dispatchableSquads, defenderBrief.troopType]
  );
  const recommendedSquadId = rankedSquads[0]?.squad.id ?? "";
  const [pioneerTableOpen, setPioneerTableOpen] = useState(false);
  const [selectedSquadId, setSelectedSquadId] = useState<string>(recommendedSquadId);
  const activeRank =
    rankedSquads.find((r) => r.squad.id === selectedSquadId) ?? rankedSquads[0] ?? null;
  const activeSquad = activeRank?.squad ?? null;
  const [copied, setCopied] = useState(false);
  const [confirmForceOccupy, setConfirmForceOccupy] = useState(false);
  const [showGarrisonInfo, setShowGarrisonInfo] = useState(false);

  // 타일이 바뀌면 상성 최우선 추천 부대로 자동 전환 및 수비군 상세 정보 다시 숨김
  useEffect(() => {
    setSelectedSquadId(recommendedSquadId);
    setShowGarrisonInfo(false);
  }, [tile.q, tile.r, recommendedSquadId]);

  useEffect(() => {
    setConfirmForceOccupy(false);
  }, [tile.q, tile.r, activeSquad?.id]);

  const supplyEffect = useMemo(
    () => evaluateSupplyLineEffect(hybridSupplyDistance),
    [hybridSupplyDistance]
  );
  const baseGarrisonTroops = resolveEffectiveDefenderPower(tile, null);
  const garrisonTroops = Math.round(baseGarrisonTroops * garrisonProfile.powerModifier);
  const garrisonSquads = resolveTileGarrisonWaveCount(tile, null);
  const staminaEval = useMemo(
    () => (activeSquad ? evaluateTileStaminaAndXp(activeSquad.troopsCount, garrisonTroops) : null),
    [activeSquad, garrisonTroops]
  );
  const autoPaveSummary = useMemo(() => {
    if (!activeSquad) return null;
    const rawDist = Math.abs(tile.q - activeSquad.currentQ) + Math.abs(tile.r - activeSquad.currentR);
    const effectiveSteps = Math.round(
      autoRoadStepCount > 0
        ? autoRoadStepCount + 1
        : hybridSupplyDistance !== null && hybridSupplyDistance > 0
          ? hybridSupplyDistance
          : rawDist
    );
    if (effectiveSteps < 2) return null;
    return buildAutoPaveRouteSummary({
      fromQ: tile.q - effectiveSteps,
      fromR: tile.r,
      targetQ: tile.q,
      targetR: tile.r,
      squadPower: activeSquad.troopsCount,
      targetDefenderPower: garrisonTroops,
    });
  }, [activeSquad, autoRoadStepCount, hybridSupplyDistance, tile.q, tile.r, garrisonTroops]);
  const newbieProtection = useMemo(() => evaluateNewbieProtection(2), []);

  const combatPrediction = useMemo(() => {
    if (!activeSquad) return null;
    const generalIds = [
      activeSquad.commanderPgId,
      activeSquad.vice1PgId,
      activeSquad.vice2PgId,
    ].filter((id): id is string => Boolean(id));
    const squadGenerals = myGenerals.filter((g) => generalIds.includes(g.id));
    const dist = Math.max(
      1,
      Math.abs(tile.q - activeSquad.currentQ) + Math.abs(tile.r - activeSquad.currentR)
    );
    const morale = calculateMarchMorale(dist, false);
    const canAutoRefillNow = Boolean(
      autoRefillOnDispatch &&
        myPlayer &&
        activeSquad.status === "IDLE" &&
        activeSquad.maxTroops > activeSquad.troopsCount
    );
    let projectedAdded = 0;
    if (canAutoRefillNow && myPlayer) {
      let rem = activeSquad.maxTroops - activeSquad.troopsCount;
      const fromRes = Math.min(rem, Math.max(0, myPlayer.reserveTroops));
      rem -= fromRes;
      projectedAdded += fromRes;
      let foodLeft = myPlayer.resources.food;
      if (rem > 0 && (myPlayer.woundedTroops ?? 0) > 0) {
        const maxW = Math.min(rem, myPlayer.woundedTroops);
        let lo = 0;
        let hi = maxW;
        while (lo < hi) {
          const mid = Math.ceil((lo + hi) / 2);
          if (getHealWoundedFoodCost(mid) <= foodLeft) lo = mid;
          else hi = mid - 1;
        }
        if (lo > 0) {
          foodLeft -= getHealWoundedFoodCost(lo);
          rem -= lo;
          projectedAdded += lo;
        }
      }
      if (rem > 0) {
        const maxRec = Math.max(
          0,
          Math.min(
            rem,
            Math.floor(foodLeft / 2),
            Math.floor(myPlayer.resources.wood / 1.2),
            Math.floor(myPlayer.resources.iron / 1.2)
          )
        );
        projectedAdded += maxRec;
      }
    }
    const effectiveSquad =
      projectedAdded > 0
        ? { ...activeSquad, troopsCount: activeSquad.troopsCount + projectedAdded }
        : activeSquad;
    // 실제 전투(guest-local-engine.ts)와 동일한 난이도 반영 수비군(garrisonTroops) 기준으로 승률·손실 계산
    const odds = estimateBattleOdds({
      squad: effectiveSquad,
      squadGenerals,
      targetTile: { ...tile, garrisonPower: garrisonTroops },
      targetCity: null,
      morale,
    });
    const arrivalSupply = estimateArrivalSupply({
      distanceFromSupplyOrigin: hybridSupplyDistance ?? dist,
    });
    const officialSupply = evaluateOfficialSupplyPenalty(arrivalSupply);
    const lowTroop = evaluateLowTroopsPenalty(
      effectiveSquad.troopsCount,
      Math.max(effectiveSquad.troopsCount, effectiveSquad.maxTroops || 3000)
    );
    const supplyAdjustedAttack = Math.round(
      odds.effectiveAttackPower *
        supplyEffect.powerMultiplier *
        officialSupply.damageMultiplier *
        lowTroop.damageMultiplier
    );
    const effectiveDefTotal = odds.effectiveDefenderPower * garrisonSquads;
    const plans = predictMarchRoutePlans({
      distanceTiles: dist,
      attackerTroops: effectiveSquad.troopsCount,
      effectiveAttackPower: supplyAdjustedAttack,
      defenderPower: effectiveDefTotal,
      onRoad: Boolean(tile.isRoad),
      troopSpeedFactor: TROOP_SPEED_FACTOR[effectiveSquad.troopType] ?? 1.0,
    });
    const ratio = supplyAdjustedAttack / Math.max(1, effectiveDefTotal);
    const recommendedTroops = Math.ceil(effectiveDefTotal * 1.15);
    const isWipeoutRisk = ratio < 0.85;
    const verdict =
      ratio >= 1.45
        ? { label: "압승 예상", tone: "emerald" as const }
        : ratio >= 1.05
          ? { label: "우세", tone: "amber" as const }
          : ratio >= 0.85
            ? { label: "접전 · 손실 주의", tone: "orange" as const }
            : { label: "전멸 위험!", tone: "rose" as const };
    return {
      effectivePower: supplyAdjustedAttack,
      defenderPower: effectiveDefTotal,
      ratio,
      verdict,
      isWipeoutRisk,
      recommendedTroops,
      projectedAdded,
      projectedTroops: effectiveSquad.troopsCount,
      distanceTiles: dist,
      marchSeconds: plans.direct.marchSeconds,
      lossMin: plans.direct.expectedLossMin,
      lossMax: plans.direct.expectedLossMax,
      lossPctLabel: plans.direct.expectedLossPctLabel,
      officialSupply,
      lowTroop,
    };
  }, [activeSquad, autoRefillOnDispatch, myGenerals, myPlayer, tile, garrisonSquads, supplyEffect.powerMultiplier, hybridSupplyDistance]);

  const titleLabel =
    tile.terrain === "PLAIN" && tile.resourceLevel <= 3
      ? "공터"
      : `${TERRAIN_LABEL[tile.terrain] ?? "공터"} Lv.${tile.resourceLevel}`;
  const yieldLabel =
    tile.resourceType === "FOOD" || tile.terrain === "FARM"
      ? "식량"
      : tile.resourceType === "WOOD" || tile.terrain === "FOREST"
        ? "목재"
        : tile.resourceType === "IRON" || tile.terrain === "IRON"
          ? "철광"
          : tile.resourceType === "STONE" || tile.terrain === "QUARRY"
            ? "석재"
            : "개척 산출";
  const lv = Math.max(1, tile.resourceLevel || 1);
  const hourlyYield =
    tile.resourceType === "FOOD" || tile.resourceType === "WOOD" || tile.terrain === "FARM" || tile.terrain === "FOREST"
      ? lv * 60
      : tile.resourceType === "IRON" || tile.resourceType === "STONE" || tile.terrain === "IRON" || tile.terrain === "QUARRY"
        ? lv * 50
        : 20;
  const canBuildPlot = tile.terrain !== "MOUNTAIN" && tile.terrain !== "RIVER" && !plotCooldownLabel;
  const activeSquadMembers = activeSquad
    ? [activeSquad.commanderPgId, activeSquad.vice1PgId, activeSquad.vice2PgId]
        .map((id) => (id ? generalById.get(id) : null))
        .filter((g): g is PlayerGeneralEntity => Boolean(g))
    : [];
  const activeMinStamina =
    activeSquadMembers.length > 0
      ? Math.min(...activeSquadMembers.map((g) => Math.max(0, Math.min(100, g.stamina ?? 100))))
      : 100;
  const isLowStaminaForOccupy = Boolean(
    !infiniteStamina &&
      activeSquad &&
      staminaEval &&
      staminaEval.staminaCost > 0 &&
      activeMinStamina < staminaEval.staminaCost
  );

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[74px] z-[30] flex flex-col items-center px-3 pb-1 md:pr-44">
      <div className="pointer-events-auto relative flex w-full max-w-2xl flex-col items-center gap-2.5">
        {/* 상단 중앙: [공터] 마름모 장식 배너 */}
        <div className="flex items-center gap-2 rounded-[3px] border border-[#BDA06E]/70 bg-gradient-to-r from-[#1A222D]/95 via-[#253040]/98 to-[#1A222D]/95 px-8 py-1.5 shadow-[0_8px_24px_rgba(0,0,0,0.75)]">
          <span className="text-sm font-black tracking-wide text-[#F5E6C4]">{titleLabel}</span>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="ml-1 rounded p-0.5 text-[#C4A874] hover:bg-white/10 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* 중단: 좌측 수비군·산출 카드 + 우측 3단 세로 명령 스택 (점령 / 행군 / 부지) */}
        <div className="grid w-full grid-cols-1 items-start gap-2.5 sm:grid-cols-12">
          {/* 좌측 콤팩트 정보 카드 */}
          <div className="slg-frame space-y-2 rounded-[3px] border border-[#BDA06E]/55 bg-[#19202B]/92 p-3 text-xs backdrop-blur-md sm:col-span-6">
            <div className="flex items-center justify-between text-[12px]">
              <span className="flex items-center gap-1.5 text-[#C7D1DC]">
                <Shield className="h-3.5 w-3.5 text-slate-300" />
                수비군 병력
              </span>
              <span className="flex items-center gap-1.5 font-mono font-bold text-[#FFF3D1]">
                {garrisonTroops.toLocaleString()}×{garrisonSquads}
                {garrisonSquads >= 2 && (
                  <span className="rounded bg-rose-900/70 px-1 text-[9.5px] text-rose-200">
                    2부대 연전
                  </span>
                )}
                <button
                  type="button"
                  aria-label="수비군 정보 보기"
                  onClick={() => {
                    soundEngine.playClick();
                    setShowGarrisonInfo((v) => !v);
                  }}
                  title="ⓘ 클릭 시 토지 수비군 편제·난이도·약점 병종 확인"
                  className={`inline-flex items-center gap-0.5 rounded-full border px-1.5 py-0.5 text-[10.5px] font-black transition ${
                    showGarrisonInfo
                      ? "border-amber-300 bg-amber-500/25 text-amber-100"
                      : "border-amber-400/60 bg-amber-950/60 text-amber-200 hover:bg-amber-900/80"
                  }`}
                >
                  <Info className="h-3.5 w-3.5" />
                  <span>{showGarrisonInfo ? "숨기기" : "정보"}</span>
                </button>
                {onScoutTile && (
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setShowGarrisonInfo(true);
                      onScoutTile(tile.q, tile.r);
                    }}
                    className="inline-flex items-center gap-0.5 rounded border border-sky-400/70 bg-sky-950/80 px-1.5 py-0.5 text-[10.5px] font-bold text-sky-100 transition hover:bg-sky-900/90"
                  >
                    <Eye className="h-3 w-3" />
                    <span>정찰</span>
                  </button>
                )}
              </span>
            </div>

            {/* Sprint 40: 평소에는 숨김 → ⓘ 버튼(또는 정찰) 클릭 시에만 수비군 난이도·편제·약점 공개 */}
            {showGarrisonInfo && (
              <div className="space-y-1.5 rounded-[2px] border border-amber-400/55 bg-[#121822]/96 px-2.5 py-2 text-[11.5px]">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`rounded border px-1.5 py-0.5 text-[10.5px] font-black ${
                      defenderBrief.difficulty === "EASY"
                        ? "border-emerald-400/70 bg-emerald-950/75 text-emerald-200"
                        : defenderBrief.difficulty === "HARD"
                          ? "border-rose-400/70 bg-rose-950/75 text-rose-200"
                          : "border-amber-400/70 bg-amber-950/75 text-amber-200"
                    }`}
                  >
                    난이도: {defenderBrief.difficultyLabel} ({Math.round(defenderBrief.powerModifier * 100)}%)
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setPioneerTableOpen(true);
                      }}
                      className="rounded border border-amber-400/55 bg-amber-950/75 px-1.5 py-0.5 text-[10px] font-black text-amber-200 transition hover:bg-amber-900/80"
                    >
                      📊 개척표
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        onOpenFullDetail();
                      }}
                      className="text-[10.5px] font-bold text-amber-300 underline hover:text-amber-100"
                    >
                      전체 상세 ↗
                    </button>
                  </div>
                </div>
                <div className="font-bold text-[#FFF3D1]">
                  수비 편제: {defenderBrief.unitName} ({TROOP_LABELS[defenderBrief.troopType]})
                </div>
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px]">
                  <span className="font-semibold text-emerald-300">
                    약점 병종: {TROOP_LABELS[defenderBrief.weakAgainst]} (+20%)
                  </span>
                  <span className="font-semibold text-amber-200">
                    번영도 +{prosperityBonus}
                  </span>
                </div>
                <div className="text-[10.5px] text-sky-200">
                  추천 개척: <strong className="text-sky-100">{defenderBrief.recommendedDeck}</strong> · {defenderBrief.recommendedLevel}
                </div>
                <p className="text-[10.5px] leading-snug text-[#B8C7D9]">{defenderBrief.tacticalTip}</p>
              </div>
            )}

            {autoPaveSummary && (
              <div className="flex items-center justify-between gap-2 rounded-[2px] border border-cyan-400/40 bg-cyan-950/50 px-2 py-1 text-[10.5px] font-bold text-cyan-200">
                <span className="min-w-0 flex-1">🛤️ {autoPaveSummary.badgeLabel}</span>
                {onStartAutoPave && activeSquad && (
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => {
                      soundEngine.playClick();
                      onStartAutoPave(activeSquad.id, tile.q, tile.r);
                    }}
                    className="shrink-0 rounded border border-cyan-300/75 bg-cyan-800/80 px-2 py-0.5 text-[10px] font-black text-white transition hover:bg-cyan-700 disabled:opacity-50"
                  >
                    자동 길뚫기 실행
                  </button>
                )}
              </div>
            )}

            <div className="flex items-center justify-between text-[12px]">
              <span className="flex items-center gap-1.5 text-[#C7D1DC]">
                <Wheat className="h-3.5 w-3.5 text-amber-300" />
                {yieldLabel}
              </span>
              <span className="font-mono font-bold text-[#FFF3D1]">
                {yieldLabel === "개척 산출"
                  ? "식량 +20 · 목재 +20/h"
                  : `+${hourlyYield.toLocaleString()}/h`}
              </span>
            </div>

            {hybridSupplyDistance !== null && (
              <div
                className={`flex items-center justify-between rounded-[2px] border px-2 py-1 text-[10.5px] font-bold ${
                  supplyEffect.status === "IN_SUPPLY"
                    ? "border-sky-400/55 bg-sky-950/60 text-sky-200"
                    : supplyEffect.status === "OVEREXTENDED"
                      ? "border-rose-400/55 bg-rose-950/60 text-rose-200"
                      : "border-slate-500/40 bg-slate-900/60 text-slate-300"
                }`}
                title={supplyEffect.tip}
              >
                <span>
                  {supplyEffect.status === "IN_SUPPLY"
                    ? "🛡️ 주성 보급권 내"
                    : supplyEffect.status === "OVEREXTENDED"
                      ? "⚠️ 장거리 원정 피로"
                      : "🧭 보급 거리"}
                </span>
                <span className="font-mono">{supplyEffect.badgeLabel}</span>
              </div>
            )}

            {staminaEval && (
              <div
                title={staminaEval.detailTip}
                className={`flex items-center justify-between rounded-[2px] border px-2 py-1 text-[10.5px] font-bold ${
                  staminaEval.staminaCost === 0
                    ? "border-emerald-400/60 bg-emerald-950/60 text-emerald-200"
                    : staminaEval.tier === "EVEN"
                      ? "border-amber-400/55 bg-amber-950/55 text-amber-200"
                      : "border-slate-500/45 bg-slate-900/65 text-slate-200"
                }`}
              >
                <span>⚡ {staminaEval.badgeLabel}</span>
                {newbieProtection.isActive && (
                  <span className="rounded bg-sky-900/75 px-1 text-[9.5px] text-sky-200">
                    초보자 보호
                  </span>
                )}
              </div>
            )}

            {autoRoadStepCount > 0 && (
              <div className="rounded-[2px] border border-amber-400/55 bg-amber-950/60 px-2 py-1 text-[10.5px] font-bold text-amber-200">
                🛣️ 자동 도로 연결 · {autoRoadStepCount}칸 경유 순차 점령 (저레벨 토지 자동 도로화)
              </div>
            )}

            {rankedSquads.length > 0 && (
              <div className="space-y-1.5 border-t border-white/10 pt-2">
                <div className="flex items-center justify-between text-[10px] text-[#C7D1DC]">
                  <span>
                    수비 병종:{" "}
                    {showGarrisonInfo ? (
                      <strong className="text-[#FFF3D1]">{TROOP_LABELS[defenderBrief.troopType]}</strong>
                    ) : (
                      <span className="text-slate-400">미공개 (ⓘ 정보·정찰 확인)</span>
                    )}
                  </span>
                  {showGarrisonInfo && activeRank && (
                    <span
                      className={`rounded px-1.5 py-0.5 font-bold ${
                        activeRank.counter.status === "ADVANTAGE"
                          ? "bg-emerald-900/75 text-emerald-200"
                          : activeRank.counter.status === "DISADVANTAGE"
                            ? "bg-rose-900/75 text-rose-200"
                            : "bg-slate-800/80 text-slate-300"
                      }`}
                    >
                      {activeRank.counter.label}
                    </span>
                  )}
                </div>
                {/* 《삼국지: 천하결전》식 주장 초상화 부대 선택 카드 바 */}
                <div className="flex gap-1.5 overflow-x-auto pb-0.5">
                  {rankedSquads.map((entry) => {
                    const isSelected = entry.squad.id === activeSquad?.id;
                    const cmd = entry.squad.commanderPgId
                      ? generalById.get(entry.squad.commanderPgId) ?? null
                      : null;
                    const portraitSrc = cmd ? resolveGeneralPortraitUrl(cmd.general) : null;
                    const stamina = cmd ? Math.max(0, Math.min(100, cmd.stamina ?? 100)) : 100;
                    return (
                      <button
                        key={entry.squad.id}
                        type="button"
                        onClick={() => {
                          soundEngine.playClick();
                          setSelectedSquadId(entry.squad.id);
                        }}
                        className={`relative flex shrink-0 items-center gap-2 rounded-[2px] border px-2 py-1.5 text-left transition ${
                          isSelected
                            ? "border-[#F0D395] bg-gradient-to-b from-[#3A2E1B] to-[#1D1810] text-[#FFF7E2] ring-1 ring-[#F0D395]/50 shadow-[0_0_12px_rgba(240,211,149,0.24)]"
                            : "border-[#46566A]/70 bg-[#10161F]/92 text-slate-300 hover:border-[#BDA06E]/70"
                        }`}
                      >
                        <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-[2px] border border-[#BDA06E]/60 bg-[#0B1017]">
                          {portraitSrc ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={portraitSrc}
                              alt={cmd?.general.name ?? entry.squad.name}
                              className="h-full w-full object-cover object-top"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-[10px] font-black text-[#DFC186]">
                              {entry.squad.name.slice(0, 2)}
                            </div>
                          )}
                          {cmd && (
                            <span className="absolute bottom-0 inset-x-0 bg-black/75 text-center font-mono text-[8.5px] font-bold text-[#F0D395]">
                              Lv.{cmd.level}
                            </span>
                          )}
                        </div>
                        <div className="min-w-[84px]">
                          <div className="flex items-center gap-1">
                            <span className="truncate text-[10.5px] font-black">{entry.squad.name}</span>
                            {entry.isRecommended && (
                              <span className="rounded bg-emerald-500/25 px-1 text-[8.5px] font-black text-emerald-300">
                                ★추천
                              </span>
                            )}
                          </div>
                          <div className="font-mono text-[9.5px] text-[#DFC186]">
                            {TROOP_LABELS[entry.squad.troopType]} {entry.squad.troopsCount.toLocaleString()}
                          </div>
                          <div
                            className="mt-0.5 flex items-center gap-1"
                            title={infiniteStamina ? "DEV 무한 체력 활성" : "본성·막사 대기 시 분당 +30 자동 회복"}
                          >
                            <div className="h-1 w-12 overflow-hidden rounded-full bg-[#0A0F16]">
                              <div
                                className={`h-full ${infiniteStamina ? "bg-sky-400" : stamina >= 40 ? "bg-emerald-400" : "bg-rose-400"}`}
                                style={{ width: `${infiniteStamina ? 100 : stamina}%` }}
                              />
                            </div>
                            <span
                              className={`font-mono text-[8.5px] ${
                                infiniteStamina ? "text-sky-300" : stamina >= 40 ? "text-emerald-300/90" : "text-rose-300"
                              }`}
                            >
                              {infiniteStamina ? "체∞" : `체${stamina}${stamina < 100 && entry.squad.status !== "MARCHING" ? "↑" : ""}`}
                            </span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* P3.5: 점령 전 예상 손실 · 승패 예측 · 전멸 위험 경고 */}
            {combatPrediction && (
              <div
                data-testid="empty-tile-combat-prediction"
                className={`rounded-[3px] border px-2.5 py-2 text-[11px] ${
                  combatPrediction.verdict.tone === "emerald"
                    ? "border-emerald-400/55 bg-emerald-950/55 text-emerald-100"
                    : combatPrediction.verdict.tone === "amber"
                      ? "border-amber-400/55 bg-amber-950/55 text-amber-100"
                      : combatPrediction.verdict.tone === "orange"
                        ? "border-orange-400/60 bg-orange-950/60 text-orange-100"
                        : "border-rose-400/80 bg-rose-950/75 text-rose-100"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1 font-black">
                    {combatPrediction.isWipeoutRisk && (
                      <AlertTriangle className="h-3.5 w-3.5 text-rose-300" />
                    )}
                    전투 예측: {combatPrediction.verdict.label}
                  </span>
                  <span className="font-mono text-[10.5px] font-bold opacity-90">
                    내 전력 {combatPrediction.effectivePower.toLocaleString()} vs 수비{" "}
                    {combatPrediction.defenderPower.toLocaleString()}
                  </span>
                </div>
                <div className="mt-1 flex items-center justify-between text-[10.5px]">
                  <span className="opacity-85">예상 병력 손실</span>
                  <span className="font-mono font-bold">
                    약 {combatPrediction.lossMin.toLocaleString()}~
                    {combatPrediction.lossMax.toLocaleString()}명 ({combatPrediction.lossPctLabel})
                  </span>
                </div>
                {activeSquad && activeSquad.maxTroops > 0 && (
                  <div className="mt-1.5 space-y-1 border-t border-white/15 pt-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-1 text-[9.5px]">
                      {onToggleAutoRefillOnDispatch ? (
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playClick();
                            onToggleAutoRefillOnDispatch();
                          }}
                          className={`inline-flex items-center gap-1 rounded-[2px] border px-1.5 py-0.5 font-black transition ${
                            autoRefillOnDispatch
                              ? "border-emerald-400/80 bg-emerald-950/75 text-emerald-200"
                              : "border-slate-500/60 bg-slate-900/70 text-slate-300"
                          }`}
                        >
                          <span>{autoRefillOnDispatch ? "⚡ 출진 시 자동 만충 ON" : "출진 시 자동 만충 OFF"}</span>
                        </button>
                      ) : (
                        <span className="font-bold text-slate-300">
                          병력 {activeSquad.troopsCount.toLocaleString()}/{activeSquad.maxTroops.toLocaleString()}
                        </span>
                      )}
                      {activeSquad.troopsCount < activeSquad.maxTroops && onQuickRefillSquad && activeSquad.status === "IDLE" && (
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => {
                            soundEngine.playClick();
                            onQuickRefillSquad(activeSquad.id);
                          }}
                          className="rounded-[2px] border border-amber-300/80 bg-amber-950/80 px-2 py-0.5 font-black text-amber-100 hover:bg-amber-900/90 disabled:opacity-45"
                        >
                          ⚡ 원클릭 만충 (+{(activeSquad.maxTroops - activeSquad.troopsCount).toLocaleString()})
                        </button>
                      )}
                    </div>
                    {(activeSquad.troopsCount < activeSquad.maxTroops ||
                      (onQuickChangeSquadTroop &&
                        activeSquad.status === "IDLE" &&
                        garrisonProfile.counterTroop &&
                        activeSquad.troopType !== garrisonProfile.counterTroop)) && (
                      <div className="flex items-center justify-between rounded-[2px] border border-white/15 bg-black/25 px-1.5 py-0.5 text-[9.5px] font-bold">
                        <span className="text-amber-200">
                          {activeSquad.troopsCount < activeSquad.maxTroops ? (
                            <>
                              현재 {activeSquad.troopsCount.toLocaleString()}/{activeSquad.maxTroops.toLocaleString()}명
                              {combatPrediction.projectedAdded > 0 && autoRefillOnDispatch
                                ? ` → 자동 보충 후 ${combatPrediction.projectedTroops.toLocaleString()}명 기준 예측`
                                : ""}
                            </>
                          ) : (
                            <>상성 유리 병종: {TROOP_LABELS[garrisonProfile.counterTroop]}</>
                          )}
                        </span>
                        {onQuickChangeSquadTroop &&
                          activeSquad.status === "IDLE" &&
                          garrisonProfile.counterTroop &&
                          activeSquad.troopType !== garrisonProfile.counterTroop && (
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() => {
                                soundEngine.playClick();
                                onQuickChangeSquadTroop(activeSquad.id, garrisonProfile.counterTroop);
                              }}
                              className="ml-1 shrink-0 rounded-[2px] border border-sky-400/75 bg-sky-950/75 px-1.5 py-0.5 text-[9px] font-black text-sky-200 hover:bg-sky-900/85"
                            >
                              🔄 {TROOP_LABELS[garrisonProfile.counterTroop]} 전환
                            </button>
                          )}
                      </div>
                    )}
                  </div>
                )}
                {(combatPrediction.officialSupply.penaltyPct < 0 || combatPrediction.lowTroop.isPenalized) && (
                  <div className="mt-1 flex flex-wrap gap-1 border-t border-white/15 pt-1 text-[9.5px] font-bold">
                    {combatPrediction.officialSupply.penaltyPct < 0 && (
                      <span className="rounded bg-amber-950/85 px-1.5 py-0.5 text-amber-200">
                        {combatPrediction.officialSupply.badgeLabel}
                      </span>
                    )}
                    {combatPrediction.lowTroop.isPenalized && (
                      <span className="rounded bg-rose-950/85 px-1.5 py-0.5 text-rose-200">
                        {combatPrediction.lowTroop.badgeLabel}
                      </span>
                    )}
                  </div>
                )}
                {combatPrediction.isWipeoutRisk && (
                  <p className="mt-1 border-t border-rose-400/35 pt-1 text-[10px] font-bold text-rose-200">
                    ⚠️ 병력 부족 — 첫 출진 시 전멸할 수 있습니다! 권장 병력{" "}
                    {combatPrediction.recommendedTroops.toLocaleString()}명 이상 (징병·장수 배치 후 출진 권장)
                  </p>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onOpenFullDetail();
              }}
              className="flex w-full items-center justify-center gap-1.5 rounded-[2px] border border-white/15 bg-white/5 py-1 text-[10.5px] font-bold text-[#D9C7A3] hover:bg-white/10 hover:text-white"
            >
              <SlidersHorizontal className="h-3 w-3" />
              정찰 · 예약 공성 · 상세 출진 열기
            </button>
          </div>

          {/* 우측 3단 세로 명령 스택: 점령(적색) / 행군(네이비) / 부지(브라운) */}
          <div className="flex flex-col gap-1.5 sm:col-span-6">
            <button
              type="button"
              disabled={isPending || !myPlayer || isLowStaminaForOccupy}
              onClick={() => {
                if (activeSquad && combatPrediction?.isWipeoutRisk && !confirmForceOccupy) {
                  soundEngine.playClick();
                  setConfirmForceOccupy(true);
                  return;
                }
                soundEngine.playMarchCavalry();
                setConfirmForceOccupy(false);
                if (activeSquad) {
                  onOccupyTile(activeSquad.id, tile.q, tile.r);
                } else {
                  onOpenFullDetail();
                }
              }}
              className={`flex items-center justify-between gap-2 rounded-[3px] border px-4 py-2.5 text-sm font-black shadow-[0_6px_18px_rgba(0,0,0,0.6)] hover:brightness-110 disabled:opacity-45 ${
                combatPrediction?.isWipeoutRisk
                  ? confirmForceOccupy
                    ? "border-rose-300 bg-gradient-to-r from-[#8C1D18] via-[#B42318] to-[#8C1D18] text-white"
                    : "border-rose-400/80 bg-gradient-to-r from-[#4C181B] via-[#662024] to-[#4C181B] text-rose-100"
                  : "border-rose-400/70 bg-gradient-to-r from-[#5B211E] via-[#732A26] to-[#5B211E] text-[#FFF1DC]"
              }`}
            >
              <span className="flex items-center gap-2.5">
                {combatPrediction?.isWipeoutRisk || isLowStaminaForOccupy ? (
                  <AlertTriangle className="h-4 w-4 text-rose-200" />
                ) : (
                  <Swords className="h-4 w-4 text-rose-200" />
                )}
                <span>
                  {isLowStaminaForOccupy && staminaEval
                    ? `체력 부족 (${activeMinStamina}/${staminaEval.staminaCost})`
                    : combatPrediction?.isWipeoutRisk
                      ? confirmForceOccupy
                        ? "전멸 위험 확인 · 강행 출진"
                        : "강행 점령 (전멸 위험)"
                      : autoRoadStepCount > 0
                        ? "자동 도로 점령"
                        : "점령"}
                </span>
              </span>
              <span className="flex items-center gap-1">
                {autoRoadStepCount > 0 && (
                  <span className="rounded bg-black/40 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-200">
                    {autoRoadStepCount + 1}단계
                  </span>
                )}
                {combatPrediction && (
                  <span className="rounded bg-black/35 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-100/90">
                    {combatPrediction.distanceTiles}칸 · ⏱{formatMarchSecondsLabel(combatPrediction.marchSeconds)}
                  </span>
                )}
              </span>
            </button>

            <button
              type="button"
              disabled={isPending || !myPlayer}
              onClick={() => {
                soundEngine.playMarchCavalry();
                if (activeSquad) {
                  onMarchTile(activeSquad.id, tile.q, tile.r);
                } else {
                  onOpenFullDetail();
                }
              }}
              className="flex items-center justify-between gap-2 rounded-[3px] border border-[#6E8096]/65 bg-gradient-to-r from-[#1C2532]/95 via-[#253142]/95 to-[#1B2330]/95 px-4 py-2.5 text-sm font-black text-[#F5EBD4] shadow hover:border-[#D4AF37]/80 hover:brightness-110 disabled:opacity-45"
            >
              <span className="flex items-center gap-3">
                <Shield className="h-4 w-4 text-[#DFC186]" />
                <span>행군</span>
              </span>
              {combatPrediction && (
                <span className="rounded bg-black/35 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-200/90">
                  {combatPrediction.distanceTiles}칸 · ⏱{formatMarchSecondsLabel(combatPrediction.marchSeconds)}
                </span>
              )}
            </button>

            <button
              type="button"
              disabled={!myPlayer || !canBuildPlot}
              onClick={() => {
                soundEngine.playClick();
                onStartPlot(tile.q, tile.r);
              }}
              className="flex items-center justify-between rounded-[3px] border border-[#B08956]/75 bg-gradient-to-r from-[#4B3926] via-[#5E472F] to-[#4B3926] px-4 py-2.5 text-sm font-black text-[#FFF1D2] shadow hover:border-[#E5C27D] hover:brightness-110 disabled:opacity-45"
            >
              <span className="flex items-center gap-3">
                <Hammer className="h-4 w-4 text-[#F3D28B]" />
                <span>부지</span>
              </span>
              <span className="text-[10px] font-bold text-amber-200/85">
                {plotCooldownLabel ? `쿨타임 ${plotCooldownLabel}` : "주성 이전 · 30분"}
              </span>
            </button>
          </div>
        </div>

        {/* 하단 좌표 바 + 3개 원형 퀵 버튼 */}
        <div className="flex flex-col items-center gap-1.5">
          <div className="rounded-full border border-white/15 bg-black/70 px-3 py-0.5 text-[11px] font-semibold text-[#E8DEC5]">
            {regionName} <span className="font-mono text-emerald-300">({tile.q}, {tile.r})</span>
          </div>
          <div className="flex items-center gap-2.5">
            {myPlayer && onToggleBookmark && (
              <TileBookmarkButton
                bookmarks={myPlayer.bookmarks ?? []}
                q={tile.q}
                r={tile.r}
                defaultLabel={`${titleLabel} (${tile.q}, ${tile.r})`}
                defaultKind="RESOURCE"
                isPending={isPending}
                onToggleBookmark={onToggleBookmark}
              />
            )}
            {onScoutTile && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  onScoutTile(tile.q, tile.r);
                  onOpenFullDetail();
                }}
                title="수비군 정찰"
                className="flex h-8 w-8 items-center justify-center rounded-full border border-[#BDA06E]/60 bg-[#1B222C]/92 text-[#F3E2BA] shadow hover:border-amber-300 hover:bg-[#273140]"
              >
                <Eye className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onCopyCoord(`${regionName} ${titleLabel} (${tile.q}, ${tile.r})`);
                setCopied(true);
                window.setTimeout(() => setCopied(false), 1400);
              }}
              title="좌표 공유"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-[#BDA06E]/60 bg-[#1B222C]/92 text-[#F3E2BA] shadow hover:border-amber-300 hover:bg-[#273140]"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Share2 className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      </div>
      <CombatGlossaryDrawer
        open={pioneerTableOpen}
        defaultTab="PIONEER"
        onClose={() => setPioneerTableOpen(false)}
      />
    </div>
  );
}
