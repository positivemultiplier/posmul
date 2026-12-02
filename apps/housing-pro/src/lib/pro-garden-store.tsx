"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { computeLogicalTodayISO } from "@/data/study-textbooks";
import { useStudyAuth } from "@/components/auth/study-auth-provider";
import type {
  CropSpecies,
  FruitGrade,
  FruitMemory,
  MasteryMark,
  ProjectCategory,
  SeedProject,
} from "@/domain/garden/types";
import {
  applyFertilizerToTree,
  applyPlotCarryover,
  applyPlotHarvest,
  computeNextForgettingIso,
  createEmptyDailyField,
  evaluateSelfCalibration,
} from "@/domain/garden/garden-rules";
import type { ByoLlmMessage } from "@/domain/ai-gardener/protocol";
import {
  claimGardenRewardPmpAction,
  loadProGardenSnapshotAction,
  syncProGardenSnapshotAction,
} from "@/app/actions/pro-garden.actions";
import {
  appendNewProjectToState,
  archiveTreeInState,
  buildFreshGardenState,
  createUuid,
  fillEmptyCellsWithWeeds,
  rebalanceDailyFieldInState,
  rolloverFieldIfNewDay,
  syncFieldFromStudyItemsInState,
  type ActionNotice,
  type PersistedGardenState,
  type ProGardenContextValue,
} from "@/lib/pro-garden-state-helpers";

const STORAGE_KEY = "pro_posmul_garden_v1";

const ProGardenContext = createContext<ProGardenContextValue | null>(null);

