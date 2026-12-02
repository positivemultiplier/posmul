"use client";

import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Droplets, Home, Mail, Moon, Sparkles, Sun } from "lucide-react";
import {
  CozyAtmosphereLayer,
  type AtmosphereMode,
} from "@/components/garden/CozyAtmosphereLayer";
import type { BigTree, DailyField } from "@/domain/garden/types";
import { computeCompletedBingoLines, isCellHarvested } from "@/domain/garden/garden-rules";

export interface HarvestBurstEvent {
  cellIndex: number;
  label: string;
  isGolden: boolean;
  key: number;
}

interface IsometricGardenStageProps {
  tree: BigTree;
  field: DailyField;
  selectedCellIndex: number | null;
  onlineNeighborsCount: number;
  harvestBurst?: HarvestBurstEvent | null;
  onSelectCell: (index: number) => void;
  onClickHealingCabin: () => void;
  onClickMailbox: () => void;
}

type MoodOverride = "auto" | "early" | "lush" | "worldtree" | "night";

/** 크롭본(1030x744) 속 3x3 나무 밭 실측 4꼭짓점 기준 정밀 타일 중심 좌표 */
function getOverlayIsoCenter(index: number, gridSize: 3 | 4): { x: number; y: number } {
  const row = Math.floor(index / gridSize);
  const col = index % gridSize;
  if (gridSize === 3) {
    return {
      x: 50.2 + col * 7.1 - row * 7.2,
      y: 60.8 + col * 4.9 + row * 5.1,
    };
  }
  return {
    x: 50.2 + col * 5.3 - row * 5.4,
    y: 59.5 + col * 3.7 + row * 3.8,
  };
}

function getDiamond(cx: number, cy: number, hw: number, hh: number): string {
  return `${cx},${cy - hh} ${cx + hw},${cy} ${cx},${cy + hh} ${cx - hw},${cy}`;
}

