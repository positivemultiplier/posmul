"use client";

import { useEffect, useMemo, useState } from "react";
import { BookMarked, BookOpen, Crown, RotateCcw, Sparkles, Sword, Wind } from "lucide-react";
import type {
  EquipmentSlot,
  GeneralEntity,
  PlayerEntity,
  PlayerEquipmentEntity,
  PlayerGeneralEntity,
} from "@/domain/entities/game-models";
import { getEquipmentByCode, sumEquipmentBonuses } from "@/domain/services/equipment-catalog";
import { getGeneralBuildProfile } from "@/domain/services/general-build-guide";
import { getGeneralStatPoints } from "@/domain/services/policy-and-tactics";
import { auditGeneralReadiness } from "@/domain/services/squad-readiness-audit";
import {
  AWAKEN_MIN_LEVEL,
  getTacticUpgradeCost,
  MAX_TACTIC_LEVEL,
} from "@/domain/services/slg-depth-systems";
import { soundEngine } from "../assets/sound-engine";
import { EQUIPMENT_SLOT_META, formatEquipmentStats } from "./EquipmentSlotBadges";
import { GeneralBingfaSection } from "./GeneralBingfaSection";
import { GeneralBreakthroughAndBondsSection } from "./GeneralBreakthroughAndBondsSection";
import { GeneralStatAllocationPanel } from "./GeneralStatAllocationPanel";
import { GeneralTacticSlotsCard } from "./GeneralTacticSlotsCard";
import { GeneralTrainingHeaderAndStats } from "./GeneralTrainingHeaderAndStats";
import { TacticsHeroCard } from "./TacticsHeroCard";

const FACTION_TABS: ReadonlyArray<{
  readonly id: "ALL" | GeneralEntity["faction"];
  readonly label: string;
  readonly dot: string;
}> = [
  { id: "ALL", label: "전체", dot: "bg-[#DFC186]" },
  { id: "SHU", label: "촉", dot: "bg-emerald-400" },
  { id: "WEI", label: "위", dot: "bg-sky-400" },
  { id: "WU", label: "오", dot: "bg-rose-400" },
  { id: "QUN", label: "군", dot: "bg-violet-400" },
];

interface GeneralTrainingPanelProps {
  readonly player: PlayerEntity;
  readonly generals: ReadonlyArray<PlayerGeneralEntity>;
  readonly initialSelectedPgId?: string | null;
  readonly equipments?: ReadonlyArray<PlayerEquipmentEntity>;
  readonly isPending: boolean;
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
  readonly onOpenTacticsCodex?: () => void;
  readonly onBack: () => void;
}

/**
 * 장수 실전 육성 패널:
 * - 보물 3슬롯(무기·명마·병서) 즉시 장착/해제
 * - 보조 전법 2슬롯 장착/교체 (전법점 120 소모, 8라운드 전투 시뮬레이터 100% 실전 반영)
 * - 레벨업·각성 자유 스탯 포인트 배분 (무력/지력/통솔/속도)
 */
