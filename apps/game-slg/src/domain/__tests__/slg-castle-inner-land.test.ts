import {
  CASTLE_INNER_LAND_PLOTS,
  computeInnerLandTotalHourlyRates,
  DEFAULT_INNER_LAND_LEVELS,
  DEFAULT_INNER_LAND_TYPES,
  getInnerLandGarrisonSpec,
  getInnerLandHourlyProduction,
  getInnerLandPlotSpec,
  getInnerLandTuntianReward,
  MAX_INNER_LAND_LEVEL,
  normalizeInnerLandLevels,
  normalizeInnerLandTypes,
} from "../services/castle-inner-land-policy";

describe("천하결전식 내성 토지(Inner Castle Land) 도메인 정책", () => {
  it("4종 자원 × 2필지 = 8필지로 구성되며 초기 레벨은 모두 0이다", () => {
    expect(CASTLE_INNER_LAND_PLOTS).toHaveLength(8);
    const byRes = { FOOD: 0, WOOD: 0, STONE: 0, IRON: 0 };
    for (const p of CASTLE_INNER_LAND_PLOTS) {
      byRes[p.resourceType] += 1;
      expect(DEFAULT_INNER_LAND_LEVELS[p.id]).toBe(0);
      expect(DEFAULT_INNER_LAND_TYPES[p.id]).toBe(p.resourceType);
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

  it("개간 레벨 합산 시간당 생산량, 둔전 보상, 자원 변환(목재→식량)이 정확히 계산된다", () => {
    const levels = normalizeInnerLandLevels({
      food_1: 2,
      wood_1: 3,
      stone_1: 4,
      iron_1: 99,
    });
    expect(levels.iron_1).toBe(MAX_INNER_LAND_LEVEL);

    const convertedTypes = normalizeInnerLandTypes({ wood_1: "FOOD" });
    const convertedSpec = getInnerLandPlotSpec("wood_1", convertedTypes);
    expect(convertedSpec.resourceType).toBe("FOOD");
    expect(convertedSpec.resourceLabel).toBe("식량");
    expect(convertedSpec.name).toBe("성내 둔전 I");

    const totals = computeInnerLandTotalHourlyRates(levels, convertedTypes);
    expect(totals.food).toBe(
      getInnerLandHourlyProduction(2) + getInnerLandHourlyProduction(3)
    );
    expect(totals.wood).toBe(0);
    expect(totals.stone).toBe(getInnerLandHourlyProduction(4));
    expect(totals.iron).toBe(getInnerLandHourlyProduction(6));

    const tuntianLv3 = getInnerLandTuntianReward(3);
    expect(tuntianLv3.resourceAmount).toBe(1950);
    expect(tuntianLv3.generalExp).toBe(480);
  });
});

import {
  evaluateCastleUpgradeResourceNeeds,
  formatCastleBuildingEffect,
  resolveStorageCapBreakdown,
} from "../services/castle-buildings-policy";

describe("내성 건물 증축 자원 부족 판별 및 창고 SSOT 표기", () => {
  it("창고 레벨 효과 문구가 STORAGE_CAP_PER_WAREHOUSE_LV(10,000) 단일 출처와 일치한다", () => {
    const capLv3 = resolveStorageCapBreakdown(3);
    const label = formatCastleBuildingEffect("warehouse", 3);
    expect(label).toContain(`+${capLv3.warehouseBonus.toLocaleString()}`);
    expect(label).toContain(capLv3.totalCap.toLocaleString());
    expect(label).not.toContain("+60,000");
  });

  it("4대 자원이 모두 충분하면 canAfford=true, primaryDeficit=null을 반환한다", () => {
    const res = evaluateCastleUpgradeResourceNeeds(
      { wood: 2000, iron: 1500, stone: 1800, food: 1200 },
      { wood: 1000, iron: 800, stone: 900, food: 600 },
      0.86
    );
    expect(res.canAfford).toBe(true);
    expect(res.primaryDeficit).toBeNull();
    expect(res.suggestedMarketSellAmount).toBe(0);
    expect(res.entries.every((e) => e.isSufficient && e.deficit === 0)).toBe(true);
  });

  it("자원이 부족하면 최대 부족 자원과 최대 잉여 자원을 선정하고 500단위 시장 매도 추천량을 계산한다", () => {
    const res = evaluateCastleUpgradeResourceNeeds(
      { wood: 5000, iron: 400, stone: 1200, food: 900 },
      { wood: 1000, iron: 1000, stone: 1500, food: 800 },
      0.84
    );
    expect(res.canAfford).toBe(false);
    // 철광 -600 > 석재 -300 → 철광이 최우선 부족 자원
    expect(res.primaryDeficit?.key).toBe("iron");
    expect(res.primaryDeficit?.deficit).toBe(600);
    // 목재 잉여 4000 → 최우선 매도 자원
    expect(res.bestSurplus?.key).toBe("wood");
    // 600 / 0.84 = 714.28 → 500단위 올림 = 1000
    expect(res.suggestedMarketSellAmount).toBe(1000);
  });
});
