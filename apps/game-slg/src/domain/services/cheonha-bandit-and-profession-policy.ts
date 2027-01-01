/**
 * MOD-10: 《삼국지: 천하결전》 도적 토벌(6회 누적 충전) 공식 규칙 SSOT
 * - 매일 +2회 충전, 최대 6회까지 누적 보관 (Zero-Burnout)
 * - 체력 15 소모, 토벌 성공 시 자원 · 동전 · 전공 · 무장 경험치 실서버 DB 지급
 */

export const BANDIT_MAX_ACCUMULATED_CHARGES = 6;
export const BANDIT_DAILY_RECHARGE = 2;
export const BANDIT_STAMINA_COST = 15;

export interface BanditTierSpec {
  readonly tier: 1 | 2 | 3 | 4 | 5;
  readonly name: string;
  readonly recommendedLevel: number;
  readonly resourceEach: number;
  readonly goldReward: number;
  readonly meritReward: number;
  readonly generalExpReward: number;
}

export const BANDIT_TIERS: ReadonlyArray<BanditTierSpec> = [
  {
    tier: 1,
    name: "Lv.1 황건 잔당",
    recommendedLevel: 5,
    resourceEach: 800,
    goldReward: 300,
    meritReward: 40,
    generalExpReward: 1200,
  },
  {
    tier: 2,
    name: "Lv.2 산적 두목",
    recommendedLevel: 12,
    resourceEach: 1600,
    goldReward: 600,
    meritReward: 80,
    generalExpReward: 2800,
  },
  {
    tier: 3,
    name: "Lv.3 서량 약탈대",
    recommendedLevel: 20,
    resourceEach: 2800,
    goldReward: 1100,
    meritReward: 130,
    generalExpReward: 5200,
  },
  {
    tier: 4,
    name: "Lv.4 남만 정예군",
    recommendedLevel: 28,
    resourceEach: 4200,
    goldReward: 1700,
    meritReward: 200,
    generalExpReward: 8500,
  },
  {
    tier: 5,
    name: "Lv.5 흑산적 정예",
    recommendedLevel: 35,
    resourceEach: 6000,
    goldReward: 2500,
    meritReward: 300,
    generalExpReward: 13000,
  },
];

export function computeDayDiffUtc(fromDayKey: string | null | undefined, toDayKey: string): number {
  if (!fromDayKey || !/^\d{4}-\d{2}-\d{2}$/.test(fromDayKey)) return 0;
  const fromMs = Date.parse(`${fromDayKey}T00:00:00Z`);
  const toMs = Date.parse(`${toDayKey}T00:00:00Z`);
  if (!Number.isFinite(fromMs) || !Number.isFinite(toMs) || toMs <= fromMs) return 0;
  return Math.floor((toMs - fromMs) / (24 * 60 * 60 * 1000));
}

/**
 * 일일 +2회 누적 충전 계산 (최대 6회 상한)
 */
export function computeBanditAvailableCharges(params: {
  readonly storedCharges: number | null | undefined;
  readonly lastRechargeDayKey: string | null | undefined;
  readonly todayKey: string;
}): number {
  if (params.storedCharges === null || params.storedCharges === undefined) {
    return BANDIT_MAX_ACCUMULATED_CHARGES;
  }
  const base = Math.max(0, Math.min(BANDIT_MAX_ACCUMULATED_CHARGES, Math.floor(params.storedCharges)));
  const elapsedDays = computeDayDiffUtc(params.lastRechargeDayKey, params.todayKey);
  return Math.min(BANDIT_MAX_ACCUMULATED_CHARGES, base + elapsedDays * BANDIT_DAILY_RECHARGE);
}

export function evaluateBanditSubjugation(params: {
  readonly tier: 1 | 2 | 3 | 4 | 5;
  readonly availableCharges: number;
  readonly squadMinStamina: number;
  readonly squadTroops: number;
}): {
  readonly ok: boolean;
  readonly reason: string;
  readonly spec: BanditTierSpec;
} {
  const spec = BANDIT_TIERS.find((t) => t.tier === params.tier) ?? BANDIT_TIERS[0]!;
  if (params.availableCharges <= 0) {
    return {
      ok: false,
      reason: `도적 토벌 횟수를 모두 사용했습니다 (매일 +${BANDIT_DAILY_RECHARGE}회, 최대 ${BANDIT_MAX_ACCUMULATED_CHARGES}회 누적).`,
      spec,
    };
  }
  if (params.squadTroops <= 0) {
    return { ok: false, reason: "병력이 배치된 부대만 토벌에 출진할 수 있습니다.", spec };
  }
  if (params.squadMinStamina < BANDIT_STAMINA_COST) {
    return {
      ok: false,
      reason: `도적 토벌에는 부대 체력 ${BANDIT_STAMINA_COST} 이상이 필요합니다 (현재 최소 ${params.squadMinStamina}).`,
      spec,
    };
  }
  return {
    ok: true,
    reason: `${spec.name} 토벌 성공! 4대 자원 +${spec.resourceEach.toLocaleString()} · 동전 +${spec.goldReward.toLocaleString()} · 전공 +${spec.meritReward} · 무장 EXP +${spec.generalExpReward.toLocaleString()}`,
    spec,
  };
}
