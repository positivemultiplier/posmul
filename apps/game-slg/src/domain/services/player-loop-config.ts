import type { BattleOutcome, HexTileEntity } from "../entities/game-models";
import type { TroopType } from "../value-objects/troop-type";

/**
 * PosMul Game-SLG 본 엔진·DB·UI 단일 기준 수치 상수 (Single Source of Truth)
 * - territory-policy.ts, battle-simulator.service.ts, guest-preview-snapshot.ts,
 *   ai-ambient-battlefield.service.ts, FirstSessionLoopOverlay.tsx, TileInspectorSheet.tsx,
 *   DB 마이그레이션(20261215170000_unify_player_loop_numbers_non_destructive.sql)이
 *   모두 본 상수를 기준으로 동기화됩니다.
 */
export const PLAYER_LOOP_NUMBERS = {
  // 1. 행군 속도 (초/타일 — 병종 속도 배율 별도 적용)
  MARCH_SEC_PER_TILE_NORMAL: 8,
  MARCH_SEC_PER_TILE_ROAD: 5,
  MARCH_SEC_PER_TILE_DEFEAT_RETURN: 6,

  // 2. 체력 (최대 100 통일 · 전방 막사 회복 분당 30 통일 · 원거리 출진 상한 35로 100/100 불가 현상 원천 차단)
  MAX_STAMINA: 100,
  STAMINA_COST_PER_TILE: 2,
  STAMINA_COST_PER_BATTLE: 15,
  MAX_MARCH_STAMINA_COST: 35,
  MAX_MOVE_STAMINA_COST: 20,
  BARRACKS_STAMINA_RECOVERY_PER_MIN: 30,
  MAX_PREP_WAIT_SECONDS: 90,

  // 3. 손실 상/하한 & 초반 15분 보호
  WIN_LOSS_MIN_PCT: 0.05,
  WIN_LOSS_MAX_PCT: 0.2,
  LOSE_LOSS_MIN_PCT: 0.25,
  LOSE_LOSS_MAX_PCT: 0.4,
  EARLY_SESSION_PROTECTION_MINUTES: 15,
  EARLY_SESSION_MIN_SURVIVAL_PCT: 0.6,
  EARLY_SESSION_ALLOW_BARRACKS_DESTROY: false,
  /** 초반 15분 이후 구간 전멸 허용 여부 (별도 상수로 분리 — 정책 전환 시 이 값만 변경) */
  ALLOW_WIPEOUT_AFTER_EARLY_SESSION: false,

  // 4. 전력 스케일 (9,000 → 1,000 스케일 환산 기준, 비율 유지)
  LEGACY_POWER_SCALE: 9000,
  POWER_SCALE_BASE: 1000,
  MAIN_SQUAD_POWER: 1000,
  FIRST_DEFENSE_POWER: 600,
  PATROL_POWER_MIN: 700,
  PATROL_POWER_MAX: 900,
  RIVAL_POWER_MIN: 1100,
  RIVAL_POWER_MAX: 1300,

  // 5. 첫 목표 거리 · 전투 시간 · 무결정 대기 상한
  FIRST_TARGET_IDEAL_DISTANCE: 6,
  FIRST_TARGET_MIN_DISTANCE: 5,
  FIRST_TARGET_MAX_DISTANCE: 7,
  BATTLE_DURATION_MIN_SEC: 20,
  BATTLE_DURATION_MAX_SEC: 30,
  BATTLE_DURATION_DEFAULT_SEC: 24,
  /** 90초 이상 무결정 대기 구간 금지 상한 */
  MAX_UNDECIDED_MARCH_WAIT_SEC: 90,
} as const;

export interface StarterGeneralChoice {
  readonly code: "ZHAO_YUN" | "GUAN_YU" | "HUANG_ZHONG";
  readonly name: string;
  readonly title: string;
  readonly troopType: TroopType;
  readonly troopLabel: string;
  readonly startingPower: number;
  readonly startingStamina: number;
  readonly roleSummary: string;
  readonly skillName: string;
  readonly portraitUrl: string;
}

/** 첫 진입 무장 3택 1 지급 카탈로그 (가챠는 첫 세션에서 제외) */
export const STARTER_GENERAL_CHOICES: ReadonlyArray<StarterGeneralChoice> = [
  {
    code: "ZHAO_YUN",
    name: "조운",
    title: "상산의 백마 기장",
    troopType: "CAVALRY",
    troopLabel: "기병",
    startingPower: PLAYER_LOOP_NUMBERS.MAIN_SQUAD_POWER,
    startingStamina: PLAYER_LOOP_NUMBERS.MAX_STAMINA,
    roleSummary: "균형형 돌격 · 기동 행군과 안정적 연전 돌파",
    skillName: "일신시담",
    portraitUrl: "/assets/generals-v2/ZHAO_YUN.jpg",
  },
  {
    code: "GUAN_YU",
    name: "관우",
    title: "오호대장군 무성",
    troopType: "SPEAR",
    troopLabel: "창병",
    startingPower: PLAYER_LOOP_NUMBERS.MAIN_SQUAD_POWER,
    startingStamina: PLAYER_LOOP_NUMBERS.MAX_STAMINA,
    roleSummary: "강타형 선봉 · 적 기병 카운터 및 높은 일격 피해",
    skillName: "청룡의 위엄",
    portraitUrl: "/assets/generals-v2/GUAN_YU.jpg",
  },
  {
    code: "HUANG_ZHONG",
    name: "황충",
    title: "백발백중 노익장",
    troopType: "ARCHER",
    troopLabel: "궁병",
    startingPower: PLAYER_LOOP_NUMBERS.MAIN_SQUAD_POWER,
    startingStamina: PLAYER_LOOP_NUMBERS.MAX_STAMINA,
    roleSummary: "지원형 사격 · 원거리 선제 화력으로 병력 손실 최소화",
    skillName: "백보천양",
    portraitUrl: "/assets/generals-v2/HUANG_ZHONG.jpg",
  },
];

/** 9,000 스케일 레거시 병력/전력을 1,000 스케일로 비율 유지 환산 */
export function scaleLegacyPowerTo1000(legacyPower: number): number {
  if (legacyPower <= 0) return 0;
  return Math.max(
    1,
    Math.round((legacyPower * PLAYER_LOOP_NUMBERS.POWER_SCALE_BASE) / PLAYER_LOOP_NUMBERS.LEGACY_POWER_SCALE)
  );
}

/**
 * 《삼국지: 천하결전》 병력 상한 곡선(1무장 10,000 / 3무장 30,000)에 맞춘 토지 레벨별 기본 수비군 병력
 * - Lv.1~5: 1부대 (300 ~ 4,500)
 * - Lv.6~10: 2부대 연속전투 (부대당 6,500 ~ 21,000)
 */
