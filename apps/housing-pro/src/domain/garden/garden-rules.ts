/**
 * 정원(Garden) 핵심 도메인 규칙 엔진
 * - 3x3 / 4x4 격자 밭 초기화, 빙고/풍년 판정, 수확·이월·초과달성 규칙
 * - 거목 4단계 진화, 에빙하우스 잡초 생성, 아침 자기 예측(Self-Calibration) 판정
 */

import type {
  BigTree,
  CropSpecies,
  DailyField,
  PlotCell,
  StudyUnit,
  TreeStage,
} from "@/domain/garden/types";

export const TREE_STAGE_THRESHOLDS: Record<TreeStage, { minNutrients: number; label: string }> = {
  1: { minNutrients: 0, label: "씨앗 · 새싹" },
  2: { minNutrients: 120, label: "어린 묘목" },
  3: { minNutrients: 380, label: "풍성한 과수" },
  4: { minNutrients: 900, label: "거목 · 세계수" },
};

export const HARVEST_NUTRIENT_BASE = 20;
export const WEED_REVIEW_NUTRIENT_BONUS = 15;
export const EXCEEDED_GOAL_NUTRIENT_BONUS = 15;
export const FERTILIZER_REFLECTION_NUTRIENTS = 30;
export const BINGO_MULTIPLIER = 1.5;

/** 누적 양분으로 거목 4단계 진화 단계 산출 */
export function computeTreeStage(totalNutrients: number): TreeStage {
  if (totalNutrients >= TREE_STAGE_THRESHOLDS[4].minNutrients) return 4;
  if (totalNutrients >= TREE_STAGE_THRESHOLDS[3].minNutrients) return 3;
  if (totalNutrients >= TREE_STAGE_THRESHOLDS[2].minNutrients) return 2;
  return 1;
}

/** 다음 진화 단계까지 진행률 (0~100) */
export function computeTreeStageProgress(totalNutrients: number): {
  stage: TreeStage;
  stageLabel: string;
  nextThreshold: number | null;
  progressPct: number;
} {
  const stage = computeTreeStage(totalNutrients);
  const stageLabel = TREE_STAGE_THRESHOLDS[stage].label;
  if (stage === 4) {
    return { stage, stageLabel, nextThreshold: null, progressPct: 100 };
  }
  const nextStage = (stage + 1) as TreeStage;
  const currentMin = TREE_STAGE_THRESHOLDS[stage].minNutrients;
  const nextMin = TREE_STAGE_THRESHOLDS[nextStage].minNutrients;
  const span = Math.max(1, nextMin - currentMin);
  const pct = Math.min(100, Math.max(0, Math.round(((totalNutrients - currentMin) / span) * 100)));
  return { stage, stageLabel, nextThreshold: nextMin, progressPct: pct };
}

/** 3x3 또는 4x4 빈 일일 밭 생성 */
export function createEmptyDailyField(params: {
  id: string;
  userId: string;
  date: string;
  gridSize?: 3 | 4;
  defaultSpecies?: CropSpecies;
}): DailyField {
  const gridSize = params.gridSize ?? 3;
  const species = params.defaultSpecies ?? "APPLE";
  const totalCells = gridSize * gridSize;
  const cells: PlotCell[] = Array.from({ length: totalCells }, (_, index) => ({
    index,
    projectId: null,
    studyUnitId: null,
    title: "",
    cellType: "NORMAL",
    cropSpecies: species,
    status: "EMPTY",
    harvestedAt: null,
  }));

  return {
    id: params.id,
    userId: params.userId,
    date: params.date,
    gridSize,
    selfPredictedCount: null,
    selfCalibrationClaimed: false,
    cells,
    bingoLinesCompleted: 0,
    isFullHarvest: false,
  };
}

export function isCellHarvested(cell: PlotCell): boolean {
  return cell.status === "HARVESTED" || cell.status === "GOLDEN_HARVESTED";
}

/** 빙고 라인(가로·세로·대각선) 목록 반환 */
export function getBingoLineIndices(gridSize: 3 | 4): number[][] {
  const lines: number[][] = [];
  for (let r = 0; r < gridSize; r += 1) {
    lines.push(Array.from({ length: gridSize }, (_, c) => r * gridSize + c));
  }
  for (let c = 0; c < gridSize; c += 1) {
    lines.push(Array.from({ length: gridSize }, (_, r) => r * gridSize + c));
  }
  lines.push(Array.from({ length: gridSize }, (_, i) => i * gridSize + i));
  lines.push(Array.from({ length: gridSize }, (_, i) => i * gridSize + (gridSize - 1 - i)));
  return lines;
}

