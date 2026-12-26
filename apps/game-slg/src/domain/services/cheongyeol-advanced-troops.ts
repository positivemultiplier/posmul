import type { TroopType } from "../value-objects/troop-type";

/**
 * 공식 카페 #3669 (S2 고급 병종 진급 · 병종 정통 · 병부), #3028 (행군/동원/주둔/징병 실전 팁), #2096 (0턴 버프·디버프 판정)
 * 순수 도메인 서비스 (외부 의존성 0)
 */

export interface AdvancedTroopSpec {
  readonly id: string;
  readonly baseTroop: Exclude<TroopType, "SIEGE">;
  readonly name: string;
  readonly passiveTrait: string;
  readonly exclusiveMastery: string;
  readonly combatBonusSummary: string;
}

export interface TroopMasteryCatalog {
  readonly baseTroop: Exclude<TroopType, "SIEGE">;
  readonly troopLabel: string;
  readonly commonMasteries: readonly [string, string, string, string, string];
}

export const ADVANCED_TROOP_UNLOCK = {
  promotionMinLevel: 35,
  promotionCopperCost: 50_000,
  masteryMinLevel: 40,
  masteryCopperCost: 30_000,
  maxExtraTroopTalliesPerGeneral: 2,
} as const;

/** #3669 4대 병종 × 2 고급 진급 = 8대 고급 병종 */
export const OFFICIAL_ADVANCED_TROOPS: ReadonlyArray<AdvancedTroopSpec> = [
  {
    id: "HEAVY_SHIELD",
    baseTroop: "SHIELD",
    name: "중방패병",
    passiveTrait: "불굴",
    exclusiveMastery: "굳건한 태세",
    combatBonusSummary: "받는 피해 대폭 경감 · 전열 탱킹 특화",
  },
  {
    id: "SWORD_SHIELD",
    baseTroop: "SHIELD",
    name: "검방패병",
    passiveTrait: "정신 집중",
    exclusiveMastery: "핏빛 전투",
    combatBonusSummary: "지속 교전 및 반격·책략 안정성 강화",
  },
  {
    id: "SHORT_SPEAR",
    baseTroop: "SPEAR",
    name: "단창병",
    passiveTrait: "격전",
    exclusiveMastery: "완전 무장",
    combatBonusSummary: "근접 연타 및 기병 저지력 극대화",
  },
  {
    id: "LONG_SPEAR",
    baseTroop: "SPEAR",
    name: "장창병",
    passiveTrait: "파훼",
    exclusiveMastery: "타오르는 투지",
    combatBonusSummary: "방어 관통 및 기병 상성 폭딜 강화",
  },
  {
    id: "LIGHT_CAVALRY",
    baseTroop: "CAVALRY",
    name: "경기병",
    passiveTrait: "질주",
    exclusiveMastery: "승세추격",
    combatBonusSummary: "선공 우위 및 속공 추격 화력 강화",
  },
  {
    id: "HEAVY_CAVALRY",
    baseTroop: "CAVALRY",
    name: "중기병",
    passiveTrait: "강인",
    exclusiveMastery: "철마금과",
    combatBonusSummary: "돌파 생존력 및 방패병 격파력 강화",
  },
  {
    id: "LONG_BOW",
    baseTroop: "ARCHER",
    name: "장궁병",
    passiveTrait: "통찰",
    exclusiveMastery: "전우 동심",
    combatBonusSummary: "명중·회심 안정성 및 후열 지원 화력 강화",
  },
  {
    id: "CROSSBOW",
    baseTroop: "ARCHER",
    name: "석궁병(노병)",
    passiveTrait: "강노",
    exclusiveMastery: "후방 와해",
    combatBonusSummary: "후열 집중 타격 및 창병 카운터 특화",
  },
];

/** #3669 4대 병종별 일반 정통 5종 */
export const OFFICIAL_COMMON_MASTERIES: ReadonlyArray<TroopMasteryCatalog> = [
  {
    baseTroop: "SHIELD",
    troopLabel: "방패병",
    commonMasteries: ["백전백승", "포진 대기", "철벽 방어", "보보위영", "확고한 정비"],
  },
  {
    baseTroop: "SPEAR",
    troopLabel: "창병",
    commonMasteries: ["적진 제압", "예리한 공격", "장창거마", "창벽", "초지일관"],
  },
  {
    baseTroop: "CAVALRY",
    troopLabel: "기병",
    commonMasteries: ["용맹한 용사", "기병 돌진", "방패 파괴", "적진 돌격", "여유만만"],
  },
  {
    baseTroop: "ARCHER",
    troopLabel: "궁병",
    commonMasteries: ["완벽한 사격", "빗발치는 화살", "날카로운 화살", "공수 겸비", "치밀한 계획"],
  },
];

