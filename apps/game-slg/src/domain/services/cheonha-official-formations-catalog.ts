import type { FormationType } from "./synergy-and-formation";
import type { TroopType } from "../value-objects/troop-type";

/**
 * MOD-40: 《삼국지: 천하결전》 공식 가이드(gameguide/h5/#/formation) 시즌별 부대 조합 도감 (SSOT)
 * - S1 / S2 / W1 천하의 패업 / W2 남군의 봉화 / W3 한실의 융성 공식 추천 조합 15종
 * - 무장명 검색 · 시즌 필터 · 보유 무장 매칭률 산출 · 원클릭 편성 적용 지원
 */

export type OfficialGuideSeasonTag = "S1" | "S2" | "W1" | "W2" | "W3";

export interface OfficialFormationDeckSpec {
  readonly id: string;
  readonly season: OfficialGuideSeasonTag;
  readonly seasonLabel: string;
  readonly title: string;
  readonly generals: readonly [string, string, string];
  readonly tags: ReadonlyArray<string>;
  readonly formation: FormationType;
  readonly troopType: TroopType;
  readonly recommendedTactics: ReadonlyArray<string>;
  readonly summary: string;
}

export const OFFICIAL_FORMATION_DECKS: ReadonlyArray<OfficialFormationDeckSpec> = [
  // ── S1 ──
  {
    id: "s1-zhuge-zhao-huang",
    season: "S1",
    seasonLabel: "S1",
    title: "촉한 지구력 삼각진",
    generals: ["조운", "제갈량", "황월영"],
    tags: ["지구력", "회복", "개척1티어"],
    formation: "SQUARE_SHIELD",
    troopType: "SPEAR",
    recommendedTactics: ["와룡 기문진", "심연의 잠룡", "선봉의 사수"],
    summary: "조운의 전열 안정성과 제갈량의 책략 반격, 황월영의 회복·증폭이 맞물린 S1 대표 만능 조합.",
  },
  {
    id: "s1-yellow-turban-trio",
    season: "S1",
    seasonLabel: "S1",
    title: "황건 삼형제 뇌화폭발",
    generals: ["장각", "장보", "장량"],
    tags: ["제어", "폭발", "가성비"],
    formation: "CRANE_WING",
    troopType: "ARCHER",
    recommendedTactics: ["황천 뇌법", "맹렬한 화염", "야전 봉화신호"],
    summary: "연소·기절 연쇄로 초반 개척과 저코스트 교전에서 폭발적인 화력을 뽑는 황건 정석 조합.",
  },
  {
    id: "s1-liu-zhang-xu",
    season: "S1",
    seasonLabel: "S1",
    title: "도원 제압 폭발진",
    generals: ["유비", "장비", "서서"],
    tags: ["제어", "폭발", "안정"],
    formation: "FISH_SCALE",
    troopType: "SPEAR",
    recommendedTactics: ["도원 인덕령", "장판 파진성", "연환 기책"],
    summary: "유비의 지속 치유와 장비의 파어·위협, 서서의 상태이상 제어가 균형을 이루는 S1 핵심 조합.",
  },
  {
    id: "s1-wu-fire-qiao",
    season: "S1",
    seasonLabel: "S1",
    title: "강동 이교 화공진",
    generals: ["대교", "소교", "주유"],
    tags: ["제어", "디버프", "화공"],
    formation: "CRANE_WING",
    troopType: "ARCHER",
    recommendedTactics: ["적벽 동남풍", "맹렬한 화염", "음양 조화"],
    summary: "대교·소교의 디버프와 피해 경감 위에서 주유의 적벽 화공을 연쇄 폭발시키는 오나라 정석 덱.",
  },
  {
    id: "s1-wei-counter-tank",
    season: "S1",
    seasonLabel: "S1",
    title: "위나라 철벽 반격진",
    generals: ["조조", "견희", "전위"],
    tags: ["반격", "병기 피해", "철벽"],
    formation: "SQUARE_SHIELD",
    troopType: "SHIELD",
    recommendedTactics: ["제왕 어영진", "군자의 복수", "선봉의 사수"],
    summary: "조조·견희의 방어·회복 지원 아래 전위가 적 공격을 받아치며 누적 반격으로 압도하는 조합.",
  },

  // ── S2 ──
  {
    id: "s2-yuejin-machao-daqiao",
    season: "S2",
    seasonLabel: "S2",
    title: "S2 속공 연격 기병대",
    generals: ["악진", "마초", "대교"],
    tags: ["속공", "연격", "PVP"],
    formation: "FISH_SCALE",
    troopType: "CAVALRY",
    recommendedTactics: ["천군돌파", "용맹한 약진", "일기당천"],
    summary: "악진의 선공 버프와 마초의 고속 연격 추격으로 초반 3턴 내 적 주력을 절단하는 S2 속공 메타.",
  },
  {
    id: "s2-zhoutai-guan-zhang",
    season: "S2",
    seasonLabel: "S2",
    title: "주태 호위 관장 폭딜진",
    generals: ["주태", "관우", "장비"],
    tags: ["제압", "폭발", "호위"],
    formation: "FISH_SCALE",
    troopType: "SPEAR",
    recommendedTactics: ["청룡 단절참", "장판 파진성", "사생결의"],
    summary: "주태가 피해를 흡수하는 동안 관우·장비가 무장해제·파어로 적 전열을 붕괴시키는 S2 주력 덱.",
  },
  {
    id: "s2-xiahou-dengai-sima",
    season: "S2",
    seasonLabel: "S2",
    title: "사마의 후반 잠룡 반격진",
    generals: ["하후돈", "등애", "사마의"],
    tags: ["후반폭딜", "반격", "지휘"],
    formation: "SQUARE_SHIELD",
    troopType: "SHIELD",
    recommendedTactics: ["응시 후발계", "심연의 잠룡", "난공불락"],
    summary: "1~3턴을 철벽 수비로 버틴 뒤 4턴 이후 사마의의 지연 폭딜로 전장을 뒤집는 후반 캐리 조합.",
  },

  // ── W1 천하의 패업 ──
  {
    id: "w1-wei-cav-blitz",
    season: "W1",
    seasonLabel: "W1 천하의 패업",
    title: "합비 3기병 초속 기습진",
    generals: ["하후연", "장료", "마등"],
    tags: ["기병속공", "주장저격", "추격"],
    formation: "FISH_SCALE",
    troopType: "CAVALRY",
    recommendedTactics: ["합비 돌격진", "맹호의 걸음", "일기당천"],
    summary: "장료의 주장 저격과 하후연·마등의 연타 추격이 결합된 W1 대표 고속 PVP 기병 덱.",
  },
  {
    id: "w1-caoren-caocao-sima",
    season: "W1",
    seasonLabel: "W1 천하의 패업",
    title: "위나라 태위 철벽지휘진",
    generals: ["조인", "조조", "사마의"],
    tags: ["철벽", "속성탈취", "후반폭딜"],
    formation: "SQUARE_SHIELD",
    troopType: "SHIELD",
    recommendedTactics: ["제왕 어영진", "권력의 상징", "심연의 잠룡"],
    summary: "조인의 방패와 조조의 피해 경감으로 장기전을 유도해 사마의 화력을 극대화하는 W1 패업 덱.",
  },
  {
    id: "w1-yuan-sun-luxun",
    season: "W1",
    seasonLabel: "W1 천하의 패업",
    title: "원손육 화공 연격 연합진",
    generals: ["원소", "손권", "육손"],
    tags: ["화공", "연격", "파어"],
    formation: "CRANE_WING",
    troopType: "ARCHER",
    recommendedTactics: ["사세 화공진", "강동 제형술", "적벽 동남풍"],
    summary: "원소의 연합 화살비와 손권의 연격·파어 버프로 육손의 화공 연쇄를 극대화하는 W1 조합.",
  },

  // ── W2 남군의 봉화 ──
  {
    id: "w2-wu-dudu-fire",
    season: "W2",
    seasonLabel: "W2 남군의 봉화",
    title: "남군 도독 화공 수호진",
    generals: ["육손", "손권", "주태"],
    tags: ["화공", "수호", "PVP"],
    formation: "CRANE_WING",
    troopType: "ARCHER",
    recommendedTactics: ["강동 제형술", "맹렬한 화염", "검소한 소복"],
    summary: "주태의 전열 호위와 누적 피해 회복으로 버티며 육손·손권이 화공 폭딜을 쏟아붓는 W2 1티어 덱.",
  },
  {
    id: "w2-liu-weiyan-zhangfei",
    season: "W2",
    seasonLabel: "W2 남군의 봉화",
    title: "자오곡 출혈결산 촉창진",
    generals: ["유비", "위연", "장비"],
    tags: ["출혈결산", "유지력", "파어"],
    formation: "FISH_SCALE",
    troopType: "SPEAR",
    recommendedTactics: ["자오의 묘책", "도원 인덕령", "장판 파진성"],
    summary: "위연의 출혈 스택 즉시 결산 훅과 유비의 유지력, 장비의 방어 관통을 결합한 W2 신규 메타.",
  },

  // ── W3 한실의 융성 ──
  {
    id: "w3-zhurong-menghuo-zhuge",
    season: "W3",
    seasonLabel: "W3 한실의 융성",
    title: "남만 속성탈취 책략진",
    generals: ["축융부인", "맹획", "제갈량"],
    tags: ["속성탈취", "책략", "제어"],
    formation: "BALANCED",
    troopType: "SPEAR",
    recommendedTactics: ["남방의 칼날", "와룡 기문진", "권력의 상징"],
    summary: "축융부인의 무력·피감 탈취와 제갈량의 기문 제어가 시너지를 내는 W3 한실의 융성 핵심 조합.",
  },
  {
    id: "w3-lubu-chengong-huangfu",
    season: "W3",
    seasonLabel: "W3 한실의 융성",
    title: "군웅 여포 극폭발 추격진",
    generals: ["여포", "진궁", "황보숭"],
    tags: ["연타추격", "극폭발", "PVP"],
    formation: "FISH_SCALE",
    troopType: "CAVALRY",
    recommendedTactics: ["천군돌파", "용맹한 약진", "일기당천"],
    summary: "황보숭의 전열 방호 아래 여포가 연타·피신 추격 훅으로 적 부대를 단숨에 궤멸시키는 W3 결전 덱.",
  },
];

