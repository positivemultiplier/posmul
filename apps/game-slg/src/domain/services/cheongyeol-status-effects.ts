/**
 * 《삼국지: 천하결전》 공식 전투 상태이상 11종 · 버프 9종 · 전법 발동 순서 규칙 엔진
 * - 출처: 공식 네이버 카페 1269번 [명사 해석 가이드] & 1151번 [전투 교과서]
 * - 100% 결정론적 순수 TypeScript (외부 API 비용 0원)
 */

export type CheongyeolDebuffId =
  | "SILENCE" // 침묵: 액티브 불가
  | "WEAKEN" // 허약: 최종 피해 -70%
  | "FEAR" // 공포: 행동 불가
  | "DISARM" // 무장 해제: 평타 불가
  | "CONFUSION" // 혼란: 무작위 목표
  | "TAUNT" // 조롱: 시전자 강제 평타
  | "STARVATION" // 군량 고갈: 회복 -70%
  | "FLOOD" // 홍수: 통솔 -20
  | "STORM" // 폭풍: 선공 -30
  | "INTIMIDATE" // 위협: 받는 피해 +10%
  | "SORCERY"; // 요술: 회심·묘책 피해 -15%

export type CheongyeolBuffId =
  | "CRIT_WEAPON" // 회심: 병기 피해 +50%
  | "CRIT_STRATEGY" // 묘책: 책략 피해 +50%
  | "SHIELD_GUARD" // 방어: 최대 2스택, 1스택 소모 피해 70~90% 감소
  | "COUNTER" // 반격: 피격 시 반격, 턴당 최대 5회, 추격 미발동
  | "PIERCE_INSIGHT" // 관통/간파: 통솔/지력 일부 무시
  | "DOUBLE_STRIKE" // 연타: 평타 +1회
  | "EVASION" // 피신: 피해 무효화 (백발백중으로 무시 가능)
  | "GUARD_BREAK" // 방어파괴: 방어 스택 관통
  | "CLARITY"; // 정신 회복: 제어 일시 무효

export interface StatusTermSpec {
  readonly id: string;
  readonly category: "DEBUFF" | "BUFF";
  readonly name: string;
  readonly shortRule: string;
  readonly numericEffect: string;
}

/** 공식 전법 발동 우선순위 (턴당 고정 실행 순서) */
export const OFFICIAL_TACTIC_EXECUTION_ORDER: ReadonlyArray<{
  readonly step: number;
  readonly phase: string;
  readonly detail: string;
}> = [
  { step: 1, phase: "지휘 전법", detail: "전투 개시/준비 단계 고정 발동 (제어 영향 최소)" },
  { step: 2, phase: "패시브 전법", detail: "상시/조건부 발동, 전투 시작 시 능력치·효과 적용" },
  { step: 3, phase: "액티브 전법", detail: "일반 공격 직전 위→아래 슬롯 순차 발동 (침묵 시 봉쇄)" },
  { step: 4, phase: "일반 공격(평타)", detail: "무장 해제 시 불가 · 연타 보유 시 +1회 추가 타격" },
  { step: 5, phase: "추격 전법", detail: "평타 적중 직후 발동 (반격 시에는 추격 미발동)" },
];

/** 공식 제어·디버프 11종 */
export const OFFICIAL_DEBUFF_CATALOG: ReadonlyArray<StatusTermSpec> = [
  { id: "SILENCE", category: "DEBUFF", name: "침묵", shortRule: "액티브 전법 발동 불가", numericEffect: "액티브 봉쇄" },
  { id: "WEAKEN", category: "DEBUFF", name: "허약", shortRule: "가하는 최종 피해 대폭 감소", numericEffect: "최종 피해 -70%" },
  { id: "FEAR", category: "DEBUFF", name: "공포", shortRule: "해당 턴 행동 완전 불가", numericEffect: "행동 불가" },
  { id: "DISARM", category: "DEBUFF", name: "무장 해제", shortRule: "일반 공격(평타) 불가 → 추격 봉쇄", numericEffect: "평타 불가" },
  { id: "CONFUSION", category: "DEBUFF", name: "혼란", shortRule: "피아 구분 없이 무작위 목표 지정", numericEffect: "무작위 타겟" },
  { id: "TAUNT", category: "DEBUFF", name: "조롱", shortRule: "시전자를 강제로 일반 공격", numericEffect: "강제 평타" },
  { id: "STARVATION", category: "DEBUFF", name: "군량 고갈", shortRule: "병력 회복량 대폭 감소", numericEffect: "회복 -70%" },
  { id: "FLOOD", category: "DEBUFF", name: "홍수", shortRule: "통솔 스탯 감소 (수공 연계)", numericEffect: "통솔 -20" },
  { id: "STORM", category: "DEBUFF", name: "폭풍", shortRule: "선공 스탯 감소 (행동 지연)", numericEffect: "선공 -30" },
  { id: "INTIMIDATE", category: "DEBUFF", name: "위협", shortRule: "받는 피해 증가", numericEffect: "받는 피해 +10%" },
  { id: "SORCERY", category: "DEBUFF", name: "요술", shortRule: "회심·묘책 치명 피해 약화", numericEffect: "치명 피해 -15%" },
];

