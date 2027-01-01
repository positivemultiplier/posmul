import {
  BANDIT_DAILY_RECHARGE,
  BANDIT_MAX_ACCUMULATED_CHARGES,
  BANDIT_STAMINA_COST,
  computeBanditAvailableCharges,
  evaluateBanditSubjugation,
} from "../services/cheonha-bandit-and-profession-policy";

describe("MOD-10 cheonha-bandit-and-profession-policy", () => {
  test("최초 도적 토벌 횟수는 최대 6회로 시작하며, 경과 일수마다 +2회 충전(최대 6회 상한)된다", () => {
    expect(
      computeBanditAvailableCharges({
        storedCharges: null,
        lastRechargeDayKey: null,
        todayKey: "2027-01-02",
      })
    ).toBe(BANDIT_MAX_ACCUMULATED_CHARGES);

    expect(
      computeBanditAvailableCharges({
        storedCharges: 1,
        lastRechargeDayKey: "2027-01-01",
        todayKey: "2027-01-02",
      })
    ).toBe(1 + BANDIT_DAILY_RECHARGE);

    expect(
      computeBanditAvailableCharges({
        storedCharges: 3,
        lastRechargeDayKey: "2027-01-01",
        todayKey: "2027-01-05",
      })
    ).toBe(BANDIT_MAX_ACCUMULATED_CHARGES);
  });

  test("횟수 부족 또는 체력 15 미만이면 도적 토벌이 차단된다", () => {
    expect(
      evaluateBanditSubjugation({
        tier: 2,
        availableCharges: 0,
        squadMinStamina: 100,
        squadTroops: 3000,
      }).ok
    ).toBe(false);

    expect(
      evaluateBanditSubjugation({
        tier: 2,
        availableCharges: 3,
        squadMinStamina: BANDIT_STAMINA_COST - 1,
        squadTroops: 3000,
      }).ok
    ).toBe(false);
  });

  test("조건 충족 시 Lv.1~5 도적 토벌 보상이 정상 산출된다", () => {
    const res = evaluateBanditSubjugation({
      tier: 5,
      availableCharges: 4,
      squadMinStamina: 80,
      squadTroops: 8000,
    });
    expect(res.ok).toBe(true);
    expect(res.spec.goldReward).toBe(2500);
    expect(res.spec.generalExpReward).toBe(13000);
  });
});
