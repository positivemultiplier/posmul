import type {
  AllianceTechKey,
  MapBookmark,
  OfficerRole,
  PlayerEquipmentEntity,
  PolicyCode,
  ScoutReportEntry,
} from "@/domain/entities/game-models";
import type { IDeepGameplayRepository } from "@/domain/ports/repositories";
import { getGameAdminClient } from "../supabase/admin";
import { mapPlayerEquipment, type DbPlayerEquipmentRow } from "./mappers";

/** 소탕 · 둔전 · 야전 축성 · 장수 육성 · 시장 교역 · 탐방 · 치세 · Sprint 5 심화 인프라 어댑터 */
export class SupabaseDeepGameplayRepository implements IDeepGameplayRepository {
  async runTileActionAtomic(params: {
    readonly playerId: string;
    readonly q: number;
    readonly r: number;
    readonly action: "SWEEP" | "TUNTIAN" | "BUILD_FORT" | "BUILD_WATCHTOWER" | "BUILD_BARRICADE";
    readonly squadId?: string | null;
  }): Promise<{ readonly summary: string }> {
    const db = getGameAdminClient();
    const { data, error } = await db.schema("vertical_game").rpc("rpc_tile_action_atomic", {
      p_player_id: params.playerId,
      p_q: params.q,
      p_r: params.r,
      p_action: params.action,
      p_squad_id: params.squadId ?? null,
    });
    if (error) throw new Error(error.message);
    const payload = (data ?? {}) as { summary?: string };
    return { summary: payload.summary ?? "작전이 완료되었습니다." };
  }

  async upgradeGeneralAtomic(params: {
    readonly playerId: string;
    readonly pgId: string;
    readonly tactic1: string | null;
    readonly tactic2: string | null;
    readonly addMight: number;
    readonly addIntellect: number;
    readonly addLeadership: number;
    readonly addSpeed: number;
  }): Promise<{ readonly tacticPointsSpent: number; readonly pointsAdded: number }> {
    const db = getGameAdminClient();
    const { data, error } = await db.schema("vertical_game").rpc("rpc_upgrade_general_atomic", {
      p_player_id: params.playerId,
      p_pg_id: params.pgId,
      p_tactic_1: params.tactic1 ?? "",
      p_tactic_2: params.tactic2 ?? "",
      p_add_might: params.addMight,
      p_add_intellect: params.addIntellect,
      p_add_leadership: params.addLeadership,
      p_add_speed: params.addSpeed,
    });
    if (error) throw new Error(error.message);
    const payload = (data ?? {}) as { tactic_points_spent?: number; points_added?: number };
    return {
      tacticPointsSpent: Number(payload.tactic_points_spent ?? 0),
      pointsAdded: Number(payload.points_added ?? 0),
    };
  }

  async marketTradeAtomic(params: {
    readonly playerId: string;
    readonly sellType: "FOOD" | "WOOD" | "IRON" | "STONE";
    readonly buyType: "FOOD" | "WOOD" | "IRON" | "STONE";
    readonly sellAmount: number;
  }): Promise<{ readonly sold: number; readonly bought: number }> {
    const db = getGameAdminClient();
    const { data, error } = await db.schema("vertical_game").rpc("rpc_market_trade_atomic", {
      p_player_id: params.playerId,
      p_sell_type: params.sellType,
      p_buy_type: params.buyType,
      p_sell_amount: params.sellAmount,
    });
    if (error) throw new Error(error.message);
    const payload = (data ?? {}) as { sold?: number; bought?: number };
    return {
      sold: Number(payload.sold ?? params.sellAmount),
      bought: Number(payload.bought ?? Math.round(params.sellAmount * 0.8)),
    };
  }

  async runExpeditionAtomic(params: {
    readonly playerId: string;
    readonly seed: number;
  }): Promise<{ readonly title: string; readonly description: string }> {
    const db = getGameAdminClient();
    const { data, error } = await db.schema("vertical_game").rpc("rpc_run_expedition_atomic", {
      p_player_id: params.playerId,
      p_seed: params.seed,
    });
    if (error) throw new Error(error.message);
    const payload = (data ?? {}) as { title?: string; description?: string };
    return {
      title: payload.title ?? "탐방 완료",
      description: payload.description ?? "중원 탐방에서 보상을 획득했습니다.",
    };
  }

  async setPlayerPolicyAtomic(params: {
    readonly playerId: string;
    readonly policyCode: PolicyCode;
  }): Promise<void> {
    const db = getGameAdminClient();
    const { error } = await db.schema("vertical_game").rpc("rpc_set_player_policy_atomic", {
      p_player_id: params.playerId,
      p_policy_code: params.policyCode,
    });
    if (error) throw new Error(error.message);
  }

