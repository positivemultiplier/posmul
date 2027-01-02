"use server";

import { z } from "zod";
import { createGameContainer } from "@/application/composition-root";
import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
import {
  evaluateCastQishengSkill,
  hydrateRestFatigueState,
  type RestFatigueServerState,
} from "@/domain/services/cheongyeol-combat-depth";
import {
  evaluateClaimDailyResourceChest,
  evaluateDailyFoodShopExchange,
  evaluateOpenResourceChoiceChest,
  hydrateDailyFoodShopState,
  type DailyFoodShopItemId,
  type DailyFoodShopServerState,
  type ResourceChestResourceKey,
  type ResourceChestSourceKey,
} from "@/domain/services/cheonha-daily-food-shop-policy";
import { getGameAdminClient } from "@/infrastructure/supabase/admin";
import type { ActionResult } from "./game.actions";

const ExchangeDailyFoodShopSchema = z.object({
  itemId: z.enum([
    "COINS_TO_FOOD",
    "FOOD_TO_COINS",
    "FOOD_TO_RESERVE",
    "FOOD_TO_WOOD",
    "FOOD_TO_IRON",
    "FOOD_TO_STONE",
  ]),
});

const OpenResourceChestSchema = z.object({
  resourceType: z.enum(["FOOD", "WOOD", "IRON", "STONE"]),
  quantity: z.number().int().min(1).max(20),
});

const ClaimChestSourceSchema = z.object({
  source: z.enum(["MILL", "EXPEDITION", "SIEGE", "BANDIT"]),
});

const ToggleXuanweiSchema = z.object({
  enabled: z.boolean(),
});

/**
 * MOD-42A: 청낭 '기사회생' 발동 — 전 무장 중상 즉시 해제 + 휴군 스택 -3 + 30분 중상 시간 -50% 버프
 */
export async function castQishengRevivalAction(): Promise<
  ActionResult<{
    readonly snapshot: WorldSnapshotDto;
    readonly state: RestFatigueServerState;
    readonly note: string;
  }>
> {
  try {
    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };

    const snapshot = await container.getWorldSnapshot.execute(actor.userId);
    const player = snapshot.myPlayer;
    if (!player) return { ok: false, error: "군주 정보를 찾을 수 없습니다." };

    const db = getGameAdminClient();
    const { data: row } = await db
      .schema("vertical_game")
      .from("players")
      .select("buildings_json")
      .eq("id", player.id)
      .maybeSingle();

    const prevBuildings =
      row?.buildings_json && typeof row.buildings_json === "object"
        ? ({ ...(row.buildings_json as Record<string, unknown>) } as Record<string, unknown>)
        : {};

    const nowMs = Date.now();
    const currentState = hydrateRestFatigueState(prevBuildings.pvp_rest_fatigue, nowMs);
    const prof = String(player.professionId ?? "").toUpperCase();
    const isQingNangProfession = prof === "QINGNANG" || prof === "MEDIC" || prof === "HEALER";

    const evalRes = evaluateCastQishengSkill({
      state: currentState,
      nowMs,
      isQingNangProfession,
    });
    if (!evalRes.ok) return { ok: false, error: evalRes.reason };

    const { error } = await db
      .schema("vertical_game")
      .from("players")
      .update({
        buildings_json: {
          ...prevBuildings,
          pvp_rest_fatigue: evalRes.nextState,
        },
      })
      .eq("id", player.id);

    if (error) return { ok: false, error: `기사회생 저장 실패: ${error.message}` };

    const freshSnapshot = await container.getWorldSnapshot.execute(actor.userId);
    return {
      ok: true,
      data: {
        snapshot: freshSnapshot,
        state: evalRes.nextState,
        note: evalRes.note,
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "기사회생 실행 중 오류가 발생했습니다.",
    };
  }
}

/**
 * MOD-42B: 진군 '선위' 휴군 스택 경감 토글 DB 영속화
 */
export async function toggleXuanweiMitigationAction(input: {
  readonly enabled: boolean;
}): Promise<
  ActionResult<{
    readonly snapshot: WorldSnapshotDto;
    readonly state: RestFatigueServerState;
    readonly note: string;
  }>
