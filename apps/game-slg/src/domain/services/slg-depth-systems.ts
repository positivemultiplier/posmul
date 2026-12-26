import type {
  AllianceTechKey,
  HexTileEntity,
  OfficerRole,
  PlayerGeneralEntity,
  ScoutReportEntry,
} from "../entities/game-models";
import { HexCoord } from "../value-objects/hex-coord";
import type { TroopType } from "../value-objects/troop-type";
import { resolveAnyTileGarrisonProfile } from "./tile-defender-tiers";

/** 정찰 보고 유효 시간 (24시간) */
export const SCOUT_VALID_MS = 24 * 60 * 60 * 1000;
/** 일일 최대 세금 징수 횟수 */
export const DAILY_TAX_LIMIT = 3;
/** 전법 연성 최대 레벨 */
export const MAX_TACTIC_LEVEL = 10;
/** 장수 각성 최소 레벨 */
export const AWAKEN_MIN_LEVEL = 5;

const SCOUT_TROOPS: ReadonlyArray<TroopType> = ["CAVALRY", "SHIELD", "ARCHER", "SPEAR"];
const DEFENDER_NAMES: ReadonlyArray<string> = [
  "황건 정예대",
  "흑산 유격대",
  "강동 수군초소",
  "서량 철기수비대",
  "형주 강궁대",
  "남만 등갑수비군",
];

/** 특정 병종을 상성으로 압도하는 추천 카운터 병종 반환 (기병>방패>궁병>창병>기병) */
export function getRecommendedCounterTroop(defenderTroop: TroopType): TroopType {
  switch (defenderTroop) {
    case "CAVALRY":
      return "SPEAR";
    case "SHIELD":
      return "CAVALRY";
    case "ARCHER":
      return "SHIELD";
    case "SPEAR":
      return "ARCHER";
    default:
      return "CAVALRY";
  }
}

/** 타일 좌표 + 시즌 ID 기반으로 결정론적 수비군 병종·장수명·난이도 보정 전력·카운터 정보 산출 */
export function generateDeterministicGarrisonInfo(params: {
  readonly seasonId: string;
  readonly tile: HexTileEntity;
  readonly nowIso?: string;
}): ScoutReportEntry {
  const { seasonId, tile, nowIso = new Date().toISOString() } = params;
  let hash = tile.q * 73856093 ^ tile.r * 19349663 ^ tile.resourceLevel * 83492791;
  for (let i = 0; i < seasonId.length; i += 1) {
    hash = ((hash << 5) - hash + seasonId.charCodeAt(i)) | 0;
  }
  const absHash = Math.abs(hash);
  const preset = tile.cityId
    ? null
    : resolveAnyTileGarrisonProfile({ q: tile.q, r: tile.r, resourceLevel: tile.resourceLevel });
  const troopType: TroopType = tile.cityId
    ? "SHIELD"
    : preset?.troopType ?? SCOUT_TROOPS[absHash % SCOUT_TROOPS.length] ?? "SPEAR";
  const defenderName = tile.cityId
    ? "성채 근위 수비군"
    : preset
      ? `Lv.${tile.resourceLevel} ${preset.defenderLineup}`
      : `Lv.${tile.resourceLevel} ${DEFENDER_NAMES[absHash % DEFENDER_NAMES.length] ?? "토지 수비대"}`;
  const scaledPower = preset
    ? Math.max(80, Math.round(tile.garrisonPower * preset.powerModifier))
    : Math.max(80, tile.garrisonPower);

  return {
    troopType,
    defenderName,
    garrisonPower: scaledPower,
    counterTroop: getRecommendedCounterTroop(troopType),
    scoutedAt: nowIso,
  };
}

/** 정찰 보고서가 아직 유효(24시간 이내)한지 검증 */
export function isScoutReportValid(
  entry: ScoutReportEntry | null | undefined,
  nowMs: number = Date.now()
): boolean {
  if (!entry?.scoutedAt) return false;
  const t = new Date(entry.scoutedAt).getTime();
  return Number.isFinite(t) && nowMs - t <= SCOUT_VALID_MS;
}