export const DEFAULT_TILE_DEFENDER_POWER_BY_LEVEL: Readonly<Record<number, number>> = {
  1: 300,
  2: 600,
  3: 1200,
  4: 2400,
  5: 4500,
  6: 6500,
  7: 9000,
  8: 12000,
  9: 16000,
  10: 21000,
};

/**
 * 토지 수비군 부대 수 (Lv.1~5: 1부대, Lv.6~10: 2부대 연속전투)
 */
export function resolveTileGarrisonWaveCount(
  tile: Pick<HexTileEntity, "resourceLevel" | "cityId">,
  city?: { readonly garrisonPower: number } | null
): 1 | 2 {
  if (city || tile.cityId) return 1;
  const lv = Math.max(1, Math.min(10, Math.round(tile.resourceLevel || 1)));
  return lv >= 6 ? 2 : 1;
}

/**
 * A-1 단일 출처: 출진 전 타일 수비 표시 · 승세/예상 손실 계산 · 실제 전투 적 병력이
 * 모두 동일한 하나의 수비 병력 수치를 사용하도록 통합합니다.
 */
export function resolveEffectiveDefenderPower(
  tile: Pick<HexTileEntity, "resourceLevel" | "garrisonPower" | "cityId">,
  city?: { readonly garrisonPower: number } | null
): number {
  if (city) {
    const rawCity = Math.max(0, Math.round(city.garrisonPower));
    if (rawCity <= 0) return 300;
    return Math.max(300, rawCity);
  }
  const rawTile = Math.max(0, Math.round(tile.garrisonPower ?? 0));
  if (rawTile > 0) {
    return Math.max(200, rawTile);
  }
  const lv = Math.max(1, Math.min(10, Math.round(tile.resourceLevel || 1)));
  return DEFAULT_TILE_DEFENDER_POWER_BY_LEVEL[lv] ?? 1200;
}

/**
 * 행군 소요 시간(초) 단일 공식 (A-1 · A-2)
 * - 일반 8초/타일 · 도로 위 5초/타일 · 패배 귀환 6초/타일
 * - 1x 기준 거리 5칸: 일반 40초 · 도로 25초 · 패배 귀환 30초
 * - 배속(speedMultiplier)이 걸리면 생산·행군·타이머가 동일 배속 적용
 */
export function calculateLoopMarchDurationSeconds(params: {
  readonly distanceTiles: number;
  readonly onRoad?: boolean;
  readonly isDefeatReturn?: boolean;
  readonly troopSpeedFactor?: number;
  readonly speedMultiplier?: number;
}): number {
  const dist = Math.max(1, Math.round(params.distanceTiles));
  const secPerTile = params.isDefeatReturn
    ? PLAYER_LOOP_NUMBERS.MARCH_SEC_PER_TILE_DEFEAT_RETURN
    : params.onRoad
      ? PLAYER_LOOP_NUMBERS.MARCH_SEC_PER_TILE_ROAD
      : PLAYER_LOOP_NUMBERS.MARCH_SEC_PER_TILE_NORMAL;
  const troopSpeed = Math.max(0.5, params.troopSpeedFactor ?? 1.0);
  const seasonMult = Math.max(0.5, params.speedMultiplier ?? 1.0);
  const rawSec = Math.round((dist * secPerTile) / (troopSpeed * seasonMult));
  const floorSec = seasonMult > 1 ? 3 : 1;
  return Math.max(floorSec, rawSec);
}

/**
 * A-1 · A-2 · 19차 #2 단일 출처 행군 시간(초):
 * - 일반 8초/타일, 도로 5초/타일, 패배 귀환 6초/타일
 * - 3초 하한으로 뭉개지 않고 실제 계산값(소수점 1자리, 예: 40초 ÷ 30x = 1.3초)을 표시·적용한다.
 */
export function calculateUnifiedMarchDurationSeconds(params: {
  readonly distanceTiles: number;
  readonly onRoad?: boolean;
  readonly isDefeatReturn?: boolean;
  readonly speedMultiplier?: number;
  readonly hasRapidMarchStratagem?: boolean;
}): number {
  const dist = Math.max(1, Math.round(params.distanceTiles));
  const secPerTile = params.isDefeatReturn
    ? PLAYER_LOOP_NUMBERS.MARCH_SEC_PER_TILE_DEFEAT_RETURN
    : params.onRoad
      ? PLAYER_LOOP_NUMBERS.MARCH_SEC_PER_TILE_ROAD
      : PLAYER_LOOP_NUMBERS.MARCH_SEC_PER_TILE_NORMAL;
  const speedMult = Math.max(1, params.speedMultiplier ?? 1);
  let rawSec = (dist * secPerTile) / speedMult;
  if (params.hasRapidMarchStratagem && !params.isDefeatReturn) {
    rawSec *= 0.85;
  }
  const rounded1 = Math.round(rawSec * 10) / 10;
  return Math.max(0.5, rounded1);
}

/** 행군 시간 표시 포맷터 (정수면 "40초", 소수면 "1.3초") */
export function formatMarchSecondsLabel(sec: number): string {
  const rounded = Math.round(sec * 10) / 10;
  return Number.isInteger(rounded) ? `${rounded}초` : `${rounded.toFixed(1)}초`;
}

/** 행군 + 전투 체력 소모 산출 (100 기준: 타일당 2 + 전투당 15 · 원거리 상한 35 / 비전투 이동 상한 20) */
export function calculateLoopStaminaCost(params: {
  readonly distanceTiles: number;
  readonly includeBattle?: boolean;
}): number {
  const dist = Math.max(0, Math.round(params.distanceTiles));
  const isBattle = params.includeBattle !== false;
  const battleCost = isBattle ? PLAYER_LOOP_NUMBERS.STAMINA_COST_PER_BATTLE : 0;
  const cap = isBattle
    ? PLAYER_LOOP_NUMBERS.MAX_MARCH_STAMINA_COST
    : PLAYER_LOOP_NUMBERS.MAX_MOVE_STAMINA_COST;
  return Math.min(cap, dist * PLAYER_LOOP_NUMBERS.STAMINA_COST_PER_TILE + battleCost);
}

/** 막사 체력 회복 시간(초) 산출 (전방 막사 분당 30 회복 = 1체력당 2초, 상한 90초) */
export function calculateBarracksRecoverySeconds(params: {
  readonly currentStamina: number;
  readonly targetStamina?: number;
}): number {
  const target = Math.min(PLAYER_LOOP_NUMBERS.MAX_STAMINA, params.targetStamina ?? PLAYER_LOOP_NUMBERS.MAX_STAMINA);
  const deficit = Math.max(0, target - Math.max(0, params.currentStamina));
  if (deficit === 0) return 0;
  const rawSec = Math.ceil((deficit / PLAYER_LOOP_NUMBERS.BARRACKS_STAMINA_RECOVERY_PER_MIN) * 60);
  return Math.min(PLAYER_LOOP_NUMBERS.MAX_PREP_WAIT_SECONDS, rawSec);
}

