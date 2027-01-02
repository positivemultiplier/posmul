/**
 * MOD-42: 《삼국지: 천하결전》 기초 가이드 「군량의 획득 방법과 용도」
 * - 일일 상점(동전↔군량, 군량→예비병/목재/철광/석재 교환)
 * - 자원 선택상자 인벤토리 획득(방앗간/원정/공성/역도 토벌) & 선택 자원 개봉
 * - 저장 경로: vertical_game.players.buildings_json.daily_food_shop
 * - 100% 결정론적 순수 TypeScript (Zero Mock)
 */

import { getKstDayKey } from "./cheonha-yanwu-and-merit-shop-policy";

export type DailyFoodShopItemId =
  | "COINS_TO_FOOD"
  | "FOOD_TO_COINS"
  | "FOOD_TO_RESERVE"
  | "FOOD_TO_WOOD"
  | "FOOD_TO_IRON"
  | "FOOD_TO_STONE";

export type ResourceChestResourceKey = "FOOD" | "WOOD" | "IRON" | "STONE";
export type ResourceChestSourceKey = "MILL" | "EXPEDITION" | "SIEGE" | "BANDIT";

export interface DailyFoodShopItemSpec {
  readonly id: DailyFoodShopItemId;
  readonly name: string;
  readonly description: string;
  readonly costResource: "GOLD" | "FOOD";
  readonly costAmount: number;
  readonly rewardResource: "FOOD" | "GOLD" | "RESERVE_TROOPS" | "WOOD" | "IRON" | "STONE";
  readonly rewardAmount: number;
  readonly dailyLimit: number;
}

export const DAILY_FOOD_SHOP_CATALOG: ReadonlyArray<DailyFoodShopItemSpec> = [
  {
    id: "COINS_TO_FOOD",
    name: "동전 → 군량 보급",
    description: "일일 상점에서 동전 200으로 군량 15,000을 즉시 매입합니다.",
    costResource: "GOLD",
    costAmount: 200,
    rewardResource: "FOOD",
    rewardAmount: 15_000,
    dailyLimit: 5,
  },
  {
    id: "FOOD_TO_COINS",
    name: "군량 → 동전 환전",
    description: "잉여 군량 20,000을 출하해 동전(금화) 250을 확보합니다.",
    costResource: "FOOD",
    costAmount: 20_000,
    rewardResource: "GOLD",
    rewardAmount: 250,
    dailyLimit: 5,
  },
  {
    id: "FOOD_TO_RESERVE",
    name: "군량 → 예비병 징집",
    description: "군량 12,000을 소비해 예비병 600명을 즉시 충원합니다.",
    costResource: "FOOD",
    costAmount: 12_000,
    rewardResource: "RESERVE_TROOPS",
    rewardAmount: 600,
    dailyLimit: 5,
  },
  {
    id: "FOOD_TO_WOOD",
    name: "군량 → 목재 교환",
    description: "군량 15,000으로 목재 12,000을 교환합니다.",
    costResource: "FOOD",
    costAmount: 15_000,
    rewardResource: "WOOD",
    rewardAmount: 12_000,
    dailyLimit: 5,
  },
  {
    id: "FOOD_TO_IRON",
    name: "군량 → 철광 교환",
    description: "군량 15,000으로 철광 12,000을 교환합니다.",
    costResource: "FOOD",
    costAmount: 15_000,
    rewardResource: "IRON",
    rewardAmount: 12_000,
    dailyLimit: 5,
  },
  {
    id: "FOOD_TO_STONE",
    name: "군량 → 석재 교환",
    description: "군량 15,000으로 석재 12,000을 교환합니다.",
    costResource: "FOOD",
    costAmount: 15_000,
    rewardResource: "STONE",
    rewardAmount: 12_000,
    dailyLimit: 5,
  },
];

export const RESOURCE_CHEST_AMOUNT_PER_BOX = 25_000;
export const INITIAL_STARTER_RESOURCE_CHESTS = 3;

export const RESOURCE_CHEST_SOURCES: ReadonlyArray<{
  readonly id: ResourceChestSourceKey;
  readonly label: string;
  readonly chestReward: number;
  readonly description: string;
}> = [
  { id: "MILL", label: "내성 방앗간 정산", chestReward: 1, description: "내성 방앗간 일일 군량 정산 상자 +1" },
  { id: "EXPEDITION", label: "원정 첫 통과 보급", chestReward: 2, description: "원정 관문 돌파 자원 선택상자 +2" },
  { id: "SIEGE", label: "공성 참여 보급", chestReward: 2, description: "동맹 공성 참여 자원 선택상자 +2" },
  { id: "BANDIT", label: "역도 토벌 전리품", chestReward: 1, description: "역도 토벌 완료 자원 선택상자 +1" },
];

export interface DailyFoodShopServerState {
  readonly dayKey: string;
  readonly dailyExchanged: Readonly<Record<string, number>>;
  readonly resourceChests: number;
  readonly dailyClaimedSources: ReadonlyArray<ResourceChestSourceKey>;
  readonly totalChestsOpened: number;
}

