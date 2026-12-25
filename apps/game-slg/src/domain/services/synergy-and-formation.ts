import type { GeneralEntity, HexTileEntity, PlayerGeneralEntity, SquadEntity } from "../entities/game-models";
import {
  getAptitudeMultiplier,
  getTroopCounterMultiplier,
  TROOP_LABELS,
  type TroopType,
} from "../value-objects/troop-type";
import { getMoraleCombatMultiplier } from "./morale-and-wounded";
import { resolveEffectiveDefenderPower } from "./player-loop-config";

import {
  resolveOfficialFormation,
  type OfficialFormationId,
} from "./cheongyeol-rules";

/** 삼국지 14 / 천하결전 5대 호환 진형 + 공식 8대 진형 매퍼 */
export type FormationType =
  | "BALANCED"
  | "CRANE_WING"
  | "FISH_SCALE"
  | "SQUARE_SHIELD"
  | "SIEGE_RAM";

export const LEGACY_TO_OFFICIAL_FORMATION: Record<FormationType, OfficialFormationId> = {
  BALANCED: "LINE",
  CRANE_WING: "GOOSE",
  FISH_SCALE: "FISH_SCALE",
  SQUARE_SHIELD: "SQUARE",
  SIEGE_RAM: "AWL",
};

export const OFFICIAL_TO_LEGACY_FORMATION: Record<OfficialFormationId, FormationType> = {
  LINE: "BALANCED",
  WINNOW: "CRANE_WING",
  GOOSE: "CRANE_WING",
  SQUARE: "SQUARE_SHIELD",
  AWL: "SIEGE_RAM",
  FISH_SCALE: "FISH_SCALE",
  HOOK: "SQUARE_SHIELD",
  CRESCENT: "SIEGE_RAM",
};

export function evaluateOfficialFormationCombatMult(officialId: OfficialFormationId): {
  readonly offenseMult: number;
  readonly defenseMult: number;
} {
  const f = resolveOfficialFormation(officialId);
  const offenseBonusPct =
    f.frontDamageDealtBonusPct * (f.frontCount / 3) +
    f.backDamageDealtBonusPct * (f.backCount / 3) +
    f.backComboRateBonusPct * 0.25 * (f.backCount / 3) +
    f.backCritAndStrategyBonusPct * 0.6 * (f.backCount / 3);
  const defenseBonusPct =
    f.frontDamageTakenReductionPct * (f.frontCount / 3) +
    f.backDamageTakenReductionPct * (f.backCount / 3) +
    f.frontDodgeBonusPct * 0.85 * (f.frontCount / 3) +
    f.frontCommandBonus * 0.35 * (f.frontCount / 3);
  return {
    offenseMult: Number((1 + offenseBonusPct / 100).toFixed(3)),
    defenseMult: Number((1 + defenseBonusPct / 100).toFixed(3)),
  };
}

export interface FormationSpec {
  readonly id: FormationType;
  readonly name: string;
  readonly summary: string;
  readonly offenseMult: number;
  readonly defenseMult: number;
  readonly siegeMult: number;
}

export const FORMATION_SPECS: Record<FormationType, FormationSpec> = {
  BALANCED: {
    id: "BALANCED",
    name: "일자진",
    summary: "전열이 받는 피해 8% 감소 (피격률 33/34/33%)",
    offenseMult: 1.0,
    defenseMult: 1.0,
    siegeMult: 1.0,
  },
  CRANE_WING: {
    id: "CRANE_WING",
    name: "안형진",
    summary: "전열 통솔 +20 · 후열 주는 피해 +15%",
    offenseMult: 1.12,
    defenseMult: 1.05,
    siegeMult: 1.0,
  },
  FISH_SCALE: {
    id: "FISH_SCALE",
    name: "어린진",
    summary: "전열 피신 +12% · 후열 회심/묘격 +8%",
    offenseMult: 1.12,
    defenseMult: 1.04,
    siegeMult: 0.98,
  },
  SQUARE_SHIELD: {
    id: "SQUARE_SHIELD",
    name: "방원진",
    summary: "전열 받는 피해 -5% · 후열 연타율 +40%",
    offenseMult: 1.08,
    defenseMult: 1.1,
    siegeMult: 0.95,
  },
  SIEGE_RAM: {
    id: "SIEGE_RAM",
    name: "추행진",
    summary: "전열 주는 피해 +16% · 후열 받는 피해 -5%",
    offenseMult: 1.14,
    defenseMult: 1.03,
    siegeMult: 1.24,
  },
};

export type SynergyCategory = "FULL_SQUAD" | "FACTION" | "BOND" | "TACTICAL" | "ROLE";

export interface ActiveSynergyBonus {
  readonly id: string;
  readonly category: SynergyCategory;
  readonly title: string;
  readonly description: string;
  readonly offenseBonus: number;
  readonly defenseBonus: number;
  readonly skillRateBonus: number;
  readonly siegeBonus: number;
}

export type GeneralRoleCode = "STRIKER" | "FIRE_MAGE" | "CONTROLLER" | "TANK_HEALER";

export interface GeneralRoleBadge {
  readonly code: GeneralRoleCode;
  readonly label: string;
  readonly shortLabel: string;
  readonly toneClass: string;
}

const FACTION_NAMES: Record<GeneralEntity["faction"], string> = {
  WEI: "위(魏)",
  SHU: "촉(蜀)",
  WU: "오(吳)",
  QUN: "군웅(群)",
};

