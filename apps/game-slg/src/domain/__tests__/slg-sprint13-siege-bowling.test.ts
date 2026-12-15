import {
  buildBowlingStrikeScenario,
  generateSurroundingForwardCamps,
} from "../services/bowling-strike-scatter.service";
import { aggregateCitySiegeRankings } from "../services/city-siege-policy";
import {
  buildCityGarrisonRetreatSequence,
  calculateRoadConstructionRate,
  CIVILIZATION_SYNERGIES,
  clampSquadPowerToSeasonCap,
  COMMANDER_SUBSCRIPTION_SPECS,
  DEFEAT_BRAND_SKINS,
  evaluateSiegeConvoyMovement,
  evaluateSiegeWallHit,
  FORWARD_CAMP_SKINS,
  KILL_STREAK_SKINS,
  resolveRoleAndSubscriptionRankingMultiplier,
  SEASON1_FAIR_POWER_CAP,
  SEASON1_WORLDVIEW_SCOPE,
  SUBSCRIPTION_ROLE_OVERLAP_RULES,
} from "../services/siege-convoy-and-limit.service";

describe("Sprint 13: 공성 도로 · 공성병기 운송 · 1틱 공방 Limit · 수비병 NPC 귀환 · 볼링 스트라이크", () => {
  it("도로 건설은 공병 머리수에 비례해 가속되며 12부대 이상 시 연참 표적 밀집 경고를 발생시킨다", () => {
    const empty = calculateRoadConstructionRate({ assignedEngineerSquads: 0 });
    expect(empty.canProgress).toBe(false);

    const small = calculateRoadConstructionRate({ assignedEngineerSquads: 4 });
    const huge = calculateRoadConstructionRate({ assignedEngineerSquads: 14 });
    expect(huge.pointsPerTick).toBeGreaterThan(small.pointsPerTick * 3);
    expect(huge.crowdDangerLabel).toContain("×14");
  });

  it("공성병기는 완공된 도로 위 + 최소 운송 인원 이상이어야 이동하며 호위 부재 시 CRITICAL_BAIT 경고", () => {
    const noRoad = evaluateSiegeConvoyMovement({
      engineType: "SIEGE_RAM_HEAVY",
      convoySquadCount: 12,
      escortSquadCount: 4,
      targetTile: { terrain: "PLAIN", isRoad: false, ownerPlayerId: "p1" },
    });
    expect(noRoad.canMove).toBe(false);

    const tooFew = evaluateSiegeConvoyMovement({
      engineType: "SIEGE_RAM_HEAVY",
      convoySquadCount: 5,
      escortSquadCount: 2,
      targetTile: { terrain: "PLAIN", isRoad: true, ownerPlayerId: "p1" },
    });
    expect(tooFew.canMove).toBe(false);

    const noEscort = evaluateSiegeConvoyMovement({
      engineType: "SIEGE_RAM_HEAVY",
      convoySquadCount: 12,
      escortSquadCount: 0,
      targetTile: { terrain: "PLAIN", isRoad: true, ownerPlayerId: "p1" },
    });
    expect(noEscort.canMove).toBe(true);
    expect(noEscort.vulnerabilityLevel).toBe("CRITICAL_BAIT");
  });

  it("1틱 공방 Limit: 공성병기로는 최후 임계선 이하로 파괴 불가하며, 수비군 전멸 후 직접 결전으로만 막타 함락 가능", () => {
    const wallHit = evaluateSiegeWallHit({
      currentDurability: 1400,
      maxDurability: 20_000,
      sourceKind: "SIEGE_ENGINE",
      engineType: "SIEGE_RAM_HEAVY",
      rawDamage: 690,
      attackerName: "호표기",
      aliveGarrisonSquads: 2,
    });
    // limitFloor = 1000 (20000 * 0.05)
    expect(wallHit.durabilityAfter).toBe(1000);
    expect(wallHit.hitLimitWall).toBe(true);
    expect(wallHit.capturedByFinalTick).toBe(false);

    // 수비군이 살아있으면 1틱 결전 타격도 방어됨!
    const blockedFinal = evaluateSiegeWallHit({
      currentDurability: 1000,
      maxDurability: 20_000,
      sourceKind: "FINAL_TICK_ASSAULT",
      rawDamage: 1500,
      attackerName: "지안",
      aliveGarrisonSquads: 1,
    });
    expect(blockedFinal.capturedByFinalTick).toBe(false);
    expect(blockedFinal.durabilityAfter).toBe(1000);

    // 수비군 격파 완료(0부대) 후 최후 1틱 막타 함락!
    const captured = evaluateSiegeWallHit({
      currentDurability: 1000,
      maxDurability: 20_000,
      sourceKind: "FINAL_TICK_ASSAULT",
      rawDamage: 1500,
      attackerName: "지안",
      aliveGarrisonSquads: 0,
    });
    expect(captured.capturedByFinalTick).toBe(true);
    expect(captured.durabilityAfter).toBe(0);
    expect(captured.lastHitAttackerName).toBe("지안");
  });

  it("공성 시 수비병 NPC는 성문 외곽에서 교전 후 성채 중앙 본진(집)으로 패퇴 귀환한다", () => {
    const seq = buildCityGarrisonRetreatSequence({
      city: { id: "city-luoyang", name: "낙양", centerQ: 20, centerR: 20, tier: 1 },
      siegeOriginQ: 18,
      siegeOriginR: 21,
      defeatedGarrisonCount: 6,
      brandSkin: "SHOCK_BRAND",
    });
    expect(seq).toHaveLength(6);
    for (const item of seq) {
      expect(item.homeCityQ).toBe(20);
      expect(item.homeCityR).toBe(20);
      expect(item.brandSkin).toBe("SHOCK_BRAND");
      expect(item.retreatStartOffsetMs).toBeGreaterThan(item.sortieStartOffsetMs);
    }
  });

  it("볼링 스트라이크 시나리오는 사방 막사로 360도 산개 귀환 및 3/5/10연참 스노우볼링 타임라인을 생성한다", () => {
    const camps = generateSurroundingForwardCamps({ centerQ: 20, centerR: 20, count: 9 });
    expect(camps.length).toBeGreaterThanOrEqual(7);

    const scenario = buildBowlingStrikeScenario({
      battleQ: 20,
      battleR: 20,
      siteKind: "SIEGE_CONVOY",
      attackerOriginQ: 17,
      attackerOriginR: 18,
      attackerName: "방구석이포",
      attackerPortraitUrl: null,
      pinCount: 12,
      killStreakSkin: "ZEUS_LIGHTNING",
      defeatBrandSkin: "SHOCK_BRAND",
    });

    expect(scenario.steps).toHaveLength(12);
    expect(scenario.steps[2]?.streakTier).toBe("TRIPLE");
    expect(scenario.steps[4]?.streakTier).toBe("PENTA");
    expect(scenario.steps[9]?.streakTier).toBe("MUSOU_TEN");
    // 0.5초 내외 빠른 연쇄 템포 확인
    const gap = (scenario.steps[6]?.triggerOffsetMs ?? 0) - (scenario.steps[5]?.triggerOffsetMs ?? 0);
    expect(gap).toBeLessThanOrEqual(650);
    expect(scenario.steps[11]?.audioPitchMultiplier).toBeGreaterThan(
      scenario.steps[0]?.audioPitchMultiplier ?? 0
    );
  });

  it("Macro 구독 티어(사단장/연대장/소대장 + 시즌 1 공정 상한 + 역할 우대 비중첩) · 시즌 1 삼국지 통일 · 연참/막사/낙인 치장 스킨 및 막타 집계가 정합한다", () => {
    const division = COMMANDER_SUBSCRIPTION_SPECS.find((s) => s.tier === "DIVISION");
    expect(division?.requiredStars).toBe(3_000_000);
    expect(division?.rentalGeneralStars).toBe(4);
    expect(division?.season1AppliedStars).toBe(SEASON1_FAIR_POWER_CAP.maxEffectiveStars);
    expect(division?.includesEquipment).toBe(false);
    expect(division?.powerBonusPct).toBe(0);

    // B-4: 사단장 4성 대여 무장도 시즌 1 공정 상한(병력 1,000 · Lv.30 · 전법 Lv.5 · 2★) 초과 불가
    const clamped = clampSquadPowerToSeasonCap({
      rawTroops: 1500,
      rawGeneralLevel: 45,
      rawTacticLevel: 8,
      rawStars: 4,
      subscriptionTier: "DIVISION",
    });
    expect(clamped.wasCapped).toBe(true);
    expect(clamped.effectiveTroops).toBe(1000);
    expect(clamped.effectiveGeneralLevel).toBe(30);
    expect(clamped.effectiveTacticLevel).toBe(5);
    expect(clamped.effectiveStars).toBe(2);

    // B-5: 무과금 역할 우대(공병·운송 ×1.5)와 구독 중복 시 비중첩(최대 ×1.5, 구독 추가 +0%)
    const overlap = resolveRoleAndSubscriptionRankingMultiplier({
      roleId: "ENGINEER",
      subscriptionTier: "DIVISION",
    });
    expect(overlap.finalMultiplier).toBe(1.5);
    expect(overlap.subscriptionBonusMultiplier).toBe(0);
    expect(SUBSCRIPTION_ROLE_OVERLAP_RULES.length).toBeGreaterThanOrEqual(3);

    // A-1: 시즌 1은 삼국지 정통(EASTERN)만 활성, 타 문명 무장 노출 0건
    expect(SEASON1_WORLDVIEW_SCOPE).toBe("THREE_KINGDOMS_ONLY");
    expect(CIVILIZATION_SYNERGIES.EASTERN.activeInSeason1).toBe(true);
    expect(CIVILIZATION_SYNERGIES.WESTERN.activeInSeason1).toBe(false);
    expect(CIVILIZATION_SYNERGIES.MYTHIC.activeInSeason1).toBe(false);
    expect(CIVILIZATION_SYNERGIES.STEPPE_DESERT.activeInSeason1).toBe(false);
    expect(CIVILIZATION_SYNERGIES.WESTERN.signatureHeroes).toHaveLength(0);
    expect(CIVILIZATION_SYNERGIES.MYTHIC.signatureHeroes).toHaveLength(0);
    expect(CIVILIZATION_SYNERGIES.STEPPE_DESERT.signatureHeroes).toHaveLength(0);

    // C-6 & C-7: 연참 5종 · 막사 4종 · 패배 낙인 5종 (전부 삼국지 테마)
    expect(Object.keys(KILL_STREAK_SKINS)).toHaveLength(5);
    expect(Object.keys(FORWARD_CAMP_SKINS)).toHaveLength(4);
    expect(Object.keys(DEFEAT_BRAND_SKINS)).toHaveLength(5);

    const rankings = aggregateCitySiegeRankings({
      cityId: "city-1",
      playersById: new Map([
        ["p1", { nickname: "전위" }],
        ["p2", { nickname: "지안" }],
      ]),
      reports: [
        {
          id: "r1",
          attackerPlayerId: "p1",
          defenderPlayerId: null,
          targetQ: 20,
          targetR: 20,
          cityId: "city-1",
          outcome: "VICTORY",
          attackerLosses: 100,
          defenderLosses: 500,
          siegeDamage: 690,
          rounds: [],
          summary: "공성 1타",
          createdAt: "2026-12-14T10:00:00Z",
        },
        {
          id: "r2",
          attackerPlayerId: "p2",
          defenderPlayerId: null,
          targetQ: 20,
          targetR: 20,
          cityId: "city-1",
          outcome: "VICTORY",
          attackerLosses: 50,
          defenderLosses: 200,
          siegeDamage: 330,
          rounds: [],
          summary: "막타",
          createdAt: "2026-12-14T10:05:00Z",
        },
      ],
    });
    expect(rankings.siegeTop3[0]?.nickname).toBe("전위");
    expect(rankings.lastHitPlayer?.nickname).toBe("지안");
  });
});
