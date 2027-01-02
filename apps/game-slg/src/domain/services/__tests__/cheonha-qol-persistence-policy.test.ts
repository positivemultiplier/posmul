import {
  hydrateGachaRecruitSettings,
  hydrateScheduledTileSieges,
  MAX_SCHEDULED_TILE_SIEGES,
  removeScheduledTileSiege,
  upsertScheduledTileSiege,
} from "../cheonha-qol-persistence-policy";
import type { ScheduledSiegeReservation } from "../scheduled-siege-policy";

function makeReservation(q: number, r: number): ScheduledSiegeReservation {
  return {
    id: `siege-${q}-${r}`,
    targetQ: q,
    targetR: r,
    targetLabel: `농지 Lv.5`,
    squadId: "sq-1",
    squadName: "제1군단",
    launchAtMs: Date.parse("2027-01-02T12:00:00Z"),
    autoReturn: true,
    onRoad: true,
    distanceTiles: 4,
    routeLabel: "도로 우회",
    requiredStamina: 20,
  };
}

describe("cheonha-qol-persistence-policy (MOD-24)", () => {
  it("upserts, removes, and enforces max cap on scheduled tile sieges", () => {
    let map = hydrateScheduledTileSieges(null);
    for (let i = 0; i < MAX_SCHEDULED_TILE_SIEGES; i += 1) {
      const res = upsertScheduledTileSiege(map, `${i},0`, makeReservation(i, 0));
      expect(res.ok).toBe(true);
      if (res.ok) map = res.nextMap;
    }

    const overflow = upsertScheduledTileSiege(map, "99,99", makeReservation(99, 99));
    expect(overflow.ok).toBe(false);

    // Updating an existing key is allowed even at cap
    const updateExisting = upsertScheduledTileSiege(map, "0,0", makeReservation(0, 0));
    expect(updateExisting.ok).toBe(true);

    const removed = removeScheduledTileSiege(map, "0,0");
    expect(removed["0,0"]).toBeUndefined();
    expect(Object.keys(removed).length).toBe(MAX_SCHEDULED_TILE_SIEGES - 1);
  });

  it("hydrates gacha recruit settings with safe defaults", () => {
    expect(hydrateGachaRecruitSettings(null)).toEqual({
      autoDismantle3Star: false,
      autoDismantle4Star: false,
      autoPromoteDuplicates: true,
    });
    expect(
      hydrateGachaRecruitSettings({
        autoDismantle3Star: true,
        autoDismantle4Star: false,
        autoPromoteDuplicates: false,
      })
    ).toEqual({
      autoDismantle3Star: true,
      autoDismantle4Star: false,
      autoPromoteDuplicates: false,
    });
  });
});
