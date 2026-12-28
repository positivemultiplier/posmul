import {
  collectFriendlyVisionSources,
  computeTileFogOpacity,
  filterVisionSourcesForBounds,
} from "../fog-of-war-overlay";

describe("fog-of-war-overlay (sanguo-slg WispyFog port)", () => {
  const myPlayer = { id: "p1", allianceId: "ally-1", homeQ: 10, homeR: 10 };

  it("clears fog completely around home castle, owned tiles, and active marches", () => {
    const sources = collectFriendlyVisionSources({
      tiles: [{ q: 14, r: 10, ownerPlayerId: "p1", ownerAllianceId: "ally-1" }],
      cities: [],
      activeMarches: [{ playerId: "p1", originQ: 10, originR: 10, targetQ: 20, targetR: 20 }],
      myPlayer,
    });

    // 주성 인근은 완전 시야 확보
    expect(computeTileFogOpacity(10, 10, sources)).toBe(0);
    expect(computeTileFogOpacity(14, 10, sources)).toBe(0);
    // 행군 목표 타일 시야 확보
    expect(computeTileFogOpacity(20, 20, sources)).toBe(0);
    // 먼 미개척 타일은 운무(fog = 1)
    expect(computeTileFogOpacity(45, 45, sources)).toBe(1);
  });

  it("feathers fog opacity smoothly at the edge of vision", () => {
    const sources = [{ q: 10, r: 10, radius: 4 }];
    const edgeAlpha = computeTileFogOpacity(15, 10, sources); // dist=5, radius=4 -> feather ~0.55
    expect(edgeAlpha).toBeGreaterThan(0);
    expect(edgeAlpha).toBeLessThan(1);
  });

  it("returns full fog (1) when no vision sources overlap the viewport bounds", () => {
    expect(computeTileFogOpacity(80, 80, [])).toBe(1);
  });

  it("filters out far-offscreen vision sources before per-tile fog checks", () => {
    const filtered = filterVisionSourcesForBounds({
      sources: [
        { q: 10, r: 10, radius: 3.4 },
        { q: 110, r: 110, radius: 3.4 },
      ],
      hexSize: 44,
      minX: -400,
      maxX: 400,
      minY: 0,
      maxY: 900,
    });
    expect(filtered).toHaveLength(1);
    expect(filtered[0]?.q).toBe(10);
  });
});
