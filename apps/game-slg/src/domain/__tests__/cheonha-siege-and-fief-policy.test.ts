import {
  ALLIANCE_CITY_RELOCATION_RADIUS,
  evaluateAllianceCityRelocation,
  evaluateGreenTileDonation,
  evaluateOuterLandDevQuota,
  evaluateSiegeDelegationPlan,
  GREEN_TILE_DAILY_MAX,
  GREEN_TILE_GOLD_COST,
  GREEN_TILE_MERIT_REWARD,
  OUTER_LAND_DEV_BASE_CAP,
  SIEGE_AUTO_MARCH_LEAD_MINUTES,
} from "../services/cheonha-siege-and-fief-policy";

describe("MOD-09 cheonha-siege-and-fief-policy", () => {
  test("예약 공성은 60분 전 자동 출진 시각과 위탁 요약을 정확히 계산한다", () => {
    const now = Date.UTC(2027, 0, 2, 10, 0, 0);
    const rally = now + 90 * 60 * 1000;
    const res = evaluateSiegeDelegationPlan({
      rallyAtMs: rally,
      nowMs: now,
      squadCount: 2,
      garrisonDelegated: true,
      recruitDelegated: true,
    });
    expect(res.ok).toBe(true);
    expect(res.autoMarchLeadMinutes).toBe(SIEGE_AUTO_MARCH_LEAD_MINUTES);
    expect(res.autoMarchAtIso).toBe(new Date(rally - 60 * 60 * 1000).toISOString());
    expect(res.activeDelegationSummary).toContain("부대 위탁");
    expect(res.activeDelegationSummary).toContain("징병 위탁");
  });

  test("부대가 없으면 예약 공성이 차단된다", () => {
    const now = Date.UTC(2027, 0, 2, 10, 0, 0);
    const res = evaluateSiegeDelegationPlan({
      rallyAtMs: now + 90 * 60 * 1000,
      nowMs: now,
      squadCount: 0,
      garrisonDelegated: false,
      recruitDelegated: false,
    });
    expect(res.ok).toBe(false);
  });

  test("동맹 점령 성지 6칸 이내만 봉읍 천도가 허용된다", () => {
    const now = Date.UTC(2027, 0, 2, 10, 0, 0);
    const okRes = evaluateAllianceCityRelocation({
      cityQ: 50,
      cityR: 50,
      targetQ: 50 + ALLIANCE_CITY_RELOCATION_RADIUS,
      targetR: 48,
      cityOwnerAllianceId: "ally-1",
      playerAllianceId: "ally-1",
      nowMs: now,
    });
    expect(okRes.ok).toBe(true);
    expect(okRes.chebyshevDistance).toBe(6);

    const tooFar = evaluateAllianceCityRelocation({
      cityQ: 50,
      cityR: 50,
      targetQ: 57,
      targetR: 50,
      cityOwnerAllianceId: "ally-1",
      playerAllianceId: "ally-1",
      nowMs: now,
    });
    expect(tooFar.ok).toBe(false);

    const wrongAlliance = evaluateAllianceCityRelocation({
      cityQ: 50,
      cityR: 50,
      targetQ: 52,
      targetR: 50,
      cityOwnerAllianceId: "ally-2",
      playerAllianceId: "ally-1",
      nowMs: now,
    });
    expect(wrongAlliance.ok).toBe(false);
  });

  test("녹와 기부는 봉읍 해금 후 일 5회 한도 내에서 동전 500 소모 및 전공 +120을 지급한다", () => {
    const locked = evaluateGreenTileDonation({
      fiefUnlocked: false,
      dailyUsed: 0,
      goldBalance: 5000,
    });
    expect(locked.ok).toBe(false);

    const ok = evaluateGreenTileDonation({
      fiefUnlocked: true,
      dailyUsed: 2,
      goldBalance: 1000,
    });
    expect(ok.ok).toBe(true);
    expect(ok.goldCost).toBe(GREEN_TILE_GOLD_COST);
    expect(ok.meritReward).toBe(GREEN_TILE_MERIT_REWARD);
    expect(ok.remainingToday).toBe(GREEN_TILE_DAILY_MAX - 3);

    const maxed = evaluateGreenTileDonation({
      fiefUnlocked: true,
      dailyUsed: GREEN_TILE_DAILY_MAX,
      goldBalance: 5000,
    });
    expect(maxed.ok).toBe(false);
  });

  test("외성 토지 개발 상한은 기본 15칸, 병참 직업 23칸이다", () => {
    const base = evaluateOuterLandDevQuota({
      currentDevelopedCount: 14,
      isLogisticsProfession: false,
    });
    expect(base.cap).toBe(OUTER_LAND_DEV_BASE_CAP);
    expect(base.remaining).toBe(1);

    const logistics = evaluateOuterLandDevQuota({
      currentDevelopedCount: 15,
      isLogisticsProfession: true,
    });
    expect(logistics.cap).toBe(23);
    expect(logistics.canDevelopMore).toBe(true);
  });
});
