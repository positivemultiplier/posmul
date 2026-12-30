/**
 * 전투 엔진 v3 스케일 불변 방어 곡선 · 흡혈 상한 · 종합 전투력 · 공성 내구도/포로화 정책
 * - 오픈소스 벤치마크(youxiandechilun/sanguo-slg MIT `formula.go` & llr104/slgserver Apache-2.0 `army_war.go`)에서
 *   검증된 수학적 안정화 원리를 PosMul SLG 전투 v3 도메인에 맞게 이식.
 */

export const MAX_ARMOR_PENETRATION = 0.8;
export const MAX_DEFENSE_REDUCTION = 0.85;
export const MAX_LIFESTEAL_RATIO = 0.6;
export const MAX_HEAL_BONUS_RATIO = 2.0;

export interface ScaleInvariantDefenseInput {
  /** 공격자 유효 공격 스탯 (물리: 무력, 책략: 지력) */
  readonly attackStat: number;
  /** 방어자 유효 방어 스탯 (물리: 통솔, 책략: 지력) */
  readonly defenseStat: number;
  /** 방어 관통률 (0 ~ 0.80, 0.80 초과 시 하드 캡) */
  readonly armorPenetration?: number;
  /** 방어자의 관통 저항 (0 ~ 0.50) */
  readonly armorPenResistance?: number;
  /** 방어 곡선 K 하한 (기본 45) */
  readonly defenseKFloor?: number;
  /** 공격력 대비 K 계수 (기본 0.85) */
  readonly defenseKAttackCoeff?: number;
}

export interface ScaleInvariantDefenseResult {
  readonly effectiveDefense: number;
  readonly rawDefenseReduction: number;
  /** 기존 v3 기본 피해 곡선에 곱할 상대적 방어 배율 (0.72 ~ 1.22, 고스탯 인플레이션에서도 발산 방지) */
  readonly relativeDamageMultiplier: number;
  readonly appliedPenetration: number;
}

/**
 * 스케일 불변 방어 곡선 (sanguo-slg `ResolveDamage` 원리 이식):
 * - effectiveDef = max(0, defenseStat * (1 - clamp(armorPen - armorPenRes, 0, 0.80)))
 * - defK = max(floor, 0.85 * attackStat)
 * - reduction = min(0.85, effectiveDef / (effectiveDef + defK))
 * - 동일 스탯(ATK === DEF, 관통 0)일 때 기준 감쇠(≈ 1 / 1.85 ≈ 0.5405) 대비 상대 배율 1.0으로 정규화하여
 *   기존 전투 v3 데미지 밸런스를 유지하면서 극고스탯 원콤 붕괴·방어 스탯 무력화를 방지합니다.
 */
export function computeScaleInvariantDefenseMultiplier(
  input: ScaleInvariantDefenseInput
): ScaleInvariantDefenseResult {
  const safeAtk = Math.max(1, Number.isFinite(input.attackStat) ? input.attackStat : 80);
  const safeDef = Math.max(0, Number.isFinite(input.defenseStat) ? input.defenseStat : 80);
  const appliedPen = Math.max(
    0,
    Math.min(
      MAX_ARMOR_PENETRATION,
      (input.armorPenetration ?? 0) - (input.armorPenResistance ?? 0)
    )
  );
  const effectiveDef = Math.max(0, safeDef * (1 - appliedPen));
  const floor = Math.max(10, input.defenseKFloor ?? 45);
  const coeff = Math.max(0.2, input.defenseKAttackCoeff ?? 0.85);
  const defK = Math.max(floor, coeff * safeAtk);

  const rawReduction = Math.min(
    MAX_DEFENSE_REDUCTION,
    effectiveDef / (effectiveDef + defK)
  );
  // 기준점(ATK === DEF, 관통 0): baselinePass = 1 - 1 / (1 + coeff) = coeff / (1 + coeff)
  const baselinePass = coeff / (1 + coeff);
  const actualPass = 1 - rawReduction;
  const rawRelative = actualPass / Math.max(0.05, baselinePass);
  const upperCap = appliedPen > 0 ? 1.15 : 1.0;
  // 일반·성채 교전(방어 <= 공격*1.35 & 관통 0)은 기존 밸런스 1.0 보존, 초고방어/관통 구간에서만 스케일 불변 곡선 발동
  const inNeutralBand = appliedPen === 0 && safeDef <= safeAtk * 1.35;
  const relativeDamageMultiplier = inNeutralBand
    ? 1.0
    : Math.max(0.85, Math.min(upperCap, Math.round(rawRelative * 1000) / 1000));

  return {
    effectiveDefense: Math.round(effectiveDef * 100) / 100,
    rawDefenseReduction: Math.round(rawReduction * 10000) / 10000,
    relativeDamageMultiplier,
    appliedPenetration: Math.round(appliedPen * 1000) / 1000,
  };
}

