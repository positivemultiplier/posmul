"use client";

import { useEffect, useMemo, useState } from "react";
import { Award, CheckCircle2, Gift } from "lucide-react";
import type {
  BattleReportEntity,
  CityEntity,
  HexTileEntity,
  PlayerEntity,
} from "@/domain/entities/game-models";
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
 * Cycle 3-2: 컴팩트 5단계 SLG 개척 마일스톤 HUD (상단 중앙 1줄 전술 칩)
 * - 장문 설명 없이 현재 목표 1개 · 진행률 · 원클릭 보상 수령만 깔끔하게 표시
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

  if (!player) return null;

  const current = SLG_MILESTONES.find((m) => !claimedIds.includes(m.id)) ?? null;
  if (!current) return null;

  const status = progressById[current.id] ?? { done: false, text: "0/1" };

  const handleClaim = () => {
    if (!status.done) return;
    const next = [...claimedIds, current.id];
    setClaimedIds(next);
    try {
      window.localStorage.setItem(SLG_MILESTONES_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // 무시
    }
    soundEngine.playFanfare(false);
    onClaimReward(current);
  };

  return (
    <div className="pointer-events-auto mx-auto mt-1 flex max-w-[94vw] items-center gap-2 rounded-full border border-[#DFC186]/55 bg-[#0E1520]/90 px-3 py-1 text-[10.5px] shadow-lg backdrop-blur-md">
      <Award className="h-3.5 w-3.5 shrink-0 text-[#FACC15]" />
      <span className="shrink-0 font-black text-[#FEF08A]">{current.title}</span>
      <span className="truncate text-[#DCE6F0]">
        {current.goalLabel}{" "}
        <strong className="font-mono text-sky-300">({status.text})</strong>
      </span>
      {status.done ? (
        <button
          type="button"
          onClick={handleClaim}
          className="flex shrink-0 animate-pulse items-center gap-1 rounded-full border border-amber-300 bg-amber-400 px-2.5 py-0.5 text-[10px] font-black text-ink-950 hover:bg-amber-300"
        >
          <Gift className="h-3 w-3" />
          보상 수령
        </button>
      ) : (
        <span className="hidden shrink-0 items-center gap-0.5 font-mono text-[9.5px] text-emerald-300/90 sm:inline-flex">
          <CheckCircle2 className="h-3 w-3" />
          {current.rewardLabel}
        </span>
      )}
    </div>
  );
}
