import { evaluateAutoRoadStaminaPlan } from "../services/auto-road-stamina-policy";

describe("auto-road-stamina-policy (자동 길작 다단계 체력 완주 진단)", () => {
  test("체력이 충분하면 완주 가능과 0 부족량을 반환한다", () => {
    const plan = evaluateAutoRoadStaminaPlan({
      roadStepCount: 3,
      currentStamina: 100,
    });

    expect(plan.totalChainSteps).toBe(4);
    expect(plan.totalStaminaNeeded).toBe(80);
    expect(plan.completableSteps).toBe(4);
    expect(plan.canCompleteFullChain).toBe(true);
    expect(plan.staminaDeficit).toBe(0);
    expect(plan.summaryText).toContain("완주 가능");
  });

  test("체력이 부족하면 중도 중단 예상 단계와 부족량을 정확히 경고한다", () => {
    const plan = evaluateAutoRoadStaminaPlan({
      roadStepCount: 3,
      currentStamina: 45,
    });

    expect(plan.totalChainSteps).toBe(4);
    expect(plan.totalStaminaNeeded).toBe(80);
    expect(plan.completableSteps).toBe(2);
    expect(plan.canCompleteFullChain).toBe(false);
    expect(plan.staminaDeficit).toBe(35);
    expect(plan.summaryText).toContain("2/4단계 후 중단 예상");
  });

  test("체력이 0이면 0단계 완료 가능으로 안전하게 처리한다", () => {
    const plan = evaluateAutoRoadStaminaPlan({
      roadStepCount: 2,
      currentStamina: 0,
    });

    expect(plan.completableSteps).toBe(0);
    expect(plan.canCompleteFullChain).toBe(false);
    expect(plan.staminaDeficit).toBe(60);
  });
});
