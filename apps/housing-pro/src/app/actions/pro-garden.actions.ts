"use server";

import { z } from "zod";
import { ensurePosmulUserLinked, resolveAuthenticatedUser } from "@/lib/auth-provision";
import { supabaseAdmin } from "@/lib/supabase";
import type {
  BigTree,
  CropSpecies,
  DailyField,
  FruitMemory,
  PlotCell,
  ProjectCategory,
  SeedProject,
  StudyUnit,
  TreeStage,
} from "@/domain/garden/types";

const VERTICAL_DAILY_MAX_PMP = 300;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuid(val: string | null | undefined): val is string {
  return typeof val === "string" && UUID_RE.test(val);
}

export interface ProGardenSnapshotDTO {
  authenticated: boolean;
  trees: BigTree[];
  projects: SeedProject[];
  units: StudyUnit[];
  dailyField: DailyField | null;
  memories: FruitMemory[];
}

/** 로그인 사용자의 정원·프로젝트·단원·오늘 밭·열매 아카이브 스냅샷 조회 */
export async function loadProGardenSnapshotAction(
  todayISO: string
): Promise<ProGardenSnapshotDTO> {
  const user = await resolveAuthenticatedUser();
  if (!user) {
    return {
      authenticated: false,
      trees: [],
      projects: [],
      units: [],
      dailyField: null,
      memories: [],
    };
  }

  await ensurePosmulUserLinked(user);

  const [treesRes, projRes, unitsRes, fieldRes, memRes] = await Promise.all([
    supabaseAdmin
      .schema("vertical_housing")
      .from("big_trees")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: true }),
    supabaseAdmin
      .schema("vertical_housing")
      .from("seed_projects")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: true }),
    supabaseAdmin
      .schema("vertical_housing")
      .from("study_units")
      .select("*")
      .eq("user_id", user.id)
      .order("order_index", { ascending: true }),
    supabaseAdmin
      .schema("vertical_housing")
      .from("daily_fields")
      .select("*")
      .eq("user_id", user.id)
      .eq("field_date", todayISO)
      .maybeSingle(),
    supabaseAdmin
      .schema("vertical_housing")
      .from("fruit_memories")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(80),
  ]);

  const trees: BigTree[] = (treesRes.data ?? []).map((row) => ({
    id: String(row.id),
    userId: String(row.user_id),
    projectId: null,
    title: String(row.title),
    species: row.species as CropSpecies,
    totalNutrients: Number(row.total_nutrients ?? 0),
    totalFocusMinutes: Number(row.total_focus_minutes ?? 0),
    branchCount: Number(row.branch_count ?? 0),
    fruitCount: Number(row.fruit_count ?? 0),
    goldenFruitCount: Number(row.golden_fruit_count ?? 0),
    isWilting: Boolean(row.is_wilting),
    stage: Math.min(4, Math.max(1, Number(row.stage ?? 1))) as TreeStage,
    isArchivedToForest: Boolean(row.is_archived_to_forest),
    archivedAt: row.archived_at ? String(row.archived_at) : null,
  }));

  const projects: SeedProject[] = (projRes.data ?? []).map((row) => ({
    id: String(row.id),
    userId: String(row.user_id),
    category: row.category as ProjectCategory,
    cropSpecies: row.crop_species as CropSpecies,
    title: String(row.title),
    description: row.description ? String(row.description) : undefined,
    targetRounds: Number(row.target_rounds ?? 3),
    isPublicTemplate: Boolean(row.is_public_template),
    bigTreeId: row.big_tree_id ? String(row.big_tree_id) : trees[0]?.id ?? "",
    legacyBookId: row.legacy_book_id ? String(row.legacy_book_id) : undefined,
    createdAt: String(row.created_at),
  }));

  // bigTree.projectId 역매핑
  const projectByTreeId = new Map(projects.map((p) => [p.bigTreeId, p.id]));
  const linkedTrees = trees.map((t) => ({
    ...t,
    projectId: projectByTreeId.get(t.id) ?? null,
  }));

  const units: StudyUnit[] = (unitsRes.data ?? []).map((row) => ({
    id: String(row.id),
    projectId: String(row.project_id),
    parentId: row.parent_id ? String(row.parent_id) : null,
    orderIndex: Number(row.order_index ?? 0),
    title: String(row.title),
    completedRounds: Number(row.completed_rounds ?? 0),
    targetRounds: Number(row.target_rounds ?? 3),
    masteryMark: row.mastery_mark as StudyUnit["masteryMark"],
    estimatedMinutes: Number(row.estimated_minutes ?? 30),
    scheduledDate: row.scheduled_date ? String(row.scheduled_date) : null,
    lastReviewedAt: row.last_reviewed_at ? String(row.last_reviewed_at) : null,
    nextForgettingReviewAt: row.next_forgetting_review_at
      ? String(row.next_forgetting_review_at)
      : null,
    legacyTopicId: row.legacy_topic_id ? String(row.legacy_topic_id) : undefined,
  }));

  const dailyField: DailyField | null = fieldRes.data
    ? {
        id: String(fieldRes.data.id),
        userId: String(fieldRes.data.user_id),
        date: String(fieldRes.data.field_date),
        gridSize: Number(fieldRes.data.grid_size) === 4 ? 4 : 3,
        selfPredictedCount:
          typeof fieldRes.data.self_predicted_count === "number"
            ? fieldRes.data.self_predicted_count
            : null,
        selfCalibrationClaimed: Boolean(fieldRes.data.self_calibration_claimed),
        cells: Array.isArray(fieldRes.data.cells)
          ? (fieldRes.data.cells as PlotCell[])
          : [],
        bingoLinesCompleted: Number(fieldRes.data.bingo_lines_completed ?? 0),
        isFullHarvest: Boolean(fieldRes.data.is_full_harvest),
      }
    : null;

  const memories: FruitMemory[] = (memRes.data ?? []).map((row) => ({
    id: String(row.id),
    userId: String(row.user_id),
    projectId: row.project_id ? String(row.project_id) : null,
    studyUnitId: row.study_unit_id ? String(row.study_unit_id) : null,
    unitTitle: String(row.unit_title),
    focusSessionId: row.focus_session_id ? String(row.focus_session_id) : null,
    cropSpecies: row.crop_species as CropSpecies,
    grade: row.grade === "GOLDEN" ? "GOLDEN" : "NORMAL",
    aiPromptQuestion: String(row.ai_prompt_question),
    userReflection: String(row.user_reflection),
    aiSummaryTags: Array.isArray(row.ai_summary_tags)
      ? row.ai_summary_tags.map(String)
      : [],
    createdAt: String(row.created_at),
  }));

  return {
    authenticated: true,
    trees: linkedTrees,
    projects,
    units,
    dailyField,
    memories,
  };
}

