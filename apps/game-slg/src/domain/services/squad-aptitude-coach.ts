/**
 * 부대 병종 적성(S/A/B/C) 코칭 & 최적 병종 추천 SSOT (`squad-aptitude-coach.ts`)
 * - 《삼국지: 전략판 / 천하결전》 초보 실수 1위("S적성 장수를 C적성 병종으로 출진")를 편성 단계에서 원천 차단
 * - 순수 TypeScript 도메인 서비스
 */
import type { PlayerGeneralEntity } from "../entities/game-models";
import {
  getAptitudeMultiplier,
  TROOP_LABELS,
  type AptitudeRank,
  type TroopType,
} from "../value-objects/troop-type";

const FIELD_TROOPS: ReadonlyArray<TroopType> = ["CAVALRY", "SHIELD", "ARCHER", "SPEAR"];

export interface SquadGeneralAptitudeItem {
  readonly name: string;
  readonly rank: AptitudeRank;
  readonly multiplier: number;
}

export interface SquadTroopAptitudeReport {
  readonly currentTroop: TroopType;
  readonly avgEfficiencyPct: number;
  readonly items: ReadonlyArray<SquadGeneralAptitudeItem>;
  readonly lowAptitudeNames: ReadonlyArray<string>;
  readonly isSiegeMode: boolean;
  readonly bestFieldTroop: TroopType;
  readonly bestFieldAvgPct: number;
  readonly shouldSuggestSwitch: boolean;
  readonly statusLabel: string;
}

function normalizeRank(raw: string | undefined): AptitudeRank {
  if (raw === "S" || raw === "A" || raw === "B" || raw === "C") return raw;
  return "A";
}

function calcAvgPct(
  generals: ReadonlyArray<PlayerGeneralEntity>,
  troop: TroopType
): number {
  if (generals.length === 0) return 100;
  let sum = 0;
  for (const pg of generals) {
    sum += getAptitudeMultiplier(normalizeRank(pg.general.aptitudes[troop]));
  }
  return Math.round((sum / generals.length) * 100);
}

/** 현재 편성 장수들의 병종 적성 효율과 최적 야전 병종 전환 제안을 산출 */
export function evaluateSquadTroopAptitude(params: {
  readonly slotGenerals: ReadonlyArray<PlayerGeneralEntity | null>;
  readonly currentTroop: TroopType;
}): SquadTroopAptitudeReport {
  const filled = params.slotGenerals.filter((g): g is PlayerGeneralEntity => Boolean(g));
  const { currentTroop } = params;

  if (filled.length === 0) {
    return {
      currentTroop,
      avgEfficiencyPct: 100,
      items: [],
      lowAptitudeNames: [],
      isSiegeMode: currentTroop === "SIEGE",
      bestFieldTroop: "SPEAR",
      bestFieldAvgPct: 100,
      shouldSuggestSwitch: false,
      statusLabel: "장수를 배치하면 병종 적성 효율이 자동 계산됩니다.",
    };
  }

  const items: SquadGeneralAptitudeItem[] = filled.map((pg) => {
    const rank = normalizeRank(pg.general.aptitudes[currentTroop]);
    return {
      name: pg.general.name,
      rank,
      multiplier: getAptitudeMultiplier(rank),
    };
  });

  const avgEfficiencyPct = calcAvgPct(filled, currentTroop);
  const lowAptitudeNames = items
    .filter((i) => i.rank === "B" || i.rank === "C")
    .map((i) => `${i.name}(${i.rank})`);

  let bestFieldTroop: TroopType = FIELD_TROOPS[0]!;
  let bestFieldAvgPct = -1;
  for (const t of FIELD_TROOPS) {
    const pct = calcAvgPct(filled, t);
    if (pct > bestFieldAvgPct) {
      bestFieldAvgPct = pct;
      bestFieldTroop = t;
    }
  }

  const isSiegeMode = currentTroop === "SIEGE";
  const shouldSuggestSwitch =
    !isSiegeMode &&
    bestFieldTroop !== currentTroop &&
    bestFieldAvgPct - avgEfficiencyPct >= 5 &&
    lowAptitudeNames.length > 0;

  const rankChain = items.map((i) => i.rank).join("/");
  let statusLabel: string;
  if (isSiegeMode) {
    statusLabel = `공성 병기 특화 편성 · 성벽 파괴 2.2× (적성 ${rankChain} · 평균 ${avgEfficiencyPct}%)`;
  } else if (shouldSuggestSwitch) {
    statusLabel = `적성 손실 감지 (${TROOP_LABELS[currentTroop]} 평균 ${avgEfficiencyPct}% · 저적성: ${lowAptitudeNames.join(", ")})`;
  } else {
    statusLabel = `${TROOP_LABELS[currentTroop]} 적성 최적 (${rankChain} · 평균 ${avgEfficiencyPct}%)`;
  }

  return {
    currentTroop,
    avgEfficiencyPct,
    items,
    lowAptitudeNames,
    isSiegeMode,
    bestFieldTroop,
    bestFieldAvgPct,
    shouldSuggestSwitch,
    statusLabel,
  };
}
