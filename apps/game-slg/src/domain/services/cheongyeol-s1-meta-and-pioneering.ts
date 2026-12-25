/**
 * 《삼국지: 천하결전》 공식 S1 티어덱 · 공존덱 추천기 · 1~4일차 개척 타임라인 · 내정 전각 우선순위 SSOT
 * - 출처: 공식 카페 & SamDeck S1 티어 데이터 & 천하방주 S1 개척 가이드
 * - 100% 결정론적 순수 TypeScript (외부 API 비용 0원)
 */

export interface S1TierDeckSpec {
  readonly id: string;
  readonly tier: "T0" | "T1" | "PIONEER";
  readonly name: string;
  readonly generals: readonly [string, string, string];
  readonly formationName: string;
  readonly coreTactics: ReadonlyArray<string>;
  readonly roleSummary: string;
}

export interface S1PioneeringDayStep {
  readonly day: 1 | 2 | 3 | 4;
  readonly title: string;
  readonly targetLandLevel: string;
  readonly recommendedTroops: string;
  readonly keyChecklist: ReadonlyArray<string>;
}

export interface CastleBuildingPrioritySpec {
  readonly order: number;
  readonly name: string;
  readonly unlockNote: string;
  readonly reason: string;
}

/** S1 티어덱 장수 출현 TOP 12 (SamDeck S1 30덱 기준) */
export const S1_TOP_GENERALS_USAGE: ReadonlyArray<{ readonly name: string; readonly usagePct: number }> = [
  { name: "조조", usagePct: 23.3 },
  { name: "유비", usagePct: 20.0 },
  { name: "초선", usagePct: 20.0 },
  { name: "견희", usagePct: 13.3 },
  { name: "손상향", usagePct: 10.0 },
  { name: "순욱", usagePct: 10.0 },
  { name: "소교", usagePct: 10.0 },
  { name: "장비", usagePct: 10.0 },
  { name: "제갈량", usagePct: 10.0 },
  { name: "주유", usagePct: 10.0 },
  { name: "등애", usagePct: 10.0 },
  { name: "손권", usagePct: 10.0 },
];

/** S1 필수 전법 TOP 8 (SamDeck S1 30덱 기준) */
export const S1_TOP_TACTICS_USAGE: ReadonlyArray<{ readonly name: string; readonly usagePct: number }> = [
  { name: "허점공략", usagePct: 50.0 },
  { name: "예리한 통찰", usagePct: 40.0 },
  { name: "청낭 치료", usagePct: 36.7 },
  { name: "팔방전", usagePct: 30.0 },
  { name: "정의의 희생", usagePct: 23.3 },
  { name: "천하평론", usagePct: 23.3 },
  { name: "전력지원", usagePct: 23.3 },
  { name: "예측의 신", usagePct: 20.0 },
];

/** S1 공식 대표 0~1티어 및 개척 공존덱 5종 */
export const S1_META_DECKS: ReadonlyArray<S1TierDeckSpec> = [
  {
    id: "S1_TAOYUAN",
    tier: "PIONEER",
    name: "도원결의 개척덱",
    generals: ["유비", "관우", "장비"],
    formationName: "기형진 / 안형진",
    coreTactics: ["청낭 치료", "팔방전", "허점공략"],
    roleSummary: "1~2일차 병력 손실 최소화 1순위 · 안정적 회복 + 제압",
  },
  {
    id: "S1_CAOGUOXUN",
    tier: "T0",
    name: "조곽순 (문무곽가 · 대황제)",
    generals: ["조조", "곽가", "순욱"],
    formationName: "방원진 / 기형진",
    coreTactics: ["예리한 통찰", "천하평론", "전력지원"],
    roleSummary: "S1 0티어 위나라 지휘·책략 폭딜 · 장기전 압도",
  },
  {
    id: "S1_WU_FIRE",
    tier: "T0",
    name: "오나라 도독 화공덱",
    generals: ["주유", "소교", "손권"],
    formationName: "어린진 / 안형진",
    coreTactics: ["예측의 신", "허점공략", "찬란한 위명"],
    roleSummary: "연소 + 묘책(책략 치명 +50%) 폭발 · 방패/창병 카운터",
  },
  {
    id: "S1_LUBU_BURST",
    tier: "T1",
    name: "군웅 초선·여포 속공덱",
    generals: ["여포", "초선", "견희"],
    formationName: "추행진 / 언월진",
    coreTactics: ["백전불태", "강철의 의지", "신속전개"],
    roleSummary: "연타 + 회심(+50%) 초반 3턴 폭딜 · 책략덱 저격",
  },
  {
    id: "S1_SHU_CONTROL",
    tier: "T1",
    name: "촉한 제갈량 제어반격덱",
    generals: ["제갈량", "조운", "황월영"],
    formationName: "기형진 / 구행진",
    coreTactics: ["정의의 희생", "예리한 통찰", "청낭 치료"],
    roleSummary: "침묵·허약 제어 + 반격 시너지 · 다대다 주둔전 특화",
  },
];

