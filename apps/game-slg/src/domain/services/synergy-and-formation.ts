import type { GeneralEntity, HexTileEntity, PlayerGeneralEntity, SquadEntity } from "../entities/game-models";
import { getAptitudeMultiplier, getTroopCounterMultiplier, type TroopType } from "../value-objects/troop-type";

/** 삼국지 14 / 천하결전 5대 전술 진형 */
export type FormationType =
  | "BALANCED"
  | "CRANE_WING"
  | "FISH_SCALE"
  | "SQUARE_SHIELD"
  | "SIEGE_RAM";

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
    name: "균형진",
    summary: "공수 균형 · 전 병종 안정 운용",
    offenseMult: 1.0,
    defenseMult: 1.0,
    siegeMult: 1.0,
  },
  CRANE_WING: {
    id: "CRANE_WING",
    name: "학익진",
    summary: "공격 +12% · 방어 -5% (포위 섬멸)",
    offenseMult: 1.12,
    defenseMult: 0.95,
    siegeMult: 1.0,
  },
  FISH_SCALE: {
    id: "FISH_SCALE",
    name: "어린진",
    summary: "돌격 공격 +15% · 방어 -8% (속전속결)",
    offenseMult: 1.15,
    defenseMult: 0.92,
    siegeMult: 0.95,
  },
  SQUARE_SHIELD: {
    id: "SQUARE_SHIELD",
    name: "방원진",
    summary: "방어 +16% · 공격 -6% (수성/병력 보존)",
    offenseMult: 0.94,
    defenseMult: 1.16,
    siegeMult: 0.9,
  },
  SIEGE_RAM: {
    id: "SIEGE_RAM",
    name: "충차진",
    summary: "성벽 공성피해 +28% · 야전 방어 -10%",
    offenseMult: 0.95,
    defenseMult: 0.9,
    siegeMult: 1.28,
  },
};

export interface ActiveSynergyBonus {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly offenseBonus: number;
  readonly defenseBonus: number;
  readonly skillRateBonus: number;
  readonly siegeBonus: number;
}

const FACTION_NAMES: Record<GeneralEntity["faction"], string> = {
  WEI: "위(魏)",
  SHU: "촉(蜀)",
  WU: "오(吳)",
  QUN: "군웅(群)",
};

/** 부대에 편성된 3장수의 국가 시너지 + 역사 영웅 인연 계산 (순수 도메인 서비스) */
export function evaluateSquadSynergies(
  generals: ReadonlyArray<GeneralEntity>
): ActiveSynergyBonus[] {
  const bonuses: ActiveSynergyBonus[] = [];
  if (generals.length === 0) return bonuses;

  const codes = new Set(generals.map((g) => g.code));

  // 1. 국가 시너지: 동일 세력 3인 편성 시 전 능력치 +10%
  if (generals.length === 3) {
    const f0 = generals[0]?.faction;
    if (f0 && generals.every((g) => g.faction === f0)) {
      bonuses.push({
        id: `FACTION_${f0}`,
        title: `${FACTION_NAMES[f0]} 국가 시너지`,
        description: "동일 국가 3장수 편성 · 공격 +10%, 방어 +10%",
        offenseBonus: 0.1,
        defenseBonus: 0.1,
        skillRateBonus: 0,
        siegeBonus: 0.05,
      });
    }
  }

  // 2. 역사 영웅 인연 6종
  if (codes.has("LIU_BEI") && codes.has("GUAN_YU") && codes.has("ZHANG_FEI")) {
    bonuses.push({
      id: "BOND_PEACH_GARDEN",
      title: "도원결의",
      description: "유비·관우·장비 · 공격 +15%, 방어 +10%, 전법률 +5%",
      offenseBonus: 0.15,
      defenseBonus: 0.1,
      skillRateBonus: 0.05,
      siegeBonus: 0.08,
    });
  } else {
    const fiveTigers = ["GUAN_YU", "ZHANG_FEI", "ZHAO_YUN", "HUANG_ZHONG"].filter((c) =>
      codes.has(c)
    );
    if (fiveTigers.length >= 2) {
      bonuses.push({
        id: "BOND_FIVE_TIGERS",
        title: "오호대장군",
        description: "촉한 맹장 2인+ · 공격 +12%, 전법률 +4%",
        offenseBonus: 0.12,
        defenseBonus: 0.04,
        skillRateBonus: 0.04,
        siegeBonus: 0.05,
      });
    }
  }

  const weiCore = ["CAO_CAO", "ZHANG_LIAO", "XIAHOU_DUN", "SIMA_YI", "GUO_JIA"].filter((c) =>
    codes.has(c)
  );
  if (weiCore.length >= 2) {
    bonuses.push({
      id: "BOND_WEI_HEGEMONY",
      title: "위국 패업",
      description: "조조군 핵심 2인+ · 공격 +8%, 방어 +12%",
      offenseBonus: 0.08,
      defenseBonus: 0.12,
      skillRateBonus: 0.03,
      siegeBonus: 0.05,
    });
  }

  const wuCore = ["SUN_QUAN", "ZHOU_YU", "GAN_NING", "TAISHI_CI", "LU_XUN", "SUN_SHANGXIANG"].filter(
    (c) => codes.has(c)
  );
  if (wuCore.length >= 2) {
    bonuses.push({
      id: "BOND_RED_CLIFF",
      title: "강동 적벽의 영웅",
      description: "동오 명장 2인+ · 공격 +10%, 전법률 +6%",
      offenseBonus: 0.1,
      defenseBonus: 0.05,
      skillRateBonus: 0.06,
      siegeBonus: 0.06,
    });
  }

  if (codes.has("LU_BU") && (codes.has("DIAO_CHAN") || codes.has("CHEN_GONG"))) {
    bonuses.push({
      id: "BOND_LU_BU_UNRIVALED",
      title: "천하무쌍 연환",
      description: "여포 인연 조합 · 공격 +16%, 공성 +10%",
      offenseBonus: 0.16,
      defenseBonus: 0,
      skillRateBonus: 0.05,
      siegeBonus: 0.1,
    });
  }

  if (codes.has("ZHUGE_LIANG") && (codes.has("ZHOU_YU") || codes.has("SIMA_YI"))) {
    bonuses.push({
      id: "BOND_GRAND_STRATEGISTS",
      title: "천하 제일 책사전",
      description: "최고 책사 조합 · 전법률 +8%, 방어 +10%",
      offenseBonus: 0.08,
      defenseBonus: 0.1,
      skillRateBonus: 0.08,
      siegeBonus: 0.08,
    });
  }

  return bonuses;
}

