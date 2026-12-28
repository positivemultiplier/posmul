import type { GeneralEntity } from "../entities/game-models";
import type {
  AllocatedGeneralStats,
  OfficialStatKey,
} from "./cheongyeol-combat-depth";
import { getGeneralBuildProfile } from "./general-build-guide";

export interface GeneralStatRecommendation {
  readonly primaryStat: OfficialStatKey;
  readonly secondaryStat: OfficialStatKey | null;
  readonly primaryLabel: string;
  readonly rationale: string;
  readonly recommendedAllocation: AllocatedGeneralStats;
}

const STAT_KEY_LABELS: Readonly<Record<OfficialStatKey, string>> = {
  FORCE: "무력",
  INTELLIGENCE: "지력",
  COMMAND: "통솔",
  INITIATIVE: "선공",
};

/**
 * 무장의 정석 계열(general-build-guide)과 기본 능력치를 기반으로
 * 최적 주 스탯과 자유 포인트 100% 자동 배분안을 계산하는 순수 도메인 SSOT.
 */
export function recommendGeneralStatAllocation(
  general: Pick<
    GeneralEntity,
    "code" | "name" | "might" | "intellect" | "leadership" | "speed" | "skillType"
  >,
  totalPoints: number
): GeneralStatRecommendation {
  const safeTotal = Math.max(0, Math.floor(totalPoints));
  const profile = getGeneralBuildProfile(general as GeneralEntity);

  let primaryStat: OfficialStatKey = "FORCE";
  let secondaryStat: OfficialStatKey | null = null;
  let primaryShare = 1;
  let rationale = "무력 집중 투자로 병기·추격 화력 극대화";

  if (profile.primaryScaling === "MIGHT") {
    primaryStat = "FORCE";
    if (general.speed >= 85) {
      secondaryStat = "INITIATIVE";
      primaryShare = 0.8;
      rationale = "무력 80% + 선공 20% 배분으로 선제 돌격 화력 극대화";
    } else {
      secondaryStat = null;
      primaryShare = 1;
      rationale = "무력 100% 집중 투자로 병기·추격 피해 극대화";
    }
  } else if (profile.primaryScaling === "INTELLECT") {
    primaryStat = "INTELLIGENCE";
    if (general.speed >= 80) {
      secondaryStat = "INITIATIVE";
      primaryShare = 0.8;
      rationale = "지력 80% + 선공 20% 배분으로 제어·책략 선제 발동";
    } else {
      secondaryStat = null;
      primaryShare = 1;
      rationale = "지력 100% 집중 투자로 책략 화력·치유량 극대화";
    }
  } else {
    // SUPPORT 계열: 통솔 vs 지력 중 우위 스탯을 주축(70%)으로 배분
    if (general.leadership >= general.intellect) {
      primaryStat = "COMMAND";
      secondaryStat = "INTELLIGENCE";
      primaryShare = 0.7;
      rationale = "통솔 70% + 지력 30% 배분으로 부대 생존·지휘 안정성 극대화";
    } else {
      primaryStat = "INTELLIGENCE";
      secondaryStat = "COMMAND";
      primaryShare = 0.7;
      rationale = "지력 70% + 통솔 30% 배분으로 치유·책략 방어 시너지 강화";
    }
  }

  const primaryPoints =
    secondaryStat === null ? safeTotal : Math.round(safeTotal * primaryShare);
  const secondaryPoints = Math.max(0, safeTotal - primaryPoints);

  const alloc: Record<OfficialStatKey, number> = {
    FORCE: 0,
    INTELLIGENCE: 0,
    COMMAND: 0,
    INITIATIVE: 0,
  };
  alloc[primaryStat] += primaryPoints;
  if (secondaryStat !== null) {
    alloc[secondaryStat] += secondaryPoints;
  }

  return {
    primaryStat,
    secondaryStat,
    primaryLabel: STAT_KEY_LABELS[primaryStat],
    rationale,
    recommendedAllocation: {
      FORCE: alloc.FORCE,
      INTELLIGENCE: alloc.INTELLIGENCE,
      COMMAND: alloc.COMMAND,
      INITIATIVE: alloc.INITIATIVE,
    },
  };
}
