import type { AcademyTechKey, DiplomacyStance, EquipmentSlot } from "@/domain/entities/game-models";
import type { ISprint6MegaRepository } from "@/domain/ports/repositories";
import { getGameAdminClient } from "../supabase/admin";

/** Sprint 6 10대 정통 SLG 시스템(천도·면전패·서신함·출석·대장간·외교·훈련소·태학·긴급동원·전공상점) 어댑터 */
export class SupabaseSprint6Repository implements ISprint6MegaRepository {
  async relocateCapitalAtomic(params: { readonly playerId: string; readonly targetQ: number; readonly targetR: number }) {
    const db = getGameAdminClient();
    const { data, error } = await db.schema("vertical_game").rpc("rpc_relocate_capital_atomic", {
      p_player_id: params.playerId,
      p_target_q: params.targetQ,
      p_target_r: params.targetR,
    });
    if (error) throw new Error(error.message);
    return { summary: ((data ?? {}) as { summary?: string }).summary ?? "본성 천도가 완료되었습니다." };
  }

  async activatePeaceShieldAtomic(params: { readonly playerId: string; readonly hours: number; readonly goldCost: number }) {
    const db = getGameAdminClient();
    const { data, error } = await db.schema("vertical_game").rpc("rpc_activate_peace_shield_atomic", {
      p_player_id: params.playerId,
      p_hours: params.hours,
      p_gold_cost: params.goldCost,
    });
    if (error) throw new Error(error.message);
    return { summary: ((data ?? {}) as { summary?: string }).summary ?? "면전패가 발동되었습니다." };
  }

  async claimMailAtomic(params: { readonly playerId: string; readonly mailId: string }) {
    const db = getGameAdminClient();
    const { data, error } = await db.schema("vertical_game").rpc("rpc_claim_mail_atomic", {
      p_player_id: params.playerId,
      p_mail_id: params.mailId,
    });
    if (error) throw new Error(error.message);
    return { summary: ((data ?? {}) as { summary?: string }).summary ?? "서신 보급을 수령했습니다." };
  }

  async dailyCheckinAtomic(params: {
    readonly playerId: string;
    readonly todayStr: string;
    readonly gold: number;
    readonly food: number;
    readonly wood: number;
    readonly iron: number;
    readonly stone: number;
    readonly tp: number;
    readonly troops: number;
    readonly rewardItemCode?: string | null;
    readonly rewardItemSlot?: EquipmentSlot | null;
    readonly rewardItemRarity?: number;
  }) {
    const db = getGameAdminClient();
    const { data, error } = await db.schema("vertical_game").rpc("rpc_daily_checkin_atomic", {
      p_player_id: params.playerId,
      p_today_str: params.todayStr,
      p_gold: params.gold,
      p_food: params.food,
      p_wood: params.wood,
      p_iron: params.iron,
      p_stone: params.stone,
      p_tp: params.tp,
      p_troops: params.troops,
      p_reward_item_code: params.rewardItemCode ?? null,
      p_reward_item_slot: params.rewardItemSlot ?? null,
      p_reward_item_rarity: params.rewardItemRarity ?? 4,
    });
    if (error) throw new Error(error.message);
    return { summary: ((data ?? {}) as { summary?: string }).summary ?? "출석 보상을 수령했습니다." };
  }

  async forgeOrEnhanceEquipmentAtomic(params: {
    readonly playerId: string;
    readonly mode: "FORGE" | "ENHANCE" | "DISMANTLE";
    readonly equipmentId?: string | null;
    readonly itemCode?: string | null;
    readonly slot?: EquipmentSlot | null;
    readonly rarity?: number;
  }) {
    const db = getGameAdminClient();
    const { data, error } = await db.schema("vertical_game").rpc("rpc_forge_or_enhance_equipment_atomic", {
      p_player_id: params.playerId,
      p_mode: params.mode,
      p_equipment_id: params.equipmentId ?? null,
      p_item_code: params.itemCode ?? null,
      p_slot: params.slot ?? null,
      p_rarity: params.rarity ?? 3,
    });
    if (error) throw new Error(error.message);
    return { summary: ((data ?? {}) as { summary?: string }).summary ?? "대장간 작업이 완료되었습니다." };
  }

  async setAllianceDiplomacyAtomic(params: {
    readonly playerId: string;
    readonly targetAllianceId: string;
    readonly stance: DiplomacyStance;
  }) {
    const db = getGameAdminClient();
    const { data, error } = await db.schema("vertical_game").rpc("rpc_set_alliance_diplomacy_atomic", {
      p_player_id: params.playerId,
      p_target_alliance_id: params.targetAllianceId,
      p_stance: params.stance,
    });
    if (error) throw new Error(error.message);
    return { summary: ((data ?? {}) as { summary?: string }).summary ?? "연맹 외교가 변경되었습니다." };
  }

  async trainGeneralExpAtomic(params: { readonly playerId: string; readonly pgId: string }) {
    const db = getGameAdminClient();
    const { data, error } = await db.schema("vertical_game").rpc("rpc_train_general_exp_atomic", {
      p_player_id: params.playerId,
      p_pg_id: params.pgId,
    });
    if (error) throw new Error(error.message);
    return { summary: ((data ?? {}) as { summary?: string }).summary ?? "장수 훈련이 완료되었습니다." };
  }

  async researchAcademyTechAtomic(params: { readonly playerId: string; readonly techKey: AcademyTechKey }) {
    const db = getGameAdminClient();
    const { data, error } = await db.schema("vertical_game").rpc("rpc_research_academy_tech_atomic", {
      p_player_id: params.playerId,
      p_tech_key: params.techKey,
    });
    if (error) throw new Error(error.message);
    return { summary: ((data ?? {}) as { summary?: string }).summary ?? "태학 연구가 완료되었습니다." };
  }

  async emergencyDraftOrFieldSupplyAtomic(params: {
    readonly playerId: string;
    readonly mode: "EMERGENCY_DRAFT" | "FIELD_SUPPLY";
    readonly todayStr: string;
    readonly squadId?: string | null;
  }) {
    const db = getGameAdminClient();
    const { data, error } = await db.schema("vertical_game").rpc("rpc_emergency_draft_or_field_supply_atomic", {
      p_player_id: params.playerId,
      p_mode: params.mode,
      p_today_str: params.todayStr,
      p_squad_id: params.squadId ?? null,
    });
    if (error) throw new Error(error.message);
    return { summary: ((data ?? {}) as { summary?: string }).summary ?? "동원/보급이 완료되었습니다." };
  }

  async buyMeritShopAtomic(params: {
    readonly playerId: string;
    readonly itemId: string;
    readonly meritCost: number;
    readonly rewardItemCode?: string | null;
    readonly rewardItemSlot?: EquipmentSlot | null;
  }) {
    const db = getGameAdminClient();
    const { data, error } = await db.schema("vertical_game").rpc("rpc_buy_merit_shop_atomic", {
      p_player_id: params.playerId,
      p_item_id: params.itemId,
      p_merit_cost: params.meritCost,
      p_reward_item_code: params.rewardItemCode ?? null,
      p_reward_item_slot: params.rewardItemSlot ?? null,
    });
    if (error) throw new Error(error.message);
    return { summary: ((data ?? {}) as { summary?: string }).summary ?? "전공 상점 교환이 완료되었습니다." };
  }
}
