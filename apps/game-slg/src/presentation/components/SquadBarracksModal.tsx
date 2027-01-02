"use client";

import { useMemo, useState } from "react";
import { BookOpen, Swords, X } from "lucide-react";
import type {
  GeneralEntity,
  PlayerEntity,
  PlayerEquipmentEntity,
  PlayerGeneralEntity,
  SquadEntity,
} from "@/domain/entities/game-models";
import type { CrossSquadSwapMutation } from "@/domain/services/squad-member-troops-policy";
import { soundEngine } from "../assets/sound-engine";
import { CombatGlossaryDrawer } from "./CombatGlossaryDrawer";
import { GeneralTrainingPanel } from "./GeneralTrainingPanel";
import { HeroAndTacticsCodex } from "./HeroAndTacticsCodex";
import { SquadEditorWorkspace, type SquadSavePayload } from "./SquadEditorWorkspace";
import { TacticalSparPanel } from "./TacticalSparPanel";

interface SquadBarracksModalProps {
  readonly player: PlayerEntity;
  readonly squads: ReadonlyArray<SquadEntity>;
  readonly generals: ReadonlyArray<PlayerGeneralEntity>;
  readonly allGenerals: ReadonlyArray<GeneralEntity>;
  readonly equipments?: ReadonlyArray<PlayerEquipmentEntity>;
  readonly defaultViewMode?: "SQUAD" | "WAREHOUSE" | "TRAINING";
  readonly isPending: boolean;
  readonly onSaveSquad: (params: SquadSavePayload) => void;
  readonly onExecuteMultiSwap?: (mutations: ReadonlyArray<CrossSquadSwapMutation>) => void;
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
  readonly onResetGeneralTactics?: (pgId: string) => void;
  readonly onResearchBingfa?: (params: {
    readonly pgId: string;
    readonly slotIndex: 0 | 1 | 2;
    readonly mode: "ROLL" | "EQUIP";
    readonly bingfaId?: string;
  }) => void;
  readonly onUseStaminaItem?: (
    squadId: string,
    itemKind: "ROAST_CHICKEN" | "OMIZA_NORMAL" | "OMIZA_FINE"
  ) => void;
  readonly onOpenTacticsCodex?: () => void;
  readonly onGoSelectTarget?: () => void;
  readonly onClose: () => void;
}

/**
 * MOD-02: 전체화면 부대 편성실 오케스트레이터
 * - SQUAD: 1스크린 4구역 부대 편성 워크스페이스 (장수별 개별 병력 · 5×3 스왑 · 팝업 진형 · 하단 트레이)
 * - TRAINING / WAREHOUSE / SPAR: 장수 육성 · 무장 도감 · 전술 모의전 탭 전환 유지
 */
