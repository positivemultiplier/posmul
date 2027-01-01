/**
 * MOD-11: 《삼국지: 천하결전》 공식 가이드 — 동맹 혜택 (일일 봉록 · 성지 점령 참여 보상) SSOT
 */

import type { CityEntity } from "../entities/game-models";

export interface AllianceDailyStipendSpec {
  readonly allianceCityCount: number;
  readonly resourceEach: number;
  readonly goldReward: number;
  readonly alreadyClaimedToday: boolean;
  readonly canClaim: boolean;
  readonly summaryLabel: string;
}

export function evaluateAllianceDailyStipend(params: {
  readonly inAlliance: boolean;
  readonly allianceCities: ReadonlyArray<Pick<CityEntity, "tier">>;
  readonly lastStipendDayKey: string | null | undefined;
  readonly todayKey: string;
}): AllianceDailyStipendSpec {
  const alreadyClaimedToday = params.lastStipendDayKey === params.todayKey;
  if (!params.inAlliance) {
    return {
      allianceCityCount: 0,
      resourceEach: 0,
      goldReward: 0,
      alreadyClaimedToday: false,
      canClaim: false,
      summaryLabel: "동맹 가입 후 일일 봉록을 수령할 수 있습니다.",
    };
  }
  let resourceEach = 500;
  let goldReward = 300;
  for (const city of params.allianceCities) {
    if (city.tier === 1) {
      resourceEach += 3000;
      goldReward += 1500;
    } else if (city.tier === 2) {
      resourceEach += 1500;
      goldReward += 800;
    } else {
      resourceEach += 700;
      goldReward += 400;
    }
  }
  return {
    allianceCityCount: params.allianceCities.length,
    resourceEach,
    goldReward,
    alreadyClaimedToday,
    canClaim: !alreadyClaimedToday,
    summaryLabel: `동맹 성지 ${params.allianceCities.length}개 기준 · 4대 자원 +${resourceEach.toLocaleString()} · 동전 +${goldReward.toLocaleString()}`,
  };
}

export interface AllianceCitySiegeRewardResult {
  readonly ok: boolean;
  readonly reason: string;
  readonly goldReward: number;
  readonly meritReward: number;
}

export function evaluateAllianceCityReward(params: {
  readonly cityName: string;
  readonly cityTier: number;
  readonly isAllianceOwned: boolean;
  readonly alreadyClaimed: boolean;
}): AllianceCitySiegeRewardResult {
  if (!params.isAllianceOwned) {
    return {
      ok: false,
      reason: "소속 동맹이 점령한 성지의 보상만 수령할 수 있습니다.",
      goldReward: 0,
      meritReward: 0,
    };
  }
  if (params.alreadyClaimed) {
    return {
      ok: false,
      reason: `${params.cityName} 점령 보상은 이미 수령했습니다.`,
      goldReward: 0,
      meritReward: 0,
    };
  }
  const tierBonus = params.cityTier === 1 ? 2 : params.cityTier === 2 ? 1.5 : 1;
  const goldReward = Math.round(1000 * tierBonus);
  const meritReward = Math.round(250 * tierBonus);
  return {
    ok: true,
    reason: `${params.cityName} 점령 기념 보상 수령! 동전 +${goldReward.toLocaleString()} · 전공 +${meritReward}`,
    goldReward,
    meritReward,
  };
}