/** 현재 완성된 빙고 라인 인덱스와 개수 계산 */
export function computeCompletedBingoLines(field: DailyField): {
  completedLines: number[][];
  count: number;
  isFullHarvest: boolean;
  harvestedCount: number;
  plantedCount: number;
} {
  const lines = getBingoLineIndices(field.gridSize);
  const completedLines = lines.filter((line) =>
    line.every((idx) => {
      const cell = field.cells[idx];
      return Boolean(cell && isCellHarvested(cell));
    })
  );
  const harvestedCount = field.cells.filter(isCellHarvested).length;
  const plantedCount = field.cells.filter((c) => c.status !== "EMPTY").length;
  const isFullHarvest =
    field.cells.length > 0 && field.cells.every((c) => isCellHarvested(c));

  return {
    completedLines,
    count: completedLines.length,
    isFullHarvest,
    harvestedCount,
    plantedCount,
  };
}

export interface HarvestOutcome {
  nextField: DailyField;
  nextTree: BigTree;
  earnedNutrients: number;
  newBingoCount: number;
  triggeredFullHarvest: boolean;
  isGolden: boolean;
  pmpRewardCandidate: number;
}

/**
 * 밭 타일 1칸 수확 시 규칙 계산:
 * - 일반 완료: 새 가지 +1, 목표 달성 시 과일 +1
 * - 잡초 복습(WEED_REVIEW) 또는 초과달성(exceededGoal): 황금 수확(GOLDEN_HARVESTED) + 황금 오라
 * - 신규 빙고 달성 시 양분 1.5배 물뿌리개 보너스 + 빙고 PMP 후보
 * - 전날 가뭄(isWilting) 상태였다면 즉시 회복
 */
export function applyPlotHarvest(params: {
  field: DailyField;
  tree: BigTree;
  cellIndex: number;
  exceededGoal?: boolean;
  nowIso: string;
}): HarvestOutcome {
  const { field, tree, cellIndex, exceededGoal = false, nowIso } = params;
  const target = field.cells[cellIndex];
  if (!target || target.status === "EMPTY" || isCellHarvested(target)) {
    return {
      nextField: field,
      nextTree: tree,
      earnedNutrients: 0,
      newBingoCount: 0,
      triggeredFullHarvest: false,
      isGolden: false,
      pmpRewardCandidate: 0,
    };
  }

  const isGolden = target.cellType === "WEED_REVIEW" || exceededGoal;
  const nextCells = field.cells.map((cell) =>
    cell.index === cellIndex
      ? {
          ...cell,
          status: isGolden ? ("GOLDEN_HARVESTED" as const) : ("HARVESTED" as const),
          harvestedAt: nowIso,
        }
      : cell
  );

  const prevBingo = field.bingoLinesCompleted;
  const prevFull = field.isFullHarvest;
  const draftField: DailyField = { ...field, cells: nextCells };
  const bingoStats = computeCompletedBingoLines(draftField);
  const newBingoCount = Math.max(0, bingoStats.count - prevBingo);
  const triggeredFullHarvest = !prevFull && bingoStats.isFullHarvest;

  let baseNutrients = HARVEST_NUTRIENT_BASE;
  if (target.cellType === "WEED_REVIEW") baseNutrients += WEED_REVIEW_NUTRIENT_BONUS;
  if (exceededGoal) baseNutrients += EXCEEDED_GOAL_NUTRIENT_BONUS;
  if (newBingoCount > 0) {
    baseNutrients = Math.round(baseNutrients * BINGO_MULTIPLIER);
  }
  if (triggeredFullHarvest) {
    baseNutrients += 40;
  }

  const nextField: DailyField = {
    ...draftField,
    bingoLinesCompleted: bingoStats.count,
    isFullHarvest: bingoStats.isFullHarvest,
  };

  const nextNutrients = tree.totalNutrients + baseNutrients;
  const nextTree: BigTree = {
    ...tree,
    totalNutrients: nextNutrients,
    branchCount: tree.branchCount + 1,
    fruitCount: tree.fruitCount + 1,
    goldenFruitCount: tree.goldenFruitCount + (isGolden ? 1 : 0),
    isWilting: false, // 수확 시 가뭄 즉시 회복
    stage: computeTreeStage(nextNutrients),
  };

  let pmpRewardCandidate = target.cellType === "WEED_REVIEW" ? 15 : 10;
  if (newBingoCount > 0) pmpRewardCandidate += newBingoCount * 20;
  if (triggeredFullHarvest) pmpRewardCandidate += 25;

  return {
    nextField,
    nextTree,
    earnedNutrients: baseNutrients,
    newBingoCount,
    triggeredFullHarvest,
    isGolden,
    pmpRewardCandidate,
  };
}

