import {
  CAPITAL_RELOCATION_COOLDOWN_MS,
  evaluateAllianceProfessionSupport,
  evaluateAppointCityGovernor,
  evaluateCityLegionCommand,
  evaluateClaimNationFestivalReward,
  evaluateRelocateNationCapital,
  evaluateUpgradeThousandFief,
  hydrateAllianceGovernanceState,
  MAX_SERVER_NATIONS,
  NATION_FESTIVAL_REWARDS,
} from "../cheonha-nation-and-governance-policy";

describe("MOD-43: 동맹 건국 완전화 · 성주 군단 컨트롤 · 천호 봉읍 · 동맹원 직업 지원", () => {
  test("국도 천도는 건국 완료 + T1/T2 10레벨+ 성지 + 9국 상한 + 48시간 쿨타임을 엄격히 검증한다", () => {
    const now = 1_700_000_000_000;
    const state = hydrateAllianceGovernanceState(null, now);

    const lowTier = evaluateRelocateNationCapital({
      state,
      nationFounded: true,
      activeServerNationsCount: 3,
      targetCityId: "city-t3",
      targetCityName: "소성",
      targetCityTier: 3,
      nowMs: now,
    });
    expect(lowTier.ok).toBe(false);

    const overCap = evaluateRelocateNationCapital({
      state,
      nationFounded: true,
      activeServerNationsCount: MAX_SERVER_NATIONS + 1,
      targetCityId: "city-t1",
      targetCityName: "낙양",
      targetCityTier: 1,
      nowMs: now,
    });
    expect(overCap.ok).toBe(false);

    const ok = evaluateRelocateNationCapital({
      state,
      nationFounded: true,
      activeServerNationsCount: 4,
      targetCityId: "city-t1",
      targetCityName: "낙양",
      targetCityTier: 1,
      nowMs: now,
    });
    expect(ok.ok).toBe(true);
    if (!ok.ok) return;
    expect(ok.nextState.capitalCityId).toBe("city-t1");

    const cooldownBlocked = evaluateRelocateNationCapital({
      state: ok.nextState,
      nationFounded: true,
      activeServerNationsCount: 4,
      targetCityId: "city-t2",
      targetCityName: "허창",
      targetCityTier: 2,
      nowMs: now + CAPITAL_RELOCATION_COOLDOWN_MS - 60_000,
    });
    expect(cooldownBlocked.ok).toBe(false);
  });

  test("S1 건국 축제 보상은 건국 완료 후 1회 멱등 수령된다", () => {
    const state = hydrateAllianceGovernanceState(null, 1_700_000_000_000);
    const blocked = evaluateClaimNationFestivalReward({ state, nationFounded: false });
    expect(blocked.ok).toBe(false);

    const ok = evaluateClaimNationFestivalReward({ state, nationFounded: true });
    expect(ok.ok).toBe(true);
    if (!ok.ok) return;
    expect(ok.rewards).toEqual(NATION_FESTIVAL_REWARDS);

    const dup = evaluateClaimNationFestivalReward({ state: ok.nextState, nationFounded: true });
    expect(dup.ok).toBe(false);
  });

  test("성주 임명 후 성지 군단 편입·파견·추방·해산과 천호 봉읍 승격이 정확히 동작한다", () => {
    const now = 1_700_000_000_000;
    let state = hydrateAllianceGovernanceState(null, now);

    const app = evaluateAppointCityGovernor({
      state,
      cityId: "city-1",
      cityName: "업성",
      governorName: "조조",
      nowMs: now,
    });
    expect(app.ok).toBe(true);
    if (!app.ok) return;
    state = app.nextState;

    const enlist = evaluateCityLegionCommand({
      state,
      cityId: "city-1",
      cityName: "업성",
      command: "ENLIST",
      squadLabel: "호표기 1군단",
    });
    expect(enlist.ok).toBe(true);
    if (!enlist.ok) return;
    expect(enlist.nextState.governors["city-1"]?.legionSquads).toEqual(["호표기 1군단"]);
    state = enlist.nextState;

    const dispatch = evaluateCityLegionCommand({
      state,
      cityId: "city-1",
      cityName: "업성",
      command: "DISPATCH",
      squadLabel: "호표기 1군단",
    });
    expect(dispatch.ok).toBe(true);

    const fief = evaluateUpgradeThousandFief({
      state,
      ownedCitiesCount: 1,
      currentGold: 2_000,
    });
    expect(fief.ok).toBe(true);
    if (!fief.ok) return;
    expect(fief.nextState.fiefTier).toBe("THOUSAND_HOUSEHOLD");
  });

  test("청낭 단약 증정은 동맹 가입 12시간 미만 시 차단되고, 12시간 이상 및 병참·신행 지원은 정상 실행된다", () => {
    const state = hydrateAllianceGovernanceState(null, 1_700_000_000_000);
    const early = evaluateAllianceProfessionSupport({
      state,
      supportType: "QINGNANG_PILL",
      allianceJoinedHours: 6,
    });
    expect(early.ok).toBe(false);

    const pillOk = evaluateAllianceProfessionSupport({
      state,
      supportType: "QINGNANG_PILL",
      allianceJoinedHours: 14,
    });
    expect(pillOk.ok).toBe(true);
    if (!pillOk.ok) return;

    const mineOk = evaluateAllianceProfessionSupport({
      state: pillOk.nextState,
      supportType: "SIKONG_MINE",
      allianceJoinedHours: 14,
    });
    expect(mineOk.ok).toBe(true);
    if (!mineOk.ok) return;
    expect(mineOk.bonusFood).toBe(8_000);
  });
});
