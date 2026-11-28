/**
 * 정통 삼국지 SLG 전법(Tactics / 스킬) 도감 카탈로그 (18종)
 * - 4대 전법 유형: 지휘(COMMAND) · 추격(ASSAULT) · 액티브(ACTIVE) · 패시브(PASSIVE)
 * - 3대 능력치 계열: 무력계(MIGHT) · 지력계(INTELLECT) · 통솔·보조계(SUPPORT)
 * - 순수 도메인 데이터 (외부 의존성 0)
 */

export type TacticGrade = "Ex" | "S" | "A";
export type TacticCategory = "지휘" | "추격" | "액티브" | "패시브";
export type TacticScaling = "MIGHT" | "INTELLECT" | "SUPPORT";

export interface TacticCatalogItem {
  readonly id: string;
  readonly name: string;
  readonly grade: TacticGrade;
  readonly category: TacticCategory;
  readonly scaling: TacticScaling;
  readonly triggerRate: number;
  readonly powerPct: number;
  readonly description: string;
  readonly bestForHint: string;
  readonly artUrl: string;
  readonly unlockedByDefault: boolean;
  readonly offenseBonus: number;
  readonly defenseBonus: number;
  readonly skillRateBonus: number;
  readonly healRatio: number;
}

export const TACTIC_CATEGORY_META: Record<
  TacticCategory,
  { readonly label: string; readonly summary: string; readonly badgeCls: string }
> = {
  지휘: {
    label: "지휘",
    summary: "전투 개시 시 100% 확정 발동 · 아군 버프/적 디버프/안정적 지속 피해",
    badgeCls: "border-[#DFC186]/70 bg-[#322715] text-[#F0D395]",
  },
  추격: {
    label: "추격",
    summary: "일반 공격 직후 확률 발동 · 연격/고무력 무장과 폭발적 시너지",
    badgeCls: "border-red-400/70 bg-red-950/75 text-red-200",
  },
  액티브: {
    label: "액티브",
    summary: "매 라운드 확률 발동 · 높은 계수의 광역/단일 무력·지력 핵심 스킬",
    badgeCls: "border-amber-400/70 bg-amber-950/75 text-amber-200",
  },
  패시브: {
    label: "패시브",
    summary: "100% 상시 적용 · 발동률 증가·피해감소·반격·치명타 영구 강화",
    badgeCls: "border-sky-400/70 bg-sky-950/75 text-sky-200",
  },
};

export const TACTIC_SCALING_META: Record<
  TacticScaling,
  { readonly label: string; readonly badgeCls: string }
> = {
  MIGHT: { label: "무력계", badgeCls: "border-rose-400/60 bg-rose-950/70 text-rose-200" },
  INTELLECT: { label: "지력계", badgeCls: "border-indigo-400/60 bg-indigo-950/70 text-indigo-200" },
  SUPPORT: { label: "통솔·보조", badgeCls: "border-emerald-400/60 bg-emerald-950/70 text-emerald-200" },
};