export interface ScoutEstimateResult {
  readonly winRatePercent: number;
  readonly verdict: "OVERWHELMING" | "FAVORABLE" | "EVEN" | "RISKY";
  readonly label: string;
  readonly activeSynergies: ActiveSynergyBonus[];
}

/** 출진 전 정찰/승률 예측 계산 (삼국지 14 / 전략판 전황 분석) */
export function estimateBattleOdds(params: {
  readonly squad: SquadEntity;
  readonly squadGenerals: ReadonlyArray<PlayerGeneralEntity>;
  readonly targetTile: HexTileEntity;
}): ScoutEstimateResult {
  const { squad, squadGenerals, targetTile } = params;
  const generals = squadGenerals.map((pg) => pg.general);
  const synergies = evaluateSquadSynergies(generals);
  const formation = FORMATION_SPECS[squad.formation ?? "BALANCED"];

  const synOff = 1 + synergies.reduce((acc, s) => acc + s.offenseBonus, 0);
  const synDef = 1 + synergies.reduce((acc, s) => acc + s.defenseBonus, 0);

  let avgQuality = 0.85;
  if (squadGenerals.length > 0) {
    let total = 0;
    for (const pg of squadGenerals) {
      const apt = getAptitudeMultiplier(pg.general.aptitudes[squad.troopType] ?? "B");
      const lv = 1 + (pg.level - 1) * 0.035;
      const stat = (Math.max(pg.general.might, pg.general.intellect) + pg.general.leadership) / 160;
      total += stat * apt * lv;
    }
    avgQuality = total / squadGenerals.length;
  }

  const defTroop: TroopType = targetTile.cityId ? "SHIELD" : "SPEAR";
  const counter = getTroopCounterMultiplier(squad.troopType, defTroop);
  const atkScore =
    Math.max(1, squad.troopsCount) *
    avgQuality *
    counter *
    ((formation.offenseMult * synOff + formation.defenseMult * synDef) / 2);
  const defScore = Math.max(80, targetTile.garrisonPower) * 1.05;

  const ratio = atkScore / Math.max(1, atkScore + defScore);
  const winRatePercent = Math.max(5, Math.min(98, Math.round(ratio * 100)));

  if (winRatePercent >= 80) {
    return { winRatePercent, verdict: "OVERWHELMING", label: "압승 예상", activeSynergies: synergies };
  }
  if (winRatePercent >= 62) {
    return { winRatePercent, verdict: "FAVORABLE", label: "승세 우위", activeSynergies: synergies };
  }
  if (winRatePercent >= 45) {
    return { winRatePercent, verdict: "EVEN", label: "치열한 접전", activeSynergies: synergies };
  }
  return { winRatePercent, verdict: "RISKY", label: "열세 · 병력 보강 권장", activeSynergies: synergies };
}
