"use client";

import { useMemo, useState } from "react";
import { BookOpen, ScrollText, Shield, Sparkles, Swords, X } from "lucide-react";
import type {
  GeneralEntity,
  PlayerEntity,
  PlayerEquipmentEntity,
  PlayerGeneralEntity,
  SquadEntity,
} from "@/domain/entities/game-models";
import {
  calculateEffectiveSquadPower,
  classifyGeneralRole,
  evaluateSquadSynergies,
  recommendBestSynergySquad,
  suggestMissingSynergyHints,
  type FormationType,
} from "@/domain/services/synergy-and-formation";
import { getTroopCounterMatrixBrief } from "@/domain/services/cheongyeol-qol-depth";
import { validateMultiSquadResourceLock } from "@/domain/services/cheongyeol-bonds-and-breakthrough";
import { predictMarchRoutePlans } from "@/domain/services/player-loop-config";
import {
  calculateSquadMaxTroopsBreakdown,
  MAX_TROOPS_PER_SQUAD,
  TROOPS_PER_GENERAL_LEVEL,
} from "@/domain/services/troop-capacity-policy";
import { getSeasonRoleCombatBonuses } from "@/domain/services/season-macro-policy";
import { evaluateSquadTroopAptitude } from "@/domain/services/squad-aptitude-coach";
import { auditSquadReadiness } from "@/domain/services/squad-readiness-audit";
import { computeSquadTacticalSummary } from "@/domain/services/squad-tactical-summary";
import { getRecommendedSubTactics } from "@/domain/services/tactics-catalog";
import { TROOP_LABELS, TROOP_SPEED_FACTOR, type TroopType } from "@/domain/value-objects/troop-type";
import { soundEngine } from "../assets/sound-engine";
import { BingfaResearchPanel } from "./BingfaResearchPanel";
import { CafeDeckMatcherBar } from "./CafeDeckMatcherBar";
import { CombatGlossaryDrawer } from "./CombatGlossaryDrawer";
import { EquipmentSlotBadges } from "./EquipmentSlotBadges";
import { FormationStagePanel } from "./FormationStagePanel";
import { SquadAdvancedTroopBar } from "./SquadAdvancedTroopBar";
import { GeneralStatAllocationPanel } from "./GeneralStatAllocationPanel";
import { GeneralTrainingPanel } from "./GeneralTrainingPanel";
import { HeroAndTacticsCodex } from "./HeroAndTacticsCodex";
import { SquadSynergyBoard } from "./SquadSynergyBoard";
import { TacticalSparPanel } from "./TacticalSparPanel";
import { TacticsHeroCard } from "./TacticsHeroCard";

interface SquadBarracksModalProps {
  readonly player: PlayerEntity;
  readonly squads: ReadonlyArray<SquadEntity>;
  readonly generals: ReadonlyArray<PlayerGeneralEntity>;
  readonly allGenerals: ReadonlyArray<GeneralEntity>;
  readonly equipments?: ReadonlyArray<PlayerEquipmentEntity>;
  readonly defaultViewMode?: "SQUAD" | "WAREHOUSE" | "TRAINING";
  readonly isPending: boolean;
  readonly onSaveSquad: (params: {
    squadId: string;
    troopType: TroopType;
    formation: FormationType;
    commanderPgId: string | null;
    vice1PgId: string | null;
    vice2PgId: string | null;
    assignTroops: number;
  }) => void;
  readonly onUpgradeGeneral: (params: {
    pgId: string;
    tactic1: string | null;
    tactic2: string | null;
    addMight: number;
    addIntellect: number;
    addLeadership: number;
    addSpeed: number;
  }) => void;
  readonly onEquipItem?: (equipmentId: string, pgId: string | null) => void;
  readonly onAwakenOrUpgradeTactic?: (pgId: string, mode: "AWAKEN" | "UPGRADE_TACTIC") => void;
  readonly onTrainGeneralExp?: (pgId: string) => void;
  readonly onSwapGeneralLevels?: (sourcePgId: string, targetPgId: string) => void;
  readonly onOpenTacticsCodex?: () => void;
  readonly onGoSelectTarget?: () => void;
  readonly onClose: () => void;
}

/**
 * AAA 삼국지 SLG 정통 부대 편성('전체보기') 모달
 * - [부대 1/2/3] 크림 골드 탭
 * - 3D 원근 전술 진형 배치도 (주장·부장1·부장2 원형 얼굴 실시간 배치)
 * - 병력·공급 게이지 + 원형 황금 활성화 엠블럼 2종
 * - 3인 2:3 정통 무장 풀카드 + 각 장수 병력·체력 + 전법 3슬롯 + 병서 3슬롯
 */
