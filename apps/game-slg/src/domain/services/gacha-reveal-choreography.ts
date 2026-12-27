/**
 * 뽑기(등용) 영웅패 자동 순차 공개 코레오그래피 정책
 * - 1연/5연/20연 및 쾌속 모드에 맞춰 카드가 도미노처럼 자동으로 뒤집히는 타이밍과 임팩트 등급을 산출한다.
 * - 5★ 전설 카드는 직전에 짧은 긴장(Anticipation) 템포를 두어 황금 섬광·사운드 타격감을 극대화한다.
 */

export type GachaFlipImpactLevel = "COMMON" | "EPIC" | "LEGENDARY";

export interface GachaAutoFlipStep {
  readonly index: number;
  readonly rarity: number;
  readonly delayMs: number;
  readonly impact: GachaFlipImpactLevel;
}

export function resolveFlipImpactLevel(rarity: number): GachaFlipImpactLevel {
  if (rarity >= 5) return "LEGENDARY";
  if (rarity === 4) return "EPIC";
  return "COMMON";
}

export function buildGachaAutoFlipSchedule(
  rarities: ReadonlyArray<number>,
  options?: { readonly fastMode?: boolean }
): ReadonlyArray<GachaAutoFlipStep> {
  if (rarities.length === 0) return [];
  const fastMode = Boolean(options?.fastMode);
  const isLargeBatch = rarities.length > 5;

  const initialDelayMs = fastMode ? 120 : isLargeBatch ? 220 : 300;
  let cursorMs = initialDelayMs;

  return rarities.map((rarity, index) => {
    const impact = resolveFlipImpactLevel(rarity);
    if (index > 0) {
      if (fastMode) {
        cursorMs += impact === "LEGENDARY" ? 170 : impact === "EPIC" ? 105 : 70;
      } else if (isLargeBatch) {
        cursorMs += impact === "LEGENDARY" ? 260 : impact === "EPIC" ? 120 : 75;
      } else {
        cursorMs += impact === "LEGENDARY" ? 440 : impact === "EPIC" ? 250 : 165;
      }
    }
    return {
      index,
      rarity,
      delayMs: cursorMs,
      impact,
    };
  });
}

export function resolvePullAgainLabel(rollCount: number): string {
  if (rollCount >= 20) return "20연속 재도전 🔥";
  if (rollCount === 5) return "5연속 재도전 🔥";
  return "다시 뽑기";
}

export interface GachaCardBeatTiming {
  /** 뒤집기 직전 뒷면 문양 점화/차징 시간 (3★은 0ms) */
  readonly chargeMs: number;
  /** 카드 전면 광원 플래시 유지 시간 (보라/황금 빛벽) */
  readonly flashMs: number;
  /** 다음 카드로 넘어가기 전 여유 간격 */
  readonly postOpenGapMs: number;
  /** 5★ 신규 명장 등 풀스크린 강림 컷인으로 순차 공개를 일시 정지할지 여부 */
  readonly interruptForCutin: boolean;
}

/**
 * 《삼국지: 난세격전》 스타일 테이블탑 좌→우 순차 공개 비트 타이밍 산출
 * - 3★: 즉시 경쾌하게 플립 (지연 최소화)
 * - 4★: 뒷면 문양 보라 점화 → 보라빛 광벽 플래시 → 공개
 * - 5★: 뒷면 문양 황금 점화 → 황금 화염광벽 → (신규/시뮬) 풀스크린 컷인 후 다음 카드 자동 재개
 */
export function resolveCardBeatTiming(params: {
  readonly rarity: number;
  readonly isDuplicate: boolean;
  readonly isSimulation?: boolean;
  readonly fastMode?: boolean;
  readonly batchSize?: number;
  readonly isFakeOutTarget?: boolean;
}): GachaCardBeatTiming {
  const {
    rarity,
    isDuplicate,
    isSimulation = false,
    fastMode = false,
    batchSize = 5,
    isFakeOutTarget = false,
  } = params;
  const isLargeBatch = batchSize > 5;

  if (rarity >= 5) {
    const interruptForCutin = !fastMode && (!isDuplicate || isSimulation || isFakeOutTarget);
    if (fastMode) {
      return { chargeMs: 140, flashMs: 180, postOpenGapMs: 90, interruptForCutin: false };
    }
    if (isLargeBatch) {
      return {
        chargeMs: isFakeOutTarget ? 460 : 280,
        flashMs: 260,
        postOpenGapMs: 130,
        interruptForCutin,
      };
    }
    return {
      chargeMs: isFakeOutTarget ? 620 : 420,
      flashMs: 360,
      postOpenGapMs: 180,
      interruptForCutin,
    };
  }

  if (rarity === 4) {
    if (fastMode) {
      return { chargeMs: 80, flashMs: 130, postOpenGapMs: 65, interruptForCutin: false };
    }
    if (isLargeBatch) {
      return { chargeMs: 120, flashMs: 170, postOpenGapMs: 80, interruptForCutin: false };
    }
    return { chargeMs: 210, flashMs: 230, postOpenGapMs: 120, interruptForCutin: false };
  }

  // 3★ 일반/정예 카드: 군더더기 없이 빠르게 촤르륵 공개
  if (fastMode) {
    return { chargeMs: 0, flashMs: 0, postOpenGapMs: 55, interruptForCutin: false };
  }
  if (isLargeBatch) {
    return { chargeMs: 0, flashMs: 0, postOpenGapMs: 65, interruptForCutin: false };
  }
  return { chargeMs: 0, flashMs: 0, postOpenGapMs: 135, interruptForCutin: false };
}

/**
 * 《삼국지: 난세격전》 50분대 모집 설정 (자동 분해 / 자동 돌파)
 */
