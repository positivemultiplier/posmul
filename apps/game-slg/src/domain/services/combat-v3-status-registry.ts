/**
 * PosMul Game-SLG 전투 엔진 v3 상태효과 · 6대 원소폭발 · 비선형 감쇠 · 반응 훅 마스터
 * - 정본 근거: 05_궁극의_상성_생태계와_무장_스킬_확장안.md
 * - 외부 의존성 0 순수 도메인 모듈
 */

export type StatusCategoryV3 =
  | "DEFENSE_SURVIVAL"
  | "CONTROL_CURSE"
  | "NON_CONTROL_MARK"
  | "DOT_SPECIAL"
  | "POE_AMP_TRIGGER"
  | "STREAK";

/** 6대 분류 × 36종 상태효과·메커니즘 마스터 코드 */
export type StatusEffectCodeV3 =
  // 1. 방어·생존 (6종)
  | "IRON_WALL" // 철벽 (스택 소모 80% 경감)
  | "EVASION" // 회피 (비선형 피신)
  | "FORTIFY" // 보강 (최대병력 비례 보호막)
  | "UNYIELDING" // 불굴 (행동제어 면역)
  | "DAMAGE_SHARE" // 피해분담 (아군 전이)
  | "STEALTH" // 은신 (단일 타겟 불가)
  // 2. 제어 & 저주 (9종: 5대 행동제어 + 4대 디아블로식 저주)
  | "STUN" // 기절
  | "DISARM" // 무장해제
  | "SILENCE" // 침묵
  | "CONFUSE" // 혼란
  | "TAUNT" // 도발
  | "VULNERABLE" // 취약 (피격 +25%)
  | "WEAKEN" // 허약 (딜 -60% 상한 비선형)
  | "HEAL_BLOCK" // 치유봉쇄 (힐 -70%)
  | "DECAY" // 노화 (선공 -40% & 준비전법 1턴 지연)
  // 3. 비제어 표식 (6종: 불굴 무시 콤보 재료)
  | "MARK_FIRE" // 화기
  | "MARK_WET" // 수침
  | "MARK_WIND" // 질풍
  | "MARK_SHOCK" // 전격
  | "MARK_VENOM" // 맹독
  | "MARK_RIFT" // 균열
  // 4. 지속·특수타격 (6종)
  | "POISON" // 중독 (최대 5스택)
  | "BURN" // 화상 (최대 5스택)
  | "BLEED" // 출혈 (최대 5스택)
  | "OVERPOWER" // 압도 (잔여 병력 비례 확정 폭딜)
  | "EXECUTE" // 처형 (병력 30% 미만 즉사급 마무리)
  | "TRUE_DAMAGE" // 고정피해 (방어·회피·철벽 무시)
  // 5. PoE식 증폭·트리거 (6종)
  | "MULTI_STRIKE" // 연타
  | "CRITICAL" // 치명
  | "NEG_PENETRATION" // 저항 음수 관통 (-30%까지)
  | "DAMAGE_CONVERT" // 피해 전환 (물리→화공 등)
  | "CAST_ON_CRIT" // 치명타 시 시전 (CoC)
  | "LOW_HP_BERSERK" // 저체력 광폭 (병력 50%↓ 극딜+흡혈)
  // 6. PosMul 연참 (3종)
  | "STREAK_CHAIN" // 연전 (2~4연참)
  | "STREAK_UNRIVALED" // 천하무쌍 (5연참+, 현상수배 받피증)
  | "STREAK_SHUTDOWN"; // 무쌍 저지 (천하무쌍 격파 역전 보정)

export type NonControlMarkCode =
  | "MARK_FIRE"
  | "MARK_WET"
  | "MARK_WIND"
  | "MARK_SHOCK"
  | "MARK_VENOM"
  | "MARK_RIFT";

export type CurseEffectCode = "VULNERABLE" | "WEAKEN" | "HEAL_BLOCK" | "DECAY";

export type ControlEffectCode = "STUN" | "DISARM" | "SILENCE" | "CONFUSE" | "TAUNT";

export type ElementalExplosionCode =
  | "FIRE_STORM" // 화기 + 질풍 → 화염폭풍
  | "CHAIN_LIGHTNING" // 수침 + 전격 → 감전연쇄
  | "ROT_BURST" // 맹독 + 균열 → 부패폭발
  | "STEAM_FOG" // 화기 + 수침 → 증발안개
  | "THUNDER_VORTEX" // 전격 + 질풍 → 뇌전소용돌이
  | "ARMOR_MELT"; // 균열 + 화기 → 갑옷용해