> {
  try {
    const parsed = ToggleXuanweiSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "선위 설정 파라미터가 올바르지 않습니다." };

    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };

    const snapshot = await container.getWorldSnapshot.execute(actor.userId);
    const player = snapshot.myPlayer;
    if (!player) return { ok: false, error: "군주 정보를 찾을 수 없습니다." };

    const db = getGameAdminClient();
    const { data: row } = await db
      .schema("vertical_game")
      .from("players")
      .select("buildings_json")
      .eq("id", player.id)
      .maybeSingle();

    const prevBuildings =
      row?.buildings_json && typeof row.buildings_json === "object"
        ? ({ ...(row.buildings_json as Record<string, unknown>) } as Record<string, unknown>)
        : {};

    const nowMs = Date.now();
    const currentState = hydrateRestFatigueState(prevBuildings.pvp_rest_fatigue, nowMs);
    const nextState: RestFatigueServerState = {
      ...currentState,
      xuanweiActive: parsed.data.enabled,
      updatedAtMs: nowMs,
    };

    const { error } = await db
      .schema("vertical_game")
      .from("players")
      .update({
        buildings_json: {
          ...prevBuildings,
          pvp_rest_fatigue: nextState,
        },
      })
      .eq("id", player.id);

    if (error) return { ok: false, error: `선위 설정 저장 실패: ${error.message}` };

    const freshSnapshot = await container.getWorldSnapshot.execute(actor.userId);
    return {
      ok: true,
      data: {
        snapshot: freshSnapshot,
        state: nextState,
        note: parsed.data.enabled
          ? "🛡️ [진군 · 선위] 활성화 — PvP 중상 시 휴군 스택 획득 3→1스택 경감"
          : "진군 '선위' 휴군 스택 경감을 해제했습니다.",
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "선위 설정 중 오류가 발생했습니다.",
    };
  }
}

/**
 * MOD-42C: 군량 일일 상점 6종 교환 (동전↔군량 · 군량→예비병/목재/철광/석재) 실서버 DB 영속화
 */
export async function exchangeDailyFoodShopAction(input: {
  readonly itemId: DailyFoodShopItemId;
}): Promise<
  ActionResult<{
    readonly snapshot: WorldSnapshotDto;
    readonly state: DailyFoodShopServerState;
    readonly note: string;
  }>
> {
  try {
    const parsed = ExchangeDailyFoodShopSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "일일 상점 품목이 올바르지 않습니다." };

    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };

    const snapshot = await container.getWorldSnapshot.execute(actor.userId);
    const player = snapshot.myPlayer;
    if (!player) return { ok: false, error: "군주 정보를 찾을 수 없습니다." };

    const db = getGameAdminClient();
    const { data: row } = await db
      .schema("vertical_game")
      .from("players")
      .select("buildings_json, food, wood, iron, stone, gold, reserve_troops, storage_cap")
      .eq("id", player.id)
      .maybeSingle();

    const prevBuildings =
      row?.buildings_json && typeof row.buildings_json === "object"
        ? ({ ...(row.buildings_json as Record<string, unknown>) } as Record<string, unknown>)
        : {};

    const curFood = Math.floor(Number(row?.food ?? player.resources.food ?? 0));
    const curWood = Math.floor(Number(row?.wood ?? player.resources.wood ?? 0));
    const curIron = Math.floor(Number(row?.iron ?? player.resources.iron ?? 0));
    const curStone = Math.floor(Number(row?.stone ?? player.resources.stone ?? 0));
    const curGold = Math.floor(Number(row?.gold ?? player.resources.gold ?? 0));
    const curReserve = Math.floor(Number(row?.reserve_troops ?? player.reserveTroops ?? 0));
    const cap = Math.max(50_000, Number(row?.storage_cap ?? player.storageCap ?? 50_000));

    const currentState = hydrateDailyFoodShopState(prevBuildings.daily_food_shop, Date.now());
    const evalRes = evaluateDailyFoodShopExchange({
      state: currentState,
      itemId: parsed.data.itemId,
      currentGold: curGold,
      currentFood: curFood,
    });
    if (!evalRes.ok) return { ok: false, error: evalRes.reason };

    const { spec } = evalRes;
    let nextFood = curFood - (spec.costResource === "FOOD" ? spec.costAmount : 0);
    let nextGold = curGold - (spec.costResource === "GOLD" ? spec.costAmount : 0);
    let nextWood = curWood;
    let nextIron = curIron;
    let nextStone = curStone;
    let nextReserve = curReserve;

    if (spec.rewardResource === "FOOD") nextFood = Math.min(cap, nextFood + spec.rewardAmount);
    else if (spec.rewardResource === "GOLD") nextGold = nextGold + spec.rewardAmount;
    else if (spec.rewardResource === "RESERVE_TROOPS") nextReserve = nextReserve + spec.rewardAmount;
    else if (spec.rewardResource === "WOOD") nextWood = Math.min(cap, nextWood + spec.rewardAmount);
    else if (spec.rewardResource === "IRON") nextIron = Math.min(cap, nextIron + spec.rewardAmount);
    else if (spec.rewardResource === "STONE") nextStone = Math.min(cap, nextStone + spec.rewardAmount);

    const { error } = await db
      .schema("vertical_game")
      .from("players")
      .update({
        food: Math.max(0, nextFood),
        wood: Math.max(0, nextWood),
        iron: Math.max(0, nextIron),
        stone: Math.max(0, nextStone),
        gold: Math.max(0, nextGold),
        reserve_troops: Math.max(0, nextReserve),
        buildings_json: {
          ...prevBuildings,
          daily_food_shop: evalRes.nextState,
        },
      })
      .eq("id", player.id);

    if (error) return { ok: false, error: `일일 상점 교환 저장 실패: ${error.message}` };

    const freshSnapshot = await container.getWorldSnapshot.execute(actor.userId);
    return {
      ok: true,
      data: {
        snapshot: freshSnapshot,
        state: evalRes.nextState,
        note: evalRes.note,
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "일일 상점 교환 중 오류가 발생했습니다.",
    };
  }
}

