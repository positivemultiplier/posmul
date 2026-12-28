import {
  calculateLoopStaminaCost,
  PLAYER_LOOP_NUMBERS,
  predictMarchRoutePlans,
} from "@/domain/services/player-loop-config";
import { calculateQueueStepStaminaCost } from "@/domain/services/command-queue-policy";

describe("원거리 상대 주성 공격 체력 상한 (100/100 체력 부족 버그 회귀 방지)", () => {
  it("근거리(1~10칸)는 기존 공식(타일당 2 + 전투 15)을 그대로 유지한다", () => {
    expect(calculateLoopStaminaCost({ distanceTiles: 1, includeBattle: true })).toBe(17);
    expect(calculateLoopStaminaCost({ distanceTiles: 6, includeBattle: true })).toBe(27);
    expect(calculateLoopStaminaCost({ distanceTiles: 8, includeBattle: true })).toBe(31);
    expect(calculateLoopStaminaCost({ distanceTiles: 10, includeBattle: true })).toBe(35);
  });

  it("45~120칸 원거리 상대 주성 공격 시에도 필요 체력이 35를 초과하지 않아 100/100 장수가 항상 출진 가능하다", () => {
    for (const dist of [15, 43, 60, 95, 120]) {
      const cost = calculateLoopStaminaCost({ distanceTiles: dist, includeBattle: true });
      expect(cost).toBe(PLAYER_LOOP_NUMBERS.MAX_MARCH_STAMINA_COST);
      expect(cost).toBeLessThanOrEqual(35);
      expect(cost).toBeLessThan(PLAYER_LOOP_NUMBERS.MAX_STAMINA);

      const queueCost = calculateQueueStepStaminaCost(dist, "OCCUPY");
      expect(queueCost).toBe(cost);
    }
  });

  it("predictMarchRoutePlans의 직행·도로 우회 경로 모두 원거리에서 체력 상한 35를 넘지 않는다", () => {
    const plans = predictMarchRoutePlans({
      distanceTiles: 75,
      attackerTroops: 3000,
      effectiveAttackPower: 4500,
      defenderPower: 3000,
      onRoad: false,
    });
    expect(plans.direct.staminaCost).toBe(35);
    expect(plans.detour.staminaCost).toBe(35);
    expect(plans.direct.staminaCost).toBeLessThan(PLAYER_LOOP_NUMBERS.MAX_STAMINA);
    expect(plans.detour.staminaCost).toBeLessThan(PLAYER_LOOP_NUMBERS.MAX_STAMINA);
  });

  it("비전투 이동(includeBattle: false)은 원거리에서도 상한 20을 넘지 않는다", () => {
    expect(calculateLoopStaminaCost({ distanceTiles: 5, includeBattle: false })).toBe(10);
    expect(calculateLoopStaminaCost({ distanceTiles: 80, includeBattle: false })).toBe(
      PLAYER_LOOP_NUMBERS.MAX_MOVE_STAMINA_COST
    );
  });
});