  async getPlayerEquipments(playerId: string): Promise<PlayerEquipmentEntity[]> {
    const db = getGameAdminClient();
    const { data, error } = await db
      .schema("vertical_game")
      .from("player_equipments")
      .select("*")
      .eq("player_id", playerId)
      .order("rarity", { ascending: false })
      .order("created_at", { ascending: false });
    if (error) throw new Error(`보유 보물 조회 실패: ${error.message}`);
    return ((data ?? []) as DbPlayerEquipmentRow[]).map(mapPlayerEquipment);
  }

  async healWoundedAtomic(params: {
    readonly playerId: string;
    readonly amount: number;
  }): Promise<{ readonly healed: number; readonly foodSpent: number }> {
    const db = getGameAdminClient();
    const { data, error } = await db.schema("vertical_game").rpc("rpc_heal_wounded_atomic", {
      p_player_id: params.playerId,
      p_amount: params.amount,
    });
    if (error) throw new Error(error.message);
    const payload = (data ?? {}) as { healed?: number; food_spent?: number };
    return {
      healed: Number(payload.healed ?? 0),
      foodSpent: Number(payload.food_spent ?? 0),
    };
  }

  async equipItemAtomic(params: {
    readonly playerId: string;
    readonly equipmentId: string;
    readonly pgId: string | null;
  }): Promise<{ readonly action: string }> {
    const db = getGameAdminClient();
    const { data, error } = await db.schema("vertical_game").rpc("rpc_equip_item_atomic", {
      p_player_id: params.playerId,
      p_equipment_id: params.equipmentId,
      p_pg_id: params.pgId,
    });
    if (error) throw new Error(error.message);
    const payload = (data ?? {}) as { action?: string };
    return {
      action: payload.action ?? (params.pgId ? "EQUIPPED" : "UNEQUIPPED"),
    };
  }

  async recallSquadAtomic(params: {
    readonly playerId: string;
    readonly squadId: string;
  }): Promise<{ readonly action: string }> {
    const db = getGameAdminClient();
    const { data, error } = await db.schema("vertical_game").rpc("rpc_recall_squad_atomic", {
      p_player_id: params.playerId,
      p_squad_id: params.squadId,
    });
    if (error) throw new Error(error.message);
    const payload = (data ?? {}) as { immediate_idle?: boolean };
    return {
      action: payload.immediate_idle ? "IDLE" : "RETURNING",
    };
  }

  async updateQolSettingsAtomic(params: {
    readonly playerId: string;
    readonly autoRecruit?: boolean;
    readonly autoHeal?: boolean;
    readonly autoAbandonLowest?: boolean;
    readonly squadId?: string | null;
    readonly autoReturn?: boolean;
    readonly autoRefill?: boolean;
  }): Promise<void> {
    const db = getGameAdminClient();
    const { error } = await db.schema("vertical_game").rpc("rpc_update_qol_settings_atomic", {
      p_player_id: params.playerId,
      p_auto_recruit: params.autoRecruit ?? null,
      p_auto_heal: params.autoHeal ?? null,
      p_squad_id: params.squadId ?? null,
      p_auto_return: params.autoReturn ?? null,
      p_auto_refill: params.autoRefill ?? null,
      p_auto_abandon_lowest: params.autoAbandonLowest ?? null,
    });
    if (error) throw new Error(error.message);
  }

  async paveRoadPathAtomic(params: {
    readonly playerId: string;
    readonly coords: ReadonlyArray<{ readonly q: number; readonly r: number }>;
  }): Promise<{ readonly pavedCount: number; readonly foodSpent: number }> {
    const db = getGameAdminClient();
    const { data, error } = await db.schema("vertical_game").rpc("rpc_pave_road_path_atomic", {
      p_player_id: params.playerId,
      p_coords: params.coords,
    });
    if (error) throw new Error(error.message);
    const payload = (data ?? {}) as { paved_count?: number; food_spent?: number };
    return {
      pavedCount: Number(payload.paved_count ?? 0),
      foodSpent: Number(payload.food_spent ?? 0),
    };
  }

