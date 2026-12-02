/**
 * ProGardenProvider용 순수 상태 변환 헬퍼 (Strangler Fig · 500줄 위생 분리)
 */

import type {
  BigTree,
  CropSpecies,
  DailyField,
  FruitGrade,
  FruitMemory,
  MasteryMark,
  ProjectCategory,
  SeedProject,
  StudyUnit,
} from "@/domain/garden/types";
import type { ByoLlmMessage } from "@/domain/ai-gardener/protocol";

export interface ActionNotice {
  message: string;
  pmpMessage?: string;
}

export interface ProGardenContextValue {
  todayISO: string;
  trees: BigTree[];
  activeTree: BigTree;
  archivedTrees: BigTree[];
  projects: SeedProject[];
  activeProject: SeedProject;
  units: StudyUnit[];
  dailyField: DailyField;
  memories: FruitMemory[];
  lastNotice: ActionNotice | null;
  clearNotice: () => void;
  setActiveProjectId: (projectId: string) => void;
  createProject: (input: {
    title: string;
    category: ProjectCategory;
    cropSpecies?: CropSpecies;
    targetRounds?: number;
    unitTitles: string[];
    plantIntoField?: boolean;
  }) => SeedProject;
  plantUnitInCell: (cellIndex: number, unitId: string) => void;
  autoFillFieldWithWeeds: () => void;
  syncFieldFromStudyPlan: (
    items: Array<{ title: string; isWeed: boolean; completed?: boolean }>
  ) => void;
  harvestCell: (cellIndex: number, options?: { exceededGoal?: boolean }) => Promise<void>;
  carryoverCell: (cellIndex: number) => void;
  updateUnitMastery: (unitId: string, mark: MasteryMark) => void;
  setSelfPrediction: (count: number) => void;
  claimSelfCalibrationBonus: () => Promise<void>;
  saveFruitReflection: (input: {
    unitId?: string | null;
    unitTitle: string;
    aiPromptQuestion: string;
    userReflection: string;
    tags: string[];
    grade?: FruitGrade;
    focusMinutes?: number;
    focusSessionId?: string | null;
  }) => Promise<void>;
  archiveActiveTreeToForest: () => void;
  applyByoLlmMessage: (msg: ByoLlmMessage) => Promise<string>;
}
import {
  createEmptyDailyField,
  selectWeedCandidateUnits,
} from "@/domain/garden/garden-rules";
import {
  createStarterGardenSeed,
  getDefaultCropForCategory,
} from "@/domain/planner/presets";

export interface PersistedGardenState {
  trees: BigTree[];
  projects: SeedProject[];
  units: StudyUnit[];
  dailyField: DailyField;
  memories: FruitMemory[];
  activeProjectId: string;
}

export function createUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function buildFreshGardenState(
  userId: string,
  todayISO: string
): PersistedGardenState {
  const nowIso = new Date().toISOString();
  const seed = createStarterGardenSeed({ userId, todayISO, nowIso });
  const treeId = createUuid();
  const projectId = createUuid();
  const unitIdMap = new Map<string, string>();
  const units = seed.units.map((u) => {
    const nextId = createUuid();
    unitIdMap.set(u.id, nextId);
    return { ...u, id: nextId, projectId };
  });
  const trees = seed.trees.map((t) => ({ ...t, id: treeId, projectId }));
  const projects = seed.projects.map((p) => ({ ...p, id: projectId, bigTreeId: treeId }));
  const dailyField: DailyField = {
    ...seed.dailyField,
    id: createUuid(),
    cells: seed.dailyField.cells.map((c) => ({
      ...c,
      projectId: c.projectId ? projectId : null,
      studyUnitId: c.studyUnitId ? unitIdMap.get(c.studyUnitId) ?? null : null,
    })),
  };

  return {
    trees,
    projects,
    units,
    dailyField,
    memories: [],
    activeProjectId: projectId,
  };
}

