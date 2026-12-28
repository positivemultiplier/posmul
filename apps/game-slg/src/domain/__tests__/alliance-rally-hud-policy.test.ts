import type { AllianceRallyEntity } from "../entities/game-models";
import {
  formatRallyCountdown,
  selectLiveHudRallies,
} from "../services/alliance-rally-hud-policy";

function makeRally(overrides: Partial<AllianceRallyEntity>): AllianceRallyEntity {
  return {
    id: "r-1",
    seasonId: "s-1",
    allianceId: "ally-1",
    allianceTag: "촉한",
    leaderPlayerId: "p-leader",
    leaderNickname: "유비",
    targetQ: 60,
    targetR: 60,
    targetName: "낙양",
    targetBossId: null,
    targetCityId: "city-luoyang",
    launchesAt: new Date(Date.UTC(2026, 11, 28, 12, 1, 0)).toISOString(),
    status: "GATHERING",
    totalTroops: 6000,
    memberCount: 2,
    memberPlayerIds: ["p-leader", "p-ally"],
    ...overrides,
  };
}

describe("alliance-rally-hud-policy (월드맵 동맹 집결 HUD 필터·정렬)", () => {
  const nowMs = Date.UTC(2026, 11, 28, 12, 0, 0);

  test("만료되었거나 GATHERING이 아닌 유령 집결은 제외한다", () => {
    const expired = makeRally({
      id: "r-expired",
      launchesAt: new Date(nowMs - 1000).toISOString(),
    });
    const launched = makeRally({
      id: "r-launched",
      status: "LAUNCHED",
      launchesAt: new Date(nowMs + 60_000).toISOString(),
    });
    const active = makeRally({
      id: "r-active",
      launchesAt: new Date(nowMs + 25_000).toISOString(),
    });

    const result = selectLiveHudRallies({
      activeRallies: [expired, launched, active],
      myAllianceId: "ally-1",
      myPlayerId: "p-me",
      nowMs,
    });

    expect(result).toHaveLength(1);
    expect(result[0]!.rally.id).toBe("r-active");
    expect(result[0]!.isUrgent).toBe(true);
    expect(result[0]!.formattedCountdown).toBe("00:25");
  });

  test("내 동맹 집결을 타 동맹보다 우선 정렬하고 참가 여부를 정확히 판별한다", () => {
    const otherRally = makeRally({
      id: "r-other",
      allianceId: "ally-2",
      allianceTag: "조위",
      launchesAt: new Date(nowMs + 20_000).toISOString(),
    });
    const myRally = makeRally({
      id: "r-mine",
      allianceId: "ally-1",
      launchesAt: new Date(nowMs + 95_000).toISOString(),
      memberPlayerIds: ["p-leader", "p-me"],
    });

    const result = selectLiveHudRallies({
      activeRallies: [otherRally, myRally],
      myAllianceId: "ally-1",
      myPlayerId: "p-me",
      nowMs,
    });

    expect(result).toHaveLength(2);
    expect(result[0]!.rally.id).toBe("r-mine");
    expect(result[0]!.isMyAlliance).toBe(true);
    expect(result[0]!.alreadyJoined).toBe(true);
    expect(result[0]!.formattedCountdown).toBe("01:35");
    expect(result[1]!.rally.id).toBe("r-other");
    expect(result[1]!.isMyAlliance).toBe(false);
  });

  test("카운트다운 포맷터는 0 이하를 00:00으로 안전하게 클램핑한다", () => {
    expect(formatRallyCountdown(-5)).toBe("00:00");
    expect(formatRallyCountdown(65)).toBe("01:05");
  });
});