  async autoAbandonLowestTileIfFullAtomic(params: {
    readonly playerId: string;
    readonly excludeQ: number;
    readonly excludeR: number;
  }): Promise<{ readonly abandoned: boolean }> {
    const db = getGameAdminClient();
    const { data, error } = await db.schema("vertical_game").rpc("rpc_auto_abandon_lowest_tile_if_full", {
      p_player_id: params.playerId,
      p_exclude_q: params.excludeQ,
      p_exclude_r: params.excludeR,
    });
    if (error) throw new Error(error.message);
    return { abandoned: Boolean(((data ?? {}) as { abandoned?: boolean }).abandoned) };
  }

  async scoutTileAtomic(params: {
    readonly playerId: string;
    readonly q: number;
    readonly r: number;
    readonly scoutEntry: ScoutReportEntry;
  }): Promise<void> {
    const db = getGameAdminClient();
    const { error } = await db.schema("vertical_game").rpc("rpc_scout_tile_atomic", {
      p_player_id: params.playerId,
      p_q: params.q,
      p_r: params.r,
      p_scout_json: params.scoutEntry,
    });
    if (error) throw new Error(error.message);
  }

  async collectTaxAtomic(params: {
    readonly playerId: string;
    readonly goldReward: number;
    readonly todayStr: string;
  }): Promise<{ readonly goldGained: number; readonly dailyTaxCount: number }> {
    const db = getGameAdminClient();
    const { data, error } = await db.schema("vertical_game").rpc("rpc_collect_tax_atomic", {
      p_player_id: params.playerId,
      p_gold_reward: params.goldReward,
      p_today_str: params.todayStr,
    });
    if (error) throw new Error(error.message);
    const payload = (data ?? {}) as { gold_gained?: number; daily_tax_count?: number };
    return {
      goldGained: Number(payload.gold_gained ?? params.goldReward),
      dailyTaxCount: Number(payload.daily_tax_count ?? 1),
    };
  }

  async assignOfficerAtomic(params: {
    readonly playerId: string;
    readonly role: OfficerRole;
    readonly pgId: string | null;
  }): Promise<void> {
    const db = getGameAdminClient();
    const { error } = await db.schema("vertical_game").rpc("rpc_assign_officer_atomic", {
      p_player_id: params.playerId,
      p_role: params.role,
      p_pg_id: params.pgId,
    });
    if (error) throw new Error(error.message);
  }

  async awakenOrUpgradeTacticAtomic(params: {
    readonly playerId: string;
    readonly pgId: string;
    readonly mode: "AWAKEN" | "UPGRADE_TACTIC";
  }): Promise<{ readonly summary: string }> {
    const db = getGameAdminClient();
    const { data, error } = await db.schema("vertical_game").rpc("rpc_awaken_or_upgrade_tactic_atomic", {
      p_player_id: params.playerId,
      p_pg_id: params.pgId,
      p_mode: params.mode,
    });
    if (error) throw new Error(error.message);
    const payload = (data ?? {}) as { summary?: string };
    return { summary: payload.summary ?? "강화가 완료되었습니다." };
  }

  async donateAllianceTechAtomic(params: {
    readonly playerId: string;
    readonly techKey: AllianceTechKey;
    readonly resourceType: "FOOD" | "WOOD" | "IRON" | "STONE";
    readonly amount: number;
  }): Promise<{ readonly summary: string; readonly leveledUp: boolean }> {
    const db = getGameAdminClient();
    const { data, error } = await db.schema("vertical_game").rpc("rpc_donate_alliance_tech_atomic", {
      p_player_id: params.playerId,
      p_tech_key: params.techKey,
      p_resource_type: params.resourceType,
      p_amount: params.amount,
    });
    if (error) throw new Error(error.message);
    const payload = (data ?? {}) as { summary?: string; leveled_up?: boolean };
    return {
      summary: payload.summary ?? "연맹 기술 기부가 완료되었습니다.",
      leveledUp: Boolean(payload.leveled_up ?? false),
    };
  }

  async updateAllianceNoticeAtomic(params: {
    readonly playerId: string;
    readonly notice: string;
  }): Promise<void> {
    const db = getGameAdminClient();
    const { error } = await db.schema("vertical_game").rpc("rpc_update_alliance_notice_atomic", {
      p_player_id: params.playerId,
      p_notice: params.notice,
    });
    if (error) throw new Error(error.message);
  }

  async saveBookmarksAtomic(params: {
    readonly playerId: string;
    readonly bookmarks: ReadonlyArray<MapBookmark>;
  }): Promise<void> {
    const db = getGameAdminClient();
    const { error } = await db.schema("vertical_game").rpc("rpc_save_bookmarks_atomic", {
      p_player_id: params.playerId,
      p_bookmarks_json: params.bookmarks,
    });
    if (error) throw new Error(error.message);
  }
}
