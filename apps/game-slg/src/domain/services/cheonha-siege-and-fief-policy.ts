/**
 * MOD-09: 《삼국지: 천하결전》 공식 가이드 기반
 * 1) 예약 공성(60분 전 자동 출진 · 자동 공성) & 부대/징병 위탁 정책
 * 2) 동맹 성지 6칸 내 천도(30분 건설) · 봉읍(封邑) 해금 · 녹와(綠瓦) 기부 정책
 * 3) 외성 토지 개발 보유 상한(기본 15칸 · 병참 23칸) & 5분 자동 개발 정책
 */

export const SIEGE_AUTO_MARCH_LEAD_MINUTES = 60;
export const ALLIANCE_CITY_RELOCATION_RADIUS = 6;
export const FIEF_CONSTRUCTION_MINUTES = 30;
export const GREEN_TILE_DAILY_MAX = 5;
export const GREEN_TILE_GOLD_COST = 500;
export const GREEN_TILE_MERIT_REWARD = 120;
export const GREEN_TILE_ALLIANCE_CONTRIBUTION = 200;
export const OUTER_LAND_DEV_BASE_CAP = 15;
export const OUTER_LAND_DEV_LOGISTICS_BONUS = 8;
export const OUTER_LAND_DEV_AUTO_MINUTES = 5;

export interface SiegeDelegationPlanResult {
  readonly ok: boolean;
  readonly reason: string;
  readonly autoMarchAtIso: string | null;
  readonly autoMarchLeadMinutes: number;
  readonly activeDelegationSummary: string;
}

export function evaluateSiegeDelegationPlan(params: {
  readonly rallyAtMs: number;
  readonly nowMs: number;
  readonly squadCount: number;
  readonly garrisonDelegated: boolean;
  readonly recruitDelegated: boolean;
}): SiegeDelegationPlanResult {
  if (params.squadCount <= 0) {
    return {
      ok: false,
      reason: "예약 공성에 투입할 부대를 1개 이상 선택하세요.",
      autoMarchAtIso: null,
      autoMarchLeadMinutes: SIEGE_AUTO_MARCH_LEAD_MINUTES,
      activeDelegationSummary: "",
    };
  }
  const leadMs = SIEGE_AUTO_MARCH_LEAD_MINUTES * 60 * 1000;
  if (params.rallyAtMs <= params.nowMs + 60 * 1000) {
    return {
      ok: false,
      reason: "예약 공성 시각은 현재 시각보다 최소 1분 이후여야 합니다.",
      autoMarchAtIso: null,
      autoMarchLeadMinutes: SIEGE_AUTO_MARCH_LEAD_MINUTES,
      activeDelegationSummary: "",
    };
  }
  const autoMarchMs = Math.max(params.nowMs, params.rallyAtMs - leadMs);
  const tags: string[] = ["자동 공성 예약"];
  if (params.garrisonDelegated) tags.push("부대 위탁");
  if (params.recruitDelegated) tags.push("징병 위탁");

  return {
    ok: true,
    reason:
      params.rallyAtMs - params.nowMs >= leadMs
        ? `공성 60분 전 자동 출진 및 카운트다운 종료 시 자동 공성이 예약되었습니다.`
        : `공성 임박(60분 미만) — 즉시 대기열 등록 후 카운트다운 종료 시 자동 공성합니다.`,
    autoMarchAtIso: new Date(autoMarchMs).toISOString(),
    autoMarchLeadMinutes: SIEGE_AUTO_MARCH_LEAD_MINUTES,
    activeDelegationSummary: tags.join(" · "),
  };
}

export interface AllianceCityRelocationResult {
  readonly ok: boolean;
  readonly reason: string;
  readonly chebyshevDistance: number;
  readonly constructionDurationMinutes: number;
  readonly completesAtIso: string | null;
}

