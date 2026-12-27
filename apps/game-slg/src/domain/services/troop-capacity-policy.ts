import type { PlayerGeneralEntity, SquadEntity } from "../entities/game-models";

/**
 * 《삼국지: 천하결전》 정본 병력 상한 단일 출처 (Pure Domain Policy)
 *
 * 공식:
 * - 무장 1인 병력 상한 = (무장 레벨 × 100) + (병영 레벨 × 250)
 *   - 무장 레벨 상한: Lv.50 → 최대 5,000명
 *   - 병영 레벨 상한: Lv.20 → 무장당 최대 +5,000명 (3무장 부대 기준 +15,000명)
 *   - 만렙(Lv.50 무장 + 병영 Lv.20): 1무장당 10,000명 / 3무장 1부대 30,000명!
 * - 빈 슬롯(편성 무장 0명)은 0명 (직업 보너스 등 부가 보너스는 편성된 부대에만 가산).
 */
export const MAX_GENERAL_LEVEL = 50;
export const TROOPS_PER_GENERAL_LEVEL = 100;
export const MAX_BARRACKS_LEVEL = 20;
export const TROOPS_PER_BARRACKS_LEVEL = 250;
export const MAX_TROOPS_PER_GENERAL =
  MAX_GENERAL_LEVEL * TROOPS_PER_GENERAL_LEVEL + MAX_BARRACKS_LEVEL * TROOPS_PER_BARRACKS_LEVEL; // 10,000
export const MAX_TROOPS_PER_SQUAD = MAX_TROOPS_PER_GENERAL * 3; // 30,000
export const BARRACKS_RESERVE_TROOPS_PER_LEVEL = 1500;

export interface SquadMaxTroopsBreakdown {
  readonly commanderMax: number;
  readonly vice1Max: number;
  readonly vice2Max: number;
  readonly assignedCount: number;
  readonly barracksLevel: number;
  readonly barracksBonusPerGeneral: number;
  readonly extraBonusTroops: number;
  readonly totalMaxTroops: number;
}

/** 무장 1인의 최대 지휘 병력 = (레벨 × 100) + (병영 레벨 × 250), 만렙 기준 10,000명 */
export function calculateGeneralMaxTroops(generalLevel: number, barracksLevel: number): number {
  const safeLevel = Math.max(1, Math.min(MAX_GENERAL_LEVEL, Math.floor(generalLevel || 1)));
  const safeBarracks = Math.max(0, Math.min(MAX_BARRACKS_LEVEL, Math.floor(barracksLevel || 0)));
  return safeLevel * TROOPS_PER_GENERAL_LEVEL + safeBarracks * TROOPS_PER_BARRACKS_LEVEL;
}

/** 부대 1개의 무장별·총합 최대 병력 계산 (3무장 만렙 기준 30,000명) */
export function calculateSquadMaxTroopsBreakdown(params: {
  readonly commanderPgId: string | null;
  readonly vice1PgId: string | null;
  readonly vice2PgId: string | null;
  readonly generalsById: ReadonlyMap<string, Pick<PlayerGeneralEntity, "id" | "level">>;
  readonly barracksLevel: number;
  readonly extraBonusTroops?: number;
}): SquadMaxTroopsBreakdown {
  const safeBarracks = Math.max(0, Math.min(MAX_BARRACKS_LEVEL, Math.floor(params.barracksLevel || 0)));
  const barracksBonusPerGeneral = safeBarracks * TROOPS_PER_BARRACKS_LEVEL;

  const commander = params.commanderPgId ? params.generalsById.get(params.commanderPgId) : undefined;
  const vice1 = params.vice1PgId ? params.generalsById.get(params.vice1PgId) : undefined;
  const vice2 = params.vice2PgId ? params.generalsById.get(params.vice2PgId) : undefined;

  const commanderMax = commander ? calculateGeneralMaxTroops(commander.level, safeBarracks) : 0;
  const vice1Max = vice1 ? calculateGeneralMaxTroops(vice1.level, safeBarracks) : 0;
  const vice2Max = vice2 ? calculateGeneralMaxTroops(vice2.level, safeBarracks) : 0;
  const assignedCount = (commander ? 1 : 0) + (vice1 ? 1 : 0) + (vice2 ? 1 : 0);
  const extraBonusTroops = assignedCount > 0 ? Math.max(0, Math.floor(params.extraBonusTroops ?? 0)) : 0;
  const totalMaxTroops = commanderMax + vice1Max + vice2Max + extraBonusTroops;

  return {
    commanderMax,
    vice1Max,
    vice2Max,
    assignedCount,
    barracksLevel: safeBarracks,
    barracksBonusPerGeneral,
    extraBonusTroops,
    totalMaxTroops,
  };
}

/** 보유 전체 부대의 maxTroops를 무장 레벨과 병영 레벨에 맞게 동기화 */
export function recalculateSquadsMaxTroops(params: {
  readonly squads: ReadonlyArray<SquadEntity>;
  readonly generals: ReadonlyArray<Pick<PlayerGeneralEntity, "id" | "level">>;
  readonly barracksLevel: number;
  readonly extraBonusBySquadId?: Readonly<Record<string, number>>;
}): SquadEntity[] {
  const generalsById = new Map(params.generals.map((g) => [g.id, g]));
  return params.squads.map((sq) => {
    const breakdown = calculateSquadMaxTroopsBreakdown({
      commanderPgId: sq.commanderPgId,
      vice1PgId: sq.vice1PgId,
      vice2PgId: sq.vice2PgId,
      generalsById,
      barracksLevel: params.barracksLevel,
      extraBonusTroops: params.extraBonusBySquadId?.[sq.id] ?? 0,
    });
    if (breakdown.assignedCount === 0) {
      // 무장이 미편성된 예비 슬롯은 최소 0 (편성 시 즉시 무장 기준 상한 반영)
      return sq.maxTroops === 0 ? sq : { ...sq, maxTroops: 0 };
    }
    if (sq.maxTroops === breakdown.totalMaxTroops) return sq;
    return {
      ...sq,
      maxTroops: breakdown.totalMaxTroops,
    };
  });
}

export interface BatchReserveReplenishAllocation {
  readonly squad: SquadEntity;
  readonly targetTroops: number;
  readonly added: number;
}

export interface BatchReserveReplenishPlan {
  readonly allocations: ReadonlyArray<BatchReserveReplenishAllocation>;
  readonly totalAdded: number;
  readonly remainingReserve: number;
}

/**
 * 보유 예비병을 손실된 대기 부대들에 순차 분배하여 초과 할당·레이스 컨디션을 방지하는 순수 계산기
 */
export function computeBatchReserveReplenishPlan(
  squads: ReadonlyArray<SquadEntity>,
  reserveTroops: number
): BatchReserveReplenishPlan {
  let remaining = Math.max(0, Math.floor(reserveTroops || 0));
  const allocations: BatchReserveReplenishAllocation[] = [];
  let totalAdded = 0;

  if (remaining <= 0) {
    return { allocations, totalAdded: 0, remainingReserve: 0 };
  }

  for (const sq of squads) {
    if (remaining <= 0) break;
    if (!sq.commanderPgId) continue;
    const deficit = Math.max(0, sq.maxTroops - sq.troopsCount);
    if (deficit <= 0) continue;
    const added = Math.min(deficit, remaining);
    if (added <= 0) continue;
    allocations.push({
      squad: sq,
      targetTroops: sq.troopsCount + added,
      added,
    });
    remaining -= added;
    totalAdded += added;
  }

  return {
    allocations,
    totalAdded,
    remainingReserve: remaining,
  };
}
