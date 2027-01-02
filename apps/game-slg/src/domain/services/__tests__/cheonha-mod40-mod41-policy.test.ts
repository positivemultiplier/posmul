import {
  filterOfficialFormationDecks,
  OFFICIAL_FORMATION_DECKS,
} from "../cheonha-official-formations-catalog";
import {
  computePersonalSeasonScore,
  createDefaultSeasonSettlementState,
  evaluateClaimSeasonSettlementMilestone,
  evaluateToggleSeasonHeirloom,
  hydrateSeasonSettlementState,
  MAX_SAVED_HEIRLOOMS,
} from "../cheonha-season-settlement-policy";

describe("MOD-40: 시즌별 공식 부대 조합 도감", () => {
  it("S1~W3 5개 시즌 공식 추천 조합이 모두 등록되어 있고 무장명 검색·보유 매칭이 작동한다", () => {
    expect(OFFICIAL_FORMATION_DECKS.length).toBeGreaterThanOrEqual(15);
    const seasons = new Set(OFFICIAL_FORMATION_DECKS.map((d) => d.season));
    expect(seasons).toEqual(new Set(["S1", "S2", "W1", "W2", "W3"]));

    const filtered = filterOfficialFormationDecks({
      season: "ALL",
      query: "제갈량",
      ownedGeneralNames: ["조운", "제갈량", "황월영"],
      prioritizeOwned: true,
    });
    expect(filtered.length).toBeGreaterThanOrEqual(2);
    expect(filtered[0]?.ownedCount).toBe(3);
  });
});

describe("MOD-41: 시즌 결산 · 개인 시즌 점수 · 계승 장비 저장", () => {
  it("무훈·영토·공성·동맹 점수로 개인 시즌 점수 및 패업/축록/개척 정원을 판정한다", () => {
    const pioneer = computePersonalSeasonScore({
      meritPoints: 100,
      ownedTilesCount: 10,
      allianceOwnedCitiesCount: 0,
      allianceHegemonyScore: 0,
    });
    expect(pioneer.settlementTier).toBe("PIONEER");

    const challenger = computePersonalSeasonScore({
      meritPoints: 1500,
      ownedTilesCount: 25,
      allianceOwnedCitiesCount: 1,
      allianceHegemonyScore: 200,
    });
    expect(challenger.settlementTier).toBe("CHALLENGER");

    const lord = computePersonalSeasonScore({
      meritPoints: 3000,
      ownedTilesCount: 40,
      allianceOwnedCitiesCount: 2,
      allianceHegemonyScore: 500,
    });
    expect(lord.settlementTier).toBe("HEGEMONY_LORD");
    expect(lord.totalScore).toBeGreaterThanOrEqual(8000);
  });

  it("계승 장비 최대 2점 제한 및 마일스톤 멱등 수령을 검증한다", () => {
    let state = createDefaultSeasonSettlementState(1000);
    const r1 = evaluateToggleSeasonHeirloom({ state, itemId: "eq-1", label: "청룡언월도", nowMs: 1100 });
    expect(r1.ok).toBe(true);
    if (r1.ok) state = r1.nextState;

    const r2 = evaluateToggleSeasonHeirloom({ state, itemId: "eq-2", label: "적토마", nowMs: 1200 });
    expect(r2.ok).toBe(true);
    if (r2.ok) state = r2.nextState;

    expect(state.savedHeirlooms.length).toBe(MAX_SAVED_HEIRLOOMS);

    const r3 = evaluateToggleSeasonHeirloom({ state, itemId: "eq-3", label: "의천검", nowMs: 1300 });
    expect(r3.ok).toBe(false);

    const claim = evaluateClaimSeasonSettlementMilestone({
      state,
      tier: 1,
      currentTotalScore: 2000,
      nowMs: 1400,
    });
    expect(claim.ok).toBe(true);
    if (claim.ok) {
      expect(claim.goldReward).toBe(200);
      const dup = evaluateClaimSeasonSettlementMilestone({
        state: claim.nextState,
        tier: 1,
        currentTotalScore: 2000,
        nowMs: 1500,
      });
      expect(dup.ok).toBe(false);
    }

    const hydrated = hydrateSeasonSettlementState({
      savedHeirlooms: [{ itemId: "eq-1", label: "청룡언월도", savedAtMs: 100 }],
      claimedMilestoneTiers: [1, 99, 1],
    });
    expect(hydrated.savedHeirlooms.length).toBe(1);
    expect(hydrated.claimedMilestoneTiers).toEqual([1]);
  });
});