export function SquadBarracksModal({
  player, squads, generals, allGenerals, equipments = [], defaultViewMode = "SQUAD", isPending,
  onSaveSquad, onUpgradeGeneral, onEquipItem, onAwakenOrUpgradeTactic, onTrainGeneralExp, onSwapGeneralLevels, onOpenTacticsCodex, onGoSelectTarget, onClose,
}: SquadBarracksModalProps) {
  const [viewMode, setViewMode] = useState<"SQUAD" | "WAREHOUSE" | "TRAINING" | "SPAR">(defaultViewMode);
  const [glossaryOpen, setGlossaryOpen] = useState(false);
  const [selectedTrainingPgId, setSelectedTrainingPgId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string>(squads[0]?.id ?? "");
  const current = squads.find((s) => s.id === selectedId) ?? squads[0] ?? null;

  const [troopType, setTroopType] = useState<TroopType>(current?.troopType ?? "SPEAR");
  const [formation, setFormation] = useState<FormationType>(current?.formation ?? "CRANE_WING");
  const [commanderPgId, setCommanderPgId] = useState<string>(current?.commanderPgId ?? "");
  const [vice1PgId, setVice1PgId] = useState<string>(current?.vice1PgId ?? "");
  const [vice2PgId, setVice2PgId] = useState<string>(current?.vice2PgId ?? "");
  const [assignTroops, setAssignTroops] = useState<number>(current?.troopsCount ?? 0);
  const [pickingSlot, setPickingSlot] = useState<0 | 1 | 2 | null>(null);

  const selectSquadTab = (sq: SquadEntity) => {
    soundEngine.playClick();
    setSelectedId(sq.id);
    setTroopType(sq.troopType);
    setFormation(sq.formation ?? "CRANE_WING");
    setCommanderPgId(sq.commanderPgId ?? "");
    setVice1PgId(sq.vice1PgId ?? "");
    setVice2PgId(sq.vice2PgId ?? "");
    setAssignTroops(sq.troopsCount);
    setPickingSlot(null);
  };

  const pgById = useMemo(() => new Map(generals.map((pg) => [pg.id, pg])), [generals]);

  const slotGenerals = useMemo(
    () => [
      commanderPgId ? pgById.get(commanderPgId) ?? null : null,
      vice1PgId ? pgById.get(vice1PgId) ?? null : null,
      vice2PgId ? pgById.get(vice2PgId) ?? null : null,
    ],
    [commanderPgId, vice1PgId, vice2PgId, pgById]
  );

  const activeSynergies = useMemo(() => {
    const picked = slotGenerals.filter((pg): pg is PlayerGeneralEntity => Boolean(pg));
    const tactics = picked.flatMap((pg) =>
      [pg.equippedTactic1, pg.equippedTactic2].filter((t): t is string => Boolean(t))
    );
    return evaluateSquadSynergies(
      picked.map((pg) => pg.general),
      tactics
    );
  }, [slotGenerals]);

  const missingSynergyHints = useMemo(
    () => suggestMissingSynergyHints({ slotGenerals, ownedGenerals: generals }),
    [slotGenerals, generals]
  );
  const aptitudeReport = useMemo(
    () => evaluateSquadTroopAptitude({ slotGenerals, currentTroop: troopType }),
    [slotGenerals, troopType]
  );
  const readinessAudit = useMemo(
    () => auditSquadReadiness(slotGenerals),
    [slotGenerals]
  );
  const seasonRoleBonus = useMemo(
    () => getSeasonRoleCombatBonuses(player.loungeRole),
    [player.loungeRole]
  );

  const barracksLevel = player.buildings?.barracks ?? 1;
  const liveCapBreakdown = useMemo(() => {
    const generalsById = new Map(generals.map((g) => [g.id, g]));
    return calculateSquadMaxTroopsBreakdown({
      commanderPgId: commanderPgId || null,
      vice1PgId: vice1PgId || null,
      vice2PgId: vice2PgId || null,
      generalsById,
      barracksLevel,
    });
  }, [generals, commanderPgId, vice1PgId, vice2PgId, barracksLevel]);
  const liveMaxTroops = liveCapBreakdown.assignedCount > 0 ? liveCapBreakdown.totalMaxTroops : (current?.maxTroops ?? 0);
  const maxAssignable = current
    ? Math.min(liveMaxTroops, current.troopsCount + player.reserveTroops)
    : 0;

  const computeNextAssignable = (
    nextCommanderId: string,
    nextVice1Id: string,
    nextVice2Id: string
  ) => {
    const nextCap = calculateSquadMaxTroopsBreakdown({
      commanderPgId: nextCommanderId || null,
      vice1PgId: nextVice1Id || null,
      vice2PgId: nextVice2Id || null,
      generalsById: pgById,
      barracksLevel,
    }).totalMaxTroops;
    const pool = (current?.troopsCount ?? 0) + player.reserveTroops;
    return { nextCap, nextAssignable: Math.min(nextCap, pool) };
  };

  /** 보유 장수 중 시너지 점수(국가+역사인연+전술아키타입+삼각역할) + 병종적성 최고점 3인 자동 추천 편성 */
  const handleAutoRecommend = () => {
    soundEngine.playClick();
    if (generals.length === 0) return;
    const best = recommendBestSynergySquad({
      ownedGenerals: generals,
      preferredTroop: troopType,
    });
    if (!best) return;
    const { nextAssignable } = computeNextAssignable(
      best.commanderPgId,
      best.vice1PgId,
      best.vice2PgId
    );
    setCommanderPgId(best.commanderPgId);
    setVice1PgId(best.vice1PgId);
    setVice2PgId(best.vice2PgId);
    setTroopType(best.bestTroopType);
    setAssignTroops(nextAssignable);
    setPickingSlot(null);
  };

  /** 《삼국지: 천하결전》식 초보자 추천 편성 프리셋 3종 (개척·돌파·공성 — 보유 4명+ 시 용도별 차별화) */
  const quickPresets = useMemo(() => {
    if (generals.length === 0) return [];
    const specs: ReadonlyArray<{
      readonly id: string;
      readonly presetMode: "PIONEER" | "BLITZ" | "SIEGE";
      readonly title: string;
      readonly badge: string;
      readonly preferredTroop: TroopType;
      readonly formation: FormationType;
      readonly accent: string;
    }> = [
      {
        id: "pioneer",
        presetMode: "PIONEER",
        title: "초반 개척",
        badge: "딜·탱 균형",
        preferredTroop: troopType,
        formation: "CRANE_WING",
        accent: "border-emerald-400/55 bg-emerald-950/30 text-emerald-200",
      },
      {
        id: "blitz",
        presetMode: "BLITZ",
        title: "고속 기동",
        badge: "속도·기병",
        preferredTroop: "CAVALRY",
        formation: "FISH_SCALE",
        accent: "border-sky-400/55 bg-sky-950/30 text-sky-200",
      },
      {
        id: "siege",
        presetMode: "SIEGE",
        title: "공성·수성",
        badge: "통솔·공성",
        preferredTroop: "SIEGE",
        formation: "SIEGE_RAM",
        accent: "border-amber-400/55 bg-amber-950/30 text-amber-200",
      },
    ];
    const usedPgIds = new Set<string>();
    const results: Array<{
      readonly id: string;
      readonly presetMode: "PIONEER" | "BLITZ" | "SIEGE";
      readonly title: string;
      readonly badge: string;
      readonly preferredTroop: TroopType;
      readonly formation: FormationType;
      readonly accent: string;
      readonly commanderPgId: string;
      readonly vice1PgId: string;
      readonly vice2PgId: string;
      readonly troopType: TroopType;
      readonly memberLabel: string;
    }> = [];
    for (const sp of specs) {
      const rec = recommendBestSynergySquad({
        ownedGenerals: generals,
        preferredTroop: sp.preferredTroop,
        presetMode: sp.presetMode,
        penalizePgIds: generals.length >= 4 && usedPgIds.size > 0 ? usedPgIds : undefined,
      });
      if (!rec) continue;
      for (const id of [rec.commanderPgId, rec.vice1PgId, rec.vice2PgId]) {
        if (id) usedPgIds.add(id);
      }
      const memberNames = [rec.commanderPgId, rec.vice1PgId, rec.vice2PgId]
        .filter(Boolean)
        .map((id) => pgById.get(id)?.general.name)
        .filter((name): name is string => Boolean(name));
      results.push({
        ...sp,
        commanderPgId: rec.commanderPgId,
        vice1PgId: rec.vice1PgId,
        vice2PgId: rec.vice2PgId,
        troopType: sp.id === "pioneer" ? rec.bestTroopType : sp.preferredTroop,
        memberLabel: memberNames.join("·"),
      });
    }
    return results;
  }, [generals, troopType, pgById]);

  const handleApplyPreset = (preset: (typeof quickPresets)[number]) => {
    if (!current || current.status === "MARCHING" || isPending) return;
    soundEngine.playClick();
    const { nextAssignable } = computeNextAssignable(
      preset.commanderPgId,
      preset.vice1PgId,
      preset.vice2PgId
    );
    setCommanderPgId(preset.commanderPgId);
    setVice1PgId(preset.vice1PgId);
    setVice2PgId(preset.vice2PgId);
    setTroopType(preset.troopType);
    setFormation(preset.formation);
    setAssignTroops(nextAssignable);
    setPickingSlot(null);
    onSaveSquad({
      squadId: current.id,
      troopType: preset.troopType,
      formation: preset.formation,
      commanderPgId: preset.commanderPgId || null,
      vice1PgId: preset.vice1PgId || null,
      vice2PgId: preset.vice2PgId || null,
      assignTroops: nextAssignable,
    });
  };

  const assignToSlot = (slotIdx: 0 | 1 | 2, pgId: string) => {
    soundEngine.playClick();
    let nextCmd = commanderPgId;
    let nextV1 = vice1PgId;
    let nextV2 = vice2PgId;
    // 중복 배치 방지
    if (pgId) {
      if (slotIdx !== 0 && nextCmd === pgId) nextCmd = "";
      if (slotIdx !== 1 && nextV1 === pgId) nextV1 = "";
      if (slotIdx !== 2 && nextV2 === pgId) nextV2 = "";
    }
    if (slotIdx === 0) nextCmd = pgId;
    if (slotIdx === 1) nextV1 = pgId;
    if (slotIdx === 2) nextV2 = pgId;
    setCommanderPgId(nextCmd);
    setVice1PgId(nextV1);
    setVice2PgId(nextV2);
    const { nextCap, nextAssignable } = computeNextAssignable(nextCmd, nextV1, nextV2);
    if (assignTroops > nextCap) {
      setAssignTroops(nextCap);
    } else if (pgId && assignTroops === 0 && nextAssignable > 0) {
      // 빈 부대에 장수를 새로 배치할 때 예비병에서 자동으로 편성 상한까지 채움
      setAssignTroops(nextAssignable);
    }
    setPickingSlot(null);
  };

  const filledCount = slotGenerals.filter(Boolean).length;
  const firstFilledSlotIdx = slotGenerals.findIndex(Boolean);
  const perHeroTroopsBase = filledCount > 0 ? Math.floor(assignTroops / filledCount) : 0;
  const troopsRemainder = filledCount > 0 ? assignTroops - perHeroTroopsBase * filledCount : 0;
  const slotMaxCaps = [
    liveCapBreakdown.commanderMax + (firstFilledSlotIdx === 0 ? liveCapBreakdown.extraBonusTroops : 0),
    liveCapBreakdown.vice1Max + (firstFilledSlotIdx === 1 ? liveCapBreakdown.extraBonusTroops : 0),
    liveCapBreakdown.vice2Max + (firstFilledSlotIdx === 2 ? liveCapBreakdown.extraBonusTroops : 0),
  ];
  const troopsPct = liveMaxTroops > 0 ? Math.min(100, Math.round((assignTroops / liveMaxTroops) * 100)) : 0;
  const hasUnsavedChanges = Boolean(
    current &&
      (troopType !== current.troopType ||
        formation !== (current.formation ?? "CRANE_WING") ||
        (commanderPgId || null) !== (current.commanderPgId ?? null) ||
        (vice1PgId || null) !== (current.vice1PgId ?? null) ||
        (vice2PgId || null) !== (current.vice2PgId ?? null) ||
        Math.min(assignTroops, maxAssignable) !== current.troopsCount)
  );

  // E-17: 주장·부장 교체 · 병종 · 진형 변경 시 출진 유효 전력과 예상 손실 즉시 재계산!
  const liveCombatPreview = useMemo(() => {
    const picked = slotGenerals.filter((pg): pg is PlayerGeneralEntity => Boolean(pg));
    const power = calculateEffectiveSquadPower({
      squad: { troopsCount: assignTroops, troopType, formation },
      squadGenerals: picked,
    });
    const plans = predictMarchRoutePlans({
      distanceTiles: 4,
      attackerTroops: assignTroops,
      effectiveAttackPower: power.effectivePower,
      defenderPower: 1200, // 표준 Lv.3 자원지 기준 비교 (3만 스케일 단일 기준)
      onRoad: false,
      troopSpeedFactor: TROOP_SPEED_FACTOR[troopType] ?? 1.0,
    });
    const totalCost = picked.reduce((acc, pg) => acc + (pg.general.rarity >= 5 ? 6 : 5), 0);
    return {
      effectivePower: power.breakdown.totalPower,
      breakdown: power.breakdown,
      lossLabel: plans.direct.expectedLossPctLabel,
      lossRange: `${plans.direct.expectedLossMin}~${plans.direct.expectedLossMax}명`,
      totalCost,
    };
  }, [slotGenerals, assignTroops, troopType, formation]);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/78 p-2 backdrop-blur-sm">
      <div className="slg-frame slg-modal-shell flex flex-col overflow-hidden rounded-[3px] border border-[#BDA06E]/50">
        {/* 상단 수묵 병영 점병 키아트 헤더 */}
        <div
          className="relative overflow-hidden border-b border-[#BDA06E]/45 bg-[#121822] px-4 py-3"
          style={{
            backgroundImage: "url('/assets/scenes/barracks-muster-bg.jpg')",
            backgroundSize: "cover",
            backgroundPosition: "center 62%",
          }}
        >
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0B101A]/52 via-[#121926]/12 to-[#1B1510]/42" />
          <div className="relative z-10 flex items-center justify-between gap-2">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
              <Swords className="h-4 w-4 shrink-0 text-[#F0D395] drop-shadow" />
              <h2 className="text-sm font-black tracking-wider text-[#FFF7E2] drop-shadow">
                {viewMode === "SQUAD"
                  ? "부대 편성 · 전체보기"
                  : viewMode === "TRAINING"
                    ? "장수 육성 · 전법"
                    : viewMode === "SPAR"
                      ? "전술 모의전 · 4대 메타 덱 실험"
                      : "무장 창고"}
              </h2>
              <span className="rounded-[2px] border border-[#DFC186]/55 bg-[#241E14]/85 px-2 py-0.5 font-mono text-[10.5px] font-bold text-[#F0D395]">
                예비병 {player.reserveTroops.toLocaleString()}
              </span>
              {viewMode === "SQUAD" && (
                <span className="rounded-[2px] border border-emerald-400/50 bg-emerald-950/80 px-2 py-0.5 font-mono text-[10.5px] font-bold text-emerald-200">
                  전력 {liveCombatPreview.effectivePower.toLocaleString()}
                </span>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {viewMode === "SQUAD" && current && current.status !== "MARCHING" && current.troopsCount < liveMaxTroops && player.reserveTroops > 0 && (
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => {
                    soundEngine.playClick();
                    const nextTroops = Math.min(liveMaxTroops, current.troopsCount + player.reserveTroops);
                    setAssignTroops(nextTroops);
                    onSaveSquad({
                      squadId: current.id,
                      troopType,
                      formation,
                      commanderPgId: commanderPgId || null,
                      vice1PgId: vice1PgId || null,
                      vice2PgId: vice2PgId || null,
                      assignTroops: nextTroops,
                    });
                  }}
                  title={`예비병에서 +${Math.min(liveMaxTroops - current.troopsCount, player.reserveTroops).toLocaleString()}명 즉시 보충`}
                  className="rounded border border-emerald-400/70 bg-emerald-950/85 px-2.5 py-1 text-[11px] font-black text-emerald-100 backdrop-blur-sm transition hover:bg-emerald-900/90 disabled:opacity-45"
                >
                  ⚡ 만병 보충
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setGlossaryOpen(true);
                }}
                className="rounded border border-amber-400/60 bg-amber-950/75 px-2.5 py-1 text-[11px] font-black text-amber-200 backdrop-blur-sm transition hover:bg-amber-900/85"
              >
                📖 전투 사전
              </button>
              <button
                type="button"
                onClick={onClose}
                className="shrink-0 rounded border border-[#BDA06E]/40 bg-black/45 p-1 text-[#E6CFA0] backdrop-blur-sm hover:bg-[#2B3746] hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>
        </div>
        <CombatGlossaryDrawer open={glossaryOpen} onClose={() => setGlossaryOpen(false)} />

        <div className="flex-1 overflow-y-auto p-3.5">
          {viewMode === "WAREHOUSE" ? (
            <HeroAndTacticsCodex
              allGenerals={allGenerals}
              myGenerals={generals}
              equipments={equipments}
              isPending={isPending}
              defaultSubTab="HEROES"
              title="무장 카드 창고"
              onTrainHero={(pgId) => {
                setSelectedTrainingPgId(pgId);
                setViewMode("TRAINING");
              }}
              onUpgradeGeneral={onUpgradeGeneral}
              onEquipItem={onEquipItem}
              onTrainExp={onTrainGeneralExp}
              onBack={() => setViewMode("SQUAD")}
            />
          ) : viewMode === "TRAINING" ? (
            <GeneralTrainingPanel
              key={selectedTrainingPgId ?? "default-training"}
              player={player}
              generals={generals}
              initialSelectedPgId={selectedTrainingPgId}
              equipments={equipments}
              isPending={isPending}
              onUpgradeGeneral={onUpgradeGeneral}
              onEquipItem={onEquipItem}
              onAwakenOrUpgradeTactic={onAwakenOrUpgradeTactic}
              onTrainGeneralExp={onTrainGeneralExp}
              onSwapGeneralLevels={onSwapGeneralLevels}
              onOpenTacticsCodex={onOpenTacticsCodex}
              onBack={() => setViewMode("SQUAD")}
            />
          ) : viewMode === "SPAR" ? (
            <TacticalSparPanel
              squadName={current?.name ?? "제1군"}
              troopType={troopType}
              formation={formation}
              troops={assignTroops}
              myMembers={slotGenerals.filter((pg): pg is PlayerGeneralEntity => Boolean(pg))}
              allGenerals={allGenerals}
              onOpenTraining={() => setViewMode("TRAINING")}
              onBack={() => setViewMode("SQUAD")}
            />
          ) : (
            <div className="space-y-3">
              {/* 부대 1 / 부대 2 / 부대 3 탭 바 */}
              <div className="grid grid-cols-3 border border-[#4A5B6E]/60 bg-[#1B232D]">
                {squads.map((sq, idx) => {
                  const active = current?.id === sq.id;
                  return (
                    <button
                      key={sq.id}
                      type="button"
                      onClick={() => selectSquadTab(sq)}
                      className={`relative py-2 text-xs font-black transition ${active
                        ? "tactics-btn-gold !text-[#1A1308]"
                        : "border-r border-[#4A5B6E]/40 text-[#D8E2EC] hover:bg-[#242F3C] hover:text-white"
                        }`}
                    >
                      부대 {idx + 1}
                      {sq.status === "MARCHING" && (
                        <span className="ml-1 rounded bg-[#9E3528] px-1 py-0.5 text-[9px] font-semibold text-white">
                          출진
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {current && (
                <>
                  <CafeDeckMatcherBar
                    generals={generals}
                    onApplyDeck={({ commanderPgId: c, vice1PgId: v1, vice2PgId: v2, troopType: tt, formation: fm }) => {
                      setCommanderPgId(c);
                      setVice1PgId(v1);
                      setVice2PgId(v2);
                      setTroopType(tt);
                      setFormation(fm);
                    }}
                  />
                  {/* 《삼국지: 천하결전》식 초보자 추천 편성 프리셋 3종 + 원클릭 [일괄 편성] */}
                  {quickPresets.length > 0 && (
                    <div className="rounded-[3px] border border-[#BDA06E]/45 bg-[#131A24] p-2">
                      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                        <span className="flex items-center gap-1 text-[11px] font-black text-[#F0D395]">
                          <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                          추천 편성 프리셋 (원클릭 일괄 저장)
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] text-[#9EB0C4]">
                            보유 {generals.length}명 자동 최적화
                          </span>
                          <button
                            type="button"
                            disabled={isPending || current.status === "MARCHING"}
                            onClick={handleAutoRecommend}
                            className="rounded border border-emerald-400/70 bg-emerald-950/75 px-2 py-0.5 text-[10px] font-black text-emerald-200 transition hover:bg-emerald-900/90 disabled:opacity-40"
                          >
                            ✨ 최고 시너지 자동 배치
                          </button>
                        </div>
                      </div>
                      {/* Sprint 34: 4병종 순환 상성 매트릭스 1줄 가이드 (방패 > 궁 > 창 > 기 > 방패) */}
                      {(() => {
                        const counterBrief = getTroopCounterMatrixBrief(troopType);
                        return (
                          <div className="mb-2 flex flex-wrap items-center justify-between gap-1.5 rounded-[2px] border border-sky-400/45 bg-sky-950/45 px-2.5 py-1.5 text-[11.5px]">
                            <span className="font-black text-sky-100">
                              ⚔️ 4병종 상성 · {counterBrief.badgeText}
                            </span>
                            <span className="font-semibold text-amber-200">{counterBrief.roleSummary}</span>
                          </div>
                        );
                      })()}
                      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                        {quickPresets.map((preset) => (
                          <div
                            key={preset.id}
                            className={`flex items-center justify-between gap-2 rounded-[2px] border px-2.5 py-2 ${preset.accent}`}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1">
                                <span className="truncate text-[12px] font-black text-white">
                                  {preset.title}
                                </span>
                                <span className="shrink-0 rounded bg-black/50 px-1.5 py-px text-[10px] font-bold">
                                  {TROOP_LABELS[preset.troopType]}
                                </span>
                              </div>
                              <p className="mt-0.5 truncate text-[11px] text-slate-100/95">
                                {preset.memberLabel || preset.badge}
                              </p>
                            </div>
                            <button
                              type="button"
                              disabled={isPending || current.status === "MARCHING"}
                              onClick={() => handleApplyPreset(preset)}
                              className="shrink-0 rounded-[2px] border border-[#DFC186]/80 bg-[#2C2415] px-2.5 py-1.5 text-[11px] font-black text-[#FFF3B0] transition hover:bg-[#3E321D] disabled:opacity-40"
                            >
                              일괄 편성
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* 출진 전 장수 육성 누락 1줄 진단 바 (전법 빈칸 · 미배분 스탯 · 각성 가능 즉시 점프) */}
                  {readinessAudit.filledCount > 0 && (
                    readinessAudit.needsAttentionMembers.length > 0 ? (
                      <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-[2px] border border-amber-400/55 bg-amber-950/35 px-2.5 py-1.5 text-[11px]">
                        <span className="font-bold text-amber-200">
                          ⚠ 출진 전 육성 보강 ({readinessAudit.readinessPct}% · 누락 {readinessAudit.totalGapCount}건)
                        </span>
                        <div className="flex flex-wrap items-center gap-1">
                          {readinessAudit.needsAttentionMembers.map((m) => (
                            <button
                              key={m.pgId}
                              type="button"
                              onClick={() => {
                                soundEngine.playClick();
                                setSelectedTrainingPgId(m.pgId);
                                setViewMode("TRAINING");
                              }}
                              className="inline-flex items-center gap-1 rounded-[2px] border border-amber-300/65 bg-[#2A1F10] px-2 py-0.5 text-[10.5px] font-bold text-amber-100 transition hover:bg-amber-900/70"
                            >
                              <span>{m.generalName}</span>
                              <span className="font-mono text-[9.5px] text-amber-300">
                                {m.priorityBadges.join(" · ")}
                              </span>
                              <span className="text-[9.5px] text-[#FDE68A]">→ 육성</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between rounded-[2px] border border-emerald-500/40 bg-emerald-950/25 px-2.5 py-1 text-[10.5px] font-bold text-emerald-200">
                        <span>✓ 출진 준비 100% — 편성 장수 전법·스탯·각성 누락 없음</span>
                      </div>
                    )
                  )}

                  {/* 천하결전 공식 1~5군 중복 장수·전법 자원 잠금 실시간 검증 배지 */}
                  {(() => {
                    const lockCheck = validateMultiSquadResourceLock(
                      squads.map((sq) => {
                        const isCur = sq.id === current.id;
                        const ids = isCur
                          ? [commanderPgId, vice1PgId, vice2PgId]
                          : [sq.commanderPgId ?? "", sq.vice1PgId ?? "", sq.vice2PgId ?? ""];
                        const picked = ids
                          .map((id) => (id ? pgById.get(id) ?? null : null))
                          .filter((pg): pg is PlayerGeneralEntity => Boolean(pg));
                        return {
                          squadName: sq.name,
                          generals: picked.map((pg) => pg.general.name),
                          tactics: picked.flatMap((pg) =>
                            [pg.equippedTactic1, pg.equippedTactic2].filter((t): t is string => Boolean(t))
                          ),
                        };
                      })
                    );
                    if (lockCheck.isValid) return null;
                    return (
                      <div className="rounded-[2px] border border-rose-400/55 bg-rose-950/45 px-2.5 py-1.5 text-[10.5px] font-semibold text-rose-200">
                        ⚠️ 천하결전 1~5군 중복 자원 잠금 경고:
                        {lockCheck.duplicateGenerals.length > 0 && ` 중복 장수 [${lockCheck.duplicateGenerals.join(", ")}]`}
                        {lockCheck.duplicateTactics.length > 0 && ` 중복 전법 [${lockCheck.duplicateTactics.join(", ")}]`}
                      </div>
                    );
                  })()}

                  {/* 3D 원근 전술 진형 배치도 패널 */}
                  <FormationStagePanel
                    formation={formation}
                    slotGenerals={slotGenerals}
                    onChangeFormation={setFormation}
                    onSelectSlot={(slotIdx) => setPickingSlot(slotIdx)}
                  />

                  {/* 천하결전 공식 병법 3슬롯 (Lv.25/30/35) & 초보자 48h 무료 교체 */}
                  <BingfaResearchPanel commander={slotGenerals[0] ?? null} />

                  {/* 천하결전 공식 10레벨 자유 속성 배분(+10pt) + 야간/심야 전투 보호 */}
                  <GeneralStatAllocationPanel commander={slotGenerals[0] ?? null} />

                  {/* llr104 CityArmySettingLogic 스타일 4대 전술 요약 바 (통솔 코스트 · 행군 속도 · 공성치 · 진영 결속) */}
                  {(() => {
                    const pgMap = new Map(generals.map((g) => [g.id, g]));
                    const summary = computeSquadTacticalSummary({
                      squad: {
                        commanderPgId: slotGenerals[0]?.id ?? null,
                        vice1PgId: slotGenerals[1]?.id ?? null,
                        vice2PgId: slotGenerals[2]?.id ?? null,
                        troopType: current.troopType,
                        troopsCount: assignTroops,
                      },
                      generalsById: pgMap,
                    });
                    if (summary.memberCount === 0) return null;
                    return (
                      <div className="grid grid-cols-3 gap-1.5 rounded-[3px] border border-[#B9853B]/45 bg-[#121822]/90 px-2.5 py-2 text-center">
                        <div>
                          <div className="text-[9.5px] font-bold text-[#9FB1C4]">통솔 코스트</div>
                          <div className={`font-mono text-xs font-black ${summary.costExceeded ? "text-rose-300" : "text-[#FFEBBA]"}`}>
                            {summary.totalCost}/{summary.maxCost}
                          </div>
                        </div>
                        <div>
                          <div className="text-[9.5px] font-bold text-[#9FB1C4]">행군 속도</div>
                          <div className="font-mono text-xs font-black text-sky-200">{summary.marchSpeed}</div>
                        </div>
                        <div>
                          <div className="text-[9.5px] font-bold text-[#9FB1C4]">공성치</div>
                          <div className="font-mono text-xs font-black text-amber-200">{summary.siegeValue}</div>
                        </div>
                        {summary.sameFactionBonusLabel && (
                          <div className="col-span-3 mt-0.5 rounded border border-emerald-400/50 bg-emerald-950/60 py-0.5 text-[10px] font-black text-emerald-200">
                            ⚔️ {summary.sameFactionBonusLabel}
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {/* 병력 슬라이더 + 전투력 프리뷰 */}
                  <div className="border-y border-[#4A5B6E]/45 py-2.5">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[#B6C3D1]">병력</span>
                          <span className="rounded-[2px] border border-amber-400/35 bg-amber-950/45 px-1.5 py-0.5 font-mono text-[9.5px] text-amber-200">
                            Lv×{TROOPS_PER_GENERAL_LEVEL} + 병영 Lv.{barracksLevel}(+{liveCapBreakdown.barracksBonusPerGeneral.toLocaleString()}/명 · 최대 {MAX_TROOPS_PER_SQUAD.toLocaleString()})
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-semibold text-[#FFF7E2]">
                            {assignTroops.toLocaleString()}/{liveMaxTroops.toLocaleString()}
                          </span>
                          {assignTroops < maxAssignable && (
                            <button
                              type="button"
                              disabled={isPending || current.status === "MARCHING"}
                              onClick={() => {
                                soundEngine.playClick();
                                setAssignTroops(maxAssignable);
                              }}
                              className="rounded-[2px] border border-emerald-400/70 bg-emerald-950/75 px-1.5 py-0.5 text-[10px] font-black text-emerald-200 transition hover:bg-emerald-900/80 disabled:opacity-40"
                            >
                              ⚡ 만충
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden bg-[#12171E]">
                        <div
                          className="h-full bg-gradient-to-r from-[#B8924C] to-[#F0D395] transition-all"
                          style={{ width: `${troopsPct}%` }}
                        />
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={maxAssignable}
                        step={10}
                        value={Math.min(assignTroops, maxAssignable)}
                        onChange={(e) => setAssignTroops(Number(e.target.value))}
                        className="h-2 w-full cursor-pointer accent-[#DFC186]"
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#DFC186]/35 bg-[#121822] px-2.5 py-1 font-mono text-[10.5px]">
                        <span className="text-sky-200">
                          ⚔️ <strong className="text-white">{liveCombatPreview.effectivePower.toLocaleString()}</strong>
                        </span>
                        <span className="text-rose-200">
                          💀 <strong className="text-rose-100">{liveCombatPreview.lossRange}</strong>
                        </span>
                        <span className="text-slate-300">
                          예비병 <strong className="text-amber-200">{player.reserveTroops.toLocaleString()}</strong>
                        </span>
                        <span className="text-emerald-300">
                          COST {liveCombatPreview.totalCost}/19
                        </span>
                        {seasonRoleBonus.roleId && (
                          <span className="rounded border border-amber-400/45 bg-amber-950/60 px-1.5 py-0.5 font-sans text-[10px] font-bold text-amber-200">
                            {seasonRoleBonus.shortBadge}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Sprint 49: 천하결전 정통 공급 게이지 + (진)/(인) 원형 엠블럼 + 5병종 & 고급 병종 2종 칩 */}
                  <SquadAdvancedTroopBar
                    troopType={troopType}
                    slotGenerals={slotGenerals}
                    activeSynergyCount={activeSynergies.length}
                    activeSynergyTitle={activeSynergies[0]?.title ?? null}
                    onChangeTroopType={setTroopType}
                  />

                  {/* 병종 적성(S/A/B/C) 효율 코칭 & 최적 병종 원클릭 전환 배너 */}
                  {aptitudeReport.items.length > 0 && (
                    <div
                      className={`flex flex-wrap items-center justify-between gap-2 rounded-[2px] border px-2.5 py-1.5 text-[11px] ${
                        aptitudeReport.shouldSuggestSwitch
                          ? "border-rose-400/60 bg-rose-950/45 text-rose-100"
                          : aptitudeReport.isSiegeMode
                            ? "border-amber-400/50 bg-amber-950/40 text-amber-100"
                            : "border-emerald-400/45 bg-emerald-950/35 text-emerald-100"
                      }`}
                    >
                      <span className="font-semibold">
                        {aptitudeReport.shouldSuggestSwitch ? "⚠️ " : aptitudeReport.isSiegeMode ? "🧱 " : "✅ "}
                        {aptitudeReport.statusLabel}
                      </span>
                      {aptitudeReport.shouldSuggestSwitch && (
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playClick();
                            setTroopType(aptitudeReport.bestFieldTroop);
                          }}
                          className="rounded-[2px] border border-[#F0D395]/80 bg-[#3B2E14] px-2 py-0.5 text-[10.5px] font-black text-[#FFF3D1] transition hover:bg-[#523F1A]"
                        >
                          ⚡ {TROOP_LABELS[aptitudeReport.bestFieldTroop]}(평균 {aptitudeReport.bestFieldAvgPct}%) 원클릭 전환
                        </button>
                      )}
                    </div>
                  )}

                  {/* 3인 부대 종합 시너지 & 부장 추천 코칭 보드 */}
                  <SquadSynergyBoard
                    slotGenerals={slotGenerals}
                    activeSynergies={activeSynergies}
                    missingHints={missingSynergyHints}
                    onApplyHint={(slotIdx, pgId) => assignToSlot(slotIdx, pgId)}
                  />

                  {/* 3인 무장 세로 풀카드 + 각 장수별 역할·병력·체력·전법 3슬롯·병서 3슬롯 */}
                  <div className="grid grid-cols-3 gap-2.5">
                    {([0, 1, 2] as const).map((slotIdx) => {
                      const pg = slotGenerals[slotIdx];
                      const subTactics = pg ? getRecommendedSubTactics(pg.general) : null;
                      const slotTitle = slotIdx === 0 ? "주장" : `부장 ${slotIdx}`;
                      const roleBadge = pg ? classifyGeneralRole(pg.general) : null;
                      const isPicking = pickingSlot === slotIdx;

                      return (
                        <div key={slotIdx} className="flex flex-col">
                          {/* 주장/부장 위치 + 부대 내 전술 역할 배지 */}
                          <div className="mb-1 flex items-center justify-between gap-1 text-[10px]">
                            <span
                              className={`rounded-[2px] px-1.5 py-0.5 font-black ${
                                slotIdx === 0
                                  ? "bg-[#DFC186]/25 text-[#FFF2CF]"
                                  : "bg-[#232D3B] text-[#B6C5D6]"
                              }`}
                            >
                              {slotTitle}
                            </span>
                            {roleBadge && (
                              <span
                                className={`rounded-[2px] border px-1.5 py-0.5 text-[9px] font-bold ${roleBadge.toneClass}`}
                              >
                                {roleBadge.label}
                              </span>
                            )}
                          </div>
                          {pg ? (
                            <TacticsHeroCard
                              general={pg.general}
                              level={pg.level}
                              stars={pg.stars}
                              preferredTroop={troopType}
                              selected={isPicking}
                              onClick={() => {
                                soundEngine.playClick();
                                setPickingSlot(isPicking ? null : slotIdx);
                              }}
                            />
                          ) : (
                            <button
                              type="button"
                              onClick={() => setPickingSlot(isPicking ? null : slotIdx)}
                              className={`flex aspect-[2/3] w-full flex-col items-center justify-center rounded-[2px] border border-dashed transition ${isPicking
                                ? "border-[#E8CFA0] bg-[#2A3544]"
                                : "border-[#546579] bg-[#171F28] hover:border-[#BDA06E]"
                                }`}
                            >
                              <Shield className="h-6 w-6 text-[#76889C]" />
                              <span className="mt-1.5 text-xs font-semibold text-[#B6C3D1]">
                                {slotTitle} 배치
                              </span>
                            </button>
                          )}

                          {/* 병력 / 체력 (실제 pg.stamina 반영) */}
                          <div className="mt-1.5 space-y-0.5 text-[10px]">
                            <div className="flex justify-between text-[#A8B7C7]">
                              <span>병력</span>
                              <span className="font-mono text-[#EFE7D6] underline decoration-[#BDA06E]/50">
                                {pg ? (perHeroTroopsBase + (slotIdx === firstFilledSlotIdx ? troopsRemainder : 0)).toLocaleString() : 0}/{(slotMaxCaps[slotIdx] ?? 0).toLocaleString()}
                              </span>
                            </div>
                            <div className="flex justify-between text-[#A8B7C7]">
                              <span>체력</span>
                              <span className="font-mono text-[#EFE7D6] underline decoration-[#BDA06E]/50">
                                {pg ? `${Math.min(100, pg.stamina)}/100` : "0/100"}
                              </span>
                            </div>
                          </div>

                          {/* 전법 3슬롯 (클릭 시 바로 해당 무장 육성/전법으로 이동!) */}
                          <button
                            type="button"
                            disabled={!pg}
                            onClick={() => {
                              if (!pg) return;
                              soundEngine.playClick();
                              setSelectedTrainingPgId(pg.id);
                              setViewMode("TRAINING");
                            }}
                            className="mt-2 block w-full space-y-1 border-t border-[#435263]/55 pt-1.5 text-left text-[10px] transition hover:brightness-125 disabled:cursor-default"
                          >
                            <div className="flex items-center gap-1.5 truncate text-[#EFE7D6]">
                              <span className="w-4 font-mono text-[#DFC186]">{pg ? (pg.tacticLevel ?? 1) : "-"}</span>
                              <span className="truncate font-medium">
                                {pg ? pg.general.skillName : "고유 전법 없음"}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 truncate text-[#C4D0DC]">
                              <span className="w-4 font-mono text-[#DFC186]">{pg?.equippedTactic1 ? (pg.tacticLevel ?? 1) : "-"}</span>
                              <span className="truncate">
                                {pg ? (pg.equippedTactic1 || `추천: ${subTactics?.[0] ?? "미장착"}`) : "전법 슬롯 2"}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 truncate text-[#C4D0DC]">
                              <span className="w-4 font-mono text-[#DFC186]">{pg?.equippedTactic2 ? (pg.tacticLevel ?? 1) : "-"}</span>
                              <span className="truncate">
                                {pg ? (pg.equippedTactic2 || `추천: ${subTactics?.[1] ?? "미장착"}`) : "전법 슬롯 3"}
                              </span>
                            </div>
                          </button>

                          {/* 보물 3슬롯 (클릭 시 정확히 이 무장의 pg.id 전달!) */}
                          <EquipmentSlotBadges
                            pg={pg}
                            onOpenTraining={() => {
                              soundEngine.playClick();
                              if (pg) setSelectedTrainingPgId(pg.id);
                              setViewMode("TRAINING");
                            }}
                          />
                        </div>
                      );
                    })}
                  </div>

                  {/* 카드 클릭 시 열리는 인라인 보유 무장 선택 패널 */}
                  {pickingSlot !== null && (
                    <div className="rounded-[2px] border border-[#E8CFA0]/65 bg-[#131920] p-2.5">
                      <div className="mb-2 flex items-center justify-between text-xs">
                        <span className="font-bold text-[#DFC186]">
                          {pickingSlot === 0 ? "주장" : `부장 ${pickingSlot}`} 교체할 무장 선택
                        </span>
                        <button
                          type="button"
                          onClick={() => assignToSlot(pickingSlot, "")}
                          className="text-[11px] text-rose-300 hover:underline"
                        >
                          배치 해제
                        </button>
                      </div>
                      <div className="grid max-h-44 grid-cols-4 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-6">
                        {generals.map((pg) => (
                          <TacticsHeroCard
                            key={pg.id}
                            general={pg.general}
                            level={pg.level}
                            stars={pg.stars}
                            preferredTroop={troopType}
                            selected={slotGenerals[pickingSlot]?.id === pg.id}
                            compact
                            onClick={() => assignToSlot(pickingSlot, pg.id)}
                          />
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#BDA06E]/30 pt-3">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleAutoRecommend}
                        className="flex items-center gap-1 rounded-[2px] border border-[#546579] bg-[#1C242F] px-2.5 py-1.5 text-xs font-semibold text-[#EFE7D6] hover:border-[#DFC186]"
                      >
                        <Sparkles className="h-3.5 w-3.5 text-[#DFC186]" /> 추천
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playClick();
                          setViewMode("TRAINING");
                        }}
                        className="flex items-center gap-1 rounded-[2px] border border-[#DFC186]/55 bg-[#2A2418] px-2.5 py-1.5 text-xs font-semibold text-[#F0D395] hover:bg-[#383020]"
                      >
                        <ScrollText className="h-3.5 w-3.5 text-[#DFC186]" /> 육성
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playClick();
                          setViewMode("SPAR");
                        }}
                        className="flex items-center gap-1 rounded-[2px] border border-orange-400/65 bg-orange-950/65 px-2.5 py-1.5 text-xs font-bold text-orange-200 hover:bg-orange-900/70"
                      >
                        <Swords className="h-3.5 w-3.5 text-orange-300" /> 모의전
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playClick();
                          setViewMode("WAREHOUSE");
                        }}
                        className="flex items-center gap-1 rounded-[2px] border border-[#546579] bg-[#1C242F] px-2.5 py-1.5 text-xs font-semibold text-[#EFE7D6] hover:border-[#DFC186]"
                      >
                        <BookOpen className="h-3.5 w-3.5 text-[#DFC186]" /> 창고 ({generals.length})
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={isPending || current.status === "MARCHING"}
                        onClick={() =>
                          onSaveSquad({
                            squadId: current.id,
                            troopType,
                            formation,
                            commanderPgId: commanderPgId || null,
                            vice1PgId: vice1PgId || null,
                            vice2PgId: vice2PgId || null,
                            assignTroops: Math.min(assignTroops, maxAssignable),
                          })
                        }
                        className={`tactics-btn-gold flex items-center justify-center gap-1.5 rounded-[2px] px-4 py-1.5 text-xs font-bold disabled:opacity-45 ${
                          hasUnsavedChanges && current.status !== "MARCHING"
                            ? "ring-2 ring-amber-300/80 ring-offset-1 ring-offset-[#121822]"
                            : ""
                        }`}
                      >
                        <Swords className="h-3.5 w-3.5" />
                        {current.status === "MARCHING"
                          ? "행군 중"
                          : hasUnsavedChanges
                            ? "저장 · 변경됨"
                            : "저장"}
                      </button>
                      {onGoSelectTarget && current.status !== "MARCHING" && (
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => {
                            onSaveSquad({
                              squadId: current.id,
                              troopType,
                              formation,
                              commanderPgId: commanderPgId || null,
                              vice1PgId: vice1PgId || null,
                              vice2PgId: vice2PgId || null,
                              assignTroops: Math.min(assignTroops, maxAssignable),
                            });
                            onGoSelectTarget();
                          }}
                          className="rounded-[2px] border border-emerald-400/60 bg-emerald-950/75 px-3.5 py-1.5 text-xs font-black text-emerald-100 hover:bg-emerald-900/80 disabled:opacity-45"
                        >
                          출진 →
                        </button>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
