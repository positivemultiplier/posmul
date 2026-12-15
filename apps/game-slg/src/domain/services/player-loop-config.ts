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

  // 2. 체력 (최대 100 통일)
  MAX_STAMINA: 100,
  STAMINA_COST_PER_TILE: 2,
  STAMINA_COST_PER_BATTLE: 15,
  BARRACKS_STAMINA_RECOVERY_PER_MIN: 10,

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

/** 행군 소요 시간(초) 산출: 일반 8초/타일 · 도로 위 5초/타일 · 패배 귀환 6초/타일 */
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
  return Math.max(3, Math.round((dist * secPerTile) / (troopSpeed * seasonMult)));
}

/** 행군 + 전투 체력 소모 산출 (100 기준: 타일당 2 + 전투당 15) */
export function calculateLoopStaminaCost(params: {
  readonly distanceTiles: number;
  readonly includeBattle?: boolean;
}): number {
  const dist = Math.max(0, Math.round(params.distanceTiles));
  const battleCost = params.includeBattle === false ? 0 : PLAYER_LOOP_NUMBERS.STAMINA_COST_PER_BATTLE;
  return dist * PLAYER_LOOP_NUMBERS.STAMINA_COST_PER_TILE + battleCost;
}

/** 막사 체력 회복 시간(초) 산출 (분당 10 회복 = 1체력당 6초) */
export function calculateBarracksRecoverySeconds(params: {
  readonly currentStamina: number;
  readonly targetStamina?: number;
}): number {
  const target = Math.min(PLAYER_LOOP_NUMBERS.MAX_STAMINA, params.targetStamina ?? PLAYER_LOOP_NUMBERS.MAX_STAMINA);
  const deficit = Math.max(0, target - Math.max(0, params.currentStamina));
  if (deficit === 0) return 0;
  return Math.ceil((deficit / PLAYER_LOOP_NUMBERS.BARRACKS_STAMINA_RECOVERY_PER_MIN) * 60);
}

