import type { GeneralEntity } from "../entities/game-models";
import {
  clampAiSiegeContribution,
  computeAiScaleBudget,
  computeAiSpeedSyncTiming,
  computeScaledAiPower,
  evaluateAiDiplomacyCard,
} from "../services/ai-ecosystem-policy";
import {
  canDeploySoloRecruitSquad,
  computeEffectiveDamageReduction,
  computeSiegeFatigueMultiplier,
  computeSkillSCurveMultiplier,
  MAX_DAMAGE_REDUCTION_CAP,
  simulateCombatV2,
  type CombatV2SquadInput,
} from "../services/combat-v2-engine";
import {
  calculateHoldConfirmedAtWithNightFreeze,
  computeCurrentGameSeconds,
  computeVirtualDeltaHours,
  getSeasonPhaseInfo,
  getSeasonProgressionCap,
  rescaleTimestampMs,
  transitionSeasonSpeed,
} from "../services/season-clock.service";
import {
  FORBIDDEN_COMMERCIAL_TACTIC_NAMES,
  getKeyTacticForGeneral,
  TACTICS_CATALOG,
  validateProtagonistTactics,
} from "../services/tactics-catalog";
import { getTerritoryStyle, resolveTileRelation } from "../../presentation/canvas/territory-palette";

function makeGeneral(
  overrides: Partial<GeneralEntity> & Pick<GeneralEntity, "code" | "name" | "faction">
): GeneralEntity {
  return {
    id: `gen-${overrides.code}`,
    rarity: 5,
    might: 80,
    intellect: 80,
    leadership: 85,
    speed: 80,
    aptitudes: { CAVALRY: "S", SHIELD: "S", ARCHER: "S", SPEAR: "S", SIEGE: "A" },
    skillName: `${overrides.name} 고유전법`,
    skillType: "ACTIVE",
    skillDesc: "테스트 무장",
    skillRate: 0.45,
    skillPower: 1.65,
    portraitUrl: null,
    ...overrides,
  };
}

const G_LU_BU = makeGeneral({ code: "LU_BU", name: "여포", faction: "QUN", might: 100, intellect: 35, leadership: 86, speed: 95, skillName: "천하무쌍", skillPower: 1.9 });
const G_SUN_JIAN = makeGeneral({ code: "SUN_JIAN", name: "손견", faction: "WU", might: 94, intellect: 72, leadership: 91, speed: 88, skillName: "강동 맹호돌", skillPower: 1.78 });
const G_ZHANG_LIAO = makeGeneral({ code: "ZHANG_LIAO", name: "장료", faction: "WEI", might: 93, intellect: 78, leadership: 88, speed: 92, skillName: "합비의 돌풍", skillPower: 1.7 });

const G_ZHOU_YU = makeGeneral({ code: "ZHOU_YU", name: "주유", faction: "WU", might: 72, intellect: 97, leadership: 90, speed: 84, skillName: "적벽의 화공", skillPower: 1.75 });
const G_ZHANG_JIAO = makeGeneral({ code: "ZHANG_JIAO", name: "장각", faction: "QUN", might: 42, intellect: 95, leadership: 84, speed: 75, skillName: "황천의 뇌화", skillPower: 1.75 });
const G_YUAN_SHAO = makeGeneral({ code: "YUAN_SHAO", name: "원소", faction: "QUN", might: 82, intellect: 80, leadership: 92, speed: 74, skillName: "사세삼공의 군세", skillType: "COMMAND", skillRate: 0.85, skillPower: 1.58 });

const G_LIU_BEI = makeGeneral({ code: "LIU_BEI", name: "유비", faction: "SHU", might: 74, intellect: 82, leadership: 88, speed: 68, skillName: "인덕의 깃발", skillType: "COMMAND", skillRate: 0.85, skillPower: 1.4 });
const G_GUAN_YU = makeGeneral({ code: "GUAN_YU", name: "관우", faction: "SHU", might: 97, intellect: 79, leadership: 93, speed: 82, skillName: "청룡의 위엄", skillPower: 1.8 });
const G_ZHANG_FEI = makeGeneral({ code: "ZHANG_FEI", name: "장비", faction: "SHU", might: 98, intellect: 42, leadership: 85, speed: 78, skillName: "장판파의 포효", skillType: "COMMAND", skillRate: 0.7, skillPower: 1.6 });