export function evaluateTroopPromotionEligibility(params: {
  readonly generalLevel: number;
  readonly copper: number;
  readonly alreadyPromoted: boolean;
}): {
  readonly canPromote: boolean;
  readonly canEquipMastery: boolean;
  readonly statusLabel: string;
} {
  const canPromote =
    !params.alreadyPromoted &&
    params.generalLevel >= ADVANCED_TROOP_UNLOCK.promotionMinLevel &&
    params.copper >= ADVANCED_TROOP_UNLOCK.promotionCopperCost;
  const canEquipMastery =
    params.alreadyPromoted &&
    params.generalLevel >= ADVANCED_TROOP_UNLOCK.masteryMinLevel &&
    params.copper >= ADVANCED_TROOP_UNLOCK.masteryCopperCost;
  const statusLabel = canEquipMastery
    ? "병종 정통 장착 가능 (Lv.40+ · 동전 3만)"
    : canPromote
      ? "고급 병종 진급 가능 (Lv.35+ · 동전 5만)"
      : params.alreadyPromoted
        ? `정통 해금 필요: Lv.40(${params.generalLevel}/40) · 동전 30,000`
        : `진급 해금 필요: Lv.35(${params.generalLevel}/35) · 동전 50,000`;
  return { canPromote, canEquipMastery, statusLabel };
}

/** #3028 이동 속도 · 주둔 1칸 사방방어 · 징병 효율 실전 규칙 */
export const FIELD_MOVEMENT_AND_RECRUIT_TIPS = [
  {
    id: "move-speed",
    title: "행군 1배속 · 동원/집결 2배속 · 귀환 5분 상한",
    detail: "동원·집결은 2배속 이동(주성 복귀 외 목표 변경 불가), 귀환은 거리 무관 최대 5분 내 완료",
  },
  {
    id: "retreat-anchor",
    title: "동원 퇴각 거점 고정 규칙",
    detail: "교전 패배 시 마지막으로 동원한 성지/막사로 퇴각하므로, 최전선 직전 후방 거점을 거쳐 동원하면 안전",
  },
  {
    id: "garrison-1tile",
    title: "주둔 사방 1칸 연쇄 방어",
    detail: "타일에 주둔하면 인접 1칸 공격까지 자동 요격 방어. 이전·재기 쿨타임은 독립 분리",
  },
  {
    id: "delegate-recruit",
    title: "위탁 부대는 빠른 징병 · 비위탁은 자동 징병",
    detail: "위탁 부대는 예비병만 충원하므로 빠른 징병 필수. 비위탁 부대는 성지/막사 자동 징병(최대 1시간 완충)이 효율적",
  },
  {
    id: "siege-gold-and-mobilize",
    title: "관문·공성 참여 금화 +50 & 예약 공성 (#2004)",
    detail: "공성은 참여만 해도 금화 50개 확정 지급! 미접속 시 예약 공성·성지 위탁을 걸고, 이동은 '동원'으로 행군 시간을 절반 단축",
  },
] as const;

/**
 * #2096 버프·디버프 0턴 해제 타이밍 판정:
 * - 모든 상태는 '대상 본인의 행동 직전'에 해제됨
 * - 따라서 0턴 표시 상태라도 공격자 선공(속도) > 대상 선공이면 조건부 스킬 발동 유효!
 */
export function doesZeroTurnDebuffTriggerForAttacker(params: {
  readonly attackerInitiative: number;
  readonly targetInitiative: number;
}): {
  readonly triggers: boolean;
  readonly explanation: string;
} {
  const triggers = params.attackerInitiative > params.targetInitiative;
  return {
    triggers,
    explanation: triggers
      ? `공격자 선공(${params.attackerInitiative}) > 대상 선공(${params.targetInitiative}) → 0턴 디버프 해제 전 선제 발동 유효!`
      : `공격자 선공(${params.attackerInitiative}) ≤ 대상 선공(${params.targetInitiative}) → 대상 행동 직전 디버프가 먼저 해제됨`,
  };
}

export type FactionCode = "SHU" | "WEI" | "WU" | "QUN";

export interface FactionTacticSpec {
  readonly faction: FactionCode;
  readonly factionKr: string;
  readonly name: string;
  readonly kind: string;
  readonly triggerRatePct: number;
  readonly summary: string;
  readonly recommendedCore: string;
}

/**
 * #5413 공식 카페 W2 4대 진영 전법 & 이적령(진영 변환) 스펙
 * - 동일 진영 3인 편성 시 발동 (이적령으로 타 진영 무장 1명을 동일 진영으로 전환 가능)
 */