/** 오늘 미완료 타일을 내일로 이월 (잎 처짐 + 가뭄 물방울 상태 반영) */
export function applyPlotCarryover(params: {
  field: DailyField;
  tree: BigTree;
  cellIndex: number;
}): { nextField: DailyField; nextTree: BigTree } {
  const { field, tree, cellIndex } = params;
  const target = field.cells[cellIndex];
  if (!target || target.status === "EMPTY" || isCellHarvested(target)) {
    return { nextField: field, nextTree: tree };
  }

  const nextCells = field.cells.map((cell) =>
    cell.index === cellIndex
      ? {
          ...cell,
          cellType: "CARRYOVER" as const,
          status: "WILTING" as const,
        }
      : cell
  );

  return {
    nextField: { ...field, cells: nextCells },
    nextTree: { ...tree, isWilting: true },
  };
}

/** 타이머 종료 직후 소크라테스 회고(고급 거름)를 거목에 반영 */
export function applyFertilizerToTree(params: {
  tree: BigTree;
  focusMinutes: number;
}): BigTree {
  const nextNutrients = params.tree.totalNutrients + FERTILIZER_REFLECTION_NUTRIENTS;
  return {
    ...params.tree,
    totalNutrients: nextNutrients,
    totalFocusMinutes: params.tree.totalFocusMinutes + Math.max(0, Math.round(params.focusMinutes)),
    goldenFruitCount: params.tree.goldenFruitCount + 1,
    isWilting: false,
    stage: computeTreeStage(nextNutrients),
  };
}

/** 아침 자기 예측(Self-Calibration) 일치 여부 평가 */
export function evaluateSelfCalibration(field: DailyField): {
  predicted: number | null;
  harvested: number;
  isMatched: boolean;
  canClaimBonus: boolean;
} {
  const harvested = field.cells.filter(isCellHarvested).length;
  const predicted = field.selfPredictedCount;
  const isMatched = predicted !== null && predicted > 0 && predicted === harvested;
  return {
    predicted,
    harvested,
    isMatched,
    canClaimBonus: isMatched && !field.selfCalibrationClaimed,
  };
}

/** 취약(★/X) 또는 에빙하우스 망각곡선 도래 단원을 잡초 타일 후보로 추출 */
export function selectWeedCandidateUnits(units: StudyUnit[], nowIso: string, limit = 3): StudyUnit[] {
  const nowMs = Date.parse(nowIso);
  const scored = units
    .map((unit) => {
      let priority = 0;
      if (unit.masteryMark === "X") priority += 100;
      else if (unit.masteryMark === "STAR") priority += 70;

      if (unit.nextForgettingReviewAt) {
        const dueMs = Date.parse(unit.nextForgettingReviewAt);
        if (Number.isFinite(dueMs) && dueMs <= nowMs) {
          priority += 80;
        }
      }
      return { unit, priority };
    })
    .filter((item) => item.priority > 0)
    .sort((a, b) => b.priority - a.priority);

  return scored.slice(0, limit).map((item) => item.unit);
}

/** 에빙하우스 다음 복습 일자 산출 (1일 -> 3일 -> 7일 -> 14일 -> 30일) */
export function computeNextForgettingIso(completedRounds: number, nowIso: string): string {
  const days =
    completedRounds <= 1
      ? 1
      : completedRounds === 2
        ? 3
        : completedRounds === 3
          ? 7
          : completedRounds === 4
            ? 14
            : 30;
  const base = new Date(nowIso);
  base.setUTCDate(base.getUTCDate() + days);
  return base.toISOString();
}