const G_ZHUGE = makeGeneral({ code: "ZHUGE_LIANG", name: "제갈량", faction: "SHU", might: 45, intellect: 100, leadership: 94, speed: 72, skillName: "팔진도 신산", skillType: "COMMAND", skillRate: 0.6, skillPower: 1.75 });
const G_DONG_ZHUO = makeGeneral({ code: "DONG_ZHUO", name: "동탁", faction: "QUN", might: 90, intellect: 66, leadership: 93, speed: 68, skillName: "폭정의 철권", skillType: "COMMAND", skillRate: 0.8, skillPower: 1.55 });
const G_CAO_CAO = makeGeneral({ code: "CAO_CAO", name: "조조", faction: "WEI", might: 76, intellect: 94, leadership: 98, speed: 74, skillName: "난세의 패도", skillType: "COMMAND", skillRate: 0.9, skillPower: 1.45 });

const G_PROTAGONIST = makeGeneral({ code: "PROTAGONIST", name: "천명 군주", faction: "QUN", might: 90, intellect: 90, leadership: 92, speed: 88, skillName: "자유 전법", skillPower: 1.0 });

describe("Sprint 10-A: 가상 시계(1x~30x) · Night Freeze · 72시간 3일천하 상한 캡", () => {
  test("1x → 30x → 5x 배속 전환 시 누적 가상 초 기반 자원 생산 소급 오차 0.00%", () => {
    const t0 = Date.UTC(2026, 11, 10, 0, 0, 0);
    const clock0 = { accumulatedGameSeconds: 0, speedMultiplier: 1, speedChangedAtMs: t0 };

    // 1시간 동안 1x 진행 = 가상 3600초 (1시간)
    const t1 = t0 + 3600 * 1000;
    const tr1 = transitionSeasonSpeed({ current: clock0, nextSpeed: 30, nowMs: t1 });
    expect(tr1.nextClock.accumulatedGameSeconds).toBe(3600);
    expect(tr1.remainingDurationRatio).toBeCloseTo(1 / 30, 8);

    // 10분(600초) 동안 30x 진행 = 가상 18,000초 (5시간)
    const t2 = t1 + 600 * 1000;
    const tr2 = transitionSeasonSpeed({ current: tr1.nextClock, nextSpeed: 5, nowMs: t2 });
    expect(tr2.nextClock.accumulatedGameSeconds).toBe(21600);
    expect(tr2.remainingDurationRatio).toBe(6);

    // 12분(720초) 동안 5x 진행 = 가상 3,600초 (1시간) → 총 가상 7시간 정확 일치
    const t3 = t2 + 720 * 1000;
    const totalGameSec = computeCurrentGameSeconds(tr2.nextClock, t3);
    expect(totalGameSec).toBe(25200);
    expect(computeVirtualDeltaHours(totalGameSec, 0)).toBeCloseTo(7.0, 10);
  });

  test("진행 중 행군/수성 타이머는 배속 전환 비율대로 정확히 리스케일링된다", () => {
    const now = Date.UTC(2026, 11, 10, 12, 0, 0);
    const arrivesAt = now + 600_000; // 남은 10분 (1x)
    const rescaledTo30x = rescaleTimestampMs(arrivesAt, now, 1 / 30);
    expect(rescaledTo30x - now).toBe(20_000); // 600초 / 30 = 20초

    const rescaledBackTo1x = rescaleTimestampMs(rescaledTo30x, now, 30);
    expect(rescaledBackTo1x - now).toBe(600_000);
  });

  test("Night Freeze: 1x 라이브에서 KST 23:50 점령 시 야간(00:00~08:00) 8시간 동결 연장", () => {
    // KST 2026-12-10 23:50:00 === UTC 2026-12-10 14:50:00
    const occupiedAtMs = Date.UTC(2026, 11, 10, 14, 50, 0);
    const hold12hSec = 12 * 3600;
    const confirmedMs = calculateHoldConfirmedAtWithNightFreeze({
      occupiedAtMs,
      baseHoldSeconds: hold12hSec,
      speedMultiplier: 1,
      nightStartHourKst: 0,
      nightEndHourKst: 8,
    });
    // 23:50~00:00(10분 소진) + 00:00~08:00(8시간 동결) + 08:00~19:50(11시간 50분 소진) = 총 20시간 뒤
    expect((confirmedMs - occupiedAtMs) / 3600_000).toBe(20);

    // 30x 테스트 샌드박스에서는 야간 동결 미적용 → 12h / 30 = 24분
    const sandboxMs = calculateHoldConfirmedAtWithNightFreeze({
      occupiedAtMs,
      baseHoldSeconds: hold12hSec,
      speedMultiplier: 30,
    });
    expect((sandboxMs - occupiedAtMs) / 60_000).toBe(24);
  });

  test("72시간 3일천하 페이즈 전환(Day 1/2/3·시즌 종료) + S1 19코(도원결의) · 주인공 7→8코 상한 캡 확인", () => {
    const d1 = getSeasonPhaseInfo(0);
    expect(d1.virtualDay).toBe(1);
    expect(d1.phase).toBe("DAY1_ADVANCE");
    expect(d1.countdownLabel).toBe("72:00:00");

    const d2 = getSeasonPhaseInfo(24 * 3600 + 60);
    expect(d2.virtualDay).toBe(2);
    expect(d2.phase).toBe("DAY2_SIEGE_PREP");
    expect(d2.slot3Unlocked).toBe(true);

    const d3 = getSeasonPhaseInfo(50 * 3600);
    expect(d3.virtualDay).toBe(3);
    expect(d3.phase).toBe("DAY3_FINAL_SIEGE");
    expect(d3.balanceBuffActive).toBe(true);

    const ended = getSeasonPhaseInfo(72 * 3600);
    expect(ended.phase).toBe("SEASON_ENDED");
    expect(ended.isSeasonEnded).toBe(true);
    expect(ended.countdownLabel).toBe("00:00:00");

    const s1 = getSeasonProgressionCap(1);
    expect(s1.squadCostLimit).toBe(19); // 유비7 + 관우6 + 장비6 = 19코!
    expect(s1.protagonistTacticCostCap).toBe(7);
    expect(s1.maxTacticLevel).toBe(5);

    const s2 = getSeasonProgressionCap(2);
    expect(s2.squadCostLimit).toBe(20);
    expect(s2.protagonistTacticCostCap).toBe(8);
  });
});

