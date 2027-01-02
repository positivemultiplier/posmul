import {
  OFFICIAL_S1_CITY_REWARDS,
  type OfficialS1CityRewardSpec,
} from "./cheongyeol-siege-hegemony";

/**
 * MOD-26: 《삼국지: 천하결전》 S1 성지 15종 패업표 첫 점령 보상 실서버 DB 수령 정책
 * - buildings_json.s1_city_first_capture_claimed (string[]) 에 영속화
 */

export function hydrateS1CityFirstCaptureClaimed(raw: unknown): ReadonlyArray<string> {
  if (!Array.isArray(raw)) return [];
  const validIds = new Set(OFFICIAL_S1_CITY_REWARDS.map((c) => c.id));
  return Array.from(
    new Set(raw.filter((v): v is string => typeof v === "string" && validIds.has(v)))
  );
}

export interface S1CityUnlockCheck {
  readonly unlocked: boolean;
  readonly requirementLabel: string;
}

export function checkS1CityRewardUnlock(params: {
  readonly spec: OfficialS1CityRewardSpec;
  readonly alliedCityCount: number;
  readonly ownedTileCount: number;
  readonly capitalOwned: boolean;
}): S1CityUnlockCheck {
  const { spec, alliedCityCount, ownedTileCount, capitalOwned } = params;
  if (spec.level >= 16) {
    return {
      unlocked: capitalOwned,
      requirementLabel: "낙양 점령",
    };
  }
  if (spec.level >= 13) {
    return {
      unlocked: alliedCityCount >= 3,
      requirementLabel: "성채 3개 이상 점령",
    };
  }
  if (spec.level >= 10) {
    return {
      unlocked: alliedCityCount >= 2 || ownedTileCount >= 20,
      requirementLabel: "성채 2개 또는 영토 20칸",
    };
  }
  if (spec.level >= 7) {
    return {
      unlocked: alliedCityCount >= 1 || ownedTileCount >= 10,
      requirementLabel: "성채 1개 또는 영토 10칸",
    };
  }
  return {
    unlocked: alliedCityCount >= 1 || ownedTileCount >= 3,
    requirementLabel: "영토 3칸 이상 개척",
  };
}

export function evaluateS1CityFirstCaptureClaim(params: {
  readonly claimedIds: ReadonlyArray<string>;
  readonly citySpecId: string;
  readonly alliedCityCount: number;
  readonly ownedTileCount: number;
  readonly capitalOwned: boolean;
}):
  | { readonly ok: false; readonly reason: string }
  | {
      readonly ok: true;
      readonly spec: OfficialS1CityRewardSpec;
      readonly goldReward: number;
      readonly tacticPointsReward: number;
      readonly meritReward: number;
      readonly nextClaimedIds: ReadonlyArray<string>;
    } {
  const spec = OFFICIAL_S1_CITY_REWARDS.find((c) => c.id === params.citySpecId);
  if (!spec) {
    return { ok: false, reason: "존재하지 않는 S1 패업 성지 보상입니다." };
  }
  if (params.claimedIds.includes(spec.id)) {
    return { ok: false, reason: `[${spec.cityType} Lv.${spec.level}] 첫 점령 보상은 이미 수령했습니다.` };
  }

  const unlock = checkS1CityRewardUnlock({
    spec,
    alliedCityCount: params.alliedCityCount,
    ownedTileCount: params.ownedTileCount,
    capitalOwned: params.capitalOwned,
  });
  if (!unlock.unlocked) {
    return {
      ok: false,
      reason: `해금 조건 미달: ${unlock.requirementLabel} 달성 후 수령할 수 있습니다.`,
    };
  }

  const goldReward = Math.max(
    50,
    spec.firstCaptureGold + Math.min(20_000, Math.round(spec.firstCaptureCopper / 20))
  );
  const tacticPointsReward = Math.max(30, spec.firstCaptureBooks * 15);
  const meritReward = Math.max(50, spec.hegemonyScore * 2);

  return {
    ok: true,
    spec,
    goldReward,
    tacticPointsReward,
    meritReward,
    nextClaimedIds: [...params.claimedIds, spec.id],
  };
}
