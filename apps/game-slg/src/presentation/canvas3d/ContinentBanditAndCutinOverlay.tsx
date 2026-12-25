"use client";

import { useEffect, useMemo, useState } from "react";
import { Flame, Shield, Sparkles, Swords, X } from "lucide-react";
import type { SquadEntity } from "@/domain/entities/game-models";
import { TROOP_LABELS } from "@/domain/value-objects/troop-type";
import { soundEngine } from "../assets/sound-engine";
import {
  resolveBanditRaidOutcome,
  type GeneralSkillCutin,
  type HybridBanditUnit,
} from "./hybrid-bandit-patrol";
import {
  evaluateSupplyLineEffect,
  rankSquadsForTarget,
} from "./hybrid-tactical-policy";

export interface ProjectedBanditOverlay {
  readonly bandit: HybridBanditUnit;
  readonly x: number;
  readonly y: number;
  readonly facingLeft: boolean;
  readonly bobOffsetPx: number;
  readonly spriteSizePx: number;
  readonly troopSpriteUrl: string;
  readonly supplyDistance: number;
}

interface ContinentBanditAndCutinOverlayProps {
  readonly banditOverlays: ReadonlyArray<ProjectedBanditOverlay>;
  readonly selectedBandit: ProjectedBanditOverlay | null;
  readonly mySquads: ReadonlyArray<SquadEntity>;
  readonly activeCutin: GeneralSkillCutin | null;
  readonly onSelectBandit: (overlay: ProjectedBanditOverlay | null) => void;
  readonly onDispatchBanditRaid: (squad: SquadEntity, overlay: ProjectedBanditOverlay) => void;
}

/**
 * 2.5D 야외 순찰 토벌 부대(황건적·산적) 렌더링 + 원클릭 토벌 전술 카드 + 장수 필살기 컷인 배너
 */