const FIRE_GENERAL_CODES = new Set(["ZHOU_YU", "LU_XUN", "HUANG_GAI", "ZHANG_JIAO", "YUAN_SHAO"]);
const CONTROL_GENERAL_CODES = new Set([
  "ZHUGE_LIANG",
  "SIMA_YI",
  "GUO_JIA",
  "DIAO_CHAN",
  "JIA_XU",
  "PANG_TONG",
  "CHEN_GONG",
  "GUAN_YU",
  "ZHANG_FEI",
  "ZHANG_LIAO",
]);
const TANK_HEALER_CODES = new Set([
  "LIU_BEI",
  "HUA_TUO",
  "DA_QIAO",
  "XIAO_QIAO",
  "CAO_CAO",
  "ZHAO_YUN",
  "XIAHOU_DUN",
  "XU_CHU",
  "DIAN_WEI",
  "CAO_REN",
  "SUN_QUAN",
  "TAISHI_CI",
]);

/** 3인 1부대 역할 분담 분류 (딜러 · 화공책사 · 제어/방해 · 탱커/치유 지휘관) */
export function classifyGeneralRole(general: GeneralEntity): GeneralRoleBadge {
  if (FIRE_GENERAL_CODES.has(general.code)) {
    return {
      code: "FIRE_MAGE",
      label: "🔥 화공 Setup",
      shortLabel: "화공",
      toneClass: "border-orange-400/60 bg-orange-950/75 text-orange-200",
    };
  }
  if (TANK_HEALER_CODES.has(general.code) || general.skillType === "COMMAND") {
    return {
      code: "TANK_HEALER",
      label: "🛡️ 철벽·치유",
      shortLabel: "탱/힐",
      toneClass: "border-emerald-400/60 bg-emerald-950/75 text-emerald-200",
    };
  }
  if (CONTROL_GENERAL_CODES.has(general.code) && general.intellect >= general.might - 8) {
    return {
      code: "CONTROLLER",
      label: "⚡ 제어·책사",
      shortLabel: "제어",
      toneClass: "border-purple-400/60 bg-purple-950/75 text-purple-200",
    };
  }
  return {
    code: "STRIKER",
    label: "⚔️ 메인 딜러",
    shortLabel: "딜러",
    toneClass: "border-amber-400/60 bg-amber-950/75 text-amber-200",
  };
}

/**
 * 3인 1부대 종합 시너지 계산 (순수 도메인 서비스 · Combat Lead 정본)
 * 1. 3인 완편성 지휘 보너스 (주장+부장1+부장2 전원 배치)
 * 2. 국가 시너지 (동일 국가 3인 +10%/+10%, 2인 동맹 결속 +4%/+4%)
 * 3. 역사 영웅 인연 12종 (주장·부장 조합)
 * 4. 3인 전술 아키타입 조합 시너지 (화공 연쇄 / 제압 속공 / 철벽 불사 / 쌍검 돌격)
 * 5. 역할 분담 삼각 편성 (딜러 + 제어/화공 + 탱커/치유)
 */
