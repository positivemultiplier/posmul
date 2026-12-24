import type {
  BattleReportEntity,
  CityEntity,
  GeneralEntity,
  PlayerEntity,
  PlayerGeneralEntity,
} from "../entities/game-models";
import {
  aggregateCitySiegeRankings,
  getNpcCityProfile,
} from "../services/city-siege-policy";
import {
  getTerritoryStyle,
  resolveTileRelation,
} from "../../presentation/canvas/territory-palette";
import {
  GACHA_BANNERS,
  GACHA_BANNER_IDS,
  getBannerEffectiveRules,
  isGachaBannerUnlocked,
  rollGachaGenerals,
} from "../services/gacha-policy";
import {
  evaluateQuestProgress,
  getActiveQuestStage,
  IMPERIAL_QUESTS,
} from "../services/quest-policy";

function makeGeneral(code: string, rarity: number): GeneralEntity {
  return {
    id: `id-${code}`,
    code,
    name: code,
    faction: "WEI",
    rarity,
    might: 90,
    intellect: 90,
    leadership: 90,
    speed: 85,
    aptitudes: { CAVALRY: "S", SHIELD: "A", ARCHER: "A", SPEAR: "A", SIEGE: "B" },
    skillName: "테스트 전법",
    skillType: "ACTIVE",
    skillDesc: "테스트",
    skillRate: 50,
    skillPower: 120,
    portraitUrl: null,
  };
}

describe("패업(覇業) 연동 다중 뽑기팩 도메인 정책", () => {
  test("상시 3종 + 패업 1~5장 해금팩 5종 = 총 8개 뽑기팩이 정의된다", () => {
    expect(GACHA_BANNER_IDS).toHaveLength(8);
    expect(GACHA_BANNERS.filter((b) => b.kind === "PERMANENT")).toHaveLength(3);
    expect(GACHA_BANNERS.filter((b) => b.kind === "HEGEMONY")).toHaveLength(5);
  });

  test("상시 팩은 패업 미달성 상태에서도 항상 해금되고, 패업 팩은 해당 챕터 완료 시에만 열린다", () => {
    const empty = new Set<string>();
    expect(isGachaBannerUnlocked("STANDARD", empty)).toBe(true);
    expect(isGachaBannerUnlocked("WARRIOR_PICKUP", empty)).toBe(true);
    expect(isGachaBannerUnlocked("HEGEMONY_CH1_TURBAN", empty)).toBe(false);
    expect(isGachaBannerUnlocked("HEGEMONY_CH5_LUOYANG", empty)).toBe(false);

    const ch1Done = new Set<string>(["CH1_YELLOW_TURBAN"]);
    expect(isGachaBannerUnlocked("HEGEMONY_CH1_TURBAN", ch1Done)).toBe(true);
    expect(isGachaBannerUnlocked("HEGEMONY_CH2_ALLIANCE", ch1Done)).toBe(false);

    const ch5Done = new Set<string>(["CH5_LUOYANG"]);
    expect(isGachaBannerUnlocked("HEGEMONY_CH5_LUOYANG", ch5Done)).toBe(true);
  });

  test("패업 제5장 종결팩은 5★ 확률 12% 및 20회 단축 천장이 적용된다", () => {
    const rules = getBannerEffectiveRules("HEGEMONY_CH5_LUOYANG");
    expect(rules.rarity5Rate).toBe(0.12);
    expect(rules.pityLimit).toBe(20);

    const pool: GeneralEntity[] = [
      makeGeneral("ZHUGE_LIANG", 5),
      makeGeneral("CAO_CAO", 5),
      makeGeneral("XU_CHU", 4),
      makeGeneral("CHEN_GONG", 3),
    ];

    const outcome = rollGachaGenerals({
      pool,
      rolls: 1,
      currentPityCount: 19,
      seed: 12345,
      bannerId: "HEGEMONY_CH5_LUOYANG",
    });

    expect(outcome.triggeredPity).toBe(true);
    expect(outcome.pickedGenerals[0]?.rarity).toBe(5);
    expect(outcome.nextPityCount).toBe(0);
  });

  test("상시·패업 8대 등용팩 모두 20회 천장으로 통일되어 있다", () => {
    for (const banner of GACHA_BANNERS) {
      expect(getBannerEffectiveRules(banner.id).pityLimit).toBe(20);
    }
  });
});