export interface GachaRecruitSettings {
  readonly autoDismantle3Star: boolean;
  readonly autoDismantle4Star: boolean;
  readonly autoPromoteDuplicates: boolean;
}

export const DEFAULT_GACHA_RECRUIT_SETTINGS: GachaRecruitSettings = {
  autoDismantle3Star: false,
  autoDismantle4Star: false,
  autoPromoteDuplicates: true,
};

export interface Batch20RevealItemInput {
  readonly rarity: number;
  readonly isDuplicate: boolean;
}

export interface Batch20RevealEntry<T> {
  readonly item: T;
  readonly originalIndex: number;
  readonly autoDismantled: boolean;
  readonly autoPromoted: boolean;
  readonly tacticPointsAwarded: number;
}

export interface Batch20RevealSummary {
  readonly fiveStarCount: number;
  readonly newFiveStarCount: number;
  readonly fourStarCount: number;
  readonly threeStarCount: number;
  readonly autoDismantledCount: number;
  readonly autoPromotedCount: number;
  readonly totalTacticPoints: number;
}

export interface Batch20RevealPlan<T> {
  readonly isBatchHighlightMode: boolean;
  /** 중앙 대형 황금 점화 → 풀스크린 5★ 강림 컷인을 재생할 원본 인덱스 목록 */
  readonly highlightIndices: ReadonlyArray<number>;
  /** 5★(신규→돌파) → 4★ → 3★ 등급 내림차순으로 정렬된 '획득 성공' 그리드 항목 */
  readonly sortedEntries: ReadonlyArray<Batch20RevealEntry<T>>;
  readonly summary: Batch20RevealSummary;
}

/**
 * 《삼국지: 난세격전》 20회 모집 전용 하이라이트 + 등급순 '획득 성공' 정렬 플랜 산출
 * - 10회 이상 대량 등용 시 20장을 일일이 뒤집지 않고, 신규 5★(체험 시 5★ 최대 3명)만 중앙 황금 점화 → 강림 컷인으로 하이라이트 연타
 * - 이어서 5열×4행 '획득 성공' 결과판을 5★(신규 우선) → 4★ → 3★ 순으로 자동 정렬해 1초 만에 성과를 체감하도록 구성
 */
export function buildBatch20RevealPlan<T>(
  items: ReadonlyArray<T>,
  extractMeta: (item: T) => Batch20RevealItemInput,
  options?: {
    readonly fastMode?: boolean;
    readonly isSimulation?: boolean;
    readonly settings?: GachaRecruitSettings;
  }
): Batch20RevealPlan<T> {
  const fastMode = Boolean(options?.fastMode);
  const isSimulation = Boolean(options?.isSimulation);
  const settings = options?.settings ?? DEFAULT_GACHA_RECRUIT_SETTINGS;
  const isBatchHighlightMode = items.length >= 10;

  const metas = items.map(extractMeta);

  const highlightIndices: number[] = [];
  if (isBatchHighlightMode && !fastMode) {
    for (let i = 0; i < metas.length; i += 1) {
      const m = metas[i]!;
      if (m.rarity < 5) continue;
      if (isSimulation) {
        if (highlightIndices.length < 3) highlightIndices.push(i);
      } else if (!m.isDuplicate) {
        highlightIndices.push(i);
      }
    }
  }

  let fiveStarCount = 0;
  let newFiveStarCount = 0;
  let fourStarCount = 0;
  let threeStarCount = 0;
  let autoDismantledCount = 0;
  let autoPromotedCount = 0;
  let totalTacticPoints = 0;

  const enriched: Array<Batch20RevealEntry<T> & { readonly meta: Batch20RevealItemInput }> =
    items.map((item, originalIndex) => {
      const meta = metas[originalIndex]!;
      if (meta.rarity >= 5) {
        fiveStarCount += 1;
        if (!meta.isDuplicate) newFiveStarCount += 1;
      } else if (meta.rarity === 4) {
        fourStarCount += 1;
      } else {
        threeStarCount += 1;
      }

      const autoDismantled =
        (meta.rarity <= 3 && settings.autoDismantle3Star) ||
        (meta.rarity === 4 && settings.autoDismantle4Star);
      const autoPromoted = !autoDismantled && meta.isDuplicate && settings.autoPromoteDuplicates;

      let tacticPointsAwarded = 0;
      if (autoDismantled) {
        autoDismantledCount += 1;
        tacticPointsAwarded = meta.rarity === 4 ? 45 : 15;
      } else if (autoPromoted) {
        autoPromotedCount += 1;
        tacticPointsAwarded = meta.rarity >= 5 ? 60 : meta.rarity === 4 ? 25 : 10;
      }
      totalTacticPoints += tacticPointsAwarded;

      return {
        item,
        originalIndex,
        autoDismantled,
        autoPromoted,
        tacticPointsAwarded,
        meta,
      };
    });

  enriched.sort((a, b) => {
    if (b.meta.rarity !== a.meta.rarity) return b.meta.rarity - a.meta.rarity;
    if (a.meta.isDuplicate !== b.meta.isDuplicate) return a.meta.isDuplicate ? 1 : -1;
    return a.originalIndex - b.originalIndex;
  });

  const sortedEntries: ReadonlyArray<Batch20RevealEntry<T>> = enriched.map(
    ({ item, originalIndex, autoDismantled, autoPromoted, tacticPointsAwarded }) => ({
      item,
      originalIndex,
      autoDismantled,
      autoPromoted,
      tacticPointsAwarded,
    })
  );

  return {
    isBatchHighlightMode,
    highlightIndices,
    sortedEntries,
    summary: {
      fiveStarCount,
      newFiveStarCount,
      fourStarCount,
      threeStarCount,
      autoDismantledCount,
      autoPromotedCount,
      totalTacticPoints,
    },
  };
}