export interface FilteredOfficialFormationDeck extends OfficialFormationDeckSpec {
  readonly ownedCount: number;
  readonly ownedFlags: readonly [boolean, boolean, boolean];
}

export function filterOfficialFormationDecks(params: {
  readonly season: "ALL" | OfficialGuideSeasonTag;
  readonly query: string;
  readonly ownedGeneralNames: ReadonlyArray<string>;
  readonly prioritizeOwned?: boolean;
}): ReadonlyArray<FilteredOfficialFormationDeck> {
  const q = params.query.trim().toLowerCase();
  const ownedSet = new Set(params.ownedGeneralNames.map((n) => n.trim()));

  const mapped: FilteredOfficialFormationDeck[] = OFFICIAL_FORMATION_DECKS.filter((deck) => {
    if (params.season !== "ALL" && deck.season !== params.season) return false;
    if (!q) return true;
    const haystack = [
      deck.title,
      deck.seasonLabel,
      ...deck.generals,
      ...deck.tags,
      ...deck.recommendedTactics,
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(q);
  }).map((deck) => {
    const f0 = ownedSet.has(deck.generals[0]);
    const f1 = ownedSet.has(deck.generals[1]);
    const f2 = ownedSet.has(deck.generals[2]);
    return {
      ...deck,
      ownedFlags: [f0, f1, f2] as const,
      ownedCount: (f0 ? 1 : 0) + (f1 ? 1 : 0) + (f2 ? 1 : 0),
    };
  });

  if (params.prioritizeOwned) {
    return [...mapped].sort((a, b) => b.ownedCount - a.ownedCount);
  }
  return mapped;
}
