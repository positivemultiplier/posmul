import type { GeneralEntity, PlayerEntity, PlayerGeneralEntity } from "../entities/game-models";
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
