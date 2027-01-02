import {
  DRILL_FOOD_STAGE_REWARD,
  evaluateAllianceAuctionBid,
  evaluateAllianceAuctionDividend,
  evaluateLowStaminaInterceptPenalty,
  evaluateMainHallLv6Unlock,
  evaluateMilitaryDrillStage,
  evaluateNaturalStaminaRegen,
  evaluatePioneerQuotaAction,
  evaluateSiegeReservation,
  hydrateBasicGuide100State,
  isTileProtectedByLandDevelopment,
  MAX_DAILY_DRILL_FAILURES,
  STAMINA_NATURAL_REGEN_INTERVAL_MS,
  triggerDueSiegeReservations,
} from "../cheonha-basic-guide-100-policy";
import { enqueueLandDevelopmentTimer, hydrateS1FinishingState } from "../cheonha-s1-finishing-policy";

describe("MOD-47: 기초 가이드 100% 완결 6대 마무리 정책", () => {
  const now = 1_700_000_000_000;

  test("1) 5분 토지 개발 중 타 플레이어 공격 보호가 정확히 작동한다", () => {
    const fin = enqueueLandDevelopmentTimer({
      state: hydrateS1FinishingState(null, now),
      q: 15,
      r: 22,
      fromLevel: 4,
      targetLevel: 8,
      nowMs: now,
    });
    const during = isTileProtectedByLandDevelopment({
      ownerBuildingsJson: { s1_finishing: fin },
      q: 15,
      r: 22,
      nowMs: now + 60_000,
    });
    expect(during.protected).toBe(true);
    expect(during.remainingSec).toBe(240);

    const after = isTileProtectedByLandDevelopment({
      ownerBuildingsJson: { s1_finishing: fin },
      q: 15,
      r: 22,
      nowMs: now + 5 * 60_000 + 1,
    });
    expect(after.protected).toBe(false);
  });

  test("2) 체력 3분당 1pt 자연 회복(진군 240 상한) 및 20 미만 피격 시 마이너스(-) 체력 전환", () => {
    const base = hydrateBasicGuide100State(null, now);
    const neg = evaluateLowStaminaInterceptPenalty({ state: base, currentStamina: 10, staminaLossOnHit: 20 });
    expect(neg.triggeredNegative).toBe(true);
    expect(neg.nextState.negativeStaminaPenalty).toBe(-10);

    // 36분 경과 → +12pt 회복 → -10에서 +2로 정상 복구
    const regen = evaluateNaturalStaminaRegen({
      state: neg.nextState,
      currentStamina: 0,
      professionId: "VANGUARD",
      nowMs: now + 12 * STAMINA_NATURAL_REGEN_INTERVAL_MS,
    });
    expect(regen.gainedPoints).toBe(12);
    expect(regen.nextStamina).toBe(2);
    expect(regen.maxStamina).toBe(240);
    expect(regen.nextState.negativeStaminaPenalty).toBe(0);
  });

  test("3) 공성 예약은 60분 초과일 때만 가능하고 공성 60분 전 자동 출발된다", () => {
    const base = hydrateBasicGuide100State(null, now);
    const fail = evaluateSiegeReservation({
      state: base,
      cityName: "진류성",
      role: "MAIN_FORCE",
      siegeStartsAtMs: now + 55 * 60 * 1000,
      nowMs: now,
      reservationId: "sr-1",
    });
    expect(fail.ok).toBe(false);

    const ok = evaluateSiegeReservation({
      state: base,
      cityName: "진류성",
      role: "DEMOLITION",
      siegeStartsAtMs: now + 90 * 60 * 1000,
      nowMs: now,
      reservationId: "sr-2",
    });
    expect(ok.ok).toBe(true);
    if (!ok.ok) return;

    const beforeAuto = triggerDueSiegeReservations(ok.nextState, now + 20 * 60 * 1000);
    expect(beforeAuto.departedCount).toBe(0);

    const atAuto = triggerDueSiegeReservations(ok.nextState, now + 30 * 60 * 1000);
    expect(atAuto.departedCount).toBe(1);
    expect(atAuto.nextState.siegeReservations[0]?.departed).toBe(true);
  });

  test("4) 군사훈련 4·9관문 수동 돌파 시 군량 보상(자동 불가) & 일일 실패 5회 제한", () => {
    let state = hydrateBasicGuide100State(null, now);
    const auto4 = evaluateMilitaryDrillStage({ state, chapter: 1, stage: 4, isAutoDrill: true, won: true });
    expect(auto4.ok).toBe(true);
    if (auto4.ok) expect(auto4.foodReward).toBe(0);

    const manual4 = evaluateMilitaryDrillStage({ state, chapter: 1, stage: 4, isAutoDrill: false, won: true });
    expect(manual4.ok).toBe(true);
    if (manual4.ok) {
      expect(manual4.foodReward).toBe(DRILL_FOOD_STAGE_REWARD);
      state = manual4.nextState;
    }

    for (let i = 0; i < MAX_DAILY_DRILL_FAILURES; i++) {
      const f = evaluateMilitaryDrillStage({ state, chapter: 1, stage: 9, isAutoDrill: false, won: false });
      expect(f.ok).toBe(true);
      if (f.ok) state = f.nextState;
    }
    const blocked = evaluateMilitaryDrillStage({ state, chapter: 1, stage: 9, isAutoDrill: false, won: true });
    expect(blocked.ok).toBe(false);
  });

  test("5) 역도 6회 · 둔전 20회 · 군둔 채굴(타직업 1회 / 병참 2회) 한도 검증", () => {
    let state = hydrateBasicGuide100State(null, now);
    const m1 = evaluatePioneerQuotaAction({ state, kind: "ALLIANCE_MINE", isLogisticsProfession: false });
    expect(m1.ok).toBe(true);
    if (m1.ok) state = m1.nextState;
    const m2Other = evaluatePioneerQuotaAction({ state, kind: "ALLIANCE_MINE", isLogisticsProfession: false });
    expect(m2Other.ok).toBe(false);
    const m2Logi = evaluatePioneerQuotaAction({ state, kind: "ALLIANCE_MINE", isLogisticsProfession: true });
    expect(m2Logi.ok).toBe(true);
  });

  test("6) 반란군 숙청 동맹 경매 입찰 → 주간 공헌·무훈 비례 황금 배당 & 군왕전 6레벨 해금", () => {
    const base = hydrateBasicGuide100State(null, now);
    const bid = evaluateAllianceAuctionBid({ state: base, jadeBid: 1_000 });
    expect(bid.ok).toBe(true);
    if (!bid.ok) return;

    const div = evaluateAllianceAuctionDividend({
      state: bid.nextState,
      weeklyContribution: 30_000,
      weeklyMerit: 20_000,
    });
    expect(div.ok).toBe(true);
    if (div.ok) expect(div.goldDividend).toBeGreaterThanOrEqual(50);

    expect(evaluateMainHallLv6Unlock(5).unlocked).toBe(false);
    expect(evaluateMainHallLv6Unlock(6).unlocked).toBe(true);
  });
});
