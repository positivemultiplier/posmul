import {
  validateSquadCommonTactics,
  type CommonTacticValidationResult,
} from "./common-tactics-v3";
import {
  resolveLanePositionCombatBuff,
  type LanePositionCombatBuffSpec,
  type StrategicLanePosition,
} from "./faction-lane-buff.service";
import {
  createProtagonistV3Spec,
  getGeneralV3ByCode,
  type AwakeningBranch,
  type GeneralV3Spec,
  type MechanismTagV3,
} from "./roster-30-generals-v3";
import {
  evaluateActiveSquadItemSets,
  validateDualEquipmentLoadout,
  type DualEquipmentValidationResult,
  type ProtagonistKeystoneCode,
} from "./synergy-items-v3";

/**
 * 3인 부대 코스트 상한(18코) · 태그 공명 6종 · 역사 인연 6종 · 3라인 전장 버프 통합 판정
 * - 정본 근거: 06_시너지_아이템과_무장_30인_3라인_매트릭스.md (2절 · 5절)
 */

export const DEFAULT_SQUAD_COST_CAP = 18;
export const EXPANDED_SQUAD_COST_CAP = 19;

export interface SquadMemberV3Input {
  readonly generalCode: string;
  readonly awakening: AwakeningBranch;
  readonly level?: number;
  readonly bonusMight?: number;
  readonly bonusIntellect?: number;
  readonly bonusLeadership?: number;
  readonly bonusSpeed?: number;
  readonly itemCodes?: readonly string[];
  /** 07번 정본: 무장당 공용 일반전법 최대 2슬롯 */
  readonly commonTacticIds?: readonly string[];
  readonly isProtagonist?: boolean;
  readonly keystone?: ProtagonistKeystoneCode | null;
}

export interface SquadCostValidation {
  readonly valid: boolean;
  readonly totalCost: number;
  readonly maxCostCap: number;
  readonly reason: string;
}

export type TagResonanceCodeV3 =
  | "ELEMENTAL_2_PLUS_1" // [원소 2+1 공명]
  | "STREAK_BATTERY" // [연참 배터리 공명]
  | "IRON_FORTRESS" // [철벽 요새 공명]
  | "VENOM_PLAGUE" // [침독 역병 공명]
  | "GUERRILLA_STEALTH" // [유격 은신 공명]
  | "GIANT_SLAYER"; // [거인 사냥 공명]

export interface TagResonanceBonusV3 {
  readonly code: TagResonanceCodeV3;
  readonly title: string;
  readonly description: string;
  readonly explosionDamageBonus: number;
  readonly onKillTeamRecoverRatio: number;
  readonly earlyDamageReductionBonus: number;
  readonly dotPerDebuffBonus: number;
  readonly openingEvasionBonus: number;
  readonly critDamageBonus: number;
  readonly antiUnrivaledTrueBonus: number;
}

export type HistoricalBondCodeV3 =
  | "PEACH_GARDEN" // 도원결의 (유비·관우·장비)
  | "RED_CLIFF_FIRE" // 적벽화공 (주유·육손·황개)
  | "CHAIN_PLOT" // 연환의 진 (여포·초선·진궁)
  | "WOLONG_FENGCHU" // 와룡봉추 (제갈량·방통·서서)
  | "WEI_IRON_WALL" // 위나라 철벽 (조조·사마의·전위)
  | "CHAOS_VENOM"; // 난세의 독사 (가후·이유·정욱)

export interface HistoricalBondBonusV3 {
  readonly code: HistoricalBondCodeV3;
  readonly title: string;
  readonly membersLabel: string;
  readonly description: string;
  readonly fireStormBonusVsShield: number;
  readonly openingCritFirstHit: boolean;
  readonly activeRateBonus: number;
  readonly damageShareBonus: number;
  readonly cleanseResistRate: number;
  readonly lethalCounterAndUnyielding: boolean;
}

export interface SquadCompositionV3Result {
  readonly resolvedGenerals: readonly GeneralV3Spec[];
  readonly costCheck: SquadCostValidation;
  readonly equipmentCheck: DualEquipmentValidationResult;
  readonly commonTacticsCheck: CommonTacticValidationResult;
  readonly activeSquadSets: readonly ("STREAK_BANNER" | "PLAGUE_CENSER" | "GIANT_HUNTER_MARK")[];
  readonly tagResonances: readonly TagResonanceBonusV3[];
  readonly historicalBonds: readonly HistoricalBondBonusV3[];
  readonly laneBuff: LanePositionCombatBuffSpec | null;
}