/** 5대 스킬 타이밍 (신규 5번째 타이밍 REACTION 포함) */
export type SkillTimingV3 = "COMMAND" | "PASSIVE" | "ACTIVE" | "PURSUIT" | "REACTION";

/** REACTION(반응/인터럽트) 이벤트 훅 목록 */
export type ReactionTriggerEvent =
  | "ON_ENEMY_HEAL"
  | "ON_ENEMY_BUFF_3"
  | "ON_ENEMY_KILL"
  | "ON_ENEMY_MULTI_STRIKE"
  | "ON_ALLY_EVADE"
  | "ON_TAKE_DAMAGE"
  | "ON_ENEMY_BURN_HIT"
  | "ON_ENEMY_CURSE";

export interface StatusEffectSpecV3 {
  readonly code: StatusEffectCodeV3;
  readonly label: string;
  readonly category: StatusCategoryV3;
  readonly maxStacks: number;
  readonly isHarmful: boolean;
  readonly isHardControl: boolean;
  readonly isCurse: boolean;
  /** 비제어 표식 등 불굴(UNYIELDING)로 차단되지 않는 효과 여부 */
  readonly bypassesUnyielding: boolean;
  readonly counters: readonly string[];
  readonly summary: string;
}

export const STATUS_EFFECT_REGISTRY_V3: Readonly<Record<StatusEffectCodeV3, StatusEffectSpecV3>> = {
  // ── 1. 방어·생존 (6종) ──
  IRON_WALL: {
    code: "IRON_WALL", label: "철벽", category: "DEFENSE_SURVIVAL", maxStacks: 3,
    isHarmful: false, isHardControl: false, isCurse: false, bypassesUnyielding: false,
    counters: ["파쇄", "고정피해", "갑옷용해"],
    summary: "피격 시 1스택을 소모해 해당 피해 80% 경감",
  },
  EVASION: {
    code: "EVASION", label: "회피", category: "DEFENSE_SURVIVAL", maxStacks: 3,
    isHarmful: false, isHardControl: false, isCurse: false, bypassesUnyielding: false,
    counters: ["필중", "감전연쇄", "고정피해"],
    summary: "비선형 확률로 공격 회피(피신)",
  },
  FORTIFY: {
    code: "FORTIFY", label: "보강", category: "DEFENSE_SURVIVAL", maxStacks: 3,
    isHarmful: false, isHardControl: false, isCurse: false, bypassesUnyielding: false,
    counters: ["고정피해", "매복파쇄"],
    summary: "최대 병력 비례 보호막 부여",
  },
  UNYIELDING: {
    code: "UNYIELDING", label: "불굴", category: "DEFENSE_SURVIVAL", maxStacks: 1,
    isHarmful: false, isHardControl: false, isCurse: false, bypassesUnyielding: false,
    counters: ["비제어 표식", "버프 강탈", "뇌전소용돌이"],
    summary: "5대 행동제어(기절·무장해제·침묵·혼란·도발) 면역",
  },
  DAMAGE_SHARE: {
    code: "DAMAGE_SHARE", label: "피해분담", category: "DEFENSE_SURVIVAL", maxStacks: 1,
    isHarmful: false, isHardControl: false, isCurse: false, bypassesUnyielding: false,
    counters: ["광역 화염폭풍", "감전연쇄"],
    summary: "주장 피격 피해를 호위 아군이 대신 흡수",
  },
  STEALTH: {
    code: "STEALTH", label: "은신", category: "DEFENSE_SURVIVAL", maxStacks: 1,
    isHarmful: false, isHardControl: false, isCurse: false, bypassesUnyielding: false,
    counters: ["광역 피해", "감전연쇄"],
    summary: "단일 타겟 지정 불가 (광역 피해는 피격)",
  },

  // ── 2. 제어 & 저주 (9종) ──
  STUN: {
    code: "STUN", label: "기절", category: "CONTROL_CURSE", maxStacks: 1,
    isHarmful: true, isHardControl: true, isCurse: false, bypassesUnyielding: false,
    counters: ["불굴", "정화"],
    summary: "행동 불가",
  },
  DISARM: {
    code: "DISARM", label: "무장해제", category: "CONTROL_CURSE", maxStacks: 1,
    isHarmful: true, isHardControl: true, isCurse: false, bypassesUnyielding: false,
    counters: ["불굴", "정화"],
    summary: "일반 공격·추격·연타·CoC 봉쇄",
  },
  SILENCE: {
    code: "SILENCE", label: "침묵", category: "CONTROL_CURSE", maxStacks: 1,
    isHarmful: true, isHardControl: true, isCurse: false, bypassesUnyielding: false,
    counters: ["불굴", "정화"],
    summary: "액티브 전법 시전 봉쇄",
  },
  CONFUSE: {
    code: "CONFUSE", label: "혼란", category: "CONTROL_CURSE", maxStacks: 1,
    isHarmful: true, isHardControl: true, isCurse: false, bypassesUnyielding: false,
    counters: ["불굴", "정화"],
    summary: "타겟 오인 및 화력 불안정 유발",
  },
  TAUNT: {
    code: "TAUNT", label: "도발", category: "CONTROL_CURSE", maxStacks: 1,
    isHarmful: true, isHardControl: true, isCurse: false, bypassesUnyielding: false,
    counters: ["불굴", "정화", "광역"],
    summary: "도발 시전자를 강제 타겟팅",
  },
  VULNERABLE: {
    code: "VULNERABLE", label: "취약", category: "CONTROL_CURSE", maxStacks: 2,
    isHarmful: true, isHardControl: false, isCurse: true, bypassesUnyielding: true,
    counters: ["정화", "저주 반사"],
    summary: "받는 모든 피해 +25%",
  },
  WEAKEN: {
    code: "WEAKEN", label: "허약", category: "CONTROL_CURSE", maxStacks: 1,
    isHarmful: true, isHardControl: false, isCurse: true, bypassesUnyielding: true,
    counters: ["정화", "저주 반사"],
    summary: "가하는 피해 비선형 -40%~-60% 감소",
  },
  HEAL_BLOCK: {
    code: "HEAL_BLOCK", label: "치유봉쇄", category: "CONTROL_CURSE", maxStacks: 1,
    isHarmful: true, isHardControl: false, isCurse: true, bypassesUnyielding: true,
    counters: ["정화", "저주 반사", "금단의 의술"],
    summary: "받는 회복·부상병 회수 -70%",
  },
  DECAY: {
    code: "DECAY", label: "노화", category: "CONTROL_CURSE", maxStacks: 1,
    isHarmful: true, isHardControl: false, isCurse: true, bypassesUnyielding: true,
    counters: ["정화", "저주 반사"],
    summary: "선공 -40% 및 준비전법 1턴 지연",
  },

  // ── 3. 비제어 표식 (6종: 불굴 관통) ──
  MARK_FIRE: {
    code: "MARK_FIRE", label: "화기", category: "NON_CONTROL_MARK", maxStacks: 1,
    isHarmful: true, isHardControl: false, isCurse: false, bypassesUnyielding: true,
    counters: ["정화", "속공 암살"],
    summary: "비제어 화염 표식 (질풍→화염폭풍 / 수침→증발안개 / 균열→갑옷용해)",
  },
  MARK_WET: {
    code: "MARK_WET", label: "수침", category: "NON_CONTROL_MARK", maxStacks: 1,
    isHarmful: true, isHardControl: false, isCurse: false, bypassesUnyielding: true,
    counters: ["정화", "속공 암살"],
    summary: "비제어 수침 표식 (전격→감전연쇄 / 화기→증발안개)",
  },
  MARK_WIND: {
    code: "MARK_WIND", label: "질풍", category: "NON_CONTROL_MARK", maxStacks: 1,
    isHarmful: true, isHardControl: false, isCurse: false, bypassesUnyielding: true,
    counters: ["정화", "속공 암살"],
    summary: "비제어 질풍 표식 (화기→화염폭풍 / 전격→뇌전소용돌이)",
  },
  MARK_SHOCK: {
    code: "MARK_SHOCK", label: "전격", category: "NON_CONTROL_MARK", maxStacks: 1,
    isHarmful: true, isHardControl: false, isCurse: false, bypassesUnyielding: true,
    counters: ["정화", "속공 암살"],
    summary: "비제어 전격 표식 (수침→감전연쇄 / 질풍→뇌전소용돌이)",
  },
  MARK_VENOM: {
    code: "MARK_VENOM", label: "맹독", category: "NON_CONTROL_MARK", maxStacks: 1,
    isHarmful: true, isHardControl: false, isCurse: false, bypassesUnyielding: true,
    counters: ["정화", "속공 암살"],
    summary: "비제어 맹독 표식 (균열→부패폭발)",
  },
  MARK_RIFT: {
    code: "MARK_RIFT", label: "균열", category: "NON_CONTROL_MARK", maxStacks: 1,
    isHarmful: true, isHardControl: false, isCurse: false, bypassesUnyielding: true,
    counters: ["정화", "속공 암살"],
    summary: "비제어 균열 표식 (맹독→부패폭발 / 화기→갑옷용해)",
  },

  // ── 4. 지속·특수타격 (6종) ──
  POISON: {
    code: "POISON", label: "중독", category: "DOT_SPECIAL", maxStacks: 5,
    isHarmful: true, isHardControl: false, isCurse: false, bypassesUnyielding: true,
    counters: ["정화"],
    summary: "매 턴 중첩 지속 독 피해 (최대 5스택)",
  },
  BURN: {
    code: "BURN", label: "화상", category: "DOT_SPECIAL", maxStacks: 5,
    isHarmful: true, isHardControl: false, isCurse: false, bypassesUnyielding: true,
    counters: ["정화"],
    summary: "매 턴 중첩 지속 화염 피해 (최대 5스택)",
  },
  BLEED: {
    code: "BLEED", label: "출혈", category: "DOT_SPECIAL", maxStacks: 5,
    isHarmful: true, isHardControl: false, isCurse: false, bypassesUnyielding: true,
    counters: ["정화"],
    summary: "매 턴 중첩 지속 출혈 피해 (최대 5스택)",
  },
  OVERPOWER: {
    code: "OVERPOWER", label: "압도", category: "DOT_SPECIAL", maxStacks: 3,
    isHarmful: false, isHardControl: false, isCurse: false, bypassesUnyielding: true,
    counters: ["병력 깎기"],
    summary: "시전자 잔여 병력 비례 확정 폭딜",
  },
  EXECUTE: {
    code: "EXECUTE", label: "처형", category: "DOT_SPECIAL", maxStacks: 1,
    isHarmful: false, isHardControl: false, isCurse: false, bypassesUnyielding: true,
    counters: ["보강", "보호막"],
    summary: "병력 30% 미만 적에게 즉사급 마무리 타격",
  },
  TRUE_DAMAGE: {
    code: "TRUE_DAMAGE", label: "고정피해", category: "DOT_SPECIAL", maxStacks: 1,
    isHarmful: false, isHardControl: false, isCurse: false, bypassesUnyielding: true,
    counters: ["최대 병력", "회복"],
    summary: "철벽·방어·회피를 무시하는 확정 피해",
  },

  // ── 5. PoE식 증폭·트리거 (6종) ──
  MULTI_STRIKE: {
    code: "MULTI_STRIKE", label: "연타", category: "POE_AMP_TRIGGER", maxStacks: 2,
    isHarmful: false, isHardControl: false, isCurse: false, bypassesUnyielding: false,
    counters: ["무장해제", "가시 반격"],
    summary: "일반 공격 시 추가 타격 발동",
  },
  CRITICAL: {
    code: "CRITICAL", label: "치명", category: "POE_AMP_TRIGGER", maxStacks: 3,
    isHarmful: false, isHardControl: false, isCurse: false, bypassesUnyielding: false,
    counters: ["요술(치명감소)"],
    summary: "치명타 확률 및 치명 피해 증폭",
  },
  NEG_PENETRATION: {
    code: "NEG_PENETRATION", label: "저항 음수 관통", category: "POE_AMP_TRIGGER", maxStacks: 2,
    isHarmful: true, isHardControl: false, isCurse: false, bypassesUnyielding: true,
    counters: ["정화"],
    summary: "대상 저항을 음수(-30%)까지 깎아 피해 증폭",
  },
  DAMAGE_CONVERT: {
    code: "DAMAGE_CONVERT", label: "피해 전환", category: "POE_AMP_TRIGGER", maxStacks: 1,
    isHarmful: false, isHardControl: false, isCurse: false, bypassesUnyielding: false,
    counters: ["속성 저항"],
    summary: "물리/지력/통솔 피해를 타 속성으로 전환",
  },
  CAST_ON_CRIT: {
    code: "CAST_ON_CRIT", label: "치명타 시 시전(CoC)", category: "POE_AMP_TRIGGER", maxStacks: 1,
    isHarmful: false, isHardControl: false, isCurse: false, bypassesUnyielding: false,
    counters: ["무장해제", "요술(치명감소)"],
    summary: "치명타 발동 시 장착 액티브 전법 즉시 무료 시전 (체인 깊이 1 제한)",
  },
  LOW_HP_BERSERK: {
    code: "LOW_HP_BERSERK", label: "저체력 광폭", category: "POE_AMP_TRIGGER", maxStacks: 1,
    isHarmful: false, isHardControl: false, isCurse: false, bypassesUnyielding: false,
    counters: ["처형", "치유봉쇄"],
    summary: "병력 50% 이하일 때 최종 피해 대폭 증폭 및 흡혈",
  },

  // ── 6. PosMul 연참 (3종) ──
  STREAK_CHAIN: {
    code: "STREAK_CHAIN", label: "연전", category: "STREAK", maxStacks: 4,
    isHarmful: false, isHardControl: false, isCurse: false, bypassesUnyielding: true,
    counters: ["무쌍 저지"],
    summary: "2~4연참 구간: 적 사출 시 On-Kill 부상병 회수 및 화력 상승",
  },
  STREAK_UNRIVALED: {
    code: "STREAK_UNRIVALED", label: "천하무쌍", category: "STREAK", maxStacks: 10,
    isHarmful: false, isHardControl: false, isCurse: false, bypassesUnyielding: true,
    counters: ["거인 사냥", "무쌍 저지"],
    summary: "5연참+ 폭주 오라: 화력 극대화 대신 현상수배로 받는 피해 +25%",
  },
  STREAK_SHUTDOWN: {
    code: "STREAK_SHUTDOWN", label: "무쌍 저지", category: "STREAK", maxStacks: 1,
    isHarmful: false, isHardControl: false, isCurse: false, bypassesUnyielding: true,
    counters: [],
    summary: "천하무쌍 적 부대 격파 시 아군 전원 부상병 회복 및 대량 전공 보정",
  },
};

