import type { PlayerGeneralEntity } from "../entities/game-models";
import { computeSquadTacticalSummary } from "../services/squad-tactical-summary";

function makePg(
  id: string,
  rarity: number,
  faction: "WEI" | "SHU" | "WU" | "QUN",
  speed: number,
  leadership: number,
  might: number
): PlayerGeneralEntity {
  return {
    id,
    playerId: "p1",
    generalId: id,
    level: 20,
    exp: 0,
    starLevel: 1,
    stamina: 100,
    maxStamina: 100,
    general: {
      id,
      code: id,
      name: id,
      rarity,
      faction,
      might,
      intel: 70,
      leadership,
      speed,
      portraitUrl: null,
    },
  } as unknown as PlayerGeneralEntity;
}

describe("squad-tactical-summary (llr104 CityArmySettingLogic port)", () => {
  it("uses the slowest general speed * troop factor, sums siege value, and detects 3-same-faction bonus", () => {
    const g1 = makePg("g1", 5, "SHU", 95, 90, 95);
    const g2 = makePg("g2", 5, "SHU", 80, 88, 90);
    const g3 = makePg("g3", 4, "SHU", 70, 85, 80);
    const map = new Map([
      ["g1", g1],
      ["g2", g2],
      ["g3", g3],
    ]);

    const cav = computeSquadTacticalSummary({
      squad: {
        commanderPgId: "g1",
        vice1PgId: "g2",
        vice2PgId: "g3",
        troopType: "CAVALRY",
        troopsCount: 9000,
      },
      generalsById: map,
      maxCost: 18,
    });

    const siege = computeSquadTacticalSummary({
      squad: {
        commanderPgId: "g1",
        vice1PgId: "g2",
        vice2PgId: "g3",
        troopType: "SIEGE",
        troopsCount: 9000,
      },
      generalsById: map,
      maxCost: 18,
    });

    expect(cav.totalCost).toBe(17);
    expect(cav.costExceeded).toBe(false);
    expect(cav.marchSpeed).toBeGreaterThan(siege.marchSpeed);
    expect(siege.siegeValue).toBeGreaterThan(cav.siegeValue * 2);
    expect(cav.sameFactionBonusLabel).toContain("SHU");
  });
});
