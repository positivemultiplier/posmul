/**
 * 《삼국지: 천하결전》 공식 무장 스탯 분배 · 중상/휴군 스택 · 야간/심야 보호 SSOT
 * - 공식 카페 1151번(전투 교과서) · 1352~1513번(개척 DAY1~3) 수치 그대로 구현
 */

export type OfficialStatKey = "FORCE" | "INTELLIGENCE" | "COMMAND" | "INITIATIVE";

export interface AllocatedGeneralStats {
  readonly FORCE: number; // 무력: 병기 피해
  readonly INTELLIGENCE: number; // 지력: 책략 피해 · 치유 · 책략 방어
  readonly COMMAND: number; // 통솔: 받는 병기/책략 피해 감소
  readonly INITIATIVE: number; // 선공: 턴 행동 순서 우선순위
}

export const ZERO_ALLOCATED_STATS: AllocatedGeneralStats = {
  FORCE: 0,
  INTELLIGENCE: 0,
  COMMAND: 0,
  INITIATIVE: 0,
};

/**
 * 무장 자유 속성 포인트 총량:
 * - 10레벨 상승마다 +10포인트, 1급 승급(성급/돌파)마다 +10포인트
 */
export function calculateAvailableStatPoints(params: {
  readonly level: number;
  readonly promotionTier?: number;
}): number {
  const { level, promotionTier = 0 } = params;
  const levelPoints = Math.floor(Math.max(0, level) / 10) * 10;
  const promoPoints = Math.max(0, Math.floor(promotionTier)) * 10;
  return levelPoints + promoPoints;
}

export interface StatAllocationCombatBonus {
  readonly physicalDamageBonusPct: number;
  readonly strategyAndHealBonusPct: number;
  readonly damageTakenReductionPct: number;
  readonly initiativeSpeedBonus: number;
}

export function evaluateAllocatedStatsBonus(
  stats: AllocatedGeneralStats
): StatAllocationCombatBonus {
  return {
    physicalDamageBonusPct: Number((Math.max(0, stats.FORCE) * 0.45).toFixed(1)),
    strategyAndHealBonusPct: Number((Math.max(0, stats.INTELLIGENCE) * 0.45).toFixed(1)),
    damageTakenReductionPct: Number(
      Math.min(30, Math.max(0, stats.COMMAND) * 0.35 + Math.max(0, stats.INTELLIGENCE) * 0.1).toFixed(1)
    ),
    initiativeSpeedBonus: Math.max(0, Math.round(stats.INITIATIVE)),
  };
}

export interface SevereInjuryEvaluation {
  readonly baseDurationMinutes: number;
  readonly extraRestStackMinutes: number;
  readonly totalDurationMinutes: number;
  readonly nextRestStacks: number;
  readonly canHealWithJinchuang: boolean;
  readonly badgeLabel: string;
}

export const MAX_REST_FATIGUE_STACKS = 20;
export const REST_STACKS_PER_PVP_INJURY = 3;
export const REST_STACK_DURATION_MINUTES = 10;

/**
 * 공식 중상(重傷) + 휴군(休軍) 스택 계산:
 * - 패배 시 중상 5분 (초보자 보호 48h 이내 1분)
 * - [낙양 포위] 단계 해제 후 유저 교전 중상 1회당 휴군 3스택 획득 (최대 20스택, 10분 지속)
 * - 중상 시 휴군 1스택당 중상 시간 +1분 추가
 * - 청낭 응급처치약: 중상 시간 -50%, 금창약: 즉시 해제
 */
export function evaluateSevereInjuryAndRestStacks(params: {
  readonly isNewbiePeriod: boolean;
  readonly isLuoyangSiegePhase?: boolean;
  readonly isPvpBattle?: boolean;
  readonly currentRestStacks?: number;
  readonly usedFirstAidPill?: boolean;
  readonly usedJinchuangPill?: boolean;
}): SevereInjuryEvaluation {
  const {
    isNewbiePeriod,
    isLuoyangSiegePhase = false,
    isPvpBattle = false,
    currentRestStacks = 0,
    usedFirstAidPill = false,
    usedJinchuangPill = false,
  } = params;

  const baseDurationMinutes = isNewbiePeriod ? 1 : 5;
  const clampedStacks = Math.max(0, Math.min(MAX_REST_FATIGUE_STACKS, currentRestStacks));
  const nextRestStacks =
    isLuoyangSiegePhase && isPvpBattle
      ? Math.min(MAX_REST_FATIGUE_STACKS, clampedStacks + REST_STACKS_PER_PVP_INJURY)
      : clampedStacks;

  if (usedJinchuangPill) {
    return {
      baseDurationMinutes,
      extraRestStackMinutes: 0,
      totalDurationMinutes: 0,
      nextRestStacks,
      canHealWithJinchuang: false,
      badgeLabel: "💚 금창약으로 중상 즉시 해제",
    };
  }

  const extraRestStackMinutes = isLuoyangSiegePhase ? clampedStacks : 0;
  const rawTotal = baseDurationMinutes + extraRestStackMinutes;
  const totalDurationMinutes = usedFirstAidPill ? Math.max(1, Math.ceil(rawTotal * 0.5)) : rawTotal;

  return {
    baseDurationMinutes,
    extraRestStackMinutes,
    totalDurationMinutes,
    nextRestStacks,
    canHealWithJinchuang: true,
    badgeLabel:
      extraRestStackMinutes > 0
        ? `🩸 중상 ${totalDurationMinutes}분 (기본 ${baseDurationMinutes}분 + 휴군 ${clampedStacks}스택)`
        : `🩸 중상 ${totalDurationMinutes}분`,
  };
}

export type NightProtectionPhase = "DAYTIME" | "NIGHT_WATCH" | "DEEP_NIGHT";

export interface NightProtectionEvaluation {
  readonly phase: NightProtectionPhase;
  readonly staminaMultiplier: number;
  readonly siegeAllowed: boolean;
  readonly defenderBonusPct: number;
  readonly badgeLabel: string;
}

/**
 * 공식 야간(01:00~02:00) · 심야(02:00~08:00) 전투 보호 규칙 (KST 기준):
 * - 08:00 ~ 00:59: 주간 정상 교전
 * - 01:00 ~ 01:59: 야간 경계 (체력 소모 1.5배, 수비 방어 +10%)
 * - 02:00 ~ 07:59: 심야 보호 (체력 소모 2배, 공성 선전포고 제한, 수비 방어 +25%)
 */
export function evaluateNightBattleProtection(hour24: number): NightProtectionEvaluation {
  const h = ((Math.floor(hour24) % 24) + 24) % 24;
  if (h >= 2 && h < 8) {
    return {
      phase: "DEEP_NIGHT",
      staminaMultiplier: 2.0,
      siegeAllowed: false,
      defenderBonusPct: 25,
      badgeLabel: "🌙 심야 보호 (02~08시 · 체력×2 · 공성 제한 · 수비+25%)",
    };
  }
  if (h === 1) {
    return {
      phase: "NIGHT_WATCH",
      staminaMultiplier: 1.5,
      siegeAllowed: true,
      defenderBonusPct: 10,
      badgeLabel: "🌆 야간 경계 (01~02시 · 체력×1.5 · 수비+10%)",
    };
  }
  return {
    phase: "DAYTIME",
    staminaMultiplier: 1.0,
    siegeAllowed: true,
    defenderBonusPct: 0,
    badgeLabel: "☀️ 주간 정상 교전",
  };
}
