import type {
  AllianceEntity,
  CityEntity,
  HexTileEntity,
  PlayerEntity,
} from "../entities/game-models";

/**
 * 72시간 3일천하 Macro 도메인 정책 — 시즌 시작 전 라운지·드래프트 · 무과금 역할 우대 랭킹 · 다음 시즌 예고
 */

export type SeasonFactionId = "WEI" | "SHU" | "WU";
export type SeasonRoleId = "VANGUARD" | "ENGINEER" | "LOGISTICS" | "DEFENDER";

export interface SeasonFactionChoice {
  readonly id: SeasonFactionId;
  readonly name: string;
  readonly shortName: string;
  readonly emblemSrc: string;
  readonly colorHex: string;
  readonly motto: string;
  readonly specialty: string;
}

export interface SeasonRoleChoice {
  readonly id: SeasonRoleId;
  readonly name: string;
  readonly badgeLabel: string;
  readonly f2pBoosted: boolean;
  readonly rankingMultiplier: number;
  readonly summary: string;
  readonly dayFocus: string;
}

export interface SeasonLoungeSelection {
  readonly factionId: SeasonFactionId;
  readonly roleId: SeasonRoleId;
  readonly starterGeneralCode: string;
  readonly selectedAtIso: string;
}

export interface SeasonContributionRankRow {
  readonly player: PlayerEntity;
  readonly roleId: SeasonRoleId;
  readonly roleLabel: string;
  readonly f2pBoosted: boolean;
  readonly ownedTiles: number;
  readonly ownedCities: number;
  readonly hallLevel: number;
  readonly combatScore: number;
  readonly engineerRoadScore: number;
  readonly logisticsConvoyScore: number;
  readonly f2pRoleBonusScore: number;
  readonly totalSeasonScore: number;
  readonly alliance: AllianceEntity | null;
}

export interface NextSeasonPreviewSpec {
  readonly nextSeasonNumber: number;
  readonly title: string;
  readonly durationLabel: string;
  readonly themeSummary: string;
  readonly expansionHint: string;
  readonly featuredDonationPool: string;
  readonly preRegisterRewardNote: string;
  readonly basePreRegisteredCount: number;
}

export const SEASON_FACTION_CHOICES: ReadonlyArray<SeasonFactionChoice> = [
  {
    id: "WEI",
    name: "위 · 중원 패도",
    shortName: "위",
    emblemSrc: "/assets/ui/factions/faction-wei.svg",
    colorHex: "#60A5FA",
    motto: "북방 기병의 신속한 관문 장악",
    specialty: "Day 1 관문 돌파 · 기병 돌격 유리",
  },
  {
    id: "SHU",
    name: "촉 · 한실 부흥",
    shortName: "촉",
    emblemSrc: "/assets/ui/factions/faction-shu.svg",
    colorHex: "#34D399",
    motto: "도로 개척과 철벽 호위의 협동 공성",
    specialty: "Day 2 공성병기 운송 · 공병 협동 유리",
  },
  {
    id: "WU",
    name: "오 · 강동 수군",
    shortName: "오",
    emblemSrc: "/assets/ui/factions/faction-wu.svg",
    colorHex: "#F87171",
    motto: "부두 병목 제압과 연참 대첩의 기세",
    specialty: "Day 2~3 연참 돌파 · 1틱 막타 유리",
  },
];

/** B-6 & B-7: 역할 4종 — 공병·운송 무과금 역할 우대(기여도 랭킹 ×1.5 반영) */
export const SEASON_ROLE_CHOICES: ReadonlyArray<SeasonRoleChoice> = [
  {
    id: "VANGUARD",
    name: "주력",
    badgeLabel: "전선 돌파",
    f2pBoosted: false,
    rankingMultiplier: 1.0,
    summary: "관문 쟁탈·연참 대첩·최종 1틱 공방의 최전선 타격 담당",
    dayFocus: "Day 1 관문 쟁탈 · Day 2 연참 대첩 · Day 3 1틱 공방",
  },
  {
    id: "ENGINEER",
    name: "공병",
    badgeLabel: "무과금 우대 ×1.5",
    f2pBoosted: true,
    rankingMultiplier: 1.5,
    summary: "공성 도로 개척·전방 막사 건설 기여도가 시즌 랭킹에 ×1.5배 우대 반영",
    dayFocus: "Day 1 도로 개척·막사 건설 핵심 (무과금 추천)",
  },
  {
    id: "LOGISTICS",
    name: "운송",
    badgeLabel: "무과금 우대 ×1.5",
    f2pBoosted: true,
    rankingMultiplier: 1.5,
    summary: "충차·공성병기 운송 및 병목 호위 기여도가 시즌 랭킹에 ×1.5배 우대 반영",
    dayFocus: "Day 2 공성병기 운송·호위 핵심 (무과금 추천)",
  },
  {
    id: "DEFENDER",
    name: "수비",
    badgeLabel: "수성 보너스 ×1.2",
    f2pBoosted: false,
    rankingMultiplier: 1.2,
    summary: "점령 성채·관문 방어선 유지 및 수성 확정 카운트다운 사수",
    dayFocus: "Day 1~3 관문·성채 수성 확정 방어",
  },
];

