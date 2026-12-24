import {
  CASTLE_INNER_LAND_PLOTS,
  computeInnerLandTotalHourlyRates,
  DEFAULT_INNER_LAND_LEVELS,
  getInnerLandGarrisonSpec,
  getInnerLandHourlyProduction,
  getInnerLandTuntianReward,
  MAX_INNER_LAND_LEVEL,
  normalizeInnerLandLevels,
} from "../services/castle-inner-land-policy";

describe("천하결전식 내성 토지(Inner Castle Land) 도메인 정책", () => {
  it("4종 자원 × 2필지 = 8필지로 구성되며 초기 레벨은 모두 0이다", () => {
    expect(CASTLE_INNER_LAND_PLOTS).toHaveLength(8);
    const byRes = { FOOD: 0, WOOD: 0, STONE: 0, IRON: 0 };
    for (const p of CASTLE_INNER_LAND_PLOTS) {
      byRes[p.resourceType] += 1;
      expect(DEFAULT_INNER_LAND_LEVELS[p.id]).toBe(0);
    }
    expect(byRes).toEqual({ FOOD: 2, WOOD: 2, STONE: 2, IRON: 2 });
  });

  it("레벨 1~6으로 갈수록 수비 병력, 승리 EXP, 즉시 전리품, 시간당 생산량이 단조 증가한다", () => {
    const plot = CASTLE_INNER_LAND_PLOTS[0]!;
    let prevTroops = 0;
    let prevExp = 0;
    let prevProd = 0;
    for (let lv = 1; lv <= MAX_INNER_LAND_LEVEL; lv++) {
      const spec = getInnerLandGarrisonSpec(plot, lv);
      expect(spec.troops).toBeGreaterThan(prevTroops);
      expect(spec.winExp).toBeGreaterThan(prevExp);
      expect(spec.hourlyProduction).toBeGreaterThan(prevProd);
      expect(spec.loseExp).toBeGreaterThan(0);
      expect(spec.loseExp).toBeLessThan(spec.winExp);
      prevTroops = spec.troops;
      prevExp = spec.winExp;
      prevProd = spec.hourlyProduction;
    }
  });

  it("개간 레벨 합산 시간당 생산량과 둔전 보상이 정확히 계산된다", () => {
    const levels = normalizeInnerLandLevels({
      food_1: 2,
      food_2: 1,
      stone_1: 4,
      iron_1: 99, // MAX_INNER_LAND_LEVEL(6)으로 클램프
    });
    expect(levels.iron_1).toBe(MAX_INNER_LAND_LEVEL);
    const totals = computeInnerLandTotalHourlyRates(levels);
    expect(totals.food).toBe(getInnerLandHourlyProduction(2) + getInnerLandHourlyProduction(1));
    expect(totals.stone).toBe(getInnerLandHourlyProduction(4));
    expect(totals.iron).toBe(getInnerLandHourlyProduction(6));
    expect(totals.wood).toBe(0);

    const tuntianLv3 = getInnerLandTuntianReward(3);
    expect(tuntianLv3.resourceAmount).toBe(1950);
    expect(tuntianLv3.generalExp).toBe(480);
  });
});
