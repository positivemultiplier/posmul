import type { BattleReportEntity, GeneralEntity, PlayerGeneralEntity } from "../entities/game-models";
import { analyzeBattleReport } from "../services/battle-analytics.service";
import { simulateBattle } from "../services/battle-simulator.service";
import {
  createAiGarrisonDefenseStack,
  isEligibleForKillStreak,
  simulateGarrisonBreakthrough,
} from "../services/garrison-stack-breakthrough.service";
import {
  evaluateSquadSynergies,
  recommendBestSynergySquad,
} from "../services/synergy-and-formation";
import { META_SPAR_OPPONENTS, runTacticalSparBattle } from "../services/tactical-spar.service";

const ZHOU_YU_MOCK: GeneralEntity = {
  id: "g-zhou-yu",
  code: "ZHOU_YU",
  name: "주유",
  faction: "WU",
  rarity: 5,
  might: 72,
  intellect: 97,
  leadership: 90,
  speed: 86,
  skillName: "적벽 화공",
  skillType: "ACTIVE",
  skillRate: 0.92,
  skillPower: 1.45,
  skillDesc: "적 전체에 화공 연소 피해",
  portraitUrl: null,
  aptitudes: { CAVALRY: "A", SHIELD: "B", ARCHER: "S", SPEAR: "A", SIEGE: "A" },
};

const ENEMY_MOCK: GeneralEntity = {
  id: "g-enemy",
  code: "NPC_GUARD",
  name: "수비 대장",
  faction: "QUN",
  rarity: 3,
  might: 65,
  intellect: 50,
  leadership: 65,
  speed: 60,
  skillName: "방패 수비",
  skillType: "PASSIVE",
  skillRate: 0.3,
  skillPower: 1.1,
  skillDesc: "기본 방어",
  portraitUrl: null,
  aptitudes: { CAVALRY: "B", SHIELD: "A", ARCHER: "B", SPEAR: "A", SIEGE: "C" },
};