export function evaluateSquadSynergies(
  generals: ReadonlyArray<GeneralEntity>,
  extraTactics?: ReadonlyArray<string>
): ActiveSynergyBonus[] {
  const bonuses: ActiveSynergyBonus[] = [];
  if (generals.length === 0) return bonuses;

  const codes = new Set(generals.map((g) => g.code));
  const tacticSet = new Set(extraTactics ?? []);

  // 1. 3인 완편성 지휘 보너스 (주장 1인 단독 운용보다 3인 1부대가 명확히 강력하도록 설계)
  if (generals.length >= 3) {
    bonuses.push({
      id: "FULL_SQUAD_3",
      category: "FULL_SQUAD",
      title: "👑 3인 완편성 지휘",
      description: "주장·부장1·부장2 전원 편성 · 3인 협공 활성화 · 공격 +6%, 방어 +6%, 전법률 +2%",
      offenseBonus: 0.06,
      defenseBonus: 0.06,
      skillRateBonus: 0.02,
      siegeBonus: 0.05,
    });
  }

  // 2. 국가 시너지 (3인 동일 국가 +10%/+10%, 2인 동일 국가 +4%/+4%)
  const factionCounts = new Map<GeneralEntity["faction"], number>();
  for (const g of generals) {
    factionCounts.set(g.faction, (factionCounts.get(g.faction) ?? 0) + 1);
  }
  const topFaction = Array.from(factionCounts.entries()).sort((a, b) => b[1] - a[1])[0];
  if (topFaction && topFaction[1] >= 3) {
    const f = topFaction[0];
    bonuses.push({
      id: `FACTION_${f}`,
      category: "FACTION",
      title: `${FACTION_NAMES[f]} 국가 시너지`,
      description: `동일 국가 3장수 편성 · 공격 +10%, 방어 +10%, 공성 +5%`,
      offenseBonus: 0.1,
      defenseBonus: 0.1,
      skillRateBonus: 0.02,
      siegeBonus: 0.05,
    });
  } else if (topFaction && topFaction[1] === 2) {
    const f = topFaction[0];
    bonuses.push({
      id: `FACTION_DUO_${f}`,
      category: "FACTION",
      title: `${FACTION_NAMES[f]} 동맹 결속`,
      description: `동일 국가 2장수 협공 · 공격 +4%, 방어 +4% (1인 추가 시 국가 시너지 승급)`,
      offenseBonus: 0.04,
      defenseBonus: 0.04,
      skillRateBonus: 0.01,
      siegeBonus: 0.02,
    });
  }

  // 3. 역사 영웅 인연 12종
  if (codes.has("LIU_BEI") && codes.has("GUAN_YU") && codes.has("ZHANG_FEI")) {
    bonuses.push({
      id: "BOND_PEACH_GARDEN",
      category: "BOND",
      title: "도원결의",
      description: "유비·관우·장비 · 공격 +15%, 방어 +10%, 전법률 +5%",
      offenseBonus: 0.15,
      defenseBonus: 0.1,
      skillRateBonus: 0.05,
      siegeBonus: 0.08,
    });
  } else {
    const fiveTigers = ["GUAN_YU", "ZHANG_FEI", "ZHAO_YUN", "MA_CHAO", "HUANG_ZHONG"].filter((c) =>
      codes.has(c)
    );
    if (fiveTigers.length >= 2) {
      bonuses.push({
        id: "BOND_FIVE_TIGERS",
        category: "BOND",
        title: "오호대장군",
        description: "촉한 맹장 2인+ · 공격 +12%, 방어 +4%, 전법률 +4%",
        offenseBonus: 0.12,
        defenseBonus: 0.04,
        skillRateBonus: 0.04,
        siegeBonus: 0.05,
      });
    }
  }

  const weiCore = [
    "CAO_CAO",
    "ZHANG_LIAO",
    "XIAHOU_DUN",
    "SIMA_YI",
    "GUO_JIA",
    "XU_CHU",
    "DIAN_WEI",
    "CAO_REN",
  ].filter((c) => codes.has(c));
  if (weiCore.length >= 2) {
    bonuses.push({
      id: "BOND_WEI_HEGEMONY",
      category: "BOND",
      title: "위국 패업",
      description: "조조군 핵심 2인+ · 공격 +8%, 방어 +12%, 전법률 +3%",
      offenseBonus: 0.08,
      defenseBonus: 0.12,
      skillRateBonus: 0.03,
      siegeBonus: 0.05,
    });
  }

  const wuCore = [
    "SUN_QUAN",
    "ZHOU_YU",
    "GAN_NING",
    "TAISHI_CI",
    "LU_XUN",
    "SUN_SHANGXIANG",
    "HUANG_GAI",
    "SUN_JIAN",
  ].filter((c) => codes.has(c));
  if (wuCore.length >= 2) {
    bonuses.push({
      id: "BOND_RED_CLIFF",
      category: "BOND",
      title: "강동 적벽의 영웅",
      description: "동오 명장 2인+ · 공격 +10%, 방어 +5%, 전법률 +6%",
      offenseBonus: 0.1,
      defenseBonus: 0.05,
      skillRateBonus: 0.06,
      siegeBonus: 0.06,
    });
  }

  if (codes.has("LU_BU") && (codes.has("DIAO_CHAN") || codes.has("CHEN_GONG") || codes.has("DONG_ZHUO"))) {
    bonuses.push({
      id: "BOND_LU_BU_UNRIVALED",
      category: "BOND",
      title: "천하무쌍 연환",
      description: "여포 인연 조합 · 공격 +16%, 전법률 +5%, 공성 +10%",
      offenseBonus: 0.16,
      defenseBonus: 0,
      skillRateBonus: 0.05,
      siegeBonus: 0.1,
    });
  }

  const strategists = ["ZHUGE_LIANG", "ZHOU_YU", "SIMA_YI", "GUO_JIA", "PANG_TONG", "JIA_XU"].filter((c) =>
    codes.has(c)
  );
  if (strategists.length >= 2) {
    bonuses.push({
      id: "BOND_GRAND_STRATEGISTS",
      category: "BOND",
      title: "천하 제일 책사전",
      description: "일류 책사 2인+ 조합 · 공격 +8%, 방어 +10%, 전법률 +8%",
      offenseBonus: 0.08,
      defenseBonus: 0.1,
      skillRateBonus: 0.08,
      siegeBonus: 0.08,
    });
  }

  const fireTrio = ["ZHOU_YU", "LU_XUN", "HUANG_GAI", "ZHUGE_LIANG"].filter((c) => codes.has(c));
  if (fireTrio.length >= 2 && (codes.has("ZHOU_YU") || codes.has("LU_XUN"))) {
    bonuses.push({
      id: "BOND_RED_CLIFF_FIRE",
      category: "BOND",
      title: "적벽 화공삼걸",
      description: "화공 주역 2인+ · 화공 연계 공격 +11%, 전법률 +5%",
      offenseBonus: 0.11,
      defenseBonus: 0.02,
      skillRateBonus: 0.05,
      siegeBonus: 0.06,
    });
  }

  if (codes.has("CAO_CAO") && (codes.has("XU_CHU") || codes.has("DIAN_WEI") || codes.has("CAO_REN"))) {
    bonuses.push({
      id: "BOND_TIGER_GUARD",
      category: "BOND",
      title: "호위 철벽진",
      description: "조조 + 호위 무장 · 방어 +14%, 전법률 +3%",
      offenseBonus: 0.04,
      defenseBonus: 0.14,
      skillRateBonus: 0.03,
      siegeBonus: 0.03,
    });
  }

  const beauties = ["DA_QIAO", "XIAO_QIAO", "SUN_SHANGXIANG", "DIAO_CHAN"].filter((c) => codes.has(c));
  if (beauties.length >= 2) {
    bonuses.push({
      id: "BOND_TWO_QIAO",
      category: "BOND",
      title: "난세 가인 결속",
      description: "여걸·가인 2인+ · 방어 +8%, 전법률 +7%",
      offenseBonus: 0.05,
      defenseBonus: 0.08,
      skillRateBonus: 0.07,
      siegeBonus: 0.02,
    });
  }

  const warlords = ["ZHANG_JIAO", "DONG_ZHUO", "YUAN_SHAO", "LU_BU"].filter((c) => codes.has(c));
  if (warlords.length >= 2) {
    bonuses.push({
      id: "BOND_WARLORDS",
      category: "BOND",
      title: "군웅할거 패권",
      description: "난세 군웅 2인+ · 공격 +11%, 공성 +8%",
      offenseBonus: 0.11,
      defenseBonus: 0.03,
      skillRateBonus: 0.03,
      siegeBonus: 0.08,
    });
  }

  if ((codes.has("HUA_TUO") || codes.has("LIU_BEI")) && generals.some((g) => g.might >= 88)) {
    bonuses.push({
      id: "BOND_MEDIC_VANGUARD",
      category: "BOND",
      title: "인덕·신의 보좌",
      description: "치유 지휘관 + 맹장 조합 · 방어 +9%, 유지력 강화",
      offenseBonus: 0.05,
      defenseBonus: 0.09,
      skillRateBonus: 0.03,
      siegeBonus: 0.02,
    });
  }

  // 4. 3인 전술 아키타입 조합 시너지 (부장 간 상태이상·스킬 콤보!)
  const fireCount =
    generals.filter((g) => FIRE_GENERAL_CODES.has(g.code)).length +
    (["적벽 동남풍", "맹렬한 화염", "황천 뇌법", "사세 화공진", "응시 후발계"].some((t) => tacticSet.has(t)) ? 1 : 0);
  if (fireCount >= 2 && generals.length >= 2) {
    bonuses.push({
      id: "TACTICAL_BURN_CHAIN",
      category: "TACTICAL",
      title: "🔥 화공 연쇄진",
      description: "연소 Setup+Payoff 2인+ 편성 · 화공 폭발 공격 +12%, 전법률 +6%",
      offenseBonus: 0.12,
      defenseBonus: 0.02,
      skillRateBonus: 0.06,
      siegeBonus: 0.06,
    });
  }

  const controlCount = generals.filter((g) => CONTROL_GENERAL_CODES.has(g.code)).length;
  if (controlCount >= 2 && generals.length >= 2) {
    bonuses.push({
      id: "TACTICAL_CONTROL_BLITZ",
      category: "TACTICAL",
      title: "⚡ 제압·추격 속공진",
      description: "무장해제·혼란 제어 2인+ 협공 · 공격 +10%, 전법률 +5%",
      offenseBonus: 0.1,
      defenseBonus: 0.04,
      skillRateBonus: 0.05,
      siegeBonus: 0.04,
    });
  }

  const tankHealCount = generals.filter((g) => TANK_HEALER_CODES.has(g.code)).length;
  if (tankHealCount >= 2 && generals.length >= 2) {
    bonuses.push({
      id: "TACTICAL_IRON_WALL",
      category: "TACTICAL",
      title: "🛡️ 철벽·재생 불사진",
      description: "보호막·재생 2인+ 협공 · 방어 +13%, 연전 유지력 대폭 상승",
      offenseBonus: 0.03,
      defenseBonus: 0.13,
      skillRateBonus: 0.03,
      siegeBonus: 0.03,
    });
  }

  const vanguardCount = generals.filter((g) => g.might >= 86).length;
  if (vanguardCount >= 2 && generals.length >= 2) {
    bonuses.push({
      id: "TACTICAL_VANGUARD_RUSH",
      category: "TACTICAL",
      title: "⚔️ 쌍맹장 돌파진",
      description: "무력 86+ 맹장 2인+ 협공 · 돌파 공격 +10%, 공성 +7%",
      offenseBonus: 0.1,
      defenseBonus: 0.02,
      skillRateBonus: 0.02,
      siegeBonus: 0.07,
    });
  }

  // 5. 3인 역할 분담 삼각 편성 (딜러 + 제어/화공 + 탱/힐)
  if (generals.length >= 3) {
    const roles = new Set(generals.map((g) => classifyGeneralRole(g).code));
    const hasCarry = roles.has("STRIKER") || roles.has("FIRE_MAGE");
    const hasUtility = roles.has("CONTROLLER") || roles.has("FIRE_MAGE");
    const hasSustain = roles.has("TANK_HEALER");
    if (roles.size >= 3 || (hasCarry && hasUtility && hasSustain)) {
      bonuses.push({
        id: "ROLE_TRIANGLE_BALANCE",
        category: "ROLE",
        title: "⚖️ 삼각 균형편성",
        description: "딜러·제어/화공·철벽/치유 3역할 분담 · 공격 +8%, 방어 +8%, 전법률 +4%",
        offenseBonus: 0.08,
        defenseBonus: 0.08,
        skillRateBonus: 0.04,
        siegeBonus: 0.04,
      });
    }
  }

  return bonuses;
}

