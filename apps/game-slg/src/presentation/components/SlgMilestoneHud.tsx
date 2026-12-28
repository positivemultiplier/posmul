"use client";

import { useEffect, useMemo, useState } from "react";
import { Award, ChevronDown, ChevronUp, Crown, Gift } from "lucide-react";
import type {
  BattleReportEntity,
  CityEntity,
  HexTileEntity,
  PlayerEntity,
} from "@/domain/entities/game-models";
import { summarizeEndgameHegemonyProgress } from "@/domain/services/hegemony-milestone-policy";
import { soundEngine } from "../assets/sound-engine";

export const SLG_MILESTONES_STORAGE_KEY = "posmul_slg_guest_milestones_v1";

export interface SlgMilestoneReward {
  readonly id: string;
  readonly title: string;
  readonly goalLabel: string;
  readonly rewardLabel: string;
  readonly food?: number;
  readonly wood?: number;
  readonly iron?: number;
  readonly stone?: number;
  readonly gold?: number;
  readonly reserveTroops?: number;
  readonly tacticPoints?: number;
}

const SLG_MILESTONES: ReadonlyArray<SlgMilestoneReward> = [
  {
    id: "M1_EXPANSION",
    title: "1장 · 초원 개척",
    goalLabel: "아군 영토 4칸 확보",
    rewardLabel: "예비병 +500 · 🌾1,500 · 🪵1,500",
    reserveTroops: 500,
    food: 1500,
    wood: 1500,
  },
  {
    id: "M2_SCOUT_LV4",
    title: "2장 · 지피지기",
    goalLabel: "척후 정찰 1회 + Lv.4 이상 영토 보유",
    rewardLabel: "금화 +500 · ⛏1,500 · 🪨1,500",
    gold: 500,
    iron: 1500,
    stone: 1500,
  },
  {
    id: "M3_FIELD_FORT",
    title: "3장 · 전초 축성",
    goalLabel: "전진 막사·화살탑·거마책 중 1개 건설",
    rewardLabel: "예비병 +700 · 🪵2,000 · 🪨2,000",
    reserveTroops: 700,
    wood: 2000,
    stone: 2000,
  },
  {
    id: "M4_BORDER_VICTORY",
    title: "4장 · 국경 제압",
    goalLabel: "전투 승리 전보 3회 달성",
    rewardLabel: "금화 +800 · 예비병 +900",
    gold: 800,
    reserveTroops: 900,
  },
  {
    id: "M5_HEGEMONY",
    title: "5장 · 중원 패권",
    goalLabel: "전략 관문 점령 또는 성채 공성 타격",
    rewardLabel: "금화 +1,500 · 예비병 +1,500",
    gold: 1500,
    reserveTroops: 1500,
  },
];

interface SlgMilestoneHudProps {
  readonly player: PlayerEntity | null;
  readonly tiles: ReadonlyArray<HexTileEntity>;
  readonly cities: ReadonlyArray<CityEntity>;
  readonly reports: ReadonlyArray<BattleReportEntity>;
  readonly ownedTileCount: number;
  readonly resetNonce?: number;
  readonly onClaimReward: (reward: SlgMilestoneReward) => void;
}

/**
 * 컴팩트 5단계 SLG 개척 마일스톤 HUD + 5장 완료 후 1→2→3존 패권 진행 배지
 * - 평소에는 1줄 전술 칩으로 목표·진행률만 슬림하게 표시
 * - 클릭 시 목표/보상/5장 진행 점 상세 팝오버 토글
 */
