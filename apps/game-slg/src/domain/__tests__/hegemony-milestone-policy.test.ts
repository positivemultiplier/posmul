import {
  summarizeEndgameHegemonyProgress,
  type HegemonyCitySnapshot,
} from "../services/hegemony-milestone-policy";

function makeCity(
  overrides: Partial<HegemonyCitySnapshot> = {}
): HegemonyCitySnapshot {
  return {
    id: "city-1",
    code: "XUCHANG",
    name: "허창",
    tier: 2,
    ownerPlayerId: null,
    ownerAllianceId: null,
    status: "OPEN",
    ...overrides,
  };
}

describe("summarizeEndgameHegemonyProgress", () => {
  it("점령 성채가 없으면 PIONEER_CITIES 단계와 첫 성채 공략 목표를 반환한다", () => {
    const summary = summarizeEndgameHegemonyProgress({
      playerId: "p-1",
      playerAllianceId: "ally-1",
      cities: [
        makeCity({ id: "c-1", name: "허창", tier: 2 }),
        makeCity({ id: "c-2", code: "LUOYANG", name: "낙양", tier: 3 }),
      ],
      ownedTileCount: 14,
    });

    expect(summary.phase).toBe("PIONEER_CITIES");
    expect(summary.alliedCityCount).toBe(0);
    expect(summary.capitalOwned).toBe(false);
    expect(summary.badgeLabel).toBe("영토 14칸 · 성채 0");
    expect(summary.nextGoalLabel).toContain("관문·거점 성채");
    expect(summary.tone).toBe("sky");
  });

  it("본인 또는 동맹원이 일반 성채를 점령하면 SIEGE_CAPITAL 단계로 전환한다", () => {
    const summary = summarizeEndgameHegemonyProgress({
      playerId: "p-1",
      playerAllianceId: "ally-1",
      cities: [
        makeCity({
          id: "c-1",
          name: "허창",
          tier: 2,
          ownerPlayerId: "p-ally-member",
          ownerAllianceId: "ally-1",
          status: "HOLDING",
        }),
        makeCity({ id: "c-2", code: "LUOYANG", name: "낙양", tier: 3 }),
      ],
      ownedTileCount: 22,
    });

    expect(summary.phase).toBe("SIEGE_CAPITAL");
    expect(summary.alliedCityCount).toBe(1);
    expect(summary.badgeLabel).toBe("성채 1/2");
    expect(summary.nextGoalLabel).toBe("사예·낙양 패권 도전");
    expect(summary.tone).toBe("amber");
  });

  it("낙양을 HOLDING 상태로 점령 중이면 CAPITAL_CONQUERED(수성중)을 반환한다", () => {
    const summary = summarizeEndgameHegemonyProgress({
      playerId: "p-1",
      playerAllianceId: "ally-1",
      cities: [
        makeCity({
          id: "c-2",
          code: "LUOYANG",
          name: "낙양",
          tier: 3,
          ownerPlayerId: "p-1",
          ownerAllianceId: "ally-1",
          status: "HOLDING",
        }),
      ],
      ownedTileCount: 30,
    });

    expect(summary.phase).toBe("CAPITAL_CONQUERED");
    expect(summary.capitalOwned).toBe(true);
    expect(summary.badgeLabel).toBe("낙양 수성중");
    expect(summary.tone).toBe("emerald");
  });

  it("낙양이 DONATED 확정 상태면 낙양 제패 배지를 반환한다", () => {
    const summary = summarizeEndgameHegemonyProgress({
      playerId: "p-1",
      playerAllianceId: null,
      cities: [
        makeCity({
          id: "c-2",
          code: "LUOYANG",
          name: "낙양",
          tier: 3,
          ownerPlayerId: "p-1",
          ownerAllianceId: null,
          status: "DONATED",
        }),
      ],
      ownedTileCount: 35,
    });

    expect(summary.phase).toBe("CAPITAL_CONQUERED");
    expect(summary.badgeLabel).toBe("낙양 제패");
    expect(summary.tone).toBe("emerald");
  });

  it("적군이 낙양을 점령 중이면 아군 제패로 오판하지 않는다", () => {
    const summary = summarizeEndgameHegemonyProgress({
      playerId: "p-1",
      playerAllianceId: "ally-1",
      cities: [
        makeCity({
          id: "c-2",
          code: "LUOYANG",
          name: "낙양",
          tier: 3,
          ownerPlayerId: "enemy-99",
          ownerAllianceId: "ally-enemy",
          status: "HOLDING",
        }),
      ],
      ownedTileCount: 18,
    });

    expect(summary.phase).toBe("PIONEER_CITIES");
    expect(summary.capitalOwned).toBe(false);
    expect(summary.alliedCityCount).toBe(0);
  });
});
