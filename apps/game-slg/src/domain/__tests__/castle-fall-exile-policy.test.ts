import {
  applyCastleFallLootCooldown,
  calculateExileRestoredReserveTroops,
  calculateLiberationRansomCost,
  CASTLE_FALL_LOOT_COOLDOWN_MS,
  CASTLE_RUIN_DURATION_MS,
  EXILE_RESTORE_TROOP_RATIO,
  findSafeExileCoord,
  findSurroundingTilesToNeutralize,
  resolveCastleFallAndExile,
} from "../services/castle-fall-exile-policy";
import { buildServerCastleFallMutationPlan } from "../services/castle-assault-policy";

describe("castle-fall-exile-policy (5단계 상대 주성 함락·폐허·반경3칸 중립화·24시간 어뷰징 방어)", () => {
  const makeTile = (q: number, r: number, ownerPlayerId: string | null = null, cityId: string | null = null) => ({
    q,
    r,
    terrain: "PLAIN" as const,
    ownerPlayerId,
    cityId,
  });

  it("finds a safe 2x2 outer exile coordinate far from old castle and enemies", () => {
    const tiles = [
      makeTile(5, 5, "def"),
      makeTile(6, 5, "def"),
      makeTile(5, 6, "def"),
      makeTile(6, 6, "def"),
      makeTile(20, 20, null),
      makeTile(21, 20, null),
      makeTile(20, 21, null),
      makeTile(21, 21, null),
    ];

    const coord = findSafeExileCoord({
      oldHomeQ: 5,
      oldHomeR: 5,
      tiles,
      cities: [{ centerQ: 10, centerR: 10 }],
      players: [
        { id: "def", homeQ: 5, homeR: 5 },
        { id: "atk", homeQ: 8, homeR: 8 },
      ],
      defenderId: "def",
    });

    expect(coord).toEqual({ q: 20, r: 20 });
  });

  it("resolves castle fall into CAPTIVE_AND_EXILED with 60m shield, 15m ruin, and 50% troop restore", () => {
    const tiles = [
      makeTile(5, 5, "def"),
      makeTile(20, 20, null),
      makeTile(21, 20, null),
      makeTile(20, 21, null),
      makeTile(21, 21, null),
    ];
    const nowMs = Date.UTC(2026, 11, 28, 4, 0, 0);

    const plan = resolveCastleFallAndExile({
      defender: { id: "def", nickname: "유비", homeQ: 5, homeR: 5, mainHallLevel: 4 },
      attackerPlayerId: "atk",
      attackerAllianceId: "ally-wei",
      tiles,
      cities: [],
      players: [
        { id: "def", homeQ: 5, homeR: 5 },
        { id: "atk", homeQ: 8, homeR: 8 },
      ],
      nowMs,
    });

    expect(plan.status).toBe("CAPTIVE_AND_EXILED");
    expect(plan.captorAllianceId).toBe("ally-wei");
    expect(plan.exileCoord).toEqual({ q: 20, r: 20 });
    expect(plan.restoredTroopRatio).toBe(EXILE_RESTORE_TROOP_RATIO);
    expect(new Date(plan.exileShieldUntilIso).getTime()).toBe(nowMs + 3600_000);
    expect(new Date(plan.ruinUntilIso).getTime()).toBe(nowMs + CASTLE_RUIN_DURATION_MS);
  });

  it("scales liberation ransom cost with castle level and territory count", () => {
    const small = calculateLiberationRansomCost({ castleLevel: 2, ownedTileCount: 3 });
    const large = calculateLiberationRansomCost({ castleLevel: 7, ownedTileCount: 15 });
    expect(large.food).toBeGreaterThan(small.food);
    expect(large.stone).toBeGreaterThan(large.iron);
  });

  it("함락 주성 반경 3칸 내 패배자 영토만 중립화하고 2×2 본체·NPC 성채·원거리 자원지는 보존한다", () => {
    const tiles = [
      // 2x2 주성 본체 (제외)
      makeTile(10, 10, "def"),
      makeTile(11, 10, "def"),
      makeTile(10, 11, "def"),
      makeTile(11, 11, "def"),
      // 반경 3칸 이내 패배자 영토 (중립화 대상)
      makeTile(9, 10, "def"), // 거리 1
      makeTile(13, 11, "def"), // 거리 2
      makeTile(14, 11, "def"), // 거리 3
      // 반경 3칸 이내 NPC 성채 (보존)
      makeTile(10, 9, "def", "city-1"),
      // 반경 3칸 밖 원거리 자원지 (보존)
      makeTile(15, 11, "def"), // 거리 4
      makeTile(25, 25, "def"),
      // 타 플레이어 영토 (보존)
      makeTile(9, 11, "other"),
    ];

    const toNeutralize = findSurroundingTilesToNeutralize({
      oldHomeQ: 10,
      oldHomeR: 10,
      defenderId: "def",
      tiles,
    });

    expect(toNeutralize).toEqual([
      { q: 9, r: 10 },
      { q: 13, r: 11 },
      { q: 14, r: 11 },
    ]);
  });

  it("동일 대상 24시간 약탈 쿨타임 이내 재함락 시 약탈/전공을 0으로 차단하고 24시간 이후 정상 지급한다", () => {
    const nowMs = Date.UTC(2026, 11, 28, 12, 0, 0);
    const baseRewards = { food: 4000, wood: 4000, iron: 3000, stone: 3000, merit: 500 };

    const blocked = applyCastleFallLootCooldown({
      baseRewards,
      lastLootedAtMs: nowMs - 2 * 60 * 60 * 1000,
      nowMs,
    });
    expect(blocked.lootBlockedByCooldown).toBe(true);
    expect(blocked.rewards).toEqual({ food: 0, wood: 0, iron: 0, stone: 0, merit: 0 });

    const allowed = applyCastleFallLootCooldown({
      baseRewards,
      lastLootedAtMs: nowMs - CASTLE_FALL_LOOT_COOLDOWN_MS - 1000,
      nowMs,
    });
    expect(allowed.lootBlockedByCooldown).toBe(false);
    expect(allowed.rewards).toEqual(baseRewards);
  });

  it("buildServerCastleFallMutationPlan이 폐허 15분·반경 3칸 중립화·예비병 50% 복구·24시간 쿨타임을 통합 산출한다", () => {
    const nowMs = Date.UTC(2026, 11, 28, 12, 0, 0);
    const tiles = [
      makeTile(10, 10, "def"),
      makeTile(11, 10, "def"),
      makeTile(10, 11, "def"),
      makeTile(11, 11, "def"),
      makeTile(9, 10, "def"),
      makeTile(30, 30, "def"),
      makeTile(40, 40, null),
      makeTile(41, 40, null),
      makeTile(40, 41, null),
      makeTile(41, 41, null),
    ];

    const plan = buildServerCastleFallMutationPlan({
      defender: {
        id: "def",
        nickname: "조조",
        homeQ: 10,
        homeR: 10,
        reserveTroops: 300,
        buildings: { hall: 5, farm: 1, lumber: 1, iron_mine: 1, quarry: 1, barracks: 1, warehouse: 1, wall: 1 },
      },
      attackerPlayerId: "atk",
      attackerAllianceId: "ally-shu",
      tiles,
      cities: [],
      players: [
        { id: "def", homeQ: 10, homeR: 10 },
        { id: "atk", homeQ: 5, homeR: 5 },
      ],
      lastLootedAtMs: nowMs - 60_000,
      nowMs,
    });

    expect(plan.neutralizedSurroundingCoords).toEqual([{ q: 9, r: 10 }]);
    expect(plan.lootBlockedByCooldown).toBe(true);
    expect(plan.fallRewards.merit).toBe(0);
    expect(plan.defenderRestoredReserveTroops).toBe(
      calculateExileRestoredReserveTroops({ currentReserveTroops: 300 })
    );
    expect(plan.defenderRestoredReserveTroops).toBeGreaterThanOrEqual(2500);
    expect(new Date(plan.ruinUntilIso).getTime()).toBe(nowMs + CASTLE_RUIN_DURATION_MS);
  });
});