/** S1 공식 1~4일차 개척 타임라인 & 토지 레벨별 권장 병력 */
export const S1_PIONEERING_TIMELINE: ReadonlyArray<S1PioneeringDayStep> = [
  {
    day: 1,
    title: "1일차 · 초보자 48h 보호 & 5레벨 토지 안착",
    targetLandLevel: "Lv.3 → Lv.4 → Lv.5",
    recommendedTroops: "Lv.3(1,200) · Lv.4(2,400) · Lv.5(4,200)",
    keyChecklist: [
      "48시간 초보자 보호(체력 절반 · 중상 1분 · 병법 무료 교체) 최대 활용",
      "전멸 회피 우선 — 병력 50% 미만 패널티(-20%) 주의하며 Lv.5 안착",
      "관아 Lv.5 & 병영 확보 후 식량·목재·철광·석재 균형 점령",
    ],
  },
  {
    day: 2,
    title: "2일차 · Lv.7~9 자원지 쟁탈 & 2군 육성",
    targetLandLevel: "Lv.6 → Lv.7 (외부 개간 Lv.2~3→7)",
    recommendedTroops: "Lv.6(6,500) · Lv.7(10,000+)",
    keyChecklist: [
      "관아 Lv.7 달성 → 대장간 해금 및 무장 Lv.15 장비 장착 시작",
      "외부 토지 개간(Lv.2~3 → Lv.7, 기본 15칸 / 사창 +8칸) 가동",
      "주력 1군 외 공존 2군 육성 개시 (전법 중복 충돌 방지)",
    ],
  },
  {
    day: 3,
    title: "3일차 · 원정(48h) & 관문 집결 공성",
    targetLandLevel: "Lv.8~9 (외부 개간 Lv.4~5→8)",
    recommendedTroops: "Lv.8(14,000) · Lv.9(20,000+)",
    keyChecklist: [
      "원정 1회 출전 → 상마령·병법 책자·단조 재료 수급",
      "말 시장 Lv.8 해금 후 상마·번식 가동 및 무장 Lv.25 병법 1슬롯 개방",
      "연맹 예약 공성(최소 60분 전) · 주력→공성 2단계로 자원주 관문 돌파",
    ],
  },
  {
    day: 4,
    title: "4일차 · 개척 순위 마감 & 자원주·낙양 패업전",
    targetLandLevel: "자원주 진입 & 성지 Lv.8~10 점령",
    recommendedTroops: "주력 22,000+ · 공성차 부대 별도 편성",
    keyChecklist: [
      "성지 건물 공방·관청·창고·제철소(4개 권장) 건설로 보급선 확보",
      "반란군 숙청 참여 → 동맹 옥석 경매 황금 배당 수령",
      "야간(01~02시)/심야(02~08시) 보호 시간 활용 휴식 및 병력 재정비",
    ],
  },
];

/** 내정 전각 업그레이드 공식 우선순위 9단계 */
export const CASTLE_UPGRADE_PRIORITY: ReadonlyArray<CastleBuildingPrioritySpec> = [
  { order: 1, name: "군왕전 (관아)", unlockNote: "Lv.1~10 최우선", reason: "모든 핵심 시설(대장간·말시장·병영) 해금 선행 조건" },
  { order: 2, name: "병영", unlockNote: "군왕전 연동", reason: "부대 최대 병력 상한 증가 = 개척 토지 레벨 직결" },
  { order: 3, name: "징병소", unlockNote: "상시 가동", reason: "예비병 충원 속도 가속 · 연전 유지력 핵심" },
  { order: 4, name: "창고", unlockNote: "자원 상한", reason: "군왕전 승급에 필요한 석재·목재·철광 저장 한도 확보" },
  { order: 5, name: "채석장 · 벌목장 · 제철소 · 농장", unlockNote: "석재 우선", reason: "초반 군왕전 업그레이드 병목 자원(석재) 집중 생산" },
  { order: 6, name: "대장간", unlockNote: "군왕전 Lv.7", reason: "무장 Lv.15 장비 제작 · 제련(철영사) · 연마(연마석) 해금" },
  { order: 7, name: "말 시장", unlockNote: "군왕전 Lv.8", reason: "상마사(1~10급) 상마 및 영웅/전설 말 번식 해금" },
  { order: 8, name: "연무장 · 진형당", unlockNote: "중반 핵심", reason: "8대 공식 진형 및 부대 편성 코스트·경험치 효율 강화" },
  { order: 9, name: "병법 연구소", unlockNote: "무장 Lv.25/30/35", reason: "병법 3슬롯 개방 (1만/3만/5만 동전 · 10회 천장)" },
];

/**
 * 보유 무장 이름 목록을 받아 겹치지 않는 S1 공존 티어덱 세트를 우선 추천
 */
export function recommendCoexistingS1Decks(ownedGeneralNames: ReadonlyArray<string>): ReadonlyArray<{
  readonly deck: S1TierDeckSpec;
  readonly ownedCount: number;
  readonly missingGenerals: ReadonlyArray<string>;
}> {
  const ownedSet = new Set(ownedGeneralNames);
  const usedGenerals = new Set<string>();
  const ranked = [...S1_META_DECKS]
    .map((deck) => {
      const ownedCount = deck.generals.filter((g) => ownedSet.has(g)).length;
      return { deck, ownedCount };
    })
    .sort((a, b) => b.ownedCount - a.ownedCount);

  const selected: Array<{
    readonly deck: S1TierDeckSpec;
    readonly ownedCount: number;
    readonly missingGenerals: ReadonlyArray<string>;
  }> = [];

  for (const item of ranked) {
    const hasOverlap = item.deck.generals.some((g) => usedGenerals.has(g));
    if (hasOverlap) continue;
    item.deck.generals.forEach((g) => usedGenerals.add(g));
    selected.push({
      deck: item.deck,
      ownedCount: item.ownedCount,
      missingGenerals: item.deck.generals.filter((g) => !ownedSet.has(g)),
    });
  }
  return selected;
}