export interface SquadSynergyTotals {
  readonly offensePct: number;
  readonly defensePct: number;
  readonly skillRatePct: number;
  readonly siegePct: number;
}

export function summarizeSquadSynergyTotals(
  bonuses: ReadonlyArray<ActiveSynergyBonus>
): SquadSynergyTotals {
  return {
    offensePct: Math.round(bonuses.reduce((acc, b) => acc + b.offenseBonus, 0) * 100),
    defensePct: Math.round(bonuses.reduce((acc, b) => acc + b.defenseBonus, 0) * 100),
    skillRatePct: Math.round(bonuses.reduce((acc, b) => acc + b.skillRateBonus, 0) * 100),
    siegePct: Math.round(bonuses.reduce((acc, b) => acc + b.siegeBonus, 0) * 100),
  };
}

export interface MissingSynergyHint {
  readonly candidatePgId: string;
  readonly candidateName: string;
  readonly unlockedTitle: string;
  readonly bonusSummary: string;
  readonly targetSlotIdx: 0 | 1 | 2;
}

/**
 * 현재 부대 편성 기준으로 "이 무장을 부장에 넣으면 새 시너지가 열린다!" 실시간 덱 빌딩 코칭 산출
 */
export function suggestMissingSynergyHints(params: {
  readonly slotGenerals: ReadonlyArray<PlayerGeneralEntity | null>;
  readonly ownedGenerals: ReadonlyArray<PlayerGeneralEntity>;
}): MissingSynergyHint[] {
  const currentMembers = params.slotGenerals.filter((pg): pg is PlayerGeneralEntity => Boolean(pg));
  const currentIds = new Set(currentMembers.map((pg) => pg.id));
  const currentSynergyIds = new Set(
    evaluateSquadSynergies(currentMembers.map((m) => m.general)).map((s) => s.id)
  );

  // 빈 슬롯이 있으면 그 슬롯 우선, 꽉 찼으면 부장2(idx 2) 교체 시뮬레이션
  const emptyIdx = params.slotGenerals.findIndex((s) => !s);
  const targetSlotIdx = (emptyIdx >= 0 ? emptyIdx : 2) as 0 | 1 | 2;

  const hints: Array<MissingSynergyHint & { score: number }> = [];
  for (const cand of params.ownedGenerals) {
    if (currentIds.has(cand.id)) continue;
    const simulated = [...params.slotGenerals];
    simulated[targetSlotIdx] = cand;
    const simGenerals = simulated
      .filter((pg): pg is PlayerGeneralEntity => Boolean(pg))
      .map((pg) => pg.general);
    const nextSynergies = evaluateSquadSynergies(simGenerals);
    const newlyUnlocked = nextSynergies.filter(
      (s) => !currentSynergyIds.has(s.id) && s.category !== "FULL_SQUAD"
    );
    if (newlyUnlocked.length === 0) continue;

    // 가장 가치 높은 신규 시너지 1개 선정
    newlyUnlocked.sort(
      (a, b) =>
        b.offenseBonus + b.defenseBonus + b.skillRateBonus - (a.offenseBonus + a.defenseBonus + a.skillRateBonus)
    );
    const best = newlyUnlocked[0]!;
    const score = newlyUnlocked.reduce(
      (acc, s) => acc + s.offenseBonus * 100 + s.defenseBonus * 90 + s.skillRateBonus * 120,
      0
    );
    hints.push({
      candidatePgId: cand.id,
      candidateName: cand.general.name,
      unlockedTitle: best.title,
      bonusSummary: `공 +${Math.round(best.offenseBonus * 100)}% · 방 +${Math.round(best.defenseBonus * 100)}%`,
      targetSlotIdx,
      score,
    });
  }

  hints.sort((a, b) => b.score - a.score);
  return hints.slice(0, 3).map(({ score: _s, ...rest }) => rest);
}