/** 정찰 완료 + 추천 카운터 병종 출진 시 기습 보너스(+8%) 배수 계산 */
export function getScoutAdvantageMultiplier(params: {
  readonly scoutEntry: ScoutReportEntry | null | undefined;
  readonly attackerTroop: TroopType;
  readonly nowMs?: number;
}): number {
  if (!isScoutReportValid(params.scoutEntry, params.nowMs)) return 1.0;
  if (params.scoutEntry?.counterTroop === params.attackerTroop) return 1.08;
  return 1.03;
}

/** 6대 내정관 관직 메타데이터 */
export interface OfficerRoleSpec {
  readonly role: OfficerRole;
  readonly title: string;
  readonly shortLabel: string;
  readonly effectLabel: string;
  readonly primaryStat: "intellect" | "leadership";
}

export const OFFICER_ROLE_SPECS: ReadonlyArray<OfficerRoleSpec> = [
  { role: "FOOD", title: "대사농 (주정관)", shortLabel: "식량관", effectLabel: "식량 생산량 증폭", primaryStat: "intellect" },
  { role: "WOOD", title: "수형도위 (벌목관)", shortLabel: "목재관", effectLabel: "목재 생산량 증폭", primaryStat: "leadership" },
  { role: "IRON", title: "야철관 (철광관)", shortLabel: "철광관", effectLabel: "철광 생산량 증폭", primaryStat: "leadership" },
  { role: "STONE", title: "장작대장 (석재관)", shortLabel: "석재관", effectLabel: "석재 생산량 증폭", primaryStat: "intellect" },
  { role: "RECRUIT", title: "모병교위 (징병관)", shortLabel: "징병관", effectLabel: "징병 자원 비용 할인", primaryStat: "leadership" },
  { role: "TAX", title: "치속내사 (세무관)", shortLabel: "세무관", effectLabel: "일일 징세 금화 증폭", primaryStat: "intellect" },
];

/** 위임 장수의 능력치·성급·각성 여부 기반 내정 보너스 %(5% ~ 38%) 계산 */
export function calculateOfficerBonusPct(pg: PlayerGeneralEntity | null | undefined): number {
  if (!pg) return 0;
  const intellect = pg.general.intellect + (pg.bonusIntellect ?? 0);
  const leadership = pg.general.leadership + (pg.bonusLeadership ?? 0);
  const baseScore = Math.round((intellect + leadership) / 14);
  const starBonus = Math.max(0, pg.stars - 1) * 2;
  const awakenBonus = pg.isAwakened ? 6 : 0;
  return Math.max(5, Math.min(38, baseScore + starBonus + awakenBonus));
}

/** 징병관 보너스에 따른 징병 비용 할인 배수 (0.65 ~ 1.0) */
export function getRecruitDiscountMultiplier(recruitOfficerPct: number): number {
  return Math.max(0.65, Number((1 - recruitOfficerPct / 100).toFixed(2)));
}

/** 일일 세금 징수 금화 산출 (군왕전 Lv + 세무관 보너스 + 회차 보너스) */
export function calculateDailyTaxGold(params: {
  readonly hallLevel: number;
  readonly taxOfficerBonusPct: number;
  readonly nextAttemptIndex: number; // 1, 2, 3
}): number {
  const base = 240 + Math.max(1, params.hallLevel) * 70 + (params.nextAttemptIndex === 3 ? 120 : 0);
  return Math.round(base * (1 + Math.max(0, params.taxOfficerBonusPct) / 100));
}

/** 전법 연성 강화 비용 (전법점) */
export function getTacticUpgradeCost(currentLevel: number): number {
  return Math.max(1, Math.min(MAX_TACTIC_LEVEL, currentLevel)) * 120;
}