/**
 * MOD-42D: 자원 선택상자 개봉 — 원하는 자원(군량/목재/철광/석재) 즉시 +25,000/상자 DB 지급
 */
export async function openResourceChoiceChestAction(input: {
  readonly resourceType: ResourceChestResourceKey;
  readonly quantity: number;
}): Promise<
  ActionResult<{
    readonly snapshot: WorldSnapshotDto;
    readonly state: DailyFoodShopServerState;
    readonly note: string;
  }>
> {
  try {
    const parsed = OpenResourceChestSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "자원 선택상자 개봉 파라미터가 올바르지 않습니다." };

    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };

    const snapshot = await container.getWorldSnapshot.execute(actor.userId);
    const player = snapshot.myPlayer;
    if (!player) return { ok: false, error: "군주 정보를 찾을 수 없습니다." };

    const db = getGameAdminClient();
    const { data: row } = await db
      .schema("vertical_game")
      .from("players")
      .select("buildings_json, food, wood, iron, stone, storage_cap")
      .eq("id", player.id)
      .maybeSingle();

    const prevBuildings =
      row?.buildings_json && typeof row.buildings_json === "object"
        ? ({ ...(row.buildings_json as Record<string, unknown>) } as Record<string, unknown>)
        : {};

    const currentState = hydrateDailyFoodShopState(prevBuildings.daily_food_shop, Date.now());
    const evalRes = evaluateOpenResourceChoiceChest({
      state: currentState,
      resourceType: parsed.data.resourceType,
      quantity: parsed.data.quantity,
    });
    if (!evalRes.ok) return { ok: false, error: evalRes.reason };

    const cap = Math.max(50_000, Number(row?.storage_cap ?? player.storageCap ?? 50_000));
    const colMap: Record<ResourceChestResourceKey, "food" | "wood" | "iron" | "stone"> = {
      FOOD: "food",
      WOOD: "wood",
      IRON: "iron",
      STONE: "stone",
    };
    const col = colMap[parsed.data.resourceType];
    const curVal = Math.floor(Number((row as Record<string, unknown> | null)?.[col] ?? 0));

    const { error } = await db
      .schema("vertical_game")
      .from("players")
      .update({
        [col]: Math.min(cap, curVal + evalRes.gainedAmount),
        buildings_json: {
          ...prevBuildings,
          daily_food_shop: evalRes.nextState,
        },
      })
      .eq("id", player.id);

    if (error) return { ok: false, error: `자원 선택상자 개봉 저장 실패: ${error.message}` };

    const freshSnapshot = await container.getWorldSnapshot.execute(actor.userId);
    return {
      ok: true,
      data: {
        snapshot: freshSnapshot,
        state: evalRes.nextState,
        note: evalRes.note,
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "자원 선택상자 개봉 중 오류가 발생했습니다.",
    };
  }
}

/**
 * MOD-42E: 방앗간/원정/공성/역도 토벌 일일 자원 선택상자 보급 수령 (일 1회 멱등)
 */
export async function claimDailyResourceChestAction(input: {
  readonly source: ResourceChestSourceKey;
}): Promise<
  ActionResult<{
    readonly snapshot: WorldSnapshotDto;
    readonly state: DailyFoodShopServerState;
    readonly note: string;
  }>
> {
  try {
    const parsed = ClaimChestSourceSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "보급처 파라미터가 올바르지 않습니다." };

    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };

    const snapshot = await container.getWorldSnapshot.execute(actor.userId);
    const player = snapshot.myPlayer;
    if (!player) return { ok: false, error: "군주 정보를 찾을 수 없습니다." };

    const db = getGameAdminClient();
    const { data: row } = await db
      .schema("vertical_game")
      .from("players")
      .select("buildings_json")
      .eq("id", player.id)
      .maybeSingle();

    const prevBuildings =
      row?.buildings_json && typeof row.buildings_json === "object"
        ? ({ ...(row.buildings_json as Record<string, unknown>) } as Record<string, unknown>)
        : {};

    const currentState = hydrateDailyFoodShopState(prevBuildings.daily_food_shop, Date.now());
    const evalRes = evaluateClaimDailyResourceChest({
      state: currentState,
      source: parsed.data.source,
    });
    if (!evalRes.ok) return { ok: false, error: evalRes.reason };

    const { error } = await db
      .schema("vertical_game")
      .from("players")
      .update({
        buildings_json: {
          ...prevBuildings,
          daily_food_shop: evalRes.nextState,
        },
      })
      .eq("id", player.id);

    if (error) return { ok: false, error: `자원 선택상자 수령 저장 실패: ${error.message}` };

    const freshSnapshot = await container.getWorldSnapshot.execute(actor.userId);
    return {
      ok: true,
      data: {
        snapshot: freshSnapshot,
        state: evalRes.nextState,
        note: evalRes.note,
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "자원 선택상자 수령 중 오류가 발생했습니다.",
    };
  }
}
