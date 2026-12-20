import {
  aggregateRoleContributions,
  canRolePerformAction,
  createInitialClubRoster,
  evaluateOfficerLogisticsImpact,
} from "../services/alliance-role-merc.service";
import {
  calculateOvertimeBuffAmplificationPct,
  OVERTIME_BUFF_MAX_PCT,
  resolveSeason3DayTimeline,
} from "../services/season-3day-timeline.service";
import {
  calculatePersonalSeasonReward,
  createInitialCoreSiegeState,
  estimateCoreSiegeWallDamage,
  executeCoreCitySiegeAttack,
  PERSONAL_SEASON_PMP_CAP,
} from "../services/siege-donation-ledger.service";

describe("Phase C: 72시간 3일천하 타임라인 & 연장전 버프 증폭", () => {
  it("Day 1(0~24h) → Day 2(24~48h) → Day 3(48~72h) → 연장전(72h+) 페이즈 전이를 정확히 판정한다", () => {
    const d1 = resolveSeason3DayTimeline({ elapsedHours: 10 });
    expect(d1.phase).toBe("DAY_1_EXPANSION");
    expect(d1.spec.coreSiegeUnlocked).toBe(false);
    expect(d1.expectedCitiesAdvanced).toBe(5);

    const d2 = resolveSeason3DayTimeline({ elapsedHours: 36 });
    expect(d2.phase).toBe("DAY_2_WARFARE");
    expect(d2.spec.coreSiegeUnlocked).toBe(false);

    const d3 = resolveSeason3DayTimeline({ elapsedHours: 60 });
    expect(d3.phase).toBe("DAY_3_SIEGE");
    expect(d3.spec.coreSiegeUnlocked).toBe(true);
    expect(d3.overtimeBuffAmpPct).toBe(0);

    // 72시간 초과 + 미함락 → 연장전 자동 돌입 & 시간당 +3% 증폭
    const ot4 = resolveSeason3DayTimeline({ elapsedHours: 76, coreCityCaptured: false });
    expect(ot4.phase).toBe("OVERTIME_ARENA");
    expect(ot4.spec.arenaTiebreakerActive).toBe(true);
    expect(ot4.overtimeBuffAmpPct).toBe(12);

    // 72시간 초과 + 함락 완료 시에도 연장전 페이즈 및 증폭 수치(+12%)가 Day 3으로 되돌아가지 않고 일관 유지!
    const otCaptured = resolveSeason3DayTimeline({ elapsedHours: 76, coreCityCaptured: true });
    expect(otCaptured.phase).toBe("OVERTIME_ARENA");
    expect(otCaptured.overtimeBuffAmpPct).toBe(12);
    expect(otCaptured.coreCityCaptured).toBe(true);

    // 최대 +24% 상한 검증
    expect(calculateOvertimeBuffAmplificationPct(90)).toBe(OVERTIME_BUFF_MAX_PCT);
  });
});

describe("Phase C: 연맹 구단·용병 역할 권한 & 무과금 관료 페널티", () => {
  it("관료 보급 끊김(-20%)과 공병 미투입(-70% 성벽 피해) 페널티를 정확히 계산한다", () => {
    const full = evaluateOfficerLogisticsImpact({ supplyActive: true, engineersDeployed: true });
    expect(full.moraleAttackMult).toBe(1.0);
    expect(full.siegeWallDamageMult).toBe(1.0);

    const noSupply = evaluateOfficerLogisticsImpact({
      supplyActive: false,
      engineersDeployed: true,
    });
    expect(noSupply.moraleAttackMult).toBe(0.8);
    expect(noSupply.moraleAttackPenaltyPct).toBe(-20);

    const noEngineers = evaluateOfficerLogisticsImpact({
      supplyActive: true,
      engineersDeployed: false,
    });
    expect(noEngineers.siegeWallDamageMult).toBe(0.3);
    expect(noEngineers.siegeWallPenaltyPct).toBe(-70);

    // 실제 공성 피해 공식에 둘 다 반영되는지 검증
    const fullDmg = estimateCoreSiegeWallDamage({
      baseSiegePower: 1000,
      logistics: { supplyActive: true, engineersDeployed: true },
    }).finalDamage;
    const bothOffDmg = estimateCoreSiegeWallDamage({
      baseSiegePower: 1000,
      logistics: { supplyActive: false, engineersDeployed: false },
    }).finalDamage;
    expect(fullDmg).toBe(1000);
    expect(bothOffDmg).toBe(240); // 1000 * 0.8 * 0.3
  });

  it("총사령관·군단장·선봉장·관료 역할별 권한과 기여도 집계를 검증한다", () => {
    expect(canRolePerformAction("SUPREME_COMMANDER", "DEPLOY_FLEX_ALLIANCE").ok).toBe(true);
    expect(canRolePerformAction("CORPS_LEADER", "DEPLOY_FLEX_ALLIANCE").ok).toBe(false);
    expect(canRolePerformAction("CORPS_LEADER", "ISSUE_LANE_RALLY").ok).toBe(true);
    expect(canRolePerformAction("VANGUARD_CAPTAIN", "FIGHT_ARENA_REPRESENTATIVE").ok).toBe(true);
    expect(canRolePerformAction("VANGUARD_CAPTAIN", "SCOUT_HIDDEN_ALLIANCE").ok).toBe(false);
    expect(canRolePerformAction("OFFICER", "SCOUT_HIDDEN_ALLIANCE").ok).toBe(true);
    expect(canRolePerformAction("OFFICER", "OPERATE_SIEGE_ENGINEERS").ok).toBe(true);

    const roster = createInitialClubRoster("테스트주군");
    const agg = aggregateRoleContributions(roster);
    expect(agg.topVanguard?.role).toBe("VANGUARD_CAPTAIN");
    expect(agg.topOfficer?.role).toBe("OFFICER");
    expect(agg.totalMerit).toBeGreaterThan(0);
    expect(agg.totalLogistics).toBeGreaterThan(0);
  });
});

