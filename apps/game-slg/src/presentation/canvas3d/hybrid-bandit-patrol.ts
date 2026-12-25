import type { SquadEntity } from "@/domain/entities/game-models";
import type { TroopType } from "@/domain/value-objects/troop-type";
import {
  evaluateSupplyLineEffect,
  evaluateTroopCounterRelation,
} from "./hybrid-tactical-policy";

export interface HybridBanditReward {
  readonly food: number;
  readonly wood: number;
  readonly stone: number;
  readonly iron: number;
  readonly gold: number;
  readonly generalExp: number;
}

export interface HybridBanditUnit {
  readonly id: string;
  readonly name: string;
  readonly level: number;
  readonly troopType: TroopType;
  readonly troopsCount: number;
  readonly anchorGx: number;
  readonly anchorGz: number;
  readonly patrolDx: number;
  readonly patrolDz: number;
  readonly patrolPeriodMs: number;
  readonly phaseOffset: number;
  readonly reward: HybridBanditReward;
}

export interface BanditPatrolSample {
  readonly gx: number;
  readonly gz: number;
  readonly movingLeft: boolean;
}

export interface GeneralSkillCutin {
  readonly id: string;
  readonly commanderName: string;
  readonly skillName: string;
  readonly subtitle: string;
  readonly damageText: string;
  readonly troopType: TroopType;
  readonly createdAtMs: number;
  readonly expiresAtMs: number;
}

export interface BanditRaidOutcome {
  readonly victory: boolean;
  readonly estimatedLoss: number;
  readonly damageDealt: number;
  readonly counterLabel: string;
  readonly supplyLabel: string;
  readonly reward: HybridBanditReward | null;
}

interface BanditArchetype {
  readonly name: string;
  readonly level: number;
  readonly troopType: TroopType;
  readonly troopsCount: number;
  readonly offsetGx: number;
  readonly offsetGz: number;
  readonly patrolDx: number;
  readonly patrolDz: number;
  readonly patrolPeriodMs: number;
  readonly reward: HybridBanditReward;
}

const BANDIT_ARCHETYPES: ReadonlyArray<BanditArchetype> = [
  {
    name: "황건 척후대",
    level: 2,
    troopType: "SPEAR",
    troopsCount: 450,
    offsetGx: 4,
    offsetGz: -3,
    patrolDx: 1.4,
    patrolDz: 0.6,
    patrolPeriodMs: 14_000,
    reward: { food: 320, wood: 320, stone: 120, iron: 120, gold: 15, generalExp: 150 },
  },
  {
    name: "산적 약탈대",
    level: 3,
    troopType: "CAVALRY",
    troopsCount: 950,
    offsetGx: -5,
    offsetGz: 3,
    patrolDx: 1.8,
    patrolDz: -0.8,
    patrolPeriodMs: 12_500,
    reward: { food: 260, wood: 540, stone: 540, iron: 220, gold: 25, generalExp: 260 },
  },
  {
    name: "황건 유격궁",
    level: 4,
    troopType: "ARCHER",
    troopsCount: 1700,
    offsetGx: 6,
    offsetGz: 5,
    patrolDx: -1.5,
    patrolDz: 1.1,
    patrolPeriodMs: 15_000,
    reward: { food: 850, wood: 450, stone: 450, iron: 850, gold: 40, generalExp: 420 },
  },
  {
    name: "서량 철갑대",
    level: 5,
    troopType: "SHIELD",
    troopsCount: 2900,
    offsetGx: -7,
    offsetGz: -5,
    patrolDx: 1.2,
    patrolDz: 1.3,
    patrolPeriodMs: 16_500,
    reward: { food: 700, wood: 700, stone: 1100, iron: 1350, gold: 65, generalExp: 680 },
  },
  {
    name: "황건 정예기",
    level: 6,
    troopType: "CAVALRY",
    troopsCount: 4800,
    offsetGx: 9,
    offsetGz: -7,
    patrolDx: 2.1,
    patrolDz: 0.9,
    patrolPeriodMs: 11_500,
    reward: { food: 1600, wood: 1600, stone: 1900, iron: 1900, gold: 95, generalExp: 1050 },
  },
  {
    name: "장각 호위대",
    level: 8,
    troopType: "SPEAR",
    troopsCount: 9200,
    offsetGx: -10,
    offsetGz: 8,
    patrolDx: 1.6,
    patrolDz: -1.2,
    patrolPeriodMs: 17_000,
    reward: { food: 2800, wood: 2800, stone: 3400, iron: 3400, gold: 160, generalExp: 2100 },
  },
];

/**
 * 내 주성(homeGx, homeGz) 주변에 자원지가 없는 빈 평지 타일 1칸에 고정 주둔하는 황건적·산적 6개 부대를 스폰한다.
 * - isTileFree가 주어지면 주변 반경 4칸 이내에서 자원지/성채/도로와 겹치지 않는 가장 가까운 빈 평지 타일에 스냅한다.
 */