export function SquadBarracksModal({
  player,
  squads,
  generals,
  allGenerals,
  equipments = [],
  defaultViewMode = "SQUAD",
  isPending,
  onSaveSquad,
  onExecuteMultiSwap,
  onUpgradeGeneral,
  onEquipItem,
  onAwakenOrUpgradeTactic,
  onTrainGeneralExp,
  onSwapGeneralLevels,
  onResetGeneralTactics,
  onResearchBingfa,
  onUseStaminaItem,
  onOpenTacticsCodex,
  onClose,
}: SquadBarracksModalProps) {
  const [viewMode, setViewMode] = useState<"SQUAD" | "WAREHOUSE" | "TRAINING" | "SPAR">(defaultViewMode);
  const [glossaryOpen, setGlossaryOpen] = useState(false);
  const [selectedTrainingPgId, setSelectedTrainingPgId] = useState<string | null>(null);

  const primarySquad = squads[0] ?? null;
  const pgById = useMemo(() => new Map(generals.map((g) => [g.id, g])), [generals]);
  const primaryMembers = useMemo(() => {
    if (!primarySquad) return [];
    return [primarySquad.commanderPgId, primarySquad.vice1PgId, primarySquad.vice2PgId]
      .map((id) => (id ? pgById.get(id) ?? null : null))
      .filter((pg): pg is PlayerGeneralEntity => Boolean(pg));
  }, [primarySquad, pgById]);

  const handleMultiSwap = (mutations: ReadonlyArray<CrossSquadSwapMutation>) => {
    if (onExecuteMultiSwap) {
      onExecuteMultiSwap(mutations);
      return;
    }
    for (const m of mutations) {
      onSaveSquad({
        squadId: m.squadId,
        troopType: m.troopType,
        formation: m.formation,
        commanderPgId: m.commanderPgId,
        vice1PgId: m.vice1PgId,
        vice2PgId: m.vice2PgId,
        commanderTroops: m.commanderTroops,
        vice1Troops: m.vice1Troops,
        vice2Troops: m.vice2Troops,
        assignTroops: m.assignTroops,
      });
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#06090E]/82 p-2 backdrop-blur-sm sm:p-4">
      <div className="slg-frame slg-modal-shell flex max-h-[95vh] w-full max-w-6xl flex-col overflow-hidden rounded-[4px] border border-[#BDA06E]/60 bg-[#0E131B] shadow-2xl">
        {/* 상단 컴팩트 헤더 + 4탭 전환 */}
        <div
          className="relative overflow-hidden border-b border-[#BDA06E]/45 bg-[#121822] px-4 py-2.5"
          style={{
            backgroundImage: "url('/assets/scenes/barracks-muster-bg.jpg')",
            backgroundSize: "cover",
            backgroundPosition: "center 62%",
          }}
        >
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0B101A]/85 via-[#121926]/70 to-[#1B1510]/85" />
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Swords className="h-4 w-4 shrink-0 text-[#F0D395]" />
              <h2 className="text-sm font-black tracking-wider text-[#FFF7E2]">부대 편성실</h2>
              <div className="ml-2 flex items-center gap-1">
                {(
                  [
                    { id: "SQUAD", label: "부대 편성" },
                    { id: "TRAINING", label: "장수 육성" },
                    { id: "WAREHOUSE", label: "무장 창고" },
                    { id: "SPAR", label: "모의전" },
                  ] as const
                ).map((tab) => (
                    <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={viewMode === tab.id}
                    onClick={() => {
                      soundEngine.playClick();
                      setViewMode(tab.id);
                    }}
                    className={`rounded-[2px] border px-2.5 py-1 text-[11px] font-black transition ${
                      viewMode === tab.id
                        ? "border-[#F5D384] bg-gradient-to-b from-[#6A4E1D] to-[#443110] text-[#FFF8DC] shadow-[0_0_10px_rgba(245,211,132,0.35)]"
                        : "border-white/15 bg-black/45 text-slate-300 hover:border-[#C9A86A]/60 hover:text-white"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setGlossaryOpen(true);
                }}
                className="inline-flex items-center gap-1 rounded border border-amber-400/55 bg-amber-950/75 px-2.5 py-1 text-[11px] font-black text-amber-200 transition hover:bg-amber-900/85"
              >
                <BookOpen className="h-3.5 w-3.5" />
                전투 사전
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  onClose();
                }}
                aria-label="부대 편성실 닫기"
                className="rounded border border-[#BDA06E]/45 bg-black/50 p-1 text-[#E6CFA0] transition hover:bg-[#2B3746] hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>
        </div>

        <CombatGlossaryDrawer open={glossaryOpen} onClose={() => setGlossaryOpen(false)} />

        <div className="flex-1 overflow-y-auto p-3">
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
              onResetGeneralTactics={onResetGeneralTactics}
              onResearchBingfa={onResearchBingfa}
              onOpenTacticsCodex={onOpenTacticsCodex}
              onBack={() => setViewMode("SQUAD")}
            />
          ) : viewMode === "SPAR" ? (
            <TacticalSparPanel
              squadName={primarySquad?.name ?? "제1군"}
              troopType={primarySquad?.troopType ?? "SPEAR"}
              formation={primarySquad?.formation ?? "CRANE_WING"}
              troops={primarySquad?.troopsCount ?? 0}
              myMembers={primaryMembers}
              allGenerals={allGenerals}
              onOpenTraining={() => setViewMode("TRAINING")}
              onBack={() => setViewMode("SQUAD")}
            />
          ) : (
            <SquadEditorWorkspace
              player={player}
              squads={squads}
              generals={generals}
              isPending={isPending}
              onSaveSquad={onSaveSquad}
              onExecuteMultiSwap={handleMultiSwap}
              onOpenTrainingForGeneral={(pgId) => {
                setSelectedTrainingPgId(pgId);
                setViewMode("TRAINING");
              }}
              onUseStaminaItem={onUseStaminaItem}
            />
          )}
        </div>
      </div>
    </div>
  );
}
