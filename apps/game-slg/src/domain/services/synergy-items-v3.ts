import type { NonControlMarkCode } from "./combat-v3-status-registry";

/**
 * 시너지 아이템 18선 · 3인 장비 이원화 · 주인공 PoE 4대 키스톤 마스터
 * - 정본 근거: 06_시너지_아이템과_무장_30인_3라인_매트릭스.md (1절 · 4절)
 * - 깡스탯 폐기, 모든 아이템은 규칙 변형 1개 + 대가 1줄 구조
 */

export type SynergyItemCategory =
  | "ELEMENTAL_CATALYST" // ① 표식·원소 촉매 (5종)
  | "POE_CONVERT_TRIGGER" // ② PoE 전환·트리거 — 주인공 코어 (5종)
  | "COUNTER_SWAP" // ③ 정찰 카운터 스왑 (5종)
  | "SQUAD_SET"; // ④ 3인 부대 세트 — 2인+ 착용 (3종)

/**
 * 3인 장비 이원화 슬롯:
 * - 일반 무장 2인: WEAPON / TREASURE (공용 명마·보물 포함 2슬롯)
 * - 주인공 1인: WEAPON / ARMOR / HELM / ACCESSORY / CHARM / MOUNT (6슬롯)
 */
export type SynergyItemSlot =
  | "WEAPON"
  | "TREASURE"
  | "ARMOR"
  | "HELM"
  | "ACCESSORY"
  | "CHARM"
  | "MOUNT"
  | "SET_BADGE";

export type ProtagonistKeystoneCode =
  | "BLOOD_PACT" // 피의 서약
  | "GLASS_CANNON_COC" // 유리 대포 (폭주 CoC)
  | "MASTER_OF_REVERSAL" // 역전의 대가
  | "ELEMENTAL_DETONATOR"; // 원소 폭파범

export interface ProtagonistKeystoneSpec {
  readonly code: ProtagonistKeystoneCode;
  readonly name: string;
  readonly benefitDesc: string;
  readonly tradeoffDesc: string;
  readonly externalHealBlocked: boolean;
  readonly selfLifestealRatio: number;
  readonly finalDamageBonus: number;
  readonly damageTakenBonus: number;
  readonly speedDelta: number;
  readonly grantUnyielding: boolean;
  readonly counterDamageMult: number;
  readonly enableCoC: boolean;
  readonly disableBasicAttack: boolean;
  readonly autoDetonateMarks: boolean;
}

export const PROTAGONIST_KEYSTONES: Readonly<
  Record<ProtagonistKeystoneCode, ProtagonistKeystoneSpec>
> = {
  BLOOD_PACT: {
    code: "BLOOD_PACT",
    name: "피의 서약",
    benefitDesc: "모든 피해의 45% 자가 흡혈 + 최종 피해 +35%",
    tradeoffDesc: "외부 치유 0%(불가)",
    externalHealBlocked: true,
    selfLifestealRatio: 0.45,
    finalDamageBonus: 0.35,
    damageTakenBonus: 0,
    speedDelta: 0,
    grantUnyielding: false,
    counterDamageMult: 1,
    enableCoC: false,
    disableBasicAttack: false,
    autoDetonateMarks: false,
  },
  GLASS_CANNON_COC: {
    code: "GLASS_CANNON_COC",
    name: "유리 대포 (폭주 CoC)",
    benefitDesc: "치명타 발동 시 장착한 2번 액티브 전법 즉시 무료 시전 (턴당 1회)",
    tradeoffDesc: "받는 피해 +30%",
    externalHealBlocked: false,
    selfLifestealRatio: 0,
    finalDamageBonus: 0.1,
    damageTakenBonus: 0.3,
    speedDelta: 0,
    grantUnyielding: false,
    counterDamageMult: 1,
    enableCoC: true,
    disableBasicAttack: false,
    autoDetonateMarks: false,
  },
  MASTER_OF_REVERSAL: {
    code: "MASTER_OF_REVERSAL",
    name: "역전의 대가",
    benefitDesc: "제어 완전 면역(불굴) + 피격마다 보강 + 반격 피해 2배",
    tradeoffDesc: "선공 -100 (무조건 후공)",
    externalHealBlocked: false,
    selfLifestealRatio: 0,
    finalDamageBonus: 0,
    damageTakenBonus: 0,
    speedDelta: -100,
    grantUnyielding: true,
    counterDamageMult: 2.0,
    enableCoC: false,
    disableBasicAttack: false,
    autoDetonateMarks: false,
  },
  ELEMENTAL_DETONATOR: {
    code: "ELEMENTAL_DETONATOR",
    name: "원소 폭파범",
    benefitDesc: "적에게 걸린 비제어 표식 2종을 매 턴 강제로 폭발시켜 광역 연쇄 피해",
    tradeoffDesc: "일반 공격 불가",
    externalHealBlocked: false,
    selfLifestealRatio: 0,
    finalDamageBonus: 0.15,
    damageTakenBonus: 0,
    speedDelta: 0,
    grantUnyielding: false,
    counterDamageMult: 1,
    enableCoC: false,
    disableBasicAttack: true,
    autoDetonateMarks: true,
  },
};