export function evaluateAllianceCityRelocation(params: {
  readonly cityQ: number;
  readonly cityR: number;
  readonly targetQ: number;
  readonly targetR: number;
  readonly cityOwnerAllianceId: string | null;
  readonly playerAllianceId: string | null;
  readonly nowMs: number;
  readonly speedMultiplier?: number;
}): AllianceCityRelocationResult {
  const dist = Math.max(
    Math.abs(params.targetQ - params.cityQ),
    Math.abs(params.targetR - params.cityR)
  );
  if (!params.playerAllianceId || params.cityOwnerAllianceId !== params.playerAllianceId) {
    return {
      ok: false,
      reason: "소속 동맹이 점령한 성지 주변으로만 봉읍 천도할 수 있습니다.",
      chebyshevDistance: dist,
      constructionDurationMinutes: FIEF_CONSTRUCTION_MINUTES,
      completesAtIso: null,
    };
  }
  if (dist === 0 || dist > ALLIANCE_CITY_RELOCATION_RADIUS) {
    return {
      ok: false,
      reason: `동맹 성지 중심에서 1~${ALLIANCE_CITY_RELOCATION_RADIUS}칸 이내 좌표만 천도할 수 있습니다 (현재 ${dist}칸).`,
      chebyshevDistance: dist,
      constructionDurationMinutes: FIEF_CONSTRUCTION_MINUTES,
      completesAtIso: null,
    };
  }
  const speed = Math.max(1, params.speedMultiplier ?? 1);
  const durationMs = Math.max(15_000, Math.round((FIEF_CONSTRUCTION_MINUTES * 60 * 1000) / speed));
  return {
    ok: true,
    reason: `동맹 성지 ${dist}칸 내 봉읍 천도 완료 (기본 ${FIEF_CONSTRUCTION_MINUTES}분 건설 · 봉읍 해금)`,
    chebyshevDistance: dist,
    constructionDurationMinutes: FIEF_CONSTRUCTION_MINUTES,
    completesAtIso: new Date(params.nowMs + durationMs).toISOString(),
  };
}

export interface GreenTileDonationResult {
  readonly ok: boolean;
  readonly reason: string;
  readonly goldCost: number;
  readonly meritReward: number;
  readonly allianceContribution: number;
  readonly remainingToday: number;
}

export function evaluateGreenTileDonation(params: {
  readonly fiefUnlocked: boolean;
  readonly dailyUsed: number;
  readonly goldBalance: number;
}): GreenTileDonationResult {
  if (!params.fiefUnlocked) {
    return {
      ok: false,
      reason: "동맹 성지 6칸 내 천도로 봉읍(封邑)을 먼저 해금해야 녹와를 기부할 수 있습니다.",
      goldCost: GREEN_TILE_GOLD_COST,
      meritReward: 0,
      allianceContribution: 0,
      remainingToday: 0,
    };
  }
  if (params.dailyUsed >= GREEN_TILE_DAILY_MAX) {
    return {
      ok: false,
      reason: `오늘 녹와 기부 횟수(${GREEN_TILE_DAILY_MAX}회)를 모두 사용했습니다.`,
      goldCost: GREEN_TILE_GOLD_COST,
      meritReward: 0,
      allianceContribution: 0,
      remainingToday: 0,
    };
  }
  if (params.goldBalance < GREEN_TILE_GOLD_COST) {
    return {
      ok: false,
      reason: `녹와 기부에는 동전 ${GREEN_TILE_GOLD_COST}이 필요합니다.`,
      goldCost: GREEN_TILE_GOLD_COST,
      meritReward: 0,
      allianceContribution: 0,
      remainingToday: GREEN_TILE_DAILY_MAX - params.dailyUsed,
    };
  }
  const remaining = Math.max(0, GREEN_TILE_DAILY_MAX - (params.dailyUsed + 1));
  return {
    ok: true,
    reason: `녹와(綠瓦) 기부 완료! 전공 +${GREEN_TILE_MERIT_REWARD} · 동맹 기여 +${GREEN_TILE_ALLIANCE_CONTRIBUTION} (남은 ${remaining}회)`,
    goldCost: GREEN_TILE_GOLD_COST,
    meritReward: GREEN_TILE_MERIT_REWARD,
    allianceContribution: GREEN_TILE_ALLIANCE_CONTRIBUTION,
    remainingToday: remaining,
  };
}

export function evaluateOuterLandDevQuota(params: {
  readonly currentDevelopedCount: number;
  readonly isLogisticsProfession: boolean;
}): {
  readonly cap: number;
  readonly remaining: number;
  readonly canDevelopMore: boolean;
  readonly autoDevMinutes: number;
} {
  const cap = params.isLogisticsProfession
    ? OUTER_LAND_DEV_BASE_CAP + OUTER_LAND_DEV_LOGISTICS_BONUS
    : OUTER_LAND_DEV_BASE_CAP;
  const remaining = Math.max(0, cap - Math.max(0, params.currentDevelopedCount));
  return {
    cap,
    remaining,
    canDevelopMore: remaining > 0,
    autoDevMinutes: OUTER_LAND_DEV_AUTO_MINUTES,
  };
}
