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
export const REST_STACKS_PER_PVP_INJURY_XUANWEI = 1;
export const REST_STACK_DURATION_MINUTES = 10;
export const QISHENG_BUFF_DURATION_MS = 30 * 60 * 1000;
export const QISHENG_COOLDOWN_QINGNANG_MS = 4 * 60 * 60 * 1000;
export const QISHENG_COOLDOWN_OTHER_MS = 12 * 60 * 60 * 1000;

export interface RestFatigueServerState {
  readonly stacks: number;
  readonly updatedAtMs: number;
  readonly injuredUntil: string | null;
  readonly qishengBuffUntilMs: number | null;
  readonly qishengCooldownUntilMs: number | null;
  readonly xuanweiActive: boolean;
  readonly qishengCastCount: number;
}

export function hydrateRestFatigueState(
  raw: unknown,
  nowMs: number = Date.now()
): RestFatigueServerState {
  if (!raw || typeof raw !== "object") {
    return {
      stacks: 0,
      updatedAtMs: nowMs,
      injuredUntil: null,
      qishengBuffUntilMs: null,
      qishengCooldownUntilMs: null,
      xuanweiActive: false,
      qishengCastCount: 0,
    };
  }
  const r = raw as Record<string, unknown>;
  const updatedAtMs = Number.isFinite(Number(r.updatedAtMs)) ? Number(r.updatedAtMs) : nowMs;
  const elapsedMin = Math.max(0, Math.floor((nowMs - updatedAtMs) / 60_000));
  const rawStacks = Number.isFinite(Number(r.stacks)) ? Math.max(0, Math.floor(Number(r.stacks))) : 0;
  const decayedStacks = Math.max(0, Math.min(MAX_REST_FATIGUE_STACKS, rawStacks - Math.floor(elapsedMin / REST_STACK_DURATION_MINUTES)));
  const injuredUntil =
    typeof r.injuredUntil === "string" && Date.parse(r.injuredUntil) > nowMs ? r.injuredUntil : null;
  const qishengBuffUntilMs =
    Number.isFinite(Number(r.qishengBuffUntilMs)) && Number(r.qishengBuffUntilMs) > nowMs
      ? Number(r.qishengBuffUntilMs)
      : null;
  const qishengCooldownUntilMs =
    Number.isFinite(Number(r.qishengCooldownUntilMs)) && Number(r.qishengCooldownUntilMs) > nowMs
      ? Number(r.qishengCooldownUntilMs)
      : null;

  return {
    stacks: decayedStacks,
    updatedAtMs,
    injuredUntil,
    qishengBuffUntilMs,
    qishengCooldownUntilMs,
    xuanweiActive: Boolean(r.xuanweiActive),
    qishengCastCount: Number.isFinite(Number(r.qishengCastCount)) ? Math.max(0, Math.floor(Number(r.qishengCastCount))) : 0,
  };
}

/**
 * 청낭 '기사회생' 실서버 발동 판정:
 * - 전 무장 중상 즉시 제거(injuredUntil = null) + 휴군 스택 3 경감 + 30분 동안 중상 시간 50% 감소 버프 부여
 */
export function evaluateCastQishengSkill(params: {
  readonly state: RestFatigueServerState;
  readonly nowMs: number;
  readonly isQingNangProfession: boolean;
}):
  | { readonly ok: true; readonly nextState: RestFatigueServerState; readonly note: string }
  | { readonly ok: false; readonly reason: string } {
  const { state, nowMs, isQingNangProfession } = params;
  if (state.qishengCooldownUntilMs && state.qishengCooldownUntilMs > nowMs) {
    const remainMin = Math.ceil((state.qishengCooldownUntilMs - nowMs) / 60_000);
    return { ok: false, reason: `기사회생 재사용 대기 중입니다 (${remainMin}분 남음).` };
  }
  const reducedStacks = Math.max(0, state.stacks - 3);
  const cooldownMs = isQingNangProfession ? QISHENG_COOLDOWN_QINGNANG_MS : QISHENG_COOLDOWN_OTHER_MS;
  const nextState: RestFatigueServerState = {
    ...state,
    stacks: reducedStacks,
    updatedAtMs: nowMs,
    injuredUntil: null,
    qishengBuffUntilMs: nowMs + QISHENG_BUFF_DURATION_MS,
    qishengCooldownUntilMs: nowMs + cooldownMs,
    qishengCastCount: state.qishengCastCount + 1,
  };
  return {
    ok: true,
    nextState,
    note: `💚 [청낭 · 기사회생] 전 무장 중상 즉시 해제 · 휴군 ${state.stacks}→${reducedStacks}스택 · 30분 중상 시간 -50% 버프 적용`,
  };
}

/**
 * 공식 중상(重傷) + 휴군(休軍) 스택 계산:
 * - 패배 시 중상 5분 (초보자 보호 48h 이내 1분)
 * - [낙양 포위] 단계 해제 후 유저 교전 중상 1회당 휴군 3스택 획득 (최대 20스택, 10분 지속)
 * - 진군 '선위' 활성 시 PvP 중상당 휴군 스택 획득 3→1스택 경감
 * - 중상 시 휴군 1스택당 중상 시간 +1분 추가
 * - 청낭 응급처치약 또는 '기사회생' 30분 버프: 중상 시간 -50%, 금창약: 즉시 해제
 */
export function evaluateSevereInjuryAndRestStacks(params: {
  readonly isNewbiePeriod: boolean;
  readonly isLuoyangSiegePhase?: boolean;
  readonly isPvpBattle?: boolean;
  readonly currentRestStacks?: number;
  readonly usedFirstAidPill?: boolean;
  readonly usedJinchuangPill?: boolean;
  readonly hasJinJunXuanWei?: boolean;
  readonly hasQishengBuff?: boolean;
}): SevereInjuryEvaluation {
  const {
    isNewbiePeriod,
    isLuoyangSiegePhase = false,
    isPvpBattle = false,
    currentRestStacks = 0,
    usedFirstAidPill = false,
    usedJinchuangPill = false,
    hasJinJunXuanWei = false,
    hasQishengBuff = false,
  } = params;

  const baseDurationMinutes = isNewbiePeriod ? 1 : 5;
  const clampedStacks = Math.max(0, Math.min(MAX_REST_FATIGUE_STACKS, currentRestStacks));
  const stackGain = hasJinJunXuanWei ? REST_STACKS_PER_PVP_INJURY_XUANWEI : REST_STACKS_PER_PVP_INJURY;
  const nextRestStacks =
    isLuoyangSiegePhase && isPvpBattle
      ? Math.min(MAX_REST_FATIGUE_STACKS, clampedStacks + stackGain)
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
  const hasHalvingBuff = usedFirstAidPill || hasQishengBuff;
  const totalDurationMinutes = hasHalvingBuff ? Math.max(1, Math.ceil(rawTotal * 0.5)) : rawTotal;
  const tags: string[] = [];
  if (hasJinJunXuanWei && isPvpBattle) tags.push("진군 선위 스택 경감");
  if (hasQishengBuff) tags.push("기사회생 -50%");

  return {
    baseDurationMinutes,
    extraRestStackMinutes,
    totalDurationMinutes,
    nextRestStacks,
    canHealWithJinchuang: true,
    badgeLabel:
      extraRestStackMinutes > 0
        ? `🩸 중상 ${totalDurationMinutes}분 (기본 ${baseDurationMinutes}분 + 휴군 ${clampedStacks}스택${tags.length ? ` · ${tags.join(", ")}` : ""})`
        : `🩸 중상 ${totalDurationMinutes}분${tags.length ? ` (${tags.join(", ")})` : ""}`,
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