export interface SynergyItemEffectSpec {
  readonly speedBonus?: number;
  readonly grantMarkOnActive?: NonControlMarkCode;
  readonly grantMarkOnTurn1Attack?: NonControlMarkCode;
  readonly grantMarkOnEvenTurn?: NonControlMarkCode;
  readonly fireStormRecoverRatio?: number;
  readonly bleedBonusStacks?: number;
  readonly leadershipToTrueCounterRatio?: number;
  readonly enableCoCOncePerTurn?: boolean;
  readonly onKillRecoverRatio?: number;
  readonly onKillBonusStreak?: number;
  readonly openingStealthTurns?: number;
  readonly openingUnyieldingTurns?: number;
  readonly hybridConvertRatio?: number;
  readonly pierceAndMeltIronWall?: boolean;
  readonly sureHitAndAntiEvasionBonus?: number;
  readonly counterDisarmOnMultiStrikeRate?: number;
  readonly reflectFirstCurse?: boolean;
  readonly damageLinkRatio?: number;
  readonly squadSetKey?: "STREAK_BANNER" | "PLAGUE_CENSER" | "GIANT_HUNTER_MARK";
}

export interface SynergyItemPenaltySpec {
  readonly nonFireDamagePenalty?: number;
  readonly physicalDefensePenalty?: number;
  readonly maxTroopsPenalty?: number;
  readonly singleTargetPenalty?: number;
  readonly vsShieldPenalty?: number;
  readonly speedPenalty?: number;
  readonly damageTakenIncrease?: number;
  readonly externalHealZero?: boolean;
  readonly aoeTakenIncrease?: number;
  readonly critRatePenalty?: number;
  readonly markDamageTakenIncrease?: number;
  readonly intellectTakenIncrease?: number;
  readonly allyHealPenalty?: number;
  readonly vsSmallerArmyPenalty?: number;
  readonly expiresAfterRound?: number;
}

export interface SynergyItemSpec {
  readonly code: string;
  readonly name: string;
  readonly category: SynergyItemCategory;
  readonly slot: SynergyItemSlot;
  readonly protagonistOnly: boolean;
  readonly isSquadSet: boolean;
  /** 06번 문서 6절 Phase 1 핵심 아이템 8종 여부 */
  readonly isPhase1Core: boolean;
  readonly ruleTransformDesc: string;
  readonly tradeoffDesc: string;
  readonly effect: SynergyItemEffectSpec;
  readonly penalty: SynergyItemPenaltySpec;
}

