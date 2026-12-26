/**
 * 《삼국지: 천하결전》 공식 S1 패업 한정 카드팩 6종 · 20회 5성 천장 · 무료/반값 모집 규칙 엔진
 * - 출처: 공식 카페 & 천하방주 S1 패업 한정 카드팩 가이드
 * - 100% 결정론적 순수 TypeScript (외부 API 비용 0원)
 */

export const OFFICIAL_FIVE_STAR_PITY = 20;
export const OFFICIAL_SINGLE_GOLD_COST = 390; // 5연차 1,950 / 단차 390 / 반값 195
export const OFFICIAL_HALF_PRICE_GOLD_COST = 195;
export const OFFICIAL_FIVE_PULL_GOLD_COST = 1950;

export interface HegemonyCardPackSpec {
  readonly id: string;
  readonly order: number;
  readonly name: string;
  readonly unlockStage: string;
  readonly durationHours: number;
  readonly featuredGenerals: ReadonlyArray<string>;
  readonly featuredTactics: ReadonlyArray<string>;
  readonly pityCount: number;
}

/** S1 패업 단계별 한정 카드팩 6종 */
export const S1_HEGEMONY_CARD_PACKS: ReadonlyArray<HegemonyCardPackSpec> = [
  {
    id: "PACK_1_YELLOW_TURBAN",
    order: 1,
    name: "황건의 난 · 개척 선봉",
    unlockStage: "패업 1단계 (개척 1일차)",
    durationHours: 48,
    featuredGenerals: ["유비", "장비", "손책", "화타"],
    featuredTactics: ["청낭 치료", "팔방전"],
    pityCount: OFFICIAL_FIVE_STAR_PITY,
  },
  {
    id: "PACK_2_WARLORDS",
    order: 2,
    name: "군웅할거 · 중원 쟁패",
    unlockStage: "패업 2단계 (자원주 개방 전)",
    durationHours: 48,
    featuredGenerals: ["조조", "여포", "초선", "견희"],
    featuredTactics: ["허점공략", "백전불태"],
    pityCount: OFFICIAL_FIVE_STAR_PITY,
  },
  {
    id: "PACK_3_GUANDU",
    order: 3,
    name: "관도결전 · 기책과 강병",
    unlockStage: "패업 3단계 (관문 돌파)",
    durationHours: 48,
    featuredGenerals: ["곽가", "순욱", "장합", "원소"],
    featuredTactics: ["예리한 통찰", "천하평론"],
    pityCount: OFFICIAL_FIVE_STAR_PITY,
  },
  {
    id: "PACK_4_CHIBI",
    order: 4,
    name: "적벽풍운 · 강동 화공",
    unlockStage: "패업 4단계 (자원주 격돌)",
    durationHours: 48,
    featuredGenerals: ["주유", "소교", "손권", "육손"],
    featuredTactics: ["예측의 신", "찬란한 위명"],
    pityCount: OFFICIAL_FIVE_STAR_PITY,
  },
  {
    id: "PACK_5_HANZHONG",
    order: 5,
    name: "한중쟁탈 · 촉한 오호",
    unlockStage: "패업 5단계 (사예 진입)",
    durationHours: 48,
    featuredGenerals: ["제갈량", "관우", "조운", "황월영"],
    featuredTactics: ["정의의 희생", "전력지원"],
    pityCount: OFFICIAL_FIVE_STAR_PITY,
  },
  {
    id: "PACK_6_HEGEMONY",
    order: 6,
    name: "천하패업 · 낙양 결전",
    unlockStage: "패업 6단계 (낙양 포위)",
    durationHours: 72,
    featuredGenerals: ["사마의", "조조", "유비", "손권"],
    featuredTactics: ["강철의 의지", "신속전개"],
    pityCount: OFFICIAL_FIVE_STAR_PITY,
  },
];

export interface PityRollOutcome {
  readonly pulledName: string;
  readonly rarity: 3 | 4 | 5;
  readonly isTactic: boolean;
  readonly wasPityTriggered: boolean;
  readonly nextPityCounter: number;
}

function hashSeed(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * 공식 20회 5성 천장 적용 모집 시뮬레이터 (결정론적)
 * - 5성 기본 확률 8% (천하결전 고확률 구조), 20회 도달 시 100% 5성 확정
 * - 공식 카페 #5651 W2 시즌 감부 규칙: 장수 1명 + 전법 1개 제외(밴) 선택 지원
 */
export function rollOfficialHegemonyPack(params: {
  readonly packId: string;
  readonly currentPityCounter: number;
  readonly rollCount: 1 | 5;
  readonly seed: string;
  readonly excludedGeneral?: string | null;
  readonly excludedTactic?: string | null;
}): ReadonlyArray<PityRollOutcome> {
  const pack = S1_HEGEMONY_CARD_PACKS.find((p) => p.id === params.packId) ?? S1_HEGEMONY_CARD_PACKS[0]!;
  const eligibleGenerals = params.excludedGeneral
    ? pack.featuredGenerals.filter((g) => g !== params.excludedGeneral)
    : pack.featuredGenerals;
  const generalPool = eligibleGenerals.length > 0 ? eligibleGenerals : pack.featuredGenerals;

  const eligibleTactics = params.excludedTactic
    ? pack.featuredTactics.filter((t) => t !== params.excludedTactic)
    : pack.featuredTactics;
  const tacticPool = eligibleTactics.length > 0 ? eligibleTactics : pack.featuredTactics;

  let pity = Math.max(0, params.currentPityCounter);
  const results: PityRollOutcome[] = [];
  const fourStarPool = ["관평", "주창", "이전", "악진", "한당", "장임"];
  const threeStarPool = ["유봉", "반장", "조홍", "미방"];

  for (let i = 0; i < params.rollCount; i += 1) {
    pity += 1;
    const h = hashSeed(`${pack.id}:${params.seed}:${i}:${pity}`);
    const rollPct = h % 100;
    const hitPity = pity >= pack.pityCount;
    const hitFiveStar = hitPity || rollPct < 8;

    if (hitFiveStar) {
      const isTactic = (h >> 3) % 3 === 0;
      const pulledName = isTactic
        ? tacticPool[(h >> 5) % tacticPool.length]!
        : generalPool[(h >> 5) % generalPool.length]!;
      pity = 0;
      results.push({
        pulledName,
        rarity: 5,
        isTactic,
        wasPityTriggered: hitPity,
        nextPityCounter: pity,
      });
    } else if (rollPct < 42) {
      results.push({
        pulledName: fourStarPool[h % fourStarPool.length]!,
        rarity: 4,
        isTactic: false,
        wasPityTriggered: false,
        nextPityCounter: pity,
      });
    } else {
      results.push({
        pulledName: threeStarPool[h % threeStarPool.length]!,
        rarity: 3,
        isTactic: false,
        wasPityTriggered: false,
        nextPityCounter: pity,
      });
    }
  }
  return results;
}
