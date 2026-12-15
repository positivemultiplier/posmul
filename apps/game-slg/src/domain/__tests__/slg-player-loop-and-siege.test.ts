import { describe, expect, it } from "@jest/globals";
import type { GeneralEntity } from "../entities/game-models";
import { HexCoord } from "../value-objects/hex-coord";
import { simulateBattle } from "../services/battle-simulator.service";
import { isEligibleForKillStreak } from "../services/garrison-stack-breakthrough.service";
import {
  applyEarlyLoopLossCaps,
  calculateBarracksRecoverySeconds,
  calculateDefeatRecoveryPlan,
  calculateLoopMarchDurationSeconds,
  calculateLoopStaminaCost,
  computeEffectiveReadyDelaySeconds,
  CONVOY_ESCORT_OPTIONS,
  findFirstLoopTargetTile,
  FIRST_VICTORY_RESOURCE_CHOICES,
  PLAYER_LOOP_NUMBERS,
  predictMarchRoutePlans,
  ROAD_ENGINEER_PLAN_OPTIONS,
  scaleLegacyPowerTo1000,
  simulateFirst15MinuteLoopTimeline,
  simulateSecondGoalChainTimeline,
  STARTER_GENERAL_CHOICES,
} from "../services/player-loop-config";
import { resolveCityDonationInfo } from "../services/city-siege-policy";
import {
  formatCountdown72h,
  getSeasonPhaseInfo,
  SEASON_DURATION_HOURS,
  SEASON_DURATION_SECONDS,
  SEASON_THREE_DAY_BLUEPRINT,
} from "../services/season-clock.service";
import {
  computeSeasonContributionRanking,
  filterSeason1ThreeKingdomsGenerals,
  NEXT_SEASON_PREVIEW,
  SEASON_FACTION_CHOICES,
  SEASON_ROLE_CHOICES,
} from "../services/season-macro-policy";
import {
  calculateRoadConstructionRate,
  evaluateSiegeConvoyMovement,
  evaluateSiegeWallHit,
} from "../services/siege-convoy-and-limit.service";
import {
  buildScopedStorageKey,
  buildUserPersistenceSummary,
  PMP_ACTIVITY_HOOK_POINTS,
} from "../services/user-persistence-policy";
import {
  getConfiguredAccessCodes,
  matchConfiguredAccessCode,
} from "../../lib/access-gate";
import { calculateMarchDurationSeconds } from "../services/territory-policy";

const MOCK_GENERAL: GeneralEntity = {
  id: "g-loop-1",
  code: "ZHAO_YUN",
  name: "조운",
  faction: "SHU",
  rarity: 5,
  might: 95,
  intellect: 78,
  leadership: 92,
  speed: 88,
  aptitudes: { CAVALRY: "S", SHIELD: "A", ARCHER: "B", SPEAR: "S", SIEGE: "B" },
  skillName: "일신시담",
  skillType: "PASSIVE",
  skillDesc: "전투력 강화",
  skillRate: 0.45,
  skillPower: 1.5,
  portraitUrl: null,
};

