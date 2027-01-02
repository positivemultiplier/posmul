import type { PlayerEntity, PlayerGeneralEntity } from "../../entities/game-models";
import { resolveSquadProgressionCombatBonus } from "../cheonha-progression-combat-bonus";

function makeGeneral(id: string, stars: number): PlayerGeneralEntity {
  return {
    id,
    playerId: "p-1",
    generalId: `g-${id}`,
    level: 40,
    exp: 0,
    stars,
    isAwakened: true,
    stamina: 200,
    equippedTactic1: null,
    equippedTactic2: null,
    bonusMight: 10,
    bonusIntellect: 10,
    bonusLeadership: 10,
    bonusSpeed: 10,
    general: {
      id: `g-${id}`,
      code: "GUAN_YU",
      name: "관우",
      faction: "SHU",
      rarity: 5,
      might: 97,
      intellect: 75,
      leadership: 95,
      speed: 82,
      aptitudes: {
        CAVALRY: "A",
        SHIELD: "A",
        ARCHER: "C",
        SPEAR: "S",
        SIEGE: "B",
      },
      skillName: "위진화하",
      skillType: "ACTIVE",
      skillRate: 0.4,
      skillPower: 1.5,
      skillDesc: "",
      portraitUrl: null,
    },
  };
}

describe("cheonha-progression-combat-bonus (MOD-27)", () => {
  it("returns neutral multipliers when player has no progression records", () => {
    const res = resolveSquadProgressionCombatBonus({
      player: null,
      squadId: "sq-1",
      generals: [makeGeneral("pg-1", 0)],
    });
    expect(res.offenseMult).toBe(1);
    expect(res.defenseMult).toBe(1);
    expect(res.summaryBadges).toEqual([]);
  });

  it("aggregates MOD-16 stars, MOD-19 strategy card, MOD-20 advanced troop/mastery, and MOD-23 stat allocation", () => {
    const player = {
      id: "p-1",
      advancedTroopsBySquad: {
        "sq-1": {
          advancedTroopId: "LONG_SPEAR",
          masteryName: "장창 돌격",
          promotedAtMs: 1000,
        },
      },
      drillStrategyRomance: {
        clearedChapters: [1, 2],
        activeStrategyCardId: "CARD_BLITZ",
        strategyCooldownUntilById: {},
        claimedRomanceIds: [],
      },
      generalStatAllocByPg: {
        "pg-1": { FORCE: 30, INTELLIGENCE: 0, COMMAND: 10, INITIATIVE: 10 },
      },
    } as unknown as PlayerEntity;

    const res = resolveSquadProgressionCombatBonus({
      player,
      squadId: "sq-1",
      generals: [makeGeneral("pg-1", 3)],
    });

    // Stars(3*2%=6%) + Adv(6%) + Mastery(4%) + Strategy(4%) + StatAlloc(30*0.45*0.5=6.8%) = 26.8% -> 1.268
    expect(res.offenseMult).toBeGreaterThan(1.25);
    expect(res.defenseMult).toBeGreaterThan(1.18);
    expect(res.enrichedGenerals[0]?.bonusMight).toBe(40); // 10 + 30
    expect(res.enrichedGenerals[0]?.bonusSpeed).toBe(20); // 10 + 10
    expect(res.summaryBadges.length).toBe(5);
  });
});
