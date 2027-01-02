import { SERVER_HEAT_TIERS } from "./battlefield-structures";

/**
 * MOD-32: 《삼국지: 천하결전》 「천하의 명성」 서버 열기치 5단계 마일스톤 보상 실서버 DB 수령 정책
 * - buildings_json.server_heat_claimed_tiers 단일 진실 공급원(SSOT)
 */

export interface ServerHeatTierRewardSpec {
  readonly tier: number;
  readonly threshold: number;
  readonly label: string;
  readonly goldReward: number;
  readonly tacticPointsReward: number;
  readonly meritReward: number;
}

export const SERVER_HEAT_TIER_REWARDS: ReadonlyArray<ServerHeatTierRewardSpec> = [
  { tier: 1, threshold: 20_000_000, label: "2,000만", goldReward: 150, tacticPointsReward: 300, meritReward: 100 },
  { tier: 2, threshold: 40_000_000, label: "4,000만", goldReward: 220, tacticPointsReward: 500, meritReward: 180 },
  { tier: 3, threshold: 60_000_000, label: "6,000만", goldReward: 320, tacticPointsReward: 800, meritReward: 280 },
  { tier: 4, threshold: 80_000_000, label: "8,000만", goldReward: 450, tacticPointsReward: 1100, meritReward: 380 },
  { tier: 5, threshold: 100_000_000, label: "1억", goldReward: 600, tacticPointsReward: 1500, meritReward: 500 },
];

const VALID_TIERS = new Set<number>(SERVER_HEAT_TIERS.map((t) => t.tier));

export function hydrateClaimedServerHeatTiers(raw: unknown): ReadonlyArray<number> {
  if (!Array.isArray(raw)) return [];
  const dedup = new Set<number>();
  for (const item of raw) {
    const n = Number(item);
    if (Number.isInteger(n) && VALID_TIERS.has(n)) {
      dedup.add(n);
    }
  }
  return Array.from(dedup).sort((a, b) => a - b);
}

/**
 * QA-01: 실서버 권위 「천하의 명성」 서버 열기치 산출 (SSOT)
 * - 클라이언트 임의 주입/새로고침 리셋 차단 · 실제 DB 월드 스냅샷 지표 기반 결정론 합산
 */
export function computeAuthoritativeServerHeatScore(input: {
  readonly occupiedTileCount: number;
  readonly capturedCityCount: number;
  readonly battleReportCount: number;
  readonly totalMerit: number;
  readonly capturedKeypointCount: number;
  readonly destroyedStructureCount: number;
  readonly revivedCityCount: number;
}): number {
  const baseHeat = 20_000_000; // 시즌 오픈 1단계 기준선
  const delta =
    Math.max(0, Math.floor(input.occupiedTileCount)) * 120_000 +
    Math.max(0, Math.floor(input.capturedCityCount)) * 3_500_000 +
    Math.max(0, Math.floor(input.battleReportCount)) * 450_000 +
    Math.max(0, Math.floor(input.totalMerit)) * 2_500 +
    Math.max(0, Math.floor(input.capturedKeypointCount)) * 1_500_000 +
    Math.max(0, Math.floor(input.destroyedStructureCount)) * 800_000 +
    Math.max(0, Math.floor(input.revivedCityCount)) * 2_500_000;
  return Math.min(200_000_000, baseHeat + delta);
}

export function evaluateServerHeatTierClaim(params: {
  readonly claimedTiers: ReadonlyArray<number>;
  readonly tier: number;
  readonly heatScore: number;
}):
  | {
      readonly ok: true;
      readonly nextClaimedTiers: ReadonlyArray<number>;
      readonly goldReward: number;
      readonly tacticPointsReward: number;
      readonly meritReward: number;
      readonly note: string;
    }
  | { readonly ok: false; readonly reason: string } {
  const spec = SERVER_HEAT_TIER_REWARDS.find((r) => r.tier === params.tier);
  if (!spec) {
    return { ok: false, reason: "존재하지 않는 서버 열기치 단계입니다." };
  }
  const claimed = hydrateClaimedServerHeatTiers(params.claimedTiers);
  if (claimed.includes(spec.tier)) {
    return { ok: false, reason: `이미 ${spec.tier}단계(${spec.label}) 열기치 보상을 수령했습니다.` };
  }
  if (params.heatScore < spec.threshold) {
    return {
      ok: false,
      reason: `서버 열기치 ${spec.label} 달성 후 수령할 수 있습니다.`,
    };
  }
  const nextClaimedTiers = [...claimed, spec.tier].sort((a, b) => a - b);
  return {
    ok: true,
    nextClaimedTiers,
    goldReward: spec.goldReward,
    tacticPointsReward: spec.tacticPointsReward,
    meritReward: spec.meritReward,
    note: `🔥 천하의 명성 ${spec.tier}단계(${spec.label}) 보상 수령! 황금 +${spec.goldReward} · 전법점 +${spec.tacticPointsReward} · 전공 +${spec.meritReward}`,
  };
}
