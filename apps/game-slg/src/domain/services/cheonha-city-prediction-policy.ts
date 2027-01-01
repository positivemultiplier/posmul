/**
 * MOD-22: 기부 성채 수성 승자 예측 투표 & 적중 보상(황금 +500 · 전공 +300) 실서버 DB 영속화 정책
 * - buildings_json.city_predictions 에 영속화 (기존 localStorage 제거)
 */

export const CITY_PREDICTION_CHOICES = ["USER", "AI_WEI", "AI_WU", "NEUTRAL"] as const;
export type CityPredictionChoice = (typeof CITY_PREDICTION_CHOICES)[number];

export const CITY_PREDICTION_HIT_GOLD_REWARD = 500;
export const CITY_PREDICTION_HIT_MERIT_REWARD = 300;

export interface CityPredictionsServerState {
  readonly picksByCityId: Readonly<Record<string, CityPredictionChoice>>;
  readonly claimedCityIds: ReadonlyArray<string>;
}

const VALID_CHOICE_SET = new Set<string>(CITY_PREDICTION_CHOICES);

export function createInitialCityPredictionsState(): CityPredictionsServerState {
  return {
    picksByCityId: {},
    claimedCityIds: [],
  };
}

export function hydrateCityPredictionsState(raw: unknown): CityPredictionsServerState {
  if (!raw || typeof raw !== "object") {
    return createInitialCityPredictionsState();
  }
  const obj = raw as Record<string, unknown>;
  const picksByCityId: Record<string, CityPredictionChoice> = {};
  if (obj.picksByCityId && typeof obj.picksByCityId === "object") {
    for (const [cityId, val] of Object.entries(obj.picksByCityId as Record<string, unknown>)) {
      if (typeof val === "string" && VALID_CHOICE_SET.has(val)) {
        picksByCityId[cityId] = val as CityPredictionChoice;
      }
    }
  }
  const claimedCityIds = Array.isArray(obj.claimedCityIds)
    ? Array.from(new Set(obj.claimedCityIds.filter((v): v is string => typeof v === "string")))
    : [];

  return {
    picksByCityId,
    claimedCityIds,
  };
}

export function evaluateCityPredictionVote(params: {
  readonly state: CityPredictionsServerState;
  readonly cityId: string;
  readonly choice: CityPredictionChoice;
  readonly isClosed: boolean;
}):
  | { readonly ok: false; readonly reason: string }
  | { readonly ok: true; readonly nextState: CityPredictionsServerState } {
  if (params.isClosed) {
    return {
      ok: false,
      reason: "공성전이 개시되었거나 이미 수성·기부가 확정된 성채는 예측 투표가 마감되었습니다.",
    };
  }
  return {
    ok: true,
    nextState: {
      picksByCityId: {
        ...params.state.picksByCityId,
        [params.cityId]: params.choice,
      },
      claimedCityIds: params.state.claimedCityIds,
    },
  };
}

export function evaluateCityPredictionRewardClaim(params: {
  readonly state: CityPredictionsServerState;
  readonly cityId: string;
  readonly cityStatus: string;
  readonly actualWinner: CityPredictionChoice;
}):
  | { readonly ok: false; readonly reason: string }
  | {
      readonly ok: true;
      readonly goldReward: number;
      readonly meritReward: number;
      readonly nextState: CityPredictionsServerState;
    } {
  if (params.cityStatus !== "DONATED") {
    return { ok: false, reason: "아직 기부 수성이 확정되지 않은 성채입니다." };
  }
  const myPick = params.state.picksByCityId[params.cityId];
  if (!myPick) {
    return { ok: false, reason: "해당 성채에 투표한 예측 기록이 없습니다." };
  }
  if (myPick !== params.actualWinner) {
    return { ok: false, reason: "예측한 세력과 최종 수성 세력이 일치하지 않습니다." };
  }
  if (params.state.claimedCityIds.includes(params.cityId)) {
    return { ok: false, reason: "이미 이 성채의 예측 적중 보상을 수령했습니다." };
  }

  return {
    ok: true,
    goldReward: CITY_PREDICTION_HIT_GOLD_REWARD,
    meritReward: CITY_PREDICTION_HIT_MERIT_REWARD,
    nextState: {
      picksByCityId: params.state.picksByCityId,
      claimedCityIds: [...params.state.claimedCityIds, params.cityId],
    },
  };
}
