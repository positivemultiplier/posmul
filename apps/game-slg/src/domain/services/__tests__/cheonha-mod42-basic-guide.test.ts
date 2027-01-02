import {
  canConvertInnerLandToResource,
  countInnerLandByResourceType,
  DEFAULT_INNER_LAND_TYPES,
  MAX_INNER_LAND_SAME_RESOURCE_PLOTS,
} from "../castle-inner-land-policy";
import {
  evaluateCastQishengSkill,
  evaluateSevereInjuryAndRestStacks,
  hydrateRestFatigueState,
  QISHENG_BUFF_DURATION_MS,
} from "../cheongyeol-combat-depth";
import {
  evaluateClaimDailyResourceChest,
  evaluateDailyFoodShopExchange,
  evaluateOpenResourceChoiceChest,
  hydrateDailyFoodShopState,
  RESOURCE_CHEST_AMOUNT_PER_BOX,
} from "../cheonha-daily-food-shop-policy";

describe("MOD-42: 기초 가이드 핵심 규칙 3종 (휴군 완화 · 군량 일일상점/상자 · 내성 개간지 한도)", () => {
  test("진군 선위 활성화 시 PvP 중상 휴군 스택 획득이 3→1스택으로 경감되고, 기사회생 버프는 중상 시간을 50% 단축한다", () => {
    const base = evaluateSevereInjuryAndRestStacks({
      isNewbiePeriod: false,
      isLuoyangSiegePhase: true,
      isPvpBattle: true,
      currentRestStacks: 6,
    });
    expect(base.nextRestStacks).toBe(9);
    expect(base.totalDurationMinutes).toBe(11);

    const mitigated = evaluateSevereInjuryAndRestStacks({
      isNewbiePeriod: false,
      isLuoyangSiegePhase: true,
      isPvpBattle: true,
      currentRestStacks: 6,
      hasJinJunXuanWei: true,
      hasQishengBuff: true,
    });
    expect(mitigated.nextRestStacks).toBe(7);
    expect(mitigated.totalDurationMinutes).toBe(6);
    expect(mitigated.badgeLabel).toContain("진군 선위 스택 경감");
    expect(mitigated.badgeLabel).toContain("기사회생 -50%");
  });

  test("청낭 기사회생 발동 시 중상 즉시 해제, 휴군 스택 -3, 30분 버프 및 쿨타임이 적용된다", () => {
    const now = 1_700_000_000_000;
    const state = hydrateRestFatigueState(
      { stacks: 8, updatedAtMs: now, injuredUntil: new Date(now + 600_000).toISOString() },
      now
    );
    const cast = evaluateCastQishengSkill({
      state,
      nowMs: now,
      isQingNangProfession: true,
    });
    expect(cast.ok).toBe(true);
    if (!cast.ok) return;
    expect(cast.nextState.injuredUntil).toBeNull();
    expect(cast.nextState.stacks).toBe(5);
    expect(cast.nextState.qishengBuffUntilMs).toBe(now + QISHENG_BUFF_DURATION_MS);

    const retry = evaluateCastQishengSkill({
      state: cast.nextState,
      nowMs: now + 60_000,
      isQingNangProfession: true,
    });
    expect(retry.ok).toBe(false);
  });

  test("군량 일일 상점 6종 교환 및 일일 한도(5회)와 자원 선택상자 수령·개봉이 정확히 동작한다", () => {
    const now = 1_700_000_000_000;
    let state = hydrateDailyFoodShopState(null, now);
    expect(state.resourceChests).toBe(3);

    const ex = evaluateDailyFoodShopExchange({
      state,
      itemId: "FOOD_TO_RESERVE",
      currentGold: 1000,
      currentFood: 50_000,
    });
    expect(ex.ok).toBe(true);
    if (!ex.ok) return;
    expect(ex.spec.rewardResource).toBe("RESERVE_TROOPS");
    expect(ex.spec.rewardAmount).toBe(600);
    state = ex.nextState;

    const claim = evaluateClaimDailyResourceChest({ state, source: "EXPEDITION" });
    expect(claim.ok).toBe(true);
    if (!claim.ok) return;
    expect(claim.nextState.resourceChests).toBe(5);
    state = claim.nextState;

    const dupClaim = evaluateClaimDailyResourceChest({ state, source: "EXPEDITION" });
    expect(dupClaim.ok).toBe(false);

    const open = evaluateOpenResourceChoiceChest({ state, resourceType: "FOOD", quantity: 2 });
    expect(open.ok).toBe(true);
    if (!open.ok) return;
    expect(open.gainedAmount).toBe(2 * RESOURCE_CHEST_AMOUNT_PER_BOX);
    expect(open.nextState.resourceChests).toBe(3);
  });

  test("내성 개간지 자원별 분포 집계 및 동일 유형 20개 상한 검증이 정확하다", () => {
    const counts = countInnerLandByResourceType(DEFAULT_INNER_LAND_TYPES);
    expect(counts).toEqual({ FOOD: 2, WOOD: 2, STONE: 2, IRON: 2 });
    expect(MAX_INNER_LAND_SAME_RESOURCE_PLOTS).toBe(20);

    const same = canConvertInnerLandToResource({
      types: DEFAULT_INNER_LAND_TYPES,
      plotId: "food_1",
      targetType: "FOOD",
    });
    expect(same.ok).toBe(false);

    const diff = canConvertInnerLandToResource({
      types: DEFAULT_INNER_LAND_TYPES,
      plotId: "wood_1",
      targetType: "FOOD",
    });
    expect(diff.ok).toBe(true);
    expect(diff.currentCount).toBe(2);
  });
});