describe("Sprint 12 — 전투 콤보 폭발 & 전술 분석·MVP 리플레이", () => {
  it("무장 전용 키 전법(주유 + 적벽 동남풍) 장착 시 키전법 공명 및 연소 폭발 콤보가 발생한다", () => {
    const result = simulateBattle({
      seed: 20261210,
      isCitySiege: true,
      attacker: {
        name: "강동 화공대",
        troopType: "ARCHER",
        troops: 4500,
        generals: [
          {
            level: 20,
            tacticLevel: 4,
            equippedTactics: ["적벽 동남풍", "맹렬한 화염"],
            general: ZHOU_YU_MOCK,
          },
        ],
      },
      defender: {
        name: "낙양 수비군",
        troopType: "SPEAR",
        troops: 3600,
        generals: [{ level: 15, general: ENEMY_MOCK }],
      },
    });

    const atkRounds = result.rounds.filter((r) => r.actor === "ATTACKER");
    const keyOrComboRounds = atkRounds.filter((r) => r.isKeyTacticCombo || Boolean(r.comboLabel));
    expect(atkRounds.length).toBeGreaterThan(0);
    expect(keyOrComboRounds.length).toBeGreaterThan(0);
    expect(result.siegeDamage).toBeGreaterThan(0);
  });

  it("전투 분석기(analyzeBattleReport)는 MVP·딜 비중·결정적 한 수·1줄 코칭을 정확히 산출한다", () => {
    const sim = simulateBattle({
      seed: 7777,
      isCitySiege: false,
      attacker: {
        name: "주유 부대",
        troopType: "ARCHER",
        troops: 4000,
        generals: [
          {
            level: 18,
            equippedTactics: ["적벽 동남풍", "맹렬한 화염"],
            general: ZHOU_YU_MOCK,
          },
        ],
      },
      defender: {
        name: "황건 수비대",
        troopType: "SPEAR",
        troops: 2400,
        generals: [{ level: 12, general: ENEMY_MOCK }],
      },
    });

    const report: BattleReportEntity = {
      id: "rep-1",
      attackerPlayerId: "p-1",
      defenderPlayerId: null,
      targetQ: 20,
      targetR: 20,
      cityId: "city-luoyang",
      outcome: sim.outcome,
      attackerLosses: sim.attackerLosses,
      defenderLosses: sim.defenderLosses,
      siegeDamage: sim.siegeDamage,
      rounds: sim.rounds,
      summary: sim.summary,
      createdAt: "2026-12-10T05:00:00Z",
    };

    const analytics = analyzeBattleReport(report);
    expect(analytics.mvpName).toBe("주유");
    expect(analytics.attackerStats[0]?.isMvp).toBe(true);
    expect(analytics.attackerStats[0]?.sharePct).toBe(100);
    expect(analytics.totalComboTriggers).toBeGreaterThan(0);
    expect(analytics.highlightStepIdx).toBeGreaterThanOrEqual(0);
    expect(analytics.coachingTip.length).toBeGreaterThan(10);
  });

  it("comboLabel이 없는 기존 DB 전투 전보(하위 호환)에서도 에러 없이 분석 및 코칭을 제공한다", () => {
    const legacyReport: BattleReportEntity = {
      id: "rep-legacy",
      attackerPlayerId: "p-1",
      defenderPlayerId: "p-2",
      targetQ: 10,
      targetR: 12,
      cityId: null,
      outcome: "DEFEAT",
      attackerLosses: 1400,
      defenderLosses: 600,
      siegeDamage: 0,
      rounds: [
        {
          round: 1,
          actor: "ATTACKER",
          generalName: "유비",
          skillTriggered: "도원 인덕령",
          damage: 210,
          healed: 180,
          attackerTroopsAfter: 1800,
          defenderTroopsAfter: 2400,
          statusApplied: "REGEN",
          statusLabel: "재생",
          note: "유비의 전법 [도원 인덕령] 발동!",
        },
        {
          round: 1,
          actor: "DEFENDER",
          generalName: "주유",
          skillTriggered: "적벽 화공",
          damage: 780,
          healed: 0,
          attackerTroopsAfter: 1020,
          defenderTroopsAfter: 2400,
          statusApplied: "BURN",
          statusLabel: "연소",
          note: "주유의 전법 [적벽 화공] 발동!",
        },
      ],
      summary: "패배.",
      createdAt: "2026-12-09T01:00:00Z",
    };

    const analytics = analyzeBattleReport(legacyReport);
    expect(analytics.mvpName).toBe("유비");
    expect(analytics.combos.some((c) => c.label.includes("도원 인덕령"))).toBe(true);
    expect(analytics.coachingTip).toContain("화공");
  });

  it("전술 모의전(runTacticalSparBattle)은 4대 메타 강적 상대로 10회 승률·평균 콤보·리플레이를 즉시 산출한다", () => {
    expect(META_SPAR_OPPONENTS).toHaveLength(4);
    const myPg: PlayerGeneralEntity = {
      id: "pg-zy",
      playerId: "p-1",
      generalId: ZHOU_YU_MOCK.id,
      level: 18,
      exp: 0,
      stars: 2,
      stamina: 120,
      bonusMight: 0,
      bonusIntellect: 12,
      bonusLeadership: 6,
      bonusSpeed: 4,
      isAwakened: true,
      tacticLevel: 4,
      equippedTactic1: "적벽 동남풍",
      equippedTactic2: "맹렬한 화염",
      weaponCode: null,
      mountCode: null,
      bookCode: null,
      general: ZHOU_YU_MOCK,
    };

    const spar = runTacticalSparBattle({
      squadName: "강동 정예",
      troopType: "ARCHER",
      formation: "CRANE_WING",
      troops: 3000,
      myMembers: [myPg],
      opponent: META_SPAR_OPPONENTS[3]!,
      seed: 12345,
    });

    expect(spar.wins10 + spar.draws10 + spar.losses10).toBe(10);
    expect(spar.winRate10).toBeGreaterThanOrEqual(0);
    expect(spar.winRate10).toBeLessThanOrEqual(100);
    expect(spar.report.rounds.length).toBeGreaterThan(0);
    expect(spar.analytics.mvpName).toBe("주유");
  });

  it("주둔 방어선 연참 돌파(simulateGarrisonBreakthrough)는 적 주둔 부대를 순차 격파해 집으로 보내고 잔여 병력을 유지한다", () => {
    const stack = createAiGarrisonDefenseStack({ q: 12, r: 12, difficulty: "STANDARD" });
    expect(stack.units).toHaveLength(5);

    const myPg: PlayerGeneralEntity = {
      id: "pg-zy-elite",
      playerId: "p-1",
      generalId: ZHOU_YU_MOCK.id,
      level: 30,
      exp: 0,
      stars: 4,
      stamina: 120,
      bonusMight: 10,
      bonusIntellect: 30,
      bonusLeadership: 20,
      bonusSpeed: 10,
      isAwakened: true,
      tacticLevel: 5,
      equippedTactic1: "적벽 동남풍",
      equippedTactic2: "맹렬한 화염",
      weaponCode: null,
      mountCode: null,
      bookCode: null,
      general: ZHOU_YU_MOCK,
    };

    const res = simulateGarrisonBreakthrough({
      stack,
      squadName: "제1군 · 적벽 돌격대",
      troopType: "ARCHER",
      formation: "CRANE_WING",
      troops: 4500,
      myMembers: [myPg],
      seed: 9999,
    });

    expect(res.bouts.length).toBeGreaterThanOrEqual(2);
    expect(res.enemiesSentHomeCount).toBeGreaterThanOrEqual(1);
    const expectedEligibleStreak = res.bouts.filter((b) => b.enemySentHome && b.streakEligible).length;
    expect(res.streakCount).toBe(expectedEligibleStreak);
    // 연참 파밍 방지(자기 전력 40% 미만 격파 카운트 제외) 검증
    expect(isEligibleForKillStreak(4500, 1800)).toBe(true);
    expect(isEligibleForKillStreak(4500, 1799)).toBe(false);
    expect(res.meritEarned).toBeGreaterThan(0);
    // 격파된 부대는 SENT_HOME, 전체 돌파 시 updatedStack은 null
    if (res.fullyCleared) {
      expect(res.updatedStack).toBeNull();
      expect(res.remainingEnemyCount).toBe(0);
    } else {
      expect(res.updatedStack).not.toBeNull();
      expect(res.remainingEnemyCount).toBe(5 - res.enemiesSentHomeCount);
    }
  });

  it("3인 1부대 전투 시 주장·부장1·부장2 전원이 독립 행동하고 부장 간 교차 시너지 콤보가 발생한다", () => {
    const LU_XUN_MOCK: GeneralEntity = {
      ...ZHOU_YU_MOCK,
      id: "g-lu-xun",
      code: "LU_XUN",
      name: "육손",
      skillName: "이릉 연화",
      speed: 82,
    };
    const SUN_QUAN_MOCK: GeneralEntity = {
      ...ZHOU_YU_MOCK,
      id: "g-sun-quan",
      code: "SUN_QUAN",
      name: "손권",
      might: 80,
      intellect: 84,
      leadership: 92,
      speed: 78,
      skillName: "좌단 강동",
      skillType: "COMMAND",
      skillRate: 0.9,
    };

    const synergies = evaluateSquadSynergies([ZHOU_YU_MOCK, LU_XUN_MOCK, SUN_QUAN_MOCK], ["적벽 동남풍"]);
    const synIds = synergies.map((s) => s.id);
    expect(synIds).toContain("FULL_SQUAD_3");
    expect(synIds).toContain("FACTION_WU");
    expect(synIds).toContain("BOND_RED_CLIFF");
    expect(synIds).toContain("TACTICAL_BURN_CHAIN");

    const battle = simulateBattle({
      seed: 20261211,
      isCitySiege: false,
      attacker: {
        name: "동오 적벽 화공 3인조",
        troopType: "ARCHER",
        formation: "CRANE_WING",
        troops: 4500,
        generals: [
          { level: 20, equippedTactics: ["적벽 동남풍"], general: ZHOU_YU_MOCK },
          { level: 20, equippedTactics: ["맹렬한 화염"], general: LU_XUN_MOCK },
          { level: 20, equippedTactics: ["제왕 어영진"], general: SUN_QUAN_MOCK },
        ],
      },
      defender: {
        name: "적 수비대",
        troopType: "SPEAR",
        troops: 4500,
        generals: [{ level: 20, general: ENEMY_MOCK }],
      },
    });

    const atkActors = new Set(
      battle.rounds.filter((r) => r.actor === "ATTACKER").map((r) => r.generalName)
    );
    expect(atkActors.has("주유")).toBe(true);
    expect(atkActors.has("육손")).toBe(true);
    expect(atkActors.has("손권")).toBe(true);

    // 동료 간 합동 화공 폭발 콤보 로그 확인
    const partnerCombos = battle.rounds.filter(
      (r) => r.actor === "ATTACKER" && Boolean(r.comboLabel?.includes("→"))
    );
    expect(partnerCombos.length).toBeGreaterThan(0);

    // 추천 편성 알고리즘이 시너지 최강 3인(주유·육손·손권)을 자동 선택
    const makePg = (g: GeneralEntity): PlayerGeneralEntity => ({
      id: `pg-${g.code}`,
      playerId: "p-1",
      generalId: g.id,
      level: 20,
      exp: 0,
      stars: 2,
      stamina: 120,
      bonusMight: 0,
      bonusIntellect: 0,
      bonusLeadership: 0,
      bonusSpeed: 0,
      isAwakened: false,
      tacticLevel: 3,
      equippedTactic1: null,
      equippedTactic2: null,
      weaponCode: null,
      mountCode: null,
      bookCode: null,
      general: g,
    });
    const rec = recommendBestSynergySquad({
      ownedGenerals: [makePg(ZHOU_YU_MOCK), makePg(LU_XUN_MOCK), makePg(SUN_QUAN_MOCK), makePg(ENEMY_MOCK)],
      preferredTroop: "ARCHER",
    });
    expect(rec).not.toBeNull();
    const recSet = new Set([rec?.commanderPgId, rec?.vice1PgId, rec?.vice2PgId]);
    expect(recSet.has("pg-ZHOU_YU")).toBe(true);
    expect(recSet.has("pg-LU_XUN")).toBe(true);
    expect(recSet.has("pg-SUN_QUAN")).toBe(true);
  });

  it("정통 SLG 0~8회합 전투: 제0회합 준비(지휘·패시브·시너지) 및 제1~8회합(액티브·평타·추격 연쇄)이 실제 전법 카탈로그대로 실행된다", () => {
    const LU_BU_MOCK: GeneralEntity = {
      ...ZHOU_YU_MOCK,
      id: "g-lu-bu",
      code: "LU_BU",
      name: "여포",
      faction: "QUN",
      might: 100,
      intellect: 38,
      leadership: 86,
      speed: 95,
      skillName: "천하무쌍",
      skillType: "ACTIVE",
      skillRate: 0.65,
      skillPower: 1.5,
    };
    const CAO_CAO_MOCK: GeneralEntity = {
      ...ZHOU_YU_MOCK,
      id: "g-cao-cao",
      code: "CAO_CAO",
      name: "조조",
      faction: "WEI",
      might: 78,
      intellect: 92,
      leadership: 96,
      speed: 82,
      skillName: "난세의 간웅",
      skillType: "COMMAND",
      skillRate: 1.0,
      skillPower: 1.2,
    };

    const res = simulateBattle({
      seed: 2026121101,
      isCitySiege: false,
      attacker: {
        name: "군웅 연격 추격대",
        troopType: "CAVALRY",
        formation: "FISH_SCALE",
        troops: 4500,
        generals: [
          { level: 20, equippedTactics: ["천군돌파", "일기당천"], general: LU_BU_MOCK },
          { level: 20, equippedTactics: ["제왕 어영진", "황천 뇌법"], general: CAO_CAO_MOCK },
        ],
      },
      defender: {
        name: "수비군",
        troopType: "ARCHER",
        troops: 4500,
        generals: [{ level: 20, equippedTactics: ["난공불락"], general: ENEMY_MOCK }],
      },
    });

    // 제0회합(준비 회합)에 지휘·패시브 전법 전개 확인
    const prepLogs = res.rounds.filter((r) => r.round === 0 && r.phase === "PREP");
    expect(prepLogs.length).toBeGreaterThanOrEqual(3);
    expect(prepLogs.some((r) => r.tacticCategory === "지휘" && r.skillTriggered === "제왕 어영진")).toBe(true);
    expect(prepLogs.some((r) => r.tacticCategory === "패시브" && r.skillTriggered === "황천 뇌법")).toBe(true);
    expect(prepLogs.some((r) => r.tacticCategory === "패시브" && r.skillTriggered === "난공불락")).toBe(true);

    // 제1~8회합에 평타 + 추격(천군돌파/일기당천) 실제 연쇄 발동 확인
    const battleLogs = res.rounds.filter((r) => r.round >= 1);
    expect(battleLogs.some((r) => r.tacticCategory === "평타")).toBe(true);
    expect(
      battleLogs.some(
        (r) =>
          r.tacticCategory === "추격" &&
          (r.skillTriggered === "천군돌파" || r.skillTriggered === "일기당천")
      )
    ).toBe(true);
    expect(res.summary).toContain("회합 교전");

    // 4탭 전황용 텔레메트리(개별 무장 병력·전법 3슬롯 시전/처치·턴별 도표 스냅샷) 검증
    expect(res.telemetry.units.length).toBe(3);
    const luBuStat = res.telemetry.units.find((u) => u.name === "여포");
    expect(luBuStat).toBeDefined();
    expect(luBuStat!.initialTroops).toBe(2250);
    expect(luBuStat!.tactics.length).toBe(3);
    expect(luBuStat!.totalDamage).toBe(luBuStat!.tacticDamage + luBuStat!.normalDamage);
    expect(res.telemetry.turns.length).toBeGreaterThanOrEqual(2);
    expect(res.telemetry.turns[0]!.round).toBe(0);
  });
});