export function buildSurroundingBanditPatrols(
  homeGx: number,
  homeGz: number,
  isTileFree?: (gx: number, gz: number) => boolean
): ReadonlyArray<HybridBanditUnit> {
  const usedKeys = new Set<string>();
  return BANDIT_ARCHETYPES.map((a, idx) => {
    const baseGx = Math.max(8, Math.min(1015, Math.round(homeGx + a.offsetGx)));
    const baseGz = Math.max(8, Math.min(1015, Math.round(homeGz + a.offsetGz)));
    let snapGx = baseGx;
    let snapGz = baseGz;

    if (isTileFree) {
      let found = false;
      for (let radius = 0; radius <= 4 && !found; radius++) {
        for (let dz = -radius; dz <= radius && !found; dz++) {
          for (let dx = -radius; dx <= radius && !found; dx++) {
            if (Math.max(Math.abs(dx), Math.abs(dz)) !== radius) continue;
            const cx = Math.max(8, Math.min(1015, baseGx + dx));
            const cz = Math.max(8, Math.min(1015, baseGz + dz));
            const key = `${cx},${cz}`;
            if (!usedKeys.has(key) && isTileFree(cx, cz)) {
              snapGx = cx;
              snapGz = cz;
              found = true;
            }
          }
        }
      }
    }
    usedKeys.add(`${snapGx},${snapGz}`);

    return {
      id: `bandit-${a.level}-${idx}`,
      name: a.name,
      level: a.level,
      troopType: a.troopType,
      troopsCount: a.troopsCount,
      anchorGx: snapGx,
      anchorGz: snapGz,
      patrolDx: 0,
      patrolDz: 0,
      patrolPeriodMs: a.patrolPeriodMs,
      phaseOffset: idx * 1.15,
      reward: a.reward,
    };
  });
}

/** 황건적·산적은 하나의 빈 평지 타일에 고정 주둔한다 (자원지 겹침 방지). */
export function sampleBanditPatrolPosition(
  bandit: HybridBanditUnit,
  _nowMs: number
): BanditPatrolSample {
  return {
    gx: bandit.anchorGx,
    gz: bandit.anchorGz,
    movingLeft: bandit.phaseOffset % 2 >= 1,
  };
}

const GENERAL_SIGNATURE_SKILLS: ReadonlyArray<{
  readonly keyword: string;
  readonly skill: string;
  readonly subtitle: string;
}> = [
  { keyword: "관우", skill: "청룡언월참", subtitle: "위풍당당 · 일격필살 횡베기" },
  { keyword: "장비", skill: "장판파 포효", subtitle: "적군 사기 붕괴 · 방어 관통" },
  { keyword: "조운", skill: "칠진칠출", subtitle: "무적 돌격 · 연쇄 추격 타격" },
  { keyword: "제갈량", skill: "팔진도 화공", subtitle: "광역 책략 화염 · 진형 와해" },
  { keyword: "여포", skill: "천하무쌍 난무", subtitle: "방천화극 폭딜 · 전열 붕괴" },
  { keyword: "조조", skill: "난세의 간웅", subtitle: "아군 전군 사기 고양 · 협공" },
  { keyword: "손상향", skill: "효희 연노", subtitle: "초고속 3연사 · 선제 치명타" },
  { keyword: "주유", skill: "적벽 화연", subtitle: "연쇄 화공 · 지속 화상 피해" },
];

const FALLBACK_SKILLS_BY_TROOP: Record<TroopType, { readonly skill: string; readonly subtitle: string }> = {
  CAVALRY: { skill: "철기 돌파진", subtitle: "고속 기병 측면 강습" },
  SPEAR: { skill: "장창 파진격", subtitle: "적 기병 돌격 완벽 차단" },
  SHIELD: { skill: "철벽 반격진", subtitle: "전열 수비 후 역습 일격" },
  ARCHER: { skill: "만시 제사", subtitle: "화살비 선제 원거리 제압" },
  SIEGE: { skill: "충차 파성격", subtitle: "성벽·진지 파괴 공성 타격" },
};

/** 장수명과 병종에 맞는 천하결전식 필살기 컷인 데이터를 생성한다. */
export function buildGeneralSkillCutin(params: {
  readonly id: string;
  readonly commanderName: string;
  readonly troopType: TroopType;
  readonly damageAmount: number;
  readonly nowMs: number;
}): GeneralSkillCutin {
  const matched = GENERAL_SIGNATURE_SKILLS.find((entry) =>
    params.commanderName.includes(entry.keyword)
  );
  const fallback = FALLBACK_SKILLS_BY_TROOP[params.troopType] ?? FALLBACK_SKILLS_BY_TROOP.CAVALRY;
  return {
    id: params.id,
    commanderName: params.commanderName,
    skillName: matched?.skill ?? fallback.skill,
    subtitle: matched?.subtitle ?? fallback.subtitle,
    damageText: `적군 -${Math.max(80, Math.round(params.damageAmount)).toLocaleString()}`,
    troopType: params.troopType,
    createdAtMs: params.nowMs,
    expiresAtMs: params.nowMs + 2500,
  };
}

/**
 * 야외 토벌 부대 교전 결과 계산 (상성 + 보급권 사기 보정 반영)
 */
export function resolveBanditRaidOutcome(
  squad: Pick<SquadEntity, "troopType" | "troopsCount">,
  bandit: HybridBanditUnit,
  supplyDistance: number | null | undefined
): BanditRaidOutcome {
  const counter = evaluateTroopCounterRelation(squad.troopType, bandit.troopType);
  const supply = evaluateSupplyLineEffect(supplyDistance);
  const effectiveAttack = squad.troopsCount * counter.multiplier * supply.powerMultiplier;
  const ratio = effectiveAttack / Math.max(1, bandit.troopsCount);
  const victory = ratio >= 0.92;
  const lossRate = victory
    ? Math.max(0.04, Math.min(0.45, 0.32 / Math.max(0.92, ratio)))
    : Math.min(0.75, 0.45 + (1 - ratio) * 0.3);
  const estimatedLoss = Math.round(squad.troopsCount * lossRate);
  const damageDealt = victory
    ? bandit.troopsCount
    : Math.round(bandit.troopsCount * Math.min(0.85, ratio * 0.8));

  return {
    victory,
    estimatedLoss,
    damageDealt,
    counterLabel: counter.label,
    supplyLabel: supply.badgeLabel,
    reward: victory ? bandit.reward : null,
  };
}