describe("Phase C: 핵심성 공성 & 기부 약정 원장 & 경제 헌법(PMC=0 / PMP 상한)", () => {
  it("Day 1~2 공성을 차단하고, Day 3 핵심성 함락 시 기부 약정 원장 확정 및 PMC=0·PMP 상한을 보장한다", () => {
    let siege = createInitialCoreSiegeState();

    // Day 2에서는 핵심성 공성 차단
    const tooEarly = executeCoreCitySiegeAttack({
      siegeState: siege,
      elapsedHours: 36,
      attackerSide: "BLUE",
      baseSiegePower: 3000,
      logistics: { supplyActive: true, engineersDeployed: true },
      seasonNumber: 1,
      seasonCode: "S1-3LANE",
      mvpVanguardName: "연무용병·천하무쌍",
      mvpOfficerName: "목우유마·보급관",
      nowIso: "2026-12-21T05:00:00Z",
    });
    expect(tooEarly.ok).toBe(false);

    // Day 3에서 4회 타격(총 12,000 >= 10,000)으로 함락 유도
    let finalRes = tooEarly;
    for (let i = 0; i < 4; i++) {
      finalRes = executeCoreCitySiegeAttack({
        siegeState: siege,
        elapsedHours: 60,
        attackerSide: "BLUE",
        baseSiegePower: 3000,
        logistics: { supplyActive: true, engineersDeployed: true },
        factionAttackBuffPct: 12,
        seasonNumber: 1,
        seasonCode: "S1-3LANE",
        mvpVanguardName: "연무용병·천하무쌍",
        mvpOfficerName: "목우유마·보급관",
        nowIso: "2026-12-21T06:00:00Z",
      });
      expect(finalRes.ok).toBe(true);
      siege = finalRes.nextSiegeState;
      if (finalRes.capturedNow) break;
    }

    expect(finalRes.capturedNow).toBe(true);
    expect(finalRes.confirmedPledge).not.toBeNull();
    expect(finalRes.confirmedPledge?.executionStatus).toBe("PLEDGE_CONFIRMED");
    expect(finalRes.confirmedPledge?.winnerSide).toBe("BLUE");
    expect(finalRes.confirmedPledge?.pledgeBudgetKrw).toBeGreaterThan(0);

    // 경제 헌법 검증: 개인 보상 PMC=0 · 환금 불가 · PMP 상한(500) 준수
    expect(finalRes.personalReward?.pmcDirectReward).toBe(0);
    expect(finalRes.personalReward?.cashoutAllowed).toBe(false);
    expect(finalRes.personalReward?.pmpReward).toBeLessThanOrEqual(PERSONAL_SEASON_PMP_CAP);

    const capped = calculatePersonalSeasonReward({ rawPmpEarned: 99999, isWinnerSide: true });
    expect(capped.pmpReward).toBe(PERSONAL_SEASON_PMP_CAP);
    expect(capped.pmcDirectReward).toBe(0);
  });
});