export const ALL_STATUS_CODES_V3: readonly StatusEffectCodeV3[] = Object.keys(
  STATUS_EFFECT_REGISTRY_V3
) as StatusEffectCodeV3[];

export const NON_CONTROL_MARK_CODES: ReadonlySet<NonControlMarkCode> = new Set([
  "MARK_FIRE",
  "MARK_WET",
  "MARK_WIND",
  "MARK_SHOCK",
  "MARK_VENOM",
  "MARK_RIFT",
]);

export interface ElementalExplosionRecipe {
  readonly code: ElementalExplosionCode;
  readonly label: string;
  readonly marks: readonly [NonControlMarkCode, NonControlMarkCode];
  readonly basePowerRatio: number;
  readonly shieldBonusMult: number;
  readonly ignoresDefense: boolean;
  readonly summary: string;
}

/** 비제어 표식 2종 중첩 시 발동하는 6대 원소·전술 폭발 레시피 */
export const ELEMENTAL_EXPLOSION_RECIPES: ReadonlyArray<ElementalExplosionRecipe> = [
  {
    code: "FIRE_STORM",
    label: "🔥 화염폭풍",
    marks: ["MARK_FIRE", "MARK_WIND"],
    basePowerRatio: 1.45,
    shieldBonusMult: 1.5,
    ignoresDefense: false,
    summary: "적 전체에 화상 전염 + 방패병·공성 성벽 추가 폭딜",
  },
  {
    code: "CHAIN_LIGHTNING",
    label: "⚡ 감전연쇄",
    marks: ["MARK_WET", "MARK_SHOCK"],
    basePowerRatio: 1.35,
    shieldBonusMult: 1.0,
    ignoresDefense: true,
    summary: "방어 무시 체인 라이트닝 + 1턴 기절",
  },
  {
    code: "ROT_BURST",
    label: "☠️ 부패폭발",
    marks: ["MARK_VENOM", "MARK_RIFT"],
    basePowerRatio: 1.3,
    shieldBonusMult: 1.0,
    ignoresDefense: true,
    summary: "중독·출혈 스택 즉시 2배 일괄 정산 + 치유봉쇄",
  },
  {
    code: "STEAM_FOG",
    label: "🌫️ 증발안개",
    marks: ["MARK_FIRE", "MARK_WET"],
    basePowerRatio: 0.9,
    shieldBonusMult: 1.0,
    ignoresDefense: false,
    summary: "적 전체 명중 대폭 하락 + 아군 회피 대폭 상승",
  },
  {
    code: "THUNDER_VORTEX",
    label: "🌪️ 뇌전소용돌이",
    marks: ["MARK_SHOCK", "MARK_WIND"],
    basePowerRatio: 1.2,
    shieldBonusMult: 1.0,
    ignoresDefense: false,
    summary: "적 핵심 버프 2종 강제 삭제 + 노화(행동 순서 지연)",
  },
  {
    code: "ARMOR_MELT",
    label: "💥 갑옷용해",
    marks: ["MARK_RIFT", "MARK_FIRE"],
    basePowerRatio: 1.25,
    shieldBonusMult: 1.35,
    ignoresDefense: true,
    summary: "적 통솔·저항을 음수(-30%)까지 깎아 극탱커를 붕괴",
  },
];

