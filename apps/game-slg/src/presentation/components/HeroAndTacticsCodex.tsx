"use client";

import { useMemo, useState } from "react";
import { Filter, Layers, RotateCcw } from "lucide-react";
import type { GeneralEntity, PlayerGeneralEntity } from "@/domain/entities/game-models";
import { getGeneralBuildProfile } from "@/domain/services/general-build-guide";
import {
  TACTIC_SCALING_META,
  TACTICS_CATALOG,
  type TacticCatalogItem,
} from "@/domain/services/tactics-catalog";
import { TROOP_LABELS, type TroopType } from "@/domain/value-objects/troop-type";
import { soundEngine } from "../assets/sound-engine";
import { TacticsHeroCard } from "./TacticsHeroCard";

interface HeroAndTacticsCodexProps {
  readonly allGenerals: ReadonlyArray<GeneralEntity>;
  readonly myGenerals: ReadonlyArray<PlayerGeneralEntity>;
  readonly defaultSubTab?: "HEROES" | "TACTICS";
  readonly title?: string;
  readonly onBack?: () => void;
}

const TROOP_KEYS: TroopType[] = ["CAVALRY", "SHIELD", "ARCHER", "SPEAR", "SIEGE"];

/**
 * AAA 삼국지 SLG 정통 4열 무장 창고 & 미리보기(무장 / 전법) 뷰
 * - 스틸 슬레이트 배경 + 4열 2:3 정통 카드 그리드
 * - [무장] / [전법] 크림 골드 세그먼트 탭 + 하단 필터·보유 카운터 바
 */
export function HeroAndTacticsCodex({
  allGenerals,
  myGenerals,
  defaultSubTab = "HEROES",
  title = "무장 창고 · 미리보기",
  onBack,
}: HeroAndTacticsCodexProps) {
  const [subTab, setSubTab] = useState<"HEROES" | "TACTICS">(defaultSubTab);
  const [factionFilter, setFactionFilter] = useState<"ALL" | GeneralEntity["faction"]>("ALL");
  const [ownedOnly, setOwnedOnly] = useState(false);
  const [sortByGrade, setSortByGrade] = useState(true);
  const [selectedHero, setSelectedHero] = useState<GeneralEntity | null>(null);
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
      {/* 상단 타이틀 & 세력 필터 */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#BDA06E]/25 pb-2">
        <span className="text-sm font-semibold tracking-wide text-[#EFE7D6]">{title}</span>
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

      {/* 선택된 무장 또는 전법 상세 브리핑 바 */}
      {subTab === "HEROES" && selectedHero && (
        <div className="flex flex-col gap-3 rounded-[2px] border border-[#BDA06E]/40 bg-[#141A22]/90 p-3 sm:flex-row sm:items-center">
          <div className="w-20 shrink-0">
            <TacticsHeroCard
              general={selectedHero}
              level={ownedByGeneralId.get(selectedHero.id)?.level}
              stars={ownedByGeneralId.get(selectedHero.id)?.stars ?? 0}
              owned={ownedByGeneralId.has(selectedHero.id)}
              compact
            />
          </div>
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-bold text-[#FFF7E2]">{selectedHero.name}</span>
              <span className="text-xs font-semibold text-[#DFC186]">
                고유 전법 · {selectedHero.skillName}
              </span>
              {ownedByGeneralId.has(selectedHero.id) ? (
                <span className="rounded-[2px] border border-emerald-400/40 bg-emerald-950/60 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                  보유 Lv.{ownedByGeneralId.get(selectedHero.id)?.level}
                </span>
              ) : (
                <span className="rounded-[2px] border border-stone-500/40 bg-stone-900 px-1.5 py-0.5 text-[10px] text-stone-400">
                  미획득
                </span>
              )}
            </div>
            <p className="text-xs leading-relaxed text-[#C8D1DC]">{selectedHero.skillDesc}</p>
            <p className="text-[11px] leading-relaxed text-[#AEB9C6]">
              {getGeneralBuildProfile(selectedHero).loreDesc} ·{" "}
              <strong className="text-[#F0D395]">
                추천 정답 전법: {getGeneralBuildProfile(selectedHero).bestTactics.join(" + ")}
              </strong>
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-0.5 font-mono text-[11px] text-[#DFC186]">
              <span>무력 {selectedHero.might}</span>
              <span>지력 {selectedHero.intellect}</span>
              <span>통솔 {selectedHero.leadership}</span>
              <span>속도 {selectedHero.speed}</span>
              <span className="text-stone-500">|</span>
              {TROOP_KEYS.map((t) => (
                <span key={t} className="text-[10px] text-[#D5BC90]">
                  {TROOP_LABELS[t].slice(0, 1)} {selectedHero.aptitudes[t]}
                </span>
              ))}
            </div>
          </div>
        </div>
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

      {/* 4열 정통 카드 그리드 */}
      {subTab === "HEROES" ? (
        <div className="grid max-h-[430px] grid-cols-4 gap-2 overflow-y-auto pr-1 sm:grid-cols-5 md:grid-cols-6">
          {filteredGenerals.map((g) => {
            const pg = ownedByGeneralId.get(g.id);
            return (
              <TacticsHeroCard
                key={g.id}
                general={g}
                level={pg?.level}
                stars={pg?.stars ?? 0}
                owned={Boolean(pg)}
                selected={selectedHero?.id === g.id}
                compact
                onClick={() => {
                  soundEngine.playClick();
                  setSelectedHero(g);
                }}
              />
            );
          })}
        </div>
      ) : (
        <div className="grid max-h-[430px] grid-cols-4 gap-2 overflow-y-auto pr-1 sm:grid-cols-4 md:grid-cols-6">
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
                className={`tactics-card-frame group relative aspect-[2/3] w-full overflow-hidden rounded-[2px] bg-[#161E27] text-left transition ${
                  selectedTactic?.id === t.id ? "ring-2 ring-[#E8CFA0]" : "hover:brightness-110"
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={t.artUrl}
                  alt={t.name}
                  className={`h-full w-full object-cover transition duration-300 ${
                    unlocked ? "group-hover:scale-105" : "brightness-[0.38] saturate-[0.35]"
                  }`}
                />
                <span className="pointer-events-none absolute right-1.5 top-1 font-serif italic text-xs font-bold text-[#F2D59B] drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]">
                  {t.grade}
                </span>
                {!unlocked && (
                  <div className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 bg-black/68 py-1 text-center text-[11px] font-medium text-stone-200">
                    미획득
                  </div>
                )}
                <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#241709]/95 via-[#74511E]/70 to-transparent px-1 pb-1.5 pt-6 text-center">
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
                ? "tactics-btn-gold border-[#E8CFA0]"
                : "border-[#4A5A6D] bg-[#161D26] text-[#AEB9C6] hover:text-white"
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
                ? "tactics-btn-gold border-[#E8CFA0]"
                : "border-[#4A5A6D] bg-[#161D26] text-[#AEB9C6] hover:text-white"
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