export interface RecommendedSquadResult {
  readonly commanderPgId: string;
  readonly vice1PgId: string;
  readonly vice2PgId: string;
  readonly bestTroopType: TroopType;
  readonly synergies: ReadonlyArray<ActiveSynergyBonus>;
}

/**
 * 보유 무장 중 시너지 점수(국가+역사인연+전술아키타입+삼각역할) + 병종적성 + 스탯이 가장 높은
 * 정통 3인 1부대 최적 조합을 자동 계산!
 */
export function recommendBestSynergySquad(params: {
  readonly ownedGenerals: ReadonlyArray<PlayerGeneralEntity>;
  readonly preferredTroop: TroopType;
  readonly presetMode?: "PIONEER" | "BLITZ" | "SIEGE";
  readonly penalizePgIds?: ReadonlySet<string>;
}): RecommendedSquadResult | null {
  if (params.ownedGenerals.length === 0) return null;

  const mode = params.presetMode ?? "PIONEER";
  const penalize = params.penalizePgIds;

  // 상위 후보 최대 12명 추출 (프리셋별 특화 스탯 반영 · 연산량 최대 220조합 → 1ms 미만)
  const candidates = [...params.ownedGenerals]
    .sort((a, b) => {
      const scoreOf = (m: PlayerGeneralEntity) => {
        const base = m.general.rarity * 40 + m.level * 4;
        if (mode === "BLITZ") {
          return base + m.general.speed * 2.1 + m.general.might * 1.15 + getAptitudeMultiplier(m.general.aptitudes.CAVALRY ?? "B") * 65;
        }
        if (mode === "SIEGE") {
          return (
            base +
            m.general.leadership * 1.65 +
            m.general.intellect * 0.95 +
            Math.max(
              getAptitudeMultiplier(m.general.aptitudes.SIEGE ?? "B"),
              getAptitudeMultiplier(m.general.aptitudes.SHIELD ?? "B")
            ) *
              65
          );
        }
        return base + m.general.might + m.general.intellect + m.general.leadership;
      };
      return scoreOf(b) - scoreOf(a);
    })
    .slice(0, 12);

  if (candidates.length < 3) {
    const trio = [candidates[0] ?? null, candidates[1] ?? null, candidates[2] ?? null];
    const picked = trio.filter((pg): pg is PlayerGeneralEntity => Boolean(pg));
    return {
      commanderPgId: trio[0]?.id ?? "",
      vice1PgId: trio[1]?.id ?? "",
      vice2PgId: trio[2]?.id ?? "",
      bestTroopType: params.preferredTroop,
      synergies: evaluateSquadSynergies(picked.map((p) => p.general)),
    };
  }

  const troopTypes: TroopType[] = mode === "SIEGE" ? ["SIEGE", "SHIELD", "ARCHER", "SPEAR"] : ["CAVALRY", "SHIELD", "ARCHER", "SPEAR"];
  let bestScore = -1e9;
  let bestTrio: [PlayerGeneralEntity, PlayerGeneralEntity, PlayerGeneralEntity] = [
    candidates[0]!,
    candidates[1]!,
    candidates[2]!,
  ];
  let bestTroop: TroopType = params.preferredTroop;
  let bestSynergies: ActiveSynergyBonus[] = [];

  for (let i = 0; i < candidates.length - 2; i++) {
    for (let j = i + 1; j < candidates.length - 1; j++) {
      for (let k = j + 1; k < candidates.length; k++) {
        const trio: [PlayerGeneralEntity, PlayerGeneralEntity, PlayerGeneralEntity] = [
          candidates[i]!,
          candidates[j]!,
          candidates[k]!,
        ];
        const gens = trio.map((m) => m.general);
        const syns = evaluateSquadSynergies(gens);
        const synScore = syns.reduce(
          (acc, s) => acc + s.offenseBonus * 320 + s.defenseBonus * 260 + s.skillRateBonus * 380,
          0
        );
        const basePower = trio.reduce((acc, m) => {
          const common = m.general.rarity * 25 + m.level * 3;
          if (mode === "BLITZ") {
            return acc + common + m.general.speed * 1.9 + m.general.might * 1.05 + m.general.leadership * 0.35;
          }
          if (mode === "SIEGE") {
            return acc + common + m.general.leadership * 1.45 + m.general.intellect * 0.9 + m.general.might * 0.55;
          }
          return acc + common + Math.max(m.general.might, m.general.intellect) + m.general.leadership * 0.6;
        }, 0);

        // 이 3인 조합에 가장 적성이 높은 병종 선택
        let localBestTroop: TroopType = params.preferredTroop;
        let localBestApt = -1;
        for (const t of troopTypes) {
          const aptSum = trio.reduce((acc, m) => acc + getAptitudeMultiplier(m.general.aptitudes[t] ?? "B"), 0);
          const preferBonus = t === params.preferredTroop ? (mode === "PIONEER" ? 0.12 : 0.35) : 0;
          if (aptSum + preferBonus > localBestApt) {
            localBestApt = aptSum + preferBonus;
            localBestTroop = t;
          }
        }

        // 4명 이상 보유 시 프리셋 간 중복 편성 패널티로 용도별 뚜렷한 덱 차별화
        const overlapCount = penalize ? trio.filter((m) => penalize.has(m.id)).length : 0;
        const diversityPenalty = overlapCount >= 3 ? 220 : overlapCount * 55;

        const totalScore = basePower * (localBestApt / 3) + synScore - diversityPenalty;
        if (totalScore > bestScore) {
          bestScore = totalScore;
          bestTrio = trio;
          bestTroop = localBestTroop;
          bestSynergies = syns;
        }
      }
    }
  }

  // 주장 자리에는 통솔+최고주스탯이 가장 높은 장수(또는 3군주: 유비/조조/손권)를 우선 배치
  const sortedTrio = [...bestTrio].sort((a, b) => {
    const monarchA = a.general.code === "LIU_BEI" || a.general.code === "CAO_CAO" || a.general.code === "SUN_QUAN" ? 30 : 0;
    const monarchB = b.general.code === "LIU_BEI" || b.general.code === "CAO_CAO" || b.general.code === "SUN_QUAN" ? 30 : 0;
    const scoreA = monarchA + Math.max(a.general.might, a.general.intellect) + a.general.leadership + a.level * 2;
    const scoreB = monarchB + Math.max(b.general.might, b.general.intellect) + b.general.leadership + b.level * 2;
    return scoreB - scoreA;
  });

  return {
    commanderPgId: sortedTrio[0]!.id,
    vice1PgId: sortedTrio[1]!.id,
    vice2PgId: sortedTrio[2]!.id,
    bestTroopType: bestTroop,
    synergies: bestSynergies,
  };
}