export function resolveMemberGeneralSpec(member: SquadMemberV3Input): GeneralV3Spec | null {
  if (member.isProtagonist || member.generalCode === "PROTAGONIST") {
    return createProtagonistV3Spec(member.keystone ?? "BLOOD_PACT");
  }
  return getGeneralV3ByCode(member.generalCode);
}

/** 부대 총 코스트 상한 검증 (기본 18코스트, 특수 연구 확장 시 최대 19코스트) */
export function validateSquadCostCap(
  members: ReadonlyArray<SquadMemberV3Input>,
  maxCostCap: number = DEFAULT_SQUAD_COST_CAP
): SquadCostValidation {
  if (members.length === 0 || members.length > 3) {
    return {
      valid: false,
      totalCost: 0,
      maxCostCap,
      reason: `부대는 1~3인으로 편성해야 합니다. (현재 ${members.length}인)`,
    };
  }
  const seen = new Set<string>();
  let totalCost = 0;
  for (const m of members) {
    const spec = resolveMemberGeneralSpec(m);
    if (!spec) {
      return {
        valid: false,
        totalCost,
        maxCostCap,
        reason: `알 수 없는 무장 코드입니다: ${m.generalCode}`,
      };
    }
    if (seen.has(spec.code)) {
      return {
        valid: false,
        totalCost,
        maxCostCap,
        reason: `동일 무장(${spec.name})을 중복 편성할 수 없습니다.`,
      };
    }
    seen.add(spec.code);
    totalCost += spec.cost;
  }

  if (totalCost > maxCostCap) {
    return {
      valid: false,
      totalCost,
      maxCostCap,
      reason: `부대 총 코스트 상한(${maxCostCap}코)을 초과했습니다. (현재 ${totalCost}코)`,
    };
  }

  return {
    valid: true,
    totalCost,
    maxCostCap,
    reason: `부대 코스트 적합 (${totalCost}/${maxCostCap}코)`,
  };
}

function countTag(generals: ReadonlyArray<GeneralV3Spec>, tag: MechanismTagV3): number {
  return generals.filter((g) => g.tags.includes(tag)).length;
}

