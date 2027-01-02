import {
  calculateAvailableStatPoints,
  evaluateAllocatedStatsBonus,
  ZERO_ALLOCATED_STATS,
  type AllocatedGeneralStats,
  type StatAllocationCombatBonus,
} from "./cheongyeol-combat-depth";

/**
 * MOD-23: 《삼국지: 천하결전》 무장 자유 스탯 분배(무력·지력·통솔·선공 · 10레벨 +10pt · 1~5홍성 +10pt · 무료 초기화) 실서버 정책
 * - buildings_json.general_stat_alloc_by_pg 에 영속화 (기존 localStorage 제거)
 */

export type GeneralStatAllocByPg = Readonly<Record<string, AllocatedGeneralStats>>;

function sanitizeNonNegInt(v: unknown): number {
  const n = Number(v ?? 0);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.floor(n);
}

export function hydrateGeneralStatAllocByPg(raw: unknown): GeneralStatAllocByPg {
  if (!raw || typeof raw !== "object") return {};
  const result: Record<string, AllocatedGeneralStats> = {};
  for (const [pgId, entry] of Object.entries(raw as Record<string, unknown>)) {
    if (!entry || typeof entry !== "object") continue;
    const obj = entry as Record<string, unknown>;
    result[pgId] = {
      FORCE: sanitizeNonNegInt(obj.FORCE),
      INTELLIGENCE: sanitizeNonNegInt(obj.INTELLIGENCE),
      COMMAND: sanitizeNonNegInt(obj.COMMAND),
      INITIATIVE: sanitizeNonNegInt(obj.INITIATIVE),
    };
  }
  return result;
}

export function evaluateGeneralStatAllocationSave(params: {
  readonly map: GeneralStatAllocByPg;
  readonly playerGeneralId: string;
  readonly generalLevel: number;
  readonly generalStars: number;
  readonly allocation: AllocatedGeneralStats;
}):
  | { readonly ok: false; readonly reason: string }
  | {
      readonly ok: true;
      readonly maxPoints: number;
      readonly usedPoints: number;
      readonly remainingPoints: number;
      readonly bonus: StatAllocationCombatBonus;
      readonly nextMap: GeneralStatAllocByPg;
    } {
  const { FORCE, INTELLIGENCE, COMMAND, INITIATIVE } = params.allocation;
  const values = [FORCE, INTELLIGENCE, COMMAND, INITIATIVE];
  if (values.some((v) => !Number.isInteger(v) || v < 0)) {
    return { ok: false, reason: "스탯 배분 값은 0 이상의 정수여야 합니다." };
  }

  const maxPoints = calculateAvailableStatPoints({
    level: params.generalLevel,
    promotionTier: params.generalStars,
  });
  const usedPoints = FORCE + INTELLIGENCE + COMMAND + INITIATIVE;
  if (usedPoints > maxPoints) {
    return {
      ok: false,
      reason: `배분 포인트(${usedPoints}pt)가 보유 한도(${maxPoints}pt)를 초과했습니다.`,
    };
  }

  const normalized: AllocatedGeneralStats =
    usedPoints === 0 ? ZERO_ALLOCATED_STATS : { FORCE, INTELLIGENCE, COMMAND, INITIATIVE };

  return {
    ok: true,
    maxPoints,
    usedPoints,
    remainingPoints: Math.max(0, maxPoints - usedPoints),
    bonus: evaluateAllocatedStatsBonus(normalized),
    nextMap: {
      ...params.map,
      [params.playerGeneralId]: normalized,
    },
  };
}
