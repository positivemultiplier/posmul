import {
  calculateLiberationRansomCost,
  EXILE_RESTORE_TROOP_RATIO,
  findSafeExileCoord,
  resolveCastleFallAndExile,
} from "../services/castle-fall-exile-policy";

describe("castle-fall-exile-policy (llr104 captive + sanguo-slg exile port)", () => {
  const makeTile = (q: number, r: number, ownerPlayerId: string | null = null) => ({
    q,
    r,
    terrain: "PLAIN" as const,
    ownerPlayerId,
    cityId: null,
  });

  it("finds a safe 2x2 outer exile coordinate far from old castle and enemies", () => {
    const tiles = [
      makeTile(5, 5, "def"),
      makeTile(6, 5, "def"),
      makeTile(5, 6, "def"),
      makeTile(6, 6, "def"),
      // 안전한 외곽 2x2 후보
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

  it("resolves castle fall into CAPTIVE_AND_EXILED with 60m shield and 50% troop restore", () => {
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
  });

  it("scales liberation ransom cost with castle level and territory count", () => {
    const small = calculateLiberationRansomCost({ castleLevel: 2, ownedTileCount: 3 });
    const large = calculateLiberationRansomCost({ castleLevel: 7, ownedTileCount: 15 });
    expect(large.food).toBeGreaterThan(small.food);
    expect(large.stone).toBeGreaterThan(large.iron);
  });
});