/** 메커니즘 태그 공명 6종 판정 (역사 인연 없이도 자유 조합 가능) */
export function evaluateTagResonancesV3(
  generals: ReadonlyArray<GeneralV3Spec>
): TagResonanceBonusV3[] {
  const active: TagResonanceBonusV3[] = [];
  if (generals.length < 3) return active;

  // 1. [원소 2+1 공명]: 표식 배달 2 + 원소 폭파 1 (중복 태그 허용하되 총 3인 협업 충족)
  const markCount = countTag(generals, "MARK_DELIVERY");
  const detonatorCount = countTag(generals, "ELEMENTAL_DETONATOR");
  if (markCount >= 2 && detonatorCount >= 1) {
    active.push({
      code: "ELEMENTAL_2_PLUS_1",
      title: "[원소 2+1 공명]",
      description: "표식 배달 2 + 폭파 1: 원소폭발 피해 +25% & 폭발 시 쿨타임 -1턴",
      explosionDamageBonus: 0.25,
      onKillTeamRecoverRatio: 0,
      earlyDamageReductionBonus: 0,
      dotPerDebuffBonus: 0,
      openingEvasionBonus: 0,
      critDamageBonus: 0,
      antiUnrivaledTrueBonus: 0,
    });
  }

  // 2. [연참 배터리 공명]: 주력 캐리 1 + 버프/보호 2
  const carryCount = countTag(generals, "STREAK_CARRY");
  const buffProtectCount = countTag(generals, "BUFF_PROTECT");
  if (carryCount >= 1 && buffProtectCount >= 2) {
    active.push({
      code: "STREAK_BATTERY",
      title: "[연참 배터리 공명]",
      description: "주력 캐리 1 + 버프/보호 2: 캐리가 적 사출 시 부대 전원 부상병 15% 회수",
      explosionDamageBonus: 0,
      onKillTeamRecoverRatio: 0.15,
      earlyDamageReductionBonus: 0,
      dotPerDebuffBonus: 0,
      openingEvasionBonus: 0,
      critDamageBonus: 0,
      antiUnrivaledTrueBonus: 0,
    });
  }

  // 3. [철벽 요새 공명]: 방패/탱커 2 + 지원 1
  const tankCount = countTag(generals, "SHIELD_TANK");
  const supportCount = countTag(generals, "SUPPORT_SUSTAIN");
  if (tankCount >= 2 && supportCount >= 1) {
    active.push({
      code: "IRON_FORTRESS",
      title: "[철벽 요새 공명]",
      description: "방패/탱커 2 + 지원 1: 1~3턴 아군 전체 피해감소 +12% & 보강 효율 +20%",
      explosionDamageBonus: 0,
      onKillTeamRecoverRatio: 0,
      earlyDamageReductionBonus: 0.12,
      dotPerDebuffBonus: 0,
      openingEvasionBonus: 0,
      critDamageBonus: 0,
      antiUnrivaledTrueBonus: 0,
    });
  }

  // 4. [침독 역병 공명]: DOT/저주 2 + 촉매(표식/폭파) 1
  const dotCount = countTag(generals, "DOT_CURSE");
  const catalystCount = generals.filter(
    (g) => g.tags.includes("MARK_DELIVERY") || g.tags.includes("ELEMENTAL_DETONATOR")
  ).length;
  if (dotCount >= 2 && catalystCount >= 1) {
    active.push({
      code: "VENOM_PLAGUE",
      title: "[침독 역병 공명]",
      description: "DOT/저주 2 + 촉매 1: 적 디버프 1종당 받는 지속피해 +8%(최대 +40%)",
      explosionDamageBonus: 0,
      onKillTeamRecoverRatio: 0,
      earlyDamageReductionBonus: 0,
      dotPerDebuffBonus: 0.08,
      openingEvasionBonus: 0,
      critDamageBonus: 0,
      antiUnrivaledTrueBonus: 0,
    });
  }

  // 5. [유격 은신 공명]: 선공 90↑ 2 + 은신/회피 1
  const fastCount = generals.filter((g) => g.stats.speed >= 90).length;
  const stealthCount = countTag(generals, "STEALTH_EVADE");
  if (fastCount >= 2 && stealthCount >= 1) {
    active.push({
      code: "GUERRILLA_STEALTH",
      title: "[유격 은신 공명]",
      description: "선공 90↑ 2 + 은신/회피 1: 전투 1턴 부대 전원 회피 +15% & 치명타 피해 +20%",
      explosionDamageBonus: 0,
      onKillTeamRecoverRatio: 0,
      earlyDamageReductionBonus: 0,
      dotPerDebuffBonus: 0,
      openingEvasionBonus: 0.15,
      critDamageBonus: 0.2,
      antiUnrivaledTrueBonus: 0,
    });
  }

  // 6. [거인 사냥 공명]: 강탈/반사 2 + 처형 1
  const stripCount = countTag(generals, "STRIP_REFLECT");
  const execCount = countTag(generals, "EXECUTOR");
  if (stripCount >= 2 && execCount >= 1) {
    active.push({
      code: "GIANT_SLAYER",
      title: "[거인 사냥 공명]",
      description: "강탈/반사 2 + 처형 1: 상대 천하무쌍 또는 버프 3개↑ 대상에게 고정피해 +30%",
      explosionDamageBonus: 0,
      onKillTeamRecoverRatio: 0,
      earlyDamageReductionBonus: 0,
      dotPerDebuffBonus: 0,
      openingEvasionBonus: 0,
      critDamageBonus: 0,
      antiUnrivaledTrueBonus: 0.3,
    });
  }

  return active;
}

