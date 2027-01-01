"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeftRight,
  Flame,
  LayoutGrid,
  Sparkles,
  Swords,
  UserMinus,
  Users,
} from "lucide-react";
import type {
  PlayerEntity,
  PlayerGeneralEntity,
  SquadEntity,
} from "@/domain/entities/game-models";
import { resolveOfficialFormation } from "@/domain/services/cheongyeol-rules";
import {
  evaluateSquadMemberTroopChange,
  isNewbiePeriodActive,
  planQuickDistributeTroops,
  RECRUIT_FOOD_COST_PER_TROOP,
  RETIRE_FOOD_REFUND_RATIO,
  resolveSquadMemberTroops,
  type CrossSquadSwapMutation,
} from "@/domain/services/squad-member-troops-policy";
import {
  evaluateSquadSynergies,
  LEGACY_TO_OFFICIAL_FORMATION,
  recommendBestSynergySquad,
  type FormationType,
} from "@/domain/services/synergy-and-formation";
import { evaluateSquadTroopAptitude } from "@/domain/services/squad-aptitude-coach";
import { calculateSquadMaxTroopsBreakdown } from "@/domain/services/troop-capacity-policy";
import { TROOP_LABELS, type TroopType } from "@/domain/value-objects/troop-type";
import { resolveGeneralPortraitUrl } from "../assets/portrait-resolver";
import { soundEngine } from "../assets/sound-engine";
import { OfficialDeckPresetModal } from "./OfficialDeckPresetModal";
import { SquadAdvancedTroopServerPanel } from "./SquadAdvancedTroopServerPanel";
import { SquadFormationModal } from "./SquadFormationModal";
import { SquadGeneralPickerTray } from "./SquadGeneralPickerTray";
import { SquadOverviewSwapModal } from "./SquadOverviewSwapModal";
import { SquadSynergyPopover } from "./SquadSynergyPopover";

export interface SquadSavePayload {
  squadId: string;
  troopType: TroopType;
  formation: FormationType;
  commanderPgId: string | null;
  vice1PgId: string | null;
  vice2PgId: string | null;
  assignTroops: number;
  commanderTroops?: number;
  vice1Troops?: number;
  vice2Troops?: number;
  autoRefill?: boolean;
}

interface SquadEditorWorkspaceProps {
  readonly player: PlayerEntity;
  readonly squads: ReadonlyArray<SquadEntity>;
  readonly generals: ReadonlyArray<PlayerGeneralEntity>;
  readonly isPending: boolean;
  readonly onSaveSquad: (params: SquadSavePayload) => void;
  readonly onExecuteMultiSwap: (mutations: ReadonlyArray<CrossSquadSwapMutation>) => void;
  readonly onOpenTrainingForGeneral: (pgId: string) => void;
  readonly onUseStaminaItem?: (
    squadId: string,
    itemKind: "ROAST_CHICKEN" | "OMIZA_NORMAL" | "OMIZA_FINE"
  ) => void;
}

const FACTION_TAG: Record<"WEI" | "SHU" | "WU" | "QUN", { label: string; cls: string }> = {
  WEI: { label: "위", cls: "bg-sky-700/95 text-sky-100" },
  SHU: { label: "촉", cls: "bg-emerald-700/95 text-emerald-100" },
  WU: { label: "오", cls: "bg-rose-700/95 text-rose-100" },
  QUN: { label: "군", cls: "bg-amber-700/95 text-amber-100" },
};

const ALL_TROOPS: ReadonlyArray<TroopType> = ["CAVALRY", "SHIELD", "ARCHER", "SPEAR", "SIEGE"];

/**
 * MOD-02: 전체화면 4구역 부대 편성 워크스페이스
 * - 좌측: 부대 1~5 탭 + [전체보기] + [추천 편성]
 * - 중앙: 3인 대형 2:3 풀카드(개별 병력 · 체력 · B안 퇴진 확인 모달) + 좌측 [변경]
 * - 우측: 컴팩트 진형 미니맵(클릭 → 8대 진형 팝업) + 병력/병종 + 원형 시너지 엠블럼 2종
 * - 하단: [병력 분배 모드(3인 개별 슬라이더 · 빠른 분배 · 자동 보충)] ↔ [무장 선택 트레이(4축 필터)]
 */
