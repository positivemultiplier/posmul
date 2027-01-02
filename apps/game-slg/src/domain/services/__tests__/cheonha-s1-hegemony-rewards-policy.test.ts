import {
  evaluateS1CityFirstCaptureClaim,
  hydrateS1CityFirstCaptureClaimed,
} from "../cheonha-s1-hegemony-rewards-policy";
import { OFFICIAL_S1_CITY_REWARDS } from "../cheongyeol-siege-hegemony";

describe("cheonha-s1-hegemony-rewards-policy (MOD-26)", () => {
  it("hydrates only valid S1 city IDs and enforces unlock thresholds", () => {
    const hydrated = hydrateS1CityFirstCaptureClaimed(["s1-county-4", "invalid-id", "s1-county-4"]);
    expect(hydrated).toEqual(["s1-county-4"]);

    const locked = evaluateS1CityFirstCaptureClaim({
      claimedIds: [],
      citySpecId: "s1-county-4",
      alliedCityCount: 0,
      ownedTileCount: 1,
      capitalOwned: false,
    });
    expect(locked.ok).toBe(false);

    const unlocked = evaluateS1CityFirstCaptureClaim({
      claimedIds: [],
      citySpecId: "s1-county-4",
      alliedCityCount: 0,
      ownedTileCount: 4,
      capitalOwned: false,
    });
    expect(unlocked.ok).toBe(true);
    if (!unlocked.ok) return;
    expect(unlocked.goldReward).toBe(550); // 50 + 10,000/20
    expect(unlocked.tacticPointsReward).toBe(30); // 2 * 15
    expect(unlocked.meritReward).toBe(50);
    expect(unlocked.nextClaimedIds).toContain("s1-county-4");

    const dup = evaluateS1CityFirstCaptureClaim({
      claimedIds: unlocked.nextClaimedIds,
      citySpecId: "s1-county-4",
      alliedCityCount: 1,
      ownedTileCount: 10,
      capitalOwned: false,
    });
    expect(dup.ok).toBe(false);
  });

  it("requires Luoyang capital capture for Lv.20 capital reward", () => {
    const luoyang = OFFICIAL_S1_CITY_REWARDS.find((c) => c.level === 20);
    expect(luoyang).toBeDefined();
    if (!luoyang) return;

    const blocked = evaluateS1CityFirstCaptureClaim({
      claimedIds: [],
      citySpecId: luoyang.id,
      alliedCityCount: 5,
      ownedTileCount: 40,
      capitalOwned: false,
    });
    expect(blocked.ok).toBe(false);

    const ok = evaluateS1CityFirstCaptureClaim({
      claimedIds: [],
      citySpecId: luoyang.id,
      alliedCityCount: 5,
      ownedTileCount: 40,
      capitalOwned: true,
    });
    expect(ok.ok).toBe(true);
  });
});