describe("3단계 연쇄 임무(다음 단계 진행 버그 수정) 정책", () => {
  const mockPlayer = {
    id: "p1",
    seasonId: "s1",
    userId: "u1",
    nickname: "테스트군주",
    factionType: "USER",
    allianceId: null,
    colorHex: "#D4A64A",
    homeQ: 10,
    homeR: 10,
    resources: { food: 1000, wood: 1000, iron: 1000, stone: 1000, gold: 500 },
    hourlyRates: { food: 100, wood: 100, iron: 100, stone: 100, gold: 10 },
    storageCap: 50000,
    reserveTroops: 600,
    maxReserveTroops: 5000,
    woundedTroops: 0,
    fameMaxTiles: 20,
    buildings: { hall: 2, farm: 1, lumber: 1, iron: 1, quarry: 1, warehouse: 1, barracks: 1, drill: 1, wall: 1 },
    gachaPityCount: 1,
    claimedQuests: [],
    lastFreeSummonAt: null,
    policyCode: "FARM_ARMY",
    lastExpeditionAt: null,
    tacticPoints: 500,
  } as unknown as PlayerEntity;

  test("중복 장수 뽑기로 보유 장수 수가 6명에 머물러도 소환 이력(gachaPityCount)으로 Q3 임무가 달성된다", () => {
    const sixGenerals: PlayerGeneralEntity[] = [];
    const progress = evaluateQuestProgress({
      questId: "Q3_RECRUIT_7",
      player: mockPlayer,
      ownedTileCount: 3,
      myGenerals: sixGenerals,
    });
    expect(progress.met).toBe(true);
    expect(progress.label).toBe("1/1회");
  });

  test("제1장 4개 임무를 모두 수령하면 자동으로 제2장으로 넘어가고, 제2장 완료 시 제3장이 열린다", () => {
    expect(getActiveQuestStage([])).toBe(1);
    const stage1Ids = IMPERIAL_QUESTS.filter((q) => q.stage === 1).map((q) => q.id);
    expect(getActiveQuestStage(stage1Ids)).toBe(2);

    const stage1And2Ids = IMPERIAL_QUESTS.filter((q) => q.stage <= 2).map((q) => q.id);
    expect(getActiveQuestStage(stage1And2Ids)).toBe(3);
  });
});

describe("NPC 성채 프로필 및 첫 점령 랭킹 집계 정책", () => {
  function makeCity(code: string, name: string, tier: 1 | 2 | 3): CityEntity {
    return {
      id: `city-${code}`,
      seasonId: "s1",
      code,
      name,
      regionName: "중원",
      tier,
      centerQ: 20,
      centerR: 20,
      maxDurability: 10000,
      currentDurability: 8000,
      garrisonPower: 3000,
      maxGarrisonPower: 3000,
      siegeOpensAt: "2026-01-01T00:00:00Z",
      ownerPlayerId: null,
      ownerAllianceId: null,
      occupiedAt: null,
      holdConfirmedAt: null,
      status: "OPEN",
      bounty: null,
    };
  }

  test("Tier 1~3 및 성채 코드별로 레벨·등급·패업 점수·고유 특성이 정확히 산출된다", () => {
    const luoyang = getNpcCityProfile(makeCity("LUOYANG", "낙양", 1));
    expect(luoyang.level).toBe(15);
    expect(luoyang.gradeLabel).toBe("황성");
    expect(luoyang.hegemonyScore).toBe(60);
    expect(luoyang.traitTitle).toBe("천하 황성 위엄");
    expect(luoyang.gateLabel).toContain("서성문");

    const xuchang = getNpcCityProfile(makeCity("XUCHANG", "허창", 2));
    expect(xuchang.level).toBe(13);
    expect(xuchang.gradeLabel).toBe("주부");
    expect(xuchang.hegemonyScore).toBe(30);
    expect(xuchang.maxResidents).toBe(100);
    expect(xuchang.maxMobilization).toBe(800);
    expect(xuchang.maxSupply).toBe(13_000_000);

    const ye = getNpcCityProfile(makeCity("YE", "업성", 3));
    expect(ye.level).toBe(10);
    expect(ye.gradeLabel).toBe("군부");
    expect(ye.hegemonyScore).toBe(15);
    expect(ye.traitTitle).toBe("옆구리공격");

    const custom = getNpcCityProfile(makeCity("LIUYANG", "유양", 3));
    expect(custom.traitTitle).toBe("옆구리공격");
    expect(custom.traitHistoryDesc).toContain("중원");
  });

  test("첫 점령 랭킹은 해당 성채 리포트만 합산해 적군 처치 TOP 3와 공성 TOP 3를 내림차순 반환한다", () => {
    const playersById = new Map<string, Pick<PlayerEntity, "nickname">>([
      ["p1", { nickname: "호랑이형님" }],
      ["p2", { nickname: "장만월" }],
      ["p3", { nickname: "독점" }],
      ["p4", { nickname: "북벌단칼" }],
    ]);

    const makeReport = (
      id: string,
      cityId: string | null,
      attackerPlayerId: string,
      defenderLosses: number,
      siegeDamage: number
    ): BattleReportEntity => ({
      id,
      cityId,
      targetQ: 20,
      targetR: 20,
      attackerPlayerId,
      defenderPlayerId: null,
      outcome: "VICTORY",
      attackerLosses: 100,
      defenderLosses,
      siegeDamage,
      rounds: [],
      summary: "성채 공성 교전 승리",
      createdAt: "2026-12-08T10:00:00Z",
    });

    const reports: BattleReportEntity[] = [
      makeReport("r1", "city-YE", "p1", 6000, 1200),
      makeReport("r2", "city-YE", "p1", 4000, 800), // p1 합계: 처치 10000, 공성 2000
      makeReport("r3", "city-YE", "p2", 8500, 500),
      makeReport("r4", "city-YE", "p3", 7200, 4500),
      makeReport("r5", "city-YE", "p4", 1500, 9000),
      makeReport("r6", "city-YE", "p-unknown", 500, 3000),
      makeReport("r7", "city-LUOYANG", "p4", 99999, 99999), // 타 성채는 제외되어야 함
    ];

    const rankings = aggregateCitySiegeRankings({
      cityId: "city-YE",
      reports,
      playersById,
    });

    expect(rankings.killTop3).toEqual([
      { playerId: "p1", nickname: "호랑이형님", score: 10000 },
      { playerId: "p2", nickname: "장만월", score: 8500 },
      { playerId: "p3", nickname: "독점", score: 7200 },
    ]);

    expect(rankings.siegeTop3).toEqual([
      { playerId: "p4", nickname: "북벌단칼", score: 9000 },
      { playerId: "p3", nickname: "독점", score: 4500 },
      { playerId: "p-unknown", nickname: "무명 군주", score: 3000 },
    ]);
  });
});

