import {
  DAILY_OMIZA_BREW_LIMIT,
  enqueueLandDevelopmentTimer,
  evaluateBrewOmizaPill,
  evaluateCreateSeasonWarband,
  evaluateLockWarbandStartRegion,
  evaluateOuterFoodTileRaid,
  evaluateRelocationSiteEligibility,
  hydrateS1FinishingState,
  LAND_DEV_COMPLETION_DELAY_MS,
  OUTER_FOOD_RAID_PENALTY_PCT,
  splitReadyLandDevelopments,
  WARBAND_CREATE_GOLD_COST,
} from "../cheonha-s1-finishing-policy";

describe("MOD-46: S1 95% 완성 4대 디테일 (토지개발 5분 타이머 · 오미자 등급 · 군량지 약탈 · 이전/경기구역 매칭)", () => {
  test("토지 개발 승리 시 5분 대기 타이머가 등록되고 5분 경과 후 완료 대상으로 분리된다", () => {
    const now = 1_700_000_000_000;
    const base = hydrateS1FinishingState(null, now);
    const queued = enqueueLandDevelopmentTimer({
      state: base,
      q: 12,
      r: -5,
      fromLevel: 3,
      targetLevel: 7,
      nowMs: now,
    });
    expect(queued.pendingLandDevs.length).toBe(1);
    expect(queued.pendingLandDevs[0]?.completesAtMs).toBe(now + LAND_DEV_COMPLETION_DELAY_MS);

    const before = splitReadyLandDevelopments(queued, now + 60_000);
    expect(before.ready.length).toBe(0);
    expect(before.remaining.length).toBe(1);

    const after = splitReadyLandDevelopments(queued, now + LAND_DEV_COMPLETION_DELAY_MS);
    expect(after.ready.length).toBe(1);
    expect(after.remaining.length).toBe(0);
  });

  test("청낭 2티어 이상은 정품 오미자(+60), 일반/타직업은 일반 오미자(+30)를 일 3회 한도로 조제한다", () => {
    const now = 1_700_000_000_000;
    let state = hydrateS1FinishingState(null, now);

    const fine = evaluateBrewOmizaPill({ state, isQingNangProfession: true, professionTier: 2 });
    expect(fine.ok).toBe(true);
    if (!fine.ok) return;
    expect(fine.grade).toBe("FINE");
    expect(fine.nextState.fineOmizaStock).toBe(1);
    state = fine.nextState;

    const norm = evaluateBrewOmizaPill({ state, isQingNangProfession: false, professionTier: 1 });
    expect(norm.ok).toBe(true);
    if (!norm.ok) return;
    expect(norm.grade).toBe("NORMAL");
    state = norm.nextState;

    const third = evaluateBrewOmizaPill({ state, isQingNangProfession: true, professionTier: 2 });
    expect(third.ok).toBe(true);
    if (!third.ok) return;
    expect(third.nextState.dailyOmizaBrewed).toBe(DAILY_OMIZA_BREW_LIMIT);

    const fourth = evaluateBrewOmizaPill({ state: third.nextState, isQingNangProfession: true, professionTier: 2 });
    expect(fourth.ok).toBe(false);
  });

  test("내성 개간지는 약탈 면역이고, 성 밖 군량지는 약탈 시 60분간 -50% 디버프가 적용된다", () => {
    const now = 1_700_000_000_000;
    const state = hydrateS1FinishingState(null, now);

    const inner = evaluateOuterFoodTileRaid({
      state,
      tileKey: "food_1",
      isInnerCastleLand: true,
      nowMs: now,
    });
    expect(inner.ok).toBe(false);

    const outer = evaluateOuterFoodTileRaid({
      state,
      tileKey: "14,-7",
      isInnerCastleLand: false,
      nowMs: now,
    });
    expect(outer.ok).toBe(true);
    if (!outer.ok) return;
    expect(outer.penaltyPct).toBe(OUTER_FOOD_RAID_PENALTY_PCT);
    expect(outer.nextState.raidedFoodTiles.length).toBe(1);
  });

  test("주성 이전(동맹 성지·6칸 반경·30분 건설)과 S1→S2 경기 구역 전투부대(100황금)·지역 선점 규칙이 정확하다", () => {
    const blockedSite = evaluateRelocationSiteEligibility({
      isAllianceOwnedCity: true,
      insideCityRadius: true,
      foreignTilesWithin6: 2,
      hasSpecialTerrain: false,
    });
    expect(blockedSite.ok).toBe(false);

    const okSite = evaluateRelocationSiteEligibility({
      isAllianceOwnedCity: true,
      insideCityRadius: true,
      foreignTilesWithin6: 0,
      hasSpecialTerrain: false,
    });
    expect(okSite.ok).toBe(true);
    expect(okSite.buildMinutes).toBe(30);

    const state = hydrateS1FinishingState(null, 1_700_000_000_000);
    const wb = evaluateCreateSeasonWarband({
      state,
      warbandName: "천하통일군",
      currentGold: 500,
      warbandId: "wb_1",
    });
    expect(wb.ok).toBe(true);
    if (!wb.ok) return;
    expect(wb.goldCost).toBe(WARBAND_CREATE_GOLD_COST);

    const picked = evaluateLockWarbandStartRegion({
      state: wb.nextState,
      regionName: "하북 (기주)",
    });
    expect(picked.ok).toBe(true);
    if (!picked.ok) return;
    expect(picked.nextState.warband.lockedRegionName).toBe("하북 (기주)");
  });
});