/** B-7 단일 출처 전력 분해: 화면 표기 · 승률 · 예상 손실 · 전투 정산이 모두 동일한 합계 하나만 사용 */
export interface SquadPowerBreakdown {
  readonly troopsPower: number;
  readonly generalBonus: number;
  readonly tacticSynergyBonus: number;
  readonly totalPower: number;
}

/** 19차 #9 수비 측 전력 분해: 아군 총전력과 같은 기준으로 병력/시설/보정 비교 */
export interface DefenderPowerBreakdown {
  readonly baseTroops: number;
  readonly facilityBonus: number;
  readonly terrainGeneralBonus: number;
  readonly totalPower: number;
  readonly facilityLabel: string;
}

export interface ScoutEstimateResult {
  readonly winRatePercent: number;
  readonly verdict: "OVERWHELMING" | "FAVORABLE" | "EVEN" | "RISKY";
  readonly verdictTierLabel: "압승" | "우세" | "호각" | "열세";
  readonly label: string;
  readonly activeSynergies: ActiveSynergyBonus[];
  readonly effectiveAttackPower: number;
  readonly effectiveDefenderPower: number;
  readonly breakdown: SquadPowerBreakdown;
  readonly defenderBreakdown: DefenderPowerBreakdown;
  readonly attackerTroopType: TroopType;
  readonly defenderTroopType: TroopType;
  readonly powerBeforeCounter: number;
  readonly powerAfterCounter: number;
  readonly troopCounterMultiplier: number;
  readonly counterReason: string;
  readonly morale: number;
  readonly moraleMultiplier: number;
  readonly moraleImpactSummary: string;
}