/** 06번 문서 2절 대표 역사 인연 6종 판정 */
export function evaluateHistoricalBondsV3(
  generalCodes: ReadonlyArray<string>
): HistoricalBondBonusV3[] {
  const codes = new Set(generalCodes);
  const bonds: HistoricalBondBonusV3[] = [];

  if (codes.has("LIU_BEI") && codes.has("GUAN_YU") && codes.has("ZHANG_FEI")) {
    bonds.push({
      code: "PEACH_GARDEN",
      title: "도원결의",
      membersLabel: "유비·관우·장비",
      description: "1명이 치명상 입을 때 나머지 2명이 즉시 반격 + 1회 불굴",
      fireStormBonusVsShield: 0,
      openingCritFirstHit: false,
      activeRateBonus: 0,
      damageShareBonus: 0,
      cleanseResistRate: 0,
      lethalCounterAndUnyielding: true,
    });
  }

  if (codes.has("ZHOU_YU") && codes.has("LU_XUN") && codes.has("HUANG_GAI")) {
    bonds.push({
      code: "RED_CLIFF_FIRE",
      title: "적벽화공",
      membersLabel: "주유·육손·황개",
      description: "화염폭풍 발동 시 공성 NPC·방패병 대상 추가 피해 +30%",
      fireStormBonusVsShield: 0.3,
      openingCritFirstHit: false,
      activeRateBonus: 0,
      damageShareBonus: 0,
      cleanseResistRate: 0,
      lethalCounterAndUnyielding: false,
    });
  }

  if (codes.has("LU_BU") && codes.has("DIAO_CHAN") && (codes.has("CHEN_GONG") || codes.has("GUO_JIA"))) {
    bonds.push({
      code: "CHAIN_PLOT",
      title: "연환의 진",
      membersLabel: "여포·초선·(진궁/곽가)",
      description: "여포 첫 평타 확정 치명타 + 적 주장 취약 1턴 연장",
      fireStormBonusVsShield: 0,
      openingCritFirstHit: true,
      activeRateBonus: 0,
      damageShareBonus: 0,
      cleanseResistRate: 0,
      lethalCounterAndUnyielding: false,
    });
  }

  if (codes.has("ZHUGE_LIANG") && codes.has("PANG_TONG") && codes.has("XU_SHU")) {
    bonds.push({
      code: "WOLONG_FENGCHU",
      title: "와룡봉추",
      membersLabel: "제갈량·방통·서서",
      description: "매 턴 아군 책략 액티브 발동률 +10% & 표식 지속 +1턴",
      fireStormBonusVsShield: 0,
      openingCritFirstHit: false,
      activeRateBonus: 0.1,
      damageShareBonus: 0,
      cleanseResistRate: 0,
      lethalCounterAndUnyielding: false,
    });
  }

  if (codes.has("CAO_CAO") && codes.has("SIMA_YI") && codes.has("DIAN_WEI")) {
    bonds.push({
      code: "WEI_IRON_WALL",
      title: "위나라 철벽",
      membersLabel: "조조·사마의·전위",
      description: "1~4턴 아군 전체 피해분담 효율 +20%",
      fireStormBonusVsShield: 0,
      openingCritFirstHit: false,
      activeRateBonus: 0,
      damageShareBonus: 0.2,
      cleanseResistRate: 0,
      lethalCounterAndUnyielding: false,
    });
  }

  if (codes.has("JIA_XU") && codes.has("LI_RU") && codes.has("CHENG_YU")) {
    bonds.push({
      code: "CHAOS_VENOM",
      title: "난세의 독사",
      membersLabel: "가후·이유·정욱",
      description: "적 정화 시 35% 확률로 저항(정화 불가)",
      fireStormBonusVsShield: 0,
      openingCritFirstHit: false,
      activeRateBonus: 0,
      damageShareBonus: 0,
      cleanseResistRate: 0.35,
      lethalCounterAndUnyielding: false,
    });
  }

  return bonds;
}

/** 부대 편성 종합 검증 (18코스트 · 장비 이원화 · 세트 · 태그 공명 6종 · 역사 인연 6종 · 3라인 버프) */
export function evaluateSquadCompositionV3(params: {
  readonly members: ReadonlyArray<SquadMemberV3Input>;
  readonly lanePosition?: StrategicLanePosition | null;
  readonly maxCostCap?: number;
}): SquadCompositionV3Result {
  const resolvedGenerals = params.members
    .map(resolveMemberGeneralSpec)
    .filter((g): g is GeneralV3Spec => g !== null);

  const costCheck = validateSquadCostCap(params.members, params.maxCostCap ?? DEFAULT_SQUAD_COST_CAP);
  const equipmentCheck = validateDualEquipmentLoadout(
    params.members.map((m, idx) => ({
      name: resolvedGenerals[idx]?.name ?? m.generalCode,
      isProtagonist: Boolean(m.isProtagonist || m.generalCode === "PROTAGONIST"),
      itemCodes: m.itemCodes ?? [],
      keystone: m.keystone ?? null,
    }))
  );
  const commonTacticsCheck = validateSquadCommonTactics(
    params.members.map((m, idx) => ({
      name: resolvedGenerals[idx]?.name ?? m.generalCode,
      commonTacticIds: m.commonTacticIds ?? [],
    }))
  );
  const activeSquadSets = evaluateActiveSquadItemSets(
    params.members.map((m) => ({ itemCodes: m.itemCodes ?? [] }))
  );
  const tagResonances = evaluateTagResonancesV3(resolvedGenerals);
  const historicalBonds = evaluateHistoricalBondsV3(resolvedGenerals.map((g) => g.code));
  const laneBuff = resolveLanePositionCombatBuff(params.lanePosition);

  return {
    resolvedGenerals,
    costCheck,
    equipmentCheck,
    commonTacticsCheck,
    activeSquadSets,
    tagResonances,
    historicalBonds,
    laneBuff,
  };
}