export const TACTICS_CATALOG: ReadonlyArray<TacticCatalogItem> = [
  {
    id: "break_ten_thousand",
    name: "천군돌파",
    grade: "Ex",
    category: "추격",
    scaling: "MIGHT",
    triggerRate: 45,
    powerPct: 210,
    description: "일반 공격 직후 적진 중앙을 단기로 돌파해 무력 피해 210% 및 1턴 무장해제를 부여합니다.",
    bestForHint: "여포 · 장료 · 마초 · 태사자 (연격 추격 무력 딜러)",
    artUrl: "/assets/tactics/TACTIC_0.jpg?v=1",
    unlockedByDefault: true,
    offenseBonus: 0.09,
    defenseBonus: 0,
    skillRateBonus: 0.03,
    healRatio: 0,
  },
  {
    id: "one_against_thousand",
    name: "일기당천",
    grade: "Ex",
    category: "추격",
    scaling: "MIGHT",
    triggerRate: 40,
    powerPct: 195,
    description: "일반 공격 직후 적 전체를 휩쓸어 무력 195% 광역 피해를 가하고 치명타 확률을 높입니다.",
    bestForHint: "여포 · 손상향 · 감녕 (광역 추격 폭딜러)",
    artUrl: "/assets/tactics/TACTIC_9.jpg?v=2",
    unlockedByDefault: true,
    offenseBonus: 0.09,
    defenseBonus: 0,
    skillRateBonus: 0.03,
    healRatio: 0,
  },
  {
    id: "white_cavalry_raid",
    name: "백기겁영",
    grade: "S",
    category: "추격",
    scaling: "MIGHT",
    triggerRate: 45,
    powerPct: 220,
    description: "일반 공격 직후 적 주장을 정밀 기습해 무력 220% 피해와 2턴 허약 상태를 부여합니다.",
    bestForHint: "장료 · 태사자 · 하후연 (적 주장 저격형)",
    artUrl: "/assets/tactics/TACTIC_10.jpg?v=2",
    unlockedByDefault: true,
    offenseBonus: 0.08,
    defenseBonus: 0,
    skillRateBonus: 0.03,
    healRatio: 0,
  },
  {
    id: "desperate_charge",
    name: "결사 돌진",
    grade: "Ex",
    category: "액티브",
    scaling: "MIGHT",
    triggerRate: 42,
    powerPct: 205,
    description: "선봉에서 맹렬히 돌격해 적 전열에 무력 205% 물리 피해와 화상 상태를 입힙니다.",
    bestForHint: "관우 · 장비 · 마초 (선봉 무력 액티브 딜러)",
    artUrl: "/assets/tactics/TACTIC_3.jpg?v=1",
    unlockedByDefault: true,
    offenseBonus: 0.08,
    defenseBonus: 0.01,
    skillRateBonus: 0.03,
    healRatio: 0,
  },
  {
    id: "shatter_arms",
    name: "병기 파괴",
    grade: "Ex",
    category: "액티브",
    scaling: "MIGHT",
    triggerRate: 40,
    powerPct: 190,
    description: "적 주력의 무기와 방패를 파쇄해 무력 190% 피해와 2턴 무장해제를 부여합니다.",
    bestForHint: "관우 · 장비 · 감녕 (제압형 무력 딜러)",
    artUrl: "/assets/tactics/TACTIC_15.jpg?v=2",
    unlockedByDefault: true,
    offenseBonus: 0.07,
    defenseBonus: 0.02,
    skillRateBonus: 0.03,
    healRatio: 0,
  },
  {
    id: "timely_strike",
    name: "적시의 행동",
    grade: "Ex",
    category: "액티브",
    scaling: "MIGHT",
    triggerRate: 50,
    powerPct: 175,
    description: "전장의 허점을 포착해 선제 무력 175% 피해를 가하고 적에게 혼란을 유발합니다.",
    bestForHint: "조운 · 손상향 · 감녕 (고속 선공 무장)",
    artUrl: "/assets/tactics/TACTIC_1.jpg?v=1",
    unlockedByDefault: true,
    offenseBonus: 0.06,
    defenseBonus: 0.03,
    skillRateBonus: 0.04,
    healRatio: 0,
  },
  {
    id: "red_cliff_fire",
    name: "맹렬한 화염",
    grade: "Ex",
    category: "액티브",
    scaling: "INTELLECT",
    triggerRate: 45,
    powerPct: 215,
    description: "적 전체에 2턴간 화공 연소(화상)를 부여하고 지력 비례 215% 광역 책략 피해를 가합니다.",
    bestForHint: "주유 · 육손 · 방통 (화공 지력 광역 책사)",
    artUrl: "/assets/tactics/TACTIC_8.jpg?v=1",
    unlockedByDefault: true,
    offenseBonus: 0.08,
    defenseBonus: 0.02,
    skillRateBonus: 0.05,
    healRatio: 0,
  },
  {
    id: "eye_opening_stratagem",
    name: "괄목상대",
    grade: "S",
    category: "액티브",
    scaling: "INTELLECT",
    triggerRate: 45,
    powerPct: 195,
    description: "허를 찌르는 기책으로 적 2인에게 지력 195% 책략 피해와 2턴 혼란을 부여합니다.",
    bestForHint: "제갈량 · 곽가 · 가후 · 초선 (혼란 제어 책사)",
    artUrl: "/assets/tactics/TACTIC_13.jpg?v=2",
    unlockedByDefault: true,
    offenseBonus: 0.07,
    defenseBonus: 0.02,
    skillRateBonus: 0.04,
    healRatio: 0,
  },
  {
    id: "taiping_way",
    name: "태평도법",
    grade: "Ex",
    category: "패시브",
    scaling: "INTELLECT",
    triggerRate: 100,
    powerPct: 145,
    description: "상시 적용: 고유/보조 액티브 전법 발동 확률 +10%, 지력 책략 치명타 위력을 대폭 증폭합니다.",
    bestForHint: "제갈량 · 방통 · 사마의 · 주유 (핵심 지력 딜러 필수)",
    artUrl: "/assets/tactics/TACTIC_11.jpg?v=2",
    unlockedByDefault: true,
    offenseBonus: 0.07,
    defenseBonus: 0.02,
    skillRateBonus: 0.09,
    healRatio: 0,
  },
  {
    id: "three_days_apart",
    name: "사별삼일",
    grade: "Ex",
    category: "지휘",
    scaling: "INTELLECT",
    triggerRate: 100,
    powerPct: 240,
    description: "전투 첫 3턴 회피·피해감소를 얻고, 4턴째 적 전체에 지력 240% 폭발 책략 피해를 가합니다.",
    bestForHint: "사마의 · 주유 · 제갈량 (후반 캐리형 지력 주장)",
    artUrl: "/assets/tactics/TACTIC_12.jpg?v=2",
    unlockedByDefault: true,
    offenseBonus: 0.08,
    defenseBonus: 0.05,
    skillRateBonus: 0.04,
    healRatio: 0,
  },
  {
    id: "abyssal_dragon",
    name: "심연의 잠룡",
    grade: "Ex",
    category: "지휘",
    scaling: "INTELLECT",
    triggerRate: 100,
    powerPct: 185,
    description: "전투 내내 아군 주장의 지력 책략 피해와 전법 발동률을 안정적으로 끌어올립니다.",
    bestForHint: "제갈량 · 사마의 · 곽가 (지휘형 군사 책사)",
    artUrl: "/assets/tactics/TACTIC_4.jpg?v=1",
    unlockedByDefault: true,
    offenseBonus: 0.07,
    defenseBonus: 0.03,
    skillRateBonus: 0.06,
    healRatio: 0,
  },
  {
    id: "endless_counter",
    name: "끝없는 대응",
    grade: "Ex",
    category: "지휘",
    scaling: "INTELLECT",
    triggerRate: 100,
    powerPct: 170,
    description: "전장 판세를 읽어 적의 전법 발동 시 즉각 지력 역공 책략과 혼란을 전개합니다.",
    bestForHint: "사마의 · 제갈량 · 초선 (반격 제어 책사)",
    artUrl: "/assets/tactics/TACTIC_6.jpg?v=1",
    unlockedByDefault: true,
    offenseBonus: 0.06,
    defenseBonus: 0.05,
    skillRateBonus: 0.05,
    healRatio: 0,
  },
  {
    id: "eight_gates_array",
    name: "팔문금쇄진",
    grade: "Ex",
    category: "지휘",
    scaling: "SUPPORT",
    triggerRate: 100,
    powerPct: 130,
    description: "전투 첫 3턴 적군 피해를 28% 감소시키고 아군 주장에게 선공과 보호막을 부여합니다.",
    bestForHint: "조조 · 유비 · 손권 · 제갈량 (군주·서포터 최상위 지휘)",
    artUrl: "/assets/tactics/TACTIC_14.jpg?v=2",
    unlockedByDefault: true,
    offenseBonus: 0.03,
    defenseBonus: 0.11,
    skillRateBonus: 0.03,
    healRatio: 0.02,
  },
  {
    id: "yin_yang_harmony",
    name: "음양 조화",
    grade: "Ex",
    category: "지휘",
    scaling: "SUPPORT",
    triggerRate: 100,
    powerPct: 140,
    description: "매 라운드 부대 병력을 지속 회복(재생)하고 아군 피격 피해를 15% 경감합니다.",
    bestForHint: "유비 · 화타 · 조조 · 대교/소교 (힐러·유지력 덱)",
    artUrl: "/assets/tactics/TACTIC_2.jpg?v=1",
    unlockedByDefault: true,
    offenseBonus: 0.03,
    defenseBonus: 0.07,
    skillRateBonus: 0.03,
    healRatio: 0.045,
  },
  {
    id: "vanguard_defense",
    name: "선봉의 사수",
    grade: "Ex",
    category: "패시브",
    scaling: "SUPPORT",
    triggerRate: 100,
    powerPct: 150,
    description: "상시 적용: 아군 주장을 향한 피해를 35% 대신 흡수하고 보호막·반격 위력을 25% 강화합니다.",
    bestForHint: "조운 · 하후돈 · 전위 · 조인 (전열 탱커 필수)",
    artUrl: "/assets/tactics/TACTIC_5.jpg?v=1",
    unlockedByDefault: true,
    offenseBonus: 0.02,
    defenseBonus: 0.11,
    skillRateBonus: 0.02,
    healRatio: 0,
  },
  {
    id: "impregnable_bastion",
    name: "난공불락",
    grade: "S",
    category: "패시브",
    scaling: "SUPPORT",
    triggerRate: 100,
    powerPct: 120,
    description: "상시 적용: 성채 공성·수성전에서 부대 방어력 +24%, 첫 2턴 피해 경감 방패를 형성합니다.",
    bestForHint: "조인 · 하후돈 · 유비 · 조조 (철벽 수비 탱커)",
    artUrl: "/assets/tactics/TACTIC_7.jpg?v=1",
    unlockedByDefault: true,
    offenseBonus: 0,
    defenseBonus: 0.12,
    skillRateBonus: 0.02,
    healRatio: 0,
  },
  {
    id: "gentleman_revenge",
    name: "군자의 복수",
    grade: "Ex",
    category: "패시브",
    scaling: "MIGHT",
    triggerRate: 100,
    powerPct: 175,
    description: "상시 적용: 피해를 입을 때마다 분노를 축적해 다음 턴 무력 비례 강력한 반격을 가합니다.",
    bestForHint: "하후돈 · 전위 · 조운 · 허저 (반격형 무력 탱딜러)",
    artUrl: "/assets/tactics/TACTIC_16.jpg?v=2",
    unlockedByDefault: true,
    offenseBonus: 0.07,
    defenseBonus: 0.06,
    skillRateBonus: 0.02,
    healRatio: 0,
  },
  {
    id: "mighty_three_armies",
    name: "용맹한 삼군",
    grade: "S",
    category: "지휘",
    scaling: "SUPPORT",
    triggerRate: 100,
    powerPct: 140,
    description: "전투 개시 시 아군 3장수의 무력·통솔을 14% 끌어올려 부대 전체 화력과 생존을 균형 강화합니다.",
    bestForHint: "조조 · 손권 · 유비 · 원소 (3장수 밸런스 지휘관)",
    artUrl: "/assets/tactics/TACTIC_17.jpg?v=2",
    unlockedByDefault: true,
    offenseBonus: 0.06,
    defenseBonus: 0.06,
    skillRateBonus: 0.03,
    healRatio: 0,
  },
];

export function getTacticByName(name: string | null | undefined): TacticCatalogItem | null {
  if (!name) return null;
  return TACTICS_CATALOG.find((t) => t.name === name) ?? null;
}

/** 장수 성향(무력/지력/통솔)에 따라 부대 화면에 표시할 추천 보조 전법 2종 반환 */
export function getRecommendedSubTactics(params: {
  readonly might: number;
  readonly intellect: number;
  readonly leadership: number;
}): [string, string] {
  if (params.intellect >= params.might && params.intellect >= 80) {
    return ["태평도법", "사별삼일"];
  }
  if (params.might >= 90) {
    return ["천군돌파", "일기당천"];
  }
  if (params.leadership >= 88) {
    return ["팔문금쇄진", "선봉의 사수"];
  }
  return ["결사 돌진", "용맹한 삼군"];
}
