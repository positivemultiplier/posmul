import {
  hydrateServerCosmeticsLoadout,
  serializeServerCosmeticsLoadout,
} from "../cheonha-cosmetics-persistence-policy";
import { createDefaultCosmeticsLoadout } from "../cosmetics-catalog";

describe("cheonha-cosmetics-persistence-policy (MOD-28)", () => {
  it("falls back to default loadout on null or invalid payload", () => {
    const def = createDefaultCosmeticsLoadout();
    expect(hydrateServerCosmeticsLoadout(null)).toEqual(def);
    expect(hydrateServerCosmeticsLoadout("bad-value")).toEqual(def);
  });

  it("preserves valid cosmetic IDs and strips unknown IDs on serialize/hydrate", () => {
    const serialized = serializeServerCosmeticsLoadout({
      castleSkinId: "castle-default",
      marchFlagId: "flag-default",
      defaultMarchLineId: "line-default",
      defaultKillStreakId: "streak-default",
      bySquadSlot: {
        1: { marchLineId: "line-default", killStreakId: "streak-default" },
        99: { marchLineId: "INVALID_ID" as never },
      },
    });
    const hydrated = hydrateServerCosmeticsLoadout(serialized);
    expect(hydrated.castleSkinId).toBe("castle-default");
    expect(hydrated.marchFlagId).toBe("flag-default");
    expect(hydrated.bySquadSlot[1]?.marchLineId).toBe("line-default");
    expect(hydrated.bySquadSlot[99]).toBeUndefined();
  });
});
