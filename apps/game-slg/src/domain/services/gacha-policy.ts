import type { GeneralEntity } from "../entities/game-models";

/**
 * 게임산업법 확률형 아이템 정보공개 준수 투명 확률표 + 정통 삼국지 SLG ‘패업(覇業) 연동 8대 뽑기팩’
 * - 상시 등용팩 3종 (시즌 시작부터 상시 오픈)
 * - 패업 해금팩 5종 (천하대세 제1장~제5장 달성 시 순차 해금, 5★ 확률 우대 & 단축 천장)
 */
export const GACHA_BANNER_IDS = [
  "STANDARD",
  "WARRIOR_PICKUP",
  "STRATEGIST_PICKUP",
  "HEGEMONY_CH1_TURBAN",
  "HEGEMONY_CH2_ALLIANCE",
  "HEGEMONY_CH3_GUANDU",
  "HEGEMONY_CH4_REDCLIFF",
  "HEGEMONY_CH5_LUOYANG",
] as const;

export type GachaBannerId = (typeof GACHA_BANNER_IDS)[number];

export interface GachaBannerConfig {
  readonly id: GachaBannerId;
  readonly kind: "PERMANENT" | "HEGEMONY";
  readonly title: string;
  readonly subtitle: string;
  readonly badge: string;
  readonly featuredCodes: ReadonlyArray<string>;
  readonly accentClass: string;
  /** null이면 시즌 시작부터 상시 오픈, 문자열이면 해당 천하대세(패업) 챕터 완료 시 해금 */
  readonly requiredChronicleId: string | null;
  readonly unlockConditionLabel: string;
  /** 패업 해금팩 전용 5★ 확률 우대 (미지정 시 기본 8%) */
  readonly rarity5RateOverride?: number;
  /** 패업 해금팩 전용 단축 천장 (미지정 시 기본 30회) */
  readonly pityLimitOverride?: number;
}