/** 4대 역할군 × 18종 시너지 아이템 마스터 카탈로그 */
export const SYNERGY_ITEM_CATALOG: ReadonlyArray<SynergyItemSpec> = [
  // ── ① 표식·원소 촉매 (5종) ──
  {
    code: "CHIBI_FIRE_TALISMAN",
    name: "적벽의 화부",
    category: "ELEMENTAL_CATALYST",
    slot: "TREASURE",
    protagonistOnly: false,
    isSquadSet: false,
    isPhase1Core: true,
    ruleTransformDesc: "액티브 시전 시 화기 추가 부여. 화염폭풍 발동 시 시전자 부상병 12% 회수",
    tradeoffDesc: "화공 외 피해 -15%",
    effect: { grantMarkOnActive: "MARK_FIRE", fireStormRecoverRatio: 0.12 },
    penalty: { nonFireDamagePenalty: 0.15 },
  },
  {
    code: "RAIN_JADE_FLUTE",
    name: "우사의 옥피리",
    category: "ELEMENTAL_CATALYST",
    slot: "TREASURE",
    protagonistOnly: false,
    isSquadSet: false,
    isPhase1Core: false,
    ruleTransformDesc: "짝수 턴 적 전열에 수침 부여. 아군이 전격 입힐 때 50% 확률로 1명 추가 전이",
    tradeoffDesc: "물리 방어 -10%",
    effect: { grantMarkOnEvenTurn: "MARK_WET" },
    penalty: { physicalDefensePenalty: 0.1 },
  },
  {
    code: "GALE_FEATHER",
    name: "질풍의 깃털",
    category: "ELEMENTAL_CATALYST",
    slot: "MOUNT",
    protagonistOnly: false,
    isSquadSet: false,
    isPhase1Core: true,
    ruleTransformDesc: "선공 +15. 첫 턴 평타 시 질풍 부여 + 적의 화기/전격을 인접 적에게 확산",
    tradeoffDesc: "최대 병력 -8%",
    effect: { speedBonus: 15, grantMarkOnTurn1Attack: "MARK_WIND" },
    penalty: { maxTroopsPenalty: 0.08 },
  },
  {
    code: "CHAIN_LINK_SHACKLE",
    name: "연환의 사슬",
    category: "ELEMENTAL_CATALYST",
    slot: "TREASURE",
    protagonistOnly: false,
    isSquadSet: false,
    isPhase1Core: false,
    ruleTransformDesc: "적 2인을 피해전달(25%)로 연결. 감전연쇄 발동 시 연결된 적 전원 1턴 노화",
    tradeoffDesc: "단일 대상 피해 -15%",
    effect: { damageLinkRatio: 0.25 },
    penalty: { singleTargetPenalty: 0.15 },
  },
  {
    code: "BLOODLIGHT_AXE",
    name: "혈광의 도끼",
    category: "ELEMENTAL_CATALYST",
    slot: "WEAPON",
    protagonistOnly: false,
    isSquadSet: false,
    isPhase1Core: false,
    ruleTransformDesc: "평타·추격 시 출혈 1스택 추가. 적 출혈 5스택 도달 시 즉시 2배 일괄 폭발",
    tradeoffDesc: "방패병 대상 피해 -10%",
    effect: { bleedBonusStacks: 1 },
    penalty: { vsShieldPenalty: 0.1 },
  },

  // ── ② PoE 전환·트리거 — 주인공 코어 (5종) ──
  {
    code: "THORN_IRON_ARMOR",
    name: "가시철갑",
    category: "POE_CONVERT_TRIGGER",
    slot: "ARMOR",
    protagonistOnly: true,
    isSquadSet: false,
    isPhase1Core: true,
    ruleTransformDesc: "내 통솔의 35%를 물리 공격력으로 전환해 반격 시 고정피해로 추가 타격",
    tradeoffDesc: "선공 -30 (후공 강제)",
    effect: { leadershipToTrueCounterRatio: 0.35 },
    penalty: { speedPenalty: 30 },
  },
  {
    code: "FRENZY_TWIN_BLADES",
    name: "폭주의 쌍검",
    category: "POE_CONVERT_TRIGGER",
    slot: "WEAPON",
    protagonistOnly: true,
    isSquadSet: false,
    isPhase1Core: true,
    ruleTransformDesc: "치명타 발동 시 장착한 2번 액티브 전법 즉시 무료 시전(CoC, 턴당 1회)",
    tradeoffDesc: "받는 피해 +20%",
    effect: { enableCoCOncePerTurn: true },
    penalty: { damageTakenIncrease: 0.2 },
  },
  {
    code: "BLOOD_BUTCHER_BLADE",
    name: "피의 도살도",
    category: "POE_CONVERT_TRIGGER",
    slot: "WEAPON",
    protagonistOnly: true,
    isSquadSet: false,
    isPhase1Core: false,
    ruleTransformDesc: "적 부대 사출(On-Kill) 시 부상병 35% 즉시 회수 + 연참 스택 +1",
    tradeoffDesc: "외부 아군 치유 0%",
    effect: { onKillRecoverRatio: 0.35, onKillBonusStreak: 1 },
    penalty: { externalHealZero: true },
  },
  {
    code: "SHADOW_CLOAK",
    name: "은영의 망토",
    category: "POE_CONVERT_TRIGGER",
    slot: "ARMOR",
    protagonistOnly: true,
    isSquadSet: false,
    isPhase1Core: false,
    ruleTransformDesc: "전투 첫 2턴 은신(단일 타겟 불가) + 은신 중 첫 공격 확정 치명타",
    tradeoffDesc: "광역 피해 +25%",
    effect: { openingStealthTurns: 2 },
    penalty: { aoeTakenIncrease: 0.25 },
  },
  {
    code: "TAIJI_CONVERT_STONE",
    name: "태극의 변환석",
    category: "POE_CONVERT_TRIGGER",
    slot: "CHARM",
    protagonistOnly: true,
    isSquadSet: false,
    isPhase1Core: false,
    ruleTransformDesc: "자신의 무력과 지력 중 높은 수치의 50%를 낮은 쪽으로 전환(하이브리드 해금)",
    tradeoffDesc: "기본 치명타 확률 -10%",
    effect: { hybridConvertRatio: 0.5 },
    penalty: { critRatePenalty: 0.1 },
  },

  // ── ③ 정찰 카운터 스왑 (5종) ──
  {
    code: "CLEAR_HAIRPIN",
    name: "청명의 비녀",
    category: "COUNTER_SWAP",
    slot: "TREASURE",
    protagonistOnly: false,
    isSquadSet: false,
    isPhase1Core: true,
    ruleTransformDesc: "전투 첫 2턴 불굴(제어 면역). 제어를 막을 때마다 최종 피해 +12%(최대 3중첩)",
    tradeoffDesc: "비제어 표식 피해 +15%",
    effect: { openingUnyieldingTurns: 2 },
    penalty: { markDamageTakenIncrease: 0.15 },
  },
  {
    code: "ARMOR_BREAKER_AWL",
    name: "파갑의 송곳",
    category: "COUNTER_SWAP",
    slot: "WEAPON",
    protagonistOnly: false,
    isSquadSet: false,
    isPhase1Core: true,
    ruleTransformDesc: "평타·추격에 파쇄 부여. 적 철벽 파괴 시 갑옷용해(저항 -20%) 자동 유발",
    tradeoffDesc: "치명타 확률 -10%",
    effect: { pierceAndMeltIronWall: true },
    penalty: { critRatePenalty: 0.1 },
  },
  {
    code: "CLAIRVOYANT_BOWSTRING",
    name: "천리안의 활시위",
    category: "COUNTER_SWAP",
    slot: "TREASURE",
    protagonistOnly: false,
    isSquadSet: false,
    isPhase1Core: false,
    ruleTransformDesc: "장착자 모든 공격에 필중 부여 + 회피 보유 적에게 최종 피해 +25%",
    tradeoffDesc: "방패병 대상 피해 -15%",
    effect: { sureHitAndAntiEvasionBonus: 0.25 },
    penalty: { vsShieldPenalty: 0.15 },
  },
  {
    code: "BINDING_IRON_CHAIN",
    name: "속박의 철사슬",
    category: "COUNTER_SWAP",
    slot: "WEAPON",
    protagonistOnly: false,
    isSquadSet: false,
    isPhase1Core: false,
    ruleTransformDesc: "적이 연타·CoC 발동 시 50% 확률로 즉시 무장해제 반격(턴당 1회)",
    tradeoffDesc: "책략 피해 받음 +15%",
    effect: { counterDisarmOnMultiStrikeRate: 0.5 },
    penalty: { intellectTakenIncrease: 0.15 },
  },
  {
    code: "MIRROR_SHIELD",
    name: "거울의 방패",
    category: "COUNTER_SWAP",
    slot: "TREASURE",
    protagonistOnly: false,
    isSquadSet: false,
    isPhase1Core: false,
    ruleTransformDesc: "전투 중 자신이 받은 첫 저주(취약·허약·치유봉쇄·노화)를 무효화하고 시전자에게 반사",
    tradeoffDesc: "선공 -15",
    effect: { reflectFirstCurse: true },
    penalty: { speedPenalty: 15 },
  },

  // ── ④ 3인 부대 세트 (3종, 2인 이상 착용 시 공명) ──
  {
    code: "STREAK_BANNER",
    name: "연참의 군기",
    category: "SQUAD_SET",
    slot: "SET_BADGE",
    protagonistOnly: false,
    isSquadSet: true,
    isPhase1Core: true,
    ruleTransformDesc: "2세트: 부대 내 적 사출 시 부대 전원 선공 +20 & 다음 턴 첫 스킬 피해 +25%",
    tradeoffDesc: "5라운드 이후 효과 소멸",
    effect: { squadSetKey: "STREAK_BANNER" },
    penalty: { expiresAfterRound: 5 },
  },
  {
    code: "PLAGUE_CENSER",
    name: "역병의 향로",
    category: "SQUAD_SET",
    slot: "SET_BADGE",
    protagonistOnly: false,
    isSquadSet: true,
    isPhase1Core: false,
    ruleTransformDesc: "2세트: 적에게 디버프가 3종 이상 쌓이면 턴 종료 시 소형 부패폭발(DOT 1회 정산)",
    tradeoffDesc: "아군 회복량 -20%",
    effect: { squadSetKey: "PLAGUE_CENSER" },
    penalty: { allyHealPenalty: 0.2 },
  },
  {
    code: "GIANT_HUNTER_MARK",
    name: "거인 사냥꾼의 징표",
    category: "SQUAD_SET",
    slot: "SET_BADGE",
    protagonistOnly: false,
    isSquadSet: true,
    isPhase1Core: true,
    ruleTransformDesc: "2세트: 상대가 천하무쌍(5연참+)이거나 병력이 20%↑ 많으면 최종 피해 +35% + 치유봉쇄",
    tradeoffDesc: "병력이 적은 적 대상 피해 -15%",
    effect: { squadSetKey: "GIANT_HUNTER_MARK" },
    penalty: { vsSmallerArmyPenalty: 0.15 },
  },
];

