"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowRightLeft, Film, Info, Shield, Sparkles, Sprout, Swords, Trophy } from "lucide-react";
import type {
  InnerLandBattleResult,
  InnerLandConvertResult,
  InnerLandTuntianResult,
} from "@/application/castle-inner-land-engine";
import type {
  MarchEntity,
  PlayerGeneralEntity,
  SquadEntity,
} from "@/domain/entities/game-models";
import {
  canConvertInnerLandToResource,
  CASTLE_INNER_LAND_PLOTS,
  computeInnerLandTotalHourlyRates,
  countInnerLandByResourceType,
  DEFAULT_INNER_LAND_TYPES,
  evaluateInnerLandDispatchReadiness,
  getInnerLandGarrisonSpec,
  getInnerLandHourlyProduction,
  getInnerLandPlotSpec,
  getInnerLandTuntianReward,
  INNER_LAND_CONVERT_GOLD_COST,
  INNER_LAND_RESOURCE_META,
  MAX_DAILY_INNER_LAND_TUNTIAN,
  MAX_INNER_LAND_LEVEL,
  MAX_INNER_LAND_SAME_RESOURCE_PLOTS,
  normalizeInnerLandLevels,
  normalizeInnerLandTypes,
  pickNextRecommendedInnerLandPlot,
  type CastleInnerLandLevels,
  type CastleInnerLandTypes,
  type InnerLandPlotId,
  type InnerLandResourceType,
} from "@/domain/services/castle-inner-land-policy";
import type { CombatV3Result } from "@/domain/services/combat-v2-engine";
import { rankSquadsForTarget } from "@/domain/services/supply-and-counter-policy";
import {
  getTroopCounterMultiplier,
  TROOP_LABELS,
  type TroopType,
} from "@/domain/value-objects/troop-type";
import { soundEngine } from "../assets/sound-engine";
import { BattleReplayTheaterModal } from "./battle-lab/replay/BattleReplayTheaterModal";

interface CastleInnerLandPanelProps {
  readonly innerLandLevels: CastleInnerLandLevels;
  readonly innerLandTypes?: CastleInnerLandTypes;
  readonly playerGold?: number;
  readonly tuntianUsed: number;
  readonly squads: ReadonlyArray<SquadEntity>;
  readonly activeMarches: ReadonlyArray<MarchEntity>;
  readonly generals: ReadonlyArray<PlayerGeneralEntity>;
  readonly initialSelectedPlotId?: InnerLandPlotId | null;
  readonly onBattleInnerLand: (
    plotId: InnerLandPlotId,
    squadId: string
  ) => InnerLandBattleResult;
  readonly onExecuteTuntian: (
    plotId: InnerLandPlotId,
    squadId: string
  ) => InnerLandTuntianResult;
  readonly onConvertInnerLand?: (
    plotId: InnerLandPlotId,
    targetResourceType: InnerLandResourceType
  ) => InnerLandConvertResult;
}

function getCounterBadge(attacker: TroopType, defender: TroopType): {
  readonly label: string;
  readonly cls: string;
} {
  const mult = getTroopCounterMultiplier(attacker, defender);
  if (mult > 1.05) {
    return {
      label: "상성 유리",
      cls: "border-emerald-400/60 bg-emerald-950/75 text-emerald-200",
    };
  }
  if (mult < 0.95) {
    return {
      label: "상성 불리",
      cls: "border-rose-400/60 bg-rose-950/75 text-rose-200",
    };
  }
  return {
    label: "호각",
    cls: "border-slate-500/50 bg-slate-900/75 text-slate-300",
  };
}

