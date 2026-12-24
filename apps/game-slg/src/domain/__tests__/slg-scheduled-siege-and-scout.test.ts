import {
  createScheduledSiegeReservation,
  formatScheduledSiegeCountdown,
  getScheduledSiegeRemainingSec,
  isScheduledSiegeDue,
  resolveScoutDifficultyBadge,
  SCHEDULED_SIEGE_DELAY_PRESETS,
} from "../services/scheduled-siege-policy";

describe("토지 정찰 난이도 배지 & 예약 공성 도메인 정책", () => {
  test("승률과 미정찰 여부에 따라 5단계 난이도 배지를 정확히 분류한다", () => {
    expect(resolveScoutDifficultyBadge(92, true).tier).toBe("FOG");
    expect(resolveScoutDifficultyBadge(null, false).tier).toBe("FOG");
    expect(resolveScoutDifficultyBadge(88, false)).toEqual({
      tier: "EASY",
      label: "압도",
      shortHint: "손실 극소",
    });
    expect(resolveScoutDifficultyBadge(70, false).tier).toBe("FAVORABLE");
    expect(resolveScoutDifficultyBadge(52, false).tier).toBe("EVEN");
    expect(resolveScoutDifficultyBadge(31, false).tier).toBe("HARD");
  });

  test("예약 공성 생성, 카운트다운 MM:SS 포맷, 만료 판정이 정확히 동작한다", () => {
    expect(SCHEDULED_SIEGE_DELAY_PRESETS.map((p) => p.seconds)).toEqual([60, 180, 300, 600]);

    const nowMs = 1_700_000_000_000;
    const res = createScheduledSiegeReservation({
      targetQ: 12,
      targetR: 8,
      targetLabel: "낙양 버프성",
      squadId: "sq-1",
      squadName: "1군",
      delaySeconds: 180,
      nowMs,
      autoReturn: true,
      onRoad: true,
      distanceTiles: 4,
      routeLabel: "도로 우회",
      requiredStamina: 15,
    });

    expect(getScheduledSiegeRemainingSec(res, nowMs)).toBe(180);
    expect(formatScheduledSiegeCountdown(180)).toBe("03:00");
    expect(isScheduledSiegeDue(res, nowMs + 179_000)).toBe(false);
    expect(formatScheduledSiegeCountdown(getScheduledSiegeRemainingSec(res, nowMs + 125_000))).toBe("00:55");
    expect(isScheduledSiegeDue(res, nowMs + 180_000)).toBe(true);
  });
});
