import {
  ACADEMY_TECH_SPECS,
  DAILY_CHECKIN_REWARDS,
  getAcademyCombatBonuses,
  getAcademyResearchCost,
  getDiplomacyAttackMultiplier,
  getEquipmentEnhanceMultiplier,
  getPeaceShieldRemainingSeconds,
  MERIT_SHOP_ITEMS,
  pickEquipmentByRarity,
  rollForgedEquipment,
} from "../services/slg-mega-systems";
import { validateMarchTarget } from "../services/territory-policy";
import type { HexTileEntity, PlayerEntity, SeasonConfig } from "../entities/game-models";

const SEASON: SeasonConfig = {
  id: "s-1",
  code: "S1",
  name: "테스트 시즌",
  status: "ACTIVE",
  mapSize: 40,
  speedMultiplier: 10,
  holdDurationSeconds: 180,
  nightShieldStartHour: 0,
  nightShieldEndHour: 8,
  newbieShieldHours: 48,
};

function makePlayer(overrides: Partial<PlayerEntity>): PlayerEntity {
  return {
    id: "p-1",
    seasonId: "s-1",
    userId: "u-1",
    nickname: "조조",
    factionType: "USER",
    allianceId: null,
    colorHex: "#2563EB",
    homeQ: 10,
    homeR: 10,
    resources: { food: 5000, wood: 5000, iron: 5000, stone: 5000, gold: 1000 },
    hourlyRates: { food: 300, wood: 300, iron: 300, stone: 300, gold: 100 },
    storageCap: 50000,
    reserveTroops: 1000,
    maxReserveTroops: 5000,
    woundedTroops: 0,
    fameMaxTiles: 20,
    buildings: { hall: 3, farm: 2, lumber: 2, iron_mine: 2, quarry: 2, warehouse: 2, barracks: 2, wall: 1 },
    gachaPityCount: 0,
    claimedQuests: [],
    lastFreeSummonAt: null,
    policyCode: "FARM_ARMY",
    lastExpeditionAt: null,
    tacticPoints: 600,
    lastSyncedAt: "2026-11-28T00:00:00.000Z",
    newbieShieldUntil: "2026-11-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("Sprint 6 정통 삼국지 SLG 10대 핵심 시스템", () => {
  test("7일 출석부 7일 구성(6일 4★ / 7일 5★) 및 전공 상점 4종 구성 검증", () => {
    expect(DAILY_CHECKIN_REWARDS).toHaveLength(7);
    expect(DAILY_CHECKIN_REWARDS[5]?.rewardItemRarity).toBe(4);
    expect(DAILY_CHECKIN_REWARDS[6]?.rewardItemRarity).toBe(5);
    expect(MERIT_SHOP_ITEMS).toHaveLength(4);
  });

  test("대장간 슬롯 지정 단조 · 희귀도 추첨 · 제련 강화(+1~+5) 배수 검증", () => {
    const forgedWeapon = rollForgedEquipment("WEAPON", 0.05);
    expect(forgedWeapon.slot).toBe("WEAPON");
    expect(forgedWeapon.rarity).toBe(5);

    const forgedMount = rollForgedEquipment("MOUNT", 0.4);
    expect(forgedMount.slot).toBe("MOUNT");
    expect(forgedMount.rarity).toBe(4);

    const relic5 = pickEquipmentByRarity(5, 0.3);
    expect(relic5.rarity).toBe(5);

    expect(getEquipmentEnhanceMultiplier(0)).toBe(1.0);
    expect(getEquipmentEnhanceMultiplier(5)).toBe(1.75);
  });

  test("군주 태학 6종 연구 비용 및 전투 공방/의술 보너스 검증", () => {
    expect(ACADEMY_TECH_SPECS).toHaveLength(6);
    expect(getAcademyResearchCost(0)).toEqual({ resourceEach: 700, gold: 180 });
    expect(getAcademyResearchCost(4)).toEqual({ resourceEach: 3500, gold: 900 });

    const bonus = getAcademyCombatBonuses({ offense: 4, defense: 5, medicine: 3 });
    expect(bonus.offenseMult).toBeCloseTo(1.12, 2);
    expect(bonus.defenseMult).toBeCloseTo(1.15, 2);
    expect(bonus.woundedBonusRate).toBeCloseTo(0.12, 2);
  });

  test("면전패(휴전 보호막) 남은 시간 및 적군 침공 차단 + 외교 선전포고(+6%) 검증", () => {
    const now = new Date("2026-11-28T06:00:00.000Z");
    const shieldUntil = "2026-11-28T12:00:00.000Z";
    expect(getPeaceShieldRemainingSeconds(shieldUntil, now.getTime())).toBe(21600);
    expect(getDiplomacyAttackMultiplier("WAR")).toBe(1.06);
    expect(getDiplomacyAttackMultiplier("ALLY")).toBe(1.0);

    const attacker = makePlayer({ id: "atk" });
    const defender = makePlayer({ id: "def", peaceShieldUntil: shieldUntil });
    const targetTile: HexTileEntity = {
      seasonId: "s-1",
      q: 11,
      r: 10,
      terrain: "FARM",
      resourceType: "FOOD",
      resourceLevel: 4,
      ownerPlayerId: "def",
      ownerAllianceId: null,
      cityId: null,
      garrisonPower: 800,
    };
    const res = validateMarchTarget({
      player: attacker,
      targetTile,
      friendlyTileKeys: new Set(["10,10"]),
      ownedTileCount: 3,
      defenderPlayer: defender,
      season: SEASON,
      now,
    });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toContain("면전패");
  });
});