export const NEXT_SEASON_PREVIEW: NextSeasonPreviewSpec = {
  nextSeasonNumber: 2,
  title: "시즌 2 · 호로관 72시간 3일천하",
  durationLabel: "72시간 (Day 1 진출 · Day 2 공성 준비 · Day 3 최종 공성)",
  themeSummary: "반동탁 연합 호로관 돌파 · 여포 연참 대첩 · 신규 기부 성채 3곳 개방",
  expansionHint: "시즌 1은 삼국지 정통 로스터 전용 · 차기 시즌 확장 힌트: 추후 시즌에서 타 문명(서방·신화·초원) 영웅 확장 검토 예정",
  featuredDonationPool: "취약계층 아동·어르신 생활·방한 구호물품 3단 기부 성채",
  preRegisterRewardNote: "사전 등록 시 시즌 2 라운지 우선 세력 배정 · 무과금 공병/운송 출발 보급품 지급",
  basePreRegisteredCount: 148,
};

/** A-1: 시즌 1 삼국지 정통 진영(WEI/SHU/WU/QUN) 외 타 문명 무장 노출 차단 필터 */
export const SEASON1_THREE_KINGDOMS_FACTIONS = new Set(["WEI", "SHU", "WU", "QUN"]);

export function filterSeason1ThreeKingdomsGenerals<T extends { readonly faction: string }>(
  generals: ReadonlyArray<T>
): ReadonlyArray<T> {
  return generals.filter((g) => SEASON1_THREE_KINGDOMS_FACTIONS.has(g.faction.toUpperCase()));
}

export function getSeasonRoleSpec(roleId: SeasonRoleId): SeasonRoleChoice {
  return SEASON_ROLE_CHOICES.find((r) => r.id === roleId) ?? SEASON_ROLE_CHOICES[0]!;
}

export interface SeasonRoleCombatBonuses {
  readonly roleId: SeasonRoleId | null;
  readonly offenseMult: number;
  readonly defenseMult: number;
  readonly siegeMult: number;
  readonly lootMult: number;
  readonly extraWoundedRecoveryRatio: number;
  readonly shortBadge: string;
}

/**
 * 4대 시즌 역할(주력·공병·운송·수비) 실전 전투·공성·보급 패시브 SSOT
 * - 서버(world-session.use-cases) · 게스트(guest-local-engine) · 출진 UI가 동일 배율을 공유
 */
export function getSeasonRoleCombatBonuses(
  roleId: SeasonRoleId | null | undefined
): SeasonRoleCombatBonuses {
  switch (roleId) {
    case "VANGUARD":
      return {
        roleId,
        offenseMult: 1.08,
        defenseMult: 1.0,
        siegeMult: 1.0,
        lootMult: 1.0,
        extraWoundedRecoveryRatio: 0,
        shortBadge: "⚔️ 주력: 공격 +8%",
      };
    case "ENGINEER":
      return {
        roleId,
        offenseMult: 1.0,
        defenseMult: 1.0,
        siegeMult: 1.25,
        lootMult: 1.0,
        extraWoundedRecoveryRatio: 0,
        shortBadge: "🧱 공병: 공성 철거 +25%",
      };
    case "LOGISTICS":
      return {
        roleId,
        offenseMult: 1.0,
        defenseMult: 1.0,
        siegeMult: 1.0,
        lootMult: 1.15,
        extraWoundedRecoveryRatio: 0.05,
        shortBadge: "🌾 운송: 자원 +15% · 회수 +5%",
      };
    case "DEFENDER":
      return {
        roleId,
        offenseMult: 1.0,
        defenseMult: 1.1,
        siegeMult: 1.0,
        lootMult: 1.0,
        extraWoundedRecoveryRatio: 0.1,
        shortBadge: "🛡️ 수비: 방어 +10% · 회수 +10%",
      };
    default:
      return {
        roleId: null,
        offenseMult: 1.0,
        defenseMult: 1.0,
        siegeMult: 1.0,
        lootMult: 1.0,
        extraWoundedRecoveryRatio: 0,
        shortBadge: "역할 미지정",
      };
  }
}

export function getSeasonFactionSpec(factionId: SeasonFactionId): SeasonFactionChoice {
  return SEASON_FACTION_CHOICES.find((f) => f.id === factionId) ?? SEASON_FACTION_CHOICES[1]!;
}

