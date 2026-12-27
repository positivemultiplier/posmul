import { BGM_TRACK_META, resolveSceneBgmMode } from "../services/bgm-context-policy";

describe("bgm-context-policy", () => {
  it("maps calm interior modals to CALM BGM", () => {
    expect(
      resolveSceneBgmMode({
        modal: "CASTLE",
        hasActiveCombat: false,
        isSiegeOpen: false,
        seasonDay: 1,
      })
    ).toBe("CALM");

    expect(
      resolveSceneBgmMode({
        modal: "TAVERN",
        hasActiveCombat: false,
        isSiegeOpen: false,
        seasonDay: 2,
      })
    ).toBe("CALM");
  });

  it("maps combat/expedition/siege states to WAR on Day 1-2 and LAST_STAND on Day 3+", () => {
    expect(
      resolveSceneBgmMode({
        modal: "NONE",
        hasActiveCombat: true,
        isSiegeOpen: false,
        seasonDay: 2,
      })
    ).toBe("WAR");

    expect(
      resolveSceneBgmMode({
        modal: "EXPEDITION",
        hasActiveCombat: false,
        isSiegeOpen: false,
        seasonDay: 3,
      })
    ).toBe("LAST_STAND");

    expect(
      resolveSceneBgmMode({
        modal: "CASTLE",
        hasActiveCombat: false,
        isSiegeOpen: true,
        seasonDay: 1,
      })
    ).toBe("WAR");
  });

  it("maps default world map to PEACE on Day 1-2 and LAST_STAND on Day 3+", () => {
    expect(
      resolveSceneBgmMode({
        modal: "NONE",
        hasActiveCombat: false,
        isSiegeOpen: false,
        seasonDay: 1,
      })
    ).toBe("PEACE");

    expect(
      resolveSceneBgmMode({
        modal: "NONE",
        hasActiveCombat: false,
        isSiegeOpen: false,
        seasonDay: 3,
      })
    ).toBe("LAST_STAND");
  });

  it("exposes metadata for every BGM track mode", () => {
    expect(BGM_TRACK_META.PEACE.shortLabel).toBeTruthy();
    expect(BGM_TRACK_META.WAR.shortLabel).toBeTruthy();
    expect(BGM_TRACK_META.CALM.shortLabel).toBeTruthy();
    expect(BGM_TRACK_META.LAST_STAND.shortLabel).toBeTruthy();
    expect(BGM_TRACK_META.OFF.shortLabel).toBe("BGM OFF");
  });
});
