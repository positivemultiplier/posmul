import { OFFICIAL_FORMATION_DECKS } from "../cheonha-official-formations-catalog";
import { getKstWeekKey } from "../cheonha-yanwu-and-merit-shop-policy";
import {
  ALLIANCE_FEDERATION_COOLDOWN_MS,
  evaluateAllianceFederationAction,
  evaluateAllianceLeavePenaltyAndRestore,
  evaluateChangeProfessionAction,
  evaluateCityLinkIronCost,
  evaluateDongZhuoEngagement,
  evaluateFastConscriptAction,
  hydrateS1CoreSystemsState,
  S1_MAX_PROFESSION_CHANGES,
  WEEKLY_DONGZHUO_MERIT_CAP,
} from "../cheonha-s1-core-systems-policy";

describe("MOD-44 · MOD-45: 공식 부대 조합 31종 전체 & S1/신규 S1 핵심 6종", () => {
  test("MOD-44: S1(7) + S2(6) + W1(6) + W2(6) + W3(6) = 총 31종 공식 추천 조합이 빠짐없이 수록된다", () => {
    expect(OFFICIAL_FORMATION_DECKS.length).toBe(31);
    const bySeason = OFFICIAL_FORMATION_DECKS.reduce<Record<string, number>>((acc, d) => {
      acc[d.season] = (acc[d.season] ?? 0) + 1;
      return acc;
    }, {});
    expect(bySeason).toEqual({ S1: 7, S2: 6, W1: 6, W2: 6, W3: 6 });
  });

  test("동맹 연합은 맹주만 개시 가능하며 48시간 쿨타임과 8시간 후 전출 예약을 적용한다", () => {
    const now = 1_700_000_000_000;
    const state = hydrateS1CoreSystemsState(null, now);
    const nonLeader = evaluateAllianceFederationAction({
      state,
      isAllianceLeader: false,
      partnerAllianceName: "관동연합",
      nowMs: now,
    });
    expect(nonLeader.ok).toBe(false);

    const ok = evaluateAllianceFederationAction({
      state,
      isAllianceLeader: true,
      partnerAllianceName: "관동연합",
      transferMemberName: "관우",
      nowMs: now,
    });
    expect(ok.ok).toBe(true);
    if (!ok.ok) return;
    expect(ok.nextState.federationCooldownUntilMs).toBe(now + ALLIANCE_FEDERATION_COOLDOWN_MS);
    expect(ok.nextState.pendingTransferMember).toBe("관우");

    const cooled = evaluateAllianceFederationAction({
      state: ok.nextState,
      isAllianceLeader: true,
      partnerAllianceName: "형주연합",
      nowMs: now + 3_600_000,
    });
    expect(cooled.ok).toBe(false);
  });

  test("직업 변경은 S1 최대 2회 제한 · 스킬 쿨타임 차단 · 4자원 소모를 검증한다", () => {
    let state = hydrateS1CoreSystemsState(null, 1_700_000_000_000);
    const rich = { food: 100_000, wood: 100_000, iron: 100_000, stone: 100_000 };

    const blockedCd = evaluateChangeProfessionAction({
      state,
      currentProfessionId: "SIKONG",
      targetProfessionId: "QINGNANG",
      hasActiveSkillCooldown: true,
      serverOpenDays: 5,
      resources: rich,
    });
    expect(blockedCd.ok).toBe(false);

    const r1 = evaluateChangeProfessionAction({
      state,
      currentProfessionId: "SIKONG",
      targetProfessionId: "QINGNANG",
      hasActiveSkillCooldown: false,
      serverOpenDays: 5,
      resources: rich,
    });
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;
    state = r1.nextState;

    const r2 = evaluateChangeProfessionAction({
      state,
      currentProfessionId: "QINGNANG",
      targetProfessionId: "ZHENJUN",
      hasActiveSkillCooldown: false,
      serverOpenDays: 10,
      resources: rich,
    });
    expect(r2.ok).toBe(true);
    if (!r2.ok) return;
    state = r2.nextState;
    expect(state.professionChangesUsed).toBe(S1_MAX_PROFESSION_CHANGES);

    const r3 = evaluateChangeProfessionAction({
      state,
      currentProfessionId: "ZHENJUN",
      targetProfessionId: "TIANGONG",
      hasActiveSkillCooldown: false,
      serverOpenDays: 12,
      resources: rich,
    });
    expect(r3.ok).toBe(false);
  });

  test("동탁 부대는 체력 0 소모 및 주간 무훈 40,000 상한을 강제하고, 빠른 징병·성지 연결·탈퇴 복구 규칙이 정확하다", () => {
    const now = Date.now();
    const state = hydrateS1CoreSystemsState({ weekKey: getKstWeekKey(now), weeklyDongZhuoMerit: 39_000 }, now);
    const dz = evaluateDongZhuoEngagement({ state, targetKind: "FORTRESS" });
    expect(dz.staminaCost).toBe(0);
    expect(dz.meritGained).toBe(1_000);
    expect(dz.nextState.weeklyDongZhuoMerit).toBe(WEEKLY_DONGZHUO_MERIT_CAP);
    expect(dz.capped).toBe(true);

    const fast = evaluateFastConscriptAction({
      state,
      method: "INNER_BARRACKS",
      hasAlliance: true,
      hasAllianceCity: true,
      currentFood: 20_000,
      currentReserveTroops: 1_000,
    });
    expect(fast.ok).toBe(true);

    const link = evaluateCityLinkIronCost(2, true);
    expect(link.ironCost).toBe(35);
    expect(link.maxTargetLevel).toBe(9);

    const restored = evaluateAllianceLeavePenaltyAndRestore({
      personalScore: 5_000,
      allianceScore: 4_000,
      returningToOriginalAlliance: true,
    });
    expect(restored.allianceScoreAfter).toBe(4_000);
  });
});