/**
 * 실제 HP 손실 기준 흡혈 산출 (보호막 흡수분·과다킬 초과분 제외, 흡혈 상한 60% 하드 캡)
 */
export function computeActualLifestealHeal(params: {
  readonly actualHpLoss: number;
  readonly lifestealRatio: number;
  readonly healBonusRatio?: number;
}): number {
  if (params.actualHpLoss <= 0 || params.lifestealRatio <= 0) return 0;
  const clampedSteal = Math.max(0, Math.min(MAX_LIFESTEAL_RATIO, params.lifestealRatio));
  const clampedHealBonus = Math.max(0, Math.min(MAX_HEAL_BONUS_RATIO, params.healBonusRatio ?? 0));
  return Math.max(0, Math.round(params.actualHpLoss * clampedSteal * (1 + clampedHealBonus)));
}

/**
 * 단일 무장 종합 전투력 산출 (sanguo-slg `CalcUnitPower` 원리 이식)
 */
export function calcCompositeUnitPower(params: {
  readonly troops: number;
  readonly might: number;
  readonly intellect: number;
  readonly leadership: number;
  readonly speed: number;
  readonly tacticLevel?: number;
  readonly isAwakened?: boolean;
  readonly critRate?: number;
  readonly armorPen?: number;
  readonly dmgReduction?: number;
}): number {
  const basePower =
    Math.max(0, params.troops) * 0.25 +
    Math.max(0, params.might) * 18.5 +
    Math.max(0, params.intellect) * 16.0 +
    Math.max(0, params.leadership) * 14.5 +
    Math.max(0, params.speed) * 11.0;

  const specialMul =
    1.0 +
    0.85 * Math.max(0, Math.min(1, params.critRate ?? 0)) +
    0.9 * Math.max(0, Math.min(MAX_ARMOR_PENETRATION, params.armorPen ?? 0)) +
    1.2 * Math.max(0, Math.min(0.72, params.dmgReduction ?? 0));

  const tacticLv = Math.max(1, params.tacticLevel ?? 1);
  const skillMul = 1.0 + 0.04 * tacticLv + (params.isAwakened ? 0.12 : 0);

  return Math.max(0, Math.round(basePower * specialMul * skillMul));
}

export interface EnemyCastleCaptureOutcome {
  readonly durabilityDamage: number;
  readonly remainingDurability: number;
  readonly capturedAsCaptive: boolean;
  readonly captiveBlockedReason: string | null;
  readonly summaryNote: string;
}

/**
 * 상대 성 3단계 돌파 승리 후 성벽 내구도 파괴 & 포로화(종속) 판정 (llr104/slgserver `checkCityOccupy` 원리 이식)
 * - 내구도가 0이 되고 공격자가 연맹 소속일 때만 상대 성 포로화(종속) 성립
 */
