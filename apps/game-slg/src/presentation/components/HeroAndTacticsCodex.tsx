"use client";

import { useMemo, useState } from "react";
import { Filter, Layers, RotateCcw } from "lucide-react";
import type {
  GeneralEntity,
  PlayerEquipmentEntity,
  PlayerGeneralEntity,
} from "@/domain/entities/game-models";
import {
  TACTIC_SCALING_META,
  TACTICS_CATALOG,
  type TacticCatalogItem,
} from "@/domain/services/tactics-catalog";
import { soundEngine } from "../assets/sound-engine";
import { HeroDetailSheet } from "./HeroDetailSheet";
import { TacticsHeroCard } from "./TacticsHeroCard";

interface HeroAndTacticsCodexProps {
  readonly allGenerals: ReadonlyArray<GeneralEntity>;
  readonly myGenerals: ReadonlyArray<PlayerGeneralEntity>;
  readonly equipments?: ReadonlyArray<PlayerEquipmentEntity>;
  readonly isPending?: boolean;
  readonly defaultSubTab?: "HEROES" | "TACTICS";
  readonly title?: string;
  readonly onTrainHero?: (pgId: string) => void;
  readonly onUpgradeGeneral?: (params: {
    pgId: string;
    tactic1: string | null;
    tactic2: string | null;
    addMight: number;
    addIntellect: number;
    addLeadership: number;
    addSpeed: number;
  }) => void;
  readonly onEquipItem?: (equipmentId: string, pgId: string | null) => void;
  readonly onTrainExp?: (pgId: string) => void;
  readonly onBack?: () => void;
}

/**
 * AAA 삼국지 SLG 정통 4열 무장 창고 & 미리보기(무장 / 전법) 뷰
 * - 스틸 슬레이트 배경 + 4열 2:3 정통 카드 그리드
 * - [무장] / [전법] 크림 골드 세그먼트 탭 + 하단 필터·보유 카운터 바
 */
