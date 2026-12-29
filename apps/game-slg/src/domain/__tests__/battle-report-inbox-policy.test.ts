import type {
  BattleReportEntity,
  BattleRoundLog,
} from "../entities/game-models";
import {
  classifyBattleReportCategory,
  extractBestTurnHighlight,
  extractUniqueReportCoords,
  filterBattleReports,
  formatBattleReportTime,
  groupConsecutiveBattleReports,
  sortBattleReportsChronologically,
} from "../services/battle-report-inbox-policy";

function makeReport(
  overrides: Partial<BattleReportEntity> & { readonly id: string }
): BattleReportEntity {
  return {
    attackerPlayerId: "player-1",
    defenderPlayerId: null,
    targetQ: 10,
    targetR: 20,
    cityId: null,
    outcome: "VICTORY",
    attackerLosses: 120,
    defenderLosses: 600,
    siegeDamage: 0,
    rounds: [],
    summary: "10,20 Lv.3 농지 점령 승리",
    telemetry: null,
    createdAt: "2026-12-30T02:30:00.000Z",
    ...overrides,
  };
}

function makeRound(
  overrides: Partial<BattleRoundLog>
): BattleRoundLog {
  return {
    round: 1,
    actor: "ATTACKER",
    generalName: "조운",
    damage: 320,
    healed: 0,
    skillTriggered: null,
    attackerTroopsAfter: 2800,
    defenderTroopsAfter: 1900,
    note: "조운의 일반 공격",
    ...overrides,
  };
}

describe("battle-report-inbox-policy (MOD-04)", () => {
  it("sorts battle reports newest-first and formats timestamps safely", () => {
    const unsorted = [
      makeReport({ id: "old", createdAt: "2026-12-30T01:00:00.000Z" }),
      makeReport({ id: "invalid", createdAt: "not-a-date" }),
      makeReport({ id: "newest", createdAt: "2026-12-30T03:15:42.000Z" }),
      makeReport({ id: "mid", createdAt: "2026-12-30T02:10:05.000Z" }),
    ];

    expect(sortBattleReportsChronologically(unsorted).map((r) => r.id)).toEqual([
      "newest",
      "mid",
      "old",
      "invalid",
    ]);
    expect(formatBattleReportTime("2026-12-30T03:15:42.000Z")).toMatch(
      /^\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/
    );
    expect(formatBattleReportTime("invalid-date")).toBe("시간 미상");
  });

  it("classifies neutral/NPC battles as PIONEER and player battles as PVP", () => {
    expect(
      classifyBattleReportCategory(makeReport({ id: "r1", defenderPlayerId: null }))
    ).toBe("PIONEER");
    expect(
      classifyBattleReportCategory(makeReport({ id: "r2", defenderPlayerId: "player-2" }))
    ).toBe("PVP");
  });

  it("extracts unique coordinates sorted by report count descending", () => {
    const reports = [
      makeReport({ id: "r1", targetQ: 8, targetR: 14 }),
      makeReport({ id: "r2", targetQ: 12, targetR: 15 }),
      makeReport({ id: "r3", targetQ: 12, targetR: 15 }),
      makeReport({ id: "r4", targetQ: 5, targetR: 9 }),
    ];
    const coords = extractUniqueReportCoords(reports);
    expect(coords).toEqual([
      { q: 12, r: 15, key: "12,15", count: 2 },
      { q: 5, r: 9, key: "5,9", count: 1 },
      { q: 8, r: 14, key: "8,14", count: 1 },
    ]);
  });

  it("filters by category, coordinate, search query, and starredIds in chronological order", () => {
    const reports = [
      makeReport({
        id: "pioneer-old",
        defenderPlayerId: null,
        targetQ: 8,
        targetR: 15,
        summary: "Lv.4 철광 개척 승리",
        createdAt: "2026-12-30T01:00:00.000Z",
      }),
      makeReport({
        id: "pvp-1",
        defenderPlayerId: "enemy-9",
        targetQ: 8,
        targetR: 15,
        summary: "동탁군 선봉대 교전 승리",
        createdAt: "2026-12-30T02:00:00.000Z",
      }),
      makeReport({
        id: "pioneer-new",
        defenderPlayerId: null,
        targetQ: 20,
        targetR: 25,
        summary: "Lv.5 목재소 개척 무승부",
        createdAt: "2026-12-30T03:00:00.000Z",
      }),
    ];

    expect(
      filterBattleReports({
        reports,
        category: "PIONEER",
        coordFilter: null,
        searchQuery: "",
        starredIds: new Set(),
      }).map((r) => r.id)
    ).toEqual(["pioneer-new", "pioneer-old"]);

    expect(
      filterBattleReports({
        reports,
        category: "PVP",
        coordFilter: { q: 8, r: 15 },
        searchQuery: "동탁",
        starredIds: new Set(),
      }).map((r) => r.id)
    ).toEqual(["pvp-1"]);

    expect(
      filterBattleReports({
        reports,
        category: "STARRED",
        coordFilter: null,
        searchQuery: "",
        starredIds: new Set(["pioneer-new"]),
      }).map((r) => r.id)
    ).toEqual(["pioneer-new"]);
  });

  it("auto-sorts and groups consecutive reports at the same coord within 10 minutes", () => {
    const reports = [
      makeReport({
        id: "b2",
        targetQ: 8,
        targetR: 15,
        createdAt: "2026-12-30T02:32:00.000Z",
      }),
      makeReport({
        id: "b3",
        targetQ: 8,
        targetR: 15,
        createdAt: "2026-12-30T02:35:00.000Z",
      }),
      makeReport({
        id: "b1-old",
        targetQ: 8,
        targetR: 15,
        createdAt: "2026-12-30T02:00:00.000Z",
      }),
      makeReport({
        id: "other-coord",
        targetQ: 9,
        targetR: 15,
        createdAt: "2026-12-30T01:59:00.000Z",
      }),
    ];

    const groups = groupConsecutiveBattleReports(reports);
    expect(groups).toHaveLength(3);
    expect(groups[0]?.isChain).toBe(true);
    expect(groups[0]?.primary.id).toBe("b3");
    expect(groups[0]?.reports.map((r) => r.id)).toEqual(["b3", "b2"]);
    expect(groups[1]?.isChain).toBe(false);
    expect(groups[1]?.primary.id).toBe("b1-old");
    expect(groups[2]?.primary.id).toBe("other-coord");
  });

  it("extracts the highest-impact battle turn highlight and returns null for empty logs", () => {
    expect(extractBestTurnHighlight([])).toBeNull();

    const rounds: BattleRoundLog[] = [
      makeRound({ round: 0, generalName: "제갈량", damage: 0, healed: 0, skillTriggered: "팔진도" }),
      makeRound({ round: 1, generalName: "조운", damage: 410, skillTriggered: "일신시담" }),
      makeRound({
        round: 2,
        actor: "ATTACKER",
        generalName: "여포",
        damage: 1420,
        skillTriggered: "천하무쌍",
        note: "여포가 천하무쌍으로 적군을 일격에 궤멸!",
      }),
      makeRound({ round: 3, actor: "DEFENDER", generalName: "화웅", damage: 550 }),
    ];

    const best = extractBestTurnHighlight(rounds);
    expect(best).not.toBeNull();
    expect(best?.stepIdx).toBe(2);
    expect(best?.round).toBe(2);
    expect(best?.generalName).toBe("여포");
    expect(best?.skillName).toBe("천하무쌍");
    expect(best?.damage).toBe(1420);
  });
});