/** 공식 버프 9종 */
export const OFFICIAL_BUFF_CATALOG: ReadonlyArray<StatusTermSpec> = [
  { id: "CRIT_WEAPON", category: "BUFF", name: "회심", shortRule: "병기 피해 치명타 발동", numericEffect: "병기 피해 +50%" },
  { id: "CRIT_STRATEGY", category: "BUFF", name: "묘책", shortRule: "책략 피해 치명타 발동", numericEffect: "책략 피해 +50%" },
  { id: "SHIELD_GUARD", category: "BUFF", name: "방어", shortRule: "최대 2스택, 1스택 소모 피해 대폭 경감", numericEffect: "피해 -70~90%" },
  { id: "COUNTER", category: "BUFF", name: "반격", shortRule: "피격 시 반격 (턴당 최대 5회, 추격 미발동)", numericEffect: "최대 5회/턴" },
  { id: "PIERCE_INSIGHT", category: "BUFF", name: "관통 · 간파", shortRule: "적 통솔(관통)/지력(간파) 일부 무시", numericEffect: "방어 스탯 무시" },
  { id: "DOUBLE_STRIKE", category: "BUFF", name: "연타", shortRule: "일반 공격 +1회 추가 (추격 2배 시너지)", numericEffect: "평타 +1회" },
  { id: "EVASION", category: "BUFF", name: "피신 / 백발백중", shortRule: "피신은 피해 무효화, 백발백중은 피신 무시", numericEffect: "피해 무효화" },
  { id: "GUARD_BREAK", category: "BUFF", name: "방어파괴", shortRule: "적의 방어 스택 무시하고 직접 타격", numericEffect: "방어 관통" },
  { id: "CLARITY", category: "BUFF", name: "정신 회복", shortRule: "적용 중인 제어 효과 일시 무효화", numericEffect: "제어 무효" },
];

export interface StatusCombatEvaluation {
  readonly canAct: boolean;
  readonly canCastActive: boolean;
  readonly canNormalAttack: boolean;
  readonly normalAttackCount: number;
  readonly outgoingDamageMult: number;
  readonly incomingDamageMult: number;
  readonly healingMult: number;
  readonly commandDelta: number;
  readonly initiativeDelta: number;
  readonly maxCountersPerTurn: number;
}

/**
 * 현재 유닛에 걸린 공식 디버프·버프 목록으로 결정론적 전투 배율 계산
 */
export function evaluateStatusCombatModifiers(params: {
  readonly debuffs: ReadonlyArray<CheongyeolDebuffId>;
  readonly buffs: ReadonlyArray<CheongyeolBuffId>;
  readonly damageType: "WEAPON" | "STRATEGY";
  readonly defenderHasGuardBreak?: boolean;
  readonly defenderShieldStacks?: number;
}): StatusCombatEvaluation {
  const hasClarity = params.buffs.includes("CLARITY");
  const activeDebuffs = hasClarity
    ? params.debuffs.filter((d) => d !== "SILENCE" && d !== "FEAR" && d !== "DISARM" && d !== "CONFUSION" && d !== "TAUNT")
    : params.debuffs;

  const canAct = !activeDebuffs.includes("FEAR");
  const canCastActive = canAct && !activeDebuffs.includes("SILENCE");
  const canNormalAttack = canAct && !activeDebuffs.includes("DISARM");
  const normalAttackCount = !canNormalAttack ? 0 : params.buffs.includes("DOUBLE_STRIKE") ? 2 : 1;

  let outgoingDamageMult = 1.0;
  if (activeDebuffs.includes("WEAKEN")) {
    outgoingDamageMult *= 0.3; // 허약: 최종 피해 -70%
  }
  const hasCrit =
    (params.damageType === "WEAPON" && params.buffs.includes("CRIT_WEAPON")) ||
    (params.damageType === "STRATEGY" && params.buffs.includes("CRIT_STRATEGY"));
  if (hasCrit) {
    const critBonus = activeDebuffs.includes("SORCERY") ? 0.35 : 0.5; // 회심/묘책 +50%, 요술 -15%
    outgoingDamageMult *= 1 + critBonus;
  }

  let incomingDamageMult = 1.0;
  if (activeDebuffs.includes("INTIMIDATE")) {
    incomingDamageMult *= 1.1; // 위협: 받는 피해 +10%
  }
  const shieldStacks = Math.min(2, Math.max(0, params.defenderShieldStacks ?? (params.buffs.includes("SHIELD_GUARD") ? 1 : 0)));
  if (shieldStacks > 0 && !params.defenderHasGuardBreak) {
    incomingDamageMult *= 0.2; // 방어 1스택 소모 시 80% 경감(공식 70~90% 중앙값)
  }

  const healingMult = activeDebuffs.includes("STARVATION") ? 0.3 : 1.0; // 군량 고갈: 회복 -70%
  const commandDelta = activeDebuffs.includes("FLOOD") ? -20 : 0; // 홍수: 통솔 -20
  const initiativeDelta = activeDebuffs.includes("STORM") ? -30 : 0; // 폭풍: 선공 -30
  const maxCountersPerTurn = params.buffs.includes("COUNTER") ? 5 : 0; // 반격: 턴당 최대 5회

  return {
    canAct,
    canCastActive,
    canNormalAttack,
    normalAttackCount,
    outgoingDamageMult: Number(outgoingDamageMult.toFixed(3)),
    incomingDamageMult: Number(incomingDamageMult.toFixed(3)),
    healingMult,
    commandDelta,
    initiativeDelta,
    maxCountersPerTurn,
  };
}
