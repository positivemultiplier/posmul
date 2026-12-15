import { describe, expect, it } from "@jest/globals";
import {
  applyEarlyLoopLossCaps,
  calculateBarracksRecoverySeconds,
  calculateLoopMarchDurationSeconds,
  calculateLoopStaminaCost,
  computeEffectiveReadyDelaySeconds,
  findFirstLoopTargetTile,
  PLAYER_LOOP_NUMBERS,
  STARTER_GENERAL_CHOICES,
} from "../services/player-loop-config";
import {
  calculateRoadConstructionRate,
  evaluateSiegeConvoyMovement,
  evaluateSiegeWallHit,
} from "../services/siege-convoy-and-limit.service";

describe("플레이어 루프 수치(5~10) & 공성 루프(16~18) 정합성", () => {
  it("행군 속도(일반 8초 · 도로 5초 · 패배 귀환 6초)와 체력(100 기준, 타일 2 · 전투 15 · 막사 분당 10)이 정확하다", () => {
    expect(calculateLoopMarchDurationSeconds({ distanceTiles: 6, onRoad: false })).toBe(48);
    expect(calculateLoopMarchDurationSeconds({ distanceTiles: 6, onRoad: true })).toBe(30);
    expect(calculateLoopMarchDurationSeconds({ distanceTiles: 6, isDefeatReturn: true })).toBe(36);

    expect(PLAYER_LOOP_NUMBERS.MAX_STAMINA).toBe(100);
    expect(calculateLoopStaminaCost({ distanceTiles: 6, includeBattle: true })).toBe(27);
    // 체력 70 -> 100 회복(30 부족) / 분당 10 = 180초
    expect(calculateBarracksRecoverySeconds({ currentStamina: 70 })).toBe(180);
  });

  it("전투 손실(승리 5~20%, 패배 25~40% 상한, 초반 전멸 없음) 및 징병·회복 비이중 대기(긴 쪽만 적용)를 보장한다", () => {
    const winLow = applyEarlyLoopLossCaps({ outcome: "VICTORY", initialTroops: 1000, rawLossRatio: 0.01 });
    const winHigh = applyEarlyLoopLossCaps({ outcome: "VICTORY", initialTroops: 1000, rawLossRatio: 0.35 });
    expect(winLow.lossRatio).toBe(0.05);
    expect(winHigh.lossRatio).toBe(0.2);

    const loseExtreme = applyEarlyLoopLossCaps({
      outcome: "DEFEAT",
      initialTroops: 1000,
      rawLossRatio: 0.99,
      isEarlySession: true,
    });
    expect(loseExtreme.lossRatio).toBe(0.4);
    expect(loseExtreme.remainingTroops).toBe(600); // 초반 전멸 없음!

    const delay = computeEffectiveReadyDelaySeconds({
      recruitWaitSeconds: 45,
      staminaRecoveryWaitSeconds: 120,
    });
    expect(delay.effectiveWaitSeconds).toBe(120);
    expect(delay.savedOverlapSeconds).toBe(45);
    expect(delay.bottleneck).toBe("RECOVERY");
  });

  it("전력 기준(주력 1,000 · 첫 수비 600 · 순찰 700~900 · 라이벌 1,100~1,300), 3택 1 지급, 첫 목표 약 6타일을 만족한다", () => {
    expect(STARTER_GENERAL_CHOICES).toHaveLength(3);
    for (const s of STARTER_GENERAL_CHOICES) {
      expect(s.startingPower).toBe(1000);
      expect(s.startingStamina).toBe(100);
    }
    expect(PLAYER_LOOP_NUMBERS.FIRST_DEFENSE_POWER).toBe(600);
    expect(PLAYER_LOOP_NUMBERS.PATROL_POWER_MIN).toBe(700);
    expect(PLAYER_LOOP_NUMBERS.PATROL_POWER_MAX).toBe(900);
    expect(PLAYER_LOOP_NUMBERS.RIVAL_POWER_MIN).toBe(1100);
    expect(PLAYER_LOOP_NUMBERS.RIVAL_POWER_MAX).toBe(1300);

    const mockTiles = [
      { q: 16, r: 16, terrain: "FARM" as const, resourceLevel: 2, cityId: null, ownerPlayerId: null },
      { q: 21, r: 16, terrain: "FOREST" as const, resourceLevel: 3, cityId: null, ownerPlayerId: null }, // dist 6!
      { q: 24, r: 16, terrain: "IRON" as const, resourceLevel: 4, cityId: null, ownerPlayerId: null },
    ];
    const target = findFirstLoopTargetTile({ tiles: mockTiles, homeQ: 15, homeR: 16 });
    expect(target).not.toBeNull();
    expect(target?.distance).toBe(6);
    expect(target?.defenderPower).toBe(600);
  });

  it("공성 루프: 공병 비례 도로 가속 · 충차 도로 전용 및 무호위 속도 저하 · 원거리 최종 1틱 마무리 불가", () => {
    const r2 = calculateRoadConstructionRate({ assignedEngineerSquads: 2 });
    const r8 = calculateRoadConstructionRate({ assignedEngineerSquads: 8 });
    expect(r8.pointsPerTick).toBeGreaterThan(r2.pointsPerTick * 4);

    const withEscort = evaluateSiegeConvoyMovement({
      engineType: "SIEGE_RAM",
      convoySquadCount: 10,
      escortSquadCount: 4,
      targetTile: { terrain: "PLAIN", isRoad: true, ownerPlayerId: "p1" },
    });
    const withoutEscort = evaluateSiegeConvoyMovement({
      engineType: "SIEGE_RAM",
      convoySquadCount: 10,
      escortSquadCount: 0,
      targetTile: { terrain: "PLAIN", isRoad: true, ownerPlayerId: "p1" },
    });
    expect(withEscort.canMove).toBe(true);
    expect(withoutEscort.canMove).toBe(true);
    expect(withoutEscort.speedMultiplier).toBeLessThan(withEscort.speedMultiplier);

    const offRoad = evaluateSiegeConvoyMovement({
      engineType: "SIEGE_RAM",
      convoySquadCount: 10,
      escortSquadCount: 4,
      targetTile: { terrain: "PLAIN", isRoad: false, ownerPlayerId: "p1" },
    });
    expect(offRoad.canMove).toBe(false);

    // 성벽 최종 임계 1틱: 원거리 사격만으로 마무리 불가!
    const rangedFinal = evaluateSiegeWallHit({
      currentDurability: 1000,
      maxDurability: 20_000,
      sourceKind: "RANGED_SQUAD",
      rawDamage: 2000,
      attackerName: "황충",
      aliveGarrisonSquads: 0,
    });
    expect(rangedFinal.capturedByFinalTick).toBe(false);
    expect(rangedFinal.durabilityAfter).toBe(1000);
    expect(rangedFinal.hitLimitWall).toBe(true);
  });
});