/**
 * 전투 손실 상/하한 적용 (승리 5~20%, 패배 25~40% 상한, 초반 15분 전멸 없음)
 * - 반환 lossRatio는 실제 정수 losses / initial로 정확히 재계산해 (-304 = 30.4%) 소수점 오차 0 보장
 */
export function applyEarlyLoopLossCaps(params: {
  readonly outcome: BattleOutcome;
  readonly initialTroops: number;
  readonly rawLossRatio: number;
  readonly isEarlySession?: boolean;
}): {
  readonly lossRatio: number;
  readonly losses: number;
  readonly remainingTroops: number;
  readonly preventedWipeout: boolean;
} {
  const initial = Math.max(1, Math.round(params.initialTroops));
  const clampedRaw = Math.max(0, Math.min(1, params.rawLossRatio));
  const isEarly = params.isEarlySession ?? true;
  const allowWipeout = !isEarly && PLAYER_LOOP_NUMBERS.ALLOW_WIPEOUT_AFTER_EARLY_SESSION;

  let lossRatio: number;
  if (params.outcome === "VICTORY") {
    lossRatio = Math.max(
      PLAYER_LOOP_NUMBERS.WIN_LOSS_MIN_PCT,
      Math.min(PLAYER_LOOP_NUMBERS.WIN_LOSS_MAX_PCT, clampedRaw)
    );
  } else {
    lossRatio = Math.max(
      PLAYER_LOOP_NUMBERS.LOSE_LOSS_MIN_PCT,
      Math.min(PLAYER_LOOP_NUMBERS.LOSE_LOSS_MAX_PCT, clampedRaw)
    );
  }

  let preventedWipeout = false;
  if (!allowWipeout) {
    const maxAllowedLoss = 1 - PLAYER_LOOP_NUMBERS.EARLY_SESSION_MIN_SURVIVAL_PCT; // 0.40
    if (clampedRaw > maxAllowedLoss || lossRatio > maxAllowedLoss) {
      preventedWipeout = clampedRaw >= 0.95;
    }
    lossRatio = Math.min(lossRatio, maxAllowedLoss);
  }

  const losses = Math.max(1, Math.round(initial * lossRatio));
  const remainingTroops = allowWipeout ? Math.max(0, initial - losses) : Math.max(1, initial - losses);
  const exactLossRatio = Number((losses / initial).toFixed(4));
  return {
    lossRatio: exactLossRatio,
    losses,
    remainingTroops,
    preventedWipeout,
  };
}

/** 징병 대기 vs 막사 체력 회복 대기 이중 중첩 방지 (동시 진행 → 둘 중 긴 쪽만 적용, 최대 90초 상한) */
export function computeEffectiveReadyDelaySeconds(params: {
  readonly recruitWaitSeconds: number;
  readonly staminaRecoveryWaitSeconds: number;
}): {
  readonly effectiveWaitSeconds: number;
  readonly bottleneck: "RECRUIT" | "RECOVERY" | "EQUAL" | "NONE";
  readonly savedOverlapSeconds: number;
} {
  const recruit = Math.min(PLAYER_LOOP_NUMBERS.MAX_PREP_WAIT_SECONDS, Math.max(0, Math.round(params.recruitWaitSeconds)));
  const recovery = Math.min(PLAYER_LOOP_NUMBERS.MAX_PREP_WAIT_SECONDS, Math.max(0, Math.round(params.staminaRecoveryWaitSeconds)));
  const effectiveWaitSeconds = Math.min(
    PLAYER_LOOP_NUMBERS.MAX_PREP_WAIT_SECONDS,
    Math.max(recruit, recovery)
  );
  const savedOverlapSeconds = Math.min(recruit, recovery);
  const bottleneck =
    effectiveWaitSeconds === 0
      ? "NONE"
      : recruit > recovery
        ? "RECRUIT"
        : recovery > recruit
          ? "RECOVERY"
          : "EQUAL";

  return { effectiveWaitSeconds, bottleneck, savedOverlapSeconds };
}

/** C-13 & C-14: 출진 전 직행 vs 우회 경로 비교 및 예상 손실·도착 시각·90초 무결정 대기 차단 */
export type MarchRouteMode = "DIRECT" | "FLANK_DETOUR";

export interface MarchRoutePlan {
  readonly mode: MarchRouteMode;
  readonly label: string;
  readonly distanceTiles: number;
  readonly marchSeconds: number;
  readonly arrivalAtIso: string;
  readonly expectedLossMin: number;
  readonly expectedLossMax: number;
  readonly expectedLossPctLabel: string;
  readonly staminaCost: number;
  readonly requiresMidMarchDecision: boolean;
  readonly summary: string;
}

