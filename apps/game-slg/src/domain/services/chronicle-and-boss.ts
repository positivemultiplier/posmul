import type {
  AllianceEntity,
  CityEntity,
  HexTileEntity,
  WorldBossEntity,
} from "../entities/game-models";

/**
 * 천하대세(World Chronicles) 5챕터 · 중원 맵 보스 · 연맹 공성 집결 도메인 정책
 * 순수 도메인 서비스 (외부 의존성 0)
 */

/** 연맹 집결(Rally) 공격 시 적용되는 합동 전투력 보너스 (+15%) */
export const RALLY_ATTACK_BONUS = 1.15;

export interface ChronicleChapterSpec {
  readonly id: string;
  readonly order: number;
  readonly title: string;
  readonly eraLabel: string;
  readonly goalDesc: string;
  readonly rewardGold: number;
  readonly rewardTacticPoints: number;
  readonly rewardTroops: number;
}

export interface ChronicleEvaluation {
  readonly spec: ChronicleChapterSpec;
  readonly current: number;
  readonly target: number;
  readonly progressText: string;
  readonly completed: boolean;
  readonly claimed: boolean;
  readonly canClaim: boolean;
}

export const WORLD_CHRONICLES: ReadonlyArray<ChronicleChapterSpec> = [
  {
    id: "CH1_YELLOW_TURBAN",
    order: 1,
    title: "황건의 난",
    eraLabel: "제1장 · 황건의 난",
    goalDesc: "서버 총 점령 영토 110칸 달성",
    rewardGold: 400,
    rewardTacticPoints: 200,
    rewardTroops: 0,
  },
  {
    id: "CH2_ANTI_DONGZHUO",
    order: 2,
    title: "반동탁 연합",
    eraLabel: "제2장 · 반동탁 연합",
    goalDesc: "중원 보스 1회 이상 격파 또는 성채 1곳 점령",
    rewardGold: 500,
    rewardTacticPoints: 0,
    rewardTroops: 500,
  },
  {
    id: "CH3_GUANDU",
    order: 3,
    title: "관도대전",
    eraLabel: "제3장 · 관도대전",
    goalDesc: "연맹 1개 이상 창설 및 서버 총 점령 영토 180칸 달성",
    rewardGold: 600,
    rewardTacticPoints: 300,
    rewardTroops: 0,
  },
  {
    id: "CH4_RED_CLIFF",
    order: 4,
    title: "적벽대전",
    eraLabel: "제4장 · 적벽대전",
    goalDesc: "중원 성채 2곳 이상 점령",
    rewardGold: 800,
    rewardTacticPoints: 300,
    rewardTroops: 800,
  },
  {
    id: "CH5_LUOYANG",
    order: 5,
    title: "낙양 쟁패",
    eraLabel: "제5장 · 낙양 쟁패",
    goalDesc: "천하 황성 낙양성 점령",
    rewardGold: 1500,
    rewardTacticPoints: 600,
    rewardTroops: 0,
  },
];

const CHRONICLE_BY_ID: ReadonlyMap<string, ChronicleChapterSpec> = new Map(
  WORLD_CHRONICLES.map((ch) => [ch.id, ch])
);

/** 천하대세 챕터 ID로 명세 조회 (미존재 시 null) */
export function getChronicleById(id: string): ChronicleChapterSpec | null {
  return CHRONICLE_BY_ID.get(id) ?? null;
}

/** 성채가 플레이어/연맹에 점령되었는지 판정 */
function isCityOccupied(city: CityEntity): boolean {
  return (
    city.ownerPlayerId !== null ||
    city.ownerAllianceId !== null ||
    city.status === "HOLDING" ||
    city.status === "DONATED"
  );
}

/** 중원 보스가 격파되었거나 격파 이력이 남아있는지 판정 */
function isBossDefeatedAtLeastOnce(boss: WorldBossEntity): boolean {
  return boss.status === "DEFEATED" || boss.lastKillerName !== null;
}

/**
 * 연맹 집결 합동 병력에 집결 공격 보너스(1.15배)를 반영한 유효 전투 병력 산출
 */
export function getRallyEffectiveTroops(totalTroops: number): number {
  return Math.round(Math.max(0, totalTroops) * RALLY_ATTACK_BONUS);
}

/**
 * 서버 전체 월드 상태 기반 천하대세 5챕터 진행도·완료·보상 수령 가능 여부 평가
 */
export function evaluateChronicles(params: {
  readonly tiles: ReadonlyArray<HexTileEntity>;
  readonly cities: ReadonlyArray<CityEntity>;
  readonly alliances: ReadonlyArray<AllianceEntity>;
  readonly bosses: ReadonlyArray<WorldBossEntity>;
  readonly claimedChronicles: ReadonlyArray<string>;
}): ChronicleEvaluation[] {
  const { tiles, cities, alliances, bosses, claimedChronicles } = params;

  const ownedTileCount = tiles.filter((t) => t.ownerPlayerId !== null).length;
  const occupiedCityCount = cities.filter(isCityOccupied).length;
  const defeatedBossCount = bosses.filter(isBossDefeatedAtLeastOnce).length;
  const allianceCount = alliances.length;
  const luoyangOccupied = cities.some(
    (c) => (c.code === "LUOYANG" || c.name.includes("낙양")) && isCityOccupied(c)
  );
  const claimedSet = new Set(claimedChronicles);

  return WORLD_CHRONICLES.map((spec) => {
    let current = 0;
    let target = 1;
    let progressText = "";
    let completed = false;

    switch (spec.id) {
      case "CH1_YELLOW_TURBAN": {
        current = ownedTileCount;
        target = 110;
        completed = ownedTileCount >= target;
        progressText = `${Math.min(current, target)} / ${target}칸`;
        break;
      }
      case "CH2_ANTI_DONGZHUO": {
        current = defeatedBossCount + occupiedCityCount;
        target = 1;
        completed = defeatedBossCount >= 1 || occupiedCityCount >= 1;
        progressText = completed
          ? `달성 (보스 ${defeatedBossCount} · 성채 ${occupiedCityCount})`
          : `보스 ${defeatedBossCount}/1 또는 성채 ${occupiedCityCount}/1`;
        break;
      }
      case "CH3_GUANDU": {
        current = ownedTileCount;
        target = 180;
        completed = allianceCount >= 1 && ownedTileCount >= target;
        progressText = `영토 ${Math.min(ownedTileCount, target)}/${target}칸 · 연맹 ${Math.min(allianceCount, 1)}/1개`;
        break;
      }
      case "CH4_RED_CLIFF": {
        current = occupiedCityCount;
        target = 2;
        completed = occupiedCityCount >= target;
        progressText = `${Math.min(current, target)} / ${target}성`;
        break;
      }
      case "CH5_LUOYANG": {
        current = luoyangOccupied ? 1 : 0;
        target = 1;
        completed = luoyangOccupied;
        progressText = luoyangOccupied ? "낙양성 점령 (1/1)" : "미점령 (0/1)";
        break;
      }
      default: {
        current = 0;
        target = 1;
        completed = false;
        progressText = "0 / 1";
      }
    }

    const claimed = claimedSet.has(spec.id);
    return {
      spec,
      current,
      target,
      progressText,
      completed,
      claimed,
      canClaim: completed && !claimed,
    };
  });
}