/** 로그인 사용자의 정원 스냅샷을 vertical_housing 스키마에 안전하게 저장 */
export async function syncProGardenSnapshotAction(input: {
  trees: BigTree[];
  projects: SeedProject[];
  units: StudyUnit[];
  dailyField: DailyField;
  memories: FruitMemory[];
}): Promise<{ success: boolean; error?: string }> {
  const user = await resolveAuthenticatedUser();
  if (!user) return { success: false, error: "로그인이 필요합니다." };

  try {
    const validTrees = input.trees.filter((t) => isUuid(t.id));
    if (validTrees.length > 0) {
      const { error } = await supabaseAdmin
        .schema("vertical_housing")
        .from("big_trees")
        .upsert(
          validTrees.map((t) => ({
            id: t.id,
            user_id: user.id,
            title: t.title.slice(0, 120),
            species: t.species,
            total_nutrients: Math.max(0, Math.floor(t.totalNutrients)),
            total_focus_minutes: Math.max(0, Math.floor(t.totalFocusMinutes)),
            branch_count: Math.max(0, Math.floor(t.branchCount)),
            fruit_count: Math.max(0, Math.floor(t.fruitCount)),
            golden_fruit_count: Math.max(0, Math.floor(t.goldenFruitCount)),
            is_wilting: t.isWilting,
            stage: t.stage,
            is_archived_to_forest: t.isArchivedToForest,
            archived_at: t.archivedAt ?? null,
            updated_at: new Date().toISOString(),
          })),
          { onConflict: "id" }
        );
      if (error) throw new Error(error.message);
    }

    const validProjects = input.projects.filter((p) => isUuid(p.id));
    if (validProjects.length > 0) {
      const { error } = await supabaseAdmin
        .schema("vertical_housing")
        .from("seed_projects")
        .upsert(
          validProjects.map((p) => ({
            id: p.id,
            user_id: user.id,
            big_tree_id: isUuid(p.bigTreeId) ? p.bigTreeId : null,
            category: p.category,
            crop_species: p.cropSpecies,
            title: p.title.slice(0, 120),
            description: p.description?.slice(0, 300) ?? null,
            target_rounds: Math.min(100, Math.max(1, Math.floor(p.targetRounds))),
            is_public_template: p.isPublicTemplate,
            legacy_book_id: p.legacyBookId ?? null,
            updated_at: new Date().toISOString(),
          })),
          { onConflict: "id" }
        );
      if (error) throw new Error(error.message);
    }

    const validUnits = input.units.filter((u) => isUuid(u.id) && isUuid(u.projectId));
    if (validUnits.length > 0) {
      const { error } = await supabaseAdmin
        .schema("vertical_housing")
        .from("study_units")
        .upsert(
          validUnits.map((u) => ({
            id: u.id,
            user_id: user.id,
            project_id: u.projectId,
            parent_id: isUuid(u.parentId) ? u.parentId : null,
            order_index: u.orderIndex,
            title: u.title.slice(0, 140),
            completed_rounds: Math.max(0, Math.floor(u.completedRounds)),
            target_rounds: Math.min(100, Math.max(1, Math.floor(u.targetRounds))),
            mastery_mark: u.masteryMark,
            estimated_minutes: Math.min(240, Math.max(5, Math.floor(u.estimatedMinutes))),
            scheduled_date: u.scheduledDate ?? null,
            last_reviewed_at: u.lastReviewedAt ?? null,
            next_forgetting_review_at: u.nextForgettingReviewAt ?? null,
            legacy_topic_id: u.legacyTopicId ?? null,
            updated_at: new Date().toISOString(),
          })),
          { onConflict: "id" }
        );
      if (error) throw new Error(error.message);
    }

    const { error: fieldError } = await supabaseAdmin
      .schema("vertical_housing")
      .from("daily_fields")
      .upsert(
        {
          user_id: user.id,
          field_date: input.dailyField.date,
          grid_size: input.dailyField.gridSize,
          self_predicted_count: input.dailyField.selfPredictedCount,
          self_calibration_claimed: input.dailyField.selfCalibrationClaimed,
          cells: input.dailyField.cells,
          bingo_lines_completed: input.dailyField.bingoLinesCompleted,
          is_full_harvest: input.dailyField.isFullHarvest,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id,field_date" }
      );
    if (fieldError) throw new Error(fieldError.message);

    const validMemories = input.memories.filter((m) => isUuid(m.id));
    if (validMemories.length > 0) {
      const { error } = await supabaseAdmin
        .schema("vertical_housing")
        .from("fruit_memories")
        .upsert(
          validMemories.map((m) => ({
            id: m.id,
            user_id: user.id,
            project_id: isUuid(m.projectId) ? m.projectId : null,
            study_unit_id: isUuid(m.studyUnitId) ? m.studyUnitId : null,
            focus_session_id: isUuid(m.focusSessionId) ? m.focusSessionId : null,
            unit_title: m.unitTitle.slice(0, 140),
            crop_species: m.cropSpecies,
            grade: m.grade,
            ai_prompt_question: m.aiPromptQuestion.slice(0, 300),
            user_reflection: m.userReflection.slice(0, 2000),
            ai_summary_tags: m.aiSummaryTags.slice(0, 8),
          })),
          { onConflict: "id" }
        );
      if (error) throw new Error(error.message);
    }

    return { success: true };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "정원 상태 저장 실패",
    };
  }
}