describe("본 엔진 수치 통합 · 손실 상한 · 파밍 방지 · 체력 소모 · 15분 루프 시뮬레이션", () => {
  it("행군 속도(일반 8초 · 도로 5초 · 패배 귀환 6초, 병종 배율 유지)와 체력 소모(100 기준, 타일 2 · 전투 15 · 막사 분당 30 · 상한 90초)가 본 엔진에 통합됐다", () => {
    expect(calculateLoopMarchDurationSeconds({ distanceTiles: 6, onRoad: false })).toBe(48);
    expect(calculateLoopMarchDurationSeconds({ distanceTiles: 6, onRoad: true })).toBe(30);
    expect(calculateLoopMarchDurationSeconds({ distanceTiles: 6, isDefeatReturn: true })).toBe(36);

    // territory-policy.ts 본 엔진: 기병(1.25배) vs 방패병(0.85배) 병종 배율 유지 검증
    const cavSec = calculateMarchDurationSeconds(new HexCoord(10, 10), new HexCoord(16, 10), "CAVALRY", 1);
    const shieldSec = calculateMarchDurationSeconds(new HexCoord(10, 10), new HexCoord(16, 10), "SHIELD", 1);
    const cavRoadSec = calculateMarchDurationSeconds(new HexCoord(10, 10), new HexCoord(16, 10), "CAVALRY", 1, { onRoad: true });
    expect(cavSec).toBeLessThan(shieldSec);
    expect(cavRoadSec).toBeLessThan(cavSec);

    expect(PLAYER_LOOP_NUMBERS.MAX_STAMINA).toBe(100);
    expect(PLAYER_LOOP_NUMBERS.BARRACKS_STAMINA_RECOVERY_PER_MIN).toBe(30);
    expect(PLAYER_LOOP_NUMBERS.MAX_PREP_WAIT_SECONDS).toBe(90);
    expect(calculateLoopStaminaCost({ distanceTiles: 6, includeBattle: true })).toBe(27);
    // 결손 체력 30 ÷ 분당 30 = 60초, 결손 100이어도 최대 90초 상한 준수!
    expect(calculateBarracksRecoverySeconds({ currentStamina: 70 })).toBe(60);
    expect(calculateBarracksRecoverySeconds({ currentStamina: 0 })).toBe(90);
  });

  it("본 엔진 simulateBattle 손실 상한(승리 5~20%, 패배 25~40% 상한, 초반 15분 전멸 없음)과 파밍 방지(전력 40% 미만 제외)가 정확하다", () => {
    // 1) 압도적 승리 케이스 -> 손실 5~20% 범위 내
    const winBattle = simulateBattle({
      seed: 101,
      attacker: { name: "주력", troopType: "CAVALRY", troops: 1000, generals: [{ level: 20, general: MOCK_GENERAL }] },
      defender: { name: "첫 수비", troopType: "SHIELD", troops: 600, generals: [{ level: 5, general: MOCK_GENERAL }] },
      isCitySiege: false,
      isEarlySession: true,
    });
    expect(winBattle.outcome).toBe("VICTORY");
    expect(winBattle.attackerLosses).toBeGreaterThanOrEqual(50); // >= 5%
    expect(winBattle.attackerLosses).toBeLessThanOrEqual(200); // <= 20%

    // 2) 압도적 패배 케이스 -> 손실 25~40% 상한 & 초반 전멸 0%
    const loseBattle = simulateBattle({
      seed: 202,
      attacker: { name: "선봉", troopType: "ARCHER", troops: 1000, generals: [{ level: 5, general: MOCK_GENERAL }] },
      defender: { name: "대군", troopType: "CAVALRY", troops: 5000, generals: [{ level: 40, general: MOCK_GENERAL }] },
      isCitySiege: false,
      isEarlySession: true,
    });
    expect(loseBattle.outcome).toBe("DEFEAT");
    expect(loseBattle.attackerLosses).toBeGreaterThanOrEqual(250); // >= 25%
    expect(loseBattle.attackerLosses).toBeLessThanOrEqual(400); // <= 40%
    expect(loseBattle.remainingAttackerTroops).toBeGreaterThanOrEqual(600); // 전멸 없음!

    // 3) 연참 파밍 방지: 자기 전력 40% 미만 격파 카운트 제외
    expect(isEligibleForKillStreak(1000, 399)).toBe(false);
    expect(isEligibleForKillStreak(1000, 400)).toBe(true);
    expect(isEligibleForKillStreak(1000, 600)).toBe(true);

    // 4) 징병·회복 대기 이중 중첩 방지 (긴 쪽만 적용 + 어떤 정비도 90초 상한 초과 금지)
    const delay = computeEffectiveReadyDelaySeconds({ recruitWaitSeconds: 45, staminaRecoveryWaitSeconds: 120 });
    expect(delay.effectiveWaitSeconds).toBe(90);
    expect(delay.savedOverlapSeconds).toBe(45);
  });

  it("전력 1,000 스케일 환산 · 출진 전 직행/우회 비교 · 첫 승리 2택 자원 비교 · 15분 루프 시뮬레이션(90초 무결정 대기 금지)이 정합하다", () => {
    expect(scaleLegacyPowerTo1000(9000)).toBe(1000);
    expect(scaleLegacyPowerTo1000(8400)).toBe(933);
    expect(STARTER_GENERAL_CHOICES).toHaveLength(3);
    expect(FIRST_VICTORY_RESOURCE_CHOICES).toHaveLength(2);

    const plans = predictMarchRoutePlans({
      distanceTiles: 6,
      attackerTroops: 1000,
      defenderPower: 600,
      onRoad: false,
    });
    expect(plans.direct.marchSeconds).toBe(48);
    expect(plans.detour.marchSeconds).toBe(40); // (6+2)*5 = 40초
    expect(plans.detour.expectedLossMax).toBeLessThan(plans.direct.expectedLossMax);

    // 첫 목표 약 6타일 탐색
    const target = findFirstLoopTargetTile({
      tiles: [
        { q: 16, r: 16, terrain: "FARM", resourceLevel: 2, cityId: null, ownerPlayerId: null },
        { q: 21, r: 16, terrain: "FOREST", resourceLevel: 3, cityId: null, ownerPlayerId: null },
      ],
      homeQ: 15,
      homeR: 16,
    });
    expect(target?.distance).toBe(6);

    // 15분 루프 시뮬레이션 타임라인 (15분 = 900초 이내 완주, 90초 초과 무결정 대기 0건 검증)
    const timeline = simulateFirst15MinuteLoopTimeline();
    expect(timeline.length).toBeGreaterThanOrEqual(10);
    expect(timeline[timeline.length - 1]!.elapsedSec).toBeLessThanOrEqual(900);
    for (let i = 1; i < timeline.length; i++) {
      const gap = timeline[i]!.elapsedSec - timeline[i - 1]!.elapsedSec;
      // 공성/연참 시연 구간 제외 행군·전투 구간 모두 90초 이하 체크
      if (timeline[i]!.elapsedSec < 400) {
        expect(gap).toBeLessThanOrEqual(PLAYER_LOOP_NUMBERS.MAX_UNDECIDED_MARCH_WAIT_SEC);
      }
    }

    // 공성 루프 검증
    const r2 = calculateRoadConstructionRate({ assignedEngineerSquads: 2 });
    const r8 = calculateRoadConstructionRate({ assignedEngineerSquads: 8 });
    expect(r8.pointsPerTick).toBeGreaterThan(r2.pointsPerTick * 4);

    const withEscort = evaluateSiegeConvoyMovement({
      engineType: "SIEGE_RAM",
      convoySquadCount: 10,
      escortSquadCount: 4,
      targetTile: { terrain: "PLAIN", isRoad: true, ownerPlayerId: "p1" },
    });
    const withoutEscort = evaluateSiegeConvoyMovement({
      engineType: "SIEGE_RAM",
      convoySquadCount: 10,
      escortSquadCount: 0,
      targetTile: { terrain: "PLAIN", isRoad: true, ownerPlayerId: "p1" },
    });
    expect(withoutEscort.speedMultiplier).toBeLessThan(withEscort.speedMultiplier);

    const rangedFinal = evaluateSiegeWallHit({
      currentDurability: 1000,
      maxDurability: 20_000,
      sourceKind: "RANGED_SQUAD",
      rawDamage: 2000,
      attackerName: "황충",
      aliveGarrisonSquads: 0,
    });
    expect(rangedFinal.capturedByFinalTick).toBe(false);
    expect(rangedFinal.durabilityAfter).toBe(1000);
    expect(rangedFinal.feedbackLabel).toContain("성벽 5% 이하에서는 원거리로 마무리할 수 없습니다");
  });

  it("applyEarlyLoopLossCaps 초반 전멸 방지 · 패배 손실 소수점 정확도(-304 = 30.4%) 및 단일 출처 기부 표시 일치 검증", () => {
    const lose = applyEarlyLoopLossCaps({ outcome: "DEFEAT", initialTroops: 1000, rawLossRatio: 0.99, isEarlySession: true });
    expect(lose.remainingTroops).toBe(600);
    expect(lose.preventedWipeout).toBe(true);
    expect(PLAYER_LOOP_NUMBERS.ALLOW_WIPEOUT_AFTER_EARLY_SESSION).toBe(false);

    // A-7: -304면 정확히 30.4% (정수 반올림 오차 0%)
    const exact304 = applyEarlyLoopLossCaps({ outcome: "DEFEAT", initialTroops: 1000, rawLossRatio: 0.304, isEarlySession: true });
    expect(exact304.losses).toBe(304);
    expect((exact304.lossRatio * 100).toFixed(1)).toBe("30.4");

    // A-3: 기부 패널·속보·성채 표시의 물품명·기부처 단일 출처 일치
    const infoA = resolveCityDonationInfo({
      name: "낙양 황성",
      regionName: "사예",
      bounty: {
        id: "b-luoyang",
        cityId: "c-luoyang",
        bountyTitle: "따뜻한 겨울 패딩·구호품 300세트",
        bountyDescription: "낙양 황성 공성 성공 시 전달",
        sponsorName: "취약계층 아동·노인 복지기관",
        estimatedValueKrw: 10_000_000,
        status: "OPEN",
        predictionGameId: null,
        winnerLabel: null,
        confirmedAt: null,
      },
    });
    const infoFallback = resolveCityDonationInfo({
      name: "낙양 황성",
      regionName: "사예",
      bounty: null,
    });
    expect(infoA.itemLabel).toBe("따뜻한 겨울 패딩·구호품 300세트");
    expect(infoA.recipientLabel).toBe("취약계층 아동·노인 복지기관");
    expect(infoFallback.itemLabel).toBe("PosMul K-물품기부 패키지");
    expect(infoFallback.recipientLabel).toBe("사예 지역아동센터 연합회");
  });

  it("두 번째 목표 사슬(통일 정비 ≤90초 · 공병 도로 · 충차 호위 · 압축 없는 실측 전체 타임라인 15분 이내 완주)이 정합하다", () => {
    // B-11: 패배 비용 체감 & 통일 정비 시간 (잔여 640명, 체력 55 -> 보충 360명, 징병 54초 vs 회복 90초 → 긴 쪽 90초)
    const rec = calculateDefeatRecoveryPlan({ remainingTroops: 640, currentStamina: 55 });
    expect(rec.lossesToRefill).toBe(360);
    expect(rec.refillFoodCost).toBe(720);
    expect(rec.refillWoodCost).toBe(360);
    expect(rec.refillIronCost).toBe(360);
    expect(rec.recruitWaitSeconds).toBe(54);
    expect(rec.staminaRecoverySeconds).toBe(90);
    expect(rec.effectiveFullPrepSeconds).toBe(90);
    expect(rec.effectiveFullPrepSeconds).toBeLessThanOrEqual(PLAYER_LOOP_NUMBERS.MAX_PREP_WAIT_SECONDS);
    expect(rec.immediateRedeployTroops).toBe(640);
    expect(rec.fullPrepTroops).toBe(1000);

    // 공병 모집 2종 & 충차 호위 3종 속도 계층 검증
    expect(ROAD_ENGINEER_PLAN_OPTIONS).toHaveLength(2);
    expect(ROAD_ENGINEER_PLAN_OPTIONS[1]!.buildDurationSec).toBeLessThan(
      ROAD_ENGINEER_PLAN_OPTIONS[0]!.buildDurationSec
    );
    expect(CONVOY_ESCORT_OPTIONS).toHaveLength(3);
    const speeds = CONVOY_ESCORT_OPTIONS.map(
      (opt) =>
        evaluateSiegeConvoyMovement({
          engineType: "SIEGE_RAM",
          convoySquadCount: opt.convoySquadCount,
          escortSquadCount: opt.escortSquadCount,
          targetTile: { terrain: "PLAIN", isRoad: true, ownerPlayerId: "me" },
        }).speedMultiplier
    );
    expect(speeds[0]!).toBeLessThan(speeds[1]!);
    expect(speeds[1]!).toBeLessThan(speeds[2]!);

    // B-13: 압축 없는 실측 전체 타임라인 (00:00 ~ 08:33, 513초 <= 900초, 전 구간 90초 초과 무결정 대기 0건)
    const chain = simulateSecondGoalChainTimeline();
    expect(chain.length).toBeGreaterThanOrEqual(15);
    expect(chain[0]!.elapsedSec).toBe(0);
    expect(chain[chain.length - 1]!.elapsedSec).toBeLessThanOrEqual(900);
    for (let i = 1; i < chain.length; i++) {
      const gap = chain[i]!.elapsedSec - chain[i - 1]!.elapsedSec;
      expect(gap).toBeLessThanOrEqual(PLAYER_LOOP_NUMBERS.MAX_UNDECIDED_MARCH_WAIT_SEC);
    }
  });

  it("72시간 3일천하 정본(Day 1/2/3 목표 · 카운트다운 · 라운지 세력/역할 · 공병/운송 무과금 우대 랭킹 · 다음 시즌 예고)이 정합하다", () => {
    expect(SEASON_DURATION_HOURS).toBe(72);
    expect(SEASON_DURATION_SECONDS).toBe(72 * 3600);
    expect(SEASON_THREE_DAY_BLUEPRINT).toHaveLength(3);
    expect(formatCountdown72h(72 * 3600)).toBe("72:00:00");
    expect(formatCountdown72h(3661)).toBe("01:01:01");

    const day1 = getSeasonPhaseInfo(0);
    const day2 = getSeasonPhaseInfo(25 * 3600);
    const day3 = getSeasonPhaseInfo(50 * 3600);
    const ended = getSeasonPhaseInfo(72 * 3600);
    expect(day1.phaseLabel).toBe("진출");
    expect(day2.phaseLabel).toBe("공성 준비");
    expect(day3.phaseLabel).toBe("최종 공성");
    expect(ended.isSeasonEnded).toBe(true);
    expect(ended.phaseLabel).toContain("기부 확정");

    // 라운지 세력 3종 & 역할 4종(공병·운송 무과금 ×1.5 우대)
    expect(SEASON_FACTION_CHOICES).toHaveLength(3);
    expect(SEASON_ROLE_CHOICES).toHaveLength(4);
    const f2pRoles = SEASON_ROLE_CHOICES.filter((r) => r.f2pBoosted).map((r) => r.id);
    expect(f2pRoles).toEqual(["ENGINEER", "LOGISTICS"]);

    // 공병 역할 선택 + 도로 4칸 건설 시 무과금 우대 가산점 반영 검증
    const mockPlayerBase = {
      seasonId: "s1",
      userId: null,
      factionType: "USER" as const,
      allianceId: null,
      colorHex: "#34D399",
      homeQ: 15,
      homeR: 15,
      resources: { food: 1000, wood: 1000, iron: 1000, stone: 1000, gold: 100 },
      hourlyRates: { food: 100, wood: 100, iron: 100, stone: 100, gold: 0 },
      storageCap: 50000,
      reserveTroops: 1000,
      maxReserveTroops: 5000,
      woundedTroops: 0,
      fameMaxTiles: 20,
      buildings: { hall: 3, farm: 1, lumber: 1, iron_mine: 1, quarry: 1, barracks: 1, warehouse: 1, wall: 1 },
      gachaPityCount: 0,
      claimedQuests: [] as string[],
      lastFreeSummonAt: null,
      policyCode: "FARM_ARMY" as const,
      lastExpeditionAt: null,
      tacticPoints: 0,
      lastSyncedAt: new Date().toISOString(),
      newbieShieldUntil: new Date().toISOString(),
    };
    const ranking = computeSeasonContributionRanking({
      players: [
        { ...mockPlayerBase, id: "p-eng", nickname: "공병유저" },
        { ...mockPlayerBase, id: "p-van", nickname: "주력유저" },
      ],
      alliances: [],
      tiles: [],
      cities: [],
      myPlayerId: "p-eng",
      mySelectedRole: "ENGINEER",
      myLoopRoadBuiltCount: 4,
      myLoopConvoyCompleted: false,
    });
    const engRow = ranking.find((r) => r.player.id === "p-eng")!;
    expect(engRow.f2pBoosted).toBe(true);
    expect(engRow.engineerRoadScore).toBeGreaterThan(0);
    expect(engRow.f2pRoleBonusScore).toBe(Math.round(engRow.engineerRoadScore * 0.5));
    expect(NEXT_SEASON_PREVIEW.nextSeasonNumber).toBe(2);
    expect(NEXT_SEASON_PREVIEW.title).toContain("72시간 3일천하");
    expect(NEXT_SEASON_PREVIEW.expansionHint).toContain("삼국지");

    // A-1: 시즌 1 삼국지 외 타 문명 무장 노출 차단 필터
    const filtered = filterSeason1ThreeKingdomsGenerals([
      { code: "ZHAO_YUN", faction: "SHU" },
      { code: "CAO_CAO", faction: "WEI" },
      { code: "MOCK_OTHER_CIV", faction: "WESTERN" },
    ]);
    expect(filtered.map((g) => g.code)).toEqual(["ZHAO_YUN", "CAO_CAO"]);
  });

  it("다중 입장 코드 파싱 · 게스트/로그인 저장소 완전 분리 · PMP 활동 연결 지점이 정합하다", () => {
    const prevEnv = process.env.GAME_SLG_ACCESS_CODE;
    try {
      process.env.GAME_SLG_ACCESS_CODE = "CODE-A, CODE-B";
      expect(getConfiguredAccessCodes()).toEqual(["CODE-A", "CODE-B"]);
      expect(matchConfiguredAccessCode("CODE-A")).toBe("CODE-A");
      expect(matchConfiguredAccessCode("CODE-B")).toBe("CODE-B");
      expect(matchConfiguredAccessCode("WRONG")).toBeNull();
    } finally {
      if (prevEnv === undefined) delete process.env.GAME_SLG_ACCESS_CODE;
      else process.env.GAME_SLG_ACCESS_CODE = prevEnv;
    }

    // D-14: 게스트 데모 vs 로그인 유저 네임스페이스 분리
    const guestKey = buildScopedStorageKey({
      baseKey: "posmul_slg_lounge_selection_v1",
      isGuestPreview: true,
      playerId: "p-1",
    });
    const userKey = buildScopedStorageKey({
      baseKey: "posmul_slg_lounge_selection_v1",
      isGuestPreview: false,
      playerId: "p-1",
    });
    expect(guestKey).toContain("guest_demo");
    expect(userKey).toContain("user_p-1");
    expect(guestKey).not.toBe(userKey);

    // D-13 & D-15: 서버 저장 구조 요약 및 활동 PMP 지급 연결 지점 5곳
    const summary = buildUserPersistenceSummary({
      isAuthenticated: true,
      isGuestPreview: false,
      season: {
        id: "s1",
        code: "S1",
        name: "S1",
        status: "ACTIVE",
        mapSize: 40,
        speedMultiplier: 1,
        holdDurationSeconds: 1800,
        nightShieldStartHour: 0,
        nightShieldEndHour: 8,
        newbieShieldHours: 24,
        seasonNumber: 1,
      },
      player: null,
      myGenerals: [],
      loungeSelection: null,
    });
    expect(summary.storageMode).toBe("GUEST_DEMO");
    expect(PMP_ACTIVITY_HOOK_POINTS).toHaveLength(5);
  });
});