export function HeroAndTacticsCodex({
  allGenerals,
  myGenerals,
  equipments = [],
  isPending = false,
  defaultSubTab = "HEROES",
  title = "무장 창고 · 미리보기",
  onTrainHero,
  onUpgradeGeneral,
  onEquipItem,
  onTrainExp,
  onBack,
}: HeroAndTacticsCodexProps) {
  const [subTab, setSubTab] = useState<"HEROES" | "TACTICS">(defaultSubTab);
  const [factionFilter, setFactionFilter] = useState<"ALL" | GeneralEntity["faction"]>("ALL");
  const [ownedOnly, setOwnedOnly] = useState(false);
  const [sortByGrade, setSortByGrade] = useState(true);
  const [detailIdx, setDetailIdx] = useState<number | null>(null);
  const [selectedTactic, setSelectedTactic] = useState<TacticCatalogItem | null>(null);

  const ownedByGeneralId = useMemo(
    () => new Map(myGenerals.map((pg) => [pg.generalId, pg])),
    [myGenerals]
  );

  const filteredGenerals = useMemo(() => {
    const list = allGenerals.filter((g) => {
      if (factionFilter !== "ALL" && g.faction !== factionFilter) return false;
      if (ownedOnly && !ownedByGeneralId.has(g.id)) return false;
      return true;
    });
    return [...list].sort((a, b) => {
      const aOwned = ownedByGeneralId.has(a.id) ? 1 : 0;
      const bOwned = ownedByGeneralId.has(b.id) ? 1 : 0;
      if (aOwned !== bOwned) return bOwned - aOwned;
      if (sortByGrade && a.rarity !== b.rarity) return b.rarity - a.rarity;
      return (b.might + b.intellect) - (a.might + a.intellect);
    });
  }, [allGenerals, factionFilter, ownedOnly, sortByGrade, ownedByGeneralId]);

  const unlockedTacticCount = TACTICS_CATALOG.filter((t) => t.unlockedByDefault).length;

  return (
    <div className="flex flex-col gap-3">
      {/* 상단 타이틀 & 세력 필터 + E-16 공정 상한 및 시즌 1 삼국지 27종 로스터 명시 */}
      <div className="space-y-2 border-b border-[#BDA06E]/25 pb-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold tracking-wide text-[#EFE7D6]">
              {subTab === "TACTICS" ? "전법 도감" : title}
            </span>
            <span className="rounded border border-emerald-400/45 bg-emerald-950/55 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-200">
              {subTab === "TACTICS"
                ? `전법 ${TACTICS_CATALOG.length}종 · 해금 ${unlockedTacticCount}종`
                : `시즌 1 삼국지 로스터 ${allGenerals.length}/27종 · 보유 ${myGenerals.length}명`}
            </span>
          </div>
          {subTab === "HEROES" && (
            <div className="flex flex-wrap gap-1">
              {(["ALL", "WEI", "SHU", "WU", "QUN"] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setFactionFilter(f);
                  }}
                  className={`rounded-[2px] border px-2.5 py-0.5 text-[11px] font-semibold transition ${
                    factionFilter === f
                      ? "tactics-btn-gold border-[#E8CFA0]"
                      : "border-[#536478]/60 bg-[#1B232D] text-[#C8D1DC] hover:border-[#BDA06E]/60"
                  }`}
                >
                  {f === "ALL" ? "전체" : f === "WEI" ? "위" : f === "SHU" ? "촉" : f === "WU" ? "오" : "군"}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#DFC186]/35 bg-[#121822] px-2.5 py-1.5 text-[10.5px] text-[#F0D395]">
          <span>
            ⚖️ 시즌 1 공정 상한:{" "}
            <strong className="text-white">
              병력 1,000 · Lv.30 · 전법 Lv.5 · 2★ · 부대 19코스트
            </strong>
          </span>
          {onBack && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onBack();
              }}
              className="tactics-btn-gold rounded px-2.5 py-0.5 text-[10.5px] font-black"
            >
              부대 편성으로 이동 →
            </button>
          )}
        </div>
      </div>

      {/* 풀페이지 세로형 무장 상세 화면 (카드 클릭 시 즉시 오픈!) */}
      {subTab === "HEROES" && detailIdx !== null && (
        <HeroDetailSheet
          generals={filteredGenerals}
          initialIndex={detailIdx}
          ownedByGeneralId={ownedByGeneralId}
          equipments={equipments}
          isPending={isPending}
          onOpenTraining={
            onTrainHero
              ? (pgId) => {
                  setDetailIdx(null);
                  onTrainHero(pgId);
                }
              : undefined
          }
          onUpgradeGeneral={onUpgradeGeneral}
          onEquipItem={onEquipItem}
          onTrainExp={onTrainExp}
          onClose={() => setDetailIdx(null)}
        />
      )}

      {subTab === "TACTICS" && selectedTactic && (
        <div className="flex items-center justify-between gap-3 rounded-[2px] border border-[#BDA06E]/40 bg-[#141A22]/90 p-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="font-serif italic text-sm font-bold text-[#F2D59B]">{selectedTactic.grade}</span>
              <span className="text-sm font-bold text-[#FFF7E2]">{selectedTactic.name}</span>
              <span className="rounded-[2px] border border-[#BDA06E]/40 bg-[#25303D] px-1.5 py-0.5 text-[10px] text-[#DFC186]">
                {selectedTactic.category} · {TACTIC_SCALING_META[selectedTactic.scaling].label} · 발동 {selectedTactic.triggerRate}%
              </span>
            </div>
            <p className="text-xs text-[#C8D1DC]">{selectedTactic.description}</p>
            <p className="text-[11px] text-[#F0D395]">추천 무장: {selectedTactic.bestForHint}</p>
          </div>
        </div>
      )}

      {/* 4~6열 정통 카드 그리드 (고정 모달 높이 꽉 채움) */}
      {subTab === "HEROES" ? (
        <div className="grid max-h-[58vh] grid-cols-4 gap-2 overflow-y-auto pr-1 sm:grid-cols-5 md:grid-cols-6">
          {filteredGenerals.map((g, gIdx) => {
            const pg = ownedByGeneralId.get(g.id);
            return (
              <TacticsHeroCard
                key={g.id}
                general={g}
                level={pg?.level}
                stars={pg?.stars ?? 0}
                stamina={pg?.stamina}
                showFairCapMeta
                owned={Boolean(pg)}
                selected={detailIdx === gIdx}
                compact
                eager
                onClick={() => {
                  soundEngine.playClick();
                  setDetailIdx(gIdx);
                }}
              />
            );
          })}
        </div>
      ) : (
        <div className="grid max-h-[58vh] grid-cols-3 gap-2 overflow-y-auto pr-1 sm:grid-cols-4 md:grid-cols-6">
          {TACTICS_CATALOG.map((t) => {
            const unlocked = t.unlockedByDefault;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setSelectedTactic(t);
                }}
                className={`tactics-card-frame group relative block aspect-[2/3] min-h-[148px] w-full overflow-hidden rounded-[2px] bg-gradient-to-b from-[#2A2216] via-[#1A222D] to-[#10151C] text-left transition ${
                  selectedTactic?.id === t.id ? "ring-2 ring-[#E8CFA0]" : "hover:brightness-110"
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={t.artUrl}
                  alt={t.name}
                  loading="eager"
                  className={`absolute inset-0 z-[1] h-full w-full object-cover transition duration-300 ${
                    unlocked ? "group-hover:scale-105" : "brightness-[0.38] saturate-[0.35]"
                  }`}
                />
                <span className="pointer-events-none absolute left-1.5 top-1 z-[2] rounded-[2px] border border-[#DFC186]/50 bg-[#121822]/85 px-1 py-0.5 text-[9px] font-bold text-[#F0D395]">
                  {t.category}
                </span>
                <span className="pointer-events-none absolute right-1.5 top-1 z-[2] font-serif italic text-xs font-bold text-[#F2D59B] drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]">
                  {t.grade}
                </span>
                {!unlocked && (
                  <div className="pointer-events-none absolute inset-x-0 top-1/2 z-[2] -translate-y-1/2 bg-black/68 py-1 text-center text-[11px] font-medium text-stone-200">
                    미획득
                  </div>
                )}
                <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[2] bg-gradient-to-t from-[#160E05]/96 via-[#4E3514]/80 to-transparent px-1 pb-1.5 pt-6 text-center">
                  {unlocked && (
                    <div className="mb-0.5 flex justify-center">
                      <span className="inline-block h-1.5 w-1.5 rotate-45 border border-[#FFE5A8]/80 bg-[#F0862B]" />
                    </div>
                  )}
                  <p className="truncate text-[11px] font-bold text-[#FFF7E2] drop-shadow">
                    {t.name}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* 하단 [무장] / [전법] 세그먼트 탭 + 필터/보유 상태 바 */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#BDA06E]/25 pt-2.5">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setSubTab("HEROES");
            }}
            className={`min-w-[84px] rounded-[2px] border px-4 py-1.5 text-xs font-bold transition ${
              subTab === "HEROES"
                ? "tactics-btn-gold border-[#E8CFA0] !text-[#1A1308]"
                : "border-[#4A5A6D] bg-[#161D26] text-[#D8E2EC] hover:text-white"
            }`}
          >
            무장
          </button>
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setSubTab("TACTICS");
            }}
            className={`min-w-[84px] rounded-[2px] border px-4 py-1.5 text-xs font-bold transition ${
              subTab === "TACTICS"
                ? "tactics-btn-gold border-[#E8CFA0] !text-[#1A1308]"
                : "border-[#4A5A6D] bg-[#161D26] text-[#D8E2EC] hover:text-white"
            }`}
          >
            전법
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#C8D1DC]">
          {subTab === "HEROES" && (
            <>
              <button
                type="button"
                onClick={() => setOwnedOnly((v) => !v)}
                className={`flex items-center gap-1 rounded-[2px] border px-2 py-1 ${
                  ownedOnly
                    ? "border-[#DFC186] bg-[#2D3846] text-[#FFF7E2]"
                    : "border-[#465567] bg-[#171E27]"
                }`}
              >
                <Filter className="h-3 w-3 text-[#DFC186]" />
                보유만
              </button>
              <button
                type="button"
                onClick={() => setSortByGrade((v) => !v)}
                className={`flex items-center gap-1 rounded-[2px] border px-2 py-1 ${
                  sortByGrade
                    ? "border-[#DFC186] bg-[#2D3846] text-[#FFF7E2]"
                    : "border-[#465567] bg-[#171E27]"
                }`}
              >
                <Layers className="h-3 w-3 text-[#DFC186]" />
                등급순
              </button>
            </>
          )}
          <span className="font-mono text-[#DFC186]">
            {subTab === "HEROES"
              ? `${myGenerals.length}/${allGenerals.length}`
              : `${unlockedTacticCount}/${TACTICS_CATALOG.length}`}
          </span>
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="flex items-center gap-1 rounded-[2px] border border-[#536478] bg-[#1A222C] px-2.5 py-1 text-[#EFE7D6] hover:border-[#DFC186]"
            >
              <RotateCcw className="h-3 w-3 text-[#DFC186]" />
              돌아가기
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