describe("바닥타일 관계 기반 시맨틱 영토 팔레트 판별", () => {
  test("본인·동맹·상대 유저·AI 군웅·무주지가 명확히 서로 다른 색상과 패턴으로 구분된다", () => {
    const self = getTerritoryStyle({
      ownerPlayerId: "me",
      ownerAllianceId: "ally-1",
      ownerFactionType: "USER",
      myPlayerId: "me",
      myAllianceId: "ally-1",
    });
    const ally = getTerritoryStyle({
      ownerPlayerId: "friend",
      ownerAllianceId: "ally-1",
      ownerFactionType: "USER",
      myPlayerId: "me",
      myAllianceId: "ally-1",
    });
    const enemyUser = getTerritoryStyle({
      ownerPlayerId: "rival",
      ownerAllianceId: "ally-2",
      ownerFactionType: "USER",
      myPlayerId: "me",
      myAllianceId: "ally-1",
    });
    const enemyAi = getTerritoryStyle({
      ownerPlayerId: "ai-dongzhuo",
      ownerAllianceId: null,
      ownerFactionType: "AI",
      myPlayerId: "me",
      myAllianceId: "ally-1",
    });
    const neutral = resolveTileRelation({
      ownerPlayerId: null,
      ownerAllianceId: null,
      ownerFactionType: null,
      myPlayerId: "me",
      myAllianceId: "ally-1",
    });

    expect(self.relation).toBe("SELF");
    expect(ally.relation).toBe("ALLY");
    expect(enemyUser.relation).toBe("ENEMY_USER");
    expect(enemyAi.relation).toBe("ENEMY_AI");
    expect(neutral).toBe("NEUTRAL");

    // 4개 세력 색상이 모두 고유하고 적군(유저/AI)만 대각선 빗금 패턴이 활성화되어야 함
    const uniqueHexes = new Set([self.hex, ally.hex, enemyUser.hex, enemyAi.hex]);
    expect(uniqueHexes.size).toBe(4);
    expect(self.hatch).toBe(false);
    expect(ally.hatch).toBe(false);
    expect(enemyUser.hatch).toBe(true);
    expect(enemyAi.hatch).toBe(true);
  });
});
