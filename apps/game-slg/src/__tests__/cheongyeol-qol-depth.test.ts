import {
  buildAutoPaveRouteSummary,
  planAutoReplenishAllSquads,
  swapGeneralLevelsZeroLoss,
} from "@/domain/services/cheongyeol-qol-depth";

describe("cheongyeol-qol-depth (천하결전 3대 감부 편의성·깊이)", () => {
  it("원클릭 일괄 보충이 IDLE 부대의 부족 병력을 예비병에서 정확히 충원한다", () => {
    const plan = planAutoReplenishAllSquads(
      [
        { id: "sq-1", name: "제1군", status: "IDLE", troopsCount: 1200, maxTroops: 2000 },
        { id: "sq-2", name: "제2군", status: "MARCHING", troopsCount: 800, maxTroops: 2000 },
        { id: "sq-3", name: "제3군", status: "IDLE", troopsCount: 1500, maxTroops: 2000 },
      ],
      1000
    );
    expect(plan.totalAdded).toBe(1000);
    expect(plan.remainingReserve).toBe(0);
    expect(plan.filledSquadCount).toBe(2);
    expect(plan.updatedSquads[0]?.troopsCount).toBe(2000);
    expect(plan.updatedSquads[1]?.troopsCount).toBe(800); // MARCHING untouched
    expect(plan.updatedSquads[2]?.troopsCount).toBe(1700);
  });

  it("무장 레벨 무손실 치환이 두 무장의 레벨과 경험치를 손실 없이 교환한다", () => {
    const res = swapGeneralLevelsZeroLoss(
      [
        { id: "pg-1", level: 28, exp: 4200, stamina: 140, general: { name: "관우" } },
        { id: "pg-2", level: 1, exp: 0, stamina: 200, general: { name: "손상향" } },
      ],
      "pg-1",
      "pg-2"
    );
    expect(res.ok).toBe(true);
    expect(res.nextGenerals[0]?.level).toBe(1);
    expect(res.nextGenerals[0]?.exp).toBe(0);
    expect(res.nextGenerals[1]?.level).toBe(28);
    expect(res.nextGenerals[1]?.exp).toBe(4200);
  });

  it("자동 길뚫기 분석이 압도(체력 0) 무료 구간과 예상 소요 시간을 계산한다", () => {
    const route = buildAutoPaveRouteSummary({
      fromQ: 16,
      fromR: 102,
      targetQ: 19,
      targetR: 101,
      squadPower: 2400,
      targetDefenderPower: 1800,
      intermediateDefenderPower: 450,
    });
    expect(route.distanceSteps).toBe(4);
    expect(route.freeStaminaSteps).toBe(3); // 3 intermediate tiles overwhelmed -> 0 stamina
    expect(route.totalStaminaCost).toBe(20); // only final tile costs 20
  });
});