export function CastleInnerLandPanel({
  innerLandLevels,
  innerLandTypes = DEFAULT_INNER_LAND_TYPES,
  playerGold = 0,
  tuntianUsed,
  squads,
  activeMarches,
  generals,
  initialSelectedPlotId = null,
  onBattleInnerLand,
  onExecuteTuntian,
  onConvertInnerLand,
}: CastleInnerLandPanelProps) {
  const levels = useMemo(() => normalizeInnerLandLevels(innerLandLevels), [innerLandLevels]);
  const types = useMemo(() => normalizeInnerLandTypes(innerLandTypes), [innerLandTypes]);
  const [selectedPlotId, setSelectedPlotId] = useState<InnerLandPlotId>(
    initialSelectedPlotId ?? "food_1"
  );
  const [manualSquadId, setManualSquadId] = useState<string | null>(null);
  const [showGarrisonInfo, setShowGarrisonInfo] = useState<boolean>(false);
  const [lastBattle, setLastBattle] = useState<InnerLandBattleResult | null>(null);
  const [lastTuntian, setLastTuntian] = useState<InnerLandTuntianResult | null>(null);
  const [replayOpen, setReplayOpen] = useState(false);

  useEffect(() => {
    if (initialSelectedPlotId) {
      setSelectedPlotId(initialSelectedPlotId);
      setManualSquadId(null);
      setShowGarrisonInfo(false);
    }
  }, [initialSelectedPlotId]);

  const generalById = useMemo(
    () => new Map(generals.map((g) => [g.id, g])),
    [generals]
  );

  const marchingSquadIds = useMemo(
    () =>
      new Set(
        activeMarches.filter((m) => m.status === "MARCHING").map((m) => m.squadId)
      ),
    [activeMarches]
  );

  const selectedPlot = getInnerLandPlotSpec(selectedPlotId, types);
  const curLv = levels[selectedPlot.id] ?? 0;
  const isMaxLv = curLv >= MAX_INNER_LAND_LEVEL;
  const nextGarrison = !isMaxLv
    ? getInnerLandGarrisonSpec(selectedPlot, curLv + 1)
    : null;
  const readySquads = useMemo(
    () => squads.filter((s) => !marchingSquadIds.has(s.id) && s.troopsCount > 0),
    [squads, marchingSquadIds]
  );
  const recommendedSquadId = useMemo(() => {
    if (readySquads.length === 0) return null;
    return rankSquadsForTarget(readySquads, nextGarrison?.troopType)[0]?.squad.id ?? readySquads[0]?.id ?? null;
  }, [readySquads, nextGarrison?.troopType]);

  const activeSquad =
    (manualSquadId ? squads.find((s) => s.id === manualSquadId) : null) ??
    (recommendedSquadId ? squads.find((s) => s.id === recommendedSquadId) : null) ??
    squads[0] ??
    null;
  const activeSquadMembers = useMemo(
    () =>
      activeSquad
        ? [activeSquad.commanderPgId, activeSquad.vice1PgId, activeSquad.vice2PgId]
            .map((id) => (id ? generalById.get(id) : null))
            .filter((g): g is PlayerGeneralEntity => Boolean(g))
        : [],
    [activeSquad, generalById]
  );
  const activeMinStamina =
    activeSquadMembers.length > 0 ? Math.min(...activeSquadMembers.map((m) => m.stamina)) : 0;
  const tuntianReward = curLv > 0 ? getInnerLandTuntianReward(curLv) : null;
  const remainingTuntian = Math.max(0, MAX_DAILY_INNER_LAND_TUNTIAN - tuntianUsed);
  const dispatchReadiness = useMemo(
    () =>
      evaluateInnerLandDispatchReadiness({
        hasSquad: Boolean(activeSquad),
        isMarching: activeSquad ? marchingSquadIds.has(activeSquad.id) : false,
        squadTroops: activeSquad?.troopsCount ?? 0,
        minGeneralStamina: activeMinStamina,
        currentPlotLevel: curLv,
        remainingTuntian,
        nextGarrison,
        counterMultiplier:
          activeSquad && nextGarrison
            ? getTroopCounterMultiplier(activeSquad.troopType, nextGarrison.troopType)
            : 1,
      }),
    [activeSquad, marchingSquadIds, activeMinStamina, curLv, remainingTuntian, nextGarrison]
  );
  const nextRecommendedPlot = useMemo(
    () => pickNextRecommendedInnerLandPlot(levels, types),
    [levels, types]
  );

  const totalRates = useMemo(() => computeInnerLandTotalHourlyRates(levels, types), [levels, types]);
  const reclaimedCount = useMemo(
    () => Object.values(levels).filter((v) => v > 0).length,
    [levels]
  );

  const handleBattleClick = () => {
    if (!activeSquad || !dispatchReadiness.canBattle) return;
    soundEngine.playClick();
    const res = onBattleInnerLand(selectedPlot.id, activeSquad.id);
    if (res.ok) {
      setLastBattle(res);
      setLastTuntian(null);
    }
  };

  const handleTuntianClick = () => {
    if (!activeSquad || !dispatchReadiness.canTuntian) return;
    soundEngine.playClick();
    const res = onExecuteTuntian(selectedPlot.id, activeSquad.id);
    if (res.ok) {
      setLastTuntian(res);
    }
  };

  const replayPayload = lastBattle?.battleReport?.telemetry?.v3Replay ?? null;

  return (
    <div className="space-y-3">
      {/* 상단 내성 토지 요약 바 */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[4px] border border-[#D4AF37]/45 bg-[#151D29]/95 px-3.5 py-2.5">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded bg-emerald-950/90 px-2 py-0.5 text-[11px] font-black text-emerald-200 border border-emerald-400/50">
              <Sprout className="h-3.5 w-3.5" />
              천하결전식 내성 개간지
            </span>
            <span className="font-mono text-xs font-bold text-[#FEF08A]">
              개간 {reclaimedCount}/{CASTLE_INNER_LAND_PLOTS.length} 필지
            </span>
            <span className="rounded border border-sky-400/45 bg-sky-950/70 px-2 py-0.5 text-[10.5px] font-bold text-sky-200">
              즉시 출진 · 약탈 보호 · 실전 전투
            </span>
          </div>
          <p className="font-mono text-[11px] text-[#C8D4E2]">
            성내 산출 합계: 🌾+{totalRates.food.toLocaleString()}/h · 🪵+
            {totalRates.wood.toLocaleString()}/h · 🪨+{totalRates.stone.toLocaleString()}/h · ⛏+
            {totalRates.iron.toLocaleString()}/h
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {nextRecommendedPlot && nextRecommendedPlot.plot.id !== selectedPlot.id && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setSelectedPlotId(nextRecommendedPlot.plot.id);
                setManualSquadId(null);
                setShowGarrisonInfo(false);
              }}
              className="rounded border border-[#FACC15]/75 bg-[#2A2210]/90 px-2.5 py-1.5 text-[11px] font-black text-[#FEF08A] transition hover:bg-[#3A2F15]"
            >
              🎯 다음 추천: {nextRecommendedPlot.plot.shortName} (Lv.{nextRecommendedPlot.nextLevel})
            </button>
          )}
          <div className="rounded border border-amber-400/50 bg-amber-950/60 px-2.5 py-1 text-right">
            <p className="text-[10px] font-bold text-amber-200/80">오늘의 둔전</p>
            <p className="font-mono text-xs font-black text-amber-100">
              {remainingTuntian} / {MAX_DAILY_INNER_LAND_TUNTIAN}회
            </p>
          </div>
        </div>
      </div>

      {/* 8필지 내성 토지 그리드 */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {CASTLE_INNER_LAND_PLOTS.map((basePlot) => {
          const plot = getInnerLandPlotSpec(basePlot.id, types);
          const lv = levels[plot.id] ?? 0;
          const isSelected = plot.id === selectedPlot.id;
          const curProd = getInnerLandHourlyProduction(lv);
          const preview =
            lv < MAX_INNER_LAND_LEVEL ? getInnerLandGarrisonSpec(plot, lv + 1) : null;
          return (
            <button
              key={plot.id}
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setSelectedPlotId(plot.id);
                setManualSquadId(null);
                setShowGarrisonInfo(false);
              }}
              className={`flex flex-col items-start gap-1 rounded-[4px] border p-2.5 text-left transition ${
                isSelected
                  ? "border-[#FACC15] bg-[#221D12]/95 ring-1 ring-[#FACC15]/70"
                  : lv > 0
                    ? "border-emerald-500/45 bg-[#10201B]/90 hover:border-emerald-300/75"
                    : "border-[#4A5B6E]/55 bg-[#141B25]/90 hover:border-[#DFC186]/70"
              }`}
            >
              <div className="flex w-full items-center justify-between gap-1">
                <span className="flex items-center gap-1 text-xs font-black text-[#FFF7E2]">
                  <span>{plot.icon}</span>
                  <span>{plot.name}</span>
                </span>
                <span
                  className={`rounded px-1.5 py-px font-mono text-[10px] font-black ${
                    lv >= MAX_INNER_LAND_LEVEL
                      ? "bg-amber-400 text-slate-950"
                      : lv > 0
                        ? "bg-emerald-950 text-emerald-200 border border-emerald-400/50"
                        : "bg-slate-800 text-slate-300"
                  }`}
                >
                  {lv === 0 ? "미개간" : `Lv.${lv}`}
                </span>
              </div>
              <p className="font-mono text-[11px] font-bold text-emerald-300">
                {lv > 0
                  ? `${plot.resourceLabel} +${curProd.toLocaleString()}/h`
                  : `${plot.resourceLabel} 개간 대기`}
              </p>
              {preview ? (
                <p className="font-mono text-[10.5px] text-[#AEB9C6]">
                  다음 Lv.{preview.targetLevel} 개간 대기 · ⓘ 클릭 확인
                </p>
              ) : (
                <p className="font-mono text-[10px] text-amber-300">최고 등급 달성 (둔전 추천)</p>
              )}
            </button>
          );
        })}
      </div>

      {/* 선택 토지 상세 · 부대 선택 · 개간 출정 & 둔전 패널 */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
        {/* 좌측: 부대 선택 및 무장 레벨/EXP 확인 */}
        <div className="space-y-2 rounded-[4px] border border-[#4A5B6E]/55 bg-[#121923]/95 p-3 lg:col-span-6">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-black text-[#FEF08A]">1. 출전 부대 선택</h4>
            <span className="text-[10.5px] text-[#9FB0C3]">무장 EXP · 레벨업 실시간 반영</span>
          </div>
          <div className="space-y-1.5">
            {squads.map((sq) => {
              const isSelected = activeSquad?.id === sq.id;
              const isMarching = marchingSquadIds.has(sq.id);
              const members = [sq.commanderPgId, sq.vice1PgId, sq.vice2PgId]
                .map((id) => (id ? generalById.get(id) : null))
                .filter((g): g is PlayerGeneralEntity => Boolean(g));
              const badge =
                showGarrisonInfo && nextGarrison
                  ? getCounterBadge(sq.troopType, nextGarrison.troopType)
                  : null;
              return (
                <button
                  key={sq.id}
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setManualSquadId(sq.id);
                  }}
                  className={`w-full rounded-[4px] border p-2 text-left transition ${
                    isSelected
                      ? "border-[#FACC15] bg-[#1E2430]"
                      : "border-[#384656] bg-[#141B24] hover:border-[#8B9BB0]"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-black text-white">{sq.name}</span>
                      {sq.id === recommendedSquadId && (
                        <span className="rounded border border-[#FACC15]/75 bg-[#2D2410] px-1.5 py-px text-[10px] font-black text-[#FEF08A]">
                          ★ 추천
                        </span>
                      )}
                      <span className="rounded bg-slate-800 px-1.5 py-px text-[10px] font-bold text-slate-200">
                        {TROOP_LABELS[sq.troopType]}
                      </span>
                      {badge && (
                        <span className={`rounded border px-1.5 py-px text-[10px] font-bold ${badge.cls}`}>
                          {badge.label}
                        </span>
                      )}
                      {isMarching && (
                        <span className="rounded bg-amber-950 px-1.5 py-px text-[10px] font-bold text-amber-300">
                          외성 행군중
                        </span>
                      )}
                    </div>
                    <span className="font-mono text-[11px] font-bold text-emerald-200">
                      병력 {sq.troopsCount.toLocaleString()} · 체력 {members.length > 0 ? Math.min(...members.map((m) => m.stamina)) : 0}
                    </span>
                  </div>
                  {/* 소속 무장별 레벨 + EXP 바 */}
                  <div className="mt-1.5 grid grid-cols-1 gap-1 sm:grid-cols-3">
                    {members.map((m) => {
                      const req = Math.max(250, m.level * 250);
                      const pct = m.level >= 50 ? 100 : Math.min(100, Math.round((m.exp / req) * 100));
                      return (
                        <div
                          key={m.id}
                          className="rounded border border-slate-700/70 bg-slate-950/60 px-2 py-1"
                        >
                          <div className="flex items-center justify-between text-[10.5px]">
                            <span className="truncate font-bold text-[#F5ECD8]">{m.general.name}</span>
                            <span className="font-mono font-black text-[#FACC15]">Lv.{m.level}</span>
                          </div>
                          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-amber-300 transition-all"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <p className="mt-0.5 font-mono text-[9.5px] text-slate-400">
                            {m.level >= 50 ? "MAX" : `EXP ${m.exp}/${req}`}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* 우측: 정찰 미리보기 · 개간 출정 & 둔전 실행 */}
        <div className="flex flex-col justify-between gap-3 rounded-[4px] border border-[#D4AF37]/45 bg-[#121923]/95 p-3 lg:col-span-6">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <span className="text-base">{selectedPlot.icon}</span>
                <h4 className="text-sm font-black text-[#FFF7E2]">{selectedPlot.name}</h4>
                <span className="rounded border border-emerald-400/50 bg-emerald-950/70 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-200">
                  {curLv === 0 ? "미개간" : `Lv.${curLv}/${MAX_INNER_LAND_LEVEL}`}
                </span>
              </div>
              <span className="font-mono text-xs font-bold text-emerald-300">
                현재 +{getInnerLandHourlyProduction(curLv).toLocaleString()}/h
              </span>
            </div>

            {nextGarrison ? (
              <div className="space-y-2 rounded border border-[#4A5B6E]/55 bg-[#17202C] p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1 text-xs font-black text-amber-200">
                    <Shield className="h-3.5 w-3.5" />
                    다음 Lv.{nextGarrison.targetLevel} 수비군
                  </span>
                  <button
                    type="button"
                    aria-label="내성 토지 수비군 상세 정보 보기"
                    onClick={() => {
                      soundEngine.playClick();
                      setShowGarrisonInfo((v) => !v);
                    }}
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-black transition ${
                      showGarrisonInfo
                        ? "border-amber-300 bg-amber-500/25 text-amber-100"
                        : "border-amber-400/65 bg-amber-950/65 text-amber-200 hover:bg-amber-900/85"
                    }`}
                  >
                    <Info className="h-3.5 w-3.5" />
                    <span>{showGarrisonInfo ? "수비군 숨기기" : "ⓘ 수비군 정보"}</span>
                  </button>
                </div>
                {showGarrisonInfo ? (
                  <div className="space-y-1 rounded border border-amber-400/45 bg-[#121923]/95 px-2.5 py-2 text-[11px]">
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <span
                        className={`rounded border px-1.5 py-0.5 text-[10px] font-black ${
                          nextGarrison.difficulty === "EASY"
                            ? "border-emerald-400/70 bg-emerald-950/75 text-emerald-200"
                            : nextGarrison.difficulty === "HARD"
                              ? "border-rose-400/70 bg-rose-950/75 text-rose-200"
                              : "border-amber-400/70 bg-amber-950/75 text-amber-200"
                        }`}
                      >
                        난이도: {nextGarrison.difficultyLabel} ({Math.round(nextGarrison.powerModifier * 100)}%)
                      </span>
                      <span className="font-mono text-[11px] font-bold text-rose-200">
                        {TROOP_LABELS[nextGarrison.troopType]} {nextGarrison.troops.toLocaleString()}명
                      </span>
                    </div>
                    <div className="font-bold text-[#FFF3D1]">{nextGarrison.defenderName}</div>
                    <div className="text-[10.5px] font-semibold text-emerald-300">
                      약점 병종: {TROOP_LABELS[nextGarrison.counterTroop]} 유리 (+20%) · {nextGarrison.tacticalTip}
                    </div>
                    {dispatchReadiness.oddsLabel && (
                      <div
                        className={`inline-block rounded border px-1.5 py-0.5 text-[10px] font-black ${
                          dispatchReadiness.oddsTier === "FAVORABLE"
                            ? "border-emerald-400/70 bg-emerald-950/75 text-emerald-200"
                            : dispatchReadiness.oddsTier === "RISKY"
                              ? "border-rose-400/75 bg-rose-950/75 text-rose-200"
                              : "border-amber-400/70 bg-amber-950/75 text-amber-200"
                        }`}
                      >
                        예상 승산: {dispatchReadiness.oddsLabel}
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-[11px] text-[#B4C2D1]">
                    평소에는 수비군 편제와 난이도가 비공개입니다. 우측 <strong>ⓘ 수비군 정보</strong>를 눌러 난이도·병종·약점을 확인하세요.
                  </p>
                )}
                <div className="grid grid-cols-3 gap-1.5 pt-1 text-center font-mono text-[10.5px]">
                  <div className="rounded bg-slate-950/60 px-2 py-1">
                    <p className="text-[9.5px] text-slate-400">산출 증가</p>
                    <p className="font-bold text-emerald-300">
                      +{(nextGarrison.hourlyProduction - getInnerLandHourlyProduction(curLv)).toLocaleString()}/h
                    </p>
                  </div>
                  <div className="rounded bg-slate-950/60 px-2 py-1">
                    <p className="text-[9.5px] text-slate-400">개간 전리품</p>
                    <p className="font-bold text-amber-200">
                      {selectedPlot.resourceLabel} +{nextGarrison.instantLoot.toLocaleString()}
                    </p>
                  </div>
                  <div className="rounded bg-slate-950/60 px-2 py-1">
                    <p className="text-[9.5px] text-slate-400">무장 EXP</p>
                    <p className="font-bold text-sky-300">+{nextGarrison.winExp} EXP</p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded border border-amber-400/50 bg-amber-950/30 p-2.5 text-xs font-bold text-amber-200">
                최고 등급(Lv.{MAX_INNER_LAND_LEVEL}) 개간 완료! 둔전으로 대량 자원과 무장 경험치를 수급하세요.
              </div>
            )}

            {tuntianReward && (
              <div className="rounded border border-emerald-500/40 bg-emerald-950/25 px-2.5 py-2 text-[11px] text-emerald-200">
                <span className="font-black">둔전(屯田) 보상:</span> {selectedPlot.resourceLabel}{" "}
                <span className="font-mono font-black text-white">
                  +{tuntianReward.resourceAmount.toLocaleString()}
                </span>{" "}
                즉시 수급 + 선택 부대 무장 전원{" "}
                <span className="font-mono font-black text-sky-200">
                  +{tuntianReward.generalExp} EXP
                </span>
              </div>
            )}

            {curLv > 0 && onConvertInnerLand && (() => {
              const typeCounts = countInnerLandByResourceType(types);
              return (
                <div className="rounded border border-[#D4AF37]/40 bg-[#18202B] px-2.5 py-2 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="inline-flex items-center gap-1 text-[11px] font-black text-[#FEF08A]">
                      <ArrowRightLeft className="h-3.5 w-3.5" />
                      개간지 즉시 변환 (Lv.{curLv} 유지 · 금화 {INNER_LAND_CONVERT_GOLD_COST} · 동일 유형 최대 {MAX_INNER_LAND_SAME_RESOURCE_PLOTS}개)
                    </span>
                    <span className="font-mono text-[10px] text-slate-300">
                      🌾{typeCounts.FOOD}/{MAX_INNER_LAND_SAME_RESOURCE_PLOTS} · 🪵{typeCounts.WOOD}/{MAX_INNER_LAND_SAME_RESOURCE_PLOTS} · 🪨{typeCounts.STONE}/{MAX_INNER_LAND_SAME_RESOURCE_PLOTS} · ⛏{typeCounts.IRON}/{MAX_INNER_LAND_SAME_RESOURCE_PLOTS}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {(["FOOD", "WOOD", "STONE", "IRON"] as const)
                      .filter((r) => r !== selectedPlot.resourceType)
                      .map((r) => {
                        const meta = INNER_LAND_RESOURCE_META[r];
                        const check = canConvertInnerLandToResource({
                          types,
                          plotId: selectedPlot.id,
                          targetType: r,
                        });
                        const canAfford = playerGold >= INNER_LAND_CONVERT_GOLD_COST && check.ok;
                        return (
                          <button
                            key={r}
                            type="button"
                            disabled={!canAfford}
                            title={check.reason ?? `${meta.label}으로 즉시 변환`}
                            onClick={() => {
                              soundEngine.playClick();
                              onConvertInnerLand(selectedPlot.id, r);
                            }}
                            className="rounded border border-[#BDA06E]/55 bg-[#121924] px-2 py-1 text-[10.5px] font-bold text-[#F5ECD8] transition hover:border-[#FACC15] hover:bg-[#242016] disabled:opacity-40"
                          >
                            {meta.icon} {meta.label}으로 ({check.currentCount}/{check.maxCount})
                          </button>
                        );
                      })}
                  </div>
                </div>
              );
            })()}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!dispatchReadiness.canBattle}
              onClick={handleBattleClick}
              className="tactics-btn-gold inline-flex flex-1 items-center justify-center gap-1.5 rounded-[4px] px-4 py-2.5 text-xs font-black disabled:opacity-40"
            >
              <Swords className="h-4 w-4" />
              {dispatchReadiness.battleBlockReason ??
                `개간 출정 (Lv.${curLv + 1} 도전 · 체력 ${nextGarrison?.staminaCost ?? 15})`}
            </button>
            <button
              type="button"
              disabled={!dispatchReadiness.canTuntian}
              onClick={handleTuntianClick}
              title={dispatchReadiness.tuntianBlockReason ?? "선택 필지 둔전 실행"}
              className="inline-flex items-center justify-center gap-1.5 rounded-[4px] border border-emerald-400/65 bg-emerald-950/80 px-4 py-2.5 text-xs font-black text-emerald-100 transition hover:bg-emerald-900/90 disabled:opacity-40"
            >
              <Sparkles className="h-3.5 w-3.5 text-emerald-300" />
              {dispatchReadiness.tuntianBlockReason ?? `둔전 실행 (${remainingTuntian}회)`}
            </button>
          </div>
        </div>
      </div>

      {/* 방금 개간 전투 결과 카드 (무장 EXP · 레벨업 · v3 리플레이 직행) */}
      {lastBattle && lastBattle.ok && (
        <div
          className={`rounded-[4px] border p-3 ${
            lastBattle.outcome === "VICTORY"
              ? "border-emerald-400/60 bg-emerald-950/35"
              : "border-rose-400/60 bg-rose-950/35"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Trophy
                className={`h-4 w-4 ${
                  lastBattle.outcome === "VICTORY" ? "text-[#FACC15]" : "text-rose-300"
                }`}
              />
              <span className="text-xs font-black text-white">{lastBattle.message}</span>
            </div>
            {replayPayload && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setReplayOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded border border-amber-400/70 bg-amber-950/85 px-3 py-1 text-[11px] font-black text-amber-100 hover:bg-amber-900"
              >
                <Film className="h-3.5 w-3.5 text-[#FACC15]" />
                다시 보기 (v3 극장)
              </button>
            )}
          </div>
          {lastBattle.generalGrowth && lastBattle.generalGrowth.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {lastBattle.generalGrowth.map((g) => (
                <span
                  key={g.pgId}
                  className={`rounded border px-2 py-0.5 font-mono text-[10.5px] font-bold ${
                    g.leveledUp
                      ? "border-[#FACC15] bg-amber-950/90 text-[#FEF08A]"
                      : "border-slate-600 bg-slate-900/80 text-slate-200"
                  }`}
                >
                  {g.name} +{g.gainedExp} EXP{" "}
                  {g.leveledUp
                    ? `🎉 Lv.${g.beforeLevel}→Lv.${g.afterLevel}!`
                    : `(Lv.${g.afterLevel} · ${g.afterExp}/${g.nextReqExp})`}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 방금 둔전 결과 카드 */}
      {lastTuntian && lastTuntian.ok && (
        <div className="rounded-[4px] border border-emerald-400/55 bg-emerald-950/30 p-2.5 text-xs font-bold text-emerald-100">
          <p>{lastTuntian.message}</p>
          {lastTuntian.generalGrowth && lastTuntian.generalGrowth.length > 0 && (
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {lastTuntian.generalGrowth.map((g) => (
                <span
                  key={g.pgId}
                  className={`rounded border px-2 py-0.5 font-mono text-[10.5px] ${
                    g.leveledUp
                      ? "border-[#FACC15] bg-amber-950/90 text-[#FEF08A]"
                      : "border-emerald-700/60 bg-slate-900/75 text-emerald-200"
                  }`}
                >
                  {g.name} +{g.gainedExp} EXP{" "}
                  {g.leveledUp
                    ? `🎉 Lv.${g.beforeLevel}→Lv.${g.afterLevel}!`
                    : `(Lv.${g.afterLevel} · ${g.afterExp}/${g.nextReqExp})`}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* v3 리플레이 극장 모달 */}
      {replayOpen && replayPayload && (
        <BattleReplayTheaterModal
          open={replayOpen}
          attackerName={lastBattle?.attackerName ?? activeSquad?.name ?? "아군"}
          defenderName={lastBattle?.defenderName ?? "내성 수비대"}
          attackerTroopType={replayPayload.attackerTroopType}
          defenderTroopType={replayPayload.defenderTroopType}
          result={replayPayload.result as CombatV3Result}
          onClose={() => setReplayOpen(false)}
          onSwitchToInfoTab={() => setReplayOpen(false)}
        />
      )}
    </div>
  );
}
