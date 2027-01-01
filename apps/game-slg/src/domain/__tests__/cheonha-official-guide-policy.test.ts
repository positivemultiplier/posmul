import {
  buildServerChronicleEvents,
  computeAccumulatedDailyCharges,
  evaluateBeiguyizhanPolicy,
  evaluateGeneralLevelSwap,
  evaluateNegativeStaminaLock,
  evaluateOfficialTileStaminaCost,
  evaluateSeasonSettlementScore,
  evaluateStaminaRecoveryItem,
  evaluateTacticResetRefund,
  evaluateTileReadinessGuide,
  getOfficialMaxStamina,
  getRecommendedPioneerLevel,
  matchOfficialRecommendedDecks,
  MAX_ACCUMULATED_BANDIT_CHARGES,
  MAX_ACCUMULATED_TUNTIAN_CHARGES,
  OFFICIAL_S1_RECOMMENDED_DECKS,
} from "../services/cheonha-official-guide-policy";
import { MAX_ACCUMULATED_INNER_LAND_TUNTIAN } from "../services/castle-inner-land-policy";
import type { AllianceEntity, PlayerGeneralEntity } from "../entities/game-models";

function makePg(id: string, name: string, level = 20): PlayerGeneralEntity {
  return {
    id,
    playerId: "p1",
    generalId: `g-${id}`,
    level,
    exp: 0,
    stamina: 100,
    equippedTactic1: null,
    equippedTactic2: null,
    general: {
      id: `g-${id}`,
      code: id.toUpperCase(),
      name,
      faction: "SHU",
      rarity: 5,
      baseForce: 90,
      baseIntel: 85,
      baseCommand: 88,
      baseSpeed: 82,
      skillName: "고유전법",
      skillDesc: "",
      portraitUrl: "",
    },
  } as unknown as PlayerGeneralEntity;
}

