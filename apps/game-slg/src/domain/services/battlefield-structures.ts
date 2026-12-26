/**
 * 《삼국지: 천하결전》 Sprint C & D 순수 도메인 서비스:
 * - 중립 [요충지] (선전포고 불필요 · 보급/동원 거점)
 * - 야외 전술 구조물 (화살탑 · 거마 · 플레이어 전진 부지)
 * - 성지 연소·폐허 룰 ([부흥의 시작] 버프 vs 폐허 패널티)
 * - 「천하의 명성」 5단계 서버 열기치 & PosMul PMC 기부 마일스톤 연동
 * - 외부 의존성 0 (순수 함수)
 */

export type TacticalStructureKind =
  | "KEYPOINT"
  | "ARROW_TOWER"
  | "CHEVAUX"
  | "PLAYER_FORT"
  | "CATAPULT"
  | "FIRE_ZONE"
  | "AMBUSH_TRAP"
  | "HEAL_TENT"
  | "SUPPLY_DEPOT"
  | "VANGUARD_BANNER";

export type TacticalStructureOwner = "NEUTRAL" | "MINE" | "ENEMY";

export interface TacticalStructureEntity {
  readonly id: string;
  readonly kind: TacticalStructureKind;
  readonly name: string;
  readonly gx: number;
  readonly gz: number;
  readonly q: number;
  readonly r: number;
  readonly hp: number;
  readonly maxHp: number;
  readonly owner: TacticalStructureOwner;
  readonly rangeTiles: number;
  readonly supplyRadius: number;
  readonly rewardAmount: number;
  readonly ruleSummary: string;
}

/**
 * 주성 주변에 중립 [요충지] 2곳, 적군 [화살탑] 2곳, 적군 [거마] 2곳을
 * 1:1 대륙 좌표 기준으로 결정론적으로 배치한다.
 */
export function buildSurroundingTacticalStructures(
  homeGx: number,
  homeGz: number,
  originOffset = 452,
  mapSize = 120
): ReadonlyArray<TacticalStructureEntity> {
  const maxIdx = Math.max(1, mapSize - 1);
  const clampGame = (v: number) => Math.max(0, Math.min(maxIdx, v));

  const presets: ReadonlyArray<{
    readonly id: string;
    readonly kind: TacticalStructureKind;
    readonly name: string;
    readonly dx: number;
    readonly dz: number;
    readonly maxHp: number;
    readonly owner: TacticalStructureOwner;
    readonly rangeTiles: number;
    readonly supplyRadius: number;
    readonly rewardAmount: number;
    readonly ruleSummary: string;
  }> = [
    {
      id: "kp-east",
      kind: "KEYPOINT",
      name: "동로 요충지",
      dx: 6,
      dz: -2,
      maxHp: 1200,
      owner: "NEUTRAL",
      rangeTiles: 0,
      supplyRadius: 6,
      rewardAmount: 1800,
      ruleSummary: "선전포고·정철 불필요 · 점령 시 동원·징병 및 보급권 6칸(+15% 사기) 즉시 확장",
    },
    {
      id: "kp-south",
      kind: "KEYPOINT",
      name: "남관 요충지",
      dx: -3,
      dz: 6,
      maxHp: 1200,
      owner: "NEUTRAL",
      rangeTiles: 0,
      supplyRadius: 6,
      rewardAmount: 1800,
      ruleSummary: "선전포고·정철 불필요 · 점령 시 동원·징병 및 보급권 6칸(+15% 사기) 즉시 확장",
    },
    {
      id: "tower-ne",
      kind: "ARROW_TOWER",
      name: "동탁 화살탑",
      dx: 4,
      dz: 3,
      maxHp: 900,
      owner: "ENEMY",
      rangeTiles: 2,
      supplyRadius: 0,
      rewardAmount: 1200,
      ruleSummary: "사거리 2칸 내 행군 부대에 자동 사격 견제 · 파괴 시 목재·철광 전리품 획득",
    },
    {
      id: "tower-nw",
      kind: "ARROW_TOWER",
      name: "전선 화살탑",
      dx: -5,
      dz: -3,
      maxHp: 900,
      owner: "ENEMY",
      rangeTiles: 2,
      supplyRadius: 0,
      rewardAmount: 1200,
      ruleSummary: "사거리 2칸 내 행군 부대에 자동 사격 견제 · 파괴 시 목재·철광 전리품 획득",
    },
    {
      id: "chevaux-e",
      kind: "CHEVAUX",
      name: "길목 거마",
      dx: 3,
      dz: -4,
      maxHp: 650,
      owner: "ENEMY",
      rangeTiles: 1,
      supplyRadius: 0,
      rewardAmount: 850,
      ruleSummary: "진격로 행군을 저지하는 방어 목책 · 철거 시 진격로 개방 및 석재·목재 획득",
    },
    {
      id: "chevaux-sw",
      kind: "CHEVAUX",
      name: "협곡 거마",
      dx: -4,
      dz: 4,
      maxHp: 650,
      owner: "ENEMY",
      rangeTiles: 1,
      supplyRadius: 0,
      rewardAmount: 850,
      ruleSummary: "진격로 행군을 저지하는 방어 목책 · 철거 시 진격로 개방 및 석재·목재 획득",
    },
  ];

  return presets.map((p) => {
    const gx = homeGx + p.dx;
    const gz = homeGz + p.dz;
    const q = clampGame(gx - originOffset);
    const r = clampGame(gz - originOffset);
    return {
      id: p.id,
      kind: p.kind,
      name: p.name,
      gx,
      gz,
      q,
      r,
      hp: p.maxHp,
      maxHp: p.maxHp,
      owner: p.owner,
      rangeTiles: p.rangeTiles,
      supplyRadius: p.supplyRadius,
      rewardAmount: p.rewardAmount,
      ruleSummary: p.ruleSummary,
    };
  });
}