export const GACHA_BANNERS: ReadonlyArray<GachaBannerConfig> = [
  // === 1. 상시 등용팩 (3종) ===
  {
    id: "WARRIOR_PICKUP",
    kind: "PERMANENT",
    title: "패왕강림 · 무쌍 명장",
    subtitle: "여포 · 관우 · 장비 · 조운 · 장료 5★ 등장 확률 UP!",
    badge: "PICK UP",
    featuredCodes: ["LU_BU", "GUAN_YU", "ZHANG_FEI", "ZHAO_YUN", "ZHANG_LIAO"],
    accentClass: "from-red-950/80 via-amber-950/60 to-ink-950",
    requiredChronicleId: null,
    unlockConditionLabel: "상시 오픈",
  },
  {
    id: "STRATEGIST_PICKUP",
    kind: "PERMANENT",
    title: "와룡봉추 · 신산 책사",
    subtitle: "제갈량 · 사마의 · 주유 · 조조 · 곽가 5★ 등장 확률 UP!",
    badge: "책사 특선",
    featuredCodes: ["ZHUGE_LIANG", "SIMA_YI", "ZHOU_YU", "CAO_CAO", "GUO_JIA"],
    accentClass: "from-indigo-950/80 via-sky-950/60 to-ink-950",
    requiredChronicleId: null,
    unlockConditionLabel: "상시 오픈",
  },
  {
    id: "STANDARD",
    kind: "PERMANENT",
    title: "천하명장 · 상시 등용",
    subtitle: "위·촉·오·군웅 삼국지 24명 전체 명장 균등 등용",
    badge: "상시",
    featuredCodes: ["CAO_CAO", "LIU_BEI", "SUN_QUAN", "GUAN_YU", "ZHAO_YUN", "LU_BU"],
    accentClass: "from-stone-900/90 via-amber-950/40 to-ink-950",
    requiredChronicleId: null,
    unlockConditionLabel: "상시 오픈",
  },

  // === 2. 패업(천하대세) 단계별 해금팩 (5종) ===
  {
    id: "HEGEMONY_CH1_TURBAN",
    kind: "HEGEMONY",
    title: "패업 I · 도원결의 영걸팩",
    subtitle: "유비 · 관우 · 장비 · 조운 · 화타 집중 등용 (5★ 10% 우대)",
    badge: "제1장 패업",
    featuredCodes: ["LIU_BEI", "GUAN_YU", "ZHANG_FEI", "ZHAO_YUN", "HUA_TUO"],
    accentClass: "from-emerald-950/85 via-teal-950/60 to-ink-950",
    requiredChronicleId: "CH1_YELLOW_TURBAN",
    unlockConditionLabel: "제1장 [황건의 난] 패업 달성 시 해금",
    rarity5RateOverride: 0.1,
    pityLimitOverride: 25,
  },
  {
    id: "HEGEMONY_CH2_ALLIANCE",
    kind: "HEGEMONY",
    title: "패업 II · 군웅할거 무쌍팩",
    subtitle: "여포 · 초선 · 조조 · 원소 · 공손찬 집중 등용 (5★ 10% 우대)",
    badge: "제2장 패업",
    featuredCodes: ["LU_BU", "DIAO_CHAN", "CAO_CAO", "YUAN_SHAO", "GONGSUN_ZAN"],
    accentClass: "from-purple-950/85 via-rose-950/60 to-ink-950",
    requiredChronicleId: "CH2_ANTI_DONGZHUO",
    unlockConditionLabel: "제2장 [반동탁 연합] 패업 달성 시 해금",
    rarity5RateOverride: 0.1,
    pityLimitOverride: 25,
  },
  {
    id: "HEGEMONY_CH3_GUANDU",
    kind: "HEGEMONY",
    title: "패업 III · 관도 위무 정예팩",
    subtitle: "조조 · 곽가 · 하후돈 · 장료 · 허저 위나라 정예 (5★ 10% 우대)",
    badge: "제3장 패업",
    featuredCodes: ["CAO_CAO", "GUO_JIA", "XIAHOU_DUN", "ZHANG_LIAO", "XU_CHU"],
    accentClass: "from-blue-950/85 via-slate-900/70 to-ink-950",
    requiredChronicleId: "CH3_GUANDU",
    unlockConditionLabel: "제3장 [관도대전] 패업 달성 시 해금",
    rarity5RateOverride: 0.1,
    pityLimitOverride: 25,
  },
  {
    id: "HEGEMONY_CH4_REDCLIFF",
    kind: "HEGEMONY",
    title: "패업 IV · 적벽 강동 화공팩",
    subtitle: "손권 · 주유 · 육손 · 손상향 · 감녕 오나라 최정예 (5★ 10% 우대)",
    badge: "제4장 패업",
    featuredCodes: ["SUN_QUAN", "ZHOU_YU", "LU_XUN", "SUN_SHANGXIANG", "GAN_NING"],
    accentClass: "from-red-950/90 via-orange-950/65 to-ink-950",
    requiredChronicleId: "CH4_RED_CLIFF",
    unlockConditionLabel: "제4장 [적벽대전] 패업 달성 시 해금",
    rarity5RateOverride: 0.1,
    pityLimitOverride: 25,
  },
  {
    id: "HEGEMONY_CH5_LUOYANG",
    kind: "HEGEMONY",
    title: "패업 V · 천하패업 황성 종결팩",
    subtitle: "제갈량 · 사마의 · 조조 · 유비 · 손권 · 여포 (5★ 12% · 20회 천장!)",
    badge: "최종 패업",
    featuredCodes: ["ZHUGE_LIANG", "SIMA_YI", "CAO_CAO", "LIU_BEI", "SUN_QUAN", "LU_BU"],
    accentClass: "from-amber-900/90 via-yellow-950/70 to-ink-950",
    requiredChronicleId: "CH5_LUOYANG",
    unlockConditionLabel: "제5장 [낙양 쟁패] 천하 황성 점령 시 해금",
    rarity5RateOverride: 0.12,
    pityLimitOverride: 20,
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
  GUO_JIA: "십승십패, 이미 승부의 끝은 내 머릿속에 그려졌소.",
  SUN_SHANGXIANG: "강동의 활시위가 향하는 곳에 적의 퇴로는 없다!",
  ZHANG_LIAO: "합비의 돌풍처럼 적진을 단숨에 돌파하겠다!",
  XIAHOU_DUN: "물러섬은 없다. 전군이여 나를 따르라!",
  SIMA_YI: "끝까지 기다리는 자가 최후의 천하를 얻는 법이지.",
  SUN_QUAN: "강동의 깃발 아래 삼국의 균형을 깨뜨리리라.",
  ZHOU_YU: "적벽의 불꽃으로 천하의 판도를 새로 쓰겠소!",
  GAN_NING: "방울 소리가 들리면 이미 승부는 끝난 것이다!",
  LU_XUN: "불길은 작은 불씨에서 시작되어 대군을 삼키는 법.",
  HUA_TUO: "전장의 상처를 치유해 대군의 명맥을 지키겠소.",
  DIAO_CHAN: "달빛 아래 한 번의 미소로 난세의 판을 바꾸겠어요.",
};

export type GachaRollCount = 1 | 5 | 20;

export const GACHA_PITY_LIMIT = 30;
export const GACHA_SINGLE_GOLD_COST = 200;
export const GACHA_MULTI5_GOLD_COST = 950;
export const GACHA_MULTI20_GOLD_COST = 3600;
/** 시즌 1 공정 상한(2★) — 초과 중복 무장은 P2W 승품 대신 전법점·치장 오라로 전환 */
export const FAIR_CAP_MAX_STARS = 2;

export interface DuplicateOverflowReward {
  readonly convertedToOverflow: boolean;
  readonly tacticPoints: number;
  readonly cosmeticAuraGauge: number;
  readonly label: string;
}

/** 2★ 공정 상한 도달 후 중복 획득 시 P2W 스펙 인플레 없이 전법점·치장 게이지로 전환 */
export function calculateDuplicateOverflowReward(
  currentStars: number,
  rarity: number
): DuplicateOverflowReward {
  if (currentStars < FAIR_CAP_MAX_STARS) {
    return {
      convertedToOverflow: false,
      tacticPoints: 0,
      cosmeticAuraGauge: 0,
      label: `돌파 강화 (+1★ → ${Math.min(FAIR_CAP_MAX_STARS, currentStars + 1)}★)`,
    };
  }
  const isFiveStar = rarity >= 5;
  const tacticPoints = isFiveStar ? 240 : rarity === 4 ? 90 : 30;
  const cosmeticAuraGauge = isFiveStar ? 25 : rarity === 4 ? 8 : 2;
  return {
    convertedToOverflow: true,
    tacticPoints,
    cosmeticAuraGauge,
    label: `공정 상한(${FAIR_CAP_MAX_STARS}★) 초과 전환 · 전법점 +${tacticPoints} · 치장 오라 +${cosmeticAuraGauge}%`,
  };
}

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

export function getGachaBannerById(bannerId: GachaBannerId): GachaBannerConfig {
  return GACHA_BANNERS.find((b) => b.id === bannerId) ?? GACHA_BANNERS[2]!;
}

/** 서버 패업(천하대세) 완료 목록 기준으로 특정 뽑기팩이 해금되었는지 판정 */
export function isGachaBannerUnlocked(
  bannerId: GachaBannerId,
  completedChronicleIds: ReadonlySet<string> | ReadonlyArray<string>
): boolean {
  const banner = getGachaBannerById(bannerId);
  if (!banner.requiredChronicleId) return true;
  if (Array.isArray(completedChronicleIds)) {
    return completedChronicleIds.includes(banner.requiredChronicleId);
  }
  return (completedChronicleIds as ReadonlySet<string>).has(banner.requiredChronicleId);
}

/** 배너별 실효 5★ 확률 · 천장 횟수 반환 */
export function getBannerEffectiveRules(bannerId: GachaBannerId): {
  readonly rarity5Rate: number;
  readonly rarity4Rate: number;
  readonly rarity3Rate: number;
  readonly pityLimit: number;
} {
  const banner = getGachaBannerById(bannerId);
  const rarity5Rate = banner.rarity5RateOverride ?? GACHA_RATES.rarity5;
  const rarity4Rate = GACHA_RATES.rarity4;
  const rarity3Rate = Math.max(0, Number((1 - rarity5Rate - rarity4Rate).toFixed(4)));
  return {
    rarity5Rate,
    rarity4Rate,
    rarity3Rate,
    pityLimit: banner.pityLimitOverride ?? GACHA_PITY_LIMIT,
  };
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

/** 소프트 가챠 추첨 순수 도메인 서비스 (배너 픽업 가중치 + 패업 팩 우대 확률/단축 천장 보장) */
export function rollGachaGenerals(params: {
  readonly pool: ReadonlyArray<GeneralEntity>;
  readonly rolls: GachaRollCount;
  readonly currentPityCount: number;
  readonly seed: number;
  readonly bannerId?: GachaBannerId;
}): GachaRollOutcome {
  const { pool, rolls, seed, bannerId = "STANDARD" } = params;
  if (pool.length === 0) {
    throw new Error("등용 가능한 장수 풀이 비어 있습니다.");
  }

  const banner = getGachaBannerById(bannerId);
  const rules = getBannerEffectiveRules(bannerId);
  const featuredSet = new Set(banner.featuredCodes);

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

    if (pity >= rules.pityLimit && pool5.length > 0) {
      bucket =
        bannerId !== "STANDARD" && featuredPool5.length > 0 && rng() < 0.78
          ? featuredPool5
          : pool5;
      pity = 0;
      triggeredPity = true;
    } else {
      const roll = rng();
      if (roll < rules.rarity5Rate && pool5.length > 0) {
        bucket =
          bannerId !== "STANDARD" && featuredPool5.length > 0 && rng() < 0.7
            ? featuredPool5
            : pool5;
        pity = 0;
      } else if (roll < rules.rarity5Rate + rules.rarity4Rate && pool4.length > 0) {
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

  const goldCost =
    rolls === 20
      ? GACHA_MULTI20_GOLD_COST
      : rolls === 5
        ? GACHA_MULTI5_GOLD_COST
        : GACHA_SINGLE_GOLD_COST;

  return {
    pickedGenerals,
    nextPityCount: pity,
    triggeredPity,
    goldCost,
  };
}