/** 타 플레이어(AI 포함)의 결정론적 역할 배정 (공병·운송 무과금 우대 랭킹 비교용) */
export function resolvePlayerSeasonRole(
  playerId: string,
  myPlayerId: string | null,
  mySelectedRole: SeasonRoleId | null
): SeasonRoleId {
  if (myPlayerId && playerId === myPlayerId && mySelectedRole) {
    return mySelectedRole;
  }
  let hash = 0;
  for (let i = 0; i < playerId.length; i++) {
    hash = (hash * 31 + playerId.charCodeAt(i)) >>> 0;
  }
  const order: ReadonlyArray<SeasonRoleId> = ["ENGINEER", "LOGISTICS", "VANGUARD", "DEFENDER"];
  return order[hash % order.length]!;
}

/**
 * B-7 & C-9: 72시간 3일천하 시즌 기여도 랭킹 산출
 * - 전투/영토 점수 + 공병(도로·막사) 기여도 + 운송(충차·호위) 기여도를 모두 집계
 * - 공병·운송 역할 선택 시 무과금 우대 배율(×1.5)로 랭킹 가산점 반영
 */
export function computeSeasonContributionRanking(params: {
  readonly players: ReadonlyArray<PlayerEntity>;
  readonly alliances: ReadonlyArray<AllianceEntity>;
  readonly tiles: ReadonlyArray<HexTileEntity>;
  readonly cities: ReadonlyArray<CityEntity>;
  readonly myPlayerId: string | null;
  readonly mySelectedRole?: SeasonRoleId | null;
  readonly myLoopRoadBuiltCount?: number;
  readonly myLoopConvoyCompleted?: boolean;
}): ReadonlyArray<SeasonContributionRankRow> {
  const allianceById = new Map(params.alliances.map((a) => [a.id, a]));
  const tileCounts = new Map<string, number>();
  const roadCounts = new Map<string, number>();
  const fortCounts = new Map<string, number>();

  for (const t of params.tiles) {
    if (!t.ownerPlayerId) continue;
    tileCounts.set(t.ownerPlayerId, (tileCounts.get(t.ownerPlayerId) ?? 0) + 1);
    if (t.isRoad) {
      roadCounts.set(t.ownerPlayerId, (roadCounts.get(t.ownerPlayerId) ?? 0) + 1);
    }
    if (t.buildingType === "FORT") {
      fortCounts.set(t.ownerPlayerId, (fortCounts.get(t.ownerPlayerId) ?? 0) + 1);
    }
  }

  const cityCounts = new Map<string, number>();
  for (const c of params.cities) {
    if (c.ownerPlayerId) {
      cityCounts.set(c.ownerPlayerId, (cityCounts.get(c.ownerPlayerId) ?? 0) + 1);
    }
  }

  return params.players
    .map((p) => {
      const isMe = params.myPlayerId !== null && p.id === params.myPlayerId;
      const roleId = resolvePlayerSeasonRole(p.id, params.myPlayerId, params.mySelectedRole ?? null);
      const roleSpec = getSeasonRoleSpec(roleId);

      const ownedTiles = tileCounts.get(p.id) ?? 0;
      const ownedCities = cityCounts.get(p.id) ?? 0;
      const hallLevel = p.buildings.hall ?? 1;
      const roadsOwned = (roadCounts.get(p.id) ?? 0) + (isMe ? (params.myLoopRoadBuiltCount ?? 0) : 0);
      const fortsOwned = fortCounts.get(p.id) ?? 0;

      // 기본 전투/영토 점수
      const combatScore = ownedCities * 120 + ownedTiles * 10 + hallLevel * 15;

      // 공병(도로 개척·전방 막사) 기여도
      const baseEngineerPoints = roadsOwned * 35 + fortsOwned * 45 + (roleId === "ENGINEER" ? 90 : 0);
      // 운송(공성병기 운송·호위) 기여도
      const baseLogisticsPoints =
        (isMe && params.myLoopConvoyCompleted ? 140 : 0) +
        (roleId === "LOGISTICS" ? 110 : 0) +
        ownedCities * 40;

      // 무과금 역할 우대 가산점 (공병·운송 선택 시 ×1.5배 우대 = +50% 가산)
      const f2pRoleBonusScore =
        roleId === "ENGINEER"
          ? Math.round(baseEngineerPoints * 0.5)
          : roleId === "LOGISTICS"
            ? Math.round(baseLogisticsPoints * 0.5)
            : roleId === "DEFENDER"
              ? Math.round((ownedCities * 40 + fortsOwned * 30) * 0.2)
              : 0;

      const totalSeasonScore =
        combatScore + baseEngineerPoints + baseLogisticsPoints + f2pRoleBonusScore;

      return {
        player: p,
        roleId,
        roleLabel: roleSpec.name,
        f2pBoosted: roleSpec.f2pBoosted,
        ownedTiles,
        ownedCities,
        hallLevel,
        combatScore,
        engineerRoadScore: baseEngineerPoints,
        logisticsConvoyScore: baseLogisticsPoints,
        f2pRoleBonusScore,
        totalSeasonScore,
        alliance: p.allianceId ? allianceById.get(p.allianceId) ?? null : null,
      };
    })
    .sort((a, b) => b.totalSeasonScore - a.totalSeasonScore || b.ownedTiles - a.ownedTiles);
}