const SYNERGY_ITEM_BY_CODE: ReadonlyMap<string, SynergyItemSpec> = new Map(
  SYNERGY_ITEM_CATALOG.map((item) => [item.code, item])
);

export function getSynergyItemByCode(code: string | null | undefined): SynergyItemSpec | null {
  if (!code) return null;
  return SYNERGY_ITEM_BY_CODE.get(code) ?? null;
}

export interface DualEquipmentMemberInput {
  readonly name: string;
  readonly isProtagonist: boolean;
  readonly itemCodes: ReadonlyArray<string>;
  readonly keystone?: ProtagonistKeystoneCode | null;
}

export interface DualEquipmentValidationResult {
  readonly valid: boolean;
  readonly errors: readonly string[];
  readonly activeSquadSets: readonly ("STREAK_BANNER" | "PLAGUE_CENSER" | "GIANT_HUNTER_MARK")[];
}

const STANDARD_GENERAL_ALLOWED_SLOTS: ReadonlySet<SynergyItemSlot> = new Set([
  "WEAPON",
  "TREASURE",
  "MOUNT",
  "SET_BADGE",
]);

/**
 * 3인 장비 이원화 검증:
 * - 일반 무장: 최대 2슬롯(무기 · 보물/명마/세트), 주인공 전용 PoE 코어 및 키스톤 불가
 * - 주인공 1인: 최대 6슬롯 + PoE 4대 키스톤 중 1개 허용
 */
