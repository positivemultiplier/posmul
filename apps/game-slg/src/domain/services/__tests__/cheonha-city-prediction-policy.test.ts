import {
  CITY_PREDICTION_HIT_GOLD_REWARD,
  CITY_PREDICTION_HIT_MERIT_REWARD,
  createInitialCityPredictionsState,
  evaluateCityPredictionRewardClaim,
  evaluateCityPredictionVote,
  hydrateCityPredictionsState,
} from "../cheonha-city-prediction-policy";

describe("cheonha-city-prediction-policy (MOD-22)", () => {
  it("persists open city votes and allows updating before siege starts", () => {
    const s0 = createInitialCityPredictionsState();
    const v1 = evaluateCityPredictionVote({
      state: s0,
      cityId: "city-luoyang",
      choice: "USER",
      isClosed: false,
    });
    expect(v1.ok).toBe(true);
    if (!v1.ok) return;
    expect(v1.nextState.picksByCityId["city-luoyang"]).toBe("USER");

    const v2 = evaluateCityPredictionVote({
      state: v1.nextState,
      cityId: "city-luoyang",
      choice: "AI_WEI",
      isClosed: false,
    });
    expect(v2.ok).toBe(true);
    if (!v2.ok) return;
    expect(v2.nextState.picksByCityId["city-luoyang"]).toBe("AI_WEI");
  });

  it("blocks voting once siege or holding/donated status closes prediction", () => {
    const s0 = createInitialCityPredictionsState();
    const blocked = evaluateCityPredictionVote({
      state: s0,
      cityId: "city-xuchang",
      choice: "USER",
      isClosed: true,
    });
    expect(blocked.ok).toBe(false);
  });

  it("grants gold & merit rewards once on prediction hit and rejects misses or duplicate claims", () => {
    const hydrated = hydrateCityPredictionsState({
      picksByCityId: { "city-1": "USER", "city-2": "AI_WU", "city-bad": "INVALID" },
      claimedCityIds: [],
    });
    expect(hydrated.picksByCityId["city-bad"]).toBeUndefined();

    const miss = evaluateCityPredictionRewardClaim({
      state: hydrated,
      cityId: "city-2",
      cityStatus: "DONATED",
      actualWinner: "AI_WEI",
    });
    expect(miss.ok).toBe(false);

    const hit = evaluateCityPredictionRewardClaim({
      state: hydrated,
      cityId: "city-1",
      cityStatus: "DONATED",
      actualWinner: "USER",
    });
    expect(hit.ok).toBe(true);
    if (!hit.ok) return;
    expect(hit.goldReward).toBe(CITY_PREDICTION_HIT_GOLD_REWARD);
    expect(hit.meritReward).toBe(CITY_PREDICTION_HIT_MERIT_REWARD);
    expect(hit.nextState.claimedCityIds).toContain("city-1");

    const dup = evaluateCityPredictionRewardClaim({
      state: hit.nextState,
      cityId: "city-1",
      cityStatus: "DONATED",
      actualWinner: "USER",
    });
    expect(dup.ok).toBe(false);
  });
});