export function SquadEditorWorkspace({
  player,
  squads,
  generals,
  isPending,
  onSaveSquad,
  onExecuteMultiSwap,
  onOpenTrainingForGeneral,
  onUseStaminaItem,
}: SquadEditorWorkspaceProps) {
  const [selectedId, setSelectedId] = useState<string>(squads[0]?.id ?? "");
  const current = squads.find((s) => s.id === selectedId) ?? squads[0] ?? null;

  const pgById = useMemo(() => new Map(generals.map((pg) => [pg.id, pg])), [generals]);
  const barracksLevel = player.buildings?.barracks ?? 1;
  const isNewbie = isNewbiePeriodActive(player.newbieShieldUntil);

  const [troopType, setTroopType] = useState<TroopType>(current?.troopType ?? "SPEAR");
  const [formation, setFormation] = useState<FormationType>(current?.formation ?? "CRANE_WING");
  const [slots, setSlots] = useState<[string | null, string | null, string | null]>([
    current?.commanderPgId ?? null,
    current?.vice1PgId ?? null,
    current?.vice2PgId ?? null,
  ]);
  const [memberTroops, setMemberTroops] = useState<[number, number, number]>([0, 0, 0]);
  const [autoRefill, setAutoRefill] = useState<boolean>(current?.autoRefill ?? true);
  const [bottomMode, setBottomMode] = useState<"TROOPS" | "PICKER">("TROOPS");
  const [pickingSlot, setPickingSlot] = useState<0 | 1 | 2>(0);
  const [dragOverSlot, setDragOverSlot] = useState<0 | 1 | 2 | null>(null);
  const [formationModalOpen, setFormationModalOpen] = useState(false);
  const [synergyModalOpen, setSynergyModalOpen] = useState(false);
  const [overviewModalOpen, setOverviewModalOpen] = useState(false);
  const [officialDeckModalOpen, setOfficialDeckModalOpen] = useState(false);
  const [retireConfirmSlot, setRetireConfirmSlot] = useState<0 | 1 | 2 | null>(null);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);

  // 선택된 부대 또는 서버 스냅샷이 갱신되면 로컬 편집 상태 동기화
  useEffect(() => {
    if (!current) return;
    const nextSlots: [string | null, string | null, string | null] = [
      current.commanderPgId ?? null,
      current.vice1PgId ?? null,
      current.vice2PgId ?? null,
    ];
    const capBd = calculateSquadMaxTroopsBreakdown({
      commanderPgId: nextSlots[0],
      vice1PgId: nextSlots[1],
      vice2PgId: nextSlots[2],
      generalsById: pgById,
      barracksLevel,
    });
    const resolved = resolveSquadMemberTroops({
      squad: current,
      caps: { commander: capBd.commanderMax, vice1: capBd.vice1Max, vice2: capBd.vice2Max },
    });
    setTroopType(current.troopType);
    setFormation(current.formation ?? "CRANE_WING");
    setSlots(nextSlots);
    setMemberTroops([resolved.commander, resolved.vice1, resolved.vice2]);
    setAutoRefill(current.autoRefill ?? true);
    setFeedbackError(null);
  }, [current, pgById, barracksLevel]);

  const slotGenerals = useMemo(
    () => slots.map((id) => (id ? pgById.get(id) ?? null : null)),
    [slots, pgById]
  );

  const capBreakdown = useMemo(
    () =>
      calculateSquadMaxTroopsBreakdown({
        commanderPgId: slots[0],
        vice1PgId: slots[1],
        vice2PgId: slots[2],
        generalsById: pgById,
        barracksLevel,
      }),
    [slots, pgById, barracksLevel]
  );

  const memberCaps: [number, number, number] = [
    capBreakdown.commanderMax,
    capBreakdown.vice1Max,
    capBreakdown.vice2Max,
  ];
  const totalAssigned = memberTroops[0] + memberTroops[1] + memberTroops[2];
  const totalMax = capBreakdown.totalMaxTroops;

  // 현재 서버 기준 이전 개별 병력 (실시간 예비병 변화량/가용 예비병 미리보기용)
  const serverPrevTroops = useMemo(() => {
    if (!current) return { commander: 0, vice1: 0, vice2: 0 };
    const prevBd = calculateSquadMaxTroopsBreakdown({
      commanderPgId: current.commanderPgId,
      vice1PgId: current.vice1PgId,
      vice2PgId: current.vice2PgId,
      generalsById: pgById,
      barracksLevel,
    });
    return resolveSquadMemberTroops({
      squad: current,
      caps: { commander: prevBd.commanderMax, vice1: prevBd.vice1Max, vice2: prevBd.vice2Max },
    });
  }, [current, pgById, barracksLevel]);

  const liveChangePreview = useMemo(() => {
    if (!current) return null;
    return evaluateSquadMemberTroopChange({
      prevSlots: [current.commanderPgId, current.vice1PgId, current.vice2PgId],
      nextSlots: slots,
      prevTroops: serverPrevTroops,
      desiredTroops: {
        commander: memberTroops[0],
        vice1: memberTroops[1],
        vice2: memberTroops[2],
      },
      nextCaps: {
        commander: memberCaps[0],
        vice1: memberCaps[1],
        vice2: memberCaps[2],
      },
      currentReserve: player.reserveTroops,
      maxReserve: player.maxReserveTroops,
      isNewbiePeriod: isNewbie,
    });
  }, [current, slots, serverPrevTroops, memberTroops, memberCaps, player.reserveTroops, player.maxReserveTroops, isNewbie]);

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

  const aptitudeReport = useMemo(
    () => evaluateSquadTroopAptitude({ slotGenerals, currentTroop: troopType }),
    [slotGenerals, troopType]
  );

  const otherSquadOwnerByPgId = useMemo(() => {
    const map = new Map<string, string>();
    for (const sq of squads) {
      if (current && sq.id === current.id) continue;
      const idx = squads.indexOf(sq) + 1;
      for (const id of [sq.commanderPgId, sq.vice1PgId, sq.vice2PgId]) {
        if (id) map.set(id, `부대 ${idx}`);
      }
    }
    return map;
  }, [squads, current]);

  const currentSquadIds = useMemo(
    () => new Set(slots.filter((id): id is string => Boolean(id))),
    [slots]
  );

  if (!current) return null;
  const isLocked = current.status !== "IDLE";
  const officialFormation = resolveOfficialFormation(
    LEGACY_TO_OFFICIAL_FORMATION[formation] ?? "LINE"
  );

  const commitSave = (overrides?: Partial<SquadSavePayload>) => {
    const nextSlots: [string | null, string | null, string | null] = [
      overrides?.commanderPgId !== undefined ? overrides.commanderPgId : slots[0],
      overrides?.vice1PgId !== undefined ? overrides.vice1PgId : slots[1],
      overrides?.vice2PgId !== undefined ? overrides.vice2PgId : slots[2],
    ];
    const cT = overrides?.commanderTroops ?? memberTroops[0];
    const v1T = overrides?.vice1Troops ?? memberTroops[1];
    const v2T = overrides?.vice2Troops ?? memberTroops[2];
    const sum = cT + v1T + v2T;

    setFeedbackError(null);
    onSaveSquad({
      squadId: current.id,
      troopType: overrides?.troopType ?? troopType,
      formation: overrides?.formation ?? formation,
      commanderPgId: nextSlots[0],
      vice1PgId: nextSlots[1],
      vice2PgId: nextSlots[2],
      commanderTroops: cT,
      vice1Troops: v1T,
      vice2Troops: v2T,
      assignTroops: sum,
      autoRefill: overrides?.autoRefill ?? autoRefill,
    });
  };

  const serverTroopArr: [number, number, number] = [
    serverPrevTroops.commander,
    serverPrevTroops.vice1,
    serverPrevTroops.vice2,
  ];
  const stagedDeltas: [number, number, number] = [
    memberTroops[0] - serverTroopArr[0],
    memberTroops[1] - serverTroopArr[1],
    memberTroops[2] - serverTroopArr[2],
  ];
  const hasPendingTroopChange =
    stagedDeltas[0] !== 0 || stagedDeltas[1] !== 0 || stagedDeltas[2] !== 0;

  /** 빠른 분배: 즉시 확정 저장하지 않고, 풀 분배 시 슬라이더/예비병 미리보기만 계산해 표시 (병력 분배 클릭 시 확정) */
  const handleQuickDistribute = () => {
    if (isLocked || isPending) return;
    soundEngine.playClick();
    const plan = planQuickDistributeTroops({
      currentTroops: {
        commander: serverTroopArr[0],
        vice1: serverTroopArr[1],
        vice2: serverTroopArr[2],
      },
      caps: {
        commander: memberCaps[0],
        vice1: memberCaps[1],
        vice2: memberCaps[2],
      },
      availableReserve: player.reserveTroops,
    });
    setMemberTroops([
      plan.nextTroops.commander,
      plan.nextTroops.vice1,
      plan.nextTroops.vice2,
    ]);
    setFeedbackError(null);
  };

  const handleConfirmRetire = (slotIdx: 0 | 1 | 2) => {
    soundEngine.playClick();
    const nextSlots: [string | null, string | null, string | null] = [...slots];
    const nextTroops: [number, number, number] = [...memberTroops];
    nextSlots[slotIdx] = null;
    nextTroops[slotIdx] = 0;
    setSlots(nextSlots);
    setMemberTroops(nextTroops);
    setRetireConfirmSlot(null);
    setPickingSlot(slotIdx);
    setBottomMode("PICKER");
    commitSave({
      commanderPgId: nextSlots[0],
      vice1PgId: nextSlots[1],
      vice2PgId: nextSlots[2],
      commanderTroops: nextTroops[0],
      vice1Troops: nextTroops[1],
      vice2Troops: nextTroops[2],
    });
  };

  const handlePickGeneral = (pgId: string, targetSlot?: 0 | 1 | 2) => {
    if (isLocked) return;
    const slotToFill = targetSlot ?? pickingSlot;
    const nextSlots: [string | null, string | null, string | null] = [...slots];
    nextSlots[slotToFill] = pgId;
    const nextBd = calculateSquadMaxTroopsBreakdown({
      commanderPgId: nextSlots[0],
      vice1PgId: nextSlots[1],
      vice2PgId: nextSlots[2],
      generalsById: pgById,
      barracksLevel,
    });
    const nextCapsArr = [nextBd.commanderMax, nextBd.vice1Max, nextBd.vice2Max];
    const nextTroops: [number, number, number] = [...memberTroops];
    if (nextTroops[slotToFill] === 0 && nextCapsArr[slotToFill]! > 0 && player.reserveTroops > 0) {
      nextTroops[slotToFill] = 1;
    } else {
      nextTroops[slotToFill] = Math.min(nextTroops[slotToFill]!, nextCapsArr[slotToFill]!);
    }

    setSlots(nextSlots);
    setMemberTroops(nextTroops);
    commitSave({
      commanderPgId: nextSlots[0],
      vice1PgId: nextSlots[1],
      vice2PgId: nextSlots[2],
      commanderTroops: nextTroops[0],
      vice1Troops: nextTroops[1],
      vice2Troops: nextTroops[2],
    });

    const nextEmpty = nextSlots.findIndex((id) => !id);
    if (nextEmpty >= 0) {
      setPickingSlot(nextEmpty as 0 | 1 | 2);
    }
  };

  const handleAutoRecommend = () => {
    if (isLocked || generals.length === 0) return;
    soundEngine.playClick();
    const availableGenerals = generals.filter((g) => !otherSquadOwnerByPgId.has(g.id));
    const best = recommendBestSynergySquad({
      ownedGenerals: availableGenerals.length > 0 ? availableGenerals : generals,
      preferredTroop: troopType,
    });
    if (!best) return;
    const nextSlots: [string | null, string | null, string | null] = [
      best.commanderPgId || null,
      best.vice1PgId || null,
      best.vice2PgId || null,
    ];
    const nextBd = calculateSquadMaxTroopsBreakdown({
      commanderPgId: nextSlots[0],
      vice1PgId: nextSlots[1],
      vice2PgId: nextSlots[2],
      generalsById: pgById,
      barracksLevel,
    });
    const plan = planQuickDistributeTroops({
      currentTroops: { commander: 0, vice1: 0, vice2: 0 },
      caps: { commander: nextBd.commanderMax, vice1: nextBd.vice1Max, vice2: nextBd.vice2Max },
      availableReserve: Math.max(0, player.reserveTroops + (isNewbie ? current.troopsCount : 0)),
    });
    setTroopType(best.bestTroopType);
    setSlots(nextSlots);
    setMemberTroops([plan.nextTroops.commander, plan.nextTroops.vice1, plan.nextTroops.vice2]);
    commitSave({
      troopType: best.bestTroopType,
      commanderPgId: nextSlots[0],
      vice1PgId: nextSlots[1],
      vice2PgId: nextSlots[2],
      commanderTroops: plan.nextTroops.commander,
      vice1Troops: plan.nextTroops.vice1,
      vice2Troops: plan.nextTroops.vice2,
    });
  };

  const handleApplyOfficialDeck = (preset: {
    readonly slots: readonly [string | null, string | null, string | null];
    readonly troopType: TroopType;
  }) => {
    if (isLocked) return;
    const nextSlots: [string | null, string | null, string | null] = [
      preset.slots[0],
      preset.slots[1],
      preset.slots[2],
    ];
    const nextBd = calculateSquadMaxTroopsBreakdown({
      commanderPgId: nextSlots[0],
      vice1PgId: nextSlots[1],
      vice2PgId: nextSlots[2],
      generalsById: pgById,
      barracksLevel,
    });
    const plan = planQuickDistributeTroops({
      currentTroops: { commander: 0, vice1: 0, vice2: 0 },
      caps: { commander: nextBd.commanderMax, vice1: nextBd.vice1Max, vice2: nextBd.vice2Max },
      availableReserve: Math.max(0, player.reserveTroops + (isNewbie ? current.troopsCount : 0)),
    });
    setTroopType(preset.troopType);
    setSlots(nextSlots);
    setMemberTroops([plan.nextTroops.commander, plan.nextTroops.vice1, plan.nextTroops.vice2]);
    commitSave({
      troopType: preset.troopType,
      commanderPgId: nextSlots[0],
      vice1PgId: nextSlots[1],
      vice2PgId: nextSlots[2],
      commanderTroops: plan.nextTroops.commander,
      vice1Troops: plan.nextTroops.vice1,
      vice2Troops: plan.nextTroops.vice2,
    });
  };

  const factionCounts = new Map<string, number>();
  for (const pg of slotGenerals) {
    if (pg) factionCounts.set(pg.general.faction, (factionCounts.get(pg.general.faction) ?? 0) + 1);
  }
  const hasFactionBonus = Array.from(factionCounts.values()).some((cnt) => cnt >= 2);
  const hasTroopBonus = slotGenerals.filter(Boolean).length >= 3;

  return (
    <div className="flex flex-col gap-2.5">
      {/* 메인 상단 3열: [좌 부대 1~5 레일] + [중 3인 풀카드] + [우 진형 미니맵·요약·시너지] */}
      <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-[152px_1fr_248px]">
        {/* 1) 좌측 부대 1~5 탭 레일 + 전체보기 / 추천 편성 */}
        <div className="flex flex-col justify-between gap-2 rounded-[4px] border border-[#C9A86A]/35 bg-[#11161F]/95 p-2">
          <div className="flex gap-1.5 overflow-x-auto lg:flex-col">
            {squads.map((sq, idx) => {
              const active = sq.id === current.id;
              return (
                <button
                  key={sq.id}
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setSelectedId(sq.id);
                    setBottomMode("TROOPS");
                  }}
                  className={`flex shrink-0 items-center justify-between rounded-[3px] border px-2.5 py-2 text-left transition ${
                    active
                      ? "border-[#E6C47E] bg-gradient-to-r from-[#D9C79E] to-[#B79D6B] text-[#1A140A] shadow"
                      : "border-[#2D3848] bg-[#171E2A] text-[#C8D4E3] hover:border-[#C9A86A]/60"
                  }`}
                >
                  <span className="text-xs font-black">부대 {idx + 1}</span>
                  <span
                    className={`rounded px-1 py-px text-[9.5px] font-bold ${
                      sq.status === "MARCHING"
                        ? "bg-rose-900/90 text-rose-100"
                        : active
                          ? "bg-black/20 text-[#1A140A]"
                          : "bg-black/40 text-amber-300"
                    }`}
                  >
                    {sq.status === "MARCHING" ? "출정" : TROOP_LABELS[sq.troopType]}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-2 gap-1.5 lg:grid-cols-1">
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setOverviewModalOpen(true);
              }}
              className="flex items-center justify-center gap-1.5 rounded-[3px] border border-[#C9A86A]/55 bg-[#1A2230] px-2 py-1.5 text-[11px] font-black text-[#F3DFA8] transition hover:bg-[#253042]"
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              전체보기
            </button>
            <button
              type="button"
              disabled={isLocked || isPending}
              onClick={handleAutoRecommend}
              className="flex items-center justify-center gap-1.5 rounded-[3px] border border-emerald-500/50 bg-emerald-950/50 px-2 py-1.5 text-[11px] font-black text-emerald-200 transition hover:bg-emerald-900/60 disabled:opacity-40"
            >
              <Sparkles className="h-3.5 w-3.5" />
              추천 편성
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setOfficialDeckModalOpen(true);
              }}
              className="col-span-2 flex items-center justify-center gap-1.5 rounded-[3px] border border-amber-400/55 bg-amber-950/50 px-2 py-1.5 text-[11px] font-black text-amber-200 transition hover:bg-amber-900/60 lg:col-span-1"
            >
              <Sparkles className="h-3.5 w-3.5" />
              공식 7대덱
            </button>
            {onUseStaminaItem && (
              <div className="col-span-2 grid grid-cols-2 gap-1 lg:col-span-1">
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => {
                    soundEngine.playClick();
                    onUseStaminaItem(current.id, "ROAST_CHICKEN");
                  }}
                  title="30레벨 미만 부대 전원 체력 +60 (실서버 DB 반영)"
                  className="rounded-[3px] border border-orange-400/55 bg-orange-950/50 px-1.5 py-1 text-[10px] font-black text-orange-200 hover:bg-orange-900/60 disabled:opacity-40"
                >
                  🍗 닭구이
                </button>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => {
                    soundEngine.playClick();
                    onUseStaminaItem(current.id, "OMIZA_FINE");
                  }}
                  title="청낭 정품 오미자 +60 (일 최대 3회 · 실서버 DB 반영)"
                  className="rounded-[3px] border border-teal-400/55 bg-teal-950/50 px-1.5 py-1 text-[10px] font-black text-teal-200 hover:bg-teal-900/60 disabled:opacity-40"
                >
                  💊 오미자
                </button>
              </div>
            )}
          </div>
        </div>

        {/* 2) 중앙 3인 2:3 대형 무장 풀카드 + 좌측 세로 [변경] 버튼 */}
        <div className="flex items-stretch gap-2">
          <div className="flex w-9 shrink-0 flex-col gap-1.5">
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setOverviewModalOpen(true);
              }}
              title="5개 부대 일괄 장수 변경"
              className="flex flex-1 flex-col items-center justify-center gap-1 rounded-[3px] border border-[#C9A86A]/55 bg-[#18202C] text-[10px] font-black text-[#E9D19C] transition hover:border-[#F5DFA4] hover:bg-[#242F40]"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
              <span className="[writing-mode:vertical-rl]">변경</span>
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setBottomMode((m) => (m === "PICKER" ? "TROOPS" : "PICKER"));
              }}
              title="무장 선택 트레이 열기"
              className="flex flex-1 flex-col items-center justify-center gap-1 rounded-[3px] border border-[#4A5B6E]/60 bg-[#151C26] text-[10px] font-black text-[#C4D1E0] transition hover:border-[#C9A86A]"
            >
              <Users className="h-3.5 w-3.5" />
              <span className="[writing-mode:vertical-rl]">무장</span>
            </button>
          </div>

          <div className="grid flex-1 grid-cols-3 gap-2">
            {([0, 1, 2] as const).map((slotIdx) => {
              const pg = slotGenerals[slotIdx];
              const portrait = pg ? resolveGeneralPortraitUrl(pg.general) : null;
              const isPickingThis = bottomMode === "PICKER" && pickingSlot === slotIdx;
              const slotLabel = slotIdx === 0 ? "주장" : `부장 ${slotIdx}`;

              if (!pg) {
                return (
                  <button
                    key={slotIdx}
                    type="button"
                    disabled={isLocked}
                    onClick={() => {
                      soundEngine.playClick();
                      setPickingSlot(slotIdx);
                      setBottomMode("PICKER");
                    }}
                    onDragOver={(e) => {
                      if (isLocked) return;
                      e.preventDefault();
                      setDragOverSlot(slotIdx);
                    }}
                    onDragLeave={() => setDragOverSlot(null)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragOverSlot(null);
                      const draggedPgId = e.dataTransfer.getData("text/posmul-pg-id");
                      if (draggedPgId) handlePickGeneral(draggedPgId, slotIdx);
                    }}
                    className={`flex min-h-[270px] flex-col items-center justify-center gap-2 rounded-[5px] border-2 border-dashed transition ${
                      dragOverSlot === slotIdx
                        ? "scale-[1.01] border-[#FFE29A] bg-[#362A14]/90 text-[#FFF0B8] shadow-[0_0_18px_rgba(245,214,142,0.4)]"
                        : isPickingThis
                          ? "border-[#F5D68E] bg-[#262013]/85 text-[#FFE7A8]"
                          : "border-[#3B4A5D] bg-[#121821]/85 text-[#8899AE] hover:border-[#C9A86A]/70 hover:text-[#E7D4A8]"
                    }`}
                  >
                    <span className="text-3xl font-light leading-none">+</span>
                    <span className="text-xs font-black">미출전 ({slotLabel})</span>
                    <span className="text-[10px] opacity-75">클릭 또는 드래그해 배치</span>
                  </button>
                );
              }

              const factionInfo = FACTION_TAG[pg.general.faction];
              const apt = pg.general.aptitudes[troopType] ?? "B";
              const deltaVal = stagedDeltas[slotIdx]!;

              return (
                <div
                  key={slotIdx}
                  onClick={() => {
                    if (isLocked) return;
                    soundEngine.playClick();
                    setPickingSlot(slotIdx);
                    setBottomMode("PICKER");
                  }}
                  onDragOver={(e) => {
                    if (isLocked) return;
                    e.preventDefault();
                    setDragOverSlot(slotIdx);
                  }}
                  onDragLeave={() => setDragOverSlot(null)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOverSlot(null);
                    const draggedPgId = e.dataTransfer.getData("text/posmul-pg-id");
                    if (draggedPgId) handlePickGeneral(draggedPgId, slotIdx);
                  }}
                  className={`group relative min-h-[270px] cursor-pointer overflow-hidden rounded-[5px] border-2 transition ${
                    dragOverSlot === slotIdx
                      ? "scale-[1.01] border-[#FFE29A] shadow-[0_0_18px_rgba(245,214,142,0.45)]"
                      : isPickingThis
                        ? "border-[#FFE19E] shadow-[0_0_16px_rgba(230,196,126,0.35)]"
                        : slotIdx === 0
                          ? "border-[#D7B36D]/85 hover:border-[#FFE19E]"
                          : "border-[#63748A]/75 hover:border-[#D7B36D]"
                  }`}
                >
                  <div
                    className="absolute inset-0 bg-[#1B2430] bg-cover bg-top transition-transform duration-300 group-hover:scale-[1.03]"
                    style={portrait ? { backgroundImage: `url("${portrait}")` } : undefined}
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0A0E14] via-[#0A0E14]/25 to-black/35" />

                  {/* 좌상단 진영 + 슬롯 */}
                  <div className="absolute left-1.5 top-1.5 flex items-center gap-1">
                    <span className={`rounded px-1.5 py-0.5 text-[10px] font-black ${factionInfo.cls}`}>
                      {factionInfo.label}
                    </span>
                    <span className="rounded bg-black/75 px-1.5 py-0.5 text-[9.5px] font-bold text-[#F3DFA8]">
                      {slotLabel}
                    </span>
                  </div>

                  {/* 우상단 적성 + 퇴진 버튼 */}
                  <div className="absolute right-1.5 top-1.5 flex items-center gap-1">
                    <span className="rounded bg-black/80 px-1.5 py-0.5 font-mono text-[10px] font-black text-amber-300">
                      {TROOP_LABELS[troopType]} {apt}
                    </span>
                    {!isLocked && (
                      <button
                        type="button"
                        title="무장 퇴진"
                        onClick={(e) => {
                          e.stopPropagation();
                          soundEngine.playClick();
                          setRetireConfirmSlot(slotIdx);
                        }}
                        className="rounded bg-rose-950/90 p-1 text-rose-200 transition hover:bg-rose-700 hover:text-white"
                      >
                        <UserMinus className="h-3 w-3" />
                      </button>
                    )}
                  </div>

                  {/* 하단 무장명 · 개별 병력 · 체력 */}
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/95 via-black/85 to-transparent p-2.5">
                    <div className="flex items-baseline justify-between gap-1">
                      <div className="truncate text-sm font-black text-[#FFF5DC]">
                        <span className="mr-1 font-mono text-xs text-[#F5C96B]">{pg.level}</span>
                        {pg.general.name}
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          soundEngine.playClick();
                          onOpenTrainingForGeneral(pg.id);
                        }}
                        className="shrink-0 rounded border border-[#C9A86A]/55 bg-[#241C10]/90 px-1.5 py-0.5 text-[9.5px] font-bold text-[#F5DFA4] hover:bg-[#3A2D18]"
                      >
                        육성
                      </button>
                    </div>
                    <div className="mt-1.5 space-y-0.5 font-mono text-[11px]">
                      <div className="flex items-center justify-between text-[#E3EAF3]">
                        <span className="text-[#9FB0C4]">병력</span>
                        <span className="font-bold text-[#FFF3D1]">
                          {serverTroopArr[slotIdx]!.toLocaleString()}/{memberCaps[slotIdx]!.toLocaleString()}
                          {deltaVal !== 0 && (
                            <span className={`ml-1 text-[10px] ${deltaVal > 0 ? "text-emerald-300" : "text-rose-300"}`}>
                              ({deltaVal > 0 ? `+${deltaVal.toLocaleString()}` : deltaVal.toLocaleString()})
                            </span>
                          )}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[#E3EAF3]">
                        <span className="text-[#9FB0C4]">체력</span>
                        <span className={pg.stamina < 20 ? "font-bold text-rose-300" : "font-bold text-sky-300"}>
                          {pg.stamina}/100
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* 3) 우측 상단: 컴팩트 진형 미니맵 + 병력/병종 + 원형 시너지 엠블럼 2종 */}
        <div className="flex flex-col justify-between gap-2.5 rounded-[4px] border border-[#C9A86A]/45 bg-[#121822]/95 p-2.5">
          {/* 컴팩트 진형 미니맵 (클릭 시 8대 진형 팝업 오픈) */}
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setFormationModalOpen(true);
            }}
            className="group rounded-[4px] border border-[#C9A86A]/55 bg-gradient-to-b from-[#1E2735] to-[#131923] p-2 text-left transition hover:border-[#F7DDA0]"
          >
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-xs font-black text-[#F5DFA4]">{officialFormation.name}</span>
              <span className="rounded bg-black/50 px-1.5 py-0.5 text-[9.5px] font-bold text-amber-200 group-hover:bg-[#3A2D15]">
                진형 변경
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1">
              {(["FRONT", "BACK"] as const).flatMap((row) =>
                ([0, 1, 2] as const).map((col) => {
                  const sIdx = officialFormation.slots.findIndex((s) => s.row === row && s.col === col);
                  const pg = sIdx >= 0 ? slotGenerals[sIdx] : null;
                  const pUrl = pg ? resolveGeneralPortraitUrl(pg.general) : null;
                  return (
                    <div
                      key={`${row}-${col}`}
                      className={`flex h-9 items-center justify-center rounded border ${
                        sIdx >= 0
                          ? "border-[#C9A86A]/65 bg-[#202836]"
                          : "border-dashed border-slate-700/40 bg-[#0E131B]/50"
                      }`}
                    >
                      {sIdx >= 0 ? (
                        <div className="h-7 w-7 overflow-hidden rounded-full border border-[#E6C47E]/80 bg-[#1B2430]">
                          {pUrl ? (
                            <div
                              className="h-full w-full bg-cover bg-top"
                              style={{ backgroundImage: `url("${pUrl}")` }}
                            />
                          ) : (
                            <span className="flex h-full w-full items-center justify-center text-[9px] font-bold text-slate-400">
                              +
                            </span>
                          )}
                        </div>
                      ) : null}
                    </div>
                  );
                })
              )}
            </div>
          </button>

          {/* 병력 · 병종 전환 */}
          <div className="space-y-2 border-y border-white/10 py-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[#9FB0C4]">부대 병력</span>
              <span className="font-mono font-black text-[#FFF4D2]">
                {totalAssigned.toLocaleString()}/{totalMax.toLocaleString()}
              </span>
            </div>
            <div>
              <div className="mb-1 flex items-center justify-between text-[10.5px]">
                <span className="text-[#9FB0C4]">병종 선택</span>
                <span className="font-bold text-amber-200">{aptitudeReport.statusLabel}</span>
              </div>
              <div className="grid grid-cols-5 gap-1">
                {ALL_TROOPS.map((t) => (
                  <button
                    key={t}
                    type="button"
                    disabled={isLocked || isPending}
                    onClick={() => {
                      soundEngine.playClick();
                      setTroopType(t);
                      commitSave({ troopType: t });
                    }}
                    className={`rounded border py-1 text-[10px] font-black transition ${
                      troopType === t
                        ? "border-[#F0CE84] bg-[#3A2D15] text-[#FFEAB0]"
                        : "border-slate-700 bg-[#171E2A] text-slate-300 hover:border-[#C9A86A]/60"
                    }`}
                  >
                    {TROOP_LABELS[t]}
                  </button>
                ))}
              </div>
            </div>
            {current && (
              <SquadAdvancedTroopServerPanel
                player={player}
                squadId={current.id}
                troopType={troopType}
                slotGenerals={slotGenerals}
                disabled={isLocked || isPending}
              />
            )}
          </div>

          {/* 원형 황금 시너지 엠블럼 2종 (클릭 시 조합 보너스 팝업) */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setSynergyModalOpen(true);
              }}
              className="flex items-center gap-2 rounded-[4px] border border-[#C9A86A]/45 bg-[#18202C] px-2 py-1.5 transition hover:border-[#F5DFA4]"
            >
              <span
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border ${
                  hasTroopBonus
                    ? "border-[#F2CC7B] bg-[#3C2D12] text-[#FFE29A]"
                    : "border-slate-600 bg-slate-800 text-slate-500"
                }`}
              >
                <Swords className="h-3.5 w-3.5" />
              </span>
              <span className={`text-[11px] font-black ${hasTroopBonus ? "text-[#F5DFA4]" : "text-slate-400"}`}>
                {hasTroopBonus ? "활성화" : "미활성화"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setSynergyModalOpen(true);
              }}
              className="flex items-center gap-2 rounded-[4px] border border-[#C9A86A]/45 bg-[#18202C] px-2 py-1.5 transition hover:border-[#F5DFA4]"
            >
              <span
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border ${
                  hasFactionBonus
                    ? "border-[#F2CC7B] bg-[#3C2D12] text-[#FFE29A]"
                    : "border-slate-600 bg-slate-800 text-slate-500"
                }`}
              >
                <Flame className="h-3.5 w-3.5" />
              </span>
              <span className={`text-[11px] font-black ${hasFactionBonus ? "text-[#F5DFA4]" : "text-slate-400"}`}>
                {hasFactionBonus ? "활성화" : "미활성화"}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* 4) 하단 영역: [병력 분배 모드(3인 개별 슬라이더)] ↔ [무장 선택 트레이(4축 필터)] */}
      {bottomMode === "PICKER" ? (
        <SquadGeneralPickerTray
          generals={generals}
          currentSquadIds={currentSquadIds}
          otherSquadOwnerByPgId={otherSquadOwnerByPgId}
          activeTroopType={troopType}
          pickingSlotLabel={pickingSlot === 0 ? "주장" : `부장 ${pickingSlot}`}
          onPickGeneral={handlePickGeneral}
          onSwitchToTroopDistribute={() => setBottomMode("TROOPS")}
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 rounded-[4px] border border-[#C9A86A]/45 bg-[#12171F]/95 p-3 lg:grid-cols-[1fr_270px]">
          {/* 좌측: 3명 장수별 개별 병력 슬라이더 3줄 */}
          <div className="space-y-2">
            {([0, 1, 2] as const).map((slotIdx) => {
              const pg = slotGenerals[slotIdx];
              const cap = memberCaps[slotIdx]!;
              const val = memberTroops[slotIdx]!;
              const portrait = pg ? resolveGeneralPortraitUrl(pg.general) : null;
              return (
                <div key={slotIdx} className="flex items-center gap-2.5">
                  <div className="h-8 w-8 shrink-0 overflow-hidden rounded-[3px] border border-[#C9A86A]/65 bg-[#1C2430]">
                    {portrait ? (
                      <div
                        className="h-full w-full bg-cover bg-top"
                        style={{ backgroundImage: `url("${portrait}")` }}
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-[10px] text-slate-500">
                        -
                      </div>
                    )}
                  </div>
                  <div className="w-28 shrink-0 font-mono text-[11px] font-bold text-[#F2E7CE]">
                    {pg ? (
                      <>
                        <span>{val.toLocaleString()}</span>
                        {stagedDeltas[slotIdx]! !== 0 ? (
                          <span className={`ml-1 text-[10px] ${stagedDeltas[slotIdx]! > 0 ? "text-emerald-300" : "text-rose-300"}`}>
                            ({stagedDeltas[slotIdx]! > 0 ? `+${stagedDeltas[slotIdx]!.toLocaleString()}` : stagedDeltas[slotIdx]!.toLocaleString()})
                          </span>
                        ) : (
                          <span className="text-[10px] text-[#9FB0C4]">/{cap.toLocaleString()}</span>
                        )}
                      </>
                    ) : "미출전"}
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(0, cap)}
                    step={10}
                    disabled={!pg || isLocked || isPending}
                    value={val}
                    onChange={(e) => {
                      const nextVal = Number(e.target.value);
                      const nextArr: [number, number, number] = [...memberTroops];
                      nextArr[slotIdx] = Math.min(cap, Math.max(0, nextVal));
                      setMemberTroops(nextArr);
                    }}
                    className="h-1.5 flex-1 cursor-pointer accent-[#DFC186] disabled:opacity-35"
                  />
                </div>
              );
            })}
            {(feedbackError || (liveChangePreview && !liveChangePreview.ok)) && (
              <p className="text-[11px] font-bold text-rose-300">
                {feedbackError ?? liveChangePreview?.error}
              </p>
            )}
          </div>

          {/* 우측: 예비병 · 귀환 시 자동 보충 · [빠른 분배] · [병력 분배] */}
          <div className="flex flex-col justify-between gap-2 border-t border-white/10 pt-2 lg:border-l lg:border-t-0 lg:pl-3 lg:pt-0">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-mono font-bold text-[#F5DFA4]">
                예비병 {(liveChangePreview?.ok ? liveChangePreview.newReserve : player.reserveTroops).toLocaleString()}
                /{player.maxReserveTroops.toLocaleString()}
              </span>
              <label className="flex cursor-pointer items-center gap-1.5 text-[#C8D4E3]">
                <input
                  type="checkbox"
                  checked={autoRefill}
                  disabled={isLocked || isPending}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setAutoRefill(checked);
                    commitSave({ autoRefill: checked });
                  }}
                  className="h-3.5 w-3.5 accent-[#DFC186]"
                />
                <span>귀환 시 자동 보충</span>
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={isLocked || isPending || totalMax <= 0}
                onClick={handleQuickDistribute}
                className="rounded-[3px] border border-[#E6C47E] bg-gradient-to-b from-[#EFE3C8] to-[#D1BC90] py-2 text-xs font-black text-[#1B1408] shadow transition hover:brightness-105 disabled:opacity-40"
              >
                빠른 분배
              </button>
              <button
                type="button"
                disabled={isLocked || isPending || !hasPendingTroopChange || Boolean(liveChangePreview && !liveChangePreview.ok)}
                onClick={() => {
                  soundEngine.playClick();
                  commitSave();
                }}
                className={`rounded-[3px] border py-2 text-xs font-black transition disabled:opacity-40 ${
                  hasPendingTroopChange
                    ? "border-[#FFE29A] bg-gradient-to-b from-[#C7A055] to-[#987432] text-[#1B1408] shadow-[0_0_12px_rgba(230,196,126,0.45)] hover:brightness-110"
                    : "border-[#C9A86A]/75 bg-[#2A2215] text-[#F5DFA4] hover:bg-[#3B301E]"
                }`}
              >
                {hasPendingTroopChange ? "병력 분배 확정" : "병력 분배"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* B안 무장 퇴진 확인 모달 */}
      {retireConfirmSlot !== null && (() => {
        const targetPg = slotGenerals[retireConfirmSlot];
        const carried = memberTroops[retireConfirmSlot] ?? 0;
        const expectedFoodRefund = Math.floor(
          carried * RECRUIT_FOOD_COST_PER_TROOP * RETIRE_FOOD_REFUND_RATIO
        );
        return (
          <div
            className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm"
            onClick={() => setRetireConfirmSlot(null)}
          >
            <div
              className="w-full max-w-md rounded-[6px] border border-[#C9A86A]/75 bg-gradient-to-b from-[#232A36] to-[#141922] p-5 text-center shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="text-base font-black text-[#F5DFA4]">알림</h3>
              <p className="mt-3 text-xs leading-relaxed text-[#E3EAF3]">
                {isNewbie ? (
                  <>
                    초보자 보호 기간 중입니다.{" "}
                    <strong className="text-[#FFE29A]">{targetPg?.general.name}</strong> 무장을
                    퇴진하면 배치된 병력{" "}
                    <strong className="text-emerald-300">{carried.toLocaleString()}명</strong>이
                    예비병으로 100% 반환됩니다.
                  </>
                ) : (
                  <>
                    초보자 기간이 아닐 때, 무장을 퇴진하면 예비병이 반환되지 않으며, 징병에 사용된
                    군량의 <strong className="text-rose-300">80%</strong>가 반환됩니다.
                    {carried > 0 && (
                      <span className="mt-1.5 block font-mono text-[11px] text-amber-200">
                        (퇴진 병력 {carried.toLocaleString()}명 → 식량 +{expectedFoodRefund.toLocaleString()} 반환)
                      </span>
                    )}
                  </>
                )}
              </p>
              <div className="mt-5 grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setRetireConfirmSlot(null)}
                  className="rounded-[3px] border border-slate-500/60 bg-slate-800/90 py-2 text-xs font-black text-slate-100 hover:bg-slate-700"
                >
                  취소
                </button>
                <button
                  type="button"
                  onClick={() => handleConfirmRetire(retireConfirmSlot)}
                  className="rounded-[3px] border border-[#E6C47E] bg-gradient-to-b from-[#C7A055] to-[#987432] py-2 text-xs font-black text-[#1B1408] hover:brightness-110"
                >
                  확인
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* 8대 진형 선택 팝업 */}
      {formationModalOpen && (
        <SquadFormationModal
          formation={formation}
          slotGenerals={slotGenerals}
          onChangeFormation={(f) => {
            setFormation(f);
            commitSave({ formation: f });
          }}
          onSelectSlot={(idx) => {
            setPickingSlot(idx);
            setBottomMode("PICKER");
          }}
          onClose={() => setFormationModalOpen(false)}
        />
      )}

      {/* 조합 보너스 팝업 */}
      {synergyModalOpen && (
        <SquadSynergyPopover
          troopType={troopType}
          slotGenerals={slotGenerals}
          activeSynergies={activeSynergies}
          aptitudeLabel={aptitudeReport.statusLabel}
          onClose={() => setSynergyModalOpen(false)}
        />
      )}

      {/* 5×3 부대 일괄 스왑 보드 */}
      {overviewModalOpen && (
        <SquadOverviewSwapModal
          squads={squads}
          generalsById={pgById}
          barracksLevel={barracksLevel}
          isPending={isPending}
          onExecuteSwap={(mutations) => {
            onExecuteMultiSwap(mutations);
          }}
          onClose={() => setOverviewModalOpen(false)}
        />
      )}

      {/* 천하결전 S1 공식 인기 부대 조합 7선 도감 */}
      <OfficialDeckPresetModal
        open={officialDeckModalOpen}
        generals={generals}
        isLocked={isLocked}
        onApplyDeck={handleApplyOfficialDeck}
        onClose={() => setOfficialDeckModalOpen(false)}
      />
    </div>
  );
}