/**
 * 전투 손실 상/하한 적용 (승리 5~20%, 패배 25~40% 상한, 초반 15분 전멸 없음)
 * - 초반 이후 구간 전멸 허용 여부는 ALLOW_WIPEOUT_AFTER_EARLY_SESSION 상수로 제어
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
  return {
    lossRatio: Number(lossRatio.toFixed(3)),
    losses,
    remainingTroops,
    preventedWipeout,
  };
}

/** 징병 대기 vs 막사 체력 회복 대기 이중 중첩 방지 (동시 진행 → 둘 중 긴 쪽만 적용) */
export function computeEffectiveReadyDelaySeconds(params: {
  readonly recruitWaitSeconds: number;
  readonly staminaRecoveryWaitSeconds: number;
}): {
  readonly effectiveWaitSeconds: number;
  readonly bottleneck: "RECRUIT" | "RECOVERY" | "EQUAL" | "NONE";
  readonly savedOverlapSeconds: number;
} {
  const recruit = Math.max(0, Math.round(params.recruitWaitSeconds));
  const recovery = Math.max(0, Math.round(params.staminaRecoveryWaitSeconds));
  const effectiveWaitSeconds = Math.max(recruit, recovery);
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
  readonly attackerTroops: number;
  readonly defenderPower: number;
  readonly onRoad?: boolean;
  readonly troopSpeedFactor?: number;
  readonly nowMs?: number;
}): { readonly direct: MarchRoutePlan; readonly detour: MarchRoutePlan } {
  const nowMs = params.nowMs ?? Date.now();
  const baseDist = Math.max(1, Math.round(params.distanceTiles));
  const troops = Math.max(100, Math.round(params.attackerTroops));
  const ratio = params.defenderPower / Math.max(1, troops);
  const likelyWin = ratio <= 1.05;

  const directRawSec = calculateLoopMarchDurationSeconds({
    distanceTiles: baseDist,
    onRoad: params.onRoad,
    troopSpeedFactor: params.troopSpeedFactor,
  });
  const directSec = Math.min(PLAYER_LOOP_NUMBERS.MAX_UNDECIDED_MARCH_WAIT_SEC, directRawSec);
  const directMinPct = likelyWin ? PLAYER_LOOP_NUMBERS.WIN_LOSS_MIN_PCT : PLAYER_LOOP_NUMBERS.LOSE_LOSS_MIN_PCT;
  const directMaxPct = likelyWin ? PLAYER_LOOP_NUMBERS.WIN_LOSS_MAX_PCT : PLAYER_LOOP_NUMBERS.LOSE_LOSS_MAX_PCT;

  const detourDist = baseDist + 2;
  const detourRawSec = calculateLoopMarchDurationSeconds({
    distanceTiles: detourDist,
    onRoad: true, // 우회 기동은 도로/측면 기동 속도(5초/타일) 적용
    troopSpeedFactor: params.troopSpeedFactor,
  });
  const detourSec = Math.min(PLAYER_LOOP_NUMBERS.MAX_UNDECIDED_MARCH_WAIT_SEC, detourRawSec);
  const detourMinPct = Math.max(PLAYER_LOOP_NUMBERS.WIN_LOSS_MIN_PCT, Number((directMinPct * 0.8).toFixed(2)));
  const detourMaxPct = Math.max(PLAYER_LOOP_NUMBERS.WIN_LOSS_MIN_PCT, Number((directMaxPct * 0.8).toFixed(2)));

  return {
    direct: {
      mode: "DIRECT",
      label: "직행 돌파",
      distanceTiles: baseDist,
      marchSeconds: directSec,
      arrivalAtIso: new Date(nowMs + directSec * 1000).toISOString(),
      expectedLossMin: Math.round(troops * directMinPct),
      expectedLossMax: Math.round(troops * directMaxPct),
      expectedLossPctLabel: `${Math.round(directMinPct * 100)}~${Math.round(directMaxPct * 100)}%`,
      staminaCost: calculateLoopStaminaCost({ distanceTiles: baseDist, includeBattle: true }),
      requiresMidMarchDecision: directRawSec > 35,
      summary: `최단 거리(${baseDist}타일) 정면 돌입 · 행군 중 취소/우회/증원 가능`,
    },
    detour: {
      mode: "FLANK_DETOUR",
      label: "도로 우회(측면)",
      distanceTiles: detourDist,
      marchSeconds: detourSec,
      arrivalAtIso: new Date(nowMs + detourSec * 1000).toISOString(),
      expectedLossMin: Math.round(troops * detourMinPct),
      expectedLossMax: Math.round(troops * detourMaxPct),
      expectedLossPctLabel: `${Math.round(detourMinPct * 100)}~${Math.round(detourMaxPct * 100)}%`,
      staminaCost: calculateLoopStaminaCost({ distanceTiles: detourDist, includeBattle: true }),
      requiresMidMarchDecision: detourRawSec > 35,
      summary: `도로 5초/타일 측면 우회(+2타일) · 예상 병력 손실 약 20% 경감`,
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
    immediateEffect: "병력 즉시 +200 보충 (전력 1,000→1,080 상한 보강)",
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
    immediateEffect: "점령지 인접 전방 막사 완공 · 체력 회복 분당 +10 개시",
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
  const recruitWaitSeconds = Math.ceil(lossesToRefill * 0.25);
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

/** B-5 & B-6: 두 번째 목표 사슬 공병 도로 건설 · 충차 호위 편성 선택지 */
export interface RoadEngineerPlanOption {
  readonly id: "SMALL_ENG" | "MASS_ENG";
  readonly label: string;
  readonly engineerSquads: number;
  readonly costLabel: string;
  readonly buildDurationSec: number;
  readonly riskNote: string;
}

export const ROAD_ENGINEER_PLAN_OPTIONS: ReadonlyArray<RoadEngineerPlanOption> = [
  {
    id: "SMALL_ENG",
    label: "소규모 공병 4부대",
    engineerSquads: 4,
    costLabel: "목재 400 · 석재 300",
    buildDurationSec: 28,
    riskNote: "안전 건설 · 적 습격 위험 낮음 · 완공 28초",
  },
  {
    id: "MASS_ENG",
    label: "대규모 공병 10부대 (협동 가속)",
    engineerSquads: 10,
    costLabel: "목재 700 · 석재 500",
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
  readonly summary: string;
}

export const CONVOY_ESCORT_OPTIONS: ReadonlyArray<ConvoyEscortOption> = [
  {
    id: "NO_ESCORT",
    label: "무호위 강행 (호위 0)",
    convoySquadCount: 10,
    escortSquadCount: 0,
    staminaExtraCost: 0,
    summary: "이동 속도 ×0.55 저하 · 병목 AI 습격 시 피해↑ · 체력 보존",
  },
  {
    id: "LIGHT_ESCORT",
    label: "균형 호위 (호위 2부대)",
    convoySquadCount: 10,
    escortSquadCount: 2,
    staminaExtraCost: 8,
    summary: "이동 속도 ×0.80 · 병목 AI 습격 방어 가능 · 표준 선택",
  },
  {
    id: "HEAVY_ESCORT",
    label: "철벽 호위 (호위 4부대)",
    convoySquadCount: 10,
    escortSquadCount: 4,
    staminaExtraCost: 15,
    summary: "이동 속도 ×1.00 최고속 · 습격 즉시 격퇴 · 체력 추가 -15",
  },
];

/** D-12: 두 번째 목표 사슬 시뮬레이션 타임라인 (7~15분: 순찰 승리 → 라이벌 도전/패배·정비 → 도로 건설 → 충차 운송 → 병목 교전 → 1틱 근접 막타 → 기부·다음 시즌 목표) */
export function simulateSecondGoalChainTimeline(): ReadonlyArray<First15MinSimulationEntry> {
  const log: First15MinSimulationEntry[] = [];
  let t = 420; // 07:00 (1차 루프 순찰 승리 직후 시작)
  let troops: number = 880;
  let stamina: number = 76;

  const push = (decision: string, outcome: string) => {
    log.push({ elapsedSec: t, timeLabel: formatMinSec(t), decision, outcome, troops, stamina });
  };

  // 07:00 순찰 승리 후 라이벌(1,200) 도전 선택
  push("순찰(800) 승리 → 정예 라이벌(1,200) 도전 선택", "누적 교전 2회차 · 3타일 직행 출진(24초, 무결정 대기 0초)");

  // 07:24 행군 중 정찰 결정 (90초 무결정 대기 방지)
  t += 24;
  push("행군 중 전술 결정: [🔍 정찰] 적 진형 확인", "라이벌 창병 진형 확인 · 교전 24초 돌입");

  // 07:48 라이벌 1차전 패배 → 산개 귀환(6초/타일 = 18초) + 패배 비용 체감
  t += 24;
  const lose1 = applyEarlyLoopLossCaps({ outcome: "DEFEAT", initialTroops: troops, rawLossRatio: 0.36, isEarlySession: true });
  troops = lose1.remainingTroops;
  stamina = Math.max(0, stamina - calculateLoopStaminaCost({ distanceTiles: 3, includeBattle: true }));
  const recovery = calculateDefeatRecoveryPlan({ remainingTroops: troops, currentStamina: stamina });
  push(
    "라이벌 1차전 패배 → 산개 귀환(6초/타일, 18초) & 비용 확인",
    `손실 ${lose1.losses}명(36% · 전멸 없음) · 보충 비용 식량 ${recovery.refillFoodCost}/목재 ${recovery.refillWoodCost}/철광 ${recovery.refillIronCost} · 정비 ${recovery.effectiveFullPrepSeconds}초 (바로 재출격 vs 정비 후 재출격 제시)`
  );

  // 08:38 [정비 후 재출격] 선택 → 라이벌 2차전 격파 (누적 3회 교전 달성)
  t += 50;
  troops = PLAYER_LOOP_NUMBERS.MAIN_SQUAD_POWER;
  stamina = PLAYER_LOOP_NUMBERS.MAX_STAMINA;
  push("[정비 후 재출격] + [🛡️ 증원]으로 라이벌(1,200) 재도전", "전력 1,000+증원 150 투입 → 24초 교전 후 라이벌 격파! (누적 3회 교전 달성)");

  t += 36;
  const winRival = applyEarlyLoopLossCaps({ outcome: "VICTORY", initialTroops: troops, rawLossRatio: 0.16, isEarlySession: true });
  troops = winRival.remainingTroops;
  stamina = Math.max(0, stamina - 21);
  push("라이벌 격파 완료 → 두 번째 사슬 [도로 건설 목표] 개방", `승리(손실 ${winRival.losses}명) · 공병 모집 선택지(4부대 vs 10부대) 제시`);

  // 09:50 공병 10부대 모집 → 도로 타일 4칸 건설 → 완성 표시
  t += 40;
  push("공병 10부대 모집 · 공성 도로 4칸 건설 개시", "공병 수 비례 협동 가속(12초 완공) · 대기 중 [🔍 정찰]으로 적 매복 탐지");

  t += 12;
  push("공성 도로 4칸 완공 표시 → [충차 운송] 호위 편성 선택", "✓ 도로 완성! [균형 호위 2부대(×0.80)] 선택해 충차 도로 운송 개시");

  // 10:42 관문/부두 병목 교전: AI 습격 예고 → 호위 전투 돌파
  t += 40;
  push("병목 관문 AI 습격 예고(12초) → [🛡️ 증원] 호위 전투", "기습 AI(전력 750) 격퇴! 충차 손상 없이 낙양 성문 앞 도착");

  // 11:30 성벽 1틱 공방: 원거리 마무리 불가 확인 → [⚔ 근접 막타 투입!]
  t += 48;
  push("성벽 내구 5% 임계 도달 · 원거리 차단 확인 → [⚔ 근접 막타 투입!]", "1틱 공방 직접 결전 돌파 → 낙양 성벽 함락 성공!");

  // 12:10 공성 성공 배너(기부물품 개시 · 기부처 · 다음 시즌 목표) + 마무리
  t += 40;
  push("공성 성공 결산 & 기부 개시 확인", "🎁 PosMul K-물품기부 개시 · 기부처(지역아동센터 연합회) · 다음 시즌 목표(연맹 3성채 동시 공략) 제시로 마무리 (12:10 < 15:00)");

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
  push("무장 3택 1 지급: 조운(기병) 선택", "주력 전력 1,000 · 체력 100/100 편성 완료 (첫 세션 가챠 제외)");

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
  const recSec = calculateBarracksRecoverySeconds({ currentStamina: stamina }); // 162초
  const eff = computeEffectiveReadyDelaySeconds({ recruitWaitSeconds: 54, staminaRecoveryWaitSeconds: recSec });
  push("첫 승리 자원 투자: [전방 막사 전진 건설] 선택", `전선 거리 6→2타일 단축 · 징병 54초/회복 ${recSec}초 병렬(긴 쪽 ${eff.effectiveWaitSeconds}초, ${eff.savedOverlapSeconds}초 절감)`);

  // 03:10 막사 정비 후 순찰(800) 재출격 (도로 위 2타일 = 10초)
  t += 70;
  stamina = Math.min(100, stamina + Math.round((70 / 60) * 10));
  troops = PLAYER_LOOP_NUMBERS.MAIN_SQUAD_POWER;
  push("막사에서 순찰 AI(전력 800) 재출격", "도로 위 2타일(10초) 이동 → 24초 교전 개시");

  // 03:44 순찰 격파 승리
  t += 10 + 24;
  stamina = Math.max(0, stamina - calculateLoopStaminaCost({ distanceTiles: 2, includeBattle: true }));
  const win2 = applyEarlyLoopLossCaps({ outcome: "VICTORY", initialTroops: troops, rawLossRatio: 0.15, isEarlySession: true });
  troops = win2.remainingTroops;
  push("순찰 AI(800) 격파 완료", `승리! 손실 ${win2.losses}명(15%) · 잔여 ${troops}명 · 체력 ${stamina}/100`);

  // 04:30 라이벌(1,200) 도전 → 패배 시 산개 귀환(6초/타일 × 3 = 18초) → 막사 도착 → 즉시 재출격
  t += 46;
  push("라이벌 AI(전력 1,200) 도전 출진 (3타일 · 24초)", "고전 예상(손실 상한 25~40%, 초반 전멸 없음)");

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
