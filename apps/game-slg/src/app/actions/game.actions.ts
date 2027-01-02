"use server";

import { z } from "zod";
import { createGameContainer } from "@/application/composition-root";
import {
  estimateArrivalSupply,
  resolveLandDevelopmentBattle,
  resolveLandDevelopmentPlan,
} from "@/domain/services/cheongyeol-rules";
import { validateTileRoadToggle } from "@/domain/services/runtime-mode-policy";
import {
  evaluateGeneralLevelSwap,
  evaluateStaminaRecoveryItem,
  evaluateTacticResetRefund,
  getOfficialMaxStamina,
  type StaminaRecoveryItemKind,
} from "@/domain/services/cheonha-official-guide-policy";
import {
  BINGFA_POOL,
  canUnlockBingfaSlot,
  rollBingfaChoices,
} from "@/domain/services/cheongyeol-bingfa";
import { isNewbiePeriodActive } from "@/domain/services/squad-member-troops-policy";
import {
  buildProceduralHexTileSeed,
  CHEONHA_FACTION_SPAWN_COORDS,
  CHEONHA_MAP_SIZE,
  getCheonhaS1Capitals,
  getCheonhaS1Gates,
} from "@/domain/services/cheonha-s1-world.service";
import { getGameAdminClient } from "@/infrastructure/supabase/admin";
import type { GachaPullResponseDto } from "@/application/use-cases/progression.use-cases";
import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
import { evaluateChronicles } from "@/domain/services/chronicle-and-boss";
import {
  GACHA_BANNER_IDS,
  getGachaBannerById,
  isGachaBannerUnlocked,
  type GachaBannerId,
} from "@/domain/services/gacha-policy";
import {
  enqueueLandDevelopmentTimer,
  hydrateS1FinishingState,
} from "@/domain/services/cheonha-s1-finishing-policy";
import {
  hydrateBasicGuide100State,
  isTileProtectedByLandDevelopment,
} from "@/domain/services/cheonha-basic-guide-100-policy";

export type ActionResult<T> =
  | { readonly ok: true; readonly data: T }
  | { readonly ok: false; readonly error: string };

const JoinSeasonSchema = z.object({
  nickname: z.string().trim().min(2, "군주명은 2자 이상 입력하세요.").max(14, "군주명은 14자 이하로 입력하세요."),
  loungeFaction: z.enum(["WEI", "SHU", "WU"]).nullable().optional(),
  loungeRole: z.enum(["VANGUARD", "ENGINEER", "LOGISTICS", "DEFENDER"]).nullable().optional(),
  starterGeneralCode: z.string().max(40).nullable().optional(),
});

const UpgradeBuildingSchema = z.object({
  buildingKey: z.enum(["hall", "farm", "lumber", "iron_mine", "quarry", "warehouse", "barracks", "wall"]),
});

const RecruitTroopsSchema = z.object({
  amount: z.number().int().min(1).max(30000),
});

const ConfigureSquadSchema = z.object({
  squadId: z.string().uuid(),
  troopType: z.enum(["CAVALRY", "SHIELD", "ARCHER", "SPEAR", "SIEGE"]),
  formation: z.enum(["BALANCED", "CRANE_WING", "FISH_SCALE", "SQUARE_SHIELD", "SIEGE_RAM"]).default("BALANCED"),
  commanderPgId: z.string().uuid().nullable(),
  vice1PgId: z.string().uuid().nullable(),
  vice2PgId: z.string().uuid().nullable(),
  assignTroops: z.number().int().min(0).max(30000),
  commanderTroops: z.number().int().min(0).max(10000).optional(),
  vice1Troops: z.number().int().min(0).max(10000).optional(),
  vice2Troops: z.number().int().min(0).max(10000).optional(),
  autoRefill: z.boolean().optional(),
});

const DispatchMarchSchema = z.object({
  squadId: z.string().uuid(),
  targetQ: z.number().int().min(0).max(119),
  targetR: z.number().int().min(0).max(119),
  autoReturn: z.boolean().optional(),
  commandType: z.enum(["OCCUPY", "MARCH", "GARRISON"]).optional(),
  devInfiniteStamina: z.boolean().optional(),
  devMarchSpeedMultiplier: z.number().min(1).max(100).optional(),
  devBattleDurationSec: z.number().min(1).max(30).optional(),
  devMinOutboundSec: z.number().min(0).max(10).optional(),
  devSyncReturnSpeed: z.boolean().optional(),
});

const BannerEnum = z.enum(GACHA_BANNER_IDS);

const GachaRecruitSchema = z.object({
  rolls: z.union([z.literal(1), z.literal(5), z.literal(20)]),
  bannerId: BannerEnum.optional(),
});

const AbandonTileSchema = z.object({
  q: z.number().int().min(0).max(119),
  r: z.number().int().min(0).max(119),
});

const CreateAllianceSchema = z.object({
  name: z.string().trim().min(2, "연맹명은 2자 이상").max(16, "연맹명은 16자 이하"),
  tag: z.string().trim().min(1, "약칭 1~4자").max(4, "약칭 1~4자"),
  bannerColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
});

const JoinAllianceSchema = z.object({
  allianceId: z.string().uuid(),
});

function toErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : "요청 처리 중 알 수 없는 오류가 발생했습니다.";
}

