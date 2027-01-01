import {
  hydrateLiveCastleUpgrade,
  hydrateWorldSiegeCamps,
  upsertWorldSiegeCampMap,
} from "./cheonha-queue-and-siege-camp-policy";
import type { WorldSiegeCampState } from "./npc-city-siege-camp.service";

const SAMPLE_CAMP: WorldSiegeCampState = {
  id: "city-1-NORTH",
  cityId: "city-1",
  cityName: "형양",
  cityTier: 2,
  direction: "NORTH",
  gateLabel: "북성문",
  gateQ: 40,
  gateR: 39,
  q: 40,
  r: 38,
  phase: "CAMP_BUILT",
  ownerPlayerId: "player-1",
  ownerNickname: "조조",
  ownerAllianceId: "ally-1",
  occupiedAtMs: 1_700_000_000_000,
  declaredAtMs: null,
  launchAtMs: null,
  cancelCooldownUntilMs: 0,
  maxSquadSlots: 6,
  delegatedSquads: [],
  gateMaxDurability: 5000,
  gateCurrentDurability: 5000,
  gateMaxGarrisonTroops: 12000,
  gateGarrisonTroops: 12000,
};

describe("MOD-17 cheonha-queue-and-siege-camp-policy", () => {
  it("hydrates valid live castle upgrade and rejects malformed or invalid keys", () => {
    const valid = hydrateLiveCastleUpgrade({
      buildingKey: "main_hall",
      fromLevel: 4,
      targetLevel: 5,
      startedAtMs: 1000,
      endsAtMs: 5000,
    });
    expect(valid).toEqual({
      buildingKey: "main_hall",
      fromLevel: 4,
      targetLevel: 5,
      startedAtMs: 1000,
      endsAtMs: 5000,
    });

    expect(hydrateLiveCastleUpgrade({ buildingKey: "unknown", fromLevel: 1, targetLevel: 2, startedAtMs: 1, endsAtMs: 2 })).toBeNull();
    expect(hydrateLiveCastleUpgrade(null)).toBeNull();
  });

  it("hydrates and upserts world siege camp states cleanly", () => {
    const hydrated = hydrateWorldSiegeCamps({ [SAMPLE_CAMP.id]: SAMPLE_CAMP }, 1_700_000_100_000);
    expect(hydrated[SAMPLE_CAMP.id]?.phase).toBe("CAMP_BUILT");

    const declared: WorldSiegeCampState = {
      ...SAMPLE_CAMP,
      phase: "DECLARED_COUNTDOWN",
      declaredAtMs: 1_700_000_200_000,
      launchAtMs: 1_700_000_500_000,
    };
    const next = upsertWorldSiegeCampMap(hydrated, declared, 1_700_000_200_000);
    expect(next[SAMPLE_CAMP.id]?.phase).toBe("DECLARED_COUNTDOWN");
    expect(next[SAMPLE_CAMP.id]?.launchAtMs).toBe(1_700_000_500_000);
  });
});