export function predictMarchRoutePlans(params: {
  readonly distanceTiles: number;
  /** B-4: 예상 손실 명수는 반드시 실제 부대 병력(squad.troopsCount) 기준으로 계산 (506명 → 25~101명) */
  readonly attackerTroops: number;
  /** B-5 · B-7: 승세 판정용 단일 출처 총전력 (병력 + 무장 + 전법/진형 합계) */
  readonly effectiveAttackPower?: number;
  readonly defenderPower: number;
  readonly onRoad?: boolean;
  readonly troopSpeedFactor?: number;
  readonly speedMultiplier?: number;
  readonly hasRapidMarchStratagem?: boolean;
  readonly extraDetourTiles?: number;
  readonly nowMs?: number;
}): { readonly direct: MarchRoutePlan; readonly detour: MarchRoutePlan } {
  const nowMs = params.nowMs ?? Date.now();
  const baseDist = Math.max(1, Math.round(params.distanceTiles));
  const troops = Math.max(1, Math.round(params.attackerTroops));
  const atkPowerForOdds = Math.max(1, Math.round(params.effectiveAttackPower ?? troops));
  const defPower = Math.max(1, Math.round(params.defenderPower));
  // B-5 단일 출처: estimateBattleOdds / simulateBattle과 동일한 전력 우세 기준(atk >= def)
  const likelyWin = atkPowerForOdds >= defPower;
  const speedMult = Math.max(1, params.speedMultiplier ?? 1);

  // A-1 · A-2: 3초 축소나 90초 강제 절삭 없이 실제 단일 공식(일반 8초/타일 · 도로 5초/타일) 그대로 표시!
  const directSec = calculateUnifiedMarchDurationSeconds({
    distanceTiles: baseDist,
    onRoad: params.onRoad,
    speedMultiplier: speedMult,
    hasRapidMarchStratagem: params.hasRapidMarchStratagem,
  });
  const directMinPct = likelyWin ? PLAYER_LOOP_NUMBERS.WIN_LOSS_MIN_PCT : PLAYER_LOOP_NUMBERS.LOSE_LOSS_MIN_PCT;
  const directMaxPct = likelyWin ? PLAYER_LOOP_NUMBERS.WIN_LOSS_MAX_PCT : PLAYER_LOOP_NUMBERS.LOSE_LOSS_MAX_PCT;

  const detourDist = baseDist + Math.max(1, Math.round(params.extraDetourTiles ?? 2));
  const detourSec = calculateUnifiedMarchDurationSeconds({
    distanceTiles: detourDist,
    onRoad: true, // 우회 기동은 도로(5초/타일) 적용
    speedMultiplier: speedMult,
    hasRapidMarchStratagem: params.hasRapidMarchStratagem,
  });
  const detourMinPct = Math.max(PLAYER_LOOP_NUMBERS.WIN_LOSS_MIN_PCT, Number((directMinPct * 0.8).toFixed(2)));
  const detourMaxPct = Math.max(PLAYER_LOOP_NUMBERS.WIN_LOSS_MIN_PCT, Number((directMaxPct * 0.8).toFixed(2)));

  const directPerTile = params.onRoad
    ? PLAYER_LOOP_NUMBERS.MARCH_SEC_PER_TILE_ROAD
    : PLAYER_LOOP_NUMBERS.MARCH_SEC_PER_TILE_NORMAL;
  const detourPerTile = PLAYER_LOOP_NUMBERS.MARCH_SEC_PER_TILE_ROAD;
  const speedSuffix = speedMult > 1 ? ` ÷ ${speedMult}x` : "";

  return {
    direct: {
      mode: "DIRECT",
      label: params.onRoad ? "도로 직행" : "직행 돌파",
      distanceTiles: baseDist,
      marchSeconds: directSec,
      arrivalAtIso: new Date(nowMs + Math.round(directSec * 1000)).toISOString(),
      expectedLossMin: Math.max(1, Math.round(troops * directMinPct)),
      expectedLossMax: Math.max(1, Math.round(troops * directMaxPct)),
      expectedLossPctLabel: `${Math.round(directMinPct * 100)}~${Math.round(directMaxPct * 100)}%`,
      staminaCost: calculateLoopStaminaCost({ distanceTiles: baseDist, includeBattle: true }),
      requiresMidMarchDecision: directSec > 35,
      summary: `직행 ${baseDist}칸×${directPerTile}초${speedSuffix}=${formatMarchSecondsLabel(directSec)}`,
    },
    detour: {
      mode: "FLANK_DETOUR",
      label: "도로 우회(측면)",
      distanceTiles: detourDist,
      marchSeconds: detourSec,
      arrivalAtIso: new Date(nowMs + Math.round(detourSec * 1000)).toISOString(),
      expectedLossMin: Math.max(1, Math.round(troops * detourMinPct)),
      expectedLossMax: Math.max(1, Math.round(troops * detourMaxPct)),
      expectedLossPctLabel: `${Math.round(detourMinPct * 100)}~${Math.round(detourMaxPct * 100)}%`,
      staminaCost: calculateLoopStaminaCost({ distanceTiles: detourDist, includeBattle: true }),
      requiresMidMarchDecision: detourSec > 35,
      summary: `도로 ${detourDist}칸×${detourPerTile}초${speedSuffix}=${formatMarchSecondsLabel(detourSec)} · 손실 -20%`,
    },
  };
}

/** C-16: 첫 전투 승리 후 자원 투자 선택지 비교 (다음 5분 효과 비교) */
export type FirstVictoryInvestmentChoice = "RECRUIT_BOOST" | "FORWARD_BARRACKS";

export interface FirstVictoryInvestmentSpec {
  readonly id: FirstVictoryInvestmentChoice;
  readonly title: string;
  readonly costLabel: string;
  readonly immediateEffect: string;
  readonly next5MinComparison: ReadonlyArray<string>;
}

export const FIRST_VICTORY_RESOURCE_CHOICES: ReadonlyArray<FirstVictoryInvestmentSpec> = [
  {
    id: "RECRUIT_BOOST",
    title: "즉시 징병 증강",
    costLabel: "식량 600 · 목재 400",
    immediateEffect: "병력 즉시 +200 보충 (병력 1,000→1,080 상한 보강)",
    next5MinComparison: [
      "다음 5분 순찰(800)·라이벌(1,200) 교전 손실 약 30% 감소",
      "전선 거리 6타일 유지 (왕복 행군 약 48초 · 체력 소모 유지)",
      "화력 우선 플레이어에게 적합 (빠른 2연전 돌파)",
    ],
  },
  {
    id: "FORWARD_BARRACKS",
    title: "전방 막사 전진 건설",
    costLabel: "목재 700 · 석재 500",
    immediateEffect: "점령지 인접 전방 막사 완공 · 체력 회복 분당 +30 개시 (정비 최대 90초)",
    next5MinComparison: [
      "다음 5분 전선 거리 6→2타일 단축 (행군 48초 → 16초)",
      "징병·체력 회복 병렬 진행(이중 대기 없음, 긴 쪽만 적용)",
      "패배 시 막사 산개 귀환(6초/타일) 후 즉시 재출격 가능",
    ],
  },
];

export interface FirstLoopTargetTile {
  readonly q: number;
  readonly r: number;
  readonly distance: number;
  readonly terrain: HexTileEntity["terrain"];
  readonly resourceLevel: number;
  readonly defenderPower: number;
  readonly label: string;
}

/** 본성에서 약 6타일(5~7타일 우선) 거리의 첫 목표 자원지 1곳 탐색 */
export function findFirstLoopTargetTile(params: {
  readonly tiles: ReadonlyArray<Pick<HexTileEntity, "q" | "r" | "terrain" | "resourceLevel" | "cityId" | "ownerPlayerId">>;
  readonly homeQ: number;
  readonly homeR: number;
  readonly myPlayerId?: string | null;
}): FirstLoopTargetTile | null {
  const candidates = params.tiles.filter((t) => {
    if (t.cityId) return false;
    if (t.ownerPlayerId && t.ownerPlayerId === params.myPlayerId) return false;
    if (t.terrain === "MOUNTAIN" || t.terrain === "RIVER" || t.terrain === "CITY") return false;
    const dist = Math.abs(t.q - params.homeQ) + Math.abs(t.r - params.homeR);
    return dist >= 4 && dist <= 9;
  });

  if (candidates.length === 0) return null;

  const ideal = PLAYER_LOOP_NUMBERS.FIRST_TARGET_IDEAL_DISTANCE;
  const sorted = [...candidates].sort((a, b) => {
    const da = Math.abs(a.q - params.homeQ) + Math.abs(a.r - params.homeR);
    const db = Math.abs(b.q - params.homeQ) + Math.abs(b.r - params.homeR);
    const isResA = a.terrain !== "PLAIN" && a.resourceLevel > 0 ? 0 : 1;
    const isResB = b.terrain !== "PLAIN" && b.resourceLevel > 0 ? 0 : 1;
    if (isResA !== isResB) return isResA - isResB;
    const diffA = Math.abs(da - ideal);
    const diffB = Math.abs(db - ideal);
    if (diffA !== diffB) return diffA - diffB;
    return a.resourceLevel - b.resourceLevel || a.q - b.q || a.r - b.r;
  });

  const chosen = sorted[0]!;
  const distance = Math.abs(chosen.q - params.homeQ) + Math.abs(chosen.r - params.homeR);
  const terrainNames: Record<string, string> = {
    FARM: "농지",
    FOREST: "삼림",
    IRON: "철광",
    QUARRY: "채석장",
    PASS: "관문",
    PLAIN: "자원지",
  };
  const tLabel = terrainNames[chosen.terrain] ?? "자원지";

  return {
    q: chosen.q,
    r: chosen.r,
    distance,
    terrain: chosen.terrain,
    resourceLevel: Math.max(1, chosen.resourceLevel),
    defenderPower: PLAYER_LOOP_NUMBERS.FIRST_DEFENSE_POWER,
    label: `첫 목표 · Lv.${Math.max(1, chosen.resourceLevel)} ${tLabel}`,
  };
}