/** 트리거 재귀 무한 루프 차단 가드: 체인 깊이 최대 1 (A→B 허용, B→C 차단) */
export const MAX_TRIGGER_CHAIN_DEPTH = 1;

export function canTriggerNextChain(currentChainDepth: number): boolean {
  return currentChainDepth < MAX_TRIGGER_CHAIN_DEPTH;
}

/**
 * 비선형 감쇠 누적 공식: `(1 - 기존) × 신규`
 * - 회피·피해감소 등이 단순 합연산으로 100% 무적에 도달하지 않도록 제어
 */
export function applyNonlinearDiminishing(existingRate: number, addedRate: number): number {
  const base = Math.max(0, Math.min(0.95, existingRate));
  const add = Math.max(0, Math.min(0.95, addedRate));
  return Math.round((base + (1 - base) * add) * 10000) / 10000;
}

export function combineNonlinearRates(rates: ReadonlyArray<number>, maxCap = 0.75): number {
  let acc = 0;
  for (const r of rates) {
    if (r <= 0) continue;
    acc = applyNonlinearDiminishing(acc, r);
  }
  return Math.min(maxCap, acc);
}

/** 대상이 보유한 비제어 표식 + 새로 들어온 표식이 6대 폭발 레시피에 해당하는지 판정 */
export function resolveElementalExplosion(
  existingMarks: ReadonlySet<NonControlMarkCode>,
  incomingMark: NonControlMarkCode
): { readonly recipe: ElementalExplosionRecipe; readonly consumedMark: NonControlMarkCode } | null {
  for (const recipe of ELEMENTAL_EXPLOSION_RECIPES) {
    const [m1, m2] = recipe.marks;
    if (incomingMark === m1 && existingMarks.has(m2)) {
      return { recipe, consumedMark: m2 };
    }
    if (incomingMark === m2 && existingMarks.has(m1)) {
      return { recipe, consumedMark: m1 };
    }
  }
  return null;
}

