import type { PlayerEntity } from "../../entities/game-models";
import {
  computeRecoveredWoundedTroops,
  resolveLiveScenarioModifiers,
} from "../cheonha-live-scenario-modifiers";

function makePlayer(overrides: Partial<PlayerEntity> = {}): PlayerEntity {
  return {
    id: "p-1",
    seasonId: "s-1",
    userId: "u-1",
    nickname: "테스트군주",
    faction: "WEI",
    allianceId: "a-1",
    homeQ: 10,
    homeR: 10,
    resources: { food: 10000, wood: 10000, iron: 10000, stone: 10000 },
    storageCap: 50000,
    gold: 1000,
    copperCoins: 5000,
    meritPoints: 1200,
    reserveTroops: 3000,
    fame: 100,
    maxTiles: 30,
    policyCode: "FARM_ARMY",
    loungeRole: "VANGUARD",
    ...overrides,
  } as PlayerEntity;
}

describe("MOD-38: 실서버 시나리오 계책 · 요충지/부흥 · 연의 구휼 전투·행군 브리지", () => {
  it("MOD-34 급행군 + 질주 + MOD-35 요충지/부흥의 시작이 행군 속도에 합산된다", () => {
    const nowMs = 1_700_000_000_000;
    const player = makePlayer({
      scenarioStratagems: {
        activeAllianceStratagemId: "FORCE_MARCH",
        activeAllianceExpiresAtMs: nowMs + 60_000,
        sprintBoostActive: true,
      },
      cityBurnAndStructures: {
        capturedKeypointIds: ["kp-1", "kp-2"],
        destroyedStructureIds: [],
        cityBurnByCityId: {
          "city-1": { declaredAtMs: nowMs - 10_000, capturedAtMs: nowMs - 5_000, ruinedAtMs: null },
        },
      },
    });

    const res = resolveLiveScenarioModifiers({ player, nowMs, isCitySiege: false });
    // 1.25 * 1.20 * 1.10 * 1.10 = 1.815
    expect(res.marchSpeedMult).toBeCloseTo(1.815, 3);
    expect(res.woundedRecoveryRatio).toBeCloseTo(0.05, 3);
    expect(res.activeBadges).toContain("급행군(행군+25%)");
    expect(res.activeBadges).toContain("질주(고속이동+20%)");
    expect(res.activeBadges).toContain("요충지 보급선(행군+10%)");
  });

  it("공성 시 침략의 불길 공성 피해 +15% 및 절대 반격 + 인덕 구휼 부상병 회수율을 산출한다", () => {
    const nowMs = 1_700_000_000_000;
    const pFlame = makePlayer({
      scenarioStratagems: {
        activeAllianceStratagemId: "INVASION_FLAME",
        activeAllianceExpiresAtMs: nowMs + 60_000,
      },
    });
    const flameSiege = resolveLiveScenarioModifiers({ player: pFlame, nowMs, isCitySiege: true });
    expect(flameSiege.siegeDamageMult).toBeCloseTo(1.15, 3);

    const flameField = resolveLiveScenarioModifiers({ player: pFlame, nowMs, isCitySiege: false });
    expect(flameField.siegeDamageMult).toBe(1);

    const pCounter = makePlayer({
      scenarioStratagems: {
        activeAllianceStratagemId: "ABSOLUTE_COUNTER",
        activeAllianceExpiresAtMs: nowMs + 60_000,
      },
      romanceTactics: {
        equippedIds: ["BENEVOLENT_RESCUE"],
        levelsById: { BENEVOLENT_RESCUE: 3 },
      },
    });
    const counterSiege = resolveLiveScenarioModifiers({ player: pCounter, nowMs, isCitySiege: true });
    expect(counterSiege.defenseMult).toBeCloseTo(1.1, 3);
    // 0.15 + 0.12 = 0.27
    expect(counterSiege.woundedRecoveryRatio).toBeCloseTo(0.27, 3);
    expect(
      computeRecoveredWoundedTroops({
        attackerLosses: 1000,
        woundedRecoveryRatio: counterSiege.woundedRecoveryRatio,
      })
    ).toBe(270);
  });

  it("만료된 동맹 계책은 적용되지 않는다", () => {
    const nowMs = 1_700_000_000_000;
    const player = makePlayer({
      scenarioStratagems: {
        activeAllianceStratagemId: "FORCE_MARCH",
        activeAllianceExpiresAtMs: nowMs - 1000,
      },
    });
    const res = resolveLiveScenarioModifiers({ player, nowMs, isCitySiege: true });
    expect(res.marchSpeedMult).toBe(1);
    expect(res.activeBadges).toEqual([]);
  });
});