export function SlgMilestoneHud({
  player,
  tiles,
  cities,
  reports,
  ownedTileCount,
  resetNonce = 0,
  onClaimReward,
}: SlgMilestoneHudProps) {
  const [claimedIds, setClaimedIds] = useState<string[]>([]);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(SLG_MILESTONES_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as unknown;
        if (Array.isArray(parsed)) {
          setClaimedIds(parsed.filter((v): v is string => typeof v === "string"));
          return;
        }
      }
      setClaimedIds([]);
    } catch {
      setClaimedIds([]);
    }
  }, [resetNonce]);

  const progressById = useMemo(() => {
    const pid = player?.id ?? null;
    const myTiles = pid ? tiles.filter((t) => t.ownerPlayerId === pid) : [];
    const scoutCount = Object.keys(player?.scoutedTiles ?? {}).length;
    const hasLv4Tile = myTiles.some((t) => (t.resourceLevel ?? 0) >= 4);
    const hasFieldStruct = myTiles.some(
      (t) =>
        t.buildingType === "FORT" ||
        t.buildingType === "WATCHTOWER" ||
        t.buildingType === "BARRICADE"
    );
    const winCount = reports.filter((r) => r.outcome === "VICTORY").length;
    const hasPassOrSiege =
      myTiles.some((t) => t.terrain === "PASS") ||
      reports.some((r) => Boolean(r.cityId) || r.siegeDamage > 0) ||
      cities.some((c) => c.ownerPlayerId === pid);

    return {
      M1_EXPANSION: {
        done: ownedTileCount >= 4,
        text: `${Math.min(4, ownedTileCount)}/4`,
      },
      M2_SCOUT_LV4: {
        done: scoutCount >= 1 && hasLv4Tile,
        text: `정찰 ${Math.min(1, scoutCount)}/1 · Lv4 ${hasLv4Tile ? "1/1" : "0/1"}`,
      },
      M3_FIELD_FORT: {
        done: hasFieldStruct,
        text: hasFieldStruct ? "1/1" : "0/1",
      },
      M4_BORDER_VICTORY: {
        done: winCount >= 3,
        text: `${Math.min(3, winCount)}/3`,
      },
      M5_HEGEMONY: {
        done: hasPassOrSiege,
        text: hasPassOrSiege ? "1/1" : "0/1",
      },
    } as Record<string, { readonly done: boolean; readonly text: string }>;
  }, [player, tiles, cities, reports, ownedTileCount]);

  const hegemony = useMemo(() => {
    if (!player) return null;
    return summarizeEndgameHegemonyProgress({
      playerId: player.id,
      playerAllianceId: player.allianceId,
      cities,
      ownedTileCount,
    });
  }, [player, cities, ownedTileCount]);

  if (!player) return null;

  const currentIndex = SLG_MILESTONES.findIndex((m) => !claimedIds.includes(m.id));
  const current = currentIndex >= 0 ? SLG_MILESTONES[currentIndex] : null;

  // 5장 모두 수령 완료 → 1→2→3존 패권 진행 배지로 전환
  if (!current) {
    if (!hegemony) return null;
    const toneBorder =
      hegemony.tone === "emerald"
        ? "border-emerald-400/60"
        : hegemony.tone === "amber"
          ? "border-amber-400/60"
          : "border-sky-400/50";
    const toneText =
      hegemony.tone === "emerald"
        ? "text-emerald-300"
        : hegemony.tone === "amber"
          ? "text-amber-300"
          : "text-sky-300";

    return (
      <div className="pointer-events-auto relative ml-2 mt-1.5 inline-block">
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          title={`${hegemony.badgeLabel} · 다음 목표: ${hegemony.nextGoalLabel}`}
          className={`inline-flex items-center gap-1.5 rounded-full border ${toneBorder} bg-[#0C121B]/85 px-2.5 py-0.5 text-[10px] shadow backdrop-blur-sm transition hover:bg-[#131C2B]/90`}
        >
          <Crown className={`h-3 w-3 shrink-0 ${toneText}`} />
          <span className={`font-bold ${toneText}`}>{hegemony.badgeLabel}</span>
          <span className="hidden max-w-[165px] truncate text-[#E2E8F0]/85 sm:inline">
            {hegemony.nextGoalLabel}
          </span>
          {expanded ? (
            <ChevronUp className="h-2.5 w-2.5 text-slate-400" />
          ) : (
            <ChevronDown className="h-2.5 w-2.5 text-slate-400" />
          )}
        </button>

        {expanded && (
          <div className="absolute left-0 top-full z-40 mt-1.5 w-64 rounded-xl border border-[#DFC186]/45 bg-[#0C121B]/95 p-2.5 text-[11px] text-slate-200 shadow-2xl backdrop-blur-md">
            <div className="flex items-center justify-between border-b border-white/10 pb-1.5">
              <span className="font-bold text-[#FEF08A]">중원 패권 진행</span>
              <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[9.5px] font-bold text-emerald-300">
                개척 5/5 완료
              </span>
            </div>
            <div className="mt-2 space-y-1 text-[10.5px]">
              <div className="flex items-center justify-between text-slate-300">
                <span>아군·연맹 성채</span>
                <span className="font-mono font-bold text-amber-300">
                  {hegemony.alliedCityCount} / {hegemony.totalCityCount}
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-300">
                <span>보유 영토</span>
                <span className="font-mono font-bold text-sky-300">
                  {hegemony.ownedTileCount}칸
                </span>
              </div>
              <div className="mt-1.5 rounded-lg border border-white/10 bg-white/5 px-2 py-1.5">
                <div className="text-[9.5px] text-slate-400">다음 패권 목표</div>
                <div className={`font-bold ${toneText}`}>{hegemony.nextGoalLabel}</div>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  const status = progressById[current.id] ?? { done: false, text: "0/1" };

  const handleClaim = () => {
    if (!status.done) return;
    const next = [...claimedIds, current.id];
    setClaimedIds(next);
    setExpanded(false);
    try {
      window.localStorage.setItem(SLG_MILESTONES_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // 무시
    }
    soundEngine.playFanfare(false);
    onClaimReward(current);
  };

  return (
    <div className="pointer-events-auto relative ml-2 mt-1.5 inline-block">
      <div
        role="button"
        tabIndex={0}
        onClick={() => setExpanded((prev) => !prev)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setExpanded((prev) => !prev);
          }
        }}
        title={`${current.title} — 목표: ${current.goalLabel} · 보상: ${current.rewardLabel}`}
        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border ${
          status.done ? "border-amber-400/80 shadow-[0_0_10px_rgba(251,191,36,0.3)]" : "border-[#DFC186]/50"
        } bg-[#0C121B]/85 px-2.5 py-0.5 text-[10px] shadow backdrop-blur-sm transition hover:bg-[#131C2B]/90`}
      >
        <Award className="h-3 w-3 shrink-0 text-[#FACC15]" />
        <span className="font-bold text-[#FEF08A]">
          {current.title.split("·")[0]?.trim()}
        </span>
        <span className="hidden max-w-[160px] truncate text-[#FDE68A]/85 sm:inline">
          {current.goalLabel}
        </span>
        <span className="font-mono text-sky-300">{status.text}</span>
        {status.done ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleClaim();
            }}
            className="flex items-center gap-0.5 rounded-full bg-amber-400 px-2 py-px text-[9.5px] font-black text-ink-950 hover:bg-amber-300"
          >
            <Gift className="h-2.5 w-2.5" />
            수령
          </button>
        ) : expanded ? (
          <ChevronUp className="h-2.5 w-2.5 text-slate-400" />
        ) : (
          <ChevronDown className="h-2.5 w-2.5 text-slate-400" />
        )}
      </div>

      {expanded && (
        <div className="absolute left-0 top-full z-40 mt-1.5 w-64 rounded-xl border border-[#DFC186]/50 bg-[#0C121B]/95 p-2.5 text-[11px] text-slate-200 shadow-2xl backdrop-blur-md">
          <div className="flex items-center justify-between border-b border-white/10 pb-1.5">
            <span className="font-bold text-[#FEF08A]">{current.title}</span>
            <span className="font-mono text-[10px] text-slate-400">
              {currentIndex + 1} / {SLG_MILESTONES.length}
            </span>
          </div>

          <div className="mt-2 flex items-center gap-1">
            {SLG_MILESTONES.map((m, idx) => {
              const isClaimed = claimedIds.includes(m.id);
              const isCurrent = idx === currentIndex;
              return (
                <span
                  key={m.id}
                  className={`h-1.5 flex-1 rounded-full ${
                    isClaimed
                      ? "bg-emerald-400"
                      : isCurrent
                        ? "bg-amber-400"
                        : "bg-slate-700"
                  }`}
                />
              );
            })}
          </div>

          <div className="mt-2 space-y-1.5 text-[10.5px]">
            <div className="rounded-lg border border-white/10 bg-white/5 px-2 py-1.5">
              <div className="text-[9.5px] text-slate-400">달성 목표</div>
              <div className="font-semibold text-white">{current.goalLabel}</div>
              <div className="mt-0.5 font-mono text-[10px] text-sky-300">
                진행: {status.text}
              </div>
            </div>

            <div className="rounded-lg border border-amber-400/25 bg-amber-500/10 px-2 py-1.5">
              <div className="text-[9.5px] text-amber-200/80">완료 보상</div>
              <div className="font-bold text-amber-200">{current.rewardLabel}</div>
            </div>

            {status.done && (
              <button
                type="button"
                onClick={handleClaim}
                className="flex w-full items-center justify-center gap-1 rounded-lg bg-amber-400 py-1.5 text-[11px] font-black text-ink-950 hover:bg-amber-300"
              >
                <Gift className="h-3.5 w-3.5" />
                보상 수령하기
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
