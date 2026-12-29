import { planServerSmartRefill } from "../services/smart-refill-plan";

describe("planServerSmartRefill (토지 점령 부대 선택 도크 예비군 충원 / 빠른 보충)", () => {
  it("보유 예비병이 충분하면 자원 소모 없이 예비군 충원으로 만충한다", () => {
    const plan = planServerSmartRefill({
      squadTroops: 1200,
      squadMaxTroops: 3000,
      reserveTroops: 2500,
      woundedTroops: 300,
      resources: { food: 1000, wood: 1000, iron: 1000 },
    });

    expect(plan.need).toBe(1800);
    expect(plan.fromReserve).toBe(1800);
    expect(plan.healWounded).toBe(0);
    expect(plan.recruitAmount).toBe(0);
    expect(plan.totalAdded).toBe(1800);
    expect(plan.finalTroops).toBe(3000);
    expect(plan.willBeFull).toBe(true);
    expect(plan.modeLabel).toBe("예비군 충원");
    expect(plan.foodCost).toBe(0);
  });

  it("예비병이 부족하면 예비병 → 부상병 치료 → 즉시 징병 순으로 만충한다", () => {
    const plan = planServerSmartRefill({
      squadTroops: 500,
      squadMaxTroops: 1500,
      reserveTroops: 300,
      woundedTroops: 200,
      resources: { food: 2000, wood: 1000, iron: 1000 },
    });

    expect(plan.fromReserve).toBe(300);
    expect(plan.healWounded).toBe(200);
    expect(plan.recruitAmount).toBe(500);
    expect(plan.totalAdded).toBe(1000);
    expect(plan.finalTroops).toBe(1500);
    expect(plan.willBeFull).toBe(true);
    expect(plan.foodCost).toBe(200 + 500 * 2);
    expect(plan.woodCost).toBe(500);
    expect(plan.ironCost).toBe(500);
    expect(plan.modeLabel).toBe("빠른 보충");
  });

  it("자원이 일부 부족해도 가능한 최대치까지 부분 충원하고 부족 자원을 안내한다", () => {
    const plan = planServerSmartRefill({
      squadTroops: 400,
      squadMaxTroops: 1500,
      reserveTroops: 150,
      woundedTroops: 50,
      resources: { food: 250, wood: 80, iron: 500 },
    });

    // reserve 150 + heal 50 (food 250 -> 200) + recruit min(900, 100, 80, 500) = 80
    expect(plan.fromReserve).toBe(150);
    expect(plan.healWounded).toBe(50);
    expect(plan.recruitAmount).toBe(80);
    expect(plan.totalAdded).toBe(280);
    expect(plan.finalTroops).toBe(680);
    expect(plan.willBeFull).toBe(false);
    expect(plan.unfilledNeed).toBe(820);
    expect(plan.shortageResources).toContain("목재");
    expect(plan.canRefillAny).toBe(true);
  });

  it("예비병·부상병·자원이 모두 바닥이면 0명 충원 및 자원 부족 상태를 반환한다", () => {
    const plan = planServerSmartRefill({
      squadTroops: 0,
      squadMaxTroops: 1200,
      reserveTroops: 0,
      woundedTroops: 0,
      resources: { food: 1, wood: 0, iron: 0 },
    });

    expect(plan.totalAdded).toBe(0);
    expect(plan.canRefillAny).toBe(false);
    expect(plan.modeLabel).toBe("자원 부족");
    expect(plan.shortageResources).toEqual(["식량", "목재", "철광"]);
  });

  it("이미 만충 상태면 추가 보충을 요구하지 않는다", () => {
    const plan = planServerSmartRefill({
      squadTroops: 2000,
      squadMaxTroops: 2000,
      reserveTroops: 500,
      woundedTroops: 100,
      resources: { food: 5000, wood: 5000, iron: 5000 },
    });

    expect(plan.isAlreadyFull).toBe(true);
    expect(plan.canRefillAny).toBe(false);
    expect(plan.totalAdded).toBe(0);
  });
});
