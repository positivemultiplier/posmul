import {
  calculateRebelPurgeAuctionDividend,
  calculateSupplyTransportPlan,
  computeAllianceCityBuildingBuffs,
  evaluateExpeditionStatus,
  getUnlockedCityBuildings,
  OFFICIAL_ALLIANCE_CITY_BUILDINGS,
} from "@/domain/services/cheongyeol-alliance-buildings";

describe("cheongyeol-alliance-buildings (공식 3012번 성지 12종·운송·경매·원정)", () => {
  it("공식 성지 건물 12종 및 낙양 전용 제단 해금 검증", () => {
    expect(OFFICIAL_ALLIANCE_CITY_BUILDINGS).toHaveLength(12);
    const lv9 = getUnlockedCityBuildings(9, false);
    expect(lv9.map((b) => b.id)).toContain("IRONWORKS");
    expect(lv9.map((b) => b.id)).not.toContain("ALTAR");

    const lv20Luoyang = getUnlockedCityBuildings(20, true);
    expect(lv20Luoyang).toHaveLength(12);
  });

  it("보급품 운송(관청 가속 · 창고 상한), 반란군 숙청 경매 배당, 원정 48h 회복 검증", () => {
    const plan = calculateSupplyTransportPlan({
      distanceTiles: 10,
      hasOfficeBuilding: true,
      hasWarehouseBuilding: true,
    });
    expect(plan.speedBonusPct).toBe(25);
    expect(plan.maxSupplyCap).toBe(14000);
    expect(plan.etaMinutes).toBe(12);

    const auction = calculateRebelPurgeAuctionDividend({
      totalJadeBid: 10000,
      participantCount: 40,
    });
    expect(auction.goldDividendPerMember).toBe(200);

    const exp = evaluateExpeditionStatus(50);
    expect(exp.chargesReady).toBe(1);
    expect(exp.nextChargeInHours).toBe(46);
  });

  it("성지 공건 12건물 건설 현황이 실엔진 버프(창고 상한·제철소 할인·공성 피해)로 정확히 집계된다", () => {
    const buffs = computeAllianceCityBuildingBuffs(["WAREHOUSE", "IRONWORKS", "CAMP_BARRACKS", "OFFICE"]);
    expect(buffs.builtCount).toBe(4);
    expect(buffs.storageCapBonus).toBe(20_000);
    expect(buffs.siegeIronDiscountPct).toBe(15);
    expect(buffs.siegeDamageBonusPct).toBe(15);
    expect(buffs.supplySpeedBonusPct).toBe(25);
  });
});