describe("Sprint 10-B: 4계층 AI 생태계 · 반학살/반허수아비 · 협공 35% 캡 · 팔레트 분화", () => {
  test("유저 수(1→50→350→900)에 따라 AI 규모가 탄력 스케일링되고 350+에서 중립군벌이 퇴장한다", () => {
    const solo = computeAiScaleBudget(1);
    const mid = computeAiScaleBudget(50);
    const crowded = computeAiScaleBudget(350);
    const war900 = computeAiScaleBudget(900);

    expect(solo.warlordSquads).toBeGreaterThan(0);
    expect(solo.warlordsRetired).toBe(false);
    expect(mid.totalSquads).toBeGreaterThan(solo.totalSquads);
    expect(crowded.warlordsRetired).toBe(true);
    expect(crowded.warlordSquads).toBe(0);
    expect(war900.warlordSquads).toBe(0);
    expect(war900.totalSquads).toBe(24);

    const sync30x = computeAiSpeedSyncTiming(30);
    expect(sync30x.ruleTickIntervalSeconds).toBe(10);
    expect(sync30x.warDeclarationNoticeSeconds).toBe(60);
    expect(sync30x.maxLlmCallsPerSeason).toBe(100);
    expect(sync30x.soloAutoPauseEnabled).toBe(true);
  });

  test("반학살 Pity(연패 시 약화) · 반허수아비(하한 유지) · AI 협공 35% 및 성벽 10% 하한 캡", () => {
    const normalPower = computeScaledAiPower({
      refUserPower: 10000,
      layer: "L1_EMPIRE",
      activeUsers: 50,
      virtualDay: 5,
      userLossStreakAgainstAi: 0,
      seasonCapPower: 15000,
    });
    const pityPower = computeScaledAiPower({
      refUserPower: 10000,
      layer: "L1_EMPIRE",
      activeUsers: 50,
      virtualDay: 5,
      userLossStreakAgainstAi: 3,
      seasonCapPower: 15000,
    });
    expect(pityPower).toBeLessThan(normalPower);
    expect(pityPower).toBeGreaterThanOrEqual(5500);

    const clamped = clampAiSiegeContribution({
      maxGarrisonPower: 1000,
      currentAiGarrisonDamageDealt: 300,
      attemptedGarrisonDamage: 500,
      maxDurability: 1000,
      currentDurability: 200,
      attemptedSiegeDamage: 500,
    });
    // 수비군 AI 상한 35%(350) - 기누적 300 = 50 / 성벽 10%(100) 하한 유지 → 최대 100
    expect(clamped.allowedGarrisonDamage).toBe(50);
    expect(clamped.allowedSiegeDamage).toBe(100);
    expect(200 - clamped.allowedSiegeDamage).toBeGreaterThanOrEqual(100);
    expect(clamped.capped).toBe(true);
  });

  test("Zero-Free-Text 외교 카드 4종 판정 및 배신자 영구 차단 + 영토 팔레트 분화", () => {
    const napOk = evaluateAiDiplomacyCard({
      card: "PROPOSE_NAP",
      layer: "L2_WARLORD",
      currentTrust: 35,
      isOathbreaker: false,
    });
    expect(napOk.accepted).toBe(true);
    expect(napOk.nextStance).toBe("NAP");

    const betrayer = evaluateAiDiplomacyCard({
      card: "REQUEST_JOINT_RALLY",
      layer: "L2_WARLORD",
      currentTrust: 80,
      isOathbreaker: true,
    });
    expect(betrayer.accepted).toBe(false);
    expect(betrayer.nextStance).toBe("HOSTILE");

    const l1 = getTerritoryStyle({
      ownerPlayerId: "ai-1",
      ownerAllianceId: null,
      ownerFactionType: "AI",
      ownerAiTier: "L1_EMPIRE",
      myPlayerId: "u-1",
      myAllianceId: null,
    });
    const l2 = getTerritoryStyle({
      ownerPlayerId: "ai-2",
      ownerAllianceId: null,
      ownerFactionType: "AI",
      ownerAiTier: "L2_WARLORD",
      myPlayerId: "u-1",
      myAllianceId: null,
    });
    expect(l1.relation).toBe("ENEMY_AI");
    expect(l1.hatch).toBe(true);
    expect(l2.relation).toBe("NEUTRAL_WARLORD");
    expect(l2.hatch).toBe(false);
    expect(l2.minimapHex).toBe("#F59E0B");
    expect(
      resolveTileRelation({
        ownerPlayerId: "ai-2",
        ownerAllianceId: null,
        ownerFactionType: "AI",
        ownerAiTier: "L2_WARLORD",
        myPlayerId: "u-1",
        myAllianceId: null,
      })
    ).toBe("NEUTRAL_WARLORD");
  });
});