/** D-18: 첫 15분 루프 시뮬레이션 타임라인 엔트리 */
export interface First15MinSimulationEntry {
  readonly elapsedSec: number;
  readonly timeLabel: string;
  readonly decision: string;
  readonly outcome: string;
  readonly troops: number;
  readonly stamina: number;
}

function formatMinSec(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

/** C-11: 패배 후 예비병 보충 비용·정비 시간 및 [바로 재출격 vs 정비 후 재출격] 비교 계산 */
export interface DefeatRecoveryPlan {
  readonly lossesToRefill: number;
  readonly refillFoodCost: number;
  readonly refillWoodCost: number;
  readonly refillIronCost: number;
  readonly recruitWaitSeconds: number;
  readonly staminaRecoverySeconds: number;
  readonly effectiveFullPrepSeconds: number;
  readonly savedOverlapSeconds: number;
  readonly immediateRedeployTroops: number;
  readonly immediateRedeployStamina: number;
  readonly fullPrepTroops: number;
  readonly fullPrepStamina: number;
}

export function calculateDefeatRecoveryPlan(params: {
  readonly remainingTroops: number;
  readonly targetTroops?: number;
  readonly currentStamina: number;
}): DefeatRecoveryPlan {
  const targetTroops = params.targetTroops ?? PLAYER_LOOP_NUMBERS.MAIN_SQUAD_POWER;
  const remaining = Math.max(1, Math.round(params.remainingTroops));
  const lossesToRefill = Math.max(0, targetTroops - remaining);
  const refillFoodCost = lossesToRefill * 2;
  const refillWoodCost = lossesToRefill * 1;
  const refillIronCost = lossesToRefill * 1;
  // 징병 대기(병력 10명당 1.5초, 상한 90초) vs 전방 막사 회복(분당 30 = 체력 1당 2초, 상한 90초) → 긴 쪽만 적용!
  const recruitWaitSeconds = Math.min(
    PLAYER_LOOP_NUMBERS.MAX_PREP_WAIT_SECONDS,
    Math.ceil(lossesToRefill * 0.15)
  );
  const staminaRecoverySeconds = calculateBarracksRecoverySeconds({
    currentStamina: params.currentStamina,
  });
  const effective = computeEffectiveReadyDelaySeconds({
    recruitWaitSeconds,
    staminaRecoveryWaitSeconds: staminaRecoverySeconds,
  });

  return {
    lossesToRefill,
    refillFoodCost,
    refillWoodCost,
    refillIronCost,
    recruitWaitSeconds,
    staminaRecoverySeconds,
    effectiveFullPrepSeconds: effective.effectiveWaitSeconds,
    savedOverlapSeconds: effective.savedOverlapSeconds,
    immediateRedeployTroops: remaining,
    immediateRedeployStamina: Math.max(0, Math.round(params.currentStamina)),
    fullPrepTroops: targetTroops,
    fullPrepStamina: PLAYER_LOOP_NUMBERS.MAX_STAMINA,
  };
}

/**
 * #4 Day 2 공성 준비 자원 싱크 단일 출처 상수
 * - 생산량·시작 보유량·상한 공식은 불변, 도로 타일·충차 제작·호위 보급 비용만 조정해
 *   72시간 표준 총소비를 식량·목재 40,000~55,000 / 철광·석재 28,000~40,000 구간에 안착!
 */
export const SIEGE_DAY2_SINK_COSTS = {
  /** 공성 도로 1타일 기준 비용 (표준 Day 2 = 16타일) */
  ROAD_PER_TILE_SMALL: { wood: 900, stone: 1250, iron: 250 },
  ROAD_PER_TILE_MASS: { wood: 1000, stone: 1375, iron: 300 },
  /** 공성병기(충차) 1대 제작 비용 (표준 Day 2 = 2대 제작) */
  RAM_CRAFT_PER_UNIT: { food: 1500, wood: 4500, iron: 4200, stone: 2000 },
  /** 충차 운송 호위 보급 1회 비용 (표준 Day 2 = 균형 호위 3구간 보급) */
  ESCORT_SUPPLY: {
    NO_ESCORT: { food: 2400, wood: 0, iron: 400 },
    LIGHT_ESCORT: { food: 6000, wood: 400, iron: 1200 },
    HEAVY_ESCORT: { food: 8500, wood: 800, iron: 2000 },
  },
} as const;

/** B-5 & B-6: 두 번째 목표 사슬 공병 도로 건설 · 충차 호위 편성 선택지 */
export interface RoadEngineerPlanOption {
  readonly id: "SMALL_ENG" | "MASS_ENG";
  readonly label: string;
  readonly engineerSquads: number;
  readonly tileCount: number;
  readonly woodCost: number;
  readonly stoneCost: number;
  readonly ironCost: number;
  readonly costLabel: string;
  readonly buildDurationSec: number;
  readonly riskNote: string;
}

export const ROAD_ENGINEER_PLAN_OPTIONS: ReadonlyArray<RoadEngineerPlanOption> = [
  {
    id: "SMALL_ENG",
    label: "소규모 공병 4부대 (도로 4칸)",
    engineerSquads: 4,
    tileCount: 4,
    woodCost: SIEGE_DAY2_SINK_COSTS.ROAD_PER_TILE_SMALL.wood * 4,
    stoneCost: SIEGE_DAY2_SINK_COSTS.ROAD_PER_TILE_SMALL.stone * 4,
    ironCost: SIEGE_DAY2_SINK_COSTS.ROAD_PER_TILE_SMALL.iron * 4,
    costLabel: "목재 3,600 · 석재 5,000 · 철광 1,000 (칸당 목900·석1,250·철250)",
    buildDurationSec: 28,
    riskNote: "안전 건설 · 적 습격 위험 낮음 · 완공 28초",
  },
  {
    id: "MASS_ENG",
    label: "대규모 공병 10부대 (협동 가속 · 도로 4칸)",
    engineerSquads: 10,
    tileCount: 4,
    woodCost: SIEGE_DAY2_SINK_COSTS.ROAD_PER_TILE_MASS.wood * 4,
    stoneCost: SIEGE_DAY2_SINK_COSTS.ROAD_PER_TILE_MASS.stone * 4,
    ironCost: SIEGE_DAY2_SINK_COSTS.ROAD_PER_TILE_MASS.iron * 4,
    costLabel: "목재 4,000 · 석재 5,500 · 철광 1,200 (칸당 목1,000·석1,375·철300)",
    buildDurationSec: 12,
    riskNote: "공병 수 비례 고속 완공(12초) · 밀집 표적 주의",
  },
];

export interface ConvoyEscortOption {
  readonly id: "NO_ESCORT" | "LIGHT_ESCORT" | "HEAVY_ESCORT";
  readonly label: string;
  readonly convoySquadCount: number;
  readonly escortSquadCount: number;
  readonly staminaExtraCost: number;
  readonly supplyFoodCost: number;
  readonly supplyWoodCost: number;
  readonly supplyIronCost: number;
  readonly supplyCostLabel: string;
  readonly summary: string;
}

export const CONVOY_ESCORT_OPTIONS: ReadonlyArray<ConvoyEscortOption> = [
  {
    id: "NO_ESCORT",
    label: "무호위 강행 (호위 0)",
    convoySquadCount: 10,
    escortSquadCount: 0,
    staminaExtraCost: 0,
    supplyFoodCost: SIEGE_DAY2_SINK_COSTS.ESCORT_SUPPLY.NO_ESCORT.food,
    supplyWoodCost: SIEGE_DAY2_SINK_COSTS.ESCORT_SUPPLY.NO_ESCORT.wood,
    supplyIronCost: SIEGE_DAY2_SINK_COSTS.ESCORT_SUPPLY.NO_ESCORT.iron,
    supplyCostLabel: "호위 보급: 식량 2,400 · 철광 400",
    summary: "이동 속도 ×0.55 저하 · 병목 AI 습격 시 피해↑ · 체력 보존",
  },
  {
    id: "LIGHT_ESCORT",
    label: "균형 호위 (호위 2부대)",
    convoySquadCount: 10,
    escortSquadCount: 2,
    staminaExtraCost: 8,
    supplyFoodCost: SIEGE_DAY2_SINK_COSTS.ESCORT_SUPPLY.LIGHT_ESCORT.food,
    supplyWoodCost: SIEGE_DAY2_SINK_COSTS.ESCORT_SUPPLY.LIGHT_ESCORT.wood,
    supplyIronCost: SIEGE_DAY2_SINK_COSTS.ESCORT_SUPPLY.LIGHT_ESCORT.iron,
    supplyCostLabel: "호위 보급: 식량 6,000 · 목재 400 · 철광 1,200",
    summary: "이동 속도 ×0.80 · 병목 AI 습격 방어 가능 · 표준 선택",
  },
  {
    id: "HEAVY_ESCORT",
    label: "철벽 호위 (호위 4부대)",
    convoySquadCount: 10,
    escortSquadCount: 4,
    staminaExtraCost: 15,
    supplyFoodCost: SIEGE_DAY2_SINK_COSTS.ESCORT_SUPPLY.HEAVY_ESCORT.food,
    supplyWoodCost: SIEGE_DAY2_SINK_COSTS.ESCORT_SUPPLY.HEAVY_ESCORT.wood,
    supplyIronCost: SIEGE_DAY2_SINK_COSTS.ESCORT_SUPPLY.HEAVY_ESCORT.iron,
    supplyCostLabel: "호위 보급: 식량 8,500 · 목재 800 · 철광 2,000",
    summary: "이동 속도 ×1.00 최고속 · 습격 즉시 격퇴 · 체력 추가 -15",
  },
];

/**
 * B-13: 압축 없는 실측 전체 타임라인 (1차 루프 + 2차 목표 사슬, 모든 행군·교전·귀환·정비 대기를 단 1초도 압축하지 않고 합산)
 * - 전방 막사 회복 분당 30, 모든 정비 ≤ 90초 상한 통일 적용
 */
export function simulateSecondGoalChainTimeline(): ReadonlyArray<First15MinSimulationEntry> {
  const log: First15MinSimulationEntry[] = [];
  let t = 0;
  let troops: number = PLAYER_LOOP_NUMBERS.MAIN_SQUAD_POWER;
  let stamina: number = PLAYER_LOOP_NUMBERS.MAX_STAMINA;

  const push = (decision: string, outcome: string) => {
    log.push({ elapsedSec: t, timeLabel: formatMinSec(t), decision, outcome, troops, stamina });
  };

  // [1차 루프] 00:00 3택 1 지급
  push("무장 3택 1: 조운(기병) 선택", "주력 병력 1,000 · 체력 100/100 편성 (첫 세션 가챠 제외)");

  // 00:15 첫 목표(6타일 · 수비 600) 직행 출진 (실제 행군 48초)
  t += 15;
  const firstMarchSec = calculateLoopMarchDurationSeconds({ distanceTiles: 6, onRoad: false }); // 48초
  push("첫 목표(거리 6타일 · 수비 600) 직행 출진", `실제 행군 ${firstMarchSec}초 (8초/타일) · 대기 중 정찰·증원·우회 가능`);

  // 00:40 행군 중 정찰 결정 (무결정 대기 25초)
  t += 25;
  push("행군 중 결정: [🔍 정찰]", "적 진형 확인 · 무결정 대기 25초 (<90초)");

  // 01:03 도착(잔여 23초) + 실제 전투 24초 → 01:27 종료
  t += firstMarchSec - 25 + PLAYER_LOOP_NUMBERS.BATTLE_DURATION_DEFAULT_SEC;
  stamina = Math.max(0, stamina - calculateLoopStaminaCost({ distanceTiles: 6, includeBattle: true })); // 73
  const win1 = applyEarlyLoopLossCaps({ outcome: "VICTORY", initialTroops: troops, rawLossRatio: 0.12, isEarlySession: true });
  troops = win1.remainingTroops; // 880
  push("첫 목표 전투 종료 (실제 24초 교전)", `승리! 병력 -${win1.losses}(${(win1.lossRatio * 100).toFixed(1)}%) · 보상 식량+1,200/목재+1,200`);

  // 01:42 자원 선택 [전방 막사 전진 건설] (플레이어 직접 선택 15초 소요) → 실제 정비 대기 (압축 0!)
  t += 15;
  const prep1 = calculateDefeatRecoveryPlan({ remainingTroops: troops, currentStamina: stamina });
  // troops 880 (결손 120 → 징병 18초) / stamina 73 (결손 27 → 분당 30 = 54초) → 긴 쪽 54초!
  push(
    "자원 2택 직접 선택: [전방 막사 전진 건설] (목재 -700 · 석재 -500)",
    `실제 정비 대기 ${prep1.effectiveFullPrepSeconds}초 개시 (징병 ${prep1.recruitWaitSeconds}초 / 회복 ${prep1.staminaRecoverySeconds}초 병렬)`
  );

  // 02:36 실제 정비 54초 완료 → 순찰(800) 재출격 (도로 위 2타일 = 10초)
  t += prep1.effectiveFullPrepSeconds;
  troops = prep1.fullPrepTroops;
  stamina = prep1.fullPrepStamina;
  const patrolMarchSec = calculateLoopMarchDurationSeconds({ distanceTiles: 2, onRoad: true }); // 10초
  push("정비 완료(54초 실측) → 순찰(800) 재출격", `도로 2타일 행군 ${patrolMarchSec}초 + 교전 24초`);

  // 03:10 순찰(800) 교전 완료
  t += patrolMarchSec + PLAYER_LOOP_NUMBERS.BATTLE_DURATION_DEFAULT_SEC;
  stamina = Math.max(0, stamina - calculateLoopStaminaCost({ distanceTiles: 2, includeBattle: true })); // 81
  const winPatrol = applyEarlyLoopLossCaps({ outcome: "VICTORY", initialTroops: troops, rawLossRatio: 0.15, isEarlySession: true });
  troops = winPatrol.remainingTroops; // 850
  push("순찰(800) 격파 승리 (누적 2회 교전)", `병력 -${winPatrol.losses}(${(winPatrol.lossRatio * 100).toFixed(1)}%) → 정예 라이벌(1,200) 도전 선택지 제시`);

  // [2차 목표 사슬] 03:25 라이벌(1,200) 1차 도전 (3타일 일반 24초 + 교전 24초)
  t += 15;
  const rivalMarchSec = calculateLoopMarchDurationSeconds({ distanceTiles: 3, onRoad: false }); // 24초
  push("정예 라이벌(1,200) 도전 출진", `행군 ${rivalMarchSec}초 + 교전 24초 (고전 예상)`);

  // 04:13 라이벌 1차전 패배 → 산개 귀환 실제 18초(6초/타일 × 3)
  t += rivalMarchSec + PLAYER_LOOP_NUMBERS.BATTLE_DURATION_DEFAULT_SEC;
  stamina = Math.max(0, stamina - calculateLoopStaminaCost({ distanceTiles: 3, includeBattle: true })); // 60
  const loseRival = applyEarlyLoopLossCaps({ outcome: "DEFEAT", initialTroops: troops, rawLossRatio: 0.358, isEarlySession: true });
  troops = loseRival.remainingTroops; // 546 (손실 304 = 35.8%)
  const defeatReturnSec = calculateLoopMarchDurationSeconds({ distanceTiles: 3, isDefeatReturn: true }); // 18초
  const prep2 = calculateDefeatRecoveryPlan({ remainingTroops: troops, currentStamina: stamina });
  push(
    "라이벌 1차전 패배 → 산개 귀환 개시",
    `병력 -${loseRival.losses}(${(loseRival.lossRatio * 100).toFixed(1)}% · 전멸 없음) · 산개 귀환 ${defeatReturnSec}초(6초/타일)`
  );

  // 04:31 막사 도착 → [정비 후 재출격] 선택 (실제 정비 대기: 징병 vs 회복 분당 30, 최대 90초, 압축 0!)
  t += defeatReturnSec;
  push(
    `막사 도착 → [정비 후 재출격] 선택 (식량 -${prep2.refillFoodCost} · 목재 -${prep2.refillWoodCost} · 철광 -${prep2.refillIronCost})`,
    `실제 정비 대기 ${prep2.effectiveFullPrepSeconds}초 개시 (징병 ${prep2.recruitWaitSeconds}초 / 회복 ${prep2.staminaRecoverySeconds}초 · 대기 중 정찰·증원·우회 제시)`
  );

  // 05:11 정비 대기 중 전술 결정 (무결정 대기 40초 < 90초)
  t += 40;
  push("정비 대기 중 결정: [🛡️ 추가 예비병 증원]", "대기 중 무결정 구간 차단(40초) · 재도전 대비 사기 상승");

  // 05:51 실제 정비 80초 완료(압축 없음!) → 라이벌 2차전 재도전
  t += prep2.effectiveFullPrepSeconds - 40;
  troops = prep2.fullPrepTroops;
  stamina = prep2.fullPrepStamina;
  push(`실제 정비 ${prep2.effectiveFullPrepSeconds}초 완료 → 라이벌(1,200) 재도전`, `행군 ${rivalMarchSec}초 + 교전 24초 · 대기 중 [🛡️ 증원] 투입`);

  // 06:39 라이벌 격파 (누적 3회 교전 달성) → 도로 건설 목표 개방
  t += rivalMarchSec + PLAYER_LOOP_NUMBERS.BATTLE_DURATION_DEFAULT_SEC;
  stamina = Math.max(0, stamina - calculateLoopStaminaCost({ distanceTiles: 3, includeBattle: true })); // 79
  const winRival = applyEarlyLoopLossCaps({ outcome: "VICTORY", initialTroops: troops, rawLossRatio: 0.16, isEarlySession: true });
  troops = winRival.remainingTroops; // 840
  push("라이벌(1,200) 격파 승리 (누적 3회 교전)", `병력 -${winRival.losses}(${(winRival.lossRatio * 100).toFixed(1)}%) → [공성 도로 건설] 개방`);

  // 06:54 공병 10부대 모집 (목재 -700 · 석재 -500) → 실제 도로 건설 12초
  t += 15;
  push("공병 10부대 모집 · 도로 4칸 건설 개시", "실제 건설 12초 · 대기 중 [🔍 정찰] 가능");

  // 07:06 도로 4칸 완공(상단 헤더 도로 4/16 갱신) → 충차 호위 편성 선택 + 도로 4타일 운송(×0.80 = 25초)
  t += 12;
  const convoyTravelSec = Math.round((4 * PLAYER_LOOP_NUMBERS.MARCH_SEC_PER_TILE_ROAD) / 0.8); // 25초
  push("공성 도로 4칸 완성 (도로 4/16) → [균형 호위 2부대(×0.80)] 선택", `충차 도로 4칸 운송 개시(실제 ${convoyTravelSec}초) · 관문 병목 AI 습격 예고`);

  // 07:31 충차 관문 병목 도달 → 호위 전투(실제 18초)
  t += convoyTravelSec;
  push("관문 병목 도달 · AI 습격(750) 호위 교전 개시", "균형 호위 2부대 방어전(실제 18초)");

  // 07:49 병목 습격 교전 18초 완료 → 격파 성공 문구 확인
  t += 18;
  stamina = Math.max(0, stamina - 8);
  push("관문 병목 AI 습격(750) 격파 성공!", "충차 무사 통과 → 성문 앞 성벽 1틱 공방 돌입(실제 24초)");

  // 08:13 성벽 5% 임계선 도달 → 원거리 차단 확인 + [⚔ 근접 막타 투입!]
  t += 24;
  push("원거리 차단 확인 → [⚔ 근접 막타 투입!] (1틱 공방)", "낙양 성벽 함락 성공!");

  // 08:33 공성 성공 결산(기부물품 개시·기부처·다음 시즌 목표) + 천하무쌍(10연참+) 체험 완료
  t += 20;
  push(
    "공성 성공 배너 · 천하무쌍 체험 & 루프 완주 요약 확인",
    `🎁 기부 개시·기부처 일치 · 다음 시즌 목표 제시 · 총 소요 ${formatMinSec(t)} (${t}초 · 압축 0%, 15분 이내 완주)`
  );

  return log;
}

/** D-18: 90초 무결정 대기 없이 15분 안에 모든 루프(3택1 → 출진 → 중도 결정 → 첫 승리·자원선택 → 막사 → 순찰/라이벌 → 패배 귀환·즉시 재출격 → 공성·연참)를 완주하는 결정론적 시뮬레이션 */
export function simulateFirst15MinuteLoopTimeline(): ReadonlyArray<First15MinSimulationEntry> {
  const log: First15MinSimulationEntry[] = [];
  let t = 0;
  let troops: number = PLAYER_LOOP_NUMBERS.MAIN_SQUAD_POWER;
  let stamina: number = PLAYER_LOOP_NUMBERS.MAX_STAMINA;

  const push = (decision: string, outcome: string) => {
    log.push({ elapsedSec: t, timeLabel: formatMinSec(t), decision, outcome, troops, stamina });
  };

  // 00:00 첫 진입 3택 1
  push("무장 3택 1 지급: 조운(기병) 선택", "주력 병력 1,000 · 체력 100/100 편성 완료 (첫 세션 가챠 제외)");

  // 00:25 첫 목표(6타일 · 수비 600) 출진 전 직행 vs 우회 선택
  t += 25;
  const marchSec = calculateLoopMarchDurationSeconds({ distanceTiles: 6, onRoad: false }); // 48초
  push("첫 목표(거리 6타일 · 수비 600) 직행 돌파 출진", `도착 예상 +${marchSec}초 · 예상 손실 5~20%`);

  // 00:50 행군 중 증원 결정 (무결정 대기 25초 < 90초)
  t += 25;
  push("행군 중 전술 결정: 측면 우회 대신 선봉 유지(증원 준비)", "교전 직전 전열 유지 · 90초 무결정 대기 없음");

  // 01:13 도착 → 24초 전투 종료(01:37)
  t += 23 + PLAYER_LOOP_NUMBERS.BATTLE_DURATION_DEFAULT_SEC;
  const cost1 = calculateLoopStaminaCost({ distanceTiles: 6, includeBattle: true }); // 27
  stamina -= cost1;
  const win1 = applyEarlyLoopLossCaps({ outcome: "VICTORY", initialTroops: troops, rawLossRatio: 0.12, isEarlySession: true });
  troops = win1.remainingTroops;
  push("첫 목표 전투 종료 (24초 교전)", `승리! 손실 ${win1.losses}명(12%) · 잔여 ${troops}명 · 체력 ${stamina}/100 · 식량+1200/목재+1200`);

  // 02:00 첫 승리 후 자원 선택: 막사 전진 건설
  t += 23;
  const recSec = calculateBarracksRecoverySeconds({ currentStamina: stamina }); // 54초 (분당 30)
  const eff = computeEffectiveReadyDelaySeconds({ recruitWaitSeconds: 54, staminaRecoveryWaitSeconds: recSec });
  push("첫 승리 자원 투자: [전방 막사 전진 건설] 선택", `전선 거리 6→2타일 단축 · 징병 54초/회복 ${recSec}초 병렬(긴 쪽 ${eff.effectiveWaitSeconds}초, ${eff.savedOverlapSeconds}초 절감)`);

  // 02:54 막사 정비 완료 후 순찰(800) 재출격 (도로 위 2타일 = 10초)
  t += eff.effectiveWaitSeconds;
  stamina = Math.min(100, stamina + Math.round((eff.effectiveWaitSeconds / 60) * PLAYER_LOOP_NUMBERS.BARRACKS_STAMINA_RECOVERY_PER_MIN));
  troops = PLAYER_LOOP_NUMBERS.MAIN_SQUAD_POWER;
  push("막사에서 순찰 AI(병력 800) 재출격", "도로 위 2타일(10초) 이동 → 24초 교전 개시");

  // 03:44 순찰 격파 승리
  t += 10 + 24;
  stamina = Math.max(0, stamina - calculateLoopStaminaCost({ distanceTiles: 2, includeBattle: true }));
  const win2 = applyEarlyLoopLossCaps({ outcome: "VICTORY", initialTroops: troops, rawLossRatio: 0.15, isEarlySession: true });
  troops = win2.remainingTroops;
  push("순찰 AI(800) 격파 완료", `승리! 손실 ${win2.losses}명(15%) · 잔여 ${troops}명 · 체력 ${stamina}/100`);

  // 04:30 라이벌(1,200) 도전 → 패배 시 산개 귀환(6초/타일 × 3 = 18초) → 막사 도착 → 즉시 재출격
  t += 46;
  push("라이벌 AI(병력 1,200) 도전 출진 (3타일 · 24초)", "고전 예상(손실 상한 25~40%, 초반 전멸 없음)");

  t += 24 + 26;
  const lose1 = applyEarlyLoopLossCaps({ outcome: "DEFEAT", initialTroops: troops, rawLossRatio: 0.55, isEarlySession: true });
  troops = lose1.remainingTroops;
  const defeatReturnSec = calculateLoopMarchDurationSeconds({ distanceTiles: 3, isDefeatReturn: true }); // 18초
  push("라이벌 교전 패배 → 산개 귀환 개시", `패배 손실 상한 적용(-${lose1.losses}명, 40% 상한 · 초반 전멸 0%) → 6초/타일(${defeatReturnSec}초) 막사 귀환`);

  t += defeatReturnSec;
  push("막사 도착 → 재출격 타이머 확인 후 [바로 재출격]", "막사 파괴 없음 · 예비병 보충 후 즉시 재출격 가능");

  // 07:00 공성전 시연 + 08:30 연참·천하무쌍 체험 (둘 다 체험 후 루프 완결)
  t = 420;
  push("낙양 공성 시연 체험 (도로 공병 · 충차 호위 · 1틱 공방)", "성벽 함락 → 기부물품 개시 배너 & 기부처 확인 (예측 마켓: 공성 개시 전 마감)");

  t = 510;
  push("연참 · 천하무쌍 인-월드 체험 (DEV 시연과 동일 연출)", "3연참 점화 → 10연참 붓글씨 '천하무쌍' 확인 → 첫 15분 루프 완주 완료 (08:30 < 15:00)");

  return log;
}