export function resolveEnemyCastleDurabilityAndCaptive(params: {
  readonly defenderNickname: string;
  readonly currentDurability: number;
  readonly attackerSiegeDestroyPower: number;
  readonly attackerAllianceId: string | null;
}): EnemyCastleCaptureOutcome {
  const curDur = Math.max(0, Math.round(params.currentDurability));
  const rawDestroy = Math.max(0, Math.round(params.attackerSiegeDestroyPower));
  const durabilityDamage = Math.min(curDur, rawDestroy);
  const remainingDurability = Math.max(0, curDur - durabilityDamage);

  if (remainingDurability === 0) {
    if (params.attackerAllianceId) {
      return {
        durabilityDamage,
        remainingDurability: 0,
        capturedAsCaptive: true,
        captiveBlockedReason: null,
        summaryNote: `${params.defenderNickname} 본성 내구도 0 도달 → 포로화(연맹 종속) 완료!`,
      };
    }
    return {
      durabilityDamage,
      remainingDurability: 0,
      capturedAsCaptive: false,
      captiveBlockedReason: "연맹에 소속되어 있어야 상대 군주를 포로화(종속)할 수 있습니다.",
      summaryNote: `${params.defenderNickname} 본성 내구도 0 파괴 (무소속으로 포로화 미성립)`,
    };
  }

  return {
    durabilityDamage,
    remainingDurability,
    capturedAsCaptive: false,
    captiveBlockedReason: null,
    summaryNote: `${params.defenderNickname} 본성 내구도 -${durabilityDamage.toLocaleString()} (잔여 ${remainingDurability.toLocaleString()})`,
  };
}

/**
 * 천하방주·《삼국지: 천하결전》 공식 5단계 턴 발동 순서 (지휘 → 패시브 → 액티브 → 일반 공격 → 추격)
 */
export const COMBAT_TURN_PHASE_ORDER = [
  "COMMAND",
  "PASSIVE",
  "ACTIVE",
  "NORMAL_ATTACK",
  "PURSUIT",
] as const;

export type CombatTurnPhase = (typeof COMBAT_TURN_PHASE_ORDER)[number];

/**
 * 천하방주·《삼국지: 천하결전》 공식 전투 전 효과 적용 8단계 순서
 */
export const COMBAT_PRE_BATTLE_MODIFIER_ORDER = [
  "SUPPLY",
  "FACTION",
  "TROOP_TYPE",
  "RESEARCH",
  "BOND",
  "FORMATION",
  "BINGFA",
  "TACTIC",
] as const;

const INITIATIVE_ANCHORS: ReadonlyArray<readonly [number, number]> = [
  [0, 0.5],
  [10, 0.63],
  [20, 0.74],
  [30, 0.84],
  [40, 0.91],
  [50, 0.96],
  [60, 0.99],
  [70, 1.0],
];

/**
 * 천하방주 실측 선공(Initiative) 선제 행동 확률 곡선
 * - 두 부대 간 선공 차이(speedDiff = mySpeed - enemySpeed)가 +70 이상이면 100% 선제 행동
 * - 음수 차이는 대칭(1 - P(|diff|))으로 계산
 */
export function computeInitiativeWinProbability(speedDiff: number): number {
  if (!Number.isFinite(speedDiff) || speedDiff === 0) return 0.5;
  const absDiff = Math.abs(speedDiff);
  let prob = 1.0;
  if (absDiff < 70) {
    for (let i = 0; i < INITIATIVE_ANCHORS.length - 1; i++) {
      const [d0, p0] = INITIATIVE_ANCHORS[i]!;
      const [d1, p1] = INITIATIVE_ANCHORS[i + 1]!;
      if (absDiff >= d0 && absDiff <= d1) {
        const t = (absDiff - d0) / (d1 - d0);
        prob = p0 + (p1 - p0) * t;
        break;
      }
    }
  }
  const signedProb = speedDiff > 0 ? prob : 1 - prob;
  return Math.round(signedProb * 1000) / 1000;
}

/**
 * 천하방주 실측 피해 보정 공식: 증가는 합산(덧셈), 감소는 곱연산(multiplicative)
 * - 예: 증가 [+15%, +10%] → ×1.25 / 감소 [-20%, -20%] → ×0.64 → 최종 ×0.80 (최소 하한 0.10)
 */
export function computeAdditiveBuffMultiplicativeReduction(
  increaseRatios: ReadonlyArray<number>,
  decreaseRatios: ReadonlyArray<number>
): number {
  let totalIncrease = 0;
  for (const inc of increaseRatios) {
    if (Number.isFinite(inc) && inc > 0) totalIncrease += inc;
  }
  let reductionFactor = 1.0;
  for (const dec of decreaseRatios) {
    if (Number.isFinite(dec) && dec > 0) {
      const clamped = Math.min(0.9, dec);
      reductionFactor *= 1 - clamped;
    }
  }
  const finalMult = Math.max(0.1, (1 + totalIncrease) * reductionFactor);
  return Math.round(finalMult * 1000) / 1000;
}