describe("Sprint 10-C: PosMul 독자 35종 전법 · 상용 전법명 0건 가드 · 주인공 규칙 B", () => {
  test("카탈로그 42종(기본 35 + MOD-39 시즌 7종) 완비 및 타 상용 게임 금지 전법명 5종이 0건이다", () => {
    expect(TACTICS_CATALOG.length).toBe(42);

    const catalogNames = new Set(TACTICS_CATALOG.map((t) => t.name));
    for (const forbidden of FORBIDDEN_COMMERCIAL_TACTIC_NAMES) {
      expect(catalogNames.has(forbidden)).toBe(false);
    }

    // S1 신규 4인 키 전법 동시 해금 확인
    expect(getKeyTacticForGeneral("ZHANG_JIAO")?.name).toBe("황천 뇌법");
    expect(getKeyTacticForGeneral("SUN_JIAN")?.name).toBe("강동 맹호돌");
    expect(getKeyTacticForGeneral("YUAN_SHAO")?.name).toBe("사세 화공진");
    expect(getKeyTacticForGeneral("DONG_ZHUO")?.name).toBe("폭정 철혈령");

    const oneCostUtils = TACTICS_CATALOG.filter((t) => t.cost === 1);
    expect(oneCostUtils.length).toBe(6);
  });

  test("주인공 규칙 B: S1 7코스트(3+3+1 허용, 3+3+2 거부) · S2 8코스트(3+3+2 허용, 3+3+3 거부)", () => {
    expect(validateProtagonistTactics(["천군돌파", "일기당천", "허점 파쇄격"], 1).valid).toBe(true);
    expect(validateProtagonistTactics(["천군돌파", "일기당천", "합비 돌격진"], 1).valid).toBe(false);
    expect(validateProtagonistTactics(["천군돌파", "일기당천", "합비 돌격진"], 2).valid).toBe(true);
    expect(validateProtagonistTactics(["천군돌파", "일기당천", "황천 뇌법"], 2).valid).toBe(false);
    expect(validateProtagonistTactics(["천군돌파", "천군돌파"], 1).valid).toBe(false);
  });
});