/** 19차 #9: 수비 전력(resolveEffectiveDefenderPower 단일 총합)을 병력/시설/지형·수비장 보정으로 투명 분해 */
export function resolveDefenderPowerBreakdown(
  targetTile: HexTileEntity,
  targetCity?: { readonly garrisonPower: number } | null
): DefenderPowerBreakdown {
  const totalPower = resolveEffectiveDefenderPower(targetTile, targetCity);
  const facilityRate = targetCity
    ? 0.15
    : targetTile.terrain === "PASS"
      ? 0.1
      : targetTile.buildingType === "FORT" || targetTile.buildingType === "BARRICADE"
        ? 0.08
        : 0;
  const terrainRate = targetTile.resourceLevel >= 5 ? 0.1 : 0.06;
  const facilityBonus = Math.round(totalPower * facilityRate);
  const terrainGeneralBonus = Math.round(totalPower * terrainRate);
  const baseTroops = Math.max(1, totalPower - facilityBonus - terrainGeneralBonus);
  const facilityLabel = targetCity
    ? "성벽 방어시설"
    : targetTile.terrain === "PASS"
      ? "관문 요새"
      : targetTile.buildingType === "FORT"
        ? "방어 막사"
        : "시설 없음";
  return {
    baseTroops,
    facilityBonus,
    terrainGeneralBonus,
    totalPower,
    facilityLabel,
  };
}

function pickKoParticle(word: string, withBatchim: string, withoutBatchim: string): string {
  const trimmed = word.trim();
  if (!trimmed) return withBatchim;
  const code = trimmed.charCodeAt(trimmed.length - 1);
  if (code >= 0xac00 && code <= 0xd7a3) {
    return (code - 0xac00) % 28 !== 0 ? withBatchim : withoutBatchim;
  }
  return withBatchim;
}

function describeTroopCounterReason(attacker: TroopType, defender: TroopType, mult: number): string {
  const atkLabel = TROOP_LABELS[attacker] ?? attacker;
  const defLabel = TROOP_LABELS[defender] ?? defender;
  if (mult > 1.01) {
    return `${atkLabel}${pickKoParticle(atkLabel, "이", "가")} ${defLabel}에 유리 (상성 우세 ×${mult.toFixed(2)})`;
  }
  if (mult < 0.99) {
    return `${defLabel}${pickKoParticle(defLabel, "이", "가")} ${atkLabel}${pickKoParticle(atkLabel, "을", "를")} 카운터 (상성 불리 ×${mult.toFixed(2)})`;
  }
  return `${atkLabel} vs ${defLabel} 무상성 (×1.00)`;
}

/**
 * B-7 단일 출처 부대 전력 분해(1,000 스케일 정합):
 * - 병력 전력 = 실제 병력(squad.troopsCount)
 * - 무장 보정 = 레벨·스탯·병종적성·인원 수 보정 (병력의 0 ~ +25% 상한)
 * - 전법·진형·시너지 보정 = 장착 전법·진형·국가/인연 보정 (병력의 -5% ~ +20% 상한)
 * - 총합 전력 = troopsPower + generalBonus + tacticSynergyBonus (과도한 3배 뻥튀기 원천 차단!)
 */
export function calculateEffectiveSquadPower(params: {
  readonly squad: Pick<SquadEntity, "troopsCount" | "troopType" | "formation">;
  readonly squadGenerals: ReadonlyArray<PlayerGeneralEntity>;
}): {
  readonly effectivePower: number;
  readonly breakdown: SquadPowerBreakdown;
  readonly synergies: ActiveSynergyBonus[];
  readonly qualityMultiplier: number;
} {
  const { squad, squadGenerals } = params;
  const troopsPower = Math.max(1, Math.round(squad.troopsCount));
  const generals = squadGenerals.map((pg) => pg.general);
  const tactics = squadGenerals.flatMap((pg) =>
    [pg.equippedTactic1, pg.equippedTactic2].filter((t): t is string => Boolean(t))
  );
  const synergies = evaluateSquadSynergies(generals, tactics);
  const formation = FORMATION_SPECS[squad.formation ?? "BALANCED"];

  // 1) 무장 보정 (0% ~ +25%)
  let generalBonusRate = 0;
  if (squadGenerals.length > 0) {
    let qualitySum = 0;
    for (const pg of squadGenerals) {
      const apt = getAptitudeMultiplier(pg.general.aptitudes[squad.troopType] ?? "B");
      const lvNorm = Math.min(30, Math.max(1, pg.level)) / 30;
      const statNorm =
        (Math.max(
          pg.general.might + (pg.bonusMight ?? 0),
          pg.general.intellect + (pg.bonusIntellect ?? 0)
        ) +
          pg.general.leadership +
          (pg.bonusLeadership ?? 0)) /
        200;
      qualitySum += Math.max(0.5, statNorm * apt * (0.75 + lvNorm * 0.25));
    }
    const avgQ = qualitySum / squadGenerals.length;
    const memberStep = squadGenerals.length >= 3 ? 0.08 : squadGenerals.length === 2 ? 0.04 : 0.01;
    generalBonusRate = Math.max(0, Math.min(0.25, (avgQ - 0.65) * 0.24 + memberStep));
  }
  const generalBonus = Math.round(troopsPower * generalBonusRate);

  // 2) 전법·진형·시너지 보정 (-5% ~ +20%)
  const synAvg =
    synergies.reduce((acc, s) => acc + (s.offenseBonus + s.defenseBonus) / 2, 0);
  const formDelta = (formation.offenseMult + formation.defenseMult) / 2 - 1;
  const tacticSlotBonus = Math.min(0.06, tactics.length * 0.015);
  const tacticSynergyRate = Math.max(-0.05, Math.min(0.2, synAvg * 0.6 + formDelta + tacticSlotBonus));
  const tacticSynergyBonus = Math.round(troopsPower * tacticSynergyRate);

  const totalPower = Math.max(1, troopsPower + generalBonus + tacticSynergyBonus);
  const qualityMultiplier = Number((totalPower / troopsPower).toFixed(3));
  const breakdown: SquadPowerBreakdown = {
    troopsPower,
    generalBonus,
    tacticSynergyBonus,
    totalPower,
  };
  return { effectivePower: totalPower, breakdown, synergies, qualityMultiplier };
}