export interface StreakCombatModifier {
  readonly streakCount: number;
  readonly status: "NONE" | "STREAK_CHAIN" | "STREAK_UNRIVALED";
  readonly damageDealtMult: number;
  /** 천하무쌍(5연참+) 현상수배 패널티: 받는 피해 증가 */
  readonly damageTakenMult: number;
  readonly isUnrivaled: boolean;
}

/** PosMul 연참 보정 (2~4연참 연전 / 5연참+ 천하무쌍 오라 + 현상수배 받피증) */
export function computeStreakModifier(streakCount: number): StreakCombatModifier {
  const safe = Math.max(0, Math.floor(streakCount));
  if (safe >= 5) {
    return {
      streakCount: safe,
      status: "STREAK_UNRIVALED",
      damageDealtMult: 1 + Math.min(0.32, 0.18 + (safe - 5) * 0.03),
      damageTakenMult: 1.25,
      isUnrivaled: true,
    };
  }
  if (safe >= 2) {
    return {
      streakCount: safe,
      status: "STREAK_CHAIN",
      damageDealtMult: 1 + (safe - 1) * 0.04,
      damageTakenMult: 1.0,
      isUnrivaled: false,
    };
  }
  return {
    streakCount: safe,
    status: "NONE",
    damageDealtMult: 1.0,
    damageTakenMult: 1.0,
    isUnrivaled: false,
  };
}