describe("Sprint 10-D: 전투 v2 엔진 수학적 가드레일 & 2,000회 몬테카를로 밸런스 회귀", () => {
  test("곱연산 피감 70% 하드캡 · S-커브 70% 압축 · 성채 연전 피로 · 단독 징병대 A안", () => {
    const extremeDr = computeEffectiveDamageReduction([0.5, 0.5, 0.5, 0.5], false);
    expect(extremeDr).toBeLessThanOrEqual(MAX_DAMAGE_REDUCTION_CAP);

    const piercedDr = computeEffectiveDamageReduction([0.5, 0.5], true);
    expect(piercedDr).toBeLessThan(computeEffectiveDamageReduction([0.5, 0.5], false));

    expect(computeSkillSCurveMultiplier(1)).toBe(1.0);
    expect(computeSkillSCurveMultiplier(5)).toBe(1.7);
    expect(computeSiegeFatigueMultiplier(0)).toBe(1.0);
    expect(computeSiegeFatigueMultiplier(4)).toBeLessThan(0.75);

    expect(canDeploySoloRecruitSquad({ memberCount: 1, isProtagonistSolo: true })).toBe(true);
    expect(canDeploySoloRecruitSquad({ memberCount: 1, isProtagonistSolo: false })).toBe(false);
    expect(canDeploySoloRecruitSquad({ memberCount: 3, isProtagonistSolo: false })).toBe(true);
  });

  test("2,000회 몬테카를로(4대 아키타입 + 주인공 7코 덱): NaN 0건 · 0딜 무적 0건 · 무승부율 < 20% · 콤보 폭발 검증", () => {
    const rushDeck: CombatV2SquadInput = {
      name: "속공 추격덱",
      troopType: "CAVALRY",
      troops: 6000,
      members: [
        { general: G_LU_BU, level: 25, tacticLevel: 5, equippedTactics: ["천군돌파", "일기당천"] },
        { general: G_SUN_JIAN, level: 25, tacticLevel: 5, equippedTactics: ["강동 맹호돌", "결사 돌진"] },
        { general: G_ZHANG_LIAO, level: 25, tacticLevel: 5, equippedTactics: ["합비 돌격진", "병기 파괴"] },
      ],
    };

    const fireDeck: CombatV2SquadInput = {
      name: "화공 폭발덱",
      troopType: "ARCHER",
      troops: 6000,
      members: [
        { general: G_ZHOU_YU, level: 25, tacticLevel: 5, equippedTactics: ["적벽 동남풍", "맹렬한 화염"] },
        { general: G_ZHANG_JIAO, level: 25, tacticLevel: 5, equippedTactics: ["황천 뇌법", "야전 봉화신호"] },
        { general: G_YUAN_SHAO, level: 25, tacticLevel: 5, equippedTactics: ["사세 화공진", "심연의 잠룡"] },
      ],
    };

    const sustainDeck: CombatV2SquadInput = {
      name: "도원결의 유지력덱",
      troopType: "SHIELD",
      troops: 6000,
      members: [
        { general: G_LIU_BEI, level: 25, tacticLevel: 5, equippedTactics: ["도원 인덕령", "음양 조화"] },
        { general: G_GUAN_YU, level: 25, tacticLevel: 5, equippedTactics: ["청룡 단절참", "결사 돌진"] },
        { general: G_ZHANG_FEI, level: 25, tacticLevel: 5, equippedTactics: ["장판 파진성", "선봉의 사수"] },
      ],
    };

    const controlDeck: CombatV2SquadInput = {
      name: "제어·출혈 카운터덱",
      troopType: "SPEAR",
      troops: 6000,
      members: [
        { general: G_ZHUGE, level: 25, tacticLevel: 5, equippedTactics: ["와룡 기문진", "끝없는 대응"] },
        { general: G_DONG_ZHUO, level: 25, tacticLevel: 5, equippedTactics: ["폭정 철혈령", "난공불락"] },
        { general: G_CAO_CAO, level: 25, tacticLevel: 5, equippedTactics: ["제왕 어영진", "용맹한 삼군"] },
      ],
    };

    const protagonistDeck: CombatV2SquadInput = {
      name: "주인공 7코 커스텀덱",
      troopType: "CAVALRY",
      troops: 6000,
      members: [
        { general: G_PROTAGONIST, level: 25, tacticLevel: 5, isProtagonist: true, equippedTactics: ["천군돌파", "일기당천", "허점 파쇄격"] },
        { general: G_SUN_JIAN, level: 25, tacticLevel: 5, equippedTactics: ["강동 맹호돌", "선봉 기동진"] },
        { general: G_CAO_CAO, level: 25, tacticLevel: 5, equippedTactics: ["제왕 어영진", "긴급 진형정비"] },
      ],
    };

    const matchups: ReadonlyArray<[CombatV2SquadInput, CombatV2SquadInput]> = [
      [rushDeck, fireDeck],
      [fireDeck, sustainDeck],
      [sustainDeck, controlDeck],
      [controlDeck, rushDeck],
      [protagonistDeck, sustainDeck],
    ];

    let totalBattles = 0;
    let totalDraws = 0;
    let zeroDamageBugs = 0;
    let nanOrNegativeBugs = 0;
    let totalComboExplosions = 0;

    for (let mIdx = 0; mIdx < matchups.length; mIdx++) {
      const pair = matchups[mIdx];
      if (!pair) continue;
      const [atk, def] = pair;
      for (let i = 0; i < 400; i++) {
        const res = simulateCombatV2({
          seed: 100_000 + mIdx * 10_000 + i,
          attacker: atk,
          defender: def,
          isCitySiege: false,
        });
        totalBattles += 1;
        if (res.outcome === "DRAW") totalDraws += 1;
        if (res.attackerLosses === 0 && res.defenderLosses === 0) zeroDamageBugs += 1;
        if (
          Number.isNaN(res.remainingAttackerTroops) ||
          Number.isNaN(res.remainingDefenderTroops) ||
          res.remainingAttackerTroops < 0 ||
          res.remainingDefenderTroops < 0
        ) {
          nanOrNegativeBugs += 1;
        }
        totalComboExplosions += res.comboExplosionsTriggered;
      }
    }

    const drawRate = totalDraws / totalBattles;
    expect(totalBattles).toBe(2000);
    expect(nanOrNegativeBugs).toBe(0);
    expect(zeroDamageBugs).toBe(0);
    expect(drawRate).toBeLessThan(0.2);
    expect(totalComboExplosions).toBeGreaterThan(1000);
  });
});