/** 전법 연성 레벨 + 각성 여부에 따른 전투 보너스 계수 */
export function getGeneralAwakenAndTacticBonus(params: {
  readonly isAwakened?: boolean;
  readonly tacticLevel?: number;
}): { readonly statMultiplier: number; readonly tacticRateBonus: number; readonly tacticPowerMultiplier: number } {
  const lv = Math.max(1, Math.min(MAX_TACTIC_LEVEL, params.tacticLevel ?? 1));
  return {
    statMultiplier: params.isAwakened ? 1.12 : 1.0,
    tacticRateBonus: (lv - 1) * 0.015,
    tacticPowerMultiplier: 1 + (lv - 1) * 0.06,
  };
}

/** 연맹 기술 4종 메타데이터 */
export interface AllianceTechSpec {
  readonly key: AllianceTechKey;
  readonly name: string;
  readonly maxLevel: number;
  readonly effectPerLevel: string;
}

export const ALLIANCE_TECH_SPECS: ReadonlyArray<AllianceTechSpec> = [
  { key: "production", name: "둔전 개간", maxLevel: 5, effectPerLevel: "전 자원 생산량 +5%/Lv" },
  { key: "march_speed", name: "천리 급행군", maxLevel: 5, effectPerLevel: "출진 행군 속도 +6%/Lv" },
  { key: "siege", name: "공성 병기학", maxLevel: 5, effectPerLevel: "성채 공성 피해 +8%/Lv" },
  { key: "territory", name: "연맹 강역 확장", maxLevel: 5, effectPerLevel: "연맹원 영토 상한 +2칸/Lv" },
];

export function getAllianceTechNeedExp(currentLevel: number): number {
  return 1500 * (Math.max(0, currentLevel) + 1);
}

export function getAllianceTechBonuses(
  techLevels?: Partial<Record<AllianceTechKey, number>> | null
): {
  readonly productionMultiplier: number;
  readonly marchSpeedMultiplier: number;
  readonly siegeDamageMultiplier: number;
  readonly bonusMaxTiles: number;
} {
  const prod = Math.max(0, Math.min(5, techLevels?.production ?? 0));
  const spd = Math.max(0, Math.min(5, techLevels?.march_speed ?? 0));
  const siege = Math.max(0, Math.min(5, techLevels?.siege ?? 0));
  const terr = Math.max(0, Math.min(5, techLevels?.territory ?? 0));
  return {
    productionMultiplier: 1 + prod * 0.05,
    marchSpeedMultiplier: 1 + spd * 0.06,
    siegeDamageMultiplier: 1 + siege * 0.08,
    bonusMaxTiles: terr * 2,
  };
}

/** 인접 1칸 아군 화살탑 지원(+12% 공격력) & 대상 타일 거마책(+35% 방어력) 계산 */
export function evaluateFieldStructureCombatModifiers(params: {
  readonly allTiles: ReadonlyArray<HexTileEntity>;
  readonly targetTile: HexTileEntity;
  readonly attackerPlayerId: string;
  readonly attackerAllianceId: string | null;
}): { readonly attackerWatchtowerMult: number; readonly defenderBarricadeMult: number } {
  const targetCoord = new HexCoord(params.targetTile.q, params.targetTile.r);
  const hasAdjacentAllyWatchtower = params.allTiles.some((t) => {
    if (t.buildingType !== "WATCHTOWER") return false;
    const isAlly =
      t.ownerPlayerId === params.attackerPlayerId ||
      (params.attackerAllianceId !== null && t.ownerAllianceId === params.attackerAllianceId);
    if (!isAlly) return false;
    const dist = targetCoord.distanceTo(new HexCoord(t.q, t.r));
    return dist === 1;
  });

  const defenderBarricadeMult =
    params.targetTile.buildingType === "BARRICADE"
      ? 1.35
      : params.targetTile.buildingType === "FORT"
        ? 1.15
        : 1.0;

  return {
    attackerWatchtowerMult: hasAdjacentAllyWatchtower ? 1.12 : 1.0,
    defenderBarricadeMult,
  };
}