export async function getWorldSnapshotAction(): Promise<ActionResult<WorldSnapshotDto>> {
  try {
    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    const snapshot = await container.getWorldSnapshot.execute(actor?.userId ?? null);
    return { ok: true, data: snapshot };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

export async function joinSeasonAction(input: {
  nickname: string;
  loungeFaction?: "WEI" | "SHU" | "WU" | null;
  loungeRole?: "VANGUARD" | "ENGINEER" | "LOGISTICS" | "DEFENDER" | null;
  starterGeneralCode?: string | null;
}): Promise<ActionResult<WorldSnapshotDto>> {
  try {
    const parsed = JoinSeasonSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "입력 오류" };
    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };
    await container.joinSeason.execute({
      userId: actor.userId,
      nickname: parsed.data.nickname,
      loungeFaction: parsed.data.loungeFaction ?? null,
      loungeRole: parsed.data.loungeRole ?? null,
      starterGeneralCode: parsed.data.starterGeneralCode ?? null,
    });
    return { ok: true, data: await container.getWorldSnapshot.execute(actor.userId) };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

export async function upgradeBuildingAction(input: { buildingKey: string }): Promise<ActionResult<WorldSnapshotDto>> {
  try {
    const parsed = UpgradeBuildingSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "잘못된 건물 유형입니다." };
    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };
    await container.upgradeBuilding.execute({ userId: actor.userId, buildingKey: parsed.data.buildingKey });
    return { ok: true, data: await container.getWorldSnapshot.execute(actor.userId) };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

export async function recruitTroopsAction(input: { amount: number }): Promise<ActionResult<WorldSnapshotDto>> {
  try {
    const parsed = RecruitTroopsSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "징병 수량은 100~2,000명 사이로 지정하세요." };
    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };
    await container.recruitTroops.execute({ userId: actor.userId, amount: parsed.data.amount });
    return { ok: true, data: await container.getWorldSnapshot.execute(actor.userId) };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

export async function configureSquadAction(input: {
  squadId: string;
  troopType: string;
  formation?: string;
  commanderPgId: string | null;
  vice1PgId: string | null;
  vice2PgId: string | null;
  assignTroops: number;
  commanderTroops?: number;
  vice1Troops?: number;
  vice2Troops?: number;
  autoRefill?: boolean;
}): Promise<ActionResult<WorldSnapshotDto>> {
  try {
    const parsed = ConfigureSquadSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "부대 편성 입력값이 올바르지 않습니다." };
    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };
    await container.configureSquad.execute({ userId: actor.userId, ...parsed.data });
    return { ok: true, data: await container.getWorldSnapshot.execute(actor.userId) };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

export async function dispatchMarchAction(input: {
  squadId: string;
  targetQ: number;
  targetR: number;
  autoReturn?: boolean;
  commandType?: "OCCUPY" | "MARCH" | "GARRISON";
  devInfiniteStamina?: boolean;
  devMarchSpeedMultiplier?: number;
  devBattleDurationSec?: number;
  devMinOutboundSec?: number;
  devSyncReturnSpeed?: boolean;
}): Promise<ActionResult<WorldSnapshotDto>> {
  try {
    const parsed = DispatchMarchSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "출진 좌표 또는 부대 정보가 올바르지 않습니다." };
    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };

    // MOD-47: 마이너스(-) 체력 행동 잠금 & 개발 중 타 플레이어 토지 공격 면역 검증
    const preSnap = await container.getWorldSnapshot.execute(actor.userId);
    const me = preSnap.myPlayer;
    if (me) {
      const bg100 = hydrateBasicGuide100State(me.basicGuide100, Date.now());
      if (bg100.negativeStaminaPenalty < 0) {
        return {
          ok: false,
          error: `마이너스 체력(${bg100.negativeStaminaPenalty}) 상태에서는 귀환 외 모든 행군·동원이 불가합니다.`,
        };
      }
      const targetTile = preSnap.tiles.find(
        (t) => t.q === parsed.data.targetQ && t.r === parsed.data.targetR
      );
      if (targetTile?.ownerPlayerId && targetTile.ownerPlayerId !== me.id) {
        const db = getGameAdminClient();
        const { data: ownerRow } = await db
          .schema("vertical_game")
          .from("players")
          .select("buildings_json")
          .eq("id", targetTile.ownerPlayerId)
          .maybeSingle();
        const prot = isTileProtectedByLandDevelopment({
          ownerBuildingsJson: ownerRow?.buildings_json,
          q: parsed.data.targetQ,
          r: parsed.data.targetR,
          nowMs: Date.now(),
        });
        if (prot.protected) {
          return {
            ok: false,
            error: `해당 토지는 5분 토지 개발 보호 중(잔여 ${prot.remainingSec}초)이라 공격할 수 없습니다.`,
          };
        }
      }
    }

    await container.dispatchMarch.execute({ userId: actor.userId, ...parsed.data });
    return { ok: true, data: await container.getWorldSnapshot.execute(actor.userId) };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

export async function gachaRecruitAction(input: {
  rolls: 1 | 5 | 20;
  bannerId?: GachaBannerId;
}): Promise<ActionResult<{ readonly pull: GachaPullResponseDto; readonly snapshot: WorldSnapshotDto }>> {
  try {
    const parsed = GachaRecruitSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "등용 입력값이 올바르지 않습니다." };
    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };

    // 패업(천하대세) 해금팩 서버 권위 검증 (Fail-Closed)
    if (parsed.data.bannerId) {
      const banner = getGachaBannerById(parsed.data.bannerId);
      if (banner.requiredChronicleId) {
        const preSnapshot = await container.getWorldSnapshot.execute(actor.userId);
        const completedIds = evaluateChronicles({
          tiles: preSnapshot.tiles,
          cities: preSnapshot.cities,
          alliances: preSnapshot.alliances,
          bosses: preSnapshot.worldBosses,
          claimedChronicles: preSnapshot.myPlayer?.claimedChronicles ?? [],
        })
          .filter((c) => c.completed)
          .map((c) => c.spec.id);
        if (!isGachaBannerUnlocked(parsed.data.bannerId, completedIds)) {
          return { ok: false, error: `${banner.unlockConditionLabel} 후 이용할 수 있습니다.` };
        }
      }
    }

    const pull = await container.gachaRecruit.execute({
      userId: actor.userId,
      rolls: parsed.data.rolls,
      bannerId: parsed.data.bannerId,
    });
    return { ok: true, data: { pull, snapshot: await container.getWorldSnapshot.execute(actor.userId) } };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

export async function freeDailyGachaAction(input: {
  bannerId?: GachaBannerId;
}): Promise<ActionResult<{ readonly pull: GachaPullResponseDto; readonly snapshot: WorldSnapshotDto }>> {
  try {
    const parsed = z.object({ bannerId: BannerEnum.optional() }).safeParse(input);
    if (!parsed.success) return { ok: false, error: "잘못된 배너 요청입니다." };
    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };

    if (parsed.data.bannerId) {
      const banner = getGachaBannerById(parsed.data.bannerId);
      if (banner.requiredChronicleId) {
        const preSnapshot = await container.getWorldSnapshot.execute(actor.userId);
        const completedIds = evaluateChronicles({
          tiles: preSnapshot.tiles,
          cities: preSnapshot.cities,
          alliances: preSnapshot.alliances,
          bosses: preSnapshot.worldBosses,
          claimedChronicles: preSnapshot.myPlayer?.claimedChronicles ?? [],
        })
          .filter((c) => c.completed)
          .map((c) => c.spec.id);
        if (!isGachaBannerUnlocked(parsed.data.bannerId, completedIds)) {
          return { ok: false, error: `${banner.unlockConditionLabel} 후 이용할 수 있습니다.` };
        }
      }
    }

    const pull = await container.freeDailyGacha.execute({
      userId: actor.userId,
      bannerId: parsed.data.bannerId,
    });
    return { ok: true, data: { pull, snapshot: await container.getWorldSnapshot.execute(actor.userId) } };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

export async function claimQuestRewardAction(input: {
  questId: string;
}): Promise<ActionResult<{ readonly rewardSummary: string; readonly snapshot: WorldSnapshotDto }>> {
  try {
    const parsed = z.object({ questId: z.string().min(2).max(32) }).safeParse(input);
    if (!parsed.success) return { ok: false, error: "유효하지 않은 임무 ID입니다." };
    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };
    const rewardSummary = await container.claimQuestReward.execute({
      userId: actor.userId,
      questId: parsed.data.questId,
    });
    return { ok: true, data: { rewardSummary, snapshot: await container.getWorldSnapshot.execute(actor.userId) } };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

export async function abandonTileAction(input: { q: number; r: number }): Promise<ActionResult<WorldSnapshotDto>> {
  try {
    const parsed = AbandonTileSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "유효하지 않은 좌표입니다." };
    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };
    await container.abandonTile.execute({ userId: actor.userId, ...parsed.data });
    return { ok: true, data: await container.getWorldSnapshot.execute(actor.userId) };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

export async function createAllianceAction(input: {
  name: string;
  tag: string;
  bannerColor: string;
}): Promise<ActionResult<WorldSnapshotDto>> {
  try {
    const parsed = CreateAllianceSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "연맹 입력 오류" };
    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };
    await container.manageAlliance.execute({ userId: actor.userId, action: "CREATE", ...parsed.data });
    return { ok: true, data: await container.getWorldSnapshot.execute(actor.userId) };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

export async function joinAllianceAction(input: { allianceId: string }): Promise<ActionResult<WorldSnapshotDto>> {
  try {
    const parsed = JoinAllianceSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "유효하지 않은 연맹 ID입니다." };
    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };
    await container.manageAlliance.execute({ userId: actor.userId, action: "JOIN", allianceId: parsed.data.allianceId });
    return { ok: true, data: await container.getWorldSnapshot.execute(actor.userId) };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

export async function leaveAllianceAction(): Promise<ActionResult<WorldSnapshotDto>> {
  try {
    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };
    await container.manageAlliance.execute({ userId: actor.userId, action: "LEAVE" });
    return { ok: true, data: await container.getWorldSnapshot.execute(actor.userId) };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

export async function tileActionAction(input: {
  q: number;
  r: number;
  action: "SWEEP" | "TUNTIAN" | "BUILD_FORT" | "BUILD_WATCHTOWER" | "BUILD_BARRICADE";
  squadId?: string | null;
}): Promise<ActionResult<{ readonly summary: string; readonly snapshot: WorldSnapshotDto }>> {
  try {
    const parsed = z
      .object({
        q: z.number().int().min(0).max(119),
        r: z.number().int().min(0).max(119),
        action: z.enum(["SWEEP", "TUNTIAN", "BUILD_FORT", "BUILD_WATCHTOWER", "BUILD_BARRICADE"]),
        squadId: z.string().uuid().nullable().optional(),
      })
      .safeParse(input);
    if (!parsed.success) return { ok: false, error: "타일 작전 입력값이 올바르지 않습니다." };
    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };
    const res = await container.tileAction.execute({ userId: actor.userId, ...parsed.data });
    return { ok: true, data: { summary: res.summary, snapshot: await container.getWorldSnapshot.execute(actor.userId) } };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

export async function upgradeGeneralAction(input: {
  pgId: string;
  tactic1: string | null;
  tactic2: string | null;
  addMight: number;
  addIntellect: number;
  addLeadership: number;
  addSpeed: number;
}): Promise<ActionResult<WorldSnapshotDto>> {
  try {
    const parsed = z
      .object({
        pgId: z.string().uuid(),
        tactic1: z.string().max(30).nullable(),
        tactic2: z.string().max(30).nullable(),
        addMight: z.number().int().min(0).max(100),
        addIntellect: z.number().int().min(0).max(100),
        addLeadership: z.number().int().min(0).max(100),
        addSpeed: z.number().int().min(0).max(100),
      })
      .safeParse(input);
    if (!parsed.success) return { ok: false, error: "장수 육성 입력값이 올바르지 않습니다." };
    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };
    await container.upgradeGeneral.execute({ userId: actor.userId, ...parsed.data });
    return { ok: true, data: await container.getWorldSnapshot.execute(actor.userId) };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

export async function marketTradeAction(input: {
  sellType: "FOOD" | "WOOD" | "IRON" | "STONE";
  buyType: "FOOD" | "WOOD" | "IRON" | "STONE";
  sellAmount: number;
}): Promise<ActionResult<{ readonly sold: number; readonly bought: number; readonly snapshot: WorldSnapshotDto }>> {
  try {
    const resEnum = z.enum(["FOOD", "WOOD", "IRON", "STONE"]);
    const parsed = z
      .object({ sellType: resEnum, buyType: resEnum, sellAmount: z.number().int().min(200).max(50000) })
      .safeParse(input);
    if (!parsed.success) return { ok: false, error: "시장 교역 입력값이 올바르지 않습니다." };
    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };
    const res = await container.marketTrade.execute({ userId: actor.userId, ...parsed.data });
    return { ok: true, data: { ...res, snapshot: await container.getWorldSnapshot.execute(actor.userId) } };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

export async function runExpeditionAction(): Promise<
  ActionResult<{ readonly title: string; readonly description: string; readonly snapshot: WorldSnapshotDto }>
> {
  try {
    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };
    const res = await container.runExpedition.execute({ userId: actor.userId });
    return { ok: true, data: { ...res, snapshot: await container.getWorldSnapshot.execute(actor.userId) } };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

export async function setPolicyAction(input: {
  policyCode: "FARM_ARMY" | "STRONG_ARMY" | "FORTIFY" | "EXPEDITION";
}): Promise<ActionResult<WorldSnapshotDto>> {
  try {
    const parsed = z
      .object({ policyCode: z.enum(["FARM_ARMY", "STRONG_ARMY", "FORTIFY", "EXPEDITION"]) })
      .safeParse(input);
    if (!parsed.success) return { ok: false, error: "유효하지 않은 치세 정책입니다." };
    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };
    await container.setPolicy.execute({ userId: actor.userId, policyCode: parsed.data.policyCode });
    return { ok: true, data: await container.getWorldSnapshot.execute(actor.userId) };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

export async function healWoundedAction(input: {
  amount: number;
}): Promise<ActionResult<{ readonly healed: number; readonly foodSpent: number; readonly snapshot: WorldSnapshotDto }>> {
  try {
    const parsed = z.object({ amount: z.number().int().min(1).max(20000) }).safeParse(input);
    if (!parsed.success) return { ok: false, error: "치료할 부상병 수량은 1~20,000명 사이로 입력하세요." };
    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };
    const res = await container.healWounded.execute({ userId: actor.userId, amount: parsed.data.amount });
    return { ok: true, data: { ...res, snapshot: await container.getWorldSnapshot.execute(actor.userId) } };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

export async function equipItemAction(input: {
  equipmentId: string;
  pgId: string | null;
}): Promise<ActionResult<WorldSnapshotDto>> {
  try {
    const parsed = z
      .object({
        equipmentId: z.string().uuid(),
        pgId: z.string().uuid().nullable(),
      })
      .safeParse(input);
    if (!parsed.success) return { ok: false, error: "보물 장착/해제 입력값이 올바르지 않습니다." };
    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };
    await container.equipItem.execute({
      userId: actor.userId,
      equipmentId: parsed.data.equipmentId,
      pgId: parsed.data.pgId,
    });
    return { ok: true, data: await container.getWorldSnapshot.execute(actor.userId) };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

/**
 * 실서버 단일 엔진: 보유 일반 영토를 도로로 전환하거나 일반 자원지로 복원 (hex_tiles.is_road DB 영속화)
 */
export async function setTileRoadModeAction(input: {
  readonly q: number;
  readonly r: number;
  readonly isRoad: boolean;
}): Promise<ActionResult<WorldSnapshotDto>> {
  try {
    const parsed = z
      .object({
        q: z.number().int(),
        r: z.number().int(),
        isRoad: z.boolean(),
      })
      .safeParse(input);
    if (!parsed.success) return { ok: false, error: "도로 전환 좌표가 올바르지 않습니다." };
    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };

    const snapshot = await container.getWorldSnapshot.execute(actor.userId);
    const player = snapshot.myPlayer;
    if (!player) return { ok: false, error: "시즌에 참전한 군주 정보를 찾을 수 없습니다." };

    const tile =
      snapshot.tiles.find((t) => t.q === parsed.data.q && t.r === parsed.data.r) ?? null;
    const check = validateTileRoadToggle({
      tile,
      playerId: player.id,
      playerHomeQ: player.homeQ,
      playerHomeR: player.homeR,
      nextIsRoad: parsed.data.isRoad,
    });
    if (!check.ok) return { ok: false, error: check.reason };

    const db = getGameAdminClient();
    const { error } = await db
      .schema("vertical_game")
      .from("hex_tiles")
      .update({
        is_road: parsed.data.isRoad,
        updated_at: new Date().toISOString(),
      })
      .eq("season_id", snapshot.season.id)
      .eq("q", parsed.data.q)
      .eq("r", parsed.data.r)
      .eq("owner_player_id", player.id)
      .is("city_id", null);

    if (error) return { ok: false, error: `도로 전환 DB 반영 실패: ${error.message}` };
    return { ok: true, data: await container.getWorldSnapshot.execute(actor.userId) };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

/**
 * 실서버 단일 엔진: 보유 토지 Lv.7~8 개발 전투 판정 및 DB 영속화
 * (hex_tiles.resource_level + squads.troops_count + battle_reports)
 */
export async function developLandAction(input: {
  readonly squadId: string;
  readonly q: number;
  readonly r: number;
  readonly isLogisticsProfession?: boolean;
}): Promise<
  ActionResult<{
    readonly snapshot: WorldSnapshotDto;
    readonly won: boolean;
    readonly beforeLevel: number;
    readonly targetLevel: 7 | 8;
    readonly attackerLoss: number;
  }>
> {
  try {
    const parsed = z
      .object({
        squadId: z.string().uuid(),
        q: z.number().int(),
        r: z.number().int(),
        isLogisticsProfession: z.boolean().optional(),
      })
      .safeParse(input);
    if (!parsed.success) return { ok: false, error: "토지 개발 요청 형식이 올바르지 않습니다." };

    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };

    const snapshot = await container.getWorldSnapshot.execute(actor.userId);
    const player = snapshot.myPlayer;
    if (!player) return { ok: false, error: "시즌에 참전한 군주 정보를 찾을 수 없습니다." };

    const squad = snapshot.mySquads.find((s) => s.id === parsed.data.squadId) ?? null;
    if (!squad) return { ok: false, error: "선택한 부대를 찾을 수 없습니다." };
    if (squad.status !== "IDLE" && squad.status !== "GARRISONED") {
      return { ok: false, error: "대기 또는 주둔 중인 부대만 토지 개발에 투입할 수 있습니다." };
    }
    if (squad.troopsCount <= 0) {
      return { ok: false, error: "병력이 없는 부대는 토지 개발을 수행할 수 없습니다." };
    }

    const tile = snapshot.tiles.find((t) => t.q === parsed.data.q && t.r === parsed.data.r) ?? null;
    if (!tile || tile.ownerPlayerId !== player.id || tile.cityId) {
      return { ok: false, error: "내가 보유한 일반 자원지만 토지 개발할 수 있습니다." };
    }

    const devCount = snapshot.tiles.filter(
      (t) => t.ownerPlayerId === player.id && !t.cityId && t.resourceLevel >= 7
    ).length;
    const plan = resolveLandDevelopmentPlan({
      resourceLevel: tile.resourceLevel,
      isInnerCity: false,
      currentDevelopedCount: devCount,
      isLogisticsProfession: Boolean(parsed.data.isLogisticsProfession),
    });
    if (!plan.canDevelop || !plan.targetLevel) {
      return { ok: false, error: plan.reason ?? "토지 개발 조건을 충족하지 못했습니다." };
    }

    const distFromHome = Math.abs(parsed.data.q - player.homeQ) + Math.abs(parsed.data.r - player.homeR);
    const supplyPoints = estimateArrivalSupply({ distanceFromSupplyOrigin: distFromHome });
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const result = resolveLandDevelopmentBattle({
      q: parsed.data.q,
      r: parsed.data.r,
      plan,
      myPlayerId: player.id,
      myPlayerName: player.nickname ?? "주공",
      squadName: squad.name,
      squadTroops: squad.troopsCount,
      squadMaxTroops: Math.max(squad.troopsCount, squad.maxTroops || 3000),
      squadTroopType: squad.troopType,
      supplyPoints,
      nowMs,
    });

    const nextSquadTroops = Math.max(200, squad.troopsCount - result.attackerLoss);
    const db = getGameAdminClient();

    if (result.won) {
      // MOD-46A: 공식 가이드 규칙 — 토지 개발 승리 후 5분 대기 타이머 경과 시 승급 확정
      const { data: pRow } = await db
        .schema("vertical_game")
        .from("players")
        .select("buildings_json")
        .eq("id", player.id)
        .maybeSingle();
      const prevBuildings =
        pRow?.buildings_json && typeof pRow.buildings_json === "object"
          ? ({ ...(pRow.buildings_json as Record<string, unknown>) } as Record<string, unknown>)
          : {};
      const prevFinishing = hydrateS1FinishingState(prevBuildings.s1_finishing, nowMs);
      const nextFinishing = enqueueLandDevelopmentTimer({
        state: prevFinishing,
        q: parsed.data.q,
        r: parsed.data.r,
        fromLevel: tile.resourceLevel,
        targetLevel: result.targetLevel === 8 ? 8 : 7,
        nowMs,
      });
      const { error: devErr } = await db
        .schema("vertical_game")
        .from("players")
        .update({ buildings_json: { ...prevBuildings, s1_finishing: nextFinishing } })
        .eq("id", player.id);
      if (devErr) return { ok: false, error: `토지 개발 5분 타이머 등록 실패: ${devErr.message}` };
    }

    const { error: squadErr } = await db
      .schema("vertical_game")
      .from("squads")
      .update({
        troops_count: nextSquadTroops,
        updated_at: nowIso,
      })
      .eq("id", squad.id)
      .eq("player_id", player.id);
    if (squadErr) return { ok: false, error: `부대 병력 DB 반영 실패: ${squadErr.message}` };

    const { error: reportErr } = await db
      .schema("vertical_game")
      .from("battle_reports")
      .insert({
        season_id: snapshot.season.id,
        attacker_player_id: player.id,
        defender_player_id: null,
        target_q: parsed.data.q,
        target_r: parsed.data.r,
        city_id: null,
        outcome: result.battleReport.outcome,
        attacker_losses: result.attackerLoss,
        defender_losses: result.battleReport.defenderLosses,
        siege_damage: 0,
        rounds_json: {
          rounds: result.battleReport.rounds,
          telemetry: result.battleReport.telemetry ?? null,
        },
        summary: result.battleReport.summary,
      });
    if (reportErr) return { ok: false, error: `토지 개발 전보 DB 저장 실패: ${reportErr.message}` };

    const freshSnapshot = await container.getWorldSnapshot.execute(actor.userId);
    return {
      ok: true,
      data: {
        snapshot: freshSnapshot,
        won: result.won,
        beforeLevel: tile.resourceLevel,
        targetLevel: result.targetLevel,
        attackerLoss: result.attackerLoss,
      },
    };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

/**
 * DEV 전용: 현재 시즌의 구버전 타일·행군·대열을 모두 초기화하고
 * 현재 120×120 절차적 지형 기준으로 모든 유저·AI 주성을 통행 가능한 개활지에 깨끗하게 재배치
 */
export async function devResetWorldAndRespawnAction(): Promise<ActionResult<WorldSnapshotDto>> {
  try {
    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };

    const preSnap = await container.getWorldSnapshot.execute(actor.userId);
    const season = preSnap.season;
    const allPlayers = preSnap.players;
    const allCities = preSnap.cities;

    const db = getGameAdminClient();
    const nowIso = new Date().toISOString();

    // 1) 진행 중 행군·지령대열 및 성채 외 구버전 hex_tiles 전면 삭제 (구버전 산맥/강 잔재 100% 제거)
    await db.schema("vertical_game").from("squad_command_queues").delete().eq("season_id", season.id);
    const { error: delMarchErr } = await db
      .schema("vertical_game")
      .from("marches")
      .delete()
      .eq("season_id", season.id);
    if (delMarchErr) throw new Error(`행군 초기화 실패: ${delMarchErr.message}`);

    const { error: delTileErr } = await db
      .schema("vertical_game")
      .from("hex_tiles")
      .delete()
      .eq("season_id", season.id)
      .is("city_id", null);
    if (delTileErr) throw new Error(`구버전 타일 초기화 실패: ${delTileErr.message}`);

    const mapSize = Math.max(CHEONHA_MAP_SIZE, season.mapSize ?? CHEONHA_MAP_SIZE);
    const placedHomes: Array<{ q: number; r: number }> = [];
    const factionAnchors = [
      CHEONHA_FACTION_SPAWN_COORDS.SHU,
      CHEONHA_FACTION_SPAWN_COORDS.WEI,
      CHEONHA_FACTION_SPAWN_COORDS.WU,
    ];

    // DB 성채 + 천하결전 S1 절차적 10대 주부(계·낙양 등) + 9대 관문을 모두 장애물 목록에 통합
    const allMajorNodes: Array<{ readonly q: number; readonly r: number }> = [
      ...allCities.map((c) => ({ q: c.centerQ, r: c.centerR })),
      ...getCheonhaS1Capitals(mapSize).map((c) => ({ q: c.q, r: c.r })),
      ...getCheonhaS1Gates(mapSize).map((g) => ({ q: g.q, r: g.r })),
    ];

    const isCleanSpawnSpot = (q: number, r: number): boolean => {
      if (q < 6 || r < 6 || q > mapSize - 8 || r > mapSize - 8) return false;
      // 2×2 주성 + 인접 1칸 링(4×4) 전체가 산맥·강·성채 없는 개활지인지 검증
      for (let dq = -1; dq <= 2; dq += 1) {
        for (let dr = -1; dr <= 2; dr += 1) {
          const seed = buildProceduralHexTileSeed(season.id, q + dq, r + dr, mapSize);
          if (!seed || seed.terrain === "MOUNTAIN" || seed.terrain === "RIVER" || seed.terrain === "PASS" || seed.terrain === "CITY") {
            return false;
          }
        }
      }
      if (allMajorNodes.some((c) => Math.hypot(q - c.q, r - c.r) < 7)) return false;
      if (placedHomes.some((h) => Math.max(Math.abs(q - h.q), Math.abs(r - h.r)) < 5 || Math.abs(q - h.q) + Math.abs(r - h.r) < 9)) return false;
      return true;
    };

    const pickOpenCoordNear = (anchorQ: number, anchorR: number): { q: number; r: number } => {
      for (let radius = 0; radius <= 56; radius += 1) {
        for (let dq = -radius; dq <= radius; dq += 1) {
          const drs = radius === 0 ? [0] : [radius - Math.abs(dq), -(radius - Math.abs(dq))];
          for (const dr of drs) {
            const cq = anchorQ + dq;
            const cr = anchorR + dr;
            if (isCleanSpawnSpot(cq, cr)) return { q: cq, r: cr };
          }
        }
      }
      // 최후 폴백에서도 절대 기존 주성과 체비쇼프 4칸 미만 중복 배치 금지
      for (let cq = 6; cq <= mapSize - 8; cq += 4) {
        for (let cr = 6; cr <= mapSize - 8; cr += 4) {
          if (placedHomes.every((h) => Math.max(Math.abs(cq - h.q), Math.abs(cr - h.r)) >= 4)) {
            return { q: cq, r: cr };
          }
        }
      }
      return { q: Math.max(6, Math.min(mapSize - 8, anchorQ)), r: Math.max(6, Math.min(mapSize - 8, anchorR)) };
    };

    // 유저 군주 우선 배치 후 AI 군주 순차 배치
    const orderedPlayers = [...allPlayers].sort((a, b) => {
      const aUser = a.factionType === "USER" ? 0 : 1;
      const bUser = b.factionType === "USER" ? 0 : 1;
      return aUser - bUser;
    });

    const assignments: Array<{
      readonly pl: (typeof orderedPlayers)[number];
      readonly spot: { readonly q: number; readonly r: number };
    }> = [];
    const homeTilesToInsert: Array<Record<string, unknown>> = [];

    for (let i = 0; i < orderedPlayers.length; i += 1) {
      const pl = orderedPlayers[i]!;
      const anchor =
        pl.loungeFaction === "WEI"
          ? CHEONHA_FACTION_SPAWN_COORDS.WEI
          : pl.loungeFaction === "WU"
            ? CHEONHA_FACTION_SPAWN_COORDS.WU
            : pl.loungeFaction === "SHU"
              ? CHEONHA_FACTION_SPAWN_COORDS.SHU
              : factionAnchors[i % factionAnchors.length]!;
      const spot = pickOpenCoordNear(anchor.q, anchor.r);
      placedHomes.push(spot);
      assignments.push({ pl, spot });

      // 2×2 주성 풋프린트 타일 깨끗하게 생성 (DB 스키마 일치: resource_type=null, updated_at 컬럼 없음)
      for (const [dq, dr] of [
        [0, 0],
        [1, 0],
        [0, 1],
        [1, 1],
      ] as const) {
        homeTilesToInsert.push({
          season_id: season.id,
          q: spot.q + dq,
          r: spot.r + dr,
          terrain: "PLAIN",
          resource_type: null,
          resource_level: 1,
          garrison_power: 1200,
          owner_player_id: pl.id,
          owner_alliance_id: pl.allianceId,
          is_road: false,
          building_type: "NONE",
          captured_at: nowIso,
        });
      }
    }

    // 2) 플레이어 주성 좌표·자원·예비병 및 부대 복귀를 10명 단위 병렬 배치로 고속 갱신 (타임아웃 방지 + 에러 전수 검사)
    for (let offset = 0; offset < assignments.length; offset += 10) {
      const chunk = assignments.slice(offset, offset + 10);
      await Promise.all(
        chunk.map(async ({ pl, spot }) => {
          const { error: plErr } = await db
            .schema("vertical_game")
            .from("players")
            .update({
              home_q: spot.q,
              home_r: spot.r,
              food: Math.max(20000, pl.resources.food),
              wood: Math.max(20000, pl.resources.wood),
              iron: Math.max(20000, pl.resources.iron),
              stone: Math.max(20000, pl.resources.stone),
              gold: Math.max(10000, pl.resources.gold),
              reserve_troops: Math.max(pl.maxReserveTroops ?? 10000, pl.reserveTroops),
            })
            .eq("id", pl.id);
          if (plErr) throw new Error(`군주(${pl.nickname}) 주성 재배치 실패: ${plErr.message}`);

          const { error: sqErr } = await db
            .schema("vertical_game")
            .from("squads")
            .update({
              status: "IDLE",
              current_q: spot.q,
              current_r: spot.r,
              auto_return: true,
            })
            .eq("player_id", pl.id);
          if (sqErr) throw new Error(`부대 복귀 초기화 실패: ${sqErr.message}`);
        })
      );
    }

    // 3) 전 장수 체력 100 일괄 복구 (단일 쿼리)
    const allPlayerIds = assignments.map((a) => a.pl.id);
    if (allPlayerIds.length > 0) {
      const { error: genErr } = await db
        .schema("vertical_game")
        .from("player_generals")
        .update({ stamina: 100 })
        .in("player_id", allPlayerIds);
      if (genErr) throw new Error(`장수 체력 초기화 실패: ${genErr.message}`);
    }

    // 4) 새 2×2 주성 타일 일괄 생성
    if (homeTilesToInsert.length > 0) {
      const { error: upsertErr } = await db
        .schema("vertical_game")
        .from("hex_tiles")
        .upsert(homeTilesToInsert, { onConflict: "season_id,q,r" });
      if (upsertErr) throw new Error(`주성 타일 재생성 실패: ${upsertErr.message}`);
    }

    return { ok: true, data: await container.getWorldSnapshot.execute(actor.userId) };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

/**
 * 진행 중인 원거리 연속 점령(autoChain)의 후속 경로를 즉시 취소하고 현재 단계 완료 후 정지/귀환하도록 전환
 */
export async function cancelAutoChainAction(marchId: string): Promise<ActionResult<WorldSnapshotDto>> {
  try {
    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };

    const db = getGameAdminClient();
    const { data: marchRow } = await db
      .schema("vertical_game")
      .from("marches")
      .select("id, player_id, squad_id, predicted_json")
      .eq("id", marchId)
      .maybeSingle();

    if (marchRow) {
      const pred = (marchRow.predicted_json ?? {}) as Record<string, unknown>;
      const rawChain = (pred.autoChain ?? null) as { readonly finalAutoReturn?: unknown } | null;
      const finalAutoReturn = rawChain?.finalAutoReturn !== false;
      const nextPred = { ...pred };
      delete nextPred.autoChain;
      await db
        .schema("vertical_game")
        .from("marches")
        .update({ predicted_json: nextPred })
        .eq("id", marchId);
      if (marchRow.squad_id) {
        await db
          .schema("vertical_game")
          .from("squads")
          .update({ auto_return: finalAutoReturn })
          .eq("id", marchRow.squad_id);
      }
    }

    return { ok: true, data: await container.getWorldSnapshot.execute(actor.userId) };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

/**
 * 실서버 DB 영속 무장 레벨·경험치 치환 (공식 규칙: 레벨/경험치 교환 + 두 무장 중 낮은 체력 승계)
 */
export async function swapGeneralLevelsAction(input: {
  readonly sourcePgId: string;
  readonly targetPgId: string;
}): Promise<ActionResult<{ readonly snapshot: WorldSnapshotDto; readonly note: string }>> {
  try {
    const parsed = z
      .object({
        sourcePgId: z.string().uuid(),
        targetPgId: z.string().uuid(),
      })
      .safeParse(input);
    if (!parsed.success || parsed.data.sourcePgId === parsed.data.targetPgId) {
      return { ok: false, error: "서로 다른 두 무장을 선택하세요." };
    }
    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };
    const currentSnap = await container.getWorldSnapshot.execute(actor.userId);
    const player = currentSnap.myPlayer;
    if (!player) return { ok: false, error: "시즌에 참여한 군주 정보를 찾을 수 없습니다." };

    const db = getGameAdminClient();
    const { data: rows, error: loadErr } = await db
      .schema("vertical_game")
      .from("player_generals")
      .select("id, player_id, level, exp, stamina")
      .in("id", [parsed.data.sourcePgId, parsed.data.targetPgId])
      .eq("player_id", player.id);
    if (loadErr || !rows || rows.length !== 2) {
      return { ok: false, error: "치환할 보유 무장 2명을 찾을 수 없습니다." };
    }
    const rowA = rows.find((r) => r.id === parsed.data.sourcePgId)!;
    const rowB = rows.find((r) => r.id === parsed.data.targetPgId)!;

    const isNewbie = isNewbiePeriodActive(player.newbieShieldUntil);
    const swapped = evaluateGeneralLevelSwap({
      generalA: {
        level: Number(rowA.level ?? 1),
        exp: Number(rowA.exp ?? 0),
        stamina: Number(rowA.stamina ?? 100),
      },
      generalB: {
        level: Number(rowB.level ?? 1),
        exp: Number(rowB.exp ?? 0),
        stamina: Number(rowB.stamina ?? 100),
      },
      isNewbiePeriod: isNewbie,
    });

    if (swapped.goldCost > 0 && player.resources.gold < swapped.goldCost) {
      return { ok: false, error: `초보자 보호 기간 외 무장 치환에는 금화 ${swapped.goldCost}이 필요합니다.` };
    }

    await Promise.all([
      db
        .schema("vertical_game")
        .from("player_generals")
        .update({
          level: swapped.nextA.level,
          exp: swapped.nextA.exp,
          stamina: swapped.nextA.stamina,
        })
        .eq("id", rowA.id),
      db
        .schema("vertical_game")
        .from("player_generals")
        .update({
          level: swapped.nextB.level,
          exp: swapped.nextB.exp,
          stamina: swapped.nextB.stamina,
        })
        .eq("id", rowB.id),
      swapped.goldCost > 0
        ? db
            .schema("vertical_game")
            .from("players")
            .update({ gold: Math.max(0, Math.floor(player.resources.gold - swapped.goldCost)) })
            .eq("id", player.id)
        : Promise.resolve(),
    ]);

    const snapshot = await container.getWorldSnapshot.execute(actor.userId);
    return { ok: true, data: { snapshot, note: swapped.note } };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

/**
 * 실서버 DB 영속 체력 회복 아이템 사용 (닭구이 +60 / 오미자 일 3회, 진군 240 · 일반 200 상한)
 */
export async function useStaminaRecoveryItemAction(input: {
  readonly squadId: string;
  readonly itemKind: StaminaRecoveryItemKind;
}): Promise<ActionResult<{ readonly snapshot: WorldSnapshotDto; readonly note: string }>> {
  try {
    const parsed = z
      .object({
        squadId: z.string().uuid(),
        itemKind: z.enum(["ROAST_CHICKEN", "OMIZA_NORMAL", "OMIZA_FINE"]),
      })
      .safeParse(input);
    if (!parsed.success) return { ok: false, error: "체력 회복 요청값이 올바르지 않습니다." };

    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };
    const currentSnap = await container.getWorldSnapshot.execute(actor.userId);
    const player = currentSnap.myPlayer;
    if (!player) return { ok: false, error: "군주 정보를 찾을 수 없습니다." };

    const db = getGameAdminClient();
    const { data: sqRow } = await db
      .schema("vertical_game")
      .from("squads")
      .select("id, commander_pg_id, vice1_pg_id, vice2_pg_id")
      .eq("id", parsed.data.squadId)
      .eq("player_id", player.id)
      .maybeSingle();
    if (!sqRow) return { ok: false, error: "부대를 찾을 수 없습니다." };

    const pgIds = [sqRow.commander_pg_id, sqRow.vice1_pg_id, sqRow.vice2_pg_id].filter(
      (id): id is string => Boolean(id)
    );
    if (pgIds.length === 0) return { ok: false, error: "부대에 배치된 무장이 없습니다." };

    const [{ data: genRows }, { data: playerRow }] = await Promise.all([
      db
        .schema("vertical_game")
        .from("player_generals")
        .select("id, level, stamina")
        .in("id", pgIds)
        .eq("player_id", player.id),
      db
        .schema("vertical_game")
        .from("players")
        .select("buildings_json")
        .eq("id", player.id)
        .maybeSingle(),
    ]);
    const members = genRows ?? [];
    if (members.length === 0) return { ok: false, error: "무장 정보를 찾을 수 없습니다." };

    const todayKey = new Date().toISOString().slice(0, 10);
    const prevBuildings =
      playerRow?.buildings_json && typeof playerRow.buildings_json === "object"
        ? (playerRow.buildings_json as Record<string, unknown>)
        : {};
    const prevOmiza = (prevBuildings.omiza_daily ?? null) as { dayKey?: string; used?: number } | null;
    const dailyOmizaUsed = prevOmiza?.dayKey === todayKey ? Number(prevOmiza.used ?? 0) : 0;

    const check = evaluateStaminaRecoveryItem({
      itemKind: parsed.data.itemKind,
      squadGeneralLevels: members.map((m) => Number(m.level ?? 1)),
      dailyOmizaUsed,
    });
    if (!check.ok) return { ok: false, error: check.reason };

    const maxStamina = getOfficialMaxStamina(
      typeof prevBuildings.profession_id === "string" ? prevBuildings.profession_id : null
    );

    await Promise.all([
      ...members.map((m) => {
        const nextStamina = Math.min(maxStamina, Math.max(0, Number(m.stamina ?? 0)) + check.restoreAmount);
        return db
          .schema("vertical_game")
          .from("player_generals")
          .update({ stamina: nextStamina })
          .eq("id", m.id);
      }),
      parsed.data.itemKind !== "ROAST_CHICKEN"
        ? db
            .schema("vertical_game")
            .from("players")
            .update({
              buildings_json: {
                ...prevBuildings,
                omiza_daily: { dayKey: todayKey, used: dailyOmizaUsed + 1 },
              },
            })
            .eq("id", player.id)
        : Promise.resolve(),
    ]);

    const snapshot = await container.getWorldSnapshot.execute(actor.userId);
    return { ok: true, data: { snapshot, note: check.reason } };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

/**
 * 실서버 DB 영속 전법 초기화 (보조 전법 2슬롯 탈착 + 투자 동전 100% 반환)
 */
export async function resetGeneralTacticsAction(input: {
  readonly pgId: string;
}): Promise<ActionResult<{ readonly snapshot: WorldSnapshotDto; readonly note: string }>> {
  try {
    const parsed = z.object({ pgId: z.string().uuid() }).safeParse(input);
    if (!parsed.success) return { ok: false, error: "무장 ID가 올바르지 않습니다." };

    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };
    const currentSnap = await container.getWorldSnapshot.execute(actor.userId);
    const player = currentSnap.myPlayer;
    if (!player) return { ok: false, error: "군주 정보를 찾을 수 없습니다." };

    const db = getGameAdminClient();
    const { data: pgRow } = await db
      .schema("vertical_game")
      .from("player_generals")
      .select("id, equipped_tactic_1, equipped_tactic_2")
      .eq("id", parsed.data.pgId)
      .eq("player_id", player.id)
      .maybeSingle();
    if (!pgRow) return { ok: false, error: "보유 무장을 찾을 수 없습니다." };

    const equippedCount = [pgRow.equipped_tactic_1, pgRow.equipped_tactic_2].filter(Boolean).length;
    const refund = evaluateTacticResetRefund(equippedCount * 500);

    await Promise.all([
      db
        .schema("vertical_game")
        .from("player_generals")
        .update({ equipped_tactic_1: null, equipped_tactic_2: null })
        .eq("id", pgRow.id),
      refund.refundCoins > 0
        ? db
            .schema("vertical_game")
            .from("players")
            .update({ gold: Math.floor(player.resources.gold + refund.refundCoins) })
            .eq("id", player.id)
        : Promise.resolve(),
    ]);

    const snapshot = await container.getWorldSnapshot.execute(actor.userId);
    return { ok: true, data: { snapshot, note: refund.badgeLabel } };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

/**
 * 실서버 DB 영속 무장 병법 3슬롯 해금 · 3지선다 재연구(10회 전용 천장) · 장착
 */
export async function researchGeneralBingfaAction(input: {
  readonly pgId: string;
  readonly slotIndex: 0 | 1 | 2;
  readonly mode: "ROLL" | "EQUIP";
  readonly bingfaId?: string;
}): Promise<ActionResult<{ readonly snapshot: WorldSnapshotDto; readonly note: string }>> {
  try {
    const parsed = z
      .object({
        pgId: z.string().uuid(),
        slotIndex: z.union([z.literal(0), z.literal(1), z.literal(2)]),
        mode: z.enum(["ROLL", "EQUIP"]),
        bingfaId: z.string().max(40).optional(),
      })
      .safeParse(input);
    if (!parsed.success) return { ok: false, error: "병법 연구 입력값이 올바르지 않습니다." };

    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };
    const currentSnap = await container.getWorldSnapshot.execute(actor.userId);
    const player = currentSnap.myPlayer;
    if (!player) return { ok: false, error: "군주 정보를 찾을 수 없습니다." };

    const general = currentSnap.myGenerals.find((g) => g.id === parsed.data.pgId);
    if (!general) return { ok: false, error: "보유 무장을 찾을 수 없습니다." };

    const db = getGameAdminClient();
    const { data: playerRow } = await db
      .schema("vertical_game")
      .from("players")
      .select("buildings_json, gold")
      .eq("id", player.id)
      .maybeSingle();

    const prevBuildings =
      playerRow?.buildings_json && typeof playerRow.buildings_json === "object"
        ? (playerRow.buildings_json as Record<string, unknown>)
        : {};
    const prevMap =
      prevBuildings.bingfa_by_pg && typeof prevBuildings.bingfa_by_pg === "object"
        ? ({ ...(prevBuildings.bingfa_by_pg as Record<string, unknown>) } as Record<
            string,
            {
              slots: [string | null, string | null, string | null];
              pendingChoices?: string[];
              pendingSlotIndex?: 0 | 1 | 2 | null;
              rerollCount: number;
            }
          >)
        : {};

    const curRec = prevMap[parsed.data.pgId] ?? {
      slots: [null, null, null] as [string | null, string | null, string | null],
      pendingChoices: [],
      pendingSlotIndex: null,
      rerollCount: 0,
    };
    const slots: [string | null, string | null, string | null] = [
      curRec.slots?.[0] ?? null,
      curRec.slots?.[1] ?? null,
      curRec.slots?.[2] ?? null,
    ];
    const currentGold = Math.floor(Number(playerRow?.gold ?? player.resources.gold));

    if (parsed.data.mode === "EQUIP") {
      const targetEntry = BINGFA_POOL.find((e) => e.id === parsed.data.bingfaId);
      if (!targetEntry) return { ok: false, error: "선택한 병법 정보를 찾을 수 없습니다." };
      slots[parsed.data.slotIndex] = targetEntry.id;
      prevMap[parsed.data.pgId] = {
        slots,
        pendingChoices: [],
        pendingSlotIndex: null,
        rerollCount: Number(curRec.rerollCount ?? 0),
      };
      await db
        .schema("vertical_game")
        .from("players")
        .update({
          buildings_json: {
            ...prevBuildings,
            bingfa_by_pg: prevMap,
          },
        })
        .eq("id", player.id);

      const snapshot = await container.getWorldSnapshot.execute(actor.userId);
      return {
        ok: true,
        data: {
          snapshot,
          note: `${general.general.name} 병법 ${parsed.data.slotIndex + 1} 슬롯에 [${targetEntry.name}] 장착 완료`,
        },
      };
    }

    const unlockedCount = slots.filter(Boolean).length;
    const isInitialUnlock = !slots[parsed.data.slotIndex];
    let copperCost = 5_000;
    if (isInitialUnlock) {
      const check = canUnlockBingfaSlot({
        slotIndex: parsed.data.slotIndex,
        generalLevel: general.level,
        unlockedSlotCount: unlockedCount,
        copperBalance: currentGold,
      });
      if (!check.canUnlock) {
        return { ok: false, error: check.reason ?? "병법 슬롯 해금 조건이 부족합니다." };
      }
      copperCost = check.requirement.copperCost;
    } else if (currentGold < copperCost) {
      return { ok: false, error: `병법 재연구에는 동전 ${copperCost.toLocaleString()}이 필요합니다.` };
    }

    const nextRerollCount = Number(curRec.rerollCount ?? 0) + 1;
    const equippedIds = slots.filter((id): id is string => Boolean(id));
    const hasExclusiveEquipped = equippedIds.some(
      (id) => BINGFA_POOL.find((e) => e.id === id)?.grade === "EXCLUSIVE"
    );
    const seed =
      Date.now() +
      parsed.data.slotIndex * 97 +
      nextRerollCount * 31 +
      general.level * 13;
    const choices = rollBingfaChoices({
      seed,
      researchCount: nextRerollCount,
      equippedIds,
      hasExclusiveEquipped,
    });

    prevMap[parsed.data.pgId] = {
      slots,
      pendingChoices: choices.map((c) => c.id),
      pendingSlotIndex: parsed.data.slotIndex,
      rerollCount: nextRerollCount,
    };

    await db
      .schema("vertical_game")
      .from("players")
      .update({
        gold: Math.max(0, currentGold - copperCost),
        buildings_json: {
          ...prevBuildings,
          bingfa_by_pg: prevMap,
        },
      })
      .eq("id", player.id);

    const snapshot = await container.getWorldSnapshot.execute(actor.userId);
    return {
      ok: true,
      data: {
        snapshot,
        note: `${general.general.name} 병법 ${parsed.data.slotIndex + 1} ${isInitialUnlock ? "해금" : "재연구"} 완료 (${nextRerollCount}회차 · 3종 중 택1)`,
      },
    };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}