export type CityBurnPhase = "IDLE" | "BURNING" | "REVIVED" | "RUINED";

export interface CityBurnStatus {
  readonly phase: CityBurnPhase;
  readonly remainingSeconds: number;
  readonly badgeLabel: string;
  readonly recruitSpeedBonusPct: number;
  readonly mobilizeSpeedBonusPct: number;
}

export const CITY_BURN_DURATION_MS = 30 * 60 * 1000; // 30분 연소 타임어택

/**
 * 「한실의 융성」 불타는 경기 & 폐허 룰 판정:
 * - 선전포고 후 연소 시간 내 점령 성공 → [부흥의 시작] 버프 (징병 +20%, 동원 +40%)
 * - 연소 시간 초과 미점령 → [폐허] (보너스 영구 상실)
 */
export function evaluateCityBurnState(params: {
  readonly declaredAtMs: number | null;
  readonly nowMs: number;
  readonly captured: boolean;
  readonly durationMs?: number;
}): CityBurnStatus {
  const { declaredAtMs, nowMs, captured, durationMs = CITY_BURN_DURATION_MS } = params;
  if (captured) {
    return {
      phase: "REVIVED",
      remainingSeconds: 0,
      badgeLabel: "부흥의 시작 (징병 +20% · 동원 +40%)",
      recruitSpeedBonusPct: 20,
      mobilizeSpeedBonusPct: 40,
    };
  }
  if (!declaredAtMs) {
    return {
      phase: "IDLE",
      remainingSeconds: 0,
      badgeLabel: "선전포고 대기",
      recruitSpeedBonusPct: 0,
      mobilizeSpeedBonusPct: 0,
    };
  }
  const elapsed = Math.max(0, nowMs - declaredAtMs);
  if (elapsed >= durationMs) {
    return {
      phase: "RUINED",
      remainingSeconds: 0,
      badgeLabel: "폐허 (보너스 상실)",
      recruitSpeedBonusPct: 0,
      mobilizeSpeedBonusPct: 0,
    };
  }
  const remainingSeconds = Math.max(1, Math.ceil((durationMs - elapsed) / 1000));
  const mins = Math.floor(remainingSeconds / 60);
  const secs = remainingSeconds % 60;
  return {
    phase: "BURNING",
    remainingSeconds,
    badgeLabel: `🔥 성지 연소 중 ${mins}:${String(secs).padStart(2, "0")}`,
    recruitSpeedBonusPct: 0,
    mobilizeSpeedBonusPct: 0,
  };
}

export interface ServerHeatTier {
  readonly tier: number;
  readonly threshold: number;
  readonly label: string;
  readonly allianceHonorBonusPct: number;
  readonly pmcDonationPool: number;
}

export const SERVER_HEAT_TIERS: ReadonlyArray<ServerHeatTier> = [
  { tier: 1, threshold: 20_000_000, label: "2,000만", allianceHonorBonusPct: 4, pmcDonationPool: 50_000 },
  { tier: 2, threshold: 40_000_000, label: "4,000만", allianceHonorBonusPct: 8, pmcDonationPool: 120_000 },
  { tier: 3, threshold: 60_000_000, label: "6,000만", allianceHonorBonusPct: 12, pmcDonationPool: 250_000 },
  { tier: 4, threshold: 80_000_000, label: "8,000만", allianceHonorBonusPct: 16, pmcDonationPool: 450_000 },
  { tier: 5, threshold: 100_000_000, label: "1억", allianceHonorBonusPct: 20, pmcDonationPool: 1_000_000 },
];

export interface ServerHeatEvaluation {
  readonly heatScore: number;
  readonly currentTier: number;
  readonly allianceHonorBonusPct: number;
  readonly pmcDonationPool: number;
  readonly nextTier: ServerHeatTier | null;
  readonly progressPct: number;
}

/**
 * 「천하의 명성」 서버 열기치 5단계 + PosMul PMC 기부 마일스톤 평가
 */
export function evaluateServerHeatMilestone(heatScore: number): ServerHeatEvaluation {
  const safeHeat = Math.max(0, Math.round(heatScore));
  let achieved: ServerHeatTier | null = null;
  let nextTier: ServerHeatTier | null = null;

  for (const tier of SERVER_HEAT_TIERS) {
    if (safeHeat >= tier.threshold) {
      achieved = tier;
    } else if (!nextTier) {
      nextTier = tier;
    }
  }

  const prevThreshold = achieved?.threshold ?? 0;
  const targetThreshold = nextTier?.threshold ?? SERVER_HEAT_TIERS[SERVER_HEAT_TIERS.length - 1].threshold;
  const progressPct = nextTier
    ? Math.min(99, Math.max(0, Math.round(((safeHeat - prevThreshold) / Math.max(1, targetThreshold - prevThreshold)) * 100)))
    : 100;

  return {
    heatScore: safeHeat,
    currentTier: achieved?.tier ?? 0,
    allianceHonorBonusPct: achieved?.allianceHonorBonusPct ?? 0,
    pmcDonationPool: achieved?.pmcDonationPool ?? 0,
    nextTier,
    progressPct,
  };
}

export * from "./s1-province-map";
