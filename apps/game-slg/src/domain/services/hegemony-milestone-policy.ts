import type { CityEntity } from "../entities/game-models";

export type HegemonyPhase =
  | "PIONEER_CITIES"
  | "SIEGE_CAPITAL"
  | "CAPITAL_CONQUERED";

export type HegemonyTone = "sky" | "amber" | "emerald";

export interface HegemonyCitySnapshot {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly tier: number;
  readonly ownerPlayerId: string | null;
  readonly ownerAllianceId: string | null;
  readonly status: CityEntity["status"];
}

export interface EndgameHegemonySummary {
  readonly phase: HegemonyPhase;
  readonly alliedCityCount: number;
  readonly totalCityCount: number;
  readonly ownedTileCount: number;
  readonly capitalName: string;
  readonly capitalOwned: boolean;
  readonly badgeLabel: string;
  readonly nextGoalLabel: string;
  readonly tone: HegemonyTone;
}

function isOwnedByPlayerOrAlliance(
  city: HegemonyCitySnapshot,
  playerId: string,
  playerAllianceId: string | null
): boolean {
  if (city.ownerPlayerId === playerId) return true;
  if (playerAllianceId !== null && city.ownerAllianceId === playerAllianceId) {
    return true;
  }
  return false;
}

function findCapitalCity(
  cities: ReadonlyArray<HegemonyCitySnapshot>
): HegemonyCitySnapshot | null {
  const byNameOrCode = cities.find(
    (c) =>
      c.name.includes("낙양") ||
      c.code.toUpperCase().includes("LUOYANG")
  );
  if (byNameOrCode) return byNameOrCode;

  let highest: HegemonyCitySnapshot | null = null;
  for (const city of cities) {
    if (city.tier >= 3 && (!highest || city.tier > highest.tier)) {
      highest = city;
    }
  }
  return highest;
}

/**
 * 5장 개척 마일스톤 완료 이후, 1→2→3존(사예·낙양) 패권 진행 상태를 계산하는 순수 SSOT
 */
export function summarizeEndgameHegemonyProgress(params: {
  readonly playerId: string;
  readonly playerAllianceId: string | null;
  readonly cities: ReadonlyArray<HegemonyCitySnapshot>;
  readonly ownedTileCount: number;
}): EndgameHegemonySummary {
  const { playerId, playerAllianceId, cities, ownedTileCount } = params;
  const totalCityCount = cities.length;
  const alliedCityCount = cities.filter((c) =>
    isOwnedByPlayerOrAlliance(c, playerId, playerAllianceId)
  ).length;

  const capital = findCapitalCity(cities);
  const capitalName = capital?.name ?? "낙양";
  const capitalOwned = Boolean(
    capital && isOwnedByPlayerOrAlliance(capital, playerId, playerAllianceId)
  );

  if (capitalOwned && capital) {
    const isConfirmed = capital.status === "DONATED";
    return {
      phase: "CAPITAL_CONQUERED",
      alliedCityCount,
      totalCityCount,
      ownedTileCount,
      capitalName,
      capitalOwned: true,
      badgeLabel: isConfirmed ? `${capitalName} 제패` : `${capitalName} 수성중`,
      nextGoalLabel: "천하 통일 수성 유지 · 연맹 성채 방어",
      tone: "emerald",
    };
  }

  if (alliedCityCount >= 1) {
    return {
      phase: "SIEGE_CAPITAL",
      alliedCityCount,
      totalCityCount,
      ownedTileCount,
      capitalName,
      capitalOwned: false,
      badgeLabel: `성채 ${alliedCityCount}/${Math.max(1, totalCityCount)}`,
      nextGoalLabel: `사예·${capitalName} 패권 도전`,
      tone: "amber",
    };
  }

  return {
    phase: "PIONEER_CITIES",
    alliedCityCount: 0,
    totalCityCount,
    ownedTileCount,
    capitalName,
    capitalOwned: false,
    badgeLabel: `영토 ${ownedTileCount}칸 · 성채 0`,
    nextGoalLabel: "1~2존 관문·거점 성채 첫 공략",
    tone: "sky",
  };
}