/** 출진 전 정찰/승률 예측 계산 (19차 #6~#11: 승률·구간·수비분해·상성이유·사기배율 단일 출처!) */
export function estimateBattleOdds(params: {
  readonly squad: SquadEntity;
  readonly squadGenerals: ReadonlyArray<PlayerGeneralEntity>;
  readonly targetTile: HexTileEntity;
  readonly targetCity?: { readonly garrisonPower: number } | null;
  readonly morale?: number;
  readonly defenderTroopType?: TroopType;
}): ScoutEstimateResult {
  const { squad, squadGenerals, targetTile, targetCity = null, morale = 100, defenderTroopType } = params;
  const power = calculateEffectiveSquadPower({ squad, squadGenerals });

  const defTroop: TroopType = defenderTroopType ?? (targetTile.cityId ? "SHIELD" : "SPEAR");
  const counter = getTroopCounterMultiplier(squad.troopType, defTroop);
  const powerBeforeCounter = power.breakdown.totalPower;
  const powerAfterCounter = Math.max(1, Math.round(powerBeforeCounter * counter));
  const clampedMorale = Math.max(40, Math.min(100, Math.round(morale)));
  const moraleMultiplier = getMoraleCombatMultiplier(clampedMorale);
  const effectiveAttackPower = Math.max(1, Math.round(powerAfterCounter * moraleMultiplier));

  const defenderBreakdown = resolveDefenderPowerBreakdown(targetTile, targetCity);
  const effectiveDefenderPower = defenderBreakdown.totalPower;
  const counterReason = describeTroopCounterReason(squad.troopType, defTroop, counter);
  const moraleImpactSummary =
    clampedMorale >= 100
      ? `사기 100% (×1.00) — 전투력 페널티 없음 (실제 정산 동일 적용)`
      : `사기 ${clampedMorale}% (×${moraleMultiplier.toFixed(2)}) — 장거리 행군 사기 저하로 공격·방어력 ${Math.round((1 - moraleMultiplier) * 100)}% 감소 (실제 정산 동일 적용)`;

  // B-5 단일 승률 공식: 전력비 1.00 = 55%, 1.25 = 75%, 1.45+ = 85%+ (실제 전투 우세 판정과 100% 연동)
  const powerRatio = effectiveAttackPower / Math.max(1, effectiveDefenderPower);
  const rawWinPct =
    powerRatio >= 1.0
      ? 55 + Math.min(41, (powerRatio - 1.0) * 65)
      : 55 - Math.min(47, (1.0 - powerRatio) * 95);
  const winRatePercent = Math.max(8, Math.min(96, Math.round(rawWinPct)));

  const common = {
    winRatePercent,
    activeSynergies: power.synergies,
    effectiveAttackPower,
    effectiveDefenderPower,
    breakdown: power.breakdown,
    defenderBreakdown,
    attackerTroopType: squad.troopType,
    defenderTroopType: defTroop,
    powerBeforeCounter,
    powerAfterCounter,
    troopCounterMultiplier: counter,
    counterReason,
    morale: clampedMorale,
    moraleMultiplier,
    moraleImpactSummary,
  };

  if (winRatePercent >= 80) {
    return { ...common, verdict: "OVERWHELMING", verdictTierLabel: "압승", label: "압승 예상" };
  }
  if (winRatePercent >= 62) {
    return { ...common, verdict: "FAVORABLE", verdictTierLabel: "우세", label: "우세 예상" };
  }
  if (winRatePercent >= 45) {
    return { ...common, verdict: "EVEN", verdictTierLabel: "호각", label: "호각 접전" };
  }
  return { ...common, verdict: "RISKY", verdictTierLabel: "열세", label: "열세 · 보강 권장" };
}

// ── v3 3인 부대 18코스트 상한 · 태그 공명 6종 · 역사 인연 6종 · 3라인 전장 버프 통합 ──
export {
  DEFAULT_SQUAD_COST_CAP,
  evaluateHistoricalBondsV3,
  evaluateSquadCompositionV3,
  evaluateTagResonancesV3,
  EXPANDED_SQUAD_COST_CAP,
  resolveMemberGeneralSpec,
  validateSquadCostCap,
  type HistoricalBondBonusV3,
  type HistoricalBondCodeV3,
  type SquadCompositionV3Result,
  type SquadCostValidation,
  type SquadMemberV3Input,
  type TagResonanceBonusV3,
  type TagResonanceCodeV3,
} from "./squad-composition-v3";
