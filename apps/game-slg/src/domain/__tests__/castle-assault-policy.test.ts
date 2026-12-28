import type { GeneralEntity, PlayerEntity, SquadEntity } from "../entities/game-models";
import {
  buildEnemyCastleDefenseOrder,
  buildServerCastleFallMutationPlan,
  calculateEnemyCastleFallRewards,
  calculateEnemyCastleMaxDurability,
  calculateInnerCastleGarrisonTroops,
  estimateEnemyCastleSiegeDamage,
  executeEnemyCastleAssaultSequence,
  findEnemyHomeCastleAtCoord,
  getEnemyCastleAssaultBriefing,
  getSiegeDamageMultiplierForTroopType,
  isFriendlyAdjacentToMainCastleFootprint,
  validateEnemyCastleAssaultAdjacency,
} from "../services/castle-assault-policy";

function makePlayer(overrides: Partial<PlayerEntity> = {}): PlayerEntity {
  return {
    id: "p-enemy",
    seasonId: "s1",
    userId: "u-enemy",
    nickname: "원소",
    factionType: "USER",
    allianceId: "ally-enemy",
    colorHex: "#D97706",
    homeQ: 10,
    homeR: 10,
    resources: { food: 10000, wood: 10000, iron: 10000, stone: 10000, gold: 5000 },
    hourlyRates: { food: 500, wood: 500, iron: 500, stone: 500, gold: 100 },
    storageCap: 50000,
    reserveTroops: 3000,
    maxReserveTroops: 10000,
    woundedTroops: 0,
    fameMaxTiles: 30,
    buildings: {
      hall: 3,
      farm: 3,
      lumber: 3,
      iron_mine: 3,
      quarry: 3,
      barracks: 2,
      warehouse: 2,
      wall: 2,
    },
    gachaPityCount: 0,
    claimedQuests: [],
    lastFreeSummonAt: null,
    policyCode: "STRONG_ARMY",
    lastExpeditionAt: null,
    tacticPoints: 1000,
    lastSyncedAt: new Date().toISOString(),
    newbieShieldUntil: new Date(Date.now() - 1000).toISOString(),
    ...overrides,
  };
}

function makeGeneral(name: string, might = 95, leadership = 92): GeneralEntity {
  return {
    id: `gen-${name}`,
    code: `GEN_${name}`,
    name,
    faction: "SHU",
    rarity: 5,
    might,
    intellect: 82,
    leadership,
    speed: 85,
    skillName: "천하무쌍",
    skillType: "ACTIVE",
    skillRate: 0.45,
    skillPower: 1.6,
    skillDesc: "적군에게 강력한 피해를 줍니다.",
    portraitUrl: null,
    aptitudes: { CAVALRY: "S", SHIELD: "S", ARCHER: "A", SPEAR: "S", SIEGE: "A" },
  };
}

function makeSquad(slotIndex: number, overrides: Partial<SquadEntity> = {}): SquadEntity {
  return {
    id: `sq-${slotIndex}`,
    playerId: "p-enemy",
    slotIndex,
    name: `제${slotIndex}군`,
    troopType: "SHIELD",
    formation: "BALANCED",
    commanderPgId: `pg-${slotIndex}`,
    vice1PgId: null,
    vice2PgId: null,
    troopsCount: 500,
    maxTroops: 3000,
    status: "IDLE",
    currentQ: 10,
    currentR: 10,
    ...overrides,
  };
}