const RewardSchema = z.object({
  kind: z.enum([
    "HARVEST",
    "WEED_HARVEST",
    "BINGO",
    "FULL_HARVEST",
    "SELF_CALIBRATION",
    "FERTILIZER_REFLECTION",
  ]),
  detail: z.string().max(120).optional(),
});

const GARDEN_REWARD_MAP: Record<z.infer<typeof RewardSchema>["kind"], number> = {
  HARVEST: 10,
  WEED_HARVEST: 15,
  BINGO: 20,
  FULL_HARVEST: 25,
  SELF_CALIBRATION: 25,
  FERTILIZER_REFLECTION: 15,
};

/**
 * 정원 활동 PMP 채굴 (v3.0 경제 헌법: 일일 300 PMP Hard Cap 원자 RPC, PMC 직접 지급 금지)
 */
export async function claimGardenRewardPmpAction(
  rawInput: z.infer<typeof RewardSchema>
): Promise<{
  success: boolean;
  authenticated: boolean;
  grantedPmp: number;
  newBalance?: number;
  dailyRemaining?: number;
  message: string;
}> {
  const parsed = RewardSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      authenticated: false,
      grantedPmp: 0,
      message: "잘못된 보상 요청입니다.",
    };
  }

  const user = await resolveAuthenticatedUser();
  const reward = GARDEN_REWARD_MAP[parsed.data.kind];
  if (!user) {
    return {
      success: true,
      authenticated: false,
      grantedPmp: 0,
      message: `로그인하면 PosMul 지갑에 +${reward} PMP가 즉시 채굴됩니다.`,
    };
  }

  try {
    await ensurePosmulUserLinked(user);
    const { data, error } = await supabaseAdmin
      .schema("economy")
      .rpc("grant_vertical_pmp_capped", {
        p_user_id: user.id,
        p_requested_pmp: reward,
        p_daily_cap: VERTICAL_DAILY_MAX_PMP,
        p_tx_type: "VERTICAL_HOUSING_STUDY",
        p_description: `pro.posmul.com 정원 보상 (${parsed.data.kind}${parsed.data.detail ? `: ${parsed.data.detail}` : ""})`,
        p_metadata: { source: "pro-garden", kind: parsed.data.kind },
      });

    if (error) throw new Error(error.message);
    const row = Array.isArray(data) ? data[0] : data;
    const grantedPmp = Number(row?.granted_pmp ?? 0);
    const newBalance = Number(row?.new_pmp_balance ?? 0);
    const dailyRemaining = Number(row?.daily_remaining ?? 0);

    return {
      success: true,
      authenticated: true,
      grantedPmp,
      newBalance,
      dailyRemaining,
      message:
        grantedPmp > 0
          ? `+${grantedPmp} PMP 채굴 완료 (오늘 잔여 ${dailyRemaining} PMP)`
          : `오늘의 학습 PMP 일일 한도(${VERTICAL_DAILY_MAX_PMP} PMP)에 도달했습니다.`,
    };
  } catch (err) {
    return {
      success: false,
      authenticated: true,
      grantedPmp: 0,
      message: err instanceof Error ? err.message : "PMP 채굴 처리 오류",
    };
  }
}