export function IsometricGardenStage({
  tree,
  field,
  selectedCellIndex,
  onlineNeighborsCount,
  harvestBurst,
  onSelectCell,
  onClickHealingCabin,
  onClickMailbox,
}: IsometricGardenStageProps) {
  const [moodOverride, setMoodOverride] = useState<MoodOverride>("auto");
  const bingoStats = useMemo(() => computeCompletedBingoLines(field), [field]);

  const { artSrc, moodLabel, isNight, atmosphereMode } = useMemo<{
    artSrc: string;
    moodLabel: string;
    isNight: boolean;
    atmosphereMode: AtmosphereMode;
  }>(() => {
    if (moodOverride === "early") {
      return {
        artSrc: "/art/garden-early.jpg",
        moodLabel: "아침 햇살",
        isNight: false,
        atmosphereMode: "morning",
      };
    }
    if (moodOverride === "lush") {
      return {
        artSrc: "/art/garden-lush.jpg",
        moodLabel: "노을 풍년",
        isNight: false,
        atmosphereMode: "golden",
      };
    }
    if (moodOverride === "worldtree") {
      return {
        artSrc: "/art/garden-worldtree.jpg",
        moodLabel: "전설의 세계수",
        isNight: false,
        atmosphereMode: "golden",
      };
    }
    if (moodOverride === "night") {
      return {
        artSrc: "/art/garden-night.jpg",
        moodLabel: "별빛 심야",
        isNight: true,
        atmosphereMode: "night",
      };
    }
    const hour = new Date().getHours();
    if (hour >= 20 || hour < 5) {
      return {
        artSrc: "/art/garden-night.jpg",
        moodLabel: "별빛 심야",
        isNight: true,
        atmosphereMode: "night",
      };
    }
    if (tree.stage >= 4 || bingoStats.isFullHarvest) {
      return {
        artSrc: "/art/garden-worldtree.jpg",
        moodLabel: "전설의 세계수",
        isNight: false,
        atmosphereMode: "golden",
      };
    }
    if (tree.stage >= 3 || bingoStats.harvestedCount >= 4) {
      return {
        artSrc: "/art/garden-lush.jpg",
        moodLabel: "노을 풍년",
        isNight: false,
        atmosphereMode: "golden",
      };
    }
    return {
      artSrc: "/art/garden-early.jpg",
      moodLabel: "아침 햇살",
      isNight: false,
      atmosphereMode: "morning",
    };
  }, [moodOverride, tree.stage, bingoStats.harvestedCount, bingoStats.isFullHarvest]);

  const hw = field.gridSize === 3 ? 6.7 : 5.0;
  const hh = field.gridSize === 3 ? 4.6 : 3.5;
  const burstPos = harvestBurst
    ? getOverlayIsoCenter(harvestBurst.cellIndex, field.gridSize)
    : null;

  const cycleMood = () => {
    setMoodOverride((prev) =>
      prev === "auto"
        ? "lush"
        : prev === "lush"
          ? "worldtree"
          : prev === "worldtree"
            ? "night"
            : prev === "night"
              ? "early"
              : "auto"
    );
  };

  return (
    <div className="relative w-full overflow-hidden rounded-2xl border border-[var(--hp-border-strong)] shadow-xl bg-[#18241C]">
      <div className="relative aspect-[1030/744] w-full overflow-hidden">
        <img
          src={artSrc}
          alt="2.5D 아이소메트릭 나의 사과나무 정원"
          className="w-full h-full object-cover object-center scale-[1.01] transition-all duration-700 select-none"
        />

        <div className="absolute inset-0 bg-gradient-to-b from-black/35 via-transparent to-black/45 pointer-events-none" />

        {/* 살아 숨 쉬는 감성 환경 파티클 레이어 */}
        <CozyAtmosphereLayer mode={atmosphereMode} />

        {/* 가뭄 물방울 알림 */}
        {tree.isWilting && (
          <motion.div
            animate={{ y: [0, -4, 0] }}
            transition={{ duration: 1.8, repeat: Infinity }}
            className="absolute left-[47%] top-[24%] -translate-x-1/2 px-2 py-0.5 rounded-full bg-sky-500/85 text-white text-[10px] font-bold flex items-center gap-1 shadow"
          >
            <Droplets className="w-3 h-3" />
            <span>물주기 필요</span>
          </motion.div>
        )}

        {/* 황금 열매 오라 배지 */}
        {tree.goldenFruitCount > 0 && (
          <motion.div
            animate={{ opacity: [0.7, 1, 0.7] }}
            transition={{ duration: 2.6, repeat: Infinity }}
            className="absolute left-[48%] top-[12%] -translate-x-1/2 px-2.5 py-0.5 rounded-full bg-amber-300/95 text-slate-950 text-[10px] font-bold flex items-center gap-1 shadow-lg"
          >
            <Sparkles className="w-3 h-3" />
            <span>황금 열매 ×{tree.goldenFruitCount}</span>
          </motion.div>
        )}

        {/* 원경 힐링룸 오두막 핫스팟 */}
        <button
          type="button"
          onClick={onClickHealingCabin}
          className="absolute right-[3%] top-[8%] px-2.5 py-1 rounded-full bg-black/55 hover:bg-black/75 backdrop-blur-md border border-amber-200/35 text-[10.5px] font-semibold text-amber-100 flex items-center gap-1 shadow transition"
        >
          <Home className="w-3 h-3 text-amber-300" />
          <span>힐링룸 오두막 ↗</span>
        </button>

        {/* PMP 우체통 핫스팟 */}
        <button
          type="button"
          onClick={onClickMailbox}
          className="absolute left-[68%] top-[43%] -translate-x-1/2 px-2 py-0.5 rounded-full bg-black/55 hover:bg-black/75 backdrop-blur-md border border-white/25 text-[10px] font-medium text-white flex items-center gap-1 shadow transition"
        >
          <Mail className="w-3 h-3 text-rose-300" />
          <span>PMP 우체통</span>
        </button>

        {/* 수확 → 거목 수관으로 양분이 날아가는 Fly-to-Tree 애니메이션 */}
        {harvestBurst && burstPos && (
          <>
            <motion.div
              key={`orb-${harvestBurst.key}`}
              initial={{
                left: `${burstPos.x}%`,
                top: `${burstPos.y}%`,
                scale: 1.2,
                opacity: 1,
              }}
              animate={{
                left: "50%",
                top: "24%",
                scale: 0.45,
                opacity: [1, 1, 0],
              }}
              transition={{ duration: 1.15, ease: "easeInOut" }}
              className={`absolute -translate-x-1/2 -translate-y-1/2 w-4 h-4 rounded-full pointer-events-none ${
                harvestBurst.isGolden
                  ? "bg-amber-300 shadow-[0_0_18px_#FDE047]"
                  : "bg-rose-400 shadow-[0_0_14px_#FB7185]"
              }`}
            />
            <motion.div
              key={`lbl-${harvestBurst.key}`}
              style={{ left: `${burstPos.x}%`, top: `${burstPos.y}%` }}
              initial={{ opacity: 1, y: 0, scale: 0.85 }}
              animate={{ opacity: 0, y: -38, scale: 1.08 }}
              transition={{ duration: 1.4, ease: "easeOut" }}
              className={`absolute -translate-x-1/2 -translate-y-full px-2.5 py-1 rounded-full text-[11px] font-bold shadow-lg pointer-events-none whitespace-nowrap ${
                harvestBurst.isGolden
                  ? "bg-amber-300 text-slate-950"
                  : "bg-emerald-400 text-slate-950"
              }`}
            >
              {harvestBurst.label}
            </motion.div>
          </>
        )}

        {/* 근경 3x3 아이소메트릭 밭 정교 벡터 타일 오버레이 */}
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full"
          aria-label="3x3 밭 타일 선택 레이어"
        >
          {field.cells.map((cell) => {
            const { x, y } = getOverlayIsoCenter(cell.index, field.gridSize);
            const selected = selectedCellIndex === cell.index;
            const harvested = isCellHarvested(cell);
            const isGolden = cell.status === "GOLDEN_HARVESTED";
            const isWeed = cell.cellType === "WEED_REVIEW" && cell.status === "PLANTED";

            return (
              <g
                key={cell.index}
                onClick={() => onSelectCell(cell.index)}
                className="cursor-pointer"
              >
                <polygon
                  points={getDiamond(x, y, hw, hh)}
                  fill={
                    selected
                      ? "rgba(253, 224, 71, 0.30)"
                      : isGolden
                        ? "rgba(250, 204, 21, 0.22)"
                        : harvested
                          ? "rgba(74, 222, 128, 0.16)"
                          : isWeed
                            ? "rgba(249, 115, 22, 0.24)"
                            : "rgba(255, 255, 255, 0.03)"
                  }
                  stroke={
                    selected
                      ? "#FDE047"
                      : isGolden
                        ? "rgba(253, 224, 71, 0.8)"
                        : isWeed
                          ? "rgba(251, 146, 60, 0.85)"
                          : "rgba(255, 255, 255, 0.24)"
                  }
                  strokeWidth={selected ? 0.9 : 0.38}
                />
                {/* 수확 완료 정교 벡터 사과 & 황금 후광 */}
                {harvested && (
                  <g>
                    {isGolden && (
                      <circle cx={x} cy={y} r={3.2} fill="rgba(253, 224, 71, 0.38)" />
                    )}
                    <circle
                      cx={x}
                      cy={y + 0.3}
                      r={2.1}
                      fill={isGolden ? "#FACC15" : "#EF4444"}
                      stroke="#FFFBEB"
                      strokeWidth={0.45}
                    />
                    <circle cx={x - 0.65} cy={y - 0.35} r={0.55} fill="rgba(255,255,255,0.75)" />
                    <path
                      d={`M ${x} ${y - 1.7} Q ${x + 1.1} ${y - 2.9} ${x + 1.8} ${y - 2.0}`}
                      stroke="#4ADE80"
                      strokeWidth={0.6}
                      fill="none"
                    />
                  </g>
                )}
                {isWeed && (
                  <g>
                    <circle cx={x} cy={y} r={2.3} fill="rgba(234, 88, 12, 0.85)" />
                    <text
                      x={x}
                      y={y + 1.15}
                      textAnchor="middle"
                      fontSize={3.4}
                      fontWeight="bold"
                      fill="#FFF7ED"
                    >
                      !
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          {bingoStats.completedLines.map((line, idx) => {
            const first = getOverlayIsoCenter(line[0], field.gridSize);
            const last = getOverlayIsoCenter(line[line.length - 1], field.gridSize);
            return (
              <line
                key={idx}
                x1={first.x}
                y1={first.y}
                x2={last.x}
                y2={last.y}
                stroke="#FDE047"
                strokeWidth={0.95}
                strokeDasharray="1.8 1.2"
                pointerEvents="none"
              />
            );
          })}
        </svg>

        {/* 상단 무드 전환 버튼 */}
        <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
          <button
            type="button"
            onClick={cycleMood}
            className="px-2.5 py-1 rounded-full bg-black/55 backdrop-blur-md text-[11px] text-amber-100 font-medium border border-white/15 flex items-center gap-1 hover:bg-black/75 transition"
          >
            {isNight ? <Moon className="w-3 h-3" /> : <Sun className="w-3 h-3" />}
            <span>
              {moodLabel} · Lv.{tree.stage}
            </span>
          </button>
        </div>

        {/* 하단 이웃 온기 & 풍년 배지 */}
        <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2 pointer-events-none">
          <span className="px-2.5 py-1 rounded-full bg-black/55 backdrop-blur-md text-[10.5px] text-amber-100 font-medium border border-white/15">
            언덕 너머 불빛 · 이웃 {onlineNeighborsCount}명 집중 중
          </span>
          {bingoStats.isFullHarvest ? (
            <span className="px-2.5 py-1 rounded-full bg-amber-300/95 text-slate-950 text-[10.5px] font-bold shadow">
              풍년 축제 달성!
            </span>
          ) : (
            <span className="px-2.5 py-1 rounded-full bg-black/55 backdrop-blur-md text-[10.5px] text-white/90 border border-white/15">
              밭 타일을 탭해 수확하세요
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
