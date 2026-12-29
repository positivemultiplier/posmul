import {
  distributeTotalTroopsByCaps,
  evaluateSquadMemberTroopChange,
  isNewbiePeriodActive,
  planCrossSquadGeneralSwap,
  planQuickDistributeTroops,
  resolveSquadMemberTroops,
} from "../services/squad-member-troops-policy";
import type { SquadEntity } from "../entities/game-models";

describe("MOD-02 squad-member-troops-policy (개별 병력 · B안 퇴진 · 5x3 스왑)", () => {
  it("기존 총병력을 각 장수 상한 비율에 맞게 정확히 합계 불변식으로 분배한다", () => {
    const res = distributeTotalTroopsByCaps(15000, {
      commander: 10000,
      vice1: 5500,
      vice2: 5500,
    });
    expect(res.commander + res.vice1 + res.vice2).toBe(15000);
    expect(res.commander).toBeGreaterThan(res.vice1);
    expect(res.commander).toBeLessThanOrEqual(10000);
    expect(res.vice1).toBeLessThanOrEqual(5500);
  });

  it("명시적 개별 병력이 저장된 부대는 그대로 복원한다", () => {
    const res = resolveSquadMemberTroops({
      squad: {
        commanderPgId: "g1",
        vice1PgId: "g2",
        vice2PgId: "g3",
        troopsCount: 18500,
        commanderTroops: 10000,
        vice1Troops: 5500,
        vice2Troops: 3000,
      },
      caps: { commander: 10000, vice1: 5500, vice2: 5500 },
    });
    expect(res).toEqual({ commander: 10000, vice1: 5500, vice2: 3000 });
  });

  it("빠른 분배는 보유 예비병 한도 내에서 3명 부족 병력을 균등/최대 배분한다", () => {
    const plan = planQuickDistributeTroops({
      currentTroops: { commander: 6000, vice1: 2000, vice2: 2000 },
      caps: { commander: 10000, vice1: 10000, vice2: 10000 },
      availableReserve: 10000,
    });
    expect(plan.addedTotal).toBe(10000);
    expect(plan.remainingReserve).toBe(0);
    expect(plan.nextTroops.commander + plan.nextTroops.vice1 + plan.nextTroops.vice2).toBe(20000);
  });

  it("초보자 기간 중 퇴진 시 예비병 100%가 무료 반환된다", () => {
    const res = evaluateSquadMemberTroopChange({
      prevSlots: ["g1", "g2", "g3"],
      nextSlots: ["g1", null, "g3"],
      prevTroops: { commander: 10000, vice1: 8000, vice2: 5000 },
      desiredTroops: { commander: 10000, vice1: 0, vice2: 5000 },
      nextCaps: { commander: 10000, vice1: 0, vice2: 10000 },
      currentReserve: 1000,
      maxReserve: 20000,
      isNewbiePeriod: true,
    });
    expect(res.ok).toBe(true);
    expect(res.retiredTroopsLost).toBe(0);
    expect(res.foodRefund).toBe(0);
    expect(res.newReserve).toBe(9000);
  });

  it("초보자 기간 이후 퇴진(B안) 시 예비병은 반환되지 않고 징병 군량의 80%가 반환된다", () => {
    const res = evaluateSquadMemberTroopChange({
      prevSlots: ["g1", "g2", "g3"],
      nextSlots: ["g1", null, "g3"],
      prevTroops: { commander: 10000, vice1: 5000, vice2: 5000 },
      desiredTroops: { commander: 10000, vice1: 0, vice2: 5000 },
      nextCaps: { commander: 10000, vice1: 0, vice2: 10000 },
      currentReserve: 1000,
      maxReserve: 20000,
      isNewbiePeriod: false,
    });
    expect(res.ok).toBe(true);
    expect(res.retiredTroopsLost).toBe(5000);
    expect(res.foodRefund).toBe(8000); // 5000 * 2 * 0.8 = 8,000 식량
    expect(res.newReserve).toBe(1000); // 예비병 반환 없음
  });

  it("같은 부대 내 주장↔부장 스왑은 퇴진으로 오판하지 않고 병력 손실 0으로 처리한다", () => {
    const res = evaluateSquadMemberTroopChange({
      prevSlots: ["g1", "g2", null],
      nextSlots: ["g2", "g1", null],
      prevTroops: { commander: 9000, vice1: 4000, vice2: 0 },
      desiredTroops: { commander: 4000, vice1: 9000, vice2: 0 },
      nextCaps: { commander: 10000, vice1: 10000, vice2: 0 },
      currentReserve: 500,
      maxReserve: 20000,
      isNewbiePeriod: false,
    });
    expect(res.ok).toBe(true);
    expect(res.retiredTroopsLost).toBe(0);
    expect(res.foodRefund).toBe(0);
    expect(res.newReserve).toBe(500);
  });

  it("5×3 스왑 보드는 행군 중 부대를 차단하고 대기 부대 간 교환 계획을 생성한다", () => {
    const baseSq = (id: string, status: SquadEntity["status"], cmd: string): SquadEntity => ({
      id,
      playerId: "p1",
      slotIndex: 0,
      name: id,
      troopType: "SPEAR",
      formation: "CRANE_WING",
      commanderPgId: cmd,
      vice1PgId: null,
      vice2PgId: null,
      troopsCount: 5000,
      commanderTroops: 5000,
      vice1Troops: 0,
      vice2Troops: 0,
      maxTroops: 10000,
      status,
      currentQ: 10,
      currentR: 10,
    });
    const generalsById = new Map([
      ["g1", { id: "g1", level: 50 }],
      ["g2", { id: "g2", level: 50 }],
    ]);

    const blocked = planCrossSquadGeneralSwap({
      squads: [baseSq("s1", "MARCHING", "g1"), baseSq("s2", "IDLE", "g2")],
      generalsById,
      barracksLevel: 20,
      from: { squadId: "s1", slotIndex: 0 },
      to: { squadId: "s2", slotIndex: 0 },
    });
    expect(blocked.ok).toBe(false);

    const allowed = planCrossSquadGeneralSwap({
      squads: [baseSq("s1", "IDLE", "g1"), baseSq("s2", "IDLE", "g2")],
      generalsById,
      barracksLevel: 20,
      from: { squadId: "s1", slotIndex: 0 },
      to: { squadId: "s2", slotIndex: 0 },
    });
    expect(allowed.ok).toBe(true);
    expect(allowed.mutations).toHaveLength(2);
    expect(allowed.mutations[0]?.commanderPgId).toBe("g2");
    expect(allowed.mutations[1]?.commanderPgId).toBe("g1");
    expect(isNewbiePeriodActive("2099-01-01T00:00:00Z", Date.parse("2026-12-30T00:00:00Z"))).toBe(true);
  });
});