export function validateDualEquipmentLoadout(
  members: ReadonlyArray<DualEquipmentMemberInput>
): DualEquipmentValidationResult {
  const errors: string[] = [];
  let protagonistCount = 0;

  for (const m of members) {
    if (m.isProtagonist) {
      protagonistCount += 1;
      if (m.itemCodes.length > 6) {
        errors.push(`${m.name}: 주인공은 최대 6개 슬롯만 장착할 수 있습니다.`);
      }
      if (m.keystone && !PROTAGONIST_KEYSTONES[m.keystone]) {
        errors.push(`${m.name}: 알 수 없는 키스톤입니다(${m.keystone}).`);
      }
    } else {
      if (m.itemCodes.length > 2) {
        errors.push(`${m.name}: 일반 무장은 2슬롯(무기·보물)까지만 장착 가능합니다.`);
      }
      if (m.keystone) {
        errors.push(`${m.name}: PoE 키스톤은 주인공만 장착할 수 있습니다.`);
      }
    }

    const usedNonSetSlots = new Set<SynergyItemSlot>();
    for (const code of m.itemCodes) {
      const spec = getSynergyItemByCode(code);
      if (!spec) {
        errors.push(`${m.name}: 존재하지 않는 시너지 아이템(${code})입니다.`);
        continue;
      }
      if (!m.isProtagonist && spec.protagonistOnly) {
        errors.push(`${m.name}: [${spec.name}]은 주인공 전용 PoE 코어 아이템입니다.`);
      }
      if (!m.isProtagonist && !STANDARD_GENERAL_ALLOWED_SLOTS.has(spec.slot)) {
        errors.push(`${m.name}: 일반 무장은 ${spec.slot} 슬롯 아이템을 장착할 수 없습니다.`);
      }
      if (!spec.isSquadSet) {
        const normalizedSlot: SynergyItemSlot =
          !m.isProtagonist && spec.slot === "MOUNT" ? "TREASURE" : spec.slot;
        if (usedNonSetSlots.has(normalizedSlot)) {
          errors.push(`${m.name}: ${normalizedSlot} 슬롯에 중복 장착할 수 없습니다.`);
        }
        usedNonSetSlots.add(normalizedSlot);
      }
    }
  }

  if (protagonistCount > 1) {
    errors.push("주인공은 1부대에 최대 1명만 편성할 수 있습니다.");
  }

  return {
    valid: errors.length === 0,
    errors,
    activeSquadSets: evaluateActiveSquadItemSets(members),
  };
}

/** 3인 부대 내 동일 세트 아이템을 2인 이상 착용한 세트 공명 자동 판정 */
export function evaluateActiveSquadItemSets(
  members: ReadonlyArray<Pick<DualEquipmentMemberInput, "itemCodes">>
): readonly ("STREAK_BANNER" | "PLAGUE_CENSER" | "GIANT_HUNTER_MARK")[] {
  const counts = new Map<"STREAK_BANNER" | "PLAGUE_CENSER" | "GIANT_HUNTER_MARK", number>();
  for (const m of members) {
    const memberSets = new Set<"STREAK_BANNER" | "PLAGUE_CENSER" | "GIANT_HUNTER_MARK">();
    for (const code of m.itemCodes) {
      const key = getSynergyItemByCode(code)?.effect.squadSetKey;
      if (key) memberSets.add(key);
    }
    for (const key of memberSets) {
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }
  const active: Array<"STREAK_BANNER" | "PLAGUE_CENSER" | "GIANT_HUNTER_MARK"> = [];
  for (const [key, count] of counts.entries()) {
    if (count >= 2) active.push(key);
  }
  return active;
}