export function ProGardenProvider({ children }: { children: ReactNode }) {
  const { profile, refreshProfile } = useStudyAuth();
  const todayISO = useMemo(() => computeLogicalTodayISO(4), []);
  const userId = profile.userId ?? "guest";

  const [state, setState] = useState<PersistedGardenState>(() =>
    buildFreshGardenState("guest", todayISO)
  );
  const [lastNotice, setLastNotice] = useState<ActionNotice | null>(null);
  const hydratedRef = useRef(false);
  const syncTimerRef = useRef<number | null>(null);

  // 1. 로컬 스토리지 복원 + 날짜 경계 롤오버
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const rolled = rolloverFieldIfNewDay(
          JSON.parse(raw) as Partial<PersistedGardenState>,
          userId,
          todayISO
        );
        if (rolled) setState(rolled);
      }
    } catch {
      // 손상된 로컬 데이터 무시
    } finally {
      hydratedRef.current = true;
    }
  }, [todayISO, userId]);

  // 2. 로그인 유저 DB 스냅샷 병합
  useEffect(() => {
    if (!profile.authenticated || !profile.userId) return;
    let cancelled = false;
    void loadProGardenSnapshotAction(todayISO).then((snap) => {
      if (cancelled || !snap.authenticated) return;
      if (snap.projects.length > 0 && snap.trees.length > 0) {
        const field =
          snap.dailyField ??
          createEmptyDailyField({
            id: createUuid(),
            userId: profile.userId!,
            date: todayISO,
            gridSize: 3,
            defaultSpecies: snap.projects[0].cropSpecies,
          });
        setState({
          trees: snap.trees,
          projects: snap.projects,
          units: snap.units,
          dailyField: field,
          memories: snap.memories,
          activeProjectId: snap.projects[0].id,
        });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [profile.authenticated, profile.userId, todayISO]);

  // 3. 로컬 저장 + 로그인 유저 디바운스 DB 동기화
  useEffect(() => {
    if (!hydratedRef.current) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore storage quota
    }
    if (!profile.authenticated) return;
    if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    syncTimerRef.current = window.setTimeout(() => {
      void syncProGardenSnapshotAction({
        trees: state.trees,
        projects: state.projects,
        units: state.units,
        dailyField: state.dailyField,
        memories: state.memories,
      });
    }, 900);
    return () => {
      if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    };
  }, [state, profile.authenticated]);

  const activeProject = useMemo(
    () =>
      state.projects.find((p) => p.id === state.activeProjectId) ?? state.projects[0],
    [state.projects, state.activeProjectId]
  );

  const activeTree = useMemo(
    () =>
      state.trees.find((t) => t.id === activeProject?.bigTreeId && !t.isArchivedToForest) ??
      state.trees.find((t) => !t.isArchivedToForest) ??
      state.trees[0],
    [state.trees, activeProject]
  );

  const archivedTrees = useMemo(
    () => state.trees.filter((t) => t.isArchivedToForest),
    [state.trees]
  );

  const setActiveProjectId = useCallback((projectId: string) => {
    setState((prev) => ({ ...prev, activeProjectId: projectId }));
  }, []);

  const createProject = useCallback(
    (input: {
      title: string;
      category: ProjectCategory;
      cropSpecies?: CropSpecies;
      targetRounds?: number;
      unitTitles: string[];
      plantIntoField?: boolean;
    }): SeedProject => {
      let created: SeedProject | null = null;
      setState((prev) => {
        const res = appendNewProjectToState(prev, { ...input, userId, todayISO });
        created = res.createdProject;
        return res.nextState;
      });
      const fallback = created ?? state.projects[0];
      setLastNotice({ message: `새 씨앗 "${input.title.trim()}"과 묘목을 심었습니다.` });
      return fallback;
    },
    [state.projects, todayISO, userId]
  );

  const plantUnitInCell = useCallback((cellIndex: number, unitId: string) => {
    setState((prev) => {
      const unit = prev.units.find((u) => u.id === unitId);
      if (!unit) return prev;
      const proj = prev.projects.find((p) => p.id === unit.projectId);
      const isWeed = unit.masteryMark === "STAR" || unit.masteryMark === "X";
      const nextCells = prev.dailyField.cells.map((cell) =>
        cell.index === cellIndex
          ? {
              index: cellIndex,
              projectId: unit.projectId,
              studyUnitId: unit.id,
              title: unit.title,
              cellType: isWeed ? ("WEED_REVIEW" as const) : ("NORMAL" as const),
              cropSpecies: proj?.cropSpecies ?? "APPLE",
              status: "PLANTED" as const,
              harvestedAt: null,
            }
          : cell
      );
      return { ...prev, dailyField: { ...prev.dailyField, cells: nextCells } };
    });
  }, []);

  const autoFillFieldWithWeeds = useCallback(() => {
    const nowIso = new Date().toISOString();
    setState((prev) => fillEmptyCellsWithWeeds(prev, nowIso));
    setLastNotice({ message: "취약(★/X)·망각곡선 잡초 단원을 우선 배치했습니다." });
  }, []);

  const syncFieldFromStudyPlan = useCallback(
    (items: Array<{ title: string; isWeed: boolean; completed?: boolean }>) => {
      const nowIso = new Date().toISOString();
      setState((prev) =>
        syncFieldFromStudyItemsInState(prev, { activeProject, items, nowIso })
      );
      setLastNotice({
        message: `오늘 플래너 할 일·망각 잡초 ${Math.min(items.length, 9)}건을 3×3 밭에 동기화했습니다.`,
      });
    },
    [activeProject]
  );

  const harvestCell = useCallback(
    async (cellIndex: number, options?: { exceededGoal?: boolean }) => {
      const nowIso = new Date().toISOString();
      const targetCell = state.dailyField.cells[cellIndex];
      const outcome = applyPlotHarvest({
        field: state.dailyField,
        tree: activeTree,
        cellIndex,
        exceededGoal: options?.exceededGoal,
        nowIso,
      });
      if (outcome.earnedNutrients <= 0) return;

      setState((prev) => ({
        ...prev,
        dailyField: outcome.nextField,
        trees: prev.trees.map((t) => (t.id === outcome.nextTree.id ? outcome.nextTree : t)),
        units: prev.units.map((u) => {
          if (u.id !== targetCell?.studyUnitId) return u;
          const nextRounds = u.completedRounds + 1;
          return {
            ...u,
            completedRounds: nextRounds,
            lastReviewedAt: nowIso,
            nextForgettingReviewAt: computeNextForgettingIso(nextRounds, nowIso),
          };
        }),
      }));

      const rewardKind = outcome.triggeredFullHarvest
        ? "FULL_HARVEST"
        : outcome.newBingoCount > 0
          ? "BINGO"
          : targetCell?.cellType === "WEED_REVIEW"
            ? "WEED_HARVEST"
            : "HARVEST";

      const pmpRes = await claimGardenRewardPmpAction({
        kind: rewardKind,
        detail: targetCell?.title,
      });
      if (pmpRes.authenticated) void refreshProfile();

      const headline = outcome.triggeredFullHarvest
        ? `풍년 축제 달성! 양분 +${outcome.earnedNutrients}`
        : outcome.newBingoCount > 0
          ? `빙고 물뿌리개 1.5배 보너스! 양분 +${outcome.earnedNutrients}`
          : outcome.isGolden
            ? `황금 열매 수확! 양분 +${outcome.earnedNutrients}`
            : `수확 완료! 새 가지와 열매가 자랐습니다 (+${outcome.earnedNutrients} 양분)`;

      setLastNotice({ message: headline, pmpMessage: pmpRes.message });
    },
    [activeTree, refreshProfile, state.dailyField]
  );

  const carryoverCell = useCallback(
    (cellIndex: number) => {
      const { nextField, nextTree } = applyPlotCarryover({
        field: state.dailyField,
        tree: activeTree,
        cellIndex,
      });
      setState((prev) => ({
        ...prev,
        dailyField: nextField,
        trees: prev.trees.map((t) => (t.id === nextTree.id ? nextTree : t)),
      }));
      setLastNotice({
        message: "내일 밭으로 부드럽게 이월했습니다. 내일 수확하면 가뭄이 즉시 회복됩니다.",
      });
    },
    [activeTree, state.dailyField]
  );

  const updateUnitMastery = useCallback((unitId: string, mark: MasteryMark) => {
    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      units: prev.units.map((u) =>
        u.id === unitId
          ? {
              ...u,
              masteryMark: mark,
              nextForgettingReviewAt:
                mark === "STAR" || mark === "X" ? nowIso : u.nextForgettingReviewAt,
            }
          : u
      ),
    }));
  }, []);

  const setSelfPrediction = useCallback((count: number) => {
    setState((prev) => ({
      ...prev,
      dailyField: {
        ...prev.dailyField,
        selfPredictedCount: Math.max(1, Math.min(prev.dailyField.cells.length, count)),
      },
    }));
  }, []);

  const claimSelfCalibrationBonus = useCallback(async () => {
    const check = evaluateSelfCalibration(state.dailyField);
    if (!check.canClaimBonus) return;

    setState((prev) => ({
      ...prev,
      dailyField: { ...prev.dailyField, selfCalibrationClaimed: true },
    }));
    const res = await claimGardenRewardPmpAction({
      kind: "SELF_CALIBRATION",
      detail: `${check.predicted}칸 적중`,
    });
    if (res.authenticated) void refreshProfile();
    setLastNotice({
      message: `자기 예측(${check.predicted}칸) 정확히 일치! 메타인지 보너스를 획득했습니다.`,
      pmpMessage: res.message,
    });
  }, [refreshProfile, state.dailyField]);

  const saveFruitReflection = useCallback(
    async (input: {
      unitId?: string | null;
      unitTitle: string;
      aiPromptQuestion: string;
      userReflection: string;
      tags: string[];
      grade?: FruitGrade;
      focusMinutes?: number;
      focusSessionId?: string | null;
    }) => {
      const nowIso = new Date().toISOString();
      const memory: FruitMemory = {
        id: createUuid(),
        userId,
        projectId: activeProject?.id ?? null,
        studyUnitId: input.unitId ?? null,
        unitTitle: input.unitTitle.trim() || "오늘의 집중 사유",
        focusSessionId: input.focusSessionId ?? null,
        cropSpecies: activeTree.species,
        grade: input.grade ?? "GOLDEN",
        aiPromptQuestion: input.aiPromptQuestion,
        userReflection: input.userReflection.trim(),
        aiSummaryTags: input.tags,
        createdAt: nowIso,
      };
      const boostedTree = applyFertilizerToTree({
        tree: activeTree,
        focusMinutes: input.focusMinutes ?? 0,
      });

      setState((prev) => ({
        ...prev,
        trees: prev.trees.map((t) => (t.id === boostedTree.id ? boostedTree : t)),
        memories: [memory, ...prev.memories],
      }));

      const res = await claimGardenRewardPmpAction({
        kind: "FERTILIZER_REFLECTION",
        detail: memory.unitTitle,
      });
      if (res.authenticated) void refreshProfile();
      setLastNotice({
        message: "고급 거름 반영 완료! 열매 아카이브에 영구 기록되었습니다.",
        pmpMessage: res.message,
      });
    },
    [activeProject?.id, activeTree, refreshProfile, userId]
  );

  const archiveActiveTreeToForest = useCallback(() => {
    const nowIso = new Date().toISOString();
    setState((prev) =>
      archiveTreeInState(prev, { userId, activeProject, activeTree, nowIso })
    );
    setLastNotice({
      message: `"${activeTree.title}"을 나의 숲으로 이관하고 새 나무를 심었습니다.`,
    });
  }, [activeProject, activeTree, userId]);

  const applyByoLlmMessage = useCallback(
    async (msg: ByoLlmMessage): Promise<string> => {
      if (msg.action === "IMPORT_TOC_SCHEDULE") {
        const p = msg.payload;
        createProject({
          title: p.projectTitle,
          category: p.category,
          cropSpecies: p.cropSpecies,
          targetRounds: p.targetRounds,
          unitTitles: p.units.map((u) => u.title),
          plantIntoField: p.plantTopUnitsCount > 0,
        });
        return p.gardenerMessage || `"${p.projectTitle}" 목차 ${p.units.length}개를 심었습니다.`;
      }

      if (msg.action === "REBALANCE_DAILY_FIELD") {
        const { recommendedUnitIds, selfPredictedCount, gardenerMessage } = msg.payload;
        setState((prev) =>
          rebalanceDailyFieldInState(prev, {
            userId,
            defaultSpecies: activeTree.species,
            recommendedUnitIds,
            selfPredictedCount,
          })
        );
        return gardenerMessage || "정원사 AI 제안대로 오늘의 3×3 밭을 재배치했습니다.";
      }

      if (msg.action === "SAVE_FRUIT_REFLECTION") {
        const p = msg.payload;
        await saveFruitReflection({
          unitId: p.unitId ?? null,
          unitTitle: p.unitTitle,
          aiPromptQuestion: p.aiQuestion,
          userReflection: p.userAnswer,
          tags: p.tags,
          grade: p.grade,
        });
        return p.gardenerMessage || `"${p.unitTitle}" 황금 열매를 저장했습니다.`;
      }

      const p = msg.payload;
      for (const m of p.masteryUpdates) updateUnitMastery(m.unitId, m.mark);
      for (const uid of p.completedUnitIds) {
        const idx = state.dailyField.cells.findIndex((c) => c.studyUnitId === uid);
        if (idx !== -1) await harvestCell(idx, { exceededGoal: p.exceededGoal });
      }
      for (const uid of p.carryoverUnitIds) {
        const idx = state.dailyField.cells.findIndex((c) => c.studyUnitId === uid);
        if (idx !== -1) carryoverCell(idx);
      }
      if (p.reflection) {
        await saveFruitReflection({
          unitTitle: activeProject.title,
          aiPromptQuestion: p.reflection.aiQuestion,
          userReflection: p.reflection.userAnswer,
          tags: p.reflection.tags,
          grade: p.exceededGoal ? "GOLDEN" : "NORMAL",
        });
      }
      return p.gardenerMessage || "오늘 학습 진행도와 정원사 회고를 정원에 반영했습니다.";
    },
    [
      activeProject.title,
      activeTree.species,
      carryoverCell,
      createProject,
      harvestCell,
      saveFruitReflection,
      state.dailyField.cells,
      updateUnitMastery,
      userId,
    ]
  );

  const value = useMemo<ProGardenContextValue>(
    () => ({
      todayISO, trees: state.trees, activeTree, archivedTrees,
      projects: state.projects, activeProject, units: state.units,
      dailyField: state.dailyField, memories: state.memories,
      lastNotice, clearNotice: () => setLastNotice(null),
      setActiveProjectId, createProject, plantUnitInCell,
      autoFillFieldWithWeeds, syncFieldFromStudyPlan, harvestCell,
      carryoverCell, updateUnitMastery, setSelfPrediction,
      claimSelfCalibrationBonus, saveFruitReflection,
      archiveActiveTreeToForest, applyByoLlmMessage,
    }),
    [
      todayISO, state, activeTree, archivedTrees, activeProject, lastNotice,
      setActiveProjectId, createProject, plantUnitInCell,
      autoFillFieldWithWeeds, syncFieldFromStudyPlan, harvestCell,
      carryoverCell, updateUnitMastery, setSelfPrediction,
      claimSelfCalibrationBonus, saveFruitReflection,
      archiveActiveTreeToForest, applyByoLlmMessage,
    ]
  );

  return <ProGardenContext.Provider value={value}>{children}</ProGardenContext.Provider>;
}

export function useProGarden(): ProGardenContextValue {
  const ctx = useContext(ProGardenContext);
  if (!ctx) {
    throw new Error("useProGarden must be used within ProGardenProvider");
  }
  return ctx;
}
