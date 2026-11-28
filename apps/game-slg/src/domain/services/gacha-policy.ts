import type { GeneralEntity } from "../entities/game-models";

/**
 * 게임산업법 확률형 아이템 정보공개 준수 투명 확률표 + 3대 픽업 배너 (30회 5★ 천장)
 */
export type GachaBannerId = "STANDARD" | "WARRIOR_PICKUP" | "STRATEGIST_PICKUP";

export interface GachaBannerConfig {
  readonly id: GachaBannerId;
  readonly title: string;
  readonly subtitle: string;
  readonly badge: string;
  readonly featuredCodes: ReadonlyArray<string>;
  readonly accentClass: string;
}

export const GACHA_BANNERS: ReadonlyArray<GachaBannerConfig> = [
  {
    id: "WARRIOR_PICKUP",
    title: "패왕강림 · 무쌍 명장",
    subtitle: "여포 · 관우 · 장비 · 조운 · 장료 5★ 등장 확률 UP!",
    badge: "PICK UP",
    featuredCodes: ["LU_BU", "GUAN_YU", "ZHANG_FEI", "ZHAO_YUN", "ZHANG_LIAO"],
    accentClass: "from-red-950/80 via-amber-950/60 to-ink-950",
  },
  {
    id: "STRATEGIST_PICKUP",
    title: "와룡봉추 · 신산 책사",
    subtitle: "제갈량 · 사마의 · 주유 · 조조 · 화타 5★ 등장 확률 UP!",
    badge: "책사 특선",
    featuredCodes: ["ZHUGE_LIANG", "SIMA_YI", "ZHOU_YU", "CAO_CAO", "HUA_TUO"],
    accentClass: "from-indigo-950/80 via-sky-950/60 to-ink-950",
  },
  {
    id: "STANDARD",
    title: "천하명장 · 상시 등용",
    subtitle: "위·촉·오·군웅 삼국지 24명 전체 명장 균등 등용",
    badge: "상시",
    featuredCodes: ["CAO_CAO", "LIU_BEI", "SUN_QUAN", "GUAN_YU", "ZHOU_YU", "LU_BU"],
    accentClass: "from-stone-900/90 via-amber-950/40 to-ink-950",
  },
];

/** 5★ 명장 강림 시 풀스크린 컷인 출사 대사 */
export const GENERAL_SUMMON_QUOTES: Record<string, string> = {
  LU_BU: "천하에 내 방천화극을 막아설 자 누구냐!",
  GUAN_YU: "청룡언월도로 의를 세우고 중원을 평정하리라.",
  ZHANG_FEI: "장판교의 호령을 기억하는가! 다들 물러서라!",
  ZHAO_YUN: "일신시담! 주군을 위해서라면 만 군도 두렵지 않소.",
  ZHUGE_LIANG: "천시의 흐름이 이미 이 손바닥 안에 들어와 있소.",
  LIU_BEI: "인덕으로 백성을 품고 한실의 대업을 일으키겠소.",
  CAO_CAO: "난세의 영웅은 오직 나 조맹덕뿐! 천하를 취하리라.",
  ZHANG_LIAO: "합비의 돌풍처럼 적진을 단숨에 돌파하겠다!",
  XIAHOU_DUN: "물러섬은 없다. 전군이여 나를 따르라!",
  SIMA_YI: "끝까지 기다리는 자가 최후의 천하를 얻는 법이지.",
  SUN_QUAN: "강동의 깃발 아래 삼국의 균형을 깨뜨리리라.",
  ZHOU_YU: "적벽의 불꽃으로 천하의 판도를 새로 쓰겠소!",
  GAN_NING: "방울 소리가 들리면 이미 승부는 끝난 것이다!",
  LU_XUN: "불길은 작은 불씨에서 시작되어 대군을 삼키는 법.",
  HUA_TUO: "전장의 상처를 치유해 대군의 명맥을 지키겠소.",
};

export const GACHA_PITY_LIMIT = 30;
export const GACHA_SINGLE_GOLD_COST = 200;
export const GACHA_MULTI5_GOLD_COST = 950;

export const GACHA_RATES = {
  rarity5: 0.08,
  rarity4: 0.42,
  rarity3: 0.5,
} as const;

export interface GachaRollOutcome {
  readonly pickedGenerals: GeneralEntity[];
  readonly nextPityCount: number;
  readonly triggeredPity: boolean;
  readonly goldCost: number;
}

function createSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s += 0x6d2b79f5;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 소프트 가챠 추첨 순수 도메인 서비스 (배너 픽업 가중치 + 30회 천장 보장) */
export function rollGachaGenerals(params: {
  readonly pool: ReadonlyArray<GeneralEntity>;
  readonly rolls: 1 | 5;
  readonly currentPityCount: number;
  readonly seed: number;
  readonly bannerId?: GachaBannerId;
}): GachaRollOutcome {
  const { pool, rolls, seed, bannerId = "STANDARD" } = params;
  if (pool.length === 0) {
    throw new Error("등용 가능한 장수 풀이 비어 있습니다.");
  }

  const banner = GACHA_BANNERS.find((b) => b.id === bannerId) ?? GACHA_BANNERS[2];
  const featuredSet = new Set(banner?.featuredCodes ?? []);

  const rng = createSeededRng(seed);
  const pool5 = pool.filter((g) => g.rarity >= 5);
  const featuredPool5 = pool5.filter((g) => featuredSet.has(g.code));
  const pool4 = pool.filter((g) => g.rarity === 4);
  const pool3 = pool.filter((g) => g.rarity <= 3);

  let pity = Math.max(0, params.currentPityCount);
  let triggeredPity = false;
  const pickedGenerals: GeneralEntity[] = [];

  for (let i = 0; i < rolls; i++) {
    pity += 1;
    let bucket: ReadonlyArray<GeneralEntity>;

    if (pity >= GACHA_PITY_LIMIT && pool5.length > 0) {
      bucket =
        bannerId !== "STANDARD" && featuredPool5.length > 0 && rng() < 0.75
          ? featuredPool5
          : pool5;
      pity = 0;
      triggeredPity = true;
    } else {
      const roll = rng();
      if (roll < GACHA_RATES.rarity5 && pool5.length > 0) {
        bucket =
          bannerId !== "STANDARD" && featuredPool5.length > 0 && rng() < 0.65
            ? featuredPool5
            : pool5;
        pity = 0;
      } else if (roll < GACHA_RATES.rarity5 + GACHA_RATES.rarity4 && pool4.length > 0) {
        bucket = pool4;
      } else if (pool3.length > 0) {
        bucket = pool3;
      } else if (pool4.length > 0) {
        bucket = pool4;
      } else {
        bucket = pool;
      }
    }

    const idx = Math.floor(rng() * bucket.length);
    const chosen = bucket[idx] ?? pool[0];
    if (chosen) pickedGenerals.push(chosen);
  }

  return {
    pickedGenerals,
    nextPityCount: pity,
    triggeredPity,
    goldCost: rolls === 5 ? GACHA_MULTI5_GOLD_COST : GACHA_SINGLE_GOLD_COST,
  };
}
