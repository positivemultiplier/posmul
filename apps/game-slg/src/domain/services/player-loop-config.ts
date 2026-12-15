import type { BattleOutcome, HexTileEntity } from "../entities/game-models";
import type { TroopType } from "../value-objects/troop-type";

/**
 * 플레이어 15분 코어 루프 수치 표준 정책 (순수 도메인 서비스)
 *
 * [기존 엔진과의 수치 충돌 감사 기록 — 기존 서버 RPC/8라운드 시뮬레이터를 임의로 덮어쓰지 않고 명시적으로 분리]
 * - 행군 속도: 기존 territory-policy.ts(45초/타일 ÷ 배속) · DB rpc_apply_battle_and_capture 귀환 시간과 충돌
 * - 체력: 기존 DB/스냅샷 최대 120 · territory-policy.ts 고정 8/15 소모와 충돌
 * - 손실: 기존 battle-simulator.service.ts(8라운드 누적 무제한 손실·전멸 허용)와 충돌
 * - 전력: 기존 guest-preview-snapshot(9,000/8,400) · ai-ambient-battlefield(2,400~8,100) 스케일과 충돌
 * - 전투 시간: 기존 DB rpc_apply_battle_and_capture 교전 구간(4~8초)과 충돌
 */
export const PLAYER_LOOP_NUMBERS = {
  // B-5. 행군 속도 (초/타일)
  MARCH_SEC_PER_TILE_NORMAL: 8,
  MARCH_SEC_PER_TILE_ROAD: 5,
  MARCH_SEC_PER_TILE_DEFEAT_RETURN: 6,

  // B-6. 체력 (100 기준)
  MAX_STAMINA: 100,
  STAMINA_COST_PER_TILE: 2,
  STAMINA_COST_PER_BATTLE: 15,
  BARRACKS_STAMINA_RECOVERY_PER_MIN: 10,

  // B-7. 손실률 상/하한 (초반 전멸 없음)
  WIN_LOSS_MIN_PCT: 0.05,
  WIN_LOSS_MAX_PCT: 0.2,
  LOSE_LOSS_MIN_PCT: 0.25,
  LOSE_LOSS_MAX_PCT: 0.4,
  EARLY_SESSION_MIN_SURVIVAL_PCT: 0.6,

  // B-8. 표준 전력 기준
  MAIN_SQUAD_POWER: 1000,
  FIRST_DEFENSE_POWER: 600,
  PATROL_POWER_MIN: 700,
  PATROL_POWER_MAX: 900,
  RIVAL_POWER_MIN: 1100,
  RIVAL_POWER_MAX: 1300,

  // B-9. 첫 목표 거리 및 전투 시간
  FIRST_TARGET_IDEAL_DISTANCE: 6,
  FIRST_TARGET_MIN_DISTANCE: 5,
  FIRST_TARGET_MAX_DISTANCE: 7,
  BATTLE_DURATION_MIN_SEC: 20,
  BATTLE_DURATION_MAX_SEC: 30,
  BATTLE_DURATION_DEFAULT_SEC: 24,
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

/** C-11. 첫 진입 무장 3택 1 지급 카탈로그 (가챠는 첫 세션에서 제외) */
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

/** B-5. 행군 소요 시간(초) 산출: 일반 8초/타일 · 도로 위 5초/타일 · 패배 귀환 6초/타일 */
export function calculateLoopMarchDurationSeconds(params: {
  readonly distanceTiles: number;
  readonly onRoad?: boolean;
  readonly isDefeatReturn?: boolean;
}): number {
  const dist = Math.max(1, Math.round(params.distanceTiles));
  const secPerTile = params.isDefeatReturn
    ? PLAYER_LOOP_NUMBERS.MARCH_SEC_PER_TILE_DEFEAT_RETURN
    : params.onRoad
      ? PLAYER_LOOP_NUMBERS.MARCH_SEC_PER_TILE_ROAD
      : PLAYER_LOOP_NUMBERS.MARCH_SEC_PER_TILE_NORMAL;
  return dist * secPerTile;
}

/** B-6. 행군 + 전투 체력 소모 산출 (100 기준: 타일당 2 + 전투당 15) */
export function calculateLoopStaminaCost(params: {
  readonly distanceTiles: number;
  readonly includeBattle?: boolean;
}): number {
  const dist = Math.max(0, Math.round(params.distanceTiles));
  const battleCost = params.includeBattle === false ? 0 : PLAYER_LOOP_NUMBERS.STAMINA_COST_PER_BATTLE;
  return dist * PLAYER_LOOP_NUMBERS.STAMINA_COST_PER_TILE + battleCost;
}

/** B-6. 막사 체력 회복 시간(초) 산출 (분당 10 회복 = 1체력당 6초) */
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
 * B-7. 플레이어 루프 전투 손실 상/하한 적용 (승리 5~20%, 패배 25~40% 상한, 초반 전멸 없음)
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
} {
  const initial = Math.max(1, Math.round(params.initialTroops));
  const clampedRaw = Math.max(0, Math.min(1, params.rawLossRatio));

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

  if (params.isEarlySession !== false) {
    const maxAllowedLoss = 1 - PLAYER_LOOP_NUMBERS.EARLY_SESSION_MIN_SURVIVAL_PCT; // 0.40 -> 초반 전멸 0%
    lossRatio = Math.min(lossRatio, maxAllowedLoss);
  }

  const losses = Math.max(1, Math.round(initial * lossRatio));
  const remainingTroops = Math.max(1, initial - losses);
  return { lossRatio: Number(lossRatio.toFixed(3)), losses, remainingTroops };
}

/**
 * B-10. 징병 대기 vs 막사 체력 회복 대기 이중 중첩 방지 (동시 진행 → 둘 중 긴 쪽만 적용!)
 */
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

export interface FirstLoopTargetTile {
  readonly q: number;
  readonly r: number;
  readonly distance: number;
  readonly terrain: HexTileEntity["terrain"];
  readonly resourceLevel: number;
  readonly defenderPower: number;
  readonly label: string;
}

/**
 * B-9 & C-12. 본성에서 약 6타일(5~7타일 우선) 거리의 첫 목표 자원지 1곳 탐색
 */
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