describe("cheonha-official-guide-policy", () => {
  it("토지별 공식 개척 권장 레벨과 [적군이 너무 강합니다! → 향상 방법] 진단을 반환한다", () => {
    expect(getRecommendedPioneerLevel(5)).toBe(15);
    expect(getRecommendedPioneerLevel(6)).toBe(20);
    expect(getRecommendedPioneerLevel(7)).toBe(25);
    expect(getRecommendedPioneerLevel(8)).toBe(30);

    const weak = evaluateTileReadinessGuide({
      targetTileLevel: 6,
      squadAvgLevel: 14,
      squadTroops: 3000,
      defenderTroops: 6000,
    });
    expect(weak.isTooStrong).toBe(true);
    expect(weak.warningTitle).toBe("적군이 너무 강합니다!");
    expect(weak.improvementActions.length).toBeGreaterThanOrEqual(3);

    const ready = evaluateTileReadinessGuide({
      targetTileLevel: 5,
      squadAvgLevel: 17,
      squadTroops: 4500,
      defenderTroops: 4000,
    });
    expect(ready.isTooStrong).toBe(false);
    expect(ready.warningTitle).toBeNull();
  });

  it("체력 상한(200/진군 240), 저레벨 길뚫기 20/10/0 차등 소모, 마이너스 체력, 닭구이/오미자를 검증한다", () => {
    expect(getOfficialMaxStamina("LOGISTICS")).toBe(200);
    expect(getOfficialMaxStamina("VANGUARD")).toBe(240);

    expect(
      evaluateOfficialTileStaminaCost({ minGeneralLevel: 20, targetTileLevel: 3 })
    ).toMatchObject({ staminaCost: 0, isFreeRoadPave: true });
    expect(
      evaluateOfficialTileStaminaCost({ minGeneralLevel: 20, targetTileLevel: 5 })
    ).toMatchObject({ staminaCost: 10, isFreeRoadPave: false });
    expect(
      evaluateOfficialTileStaminaCost({ minGeneralLevel: 16, targetTileLevel: 5 })
    ).toMatchObject({ staminaCost: 20, isFreeRoadPave: false });
    expect(
      evaluateOfficialTileStaminaCost({ minGeneralLevel: 40, targetTileLevel: 1, isPvp: true })
    ).toMatchObject({ staminaCost: 20 });

    expect(evaluateNegativeStaminaLock(-5).isLocked).toBe(true);
    expect(evaluateNegativeStaminaLock(0).isLocked).toBe(false);

    expect(
      evaluateStaminaRecoveryItem({
        itemKind: "ROAST_CHICKEN",
        squadGeneralLevels: [25, 28, 29],
      })
    ).toMatchObject({ ok: true, restoreAmount: 60 });
    expect(
      evaluateStaminaRecoveryItem({
        itemKind: "ROAST_CHICKEN",
        squadGeneralLevels: [25, 30, 29],
      })
    ).toMatchObject({ ok: false, restoreAmount: 0 });
    expect(
      evaluateStaminaRecoveryItem({
        itemKind: "OMIZA_FINE",
        squadGeneralLevels: [40, 40, 40],
        dailyOmizaUsed: 2,
      })
    ).toMatchObject({ ok: true, restoreAmount: 60 });
    expect(
      evaluateStaminaRecoveryItem({
        itemKind: "OMIZA_NORMAL",
        squadGeneralLevels: [40],
        dailyOmizaUsed: 3,
      })
    ).toMatchObject({ ok: false, restoreAmount: 0 });
  });

  it("전법 100% 반환, 무장 레벨 치환(낮은 체력 승계), 배구일전, 누적 횟수, 시즌 결산 80:20을 검증한다", () => {
    expect(evaluateTacticResetRefund(12500)).toMatchObject({
      refundCoins: 12500,
      refundRate: 1,
    });

    const swap = evaluateGeneralLevelSwap({
      generalA: { level: 25, exp: 4200, stamina: 120 },
      generalB: { level: 1, exp: 0, stamina: 65 },
      isNewbiePeriod: true,
    });
    expect(swap.goldCost).toBe(0);
    expect(swap.nextA).toEqual({ level: 1, exp: 0, stamina: 65 });
    expect(swap.nextB).toEqual({ level: 25, exp: 4200, stamina: 65 });

    const underdog = evaluateBeiguyizhanPolicy({
      allianceHegemonyScore: 110,
      isInStartingProvince: true,
      lostTroops: 2000,
    });
    expect(underdog.isActive).toBe(true);
    expect(underdog.foodRefundRate).toBe(0.5);
    expect(underdog.refundedFood).toBe(10000);
    expect(underdog.recruitSpeedMultiplier).toBe(2.0);

    expect(MAX_ACCUMULATED_INNER_LAND_TUNTIAN).toBe(20);
    expect(
      computeAccumulatedDailyCharges({
        currentUnused: 14,
        dailyGrant: 5,
        daysElapsed: 3,
        maxCap: MAX_ACCUMULATED_TUNTIAN_CHARGES,
      })
    ).toBe(20);
    expect(
      computeAccumulatedDailyCharges({
        currentUnused: 4,
        dailyGrant: 2,
        daysElapsed: 3,
        maxCap: MAX_ACCUMULATED_BANDIT_CHARGES,
      })
    ).toBe(6);

    expect(
      evaluateSeasonSettlementScore({ personalRawScore: 1000, allianceRawScore: 500, leftAlliance: false })
    ).toEqual({ personalWeighted: 800, allianceWeighted: 100, totalScore: 900 });
    expect(
      evaluateSeasonSettlementScore({ personalRawScore: 1000, allianceRawScore: 500, leftAlliance: true })
    ).toEqual({ personalWeighted: 800, allianceWeighted: 0, totalScore: 800 });
  });

  it("공식 S1 인기 7대 조합 보유 무장 매칭 및 서버 사건 회고 빌더가 정상 동작한다", () => {
    expect(OFFICIAL_S1_RECOMMENDED_DECKS).toHaveLength(7);
    const matched = matchOfficialRecommendedDecks([
      makePg("pg1", "조운", 25),
      makePg("pg2", "제갈량", 24),
      makePg("pg3", "황월영", 23),
      makePg("pg4", "유비", 20),
    ]);
    expect(matched[0]?.deck.id).toBe("s1-zhaoyun-zhuge-yueying");
    expect(matched[0]?.ownedCount).toBe(3);

    const chronicle = buildServerChronicleEvents({
      cities: [],
      alliances: [
        {
          id: "a1",
          name: "의병연맹",
          memberCount: 9,
        } as unknown as AllianceEntity,
      ],
      activeMarches: [],
    });
    expect(chronicle.some((e) => e.kind === "UNDERDOG_BUFF")).toBe(true);
  });
});
