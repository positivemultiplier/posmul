"use client";

import { CheckCircle2, Compass, Crown, X } from "lucide-react";
import { useState } from "react";
import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
import { soundEngine } from "../assets/sound-engine";

export interface EarlyPioneeringMissionBarProps {
  readonly snapshot: WorldSnapshotDto;
  readonly homeCoord: { readonly q: number; readonly r: number };
  readonly onFocusCoord: (q: number, r: number) => void;
  readonly onOpenCastleView: () => void;
  readonly onOpenSquadModal: () => void;
}

interface MissionStep {
  readonly id: string;
  readonly stepNum: number;
  readonly title: string;
  readonly progressText: string;
  readonly actionLabel: string;
  readonly done: boolean;
  readonly onAction: () => void;
}

/**
 * 1줄 컴팩트 초반 개척 미션 바 (SLG 디렉터 1순위 채택 · 레드팀 팝업 과밀 금지 원칙 준수)
 * - 화면을 가리지 않는 단일 1줄 다크·황금 배너로 초반 10분 핵심 루프(개척→확장→내성→정비→도로→관문) 안내
 * - 완료 후 자동으로 간결한 패권 현황 배지로 전환, 언제든 접기 가능
 */
export function EarlyPioneeringMissionBar({
  snapshot,
  homeCoord,
  onFocusCoord,
  onOpenCastleView,
  onOpenSquadModal,
}: EarlyPioneeringMissionBarProps) {
  const [dismissed, setDismissed] = useState(false);
  const myPlayer = snapshot.myPlayer;
  if (!myPlayer || dismissed) return null;

  const homeKeys = new Set([
    `${homeCoord.q},${homeCoord.r}`,
    `${homeCoord.q + 1},${homeCoord.r}`,
    `${homeCoord.q},${homeCoord.r + 1}`,
    `${homeCoord.q + 1},${homeCoord.r + 1}`,
  ]);

  const myOwnedNonHomeTiles = snapshot.tiles.filter(
    (t) =>
      t.ownerPlayerId === myPlayer.id &&
      !t.isRoad &&
      !t.cityId &&
      !homeKeys.has(`${t.q},${t.r}`)
  );
  const myRoadCount = snapshot.tiles.filter(
    (t) => t.ownerPlayerId === myPlayer.id && t.isRoad
  ).length;
  const nonHomeCount = myOwnedNonHomeTiles.length;
  const totalBuildingLevels = Object.values(myPlayer.buildings ?? {}).reduce(
    (sum, lv) => sum + (typeof lv === "number" ? lv : 0),
    0
  );
  const maxSquadTroops = snapshot.mySquads.reduce(
    (mx, sq) => Math.max(mx, sq.troopsCount),
    0
  );

  // 주변 추천 빈 토지 찾기 (카메라 점프용)
  const findNearestTargetTile = (minLv: number, maxLv: number) => {
    let best: { q: number; r: number; dist: number } | null = null;
    for (const t of snapshot.tiles) {
      if (t.ownerPlayerId !== null || t.cityId !== null) continue;
      if (t.terrain === "MOUNTAIN" || t.terrain === "RIVER" || t.terrain === "PASS" || t.terrain === "CITY") {
        continue;
      }
      if (t.resourceLevel < minLv || t.resourceLevel > maxLv) continue;
      const dist = Math.hypot(t.q - homeCoord.q, t.r - homeCoord.r);
      if (!best || dist < best.dist) {
        best = { q: t.q, r: t.r, dist };
      }
    }
    return best ?? { q: homeCoord.q + 2, r: homeCoord.r };
  };

  const findNearestCity = () => {
    let best: { q: number; r: number; dist: number } | null = null;
    for (const c of snapshot.cities) {
      const dist = Math.hypot(c.centerQ - homeCoord.q, c.centerR - homeCoord.r);
      if (!best || dist < best.dist) {
        best = { q: c.centerQ, r: c.centerR, dist };
      }
    }
    return best ?? { q: 60, r: 60 };
  };

  const steps: ReadonlyArray<MissionStep> = [
    {
      id: "first-tile",
      stepNum: 1,
      title: "첫 영토 개척 (주변 토지 1칸 점령)",
      progressText: `${Math.min(nonHomeCount, 1)}/1`,
      actionLabel: "토지 찾기",
      done: nonHomeCount >= 1,
      onAction: () => {
        const pt = findNearestTargetTile(1, 3);
        onFocusCoord(pt.q, pt.r);
      },
    },
    {
      id: "expand-5",
      stepNum: 2,
      title: "영지 확장 (비본성 토지 5칸 점령)",
      progressText: `${Math.min(nonHomeCount, 5)}/5`,
      actionLabel: "확장 이동",
      done: nonHomeCount >= 5,
      onAction: () => {
        const pt = findNearestTargetTile(1, 4);
        onFocusCoord(pt.q, pt.r);
      },
    },
    {
      id: "inner-upgrade",
      stepNum: 3,
      title: "내성 전각 증축 (전각 총합 Lv.12 달성)",
      progressText: `Lv.${totalBuildingLevels}/12`,
      actionLabel: "내성 이동",
      done: totalBuildingLevels >= 12,
      onAction: onOpenCastleView,
    },
    {
      id: "squad-ready",
      stepNum: 4,
      title: "주력 부대 편성·징병 (병력 3,000 이상)",
      progressText: `${maxSquadTroops.toLocaleString()}/3,000`,
      actionLabel: "부대 편성",
      done: maxSquadTroops >= 3000,
      onAction: onOpenSquadModal,
    },
    {
      id: "road-or-10",
      stepNum: 5,
      title: "원거리 연속 점령 · 도로 연결 (도로 1칸 또는 영지 10칸)",
      progressText: myRoadCount > 0 ? `도로 ${myRoadCount}칸` : `영지 ${Math.min(nonHomeCount, 10)}/10`,
      actionLabel: "원거리 탐색",
      done: myRoadCount >= 1 || nonHomeCount >= 10,
      onAction: () => {
        const pt = findNearestTargetTile(3, 6);
        onFocusCoord(pt.q, pt.r);
      },
    },
    {
      id: "gate-hegemony",
      stepNum: 6,
      title: "관문·성채 정찰 및 중원 패권 진출 (영지 15칸)",
      progressText: `${Math.min(nonHomeCount, 15)}/15`,
      actionLabel: "관문 보기",
      done: nonHomeCount >= 15,
      onAction: () => {
        const city = findNearestCity();
        onFocusCoord(city.q, city.r);
      },
    },
  ];

  const activeStep = steps.find((s) => !s.done) ?? null;

  return (
    <div className="pointer-events-auto flex items-center gap-2 rounded-[3px] border border-[#BDA06E]/55 bg-[#12171F]/92 px-2.5 py-1 text-[11px] text-[#F5ECD7] shadow-[0_4px_14px_rgba(0,0,0,0.45)] backdrop-blur-sm">
      {activeStep ? (
        <>
          <span className="flex shrink-0 items-center gap-1 rounded-[2px] border border-amber-400/45 bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-black text-amber-300">
            <Compass className="h-3 w-3" />
            개척 {activeStep.stepNum}/6
          </span>
          <span className="truncate font-semibold text-[#FFF7E2]">{activeStep.title}</span>
          <span className="shrink-0 font-mono text-[10px] font-bold text-[#DFC186]">
            ({activeStep.progressText})
          </span>
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              activeStep.onAction();
            }}
            className="shrink-0 rounded-[2px] border border-[#DFC186]/70 bg-gradient-to-b from-[#6A4F23] to-[#463315] px-2 py-0.5 text-[10px] font-black text-[#FFF7E2] transition hover:brightness-110"
          >
            {activeStep.actionLabel}
          </button>
        </>
      ) : (
        <>
          <span className="flex shrink-0 items-center gap-1 font-bold text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5" />
            초반 개척 완료
          </span>
          <span className="flex items-center gap-1 font-mono text-[10.5px] text-[#DFC186]">
            <Crown className="h-3 w-3 text-amber-300" />
            영지 {nonHomeCount}칸 · 도로 {myRoadCount}칸 · 중원 패권 진행 중
          </span>
        </>
      )}
      <button
        type="button"
        onClick={() => {
          soundEngine.playClick();
          setDismissed(true);
        }}
        title="개척 목표 바 숨기기"
        className="ml-0.5 shrink-0 rounded p-0.5 text-slate-400 transition hover:bg-slate-800 hover:text-slate-200"
      >
        <X className="h-3 w-3" />
      </button>
    </div>
  );
}
