/**
 * 정통 삼국지 SLG 전법(Tactics / 스킬) 도감 및 장수별 추천 보조 전법 카탈로그
 * 순수 도메인 데이터 (외부 의존성 0)
 */

export type TacticGrade = "Ex" | "S" | "A";
export type TacticCategory = "액티브" | "지휘" | "돌격" | "패시브";

export interface TacticCatalogItem {
  readonly id: string;
  readonly name: string;
  readonly grade: TacticGrade;
  readonly category: TacticCategory;
  readonly triggerRate: number;
  readonly description: string;
  readonly artUrl: string;
  readonly unlockedByDefault: boolean;
}

export const TACTICS_CATALOG: ReadonlyArray<TacticCatalogItem> = [
  {
    id: "break_ten_thousand",
    name: "천군돌파",
    grade: "Ex",
    category: "돌격",
    triggerRate: 45,
    description: "적진 중앙을 단기로 돌파해 무력 피해 210% 및 1턴 방어 무시 효과를 부여합니다.",
    artUrl: "/assets/tactics/TACTIC_0.jpg?v=1",
    unlockedByDefault: true,
  },
  {
    id: "timely_strike",
    name: "적시의 행동",
    grade: "Ex",
    category: "액티브",
    triggerRate: 50,
    description: "전장의 허점을 포착해 선제 공격을 가하고 아군 전체 속도를 18% 상승시킵니다.",
    artUrl: "/assets/tactics/TACTIC_1.jpg?v=1",
    unlockedByDefault: true,
  },
  {
    id: "yin_yang_harmony",
    name: "음양 조화",
    grade: "Ex",
    category: "지휘",
    triggerRate: 100,
    description: "매 홀수 턴 책략 피해 +18%, 짝수 턴 병력 회복 및 피격 피해 15% 감소.",
    artUrl: "/assets/tactics/TACTIC_2.jpg?v=1",
    unlockedByDefault: true,
  },
  {
    id: "desperate_charge",
    name: "결사 돌진",
    grade: "Ex",
    category: "돌격",
    triggerRate: 40,
    description: "선봉에서 맹렬히 돌격해 적 전열 2인에게 화염·물리 복합 피해를 입힙니다.",
    artUrl: "/assets/tactics/TACTIC_3.jpg?v=1",
    unlockedByDefault: true,
  },
  {
    id: "abyssal_dragon",
    name: "심연의 잠룡",
    grade: "Ex",
    category: "지휘",
    triggerRate: 100,
    description: "전투 3턴 이후 아군 주장의 책략 피해와 전법 발동 확률이 대폭 상승합니다.",
    artUrl: "/assets/tactics/TACTIC_4.jpg?v=1",
    unlockedByDefault: true,
  },
  {
    id: "vanguard_defense",
    name: "선봉의 사수",
    grade: "Ex",
    category: "패시브",
    triggerRate: 100,
    description: "아군 주장을 향한 피해를 35% 대신 흡수하고 반격 위력을 25% 강화합니다.",
    artUrl: "/assets/tactics/TACTIC_5.jpg?v=1",
    unlockedByDefault: true,
  },
  {
    id: "endless_counter",
    name: "끝없는 대응",
    grade: "Ex",
    category: "지휘",
    triggerRate: 100,
    description: "전장 판세를 읽어 적의 핵심 액티브 전법 발동 시 즉각 역공 책략을 전개합니다.",
    artUrl: "/assets/tactics/TACTIC_6.jpg?v=1",
    unlockedByDefault: true,
  },
  {
    id: "impregnable_bastion",
    name: "난공불락",
    grade: "S",
    category: "패시브",
    triggerRate: 100,
    description: "성채 공성전 및 수성전에서 부대 방어력 +24%, 첫 2턴 피해 경감 방패를 형성합니다.",
    artUrl: "/assets/tactics/TACTIC_7.jpg?v=1",
    unlockedByDefault: false,
  },
  {
    id: "red_cliff_fire",
    name: "맹렬한 화염",
    grade: "Ex",
    category: "액티브",
    triggerRate: 45,
    description: "적 전체에 2턴간 화공 연소 상태를 부여하고 지력 비례 광역 화염 피해를 가합니다.",
    artUrl: "/assets/tactics/TACTIC_8.jpg?v=1",
    unlockedByDefault: true,
  },
  {
    id: "shatter_arms",
    name: "병기 파괴",
    grade: "Ex",
    category: "액티브",
    triggerRate: 38,
    description: "적 주력 부대의 무장과 공성 병기를 파쇄해 공격력을 2턴간 22% 약화시킵니다.",
    artUrl: "/assets/tactics/TACTIC_0.jpg?v=1",
    unlockedByDefault: false,
  },
  {
    id: "gentleman_revenge",
    name: "군자의 복수",
    grade: "Ex",
    category: "패시브",
    triggerRate: 100,
    description: "피해를 입을 때마다 분노 스택을 축적해 다음 턴 강력한 일격으로 되갚습니다.",
    artUrl: "/assets/tactics/TACTIC_5.jpg?v=1",
    unlockedByDefault: false,
  },
  {
    id: "mighty_three_armies",
    name: "용맹한 삼군",
    grade: "S",
    category: "지휘",
    triggerRate: 100,
    description: "부대 사기 80 이상일 때 아군 3장수의 무력·통솔을 모두 14% 끌어올립니다.",
    artUrl: "/assets/tactics/TACTIC_3.jpg?v=1",
    unlockedByDefault: false,
  },
];

/** 장수 성향(무력/지력/통솔)에 따라 부대 화면에 표시할 보조 전법 2종 자동 매칭 */
export function getRecommendedSubTactics(params: {
  readonly might: number;
  readonly intellect: number;
  readonly leadership: number;
}): [string, string] {
  if (params.intellect >= params.might && params.intellect >= 80) {
    return ["음양 조화", "끝없는 대응"];
  }
  if (params.might >= 90) {
    return ["천군돌파", "결사 돌진"];
  }
  if (params.leadership >= 88) {
    return ["선봉의 사수", "난공불락"];
  }
  return ["적시의 행동", "용맹한 삼군"];
}