export function GeneralTrainingPanel({
  player,
  generals,
  initialSelectedPgId,
  equipments = [],
  isPending,
  onUpgradeGeneral,
  onEquipItem,
  onAwakenOrUpgradeTactic,
  onTrainGeneralExp,
  onSwapGeneralLevels,
  onResetGeneralTactics,
  onResearchBingfa,
  onOpenTacticsCodex,
  onBack,
}: GeneralTrainingPanelProps) {
  const initialPg =
    (initialSelectedPgId ? generals.find((pg) => pg.id === initialSelectedPgId) : null) ??
    generals[0] ??
    null;
  const [selectedPgId, setSelectedPgId] = useState<string>(initialPg?.id ?? "");
  const [factionFilter, setFactionFilter] = useState<"ALL" | GeneralEntity["faction"]>("ALL");
  const [onlyNeedsUpgrade, setOnlyNeedsUpgrade] = useState<boolean>(false);
  const readinessById = useMemo(
    () => new Map(generals.map((pg) => [pg.id, auditGeneralReadiness(pg)])),
    [generals]
  );
  const needsUpgradeTotal = useMemo(
    () => generals.filter((pg) => readinessById.get(pg.id)?.hasGap).length,
    [generals, readinessById]
  );
  const filteredGenerals = useMemo(
    () =>
      generals.filter((pg) => {
        if (factionFilter !== "ALL" && pg.general.faction !== factionFilter) return false;
        if (onlyNeedsUpgrade && !readinessById.get(pg.id)?.hasGap) return false;
        return true;
      }),
    [generals, factionFilter, onlyNeedsUpgrade, readinessById]
  );
  const current =
    generals.find((pg) => pg.id === selectedPgId) ?? filteredGenerals[0] ?? generals[0] ?? null;

  const [tactic1, setTactic1] = useState<string>(current?.equippedTactic1 ?? "");
  const [tactic2, setTactic2] = useState<string>(current?.equippedTactic2 ?? "");
  const [addMight, setAddMight] = useState(0);
  const [addIntellect, setAddIntellect] = useState(0);
  const [addLeadership, setAddLeadership] = useState(0);
  const [addSpeed, setAddSpeed] = useState(0);

  // 외부 저장(전법 장착/초기화/무장 변경) 결과를 로컬 드래프트 상태와 즉시 동기화
  useEffect(() => {
    setTactic1(current?.equippedTactic1 ?? "");
    setTactic2(current?.equippedTactic2 ?? "");
  }, [current?.id, current?.equippedTactic1, current?.equippedTactic2]);

  const generalNameById = useMemo(
    () => new Map(generals.map((pg) => [pg.id, pg.general.name])),
    [generals]
  );

  const selectHero = (pg: PlayerGeneralEntity) => {
    soundEngine.playClick();
    setSelectedPgId(pg.id);
    setTactic1(pg.equippedTactic1 ?? "");
    setTactic2(pg.equippedTactic2 ?? "");
    setAddMight(0);
    setAddIntellect(0);
    setAddLeadership(0);
    setAddSpeed(0);
  };

  if (!current) {
    return <p className="py-6 text-center text-xs text-[#9EB0C4]">보유 중인 장수가 없습니다.</p>;
  }

  const ptSummary = getGeneralStatPoints({
    level: current.level,
    stars: current.stars,
    bonusMight: current.bonusMight ?? 0,
    bonusIntellect: current.bonusIntellect ?? 0,
    bonusLeadership: current.bonusLeadership ?? 0,
    bonusSpeed: current.bonusSpeed ?? 0,
  });

  const equipBonus = sumEquipmentBonuses([
    current.weaponCode,
    current.mountCode,
    current.bookCode,
  ]);

  const pendingAdd = addMight + addIntellect + addLeadership + addSpeed;
  const availPts = Math.max(0, ptSummary.remainingPoints - pendingAdd);

  let tpCost = 0;
  if (tactic1 && tactic1 !== (current.equippedTactic1 ?? "")) tpCost += 120;
  if (tactic2 && tactic2 !== (current.equippedTactic2 ?? "")) tpCost += 120;

  const currentSlotCode: Record<EquipmentSlot, string | null | undefined> = {
    WEAPON: current.weaponCode,
    MOUNT: current.mountCode,
    BOOK: current.bookCode,
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between border-b border-[#BDA06E]/30 pb-2">
        <div className="flex flex-wrap items-center gap-2">
          <BookMarked className="h-4 w-4 text-[#DFC186]" />
          <span className="text-xs font-bold text-[#EFE7D6]">장수 보물 · 전법 · 능력치 육성</span>
          <span className="rounded-[2px] border border-[#DFC186]/50 bg-[#2B251A] px-2 py-0.5 font-mono text-[11px] font-bold text-[#F0D395]">
            전법점 {player.tacticPoints.toLocaleString()}
          </span>
          <span className="rounded-[2px] border border-[#536478]/70 bg-[#1B232D] px-2 py-0.5 font-mono text-[11px] text-[#C8D4E0]">
            보유 보물 {equipments.length}점
          </span>
        </div>
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-1 rounded-[2px] border border-[#536478] bg-[#1A222C] px-2.5 py-1 text-[11px] text-[#EFE7D6] hover:border-[#DFC186]"
        >
          <RotateCcw className="h-3 w-3 text-[#DFC186]" />
          부대 편성으로
        </button>
      </div>

      {/* 《삼국지: 천하결전》 진영 퀵 필터 + 보유 장수 빠른 선택 바 */}
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center gap-1">
          {FACTION_TABS.map((tab) => {
            const count =
              tab.id === "ALL"
                ? generals.length
                : generals.filter((pg) => pg.general.faction === tab.id).length;
            const active = factionFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setFactionFilter(tab.id);
                }}
                className={`inline-flex items-center gap-1 rounded-[2px] border px-2 py-0.5 text-[10.5px] font-bold transition ${
                  active
                    ? "border-[#E8CFA0] bg-[#DFC186] text-[#1A1308]"
                    : "border-[#4A5B6E]/70 bg-[#161E27] text-[#C4D0DC] hover:border-[#BDA06E]"
                }`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${active ? "bg-[#1A1308]" : tab.dot}`} />
                {tab.label}
                <span className={`font-mono text-[9.5px] ${active ? "text-[#1A1308]/80" : "text-[#8FA2B6]"}`}>
                  {count}
                </span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setOnlyNeedsUpgrade((v) => !v);
            }}
            className={`ml-auto inline-flex items-center gap-1 rounded-[2px] border px-2 py-0.5 text-[10.5px] font-bold transition ${
              onlyNeedsUpgrade
                ? "border-amber-300 bg-amber-900/75 text-amber-100"
                : "border-amber-500/45 bg-[#1B1812] text-amber-200 hover:border-amber-300"
            }`}
          >
            <span>육성 필요</span>
            <span className="font-mono text-[9.5px]">{needsUpgradeTotal}</span>
          </button>
        </div>

        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {filteredGenerals.length === 0 ? (
            <span className="py-1 text-[11px] text-[#8FA2B6]">
              {onlyNeedsUpgrade ? "육성 누락된 무장이 없습니다." : "해당 진영 보유 무장이 없습니다."}
            </span>
          ) : (
            filteredGenerals.map((pg) => {
              const audit = readinessById.get(pg.id);
              const facDot =
                FACTION_TABS.find((t) => t.id === pg.general.faction)?.dot ?? "bg-[#DFC186]";
              return (
                <button
                  key={pg.id}
                  type="button"
                  onClick={() => selectHero(pg)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-[2px] border px-2.5 py-1 text-[11px] font-bold transition ${
                    pg.id === current.id
                      ? "tactics-btn-gold border-[#E8CFA0]"
                      : "border-[#4A5B6E] bg-[#161E27] text-[#C4D0DC] hover:border-[#BDA06E]"
                  }`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${facDot}`} />
                  <span>Lv.{pg.level} {pg.general.name}</span>
                  {audit && audit.priorityBadges.length > 0 && (
                    <span
                      className={`rounded px-1 py-px font-mono text-[9px] font-black ${
                        pg.id === current.id
                          ? "bg-[#1A1308]/85 text-[#FDE68A]"
                          : "bg-amber-950/90 text-amber-300"
                      }`}
                    >
                      {audit.priorityBadges[0]}
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* 선택 장수 상세 육성 보드 */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
        <div className="mx-auto w-32 space-y-2 sm:col-span-4 sm:w-full">
          <TacticsHeroCard general={current.general} level={current.level} stars={current.stars} owned />

          {/* 장수 각성 & 전법 연성 (Lv.1~10) */}
          {onAwakenOrUpgradeTactic && (
            <div className="space-y-1.5 rounded-[2px] border border-[#DFC186]/50 bg-[#171E28] p-2.5 text-[11px]">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[#F0D395]">
                  {current.isAwakened ? "황금 각성 완료 (+12%)" : "장수 각성"}
                </span>
                <span className="font-mono text-[10px] text-[#C4D0DC]">
                  전법 Lv.{current.tacticLevel ?? 1}/{MAX_TACTIC_LEVEL}
                </span>
              </div>
              {!current.isAwakened && (
                <button
                  type="button"
                  disabled={isPending || current.level < AWAKEN_MIN_LEVEL}
                  onClick={() => onAwakenOrUpgradeTactic(current.id, "AWAKEN")}
                  className="tactics-btn-gold w-full rounded-[2px] py-1.5 text-[11px] font-bold disabled:opacity-40"
                >
                  {current.level < AWAKEN_MIN_LEVEL
                    ? `Lv.${AWAKEN_MIN_LEVEL} 달성 시 각성 가능`
                    : "각성 실행 (금 1000 · 전법 200)"}
                </button>
              )}
              <button
                type="button"
                disabled={isPending || (current.tacticLevel ?? 1) >= MAX_TACTIC_LEVEL}
                onClick={() => onAwakenOrUpgradeTactic(current.id, "UPGRADE_TACTIC")}
                className="w-full rounded-[2px] border border-emerald-400/55 bg-emerald-950/60 py-1.5 text-[11px] font-bold text-emerald-200 hover:bg-emerald-900/65 disabled:opacity-40"
              >
                {(current.tacticLevel ?? 1) >= MAX_TACTIC_LEVEL
                  ? "전법 연성 MAX 달성"
                  : `전법 Lv.${(current.tacticLevel ?? 1) + 1} 연성 (전법점 ${getTacticUpgradeCost(current.tacticLevel ?? 1)})`}
              </button>
              {onTrainGeneralExp && (
                <button
                  type="button"
                  disabled={isPending || current.level >= 50}
                  onClick={() => onTrainGeneralExp(current.id)}
                  className="w-full rounded-[2px] border border-sky-400/55 bg-sky-950/60 py-1.5 text-[11px] font-bold text-sky-200 hover:bg-sky-900/65 disabled:opacity-40"
                >
                  병서 훈련소 (EXP +550 · 식600·금120)
                </button>
              )}
            </div>
          )}
        </div>

        <div className="space-y-2.5 sm:col-span-8">
          {/* 《삼국지: 천하결전》 1초 요약 헤더 + 체력/EXP + 무손실 치환 토글 + 2×2 기본 속성·배점 */}
          <GeneralTrainingHeaderAndStats
            current={current}
            generals={generals}
            equipBonus={equipBonus}
            availPts={availPts}
            addMight={addMight}
            addIntellect={addIntellect}
            addLeadership={addLeadership}
            addSpeed={addSpeed}
            isPending={isPending}
            onChangeAddMight={setAddMight}
            onChangeAddIntellect={setAddIntellect}
            onChangeAddLeadership={setAddLeadership}
            onChangeAddSpeed={setAddSpeed}
            onSwapGeneralLevels={onSwapGeneralLevels}
            onAutoAllocate={() => {
              if (availPts <= 0) return;
              const g = current.general;
              if (g.intellect >= g.might + 5 && g.intellect >= g.leadership) {
                setAddIntellect((v) => v + availPts);
              } else if (g.leadership >= g.might && g.leadership >= g.intellect) {
                setAddLeadership((v) => v + availPts);
              } else {
                setAddMight((v) => v + availPts);
              }
            }}
          />

          {/* 전법 1클릭 정석 자동 추천 + 동전 무료 초기화 (战法一键推荐 · 铜币重置) */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[2px] border border-amber-400/40 bg-amber-950/25 px-2.5 py-1.5 text-[11px]">
            <span className="font-bold text-amber-200">
              ⚡ 전법 감부 편의 (추천 자동 세팅 · 0손실 무료 초기화)
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={isPending}
                onClick={() => {
                  soundEngine.playClick();
                  const rec = getGeneralBuildProfile(current.general).bestTactics;
                  setTactic1(rec[0] ?? "");
                  setTactic2(rec[1] ?? "");
                }}
                className="rounded-[2px] border border-amber-300/70 bg-amber-500/20 px-2 py-0.5 text-[10.5px] font-black text-amber-100 hover:bg-amber-500/35 disabled:opacity-40"
              >
                ✨ 정석 전법 1클릭 세팅
              </button>
              <button
                type="button"
                disabled={isPending || (!tactic1 && !tactic2 && !current.equippedTactic1 && !current.equippedTactic2 && pendingAdd === 0)}
                onClick={() => {
                  soundEngine.playClick();
                  setTactic1("");
                  setTactic2("");
                  setAddMight(0);
                  setAddIntellect(0);
                  setAddLeadership(0);
                  setAddSpeed(0);
                  if (onResetGeneralTactics && (current.equippedTactic1 || current.equippedTactic2)) {
                    onResetGeneralTactics(current.id);
                  }
                }}
                className="rounded-[2px] border border-sky-400/60 bg-sky-950/60 px-2 py-0.5 text-[10.5px] font-bold text-sky-200 hover:bg-sky-900/75 disabled:opacity-40"
              >
                ♻️ 전법 초기화 (동전 100% 반환)
              </button>
            </div>
          </div>

          {/* 무장 상세 소개 + 1 고유 전법 + 2 보조 전법 슬롯 & 정답 시너지 판정 */}
          <GeneralTacticSlotsCard
            current={current}
            tactic1={tactic1}
            tactic2={tactic2}
            onChangeTactic1={setTactic1}
            onChangeTactic2={setTactic2}
            onSaveTacticsNow={(nextT1, nextT2) => {
              onUpgradeGeneral({
                pgId: current.id,
                tactic1: nextT1,
                tactic2: nextT2,
                addMight: 0,
                addIntellect: 0,
                addLeadership: 0,
                addSpeed: 0,
              });
            }}
            isPending={isPending}
            availableTacticPoints={player.tacticPoints}
            onOpenTacticsCodex={onOpenTacticsCodex}
          />

          {/* 《삼국지: 천하결전》 공식 병법(兵法) 3슬롯 실서버 연구 · 재연구 천장 */}
          <GeneralBingfaSection
            current={current}
            record={player.bingfaByPg?.[current.id] ?? null}
            goldBalance={player.resources.gold}
            isPending={isPending}
            onResearchBingfa={onResearchBingfa}
          />

          {/* MOD-16: 무장 1~5홍성 돌파(실서버 DB) · 역사 인연 12종 보유 판정 · 공식 선공(70차 확정선행) */}
          <GeneralBreakthroughAndBondsSection
            current={current}
            allGenerals={generals}
            equipSpeedBonus={equipBonus.speedBonus}
            goldBalance={player.resources.gold}
            tacticPointsBalance={player.tacticPoints}
            isPending={isPending}
          />

          {/* MOD-23: 무장 자유 속성 분배(무력·지력·통솔·선공 · 10레벨 +10pt · 홍성 +10pt · 무료 초기화) 실서버 DB */}
          <GeneralStatAllocationPanel
            commander={current}
            initialMap={player.generalStatAllocByPg ?? null}
          />

          {/* 보물 3슬롯 (무기 · 명마 · 병서) 실전 장착 */}
          <div className="space-y-2 rounded-[2px] border border-[#BDA06E]/45 bg-[#151C24] p-3">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 font-bold text-[#F0D395]">
                <Crown className="h-3.5 w-3.5 text-[#DFC186]" />
                보물 3슬롯 장착 (무기 · 명마 · 병서)
              </span>
              <span className="text-[10px] text-[#9EB0C4]">선택 즉시 실전 스탯 반영</span>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {EQUIPMENT_SLOT_META.map((meta) => {
                const slotItems = equipments.filter((e) => e.slot === meta.slot);
                const equippedEntity =
                  slotItems.find((e) => e.equippedPgId === current.id) ?? null;
                const activeCode = equippedEntity?.itemCode ?? currentSlotCode[meta.slot];
                const activeSpec = getEquipmentByCode(activeCode);
                const Icon =
                  meta.slot === "WEAPON" ? Sword : meta.slot === "MOUNT" ? Wind : BookOpen;

                return (
                  <div
                    key={meta.slot}
                    className="flex flex-col justify-between rounded-[2px] border border-[#3E4C5C] bg-[#1A222C] p-2"
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span
                          className={`inline-flex items-center gap-1 rounded-[2px] border px-1.5 py-0.5 text-[10px] font-bold ${meta.badgeTone}`}
                        >
                          <Icon className="h-3 w-3" />
                          {meta.label}
                        </span>
                        {activeSpec && (
                          <span className="font-mono text-[10px] font-bold text-[#F0D395]">
                            {activeSpec.rarity}★
                          </span>
                        )}
                      </div>

                      <div className="mt-1.5 min-h-[34px]">
                        {activeSpec ? (
                          <div className="flex items-center gap-2">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={activeSpec.iconUrl}
                              alt={activeSpec.name}
                              className="h-8 w-8 shrink-0 rounded-[2px] border border-[#DFC186]/55 bg-[#0F141B] object-cover"
                            />
                            <div className="min-w-0">
                              <p className="truncate text-[11px] font-bold text-[#FFF7E2]">
                                {activeSpec.name}
                              </p>
                              <p className="truncate font-mono text-[10px] text-[#DFC186]">
                                {formatEquipmentStats(activeSpec)}
                              </p>
                            </div>
                          </div>
                        ) : (
                          <p className="text-[10px] text-[#7D8E9E]">미장착</p>
                        )}
                      </div>
                    </div>

                    <select
                      disabled={isPending || !onEquipItem || slotItems.length === 0}
                      value={equippedEntity?.id ?? ""}
                      onChange={(e) => {
                        if (!onEquipItem) return;
                        const nextId = e.target.value;
                        soundEngine.playClick();
                        if (!nextId) {
                          if (equippedEntity) onEquipItem(equippedEntity.id, null);
                          return;
                        }
                        onEquipItem(nextId, current.id);
                      }}
                      className="mt-2 w-full rounded-[2px] border border-[#536478] bg-[#131920] px-1.5 py-1 text-[10px] text-[#EFE7D6] disabled:opacity-45"
                    >
                      <option value="">
                        {slotItems.length === 0 ? "보유 보물 없음" : "-- 장착 해제 --"}
                      </option>
                      {slotItems.map((item) => {
                        const spec = getEquipmentByCode(item.itemCode);
                        const holderName =
                          item.equippedPgId && item.equippedPgId !== current.id
                            ? generalNameById.get(item.equippedPgId) ?? "타 장수"
                            : null;
                        return (
                          <option key={item.id} value={item.id}>
                            [{item.rarity}★] {spec?.name ?? item.itemCode}
                            {holderName ? ` (${holderName})` : ""}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            disabled={
              isPending ||
              (tpCost === 0 &&
                pendingAdd === 0 &&
                tactic1 === (current.equippedTactic1 ?? "") &&
                tactic2 === (current.equippedTactic2 ?? ""))
            }
            onClick={() => {
              onUpgradeGeneral({
                pgId: current.id,
                tactic1: tactic1 || null,
                tactic2: tactic2 || null,
                addMight,
                addIntellect,
                addLeadership,
                addSpeed,
              });
              setAddMight(0);
              setAddIntellect(0);
              setAddLeadership(0);
              setAddSpeed(0);
            }}
            className="tactics-btn-gold flex w-full items-center justify-center gap-1.5 rounded-[2px] py-2 text-xs font-bold disabled:opacity-40"
          >
            <Sparkles className="h-3.5 w-3.5" />
            육성 적용 {tpCost > 0 ? `(전법점 -${tpCost})` : ""} {pendingAdd > 0 ? `(스탯 +${pendingAdd})` : ""}
          </button>
        </div>
      </div>
    </div>
  );
}
