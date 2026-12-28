import type { PlayerGeneralEntity, SquadEntity } from "../entities/game-models";
import { TROOP_SPEED_FACTOR } from "../value-objects/troop-type";

/**
 * llr104/slgclient `CityArmySettingLogic.ts` 핵심 부대 요약 4대 지표 계산
 * - 통솔 코스트 (Cost) · 총 병력 · 행군 속도 (편성 장수 중 최저 속도 × 병종 계수) · 공성치 (AtkCity)
 */
export interface SquadTacticalSummary {
  readonly memberCount: number;
  readonly totalCost: number;
  readonly maxCost: number;
  readonly costExceeded: boolean;
  readonly marchSpeed: number;
  readonly siegeValue: number;
  readonly sameFactionBonusLabel: string | null;
}

const TROOP_SIEGE_BONUS: Record<string, number> = {
  SIEGE: 2.2,
  INFANTRY: 1.0,
  SPEAR: 1.0,
  SHIELD: 1.05,
  ARCHER: 0.9,
  CAVALRY: 0.85,
};

export function computeSquadTacticalSummary(params: {
  readonly squad: Pick<SquadEntity, "commanderPgId" | "vice1PgId" | "vice2PgId" | "troopType" | "troopsCount">;
  readonly generalsById: ReadonlyMap<string, PlayerGeneralEntity>;
  readonly maxCost?: number;
}): SquadTacticalSummary {
  const { squad, generalsById, maxCost = 18 } = params;
  const ids = [squad.commanderPgId, squad.vice1PgId, squad.vice2PgId].filter(
    (id): id is string => Boolean(id)
  );
  const members = ids
    .map((id) => generalsById.get(id))
    .filter((g): g is PlayerGeneralEntity => Boolean(g));

  if (members.length === 0) {
    return {
      memberCount: 0,
      totalCost: 0,
      maxCost,
      costExceeded: false,
      marchSpeed: 0,
      siegeValue: 0,
      sameFactionBonusLabel: null,
    };
  }

  let totalCost = 0;
  let minSpeed = Infinity;
  let rawSiege = 0;
  const factions = new Set<string>();

  for (const m of members) {
    const g = m.general;
    // 성급(5성=6, 4성=5, 3성 이하=4) 기반 통솔 코스트
    const cost = g.rarity >= 5 ? 6 : g.rarity === 4 ? 5 : 4;
    totalCost += cost;

    const effSpeed = (g.speed ?? 70) + (m.level - 1) * 1.1;
    if (effSpeed < minSpeed) minSpeed = effSpeed;

    // 장수 통솔+무력 기반 기본 공성치
    const gSiege = Math.round(((g.leadership ?? 70) * 0.45 + (g.might ?? 70) * 0.25 + m.level * 1.5));
    rawSiege += gSiege;

    if (g.faction) factions.add(g.faction);
  }

  const speedFactor = TROOP_SPEED_FACTOR[squad.troopType] ?? 1.0;
  const marchSpeed = Math.round(minSpeed * speedFactor);
  const siegeFactor = TROOP_SIEGE_BONUS[squad.troopType] ?? 1.0;
  const siegeValue = Math.round(rawSiege * siegeFactor);

  const sameFactionBonusLabel =
    members.length === 3 && factions.size === 1
      ? `${Array.from(factions)[0]} 진영 결속 (+10%)`
      : null;

  return {
    memberCount: members.length,
    totalCost,
    maxCost,
    costExceeded: totalCost > maxCost,
    marchSpeed,
    siegeValue,
    sameFactionBonusLabel,
  };
}
