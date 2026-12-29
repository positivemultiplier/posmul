import { getHealWoundedFoodCost } from "./morale-and-wounded";
import { getRecruitTroopsCost } from "../value-objects/resource-bundle";

export interface SmartRefillInput {
  readonly squadTroops: number;
  readonly squadMaxTroops: number;
  readonly reserveTroops: number;
  readonly woundedTroops: number;
  readonly resources: {
    readonly food: number;
    readonly wood: number;
    readonly iron: number;
  };
}

export interface SmartRefillPlan {
  readonly need: number;
  readonly fromReserve: number;
  readonly healWounded: number;
  readonly recruitAmount: number;
  readonly totalAdded: number;
  readonly finalTroops: number;
  readonly unfilledNeed: number;
  readonly foodCost: number;
  readonly woodCost: number;
  readonly ironCost: number;
  readonly isAlreadyFull: boolean;
  readonly canRefillAny: boolean;
  readonly willBeFull: boolean;
  readonly shortageResources: ReadonlyArray<"식량" | "목재" | "철광">;
  readonly modeLabel: "예비군 충원" | "빠른 보충" | "자원 부족";
}

/**
 * 실서버 원클릭 스마트 보충(예비군 충원 → 부상병 치료 → 자원 허용 범위 즉시 징병) 계획 산출
 * - 보유 예비병을 최우선 무료 투입하고, 부족분은 부상병 치료(식량 1/명) 후 가용 자원 한도 내 최대 징병(식량 2·목재 1·철광 1/명)으로 부분/완전 충원합니다.
 * - 절대 보유 예비병 + 실제 치료/징병 가능량을 초과하지 않으므로 서버 "예비병 부족" 에러가 발생하지 않습니다.
 */
export function planServerSmartRefill(input: SmartRefillInput): SmartRefillPlan {
  const curTroops = Math.max(0, Math.floor(input.squadTroops));
  const maxTroops = Math.max(0, Math.floor(input.squadMaxTroops));
  const reserve = Math.max(0, Math.floor(input.reserveTroops));
  const wounded = Math.max(0, Math.floor(input.woundedTroops));
  const food = Math.max(0, Math.floor(input.resources.food));
  const wood = Math.max(0, Math.floor(input.resources.wood));
  const iron = Math.max(0, Math.floor(input.resources.iron));

  const need = Math.max(0, maxTroops - curTroops);
  if (need <= 0) {
    return {
      need: 0,
      fromReserve: 0,
      healWounded: 0,
      recruitAmount: 0,
      totalAdded: 0,
      finalTroops: curTroops,
      unfilledNeed: 0,
      foodCost: 0,
      woodCost: 0,
      ironCost: 0,
      isAlreadyFull: true,
      canRefillAny: false,
      willBeFull: true,
      shortageResources: [],
      modeLabel: "예비군 충원",
    };
  }

  // 1) 보유 예비병 무료 투입
  const fromReserve = Math.min(need, reserve);
  let remaining = need - fromReserve;

  // 2) 부상병 우선 치료 (식량 1/명)
  const maxAffordableHeal = Math.min(remaining, wounded, food);
  const healWounded = Math.max(0, maxAffordableHeal);
  const healFoodCost = getHealWoundedFoodCost(healWounded);
  const foodAfterHeal = Math.max(0, food - healFoodCost);
  remaining -= healWounded;

  // 3) 남은 부족분을 가용 자원 한도 내에서 최대 즉시 징병 (식량 2, 목재 1, 철광 1 / 명)
  const maxByFood = Math.floor(foodAfterHeal / 2);
  const maxByWood = wood;
  const maxByIron = iron;
  const recruitAmount = Math.max(0, Math.min(remaining, maxByFood, maxByWood, maxByIron));
  const recruitCost = getRecruitTroopsCost(recruitAmount);
  remaining -= recruitAmount;

  const totalAdded = fromReserve + healWounded + recruitAmount;
  const finalTroops = curTroops + totalAdded;
  const unfilledNeed = Math.max(0, need - totalAdded);

  const shortageResources: Array<"식량" | "목재" | "철광"> = [];
  if (unfilledNeed > 0) {
    if (foodAfterHeal - recruitCost.food < 2) shortageResources.push("식량");
    if (wood - recruitCost.wood < 1) shortageResources.push("목재");
    if (iron - recruitCost.iron < 1) shortageResources.push("철광");
  }

  const modeLabel: SmartRefillPlan["modeLabel"] =
    totalAdded <= 0
      ? "자원 부족"
      : healWounded === 0 && recruitAmount === 0
        ? "예비군 충원"
        : "빠른 보충";

  return {
    need,
    fromReserve,
    healWounded,
    recruitAmount,
    totalAdded,
    finalTroops,
    unfilledNeed,
    foodCost: healFoodCost + recruitCost.food,
    woodCost: recruitCost.wood,
    ironCost: recruitCost.iron,
    isAlreadyFull: false,
    canRefillAny: totalAdded > 0,
    willBeFull: unfilledNeed === 0,
    shortageResources,
    modeLabel,
  };
}