export function ContinentBanditAndCutinOverlay({
  banditOverlays,
  selectedBandit,
  mySquads,
  activeCutin,
  onSelectBandit,
  onDispatchBanditRaid,
}: ContinentBanditAndCutinOverlayProps) {
  const dispatchableSquads = useMemo(
    () =>
      mySquads.filter(
        (s) =>
          (s.status === "IDLE" || s.status === "GARRISONED") &&
          s.commanderPgId &&
          s.troopsCount >= 100
      ),
    [mySquads]
  );

  const rankedSquads = useMemo(
    () =>
      rankSquadsForTarget(
        dispatchableSquads,
        selectedBandit?.bandit.troopType ?? null
      ),
    [dispatchableSquads, selectedBandit?.bandit.troopType]
  );

  const recommendedId = rankedSquads[0]?.squad.id ?? "";
  const [selectedSquadId, setSelectedSquadId] = useState<string>(recommendedId);

  useEffect(() => {
    setSelectedSquadId(recommendedId);
  }, [selectedBandit?.bandit.id, recommendedId]);

  const activeRank =
    rankedSquads.find((r) => r.squad.id === selectedSquadId) ?? rankedSquads[0] ?? null;
  const activeSquad = activeRank?.squad ?? null;

  const supplyEffect = useMemo(
    () => evaluateSupplyLineEffect(selectedBandit?.supplyDistance ?? null),
    [selectedBandit?.supplyDistance]
  );

  const raidPreview = useMemo(() => {
    if (!activeSquad || !selectedBandit) return null;
    return resolveBanditRaidOutcome(
      activeSquad,
      selectedBandit.bandit,
      selectedBandit.supplyDistance
    );
  }, [activeSquad, selectedBandit]);

  return (
    <>
      {/* 1) 2.5D 야외 순찰 황건적·산적 부대들 */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {banditOverlays.map((item) => {
          const isSelected = selectedBandit?.bandit.id === item.bandit.id;
          return (
            <button
              key={item.bandit.id}
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onSelectBandit(item);
              }}
              style={{
                transform: `translate3d(${item.x}px, ${item.y}px, 0) translate(-50%, -74%)`,
              }}
              className="pointer-events-auto absolute left-0 top-0 flex flex-col items-center will-change-transform transition-transform hover:brightness-115"
            >
              <div className="relative flex items-center justify-center">
                {/* 적군 붉은 지면 오라 */}
                <div
                  className={`pointer-events-none absolute bottom-1 rounded-full blur-[2px] ${
                    isSelected ? "bg-amber-400/55 ring-2 ring-amber-300" : "bg-rose-600/45"
                  }`}
                  style={{
                    width: `${Math.round(item.spriteSizePx * 0.78)}px`,
                    height: `${Math.round(item.spriteSizePx * 0.26)}px`,
                  }}
                />
                <img
                  src={item.troopSpriteUrl}
                  alt={item.bandit.name}
                  draggable={false}
                  style={{
                    width: `${item.spriteSizePx}px`,
                    height: `${item.spriteSizePx}px`,
                    transform: `translateY(${item.bobOffsetPx.toFixed(1)}px) scaleX(${
                      item.facingLeft ? -1 : 1
                    })`,
                    filter: "drop-shadow(0 5px 8px rgba(127,29,29,0.75)) saturate(1.15)",
                  }}
                  className="relative object-contain"
                />
              </div>
              <div className="-mt-2 flex items-center gap-1 rounded-full border border-rose-400/85 bg-rose-950/92 px-2 py-0.5 text-[10px] font-black text-rose-100 shadow-lg backdrop-blur-sm whitespace-nowrap">
                <span className="rounded bg-amber-500/25 px-1 font-mono text-[9px] text-amber-300">
                  Lv.{item.bandit.level}
                </span>
                <span>{item.bandit.name}</span>
                <span className="font-mono text-[9px] text-rose-200">
                  {item.bandit.troopsCount.toLocaleString()}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* 2) 천하결전식 장수 필살기 컷인 배너 (화면 상단 중앙) */}
      {activeCutin && (
        <div className="pointer-events-none fixed inset-x-0 top-[76px] z-[42] flex justify-center px-3">
          <div className="flex items-center gap-3 rounded-[4px] border-2 border-amber-300/90 bg-gradient-to-r from-[#2A0E12]/95 via-[#5E1919]/96 to-[#2A0E12]/95 px-5 py-2.5 shadow-[0_12px_36px_rgba(0,0,0,0.85)] backdrop-blur-md">
            <div className="flex h-10 w-10 items-center justify-center rounded-full border border-amber-300/80 bg-amber-500/20 text-amber-200 shadow-inner">
              <Flame className="h-5 w-5 animate-pulse" />
            </div>
            <div className="flex flex-col">
              <div className="flex items-center gap-2">
                <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-black text-stone-950">
                  필살기 발동
                </span>
                <span className="text-sm font-black tracking-wide text-[#FFF4D2]">
                  {activeCutin.commanderName} · 「{activeCutin.skillName}」
                </span>
              </div>
              <div className="mt-0.5 flex items-center gap-2 text-[11px] font-semibold text-amber-200/90">
                <span>{activeCutin.subtitle}</span>
                <span className="font-mono font-black text-rose-300">
                  {activeCutin.damageText}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 3) 야외 황건적 클릭 시 1클릭 토벌 전술 카드 */}
      {selectedBandit && (
        <div className="pointer-events-none fixed inset-x-0 bottom-[78px] z-[34] flex justify-center px-3 md:pr-44">
          <div className="pointer-events-auto w-full max-w-md rounded-[4px] border border-rose-400/75 bg-[#19141A]/95 p-3.5 text-xs text-[#F5E6C4] shadow-[0_12px_32px_rgba(0,0,0,0.85)] backdrop-blur-md">
            <div className="flex items-center justify-between border-b border-white/10 pb-2">
              <div className="flex items-center gap-2">
                <span className="rounded bg-rose-700 px-1.5 py-0.5 font-mono text-[10px] font-black text-white">
                  Lv.{selectedBandit.bandit.level} 토벌
                </span>
                <span className="text-sm font-black text-[#FFF2CE]">
                  {selectedBandit.bandit.name}
                </span>
                <span className="text-[11px] text-rose-200">
                  ({TROOP_LABELS[selectedBandit.bandit.troopType]} ·{" "}
                  {selectedBandit.bandit.troopsCount.toLocaleString()}명)
                </span>
              </div>
              <button
                type="button"
                onClick={() => onSelectBandit(null)}
                aria-label="닫기"
                className="rounded p-0.5 text-stone-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* 전리품 미리보기 */}
            <div className="mt-2 flex flex-wrap items-center gap-1.5 rounded bg-black/35 px-2.5 py-1.5 text-[10.5px]">
              <Sparkles className="h-3.5 w-3.5 text-amber-300" />
              <span className="font-bold text-amber-200">토벌 전리품:</span>
              <span className="font-mono text-emerald-200">
                EXP +{selectedBandit.bandit.reward.generalExp.toLocaleString()}
              </span>
              <span className="font-mono text-amber-200">
                금화 +{selectedBandit.bandit.reward.gold}
              </span>
              <span className="font-mono text-sky-200">
                철광 +{selectedBandit.bandit.reward.iron.toLocaleString()}
              </span>
              <span className="font-mono text-lime-200">
                식량 +{selectedBandit.bandit.reward.food.toLocaleString()}
              </span>
            </div>

            {/* 보급권 & 상성 배지 */}
            <div className="mt-2 flex items-center justify-between gap-2 text-[10.5px]">
              <span
                className={`rounded border px-2 py-0.5 font-bold ${
                  supplyEffect.status === "IN_SUPPLY"
                    ? "border-sky-400/55 bg-sky-950/60 text-sky-200"
                    : supplyEffect.status === "OVEREXTENDED"
                      ? "border-rose-400/55 bg-rose-950/60 text-rose-200"
                      : "border-slate-500/45 bg-slate-900/60 text-slate-300"
                }`}
              >
                <Shield className="mr-1 inline h-3 w-3" />
                {supplyEffect.badgeLabel}
              </span>
              {activeRank && (
                <span
                  className={`rounded px-2 py-0.5 font-bold ${
                    activeRank.counter.status === "ADVANTAGE"
                      ? "bg-emerald-900/80 text-emerald-200"
                      : activeRank.counter.status === "DISADVANTAGE"
                        ? "bg-rose-900/80 text-rose-200"
                        : "bg-slate-800 text-slate-300"
                  }`}
                >
                  {activeRank.counter.label}
                </span>
              )}
            </div>

            {/* 상성 추천 부대 퀵 칩 */}
            {rankedSquads.length > 0 ? (
              <div className="mt-2 flex flex-wrap gap-1">
                {rankedSquads.map((entry) => {
                  const isSel = entry.squad.id === activeSquad?.id;
                  return (
                    <button
                      key={entry.squad.id}
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setSelectedSquadId(entry.squad.id);
                      }}
                      className={`flex items-center gap-1 rounded border px-2 py-1 text-[10.5px] font-bold transition ${
                        isSel
                          ? "border-amber-300 bg-amber-500/25 text-[#FFF3D1]"
                          : "border-white/15 bg-black/40 text-stone-300 hover:border-white/35"
                      }`}
                    >
                      {entry.isRecommended && (
                        <span className="rounded bg-emerald-500/30 px-1 text-[9px] font-black text-emerald-300">
                          ★추천
                        </span>
                      )}
                      <span>{entry.squad.name}</span>
                      <span className="text-[9.5px] opacity-80">
                        {TROOP_LABELS[entry.squad.troopType]}·{entry.squad.troopsCount.toLocaleString()}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="mt-2 rounded bg-rose-950/60 px-2.5 py-1.5 text-[11px] font-bold text-rose-200">
                출진 가능한 대기 부대가 없습니다. (행군 복귀 또는 징병 필요)
              </p>
            )}

            {/* 승패 예측 + 1클릭 즉시 토벌 버튼 */}
            {raidPreview && activeSquad && (
              <div className="mt-2.5 flex items-center justify-between gap-2">
                <div className="text-[11px]">
                  <span
                    className={`font-black ${
                      raidPreview.victory ? "text-emerald-300" : "text-rose-300"
                    }`}
                  >
                    {raidPreview.victory ? "토벌 승리 유력" : "전력 열세 · 주의"}
                  </span>
                  <span className="ml-2 font-mono text-[10px] text-stone-300">
                    예상 손실 약 {raidPreview.estimatedLoss.toLocaleString()}명
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playMarchCavalry();
                    onDispatchBanditRaid(activeSquad, selectedBandit);
                  }}
                  className="flex items-center gap-1.5 rounded-[3px] border border-amber-300/80 bg-gradient-to-r from-[#8C1D18] via-[#B42318] to-[#8C1D18] px-3.5 py-2 text-xs font-black text-[#FFF5DC] shadow-lg hover:brightness-115"
                >
                  <Swords className="h-3.5 w-3.5" />
                  즉시 토벌
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