describe("상대 성 공격 4단계 공식 (castle-assault-policy)", () => {
  test("규칙 1: 타일이 상대 성(2×2) 외곽과 연결되지 않으면 공격 불가, 인접 연결 시 허용", () => {
    const enemy = makePlayer({ homeQ: 10, homeR: 10 });
    // 2×2 영역: (10,10), (11,10), (10,11), (11,11)
    const disconnected = new Set<string>(["8,10", "5,5"]);
    expect(isFriendlyAdjacentToMainCastleFootprint(10, 10, disconnected)).toBe(false);
    const failRes = validateEnemyCastleAssaultAdjacency({
      defenderPlayer: enemy,
      friendlyTileKeys: disconnected,
    });
    expect(failRes.ok).toBe(false);

    // 외곽 인접 타일 (12,11) 연결 시 허용
    const connected = new Set<string>(["8,10", "12,11"]);
    expect(isFriendlyAdjacentToMainCastleFootprint(10, 10, connected)).toBe(true);
    const okRes = validateEnemyCastleAssaultAdjacency({
      defenderPlayer: enemy,
      friendlyTileKeys: connected,
    });
    expect(okRes.ok).toBe(true);
  });

  test("본인 성 또는 같은 동맹 성은 적 본성으로 판정하지 않음", () => {
    const enemy = makePlayer({ id: "p-enemy", allianceId: "ally-A", homeQ: 10, homeR: 10 });
    expect(
      findEnemyHomeCastleAtCoord({
        q: 11,
        r: 11,
        players: [enemy],
        attackerPlayerId: "p-enemy",
        attackerAllianceId: "ally-A",
      })
    ).toBeNull();
    expect(
      findEnemyHomeCastleAtCoord({
        q: 11,
        r: 11,
        players: [enemy],
        attackerPlayerId: "p-me",
        attackerAllianceId: "ally-A",
      })
    ).toBeNull();
    expect(
      findEnemyHomeCastleAtCoord({
        q: 11,
        r: 11,
        players: [enemy],
        attackerPlayerId: "p-me",
        attackerAllianceId: "ally-B",
      })?.id
    ).toBe("p-enemy");
  });

  test("규칙 2·3·4: 수비 전투 순서가 ①주둔/동맹군 → ②내성 수비병 → ③상대 1~5부대 순으로 엄격 정렬", () => {
    const enemy = makePlayer();
    const waves = buildEnemyCastleDefenseOrder({
      defenderPlayer: enemy,
      alliedGarrisonSquads: [
        { id: "ally-1", ownerNickname: "안량", name: "지원기병", troopType: "CAVALRY", troopsCount: 800 },
      ],
      garrisonedDefenderSquads: [
        makeSquad(2, { id: "gar-2", status: "GARRISONED", troopsCount: 700 }),
      ],
      defenderHomeSquads: [
        makeSquad(5, { troopsCount: 400 }),
        makeSquad(1, { troopsCount: 600 }),
        makeSquad(3, { troopsCount: 500 }),
        makeSquad(4, { troopsCount: 0 }), // 병력 0 부대 제외
      ],
    });

    expect(waves.map((w) => w.stage)).toEqual([
      "GARRISON_OR_ALLY",
      "GARRISON_OR_ALLY",
      "INNER_CASTLE_GARRISON",
      "DEFENDER_SQUADS_1_TO_5",
      "DEFENDER_SQUADS_1_TO_5",
      "DEFENDER_SQUADS_1_TO_5",
    ]);
    expect(waves[2]!.troops).toBe(calculateInnerCastleGarrisonTroops(enemy));
    expect(waves.slice(3).map((w) => w.squadSlotIndex)).toEqual([1, 3, 5]);
  });

  test("1단계(주둔·동맹군)에서 패배하면 2단계(내성 수비병)·3단계(1~5부대)로 진행하지 않고 즉시 중단", () => {
    const enemy = makePlayer();
    const waves = buildEnemyCastleDefenseOrder({
      defenderPlayer: enemy,
      alliedGarrisonSquads: [
        { id: "ally-wall", ownerNickname: "문추", name: "철벽지원대", troopType: "SHIELD", troopsCount: 9000 },
      ],
      defenderHomeSquads: [makeSquad(1, { troopsCount: 1000 })],
    });

    const result = executeEnemyCastleAssaultSequence({
      seed: 12345,
      attackerName: "약체 정찰대",
      attackerTroopType: "CAVALRY",
      attackerFormation: "BALANCED",
      attackerMorale: 100,
      attackerInitialTroops: 300,
      attackerGenerals: [{ level: 5, general: makeGeneral("신병", 40, 40) }],
      waves,
    });

    expect(result.outcome).toBe("DEFEAT");
    expect(result.hadStage1GarrisonOrAlly).toBe(true);
    expect(result.clearedStage1GarrisonOrAlly).toBe(false);
    expect(result.clearedStage2InnerGuard).toBe(false);
    expect(result.clearedStage3Squads).toBe(false);
    expect(result.waveOutcomes.length).toBe(1);
    expect(result.waveOutcomes[0]!.stage).toBe("GARRISON_OR_ALLY");
  });

  test("강력한 공격군이 ①주둔·동맹군 → ②내성 수비병 → ③상대 1~5부대를 순차 돌파하면 최종 함락 승리", () => {
    const enemy = makePlayer({
      buildings: {
        hall: 1,
        farm: 1,
        lumber: 1,
        iron_mine: 1,
        quarry: 1,
        barracks: 1,
        warehouse: 1,
        wall: 1,
      },
    });
    const waves = buildEnemyCastleDefenseOrder({
      defenderPlayer: enemy,
      alliedGarrisonSquads: [
        { id: "ally-light", ownerNickname: "동맹군", name: "경비대", troopType: "ARCHER", troopsCount: 300 },
      ],
      defenderHomeSquads: [
        makeSquad(1, { troopsCount: 350 }),
        makeSquad(2, { troopsCount: 300 }),
      ],
    });

    const result = executeEnemyCastleAssaultSequence({
      seed: 99999,
      attackerName: "여포 정예군",
      attackerTroopType: "CAVALRY",
      attackerFormation: "FISH_SCALE",
      attackerMorale: 100,
      attackerInitialTroops: 18000,
      attackerGenerals: [
        { level: 45, general: makeGeneral("여포", 100, 96) },
        { level: 40, general: makeGeneral("장료", 94, 93) },
      ],
      waves,
    });

    expect(result.outcome).toBe("VICTORY");
    expect(result.clearedStage1GarrisonOrAlly).toBe(true);
    expect(result.clearedStage2InnerGuard).toBe(true);
    expect(result.clearedStage3Squads).toBe(true);
    expect(result.waveOutcomes.map((w) => w.stage)).toEqual([
      "GARRISON_OR_ALLY",
      "INNER_CASTLE_GARRISON",
      "DEFENDER_SQUADS_1_TO_5",
      "DEFENDER_SQUADS_1_TO_5",
    ]);
    expect(result.summaryLine).toContain("①주둔·동맹군");
    expect(result.summaryLine).toContain("②내성 수비병");
    expect(result.summaryLine).toContain("③상대 1~2부대");
  });

  test("성벽 내구도·병종 공성 배율(공성기>방패>기병>궁병)·함락 전리품·브리핑 SSOT 검증", () => {
    const weakCastle = makePlayer({
      buildings: { hall: 2, farm: 1, lumber: 1, iron_mine: 1, quarry: 1, barracks: 1, warehouse: 1, wall: 1 },
      aiTier: undefined,
    });
    const strongCastle = makePlayer({
      buildings: { hall: 7, farm: 5, lumber: 5, iron_mine: 5, quarry: 5, barracks: 5, warehouse: 4, wall: 6 },
      aiTier: "L1_EMPIRE",
    });

    expect(calculateEnemyCastleMaxDurability(strongCastle)).toBeGreaterThan(
      calculateEnemyCastleMaxDurability(weakCastle)
    );
    expect(getSiegeDamageMultiplierForTroopType("SIEGE")).toBeGreaterThan(
      getSiegeDamageMultiplierForTroopType("SHIELD")
    );
    expect(getSiegeDamageMultiplierForTroopType("SHIELD")).toBeGreaterThan(
      getSiegeDamageMultiplierForTroopType("CAVALRY")
    );
    expect(getSiegeDamageMultiplierForTroopType("CAVALRY")).toBeGreaterThan(
      getSiegeDamageMultiplierForTroopType("ARCHER")
    );

    const siegeDmg = estimateEnemyCastleSiegeDamage({ troopType: "SIEGE", remainingTroops: 3000 });
    const cavDmg = estimateEnemyCastleSiegeDamage({ troopType: "CAVALRY", remainingTroops: 3000 });
    expect(siegeDmg).toBeGreaterThan(cavDmg * 2.5);

    const rewardsStrong = calculateEnemyCastleFallRewards(strongCastle);
    const rewardsWeak = calculateEnemyCastleFallRewards(weakCastle);
    expect(rewardsStrong.merit).toBeGreaterThan(rewardsWeak.merit);
    expect(rewardsStrong.food).toBeGreaterThan(rewardsWeak.food);

    const briefingCav = getEnemyCastleAssaultBriefing({
      defenderPlayer: strongCastle,
      activeSquadTroopType: "CAVALRY",
      activeSquadTroops: 2500,
    });
    const briefingSiege = getEnemyCastleAssaultBriefing({
      defenderPlayer: strongCastle,
      activeSquadTroopType: "SIEGE",
      activeSquadTroops: 2500,
    });
    expect(briefingSiege.estimatedHitsToFall).toBeLessThanOrEqual(briefingCav.estimatedHitsToFall);
    expect(briefingCav.recommendsSiegeUnit).toBe(true);
    expect(briefingSiege.recommendsSiegeUnit).toBe(false);
    expect(briefingSiege.estimatedStage3SquadCount).toBe(5);
  });

  test("서버 주성 함락 영속화 계획(buildServerCastleFallMutationPlan)이 2×2 함락·유배·보호막·전리품을 일관 산출한다", () => {
    const defender = makePlayer({ id: "p-def", nickname: "원소", homeQ: 10, homeR: 10 });
    const tiles = [
      { q: 10, r: 10, terrain: "PLAIN" as const, ownerPlayerId: "p-def", cityId: null },
      { q: 11, r: 10, terrain: "PLAIN" as const, ownerPlayerId: "p-def", cityId: null },
      { q: 10, r: 11, terrain: "PLAIN" as const, ownerPlayerId: "p-def", cityId: null },
      { q: 11, r: 11, terrain: "PLAIN" as const, ownerPlayerId: "p-def", cityId: null },
      // 외곽 안전 유배지 2×2
      { q: 30, r: 30, terrain: "PLAIN" as const, ownerPlayerId: null, cityId: null },
      { q: 31, r: 30, terrain: "PLAIN" as const, ownerPlayerId: null, cityId: null },
      { q: 30, r: 31, terrain: "PLAIN" as const, ownerPlayerId: null, cityId: null },
      { q: 31, r: 31, terrain: "PLAIN" as const, ownerPlayerId: null, cityId: null },
    ];
    const nowMs = Date.UTC(2026, 11, 28, 9, 0, 0);

    const plan = buildServerCastleFallMutationPlan({
      defender,
      attackerPlayerId: "p-atk",
      attackerAllianceId: "ally-shu",
      tiles,
      cities: [],
      players: [
        { id: "p-def", homeQ: 10, homeR: 10 },
        { id: "p-atk", homeQ: 14, homeR: 10 },
      ],
      nowMs,
    });

    expect(plan.fallenFootprintCoords).toHaveLength(4);
    expect(plan.exilePlan.status).toBe("CAPTIVE_AND_EXILED");
    expect(plan.exilePlan.exileCoord).toEqual({ q: 30, r: 30 });
    expect(plan.exileFootprintCoords).toHaveLength(4);
    expect(plan.fallRewards.merit).toBeGreaterThan(0);
    expect(plan.reportSummarySuffix).toContain("[주성 함락]");
  });
});