/** 날짜 변경(04:00) 시 새 흙 초기화 + 미완료/이월 작물 익일 자동 배치 */
export function rolloverFieldIfNewDay(
  parsed: Partial<PersistedGardenState>,
  userId: string,
  todayISO: string
): PersistedGardenState | null {
  if (
    !Array.isArray(parsed.trees) ||
    parsed.trees.length === 0 ||
    !Array.isArray(parsed.projects) ||
    parsed.projects.length === 0 ||
    !parsed.dailyField
  ) {
    return null;
  }

  let nextField = parsed.dailyField;
  if (nextField.date !== todayISO) {
    const carryoverCells = nextField.cells.filter(
      (c) => c.status === "PLANTED" || c.status === "WILTING"
    );
    const fresh = createEmptyDailyField({
      id: createUuid(),
      userId,
      date: todayISO,
      gridSize: nextField.gridSize,
      defaultSpecies: parsed.projects[0]?.cropSpecies ?? "APPLE",
    });
    carryoverCells.slice(0, fresh.cells.length).forEach((c, idx) => {
      fresh.cells[idx] = {
        ...c,
        index: idx,
        cellType: "CARRYOVER",
        status: "PLANTED",
        harvestedAt: null,
      };
    });
    nextField = fresh;
  }

  return {
    trees: parsed.trees,
    projects: parsed.projects,
    units: Array.isArray(parsed.units) ? parsed.units : [],
    dailyField: nextField,
    memories: Array.isArray(parsed.memories) ? parsed.memories : [],
    activeProjectId: parsed.activeProjectId || parsed.projects[0].id,
  };
}

export function appendNewProjectToState(
  prev: PersistedGardenState,
  input: {
    userId: string;
    todayISO: string;
    title: string;
    category: ProjectCategory;
    cropSpecies?: CropSpecies;
    targetRounds?: number;
    unitTitles: string[];
    plantIntoField?: boolean;
  }
): { nextState: PersistedGardenState; createdProject: SeedProject } {
  const nowIso = new Date().toISOString();
  const species = input.cropSpecies ?? getDefaultCropForCategory(input.category);
  const treeId = createUuid();
  const projectId = createUuid();
  const targetRounds = Math.min(100, Math.max(1, input.targetRounds ?? 3));

  const newTree: BigTree = {
    id: treeId,
    userId: input.userId,
    projectId,
    title: input.title.trim(),
    species,
    totalNutrients: 0,
    totalFocusMinutes: 0,
    branchCount: 0,
    fruitCount: 0,
    goldenFruitCount: 0,
    isWilting: false,
    stage: 1,
    isArchivedToForest: false,
    archivedAt: null,
  };

  const createdProject: SeedProject = {
    id: projectId,
    userId: input.userId,
    category: input.category,
    cropSpecies: species,
    title: input.title.trim(),
    targetRounds,
    isPublicTemplate: false,
    bigTreeId: treeId,
    createdAt: nowIso,
  };

  const cleanTitles = input.unitTitles.map((t) => t.trim()).filter(Boolean);
  const newUnits: StudyUnit[] = (cleanTitles.length > 0 ? cleanTitles : ["1단원 시작하기"]).map(
    (title, idx) => ({
      id: createUuid(),
      projectId,
      parentId: null,
      orderIndex: idx,
      title,
      completedRounds: 0,
      targetRounds,
      masteryMark: "NONE",
      estimatedMinutes: 30,
      scheduledDate: idx < 3 ? input.todayISO : null,
      lastReviewedAt: null,
      nextForgettingReviewAt: null,
    })
  );

  const nextCells = [...prev.dailyField.cells];
  if (input.plantIntoField) {
    let uIdx = 0;
    for (let i = 0; i < nextCells.length && uIdx < newUnits.length; i += 1) {
      if (nextCells[i].status === "EMPTY") {
        const unit = newUnits[uIdx];
        nextCells[i] = {
          index: i,
          projectId,
          studyUnitId: unit.id,
          title: unit.title,
          cellType: "NORMAL",
          cropSpecies: species,
          status: "PLANTED",
          harvestedAt: null,
        };
        uIdx += 1;
      }
    }
  }

  return {
    createdProject,
    nextState: {
      ...prev,
      trees: [...prev.trees, newTree],
      projects: [...prev.projects, createdProject],
      units: [...prev.units, ...newUnits],
      dailyField: { ...prev.dailyField, cells: nextCells },
      activeProjectId: projectId,
    },
  };
}

