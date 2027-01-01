/**
 * 《삼국지: 천하결전》 MOD-13 동맹 계책 4종 & 동맹 성지 12종 건물 건설 도메인 정책 (SSOT)
 * - 외부 의존성 0 (순수 함수)
 */

import {
  ALLIANCE_STRATAGEMS,
  ALLIANCE_STRATAGEM_CONTRIBUTION_COST,
  getStratagemSharedCooldownSec,
  type ActiveStratagemEffect,
  type AllianceStratagemId,
} from "./operations-and-events-policy";
import {
  OFFICIAL_ALLIANCE_CITY_BUILDINGS,
  type AllianceCityBuildingId,
} from "./cheongyeol-alliance-buildings";

export const ALLIANCE_CITY_BUILDING_GOLD_COST = 500;

export interface PlayerAllianceStratagemsState {
  readonly lastUsedAtMs: number | null;
  readonly activeEffects: ReadonlyArray<ActiveStratagemEffect>;
}

/**
 * 동맹 계책 4종(매복·화공·군량차단·신속행군) 실서버 실행 판정 (순수 함수)
 */
export function evaluateAllianceStratagemUse(params: {
  readonly hasAlliance: boolean;
  readonly stratagemId: AllianceStratagemId;
  readonly targetKey: string;
  readonly targetLabel: string;
  readonly currentMerit: number;
  readonly state?: PlayerAllianceStratagemsState | null;
  readonly nowMs: number;
}):
  | {
      readonly ok: true;
      readonly costMerit: number;
      readonly nextState: PlayerAllianceStratagemsState;
      readonly note: string;
    }
  | { readonly ok: false; readonly reason: string } {
  const { hasAlliance, stratagemId, targetKey, targetLabel, currentMerit, state, nowMs } = params;
  if (!hasAlliance) {
    return { ok: false, reason: "동맹에 소속되어 있어야 동맹 계책을 발동할 수 있습니다." };
  }
  const spec = ALLIANCE_STRATAGEMS.find((s) => s.id === stratagemId);
  if (!spec) {
    return { ok: false, reason: "알 수 없는 동맹 계책입니다." };
  }
  const cdSec = getStratagemSharedCooldownSec(state?.lastUsedAtMs ?? null, nowMs);
  if (cdSec > 0) {
    const mins = Math.ceil(cdSec / 60);
    return { ok: false, reason: `동맹 계책 공유 쿨타임이 약 ${mins}분 남았습니다.` };
  }
  if (currentMerit < ALLIANCE_STRATAGEM_CONTRIBUTION_COST) {
    return {
      ok: false,
      reason: `전공이 부족합니다. (필요 ${ALLIANCE_STRATAGEM_CONTRIBUTION_COST} / 보유 ${currentMerit})`,
    };
  }
  const liveEffects = (state?.activeEffects ?? []).filter((e) => e.expiresAtMs > nowMs);
  const duplicated = liveEffects.some(
    (e) => e.stratagemId === stratagemId && e.targetKey === targetKey
  );
  if (duplicated) {
    return { ok: false, reason: `이미 [${targetLabel}]에 동일한 계책이 적용 중입니다.` };
  }

  const nextEffect: ActiveStratagemEffect = {
    id: `${stratagemId}:${targetKey}:${nowMs}`,
    stratagemId,
    targetKey,
    targetLabel,
    appliedAtMs: nowMs,
    expiresAtMs: nowMs + spec.durationSec * 1000,
  };

  return {
    ok: true,
    costMerit: ALLIANCE_STRATAGEM_CONTRIBUTION_COST,
    nextState: {
      lastUsedAtMs: nowMs,
      activeEffects: [...liveEffects, nextEffect],
    },
    note: `📜 동맹 계책 [${spec.name}] 발동! (${targetLabel} · ${spec.effectSummary})`,
  };
}

/**
 * 성지 등급(tier 1/2/3)을 천하결전 공식 성지 레벨(Lv.20/Lv.15/Lv.10)로 환산한다.
 */
export function resolveOfficialCityLevelFromTier(tier: number, cityName?: string): {
  readonly cityLevel: number;
  readonly isLuoyang: boolean;
} {
  const isLuoyang = Boolean(cityName && cityName.includes("낙양"));
  if (tier <= 1 || isLuoyang) return { cityLevel: 20, isLuoyang: true };
  if (tier === 2) return { cityLevel: 15, isLuoyang: false };
  return { cityLevel: 10, isLuoyang: false };
}

/**
 * 동맹 성지 12종 건물 건설 검증 (순수 함수)
 */
export function evaluateAllianceCityBuildingConstruct(params: {
  readonly cityLevel: number;
  readonly isLuoyang: boolean;
  readonly buildingId: AllianceCityBuildingId;
  readonly existingBuildingIds: ReadonlyArray<AllianceCityBuildingId>;
  readonly currentGold: number;
}):
  | {
      readonly ok: true;
      readonly goldCost: number;
      readonly nextBuildingIds: ReadonlyArray<AllianceCityBuildingId>;
      readonly note: string;
    }
  | { readonly ok: false; readonly reason: string } {
  const { cityLevel, isLuoyang, buildingId, existingBuildingIds, currentGold } = params;
  const spec = OFFICIAL_ALLIANCE_CITY_BUILDINGS.find((b) => b.id === buildingId);
  if (!spec) return { ok: false, reason: "존재하지 않는 성지 건물입니다." };

  if (spec.luoyangOnly && !isLuoyang) {
    return { ok: false, reason: `[${spec.name}]은(는) 낙양(Lv.20) 전용 건물입니다.` };
  }
  if (cityLevel < spec.minCityLevel) {
    return {
      ok: false,
      reason: `[${spec.name}]은(는) 성지 Lv.${spec.minCityLevel} 이상부터 건설할 수 있습니다.`,
    };
  }
  const maxCount = spec.recommendedCount ?? 1;
  const currentCount = existingBuildingIds.filter((id) => id === buildingId).length;
  if (currentCount >= maxCount) {
    return {
      ok: false,
      reason:
        maxCount > 1
          ? `[${spec.name}]은(는) 최대 ${maxCount}개까지 건설 완료되었습니다.`
          : `[${spec.name}]은(는) 이미 이 성지에 건설되어 있습니다.`,
    };
  }
  if (currentGold < ALLIANCE_CITY_BUILDING_GOLD_COST) {
    return {
      ok: false,
      reason: `동전이 부족합니다. (필요 ${ALLIANCE_CITY_BUILDING_GOLD_COST} / 보유 ${currentGold})`,
    };
  }

  return {
    ok: true,
    goldCost: ALLIANCE_CITY_BUILDING_GOLD_COST,
    nextBuildingIds: [...existingBuildingIds, buildingId],
    note: `🏛️ 성지 건물 [${spec.name}] 건설 완료! (${spec.effectSummary})`,
  };
}