export function hydrateDailyFoodShopState(
  raw: unknown,
  nowMs: number = Date.now()
): DailyFoodShopServerState {
  const today = getKstDayKey(nowMs);
  if (!raw || typeof raw !== "object") {
    return {
      dayKey: today,
      dailyExchanged: {},
      resourceChests: INITIAL_STARTER_RESOURCE_CHESTS,
      dailyClaimedSources: [],
      totalChestsOpened: 0,
    };
  }
  const r = raw as Record<string, unknown>;
  const sameDay = r.dayKey === today;
  const rawEx =
    sameDay && r.dailyExchanged && typeof r.dailyExchanged === "object"
      ? (r.dailyExchanged as Record<string, unknown>)
      : {};
  const dailyExchanged: Record<string, number> = {};
  for (const [k, v] of Object.entries(rawEx)) {
    const n = Number(v);
    if (Number.isFinite(n) && n > 0) dailyExchanged[k] = Math.floor(n);
  }
  const validSources = new Set<ResourceChestSourceKey>(["MILL", "EXPEDITION", "SIEGE", "BANDIT"]);
  const dailyClaimedSources =
    sameDay && Array.isArray(r.dailyClaimedSources)
      ? (r.dailyClaimedSources.filter(
          (s): s is ResourceChestSourceKey => typeof s === "string" && validSources.has(s as ResourceChestSourceKey)
        ) as ResourceChestSourceKey[])
      : [];

  return {
    dayKey: today,
    dailyExchanged,
    resourceChests: Number.isFinite(Number(r.resourceChests))
      ? Math.max(0, Math.floor(Number(r.resourceChests)))
      : INITIAL_STARTER_RESOURCE_CHESTS,
    dailyClaimedSources,
    totalChestsOpened: Number.isFinite(Number(r.totalChestsOpened))
      ? Math.max(0, Math.floor(Number(r.totalChestsOpened)))
      : 0,
  };
}

export function evaluateDailyFoodShopExchange(params: {
  readonly state: DailyFoodShopServerState;
  readonly itemId: DailyFoodShopItemId;
  readonly currentGold: number;
  readonly currentFood: number;
}):
  | {
      readonly ok: true;
      readonly spec: DailyFoodShopItemSpec;
      readonly nextState: DailyFoodShopServerState;
      readonly note: string;
    }
  | { readonly ok: false; readonly reason: string } {
  const { state, itemId, currentGold, currentFood } = params;
  const spec = DAILY_FOOD_SHOP_CATALOG.find((i) => i.id === itemId);
  if (!spec) return { ok: false, reason: "존재하지 않는 일일 상점 교환 품목입니다." };

  const used = state.dailyExchanged[itemId] ?? 0;
  if (used >= spec.dailyLimit) {
    return { ok: false, reason: `${spec.name} 일일 교환 한도(${spec.dailyLimit}회)에 도달했습니다.` };
  }
  if (spec.costResource === "GOLD" && currentGold < spec.costAmount) {
    return { ok: false, reason: `동전(금화)이 부족합니다 (필요 ${spec.costAmount.toLocaleString()}).` };
  }
  if (spec.costResource === "FOOD" && currentFood < spec.costAmount) {
    return { ok: false, reason: `군량이 부족합니다 (필요 ${spec.costAmount.toLocaleString()}).` };
  }

  const nextState: DailyFoodShopServerState = {
    ...state,
    dailyExchanged: {
      ...state.dailyExchanged,
      [itemId]: used + 1,
    },
  };
  return {
    ok: true,
    spec,
    nextState,
    note: `🛒 [일일 상점] ${spec.name} 완료 (${used + 1}/${spec.dailyLimit}회)`,
  };
}

export function evaluateOpenResourceChoiceChest(params: {
  readonly state: DailyFoodShopServerState;
  readonly resourceType: ResourceChestResourceKey;
  readonly quantity: number;
}):
  | {
      readonly ok: true;
      readonly gainedAmount: number;
      readonly nextState: DailyFoodShopServerState;
      readonly note: string;
    }
  | { readonly ok: false; readonly reason: string } {
  const { state, resourceType, quantity } = params;
  const qty = Math.floor(quantity);
  if (qty <= 0) return { ok: false, reason: "개봉할 상자 수량은 1개 이상이어야 합니다." };
  if (state.resourceChests < qty) {
    return { ok: false, reason: `자원 선택상자가 부족합니다 (보유 ${state.resourceChests}개).` };
  }
  const gainedAmount = qty * RESOURCE_CHEST_AMOUNT_PER_BOX;
  const labelMap: Record<ResourceChestResourceKey, string> = {
    FOOD: "군량",
    WOOD: "목재",
    IRON: "철광",
    STONE: "석재",
  };
  return {
    ok: true,
    gainedAmount,
    nextState: {
      ...state,
      resourceChests: state.resourceChests - qty,
      totalChestsOpened: state.totalChestsOpened + qty,
    },
    note: `🎁 자원 선택상자 ${qty}개 개봉 → ${labelMap[resourceType]} +${gainedAmount.toLocaleString()} 획득`,
  };
}

export function evaluateClaimDailyResourceChest(params: {
  readonly state: DailyFoodShopServerState;
  readonly source: ResourceChestSourceKey;
}):
  | {
      readonly ok: true;
      readonly gainedChests: number;
      readonly nextState: DailyFoodShopServerState;
      readonly note: string;
    }
  | { readonly ok: false; readonly reason: string } {
  const { state, source } = params;
  const spec = RESOURCE_CHEST_SOURCES.find((s) => s.id === source);
  if (!spec) return { ok: false, reason: "유효하지 않은 보급처입니다." };
  if (state.dailyClaimedSources.includes(source)) {
    return { ok: false, reason: `${spec.label} 보상은 오늘 이미 수령했습니다.` };
  }
  return {
    ok: true,
    gainedChests: spec.chestReward,
    nextState: {
      ...state,
      resourceChests: state.resourceChests + spec.chestReward,
      dailyClaimedSources: [...state.dailyClaimedSources, source],
    },
    note: `📦 [${spec.label}] 자원 선택상자 +${spec.chestReward}개 수령 완료`,
  };
}