export const OFFICIAL_FACTION_TACTICS: Record<FactionCode, FactionTacticSpec> = {
  SHU: {
    faction: "SHU",
    factionKr: "촉",
    name: "촉의 의지",
    kind: "지휘·보조",
    triggerRatePct: 100,
    summary: "고유 액티브 발동 시 적 전체 2턴 위협 · 이상상태 부여 시 피해 +8% · 액티브 발동률 +4%",
    recommendedCore: "위연·장비·제갈량 체계",
  },
  WEI: {
    faction: "WEI",
    factionKr: "위",
    name: "위의 출정",
    kind: "지휘·보조",
    triggerRatePct: 100,
    summary: "후열 아군 채찍 · 첫 4턴 적 평타 시 피증 3% 탈취(중첩) · 4턴~ 최저 병력 피해량 15% 회복",
    recommendedCore: "사마의·왕이·이적령 태사자",
  },
  WU: {
    faction: "WU",
    factionKr: "오",
    name: "오의 불길",
    kind: "액티브·책략",
    triggerRatePct: 65,
    summary: "적 전체 2턴 화공 · 화공 중첩 시 지력 -30(2중첩) · 최고 지력 아군이 랜덤 2명 70% 책략 피해",
    recommendedCore: "육손·주유·대교 화공 덱",
  },
  QUN: {
    faction: "QUN",
    factionKr: "군",
    name: "군웅 격돌",
    kind: "지휘·보조",
    triggerRatePct: 100,
    summary: "최고 무력 아군 격돌 · 추격 후 피해 +5%(최대 10중첩) · 최저 병력 회복 80%(턴당 3회)",
    recommendedCore: "좌자·전풍·여포 추격 덱",
  },
};

export interface FactionTacticEligibility {
  readonly status: "ACTIVE" | "TRANSFER_READY" | "INACTIVE";
  readonly faction: FactionCode | null;
  readonly tactic: FactionTacticSpec | null;
  readonly transferCandidate: boolean;
  readonly summary: string;
}

export function evaluateFactionTacticEligibility(
  factions: ReadonlyArray<string>
): FactionTacticEligibility {
  const valid = factions.filter(
    (f): f is FactionCode => f === "SHU" || f === "WEI" || f === "WU" || f === "QUN"
  );
  if (valid.length < 3) {
    return {
      status: "INACTIVE",
      faction: null,
      tactic: null,
      transferCandidate: false,
      summary: "무장 3인 편성 시 진영 전법 조건이 활성화됩니다.",
    };
  }

  const counts = new Map<FactionCode, number>();
  for (const f of valid) counts.set(f, (counts.get(f) ?? 0) + 1);

  for (const [f, cnt] of counts.entries()) {
    const spec = OFFICIAL_FACTION_TACTICS[f];
    if (cnt === 3) {
      return {
        status: "ACTIVE",
        faction: f,
        tactic: spec,
        transferCandidate: false,
        summary: `${spec.factionKr} 3인 편성 완료 → [${spec.name}] (${spec.kind} ${spec.triggerRatePct}%) 활성화`,
      };
    }
    if (cnt === 2) {
      return {
        status: "TRANSFER_READY",
        faction: f,
        tactic: spec,
        transferCandidate: true,
        summary: `${spec.factionKr} 2인 편성 · 이적령 1장으로 타 진영 1명 전환 시 [${spec.name}] 해금`,
      };
    }
  }

  return {
    status: "INACTIVE",
    faction: null,
    tactic: null,
    transferCandidate: false,
    summary: "동일 진영 3인 편성(또는 2인 + 이적령 1장) 시 진영 전법 발동",
  };
}

export interface EngagementMilestoneSpec {
  readonly dayLabel: string;
  readonly gateStage: string;
  readonly recommendedSquadLevels: string;
  readonly unlockState: string;
  readonly tacticalTip: string;
}

/**
 * #5412 공식 카페 W2 시즌 교전 단계 중요 타임라인 (DAY 5 / DAY 6 / DAY 8)
 */
export const W2_ENGAGEMENT_TIMELINE: ReadonlyArray<EngagementMilestoneSpec> = [
  {
    dayLabel: "DAY 5",
    gateStage: "정오 2차 자원주 관문 개방 · 오후 소규모 교전",
    recommendedSquadLevels: "1군 Lv.45~47 · 2군 Lv.41~43",
    unlockState: "군·촉 진영 전법 해금 (이적령 미해금)",
    tacticalTip: "마초 체계 1군 운용 시 남만 반격 조합 회피 권장",
  },
  {
    dayLabel: "DAY 6",
    gateStage: "정오~저녁 전역 대규모 전선 형성",
    recommendedSquadLevels: "1군 만렙 근접 · 2군 Lv.45~47",
    unlockState: "위 진영 전법 추가 → 군·촉·위 3택 2",
    tacticalTip: "이적령 미해금 구간이므로 기본 동일 진영 위주 편성",
  },
  {
    dayLabel: "DAY 8",
    gateStage: "요충지 쟁탈 및 전면 접전 돌입",
    recommendedSquadLevels: "주력 2개 부대 만렙 도달",
    unlockState: "이적령 1장 해금 (오 진영 전법은 추후)",
    tacticalTip: "이적령으로 위국 태사자 등 하이브리드 뉴메타 완성",
  },
] as const;
