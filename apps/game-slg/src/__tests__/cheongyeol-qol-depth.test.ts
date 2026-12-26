import {
  buildAutoPaveRouteSummary,
  buildAutoPaveWaypoints,
  computeBattleInboxMetrics,
  diagnoseBattleReport,
  findSmartResourceTile,
  getTroopCounterMatrixBrief,
  planAutoReplenishAllSquads,
  planCastleAffairsDelegation,
  swapGeneralLevelsZeroLoss,
} from "@/domain/services/cheongyeol-qol-depth";

describe("cheongyeol-qol-depth (천하결전 감부 편의성·깊이)", () => {
  it("원클릭 일괄 보충이 IDLE 부대의 부족 병력을 예비병에서 정확히 충원한다", () => {
    const plan = planAutoReplenishAllSquads(
      [
        { id: "sq-1", name: "제1군", status: "IDLE", troopsCount: 1200, maxTroops: 2000 },
        { id: "sq-2", name: "제2군", status: "MARCHING", troopsCount: 800, maxTroops: 2000 },
        { id: "sq-3", name: "제3군", status: "IDLE", troopsCount: 1500, maxTroops: 2000 },
      ],
      1000
    );
    expect(plan.totalAdded).toBe(1000);
    expect(plan.remainingReserve).toBe(0);
    expect(plan.filledSquadCount).toBe(2);
    expect(plan.updatedSquads[0]?.troopsCount).toBe(2000);
    expect(plan.updatedSquads[1]?.troopsCount).toBe(800);
    expect(plan.updatedSquads[2]?.troopsCount).toBe(1700);
  });

  it("무장 레벨 무손실 치환이 두 무장의 레벨과 경험치를 손실 없이 교환한다", () => {
    const res = swapGeneralLevelsZeroLoss(
      [
        { id: "pg-1", level: 28, exp: 4200, stamina: 140, general: { name: "관우" } },
        { id: "pg-2", level: 1, exp: 0, stamina: 200, general: { name: "손상향" } },
      ],
      "pg-1",
      "pg-2"
    );
    expect(res.ok).toBe(true);
    expect(res.nextGenerals[0]?.level).toBe(1);
    expect(res.nextGenerals[0]?.exp).toBe(0);
    expect(res.nextGenerals[1]?.level).toBe(28);
    expect(res.nextGenerals[1]?.exp).toBe(4200);
  });

  it("자동 길뚫기 분석이 압도(체력 0) 무료 구간과 예상 소요 시간을 계산한다", () => {
    const route = buildAutoPaveRouteSummary({
      fromQ: 16,
      fromR: 102,
      targetQ: 19,
      targetR: 101,
      squadPower: 2400,
      targetDefenderPower: 1800,
      intermediateDefenderPower: 450,
    });
    expect(route.distanceSteps).toBe(4);
    expect(route.freeStaminaSteps).toBe(3);
    expect(route.totalStaminaCost).toBe(20);
  });

  it("자동 길뚫기 경유지 생성기가 최단 경로와 maxSteps 절단을 정확히 계산한다", () => {
    const shortPlan = buildAutoPaveWaypoints({ fromQ: 10, fromR: 10, targetQ: 12, targetR: 11, maxSteps: 5 });
    expect(shortPlan.totalSteps).toBe(3);
    expect(shortPlan.truncated).toBe(false);
    expect(shortPlan.waypoints[shortPlan.waypoints.length - 1]).toEqual({ q: 12, r: 11, stepIndex: 3 });

    const longPlan = buildAutoPaveWaypoints({ fromQ: 10, fromR: 10, targetQ: 20, targetR: 10, maxSteps: 5 });
    expect(longPlan.totalSteps).toBe(10);
    expect(longPlan.truncated).toBe(true);
    expect(longPlan.waypoints).toHaveLength(5);
  });

  it("전보 자동 진단이 압승·신승·패배(역상성) 케이스별 등급과 행동 제안을 정확히 분류한다", () => {
    const winS = diagnoseBattleReport({
      outcome: "VICTORY",
      attackerLosses: 120,
      defenderLosses: 600,
      summary: "병종 상성 우위 적중! 자원지 점령 성공",
    });
    expect(winS.grade).toBe("압승 (S)");
    expect(winS.actionKind).toBe("KEEP_PUSHING");

    const defeat = diagnoseBattleReport({
      outcome: "DEFEAT",
      attackerLosses: 800,
      defenderLosses: 300,
      summary: "기병 대 창병 역상성 페널티로 패배",
    });
    expect(defeat.grade).toBe("전손 주의 (D)");
    expect(defeat.causeLabel).toContain("역상성");
    expect(defeat.actionKind).toBe("OPEN_SQUAD_TRAINING");
  });

  it("내성 원클릭 정무 위임이 부상병 치료 > 대전 > 병영 > 창고 우선순위로 행동을 선택하고 4병종 상성을 반환한다", () => {
    const healFirst = planCastleAffairsDelegation({
      woundedTroops: 320,
      hasActiveUpgrade: false,
      buildings: [{ key: "hall", name: "대전", level: 2, maxLevel: 10, affordable: true }],
      reserveTroops: 500,
      canRecruit: true,
    });
    expect(healFirst.actionKind).toBe("HEAL_WOUNDED");

    const hallFirst = planCastleAffairsDelegation({
      woundedTroops: 0,
      hasActiveUpgrade: false,
      buildings: [
        { key: "market", name: "시장", level: 1, maxLevel: 10, affordable: true },
        { key: "barracks", name: "병영", level: 2, maxLevel: 10, affordable: true },
        { key: "hall", name: "대전", level: 2, maxLevel: 10, affordable: true },
      ],
      reserveTroops: 4000,
      canRecruit: true,
    });
    expect(hallFirst.actionKind).toBe("UPGRADE_BUILDING");
    expect(hallFirst.targetBuildingKey).toBe("hall");

    const spearBrief = getTroopCounterMatrixBrief("SPEAR");
    expect(spearBrief.strongAgainst).toContain("기병");
    expect(spearBrief.weakAgainst).toContain("궁병");
  });

  it("스마트 자원지 탐색기가 부족 자원을 자동 선별하고 전멸 방지 안전 레벨 타일을 우선 반환한다", () => {
    const res = findSmartResourceTile({
      tiles: [
        { q: 17, r: 102, terrain: "IRON", level: 9, ownerPlayerId: null },
        { q: 19, r: 102, terrain: "IRON", level: 3, ownerPlayerId: null },
        { q: 17, r: 101, terrain: "FOREST", level: 2, ownerPlayerId: null },
      ],
      homeQ: 16,
      homeR: 102,
      resources: { wood: 50000, iron: 12000, stone: 48000, food: 49000 },
      preferredResource: "AUTO",
      squadTroops: 1000,
    });
    expect(res.found).toBe(true);
    expect(res.targetResource).toBe("IRON");
    expect(res.tile?.q).toBe(19);
    expect(res.tile?.level).toBe(3);
  });

  it("전보함 연승·승률·총 격파 지표가 연참과 최장 연승을 정확히 계산한다", () => {
    const empty = computeBattleInboxMetrics([]);
    expect(empty.total).toBe(0);
    expect(empty.winRatePct).toBe(0);

    const activeStreak = computeBattleInboxMetrics([
      { outcome: "VICTORY", attackerLosses: 100, defenderLosses: 900 },
      { outcome: "VICTORY", attackerLosses: 150, defenderLosses: 800 },
      { outcome: "DEFEAT", attackerLosses: 500, defenderLosses: 200 },
    ]);
    expect(activeStreak.currentWinStreak).toBe(2);
    expect(activeStreak.maxWinStreak).toBe(2);
    expect(activeStreak.wins).toBe(2);
    expect(activeStreak.lossesOrDraws).toBe(1);
    expect(activeStreak.winRatePct).toBe(67);
    expect(activeStreak.totalKills).toBe(1900);
    expect(activeStreak.streakBannerLabel).toContain("2연참");
  });
});