export function fillEmptyCellsWithWeeds(
  prev: PersistedGardenState,
  nowIso: string
): PersistedGardenState {
  const weeds = selectWeedCandidateUnits(prev.units, nowIso, 4);
  const existingIds = new Set(
    prev.dailyField.cells.map((c) => c.studyUnitId).filter(Boolean)
  );
  const candidates = [
    ...weeds,
    ...prev.units.filter((u) => !existingIds.has(u.id)),
  ].filter((u) => !existingIds.has(u.id));

  let cursor = 0;
  const nextCells = prev.dailyField.cells.map((cell) => {
    if (cell.status !== "EMPTY" || cursor >= candidates.length) return cell;
    const unit = candidates[cursor];
    cursor += 1;
    existingIds.add(unit.id);
    const proj = prev.projects.find((p) => p.id === unit.projectId);
    const isWeed =
      unit.masteryMark === "STAR" ||
      unit.masteryMark === "X" ||
      Boolean(unit.nextForgettingReviewAt && unit.nextForgettingReviewAt <= nowIso);
    return {
      index: cell.index,
      projectId: unit.projectId,
      studyUnitId: unit.id,
      title: unit.title,
      cellType: isWeed ? ("WEED_REVIEW" as const) : ("NORMAL" as const),
      cropSpecies: proj?.cropSpecies ?? "APPLE",
      status: "PLANTED" as const,
      harvestedAt: null,
    };
  });

  return { ...prev, dailyField: { ...prev.dailyField, cells: nextCells } };
}

export function archiveTreeInState(
  prev: PersistedGardenState,
  params: {
    userId: string;
    activeProject: SeedProject;
    activeTree: BigTree;
    nowIso: string;
  }
): PersistedGardenState {
  const newTreeId = createUuid();
  const freshTree: BigTree = {
    id: newTreeId,
    userId: params.userId,
    projectId: params.activeProject.id,
    title: `${params.activeProject.title} (새 시즌)`,
    species: params.activeProject.cropSpecies,
    totalNutrients: 0,
    totalFocusMinutes: 0,
    branchCount: 0,
    fruitCount: 0,
    goldenFruitCount: 0,
    isWilting: false,
    stage: 1,
    isArchivedToForest: false,
    archivedAt: null,
  };

  return {
    ...prev,
    trees: [
      ...prev.trees.map((t) =>
        t.id === params.activeTree.id
          ? { ...t, isArchivedToForest: true, archivedAt: params.nowIso }
          : t
      ),
      freshTree,
    ],
    projects: prev.projects.map((p) =>
      p.id === params.activeProject.id ? { ...p, bigTreeId: newTreeId } : p
    ),
  };
}

export function rebalanceDailyFieldInState(
  prev: PersistedGardenState,
  params: {
    userId: string;
    defaultSpecies: CropSpecies;
    recommendedUnitIds: string[];
    selfPredictedCount?: number;
  }
): PersistedGardenState {
  const fresh = createEmptyDailyField({
    id: prev.dailyField.id,
    userId: params.userId,
    date: prev.dailyField.date,
    gridSize: prev.dailyField.gridSize,
    defaultSpecies: params.defaultSpecies,
  });

  params.recommendedUnitIds.slice(0, fresh.cells.length).forEach((uid, idx) => {
    const unit = prev.units.find((u) => u.id === uid);
    if (!unit) return;
    const proj = prev.projects.find((p) => p.id === unit.projectId);
    fresh.cells[idx] = {
      index: idx,
      projectId: unit.projectId,
      studyUnitId: unit.id,
      title: unit.title,
      cellType:
        unit.masteryMark === "STAR" || unit.masteryMark === "X"
          ? "WEED_REVIEW"
          : "NORMAL",
      cropSpecies: proj?.cropSpecies ?? params.defaultSpecies,
      status: "PLANTED",
      harvestedAt: null,
    };
  });

  if (typeof params.selfPredictedCount === "number") {
    fresh.selfPredictedCount = params.selfPredictedCount;
  }

  return { ...prev, dailyField: fresh };
}

export function syncFieldFromStudyItemsInState(
  prev: PersistedGardenState,
  params: {
    activeProject: SeedProject;
    items: Array<{ title: string; isWeed: boolean; completed?: boolean }>;
    nowIso: string;
  }
): PersistedGardenState {
  if (params.items.length === 0) return prev;
  const nextCells = prev.dailyField.cells.map((cell, idx) => {
    const item = params.items[idx];
    if (!item) return cell;
    // 이미 오늘 수확된 칸은 보존
    if (cell.status === "HARVESTED" || cell.status === "GOLDEN_HARVESTED") {
      return cell;
    }
    return {
      index: idx,
      projectId: params.activeProject.id,
      studyUnitId: cell.studyUnitId,
      title: item.title.slice(0, 80),
      cellType: item.isWeed ? ("WEED_REVIEW" as const) : ("NORMAL" as const),
      cropSpecies: params.activeProject.cropSpecies,
      status: item.completed ? ("HARVESTED" as const) : ("PLANTED" as const),
      harvestedAt: item.completed ? params.nowIso : null,
    };
  });
  return { ...prev, dailyField: { ...prev.dailyField, cells: nextCells } };
}
